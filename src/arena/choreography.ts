// Positions are distances from center in standing fighter heights. Negative crosses center.
import type { roster } from '../../data/schema';

export type Star = (typeof roster)[number];

export type Ending = Star | 'tie' | 'neither' | 'insufficient';
export const decisionAt = 4400;
export const finishAt = 5520;
export const duration = 7860;
export const landingAt = 6060;
export function readingTime(text: string) {
  return Math.max(1800, 1100 + text.length * 36);
}

// Map wall time to the original keyframes. A longer special must not shift later contact poses.
export function fightTime(elapsed: number, pair: [Star, Star], call: (id: Star) => string) {
  let t = elapsed;
  if (pair.includes('boat')) {
    // Give the opening boast room before the first hit.
    if (t < 2000) return (t * 1300) / 2000;
    t -= 700;
  }
  for (const [i, start, span] of [
    [0, 2110, 840],
    [1, 3050, 1010],
  ] as const) {
    if (t <= start) break;
    const id = pair[i];
    const length = Math.max(
      readingTime(call(id)),
      id === 'archil' ? 2250 : id === 'exe' ? 2050 : 1900,
    );
    if (t < start + length) return start + ((t - start) * span) / length;
    t -= length - span;
  }
  return t;
}
export const finishPose: Record<Star, 'upper' | 'jab' | 'kick'> = {
  archil: 'kick',
  aws: 'jab',
  boat: 'upper',
  boxd: 'upper',
  cloudflare: 'jab',
  daytona: 'kick',
  e2b: 'kick',
  exe: 'jab',
  freestyle: 'kick',
  gcp: 'jab',
  modal: 'upper',
  'prime-intellect': 'jab',
  tensorlake: 'upper',
  vercel: 'kick',
};
export const impacts = [910, 1300, 1810, 2600, 3470, 3630, 3790, finishAt];
type Pose = 'guard' | 'dash' | 'load' | 'jab' | 'kick' | 'block' | 'hurt' | 'charge' | 'upper';
type Key = [ms: number, pose: Pose, distance: number, lift?: number];
const counter: Key[] = [
  [0, 'guard', 0.9],
  [450, 'guard', 0.9],
  [680, 'block', 0.68],
  [910, 'block', 0.44],
  [1010, 'block', 0.44],
  [1150, 'guard', 0.55],
  [1300, 'hurt', 0.36],
  [1380, 'hurt', 0.36],
  [1530, 'charge', 0.76],
  [1640, 'dash', 0.65],
  [1740, 'load', 0.33],
  [1810, 'kick', 0.23],
  [1950, 'kick', 0.23],
  [2150, 'guard', 0.73],
  [2400, 'block', 0.74],
  [2600, 'hurt', 0.74],
  [2700, 'hurt', 0.74],
  [2890, 'hurt', 0.94, 0.15],
  [3050, 'charge', 0.88],
  [3210, 'upper', 0.8, 0.1],
  [3450, 'upper', 0.8, 0.19],
  [3750, 'upper', 0.8],
  [3980, 'charge', 0.8],
  [4140, 'guard', 0.83],
];
const opener: Key[] = [
  [0, 'guard', 0.9],
  [400, 'charge', 0.9],
  [600, 'dash', 0.8],
  [820, 'load', 0.32],
  [910, 'jab', 0.22],
  [1010, 'jab', 0.22],
  [1170, 'load', 0.36],
  [1300, 'kick', 0.31],
  [1420, 'kick', 0.31],
  [1570, 'guard', 0.58],
  [1710, 'block', 0.5],
  [1810, 'hurt', 0.44],
  [1910, 'hurt', 0.44],
  [2120, 'charge', 0.86],
  [2300, 'upper', 0.8],
  [2500, 'upper', 0.78],
  [2760, 'guard', 0.79],
  [3170, 'guard', 0.8],
  [3390, 'block', 0.81],
  [3470, 'block', 0.82],
  [3630, 'hurt', 0.85],
  [3710, 'block', 0.88],
  [3790, 'hurt', 0.89],
  [3970, 'charge', 0.91],
  [4140, 'guard', 0.83],
];
const windup: Key[] = [
  [decisionAt, 'guard', 0.83],
  [4660, 'charge', 0.9],
  [4940, 'charge', 0.9],
  [5030, 'dash', 0.84],
  [5340, 'load', 0.29],
  [5480, 'load', 0.24],
];
function finisher(id: Star): Key[] {
  const pose = finishPose[id];
  const gap = pose === 'upper' ? 0.1 : 0.29;
  return [
    [finishAt, pose, gap],
    [5620, pose, gap],
    [5790, pose, 0.35, pose === 'upper' ? 0.14 : 0],
    [5910, 'load', 0.5],
    [6000, 'guard', 0.59],
    [6230, 'guard', 0.65],
  ];
}
const knockback: Key[] = [
  [finishAt, 'hurt', 0.25],
  [5620, 'hurt', 0.25],
  [landingAt, 'hurt', 0.74],
];
const clash: Key[] = [
  [finishAt, 'jab', 0.3],
  [5650, 'jab', 0.3],
  [5880, 'block', 0.69, 0.12],
  [6090, 'guard', 0.8],
];
export function track(id: Star, ending: Ending, first: boolean): Key[] {
  const finish =
    ending === id
      ? finisher(id)
      : ending === 'tie' || ending === 'insufficient'
        ? clash
        : knockback;
  return [...(first ? opener : counter), ...windup, ...finish];
}
export function sample(keys: Key[], t: number) {
  let i = keys.length - 1;
  while (i > 0 && keys[i][0] > t) i--;
  const [start, pose, d, y = 0] = keys[Math.max(0, i)];
  const [end, , next, h = 0] = keys[i + 1] ?? [start + 1, pose, d, y];
  const p = Math.min(1, Math.max(0, (t - start) / (end - start)));
  if (pose === 'hurt' && start === 5620)
    return { pose, distance: d + (next - d) * (1 - (1 - p) ** 2), lift: 0.94 * p * (1 - p) };
  return { pose, distance: d + (next - d) * p, lift: y + (h - y) * p };
}
// Arcade meters are choreography only. They never feed back into the provider comparison.
export function energy(id: Star, t: number, ending: Ending, first: boolean) {
  if (t >= finishAt) return ending === id || ending === 'tie' || ending === 'insufficient' ? 32 : 0;
  if (id === 'e2b' && t >= (first ? 2300 : 3150) && t < (first ? 3470 : 4200)) return 100;
  return first
    ? t < 1810
      ? 100
      : t < 3470
        ? 68
        : t < 3630
          ? 62
          : t < 3790
            ? 47
            : 32
    : t < 910
      ? 100
      : t < 1300
        ? 94
        : t < 2600
          ? 68
          : 32;
}

