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
  const triggers = new Set();
  for (const group of [p.pricing, ...(p.pricing.overrides ?? [])]) {
    for (const trigger of group.any_of ?? []) {
      if (triggers.has(trigger)) throw Error(id + ' duplicate price override: ' + trigger);
      triggers.add(trigger);
    }
    for (const workload of workloads) {
      const quote = group.scenarios[workload];
      if ('unavailable' in quote) continue;
      const hardRequirements = group.any_of?.slice(0, 1) ?? [];
      const { facts } = estimate(p, { workload, hardRequirements }, p.pricing.checked_at);
      if (facts.cost_unavailable) throw Error(id + ' ' + workload + ': ' + facts.cost_unavailable);
    }
  }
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
    for (const group of [p.pricing, ...(p.pricing.overrides ?? [])]) {
      console.log(group.any_of?.join(' or ') ?? 'Base scenarios');
      console.table(
        Object.entries(group.scenarios).map(([workload, quote]) => ({ workload, ...quote })),
      );
    }
    if (p.pricing.expires && new Date().toISOString().slice(0, 10) > p.pricing.expires)
      throw Error('Prices expired on ' + p.pricing.expires);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
