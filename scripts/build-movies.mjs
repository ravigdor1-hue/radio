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
const KEEP_FILMS = 1500, RECHECK = 14 * DAY;

const old = existsSync(output) ? JSON.parse(readFileSync(output, 'utf8')) : { items: [] };
const before = JSON.stringify([old.items, old.wait]); // now: the items themselves are changed below
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles' }).format(new Date()), used = old.q?.d === today ? old.q.n : 0;
const first = !old.items.length, listsRead = old.lists || {}; // whole film lists: once a week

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
const beforeFull = t => { const s = seg(t), i = s.findIndex(x => /full movie/i.test(x)); return i > 1 && /^part \d/i.test(s[i - 1]) ? s[i - 2] + ' · ' + s[i - 1] : i > 0 ? s[i - 1] : i === 0 ? s[0].replace(/[\s-]*full movie.*/i, '') : ''; };
const central = (t, d) => { // these channels state the film's name and licence in the description
  if (!/licen[sc]ed? (from|by)/i.test(d) || !/movie|film|mini-?series/i.test(t)) return null;
  const s = seg(t), n = ((d.match(/^(?:Movie|Title):\s*(.+)$/mi) || [])[1] || (s.length > 2 && !/\b(movie|full)\b/i.test(s[1]) ? s[1] : '')).replace(/\s*-?\s*full mini-?series.*/i, '');
  return n && !/\b(series|episode|ep\.? ?\d|s\d+e\d+)\b/i.test(t) ? n : null;
};
// Grjngo: the name comes first, or in quotation marks, and the rest is what kind of film it is
const grjngo = t => {
  if (/episode|series|compilation|double feature|marathon|documentary/i.test(t)) return '';
  const q = t.match(/^[^"“]{0,40}["“]([^"”]+)["”]/), n = tidy((q ? q[1] : t.split(/\s*[|([]/)[0]).replace(/^(free |full |classic |spaghetti |rare )*western( movie| film)?s?\s*[:\-–]\s*/i, ''));
  return /\b(western|movie|film|cowboy)s?\b/i.test(n) ? '' : n;
};
// max: only the most watched of a channel are kept
const CHANNELS = [
  { id: 'UCpHaAKu74UHvcYCi2g_PvBQ', name: 'Shout! Studios', film: t => beforeFull(t), lists: ['PLBrrfZs-ew7Pk7PPMeAEOCcCdW_Lqo3HX'] },
  { id: 'UCyJYCQ6WaEMhdZAuPo799bA', name: 'Grjngo', film: grjngo, genre: 'מערבון', lists: ['PLttOfW_IF8oudzC4YAqlrHjF2E2_mOX9c', 'PLttOfW_IF8ouCEmxq5zDFJB00VHSdp2lu'], max: 120 },
  { id: 'UCWNH6WeWgwMaWbO_5VfhiTQ', name: 'The Film Detective', film: t => beforeFull(t), lists: ['PL_fJ-yi54T0qzUfj_PoD0iYS6ZiRU9moq', 'PL_fJ-yi54T0q_P1hR7wVe1tNWxyPYyGMF'] },
  { id: 'UCGADft_i4N1U5nXlfr2424A', name: 'Boxoffice', film: t => /full movie/i.test(t) ? seg(t)[0].replace(/[\s-]*full movie.*/i, '') : '', lists: ['PL7HCQoP0BiAhOheHfTutJXW-FVNBwx0Qk', 'PL7HCQoP0BiAhDwqgHebTOLnCwfzQHu9_B'], max: 200 },
  { id: 'UCvxeYDOSv2PKcSgIckhgsbQ', name: 'Boxoffice Thrillers', film: t => /full movie/i.test(t) ? seg(t)[0].replace(/[\s-]*full movie.*/i, '') : '', lists: ['PLtUVgKsKG-KZEdB-EN-9CNGfM2YCVtSZM'], max: 150 },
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

// ---- Well-known series, chosen by hand, all seasons in one entry ----
// l: playlists of the rights holder's channel. h: how high it stands among the recommended (0-100). plain: the titles carry no episode numbers.
const ALL3 = ['UCYXfBp-gloXD06R7L0D-J5w', 'Demand Drama'], CASE = ['UCPo3oPJt87ZxOoz5ZByZKUg', 'Dark Case'];
const SERIES = [
  { ch: ['UCkAGrHCLFmlK3H2kd6isipg', 'Mr Bean'], n: 'מיסטר בין', o: 'Mr. Bean', y: 1990, g: ['קומדיה'], h: 100, l: ['PLC1EDzqtkrh9Vqv7dOHN30tuIw2gyRWFf'], d: 'הסדרה המקורית עם רואן אטקינסון. כמעט בלי מילים, אז לא צריך כתוביות.' },
  { ch: ALL3, n: 'The Missing', y: 2014, g: ['מתח', 'דרמה'], h: 99, l: ['PL6jXMu5jmzYLIHz00N9tRywBIFb5CDJAW'], d: 'ילד נעלם בחופשה משפחתית בצרפת, והאב והחוקר ז׳וליאן בטיסט לא מפסיקים לחפש. בכל עונה תעלומה חדשה.' },
  { ch: CASE, n: 'Liar', y: 2017, g: ['מתח', 'דרמה'], h: 97, l: ['PLHNA9cwBTkto', 'PLDrjEWbPz97E'], d: 'אחרי דייט אחד, מורה ומנתח מספרים שתי גרסאות הפוכות על מה שקרה. מי מהם משקר?' },
  { ch: CASE, n: "Miss Fisher's Murder Mysteries", y: 2012, g: ['פשע', 'מתח'], h: 95, l: ['PLBMO-jkt8d0I', 'PLSfeU3u66xKQ', 'PLYTSG-eo6aSk'], plainNames: true, d: 'בלשית פרטית נועזת פותרת מקרי רצח במלבורן של שנות ה־20.' },
  { ch: ['UCUZzyuAlhHNP3oiuMjn7RfQ', 'Kitchen Nightmares'], n: 'Kitchen Nightmares', y: 2007, g: ['ריאליטי'], h: 94, plain: true, l: ['PLoieWSdjTgUL0owghq6DWTiQf2nUcghJ2'], d: 'גורדון רמזי נכנס למסעדות על סף סגירה ומנסה להציל אותן.' },
  { ch: ALL3, n: 'Inspector George Gently', y: 2007, g: ['פשע', 'מתח'], h: 92, l: ['PL6jXMu5jmzYKwFktPVraotvaTJhJnzFN5'], d: 'מפקח ותיק וישר חוקר מקרי רצח בצפון אנגליה של שנות ה־60.' },
  { ch: ALL3, n: 'Hinterland', y: 2013, g: ['פשע', 'מתח'], h: 90, l: ['PL6jXMu5jmzYJdAyCP2-b4GdXG-M8fvuWh'], d: 'בלש עם עבר כבד חוקר מקרי רצח באזור נידח ויפהפה בוויילס.' },
  { ch: ALL3, n: 'Black Books', y: 2000, g: ['קומדיה'], h: 89, l: ['PL6jXMu5jmzYJI8lDb82Mx6hp-e232rqm4'], d: 'בעל חנות ספרים בלונדון ששונא לקוחות, והשניים שנתקעו איתו.' },
  { ch: ALL3, n: 'The Brokenwood Mysteries', y: 2014, g: ['פשע', 'מתח'], h: 88, l: ['PLMNK5FB5veT8'], d: 'עיירה שקטה בניו זילנד עם הרבה יותר מדי מקרי רצח.' },
  { ch: ALL3, n: 'Accused', y: 2010, g: ['פשע', 'דרמה'], h: 86, l: ['PL6jXMu5jmzYJbocCkSqQWZEgLli0nJO_d'], d: 'כל פרק הוא סיפור של נאשם אחד שמחכה לגזר הדין, ואיך הגיע לשם.' },
  { ch: ['UCU4BHh9Dwfd7-I_xTZ5037Q', 'FilmRise True Crime'], n: 'Forensic Files', y: 1996, g: ['פשע', 'תיעודי'], h: 85, l: ['PLC4mqmKvz1IYhridkGQXt61CiD1-DjJw9', 'PLC4mqmKvz1IZWajIl9A4dG84Q2Auk1IYu'], d: 'מקרי פשע אמיתיים שנפתרו במעבדה.' },
  { ch: ALL3, n: 'Above Suspicion', y: 2009, g: ['פשע', 'מתח'], h: 83, l: ['PL6jXMu5jmzYI6fjdjjXpebJF-8AIwwaGn'], d: 'בלשית מתחילה בצוות רצח בלונדון, לפי ספריה של לינדה לה פלאנט.' },
  { ch: ["UCt1fxPc6KaOeMxdhtUcEEEA", "Hell's Kitchen"], n: "Hell's Kitchen", y: 2005, g: ['ריאליטי'], h: 82, l: ['PL4eV63y2JNDFvzic4KceEJ8V34OO8rZlO'], d: 'גורדון רמזי מחפש שף, ולא חוסך צעקות.' },
  { ch: CASE, n: 'The Deceived', y: 2020, g: ['מתח', 'דרמה'], h: 81, l: ['PLEiVdE3DOCVk'], d: 'סטודנטית מתאהבת במרצה נשוי, נוסעת אחריו לאירלנד ומגלה שאשתו מתה.' },
  { ch: ALL3, n: 'Spaced', y: 1999, g: ['קומדיה'], h: 80, l: ['PLFVin23hHg2w'], d: 'שני זרים מתחזים לזוג כדי לשכור דירה בלונדון. עם סיימון פג.' },
  { ch: ['UCVFYikepF-avelvuIaQ_lHA', 'Popcornflix'], n: 'Secrets & Lies', y: 2014, g: ['מתח', 'פשע'], h: 79, l: ['PLsZQnDqnebk5KGI4BNpkOsJmHCi6acOfS'], d: 'אב למשפחה מוצא גופה של ילד מהשכונה והופך לחשוד המרכזי.' },
  { ch: CASE, n: 'Injustice', y: 2011, g: ['מתח', 'פשע'], h: 78, l: ['PLMLSuRKE8PHc'], d: 'עורך דין פלילי חוזר לייצג נאשם ברצח, אבל גם לו יש סוד.' },
  { ch: ALL3, n: 'Fresh Meat', y: 2011, g: ['קומדיה'], h: 77, l: ['PL6jXMu5jmzYIEteo7eCbEgKeoMKJwt4qF'], d: 'שישה סטודנטים שלא הכירו חולקים בית אחד במנצ׳סטר.' },
  { ch: CASE, n: 'The Silence', y: 2010, g: ['מתח', 'פשע'], h: 76, l: ['PLH0p6QLpXxyM'], d: 'נערה חירשת היא העדה היחידה לרצח.' },
  { ch: ALL3, n: 'Secret State', y: 2012, g: ['מתח', 'דרמה'], h: 75, l: ['PLb9iaNudSSNU'], d: 'סגן ראש הממשלה חושף קשר בין תאגיד, צבא ופוליטיקה. עם גבריאל בירן.' },
  { ch: CASE, n: 'Safe House', y: 2015, g: ['מתח', 'פשע'], h: 74, l: ['PLGhDc9U5Anbk', 'PLJafCufrfMNY'], d: 'שוטר לשעבר הופך את הבית שלו למקום מסתור לעדים.' },
  { ch: ALL3, n: 'Kingdom', y: 2007, g: ['דרמה', 'קומדיה'], h: 73, l: ['PL6jXMu5jmzYJAHb-owlANMqE0XEM3AfHL'], d: 'סטיבן פריי הוא עורך דין בעיירת חוף אנגלית מלאה טיפוסים.' },
  { ch: CASE, n: 'The Commander', y: 2003, g: ['פשע', 'מתח'], h: 72, l: ['PLLc3Up2rFNz0'], d: 'השוטרת הבכירה ביותר בסקוטלנד יארד מול הרוצחים ומול המערכת.' },
  { ch: ALL3, n: 'Queer As Folk', y: 1999, g: ['דרמה'], h: 70, l: ['PL6jXMu5jmzYJDad2epN0S5FeZOoYXkFiE'], d: 'הסדרה הבריטית המקורית על חבורת גברים גאים במנצ׳סטר.' },
  { ch: ALL3, n: 'Ultimate Force', y: 2002, g: ['פעולה'], h: 69, l: ['PL6jXMu5jmzYK2FBB0StT5MUTOq8gnYWLZ'], d: 'המשימות של צוות ביחידת העילית הבריטית SAS.' },
  { ch: ALL3, n: 'Clique', y: 2017, g: ['מתח', 'דרמה'], h: 68, l: ['PL6jXMu5jmzYIdPNBHoSd6lYmZMeKzZ2ah'], d: 'שתי חברות באוניברסיטה באדינבורו נשאבות לחוג סגור ומסוכן.' },
  { ch: ALL3, n: 'Apparitions', y: 2008, g: ['אימה', 'דרמה'], h: 66, l: ['PL6jXMu5jmzYLJCWwcOmlYE9tY9hU-BSst'], d: 'כומר שמגרש שדים מול כוח שמתחזק.' },
  { ch: CASE, n: 'The Ghost Squad', y: 2005, g: ['פשע', 'מתח'], h: 65, l: ['PLW2XR1OyKPuA'], d: 'שוטרת סמויה חוקרת שוטרים מושחתים.' },
  { ch: ALL3, n: 'Rose And Maloney', y: 2002, g: ['פשע', 'דרמה'], h: 64, l: ['PL6jXMu5jmzYK8PTlAAxSiraDhMy3w0u4I'], d: 'שני חוקרים בודקים מחדש הרשעות שאולי היו טעות.' },
  { ch: ALL3, n: 'Close To The Enemy', y: 2016, g: ['דרמה', 'מתח'], h: 63, l: ['PLfw_u6IADAUY'], d: 'אחרי מלחמת העולם השנייה, קצין מודיעין בריטי מנסה לגייס מדען גרמני.' },
  { ch: ALL3, n: 'The Village', y: 2013, g: ['דרמה'], h: 62, l: ['PL6jXMu5jmzYKJ3Ppaj1D6m0itjFNi2NOZ'], d: 'חיי כפר אנגלי אחד מאז קיץ 1914.' },
  { ch: ALL3, n: '800 Words', y: 2015, g: ['דרמה', 'קומדיה'], h: 60, l: ['PL6jXMu5jmzYJi4Hg-6b1acgXgcAlY0taT'], d: 'אב שהתאלמן עובר עם ילדיו לעיירת חוף בניו זילנד.' },
  { ch: ALL3, n: 'Wild At Heart', y: 2006, g: ['דרמה', 'משפחה'], h: 58, l: ['PLUf40cQaNNaI'], d: 'וטרינר ומשפחתו עוברים לנהל שמורת חיות בדרום אפריקה.' },
];
// season and episode of a title, as one number for sorting: 2.3 is 200003. 2A and 2B are parts of a season.
function place(t) {
  const m = t.match(/\bSeason\s*(\d+)([A-Z]?),?\s*Episode\s*(\d+)/i) || t.match(/\bS(\d+)()\s*Ep?\s*(\d+)/i) || t.match(/\bSeason\s*(\d+)()\s*-\s*Ep\.\s*(\d+)/i);
  return m ? { q: m[1] * 100000 + (m[2] ? (m[2].toUpperCase().charCodeAt(0) - 64) * 1000 : 0) + +m[3], n: `עונה ${+m[1]}${m[2].toUpperCase()} · פרק ${+m[3]}` } : null;
}
async function handmade() {
  await pool(SERIES, 3, async c => {
    const id = 'h' + c.ch[0].slice(2, 8) + ':' + (c.o || c.n), was = shows.get(id), had = new Map((was?.eps || []).map(e => [e.yt, e])), eps = [];
    let all = true;
    const add = e => { if (!eps.some(x => x.q === e.q || x.yt === e.yt)) eps.push(e); };
    for (const l of c.l) {
      const L = (await feed('playlist_id', l).catch(e => (warn.push(c.n + ': ' + e.message), []))); if (!L.whole) all = false;
      const own = L.filter(v => v.ch === c.ch[0]), P = own.map(v => c.plain ? null : place(v.t));
      own.forEach((v, i) => {
        let p = P[i], n;
        if (c.plain) { if (NOTEP.test(v.t) || /#shorts/i.test(v.t)) return; n = tidy(seg(v.t).filter(x => !/kitchen nightmares|^full episode$/i.test(x)).join(' · ')) || tidy(v.t); p = { q: i + 1, n }; }
        // one title without its number, between episodes 2 and 4, is episode 3
        else if (!p && P[i - 1] && P[i + 1] && P[i + 1].q - P[i - 1].q === 2 && !NOTEP.test(v.t)) p = { q: P[i - 1].q + 1, n: P[i - 1].n.replace(/\d+$/, x => +x + 1) };
        else if (p && c.ch !== CASE) { // the episode's own name, where the title has one (Dark Case writes teasers that tell too much)
          const w = seg(v.t).filter(x => !place(x) && !/full episode|demand drama|^official /i.test(x) && ![c.n, c.o, 'Mr Bean'].includes(x)).map(x => tidy(x.replace(/\(feat\..*$/i, '')));
          const after = (v.t.match(/Season\s*\d+,\s*Episode\s*\d+\s*-\s*([^|(]+?)\s*(?:-\s*\(|$)/i) || [])[1];
          if (after || (w[0] && !/^(thriller|crime drama|mystery)\b/i.test(w[0]))) p.n += ' · ' + tidy(after || w[0]);
        }
        if (p) add({ ...had.get(v.yt), id: 'y' + v.yt, yt: v.yt, n: p.n, q: p.q, a: v.a, ck: had.get(v.yt)?.ck || 0 });
      });
    }
    if (!all) for (const e of had.values()) add(e); // a list that could not be read to its end only adds to what is known
    if (eps.length) shows.set(id, { id, k: 'series', n: c.n, o: c.o, y: c.y, g: c.g, c: c.ch[1], d: c.d, top: c.h, w: c.plain, eps, a: 0 });
  });
  const ids = new Set(SERIES.map(c => 'h' + c.ch[0].slice(2, 8) + ':' + (c.o || c.n)));
  for (const s of shows.values()) if (s.top && !ids.has(s.id)) shows.delete(s.id);
}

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
const about = d => { const p = d.split(/\n\s*\n/).map(s => s.trim()).find(s => s.length > 80 && !/https?:|subscribe|licen[sc]ed|\n.*\n/i.test(s)); return p ? p.length > 240 ? p.slice(0, 240).replace(/\s+\S*$/, '') + '…' : p : ''; };
const nice = n => { n = tidy(n.replace(/^(.+), (the|an?)$/i, '$2 $1').replace(/^(the|an?) /, m => m[0].toUpperCase() + m.slice(1)).replace(/\((?:HD|4K|full hd)[^)]*\)|\bfull movie\b/ig, '')); return n === n.toUpperCase() && /[A-Z]/.test(n) ? n.toLowerCase().replace(/(^|[\s(-])[a-z]/g, c => c.toUpperCase()) : n; };

let feedsOk = 0, feedsBad = 0;
const films = new Map(), shows = new Map(), warn = [];
for (const it of [...old.items, ...(old.wait || [])]) {
  if (it.he) { it.n = it.o; delete it.o; } // shown by its Hebrew name, kept here by the name its channel gives
  (it.k === 'series' ? shows : films).set(it.id, it);
}

function addFilm(v, c) {
  if (v.ch !== c.id || /trailer|teaser|\bclip\b|behind the scenes|sneak peek|releasing/i.test(v.t)) return;
  const raw = c.film(v.t, v.d); if (!raw) return;
  let n = nice(raw), y = +(raw.match(/\((\d{4})\)/) || v.t.match(/\((19\d\d|20\d\d)\)/) || [])[1] || undefined;
  n = tidy(n.replace(/\s*\((19|20)\d\d\)/, '')); if (n.length < 2 || n.length > 90) return;
  const g = [...new Set([...(c.genre ? [c.genre] : []), ...genres(v.t + ' ' + ((v.d.match(/^(?:Movie )?Genre:\s*(.+)$/mi) || [])[1] || ''))])];
  const was = films.get('y' + v.yt);
  films.set('y' + v.yt, { id: 'y' + v.yt, k: 'film', n, y, g, c: c.name, p: thumb(v.yt), d: about(v.d) || undefined, yt: v.yt, a: v.a, ck: was?.ck || 0, l: was?.l, s: was?.s, sk: was?.sk, has: was?.has, vw: was?.vw, wk: was?.wk, wt: was?.wt, he: was?.he });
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
const kanParts = t => { const s = seg(t.replace(/^.*סדרה[^|]*חדשה\s*(?:\p{Extended_Pictographic}|\uFE0F|[-–:|])+/u, '')); if (s[0]) s[0] = tidy(s[0].replace(/^עונה חדשה[\s:!-]*/, '')); return s.length > 1 && s[0] && /^פרק\s*\d+/.test(s[1]) ? [s[0], s.slice(1).join(' · ')] : null; };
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
      if (c.lists && !(NOW - (listsRead[c.id] || 0) < 6.5 * DAY)) { listsRead[c.id] = NOW; await pool(c.lists, 3, async l => { for (const v of await feed('playlist_id', l).catch(e => (warn.push(e.message), []))) addFilm(v, c); }); }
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

// ---- Wikidata + Internet Archive ----
const SPARQL = `SELECT ?f (SAMPLE(?h) AS ?he) (SAMPLE(?e) AS ?en) (GROUP_CONCAT(DISTINCT ?i0;separator="|") AS ?ia) (MIN(YEAR(?date)) AS ?y) (MAX(?d) AS ?dur) (SAMPLE(?i) AS ?img) (GROUP_CONCAT(DISTINCT ?gl;separator="|") AS ?g) (MAX(?sl) AS ?wiki) WHERE {
 ?f wikibase:sitelinks ?sl; wdt:P724 ?i0; wdt:P31/wdt:P279* wd:Q11424; wdt:P6216 wd:Q19652; wdt:P495 wd:Q30; wdt:P2047 ?d. FILTER(?d>=50)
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
    if (was) was.wk = +x.wiki || 0;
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
      a: was ? was.a : first ? 0 : NOW, ck: NOW, wk: +x.wiki || 0 });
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
// Films from YouTube: is it a known one? The same English name and length (to 4 minutes) in Wikidata, and the channel's own
// text names its year, or one of its actors or its director: many films share a name.
// Gives how many Wikipedia languages know it (wk) and its Hebrew name (he). Asked once in two months.
const SURE = { mI0ZVO2_avI: 1997, viLkNYspn3k: 1993, B_JEoOYbEgQ: 1997 }; // checked by hand: Cube, Leprechaun, Wishmaster
const text = new Map(); // title and description of every video, as this run read them
async function fame() {
  const L = [...films.values()].filter(f => f.yt && f.m && text.has(f.yt) && !(NOW - (f.wt || 0) < 60 * DAY)), q = s => JSON.stringify(s) + '@en';
  let hit = 0;
  for (let i = 0; i < L.length; i += 120) {
    const part = L.slice(i, i + 120), names = [...new Set(part.flatMap(f => [f.n, f.n.replace(/\b(Of|The|A|An|And|In|On|To|For|From|With|At)\b/g, x => x.toLowerCase()).replace(/^./, x => x.toUpperCase())]))];
    const sparql = `SELECT ?f ?l ?d ?s ?h (MIN(?y0) AS ?y) (GROUP_CONCAT(DISTINCT ?c;separator="|") AS ?who) WHERE { VALUES ?l { ${names.map(q).join(' ')} } ?f rdfs:label ?l; wdt:P31 ?t; wdt:P2047 ?d; wikibase:sitelinks ?s. VALUES ?t { wd:Q11424 wd:Q506240 wd:Q202866 wd:Q24862 wd:Q93204 wd:Q229390 wd:Q20650540 } OPTIONAL { ?f rdfs:label ?h FILTER(LANG(?h)="he") } OPTIONAL { ?f wdt:P577 ?p BIND(YEAR(?p) AS ?y0) } OPTIONAL { ?f wdt:P161|wdt:P57 ?a. ?a rdfs:label ?c FILTER(LANG(?c)="en") } } GROUP BY ?f ?l ?d ?s ?h`;
    const r = await get('https://query.wikidata.org/sparql', { method: 'POST', body: new URLSearchParams({ query: sparql }), headers: { Accept: 'application/sparql-results+json' } });
    if (!r.ok) { warn.push('fame: ' + r.status); break; }
    const rows = (await r.json()).results.bindings;
    for (const f of part) {
      const T = text.get(f.yt), t = ' ' + T.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '') + ' ';
      const sure = b => +b.y?.value === SURE[f.yt] || (b.y && new RegExp('\\b' + b.y.value + '\\b').test(T)) || (b.who?.value || '').split('|').some(c => c.includes(' ') && t.includes(c.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')));
      const m = rows.filter(b => sure(b) && flat(b.l.value) === flat(f.n) && Math.abs(b.d.value - f.m) <= 4 && (!f.y || !b.y || Math.abs(b.y.value - f.y) <= 1)).sort((a, b) => b.s.value - a.s.value)[0];
      f.wt = NOW; if (!m) continue;
      f.wk = +m.s.value; hit++; if (!f.y && m.y) f.y = +m.y.value;
      if (m.h) f.he = m.h.value.replace(/ \([^)]*(סרט|film|\d{4})[^)]*\)$/, '');
    }
  }
  console.log('known films:', hit, 'of', L.length);
}
const num = n => /פרק (הבכורה|ראשון)/.test(n) ? 1 : +(n.match(/פרק\s*(\d+)|S\d+\s*E(\d+)|\bEP?\.?\s*(\d+)|Episode (\d+)|Case (\d+)/i) || []).slice(1).find(Boolean) || 0;
async function israel() {
  if (!KEY) { console.log('no YT_KEY: videos blocked in Israel are not filtered'); return; }
  const all = [...films.values()].filter(f => f.yt).map(f => [f, 40]).concat([...shows.values()].flatMap(s => s.eps.map(e => [e, 4]))), bad = new Set(), why = {};
  for (let i = 0; i < all.length; i += 50) {
    const part = all.slice(i, i + 50), j = await api('videos', { part: 'contentDetails,status,snippet,statistics', id: part.map(([e]) => e.yt).join(',') });
    const got = new Map((j.items || []).map(v => [v.id, v]));
    for (const [e, min] of part) {
      const v = got.get(e.yt), c = v?.contentDetails, rr = c?.regionRestriction;
      const no = !v ? 'gone' : rr?.blocked?.includes('IL') || (rr?.allowed && !rr.allowed.includes('IL')) ? 'blocked in Israel' : v.status?.embeddable === false ? 'not embeddable' : c.contentRating?.ytRating ? 'adults only' : mins(c.duration) < min ? 'too short' : '';
      if (no) { bad.add(e.yt); why[no] = (why[no] || 0) + 1; } else { e.ck = NOW; text.set(e.yt, v.snippet.title + '\n' + v.snippet.description); e.vw = +v.statistics?.viewCount || e.vw; language(e, v); if (min === 40) e.m = Math.round(mins(c.duration)); }
    }
  }
  for (const [id, f] of films) if (bad.has(f.yt)) films.delete(id);
  for (const s of shows.values()) {
    // the first episode, or most of them, can't be watched here: the series waits with the incomplete ones
    const first = s.eps.find(e => !e.q && num(e.n) === 1) || s.eps.reduce((a, b) => !a || (a.q && b.q ? b.q < a.q : b.a < a.a) ? b : a, null), n = s.eps.filter(e => bad.has(e.yt)).length;
    s.x = first && (bad.has(first.yt) || n * 2 > s.eps.length) || undefined;
    s.eps = s.eps.filter(e => !bad.has(e.yt));
  }
  console.log('Israel check:', all.length, 'videos, dropped', why);
}

await youtube();
await handmade();
await archive().catch(e => warn.push(e.message));
if (!KEY) await check(); // israel() asks the same and more
await israel(); // if this fails the run fails and the old list stays, so blocked videos don't come back
for (const c of CHANNELS) if (c.max) [...films.values()].filter(f => f.c === c.name).sort((a, b) => (b.vw || 0) - (a.vw || 0)).slice(c.max).forEach(f => films.delete(f.id));
await fame().catch(e => warn.push('fame: ' + e.message));
await subtitles();

const series = [...shows.values()].filter(s => s.eps.length).map(s => {
  s.eps.sort((a, b) => a.q && b.q ? a.q - b.q : (num(a.n) && num(b.n) ? num(a.n) - num(b.n) : 0) || a.a - b.a);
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
// The same film from YouTube and from the archive: only YouTube's is shown, and the archive's waits in case that one disappears
const onYt = new Map(uniq.map(f => [flat(f.n), f.y]));
const old1 = [...films.values()].filter(f => !f.yt), dup = f => { const k = flat(f.o || f.n); return onYt.has(k) && (!onYt.get(k) || !f.y || Math.abs(onYt.get(k) - f.y) <= 1); };
const ia = old1.filter(f => !dup(f)); hidden.push(...old1.filter(dup));
// How well known (h, 0-100), so that the pages can show the best known first: Wikipedia languages for the old films, views for YouTube.
// Something that can't be followed here in Hebrew or English counts for half, and so does a silent film.
// Each further title of the same source loses a little, so that one channel doesn't fill the top.
const views = n => Math.max(0, Math.min(100, (Math.log10((n || 0) + 1) - 3.5) * 22));
const ear = e => e.l === 'he' || (e.s || []).includes('he') ? 1.25 : !e.l || e.l === 'en' || (e.s || []).includes('en') ? 1 : .5;
function known(it) {
  if (it.top) return it.top;
  if (!it.yt && !it.eps) return Math.min(100, (it.wk || 0) * 2) * (it.g.includes('סרט אילם') ? .5 : 1);
  // many views alone are not enough: a film that Wikipedia knows goes before one that is only clicked a lot
  if (it.yt) return (views(it.vw) * (it.wk ? .5 : .65) + Math.min(100, (it.wk || 0) * 4) * .55) * ear(it) * (it.c === 'DW Documentary' ? .6 : 1);
  const E = it.eps; return Math.max(...E.map(e => views(e.vw) * ear(e))) * (it.c === 'DW Documentary' ? .6 : 1);
}
{
  const L = [...uniq, ...shown, ...ia].map(it => [it, known(it)]).sort((a, b) => b[1] - a[1]), n = {};
  for (const [it, h] of L) { if (it.top) { it.h = it.top; continue; } const k = it.c, i = n[k] = (n[k] || 0) + 1; it.h = Math.round(Math.max(0, h - Math.min(i - 1, 40) * (k === 'Internet Archive' ? .5 : 1.2)) * 10) / 10; }
}
for (const f of ia) f.n = f.n.replace(/ \((19|20)\d\d\)$/, '');
for (const f of uniq) if (f.he) { f.o = f.n; f.n = f.he; }
const items = [...uniq, ...shown, ...ia].sort((a, b) => b.a - a.a || (a.id < b.id ? -1 : 1));
warn.forEach(w => console.warn('!', w));
console.log({ youtube: uniq.length, series: shown.length, waiting: hidden.filter(s => s.eps).map(s => s.n), episodes: shown.reduce((n, s) => n + s.eps.length, 0), archive: ia.length });
// YouTube's feeds are sometimes down for hours. Then the list stays as it is and the next run tries again;
// the run fails (and GitHub sends a mail) only when nothing has been read from YouTube for three days.
const down = feedsOk < feedsBad, yt0 = old.yt || old.t || NOW;
if (down) console.log(`::warning::YouTube refused ${feedsBad} of ${feedsOk + feedsBad} feeds, last good read ${new Date(yt0 * 1000).toISOString()}`);
if (uniq.length < 40 || series.length < 5 || ia.length < 80) { console.error('thin data, keeping the old list'); process.exit(1); }
if (!down || JSON.stringify([items, hidden]) !== before) writeFileSync(output, JSON.stringify({ t: NOW, yt: down ? yt0 : NOW, items, wait: hidden, lists: listsRead, q: { d: today, n: used + units } }) + '\n');
if (down && NOW - yt0 > 3 * DAY) process.exit(1);
