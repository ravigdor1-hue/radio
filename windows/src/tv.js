// Sending a channel to a smart TV on the home network. LG (webOS): opens the channel on the TV through LG's own
// "second screen" connection. Every other TV, and LG as a second choice: DLNA. Same behaviour as the Android app.
const dgram = require('dgram'), os = require('os'), net = require('net'), http = require('http'), https = require('https');
const WebSocket = require('ws');
const manifests = require('./lg-manifest.json');

const TARGETS = ['urn:lge-com:service:webos-second-screen:1', 'urn:schemas-upnp-org:service:AVTransport:1', 'urn:schemas-upnp-org:device:MediaRenderer:1'];
const wait = ms => new Promise(r => setTimeout(r, ms));
const tag = (x, n) => { const m = new RegExp(`<(?:\\w+:)?${n}\\b[^>]*>([\\s\\S]*?)</(?:\\w+:)?${n}>`, 'i').exec(x || ''); return m ? m[1].trim() : ''; };
const xml = s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const unxml = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
const home = ip => /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip);

/** Every home-network address of this computer (it may also have virtual adapters, so all are asked). */
function addresses() {
  const out = [];
  for (const l of Object.values(os.networkInterfaces())) for (const a of l) if (a.family === 'IPv4' && !a.internal) out.push(a.address);
  return out;
}

function request(url, { method = 'GET', headers = {}, body, timeout = 4000 } = {}) {
  return new Promise((ok, no) => {
    const r = (url.startsWith('https:') ? https : http).request(url, { method, headers, timeout }, res => {
      let t = ''; res.setEncoding('utf8');
      res.on('data', d => { t += d; if (t.length > 1e6) r.destroy(new Error('too big')); });
      res.on('end', () => ok({ status: res.statusCode, text: t })); res.on('error', no);
    });
    r.on('timeout', () => r.destroy(new Error('timeout'))); r.on('error', no);
    r.end(body);
  });
}

/** Asks "which TVs are here?" on one network adapter and collects the addresses of their description pages. */
function ask(address, locs, ms, port = 1900, group = '239.255.255.250') {
  return new Promise(done => {
    const s = dgram.createSocket({ type: 'udp4', reuseAddr: true });
    const end = () => { try { s.close(); } catch {} done(); };
    s.on('error', end);
    s.on('message', m => { const l = /^location:\s*(\S+)/im.exec(m.toString()); if (l) locs.add(l[1]); });
    s.bind(0, address, async () => {
      try { s.setMulticastInterface(address); s.setMulticastTTL(4); } catch {}
      setTimeout(end, ms);
      for (let i = 0; i < 2; i++) {
        for (const t of TARGETS) { const b = Buffer.from(`M-SEARCH * HTTP/1.1\r\nHOST: 239.255.255.250:1900\r\nMAN: "ssdp:discover"\r\nMX: 2\r\nST: ${t}\r\n\r\n`); try { s.send(b, port, group, () => {}); } catch {} }
        await wait(600);
      }
    });
  });
}

const portOpen = (host, port, ms) => new Promise(ok => {
  const s = net.connect({ host, port }); const end = v => { s.destroy(); ok(v); };
  s.setTimeout(ms, () => end(false)); s.on('connect', () => end(true)); s.on('error', () => end(false));
});

/** When Windows' firewall swallows the TVs' answers: look directly for LG's remote-control port on the home network. */
async function probeLg(own) {
  const found = [];
  await Promise.all(own.filter(home).slice(0, 3).map(async ip => {
    const net3 = ip.split('.').slice(0, 3).join('.');
    const hosts = Array.from({ length: 254 }, (_, i) => `${net3}.${i + 1}`).filter(h => !own.includes(h));
    for (let i = 0; i < hosts.length; i += 64) await Promise.all(hosts.slice(i, i + 64).map(async h => {
      if (!await portOpen(h, 3001, 500) || !await portOpen(h, 3000, 500)) return;
      const hello = await request(`http://${h}:3000/`, { timeout: 1500 }).catch(() => null);  // webOS TVs greet with "Hello world"
      if (hello && /^hello world/i.test(hello.text.trim())) found.push(h);
    }));
  }));
  return found;
}

