import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { build } from 'esbuild';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const temp = await mkdtemp(join(tmpdir(), 'arena-sprites-'));
after(() => rm(temp, { recursive: true, force: true }));
const outfile = join(temp, 'fighters.mjs');
await build({
  entryPoints: ['src/fighters.ts'],
  outfile,
  bundle: true,
  platform: 'node',
  format: 'esm',
  plugins: [
    {
      name: 'artwork-urls',
      setup(build) {
        build.onResolve({ filter: /\.png\?url$/ }, (args) => ({
          path: args.path,
          namespace: 'artwork',
        }));
        build.onLoad({ filter: /.*/, namespace: 'artwork' }, (args) => ({
          contents: `export default ${JSON.stringify(args.path)}`,
        }));
      },
    },
  ],
});
const { roster, sheets, fighterFrame, judgeFrames } = await import(pathToFileURL(outfile).href);
const judge = JSON.parse(await readFile('output/fighter-study/judge-jev.json', 'utf8'));

test('all roster artwork mappings have in-bounds explicit source rectangles', async () => {
  for (const [id, character] of Object.entries(roster)) {
    assert.ok(sheets[id], `${id} has an imported atlas`);
    const image = await readFile(join('output/fighter-study', character.file));
    const width = image.readUInt32BE(16),
      height = image.readUInt32BE(20);
    assert.equal(character.frames.length, 9, id);
    for (const frame of character.frames) {
      assert.ok(frame.x >= 0 && frame.y >= 0 && frame.w > 0 && frame.h > 0, id);
      assert.ok(frame.x + frame.w <= width && frame.y + frame.h <= height, id);
    }
  }
});

test('idle loops stay within clean idle cells and aftermath remains on its explicit cell', () => {
  for (const [id, character] of Object.entries(roster)) {
    const sequence = character.idleFrames ?? [0, 1, 2, 3, 4, 5];
    assert.ok(sequence.length && sequence.every((index) => index >= 0 && index <= 5), id);
    for (let tick = 0; tick < sequence.length * 2; tick++) {
      assert.equal(
        fighterFrame(character, 'idle', tick),
        character.frames[sequence[tick % sequence.length]],
        id,
      );
      assert.equal(fighterFrame(character, 'defeat', tick), character.frames[6], id);
      assert.equal(fighterFrame(character, 'victory', tick), character.frames[7], id);
    }
  }
  assert.deepEqual(roster.e2b.idleFrames, [0, 1, 2, 1]);
});

test('Jev expression props map to the six labeled atlas poses without draft blink cells', () => {
  ['neutral', 'studying', 'skeptical', 'impressed', 'deliberating', 'verdict'].forEach(
    (pose, index) => {
      assert.deepEqual(judgeFrames[pose], judge.frames[index]);
    },
  );
});
