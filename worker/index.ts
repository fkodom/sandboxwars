import { Hono } from 'hono';
import { z } from 'zod';
import { apiAnalytics, type AnalyticsVariables } from './analytics';
import { cachedPublicJson } from './edge-cache';
import { fight, fightRecord, FightIdSchema } from './fights';
import { admin } from './admin';
import { evaluate } from './evaluations';
import { MODEL, PROMPT_VERSION } from '../data/contract';
import { DATASET_HASH, getCatalog } from './catalog';
import { purgeStaleRows } from './maintenance';

export const app = new Hono<{ Bindings: Env; Variables: AnalyticsVariables }>();
app.use('*', async (context, next) => {
  context.header('Cache-Control', 'no-store');
  await next();
});
app.use('/api/*', apiAnalytics());
app.route('/api/admin', admin);
app.all('/api/health', (context) => {
  if (!['GET', 'HEAD'].includes(context.req.method))
    return context.json({ error: 'Method not allowed' }, 405, { Allow: 'GET, HEAD' });
  return context.req.method === 'HEAD'
    ? context.body(null, 200)
    : context.json({ status: 'ok', service: 'sandboxwars' });
});
app.all('/api/catalog', async (context) => {
  if (String(context.env.API_ENABLED) !== 'true') return context.json({ error: 'Not found' }, 404);
  if (!['GET', 'HEAD'].includes(context.req.method))
    return context.json({ error: 'Method not allowed' }, 405, { Allow: 'GET, HEAD' });
  if (context.req.method === 'HEAD') return context.body(null, 200);
  return cachedPublicJson(context, `catalog/${DATASET_HASH}/${MODEL}/${PROMPT_VERSION}`, 3600, () =>
    context.json(getCatalog()),
  );
});
const cacheTelemetrySchema = z.object({ cache: z.object({ hit: z.boolean() }) });
for (const [path, handler] of [
  ['/api/evaluations', evaluate],
  ['/api/fights', fight],
] as const) {
  app.all(path, async (context) => {
    const response = await handler(context.req.raw, context.env);
    if (response.ok && String(context.env.ANALYTICS_ENABLED) === 'true') {
      try {
        const result = cacheTelemetrySchema.safeParse(await response.clone().json());
        if (result.success) context.set('analyticsCacheHit', result.data.cache.hit);
      } catch {
        // Optional telemetry must never change the API response.
      }
    }
    return response;
  });
}
app.all('/api/fights/:id', (context) => {
  const id = context.req.param('id');
  const load = () => fightRecord(context.req.raw, context.env, id, 'result');
  const parsed = FightIdSchema.safeParse(id);
  if (String(context.env.API_ENABLED) !== 'true' || !parsed.success) return load();
  return cachedPublicJson(context, 'fights/' + parsed.data, 86400, load);
});
app.all('/api/fights/:id/case', (context) =>
  fightRecord(context.req.raw, context.env, context.req.param('id'), 'case'),
);
app.notFound((context) => context.json({ error: 'Not found' }, 404));
app.onError(() =>
  Response.json(
    { error: 'Service unavailable' },
    { status: 503, headers: { 'Cache-Control': 'no-store' } },
  ),
);
export default {
  fetch: app.fetch,
  // Daily Cron Trigger: drop past days' allowances and unreusable cache rows.
  scheduled(_controller, env, context) {
    context.waitUntil(purgeStaleRows(env));
  },
} satisfies ExportedHandler<Env>;
