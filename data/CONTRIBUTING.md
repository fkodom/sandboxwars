# Add or update a sandbox provider

Submit **one JSON file**. For a correction, edit the existing file under [matrix](matrix). For a new provider, copy [Daytona](matrix/daytona.json) to `candidates/your-provider.json` under this directory and replace all its data, including the links. Use the same lowercase, hyphenated ID in the file and filename. Keep the relative `$schema` link for editor hints. Fighter art and roster activation can follow separately.

From the repository root after installing dependencies, run the following command with your file path.

```sh
npm run provider:check -- data/matrix/daytona.json
```

The checker accepts a candidate without a roster entry. It checks field names, scenario coverage, values, plan limits and citations, then prints monthly estimates for four workloads. Check the numbers against the provider’s calculator or a hand calculation. Reviewers verify the actual sources. Leave generated files to the maintainer.

## What goes in the file

- **Product and plan** — Name the product, commercial plan and region you priced. Limits describe that plan. Use `"unknown"` for an unpublished limit and `"unlimited"` only when explicitly documented.
- **Features** — Use true when the official site, docs, SDK or API describe support on any tier. Otherwise use false and cite what you checked. Record restrictions in the source note. Network isolation means blocking outbound internet. A memory snapshot includes live resume. A free tier requires recurring free usage. Exclude one-time credits and trials.
- **Startup** — Keep the operation, units and qualifiers from the vendor. Use “No published startup claim” if needed.
- **Evidence** — Set `checked_at` to the review date. Each source includes an official HTTPS URL, a short note and a list of field paths. Cover `product`, `plan`, `startup_claim`, every `features.*` and every `limits.*` field. Pricing has its own sources and review date.
- **Pricing** — Use `pricing.currency` of `USD`, the current `benchmark_version`, a `checked_at` date and official HTTPS links in `sources`. Add `expires` for temporary pricing, inclusive through that UTC date.

## Price one month at a time

[Benchmark version 1](benchmarks.json) uses 30 days of evenly spaced runs. Each row is a separate bill with no other account usage. Each run has 1 GiB of temporary disk, deleted immediately afterward. Assume 50% active CPU and all RAM resident. RL uses CPU rollouts. Exclude training GPUs, transfer, taxes, optional retained storage and unrelated services.

| Scenario | Runs × duration | vCPU | GiB RAM | Total VM hours |
| --- | --- | ---: | ---: | ---: |
| `one-shot` | 1,000 × 30 seconds | 1 | 2 | 8⅓ |
| `short-agents` | 1,000 × 10 minutes | 2 | 4 | 166⅔ |
| `long-agents` | 100 × 4 hours | 2 | 8 | 400 |
| `rl` | 10,000 × 30 minutes | 4 | 8 | 5,000 |

Choose the least expensive public commercial plan that can handle the workload. Compare tiers, machine sizes, session limits and monthly minimums. Use one seat where required. Apply billing increments per run. Charge reserved CPU for the whole session unless the vendor bills active time. Distinguish GB from GiB and physical cores from vCPUs. Use the pinned exchange rate for EUR. Round only the final monthly USD total to cents.

Deduct recurring allowances available on the chosen plan, including shared account allowances, once per scenario. Exclude trials, signup credits, promotional top-ups and negotiated discounts. For prepaid balances, use the face value consumed and disclose required pack sizes. A minimum that covers usage costs the larger of the minimum and the net usage. A separate subscription is added to usage.

## Enter all four results

See [Freestyle](matrix/freestyle.json) for a complete example. Its `pricing.scenarios.rl` entry can be reproduced from 20,000 allocated vCPU-hours and 40,000 GiB-hours of RAM.

```json
{
  "plan": "Hobby ($50 minimum)",
  "monthly_usd": 1309.18,
  "calculation": "19,800 vCPU-h × $0.04032 + 39,600 GiB-h × $0.0129 after 200 CPU and 400 RAM hours included. Disk fits 60,000 GiB-h. Above the $50 minimum."
}
```

Use `{"unavailable":"Session exceeds the one-hour limit."}` when no eligible public price can be substantiated. Zero is a valid fully covered bill. For upgrades, include the applicable `max_hours` or `max_concurrency` if different from the base limits, as in [E2B](matrix/e2b.json).

If a must-have changes the bill, add `pricing.overrides` as in [Boat](matrix/boat.json). Each entry has an `any_of` array of requirement IDs and a complete `scenarios` object. The first override matching any selected requirement wins. List higher tiers first so combined selections are covered. Free tier filters eligibility independently and cannot trigger an override.

## Review and judgment

The submitted totals drive fights directly. CI validates structure, current benchmark version and limits. Reviewers must reproduce each bill from the linked sources, including overrides. The profile checker prints all scenarios for inspection. When changing benchmark inputs, maintainers must bump the version, reprice every provider and regenerate the catalog.

The Worker checks must-haves first. If both qualify and Cost is selected, an expired, unavailable or infeasible price gives no contest. A difference up to 5% of the cheaper total is a cost tie. Two zeroes tie and zero beats any positive price. With a second priority, a clear lead settles locally and conflicting priorities can go to Jev. The model receives differing totals, never the free-form calculation. View sources shows the plan, arithmetic and links. Published changes apply to new fights. Shared fights keep their original receipts.
