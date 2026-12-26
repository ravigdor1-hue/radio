const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), os = require('os'), path = require('path');
const Recorder = require('../src/recorder'), hls = require('../src/hls'), { channel, info, errors, ffmpeg } = require('./fixtures');
const wait = ms => new Promise(r => setTimeout(r, ms));
const make = o => { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mc-rec-')); return new Recorder({ file: path.join(dir, 'jobs.json'), dir: path.join(dir, 'v'), fetch, ffmpeg, ...o }); };
const until = async (f, ms = 20000) => { for (const e = Date.now() + ms; Date.now() < e;) { if (f()) return; await wait(100); } throw new Error('timeout'); };

for (const kind of ['plain', 'aes', 'split']) test('records a live channel to mp4: ' + kind, async () => {
  const c = await channel(kind), r = make();
  try {
    const id = r.add(c.url, 'קשת 12: "חי"', 0, 60);
    await wait(7000); assert.equal(r.job(id).status, 'recording');
    r.cancel(id); await until(() => r.job(id).status !== 'recording');
    const j = r.job(id); assert.equal(j.status, 'done', j.error); assert.match(j.file, /קשת 12.*\.mp4$/);
    const i = info(j.file); assert.match(i, /Video: h264/); assert.match(i, /Audio: aac/);
    const s = +/Duration: 00:00:(\d+)/.exec(i)[1]; assert.ok(s >= 5 && s <= 13, 'length ' + s);
    assert.equal(errors(j.file), '');
    assert.deepEqual(fs.readdirSync(r.dir), [path.basename(j.file)]);
  } finally { c.stop(); }
});

test('goes on after the app was closed in the middle, into the same file', async () => {
  const c = await channel('plain'), r = make();
  try {
    const id = r.add(c.url, 'A', 0, 60); await wait(4000);
    const copy = JSON.parse(JSON.stringify(r.list()));
    r.running.get(id).stop = true; r.finish = async () => {}; await until(() => !r.running.size);
    fs.writeFileSync(r.file, JSON.stringify(copy));
    const r2 = make({ file: r.file, dir: r.dir }); r2.tick(); await wait(4000); r2.cancel(id);
    await until(() => r2.job(id).status === 'done');
    assert.ok(+/Duration: 00:00:(\d+)/.exec(info(r2.job(id).file))[1] >= 7);
  } finally { c.stop(); }
});

test('a set time, a dead channel and a computer that was off', async () => {
  const r = make(), now = Date.now();
  r.add('http://127.0.0.1:9/x.m3u8', 'B', now + 3600e3, 30);
  assert.equal(r.list()[0].status, 'scheduled'); assert.deepEqual(r.upcoming(), [now + 3600e3 - 30000]);
  r.tick(now + 3 * 3600e3); assert.equal(r.list()[0].status, 'failed');
  assert.equal(r.add('file:///etc/passwd', 'x', 0, 5), '');
});

test('playlist reading', () => {
  const m = hls.media('https://a.b/c/d.m3u8?t=1', '#EXTM3U\n#EXT-X-MEDIA-SEQUENCE:7\n#EXT-X-KEY:METHOD=AES-128,URI="k?a=1,2",IV=0x01\n#EXTINF:4,\n#EXT-X-BYTERANGE:100@50\ns.ts\n#EXT-X-BYTERANGE:10\ns.ts\n');
  assert.deepEqual(m.segs.map(s => [s.seq, s.url, s.range]), [[7, 'https://a.b/c/s.ts', [50, 149]], [8, 'https://a.b/c/s.ts', [150, 159]]]);
  assert.equal(m.segs[0].key.url, 'https://a.b/c/k?a=1,2'); assert.equal(hls.iv(m.segs[0].key, 7)[15], 1); assert.equal(hls.iv({ iv: null }, 258)[14], 1);
  assert.equal(hls.media('https://a/b', '#EXT-X-KEY:METHOD=SAMPLE-AES,URI="x"\na.ts').drm, true);
});
