import { prop } from './props';
import { images } from './finish';
import tie from './assets/vercel-tie.png?url';
import { revealAt } from './choreography';
import type { FeaturedWinner } from './choreography';

export const tieSheet = tie;
type Ctx = CanvasRenderingContext2D;
export type Actor = (
  x: number,
  pose: 'dash' | 'hurt' | 'guard' | 'jab' | 'block' | 'load' | 'victory',
  direction: number,
  size?: number,
  lift?: number,
) => void;
const clamp = (v: number) => Math.max(0, Math.min(1, v));
const ease = (v: number) => 1 - (1 - clamp(v)) ** 3;
const tau = Math.PI * 2;
const mint = '#59fbb3',
  amber = '#ff9f35';

function text(
  c: Ctx,
  label: string,
  x: number,
  y: number,
  size: number,
  color: string,
  max: number,
) {
  c.fillStyle = color;
  c.font = 'bold ' + size + 'px monospace';
  c.textAlign = 'center';
  c.fillText(label, x, y, max);
}

function gate(c: Ctx, x: number, open: number, phase: number) {
  if (!open) return;
  c.save();
  c.translate(x, 0);
  c.scale(Math.sign(x) * open, open);
  const g = c.createLinearGradient(-22, 0, 21, 0);
  g.addColorStop(0, '#03010d');
  g.addColorStop(0.68, '#211e40');
  g.addColorStop(1, '#dfdeff');
  c.fillStyle = g;
  c.beginPath();
  c.moveTo(0, -104);
  c.lineTo(-21, 2);
  c.lineTo(20, 2);
  c.closePath();
  c.shadowColor = '#afafff';
  c.shadowBlur = 15;
  c.fill();
  c.strokeStyle = '#fff';
  c.lineWidth = 2;
  c.stroke();
  c.shadowBlur = 0;
  for (let i = 0; i < 27; i++) {
    const p = (i * 0.373 + phase / 670) % 1;
    c.fillStyle = i % 2 ? '#b9b6ff' : '#fff';
    c.fillRect(Math.sin(i * 49) * (23 - p * 14), -100 * p, 1, 1 + (i % 5));
  }
  c.restore();
}

function lockIn(c: Ctx, ms: number, side: number, target: Actor, name: string) {
  const portals = ease(ms / 360) * clamp((2780 - ms) / 390);
  const entry = 112;
  gate(c, -entry, portals, ms);
  gate(c, entry, portals, ms);
  // Clip at the two doorways, wrapping the same pose to the other edge.
  if (ms < 2520) {
    const x =
      ms < 490
        ? 70
        : ms < 990
          ? 70 + 86 * ((ms - 490) / 500) ** 2
          : ms < 1830
            ? -68 + (224 * (ms - 990)) / 840
            : -68 + (224 * (ms - 1830)) / 690;
    const pose = ms < 160 ? 'hurt' : ms < 380 ? 'guard' : ms < 540 ? 'load' : 'dash';
    c.save();
    c.beginPath();
    c.rect(-entry, -130, entry * 2, 139);
    c.clip();
    for (const offset of [0, -entry * 2]) {
      const at = x + offset;
      if (at < -170) continue;
      if (ms > 540) {
        for (let i = 0; i < 11; i++) {
          c.fillStyle = i % 2 ? '#dfebff87' : '#9d9eff77';
          c.fillRect(at - 28 - ((ms * 0.21 + i * 23) % 51), -9 - ((i * 37) % 59), 13 + i, 0.85);
        }
      }
      target(at, pose, 1, 1, ms < 540 ? 0 : Math.abs(Math.sin(ms * 0.028)) * 5);
    }
    c.restore();
    // Backlight the clipping plane only while the runner crosses a portal.
    const crossing = clamp(1 - Math.abs(x - entry) / 54) * portals;
    if (ms > 490 && crossing > 0) {
      c.save();
      c.globalAlpha *= crossing;
      c.shadowBlur = 12;
      c.shadowColor = '#8ebaff';
      for (const edge of [-entry, entry]) {
        c.fillStyle = '#edfaff';
        c.fillRect(edge - 1.3, -99, 2.6, 100);
        for (let i = 0; i < 15; i++) {
          const k = (ms / 265 + i * 0.273) % 1;
          c.fillRect(edge + Math.sin(i * 50) * k * 19, -k * 94, 2, 1);
        }
      }
      c.restore();
    }
  } else {
    const p = ease((ms - 2520) / 650);
    target(
      -68 + 142 * p,
      p < 0.73 ? 'dash' : 'hurt',
      1,
      1 - p * 0.72,
      45 * p + 18 * Math.sin(Math.PI * p),
    );
  }
  if (ms < 2500) return;
  // Undo the corner reflection for dashboard typography.
  const build = ease((ms - 2500) / 650);
  c.save();
  c.translate(72, -52);
  c.scale(side * build * 0.85, build * 0.85);
  c.fillStyle = '#06060afc';
  c.strokeStyle = '#c4c6d6';
  c.lineWidth = 0.8;
  c.beginPath();
  c.roundRect(-65, -48, 130, 96, 5);
  c.fill();
  c.stroke();
  c.fillStyle = '#16161d';
  c.fillRect(-64, -25, 128, 1);
  text(c, '▲  PRODUCTION', 0, -33, 9, 'white', 111);
  text(c, name.toLowerCase() + '.vercel.app', 0, -12, 8, '#bfc0cb', 119);
  c.save();
  c.translate(-38, 18);
  c.scale(side, 1);
  target(0, 'hurt', -1, 0.32, -16);
  c.restore();
  const ready = ms >= revealAt;
  c.fillStyle = ready ? mint : amber;
  c.shadowColor = c.fillStyle;
  c.shadowBlur = 8;
  c.beginPath();
  c.arc(-10, 9, 3.2, 0, tau);
  c.fill();
  c.shadowBlur = 0;
  text(c, ready ? 'Ready' : 'Building', 22, 13, 11, '#fff', 56);
  text(c, ready ? 'Deployment' : 'Deploying…', 18, 27, 8, '#dddde5', 78);
  if (ready) text(c, 'successful', 18, 37, 8, mint, 78);
  c.restore();
}