export const finishers = {
  vercel: {
    title: 'VENDOR LOCK-IN',
    quote: 'You can leave whenever you want.',
    cues: [850, 1640, 2350],
  },
  cloudflare: {
    title: 'JUST A MOMENT…',
    quote: 'One more check. Promise.',
    cues: [485, 915, 1345, 1775, 2205],
  },
  gcp: {
    title: 'SUNSET CLAUSE',
    quote: 'Thank you for being an early adopter.',
    cues: [540, 1260, 2170],
  },
  archil: {
    title: 'FORCE UNMOUNT',
    quote: 'It’s safe to remove you now.',
    cues: [610, 1090, 1720, 2430],
  },
} as const;
export type FeaturedWinner = keyof typeof finishers;
export function featuredWinner(id: string | null): id is FeaturedWinner {
  return id !== null && Object.hasOwn(finishers, id);
}

// A presentation choice only. Never re-score the fight to get a finisher.
export function cinematicWinner(
  result: Pick<
    import('./api').FightResult,
    'winnerFighterId' | 'winner' | 'decision' | 'rawWinner'
  > | null,
  showboat: boolean,
): FeaturedWinner | null {
  if (!result || !featuredWinner(result.winnerFighterId)) return null;
  const { winner, decision, rawWinner, winnerFighterId } = result;
  if (winner !== 'A' && winner !== 'B') return null;
  return showboat ||
    decision?.reason === 'requirements' ||
    (rawWinner?.probabilities[winner] ?? 0) >= 0.8
    ? winnerFighterId
    : null;
}
export const cinematicAt = landingAt - 90;
export const revealAt = 3170;
export const cinematicDuration = 5720;
