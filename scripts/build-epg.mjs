// Build the slim epg.json the app reads, fetching schedules directly.
// Usage: node scripts/build-epg.mjs [guide.xml] [epg.json]
//
// Why so many sources (2026-12-22): the GitHub Actions run failed because
// freetv.tv (and yes.co.il) block datacenter IPs, even though both answer
// fine from a residential connection. So no single source is trusted:
// every source below is best-effort, the best list per channel wins, and
// still-future programmes from the previous epg.json fill any gaps.
// Sources, roughly in order of preference:
//  - guide.xml from the workflow's iptv-org grab step (mako.co.il, which
//    demonstrably answers from GitHub Actions).
//  - epgshare01.online IL1 XMLTV file: ~119 Israeli channels, ~3 days,
//    hosted as a plain file, so no geo/IP blocking. Community-maintained,
//    hence the freshness checks below.
//  - freetv.tv public programme API: 7 Israeli channels, clean titles,
//    but blocks datacenter IPs.
//  - mako.co.il (Keshet 12) and api.i24news.tv (i24 Hebrew) directly.
//  - yes.co.il broadcast-schedule API: many channels, geo/IP-blocked
//    from datacenters, best-effort only.
//  - top-tv.co.il daily schedule pages: today only, used only for core
//    channels still missing after everything else.
// Exits non-zero on thin/stale data so the workflow keeps yesterday's
// epg.json instead of overwriting a good guide with a worse one.
// EPG_BLOCK_SOURCES=freetv,yes,... skips sources (used to test fallbacks).
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';

const args = process.argv.slice(2);
const xmlInput = args.find(a => a.endsWith('.xml'));
const output = args.find(a => a.endsWith('.json')) || 'epg.json';
const blocked = new Set((process.env.EPG_BLOCK_SOURCES || '').split(',').map(s => s.trim()).filter(Boolean));
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const now = Date.now();
const from = now - 12 * 3600e3;

// slug -> ids in each source. `xmltv` = guide.xml channel id (before @),
// `share` = epgshare01 channel id, `display` = epgshare display-name,
// `top` = top-tv.co.il schedule number.
const CHANNELS = {
  kan11:     { name: 'כאן 11',        freetv: '3370462', yes: 'CH30', xmltv: 'kan11',           share: 'כאן.11.il',          display: 'כאן 11',       top: 11 },
  keshet12:  { name: 'קשת 12',        freetv: '3340020', yes: 'CH34', xmltv: 'keshet12',        share: 'קשת.il',             display: 'קשת',          top: 12 },
  channel13: { name: 'רשת 13',        freetv: '3328044', yes: 'CH36', xmltv: 'channel13',       share: 'רשת.il',             display: 'רשת',          top: 13 },
  now14:     { name: 'עכשיו 14',      freetv: '3457869', yes: 'PT92', xmltv: 'now14',           share: 'ערוץ.14.HD.il',      display: 'ערוץ 14 HD',   top: 14 },
  i24he:     { name: 'i24NEWS עברית', yes: 'CN28', xmltv: 'i24newshebrew', share: 'עברית.i24.il', display: 'עברית i24' },
  knesset:   { name: 'ערוץ הכנסת',    freetv: '3362990', yes: 'TV89', xmltv: 'knessetchannel',  share: 'ערוץ.הכנסת.il',      display: 'ערוץ הכנסת',   top: 99 },
  kanedu:    { name: 'כאן חינוכית',   freetv: '3370497', yes: 'CH57', xmltv: 'kaneducational',  share: 'כאן.חינוכית.il',     display: 'כאן חינוכית' },
  makan33:   { name: 'מכאן 33',       freetv: '3371021', yes: 'CH32', xmltv: 'makan33',         share: 'מכאן.il',            display: 'מכאן',         top: 33 },
  channel9:  { name: 'ערוץ 9',        yes: 'TV50', xmltv: 'channel9', share: 'ערוץ.9.il', display: 'ערוץ 9', top: 9 },
  hidabroot: { name: 'הידברות',       yes: 'PT30', share: 'ערוץ.הידברות.il', display: 'ערוץ הידברות' },
  sport5:    { name: 'ספורט 5',       yes: 'PT26', share: 'ספורט.5.שידור.חי.il', display: 'ספורט 5 שידור חי' },
  '5plus':   { name: 'ספורט 5+',      yes: 'CH54', share: '5PLUS.HD.il', display: '5PLUS HD' },
  '5live':   { name: 'ספורט 5 לייב',  yes: 'PT62', share: '5LIVE.HD.il', display: '5LIVE HD' },
  '5gold':   { name: 'ספורט 5 גולד',  yes: 'MU03', share: '5GOLD.il', display: '5GOLD' },
  '5stars':  { name: 'ספורט 5 סטארס', yes: 'CH56', share: '5STARS.il', display: '5STARS' },
  one:       { name: 'ONE',           yes: 'TR01', share: 'ONE.HD.il', display: 'ONE HD' },
  one2:      { name: 'ONE 2',         yes: 'CH58', share: 'ONE2.HD.il', display: 'ONE2 HD' },
  junior:    { name: 'ג׳וניור',       yes: 'TA05', share: 'ג’וניור.il', display: 'ג’וניור' },
  musicil:   { name: 'מיוזיק',        yes: 'CH79', share: 'מוסיקה.24.il', display: 'מוסיקה 24', top: 24 },
};
const CORE = ['kan11', 'keshet12', 'channel13', 'now14', 'knesset', 'kanedu', 'makan33'];

