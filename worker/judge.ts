import { z } from 'zod';
import {
  FightInputSchema,
  JudgeSummarySchema,
  MODEL,
  PROMPT_VERSION,
  WORKLOADS,
  PRIORITIES,
  HARD_REQUIREMENTS,
} from '../data/contract';
import type { FightInput, PacketSchema } from '../data/contract';
import type { Profile } from '../data/schema';
import { ratings, tiers, ratingField, isRatingRule } from '../data/ratings';
import { estimate, assumptions } from '../data/cost';
import { PROVIDERS, DATASET_HASH } from './catalog';
export { MODEL, PROMPT_VERSION, DATASET_HASH };
export const MAX_JUDGE_RESPONSE_BYTES = 65536;
export type NormalizedSelection = FightInput;
export function normalizeSelection(input: unknown) {
  const result = FightInputSchema.parse(input);
  result.fighterIds.sort();
  result.selection.hardRequirements.sort();
  result.selection.priorities.sort();
  return result;
}
type Packet = z.infer<typeof PacketSchema>;
type Rule = keyof typeof HARD_REQUIREMENTS;
const featureKey = (rule: Rule) =>
  rule === 'memory_snapshot_or_live_resume' ? 'memory_snapshots' : rule;
function packet(p: Profile, selection: FightInput['selection'], date: string): Packet {
  const { workload, priorities, hardRequirements } = selection;
  const cost = priorities.includes('cost-efficiency') ? estimate(p, selection, date) : null;
  const facts: Packet['facts'] = {};
  const add = (...keys: (keyof Profile['features'])[]) => {
    for (const key of keys) facts[key] = p.features[key];
  };
  const rating = ratings[p.id as keyof typeof ratings];
  for (const rule of hardRequirements) {
    if (isRatingRule(rule)) {
      const key = ratingField(rule);
      facts[key] = rating[key];
    } else add(rule === 'memory_snapshot_or_live_resume' ? 'memory_snapshots' : rule);
  }
  if (workload === 'long-agents') {
    add('pause_resume', 'persistent_filesystem');
    facts.max_session_hours = cost?.duration ?? p.limits.max_session_hours;
  }
  if (workload === 'rl' || workload === 'short-agents')
    facts.max_concurrency = cost?.concurrency ?? p.limits.max_concurrency;
  for (const priority of priorities) {
    switch (priority) {
      case 'vibes_tier':
      case 'shit_talk_penalty':
        facts[priority] = rating[priority];
        break;
      case 'cost-efficiency':
        Object.assign(facts, cost!.facts, { benchmark: assumptions(workload) });
        break;
      case 'claimed-speed':
        facts.startup_claim = p.startup_claim;
        break;
      case 'workspace-recovery':
        add('filesystem_snapshots', 'persistent_filesystem', 'pause_resume');
        break;
      case 'custom-environments':
        add('custom_images');
        break;
      case 'outbound-network-control':
        add('network_isolation', 'egress_allowlist');
        break;
    }
  }
  return { fighterId: p.id, name: p.product, plan: cost?.plan ?? p.plan, facts };
}
export function buildJudgeRequest(
  input: NormalizedSelection,
  date = new Date().toISOString().slice(0, 10),
) {
  const {
    fighterIds: [a, b],
    selection: s,
  } = normalizeSelection(input);
  const providers = { A: packet(PROVIDERS[a], s, date), B: packet(PROVIDERS[b], s, date) };
  return {
    model: MODEL,
    state: {
      scenario: {
        workload: WORKLOADS[s.workload],
        priorities: Object.fromEntries(s.priorities.map((k) => [k, PRIORITIES[k]])),
        requirements: Object.fromEntries(s.hardRequirements.map((k) => [k, HARD_REQUIREMENTS[k]])),
        priorityWeights: 'equal',
      },
      providers,
    },
    questions: {
      winner: {
        type: 'choice',
        instructions:
          'Which provider best fits the workload and stated priorities? Both qualify. Compare only supplied differences. Monthly USD includes required fees, lower is better. Startup claims may measure different operations.',
        criteria: { A: providers.A.name, B: providers.B.name },
      },
    },
  };
}
export type JudgeRequest = ReturnType<typeof buildJudgeRequest>;
// Preserve the full comparison for local rules, cache identity and the case file.
// Jev already sees names in the choices and requirements in the scenario.
export function modelRequest(request: JudgeRequest) {
  const {
    scenario,
    providers: { A, B },
  } = request.state;
  const priorities = { ...scenario.priorities };
  const compareWorkload =
    !('cost-efficiency' in priorities) && Object.keys(priorities).length === 1;
  if ('cost-efficiency' in priorities && !costDirection(A, B)) delete priorities['cost-efficiency'];
  const selected = new Set(
    Object.keys(priorities).flatMap((k) => dimensions[k as keyof typeof dimensions]),
  );
  const select = (side: Packet) => ({
    facts: Object.fromEntries(
      Object.entries(side.facts).filter(
        ([key]) => (compareWorkload || selected.has(key)) && A.facts[key] !== B.facts[key],
      ),
    ),
  });
  const requirements = { ...scenario.requirements };
  delete requirements.free_tier;
  return {
    ...request,
    state: {
      scenario: { ...scenario, priorities, requirements },
      providers: { A: select(A), B: select(B) },
    },
  };
}
const probability = z.number().min(0).max(1);
const responseSchema = z.strictObject({
  model: z.literal(MODEL),
  answers: z.strictObject({
    winner: z
      .strictObject({
        type: z.literal('choice'),
        choice: z.enum(['A', 'B']),
        confidence: probability,
        probabilities: z.strictObject({ A: probability, B: probability }),
      })
      .refine(
        ({ choice, probabilities: p }) =>
          Math.abs(p.A + p.B - 1) <= 0.01000001 && p[choice] >= Math.max(p.A, p.B),
      ),
  }),
  usage: JudgeSummarySchema.shape.usage,
});
export type JudgeResponse = z.infer<typeof responseSchema>;
export function validateJudgeResponse(value: unknown) {
  return responseSchema.parse(value);
}

