---
name: research-sandbox-provider
description: Research official sandbox documentation and prepare one validated Sandbox Wars provider JSON profile or a focused correction.
---

# Research a provider

Read [the field guide](../../../data/CONTRIBUTING.md) and inspect the existing profile under `data/matrix`. For a new product copy `data/matrix/daytona.json` to `data/candidates/<id>.json` and replace every example field. Keep the JSON Schema reference. Do not add artwork or activate a candidate unless requested.

Check the product website, pricing tables and official docs. For ambiguous features, double-check the SDK or REST API. Record documented support as true and otherwise false. Cite what you checked and note plan or region restrictions. Preserve unchanged facts when making a targeted correction. Use separate dates for reviewed billing and evidence.

Match the exact billing units. Account for physical cores versus vCPUs, active versus allocated time, memory units, increments, disk charges, paid credits and minimums. Exclude free allowances from costs. Explain each conversion and cite the rates. If a model cannot be represented, give an unavailable reason instead of guessing.

Run `npm run provider:check -- <path>`. Independently verify an estimate against the published rates using `data/benchmarks.json`. Report the file path, changed facts, sources, validation and any material caveats. Submit only the profile. No deployment, secrets or paid calls are needed.