// source name -> Map(slug -> [{t,s,e}])
const bySource = new Map();
const add = (source, slug, title, start, stop) => {
  const s = typeof start === 'number' ? start : Date.parse(start);
  const e = typeof stop === 'number' ? stop : Date.parse(stop);
  if (!CHANNELS[slug] || !title || !Number.isFinite(s) || !Number.isFinite(e) || e <= s || e <= from) return;
  if (!bySource.has(source)) bySource.set(source, new Map());
  const m = bySource.get(source);
  if (!m.has(slug)) m.set(slug, []);
  m.get(slug).push({ t: String(title).trim(), s, e });
};
const sourceCount = (source, slug) => bySource.get(source)?.get(slug)?.length || 0;
const anyFresh = slug => [...bySource.keys()].some(src => src !== 'previous' && sourceCount(src, slug) > 0);

const fetchOpts = headers => ({
  headers: { 'user-agent': UA, 'accept-language': 'he-IL,he;q=0.9,en;q=0.5', ...headers },
  signal: AbortSignal.timeout(20000),
});
const getText = async (url, headers) => {
  const r = await fetch(url, fetchOpts(headers));
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.text();
};
const getJson = async (url, headers) => JSON.parse(await getText(url, headers)); // throws on HTML block pages

// Israel-local date parts, independent of the runner's timezone.
const ilDate = offsetDays => {
  const d = new Date(now + offsetDays * 86400e3);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(d); // YYYY-MM-DD
};
const ilOffset = () => {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Jerusalem', timeZoneName: 'longOffset' })
    .formatToParts(new Date(now));
  const tz = parts.find(p => p.type === 'timeZoneName').value; // GMT+02:00
  return tz.replace('GMT', '').replace(':', '') || '+0200';
};
// ms epoch for an Israel-local wall time on ilDate(offsetDays), "HH:MM".
const ilTime = (offsetDays, hhmm) => Date.parse(`${ilDate(offsetDays)}T${hhmm}:00${ilOffset().slice(0, 3)}:${ilOffset().slice(3)}`);

// --- XMLTV (guide.xml and epgshare01 share this parser) ---
const decodeEntities = s => s
  .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
  .replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
  .replace(/&amp;/g, '&').trim();
