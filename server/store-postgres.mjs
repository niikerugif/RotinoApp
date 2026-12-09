// Store Postgres do Rotino (usado na Upbase). Variáveis: DATABASE_URL.
// Cria as tabelas sozinho na primeira vez que o servidor sobe.
import pg from "pg";

export default async function () {
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 5 });
  await pool.query(`
    create table if not exists users (id uuid primary key, email text unique not null, name text, hash text);
    create table if not exists rotino_data (
      user_id uuid primary key references users(id) on delete cascade,
      data jsonb not null,
      updated_at timestamptz not null default now()
    );
    alter table users add column if not exists picture text;`);
  const one = async (sql, args) => (await pool.query(sql, args)).rows[0] || null;
  return {
    getUserByEmail: e => one("select * from users where email = $1", [e]),
    getUserById: id => one("select * from users where id = $1", [id]),
    createUser: async u => {
      await pool.query("insert into users (id,email,name,hash,picture) values ($1,$2,$3,$4,$5)", [u.id, u.email, u.name || "", u.hash || null, u.picture || null]);
      return u;
    },
    updateUser: async (id, f) => one("update users set name = coalesce($2, name), picture = coalesce($3, picture) where id = $1 returning *", [id, f.name ?? null, f.picture ?? null]),
    getData: async id => {
      const r = await one("select data, updated_at from rotino_data where user_id = $1", [id]);
      return r ? { data: r.data, updated_at: r.updated_at.toISOString() } : null;
    },
    putData: async (id, data) => {
      const r = await one(
        "insert into rotino_data (user_id,data,updated_at) values ($1,$2,now()) on conflict (user_id) do update set data=$2, updated_at=now() returning updated_at",
        [id, JSON.stringify(data)]
      );
      return { data, updated_at: r.updated_at.toISOString() };
    }
  };
}
