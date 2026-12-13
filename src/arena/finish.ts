import roots from './assets/roots.webp?url';
import fist from './assets/fist.webp?url';
import wave from './assets/wave.webp?url';
import gpu from './assets/gpu.webp?url';
import ice from './assets/ice.webp?url';
import invoice from './assets/invoice.webp?url';
import slam from './assets/slam.webp?url';
import arm from './assets/arm.webp?url';
import portal from './assets/portal.webp?url';
import disk from './assets/disk.webp?url';
import impact from './assets/impact.webp?url';
import acolyte from './assets/acolyte.webp?url';
import type { Star } from './choreography';

type Ctx = CanvasRenderingContext2D;
export const images = new Map<string, HTMLImageElement>();
export function effectsFor(pair: Star[]) {
  return [
    impact,
    ...(pair.includes('prime-intellect') ? [roots, fist] : []),
    ...(pair.includes('boat') ? [wave] : []),
    ...(pair.includes('daytona') ? [ice] : []),
    ...(pair.includes('aws') ? [invoice] : []),
    ...(pair.includes('modal') ? [gpu] : []),
    ...(pair.includes('archil') ? [slam, arm, portal, disk] : []),
    ...(pair.includes('vercel') ? [acolyte] : []),
  ];
}
const clamp = (n: number) => Math.max(0, Math.min(1, n));
export const punches = [0.625, 0.744, 0.863];
export function hit(c: Ctx, x: number, y: number, size: number, p: number) {
  if (p < 0 || p >= 1) return;
  c.save();
  c.translate(x, y);
  c.rotate(p * 0.6);
  c.globalAlpha *= 1 - p * p;
  const s = size * (0.7 + 0.6 * p);
  c.drawImage(images.get(impact)!, -s / 2, -s / 2, s, s);
  c.restore();
}

// All special effects use local coordinates, with the caster on the left.
export function diskSlam(c: Ctx, p: number) {
  const frame = p < 0.104 ? 0 : p < 0.178 ? 1 : p < 0.31 ? 2 : 3;
  const size = frame === 0 ? 125 : 116;
  c.drawImage(
    images.get(slam)!,
    (frame % 2) * 448,
    frame < 2 ? 0 : 448,
    448,
    448,
    -78 - size / 2,
    -size * (frame < 2 ? 0.96 : 0.93),
    size,
    size,
  );
}

