// Build the "what is on now" data for the world channels in the TV page (mostly film and series channels).
// Usage: node scripts/build-channel-guide.mjs <output folder>
//
// The Israeli channels have epg.json (build-epg.mjs). Of the world list, the Pluto TV and Samsung TV Plus
// channels carry their provider's own channel id in the stream address, so their guide is matched by that id
// and never by name. Channels without a match get no entry, and the page then shows no name.
// The page fetches only the small file that holds the channel being watched: g/<shard>.json, see guideShard().
import { mkdirSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { createInterface } from 'node:readline';
import { Readable } from 'node:stream';

const out = process.argv[2] || 'guide-data';
const now = Date.now(), HOURS = 24, SHARDS = 64, MIN = 60e3;
const LISTS = ['https://raw.githubusercontent.com/iptv-org/iptv/gh-pages/index.m3u',
  'https://raw.githubusercontent.com/Free-TV/IPTV/master/playlist.m3u8'];
const FEEDS = { plu: 'PlutoTV', stvp: 'SamsungTVPlus' };

// Same function in tv/index.html
const guideShard = k => { let h = 0; for (const c of k) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h % SHARDS; };

const get = async url => {
  const r = await fetch(url, { signal: AbortSignal.timeout(120e3) });
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  return Buffer.from(await r.arrayBuffer());
};
const decode = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&amp;/g, '&').trim();
const time = v => { const m = /^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d) \+0000$/.exec(v); return m ? Date.UTC(m[1], m[2] - 1, m[3], m[4], m[5], m[6]) : NaN; };
const tag = (b, n) => { const m = new RegExp(`<${n}(?: [^>]*)?>([^<]*)</${n}>`).exec(b); return m ? decode(m[1]) : ''; };

// Season and episode, or the episode's name. Some channels number episodes from the start of the whole series
// ("S05E92"), so a high number in a later season is not shown as an episode of that season.
function episode(block, title) {
  const m = /<episode-num system="onscreen">S(\d+)E(\d+)</.exec(block);
  if (m && +m[1] && +m[2] && (+m[1] === 1 || +m[2] <= 30)) return [+m[1], +m[2]];
  const sub = tag(block, 'sub-title');
  return sub && !title.includes(sub) ? sub : 0;
}

const wanted = { plu: new Set(), stvp: new Set() };
for (const url of LISTS) {
  for (const m of (await get(url)).toString('utf8').matchAll(/^https?:\/\/jmp2\.uk\/(plu|stvp)-([^./?\s]+)/gm)) wanted[m[1]].add(m[2]);
}

const channels = {};
for (const [kind, folder] of Object.entries(FEEDS)) {
  if (!wanted[kind].size) continue;
  try {
    const xml = gunzipSync(await get(`https://raw.githubusercontent.com/matthuisman/i.mjh.nz/master/${folder}/all.xml.gz`));
    let block = '';
    const done = () => {
      const h = /<programme channel="([^"]+)" start="([^"]+)" stop="([^"]+)"/.exec(block);
      if (!h || !wanted[kind].has(h[1])) return;
      const s = time(h[2]), e = time(h[3]), t = tag(block, 'title');
      if (!t || !(e > s) || e <= now || s > now + HOURS * 60 * MIN) return;
      (channels[`${kind}-${h[1]}`] ||= []).push([Math.round(s / MIN), Math.round(e / MIN), t, episode(block, t)]);
    };
    for await (const line of createInterface({ input: Readable.from(function* () { for (let i = 0; i < xml.length; i += 1 << 20) yield xml.subarray(i, i + (1 << 20)); }()) })) {
      if (line.includes('<programme ')) block = '';
      block += line;
      if (line.includes('</programme>')) { done(); block = ''; }
    }
  } catch (err) { console.warn(`${folder}: ${err.message}`); }
  const have = Object.keys(channels).filter(k => k.startsWith(kind + '-')).length;
  console.log(`${folder}: ${have} of ${wanted[kind].size} channels in our list have a guide`);
}

const keys = Object.keys(channels);
if (keys.length < 300) { console.error(`Only ${keys.length} channels, keeping the previous data.`); process.exit(1); }
mkdirSync(`${out}/g`, { recursive: true });
const shards = Array.from({ length: SHARDS }, () => ({}));
for (const k of keys) shards[guideShard(k)][k] = channels[k].sort((a, b) => a[0] - b[0]);
shards.forEach((c, i) => writeFileSync(`${out}/g/${i}.json`, JSON.stringify({ updated: now, c })));
console.log(`Wrote ${keys.length} channels, ${Object.values(channels).reduce((n, l) => n + l.length, 0)} programmes.`);