function challenge(c: Ctx, ms: number, side: number, target: Actor) {
  const x = 70;
  const open = ease(ms / 370);
  const collapse = ease((ms - 2540) / 630);
  c.save();
  c.translate(x, -52);
  c.scale(side * 0.93, 0.93);
  const r = 58 * open;
  c.fillStyle = '#1e100ad9';
  c.strokeStyle = amber;
  c.lineWidth = 1.3;
  c.shadowColor = '#ff721d';
  c.shadowBlur = 12;
  c.beginPath();
  c.roundRect(-r, -r, r * 2, r * 2, 4);
  c.fill();
  c.stroke();
  c.shadowBlur = 0;
  if (ms > 340) {
    text(c, collapse > 0.9 ? 'JUST A MOMENT…' : 'VERIFY YOU ARE HUMAN', 0, -40, 8, '#ffdbac', 109);
    const n = Math.floor((ms - 340) / 430);
    const phase = ((ms - 340) % 430) / 430;
    if (collapse < 1) {
      c.save();
      c.scale(side, 1);
      const reach = Math.sin(Math.PI * phase);
      target(
        13 - 10 * reach,
        ms > 2540 ? 'hurt' : phase < 0.22 ? 'load' : phase < 0.67 ? 'jab' : 'guard',
        -1,
        0.72 * (1 - collapse),
        -38 + 40 * collapse,
      );
      c.restore();
      // Each successful click spawns more challenges.
      for (let i = 0; i < Math.min(24, 2 ** n); i++) {
        const a = i * 2.4 + ms * 0.001;
        const px = i === 0 ? -32 * side : Math.cos(a) * (24 + (i % 4) * 8);
        const py = i === 0 ? -7 : 4 + Math.sin(a) * (20 + (i % 3) * 8);
        const size = i === 0 ? 17 : 11;
        c.save();
        c.translate(px * (1 - collapse), py * (1 - collapse));
        c.fillStyle = '#171219';
        c.strokeStyle = '#ffb760';
        c.lineWidth = 1;
        c.fillRect(-size / 2, -size / 2, size, size);
        c.strokeRect(-size / 2, -size / 2, size, size);
        if (i === 0 && phase > 0.32) {
          c.strokeStyle = mint;
          c.lineWidth = 2.3;
          c.beginPath();
          c.moveTo(-5, 0);
          c.lineTo(-1, 4);
          c.lineTo(6, -5);
          c.stroke();
        }
        c.restore();
      }
    }
    if (collapse > 0) {
      c.save();
      c.scale(collapse, collapse);
      for (let i = 0; i < 12; i++) {
        c.fillStyle = 'rgba(255,160,57,' + (0.14 + i * 0.075) + ')';
        c.save();
        c.rotate(((i + Math.floor(ms / 74)) * tau) / 12);
        c.fillRect(-1.9, 15, 3.8, 9);
        c.restore();
      }
      c.restore();
      if (collapse > 0.9) text(c, 'Checking your browser…', 0, 42, 8, '#fff1dd', 108);
    } else text(c, 'Challenge ' + (n + 1) + ' / ∞', 0, 51, 8, '#fff1dd', 100);
  }
  c.restore();
}

