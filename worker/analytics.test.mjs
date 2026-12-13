import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { build } from 'esbuild';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Hono } from 'hono';

const temporary = await mkdtemp(join(tmpdir(), 'sandboxwars-analytics-'));
after(() => rm(temporary, { recursive: true, force: true }));
const outfile = join(temporary, 'analytics.mjs');
await build({
  entryPoints: ['worker/analytics.ts'],
  outfile,
  bundle: true,
  platform: 'node',
  format: 'esm',
});
const { apiAnalytics } = await import(pathToFileURL(outfile).href);

function harness(options = {}) {
  const points = [];
  const app = new Hono();
  app.use('/api/*', apiAnalytics());
  app.all('*', (context) => {
    if (options.error) throw new Error('private upstream error');
    if (options.cacheHit !== undefined) context.set('analyticsCacheHit', options.cacheHit);
    return context.json({ prompt: 'private response text' }, options.status ?? 200);
  });
  app.onError(() => Response.json({ error: 'Unavailable' }, { status: 503 }));
  const env = {
    ANALYTICS_ENABLED: 'true',
    API_ANALYTICS: {
      writeDataPoint(point) {
        if (options.writeFailure) throw new Error('private analytics error');
        points.push(point);
      },
    },
    ...options.env,
  };
  return {
    points,
    run: (path = '/api/evaluations', init = {}) =>
      app.fetch(new Request('https://sandboxwars.dev' + path, init), env),
  };
}

test('analytics defaults off and requires both explicit flag and dataset binding', async () => {
  for (const env of [
    { ANALYTICS_ENABLED: undefined },
    { ANALYTICS_ENABLED: 'false' },
    { ANALYTICS_ENABLED: 'TRUE' },
    { API_ANALYTICS: undefined },
  ]) {
    const h = harness({ env });
    assert.equal((await h.run()).status, 200);
    assert.equal(h.points.length, 0);
  }
});

test('records one validated event per request with stable column layout and cache metadata', async () => {
  for (const [cacheHit, value] of [
    [undefined, -1],
    [false, 0],
    [true, 1],
    ['secret-invalid-value', -1],
  ]) {
    const h = harness({ cacheHit, status: 429 });
    const response = await h.run('/api/evaluations', { method: 'POST' });
    assert.equal(response.status, 429);
    assert.deepEqual(await response.json(), { prompt: 'private response text' });
    assert.equal(h.points.length, 1);
    const point = h.points[0];
    assert.deepEqual(point.blobs, ['api_request_v1', 'evaluations', 'POST']);
    assert.deepEqual(point.indexes, ['evaluations']);
    assert.equal(point.doubles[0], 429);
    assert.ok(Number.isFinite(point.doubles[1]) && point.doubles[1] >= 0);
    assert.deepEqual(point.doubles.slice(2), [value, 1]);
  }
});

test('only allowlisted labels escape; request bodies, keys, IPs and URLs are never collected', async () => {
  const h = harness();
  await h.run('/api/user-secret?prompt=query-secret&key=query-key', {
    method: 'POST',
    headers: { Authorization: 'Bearer private-api-key', 'CF-Connecting-IP': '203.0.113.99' },
    body: 'private prompt',
  });
  assert.deepEqual(h.points[0].blobs, ['api_request_v1', 'unknown', 'POST']);
  const serialized = JSON.stringify(h.points);
  for (const secret of [
    'user-secret',
    'query-secret',
    'query-key',
    'private-api-key',
    '203.0.113.99',
    'private prompt',
    'private response text',
  ])
    assert.ok(!serialized.includes(secret));
  for (const [path, route] of [
    ['/api/health', 'health'],
    ['/api/catalog', 'catalog'],
    ['/api/interpret', 'interpret'],
    ['/api/fights', 'fights'],
    ['/api/admin/secret-id', 'admin'],
    ['/api/catalog/secret-id', 'unknown'],
  ]) {
    await h.run(path);
    assert.equal(h.points.at(-1).blobs[1], route);
  }
  await h.run('/api/health', { method: 'PROPFIND' });
  assert.equal(h.points.at(-1).blobs[2], 'OTHER');
});

test('Hono errors record final status once; telemetry failure preserves normal and error responses', async () => {
  const h = harness({ error: true });
  assert.equal((await h.run()).status, 503);
  assert.equal(h.points.length, 1);
  assert.equal(h.points[0].doubles[0], 503);
  for (const error of [false, true]) {
    const failed = harness({ writeFailure: true, error });
    const response = await failed.run();
    assert.equal(response.status, error ? 503 : 200);
    assert.deepEqual(
      await response.json(),
      error ? { error: 'Unavailable' } : { prompt: 'private response text' },
    );
  }
});

test('requests outside API middleware produce no telemetry', async () => {
  const h = harness();
  await h.run('/');
  assert.equal(h.points.length, 0);
});
