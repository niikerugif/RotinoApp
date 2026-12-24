// Armazenamento do servidor. Três opções prontas, escolhidas por STORE no .env:
//   file    (padrão) um arquivo JSON, sem dependências. Bom para uso pessoal e testes.
//   sqlite  arquivo SQLite via node:sqlite (Node 22.5 ou mais novo), sem dependências.
//   (outro) copie store-postgres.mjs e ligue ao banco que quiser.
// Qualquer store só precisa ter estas 5 funções (todas async):
//   (opcionais, para o aviso de conta vencendo: putPush(row) · listPush() · markPush(endpoint, dia) · delPush(endpoint, userId))
//   (opcional, para a pessoa excluir a conta: deleteUser(id), que apaga também os dados e os avisos dela)
//   putData aceita um 3º valor, base: o updated_at que o aparelho viu por último. Se o guardado já é outro, devolve null e não grava
//   ("" = o aparelho acha que não há nada guardado; undefined = grava sempre). Sem isso, vale a última gravação.
//   getUserByEmail(email) · getUserById(id) · createUser({id,email,name,hash}) · getData(userId) · putData(userId, data, base)
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

// horário da gravação, sempre maior que o anterior: serve também de número de versão
const stamp = prev => new Date(Math.max(Date.now(), prev ? Date.parse(prev) + 1 : 0)).toISOString();

export async function createStore(kind, dir) {
  fs.mkdirSync(dir, { recursive: true });
  if (kind === "sqlite") return sqliteStore(path.join(dir, "rotino.db"));
  if (kind === "file") return fileStore(path.join(dir, "rotino.json"));
  const mod = await import(pathToFileURL(path.resolve(kind)).href); // caminho de um store seu
  return mod.default(dir);
}

function fileStore(file) {
  let db = { users: {}, data: {} };
  try { db = JSON.parse(fs.readFileSync(file, "utf8")); } catch {}
  db.push ||= {};
  const flush = () => { const t = file + ".tmp"; fs.writeFileSync(t, JSON.stringify(db)); fs.renameSync(t, file); };
  return {
    async getUserByEmail(email) { return Object.values(db.users).find(u => u.email === email) || null; },
    async getUserById(id) { return db.users[id] || null; },
    async createUser(u) { db.users[u.id] = u; flush(); return u; },
    async updateUser(id, f) { const u = db.users[id]; if (!u) return null; if (f.name != null) u.name = f.name; if (f.picture != null) u.picture = f.picture; flush(); return u; },
    async deleteUser(id) { delete db.users[id]; delete db.data[id]; for (const [e, r] of Object.entries(db.push)) if (r.user_id === id) delete db.push[e]; flush(); },
    async getData(id) { return db.data[id] || null; },
    async putData(id, data, base) { if (!db.users[id]) throw Object.assign(new Error("unauthorized"), { status: 401 }); /* conta excluída durante o envio */ const at = db.data[id]?.updated_at || ""; if (base !== undefined && base !== at) return null; const row = { data, updated_at: stamp(at) }; db.data[id] = row; flush(); return row; },
    async putPush(r) { const o = db.push[r.endpoint]; db.push[r.endpoint] = { ...r, last: o && o.user_id === r.user_id ? o.last : "" }; flush(); },
    async listPush() { return Object.values(db.push); },
    async markPush(e, day) { if (db.push[e]) { db.push[e].last = day; flush(); } },
    async delPush(e, id) { if (db.push[e]?.user_id === id) { delete db.push[e]; flush(); } }
  };
}

async function sqliteStore(file) {
  const { DatabaseSync } = await import("node:sqlite");
  const db = new DatabaseSync(file);
  db.exec(`create table if not exists users (id text primary key, email text unique not null, name text, hash text);
           create table if not exists rotino_data (user_id text primary key references users(id) on delete cascade, data text not null, updated_at text not null);
           create table if not exists push_subs (endpoint text primary key, user_id text not null references users(id) on delete cascade, sub text not null, tz text not null, contact text not null, last text not null default '');`);
  try { db.exec("alter table users add column picture text"); } catch {}
  const q = {
    byEmail: db.prepare("select * from users where email = ?"),
    byId: db.prepare("select * from users where id = ?"),
    ins: db.prepare("insert into users (id,email,name,hash,picture) values (?,?,?,?,?)"),
    upd: db.prepare("update users set name = coalesce(?, name), picture = coalesce(?, picture) where id = ?"),
    del: db.prepare("delete from users where id = ?"), // dados e avisos saem junto (on delete cascade)
    get: db.prepare("select data, updated_at from rotino_data where user_id = ?"),
    put: db.prepare("insert into rotino_data (user_id,data,updated_at) values (?,?,?) on conflict(user_id) do update set data=excluded.data, updated_at=excluded.updated_at"),
    pPut: db.prepare("insert into push_subs (endpoint,user_id,sub,tz,contact) values (?,?,?,?,?) on conflict(endpoint) do update set last = case when user_id = excluded.user_id then last else '' end, user_id = excluded.user_id, sub = excluded.sub, tz = excluded.tz, contact = excluded.contact"),
    pList: db.prepare("select * from push_subs"),
    pMark: db.prepare("update push_subs set last = ? where endpoint = ?"),
    pDel: db.prepare("delete from push_subs where endpoint = ? and user_id = ?")
  };
  return {
    async getUserByEmail(e) { return q.byEmail.get(e) || null; },
    async getUserById(id) { return q.byId.get(id) || null; },
    async createUser(u) { q.ins.run(u.id, u.email, u.name || "", u.hash || null, u.picture || null); return u; },
    async updateUser(id, f) { q.upd.run(f.name ?? null, f.picture ?? null, id); return q.byId.get(id) || null; },
    async deleteUser(id) { q.del.run(id); },
    async getData(id) { const r = q.get.get(id); return r ? { data: JSON.parse(r.data), updated_at: r.updated_at } : null; },
    async putData(id, data, base) { const was = q.get.get(id)?.updated_at || ""; if (base !== undefined && base !== was) return null; const at = stamp(was); q.put.run(id, JSON.stringify(data), at); return { data, updated_at: at }; },
    async putPush(r) { q.pPut.run(r.endpoint, r.user_id, JSON.stringify(r.sub), r.tz, r.contact); },
    async listPush() { return q.pList.all().map(r => ({ ...r, sub: JSON.parse(r.sub) })); },
    async markPush(e, day) { q.pMark.run(day, e); },
    async delPush(e, id) { q.pDel.run(e, id); }
  };
}