const xmltvTime = v => {
  const m = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})\s*([+-]\d{4})?$/.exec(v.trim());
  if (!m) return NaN;
  const off = m[7] ? `${m[7].slice(0, 3)}:${m[7].slice(3)}` : '+00:00';
  return Date.parse(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}${off}`);
};
const slugByXmltvId = {}, slugByShareId = {}, slugByDisplay = {};
for (const [slug, ch] of Object.entries(CHANNELS)) {
  if (ch.xmltv) { slugByXmltvId[ch.xmltv] = slug; slugByXmltvId[`${ch.xmltv}.il`] = slug; }
  if (ch.share) slugByShareId[ch.share] = slug;
  if (ch.display) slugByDisplay[ch.display] = slug;
}
function parseXmltv(source, xml) {
  const displayById = {};
  for (const m of xml.matchAll(/<channel id="([^"]+)">\s*<display-name[^>]*>([^<]*)<\/display-name>/g)) {
    displayById[m[1]] = decodeEntities(m[2]);
  }
  let n = 0;
  for (const m of xml.matchAll(/<programme start="([^"]+)" stop="([^"]+)" channel="([^"]+)">([\s\S]*?)<\/programme>/g)) {
    const id = m[3];
    const slug = slugByShareId[id]
      || slugByXmltvId[id.split('@')[0].toLowerCase()]
      || slugByDisplay[displayById[id]];
    if (!slug) continue;
    const title = (/<title[^>]*>([\s\S]*?)<\/title>/.exec(m[4]) || [])[1];
    if (!title) continue;
    const before = sourceCount(source, slug);
    add(source, slug, decodeEntities(title), xmltvTime(m[1]), xmltvTime(m[2]));
    if (sourceCount(source, slug) > before) n++;
  }
  return n;
}

// --- previous epg.json: gap filler, never counts as fresh ---
let prevFutureTotal = 0;
try {
  if (existsSync(output)) {
    const prev = JSON.parse(readFileSync(output, 'utf8'));
    for (const [slug, c] of Object.entries(prev.channels || {})) {
      for (const p of c.programmes || []) {
        if (p.e > now) prevFutureTotal++;
        add('previous', slug, p.t, p.s, p.e);
      }
    }
    console.log(`previous ${output}: ${prevFutureTotal} still-future programmes`);
  }
} catch (err) {
  console.warn(`previous ${output} unreadable: ${err.message}`);
}

// --- 1. guide.xml from the iptv-org grab step ---
if (xmlInput && !blocked.has('guide')) {
  try {
    if (existsSync(xmlInput)) {
      const n = parseXmltv('guide', readFileSync(xmlInput, 'utf8'));
      console.log(`guide.xml: ${n} programmes`);
    } else {
      console.warn(`guide.xml: ${xmlInput} not found, skipping`);
    }
  } catch (err) {
    console.warn(`guide.xml: ${err.message}`);
  }
}

// --- 2. epgshare01 IL1 (plain hosted file, no geo blocking) ---
if (!blocked.has('epgshare')) {
  try {
    const r = await fetch('https://epgshare01.online/epgshare01/epg_ripper_IL1.xml.gz', fetchOpts());
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const xml = gunzipSync(Buffer.from(await r.arrayBuffer())).toString('utf8');
    const n = parseXmltv('epgshare', xml);
    console.log(`epgshare01 IL1: ${n} programmes`);
  } catch (err) {
    console.warn(`epgshare01: ${err.message}`);
  }
}

// --- 3. freetv.tv (clean titles; blocks datacenter IPs, so bail out fast) ---
if (!blocked.has('freetv')) {
  let failures = 0, successes = 0;
  outer: for (const [slug, ch] of Object.entries(CHANNELS)) {
    if (!ch.freetv) continue;
    for (let d = 0; d < 3; d++) {
      const since = `${ilDate(d)}T00:00${ilOffset()}`;
      const till = `${ilDate(d + 1)}T00:00${ilOffset()}`;
      const url = `https://web.freetv.tv/api/products/lives/programmes?liveId[]=${ch.freetv}` +
        `&since=${encodeURIComponent(since)}&till=${encodeURIComponent(till)}&lang=HEB&platform=BROWSER`;
      try {
        const items = await getJson(url, { referer: 'https://web.freetv.tv/', accept: 'application/json' });
        for (const item of items) add('freetv', slug, item.title, item.since, item.till);
        successes++;
      } catch (err) {
        console.warn(`freetv ${slug} day+${d}: ${err.message}`);
        if (++failures >= 4 && successes === 0) {
          console.warn('freetv: looks blocked from this IP, giving up on it');
          break outer;
        }
      }
    }
  }
}

