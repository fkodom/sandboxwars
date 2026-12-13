import { cinematic, tieSheet } from './cinematics';
import type { Actor } from './cinematics';
import { propSheet } from './props';
import { paintStage } from './scenery';
import { useEffect, useRef } from 'react';
import { judgeFrames, sheets, roster } from '../fighters';
import boat from './assets/boat-combat.png?url';
import modal from './assets/modal-combat.png?url';
import {
  finishers,
  cinematicAt,
  cinematicDuration,
  revealAt,
  fightTime,
  readingTime,
  landingAt,
  decisionAt,
  duration,
  energy,
  finishAt,
  impacts,
  sample,
  track,
} from './choreography';
import type { Star, Ending, FeaturedWinner } from './choreography';

import extraFrames from './frames.json';
import { siphon } from './siphon';
import { effect } from './specials';
import { specials, fightLines } from './callouts';
const assets = import.meta.glob<string>('./assets/*-combat.webp', {
  query: '?url',
  import: 'default',
  eager: true,
});
const urls: Record<Star, string> = {
  boat,
  modal,
  ...Object.fromEntries(
    Object.keys(extraFrames).map((id) => [id, assets['./assets/' + id + '-combat.webp']]),
  ),
} as Record<Star, string>;
export function combatPair(ids: string[]): ids is [Star, Star] {
  return ids.length === 2 && ids.every((id) => Object.hasOwn(urls, id) && urls[id as Star]);
}

const colors = Object.fromEntries(
  Object.keys(roster).map((id) => [id, id === 'boat' ? '#54deff' : roster[id].color]),
);
// Atlas bounds plus the horizontal pivot at the fighter's hips.
const frames = {
  ...extraFrames,
  boat: {
    guard: [98, 42, 228, 331, 117],
    dash: [458, 83, 296, 279, 145],
    load: [908, 42, 271, 331, 137],
    jab: [47, 478, 355, 320, 136],
    kick: [450, 451, 356, 354, 121],
    block: [920, 466, 257, 334, 122],
    hurt: [96, 877, 239, 350, 142],
    charge: [453, 963, 319, 259, 147],
    upper: [914, 833, 264, 398, 135],
  },
  modal: {
    guard: [96, 31, 227, 360, 110],
    dash: [452, 95, 318, 286, 150],
    load: [910, 46, 278, 345, 136],
    jab: [33, 464, 363, 327, 139],
    kick: [473, 434, 337, 364, 118],
    block: [922, 448, 258, 346, 130],
    hurt: [68, 870, 274, 358, 148],
    charge: [480, 975, 298, 250, 142],
    upper: [908, 831, 280, 405, 126],
  },
};
import { images, effectsFor, diskSlam, punches, hit } from './finish';
export function loadCombat(pair: [Star, Star]) {
  const required = [
    sheets.jev,
    ...(pair.includes('gcp') || pair.includes('archil') ? [propSheet] : []),
    ...(pair.includes('vercel') ? [tieSheet] : []),
    ...effectsFor(pair),
    ...pair.flatMap((id) => [urls[id], sheets[id]]),
  ];
  for (const url of required) {
    if (images.has(url)) continue;
    const image = new Image();
    image.onerror = () => images.delete(url);
    image.src = url;
    images.set(url, image);
  }
  return Promise.all(required.map((url) => images.get(url)!.decode()));
}

