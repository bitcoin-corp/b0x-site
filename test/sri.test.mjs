// No script comes from someone else's host, ours on another host are pinned with an SRI hash, and the sign-in ticket never sits in page storage.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (f) => readFileSync(new URL(f, root), 'utf8');
const pages = [...readdirSync(root).filter((f) => f.endsWith('.html')), 'gen.mjs'];

test('every external <script src> carries integrity + crossorigin', () => {
  for (const f of pages) {
    for (const tag of read(f).match(/<script\b[^>]*\bsrc="https?:\/\/[^"]+"[^>]*>/g) || []) {
      assert.match(tag, /\bintegrity="sha(384|512)-[A-Za-z0-9+/=]+"/, `${f}: ${tag}`);
      assert.match(tag, /\bcrossorigin="anonymous"/, `${f}: ${tag}`);
    }
  }
});

// Card-skimming code has been slipped into files on public CDNs, so we serve our own copies (vendor/).
test('the only outside script host is our own connect.bwalletx.com', () => {
  for (const f of [...pages, 'hub/app.js', 'hub/landing.js', 'bwx.js', 'home.js', 'dash.js', 'new.js']) {
    for (const [, host] of read(f).matchAll(/(?:<script\b[^>]*\bsrc=|\[|\bimport\(|\bfrom\s*|\.src\s*=\s*)["'`]https?:\/\/([^/"'`]+)/g))
      assert.equal(host, 'connect.bwalletx.com', f);
  }
});

test('the vendored QR file is the npm qrcode-generator@1.4.4 one, and every tag pins its hash', () => {
  const file = readFileSync(new URL('vendor/qrcode-generator/qrcode-1.4.4.js', root));
  assert.equal(createHash('sha256').update(file).digest('hex'), '18ae399f81182bc9de916e9c77b195df20cc58d6f2d55a62b085a299f1bf1780');
  const sri = `sha384-${createHash('sha384').update(file).digest('base64')}`;
  let tags = 0;
  for (const f of [...pages, 'hub/app.js']) {
    for (const line of read(f).split('\n').filter((l) => l.includes('/vendor/qrcode-generator/'))) { tags++; assert.ok(line.includes(sri), f); }
  }
  assert.ok(tags >= 3);
});

test("hub/app.js's script loader pins every external script with an SRI hash", () => {
  const src = read('hub/app.js');
  const urls = src.match(/'https:\/\/[^']+\.js'/g) || [];
  assert.ok(urls.length >= 1);
  for (const u of urls) assert.match(src, new RegExp(`${u.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')},\\s*'sha(384|512)-`), u);
  assert.match(src, /s\.integrity = sri; s\.crossOrigin = 'anonymous'/);
});

test('bwx.js never keeps or posts the sign-in ticket (it is an HttpOnly cookie)', () => {
  const src = read('bwx.js');
  assert.doesNotMatch(src, /localStorage/);
  assert.doesNotMatch(src, /ticket\s*[:,}]/);
});
