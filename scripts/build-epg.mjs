// Build the slim epg.json the app reads, fetching schedules directly.
// Usage: node scripts/build-epg.mjs [ignored] [epg.json]
//
// Sources (verified 2026-12-22):
//  - freetv.tv public programme API: 7 Israeli channels, works from anywhere.
//  - yes.co.il broadcast-schedule API: 20 channels, but geo/IP-blocked from
//    datacenters (returns an HTML block page), so it is best-effort only:
//    if it answers, its extra channels are merged in; if not, we still
//    succeed with the freetv channels.
// Exits non-zero on thin data so the workflow keeps yesterday's epg.json.
import { writeFileSync } from 'node:fs';

const output = process.argv.slice(2).find(a => a.endsWith('.json')) || 'epg.json';
const UA = 'Mozilla/5.0 (Linux; Linux x86_64) AppleWebKit/600.3 (KHTML, like Gecko) Chrome/48.0.2544.291 Safari/600';

// slug -> { name, freetv liveId, yes site_id }
const CHANNELS = {
  kan11:     { name: 'כאן 11',        freetv: '3370462', yes: 'CH30' },
  keshet12:  { name: 'קשת 12',        freetv: '3340020', yes: 'CH34' },
  channel13: { name: 'רשת 13',        freetv: '3328044', yes: 'CH36' },
  now14:     { name: 'עכשיו 14',      freetv: '3457869', yes: 'PT92' },
  i24he:     { name: 'i24NEWS עברית', yes: 'CN28' },
  knesset:   { name: 'ערוץ הכנסת',    freetv: '3362990', yes: 'TV89' },
  kanedu:    { name: 'כאן חינוכית',   freetv: '3370497', yes: 'CH57' },
  makan33:   { name: 'מכאן 33',       freetv: '3371021', yes: 'CH32' },
  channel9:  { name: 'ערוץ 9',        yes: 'TV50' },
  hidabroot: { name: 'הידברות',       yes: 'PT30' },
  sport5:    { name: 'ספורט 5',       yes: 'PT26' },
  '5plus':   { name: 'ספורט 5+',      yes: 'CH54' },
  '5live':   { name: 'ספורט 5 לייב',  yes: 'PT62' },
  '5gold':   { name: 'ספורט 5 גולד',  yes: 'MU03' },
  '5stars':  { name: 'ספורט 5 סטארס', yes: 'CH56' },
  '5sport4k':{ name: 'ספורט 5 4K',    yes: 'CH55' },
  one:       { name: 'ONE',           yes: 'TR01' },
  one2:      { name: 'ONE 2',         yes: 'CH58' },
  junior:    { name: 'ג׳וניור',       yes: 'TA05' },
  musicil:   { name: 'מיוזיק',        yes: 'CH79' },
};

const channels = {};
const add = (slug, title, start, stop) => {
  const s = Date.parse(start), e = Date.parse(stop);
  if (!title || !Number.isFinite(s) || !Number.isFinite(e) || e <= s) return;
  (channels[slug] ??= { name: CHANNELS[slug].name, programmes: [] })
    .programmes.push({ t: String(title).trim(), s, e });
};

const getJson = async url => {
  const r = await fetch(url, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json(); // throws on HTML block pages, which is what we want
};

// Israel-local date parts, independent of the runner's timezone.
const ilDate = offsetDays => {
  const d = new Date(Date.now() + offsetDays * 86400e3);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(d); // YYYY-MM-DD
};
const ilOffset = () => {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Jerusalem', timeZoneName: 'longOffset' })
    .formatToParts(new Date());
  const tz = parts.find(p => p.type === 'timeZoneName').value; // GMT+02:00
  return tz.replace('GMT', '').replace(':', '') || '+0200';
};

// --- freetv.tv: one day per request, today + 2 more days ---
for (const [slug, ch] of Object.entries(CHANNELS)) {
  if (!ch.freetv) continue;
  for (let d = 0; d < 3; d++) {
    const since = `${ilDate(d)}T00:00${ilOffset()}`;
    const till = `${ilDate(d + 1)}T00:00${ilOffset()}`;
    const url = `https://web.freetv.tv/api/products/lives/programmes?liveId[]=${ch.freetv}` +
      `&since=${encodeURIComponent(since)}&till=${encodeURIComponent(till)}&lang=HEB&platform=BROWSER`;
    try {
      for (const item of await getJson(url)) add(slug, item.title, item.since, item.till);
    } catch (err) {
      console.warn(`freetv ${slug} day+${d}: ${err.message}`);
    }
  }
}

// --- yes.co.il: best-effort, adds the channels freetv lacks ---
for (const [slug, ch] of Object.entries(CHANNELS)) {
  if (!ch.yes || channels[slug]?.programmes.length) continue;
  for (let d = 0; d < 2; d++) {
    const [y, m, day] = ilDate(d).split('-').map(Number);
    const url = `https://svc.yes.co.il/api/content/broadcast-schedule/channels/${ch.yes}` +
      `?date=${y}-${m}-${day}&ignorePastItems=true`;
    try {
      const data = await getJson(url);
      for (const item of data.items || []) add(slug, item.title, item.starts, item.ends);
    } catch (err) {
      console.warn(`yes ${slug} day+${d}: ${err.message}`);
      break; // blocked: don't hammer it for every channel/day
    }
  }
}

const now = Date.now();
const from = now - 12 * 3600e3;
let total = 0;
for (const [slug, c] of Object.entries(channels)) {
  c.programmes = c.programmes
    .filter(p => p.e > from)
    .sort((a, b) => a.s - b.s)
    .filter((p, i, a) => i === 0 || p.s !== a[i - 1].s || p.t !== a[i - 1].t);
  if (!c.programmes.length) delete channels[slug];
  else total += c.programmes.length;
}

const ids = Object.keys(channels);
if (ids.length < 5 || total < 50 || !channels.kan11 || !channels.keshet12) {
  console.error(`Refusing thin guide: ${ids.length} channels, ${total} programmes. Keeping previous epg.json.`);
  process.exit(1);
}

writeFileSync(output, JSON.stringify({
  updated: new Date(now).toISOString(),
  source: 'freetv.tv + yes.co.il (best effort)',
  channels,
}));
console.log(`Wrote ${output}: ${ids.length} channels (${ids.join(', ')}), ${total} programmes.`);
