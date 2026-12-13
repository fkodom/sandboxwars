import { readFile } from 'node:fs/promises';
import { basename, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { z } from 'zod';
import { Profile } from './schema.ts';
import { estimate } from './cost.ts';
import benchmarks from './benchmarks.json' with { type: 'json' };

export async function validate(file, id) {
  const result = Profile.safeParse(JSON.parse(await readFile(file, 'utf8')));
  if (!result.success) throw Error(id + '\n' + z.prettifyError(result.error));
  const p = result.data;
  if (p.id !== id) throw Error('Expected provider id ' + id);
  const fields = new Set([
    'product',
    'plan',
    'startup_claim',
    ...['features', 'limits'].flatMap((group) => Object.keys(p[group]).map((k) => group + '.' + k)),
  ]);
  const cited = new Set(p.evidence.sources.flatMap((s) => s.fields));
  for (const field of fields)
    if (!cited.has(field)) throw Error(id + ' missing citation: ' + field);
  for (const field of cited)
    if (!fields.has(field) && field !== 'id') throw Error(id + ' invalid citation: ' + field);
  return p;
}
export const workloads = Object.keys(benchmarks.workloads);
export const date = benchmarks.as_of;
export const costs = (p, asOf = date) =>
  workloads.map((workload) => {
    const { facts } = estimate(p, { workload, hardRequirements: [] }, asOf);
    return facts.cost_unavailable ?? '$' + facts.estimated_monthly_usd.toFixed(2);
  });
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try {
    const path = process.argv[2];
    if (!path) throw Error('Pass a provider JSON file');
    const p = await validate(resolve(path), basename(path, '.json'));
    const values = costs(p, new Date().toISOString().slice(0, 10));
    console.table(Object.fromEntries(workloads.map((w, i) => [w, values[i]])));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
