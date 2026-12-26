// Runs the worker in Miniflare with a real local D1 database and a stand-in for Meta's server.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { Miniflare, Response } from 'miniflare';

const src = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8');
const sent = [];
let metaFails = false;
const ORIGIN = 'https://ravigdor1-hue.github.io';
const PW = 'סיסמה-ארוכה-123';
const mf = new Miniflare({
  modules: [{ type: 'ESModule', path: 'worker.js', contents: src('worker.js') }, { type: 'ESModule', path: 'page.js', contents: src('page.js') }],
  compatibilityDate: '2026-07-01',
  d1Databases: ['DB'],
  bindings: { ALLOWED_ORIGIN: ORIGIN, WA_TEMPLATE: 'new_user', WA_LANG: 'he', GRAPH_VERSION: 'v26.0', WA_TOKEN: 't', WA_PHONE_ID: '1', WA_TO: '+972 50-0000000', STATS_PASSWORD: PW },
  outboundService: async (req) => {
    sent.push({ url: req.url, body: await req.json() });
    return metaFails ? Response.json({ error: { code: 190, message: 'expired' } }, { status: 401 }) : Response.json({ messages: [{ id: 'x' }] });
  },
});
const post = (body, headers = {}) => mf.dispatchFetch('http://x/ping', { method: 'POST', body: JSON.stringify(body), headers: { origin: ORIGIN, 'cf-ipcountry': 'IL', ...headers } });
const auth = (p) => ({ authorization: `Bearer ${Buffer.from(p).toString('base64')}` });
const stats = async () => (await mf.dispatchFetch('http://x/api/stats', { headers: auth(PW) })).json();
const settle = () => new Promise((r) => setTimeout(r, 200));
try {
  const id = randomUUID();
  assert.equal((await post({ id, platform: 'android' })).status, 200);
  await settle();
  assert.equal(sent.length, 1);
  assert.equal(sent[0].url, 'https://graph.facebook.com/v26.0/1/messages');
  assert.equal(sent[0].body.to, '972500000000');
  assert.deepEqual(sent[0].body.template.components[0].parameters.map((p) => p.text), ['אנדרואיד', 'ישראל', '1']);

  await post({ id, platform: 'android' });                                  // same user again
  await post({ id: randomUUID(), platform: 'windows', existing: true });    // used the app before counting
  await settle();
  assert.equal(sent.length, 1);
  let s = await stats();
  assert.equal(s.total, 2);
  assert.deepEqual(s.today, { fresh: 1, active: 2 });
  assert.equal(s.lastSend.state, 'ok');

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

  metaFails = true;
  await post({ id: randomUUID(), platform: 'iphone' });
  await settle();
  assert.match((await stats()).lastSend.state, /190/);
  metaFails = false;
  assert.equal((await (await mf.dispatchFetch('http://x/api/test', { method: 'POST', headers: auth(PW) })).json()).state, 'ok');

  const before = sent.length;                                               // flood: capped at 30 messages a day
  for (let i = 0; i < 40; i++) await post({ id: randomUUID(), platform: 'web' });
  await settle();
  assert.equal(sent.length - before, 28);
  assert.equal((await stats()).total, 43);
  console.log('ok');
} finally { await mf.dispose(); }
