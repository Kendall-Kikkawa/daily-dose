// A throwaway Postgres with the bits of Supabase that setup.sql relies on.
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

export const USERS = {
  a: '00000000-0000-0000-0000-00000000000a',
  b: '00000000-0000-0000-0000-00000000000b',
  stranger: '00000000-0000-0000-0000-0000000000ff',
};

const file = (name) => readFileSync(new URL(`../supabase/${name}`, import.meta.url), 'utf8');

async function build() {
  const db = new PGlite();
  // Supabase gives anon and authenticated broad defaults, so setup.sql has to take them away.
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth;
    create table auth.users (id uuid primary key, email text);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.uid', true), '')::uuid $$;
    grant usage on schema public, auth to anon, authenticated;
    alter default privileges in schema public grant all on tables to anon, authenticated;
    alter default privileges in schema public grant execute on functions to anon, authenticated;
    create publication supabase_realtime;
    insert into auth.users values ('${USERS.a}', 'teal-person@example.com'), ('${USERS.b}', 'blue-person@example.com'), ('${USERS.stranger}', 'someone@example.com');
  `);
  await db.exec(file('setup.sql'));
  await db.exec(file('link-accounts.sql'));
  await db.exec(file('setup.sql')); // running it twice must be harmless
  return db;
}

// Set up once, then wiped before each test, so tests start clean without the wait.
let shared;
export async function makeDatabase() {
  const db = await (shared ||= build());
  await db.exec('truncate public.members, public.habits, public.checks, public.answers, public.answered, public.calls');
  await db.exec(file('setup.sql'));
  await db.exec(file('link-accounts.sql'));
  return db;
}

// Runs something the way the app would, as one signed-in person (or nobody).
export function as(db, who, sql, params = []) {
  return db.transaction(async (tx) => {
    await tx.query("select set_config('request.uid', $1, true)", [USERS[who] || '']);
    await tx.exec(`set local role ${who === 'nobody' ? 'anon' : 'authenticated'}`);
    return (await tx.query(sql, params)).rows;
  });
}

export async function rpc(db, who, fn, args = {}) {
  const keys = Object.keys(args);
  const call = keys.map((k, i) => `${k} => $${i + 1}`).join(', ');
  const rows = await as(db, who, `select public.${fn}(${call}) as result`, Object.values(args));
  return rows[0].result;
}
