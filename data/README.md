# Sandbox Wars provider matrix

Generated from [profiles](matrix) with embedded official sources. ✓ means the provider documents this feature for the product. ✗ means no documented support found. Pricing and limits use the named example plan. Some features require different plans or configurations. ? indicates an unpublished limit.

| Feature | freestyle | daytona | e2b | tensorlake | vercel | modal | cloudflare | boxd | prime-intellect | archil | boat | aws | gcp | exe |
| --- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| hosted | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| free tier | ✓ | ✗ | ✗ | ✓ | ✓ | ✓ | ✗ | ✗ | ✗ | ✓ | ✗ | ✗ | ✓ | ✗ |
| self hosted | ✗ | ✗ | ✓ | ✓ | ✗ | ✗ | ✗ | ✓ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ |
| byoc | ✗ | ✓ | ✓ | ✓ | ✗ | ✗ | ✗ | ✓ | ✗ | ✓ | ✗ | ✗ | ✗ | ✓ |
| gpu | ✓ | ✓ | ✗ | ✓ | ✗ | ✓ | ✗ | ✗ | ✓ | ✗ | ✗ | ✗ | ✗ | ✗ |
| custom images | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✗ | ✓ | ✓ |
| persistent filesystem | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| shared filesystem | ✗ | ✓ | ✗ | ✗ | ✗ | ✓ | ✓ | ✗ | ✓ | ✓ | ✗ | ✓ | ✗ | ✗ |
| filesystem snapshots | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✗ | ✓ | ✓ |
| memory snapshots or live resume | ✓ | ✓ | ✓ | ✓ | ✗ | ✓ | ✗ | ✓ | ✓ | ✓ | ✓ | ✗ | ✗ | ✓ |
| pause resume | ✓ | ✓ | ✓ | ✓ | ✓ | ✗ | ✗ | ✓ | ✓ | ✓ | ✓ | ✗ | ✗ | ✓ |
| network isolation | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| egress allowlist | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✗ | ✗ |
| exposed https service | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✗ | ✗ | ✓ |
| secrets management | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✗ | ✓ |
| max session hours | ? | 24 | 1 | 24 | 24 | 24 | unlimited | unlimited | unlimited | 24 | unlimited | 8 | ? | ? |
| max concurrency | 40 | 100 | 10 | 100 | 10000 | 250 | ? | ? | 4096 | 20 | 100 | 1000 | ? | 50 |
| max vcpu | 8 | 128 | 8 | 4 | 8 | 128 | 4 | 8 | 48 | 32 | 4 | 2 | ? | 32 |
| max memory gib | 16 | 128 | 8 | ? | ? | ? | 12 | 32 | 128 | 64 | ? | ? | ? | 64 |

## Monthly benchmark estimates in USD

See [how to contribute](CONTRIBUTING.md). Monthly USD assumes unused recurring allowances and no must-haves. Excludes trials and signup credits. Open a provider for the plan, arithmetic and official sources for each workload.

- one-shot · 1,000 × 30s · 1 vCPU at 50% · 2 GiB RAM · 1 GiB temporary disk
- short-agents · 1,000 × 10 min · 2 vCPU at 50% · 4 GiB RAM · 1 GiB temporary disk
- long-agents · 100 × 240 min · 2 vCPU at 50% · 8 GiB RAM · 1 GiB temporary disk
- rl · 10,000 × 30 min · 4 vCPU at 50% · 8 GiB RAM · 1 GiB temporary disk

| Provider | Base plan | one-shot | short-agents | long-agents | rl |
| --- | --- | ---: | ---: | ---: | ---: |
| [Freestyle VMs](matrix/freestyle.json) | Hobby ($50 minimum) | $50.00 | $50.00 | $60.31 | $1309.18 |
| [Daytona Sandboxes](matrix/daytona.json) | Starter (v2) | $0.48 | $19.30 | $64.40 | $1158.00 |
| [E2B Sandbox](matrix/e2b.json) | Hobby (metered usage) | $0.69 | $27.60 | $242.16 | $1656.00 |
| [Tensorlake Sandboxes](matrix/tensorlake.json) | Usage Credits (prepaid) | $0.56 | $22.44 | $79.63 | $807.08 |
| [Vercel Sandbox](matrix/vercel.json) | Pro (iad1) | $20.00 | $49.60 | $152.96 | $2552.01 |
| [Modal Sandboxes](matrix/modal.json) | Starter | $0.00 | $9.66 | $103.60 | $2349.60 |
| [Cloudflare Sandboxes (Sandbox SDK 1.0)](matrix/cloudflare.json) | Workers Paid, Durable Object scheduling (public beta) | $5.00 | $22.36 | $62.08 | $1086.79 |
| [boxd cloud](matrix/boxd.json) | Pay as you go | $0.39 | $15.70 | $58.46 | $941.77 |
| [Prime Sandboxes](matrix/prime-intellect.json) | Pay as you go | $0.38 | $15.03 | $56.08 | $901.00 |
| [Archil Sandboxes](matrix/archil.json) | Developer | $10.00 | $31.72 | $108.13 | $1901.58 |
| [Boat Sandboxes](matrix/boat.json) | $20/month per seat | $20.00 | $20.00 | $20.00 | $175.00 |
| [Amazon Bedrock AgentCore Code Interpreter](matrix/aws.json) | AWS Paid plan, on-demand (US East, N. Virginia) | $0.54 | $21.68 | The fixed Code Interpreter session has 8 GB. A full 8 GiB of usable memory cannot be assumed. | Code Interpreter offers 2 vCPUs per session. This workload requires 4. |
| [Google Cloud Run Sandboxes (Preview)](matrix/gcp.json) | Preview · request-based billing (Iowa, us-central1) | $0.00 | $31.08 | A four-hour run exceeds the 60-minute Cloud Run request timeout. | $2127.78 |
| [exe.dev Standalone VMs](matrix/exe.json) | Personal (entry 2 vCPU pool) | $15.44 | $32.50 | $99.00 | $1065.00 |

Benchmark snapshot 2026-12-12. EUR conversion as of [2026-12-11](https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/eurofxref-graph-usd.en.html). One euro buys 1.082 USD.
