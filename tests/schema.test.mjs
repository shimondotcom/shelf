// Every table in lib/schema.js has the columns the code writes, `extra` included: entities.js
// sends it with each new row, and the database refuses the row when it isn't there.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { SCHEMA } from '../lib/schema.js';

const dir = new URL('../supabase/migrations/', import.meta.url);
const sql = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort().map((f) => readFileSync(new URL(f, dir), 'utf8')).join('\n').replace(/--.*$/gm, '');

test('the migrations give every table the columns in lib/schema.js, and extra', () => {
  for (const { table, columns } of Object.values(SCHEMA)) {
    const name = String.raw`(?:public\.)?"?${table}"?`;
    const created = [...sql.matchAll(new RegExp(String.raw`create table (?:if not exists )?${name}\s*\(([^]*?)\n\);`, 'gi'))].map((m) => m[1]);
    const added = [...sql.matchAll(new RegExp(String.raw`alter table (?:only )?${name}\s([^;]*)`, 'gi'))].map((m) => m[1]);
    assert.ok(created.length, `no migration creates ${table}`);
    for (const c of [...columns, 'extra']) {
      const has = created.some((b) => new RegExp(String.raw`(?:^|[\n,])\s*"?${c}"?\s`, 'i').test(b)) || added.some((a) => new RegExp(String.raw`add column (?:if not exists )?"?${c}"?\s`, 'i').test(a));
      assert.ok(has, `${table}.${c} is in lib/schema.js but in no migration`);
    }
  }
});
