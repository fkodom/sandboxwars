import type { FightResult } from './api';

const lines = {
  winner: [
    'I have seen enough. Ship it.',
    'LGTM. Merging without a second reviewer.',
    'You may now update your LinkedIn headline.',
    'The belt is yours. The egress bill is also yours.',
    'Please collect your Series A at the door.',
    'Put this on your homepage. In context, ideally.',
    'A crushing blow to someone’s comparison page.',
    'I expect a very normal thread about this.',
    'Congratulations. You’re the production dependency now.',
    'My ruling is final until the next pricing update.',
  ],
  tie: [
    'Same energy. Different landing pages.',
    'Congrats. You both get to claim #1.',
    'Two winners. One very confused procurement team.',
  ],
  neither: [
    'Double 404. Try fewer requirements.',
    'Both failed the vibe check. And the actual check.',
    'Nobody ships today.',
  ],
  split: [
    'I asked for a second opinion. I disagreed with myself.',
    'Merge conflict. I’m going to lunch.',
    'My other brain cell filed a dissent.',
  ],
  unknown: [
    'I plead the fifth decimal place.',
    'This one’s going in the backlog.',
    'Have you tried contacting sales?',
  ],
};

// Stable on replay, independent of the cached decision.
export function judgeLine(result: FightResult) {
  const pool = result.winnerFighterId
    ? lines.winner
    : result.winner === 'tie'
      ? lines.tie
      : result.winner === 'neither'
        ? lines.neither
        : result.decision?.reason === 'split'
          ? lines.split
          : lines.unknown;
  return pool[parseInt(result.fight.id.slice(-8), 16) % pool.length];
}
