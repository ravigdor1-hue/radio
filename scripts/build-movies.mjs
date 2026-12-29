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
// With a YouTube Data API key (YT_KEY, a free key kept as a repository secret) the script reads whole playlists instead
// of the feeds, and drops what is blocked in Israel. Without a key it works from the feeds and can't know about blocks.
// A series is shown only if it starts at its first episode; the others wait in "wait" until they are complete.
// Films that disappeared or may not be embedded are dropped. Exits non-zero on thin data, and the old list stays.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const output = process.argv[2] || 'movies.json';
const UA = 'MediaCenterFilms/1.0';
const NOW = Math.floor(Date.now() / 1000), DAY = 86400;
const KEEP_FILMS = 900, RECHECK = 14 * DAY;

const old = existsSync(output) ? JSON.parse(readFileSync(output, 'utf8')) : { items: [] };
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles' }).format(new Date()), used = old.q?.d === today ? old.q.n : 0;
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
    ['PLfpTDN10MR5w', 'Z Nation · עונה 5', 'אימה'], ['PLNpqxvT-r1uA', 'The Adventures of Flash Gordon', 'אנימציה'], ['PLUEhk87ZNNDc', 'Classic Popeye', 'אנימציה', true], ['PLIS0gxNgFRXg', 'PSI Factor', 'מדע בדיוני'],
    ['PLUuKptZgARdU', 'Ghosting', 'תיעודי'], ['PLXtsaav09kxI', 'Days That Shocked the World', 'תיעודי'], ['PLT9Je24w7ubk', 'History Unsolved', 'תיעודי'], ['PLtbMv4lXX2mvXjCUmB8bTjcTNds_LthBa', 'The Kids in the Hall', 'קומדיה'],
    ['PLtbMv4lXX2mvEdGWzIcdsZaeF5F7BlNCA', 'Petticoat Junction', 'קומדיה']] },
  { id: 'UCKqFqiCe1dCUxRe0_YNZ6gg', name: 'כאן 11', kan: true, genre: 'ישראלי',
    extra: [['קופה ראשית עונה 6', 'ASX5Vyz5KUQ', 'פרק 1 - אבא גנוב'], ['להב 433', 'vVz8dvA_oaQ', 'פרק 1 - תיק המיליארדרים'], ['להב 433', 'JxQQtP_YfSw', 'פרק 2 - תיק הפדופיל'],
      ['להב 433', 'jT9IIq9Nn78', 'פרק 3 - תיק משפחות הפשע'], ['בת של מי את', 'wzlaeKhlBJc', 'פרק 1 - שפת אם']], series: [['PLEsth-wRAYm4', 'קופה ראשית עונה 6', 'קומדיה'], ['PLLttfoK87AdUXnb2eX54txBibrAVSVW63', 'כל האימהות משקרות', 'דרמה'],
    ['PLVKBFyneP4II', 'ארבע חתונות עונה 2', 'ריאליטי'], ['PLRdjyQC5spzQ', 'הכוורת', 'דרמה'], ['PLFuJvAmf9QTQ', 'בואו לאכול איתי עונה 10', 'ריאליטי'], ['PLLttfoK87AdWRhROPAbHnw5EXvKWiHV8d', 'בואו לאכול איתי עונה 9', 'ריאליטי'],
    ['PLJ3wn7uor3TY', 'דאבל על הכסף', 'שעשועון'], ['PLLttfoK87AdXGZHsWTLwNcypxgJfzUEoG', 'זמן אמת עונה 10', 'תיעודי'], ['PLLttfoK87AdXkzXkA2plDEOAN-1UCXGIV', 'זמן אמת עונה 9', 'תיעודי'],
    ['PLLttfoK87AdXGDiZxmZTK6BODP464_B6C', 'יקומות עם רועי כפרי', 'קומדיה'], ['PLLttfoK87AdWYVR5m8cz2bodWIP-vYOaZ', 'המרדף עונה 9', 'שעשועון']] },
];

