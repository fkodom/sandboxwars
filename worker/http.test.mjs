import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { build } from 'esbuild';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

// Bundle dependencies so tests exercise the actual Hono entry point without live services.
const compiled = await mkdtemp(join(tmpdir(), 'sandboxwars-worker-test-'));
after(() => rm(compiled, { recursive: true, force: true }));
await build({
  entryPoints: ['worker/index.ts', 'worker/http.ts'],
  outdir: compiled,
  bundle: true,
  platform: 'node',
  format: 'esm',
  logLevel: 'silent',
});
await writeFile(join(compiled, 'package.json'), '{"type":"module"}');
const api = await import(pathToFileURL(join(compiled, 'http.js')).href);
const worker = (await import(pathToFileURL(join(compiled, 'index.js')).href)).default;
test('existing GET/HEAD health and method behavior are preserved', async () => {
  const env = {};
  const health = await worker.fetch(new Request('https://sandboxwars.dev/api/health'), env);
  assert.deepEqual(await health.json(), { status: 'ok', service: 'sandboxwars' });
  assert.equal(health.headers.get('Cache-Control'), 'no-store');
  const head = await worker.fetch(
    new Request('https://sandboxwars.dev/api/health', { method: 'HEAD' }),
    env,
  );
  assert.equal(await head.text(), '');
  assert.equal(
    (await worker.fetch(new Request('https://sandboxwars.dev/api/health', { method: 'POST' }), env))
      .status,
    405,
  );
});

test('retired translation route returns 404', async () => {
  const response = await worker.fetch(
    new Request('https://sandboxwars.dev/api/interpret', { method: 'POST' }),
    {},
  );
  assert.equal(response.status, 404);
});
test('equivalent IPv6 identities share a quota key and invalid IPs are rejected', () => {
  assert.equal(api.visitorIP('2001:0db8:0:0:0:0:0:1'), '[2001:db8::1]');
  for (const ip of ['bad', ':', '999.1.1.1', '01.2.3.4']) assert.equal(api.visitorIP(ip), null);
});
test('body limit counts streamed UTF-8 bytes', async () => {
  await assert.rejects(api.readBounded(new Response('éé').body, 3), api.BodyLimitError);
  assert.equal(await api.readBounded(new Response('éé').body, 4), 'éé');
});
