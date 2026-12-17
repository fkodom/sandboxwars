# Sandbox Wars media

The [launch folder](launch) has both cuts in widescreen and portrait, captions, and the cover. Use the v2 files for the revised trailer. [Gameplay](gameplay) includes the original Modal versus Boat demo.

The [trailer](trailer) and [arena](arena) folders preserve music, reads, effects, mixes, and edits, including unused takes and pronunciation outtakes. [Previews](previews) contains listening tests and browser captures. The game loads its [announcer and effects](../src/arena/assets/announcer.mp3) using the [cue offsets](../src/arena/announcer.json). The [arena music loop](../src/arena/assets/arena-loop.mp3) comes from seconds 16–48 of [the trailer score](trailer/music/score0.mp3). None of this archive is served by the app.

## Getting the originals

Large video and uncompressed audio files use Git LFS. From the repository root, run `git lfs pull --include="media/**"` to download them. Run `shasum -a 256 -c media/SHA256SUMS` to verify the archived files. App development works without downloading the archive.

The raw PCM files use little-endian 32-bit floating point. Use 48 kHz stereo for mix.raw, 48 kHz mono for punch.raw, 24 kHz mono for the numbered exe, vercel and archil effects, and 44.1 kHz mono for the remaining banks.
