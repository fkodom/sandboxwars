import assert from 'node:assert/strict';
import { readFile, mkdir, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = new URL('../', import.meta.url);
const roster = JSON.parse(
  await readFile(new URL('output/fighter-study/roster.json', root), 'utf8'),
);
const dataImage = async (path) =>
  `data:image/png;base64,${(await readFile(new URL(path, root))).toString('base64')}`;
const fighters = await Promise.all(
  ['vercel', 'archil'].map(async (id) => ({
    id,
    ...roster[id],
    image: await dataImage(`output/fighter-study/${roster[id].file}`),
  })),
);
const output = new URL('public/social/', root);
await mkdir(output, { recursive: true });
const browser = await chromium.launch();
try {
  const page = await browser.newPage({
    viewport: { width: 1200, height: 630 },
    deviceScaleFactor: 1,
  });
  await page.goto(new URL('output/social-cards/index.html', root).href);
  await page.evaluate(async (fighters) => {
    await document.fonts.ready;
    await Promise.all([...document.images].map((image) => image.decode()));
    for (const fighter of fighters) {
      const image = new Image();
      image.src = fighter.image;
      await image.decode();
      const context = document.getElementById(fighter.id).getContext('2d');
      const frame = fighter.frames[(fighter.idleFrames ?? [0])[0]];
      const height = Math.max(...fighter.frames.slice(0, 6).map((frame) => frame.h));
      const scale = Math.min(436 / height, 460 / frame.w);
      context.imageSmoothingEnabled = false;
      if (fighter.id === 'archil') {
        context.translate(480, 0);
        context.scale(-1, 1);
      }
      context.drawImage(
        image,
        frame.x,
        frame.y,
        frame.w,
        frame.h,
        240 - (frame.anchorX ?? frame.w / 2) * scale,
        458 - frame.h * scale,
        frame.w * scale,
        frame.h * scale,
      );
    }
  }, fighters);
  for (const [platform, height] of [
    ['linkedin', 630],
    ['x', 600],
  ]) {
    await page.evaluate(
      (platform) => document.querySelector('.card').classList.toggle('x', platform === 'x'),
      platform,
    );
    const path = fileURLToPath(new URL(`sandbox-wars-${platform}-v3.png`, output));
    await page.locator('.card').screenshot({ path });
    const png = await readFile(path);
    assert.equal(png.readUInt32BE(16), 1200);
    assert.equal(png.readUInt32BE(20), height);
    assert.ok((await stat(path)).size < 5_000_000, 'Social image must stay under 5 MB');
    console.log(`${path}: 1200 × ${height}, ${Math.round(png.length / 1024)} KB`);
  }
} finally {
  await browser.close();
}
