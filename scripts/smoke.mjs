import assert from 'node:assert/strict';

const base = process.argv[2] ?? 'http://localhost:4173';
const request = (path, options) => fetch(new URL(path, base), options);

const homepage = await request('/');
assert.equal(homepage.status, 200);
const html = await homepage.text();
assert.match(html, /<title>Sandbox Wars<\/title>/);
// Read the delivered HTML: social crawlers do not execute the React app.
const metadata = new Map(
  [...html.matchAll(/<meta\s+(?:property|name)="([^"]+)"\s+content="([^"]*)"[^>]*>/g)].map(
    ([, name, content]) => [name, content],
  ),
);
assert.equal(metadata.get('og:url'), 'https://sandboxwars.dev/');
assert.equal(metadata.get('twitter:card'), 'summary_large_image');
for (const prefix of ['og', 'twitter']) {
  assert.ok(metadata.get(`${prefix}:title`));
  assert.ok(metadata.get(`${prefix}:description`));
  assert.ok(metadata.get(`${prefix}:image:alt`));
  const imageUrl = new URL(metadata.get(`${prefix}:image`));
  assert.equal(imageUrl.origin, 'https://sandboxwars.dev');
  const image = await request(imageUrl.pathname, {
    headers: { 'User-Agent': prefix === 'twitter' ? 'Twitterbot/1.0' : 'LinkedInBot/1.0' },
  });
  assert.equal(image.status, 200);
  assert.match(image.headers.get('content-type'), /^image\/png/);
  const png = Buffer.from(await image.arrayBuffer());
  assert.deepEqual(png.subarray(0, 8), Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  assert.equal(png.readUInt32BE(16), 1200);
  assert.equal(png.readUInt32BE(20), prefix === 'og' ? 630 : 600);
  assert.ok(png.length < 5_000_000);
  if (prefix === 'og') {
    assert.equal(metadata.get('og:image:type'), 'image/png');
    assert.equal(metadata.get('og:image:width'), String(png.readUInt32BE(16)));
    assert.equal(metadata.get('og:image:height'), String(png.readUInt32BE(20)));
  }
}
const scriptPath = html.match(/<script[^>]+src="([^"]+)"/)?.[1];
assert.ok(scriptPath, 'Homepage must include the React entrypoint');
const script = await request(scriptPath);
assert.equal(script.status, 200);
assert.match(script.headers.get('content-type'), /javascript/);

const health = await request('/api/health');
assert.equal(health.status, 200);
assert.equal(health.headers.get('cache-control'), 'no-store');
assert.deepEqual(await health.json(), { status: 'ok', service: 'sandboxwars' });
const head = await request('/api/health', { method: 'HEAD' });
assert.equal(head.status, 200);
assert.equal(await head.text(), '');
const post = await request('/api/health', { method: 'POST' });
assert.equal(post.status, 405);
assert.equal(post.headers.get('allow'), 'GET, HEAD');

for (const path of ['/api', '/api/missing']) {
  const miss = await request(path, { headers: { 'Sec-Fetch-Mode': 'navigate' } });
  assert.equal(miss.status, 404);
  assert.deepEqual(await miss.json(), { error: 'Not found' });
}

// Each route is its own HTML page with its own entry script.
for (const [path, title] of [
  ['/about', 'About · Sandbox Wars'],
  ['/arena', 'Arena · Sandbox Wars'],
]) {
  const page = await request(path, { headers: { 'Sec-Fetch-Mode': 'navigate' } });
  assert.equal(page.status, 200);
  const body = await page.text();
  assert.match(body, new RegExp(`<title>${title}</title>`));
  assert.match(body, /<script[^>]+src="[^"]+"/);
}

const deepLink = await request('/fight/example', {
  headers: { 'Sec-Fetch-Mode': 'navigate' },
});
assert.equal(deepLink.status, 200);
assert.match(await deepLink.text(), /<title>Sandbox Wars<\/title>/);
console.log(
  `Smoke checks passed for ${base}: social metadata and crawler images, assets, health, methods, API 404s, page routes, SPA fallback.`,
);
