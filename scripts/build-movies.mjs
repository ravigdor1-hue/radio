// Build movies.json, the list of films and series the app's films page reads.
// Usage: node scripts/build-movies.mjs [movies.json]
//
// Only sources with clear rights:
//  - Wikidata + Internet Archive: American films marked "public domain" in Wikidata that have a copy in the
//    Internet Archive. (The archive's own collections are not used: uploaders label anything as free there.
//    Films of other countries are left out, because they may still be protected at home.)
//  - YouTube channels run by the rights holders, or by distributors that state their licence, through YouTube's own
//    public feeds and played in YouTube's own player.
// A feed holds only its latest 15 videos, so what earlier runs found is kept and the list grows.
// Films that disappeared or may not be embedded are dropped. Exits non-zero on thin data, and the old list stays.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const output = process.argv[2] || 'movies.json';
const UA = 'MediaCenterFilms/1.0';
const NOW = Math.floor(Date.now() / 1000), DAY = 86400;
const KEEP_FILMS = 900, RECHECK = 14 * DAY;

const old = existsSync(output) ? JSON.parse(readFileSync(output, 'utf8')) : { items: [] };
const first = !old.items.length;

async function get(url, opt = {}, tries = 3) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(url, { ...opt, headers: { 'User-Agent': UA, ...opt.headers }, signal: AbortSignal.timeout(60000) });
      if ((r.status >= 500 || r.status === 429) && i < tries) throw new Error(r.status);
      return r;
    } catch (e) {
      if (i >= tries) throw e;
      await new Promise(r => setTimeout(r, 2000 * i));
    }
  }
}
async function pool(list, n, fn) {
  const q = [...list];
  await Promise.all(Array.from({ length: n }, async () => { while (q.length) await fn(q.shift()); }));
}
const unesc = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
const tidy = s => s.replace(/[\p{Extended_Pictographic}\uFE0F\u200d]/gu, '').replace(/\s+/g, ' ').replace(/^[\s|\-–—:]+|[\s|\-–—:]+$/g, '').trim();

// ---- genres, in the page's language ----
const GENRES = [['אימה', /horror|zombie|slasher|ghost|haunt|vampire/i], ['מתח', /thriller|suspense|mystery|film noir/i], ['פשע', /crime|detective|gangster/i],
  ['פעולה', /action|martial|kung/i], ['קומדיה', /comedy|sitcom/i], ['רומנטי', /romance|romantic/i], ['מדע בדיוני', /sci-?fi|science fiction|dystopi/i],
  ['פנטזיה', /fantasy|fairy/i], ['הרפתקאות', /adventure|swashbuckler|pirate/i], ['מערבון', /western/i], ['מלחמה', /\bwar\b/i], ['משפחה', /family|children|kids/i],
  ['חג', /christmas|holiday/i], ['תיעודי', /documentary/i], ['מוזיקלי', /musical/i], ['ביוגרפי', /biograph|biopic|true story/i], ['אנימציה', /anime|animat|cartoon/i],
  ['דרמה', /drama/i], ['סרט אילם', /silent film/i]];
const genres = s => GENRES.filter(([, re]) => re.test(s)).map(g => g[0]);