export function mountAll(c: Ctx, p: number) {
  if (p < 0.178) return;
  c.globalAlpha = clamp((1 - p) * 13);
  const cyan = '#46fff7',
    root = -44;
  const ripple = clamp((p - 0.178) * 5);
  c.save();
  c.globalAlpha *= 1 - ripple;
  c.strokeStyle = cyan;
  c.lineWidth = 2;
  c.beginPath();
  c.ellipse(root, -1, 52 * ripple, 12 * ripple, 0, 0, Math.PI * 2);
  c.stroke();
  c.restore();
  // A single trunk fans out on the floor. Each branch feeds one portal.
  const ends = [
    [14, -76, -10],
    [-9, -44, 1],
    [23, -15, 12],
  ];
  c.save();
  c.shadowColor = '#00fdf1';
  c.shadowBlur = 7;
  c.lineWidth = 1.2;
  for (const [x, y, z] of ends) {
    const f = clamp((p - 0.2) * 4);
    c.beginPath();
    c.moveTo(root, 0);
    c.lineTo(root + 22 * Math.min(1, f / 0.45), 0);
    if (f > 0.45) c.lineTo(-22 + ((x + 22) * (f - 0.45)) / 0.55, (z * (f - 0.45)) / 0.55);
    c.strokeStyle = cyan;
    c.stroke();
    if (f === 1) {
      c.fillStyle = cyan;
      c.fillRect(x - 4, z - 3, 8, 6);
      c.fillRect(x - 4, z - 4, 4, 2);
      c.fillStyle = '#146775';
      c.fillRect(x - 3, z - 1.5, 6, 3.5);
      c.beginPath();
      c.moveTo(x, z);
      c.lineTo(x, z + (y - z) * clamp((p - 0.45) * 10));
      c.lineWidth = 0.65;
      c.stroke();
    }
  }
  c.restore();
  c.drawImage(images.get(disk)!, root - 12, -6, 24, 10);
  for (const [i, [x, y]] of ends.entries()) {
    const open = clamp((p - 0.438 - i * 0.018) * 9) * clamp((0.994 - p) * 14);
    if (!open) continue;
    c.save();
    c.translate(x, y);
    c.drawImage(images.get(portal)!, -10 * open, -19 * open, 20 * open, 38 * open);
    const nearest = punches.reduce((best, time) =>
      Math.abs(p - time) < Math.abs(p - best) ? time : best,
    );
    const strike = clamp(1 - Math.abs(p - nearest) * 15);
    if (strike > 0) {
      const reach = (71 - x) * (1 - (1 - strike) ** 3);
      c.save();
      c.rotate((i - 1) * 0.025);
      c.beginPath();
      c.rect(0, -14, 100, 28);
      c.clip();
      c.drawImage(images.get(arm)!, reach - 85, -10, 85, 20);
      c.restore();
      hit(c, 71 - x, 0, 30, (p - nearest) / 0.068);
    }
    c.restore();
  }
}
export function ascension(c: Ctx, p: number) {
  c.save();
  for (const [i, x] of [-102, -54, -17].entries()) {
    const rise = clamp((p - i * 0.045) * 5) * clamp((1 - p) * 6);
    c.globalAlpha = rise * 0.91;
    c.drawImage(images.get(acolyte)!, x - 14, -76 * rise - 2 * Math.sin(18 * p + i), 28, 76);
  }
  c.restore();
  c.translate(72, -61);
  const scale = Math.min(1, p * 3.5, Math.max(0, (0.88 - p) * 5));
  c.shadowColor = '#ae99ff';
  c.shadowBlur = 14;
  for (let i = 0; i < 5; i++) {
    c.save();
    const r = scale * (1 - i * 0.15);
    c.scale(r, r);
    c.rotate(i * 0.28 * Math.sin(p * 8) + p * p * p * 2.1);
    c.beginPath();
    c.moveTo(-50, 30);
    c.lineTo(0, -57);
    c.lineTo(50, 30);
    c.closePath();
    c.strokeStyle = i === 0 ? '#fff' : i % 2 ? '#d7baff' : '#85eaff';
    c.lineWidth = i === 0 ? 4 : 1.6;
    c.stroke();
    c.restore();
  }
  if (p > 0.835) {
    const f = (p - 0.835) / 0.165;
    c.globalAlpha = 1 - f;
    c.lineWidth = 3;
    c.strokeStyle = 'white';
    c.beginPath();
    c.arc(0, 0, 60 * f, 0, Math.PI * 2);
    c.stroke();
    c.fillStyle = 'white';
    c.fillRect(-85 * f, -1.5, 170 * f, 3);
  }
}

