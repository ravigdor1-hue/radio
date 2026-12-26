// A pretend LG TV and a pretend DLNA TV on this computer.
const test = require('node:test'), assert = require('node:assert'), http = require('http'), dgram = require('dgram'), { WebSocketServer } = require('ws');
const Tv = require('../src/tv');
const mem = () => { let v = {}; return { get: () => v, set: x => { v = x; } }; };
const listen = s => new Promise(ok => s.listen(0, '127.0.0.1', () => ok(s.address().port)));

test('LG: found, asks for approval once, opens the channel, closes it', async t => {
  const seen = [], web = http.createServer((q, r) => r.end('<root><device><friendlyName>סלון &amp; LG</friendlyName><manufacturer>LG Electronics</manufacturer><serviceList><service><serviceType>urn:lge-com:service:webos-second-screen:1</serviceType></service></serviceList></device></root>'));
  const port = await listen(web), udp = dgram.createSocket('udp4');
  await new Promise(ok => udp.bind(0, '127.0.0.1', ok));
  udp.on('message', (m, from) => udp.send(`HTTP/1.1 200 OK\r\nLOCATION: http://127.0.0.1:${port}/d.xml\r\n\r\n`, from.port, from.address));
  const lgWeb = http.createServer(), wss = new WebSocketServer({ server: lgWeb }), lg = await listen(lgWeb);
  wss.on('connection', c => c.on('message', d => {
    const m = JSON.parse(d); seen.push(m);
    if (m.type === 'register') {
      if (m.payload['client-key'] === 'K1') return c.send(JSON.stringify({ type: 'registered', id: m.id, payload: { 'client-key': 'K1' } }));
      c.send(JSON.stringify({ type: 'response', id: m.id, payload: { pairingType: 'PROMPT' } }));
      setTimeout(() => c.send(JSON.stringify({ type: 'registered', id: m.id, payload: { 'client-key': 'K1' } })), 50);
    } else c.send(JSON.stringify({ type: 'response', id: m.id, payload: { returnValue: true } }));
  }));
  t.after(() => { web.close(); udp.close(); wss.close(); lgWeb.close(); lgWeb.closeAllConnections(); });
  const tv = new Tv({ keys: mem(), page: (u, n) => 'https://x/?play=' + encodeURIComponent(u) + '&name=' + encodeURIComponent(n), ports: [1, lg] });
  const r = await tv.scan({ ms: 900, addrs: ['127.0.0.1'], probe: false, port: udp.address().port, group: '127.0.0.1' });
  assert.deepEqual(r.list, [{ id: '127.0.0.1', name: 'סלון & LG', lg: true }]);
  const said = []; assert.deepEqual(await tv.play('127.0.0.1', 'https://s/a.m3u8', 'כאן 11', s => said.push(s)), { type: 'played', ok: true, name: 'סלון & LG' });
  assert.equal(said.length, 1); assert.equal(seen.at(-1).payload.target, 'https://x/?play=https%3A%2F%2Fs%2Fa.m3u8&name=' + encodeURIComponent('כאן 11'));
  await tv.play('127.0.0.1', 'https://s/b.m3u8', 'x', s => said.push(s)); assert.equal(said.length, 1, 'approval asked only once');
  await tv.stop('127.0.0.1'); assert.equal(seen.at(-1).uri, 'ssap://system.launcher/close');
});

test('DLNA: tries the next format when the TV refuses the first', async t => {
  const calls = [], s = http.createServer((q, r) => { let b = ''; q.on('data', d => b += d).on('end', () => { calls.push(q.headers.soapaction); if (/SetAV/.test(b) && /vnd\.apple/.test(b)) { r.statusCode = 500; return r.end('<errorCode>714</errorCode>'); } r.end(''); }); });
  const p = await listen(s); t.after(() => { s.close(); s.closeAllConnections(); });
  const tv = new Tv({ keys: mem(), page: u => u }); tv.devs.set('d', { name: 'S', host: 'd', control: `http://127.0.0.1:${p}/c`, lg: false });
  assert.equal((await tv.play('d', 'https://s/a.m3u8?x=1&y=2', '<b>', () => {})).ok, true);
  assert.equal(calls.filter(c => /SetAV/.test(c)).length, 2); assert.match(calls.at(-1), /#Play/);
  assert.equal((await tv.play('nope', 'u', '', () => {})).ok, false);
});
