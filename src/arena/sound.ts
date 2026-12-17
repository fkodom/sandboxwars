import loopUrl from './assets/arena-loop.mp3?url';
import bankUrl from './assets/announcer.mp3?url';
import clips from './announcer.json';
import { cinematicAt, finishAt, finishers, impacts, landingAt, revealAt } from './choreography';
import type { Ending, FeaturedWinner, Star } from './choreography';
import { punches } from './finish';

const preference = 'sandboxwars.sound';
export function soundPreference() {
  try {
    return localStorage.getItem(preference) !== 'off';
  } catch {
    return true;
  }
}
let context: AudioContext | undefined;
let bank: AudioBuffer | undefined;
let loading = false;
let bus: GainNode | undefined;

// Called only from a user gesture. Never block the fight on network, decoding or autoplay policy.
export function prepareSound() {
  try {
    context ??= new AudioContext();
    const ctx = context;
    effects ??= samples(ctx);
    void ctx.resume().catch(() => {});
    if (bank || loading) return;
    loading = true;
    void fetch(bankUrl)
      .then((response) => response.arrayBuffer())
      .then((data) => ctx.decodeAudioData(data))
      .then((buffer) => {
        bank = buffer;
      })
      .catch(() => {
        /* Effects work without narration. */
      })
      .finally(() => {
        loading = false;
      });
  } catch {
    /* Browsers without Web Audio can still play. */
  }
}
export function silence() {
  bus?.disconnect();
  bus = undefined;
}
export function setSoundPreference(on: boolean) {
  try {
    localStorage.setItem(preference, on ? 'on' : 'off');
  } catch {
    /* Session only */
  }
  if (on) prepareSound();
  else silence();
}

// A 16-bar cut of the launch trailer (score0, 00:16–00:48). Separate from
// the effects limiter so a big hit never pumps the music volume.
type MusicMode = 'select' | 'fight' | 'off';
let track: Promise<AudioBuffer> | undefined;
let music: { source: AudioBufferSourceNode; volume: GainNode } | undefined;
let mode: MusicMode = 'off';

export function arenaMusic(next: MusicMode) {
  mode = next;
  const ctx = context;
  if (!ctx) return;
  if (next === 'off') {
    if (!music) return;
    const { source, volume } = music;
    music = undefined;
    volume.gain.setTargetAtTime(0, ctx.currentTime, 0.055);
    source.stop(ctx.currentTime + 0.3);
    return;
  }
  const fadeIn = (volume: GainNode) =>
    volume.gain.setTargetAtTime(mode === 'select' ? 0.16 : 0.085, ctx.currentTime, 0.12);
  if (music) {
    fadeIn(music.volume);
    return;
  }
  track ??= fetch(loopUrl)
    .then((r) => r.arrayBuffer())
    .then((bytes) => ctx.decodeAudioData(bytes));
  void track
    .then((buffer) => {
      if (music || mode === 'off') return;
      const source = ctx.createBufferSource();
      const volume = ctx.createGain();
      source.buffer = buffer;
      source.loop = true;
      volume.gain.value = 0;
      source.connect(volume).connect(ctx.destination);
      music = { source, volume };
      fadeIn(volume);
      source.start();
    })
    .catch(() => {
      track = undefined;
    });
}

