import { rootNetwork, ascension, mountAll, billing, freeze, surge, rain } from './finish';
import type { Star } from './choreography';
// Local coordinates run from the caster at -80 to the opponent at +80.
export function effect(
  c: CanvasRenderingContext2D,
  id: Star,
  p: number,
  dir: number,
  color: string,
  clone: () => void,
  extractSoul: () => void,
) {
  const reach = Math.min(1, p * 1.6);
  c.globalAlpha = Math.min(1, p * 7, (1 - p) * 7);
  c.lineWidth = 2;
  c.strokeStyle = color;
  c.fillStyle = color;
  function circle(x: number, y: number, r: number, fill: string) {
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fillStyle = fill;
    c.fill();
  }
  function line(points: number[][], ink: string, width = 2) {
    c.strokeStyle = ink;
    c.lineWidth = width;
    c.beginPath();
    for (const [x, y] of points) c.lineTo(x, y);
    c.stroke();
  }
  function label(text: string, x: number, y: number, size: number, ink: string) {
    c.save();
    c.translate(x, y);
    c.scale(dir, 1);
    c.textAlign = 'center';
    c.font = 'bold ' + size + 'px monospace';
    c.fillStyle = ink;
    c.fillText(text, 0, 0);
    c.restore();
  }
  switch (id) {
    case 'vercel':
      ascension(c, p);
      break;
    case 'archil':
      mountAll(c, p);
      break;
    case 'boat':
      surge(c, p);
      break;
    case 'modal':
      rain(c, p, dir);
      break;
    case 'aws':
      billing(c, p, dir);
      break;
    case 'boxd': {
      const r = 54 - 24 * reach;
      c.translate(67, -48);
      const glass = c.createLinearGradient(-r, -r, r, r);
      glass.addColorStop(0, '#ffced995');
      glass.addColorStop(0.5, '#aa336a33');
      glass.addColorStop(1, '#ff8eada9');
      c.fillStyle = glass;
      c.shadowColor = '#ff76aa';
      c.shadowBlur = 7;
      c.lineWidth = 1.3;
      c.fillRect(-r, -r, 2 * r, 2 * r);
      c.strokeRect(-r, -r, 2 * r, 2 * r);
      c.strokeRect(-r + 12, -r - 12, 2 * r, 2 * r);
      for (const corner of [-1, 1]) {
        for (const y of [-r, r]) {
          c.fillStyle = '#ffe4d3';
          c.fillRect(corner * r - 2, y - 2, 4, 4);
        }
      }
      for (const x of [-r, r])
        for (const y of [-r, r])
          line(
            [
              [x, y],
              [x + 12, y - 12],
            ],
            '#ffe1c7',
          );
      break;
    }
    case 'daytona':
      freeze(c, p);
      break;
    case 'cloudflare': {
      const glow = Math.max(0, 1 - Math.abs(p - 0.32) * 9);
      c.save();
      c.translate(-39, -48);
      c.shadowColor = '#ff9d24';
      c.shadowBlur = 10 + glow * 25;
      c.beginPath();
      c.moveTo(0, -44);
      c.quadraticCurveTo(12, -34, 32, -33);
      c.quadraticCurveTo(37, 15, 0, 44);
      c.quadraticCurveTo(-37, 15, -32, -33);
      c.quadraticCurveTo(-12, -34, 0, -44);
      const fill = c.createLinearGradient(-30, 0, 30, 0);
      fill.addColorStop(0, '#ff700030');
      fill.addColorStop(0.7, '#ff8800a0');
      fill.addColorStop(1, '#fff190e0');
      c.fillStyle = fill;
      c.fill();
      c.strokeStyle = glow > 0.4 ? 'white' : '#ffc04c';
      c.lineWidth = 2.2;
      c.stroke();
      c.clip();
      c.strokeStyle = '#ffdf8877';
      c.lineWidth = 0.5;
      for (let j = -4; j <= 4; j++)
        for (let i = -3; i <= 3; i++) {
          c.beginPath();
          for (let k = 0; k <= 6; k++) {
            const angle = (k * Math.PI) / 3;
            c.lineTo(
              i * 12 + 8 * Math.cos(angle),
              j * 13.86 + (i % 2) * 6.93 + 8 * Math.sin(angle),
            );
          }
          c.stroke();
        }
      circle(-10, 1, 7, 'white');
      circle(0, -4, 11, 'white');
      circle(11, 2, 6, 'white');
      c.fillRect(-11, 0, 22, 8);
      c.restore();
      const x = p < 0.32 ? 70 - p * 210 : 3 + Math.min(1, (p - 0.32) * 2.5) * 77;
      c.shadowColor = '#ff8100';
      c.shadowBlur = 16;
      for (let i = 5; i >= 0; i--)
        circle(x + (p < 0.32 ? 1 : -1) * i * 4, -46, 10 - i * 1.5, i ? '#ff8c0088' : '#fff6c3');
      break;
    }
    case 'e2b':
      c.translate(-68, -50);
      c.shadowColor = color;
      c.shadowBlur = 6;
      for (let i = 0; i < 32; i++) {
        c.rotate(Math.PI / 16);
        c.fillStyle = i % 4 ? '#ffe2fc' : '#ff53ac';
        c.fillRect(0, -45, 1.4, i % 4 ? 3 : 7);
      }
      c.rotate(-p * 12);
      c.beginPath();
      c.arc(0, 0, 47, 0.4, 6.15);
      c.lineWidth = 4;
      c.stroke();
      line(
        [
          [45, 13],
          [49, -6],
          [34, 6],
        ],
        color,
        4,
      );
      line(
        [
          [0, -34],
          [0, 0],
          [23, 3],
        ],
        'white',
        4,
      );
      break;
    case 'exe':
      extractSoul();
      break;
    case 'gcp':
      c.translate(64, -44);
      c.rotate(-0.26);
      c.scale(1.28 - reach * 0.42, 1.28 - reach * 0.42);
      c.fillStyle = '#461022dd';
      c.fillRect(-55, -17, 110, 34);
      c.strokeStyle = '#ff6266';
      c.strokeRect(-55, -17, 110, 34);
      label('DEPRECATED', 0, 5, 17, '#ff8888');
      break;
    case 'tensorlake': {
      const frontier = Math.min(1, p * 1.47);
      c.shadowColor = color;
      c.shadowBlur = 7;
      for (let i = 0; i < 16; i++) {
        let x = -68,
          y = -53;
        for (let depth = 0; depth < 4; depth++) {
          const f = Math.max(0, Math.min(1, frontier * 4 - depth));
          if (!f) break;
          const next = x + 37 * f,
            ny = y + (((i >> depth) & 1 ? 1 : -1) * 23 * f) / 2 ** depth;
          line(
            [
              [x, y],
              [next, ny],
            ],
            '#b4ed6188',
            0.72,
          );
          x = next;
          y = ny;
        }
        c.fillStyle = color;
        c.beginPath();
        c.moveTo(x + 6, y);
        c.lineTo(x - 5, y - 2);
        c.lineTo(x - 3, y + 2);
        c.fill();
        circle(x, y, 1.4, 'white');
      }
      break;
    }
    case 'prime-intellect':
      rootNetwork(c, p);
      break;
    case 'freestyle':
      for (let i = -1; i <= 1; i++) {
        const branch = i * 40;
        const x = -74 + 150 * reach;
        const y = -48 + branch * Math.sin(Math.PI * reach);
        line(
          [
            [-74, -48],
            [-48, -48],
            [-25, -48 + branch],
            [20, -48 + branch],
            [52, -48],
            [x, y],
          ],
          color,
          1.6,
        );
        circle(-25, -48 + branch, 4, 'white');
        circle(20, -48 + branch, 4, color);
        c.save();
        c.translate(x - 27, y + 24);
        c.scale(0.55, 0.55);
        c.globalAlpha *= 0.8;
        clone();
        c.restore();
      }
      break;
  }
}
