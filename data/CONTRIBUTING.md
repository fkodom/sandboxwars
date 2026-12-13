# Add or update a sandbox provider

Submit **one JSON file**. For a correction, edit the existing file under [matrix](matrix). For a new provider, copy [Daytona](matrix/daytona.json) to `candidates/your-provider.json` under this directory and replace all its data, including the links. Use the same lowercase, hyphenated ID in the file and filename. Keep the relative `$schema` link for editor hints. Fighter art and roster activation can follow separately.

From the repository root after installing dependencies, run the following command with your file path.

```sh
npm run provider:check -- data/matrix/daytona.json
```

The checker accepts a candidate without a roster entry. It checks field names, units, values and citation coverage, then prints monthly estimates for four workloads. Check the numbers against the provider’s calculator or a hand calculation. Reviewers verify the actual sources. Leave generated files to the maintainer.

## What goes in the file

- **Product and plan** — Name the product, commercial plan and region you priced. Limits describe that plan. Use `"unknown"` for an unpublished limit and `"unlimited"` only when explicitly documented.
- **Features** — Use true when the official site, docs, SDK or API describe support on any tier. Otherwise use false and cite what you checked. Record restrictions in the source note. Network isolation means blocking outbound internet. A memory snapshot includes live resume. A free tier requires recurring free usage. Exclude one-time credits and trials.
- **Startup** — Keep the operation, units and qualifiers from the vendor. Use “No published startup claim” if needed.
- **Evidence** — Set `checked_at` to the review date. Each source includes an official HTTPS URL, a short note and a list of field paths. Cover `product`, `plan`, `startup_claim`, every `features.*` and every `limits.*` field. Billing has its own sources and review date.
- **Billing** — Use USD or EUR throughout one profile. Cite each rate and upgrade in `billing.sources`. Explain conversions and exclusions in `billing.note`. This note appears on the scorecard.

## How to enter prices

An example `billing.base` for a $50 plan that includes $50 in usage follows.

```json
{
  "monthly": 50,
  "included": 50,
  "cpu_hour": 0.04032,
  "gib_hour": 0.0129,
  "disk_gib_hour": 0.000086,
  "increment_seconds": 1
}
```

The monthly bill is the plan charge plus any metered usage above the included amount. Use zero monthly charge for pure usage pricing. Omit `included` for a subscription added to usage. Exclude promotional credits and free allowances. A paid plan can also include CPU, RAM or disk hours, as in [Cloudflare](matrix/cloudflare.json).

Choose one rate model per plan.

| Model | Fields | Example |
| --- | --- | --- |
| Metered | Hourly price per vCPU and either GiB or decimal GB of memory. Multiply per-second rates by 3,600. Use `active` for CPU billed on actual use and `cpu_floor` for its minimum fraction. | [Tensorlake](matrix/tensorlake.json) |
| Fixed sizes | List complete machines in `sizes` with `cpu`, `gib` and `hour`. The least expensive fitting machine wins. | [Boat](matrix/boat.json) |
| Capacity units | Describe a single purchasable increment in `unit`. The calculator rounds up until both CPU and RAM fit. | [exe.dev](matrix/exe.json) |
| Unavailable | Use only `{"unavailable":"Explain why a public estimate is impossible"}`. Never invent a zero rate. | [AWS long sessions](matrix/aws.json) |

Use `minimum_seconds` and `increment_seconds` for per-run billing, and `per_run` for a start or request fee. Omitted disk rates assume bundled scratch disk. Add `expires` for temporary rates, inclusive through the given UTC date. Optional `network`, `long` and `rl` objects are complete replacement rates for network requirements, long agents and rollouts. Network takes precedence. Include the new plan name and applicable limit overrides.

[Workload assumptions](benchmarks.json) describe 30 days of evenly spread runs. All requested RAM is resident. Scratch disk is deleted after each run. Estimates exclude taxes, transfer, optional storage, GPUs and unrelated services. The euro conversion is pinned for reproducibility. For pricing that cannot be represented, explain the gap in the submission.

The [standalone checker](check.mjs) also runs with Node 22.12+ and Zod 4 installed using `node --experimental-strip-types data/check.mjs path/to/provider.json`. No API key is needed.