type Ctx = CanvasRenderingContext2D;
function burst(c: Ctx, x: number, y: number, size: number, progress: number, color: string) {
  c.save();
  c.translate(x, y);
  c.globalAlpha = 1 - progress;
  for (let i = 0; i < 22; i++) {
    c.rotate(2.4);
    c.fillStyle = i % 3 === 0 ? 'white' : i % 2 ? color : '#ffc755';
    c.fillRect(
      size * progress * (0.45 + (i % 5) * 0.18),
      0,
      size * (1 - progress) * ((i % 4) + 1) * 0.12,
      2 + (i % 5),
    );
  }
  c.restore();
}
function actor(c: Ctx, id: Star): Actor {
  return (x, pose, dir, size = 1, lift = 0) => {
    c.save();
    c.translate(x, -lift);
    c.scale(dir * size, size);
    if (pose === 'victory') {
      const f = roster[id].frames[7],
        w = (100 * f.w) / f.h;
      c.drawImage(images.get(sheets[id])!, f.x, f.y, f.w, f.h, -w / 2, -100, w, 100);
    } else {
      const [sx, sy, w, h, pivot] = frames[id][pose],
        scale = 100 / frames[id].guard[3];
      c.drawImage(
        images.get(urls[id])!,
        sx,
        sy,
        w,
        h,
        -pivot * scale,
        -h * scale,
        w * scale,
        h * scale,
      );
    }
    c.restore();
  };
}
function draw(
  c: Ctx,
  w: number,
  h: number,
  t: number,
  pair: [Star, Star],
  ending: Ending,
  waiting: number,
  lines: ReturnType<typeof fightLines>,
  featured: FeaturedWinner | null,
  arena: string,
  clock: number,
) {
  const u = Math.min(w * 0.375, h * 0.49),
    floor = h * 0.86;
  const [opener, counter] = pair;
  const caster = t >= 2110 && t < 2950 ? opener : t >= 3050 && t < 4060 ? counter : null;
  const progress = caster === opener ? (t - 2110) / 840 : (t - 3050) / 1010;
  const ascension = caster === 'vercel' ? Math.sin(Math.PI * progress) : 0;
  const mounting = caster === 'archil';
  const pulse = mounting
    ? Math.max(...punches.map((time) => Math.max(0, 1 - Math.abs(time - progress) * 20)))
    : 0;
  const last = impacts.filter((ms) => t >= ms).pop() ?? -1000;
  const since = t - last;
  const final = t >= finishAt,
    zoom = t > 4600 && t < 5940 ? Math.min(1, (t - 4600) / 600, (5940 - t) / 320) : 0;
  const shake = mounting
    ? u * pulse * 0.015
    : since < 180
      ? (1 - since / 180) * u * (final ? 0.037 : 0.017)
      : 0;
  const movie = featured && t >= cinematicAt ? featured : null;
  const ms = t - cinematicAt;
  const settled = movie && ms >= revealAt;
  c.clearRect(0, 0, w, h);
  paintStage(
    c,
    arena,
    w,
    h,
    clock,
    t,
    final && ending !== 'tie' && ending !== 'insufficient',
    caster === 'modal',
  );

  c.save();
  c.fillStyle =
    'rgba(4,5,24,' +
    (0.18 + zoom * 0.39 + ascension * 0.8 + (movie ? 0.35 * Math.min(1, ms / 350) : 0)) +
    ')';
  c.fillRect(0, 0, w, h);
  c.translate(w / 2 + Math.sin(since * 0.2) * shake, floor + Math.cos(since * 0.11) * shake);
  c.scale(1 + zoom * 0.22, 1 + zoom * 0.22);
  const j =
    judgeFrames[
      movie
        ? ms < 700
          ? 'skeptical'
          : 'studying'
        : final
          ? 'verdict'
          : since < 270
            ? 'impressed'
            : waiting
              ? 'deliberating'
              : 'studying'
    ];
  c.save();
  if (movie) {
    const away = Math.min(1, ms / 400);
    c.translate((movie === opener ? -1 : 1) * u * 0.105 * away, 0);
    c.scale(1 - 0.12 * away, 1 - 0.12 * away);
  }
  if (caster) c.globalAlpha = 0.28;
  c.drawImage(
    images.get(sheets.jev)!,
    j.x,
    j.y,
    j.w,
    j.h,
    (-u * 0.245 * j.w) / j.h,
    -u * 0.57,
    (u * 0.49 * j.w) / j.h,
    u * 0.49,
  );
  c.restore();
  if (movie) {
    const side = movie === opener ? 1 : -1;
    const loser = side === 1 ? counter : opener;
    const unit = u / 100;
    c.scale(side * unit, unit);
    cinematic(
      c,
      movie,
      ms,
      side,
      actor(c, movie),
      actor(c, loser),
      movie === 'vercel' ? loser : roster[loser].name,
    );
  } else {
    for (const id of pair) {
      const side = id === opener ? 1 : -1;
      const keys = track(id, ending, id === opener);
      const rewind = caster === 'e2b' && caster === id && progress < 0.55;
      const normal = sample(keys, rewind ? t - progress * 2000 : t);
      const { pose, distance, lift } =
        caster === 'exe' && progress < 0.92 && (id === caster || progress > 0.13)
          ? ({
              pose: id === caster ? 'jab' : 'hurt',
              distance: 0.8,
              lift: id === caster ? 0 : 0.05 * Math.sin(progress * Math.PI),
            } as const)
          : mounting && id !== caster
            ? ({
                pose: progress < 0.5 ? 'guard' : pulse > 0.25 ? 'hurt' : 'block',
                distance: 0.77 + 0.06 * pulse,
                lift: 0.02 * pulse,
              } as const)
            : normal;
      const d = distance + Math.sin(waiting * 0.006) * 0.11;
      const scale = u / frames[id].guard[3];
      const bob = pose === 'guard' ? Math.sin((t + waiting) * 0.016 + side) * 0.011 : 0;
      c.save();
      c.scale(side, 1);
      c.fillStyle = '#07051999';
      c.beginPath();
      c.ellipse(-d * u, 0, u * 0.32, u * 0.048, 0, 0, Math.PI * 2);
      c.fill();
      if (mounting && id === caster) {
        c.scale(u / 100, u / 100);
        diskSlam(c, progress);
        c.restore();
        continue;
      }
      if (t >= landingAt && (ending === id || energy(id, t, ending, id === opener) === 0)) {
        const won = ending === id;
        const floating = won && id === 'vercel';
        const box = roster[id].frames[floating ? 0 : won ? 7 : 6];
        const ratio = u / (won ? box.h : roster[id].frames[0].h);
        const sheet = sheets[id];
        c.drawImage(
          images.get(sheet)!,
          box.x,
          box.y,
          box.w,
          box.h,
          -Math.min(d, 0.74) * u - (box.w * ratio) / 2,
          -box.h * ratio - (floating ? u * (0.055 + 0.02 * Math.sin(t * 0.015)) : 0),
          box.w * ratio,
          box.h * ratio,
        );
        c.restore();
        continue;
      }
      if (id !== caster && ascension) c.translate(0, -u * ascension * 0.35);
      for (let k = pose === 'dash' ? 3 : 0; k >= 0; k--) {
        const [x, y, a, b, pivot] = frames[id][pose];
        const offset = k ? sample(keys, Math.max(0, t - k * 37)).distance : d;
        c.globalAlpha = k ? 0.37 / k : 1;
        if (caster === 'exe' && id !== caster)
          c.globalAlpha *= 1 - 0.66 * Math.sin(Math.PI * progress);
        c.drawImage(
          images.get(urls[id])!,
          x - 3,
          y - 3,
          a + 6,
          b + 6,
          -offset * u - (pivot + 3) * scale,
          -(b + 3) * scale - (lift + bob) * u,
          (a + 6) * scale,
          (b + 6) * scale,
        );
      }
      if (!caster && (pose === 'charge' || pose === 'block')) {
        c.strokeStyle = colors[id];
        c.lineWidth = Math.max(2, u * 0.012);
        c.beginPath();
        c.arc(
          -d * u,
          -u * 0.45,
          u * 0.38,
          pose === 'block' ? -0.94 : t * 0.008,
          pose === 'block' ? 0.94 : t * 0.008 + 4,
        );
        c.stroke();
      }
      c.restore();
    }
    if (caster) {
      const facing = caster === opener ? 1 : -1;
      c.save();
      if (caster === 'aws' || caster === 'modal') {
        c.beginPath();
        c.rect(-w / 2, h * 0.31 - floor, w, h);
        c.clip();
      }
      c.scale(facing, 1);
      c.scale(u / 100, u / 100);
      const target = caster === opener ? counter : opener;
      effect(
        c,
        caster,
        progress,
        facing,
        colors[caster],
        () => {
          const [x, y, w, h] = frames[caster].jab;
          c.drawImage(images.get(urls[caster])!, x, y, w, h, -40, -100, 110, 100);
        },
        () => siphon(c, progress, facing, images.get(urls[target])!, frames[target].hurt),
      );
      c.restore();
    }
    if (ending === 'vercel' && t >= landingAt) {
      c.save();
      const x = (opener === 'vercel' ? -1 : 1) * u * 0.65;
      c.translate(x, -u * 1.12);
      c.strokeStyle = '#fff';
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(0, -u * 0.15);
      c.lineTo(u * 0.14, u * 0.07);
      c.lineTo(-u * 0.14, u * 0.07);
      c.closePath();
      c.stroke();
      c.restore();
    }
    if (final && t < finishAt + 275) {
      const side = ending === counter ? -1 : 1;
      hit(c, side * u * 0.12, -u * 0.65, u * 1.1, (t - finishAt) / 275);
    }
    if (final && t >= landingAt && t < landingAt + 340) {
      const p = (t - landingAt) / 340;
      for (const id of pair) {
        if (energy(id, t, ending, id === opener) > 0) continue;
        const x = (id === opener ? -1 : 1) * u * 0.74;
        c.save();
        c.globalAlpha = 0.7 * (1 - p);
        c.fillStyle = '#ecd3ad';
        for (let i = 0; i < 24; i++) {
          const dx = (i % 2 ? 1 : -1) * ((i % 6) + 2) * u * 0.072 * p;
          c.fillRect(
            x + dx,
            -u * 0.14 * Math.sin(Math.PI * p) * Math.abs(Math.sin(i)),
            u * 0.043,
            u * 0.015,
          );
        }
        c.restore();
      }
    }
    if (!caster && since < 310) {
      const x =
        last === 2600
          ? 0.7
          : last >= 3470 && !final
            ? -0.7
            : last === 1810
              ? -0.27
              : final
                ? 0
                : 0.23;
      burst(
        c,
        x * u,
        -u * 0.65,
        u * (final ? 0.84 : 0.48),
        since / 310,
        final ? '#ff6148' : last >= 3470 || last === 1810 ? colors[counter] : colors[opener],
      );
    }
  }
  c.restore();

  const pad = w * 0.05,
    bar = w * 0.39,
    bh = Math.max(10, h * 0.021);
  c.font = 'bold ' + Math.min(w * 0.049, h * 0.043) + 'px monospace';
  for (const id of pair) {
    const first = id === opener;
    c.textAlign = first ? 'left' : 'right';
    c.fillStyle = 'white';
    c.fillText(roster[id].name.toUpperCase(), first ? pad : w - pad, h * 0.095, bar);
    c.save();
    c.translate(first ? pad : w - pad, h * 0.116);
    c.scale(first ? 1 : -1, 1);
    c.fillStyle = '#11101e';
    c.fillRect(-3, -3, bar + 6, bh + 6);
    c.fillStyle = '#ff684e';
    c.fillRect(0, 0, (bar * energy(id, t - 240, ending, id === opener)) / 100, bh);
    c.fillStyle = colors[id];
    c.fillRect(0, 0, (bar * energy(id, t, ending, id === opener)) / 100, bh);
    c.fillStyle = '#10132688';
    for (let i = 1; i < 20; i++) c.fillRect((i * bar) / 20, 0, 2, bh);
    c.restore();
  }
  const rivalryIntro = t < 1350 && lines.rivalry;
  const title = movie
    ? finishers[movie].title
    : waiting
      ? 'JEV IS DELIBERATING'
      : rivalryIntro
        ? 'CEO EDGE LORDS'
        : t < 540
          ? 'FIGHT!'
          : t > 1750 && t < 2090
            ? 'COUNTER!'
            : caster
              ? specials[caster].name
              : t > 4690 && !final
                ? 'FINAL CLASH'
                : t >= landingAt
                  ? ending === 'tie'
                    ? 'DRAW'
                    : ending === 'neither'
                      ? 'DOUBLE K.O.'
                      : ending === 'insufficient'
                        ? 'NO CONTEST'
                        : 'K.O.'
                  : '';
  if (title) {
    c.save();
    c.translate(w / 2, h * (final && !movie ? 0.26 : 0.237));
    c.rotate(-0.045);
    c.textAlign = 'center';
    c.lineJoin = 'round';
    c.font =
      '900 ' +
      Math.min((w * 1.26) / title.length, h * (final && !movie ? 0.124 : 0.078)) +
      'px "Jersey 10", monospace';
    c.strokeStyle = '#100d21';
    c.lineWidth = 8;
    c.strokeText(title, 0, 0);
    c.fillStyle = movie ? colors[movie] : final ? '#ff785b' : caster ? colors[caster] : '#ffdb85';
    c.fillText(title, 0, 0);
    const text = movie
      ? settled
        ? finishers[movie].quote
        : null
      : caster
        ? lines.fighters[caster].call()
        : t >= landingAt
          ? lines.fighters[ending]?.win()
          : rivalryIntro
            ? 'THE REPLY THREAD CONTINUES'
            : null;
    if (text) {
      c.font =
        'bold ' + Math.min((w * 1.42) / text.length, Math.max(13, h * 0.031)) + 'px monospace';
      c.lineWidth = 5;
      c.fillStyle = 'white';
      const baseline = h * (final && !movie ? 0.079 : 0.048);
      c.strokeText(text, 0, baseline, w * 0.91);
      c.fillText(text, 0, baseline, w * 0.91);
    }
    c.restore();
  }

  if (lines.boat) {
    const hurtAt = opener === 'boat' ? 1810 : 1300;
    const quip =
      t < hurtAt && t < 1350
        ? lines.boat.entrance()
        : t >= hurtAt && t < hurtAt + 1110
          ? lines.boat.hurt()
          : (movie ? settled : t >= landingAt) && ending === (opener === 'boat' ? counter : opener)
            ? lines.boat.defeat()
            : null;
    if (quip) {
      c.save();
      c.font = 'bold ' + Math.min(w * 0.034, h * 0.034) + 'px monospace';
      c.textAlign = 'center';
      c.fillStyle = '#080d20ef';
      c.fillRect(0, h * 0.895, w, h * 0.105);
      c.fillStyle = colors.boat;
      // Above the stacked mobile layout the fight controls overlay the right corner.
      const space = w > 740 ? w - 240 : w;
      c.fillText('BOAT  “' + quip + '”', space / 2, h * 0.96, space * 0.95);
      c.restore();
    }
  }
}