// ---- YouTube ----
const seg = t => t.split(/\s*[|│]\s*/).map(tidy).filter(Boolean);
const beforeFull = t => { const s = seg(t), i = s.findIndex(x => /full movie/i.test(x)); return i > 0 ? s[i - 1] : i === 0 ? s[0].replace(/[\s-]*full movie.*/i, '') : ''; };
const central = (t, d) => { // these channels state the film's name and licence in the description
  if (!/licen[sc]ed? (from|by)/i.test(d) || !/movie|film|mini-?series/i.test(t)) return null;
  const s = seg(t), n = ((d.match(/^(?:Movie|Title):\s*(.+)$/mi) || [])[1] || (s.length > 2 && !/\b(movie|full)\b/i.test(s[1]) ? s[1] : '')).replace(/\s*-?\s*full mini-?series.*/i, '');
  return n && !/\b(series|episode|ep\.? ?\d|s\d+e\d+)\b/i.test(t) ? n : null;
};
const CHANNELS = [
  { id: 'UCGBzBkV-MinlBvHBzZawfLQ', name: 'Movie Central', film: central },
  { id: 'UC_tEw87mHCr0CtcIwlNiijw', name: 'Retro Central', film: central, lists: ['PLAIlfRRgxDlc', 'PLcZWfNVGujT4', 'PLbQcUez-l26HOq7t-JBdt1d8S58mqlYem', 'PLbQcUez-l26GW9A9P9qsHYEODg5grtekp',
    'PLbQcUez-l26EAvijWliFr7JP-KBiKEJlz', 'PLbQcUez-l26HNwq3Q2oOTFIXfmN-1X-zT', 'PLbQcUez-l26Hr_pGr4028fZjrvjzY1PMV', 'PLbQcUez-l26E4qzZkl0lnXMjEywcMNXvf'],
    series: [['PLbQcUez-l26EdonT4auuaLuH8tekOLLCq', 'Black Jack', 'אנימציה'], ['PLbQcUez-l26Goo1uzsVc99wpeY8FY9hFN', 'The Green Hornet', 'פעולה'], ['PLbQcUez-l26E4UDzuJZ0NdGMAHr6sNBgo', 'Discontinued', 'תיעודי']] },
  { id: 'UC8IHAQMuiJdY6ALuhG7iU8Q', name: 'FilmRise Movies', film: t => beforeFull(t), lists: ['PLYCGB2FR2jUrBFcXL5zF1fW4I-3Y-y2hq', 'PLYCGB2FR2jUqtU0BO8tkJ82X5XcB8yfcH', 'PLYCGB2FR2jUrTT1GzkzSvW3YZOLxY0lC-',
    'PLYCGB2FR2jUoTPLYDjh-f3C7G37PYXUcI', 'PLYCGB2FR2jUpZewMIgBI48xhvhosT1O4t', 'PLYCGB2FR2jUqoSuF58hjipaDIgAav84UM', 'PLYCGB2FR2jUqqglZxAw-zVzu2CeRTZ_kv', 'PLYCGB2FR2jUptGuh7VJGqj0cXsHRm29As',
    'PLYCGB2FR2jUrHX--DRxmGxsoLlArvx2y9', 'PLYCGB2FR2jUoQJ5A6qqxsoqUYQ8jaz96E'] },
  { id: 'UCVFYikepF-avelvuIaQ_lHA', name: 'Popcornflix', film: t => beforeFull(t) },
  { id: 'UCBOmfqgTZi7yDp4-3Lr_3lA', name: 'Shemaroo', film: t => /[\u0900-\u097f]/.test(beforeFull(t)) ? '' : beforeFull(t), genre: 'קולנוע הודי' },
  { id: 'UCm5U4zqpahzyNXBv5ZT51Jw', name: 'Mosfilm', film: t => /English subs|Mosfilm 4K|directed by/i.test(t) && !/aventuras|fantasía|sous-titres|untertitel/i.test(t) ? tidy(t.split(/\s*[(|—]/)[0]) : '', genre: 'קולנוע רוסי' },
  { id: 'UCvH6u_Qzn5RQdz9W198umDw', name: 'Korean Film Archive', film: t => (t.match(/\(\d{4}\)\s*\/\s*([^(]+)/) || [])[1]?.match(/commentary/i) ? '' : (t.match(/\(\d{4}\)\s*\/\s*([^(]+)/) || [])[1], genre: 'קולנוע קוריאני' },
  { id: 'UCW39zufHfsuGgpLviKh297Q', name: 'DW Documentary', film: t => /\| DW Documentary$/.test(t) ? seg(t)[0] : '', genre: 'תיעודי' },
  { id: 'UCVVXDVee0JZ2dlPYtpdTZVg', name: 'FilmRise Television', series: [['PLOMosUataP8I', 'Continuum', 'מדע בדיוני'], ['PLZOIWIVQLyuE', 'Father Brown', 'פשע'], ['PLtbMv4lXX2mtDdgqnRuZWB1WFU4bz7_Nr', 'Z Nation · עונה 1', 'אימה'],
    ['PLtbMv4lXX2mtpoTAcD1wQqkkoI3L7WRPs', 'Z Nation · עונה 2', 'אימה'], ['PLtbMv4lXX2mtYjjnWj05kO5ebgqa48UKO', 'Z Nation · עונה 3', 'אימה'], ['PLtbMv4lXX2msoFDGmaJPWwhzRwZ2kxvVw', 'Z Nation · עונה 4', 'אימה'],
    ['PLfpTDN10MR5w', 'Z Nation · עונה 5', 'אימה'], ['PLNpqxvT-r1uA', 'The Adventures of Flash Gordon', 'אנימציה'], ['PLUEhk87ZNNDc', 'Classic Popeye', 'אנימציה'], ['PLIS0gxNgFRXg', 'PSI Factor', 'מדע בדיוני'],
    ['PLUuKptZgARdU', 'Ghosting', 'תיעודי'], ['PLXtsaav09kxI', 'Days That Shocked the World', 'תיעודי'], ['PLT9Je24w7ubk', 'History Unsolved', 'תיעודי'], ['PLtbMv4lXX2mvXjCUmB8bTjcTNds_LthBa', 'The Kids in the Hall', 'קומדיה'],
    ['PLtbMv4lXX2mvEdGWzIcdsZaeF5F7BlNCA', 'Petticoat Junction', 'קומדיה']] },
  { id: 'UCKqFqiCe1dCUxRe0_YNZ6gg', name: 'כאן 11', kan: true, genre: 'ישראלי', series: [['PLEsth-wRAYm4', 'קופה ראשית עונה 6', 'קומדיה'], ['PLLttfoK87AdUXnb2eX54txBibrAVSVW63', 'כל האימהות משקרות', 'דרמה'],
    ['PLVKBFyneP4II', 'ארבע חתונות עונה 2', 'ריאליטי'], ['PLRdjyQC5spzQ', 'הכוורת', 'דרמה'], ['PLFuJvAmf9QTQ', 'בואו לאכול איתי עונה 10', 'ריאליטי'], ['PLLttfoK87AdWRhROPAbHnw5EXvKWiHV8d', 'בואו לאכול איתי עונה 9', 'ריאליטי'],
    ['PLJ3wn7uor3TY', 'דאבל על הכסף', 'שעשועון'], ['PLLttfoK87AdXGZHsWTLwNcypxgJfzUEoG', 'זמן אמת עונה 10', 'תיעודי'], ['PLLttfoK87AdXkzXkA2plDEOAN-1UCXGIV', 'זמן אמת עונה 9', 'תיעודי'],
    ['PLLttfoK87AdXGDiZxmZTK6BODP464_B6C', 'יקומות עם רועי כפרי', 'קומדיה'], ['PLLttfoK87AdWYVR5m8cz2bodWIP-vYOaZ', 'המרדף עונה 9', 'שעשועון']] },
];

async function feed(kind, id) {
  if (feedsBad >= 6 && !feedsOk) { feedsBad++; throw new Error(`feed ${id}: skipped, YouTube is down`); }
  const r = await get(`https://www.youtube.com/feeds/videos.xml?${kind}=${id}`).catch(() => null);
  if (!r?.ok) { feedsBad++; throw new Error(`feed ${id}: ${r ? r.status : 'no answer'}`); }
  feedsOk++;
  return (await r.text()).split('<entry>').slice(1).map(e => ({
    yt: e.match(/<yt:videoId>([^<]+)/)[1], ch: (e.match(/<yt:channelId>([^<]+)/) || [])[1], short: /href="https:\/\/www\.youtube\.com\/shorts\//.test(e),
    t: unesc(e.match(/<title>([^<]*)/)[1]), d: unesc((e.match(/<media:description>([^<]*)/) || [, ''])[1]), a: Math.floor(Date.parse(e.match(/<published>([^<]+)/)[1]) / 1000),
  })).filter(v => !v.short && v.a <= NOW);
}
const thumb = id => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
const about = d => { const p = d.split(/\n\s*\n/).map(s => s.trim()).find(s => s.length > 80 && !/https?:|subscribe|licen[sc]ed|\n.*\n/i.test(s)); return p ? p.slice(0, 400) : ''; };
const nice = n => { n = tidy(n.replace(/\((?:HD|4K|full hd)[^)]*\)|\bfull movie\b/ig, '')); return n === n.toUpperCase() && /[A-Z]/.test(n) ? n.toLowerCase().replace(/(^|[\s(-])[a-z]/g, c => c.toUpperCase()) : n; };

let feedsOk = 0, feedsBad = 0;
const films = new Map(), shows = new Map(), warn = [];
for (const it of old.items) (it.k === 'series' ? shows : films).set(it.id, it);

function addFilm(v, c) {
  if (v.ch !== c.id || /trailer|teaser|\bclip\b|behind the scenes|sneak peek|releasing/i.test(v.t)) return;
  const raw = c.film(v.t, v.d); if (!raw) return;
  let n = nice(raw), y = +(raw.match(/\((\d{4})\)/) || v.t.match(/\((19\d\d|20\d\d)\)/) || [])[1] || undefined;
  n = tidy(n.replace(/\s*\((19|20)\d\d\)/, '')); if (n.length < 2 || n.length > 90) return;
  const g = [...new Set([...(c.genre ? [c.genre] : []), ...genres(v.t + ' ' + ((v.d.match(/^(?:Movie )?Genre:\s*(.+)$/mi) || [])[1] || ''))])];
  const was = films.get('y' + v.yt);
  films.set('y' + v.yt, { id: 'y' + v.yt, k: 'film', n, y, g, c: c.name, p: thumb(v.yt), d: about(v.d) || undefined, yt: v.yt, a: v.a, ck: was?.ck || 0 });
}
function addEp(c, name, genre, v, label) {
  const id = 's' + c.id.slice(2, 8) + ':' + name;
  const s = shows.get(id) || { id, k: 'series', n: name, g: [], c: c.name, eps: [], a: 0 };
  s.g = [...new Set([...(c.genre ? [c.genre] : []), ...(genre ? [genre] : s.g.filter(x => x !== c.genre))])];
  if (!s.eps.some(e => e.yt === v.yt)) s.eps.push({ id: 'y' + v.yt, yt: v.yt, n: label, a: v.a, ck: 0 });
  shows.set(id, s);
}
const NOTEP = /פספוסים|מאחורי הקלעים|טריילר|קדימון|trailer|teaser|marathon|compilation/i;
const kanParts = t => { const s = seg(t); return s.length > 1 && /^פרק\s*\d+/.test(s[1]) ? [s[0], s.slice(1).join(' · ')] : null; };
function epLabel(c, name, t) {
  const s = seg(t), base = name.replace(/ · עונה \d+$/, '').toLowerCase().replace(/\W|_/g, '');
  if (c.kan) return s.slice(1).join(' · ') || s[0];
  const rest = s.filter(x => { const y = x.toLowerCase().replace(/\W|_/g, ''); return y !== base && !/^full episodes?$/i.test(x) && !/^bruce campbell$/i.test(x); });
  return rest.join(' · ') || s[0];
}
async function youtube() {
  for (const c of CHANNELS) {
    const own = await feed('channel_id', c.id).catch(e => (warn.push(c.name + ': ' + e.message), []));
    if (c.film) {
      for (const v of own) addFilm(v, c);
      if (first || new Date().getUTCDay() === 0) await pool(c.lists || [], 3, async l => { for (const v of await feed('playlist_id', l).catch(e => (warn.push(e.message), []))) addFilm(v, c); });
    }
    await pool(c.series || [], 3, async ([l, name, genre]) => {
      for (const v of await feed('playlist_id', l).catch(e => (warn.push(name + ': ' + e.message), [])))
        if (v.ch === c.id && !NOTEP.test(v.t)) addEp(c, name, genre, v, epLabel(c, name, v.t));
    });
    // a new Israeli series opens by itself from its first episode
    if (c.kan) for (const v of own) { const p = kanParts(v.t); if (p && !NOTEP.test(v.t)) addEp(c, p[0], '', v, p[1]); }
  }
}

// ---- Wikidata + Internet Archive ----
const SPARQL = `SELECT ?f (SAMPLE(?h) AS ?he) (SAMPLE(?e) AS ?en) (GROUP_CONCAT(DISTINCT ?i0;separator="|") AS ?ia) (MIN(YEAR(?date)) AS ?y) (MAX(?d) AS ?dur) (SAMPLE(?i) AS ?img) (GROUP_CONCAT(DISTINCT ?gl;separator="|") AS ?g) WHERE {
 ?f wdt:P724 ?i0; wdt:P31/wdt:P279* wd:Q11424; wdt:P6216 wd:Q19652; wdt:P495 wd:Q30; wdt:P2047 ?d. FILTER(?d>=50)
 ?f rdfs:label ?e FILTER(LANG(?e)="en") OPTIONAL{?f rdfs:label ?h FILTER(LANG(?h)="he")} OPTIONAL{?f wdt:P577 ?date} OPTIONAL{?f wdt:P18 ?i}
 OPTIONAL{?f wdt:P136/rdfs:label ?gl FILTER(LANG(?gl)="en")} } GROUP BY ?f`;
const secs = l => !l ? 0 : /:/.test(l) ? l.split(':').reduce((a, b) => a * 60 + +b, 0) : +l;
const flat = s => s.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '');
const named = (en, s) => { const w = (en.match(/[a-z]{4,}/ig) || []); return w.length ? w.filter(x => flat(s).includes(flat(x))).length * 2 > w.length : flat(s).includes(flat(en)); };
const FOREIGN = /\bvose\b|espa[nñ]ol|castellano|spanish|\bspa\b|subtitulad|doblad|perversidad|legendad|dublad|portugu|\bpor\b|sottotit|italian|\bita\b|french|fran[cç]ais|vostfr|\bfre\b|german|deutsch|\bger\b/i;
async function archive() {
  const r = await get('https://query.wikidata.org/sparql', { method: 'POST', body: new URLSearchParams({ query: SPARQL }), headers: { Accept: 'application/sparql-results+json' } });
  if (!r.ok) throw new Error('wikidata ' + r.status);
  const rows = (await r.json()).results.bindings.map(b => Object.fromEntries(Object.entries(b).map(([k, v]) => [k, v.value])));
  if (rows.length < 100) throw new Error('wikidata: only ' + rows.length);
  for (const x of rows) x.q = 'a' + x.f.split('/').pop();
  const now = new Set(rows.map(x => x.q));
  for (const id of films.keys()) if (id[0] === 'a' && !now.has(id)) films.delete(id); // no longer marked as free
  await pool(rows, 6, async x => {
    const id = x.q, was = films.get(id);
    if (was && NOW - was.ck < RECHECK) return;
    let best = null; // a film can have several copies: not one dubbed, or with subtitles burned into the picture, if there is another
    for (const ia of x.ia.split('|').slice(0, 5)) {
      let m; try { m = await (await get('https://archive.org/metadata/' + encodeURIComponent(ia))).json(); } catch { return; } // archive is down: keep what we had
      if (m.is_dark || m.metadata?.['access-restricted-item']) continue;
      const f = (m.files || []).filter(f => /\.mp4$/i.test(f.name) && !f.private && secs(f.length) >= 40 * 60 && +f.size < 4e9 && !/hevc|h\.?265/i.test(f.format + f.name));
      // ready-made web copies first, then the sharpest up to 1080 lines
      f.sort((a, b) => /h\.264/i.test(b.format) - /h\.264/i.test(a.format) || (+b.height <= 1080 ? +b.height : 0) - (+a.height <= 1080 ? +a.height : 0));
      // several films in one item: only a file that carries this film's name
      if (new Set(f.map(f => f.name.replace(/(_512kb|\.ia)?\.mp4$/i, ''))).size > 1 || (x.en.match(/[a-z]{4,}/ig) || []).length && !named(x.en, [ia, m.metadata?.title].join(' '))) f.splice(0, f.length, ...f.filter(f => named(x.en, f.name)));
      if (!f.length) continue;
      const foreign = FOREIGN.test([ia, m.metadata?.title, m.metadata?.language, f[0].name].join(' '));
      if (!best || (best.foreign && !foreign)) best = { ia, f: f[0], foreign };
      if (!foreign) break;
    }
    if (!best || best.foreign) { films.delete(id); return; }
    const { ia, f } = best;
    films.set(id, { id, k: 'film', n: (x.he || x.en).replace(/ \([^)]*(סרט|film)[^)]*\)$/, ''), o: x.he ? x.en : undefined, y: +x.y || undefined, m: Math.round(secs(f.length) / 60), g: genres(x.g), c: 'Internet Archive',
      p: x.img ? x.img.replace('http:', 'https:') + '?width=400' : 'https://archive.org/services/img/' + encodeURIComponent(ia),
      v: `https://archive.org/download/${encodeURIComponent(ia)}/${f.name.split('/').map(encodeURIComponent).join('/')}`, u: 'https://archive.org/details/' + encodeURIComponent(ia),
      a: was ? was.a : first ? 0 : NOW, ck: NOW });
  });
}

