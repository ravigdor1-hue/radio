// Runs the worker in Miniflare with a real local D1 database and a stand-in for Telegram's server.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { Miniflare, Response } from 'miniflare';

const src = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8');
const sent = [], updates = [];
let tgFails = false;
const ORIGIN = 'https://ravigdor1-hue.github.io';
const PW = 'סיסמה-ארוכה-123';
const mf = new Miniflare({
  modules: [{ type: 'ESModule', path: 'worker.js', contents: src('worker.js') }, { type: 'ESModule', path: 'page.js', contents: src('page.js') }],
  compatibilityDate: '2026-07-01',
  d1Databases: ['DB'],
  bindings: { ALLOWED_ORIGIN: ORIGIN, TG_TOKEN: 't:1', STATS_PASSWORD: PW },
  outboundService: async (req) => {
    const method = new URL(req.url).pathname.replace('/bott:1/', ''), body = await req.json();
    if (method === 'getMe') return Response.json({ ok: true, result: { username: 'mc_bot' } });
    if (method === 'getUpdates') return Response.json({ ok: true, result: updates });
    sent.push(body);
    return tgFails ? Response.json({ ok: false, error_code: 403, description: 'bot was blocked' }, { status: 403 }) : Response.json({ ok: true, result: {} });
  },
});
const post = (body, headers = {}) => mf.dispatchFetch('http://x/ping', { method: 'POST', body: JSON.stringify(body), headers: { origin: ORIGIN, 'cf-ipcountry': 'IL', ...headers } });
const auth = (p) => ({ authorization: `Bearer ${Buffer.from(p).toString('base64')}` });
const stats = async () => (await mf.dispatchFetch('http://x/api/stats', { headers: auth(PW) })).json();
const settle = () => new Promise((r) => setTimeout(r, 200));
const connect = async () => (await mf.dispatchFetch('http://x/api/connect', { method: 'POST', headers: auth(PW) })).json();
const msg = (text, id) => ({ message: { text, chat: { id, type: 'private' } } });
try {
  const link = (await connect()).link;
  assert.match(link, /^https:\/\/t\.me\/mc_bot\?start=[0-9a-f]{32}$/);
  updates.push(msg('/start', 666), msg('/start 123', 666));                 // a stranger cannot connect
  assert.equal((await connect()).link, link);
  updates.push(msg(`/start ${link.split('=')[1]}`, 777));
  assert.deepEqual(await connect(), { connected: true, state: 'ok' });
  assert.equal(sent.pop().chat_id, '777');
  assert.equal((await mf.dispatchFetch('http://x/api/connect', { method: 'POST' })).status, 401);

  const id = randomUUID();
  assert.equal((await post({ id, platform: 'android' })).status, 200);
  await settle();
  assert.equal(sent.length, 1);
  assert.equal(sent[0].chat_id, '777');
  assert.match(sent[0].text, /אנדרואיד\nמדינה: ישראל\nסך הכול עד עכשיו: 1$/);

  await post({ id, platform: 'android' });                                  // same user again
  await post({ id: randomUUID(), platform: 'windows', existing: true });    // used the app before counting
  await settle();
  assert.equal(sent.length, 1);
  let s = await stats();
  assert.equal(s.total, 2);
  assert.deepEqual(s.today, { fresh: 1, active: 2 });
  assert.equal(s.lastSend.state, 'ok');
  assert.equal(s.connected, true);

  const db = await mf.getD1Database('DB');                                  // comes back the next day
  await db.prepare("UPDATE users SET last_day = '2020-01-01' WHERE id = ?").bind(id).run();
  await post({ id, platform: 'android' });
  await post({ id, platform: 'android' });
  s = await stats();
  assert.equal(s.today.active, 3);
  assert.equal(sent.length, 1);

  assert.equal((await post({ id: randomUUID(), platform: 'web' }, { origin: 'https://evil.example' })).status, 403);
  assert.equal((await post({ id: 'x', platform: 'web' })).status, 400);
  assert.equal((await post({ id: randomUUID(), platform: 'toString' })).status, 400);
  assert.equal((await mf.dispatchFetch('http://x/api/stats')).status, 401);
  assert.equal((await mf.dispatchFetch('http://x/api/stats', { headers: auth('wrong') })).status, 401);

  tgFails = true;
  await post({ id: randomUUID(), platform: 'iphone' });
  await settle();
  assert.match((await stats()).lastSend.state, /403/);
  tgFails = false;
  assert.equal((await (await mf.dispatchFetch('http://x/api/test', { method: 'POST', headers: auth(PW) })).json()).state, 'ok');

  const before = sent.length;                                               // flood: capped at 30 messages a day
  for (let i = 0; i < 40; i++) await post({ id: randomUUID(), platform: 'web' });
  await settle();
  assert.equal(sent.length - before, 28);
  assert.equal((await stats()).total, 43);
  console.log('ok');
} finally { await mf.dispose(); }
