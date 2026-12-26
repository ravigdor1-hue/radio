// TV recording: downloads the channel's live stream piece by piece into the Videos folder, now or at a set time.
// Goes on with the window closed (the app stays next to the clock), and picks up again if the app was restarted midway.
// When it ends, ffmpeg re-wraps the pieces into an ordinary .mp4, without touching picture or sound quality.
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { spawn } = require('child_process');
const hls = require('./hls'), makeStore = require('./store');

const MIN = 60000, LEAD = 30000;  // scheduled recordings start half a minute early
const KEEP_FREE = 500 * 1048576;
const wait = ms => new Promise(r => setTimeout(r, ms));

class Recorder {
  /** @param o {file, dir, fetch, ffmpeg, onChange, onDone} */
  constructor(o) {
    Object.assign(this, { onChange() {}, onDone() {} }, o);
    this.store = makeStore(o.file, []);
    this.running = new Map();
  }

  list() { return this.store.get(); }
  job(id) { return this.list().find(j => j.id === id); }
  save() { this.store.set(this.list()); this.onChange(); }

  add(url, name, start, minutes) {
    if (!/^https?:\/\//i.test(url)) return '';
    const now = Date.now(), s = start > 0 ? start : now;
    const j = { id: 'r' + now + Math.random().toString(36).slice(2, 5), url, name: String(name || 'TV'), start: s, end: s + Math.max(1, Math.min(+minutes || 60, 360)) * MIN, status: 'scheduled' };
    this.list().push(j);
    this.save(); this.tick();
    return j.id;
  }

  cancel(id) {
    const r = this.running.get(id), j = this.job(id);
    if (r) r.stop = true;
    else if (j && j.status === 'scheduled') this.forget(id);
  }

  /** Removes the row only; the video file stays. */
  forget(id) { if (this.running.has(id)) return; this.store.set(this.list().filter(j => j.id !== id)); this.onChange(); }

  active() { return this.running.size > 0; }
  upcoming(now = Date.now()) { return this.list().filter(j => j.status === 'scheduled' && j.end > now).map(j => j.start - LEAD); }

  /** Called every second, and on start-up. */
  tick(now = Date.now()) {
    for (const j of [...this.list()]) {
      if (this.running.has(j.id)) continue;
      if (j.status === 'recording') this.begin(j);  // the app was closed or the computer restarted in the middle
      else if (j.status === 'scheduled' && now >= j.start - LEAD) {
        if (now >= j.end) { j.status = 'failed'; j.error = 'המחשב היה כבוי בזמן ההקלטה'; this.save(); } else this.begin(j);
      }
    }
  }

  stopAll() { for (const r of this.running.values()) r.stop = true; return Promise.allSettled([...this.running.values()].map(r => r.promise)); }

  begin(j) {
    const r = { stop: false, promise: null };
    this.running.set(j.id, r);
    r.promise = this.record(j, r)
      .catch(e => { j.error = e.message; })
      .then(() => this.finish(j))
      .catch(e => { j.status = 'failed'; j.error = e.message; })
      .then(() => { this.running.delete(j.id); this.save(); this.onDone(j); });
  }

  base(j) {
    if (j.base) return j.base;
    const p = n => String(n).padStart(2, '0'), d = new Date(j.start);
    const name = j.name.replace(/[\\/:*?"<>|\x00-\x1f]/g, ' ').replace(/\s+/g, ' ').replace(/[. ]+$/, '').trim().slice(0, 80) || 'TV';
    const b = `${name} ${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}-${p(d.getMinutes())}`;
    const used = x => fs.existsSync(path.join(this.dir, x + '.mp4')) || fs.existsSync(path.join(this.dir, x + '.ts')) || this.list().some(k => k !== j && k.base === x);
    let n = b; for (let i = 2; used(n); i++) n = `${b} (${i})`;
    return j.base = n;
  }
  raw(j, track) { return path.join(this.dir, `${j.base}.${track}.part`); }

  async get(url, range) {
    const h = range ? { Range: `bytes=${range[0]}-${range[1]}` } : {};
    const r = await this.fetch(url, { headers: h, signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return { url: r.url || url, body: Buffer.from(await r.arrayBuffer()) };
  }

  /** The channel's address → the playlists to follow. */
  async open(j) {
    const m = await this.get(j.url), text = m.body.toString('utf8');
    if (!text.includes('#EXTM3U')) throw new Error('השידור לא נתמך להקלטה');
    return hls.isMaster(text) ? hls.best(m.url, text) : { video: j.url, audio: null };
  }

  async record(j, r) {
    if (j.end <= Date.now()) return;  // only needs finishing
    j.status = 'recording'; delete j.error;
    fs.mkdirSync(this.dir, { recursive: true });
    this.base(j); this.save();
    let src = null;
    const over = () => r.stop || Date.now() >= j.end;
    for (let n = 0; !src && !over(); n++) {
      try { src = await this.open(j); } catch (e) { if (n >= 40 || /לא נתמך/.test(e.message)) throw e; await this.pause(3000, over); }
    }
    if (!src) return;
    const tracks = src.audio ? ['video', 'audio'] : ['video'];
    j.tracks = tracks; j.bytes = j.bytes || 0;
    const ctx = { src, over, again: null };
    let saved = Date.now();
    const got = n => { j.bytes += n; if (Date.now() - saved > 15000) { saved = Date.now(); this.save(); } };
    const res = await Promise.allSettled(tracks.map(t => this.follow(j, t, ctx, got).catch(e => { r.stop = true; throw e; })));
    const bad = res.find(x => x.status === 'rejected');
    if (bad) throw bad.reason;
  }

  async pause(ms, over) { for (const end = Date.now() + ms; Date.now() < end && !over();) await wait(Math.min(250, ms)); }

  /** Follows one playlist (picture, or separate sound) and appends every new piece to its file. */
  async follow(j, track, ctx, got) {
    const out = await fs.promises.open(this.raw(j, track), 'a');
    const keys = new Map();
    let done = -1, map = '', fails = 0, any = false, first = true;
    try {
      while (!ctx.over()) {
        let pl;
        try {
          const m = await this.get(ctx.src[track]);
          const text = m.body.toString('utf8');
          if (!text.includes('#EXTM3U')) throw new Error('השידור לא נתמך להקלטה');
          pl = hls.media(m.url, text); fails = 0;
        } catch (e) {
          // nothing recorded yet: give up after about two minutes. Otherwise keep trying until the recording's end.
          if (++fails > 40 && !any) throw new Error('החיבור לשידור נפל');
          if (fails % 4 === 0) try { const s = await this.open(j); if (!!s.audio === !!ctx.src.audio) ctx.src = s; } catch {}
          await this.pause(3000, ctx.over); continue;
        }
        if (pl.drm) throw new Error('הערוץ מוצפן ואי אפשר להקליט אותו');
        const last = pl.segs.length ? pl.segs[pl.segs.length - 1].seq : -1;
        if (first && !pl.ended && pl.segs.length > 3) done = pl.segs[pl.segs.length - 4].seq;  // begin near the live edge
        if (last < done - 5) done = pl.segs.length ? pl.segs[0].seq - 1 : -1;  // the channel restarted its numbering
        first = false;
        for (const s of pl.segs) {
          if (ctx.over()) break;
          if (s.seq <= done) continue;
          let b;
          try {
            if (s.map) {
              const id = s.map.url + (s.map.range || '');
              if (id !== map) { const i = (await this.get(s.map.url, s.map.range)).body; await out.write(i); got(i.length); map = id; }
            }
            b = await this.piece(s, keys);
          } catch { done = s.seq; continue; }  // a missing piece is a small skip, not the end of the recording
          await out.write(b); got(b.length); done = s.seq; any = true;
        }
        if (pl.ended) break;
        const st = await fs.promises.statfs(this.dir).catch(() => null);
        if (st && st.bavail * st.bsize < KEEP_FREE) throw new Error('כמעט אין מקום פנוי בדיסק, ההקלטה נעצרה');
        await this.pause(Math.max(1, pl.target / 2) * 1000, ctx.over);
      }
    } finally { await out.close(); }
  }

  async piece(s, keys) {
    let b;
    for (let n = 0; ; n++) { try { b = (await this.get(s.url, s.range)).body; break; } catch (e) { if (n >= 2) throw e; await wait(700); } }
    if (!s.key) return b;
    let k = keys.get(s.key.url);
    if (!k) keys.set(s.key.url, k = (await this.get(s.key.url)).body);
    const d = crypto.createDecipheriv('aes-128-cbc', k, hls.iv(s.key, s.seq));
    return Buffer.concat([d.update(b), d.final()]);
  }

  async finish(j) {
    const parts = (j.tracks || ['video']).map(t => j.base ? this.raw(j, t) : '').filter(f => f && fs.existsSync(f));
    const size = parts.length ? fs.statSync(parts[0]).size : 0;
    if (!size) { parts.forEach(f => fs.rmSync(f, { force: true })); j.status = 'failed'; j.error = j.error || 'לא הגיע וידאו מהשידור'; return; }
    const mp4 = path.join(this.dir, j.base + '.mp4');
    if (await this.mux(parts, mp4)) {
      parts.forEach(f => fs.rmSync(f, { force: true }));
      j.file = mp4;
    } else {  // could not re-wrap: keep the recording as it came (VLC and most players open it)
      fs.rmSync(mp4, { force: true });
      const head = Buffer.alloc(1), fd = fs.openSync(parts[0], 'r'); fs.readSync(fd, head, 0, 1, 0); fs.closeSync(fd);
      j.file = path.join(this.dir, j.base + (head[0] === 0x47 ? '.ts' : '.mp4'));
      fs.renameSync(parts[0], j.file);
    }
    j.bytes = fs.statSync(j.file).size; j.status = 'done';
  }

  mux(parts, to) {
    if (!this.ffmpeg) return Promise.resolve(false);
    const a = ['-hide_banner', '-loglevel', 'error', '-y', '-fflags', '+genpts'];
    for (const p of parts) a.push('-i', p);
    a.push('-map', '0:v?', '-map', parts.length > 1 ? '1:a?' : '0:a?', '-c', 'copy', '-movflags', '+faststart', '-f', 'mp4', to);
    return new Promise(ok => {
      let err = '';
      const p = spawn(this.ffmpeg, a, { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
      p.stderr.on('data', d => { err = (err + d).slice(-2000); });
      p.on('error', e => { console.error('ffmpeg', e.message); ok(false); });
      p.on('close', c => { if (c !== 0) console.error('ffmpeg', c, err); let s = 0; try { s = fs.statSync(to).size; } catch {} ok(c === 0 && s > 1000); });
    });
  }
}
module.exports = Recorder;