// --- 4. mako.co.il (Keshet 12) and i24news.tv (i24 Hebrew) directly ---
if (!blocked.has('mako')) {
  try {
    const data = await getJson('https://www.mako.co.il/AjaxPage?jspName=EPGResponse.jsp',
      { referer: 'https://www.mako.co.il/' });
    for (const item of data.programs || []) {
      if (item.StartTimeUTC && item.DurationMs) {
        add('mako', 'keshet12', item.ProgramName, item.StartTimeUTC, item.StartTimeUTC + item.DurationMs);
      }
    }
    console.log(`mako: ${sourceCount('mako', 'keshet12')} programmes`);
  } catch (err) {
    console.warn(`mako: ${err.message}`);
  }
}
if (!blocked.has('i24')) {
  try {
    const items = await getJson('https://api.i24news.tv/v2/he/schedules');
    // Weekly template: day 0 = Monday ... 6 = Sunday (per iptv-org config).
    for (let d = 0; d < 3; d++) {
      const weekday = new Date(`${ilDate(d)}T12:00:00Z`).getUTCDay(); // 0 = Sunday
      const day = (weekday + 6) % 7;
      for (const item of items) {
        if (item.day !== day || !item.show?.title || !item.startHour || !item.endHour) continue;
        let s = ilTime(d, item.startHour), e = ilTime(d, item.endHour);
        if (e <= s) e += 86400e3; // runs past midnight
        add('i24', 'i24he', item.show.title, s, e);
      }
    }
    console.log(`i24: ${sourceCount('i24', 'i24he')} programmes`);
  } catch (err) {
    console.warn(`i24: ${err.message}`);
  }
}

// --- 5. yes.co.il: best-effort, only channels nothing else covered ---
if (!blocked.has('yes')) {
  let blockedYes = false;
  for (const [slug, ch] of Object.entries(CHANNELS)) {
    if (blockedYes || !ch.yes || anyFresh(slug)) continue;
    for (let d = 0; d < 2; d++) {
      const [y, m, day] = ilDate(d).split('-').map(Number);
      const url = `https://svc.yes.co.il/api/content/broadcast-schedule/channels/${ch.yes}` +
        `?date=${y}-${m}-${day}&ignorePastItems=true`;
      try {
        const data = await getJson(url);
        for (const item of data.items || []) add('yes', slug, item.title, item.starts, item.ends);
      } catch (err) {
        console.warn(`yes ${slug} day+${d}: ${err.message} (giving up on yes)`);
        blockedYes = true; // geo/IP-blocked: don't hammer it per channel
        break;
      }
    }
  }
}

// --- 6. top-tv.co.il: today only, only for core channels still thin ---
if (!blocked.has('toptv')) {
  const [y, m, d] = ilDate(0).split('-');
  for (const slug of CORE.concat('channel9', 'musicil')) {
    const ch = CHANNELS[slug];
    if (!ch.top) continue;
    const fresh = [...bySource.keys()].some(src => src !== 'previous' && sourceCount(src, slug) >= 8);
    if (fresh) continue;
    try {
      const html = await getText(`https://top-tv.co.il/schedule/${ch.top}-${d}${m}${y}/`);
      for (const item of html.matchAll(
        /<h3 class="schedule-title">([\s\S]*?)<\/h3>\s*<p class="schedule-time">(\d{2}:\d{2}) - (\d{2}:\d{2})<\/p>/g)) {
        let s = ilTime(0, item[2]), e = ilTime(0, item[3]);
        if (e <= s) e += 86400e3;
        add('toptv', slug, decodeEntities(item[1].replace(/<[^>]+>/g, '')), s, e);
      }
      console.log(`top-tv ${slug}: ${sourceCount('toptv', slug)} programmes`);
    } catch (err) {
      console.warn(`top-tv ${slug}: ${err.message}`);
    }
  }
}

