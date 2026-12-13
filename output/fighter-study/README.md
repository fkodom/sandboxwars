# Sandbox Wars fighter study

The [roster](roster.json) defines the active sheets and palettes for 14 providers and the custom sandbox. [Judge Jev](judge-jev.json) has a separate six-expression sheet. E2B and Modal are the [style references](ART-DIRECTION.md). These are unofficial character designs.

For new art, see the [fighter guide](../../.agents/skills/create-sandbox-fighter/SKILL.md). Keep the current art and frame data together. Previous designs and generation records are available in Git history.

Each sheet is a 1254 × 1254 RGBA PNG arranged as a nominal 3 × 3 atlas.
Frames 0–5 are idle, 6 is battered, 7 is battered victory, 8 is portrait.
Generated rows are not perfectly uniform, so `preview.js` uses explicit source
rectangles from `roster.json` and a common ground anchor on a 418 × 418 canvas.
This is runtime sprite rendering; the PNG originals are unmodified. All originals
face right and are mirrored on the right side. No runtime generation or inference is needed.

Portrait framing uses source-space face centers, eye/chin landmarks, and a common
eye line; E2B and exe.dev use separate clean portrait files. Hair/headgear has a
top margin, shoulders can crop at canvas edges. Prime Intellect retains its prior
framing. Idle frames use per-frame foot anchors to avoid centering drift caused by
different coat/arm bounds. E2B plays a clean 0–1–2–1 loop, excluding the later
idle cells that introduce torn clothing.

Run from this directory:

```sh
python3 -m http.server 4174 --bind 127.0.0.1
```

Then open http://127.0.0.1:4174. The preview outcomes are manually selected and
do not represent Jev judgments or actual comparisons. This study is outside the
site's public assets and is not included in deployment.
