import type { roster } from './schema';

// House opinions. Never provider-submitted or inferred from technical evidence.
export const tiers = ['S', 'A', 'B', 'C', 'D', 'F'] as const;
export const talk = ['None', 'Reasonable', 'Annoying'] as const;
type Rating = { vibes_tier: (typeof tiers)[number]; shit_talk_penalty: 0 | 1 | 2 };
export const ratings: Record<(typeof roster)[number], Rating> = {
  archil: { vibes_tier: 'S', shit_talk_penalty: 0 },
  'prime-intellect': { vibes_tier: 'S', shit_talk_penalty: 1 },
  boat: { vibes_tier: 'S', shit_talk_penalty: 2 },
  exe: { vibes_tier: 'S', shit_talk_penalty: 0 },
  freestyle: { vibes_tier: 'A', shit_talk_penalty: 1 },
  boxd: { vibes_tier: 'A', shit_talk_penalty: 0 },
  tensorlake: { vibes_tier: 'A', shit_talk_penalty: 0 },
  modal: { vibes_tier: 'A', shit_talk_penalty: 1 },
  cloudflare: { vibes_tier: 'B', shit_talk_penalty: 1 },
  vercel: { vibes_tier: 'C', shit_talk_penalty: 2 },
  daytona: { vibes_tier: 'D', shit_talk_penalty: 0 },
  e2b: { vibes_tier: 'D', shit_talk_penalty: 0 },
  aws: { vibes_tier: 'F', shit_talk_penalty: 0 },
  gcp: { vibes_tier: 'F', shit_talk_penalty: 0 },
};
export const ratingRules = {
  vibes_S: 'S-tier vibes',
  vibes_A: 'A-tier vibes',
  vibes_B: 'B-tier vibes',
  vibes_C: 'C-tier vibes',
  vibes_D: 'D-tier vibes',
  vibes_F: 'F-tier vibes',
  talk_0: 'No shit-talk',
  talk_1: 'Reasonable shit-talk',
  talk_2: 'Annoying shit-talk',
} as const;
export const isRatingRule = (id: string): id is keyof typeof ratingRules =>
  Object.hasOwn(ratingRules, id);
export const ratingField = (rule: keyof typeof ratingRules) =>
  rule.startsWith('vibes_') ? 'vibes_tier' : 'shit_talk_penalty';
