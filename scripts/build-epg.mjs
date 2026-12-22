// Convert an XMLTV guide (from iptv-org/epg) into the slim epg.json the app reads.
// Usage: node scripts/build-epg.mjs guide.xml epg.json
// Exits non-zero on thin/empty data so the workflow keeps yesterday's epg.json.
import { readFileSync, writeFileSync } from 'node:fs';

const [input = 'guide.xml', output = 'epg.json'] = process.argv.slice(2);
const xml = readFileSync(input, 'utf8');

const decode = s => s
  .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
  .replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
  .replace(/&amp;/g, '&').trim();

// XMLTV time: 20261222193000 +0200  (offset optional)
const parseTime = v => {
  const m = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})?\s*([+-]\d{4})?$/.exec(v.trim());
  if (!m) return NaN;
  const [, y, mo, d, h, mi, s = '00', off = '+0000'] = m;
  return Date.parse(`${y}-${mo}-${d}T${h}:${mi}:${s}${off.slice(0, 3)}:${off.slice(3)}`);
};

const names = {};
for (const m of xml.matchAll(/<channel id="([^"]+)">([\s\S]*?)<\/channel>/g)) {
  const name = /<display-name[^>]*>([\s\S]*?)<\/display-name>/.exec(m[2]);
  names[m[1]] = name ? decode(name[1]) : m[1];
}

const now = Date.now();
const from = now - 12 * 3600e3;          // keep a little of today already aired
const till = now + 7 * 24 * 3600e3;      // up to a week ahead, whatever the source gives
const channels = {};
let total = 0;
for (const m of xml.matchAll(/<programme start="([^"]+)" stop="([^"]+)" channel="([^"]+)">([\s\S]*?)<\/programme>/g)) {
  const s = parseTime(m[1]), e = parseTime(m[2]), id = m[3];
  if (!Number.isFinite(s) || !Number.isFinite(e) || e <= from || s > till) continue;
  const title = /<title[^>]*>([\s\S]*?)<\/title>/.exec(m[4]);
  const t = title ? decode(title[1]) : '';
  if (!t) continue;
  (channels[id] ??= { name: names[id] || id, programmes: [] }).programmes.push({ t, s, e });
  total++;
}
for (const c of Object.values(channels)) {
  c.programmes.sort((a, b) => a.s - b.s);
  c.programmes = c.programmes.filter((p, i, a) => i === 0 || p.s !== a[i - 1].s || p.t !== a[i - 1].t);
}

const ids = Object.keys(channels);
if (ids.length < 8 || total < 100 || !channels.kan11 || !channels.keshet12) {
  console.error(`Refusing thin guide: ${ids.length} channels, ${total} programmes. Keeping previous epg.json.`);
  process.exit(1);
}

writeFileSync(output, JSON.stringify({
  updated: new Date(now).toISOString(),
  source: 'yes.co.il via iptv-org/epg',
  channels,
}));
console.log(`Wrote ${output}: ${ids.length} channels, ${total} programmes.`);
