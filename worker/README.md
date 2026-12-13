# Sandbox Wars API

Hono handles the Worker API. Drizzle ORM and Kit are pinned by the lockfile to
`1.0.0-rc.6`, using the D1 adapter. Zod validates visitor inputs, Jev responses,
cached records and structured result/catalog outputs.

The default configuration uses local D1 and enables deterministic comparisons.
Administration and analytics are disabled. Jev calls require
a server-side secret. Only enable those paths in a trusted environment.
The checked-in D1 identifier is a placeholder.

## Routes

| Route                      | Purpose                                                                                |
| -------------------------- | -------------------------------------------------------------------------------------- |
| `GET /api/health`          | Health check; also supports HEAD                                                       |
| `GET /api/catalog`         | Allowed fighters, workloads, priorities and requirements; API flag required            |
| `POST /api/evaluations`    | Check requirements locally or reuse or store a Jev pick. Requires API flag             |
| `GET /api/fights/:id`      | A recorded fight's stored result and normalized input, for shared links                |
| `GET /api/fights/:id/case` | Full comparison before local rules and prompt filtering; 410 once the research changes |

Example evaluation body:

```json
{
  "fighterIds": ["modal", "boat"],
  "selection": {
    "workload": "rl",
    "priorities": ["cost-efficiency"],
    "hardRequirements": ["filesystem_snapshots"]
  }
}
```

Use catalog IDs. Select one workload, one or two equally important priorities,
and zero or more requirements. Numeric durations, region constraints, unequal
priority weights and arbitrary custom requirements are not supported by this
contract. Quick picks populate these selectors locally and can be edited before a fight.

Requests are limited to 8 KiB.
Unknown keys, selectors, duplicate requirements/priorities, and self-matchups are
rejected before inference. Jev responses are bounded to 64 KiB with an 8-second
timeout and no automatic retry.

## How a fight is decided

The Worker checks hard requirements against the [product matrix](../data/README.md). A provider qualifies when it documents every required feature. A sole qualifier wins. If both miss a requirement the result is `neither`. These decisions make zero inference calls and return `rawWinner: null`. Free tier checks ongoing free access separately from commercial cost. Trials and promotional credits do not qualify. Each price names its plan. Product features may require a different tier.

For Cost, the Worker reads the reviewed USD total for the selected [benchmark](../data/benchmarks.json). The first matching requirement override takes precedence. [Scenario instructions](../data/CONTRIBUTING.md) cover recurring allowances, minimums and upgrade plans. Cost-only comparisons settle locally. Prices within 5% of the cheaper estimate tie. An unavailable or expired quote or a capacity mismatch produces a no contest after requirements. Submitted arithmetic is displayed on the receipt and excluded from model prompts.

With two priorities, a fighter wins locally if it leads on at least one selected fact and loses on none. Equal facts draw. With one non-cost priority, identical facts draw and a single custom image, network isolation or allowlist difference can decide the winner. Other comparisons use one binary Choice. Jev receives differing facts and comparable monthly totals. The case file retains the plan, cost inputs and applicable limits. Below 65% winning probability, Jev votes again with providers and labels reversed. Disagreement yields a split decision. Both calls count toward quota and the complete result is cached together.

Shared links read stored verdicts without inference. Earlier fights retain outcomes and historical answer probabilities. The new card omits obsolete independent support votes. The case route rebuilds the current comparison and returns 410 after the dataset changes.

## Cache and rate limit

The Worker caches successful public GET responses at the edge. Recorded fights
use the fight ID for 24 hours. The catalog uses the dataset hash, model and
prompt version for one hour, so a provider update switches keys on deploy.
Bump the cache path version in `edge-cache.ts` for incompatible response changes.
Clients still receive `no-store`. Case files always check the current dataset.
Submissions, admin endpoints and errors bypass edge storage.

D1 stores the normalized selection, exact judging request, raw validated response,
versions and creation time. Its primary key hashes the canonical judging request,
global launch-provider dataset hash, prompt version, pinned model and
`EVALUATION_CACHE_EPOCH`. Pair order and equal-priority/requirement ordering are
canonicalized, so visual left/right changes reuse the same judgment.

Run `npm run catalog:generate` after provider research changes. The build runs
`catalog:check` and fails if the generated Worker catalog is stale. Any change to
any of the active profiles changes the global dataset version and bypasses all
old evaluations. CSS/artwork changes do not invalidate evaluations. Bump the
cache epoch for a manual reset. A daily Cron Trigger (04:00 UTC,
`worker/maintenance.ts`) deletes cache rows the judge can no longer reuse (another
dataset, prompt, model or epoch) and past days' allowance rows, in batches. Fight
records are kept: shared links read them, and case files never read the cache.

