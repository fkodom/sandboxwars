import { prop, propSheet } from './props';
import { images } from './finish';
import { finishAt, impacts } from './choreography';

type Ctx = CanvasRenderingContext2D;
const tau = Math.PI * 2;

function glow(c: Ctx, x: number, y: number, r: number, color: string) {
  const light = c.createRadialGradient(x, y, 0, x, y, r);
  light.addColorStop(0, color);
  light.addColorStop(1, color.slice(0, 7) + '00');
  c.fillStyle = light;
  c.fillRect(x - r, y - r, r * 2, r * 2);
}

function rain(c: Ctx, clock: number, glass: boolean) {
  c.lineWidth = 0.38;
  c.strokeStyle = '#badbff70';
  c.beginPath();
  for (let i = 0; i < 156; i++) {
    const x = (i * 59.36) % 480;
    const y = (clock * (glass ? 0.021 : 0.19) * (1 + (i % 4) * 0.13) + i * 41) % 270;
    if (glass && (x < 8 || x > 472 || (x > 168 && x < 314) || y < 42 || y > 142)) continue;
    c.moveTo(x, y);
    c.lineTo(x - (glass ? 0.36 : 1.6), y + 2 + (i % 6));
  }
  c.stroke();
}
function vapor(c: Ctx, x: number, y: number, clock: number) {
  for (let i = 0; i < 8; i++) {
    const p = (i / 8 + clock / 2600) % 1;
    c.save();
    c.globalAlpha = 0.3 * (1 - p);
    glow(c, x + Math.sin(i * 3 + clock / 600) * 7 * p, y - p * 33, 5 + p * 10, '#c0daf5af');
    c.restore();
  }
}

function sparks(c: Ctx, x: number, y: number, shock: number) {
  if (!shock) return;
  const p = 1 - shock;
  c.save();
  c.globalAlpha *= shock;
  for (let i = 0; i < 22; i++) {
    const dx = Math.sin(i * 23) * 22,
      dy = -(i % 9) * 3;
    c.fillStyle = i % 3 ? '#ffb847' : '#feffdf';
    c.fillRect(x + dx * p, y + dy * p + 47 * p * p, 1, 1 + 3 * p);
  }
  c.restore();
}

function reflection(c: Ctx, x: number, y: number, clock: number, color: string, strength: number) {
  c.save();
  c.fillStyle = color;
  for (let i = 0; i < 26; i++) {
    const p = clock * 0.003 + i * 27;
    c.globalAlpha = strength * (0.55 + 0.45 * Math.sin(p)) * (1 - i / 31);
    c.fillRect(
      x + Math.sin(p * 0.73) * (3 + i * 0.27) - 6,
      y + i * 2.7,
      8 + 6 * Math.sin(p * 0.65),
      0.6,
    );
  }
  c.restore();
}

function runway(c: Ctx, time: number, t: number, ko: boolean, shock: number) {
  rain(c, time, true);
  c.fillStyle = 'rgba(0,0,16,' + (ko ? 0.34 : shock * 0.27) + ')';
  c.fillRect(0, 0, 480, 270);
  if (!ko) {
    for (const x of [103, 174, 303, 359]) {
      glow(c, x, 109, 22, '#ffb95822');
      reflection(c, x, 187, time, '#f9a652', 0.27 * (1 - shock));
    }
  }
  const plane = 12 + ((time * 0.009) % 145);
  c.fillStyle = '#ffb885';
  c.fillRect(plane, 44 + plane * 0.125, 1.5, 0.7);
  if (time % 1350 < 125) glow(c, plane, 44 + plane * 0.125, 3, '#ff633cbd');
  // The screen sits inside the brass frame in the original 1672 × 941 painting.
  c.translate(240, 97);
  c.fillStyle = '#011319';
  c.fillRect(-49, 0, 99, 36);
  const ink = ko ? '#ff715a' : '#7affda';
  c.fillStyle = ink;
  c.textAlign = 'center';
  c.font = 'bold 7px monospace';
  const value = t < 1300 ? '$1B' : t < 2600 ? '$500M' : '$80M';
  c.fillText(ko ? 'ACQUIHIRED' : '$0 ARR → ' + value + ' VALUATION', 0, 10, 93);
  c.fillStyle = '#164043';
  for (let y = 14; y < 35; y += 6) c.fillRect(-45, y, 90, 0.25);
  const crash = ko ? Math.min(1, (t - finishAt) / 480) : 0;
  c.strokeStyle = ink;
  c.lineWidth = 0.8;
  c.beginPath();
  for (let i = 0; i <= 90; i++) {
    const x = i / 90;
    const height =
      2 +
      14 * x ** 5 +
      Math.sin(i * 0.28 - time * 0.004) * (1 + shock * 3) +
      0.5 * Math.sin(i + time * 0.012);
    const drop = Math.min(1, crash * 2 + x - 1);
    c.lineTo(i - 45, 33 - height * (1 - Math.max(0, drop)));
  }
  c.stroke();
  glow(c, ((time * 0.045) % 90) - 45, 32, 3, ink + '55');
}