const KEY = process.env.YT_KEY || '';
// The key's 10,000 units a day are shared with the app's other lists. What this list used today is kept in movies.json (q),
// and questions about subtitles stop at 5,500. The day starts at midnight in California, as YouTube counts it.
const DAY_MAX = 5500;
let units = 0;
async function api(path, params) {
  units += path === 'captions' ? 50 : 1;
  const r = await get(`https://www.googleapis.com/youtube/v3/${path}?` + new URLSearchParams(params), { headers: { 'X-Goog-Api-Key': KEY } });
  if (!r.ok) {
    if (/quotaExceeded|dailyLimitExceeded/.test(await r.text().catch(() => '')) && path !== 'captions') {
      // nothing is written: films, series and subtitle marks stay exactly as they are until a later run
      console.log('::warning::the YouTube key is used up for today, keeping the old list'); process.exit(0);
    }
    throw new Error(`YouTube API ${path}: ${r.status}`);
  }
  return r.json();
}
async function feed(kind, id) {
  if (!KEY) return rss(kind, id);
  try {
    const out = []; let page = '';
    // a channel's own list of uploads has the channel's id with UU in place of UC; only its latest are needed
    do {
      const j = await api('playlistItems', { part: 'snippet,contentDetails', maxResults: 50, playlistId: kind === 'channel_id' ? 'UU' + id.slice(2) : id, ...(page && { pageToken: page }) });
      for (const x of j.items || []) if (x.contentDetails?.videoPublishedAt) out.push({ yt: x.contentDetails.videoId, ch: x.snippet.videoOwnerChannelId, t: x.snippet.title, d: x.snippet.description || '', a: Math.floor(Date.parse(x.contentDetails.videoPublishedAt) / 1000) });
      page = kind === 'playlist_id' ? j.nextPageToken : '';
    } while (page && out.length < 1000);
    feedsOk++;
    const L = out.filter(v => v.a <= NOW); L.whole = kind === 'playlist_id' && !page; return L;
  } catch (e) { warn.push(e.message); return rss(kind, id); }
}
async function rss(kind, id) {
  if (feedsBad >= 6 && !feedsOk) { feedsBad++; throw new Error(`feed ${id}: skipped, YouTube is down`); }
  const r = await get(`https://www.youtube.com/feeds/videos.xml?${kind}=${id}`, {}, 2).catch(() => null);
  if (!r?.ok) { feedsBad++; throw new Error(`feed ${id}: ${r ? r.status : 'no answer'}`); }
  feedsOk++;
  const out = (await r.text()).split('<entry>').slice(1).map(e => ({
    yt: e.match(/<yt:videoId>([^<]+)/)[1], ch: (e.match(/<yt:channelId>([^<]+)/) || [])[1], short: /href="https:\/\/www\.youtube\.com\/shorts\//.test(e),
    t: unesc(e.match(/<title>([^<]*)/)[1]), d: unesc((e.match(/<media:description>([^<]*)/) || [, ''])[1]), a: Math.floor(Date.parse(e.match(/<published>([^<]+)/)[1]) / 1000),
  })).filter(v => v.a <= NOW);
  const L = out.filter(v => !v.short); L.whole = out.length < 15; return L;
}
const thumb = id => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
const about = d => { const p = d.split(/\n\s*\n/).map(s => s.trim()).find(s => s.length > 80 && !/https?:|subscribe|licen[sc]ed|\n.*\n/i.test(s)); return p ? p.slice(0, 400) : ''; };
const nice = n => { n = tidy(n.replace(/^(.+), (the|an?)$/i, '$2 $1').replace(/^(the|an?) /, m => m[0].toUpperCase() + m.slice(1)).replace(/\((?:HD|4K|full hd)[^)]*\)|\bfull movie\b/ig, '')); return n === n.toUpperCase() && /[A-Z]/.test(n) ? n.toLowerCase().replace(/(^|[\s(-])[a-z]/g, c => c.toUpperCase()) : n; };

let feedsOk = 0, feedsBad = 0;
const films = new Map(), shows = new Map(), warn = [];
for (const it of [...old.items, ...(old.wait || [])]) (it.k === 'series' ? shows : films).set(it.id, it);

