import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  cinematicWinner,
  finishPose,
  fightTime,
  decisionAt,
  duration,
  energy,
  finishAt,
  sample,
  track,
} from './choreography.ts';

import { roster as cast } from '../../data/schema.ts';
test('choreography stays neutral until the verdict and ends on the correct side', () => {
  for (const first of [true, false])
    for (const id of cast)
      for (const ending of [...cast, 'tie', 'neither', 'insufficient']) {
        const keys = track(id, ending, first);
        for (const [i, [ms]] of keys.entries()) if (i) assert.ok(ms > keys[i - 1][0]);
        assert.deepEqual(sample(keys, decisionAt), sample(track(id, 'tie', first), decisionAt));
        assert.equal(energy(id, decisionAt, ending, first), 32);
        const draw = ending === 'tie' || ending === 'insufficient';
        const winner = id === ending;
        assert.equal(sample(keys, finishAt).pose, draw ? 'jab' : winner ? finishPose[id] : 'hurt');
        assert.equal(energy(id, duration, ending, first), draw || winner ? 32 : 0);
        assert.equal(sample(keys, duration).lift, 0);
      }
});

test('all new combat sheets have nine complete pose rectangles inside the atlas', async () => {
  const { readFile } = await import('node:fs/promises');
  const frames = JSON.parse(await readFile('src/arena/frames.json', 'utf8'));
  for (const id of cast) {
    if (id === 'modal' || id === 'boat') continue;
    const sheet = await readFile('src/arena/assets/' + id + '-combat.webp');
    assert.equal(sheet.toString('ascii', 8, 12), 'WEBP');
    const width = 1 + sheet.readUIntLE(24, 3),
      height = 1 + sheet.readUIntLE(27, 3);
    for (const pose of [
      'guard',
      'dash',
      'load',
      'jab',
      'kick',
      'block',
      'hurt',
      'charge',
      'upper',
    ]) {
      const [x, y, w, h, pivot] = frames[id][pose];
      assert.ok(
        x >= 3 &&
          y >= 3 &&
          w > 0 &&
          h > 0 &&
          x + w + 3 <= width &&
          y + h + 3 <= height &&
          pivot > 0 &&
          pivot < w,
        id + ' ' + pose,
      );
    }
  }
});

import { specials, fightLines } from './callouts.ts';
test('each fighter cycles through every special and win line before repeating, even across corners', () => {
  assert.equal(new Set(Object.values(specials).map((move) => move.name)).size, cast.length);
  for (const id of cast) {
    const other = cast.find((candidate) => candidate !== id);
    const calls = [],
      wins = [];
    for (let i = 0; i < 5; i++) {
      const lines = fightLines(i % 2 ? [id, other] : [other, id]).fighters[id];
      calls.push(lines.call());
      assert.equal(lines.call(), calls[i]);
      wins.push(lines.win());
    }
    assert.equal(new Set(calls.slice(0, 4)).size, 4);
    assert.equal(calls[0], calls[4]);
    assert.equal(new Set(wins.slice(0, specials[id].wins.length)).size, specials[id].wins.length);
  }
});
test('every matchup reaches impact and landing in sequence after the specials', () => {
  for (const left of cast)
    for (const right of cast) {
      if (left === right) continue;
      const pair = [left, right];
      let previous = 0;
      for (let ms = 0; ms <= 13000; ms += 10) {
        const t = fightTime(ms, pair, (id) =>
          specials[id].calls.reduce((a, b) => (a.length > b.length ? a : b)),
        );
        assert.ok(t >= previous && t - previous <= 10.001);
        previous = t;
      }
      assert.ok(previous >= duration);
    }
});

test('Boat rotates each phase separately and skipped dialogue does not consume a line', () => {
  for (const phase of ['entrance', 'hurt', 'defeat']) {
    const lines = new Set();
    for (let i = 0; i < 4; i++) {
      fightLines(['boat', 'modal']);
      const line = fightLines(['prime-intellect', 'boat']).boat[phase];
      lines.add(line());
      assert.equal(line(), line());
    }
    assert.equal(lines.size, 4);
  }
});
test('only Cloudflare and Vercel trade edge jokes, with four exchanges in each order', () => {
  for (const a of cast)
    for (const b of cast)
      if (a !== b) {
        const rivalry = [a, b].sort().join() === 'cloudflare,vercel';
        assert.equal(fightLines([a, b]).rivalry, rivalry);
        if (!rivalry) continue;
        const opening = new Set(),
          reply = new Set();
        for (let i = 0; i < 4; i++) {
          const { fighters } = fightLines([a, b]);
          opening.add(fighters[a].call());
          reply.add(fighters[b].call());
        }
        assert.equal(opening.size, 4);
        assert.equal(reply.size, 4);
      }
});
test('every special gets at least 1.9 seconds and longer lines get extra time in either slot', () => {
  for (const text of ['Ship it.', 'This service will be discontinued.']) {
    const elapsed = [0, 0];
    for (let ms = 0; ms < 8000; ms++) {
      const t = fightTime(ms, ['aws', 'gcp'], () => text);
      if (t >= 2110 && t < 2950) elapsed[0]++;
      if (t >= 3050 && t < 4060) elapsed[1]++;
    }
    assert.deepEqual(elapsed, Array(2).fill(Math.max(1900, 1100 + text.length * 36)));
  }
});

test('cinematics follow the actual winner and winning probability, including the 80% boundary', () => {
  for (const [winner, winnerFighterId] of [
    ['A', 'cloudflare'],
    ['B', 'vercel'],
    ['A', 'archil'],
    ['B', 'gcp'],
  ]) {
    const result = {
      winner,
      winnerFighterId,
      decision: { reason: 'judge' },
      rawWinner: { confidence: 0.6, probabilities: { [winner]: 0.8 } },
    };
    assert.equal(cinematicWinner(result, false), winnerFighterId);
    result.rawWinner.probabilities[winner] = 0.79;
    assert.equal(cinematicWinner(result, false), null);
    assert.equal(cinematicWinner(result, true), winnerFighterId);
    assert.equal(
      cinematicWinner({ ...result, decision: { reason: 'requirements' }, rawWinner: null }, false),
      winnerFighterId,
    );
    for (const outcome of ['neither', 'tie', 'insufficient']) {
      assert.equal(cinematicWinner({ ...result, winner: outcome }, true), null);
    }
    assert.equal(cinematicWinner({ ...result, winnerFighterId: 'boat' }, true), null);
  }
  assert.equal(cinematicWinner(null, true), null);
});