function debris(c: Ctx, ms: number, ink: string) {
  const p = clamp(ms / 680);
  if (!p || p === 1) return;
  c.save();
  c.globalAlpha *= 1 - p * p;
  c.fillStyle = ink;
  for (let i = 0; i < 29; i++) {
    const x = (i % 2 ? 1 : -1) * (10 + (i % 7) * 4 + p * (12 + (i % 6) * 5));
    const y = p * (p - 1) * (48 + ((i * 71) % 133));
    c.fillRect(x, y, 1 + (i % 4), 1 + (i % 3));
  }
  c.restore();
}

function sunset(c: Ctx, ms: number, side: number, target: Actor, name: string) {
  const rise = ease((ms - 1660) / 620);
  const sink = clamp((ms - 650) / 970);
  const orbit = ease(ms / 900);
  c.save();
  c.translate(71, 0);
  c.save();
  c.globalAlpha *= orbit;
  c.translate(0, 15 * (1 - orbit));
  prop(c, 'yard', 0, -74, 120);
  c.restore();
  // An elliptical fissure opens, then the fighter drops behind its front lip.
  const gap = ease(ms / 500) * (1 - rise);
  c.save();
  c.shadowColor = '#b198ff';
  c.shadowBlur = 19;
  c.fillStyle = '#100a23';
  c.strokeStyle = '#b39af4';
  c.lineWidth = 1.5;
  c.beginPath();
  c.ellipse(0, 0, 51 * gap, 9 * gap, 0, 0, tau);
  c.fill();
  c.stroke();
  c.restore();
  c.save();
  c.beginPath();
  c.rect(-100, -160, 200, 163);
  c.clip();
  if (sink < 1) {
    target(
      Math.sin(ms * 0.032) * sink * 6,
      ms < 320 ? 'hurt' : sink < 0.26 ? 'guard' : 'hurt',
      -1,
      1,
      12 * Math.sin(Math.PI * sink) - 125 * sink * sink,
    );
  }
  if (rise > 0) {
    c.translate(0, 109 * (1 - rise));
    prop(c, 'grave', 0, -49, 102);
    c.scale(side, 1);
    text(c, 'R.I.P.', 0, -65, 10, '#ede7ff', 42);
    text(c, name.toUpperCase(), 0, -50, 10, '#fff7de', 49);
    text(c, 'SUNSET', 0, -36, 7, '#d5cbf5', 45);
  }
  c.restore();
  debris(c, ms - 510, '#a895da');
  debris(c, ms - 1750, '#bca882');
  if (ms > 2260) {
    const p = clamp((ms - 2260) / (revealAt - 2260));
    const bounce =
      ms > revealAt
        ? Math.max(0, 1 - (ms - revealAt) / 300) * Math.abs(Math.sin((ms - revealAt) * 0.022))
        : 0;
    c.save();
    c.translate(-130 + 153 * p, -63 + 49 * p - 53 * 4 * p * (1 - p) - bounce * 6);
    c.rotate(-3.6 * (1 - p) + 0.39);
    prop(c, 'bouquet', 0, 0, 43);
    c.restore();
  }
  c.restore();
}