class Tv {
  /** @param keys store of LG pairing keys {host: key}; @param page builds the address the LG TV opens */
  constructor({ keys, page, ports = [3001, 3000] }) { this.keys = keys; this.page = page; this.ports = ports; this.devs = new Map(); }

  async describe(loc) {
    const { text } = await request(loc, { timeout: 4000 });
    const u = new URL(loc), who = ['manufacturer', 'modelDescription', 'modelName'].map(t => tag(text, t)).join(' ').toLowerCase();
    const d = { name: unxml(tag(text, 'friendlyName')) || u.hostname, host: u.hostname, control: null, lg: false };
    for (const m of text.matchAll(/<service>([\s\S]*?)<\/service>/gi)) if (m[1].includes('AVTransport')) { d.control = new URL(tag(m[1], 'controlURL'), tag(text, 'URLBase') || loc).toString(); break; }
    d.lg = /webos-second-screen/.test(text) || /lg electronics|webos/.test(who);
    return d.control || d.lg ? d : null;
  }

  async scan({ ms = 4000, addrs = addresses(), probe = true, port, group } = {}) {
    const locs = new Set();
    await Promise.all(addrs.map(a => ask(a, locs, ms, port, group)));
    const by = new Map();
    for (const d of await Promise.all([...locs].map(l => this.describe(l).catch(() => null)))) {
      if (!d) continue;
      const o = by.get(d.host);  // the same TV answers more than once: one row with both ways
      if (o) { o.control = o.control || d.control; o.lg = o.lg || d.lg; } else by.set(d.host, d);
    }
    if (probe && ![...by.values()].some(d => d.lg)) for (const h of await probeLg(addrs)) {
      const o = by.get(h); if (o) o.lg = true; else by.set(h, { name: `LG (${h})`, host: h, control: null, lg: true });
    }
    this.devs = by;
    return { type: 'devices', list: [...by].map(([id, d]) => ({ id, name: d.name, lg: d.lg })) };
  }

  async play(id, url, title, say) {
    const d = this.devs.get(id);
    let err = d ? null : 'הטלוויזיה לא נמצאה. חפשו שוב.';
    if (d && d.lg) { try { await this.lgOpen(d.host, this.page(url, title || ''), t => say({ type: 'status', text: t })); d.via = 'lg'; return { type: 'played', ok: true, name: d.name }; } catch (e) { err = e.message; } }
    if (d && d.control) { try { await this.dlna(d.control, url, title); d.via = 'dlna'; return { type: 'played', ok: true, name: d.name }; } catch (e) { err = err || e.message; } }
    return { type: 'played', ok: false, name: d ? d.name : '', error: err };
  }

  async stop(id) {
    const d = this.devs.get(id);
    if (d) try { if (d.via === 'lg') await this.lgClose(d.host); else if (d.control) await soap(d.control, 'Stop'); } catch {}
    return { type: 'stopped' };
  }

  async dlna(control, url, title) {
    const types = /\.m3u8/i.test(url) ? ['application/vnd.apple.mpegurl', 'application/x-mpegURL', 'video/mp4'] : ['video/mp4', 'audio/mpeg'];
    await soap(control, 'Stop').catch(() => {});
    let err;
    for (const t of types) try {
      const meta = `<DIDL-Lite xmlns="urn:schemas-upnp-org:metadata-1-0/DIDL-Lite/" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:upnp="urn:schemas-upnp-org:metadata-1-0/upnp/"><item id="0" parentID="-1" restricted="1"><dc:title>${xml(title)}</dc:title><upnp:class>object.item.videoItem</upnp:class><res protocolInfo="http-get:*:${t}:DLNA.ORG_OP=00;DLNA.ORG_CI=0;DLNA.ORG_FLAGS=01700000000000000000000000000000">${xml(url)}</res></item></DIDL-Lite>`;
      await soap(control, 'SetAVTransportURI', `<CurrentURI>${xml(url)}</CurrentURI><CurrentURIMetaData>${xml(meta)}</CurrentURIMetaData>`);
      await soap(control, 'Play', '<Speed>1</Speed>');
      return;
    } catch (e) { err = e; }
    throw err;
  }

