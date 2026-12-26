// Runs the real app against the pages and a pretend channel. Usage: node test/e2e.js <folder with the site> [path to MediaCenter.exe]
const { _electron } = require('playwright-core'), http = require('http'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert'), { execFileSync, spawnSync } = require('child_process');
const { channel, info } = require('./fixtures');
const site = path.resolve(process.argv[2]), exe = process.argv[3] && path.resolve(process.argv[3]), WIN = process.platform === 'win32', shots = path.resolve('shots');
const wait = ms => new Promise(r => setTimeout(r, ms));
const until = async (f, what, ms = 30000) => { for (const e = Date.now() + ms; Date.now() < e; await wait(300)) { const v = await f(); if (v) return v; } throw new Error('timed out: ' + what); };
const TYPES = { html: 'text/html', js: 'text/javascript', json: 'application/json', png: 'image/png', webmanifest: 'application/json' };

(async () => {
  fs.mkdirSync(shots, { recursive: true });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mc-e2e-')), c = await channel('plain');
  const srv = http.createServer((q, r) => {
    let f = path.join(site, decodeURIComponent(new URL(q.url, 'http://x').pathname).replace(/^\/radio/, '')); if (f.endsWith(path.sep)) f += 'index.html';
    fs.readFile(f, (e, b) => { r.writeHead(e ? 404 : 200, { 'Content-Type': TYPES[f.split('.').pop()] || 'application/octet-stream' }); r.end(b); });
  });
  await new Promise(ok => srv.listen(0, '127.0.0.1', ok));
  const START = `http://127.0.0.1:${srv.address().port}/radio/`;
  const env = { ...process.env, MC_START: START, MC_DATA: path.join(tmp, 'data'), MC_VIDEOS: path.join(tmp, 'סרטונים'), MC_TEST: '1', MC_TASKS: '1' };
  const args = [...(WIN ? [] : ['--no-sandbox']), ...(exe ? [] : [path.join(__dirname, '..')])];
  const launch = async (...more) => {
    const app = await _electron.launch({ executablePath: exe || require('electron'), args: [...args, ...more], env });
    app.process().stderr.on('data', d => { if (/volume|schtasks|ffmpeg|update|Error:/.test(d)) console.log('  app:', String(d).trim().slice(0, 1500)); });
    await app.context().route(/jsdelivr.*hls/, r => r.fulfill({ path: require.resolve('hls.js/dist/hls.min.js'), contentType: 'text/javascript' }));
    return app;
  };
  const step = async (n, f) => { const t = Date.now(); await f(); console.log(`ok  ${n} (${((Date.now() - t) / 1000).toFixed(1)}s)`); };
  let app = await launch(), p = await app.firstWindow();
  const bridge = (n, ...a) => p.evaluate(([n, a]) => RadioTVApp[n](...a), [n, a]);
  const bell = () => app.windows().find(w => { try { return w.url().includes('alarm.html'); } catch { return false; } });

  await step('pages load with the Windows bridge', async () => {
    await p.waitForLoadState(); assert.equal(await bridge('platform'), 'win'); assert.equal(await p.evaluate(() => appWin), true);
    assert.equal(await p.evaluate(() => typeof require + typeof process), 'undefinedundefined');
    await p.goto(START + 'tv/'); await wait(2500); await p.screenshot({ path: path.join(shots, 'tv.png') });
  });
  await step('Hebrew names of speakers list', async () => { console.log('  speakers:', await p.evaluate(() => RadioTVApp.btList())); });
  await step('recording from the page becomes an mp4', async () => {
    const id = await bridge('recAdd', c.url, 'כאן 11', 0, 1); await wait(6000);
    assert.equal(JSON.parse(await bridge('recList'))[0].status, 'recording'); await bridge('recCancel', id);
    const j = await until(async () => { const j = JSON.parse(await bridge('recList'))[0]; return j.status !== 'recording' && j; }, 'recording to finish');
    assert.equal(j.status, 'done', j.error); assert.match(j.file, /\.mp4$/); assert.match(info(j.file), /Video: h264[\s\S]*Audio: aac/);
  });
  await step('alarm window plays the station, and stops', async () => {
    await bridge('wakeTest', JSON.stringify({ h: 7, m: 0, days: 0, name: 'גלגלצ', urls: [c.url], vol: 60 }));
    const w = await until(bell, 'alarm window'); await w.waitForLoadState();
    await until(() => w.evaluate(() => document.querySelector('#a').currentTime > 1), 'station to play'); await w.screenshot({ path: path.join(shots, 'alarm.png') });
    await w.click('#stop').catch(() => {}); await until(() => !bell(), 'alarm window to close');
  });
  await step('a dead station ends in the alarm sound', async () => {
    await bridge('wakeTest', JSON.stringify({ h: 7, m: 0, days: 0, name: 'x', urls: ['http://127.0.0.1:9/a.mp3'], vol: 50 }));
    const w = await until(bell, 'alarm window');
    await until(() => w.evaluate(() => { const a = document.querySelector('#a'); return a.loop && a.currentTime > 0.5; }).catch(() => false), 'beep', 40000);
    await bridge('wakeStop'); await until(() => !bell(), 'close');
  });
  await step('a saved alarm rings at its time', async () => {
    const d = new Date(Date.now() + 61000); d.setSeconds(0, 0);
    await bridge('wakeSave', JSON.stringify({ h: d.getHours(), m: d.getMinutes(), days: 0, name: 'כאן ב', urls: [c.url], vol: 40, on: true }));
    await until(bell, 'alarm at its time', 70000); assert.ok(Math.abs(Date.now() - d.getTime()) < 4000, 'late: ' + (Date.now() - d.getTime()));
    await bridge('wakeSnooze'); const a = JSON.parse(await bridge('wakeList'))[0]; assert.ok(Math.abs(a.next - Date.now() - 540000) < 5000);
    console.log((await bridge('wakeLog')).replace(/^/gm, '  '));
  });
  if (WIN) await step('Windows timer is set to wake the computer', async () => {
    const x = await until(() => { const r = spawnSync('schtasks', ['/Query', '/TN', 'MediaCenterTimer', '/XML']); return r.status === 0 && String(r.stdout).replace(/\0/g, ''); }, 'timer');
    assert.match(x, /<WakeToRun>true/); assert.match(x, /--timer/); assert.match(x, /StartBoundary/);
  });
  if (WIN) await step('Windows volume code compiles', async () => {
    const r = await app.evaluate(() => globalThis.mc.volume.raise(50)); console.log('  volume:', JSON.stringify(r));  // null is fine on a machine with no sound card
  });
  const mp3 = path.join(tmp, 'שיר לבדיקה.mp3'); execFileSync(require('./fixtures').ffmpeg, ['-v', 'error', '-f', 'lavfi', '-i', 'sine=d=20', mp3]);
  await step('closing with an alarm set keeps the app; opening a song file brings it back and plays it', async () => {
    await app.evaluate(() => globalThis.mc.win.close()); await until(() => app.evaluate(() => !globalThis.mc.win.isVisible()), 'window to hide');
    spawnSync(exe || require('electron'), [...args, mp3], { env, timeout: 15000 });
    await until(() => app.evaluate(() => globalThis.mc.win.isVisible()), 'window to show');
    await until(() => p.evaluate(() => /player/.test(location.href) && document.querySelector('#ttl').textContent.includes('שיר לבדיקה') && [...document.querySelectorAll('audio,video')].some(m => m.currentTime > 0.5)).catch(() => false), 'song to play');
    await p.screenshot({ path: path.join(shots, 'player.png') });
  });
  await step('with nothing planned, closing with "stop" chosen ends the app', async () => {
    for (const a of JSON.parse(await bridge('wakeList'))) await bridge('wakeDel', a.id);
    if (WIN) await until(() => spawnSync('schtasks', ['/Query', '/TN', 'MediaCenterTimer']).status !== 0, 'timer to be removed');
    await p.evaluate(() => localStorage.setItem('app.leave2', 'stop'));
    const gone = new Promise(ok => app.process().once('exit', ok)); await app.evaluate(() => globalThis.mc.win.close()).catch(() => {});
    await Promise.race([gone, wait(10000).then(() => { throw new Error('still running'); })]);
  });
  await step('started by the Windows timer: no window, only the alarm; then leaves by itself', async () => {
    fs.writeFileSync(path.join(env.MC_DATA, 'alarms.json'), JSON.stringify([{ id: 'w1', h: 3, m: 0, days: 0, on: true, name: 'רשת ב', urls: [c.url], vol: 30, at: Date.now() + 6000 }]));
    app = await launch('--timer');
    const w = await until(bell, 'alarm'); assert.equal(await app.evaluate(() => globalThis.mc.win), null);
    await until(() => w.evaluate(() => document.querySelector('#a').currentTime > 0.5), 'station'); await w.click('#stop').catch(() => {});
    const gone = new Promise(ok => app.process().once('exit', ok));
    await Promise.race([gone, wait(15000).then(() => { throw new Error('still running'); })]);
  });
  console.log('all passed'); c.stop(); srv.close(); process.exit(0);
})().catch(e => { console.error('FAILED', e); process.exit(1); });
