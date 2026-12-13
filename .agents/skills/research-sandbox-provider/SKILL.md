---
name: research-sandbox-provider
description: Research official sandbox documentation and prepare one validated Sandbox Wars provider JSON profile or a focused correction.
---

# Research a provider

Read [the field guide](../../../data/CONTRIBUTING.md) and inspect the existing profile under `data/matrix`. For a new product copy `data/matrix/daytona.json` to `data/candidates/<id>.json` and replace every example field. Keep the JSON Schema reference. Do not add artwork or activate a candidate unless requested.

Check the product website, pricing tables and official docs. For ambiguous features, double-check the SDK or REST API. Record documented support as true and otherwise false. Cite what you checked and note plan or region restrictions. Preserve unchanged facts when making a targeted correction. Use separate dates for reviewed billing and evidence.

## Price the four scenarios

Read [benchmarks.json](../../../data/benchmarks.json) for the current version, rates of activity, disk size, exchange rate and workloads. Copy the version into `pricing.benchmark_version`. In `pricing.scenarios`, supply `one-shot`, `short-agents`, `long-agents` and `rl`. Each is a separate month with all recurring allowances available.

1. For each workload, find the cheapest eligible public commercial plan that can run the full month. Check machine sizes, session length, concurrency and starts. Compare upgrades even when the entry plan technically fits.
2. Compute the bill independently. Convert physical cores, GB and GiB explicitly. Apply active or allocated metering, per-run minimums, storage, recurring credits and mandatory fees. Exclude trials and signup credits. Round the final USD total to cents.
3. Enter `plan`, `monthly_usd` and a short `calculation` showing units, rates and deductions. Use only `unavailable` with a reason if you cannot support the estimate. Zero means the workload is fully covered. Cite official links in `pricing.sources`, date the review and add `expires` for expiring offers.
4. If a must-have forces a different plan, add a full four-scenario override as in [Boat](../../../data/matrix/boat.json). List higher tier overrides first. Check each affected scenario independently.

## How the arena uses prices

With Cost selected, the Worker looks up the first matching override or the base scenario. It checks eligibility and compares the submitted totals directly. Within 5% of the lower bill is a cost tie. With another priority, Jev may weigh a tradeoff using the totals. The calculation appears in View sources. Free tier remains a separate filter. See the [field guide](../../../data/CONTRIBUTING.md) for examples and no-contest rules.

Run `npm run provider:check -- <path>`. Verify every amount against the sources because validation checks structure and limits, not the arithmetic. Report the changed facts, sources, calculations and caveats. Submit only the profile. No deployment, secrets or paid calls are needed.
