import { DatabaseSync } from 'node:sqlite';
import { readdir, readFile } from 'node:fs/promises';

export async function testD1() {
  const sqlite = new DatabaseSync(':memory:');
  for (const file of (await readdir('migrations')).sort())
    if (file.endsWith('.sql')) sqlite.exec(await readFile('migrations/' + file, 'utf8'));
  const calls = { queries: 0 };
  const db = {
    prepare(sql) {
      calls.queries++;
      let params = [];
      const statement = {
        bind(...values) {
          params = values;
          return statement;
        },
        async raw() {
          return sqlite
            .prepare(sql)
            .all(...params)
            .map((row) => Object.values(row));
        },
        async all() {
          return { success: true, results: sqlite.prepare(sql).all(...params), meta: {} };
        },
        async run() {
          return { success: true, results: [], meta: sqlite.prepare(sql).run(...params) };
        },
      };
      return statement;
    },
  };
  return { sqlite, db, calls };
}
