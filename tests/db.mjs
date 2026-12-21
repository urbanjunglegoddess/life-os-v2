import { PGlite } from "@electric-sql/pglite";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const db = new PGlite();
const a = crypto.randomUUID(),
  b = crypto.randomUUID();
await db.exec(`create role authenticated; create role anon; create schema auth;
create table auth.users(id uuid primary key);
insert into auth.users values ('${a}'), ('${b}');
create function auth.uid() returns uuid language sql stable as $$select current_setting('app.uid')::uuid$$;
grant usage on schema auth to authenticated;`);
await db.exec(
  readFileSync("supabase/migrations/20261221000000_life.sql", "utf8"),
);
const login = (u) => db.exec(`set role authenticated; set app.uid='${u}'`);
const op = crypto.randomUUID();
const save = (changes, key = crypto.randomUUID()) =>
  db.query("select public.save_life($1,$2)", [key, JSON.stringify(changes)]);
const r = {
  id: crypto.randomUUID(),
  kind: "Action",
  title: "Test",
  data: {},
  status: "open",
  hub: "Productivity",
  version: 0,
};
await login(a);
await save([r], op);
await save([r], op);
const read = async () => (await db.query("select * from life_records")).rows;
assert.equal((await read()).length, 1);
await save([{ ...r, version: 1, status: "done" }]);
assert.ok((await read())[0].completed_at);
await assert.rejects(save([{ ...r, version: 1 }]));
await login(b);
assert.equal((await read()).length, 0);
await assert.rejects(save([{ ...r, version: 2 }]));
await assert.rejects(save([{ ...r, id: crypto.randomUUID(), parent: r.id }]));
await assert.rejects(save([{ ...r, title: " " }]));
await login(a);
assert.equal((await read())[0].version, 2);
await db.close();
console.log("Database checks passed");
