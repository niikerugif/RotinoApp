// Armazenamento do servidor. Três opções prontas, escolhidas por STORE no .env:
//   file    (padrão) um arquivo JSON, sem dependências. Bom para uso pessoal e testes.
//   sqlite  arquivo SQLite via node:sqlite (Node 22.5 ou mais novo), sem dependências.
//   (outro) copie store-postgres.example.mjs e ligue ao banco que quiser.
// Qualquer store só precisa ter estas 5 funções (todas async):
//   getUserByEmail(email) · getUserById(id) · createUser({id,email,name,hash}) · getData(userId) · putData(userId, data)
import fs from "node:fs";
import path from "node:path";

export async function createStore(kind, dir) {
  fs.mkdirSync(dir, { recursive: true });
  if (kind === "sqlite") return sqliteStore(path.join(dir, "rotino.db"));
  if (kind === "file") return fileStore(path.join(dir, "rotino.json"));
  const mod = await import(path.resolve(kind)); // caminho de um store seu
  return mod.default(dir);
}

function fileStore(file) {
  let db = { users: {}, data: {} };
  try { db = JSON.parse(fs.readFileSync(file, "utf8")); } catch {}
  const flush = () => { const t = file + ".tmp"; fs.writeFileSync(t, JSON.stringify(db)); fs.renameSync(t, file); };
  return {
    async getUserByEmail(email) { return Object.values(db.users).find(u => u.email === email) || null; },
    async getUserById(id) { return db.users[id] || null; },
    async createUser(u) { db.users[u.id] = u; flush(); return u; },
    async updateUser(id, f) { const u = db.users[id]; if (!u) return null; if (f.name != null) u.name = f.name; if (f.picture != null) u.picture = f.picture; flush(); return u; },
    async getData(id) { return db.data[id] || null; },
    async putData(id, data) { const row = { data, updated_at: new Date().toISOString() }; db.data[id] = row; flush(); return row; }
  };
}

async function sqliteStore(file) {
  const { DatabaseSync } = await import("node:sqlite");
  const db = new DatabaseSync(file);
  db.exec(`create table if not exists users (id text primary key, email text unique not null, name text, hash text);
           create table if not exists rotino_data (user_id text primary key references users(id) on delete cascade, data text not null, updated_at text not null);`);
  try { db.exec("alter table users add column picture text"); } catch {}
  const q = {
    byEmail: db.prepare("select * from users where email = ?"),
    byId: db.prepare("select * from users where id = ?"),
    ins: db.prepare("insert into users (id,email,name,hash,picture) values (?,?,?,?,?)"),
    upd: db.prepare("update users set name = coalesce(?, name), picture = coalesce(?, picture) where id = ?"),
    get: db.prepare("select data, updated_at from rotino_data where user_id = ?"),
    put: db.prepare("insert into rotino_data (user_id,data,updated_at) values (?,?,?) on conflict(user_id) do update set data=excluded.data, updated_at=excluded.updated_at")
  };
  return {
    async getUserByEmail(e) { return q.byEmail.get(e) || null; },
    async getUserById(id) { return q.byId.get(id) || null; },
    async createUser(u) { q.ins.run(u.id, u.email, u.name || "", u.hash || null, u.picture || null); return u; },
    async updateUser(id, f) { q.upd.run(f.name ?? null, f.picture ?? null, id); return q.byId.get(id) || null; },
    async getData(id) { const r = q.get.get(id); return r ? { data: JSON.parse(r.data), updated_at: r.updated_at } : null; },
    async putData(id, data) { const at = new Date().toISOString(); q.put.run(id, JSON.stringify(data), at); return { data, updated_at: at }; }
  };
}