function addFilm(v, c) {
  if (v.ch !== c.id || /trailer|teaser|\bclip\b|behind the scenes|sneak peek|releasing/i.test(v.t)) return;
  const raw = c.film(v.t, v.d); if (!raw) return;
  let n = nice(raw), y = +(raw.match(/\((\d{4})\)/) || v.t.match(/\((19\d\d|20\d\d)\)/) || [])[1] || undefined;
  n = tidy(n.replace(/\s*\((19|20)\d\d\)/, '')); if (n.length < 2 || n.length > 90) return;
  const g = [...new Set([...(c.genre ? [c.genre] : []), ...genres(v.t + ' ' + ((v.d.match(/^(?:Movie )?Genre:\s*(.+)$/mi) || [])[1] || ''))])];
  const was = films.get('y' + v.yt);
  films.set('y' + v.yt, { id: 'y' + v.yt, k: 'film', n, y, g, c: c.name, p: thumb(v.yt), d: about(v.d) || undefined, yt: v.yt, a: v.a, ck: was?.ck || 0, l: was?.l, s: was?.s, sk: was?.sk, has: was?.has });
}
const sid = (c, name) => 's' + c.id.slice(2, 8) + ':' + name, whole = new Map();
function addEp(c, name, genre, v, label) {
  const id = sid(c, name);
  const s = shows.get(id) || { id, k: 'series', n: name, g: [], c: c.name, eps: [], a: 0 };
  s.g = [...new Set([...(c.genre ? [c.genre] : []), ...(genre ? [genre] : s.g.filter(x => x !== c.genre))])];
  if (!s.eps.some(e => e.yt === v.yt)) s.eps.push({ id: 'y' + v.yt, yt: v.yt, n: label, a: v.a, ck: 0 });
  shows.set(id, s);
}
const NOTEP = /פספוסים|מאחורי הקלעים|טריילר|קדימון|trailer|teaser|marathon|compilation/i;
const kanParts = t => { const s = seg(t.replace(/^.*סדרה[^|]*חדשה\s*(?:\p{Extended_Pictographic}|\uFE0F|[-–:|])+/u, '')); return s.length > 1 && /^פרק\s*\d+/.test(s[1]) ? [s[0], s.slice(1).join(' · ')] : null; };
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
    await pool(c.series || [], 3, async ([l, name, genre, start]) => { // start: known to be listed here from its first episode
      const L = await feed('playlist_id', l).catch(e => (warn.push(name + ': ' + e.message), []));
      if (L.length) whole.set(sid(c, name), !!(L.whole || start));
      for (const v of L)
        if (v.ch === c.id && !NOTEP.test(v.t)) addEp(c, name, genre, v, epLabel(c, name, v.t));
    });
    // episodes that dropped out of the feed, found by hand
    for (const [name, yt, label] of c.extra || []) addEp(c, name, '', { yt, a: 0 }, label);
    // a new Israeli series opens by itself from its first episode
    if (c.kan) for (const v of own) { const p = kanParts(v.t); if (p && !NOTEP.test(v.t)) addEp(c, p[0], '', v, p[1]); }
  }
}