// Short synthesized samples reused across bouts. Time in seconds, phase in cycles.
const wave = (phase: number) => Math.sin(2 * Math.PI * phase);
const noise = () => Math.random() * 2 - 1;
const { exp } = Math;
function samples(ctx: AudioContext) {
  function sample(seconds: number, fn: (t: number, u: number) => number) {
    const b = ctx.createBuffer(1, Math.ceil(seconds * 48000), 48000);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++)
      d[i] = fn(i / 48000, i / d.length) * Math.min(1, i / 12, (d.length - i) / 120);
    return b;
  }
  // Launch trailer impact stem: descending sub, upper transient, snap and filtered air.
  function punch() {
    let air = 0;
    return sample(
      0.72,
      (t) =>
        0.56 * wave(46 * t + 3.7 * (1 - exp(-58 * t))) * exp(-8 * t) +
        0.13 * wave(125 * t + 2 * (1 - exp(-110 * t))) * exp(-25 * t) +
        0.38 * noise() * exp(-55 * t) +
        0.45 * (air += 0.25 * (noise() - air)) * exp(-14 * t),
    );
  }
  let wind = 0,
    surf = 0;
  return {
    jab: punch(),
    kick: punch(),
    smash: punch(),
    rush: sample(
      0.36,
      (t, u) =>
        (0.35 * (wind += (0.025 + 0.24 * u) * (noise() - wind)) +
          0.077 * wave(70 * t + 240 * t * t)) *
        wave(u / 2) ** 3,
    ),
    ring: sample(1.38, (t, u) => 0.1 * (wave(751 * t) + 0.5 * wave(1170 * t)) * exp(-4 * u)),
    swell: sample(
      1.65,
      (t, u) =>
        ((surf += 0.065 * (noise() - surf)) + 0.13 * wave(42 * t + 30 * t * t)) * wave(u / 2) ** 2,
    ),
    metal: sample(
      0.66,
      (t) => (0.22 * wave(738 * t) + 0.14 * wave(1175 * t) + 0.11 * wave(1992 * t)) * exp(-7 * t),
    ),
    spark: sample(
      0.39,
      (t, u) => (0.2 * wave(93 * t + 52 * (1 - exp(-6 * u))) + 0.09 * noise()) * (1 - u) ** 2,
    ),
    chime: sample(0.52, (t) => (0.22 * wave(523 * t) + 0.07 * wave(1046 * t)) * exp(-9 * t)),
    drain: sample(
      1.65,
      (t, u) =>
        (0.13 * wave(890 * t - 245 * t * t) + 0.09 * noise()) *
        wave(u / 2) *
        (1 + 0.4 * wave(12 * t)),
    ),
    rise: sample(0.83, (t, u) => 0.16 * wave(72 * t + 222 * t * t) * wave(u / 2) ** 2),
  };
}
type Sounds = ReturnType<typeof samples>;
type Cue = [offset: number, effect: keyof Sounds, volume: number, pitch: number];
// Offsets are fractions of the animated attack, not real time.
const signature: Record<Star, Cue[]> = {
  archil: [
    [0.178, 'metal', 0.82, 0.64],
    [0.29, 'rise', 0.6, 1.25],
    [0.51, 'spark', 0.45, 1.6],
  ],
  aws: [0.2, 0.44, 0.68].flatMap<Cue>((at) => [
    [at, 'chime', 0.63, 2.65],
    [at + 0.055, 'chime', 0.52, 3.4],
  ]),
  boat: [
    [0, 'swell', 1, 0.87],
    [0.36, 'rush', 0.88, 0.45],
    [0.58, 'swell', 0.6, 1.7],
  ],
  boxd: [
    [0.18, 'metal', 0.6, 0.55],
    [0.38, 'metal', 0.65, 0.88],
    [0.59, 'smash', 0.55, 1.3],
  ],
  cloudflare: [
    [0.08, 'chime', 0.7, 0.62],
    [0.31, 'rise', 0.64, 1.7],
    [0.54, 'metal', 0.81, 1.2],
    [0.74, 'spark', 0.55, 1.6],
  ],
  daytona: [
    [0, 'rise', 0.8, 0.78],
    [0.31, 'rise', 0.68, 1.33],
    [0.52, 'rush', 0.89, 0.52],
  ],
  e2b: [
    [0.07, 'drain', 0.55, 1.6],
    [0.5, 'rise', 0.9, 1.35],
    [0.8, 'chime', 0.72, 2],
  ],
  exe: [
    [0.04, 'drain', 0.41, 0.92],
    [0.45, 'spark', 0.62, 0.75],
    [0.8, 'chime', 0.48, 0.45],
  ],
  freestyle: [
    [0.1, 'spark', 0.5, 1.7],
    [0.21, 'spark', 0.55, 2],
    [0.32, 'spark', 0.6, 2.5],
    [0.46, 'rush', 0.75, 0.38],
  ],
  gcp: [
    [0.14, 'metal', 0.43, 0.43],
    [0.32, 'swell', 0.82, 1.48],
    [0.67, 'ring', 0.35, 0.64],
  ],
  modal: Array.from({ length: 7 }, (_, i): Cue[] => [
    [0.06 + i * 0.11, 'spark', 0.52, 1.5 + i * 0.09],
    [0.16 + i * 0.11, 'metal', 0.14, 0.7 + (i % 3) * 0.32],
    [0.16 + i * 0.11, 'jab', 0.38, 1 + i * 0.04],
  ]).flat(),
  'prime-intellect': [
    [0, 'swell', 0.82, 1.12],
    [0.2, 'rise', 0.63, 0.89],
    [0.5, 'smash', 0.54, 0.81],
  ],
  tensorlake: [0.2, 0.31, 0.42, 0.53, 0.64, 0.75].map((at, i) => [at, 'spark', 0.58, 1 + i * 0.24]),
  vercel: [0, 4, 7, 12, 16, 19, 24].map((note, i) => [
    0.09 + i * 0.104,
    'chime',
    0.32,
    2 ** (note / 12 - 1),
  ]),
};
const finale = {
  archil: ['unmount', 'metal'],
  vercel: ['lock', 'spark'],
  cloudflare: ['verify', 'chime'],
  gcp: ['sunset', 'drain'],
} as const;
let effects: Sounds | undefined;
function play(
  ctx: AudioContext,
  buffer: AudioBuffer,
  volume: number,
  rate = 1,
  offset = 0,
  length = buffer.duration,
) {
  if (!bus) {
    bus = ctx.createGain();
    const limiter = ctx.createDynamicsCompressor();
    limiter.attack.value = 0.001;
    limiter.threshold.value = -9;
    limiter.knee.value = 6;
    limiter.release.value = 0.13;
    bus.connect(limiter).connect(ctx.destination);
  }
  const source = ctx.createBufferSource(),
    gain = ctx.createGain();
  source.buffer = buffer;
  source.playbackRate.value = rate;
  gain.gain.value = volume;
  source.connect(gain).connect(bus);
  source.start(0, offset, length);
}
function clip(key: keyof typeof clips, gain: number, pitch = 1) {
  if (document.hidden || !context || !bank || context.state !== 'running') return;
  const [start, length] = clips[key];
  play(context, bank, gain, pitch, start, length);
}