  /** Runs fn(call) on a paired connection. The first time, the TV asks its owner to allow this computer. */
  async lg(host, say, fn) {
    let err;
    for (const port of this.ports) {
      let c;
      try {
        c = await connect(`${port === this.ports[0] ? 'wss' : 'ws'}://${host}:${port}/`);
        await this.pair(c, host, say);
        return await fn((uri, payload) => c.call(uri, payload));
      } catch (e) { err = e; if (e.final) break; } finally { if (c) c.close(); }
    }
    throw err || new Error('אין חיבור לטלוויזיה');
  }

  async pair(c, host, say) {
    const key = this.keys.get()[host];
    for (const kind of ['signed', 'unsigned']) {
      c.send({ type: 'register', id: 'register_0', payload: { ...manifests[kind], ...(key ? { 'client-key': key } : {}) } });
      for (;;) {
        const m = await c.next(x => x.id === 'register_0', 70000).catch(() => { throw final('לא התקבל אישור מהטלוויזיה'); });
        const p = m.payload || {};
        if (m.type === 'registered') { if (p['client-key']) this.keys.set({ ...this.keys.get(), [host]: p['client-key'] }); return; }
        if (m.type === 'error') { if (/denied|cancel/i.test(m.error || '')) throw final('הבקשה נדחתה בטלוויזיה'); break; }
        if (p.pairingType === 'PROMPT') say('בטלוויזיה הופיעה בקשה לאשר את המחשב. לחצו "אישור" (Accept) בשלט. זה נדרש רק בפעם הראשונה.');
      }
    }
    throw final('הטלוויזיה סירבה לחיבור');
  }

  lgOpen(host, target, say) { return this.lg(host, say, call => call('ssap://system.launcher/open', { target })); }
  lgClose(host) { return this.lg(host, () => {}, call => call('ssap://system.launcher/close', { id: 'com.webos.app.browser' })); }
}

const final = t => Object.assign(new Error(t), { final: true });

async function soap(control, action, args = '') {
  const body = `<?xml version="1.0" encoding="utf-8"?><s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" s:encodingStyle="http://schemas.xmlsoap.org/soap/encoding/"><s:Body><u:${action} xmlns:u="urn:schemas-upnp-org:service:AVTransport:1"><InstanceID>0</InstanceID>${args}</u:${action}></s:Body></s:Envelope>`;
  const r = await request(control, { method: 'POST', body, timeout: 8000, headers: { 'Content-Type': 'text/xml; charset="utf-8"', 'Content-Length': Buffer.byteLength(body), SOAPAction: `"urn:schemas-upnp-org:service:AVTransport:1#${action}"` } });
  if (r.status !== 200) throw new Error(`${action} ${r.status}${tag(r.text, 'errorCode') ? ` (${tag(r.text, 'errorCode')})` : ''}`);
}

function connect(url) {
  return new Promise((ok, no) => {
    // the TV signs its own certificate, so it can't be checked; it is a device on the home network
    const ws = new WebSocket(url, { rejectUnauthorized: false, handshakeTimeout: 4000 });
    const inbox = [], waiting = []; let n = 0, gone = null;
    const pump = () => { for (let i = waiting.length - 1; i >= 0; i--) { const w = waiting[i], k = inbox.findIndex(w.test); if (k >= 0) { waiting.splice(i, 1); clearTimeout(w.t); w.ok(inbox.splice(k, 1)[0]); } else if (gone) { waiting.splice(i, 1); clearTimeout(w.t); w.no(gone); } } };
    ws.on('message', d => { try { inbox.push(JSON.parse(d.toString())); pump(); } catch {} });
    ws.on('error', e => { gone = e; no(e); pump(); });
    ws.on('close', () => { gone = gone || new Error('הטלוויזיה ניתקה את החיבור'); pump(); });
    const c = {
      send: o => ws.send(JSON.stringify(o)),
      next: (test, ms) => new Promise((ok2, no2) => { const w = { test, ok: ok2, no: no2 }; w.t = setTimeout(() => { waiting.splice(waiting.indexOf(w), 1); no2(new Error('הטלוויזיה לא ענתה')); }, ms); waiting.push(w); pump(); }),
      async call(uri, payload) { const id = 'req_' + ++n; c.send({ id, type: 'request', uri, payload }); const m = await c.next(x => x.id === id, 10000); if (m.type === 'error') throw new Error(m.error || 'הטלוויזיה לא פתחה את הערוץ'); return m.payload; },
      close: () => ws.terminate(),
    };
    ws.on('open', () => ok(c));
  });
}

module.exports = Tv;