// Is the video still there, and may it be shown in the app? YouTube's public oEmbed service answers both.
async function check() {
  const L = [...films.values(), ...[...shows.values()].flatMap(s => s.eps)].filter(e => e.yt && NOW - (e.ck || 0) > RECHECK).sort((a, b) => (a.ck || 0) - (b.ck || 0)).slice(0, 900), gone = new Set();
  await pool(L, 6, async e => {
    try {
      const r = await get('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + e.yt));
      if (r.ok) e.ck = NOW; else if ([400, 401, 403, 404].includes(r.status)) gone.add(e.yt);
    } catch { }
  });
  if (L.length > 20 && gone.size > L.length / 2) { warn.push('oembed refuses most videos, ignored'); return; }
  for (const [id, f] of films) if (gone.has(f.yt)) films.delete(id);
  for (const s of shows.values()) s.eps = s.eps.filter(e => !gone.has(e.yt));
  console.log('checked', L.length, 'dropped', gone.size);
}

await youtube();
await archive().catch(e => warn.push(e.message));
await check();

const num = n => +(n.match(/פרק\s*(\d+)|S\d+\s*E(\d+)|\bEP?\.?\s*(\d+)/i) || []).slice(1).find(Boolean) || 0;
const series = [...shows.values()].filter(s => s.eps.length).map(s => {
  s.eps.sort((a, b) => (num(a.n) && num(b.n) ? num(a.n) - num(b.n) : 0) || a.a - b.a);
  const latest = s.eps.reduce((a, b) => b.a > a.a ? b : a); s.a = latest.a; s.p = thumb(s.eps[0].yt); return s;
});
const yt = [...films.values()].filter(f => f.yt).sort((a, b) => b.a - a.a), seen = new Set();
const uniq = yt.filter(f => { const k = f.n.toLowerCase() + (f.y || ''); if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, KEEP_FILMS);
const ia = [...films.values()].filter(f => !f.yt);
const items = [...uniq, ...series, ...ia].sort((a, b) => b.a - a.a || (a.id < b.id ? -1 : 1));
warn.forEach(w => console.warn('!', w));
console.log({ youtube: uniq.length, series: series.length, episodes: series.reduce((n, s) => n + s.eps.length, 0), archive: ia.length });
// YouTube's feeds are sometimes down for hours. Then the list stays as it is and the next run tries again;
// the run fails (and GitHub sends a mail) only when nothing has been read from YouTube for three days.
const down = feedsOk < feedsBad, yt0 = old.yt || old.t || NOW;
if (down) console.log(`::warning::YouTube refused ${feedsBad} of ${feedsOk + feedsBad} feeds, last good read ${new Date(yt0 * 1000).toISOString()}`);
if (uniq.length < 40 || series.length < 5 || ia.length < 80) { console.error('thin data, keeping the old list'); process.exit(1); }
if (!down || JSON.stringify(items) !== JSON.stringify(old.items)) writeFileSync(output, JSON.stringify({ t: NOW, yt: down ? yt0 : NOW, items }) + '\n');
if (down && NOW - yt0 > 3 * DAY) process.exit(1);