export function announce(key: keyof typeof clips) {
  clip(key, 0.94);
}

export function fightSound(
  previous: number,
  t: number,
  pair: [Star, Star],
  rivalry: boolean,
  ending: Ending | null,
  featured: FeaturedWinner | null,
  split: boolean,
) {
  const ctx = context;
  if (!ctx || ctx.state !== 'running' || document.hidden) return;
  const crossed = (ms: number) => previous < ms && t >= ms && t - ms < 120;
  if (!effects) return;
  const fx = (name: keyof Sounds, volume = 1, pitch = 1) =>
    play(ctx, effects![name], volume, pitch);
  if (crossed(0)) announce(rivalry ? 'edge' : 'fight');
  for (const ms of impacts) {
    if (ms === finishAt) continue;
    const special = ms >= 2110;
    if (special && pair[ms < 3050 ? 0 : 1] === 'archil') continue;
    if (crossed(ms - (special ? 90 : 210))) fx('rush', special ? 0.64 : 0.88);
    if (crossed(ms))
      fx(ms === 910 ? 'jab' : 'kick', special ? 0.85 : 1.06, 0.92 + Math.random() * 0.16);
  }
  for (const side of [0, 1] as const) {
    const id = pair[side],
      start = side ? 3050 : 2110,
      span = side ? 1010 : 840;
    if (t < start || previous >= start + span) continue;
    if (crossed(start)) {
      announce(id);
      if (id === 'exe') clip('handshake', 0.32);
      if (id === 'vercel') clip('choir', 0.22);
    }
    for (const [offset, name, gain, pitch] of signature[id]) {
      if (crossed(start + offset * span)) fx(name, gain, pitch);
    }
    if (id === 'archil') {
      if (crossed(start + 0.178 * span)) {
        clip('clamp', 0.72);
        fx('smash', 0.6);
      }
      for (const p of punches)
        if (crossed(start + p * span)) {
          const pitch = 0.94 + Math.random() * 0.15;
          clip('piston', 0.62, pitch);
          fx('kick', 0.76, pitch);
        }
    }
  }
  if (!ending) return;
  if (crossed(4560)) fx('swell', 0.92, 2.45);
  if (crossed(finishAt - 210)) fx('rush', 0.94);
  if (crossed(finishAt)) {
    fx('smash', 1.9);
    fx('ring');
  }
  if (featured) {
    const [line, effect] = finale[featured];
    if (crossed(cinematicAt)) announce(line);
    const beats = finishers[featured].cues;
    for (const [i, offset] of beats.entries()) {
      if (!crossed(cinematicAt + offset)) continue;
      fx(effect, 0.64, 1 + i * 0.16);
      if (i === beats.length - 1) fx('smash');
    }
    if (crossed(cinematicAt + revealAt)) announce('ko');
  } else if (crossed(landingAt)) {
    announce(
      ending === 'tie'
        ? 'draw'
        : ending === 'neither'
          ? 'double'
          : ending === 'insufficient'
            ? split
              ? 'split'
              : 'noContest'
            : 'ko',
    );
  }
}