function racks(c: Ctx, time: number, ko: boolean, shock: number) {
  c.fillStyle = 'rgba(1,2,14,' + (ko ? 0.62 : shock * 0.45) + ')';
  c.fillRect(0, 0, 480, 270);
  const alarm = 0.5 + 0.5 * Math.sin(time * 0.005);
  for (let i = 0; i < 72; i++) {
    if (Math.sin(i * 32 + time * 0.01) < 0.1 || (ko && i % 6)) continue;
    const x = 49 + (i % 9) * 43 + ((i * 23) % 17),
      y = 72 + Math.floor(i / 9) * 10;
    c.fillStyle = ko ? '#ff6046' : '#76ecff';
    c.fillRect(x, y, 1.3, 0.66);
  }
  for (const x of [77, 183, 318]) {
    c.fillStyle = ko ? '#ff6644' : '#e0e6ff';
    c.fillRect(x - 23, 11, 46, 1);
    if (ko) {
      c.save();
      c.globalAlpha = 0.45 + 0.45 * alarm;
      glow(c, x, 16, 90, '#ff241ad0');
      glow(c, x, 212, 58, '#ff241a5d');
      c.restore();
    }
  }
  sparks(c, tau * 47, 17, shock);
  sparks(c, 106, 67, shock);
  for (const x of [82, 181, 321])
    reflection(c, x, 180, time, ko ? '#ff5137' : '#7cbeff', ko ? 0.6 * alarm : 0.23);
  vapor(c, 34, 159, time);
  vapor(c, 102, 80, time + 500);
}
function ramen(c: Ctx, time: number, ko: boolean, shock: number) {
  rain(c, time, false);
  vapor(c, 107, 168, time);
  for (const x of [246, 446]) {
    c.save();
    c.translate(x, 80);
    // Mask the original still lantern in the painting behind its animated replacement.
    if (images.get(propSheet)?.naturalWidth) {
      c.fillStyle = '#210e0e';
      c.fillRect(-10, 5, 21, 39);
      c.rotate(0.045 * Math.sin(time * 0.002 + x) + 0.32 * shock * Math.sin((1 - shock) * 8));
      prop(c, 'lantern', 0, 23, 25);
    }
    glow(c, 0, 25, 27, '#ff963363');
    c.restore();
    reflection(c, x, 190, time, '#ffb13a', 0.55);
  }
  reflection(c, 350, 188, time, '#ff3947', 0.6);
  if (ko) sparks(c, 351, 53, shock);
  if (shock)
    for (const x of [112, 225, 365]) {
      for (let i = 0; i < 17; i++) {
        c.fillStyle = '#aad9ff99';
        c.fillRect(
          x + Math.sin(i * 5) * 35 * (1 - shock),
          219 - shock * (1 - shock) * (20 + i * 4),
          1,
          1.8,
        );
      }
    }
  glow(c, 357, 39, 47, '#ff463433');
  for (let i = 0; i < 25; i++) {
    const p = (time / 680 + i * 0.392) % 1;
    c.strokeStyle = 'rgba(160,201,251,' + 0.43 * (1 - p) + ')';
    c.lineWidth = 0.4;
    c.beginPath();
    c.ellipse((i * 73) % 480, 194 + ((i * 37) % 72), 9 * p + shock * 3, 1.5 * p, 0, 0, tau);
    c.stroke();
  }
}
function exchange(c: Ctx, time: number, ko: boolean, shock: number, gpuRain: boolean) {
  const price = gpuRain ? '$99,999' : '$' + (4099 + (Math.floor(time / 720) % 9) * 100);
  const ink = ko ? '#ff6d4a' : gpuRain ? '#a7ff43' : '#ffcb72';
  c.fillStyle = '#150f14';
  c.fillRect(383, 58, 36, 20);
  c.font = 'bold 7px monospace';
  c.textAlign = 'center';
  c.fillStyle = ink;
  c.fillText(ko ? 'SOLD' : 'VRAM', 401, 66);
  c.fillText(ko ? 'OUT' : price, 401, 74);
  glow(c, 401, 69, 24, ink + '48');
  // A shutter-width ticker stays legible even when a portrait crop hides the side sign.
  c.save();
  c.beginPath();
  c.rect(90, 60, 285, 15);
  c.clip();
  c.fillStyle = '#090c19';
  c.fillRect(90, 60, 285, 15);
  c.fillStyle = ink;
  c.font = 'bold 9px monospace';
  const line = ko
    ? 'OUT OF STOCK   ×   '
    : gpuRain
      ? 'GPU RAIN   ▲   ' + price + '   '
      : 'GPU SPOT  ' + price + '   ◆   ';
  const step = c.measureText(line).width;
  for (let x = 90 - ((time * 0.029) % step); x < 375 + step; x += step) c.fillText(line, x, 71);
  c.restore();
  sparks(c, 199, 95, shock);
  sparks(c, 355, 83, shock);
  reflection(c, 69, 191, time, '#ef58ff', 0.32);
  reflection(c, 252, 191, time, ink, 0.31);
}

// Match the stage's bottom-centered CSS crop. Art coordinates are 480 × 270.
export function paintStage(
  c: Ctx,
  id: string,
  w: number,
  h: number,
  time: number,
  t: number,
  ko: boolean,
  gpuRain = false,
) {
  const office = id === 'runway-capital';
  const height = office ? h * 0.84 : Math.max(h, (w * 941) / 1672);
  const width = office && !matchMedia('(max-width: 1050px)').matches ? w : (height * 1672) / 941;
  const shock = impacts.reduce((v, ms) => (t >= ms ? Math.max(0, 1 - (t - ms) / 340) : v), 0);
  c.save();
  c.translate((w - width) / 2, h - height);
  c.scale(width / 480, height / 270);
  if (office) runway(c, time, t, ko, shock);
  if (id === 'datacenter') racks(c, time, ko, shock);
  if (id === 'ramen') ramen(c, time, ko, shock);
  if (id === 'vram-exchange') exchange(c, time, ko, shock, gpuRain);
  c.restore();
}