export function surge(c: Ctx, p: number) {
  const scale = clamp(p * 3.5);
  c.globalAlpha *= clamp((1 - p) * 5);
  c.drawImage(images.get(wave)!, -121 + 204 * p - 42, -90 * scale, 123, 92 * scale);
}
// Alternate lanes around the defender, then drop the last card down the middle.
const drops = [52, 91, 68, 109, 43, 81, 60, 101, 79];
export function rain(c: Ctx, p: number, dir: number) {
  for (const [i, x] of drops.entries()) {
    const last = i === drops.length - 1;
    const start = i * 0.068;
    const fall = last ? 0.31 : 0.35 + (i % 3) * 0.018;
    const t = (p - start) / fall;
    const y = last ? -58 : -33 - ((i * 17) % 42);
    const size = last ? 30 : 21 + (i % 3);
    if (t < 0) continue;
    if (t < 1) {
      const drift = 13 + (i % 4) * 4;
      c.save();
      c.translate(x + drift * (1 - t), -127 + (127 + y) * t * (0.45 + 0.55 * t));
      c.rotate(0.22);
      const trail = c.createLinearGradient(0, -45, 0, 0);
      trail.addColorStop(0, '#70ff3400');
      trail.addColorStop(1, '#70ff34c9');
      c.fillStyle = trail;
      c.fillRect(-size * 0.28, -45, size * 0.56, 45);
      c.fillStyle = '#b4ff92';
      c.fillRect(-1, -26, 2, 26);
      c.rotate((i % 2 ? -1 : 1) * (0.25 + t * 0.54));
      c.scale(dir, 1);
      c.drawImage(images.get(gpu)!, -size / 2, -size / 2, size, size);
      c.restore();
    } else {
      const age = (p - start - fall) / 0.14;
      if (age >= 1) continue;
      c.save();
      c.translate(x, y);
      c.globalAlpha *= 1 - age;
      const radius = last ? 27 : 15;
      c.fillStyle = '#ebffda';
      c.fillRect(-radius * 0.4, -2, radius * 0.8, 4);
      c.fillRect(-2, -radius * 0.4, 4, radius * 0.8);
      c.rotate(i);
      for (let j = 0; j < 7; j++) {
        c.rotate((Math.PI * 2) / 7);
        c.strokeStyle = j % 2 ? '#7dff43' : '#e3ffbc';
        c.lineWidth = last ? 1.9 : 1.2;
        const r = radius * (0.36 + age);
        c.beginPath();
        c.moveTo(r * 0.4, 0);
        c.lineTo(r * 0.72, 2);
        c.lineTo(r * 0.66, -1);
        c.lineTo(r, 0);
        c.stroke();
      }
      c.restore();
    }
  }
}
export function freeze(c: Ctx, p: number) {
  const height = 96 * clamp((p - 0.1) * 2.5);
  if (height <= 0) return;
  c.save();
  c.beginPath();
  c.rect(0, -height, 125, height + 5);
  c.clip();
  c.drawImage(images.get(ice)!, 26, 4 - height, 89, 94);
  c.restore();
}
export function billing(c: Ctx, p: number, dir: number) {
  for (let i = 0; i < 12; i++) {
    const t = clamp((p - i * 0.045) * 2.25);
    if (!t) continue;
    c.save();
    c.translate(72 + 28 * Math.sin(i * 4 + t), -99 + (89 - i * 2.1) * t * t);
    c.scale(dir, 1);
    c.rotate(Math.sin(i + t) * 0.6);
    c.globalAlpha *= clamp(t * 4);
    c.drawImage(images.get(invoice)!, -15, -18, 30, 36);
    c.restore();
  }
}

// Three nodes in the living circuit converge before the fist breaks through.
export function rootNetwork(c: Ctx, p: number) {
  const growth = 1 - (1 - clamp(p / 0.31)) ** 3;
  const fire = clamp((p - 0.34) / 0.3);
  c.save();
  c.translate(-9, -48 * growth);
  c.scale(growth, growth);
  c.shadowColor = '#73ff8b';
  c.shadowBlur = 8;
  c.drawImage(images.get(roots)!, -49, -49, 98, 98);
  for (const [x, y] of [
    [0, -40],
    [-31, 20],
    [28, 20],
  ]) {
    const t = clamp((p - 0.18) / 0.22);
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x * (1 - t), y * (1 - t));
    c.lineWidth = 1.4;
    c.strokeStyle = '#b5ff97';
    c.stroke();
    c.beginPath();
    c.arc(x * (1 - t), y * (1 - t), 3 + Math.sin(p * 20), 0, Math.PI * 2);
    c.fillStyle = '#eaff9e';
    c.fill();
  }
  c.restore();
  if (!fire) return;
  c.save();
  const size = 97 * Math.min(1, fire * 1.65) * clamp((1 - p) * 5);
  const front = -9 + 87 * (1 - (1 - fire) ** 2);
  c.translate(front, -49);
  c.shadowBlur = 13;
  c.shadowColor = '#ffbf34';
  c.drawImage(images.get(fist)!, -size, -size * 0.26, size, size * 0.525);
  c.restore();
  hit(c, 75, -50, 58, (p - 0.61) / 0.23);
}