export function needsReview(response: JudgeResponse) {
  const { choice, probabilities } = response.answers.winner;
  return probabilities[choice] < 0.65;
}

export function reverseJudgeRequest(request: JudgeRequest): JudgeRequest {
  const { A, B } = request.state.providers;
  return {
    ...request,
    state: { ...request.state, providers: { A: B, B: A } },
    questions: { winner: { ...request.questions.winner, criteria: { A: B.name, B: A.name } } },
  };
}

function checks(packet: Packet, rules: Rule[]) {
  return Object.fromEntries(
    rules.map((rule) => {
      const value = isRatingRule(rule)
        ? String(packet.facts[ratingField(rule)]) === rule.split('_')[1]
        : packet.facts[featureKey(rule)];
      return [rule, { choice: value === true ? 'fits' : 'fails' }];
    }),
  );
}
const costKeys = new Set(['estimated_monthly_usd', 'calculation', 'benchmark', 'cost_unavailable']);
function receipt(p: Packet) {
  const profile = PROVIDERS[p.fighterId];
  const { pricing, evidence } = profile;
  const sources = evidence.sources;
  const f = p.facts;
  const cost =
    typeof f.benchmark === 'string'
      ? {
          benchmark: f.benchmark,
          ...(typeof f.estimated_monthly_usd === 'number'
            ? { monthly: f.estimated_monthly_usd }
            : {}),
          detail: String(f.cost_unavailable ?? f.calculation),
        }
      : undefined;
  const relevant = sources.filter((s) =>
    s.fields.some((field) => Object.hasOwn(p.facts, field.split('.').at(-1)!)),
  );
  return {
    fighterId: p.fighterId,
    name: p.name,
    plan: p.plan,
    cost,
    vibes_tier: f.vibes_tier,
    shit_talk_penalty: f.shit_talk_penalty,
    receipt: [
      p.facts.startup_claim && 'Startup · ' + p.facts.startup_claim,
      ...Object.entries(p.facts)
        .filter(
          ([key]) =>
            !costKeys.has(key) &&
            key !== 'startup_claim' &&
            key !== 'vibes_tier' &&
            key !== 'shit_talk_penalty',
        )
        .map(
          ([key, value]) =>
            key.replaceAll('_', ' ') +
            ' · ' +
            (value === true ? 'yes' : value === false ? 'no' : value),
        ),
    ]
      .filter(Boolean)
      .join(' / '),
    caveats: relevant
      .filter((s) =>
        s.fields.some(
          (field) => field.startsWith('features.') && Object.hasOwn(p.facts, field.slice(9)),
        ),
      )
      .map((s) => s.note),
    sources: [...new Set([...relevant.map((s) => s.url), ...(cost ? pricing.sources : [])])],
  };
}
// Compare rounded cents so a difference of exactly 5% is a draw in either order.
function costDirection(a: Packet, b: Packet) {
  const x = Math.round(Number(a.facts.estimated_monthly_usd) * 100);
  const y = Math.round(Number(b.facts.estimated_monthly_usd) * 100);
  return Math.abs(x - y) * 100 <= 5 * Math.min(x, y) ? 0 : Math.sign(y - x);
}
const dimensions = {
  vibes_tier: ['vibes_tier'],
  shit_talk_penalty: ['shit_talk_penalty'],
  'workspace-recovery': ['filesystem_snapshots', 'persistent_filesystem', 'pause_resume'],
  'custom-environments': ['custom_images'],
  'outbound-network-control': ['network_isolation', 'egress_allowlist'],
  'claimed-speed': ['startup_claim'],
  'cost-efficiency': ['estimated_monthly_usd'],
};
const flags = ['custom_images', 'network_isolation', 'egress_allowlist'] as const;
function localDecision(a: boolean, b: boolean, request: JudgeRequest) {
  if (!a || !b) return { winner: a ? 'A' : b ? 'B' : 'neither', reason: 'requirements' };
  const {
    providers: { A, B },
    scenario,
  } = request.state;
  const priorities = Object.keys(scenario.priorities) as (keyof typeof dimensions)[];
  const cost = priorities.includes('cost-efficiency');
  if (cost && (A.facts.cost_unavailable || B.facts.cost_unavailable))
    return { winner: 'insufficient', reason: 'unpriced' };
  if (
    cost ||
    priorities.length > 1 ||
    priorities.includes('vibes_tier') ||
    priorities.includes('shit_talk_penalty')
  ) {
    const leads = new Set<number>();
    for (const key of priorities.flatMap((k) => dimensions[k])) {
      const x = A.facts[key],
        y = B.facts[key];
      if (x === y) continue;
      if (key === 'vibes_tier') {
        leads.add(
          Math.sign(
            tiers.indexOf(y as (typeof tiers)[number]) - tiers.indexOf(x as (typeof tiers)[number]),
          ),
        );
      } else if (key === 'shit_talk_penalty') {
        leads.add(Math.sign(Number(y) - Number(x)));
      } else if (key === 'estimated_monthly_usd') {
        const lead = costDirection(A, B);
        if (lead) leads.add(lead);
      } else if (typeof x === 'boolean' && typeof y === 'boolean') leads.add(x ? 1 : -1);
      else return null;
    }
    if (!leads.size) return { winner: 'tie', reason: cost ? 'cost-tie' : 'equal' };
    if (leads.size === 1)
      return {
        winner: leads.has(1) ? 'A' : 'B',
        reason: priorities.length > 1 ? 'dominance' : cost ? 'cost' : priorities[0],
      };
    return null;
  }
  const keys = new Set([...Object.keys(A.facts), ...Object.keys(B.facts)]);
  const differences = [...keys].filter(
    (key) => JSON.stringify(A.facts[key]) !== JSON.stringify(B.facts[key]),
  );
  if (!differences.length) return { winner: 'tie', reason: 'equal' };

  const feature = flags.find((key) => key === differences[0]);
  if (
    differences.length === 1 &&
    priorities.length === 1 &&
    feature &&
    priorities[0] ===
      (feature === 'custom_images' ? 'custom-environments' : 'outbound-network-control') &&
    typeof A.facts[feature] === 'boolean' &&
    typeof B.facts[feature] === 'boolean'
  ) {
    return { winner: A.facts[feature] ? 'A' : 'B', reason: 'feature', feature };
  }
  return null;
}
export function summarizeJudge(
  request: JudgeRequest,
  response?: JudgeResponse,
  reversed?: JudgeResponse,
) {
  const {
    scenario,
    providers: { A, B },
  } = request.state;
  const rules = Object.keys(scenario.requirements) as Rule[];
  const requirements = { A: checks(A, rules), B: checks(B, rules) };
  const qualifies = (side: 'A' | 'B') =>
    Object.values(requirements[side]).every((check) => check.choice === 'fits');
  const local = localDecision(qualifies('A'), qualifies('B'), request);
  if (!local && !response) return null;
  const rawWinner = local ? null : response!.answers.winner;
  // Normalize the second ballot back to the original provider labels for replay.
  const second = reversed?.answers.winner;
  const review = second && {
    ...second,
    choice: second.choice === 'A' ? 'B' : 'A',
    probabilities: { A: second.probabilities.B, B: second.probabilities.A },
  };
  const split = review && review.choice !== rawWinner?.choice;
  const winner = local?.winner ?? (split ? 'insufficient' : rawWinner!.choice);
  return JudgeSummarySchema.parse({
    winner,
    winnerFighterId: winner === 'A' ? A.fighterId : winner === 'B' ? B.fighterId : null,
    rawWinner,
    providers: { A: receipt(A), B: receipt(B) },
    requirements,
    decision: local ?? { reason: split ? 'split' : 'judge', review },
    usage: {
      input_tokens: (response?.usage.input_tokens ?? 0) + (reversed?.usage.input_tokens ?? 0),
      output_tokens: (response?.usage.output_tokens ?? 0) + (reversed?.usage.output_tokens ?? 0),
    },
  });
}
const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;
export function canonical(value: unknown): string {
  if (
    value === null ||
    typeof value === 'string' ||
    typeof value === 'boolean' ||
    (typeof value === 'number' && Number.isFinite(value))
  )
    return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (record(value))
    return `{${Object.keys(value)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonical(value[k])}`)
      .join(',')}}`;
  throw new Error('Invalid canonical value');
}
export async function judgeCacheKey(request: JudgeRequest, epoch: string): Promise<string> {
  const bytes = new TextEncoder().encode(
    canonical({ dataset: DATASET_HASH, prompt: PROMPT_VERSION, epoch, request }),
  );
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('');
}
