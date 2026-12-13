import { execFileSync } from 'node:child_process';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

// Drizzle RC stores each migration in a timestamp directory. Wrangler expects
// top-level .sql files, so retain Drizzle metadata and mirror the generated SQL.
execFileSync(resolve('node_modules/.bin/drizzle-kit'), ['generate'], { stdio: 'inherit' });
await mkdir('migrations', { recursive: true });
for (const entry of await readdir('drizzle', { withFileTypes: true })) {
  if (!entry.isDirectory() || !/^\d{14}_/.test(entry.name)) continue;
  const sql = await readFile(`drizzle/${entry.name}/migration.sql`, 'utf8');
  await writeFile(`migrations/${entry.name}.sql`, sql);
}