// --- pick the best list per channel, extend with previous where longer ---
const BONUS = { freetv: 15, guide: 10, mako: 10, i24: 10, yes: 5, epgshare: 0, toptv: -5, previous: -1000 };
const clean = list => list
  .filter(p => p.e > from && p.s < now + 7 * 86400e3) // keep epg.json slim
  .sort((a, b) => a.s - b.s)
  .filter((p, i, a) => i === 0 || p.s !== a[i - 1].s || p.t !== a[i - 1].t);
const channels = {};
const usedSources = new Set();
let freshChannels = 0;
for (const slug of Object.keys(CHANNELS)) {
  let best = null;
  for (const [source, m] of bySource) {
    const list = clean(m.get(slug) || []);
    if (!list.length) continue;
    const future = list.filter(p => p.e > now).length;
    const coverageH = (list[list.length - 1].e - Math.max(now, list[0].s)) / 3600e3;
    const score = future + Math.min(coverageH, 96) / 2 + (BONUS[source] ?? 0);
    if (!best || score > best.score) best = { source, list, score };
  }
  if (!best) continue;
  let list = best.list;
  if (best.source !== 'previous') {
    freshChannels++;
    usedSources.add(best.source);
    // Append still-future previous programmes beyond fresh coverage, so a
    // partial fresh update never shortens the guide.
    const freshEnd = list[list.length - 1].e;
    const extra = clean(bySource.get('previous')?.get(slug) || [])
      .filter(p => p.s >= freshEnd - 60e3 && p.e > now);
    if (extra.length) list = clean(list.concat(extra));
  } else {
    usedSources.add('previous (gap fill)');
  }
  if (list.some(p => p.e > now)) {
    channels[slug] = { name: CHANNELS[slug].name, programmes: list };
  }
}

const ids = Object.keys(channels);
const total = ids.reduce((n, id) => n + channels[id].programmes.length, 0);
const futureTotal = ids.reduce((n, id) => n + channels[id].programmes.filter(p => p.e > now).length, 0);
const coverageEnd = Math.max(0, ...ids.map(id => channels[id].programmes.at(-1).e));
console.log(`merged: ${ids.length} channels, ${total} programmes (${futureTotal} future), ` +
  `${freshChannels} channels fresh, coverage to ${new Date(coverageEnd).toISOString()}, ` +
  `sources: ${[...usedSources].join(', ') || 'none'}`);

const problems = [];
if (ids.length < 5) problems.push(`only ${ids.length} channels`);
if (total < 50) problems.push(`only ${total} programmes`);
if (!channels.kan11) problems.push('kan11 missing');
if (!channels.keshet12) problems.push('keshet12 missing');
if (freshChannels < 3) problems.push(`only ${freshChannels} channels got fresh data`);
if (!CORE.some(slug => [...bySource.keys()].some(src => src !== 'previous' && sourceCount(src, slug) > 0))) {
  problems.push('no fresh core channel');
}
if (coverageEnd < now + 18 * 3600e3) problems.push('coverage ends within 18h');
if (prevFutureTotal > 100 && futureTotal < prevFutureTotal * 0.4) {
  problems.push(`future programmes ${futureTotal} << previous ${prevFutureTotal}`);
}
if (problems.length) {
  console.error(`Refusing thin guide (${problems.join('; ')}). Keeping previous epg.json.`);
  process.exit(1);
}

writeFileSync(output, JSON.stringify({
  updated: new Date(now).toISOString(),
  source: [...usedSources].join(' + '),
  channels,
}));
console.log(`Wrote ${output}: ${ids.length} channels (${ids.join(', ')}), ${total} programmes.`);
