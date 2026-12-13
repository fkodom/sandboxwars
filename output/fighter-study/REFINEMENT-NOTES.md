# Refinement pass

Approved reference style: E2B v2 and Modal v1. Prime Intellect intentionally keeps
its original unusual design and rendering, per the user's explicit request.

## Changes

- AWS v2: simplified face/fabric shading and a single relaxed idle stance instead of intermittent wrist gestures.
- Daytona v3: full redesign as a masked underground racer, replacing the generic cyan hoodie brawler. White vented respirator, amber goggles, cobalt sidecut, asymmetric shoulder/knee plates and a quiet glove-cuff idle.
- E2B/exe.dev: separate clean portraits remove bandages without altering their body atlases.
- Portraits: consistent eye line and eye-to-chin scale, with top clearance for hair/helmets. Prime keeps its original portrait transform. Headgear, masks and beards remain visibly different sizes by design.
- Idle source rectangles retain their pixels; foot-based render anchors reduce horizontal drift from changing hand/coat width. Prime's anchors and playback stay untouched.
- E2B: clean top-row frames played 0–1–2–1; lower-row torn-hem variants excluded from the live idle sequence.

## Continuity inspection

| Character | Outcome |
| --- | --- |
| Daytona | Redesigned six-frame glove-cuff stance; white mask, goggles and armor stay consistent. |
| E2B | Clean top-row loop selected; long coat/ponytail remain intentional movement. |
| Tensorlake | Mask, monocle, bag and limbs retain identity across idle. |
| Vercel | Cuff gesture, suit and tattoo remain consistent in idle. |
| Modal | Approved reference retained; small breathing motion and stable green equipment. |
| Cloudflare | Flame-hair sway intentional; both gauntlets and costume stay consistent. |
| Boxd | Same gloves, tattoo and shin guards; small guard motion. |
| Prime Intellect | Excluded from changes as requested. |
| Boat | Small head/coat movement; same mechanical forearm and outfit. |
| AWS | Replacement single breathing stance, lifting glove stays on same side. |
| GCP | Prior v3 arm-continuity repair retained. |
| exe.dev | Helmet/jacket and limbs stable; clean portrait separated from aftermath artwork. |
| Custom Sandbox | Faceless identity and hood retained across poses. |

This is a visual continuity pass, not a claim of pixel-perfect production animation.
Jev blink registration, small generated edge artifacts and fine cloth/hair details
still need final sprite-production polish.

## Freestyle v2

Preserves the approved v1 street-dancer design. Image-tool cleanup improved edge
matting and idle consistency; the original v1 is retained. Very low-alpha fringe
remains in the source (sampled alpha 1–3/255) but is not visibly colored on the dark
preview stage. Tight source rectangles exclude isolated gutter noise.

The active idle uses top-row frames 0–1–2–1 at 220 ms per frame, avoiding the
larger pose changes in the lower row and wrapping through a matching neighbor.
Measured shoe anchors and a common baseline align the standing sprites. Inspected
aligned idle frames, mirrored rendering, clean portrait, defeat, victory and the
3.5-second countdown/aftermath transition in local Chrome. Minor drawn cloth and
hand variations remain; this is a restrained generated idle, not a hand-registered
production animation. Existing fighters and rendering code remain unchanged.

## Freestyle v3 — blue and white, stronger idle

Supersedes v2. Navy/cobalt jacket and cap, cool white panels and icy-blue lights
follow the user-supplied website screenshot. The active top-row ping-pong cycle
uses an upright, mid-dip and low-dip pose at 170 ms each. Upper-body travel is about
32 source pixels, making the knee bend readable at stage size. Shoe-based anchors
and matching sole baselines retain floor contact. The generated feet and cloth
still vary slightly; the sequence is intentionally stepped arcade animation.
Chrome checks covered aligned idle frames, both facing directions, portrait,
aftermath poses and the countdown cut. No shared rendering behavior changed.

## Freestyle v4 — white outfit and shoulder groove

Supersedes v3. White jacket, cobalt shoulder panels, light silver-gray trousers,
white shoes and blue cap shift the palette away from dark clothing. The idle
uses upper-body lean, shoulder movement and head tilt with upright legs rather
than the previous knee dip. Top-row frames play 0–1–2–1 at 200 ms per frame.
Measured shoe anchors and a shared scale maintain the floor baseline.

Chrome checks covered aligned idle frames, both facing directions, portrait,
victory, defeat and the countdown/aftermath transition without page errors.
Minor generated cloth and foot variations remain; this is not pixel-perfect
hand-registered animation. Rendering code and other fighters remain unchanged.

## Freestyle v5 — headphone check

Supersedes v4 while retaining the white-and-blue outfit. Headphones now sit over
the ears during idle. Frames 0–3 provide a hand lift, earcup touch and small nod;
playback reverses through the lift and holds the resting frame between checks.
Sequence: 0–0–0–1–2–3–2–1–0–0 at 160 ms. Feet use measured anchors.
Chrome preview checks covered both facing directions, portrait, aftermath poses
and the countdown transition without page errors. Minor generated outline and
cloth variations remain; the source sheet is preserved without pixel edits.

## Freestyle v6 — freestyle combat footwork

Supersedes v5. Retains white/cobalt clothing and returns headphones to the neck.
A staggered open-hand guard replaces the headphone emote. The top-row 0–1–2–1
loop at 150 ms uses small shoe-angle changes and a restrained lead-hand feint.
All three selected alpha bounds have the same top and bottom coordinates;
shared scale and shoe anchors avoid vertical squat/bounce. The reverse sequence
returns through the intermediate pose instead of jumping from the extreme.

Inspected aligned frames on the dark preview stage, mirrored rendering, portrait,
aftermath poses and countdown transition; browser checks had no page errors.
Footwork remains subtle, with minor generated shoe/cloth variation. This is a
preview animation, not a claim of hand-registered pixel-perfect foot contact.
