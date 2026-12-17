import { roster, HARD_REQUIREMENTS as technicalRules } from './schema';
import { ratingRules, tiers } from './ratings';
export const HARD_REQUIREMENTS = { ...technicalRules, ...ratingRules };
import { z } from 'zod';

export const WORKLOADS = {
  rl: 'RL: repeated CPU rollout environments; GPU model training is not implicit',
  'long-agents': 'Long-running agents: sustained sessions, waiting and retained state',
  'short-agents': 'Short-running agents: frequent brief agent sessions',
  'one-shot': 'One-shot tasks: a single bounded execution',
} as const;
export const PRIORITIES = {
  'cost-efficiency': 'Commercial usage cost',
  'claimed-speed': 'Claimed speed — vendor reported',
  'workspace-recovery': 'Workspace recovery: recover files after replacement, not process memory',
  'custom-environments': 'Custom environments: runtime and dependency setup',
  'outbound-network-control': 'Outbound network control: documented policy mechanisms',
  vibes_tier: 'House vibes tier, best to worst: S, A, B, C, D, F',
  shit_talk_penalty: 'House shit-talk penalty, lower wins: 0 none, 1 reasonable, 2 annoying',
} as const;
export const MODEL = 'jev-1.13.0';
export const PROMPT_VERSION = 'matrix-v6';
export const fighterId = z
  .string()
  .refine((id) => roster.some((key) => key === id), 'Unknown fighter');
export const workload = z.enum(
  Object.keys(WORKLOADS) as [keyof typeof WORKLOADS, ...(keyof typeof WORKLOADS)[]],
);
export const priority = z.enum(
  Object.keys(PRIORITIES) as [keyof typeof PRIORITIES, ...(keyof typeof PRIORITIES)[]],
);
export const requirement = z.enum(
  Object.keys(HARD_REQUIREMENTS) as [
    keyof typeof HARD_REQUIREMENTS,
    ...(keyof typeof HARD_REQUIREMENTS)[],
  ],
);
export const distinct = <T>(values: T[]) => new Set(values).size === values.length;
export const SelectionSchema = z.strictObject({
  workload,
  priorities: z.array(priority).min(1).max(2).refine(distinct),
  hardRequirements: z
    .array(requirement)
    .max(requirement.options.length)
    .refine(distinct)
    .refine((rules) =>
      ['vibes_', 'talk_'].every(
        (prefix) => rules.filter((id) => id.startsWith(prefix)).length <= 1,
      ),
    ),
});
export type Selection = z.infer<typeof SelectionSchema>;
export const FightInputSchema = z.strictObject({
  fighterIds: z.tuple([fighterId, fighterId]).refine(distinct),
  selection: SelectionSchema,
});
export type FightInput = z.infer<typeof FightInputSchema>;
const probability = z.number().finite().min(0).max(1);
export const AnswerSchema = z.strictObject({
  type: z.literal('choice'),
  choice: z.string(),
  confidence: probability,
  probabilities: z.record(z.string(), probability),
});
export type ChoiceAnswer = z.infer<typeof AnswerSchema>;

export const PacketSchema = z.strictObject({
  fighterId,
  name: z.string(),
  plan: z.string(),
  facts: z.record(z.string(), z.union([z.number(), z.boolean(), z.string(), z.array(z.string())])),
});
const provider = z.strictObject({
  fighterId,
  name: z.string(),
  plan: z.string().optional(),
  cost: z
    .strictObject({
      benchmark: z.string(),
      monthly: z.number().nonnegative().optional(),
      detail: z.string(),
    })
    .optional(),
  vibes_tier: z.enum(tiers).optional(),
  shit_talk_penalty: z.union([z.literal(0), z.literal(1), z.literal(2)]).optional(),
  receipt: z.string().optional(),
  caveats: z.array(z.string()).optional(),
  sources: z.array(z.url({ protocol: /^https$/ })).optional(),
});
const checks = z.partialRecord(
  requirement,
  z.object({ choice: z.enum(['fits', 'fails', 'uncertain']) }),
);
// Historical snapshots may include extra policy and support fields. Strip them on read.
export const JudgeSummarySchema = z.object({
  winner: z.enum(['A', 'B', 'tie', 'neither', 'insufficient']),
  winnerFighterId: fighterId.nullable(),
  rawWinner: AnswerSchema.nullable(),
  providers: z.strictObject({ A: provider, B: provider }),
  requirements: z.strictObject({ A: checks, B: checks }),
  decision: z
    .object({
      reason: z.string(),
      review: AnswerSchema.optional(),
      feature: z.enum(['custom_images', 'network_isolation', 'egress_allowlist']).optional(),
    })
    .optional(),
  usage: z.strictObject({
    input_tokens: z.int().nonnegative(),
    output_tokens: z.int().nonnegative(),
  }),
});
export const EvaluationResponseSchema = JudgeSummarySchema.extend({
  cache: z.strictObject({
    key: z.string().regex(/^[a-f0-9]{64}$/),
    hit: z.boolean(),
    createdAt: z.iso.datetime(),
    datasetHash: z.string(),
    promptVersion: z.string(),
    model: z.string(),
    epoch: z.string(),
  }),
});
export const FightResponseSchema = EvaluationResponseSchema.extend({
  fight: z.strictObject({ id: z.uuid(), createdAt: z.iso.datetime() }),
}).refine(
  (r) =>
    r.providers.A.fighterId !== r.providers.B.fighterId &&
    r.winnerFighterId ===
      (r.winner === 'A' || r.winner === 'B' ? r.providers[r.winner].fighterId : null),
);