function unmount(c: Ctx, ms: number, side: number, target: Actor) {
  const deploy = ease(ms / 520),
    pull = clamp((ms - 1210) / 930),
    retract = 1 - ease((ms - 2030) / 350);
  const eject = clamp((ms - 2380) / 790);
  const bounce = clamp((ms - revealAt) / 480);
  c.save();
  c.translate(65, 0);
  if (eject < 1) {
    c.save();
    c.scale(1, 0.19);
    c.fillStyle = '#080c18';
    c.shadowColor = '#22ffed';
    c.shadowBlur = 22;
    c.beginPath();
    c.arc(0, 0, 58 * deploy, 0, tau);
    c.fill();
    c.rotate(ms * 0.006);
    prop(c, 'platter', 0, 0, 114 * deploy);
    c.restore();
  }
  if (ms < 2350) {
    const reach = ease((ms - 440) / 660);
    const height = (reach * 63 * (1 - pull) + 6) * retract;
    const spread = (43 - 21 * reach + 19 * pull) * retract;
    c.save();
    c.beginPath();
    c.rect(-80, -155, 160, 157);
    c.clip();
    if (pull < 1) {
      const lift =
        ms < 1090 ? Math.sin(ms * 0.008) * 3 : 10 * Math.sin(Math.PI * pull) - 113 * pull * pull;
      target(
        0,
        ms < 440 ? 'guard' : ms < 1040 ? 'block' : 'hurt',
        -1,
        1 - 0.48 * pull * pull,
        lift,
      );
    }
    // The near and far grippers rotate inward, meeting at the target's ribs.
    for (const d of [-1, 1]) {
      const x = d * spread;
      const base = d * 49 * retract;
      const angle = Math.atan2(-height, x - base);
      c.save();
      c.translate(base, 3);
      c.rotate(angle);
      const distance = Math.hypot(height, x - base);
      c.fillStyle = '#122432';
      c.fillRect(0, -7, distance, 14);
      c.fillStyle = '#74c0cf';
      c.fillRect(0, -4, distance, 3);
      c.fillStyle = '#ffb02e';
      c.fillRect(0, 2, distance, 2);
      const width = Math.min(70, distance * 1.6) * deploy;
      prop(c, 'claw', distance - width * 0.34, 0, width);
      c.restore();
    }
    c.restore();
    if (ms >= 1080 && ms < 1450) {
      const p = (ms - 1080) / 370;
      for (const d of [-1, 1]) {
        c.save();
        c.translate(d * 19, -59);
        c.fillStyle = '#8ffff8';
        c.globalAlpha *= 1 - p;
        for (let i = 0; i < 10; i++) {
          c.rotate(2.4);
          c.fillRect(18 * p, 0, 9, 1.6);
        }
        c.restore();
      }
    }
  }
  if (eject > 0) {
    const lift = -4 - 38 * eject - 61 * 4 * eject * (1 - eject) - 10 * Math.sin(Math.PI * bounce);
    c.save();
    c.translate(0, lift);
    c.scale(1, 0.19 + 0.81 * ease(eject));
    c.rotate(eject * tau * 2 + 0.19 * Math.sin(bounce * tau) * (1 - bounce));
    prop(c, 'platter', 0, 0, 114 - 30 * eject);
    c.restore();
    if (ms >= revealAt) {
      debris(c, ms - revealAt, '#61ffdf');
      c.save();
      c.scale(side, 1);
      c.fillStyle = '#031c24';
      c.strokeStyle = '#5bffea';
      c.lineWidth = 0.9;
      c.fillRect(-46, -17, 92, 16);
      c.strokeRect(-46, -17, 92, 16);
      text(c, 'UNMOUNTED', 0, -6, 10, '#8ffff2', 84);
      c.restore();
    }
  }
  c.restore();
}

// Floor-relative units. The winner stands on the left before reflection.
export function cinematic(
  c: Ctx,
  kind: FeaturedWinner,
  ms: number,
  side: number,
  winner: Actor,
  target: Actor,
  name: string,
) {
  const locked = kind === 'vercel';
  const resolve = clamp((ms - revealAt) / 230);
  c.fillStyle = '#030518aa';
  c.beginPath();
  c.ellipse(-66, 0, 34, 5, 0, 0, tau);
  c.fill();
  if (locked && ms > revealAt) {
    const i = Math.min(5, Math.floor((ms - revealAt) / 200));
    const center = [287, 774, 1265, 298, 778, 1263][i];
    const floor = i < 3 ? 496 : 1008;
    c.drawImage(images.get(tie)!, center - 160, floor - 490, 320, 490, -99, -102, 66, 102);
  } else {
    winner(
      -59 - 7 * ease(ms / 500),
      ms < 370 || locked
        ? 'guard'
        : ms > revealAt
          ? 'victory'
          : kind === 'gcp' && ms > 2100
            ? 'jab'
            : kind === 'archil'
              ? 'load'
              : 'block',
      1,
    );
  }
  if (locked) lockIn(c, ms, side, target, name);
  else if (kind === 'gcp') sunset(c, ms, side, target, name);
  else if (kind === 'archil') unmount(c, ms, side, target);
  else challenge(c, ms, side, target);
  if (ms >= revealAt && resolve < 1) {
    c.save();
    c.translate(70, -52);
    c.globalAlpha *= 1 - resolve;
    c.fillStyle = locked ? '#fff' : kind === 'archil' ? mint : kind === 'gcp' ? '#d8cafa' : amber;
    for (let i = 0; i < 24; i++) {
      c.rotate(tau / 24);
      c.fillRect(66 + resolve * 35, 0, i % 3 ? 6 : 14, 1.6);
    }
    c.restore();
  }
}
