// Anonymous usage counter for the media center app, with a Telegram message about each new user.
// Stored per install: a random id, device type, country, first and last day. IP addresses are never stored.
// The repository is public: every key is a Cloudflare secret, never in this file.
import { PAGE } from './page.js';

const PLATFORMS = { android: 'אנדרואיד', windows: 'ווינדוס', iphone: 'אייפון', web: 'דפדפן' };
const ALERTS_PER_DAY = 30;   // more than this in one day is counted, but not sent
const NEW_PER_DAY = 5000;    // protects the free database from someone flooding the address
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

const SCHEMA = [
  'CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, platform TEXT NOT NULL, country TEXT NOT NULL, existing INTEGER NOT NULL, first_day TEXT NOT NULL, last_day TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS days (day TEXT PRIMARY KEY, fresh INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 0, alerts INTEGER NOT NULL DEFAULT 0)',
  'CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL)',
];
let ready;
const init = (db) => (ready ??= db.batch(SCHEMA.map((s) => db.prepare(s))).catch((e) => { ready = undefined; throw e; }));

const dayOf = (ms) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(ms);
function countryName(cc) {
  if (!/^[A-Z]{2}$/.test(cc) || cc === 'XX') return 'לא ידועה';
  try { return new Intl.DisplayNames(['he'], { type: 'region' }).of(cc); } catch { return cc; }
}
const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers } });

const getMeta = async (db, k) => (await db.prepare('SELECT v FROM meta WHERE k = ?1').bind(k).first())?.v;
const setMeta = (db, k, v) => db.prepare('INSERT INTO meta (k, v) VALUES (?1, ?2) ON CONFLICT (k) DO UPDATE SET v = ?2').bind(k, v).run();

async function telegram(env, method, params = {}) {
  if (!env.TG_TOKEN) throw new Error('חסר הטוקן של הבוט בהגדרות');
  let r;
  // the address holds the token, so a network error is never passed on as is
  try {
    r = await fetch(`https://api.telegram.org/bot${env.TG_TOKEN.trim()}/${method}`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(params),
    });
  } catch { throw new Error('אין חיבור לטלגרם'); }
  const d = await r.json().catch(() => ({}));
  if (!d.ok) throw new Error(`Telegram ${d.error_code || r.status}: ${d.description || 'שגיאה'}`.slice(0, 300));
  return d.result;
}

async function notify(env, text) {
  let state = 'ok';
  try {
    const chat = await getMeta(env.DB, 'chat');
    if (!chat) throw new Error('הטלגרם עוד לא חובר');
    await telegram(env, 'sendMessage', { chat_id: chat, text });
  } catch (e) { state = e.message; }
  await setMeta(env.DB, 'last_send', JSON.stringify({ at: Date.now(), state }));
  return state;
}

// Connecting: the private page shows a link with a one-time code, so only the owner's chat can become the target.
async function connect(env) {
  const db = env.DB;
  try {
    const code = await getMeta(db, 'code');
    if (code) {
      const updates = await telegram(env, 'getUpdates', { offset: -100, limit: 100 });
      const hit = updates.find((u) => u.message?.chat?.type === 'private' && u.message.text === `/start ${code}`);
      if (hit) {
        await setMeta(db, 'chat', String(hit.message.chat.id));
        await db.prepare("DELETE FROM meta WHERE k = 'code'").run();
        return { connected: true, state: await notify(env, '✅ מחובר. מעכשיו תגיע לכאן הודעה על כל משתמש חדש במרכז המדיה.') };
      }
    }
    const next = code || crypto.randomUUID().replaceAll('-', '');
    if (!code) await setMeta(db, 'code', next);
    const me = await telegram(env, 'getMe');
    return { connected: false, link: `https://t.me/${me.username}?start=${next}` };
  } catch (e) { return { connected: false, error: e.message }; }
}

