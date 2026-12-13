type Ctx = CanvasRenderingContext2D;
const clamp = (p: number) => Math.min(1, Math.max(0, p));
const ghosts = new WeakMap<HTMLImageElement, HTMLCanvasElement>();

// Tint the actual hit pose once, retaining the fighter's shading and transparent silhouette.
function specter(sheet: HTMLImageElement, [x, y, w, h]: number[]) {
  const cached = ghosts.get(sheet);
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const c = canvas.getContext('2d')!;
  c.drawImage(sheet, x, y, w, h, 0, 0, w, h);
  const pixels = c.getImageData(0, 0, w, h);
  const data = pixels.data;
  for (let i = 0; i < data.length; i += 4) {
    const light = (data[i] + data[i + 1] * 2 + data[i + 2]) / 4;
    data[i] = light * 1.6;
    data[i + 1] = 105 + light * 1.5;
    data[i + 2] = 81 + light * 1.9;
  }
  c.putImageData(pixels, 0, 0);
  ghosts.set(sheet, canvas);
  return canvas;
}

export function siphon(c: Ctx, p: number, dir: number, sheet: HTMLImageElement, frame: number[]) {
  const spirit = specter(sheet, frame);
  const pull = clamp((p - 0.16) / 0.68);
  const shrink = clamp((p - 0.65) / 0.23);
  const start = -36;
  const x = start + (78 - start) * (1 - pull) ** 1.45;
  const y = -59 - 12 * pull - 8 * Math.sin(pull * Math.PI);
  const green = '#55ffbd';
  c.save();
  c.shadowColor = '#23f89e';
  c.shadowBlur = 8;
  c.save();
  c.globalAlpha *= clamp((0.92 - p) * 12);
  c.fillStyle = '#baffed';
  c.beginPath();
  c.arc(start, -71, 2 + 5 * shrink, 0, Math.PI * 2);
  c.fill();
  // The connection first locks onto the target. Data then travels back toward the caster.
  for (let strand = -1; strand <= 1; strand++) {
    c.lineWidth = strand === 0 ? 1.15 : 0.55;
    c.strokeStyle = strand === 0 ? '#dbfff6' : green;
    c.beginPath();
    for (let i = 0; i <= 48; i++) {
      const f = (i / 48) * clamp(p / 0.16);
      c.lineTo(
        start + (78 - start) * f,
        -71 + 10 * f + (strand * 6 + 3 * Math.sin(13 * f + p * 23)) * Math.sin(Math.PI * f),
      );
    }
    c.stroke();
  }
  if (p > 0.15) {
    const size = (1 - shrink) * 70;
    const width = (size * spirit.width) / spirit.height;
    c.save();
    c.translate(x, y);
    c.scale(-1, 1);
    c.globalAlpha *= clamp((p - 0.15) * 7);
    c.shadowBlur = 16;

    for (let i = 0; i < 3; i++) {
      c.globalAlpha *= i === 0 ? 1 : 0.17;
      c.drawImage(spirit, -width / 2 - i * 5, -size / 2 + i * 2, width, size);
    }
    c.restore();
    c.save();
    c.scale(dir, 1);
    c.textAlign = 'center';
    c.fillStyle = green;
    c.font = 'bold 5px monospace';
    for (let i = 0; i < 26; i++) {
      const f = (i * 0.618 + p * 2) % 1;
      const dy = Math.sin(i * 17 + p * 4) * 19 * Math.sin(f * Math.PI);
      c.fillText(
        (i + Math.floor(p * 13)) % 2 ? '1' : '0',
        dir * (76 - f * (76 - start)),
        -61 - f * 10 + dy,
      );
    }
    c.restore();
  }
  c.restore();
  // Short shell prompt under the action, never a window over the opponent.
  c.scale(dir, 1);
  c.font = 'bold 7px monospace';
  c.textAlign = 'center';
  c.fillStyle = '#031a16ee';
  c.fillRect(-37, -20, 74, 13);
  c.fillStyle = '#a4ffda';
  c.fillText(p < 0.83 ? '$ ssh soul@host' : 'SESSION CLOSED', 0, -11);
  c.restore();
}