let audio: AudioContext | undefined;
export function enableAudio() {
  if (!window.AudioContext) return false;
  audio ??= new AudioContext();
  void audio.resume();
  return true;
}
function cue(ms: number) {
  if (!audio) return;
  const now = audio.currentTime;
  const notes = ms === finishAt ? [130, 98, 65] : ms === 0 ? [392, 523] : [ms >= 3470 ? 340 : 170];
  notes.forEach((freq, i) => {
    const start = now + i * 0.105;
    const osc = audio!.createOscillator(),
      gain = audio!.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(freq, start);
    osc.frequency.exponentialRampToValueAtTime(ms === 0 ? freq : 44, start + 0.135);
    gain.gain.setValueAtTime(0.055, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.19);
    osc.connect(gain).connect(audio!.destination);
    osc.start(start);
    osc.stop(start + 0.2);
  });
}
export default function Combat({
  pair,
  arena,
  featured,
  ending,
  sound,
  done,
}: {
  pair: [Star, Star];
  featured: FeaturedWinner | null;
  arena: string;
  ending: Ending | null;
  sound: boolean;
  done: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const current = useRef({ ending, sound, done, featured });
  useEffect(() => {
    current.current = { ending, sound, done, featured };
  }, [ending, sound, done, featured]);
  useEffect(() => {
    const el = canvas.current!,
      c = el.getContext('2d');
    if (!c) {
      current.current.done();
      return;
    }
    const lines = fightLines(pair);
    const call = (id: Star) => lines.fighters[id].call();
    let endTime = duration;
    // Match the disk landing and all three synchronized strikes in either corner.
    const cues = [
      0,
      ...impacts.filter(
        (ms) =>
          !(pair[0] === 'archil' && ms === 2600) &&
          !(pair[1] === 'archil' && ms >= 3470 && ms < finishAt),
      ),
    ];
    if (pair.includes('archil')) {
      const first = pair[0] === 'archil';
      for (const p of [0.178, ...punches]) cues.push(first ? 2110 + p * 840 : 3050 + p * 1010);
    }
    let frame = 0,
      disposed = false,
      start = 0,
      delay = 0,
      previous = -1;
    function tick(now: number) {
      if (disposed) return;
      start ||= now;
      const { ending, sound, done, featured } = current.current;
      const elapsed = fightTime(now - start, pair, call);
      if (!ending) delay = Math.max(0, elapsed - decisionAt);
      const t = elapsed - delay;
      if (featured) endTime = cinematicAt + cinematicDuration;
      else if (
        previous < landingAt &&
        t >= landingAt &&
        ending &&
        pair.some((id) => id === ending)
      ) {
        const win = lines.fighters[ending].win();
        const reply = ending !== 'boat' && lines.boat ? lines.boat.defeat() : '';
        endTime = landingAt + Math.max(readingTime(win), reply ? readingTime(reply) + 600 : 0);
      }
      if (t >= endTime) {
        done();
        return;
      }
      const w = el.clientWidth,
        h = el.clientHeight,
        ratio = Math.min(2, devicePixelRatio);
      if (el.width !== Math.round(w * ratio) || el.height !== Math.round(h * ratio)) {
        el.width = Math.round(w * ratio);
        el.height = Math.round(h * ratio);
      }
      c!.setTransform(ratio, 0, 0, ratio, 0, 0);
      c!.imageSmoothingEnabled = false;
      if (sound) for (const ms of cues) if (previous < ms && ms <= t && t - ms < 120) cue(ms);
      if (sound && featured) {
        const cues = [...finishers[featured].cues, revealAt];
        for (const offset of cues) {
          const ms = cinematicAt + offset;
          if (previous < ms && t >= ms && t - ms < 120) cue(offset === revealAt ? 0 : ms);
        }
      }
      draw(c!, w, h, t, pair, ending ?? 'tie', ending ? 0 : delay, lines, featured, arena, now);
      previous = t;
      frame = requestAnimationFrame(tick);
    }
    const fallback = setTimeout(() => {
      disposed = true;
      current.current.done();
    }, 3000);
    loadCombat(pair)
      .then(() => {
        clearTimeout(fallback);
        if (!disposed) frame = requestAnimationFrame(tick);
      })
      .catch(() => {
        if (!disposed) current.current.done();
      });
    return () => {
      disposed = true;
      clearTimeout(fallback);
      cancelAnimationFrame(frame);
    };
  }, [pair, arena]);
  return <canvas className="fn-combat" aria-hidden="true" ref={canvas} />;
}
