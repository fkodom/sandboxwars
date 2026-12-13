import { profiles, DATASET_HASH } from './catalog.generated';
import { WORKLOADS, PRIORITIES, HARD_REQUIREMENTS, MODEL, PROMPT_VERSION } from '../data/contract';
import type { Profile } from '../data/schema';
export { DATASET_HASH } from './catalog.generated';
export { WORKLOADS, PRIORITIES, HARD_REQUIREMENTS };
export const PROVIDERS = profiles as unknown as Record<string, Profile>;

function tape(value: string | boolean | number) {
  if (value === 'unknown') return { status: 'unknown', value: null };
  return {
    status: 'documented',
    value: value === true ? 'Yes' : value === false ? 'No' : String(value),
  };
}
export function getCatalog() {
  return {
    datasetHash: DATASET_HASH,
    promptVersion: PROMPT_VERSION,
    model: MODEL,
    providers: Object.values(PROVIDERS).map((p) => ({
      fighterId: p.id,
      name: p.product,
      productScope: p.product,
      tape: {
        network_isolation: tape(p.features.network_isolation),
        snapshots: tape(p.features.filesystem_snapshots),
        gpu_availability: tape(p.features.gpu),
        max_session_duration: tape(
          typeof p.limits.max_session_hours === 'number'
            ? `${p.limits.max_session_hours} h`
            : p.limits.max_session_hours,
        ),
        plan: tape(p.plan),
      },
    })),
    workloads: WORKLOADS,
    priorities: PRIORITIES,
    hardRequirements: HARD_REQUIREMENTS,
    priorityWeights: 'equal',
    maxPriorities: 2,
  };
}
