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
    alter table users add column if not exists picture text;
    create table if not exists push_subs (
      endpoint text primary key,
      user_id uuid not null references users(id) on delete cascade,
      sub jsonb not null,
      tz text not null,
      contact text not null,
      last text not null default ''
    );`);
  const one = async (sql, args) => (await pool.query(sql, args)).rows[0] || null;
  return {
    getUserByEmail: e => one("select * from users where email = $1", [e]),
    getUserById: id => one("select * from users where id = $1", [id]),
    createUser: async u => {
      await pool.query("insert into users (id,email,name,hash,picture) values ($1,$2,$3,$4,$5)", [u.id, u.email, u.name || "", u.hash || null, u.picture || null]);
      return u;
    },
    updateUser: async (id, f) => one("update users set name = coalesce($2, name), picture = coalesce($3, picture) where id = $1 returning *", [id, f.name ?? null, f.picture ?? null]),
    deleteUser: async id => { await pool.query("delete from users where id = $1", [id]); }, // dados e avisos saem junto (on delete cascade)
    getData: async id => {
      const r = await one("select data, updated_at from rotino_data where user_id = $1", [id]);
      return r ? { data: r.data, updated_at: r.updated_at.toISOString() } : null;
    },
    // base: o updated_at que o aparelho viu por último; se o guardado já é outro, não grava e devolve null (ver store.mjs).
    // A conferência e a gravação são um comando só, então dois aparelhos ao mesmo tempo não passam os dois.
    putData: async (id, data, base) => {
      const j = JSON.stringify(data), now = "date_trunc('milliseconds', clock_timestamp())";
      const next = `greatest(${now}, date_trunc('milliseconds', rotino_data.updated_at) + interval '1 millisecond')`;
      const r = base === undefined
        ? await one(`insert into rotino_data (user_id,data,updated_at) values ($1,$2,${now}) on conflict (user_id) do update set data = excluded.data, updated_at = ${next} returning updated_at`, [id, j])
        : base === ""
          ? await one(`insert into rotino_data (user_id,data,updated_at) values ($1,$2,${now}) on conflict (user_id) do nothing returning updated_at`, [id, j])
          : await one(`update rotino_data set data = $2, updated_at = ${next} where user_id = $1 and date_trunc('milliseconds', updated_at) = $3::timestamptz returning updated_at`, [id, j, base]);
      if (!r) return null;
      return { data, updated_at: r.updated_at.toISOString() };
    },
    putPush: async r => {
      await pool.query(
        "insert into push_subs as p (endpoint,user_id,sub,tz,contact) values ($1,$2,$3,$4,$5) on conflict (endpoint) do update set last = case when p.user_id = excluded.user_id then p.last else '' end, user_id = excluded.user_id, sub = excluded.sub, tz = excluded.tz, contact = excluded.contact",
        [r.endpoint, r.user_id, JSON.stringify(r.sub), r.tz, r.contact]
      );
    },
    listPush: async () => (await pool.query("select * from push_subs")).rows,
    markPush: async (e, day) => { await pool.query("update push_subs set last = $1 where endpoint = $2", [day, e]); },
    delPush: async (e, id) => { await pool.query("delete from push_subs where endpoint = $1 and user_id = $2", [e, id]); }
  };
}