// ---- Nostalgia: the series Israelis grew up on in the 1980s, from the rights holders' own channels ----
// ep(title) gives [episode number or 0, name], or null for what is not an episode (clips, compilations, other series).
// lg: the spoken language, where YouTube does not say. min, max: minutes, for channels that mix whole episodes with clips. y: the year the series was made.
const part = (t, i = 0) => tidy(t.split(/\s*[|•]\s*|\s+-\s+/)[i] || ''), not = /compilation|marathon|\bhour\b|\d+ ?mins|\blive\b|trailer|music|\bclips?\b|double bill/i;
const hoc = re => t => re.test(t) ? [0, tidy(t.replace(/\s*-?\s*heroes of childhood.*$/i, '').replace(re, '').replace(/\s+-\s*$/, ''))] : null;
const maestro = re => t => { const m = t.match(re); return m && !not.test(t) ? [+m[2], tidy(m[1])] : null; };
const alf = n => t => { const m = t.match(new RegExp(`\\bS${n}\\s*Ep?\\.?\\s*(\\d+)`, 'i')); return m && !not.test(t) && !/commentary/i.test(t) ? [+m[1], tidy(part(t).replace(/["“”]/g, ''))] : null; };
const numbered = re => t => { const m = t.match(re); return m && !not.test(t) ? [+m[1], tidy(m[2])] : null; };
const HOC = ['UCvtgwrpAU_8DEgEpR5LYtiA', 'Studio 100'], HM = ['UClqm0TemsD02qFYKAM_PVKQ', 'Hello Maestro'], ALF = ['UC8yb7b0EzaZnQMJq3xb5Fqg', 'ALF'];
const NOSTALGIA = [
  { ch: ['UC_fUfLFo31WTFZPxgr1EcLA', 'כאן חינוכית'], also: 'UCNeddAJjp9vxE4gcuQlc4WA', lg: 'he', n: 'פרפר נחמד', y: 1982, l: ['PL51YAgTlfPj7XTzORdSrWpgCfF1x7ZUeK'], g: 'ישראלי', ep: t => /^פרפר נחמד\s*-/.test(t) ? [0, tidy(t.replace(/^פרפר נחמד\s*-/, ''))] : null },
  { ch: HOC, lg: 'de', n: 'פינוקיו', o: 'Pinocchio', y: 1976, l: ['PLRjLeLyq3mUQXoa5vsVhAPVFo9Mzplpb7', 'UUvtgwrpAU_8DEgEpR5LYtiA'], min: 12, ep: hoc(/\s*-\s*pinocchio\b/i) },
  { ch: ['UCKsZgsxifJpNFLQx52UTcIA', 'Nippon Animation'], lg: 'ja', n: 'הלב (מרקו)', o: '3000 Leagues in Search of Mother', y: 1976, l: ['PLu0dNtoi2NNaMoYfZdy8FieKVGZ2pxCTL'], ep: t => /母をたずねて三千里|3000 Leagues/i.test(t) && /第1話|Episode 1\b/i.test(t) ? [1, 'אל תלכי, אמא'] : null },
  { ch: HM, lg: 'en', n: 'היה היה: החיים', o: 'Once Upon a Time... Life', y: 1987, l: ['PLKnJDcjkfEp0AEalF2mrq-wOSX8jCAMnz'], ep: maestro(/Life\W+(.+?)\s*\|\s*Season \d+, Episode (\d+)/iu) },
  { ch: ['UCEpCNug1DXCyiX2E2_k14lA', 'הדרדסים'], lg: 'he', n: 'הדרדסים', o: 'The Smurfs', y: 1981, l: ['PLig2mjpwQBZkgIgp6HwDRJjRkRNdnFV-l'], min: 9, max: 30, ep: t => /הסדרה החדשה|תלת|אוסף|דקות|שעה|שעתיים/.test(t) ? null : [0, part(t)] },
  { ch: ALF, lg: 'en', n: 'אלף · עונה 1', o: 'ALF', y: 1986, l: ['PL-c_jml2rv_1YDp9z7A3soeKAsPJOuTub'], g: 'קומדיה', ep: alf(1) },
  { ch: ALF, lg: 'en', n: 'אלף · עונה 2', o: 'ALF', y: 1987, l: ['PL-c_jml2rv_1nl0-USglkf83aTaOc_cDR'], g: 'קומדיה', ep: alf(2) },
  { ch: ALF, lg: 'en', n: 'אלף · עונה 3', o: 'ALF', y: 1988, l: ['PL-c_jml2rv_0w1ZY302Oemw_88wGyJY48'], g: 'קומדיה', ep: alf(3) },
  { ch: ALF, lg: 'en', n: 'אלף · עונה 4', o: 'ALF', y: 1989, l: ['PL-c_jml2rv_3tNj2mZVvPWNI7BpfyaFgR'], g: 'קומדיה', ep: alf(4) },
  { ch: ['UC7DM7591Xkt1M2D3fs_wAlg', 'Sesame Street Classics'], lg: 'en', n: 'רחוב סומסום האמריקאי', o: 'Sesame Street', l: ['PLxKlPmCFYxy9y498dCB1tIddaxZz3OQCA'], ep: t => /classics? full episode/i.test(t) ? [0, part(t)] : null },
  { ch: HOC, lg: 'de', n: 'היידי', o: 'Heidi', y: 1974, l: ['PLRjLeLyq3mUQwWkTghwRHOH30ATJeSlPv', 'UUvtgwrpAU_8DEgEpR5LYtiA'], min: 12, ep: hoc(/\s*-\s*heidi\b/i) },
  { ch: HOC, lg: 'de', n: 'הדבורה מאיה', o: 'Die Biene Maja', y: 1975, l: ['UUvtgwrpAU_8DEgEpR5LYtiA'], min: 12, ep: hoc(/\s*-\s*(die biene maja|maya the bee)/i) },
  { ch: HOC, lg: 'de', n: 'עליסה בארץ הפלאות', o: 'Alice im Wunderland', y: 1983, l: ['UUvtgwrpAU_8DEgEpR5LYtiA'], min: 12, ep: hoc(/\s*-\s*alice i[mn] (wunderland|wonderland)\b/i) },
  { ch: ['UCHQApARXBBn54pz3IczojVA', 'BRB Internacional'], lg: 'en', n: 'דוד הגמד', o: 'David, the Gnome', y: 1985, l: ['PL0630E307D00F8411'], ep: numbered(/Gnome - (\d+) -\s*([^|]+)/i) },
  { ch: ['UCHQApARXBBn54pz3IczojVA', 'BRB Internacional'], lg: 'en', n: 'דארטניאן ושלושת המוסקטרים · הסדרה השנייה', o: 'The Return of Dogtanian', y: 1989, l: ['PL309113DA1693AE56'], ep: numbered(/Dogtanian - (\d+) -\s*([^|]+)/i) },
  { ch: ['UCkR93jP2vq7zk63Cmnp0L-g', 'Studio 100'], lg: 'de', n: 'נילס הולגרסון', o: 'Nils Holgersson', y: 1980, l: ['PLeuERMbcTwtgoPH16-8KuObgI5WPvSCcx'], ep: numbered(/Folge (\d+):\s*(.+?)\s*(?:🌱|$)/iu) },
  { ch: ['UCMzEP2GBxfAgvjB4heWZ_hA', 'Studio 100'], lg: 'en', n: 'ויקי הוויקינג', o: 'Vicky the Viking', y: 1974, l: ['PLLJmAN3iVW-6fgT_otxr82qqqs4cyp6PT'], ep: numbered(/Viking - Episode (\d+) -\s*(.+)/i) },
  { ch: ['UCI-lg_sDdzBtYKVpebqasIA', 'WildBrain'], lg: 'en', n: "המפקח גאדג'ט", o: 'Inspector Gadget', y: 1983, l: ['PLDg7FjaC1Jx9fq6EN2ieKN29NDduwbdw0'], min: 15, max: 35, ep: t => /full episode\b/i.test(t) && !not.test(t) ? [0, tidy(t.split(/[|🔍🎃]/u)[0])] : null },
  { ch: ['UCWV0Qgo4Yz7E5_oNF4VJ6Rg', 'Masters of the Universe'], lg: 'en', n: 'שי-רה', o: 'She-Ra: Princess of Power', y: 1985, l: ['PLLCcmBcBRcT-Tcfq7udJdGLk0Z5Zb0AzV'], min: 15, max: 35, ep: t => /full episode/i.test(t) && !not.test(t) ? [0, tidy(t.replace(/^he-man official\s*\|\s*/i, '').split('|')[0])] : null },
  { ch: HM, lg: 'en', n: 'היה היה: האדם', o: 'Once Upon a Time... Man', y: 1978, l: ['PLKnJDcjkfEp2JATd5dB21Ou6gzod8etcb'], ep: maestro(/Man\s*\|\s*(.+?)\s*\|\s*Series \d+, Episode (\d+) /i) },
  { ch: HM, lg: 'en', n: 'היה היה: החלל', o: 'Once Upon a Time... Space', y: 1982, l: ['PLKnJDcjkfEp2pEZ-MZ9vetcGnSrKUsOxa'], ep: maestro(/Space\s*\|\s*(.+?)\s*\|\s*Series \d+, Episode (\d+) /i) },
  { ch: ['UC82jKc_wW8iHVXU9GrYRunw', 'Moomin'], lg: 'en', n: 'המומינים', o: 'Moomin', y: 1990, l: ['PLL0kUUHCSZA6VQjBcZ8TJ-tshEMyPsSt6'], ep: t => { const m = t.match(/^(.+?)\s*[|I]\s*EP\s*(\d+)/i); return m ? [+m[2], tidy(m[1])] : null; } },
];
async function nostalgia() {
  const lists = new Map(); // two series can share a list
  const read = l => { if (!lists.has(l)) lists.set(l, feed('playlist_id', l).catch(e => (warn.push(e.message), []))); return lists.get(l); };
  await pool(NOSTALGIA.map((c, i) => [c, i]), 3, async ([c, i]) => {
    const id = 'n' + c.ch[0].slice(2, 8) + ':' + (c.o || c.n) + (c.n.match(/\d+$/) || ''), was = shows.get(id), had = new Map((was?.eps || []).map(e => [e.yt, e]));
    const eps = [], seen = new Set();
    let all = true;
    const add = (e, k) => { if (seen.has(k) || eps.some(x => x.yt === e.yt)) return; seen.add(k); eps.push(e); };
    const key = n => { const m = n.match(/^פרק (\d+)/); return m ? m[1] : n.toLowerCase(); };
    for (const l of c.l) {
      const L = await read(l); if (!L.whole) all = false;
      for (const v of L) {
        if (v.ch !== c.ch[0] && v.ch !== c.also) continue;
        const p = c.ep(v.t); if (!p || !p[1]) continue;
        const n = p[0] ? `פרק ${p[0]} · ${p[1]}` : p[1];
        add({ ...had.get(v.yt), id: 'y' + v.yt, yt: v.yt, n, a: v.a, ck: had.get(v.yt)?.ck || 0 }, key(n));
      }
    }
    // a list that could not be read to its end only adds to what is known
    if (!all) for (const e of was?.eps || []) add(e, key(e.n));
    if (!eps.length) return;
    shows.set(id, { id, k: 'series', n: c.n, o: c.o, y: c.y, g: [c.g || 'אנימציה', 'נוסטלגיה'], c: c.ch[1], r: i + 1, min: c.min, max: c.max, lg: c.lg, eps, a: 0 });
  });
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

// What only the API knows: blocked in Israel, not allowed outside YouTube, for adults only, or too short to be the real thing
const mins = d => { const m = (d || '').match(/^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/); return m ? (+m[1] || 0) * 1440 + (+m[2] || 0) * 60 + (+m[3] || 0) + (+m[4] || 0) / 60 : 0; };
// Spoken language (l) and subtitle languages (s: made by people, not YouTube's automatic ones). s is missing while not known.
const lang = x => (x || '').toLowerCase().replace(/^iw/, 'he').replace(/^zh.*/, 'zh').split('-')[0];
function language(e, v) {
  e.l = lang(v.snippet?.defaultAudioLanguage) || undefined;
  e.has = v.contentDetails.caption === 'true' || undefined;
  if (v.contentDetails.caption === 'false') { e.s = []; delete e.sk; }
  else if (v.contentDetails.caption === 'true' && !e.sk) delete e.s; // subtitles exist: subtitles() asks which
  if (/\beng(lish)? sub(title)?s\b/i.test(v.snippet?.title || '')) { e.pic = true; if (e.s) e.s = [...new Set([...e.s, 'en'])].sort(); } // part of the picture
}
// Asking for a video's list of subtitles costs 50 of the day's 10,000 units, so a few at a time, again after two months
async function subtitles() {
  if (!KEY) return;
  const all = [...films.values(), ...[...shows.values()].flatMap(s => s.eps)].filter(e => e.yt && e.has && !(NOW - (e.sk || 0) < 60 * DAY)).sort((a, b) => (a.sk || 0) - (b.sk || 0));
  let n = 0;
  for (const e of all.slice(0, Math.max(0, Math.min(+process.env.SUBS || 10, Math.floor((DAY_MAX - used - units) / 50))))) {
    try { const j = await api('captions', { part: 'snippet', videoId: e.yt }); e.s = [...new Set((j.items || []).filter(i => i.snippet.trackKind !== 'asr' && !i.snippet.isDraft).map(i => lang(i.snippet.language)))].sort(); if (e.pic) e.s = [...new Set([...e.s, 'en'])].sort(); e.sk = NOW; n++; }
    catch (x) { console.log('subtitles: stopped, ' + x.message); break; }
  }
  console.log('subtitles: asked', n, 'left', all.length - n, '| units: this run', units, 'today', used + units);
}
async function israel() {
  if (!KEY) { console.log('no YT_KEY: videos blocked in Israel are not filtered'); return; }
  const all = [...films.values()].filter(f => f.yt).map(f => [f, 40]).concat([...shows.values()].flatMap(s => s.eps.map(e => [e, s.min || 4, s.max]))), bad = new Set(), why = {};
  for (let i = 0; i < all.length; i += 50) {
    const part = all.slice(i, i + 50), j = await api('videos', { part: 'contentDetails,status,snippet', id: part.map(([e]) => e.yt).join(',') });
    const got = new Map((j.items || []).map(v => [v.id, v]));
    for (const [e, min, max] of part) {
      const v = got.get(e.yt), c = v?.contentDetails, rr = c?.regionRestriction;
      const no = !v ? 'gone' : rr?.blocked?.includes('IL') || (rr?.allowed && !rr.allowed.includes('IL')) ? 'blocked in Israel' : v.status?.embeddable === false ? 'not embeddable' : c.contentRating?.ytRating ? 'adults only' : mins(c.duration) < min ? 'too short' : max && mins(c.duration) > max ? 'too long' : '';
      if (no) { bad.add(e.yt); why[no] = (why[no] || 0) + 1; } else { e.ck = NOW; language(e, v); if (min === 40) e.m = Math.round(mins(c.duration)); }
    }
  }
  for (const [id, f] of films) if (bad.has(f.yt)) films.delete(id);
  for (const s of shows.values()) {
    // the first episode, or most of them, can't be watched here: the series waits with the incomplete ones
    const first = s.eps.reduce((a, b) => !a || b.a < a.a ? b : a, null), n = s.eps.filter(e => bad.has(e.yt)).length;
    s.x = first && (!s.r && bad.has(first.yt) || n * 2 > s.eps.length && (!s.r || s.eps.length - n < 3 && n > 0)) || undefined; // old series: also worth showing in part
    s.eps = s.eps.filter(e => !bad.has(e.yt));
  }
  console.log('Israel check:', all.length, 'videos, dropped', why);
}

await youtube();
await nostalgia();
await archive().catch(e => warn.push(e.message));
await check();
await israel(); // if this fails the run fails and the old list stays, so blocked videos don't come back
await subtitles();

const num = n => /פרק (הבכורה|ראשון)/.test(n) ? 1 : +(n.match(/פרק\s*(\d+)|S\d+\s*E(\d+)|\bEP?\.?\s*(\d+)|Episode (\d+)|Case (\d+)/i) || []).slice(1).find(Boolean) || 0;
const series = [...shows.values()].filter(s => s.eps.length).map(s => {
  if (s.r) { for (const e of s.eps) e.l ||= s.lg; s.eps.sort((a, b) => num(a.n) - num(b.n)); s.a = Math.max(...s.eps.map(e => e.a)); s.p = thumb(s.eps[0].yt); s.ok = !s.x; return s; } // without numbers: as the channel ordered them
  s.eps.sort((a, b) => (num(a.n) && num(b.n) ? num(a.n) - num(b.n) : 0) || a.a - b.a);
  const latest = s.eps.reduce((a, b) => b.a > a.a ? b : a); s.a = latest.a; s.p = thumb(s.eps[0].yt);
  // from the start? By the numbers if there are any; without numbers, only if the whole playlist was read once (later episodes are added to it)
  if (whole.get(s.id)) s.w = true; else if (whole.has(s.id)) s.w ||= s.eps.length < 15 || undefined; else if (s.w === undefined && s.eps.length < 15) s.w = true;
  const N = s.eps.map(e => num(e.n)).filter(Boolean);
  s.ok = !s.x && (N.length * 2 >= s.eps.length ? Math.min(...N) === 1 : !!s.w);
  return s;
});
const hidden = series.filter(s => !s.ok), shown = series.filter(s => s.ok);
series.forEach(s => delete s.ok);
const yt = [...films.values()].filter(f => f.yt).sort((a, b) => b.a - a.a), seen = new Set();
const uniq = yt.filter(f => { const k = f.n.toLowerCase() + (f.y || ''); if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, KEEP_FILMS);
const ia = [...films.values()].filter(f => !f.yt);
const items = [...uniq, ...shown, ...ia].sort((a, b) => b.a - a.a || (a.id < b.id ? -1 : 1));
warn.forEach(w => console.warn('!', w));
console.log({ youtube: uniq.length, series: shown.length, waiting: hidden.map(s => s.n), episodes: shown.reduce((n, s) => n + s.eps.length, 0), archive: ia.length });
// YouTube's feeds are sometimes down for hours. Then the list stays as it is and the next run tries again;
// the run fails (and GitHub sends a mail) only when nothing has been read from YouTube for three days.
const down = feedsOk < feedsBad, yt0 = old.yt || old.t || NOW;
if (down) console.log(`::warning::YouTube refused ${feedsBad} of ${feedsOk + feedsBad} feeds, last good read ${new Date(yt0 * 1000).toISOString()}`);
if (uniq.length < 40 || series.length < 5 || ia.length < 80) { console.error('thin data, keeping the old list'); process.exit(1); }
if (!down || JSON.stringify([items, hidden]) !== JSON.stringify([old.items, old.wait])) writeFileSync(output, JSON.stringify({ t: NOW, yt: down ? yt0 : NOW, items, wait: hidden, q: { d: today, n: used + units } }) + '\n');
if (down && NOW - yt0 > 3 * DAY) process.exit(1);