async function ping(req, env, ctx) {
  const cors = { 'access-control-allow-origin': env.ALLOWED_ORIGIN, vary: 'origin' };
  if (req.headers.get('origin') !== env.ALLOWED_ORIGIN) return json({ error: 'origin' }, 403);
  const text = await req.text();
  let b;
  try { b = JSON.parse(text.slice(0, 500)); } catch { return json({ error: 'json' }, 400, cors); }
  if (!b || !ID.test(b.id) || !Object.hasOwn(PLATFORMS, b.platform)) return json({ error: 'fields' }, 400, cors);

  const db = env.DB, day = dayOf(Date.now()), cc = req.headers.get('cf-ipcountry') || 'XX';
  const seen = await db.prepare('UPDATE users SET last_day = ?2 WHERE id = ?1 AND last_day <> ?2').bind(b.id, day).run();
  if (seen.meta.changes) {
    await db.prepare('INSERT INTO days (day, active) VALUES (?1, 1) ON CONFLICT (day) DO UPDATE SET active = active + 1').bind(day).run();
    return json({ ok: true }, 200, cors);
  }
  const row = await db.prepare('SELECT 1 FROM users WHERE id = ?1').bind(b.id).first();
  if (row) return json({ ok: true }, 200, cors);

  const added = await db.prepare(
    `INSERT INTO users (id, platform, country, existing, first_day, last_day)
     SELECT ?1, ?2, ?3, ?4, ?5, ?5 WHERE (SELECT count(*) FROM users WHERE first_day = ?5) < ?6
     ON CONFLICT (id) DO NOTHING`).bind(b.id, b.platform, cc, b.existing ? 1 : 0, day, NEW_PER_DAY).run();
  if (!added.meta.changes) return json({ ok: true }, 200, cors);

  // someone who already used the app before counting began is not a new user
  const d = await db.prepare(
    `INSERT INTO days (day, fresh, active, alerts) VALUES (?1, ?2, 1, ?2)
     ON CONFLICT (day) DO UPDATE SET fresh = fresh + ?2, active = active + 1, alerts = alerts + ?2 RETURNING alerts`)
    .bind(day, b.existing ? 0 : 1).first();
  if (!b.existing && d.alerts <= ALERTS_PER_DAY) {
    const { n } = await db.prepare('SELECT count(*) AS n FROM users').first();
    ctx.waitUntil(notify(env, `🎉 משתמש חדש במרכז המדיה\nמכשיר: ${PLATFORMS[b.platform]}\nמדינה: ${countryName(cc)}\nסך הכול עד עכשיו: ${n}`));
  }
  return json({ ok: true }, 200, cors);
}

async function allowed(req, env) {
  if (!env.STATS_PASSWORD || env.STATS_PASSWORD.length < 12) return false;
  const h = (s) => crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  const [a, b] = await Promise.all([h(req.headers.get('authorization') || ''), h(`Bearer ${btoa(unescape(encodeURIComponent(env.STATS_PASSWORD)))}`)]);
  return crypto.subtle.timingSafeEqual(a, b);
}

async function stats(env) {
  const db = env.DB, now = Date.now(), today = dayOf(now), from = dayOf(now - 29 * 864e5);
  const [total, day, days, platforms, countries, last, chat] = (await db.batch([
    db.prepare('SELECT count(*) AS n FROM users'),
    db.prepare('SELECT fresh, active FROM days WHERE day = ?1').bind(today),
    db.prepare('SELECT day, fresh, active FROM days WHERE day >= ?1 ORDER BY day DESC').bind(from),
    db.prepare('SELECT platform AS k, count(*) AS n FROM users GROUP BY platform ORDER BY n DESC'),
    db.prepare('SELECT country AS k, count(*) AS n FROM users GROUP BY country ORDER BY n DESC LIMIT 50'),
    db.prepare("SELECT v FROM meta WHERE k = 'last_send'"),
    db.prepare("SELECT 1 FROM meta WHERE k = 'chat'"),
  ])).map((r) => r.results);
  return json({
    total: total[0].n, today: day[0] || { fresh: 0, active: 0 }, days,
    platforms: platforms.map((p) => ({ name: PLATFORMS[p.k], n: p.n })),
    countries: countries.map((c) => ({ name: countryName(c.k), n: c.n })),
    connected: chat.length > 0,
    lastSend: last[0] ? JSON.parse(last[0].v) : null,
  });
}

export default {
  async fetch(req, env, ctx) {
    const { pathname } = new URL(req.url);
    if (pathname === '/' && req.method === 'GET') {
      return new Response(PAGE, { headers: {
        'content-type': 'text/html; charset=utf-8', 'x-robots-tag': 'noindex', 'x-frame-options': 'DENY', 'referrer-policy': 'no-referrer',
      } });
    }
    if (pathname === '/ping' && req.method === 'POST') { await init(env.DB); return ping(req, env, ctx); }
    if (['/api/stats', '/api/test', '/api/connect'].includes(pathname)) {
      if (!(await allowed(req, env))) return json({ error: 'password' }, 401);
      await init(env.DB);
      if (pathname === '/api/stats') return stats(env);
      if (req.method === 'POST') return json(pathname === '/api/connect' ? await connect(env) : { state: await notify(env, 'הודעת בדיקה ממרכז המדיה ✅') });
    }
    return json({ error: 'not found' }, 404);
  },
};