Uncached evaluations requiring Jev use the native 10-per-60-second IP rate
limit via the edge-supplied `CF-Connecting-IP`. Quick picks, deterministic
results and cache hits need no inference quota or Jev secret.
The native limit is approximate and location-scoped, so each admitted
paid call also spends one of `JEV_DAILY_LIMIT` (100) daily allowances per visitor,
counted exactly in D1's `jev_usage` table under a day-salted SHA-256 of the IP (raw
IPs are never stored). Past the limit, both routes return 429 with `Retry-After`
set to the next midnight UTC; cached fights keep working. A missing or invalid
limit, or a storage failure, returns 503 before a paid call. Invalid responses
and upstream failures never become reusable cache entries.

Concurrent misses can make duplicate Jev calls. A unique-key insert preserves
the first valid persisted result, which all successful callers then return. This
deliberately avoids a Durable Object coordinator; it is not exactly-once inference.

## Development and migrations

```sh
npm run catalog:generate
npm run db:generate
npm run db:migrate:local
npm run format
npm run lint
npm test
npm run build
```

Drizzle RC generates timestamped directories under `drizzle/`. The generation
script preserves that metadata and mirrors SQL into flat `migrations/` for
Wrangler's migration runner. Commit both directories; do not edit already applied
migrations. Local migrations have been exercised with Wrangler D1. Route tests
also execute the generated SQL and Drizzle queries against SQLite, with mocked
Jev transport and rate-limit bindings.

Before a separate deployment: provision D1, replace the placeholder ID, apply
migrations remotely, set `TYPESAFE_API_KEY` as a Worker secret, verify the native
rate-limit namespace, and explicitly enable the desired API flags. No deployment,
remote provisioning, remote migration or new paid inference is performed by the
tests/build. Oxfmt/Oxlint scripts currently cover the Worker and API tooling;
generated catalog and migration metadata are excluded.

## Analytics and management

`ANALYTICS_ENABLED=false` and `ADMIN_ENABLED=false` keep the new integrations off
by default. `API_ANALYTICS` targets the Cloudflare Analytics Engine dataset
`sandboxwars_local`. Request telemetry includes an allowlisted route and method,
HTTP status, latency and cache-hit indicator. It excludes IPs, natural-language
prompts, authorization headers, query strings and raw errors. Collection failures
do not fail API requests. The dataset is created on the first write after deploy;
local development does not confirm cloud ingestion.

The event layout is `blob1=api_request_v1`, `blob2=route`, `blob3=method`;
`double1=status`, `double2=latency_ms`, `double3=cache_hit` (-1 unknown, 0 miss,
1 hit), `double4=request_count`; `index1=route`. Use sampling-weighted queries, e.g.
`SUM(_sample_interval * double4)` for estimated request count. Analytics Engine
is operational telemetry, not the source of truth for win/loss records.

For page visits and Web Vitals, enable Cloudflare Web Analytics for sandboxwars.dev
in the dashboard. Use automatic injection, or choose manual installation and set
the public `CF_WEB_ANALYTICS_TOKEN` at build time (see `.env.example`). The optional
Vite plugin injects the official beacon only in builds with a valid site token.
Do not use both automatic and manual injection. No site token is configured here;
this change does not activate production analytics.

Set `ADMIN_API_KEY` as a separate strong random Worker secret and enable
`ADMIN_ENABLED` to use the management routes. Send it as `Authorization: Bearer
<key>` from a trusted management client; never put it in the visitor frontend,
URL, or browser storage. Missing configuration fails closed. Rotate the key by
replacing the secret. All management responses are `no-store`.

- `GET /api/admin/summary`: fight totals and per-fighter wins, losses, ties and
  inconclusive records, including fighters with no appearances.
- `GET /api/admin/fights`: a bounded recent-fights list with cursor pagination.
- `DELETE /api/admin/evaluations/:cacheKey`: evict a specific cached judgment;
  historical fight records remain intact.

## Recording fights

The visitor fight flow should use `POST /api/fights` with the same body as
`/api/evaluations` and an `Idempotency-Key` UUID generated once per intentional
fight. Reuse that key for network retries. Each successful new submission records
one fight, even when the judgment came from cache. A retry with the same key and
canonical request returns the original result without adding a second record;
reusing a key for different selections returns 409. `/api/evaluations` remains
an uncounted evaluation endpoint for previews and diagnostics.

Fight history stores the normalized selectors, provider identities, outcome and
validated result snapshot, with evidence/version metadata. It does not store IPs. Cache invalidation or eviction does not rewrite
past fights. Ties and inconclusive outcomes do not add losses. Results depend on
visitor-selected workloads and requirements; these records measure played
matchups, not a universal provider ranking or unique human votes.

New fights have a separate native 10-per-minute IP allowance, including cached
fights. Idempotent retries bypass that allowance. Only fresh model calls consume the
shared inference allowance. These approximate limits reduce casual spam; they do
not guarantee one person/one vote. The public record/leaderboard UI is deferred.
