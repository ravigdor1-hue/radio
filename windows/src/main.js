// Media Center for Windows. Shows the same pages as the phone and the site, and adds what a browser can't do:
// recording, alarm clock, sending to a smart TV, and playing on with the window closed.
const { app, BrowserWindow, Tray, Menu, Notification, ipcMain, dialog, shell, session, protocol, net, nativeImage, powerMonitor, powerSaveBlocker, screen } = require('electron');
const path = require('path'), fs = require('fs'), { pathToFileURL } = require('url');
const makeStore = require('./store'), Recorder = require('./recorder'), Waker = require('./waker'), Tv = require('./tv'), tasks = require('./tasks'), volume = require('./volume');

const START = process.env.MC_START || 'https://ravigdor1-hue.github.io/radio/';  // MC_START: only for testing
const SITE = new URL(START);
const LIVE = 'https://ravigdor1-hue.github.io/radio/';  // what a TV opens
const MEDIA = /\.(mp3|m4a|aac|flac|wav|ogg|opus|mp4|mkv|webm|mov)$/i;

if (process.env.MC_DATA) app.setPath('userData', process.env.MC_DATA);
app.setAppUserModelId('io.github.ravigdor1-hue.mediacenter');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
protocol.registerSchemesAsPrivileged([{ scheme: 'mcfile', privileges: { secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } }]);

if (!app.requestSingleInstanceLock()) app.quit();
else main();

function main() {
  const data = f => path.join(app.getPath('userData'), f);
  const inSite = u => { try { const x = new URL(u); return x.origin === SITE.origin && x.pathname.startsWith(SITE.pathname); } catch { return false; } };
  let win = null, bell = null, tray = null, quitting = false, sleepAt = 0, ring = null, tasksOk = true;
  const kv = makeStore(data('settings.json'), {});
  const set = o => kv.set({ ...kv.get(), ...o });

  // ---- Page helpers
  const js = (code, gesture) => win && !win.isDestroyed() ? win.webContents.executeJavaScript(code, gesture).catch(() => null) : Promise.resolve(null);
  const toPage = (type, detail) => js(`window.dispatchEvent(new CustomEvent(${JSON.stringify(type)},{detail:${JSON.stringify(detail)}}))`);
  const notify = (title, body, click) => { if (!Notification.isSupported()) return; const n = new Notification({ title, body, icon: path.join(__dirname, 'icon.png') }); if (click) n.on('click', click); n.show(); };

  // ---- Recording
  const recorder = new Recorder({
    file: data('recordings.json'),
    dir: process.env.MC_VIDEOS || path.join(app.getPath('videos'), 'MediaCenter'),
    ffmpeg: process.env.MC_FFMPEG || require('ffmpeg-static').replace('app.asar' + path.sep, 'app.asar.unpacked' + path.sep),
    fetch: (u, o) => net.fetch(u, { ...o, cache: 'no-store', credentials: 'omit' }),
    onChange: refresh,
    onDone: j => j.status === 'done'
      ? notify('⏺ ההקלטה נשמרה: ' + j.name, 'בתיקיית הסרטונים, MediaCenter. לחצו לפתיחה.', () => shell.showItemInFolder(j.file))
      : notify('ההקלטה לא הצליחה: ' + j.name, j.error || ''),
  });

  // ---- Alarm clock
  const waker = new Waker({ file: data('alarms.json'), logFile: data('alarm-log.json'), onRing: startRing, onChange: refresh });
  function startRing(a) {
    stopRing();
    const r = ring = { a, back: null, blocker: powerSaveBlocker.start('prevent-display-sleep'), timer: setTimeout(stopRing, 60 * 60000) };
    js("window.appMediaCmd&&appMediaCmd('pause')");
    waker.log('מתחיל לנגן: ' + (a.name || 'רדיו'));
    r.vol = volume.raise(a.vol == null ? 100 : a.vol).then(b => { r.back = b; if (b === null) waker.log('לא הצלחתי לקבוע את עוצמת הקול של ווינדוס'); });
    bell = new BrowserWindow({
      width: 420, height: 480, resizable: false, maximizable: false, fullscreenable: false, alwaysOnTop: true, autoHideMenuBar: true, center: true, icon: path.join(__dirname, 'icon.png'), backgroundColor: '#0d2530',
      // our own page, playing stations from many servers: they don't all allow other sites to read them
      webPreferences: { preload: path.join(__dirname, 'alarm-preload.js'), partition: 'alarm', webSecurity: false, backgroundThrottling: false },
    });
    bell.setAlwaysOnTop(true, 'screen-saver');
    bell.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    bell.webContents.on('will-navigate', e => e.preventDefault());
    bell.on('closed', () => { bell = null; if (ring === r) stopRing(); });
    bell.loadFile(path.join(__dirname, 'alarm.html'));
    refresh();
  }
  function stopRing() {
    const r = ring; if (!r) return;
    ring = null; clearTimeout(r.timer); powerSaveBlocker.stop(r.blocker);
    r.vol.then(() => { if (!ring) volume.restore(r.back); });
    waker.log('ההשכמה כובתה');
    if (bell && !bell.isDestroyed()) bell.destroy();
    toPage('wakeend', null);
    refresh();
  }
  function snooze() { const a = ring && ring.a; if (a && a.id) { waker.snooze(a.id); waker.log('נדחתה ב-9 דקות'); } stopRing(); }
  ipcMain.on('alarm', (e, what, t) => {
    if (!bell || e.sender !== bell.webContents || !ring) return;
    if (what === 'ready') { bell.webContents.send('ring', ring.a); bell.show(); bell.focus(); } else if (what === 'log') waker.log(t.slice(0, 200)); else if (what === 'stop') stopRing(); else if (what === 'snooze') snooze();
  });

  // ---- Smart TV
  const tv = new Tv({ keys: makeStore(data('tv-keys.json'), {}), page: (u, n) => `${LIVE}tv/?play=${encodeURIComponent(u)}&name=${encodeURIComponent(n)}` });
  const dlna = o => toPage('dlna', o);

  // ---- Music files opened with the app ("Open with…")
  const opened = new Map(); let pending = [], fileNo = 0;
  function takeFiles(argv, cwd) {
    let n = 0;
    for (const a of argv.slice(1)) {
      if (a.startsWith('-') || !MEDIA.test(a)) continue;
      const f = path.resolve(cwd || '', a);
      if (!fs.existsSync(f)) continue;
      const id = String(++fileNo); opened.set(id, f); n++;
      pending.push({ url: `mcfile://open/${id}`, name: path.basename(f), type: '' });
    }
    return n;
  }

  // ---- What the pages can ask for (window.RadioTVApp). Answers are given at once.
  const api = {
    isApp: () => true,
    platform: () => 'win',
    winVersion: () => app.getVersion(),
    appVersion: () => 1000,  // the pages compare this with Android app versions; Windows has its own numbering (winVersion)
    appUpdate: () => { update(true); },
    recAdd: (url, name, start, minutes) => recorder.add(String(url), name, +start || 0, +minutes),
    recList: () => JSON.stringify(recorder.list()),
    recCancel: id => recorder.cancel(id),
    recForget: id => recorder.forget(id),
    recOpen: id => { const j = recorder.job(id); if (!j || !j.file) return; if (!fs.existsSync(j.file)) dialog.showMessageBox(win, { message: 'הקובץ כבר לא נמצא בתיקייה. אולי נמחק או הועבר.', buttons: ['סגירה'] }); else shell.openPath(j.file).then(err => { if (err) shell.showItemInFolder(j.file); }); },
    recFolder: () => { fs.mkdirSync(recorder.dir, { recursive: true }); shell.openPath(recorder.dir); },
    sleepSet: at => { sleepAt = +at || 0; },
    wakeList: () => JSON.stringify(waker.list()),
    wakeSave: json => { try { return JSON.stringify(waker.save(JSON.parse(json))); } catch { return JSON.stringify(waker.list()); } },
    wakeDel: id => JSON.stringify(waker.del(id)),
    wakeLog: () => waker.logText(),
    wakeTest: json => { let a; try { a = JSON.parse(json); } catch { return; } waker.log('▶ ניסיון מהאפליקציה'); startRing({ ...a, id: '' }); },
    wakeRinging: () => false,  // the alarm has its own window here, so the page doesn't show another one
    wakeStop: () => stopRing(),
    wakeSnooze: () => snooze(),
    btState: () => { const s = kv.get().speaker || {}; return JSON.stringify({ addr: s.addr || '', name: s.name || '' }); },
    btPick: (addr, name) => set({ speaker: { addr: String(addr), name: String(name) } }),
    btForget: () => set({ speaker: null }),
    btSettings: () => { shell.openExternal('ms-settings:bluetooth'); },
    dlnaScan: () => { tv.scan().then(dlna, e => dlna({ type: 'devices', list: [], error: e.message })); },
    dlnaPlay: (id, url, title) => { tv.play(id, String(url), String(title || ''), dlna).then(dlna); },
    dlnaStop: id => { tv.stop(id).then(dlna); },
    winCast: () => { shell.openExternal('ms-settings-connectabledevices:devicediscovery'); },
    pendingFiles: () => { const p = JSON.stringify(pending); pending = []; return p; },
  };
  const trusted = e => e.senderFrame && !e.senderFrame.parent && inSite(e.senderFrame.url) && win && e.sender === win.webContents;
  ipcMain.on('origin', e => { e.returnValue = SITE.origin; });
  ipcMain.on('names', e => { e.returnValue = trusted(e) ? Object.keys(api) : []; });
  ipcMain.on('hebrew', e => { e.returnValue = app.getLocaleCountryCode() === 'IL' || app.getPreferredSystemLanguages().some(l => /^(he|iw)/i.test(l)); });
  ipcMain.on('call', (e, name, args) => {
    let r = null;
    try { if (trusted(e) && Object.hasOwn(api, name)) r = api[name](...args); } catch (err) { console.error(name, err); }
    e.returnValue = r === undefined ? null : r;
  });

  // ---- The window
  function open(url) {
    if (win) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); if (url) win.loadURL(url); return; }
    const b = kv.get().bounds || {}, area = screen.getPrimaryDisplay().workAreaSize;
    const on = b.x !== undefined && screen.getAllDisplays().some(d => b.x < d.bounds.x + d.bounds.width - 80 && b.x + b.width > d.bounds.x + 80 && b.y >= d.bounds.y - 10 && b.y < d.bounds.y + d.bounds.height - 80);
    win = new BrowserWindow({
      width: b.width || Math.min(1360, area.width), height: b.height || Math.min(860, area.height), ...(on ? { x: b.x, y: b.y } : {}),
      minWidth: 420, minHeight: 480, backgroundColor: '#0c0e13', autoHideMenuBar: true, icon: path.join(__dirname, 'icon.png'), title: 'מרכז המדיה',
      webPreferences: {
        preload: path.join(__dirname, 'preload.js'), backgroundThrottling: false,
        allowRunningInsecureContent: true,  // some channels are sent only over http, as in the Android app
      },
    });
    if (b.max) win.maximize();
    const w = win.webContents;
    w.setWindowOpenHandler(({ url: u }) => { outside(u); return { action: 'deny' }; });
    w.on('will-navigate', (e, u) => { if (!inSite(u)) { e.preventDefault(); outside(u); } });
    w.on('did-fail-load', (e, code, text, u, isMain) => { if (isMain && code !== -3) offline(); });
    w.on('render-process-gone', (e, d) => { if (d.reason !== 'clean-exit' && !quitting) win.loadURL(START); });
    w.on('before-input-event', keys);
    win.on('minimize', () => js("try{if(window.appAutoPip&&appAutoPip()&&!document.pictureInPictureElement){var v=document.querySelector('#v,#vd'),b=document.querySelector('#pip,#opip');if(v&&b&&!v.paused&&v.videoWidth)b.click()}}catch(e){}", true));
    win.on('close', closing);
    win.on('closed', () => { win = null; });
    win.loadURL(url || START);
  }
  const outside = u => { if (/^https?:\/\//i.test(u)) shell.openExternal(u); };
  function offline() {
    win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(`<html dir="rtl"><title>מרכז המדיה</title><body style="margin:0;height:100vh;display:grid;place-content:center;gap:16px;text-align:center;background:#0c0e13;color:#f1f2f5;font:20px 'Segoe UI',sans-serif"><b>אין חיבור לאינטרנט</b><span style="color:#9aa1b0;font-size:16px">האפליקציה תיפתח לבד כשהחיבור יחזור.</span></body></html>`));
    const t = setInterval(() => { if (!win) return clearInterval(t); net.fetch(START, { method: 'HEAD' }).then(r => { if (r.ok) { clearInterval(t); if (win) win.loadURL(START); } }).catch(() => {}); }, 5000);
  }
  function keys(e, i) {
    if (i.type !== 'keyDown') return;
    const w = win.webContents, ctrl = i.control && !i.alt, page = { Digit1: '', Digit2: 'tv/', Digit3: 'player/' }[i.code];
    const does = i.key === 'F11' ? () => win.setFullScreen(!win.isFullScreen())
      : i.key === 'F5' || ctrl && i.code === 'KeyR' ? () => w.reload()
      : ctrl && page !== undefined ? () => win.loadURL(START + page)
      : ctrl && ['Equal', 'NumpadAdd'].includes(i.code) ? () => w.setZoomLevel(Math.min(4, w.getZoomLevel() + 0.5))
      : ctrl && ['Minus', 'NumpadSubtract'].includes(i.code) ? () => w.setZoomLevel(Math.max(-3, w.getZoomLevel() - 0.5))
      : ctrl && ['Digit0', 'Numpad0'].includes(i.code) ? () => w.setZoomLevel(0) : null;
    if (does) { e.preventDefault(); does(); }
  }

  // ---- Closing the window: sound goes on next to the clock (as set in the settings), and alarms and recordings always do
  async function closing(e) {
    const m = win.isMaximized(), b = win.getNormalBounds(); set({ bounds: { ...b, max: m } });
    if (quitting) return;
    e.preventDefault();
    const w = win.webContents, sound = w.isCurrentlyAudible();
    const leave = sound ? await js("window.appLeave?appLeave():'audio'") : 'stop';
    if (!win) return;
    if (win.isFullScreen()) win.setFullScreen(false);
    if (sound && leave !== 'stop') { win.hide(); once('told', 'הצליל ממשיך ברקע', 'לעצירה או לפתיחה: הסמל של מרכז המדיה ליד השעון.'); refresh(); return; }
    if (busy()) { js('window.appBgOut&&appBgOut()'); win.hide(); once('told2', 'מרכז המדיה נשאר ליד השעון', 'כדי שההשכמות וההקלטות יעבדו. ליציאה מלאה: קליק ימני על הסמל.'); refresh(); return; }
    exit();
  }
  function once(k, t, b) { if (!kv.get()[k]) { set({ [k]: true }); notify(t, b, () => open()); } }
  const busy = () => !!ring || recorder.active() || events().length > 0;
  const events = () => [...waker.upcoming(), ...recorder.upcoming()];
  function exit() { quitting = true; app.quit(); }
  async function askExit() {
    if (recorder.active()) {
      const r = await dialog.showMessageBox({ type: 'question', message: 'יש הקלטה פעילה. לעצור אותה ולצאת?', detail: 'מה שהוקלט עד עכשיו יישמר.', buttons: ['להמשיך להקליט', 'לעצור ולצאת'], defaultId: 0, cancelId: 0 });
      if (r.response !== 1) return;
      await recorder.stopAll();
    }
    exit();
  }

  // ---- Next to the clock: the tray icon
  function refresh() {
    if (!app.isReady()) return;
    const rec = recorder.list().filter(j => j.status === 'recording'), nextWake = Math.min(...waker.upcoming());
    if (tray) {
      tray.setToolTip(rec.length ? '⏺ מקליט: ' + rec.map(j => j.name).join(', ').slice(0, 90) : 'מרכז המדיה');
      tray.setContextMenu(Menu.buildFromTemplate([
        { label: 'פתיחת מרכז המדיה', click: () => open() },
        { label: 'הפעלה / השהיה', enabled: !!win, click: () => js('window.appMediaToggle&&appMediaToggle()', true) },
        ...(ring ? [{ type: 'separator' }, { label: '⏹ כיבוי ההשכמה', click: stopRing }] : []),
        ...(rec.length ? [{ type: 'separator' }, ...rec.map(j => ({ label: '⏹ עצירת ההקלטה: ' + j.name, click: () => recorder.cancel(j.id) }))] : []),
        { type: 'separator' },
        ...(isFinite(nextWake) ? [{ label: '⏰ השכמה: ' + new Date(nextWake).toLocaleString('he-IL', { weekday: 'long', hour: '2-digit', minute: '2-digit' }), enabled: false }] : []),
        { label: 'תיקיית ההקלטות', click: api.recFolder },
        { label: 'יציאה', click: askExit },
      ]));
    }
    awake(); arm();
  }
  // the computer must not fall asleep in the middle of a recording, or just before an alarm or recording it was woken up for
  let blocker = -1;
  function awake() {
    const soon = events().some(t => t - Date.now() < 3 * 60000), want = recorder.active() || soon;
    if (want && blocker < 0) blocker = powerSaveBlocker.start('prevent-app-suspension');
    if (!want && blocker >= 0) { powerSaveBlocker.stop(blocker); blocker = -1; }
  }
  async function arm() {
    if (!app.isPackaged && !process.env.MC_TASKS) return;
    const args = app.isPackaged ? '--timer' : `"${app.getAppPath()}" --timer`;
    const ok = await tasks.sync(events(), process.execPath, args);
    if (!ok && tasksOk) waker.log('ווינדוס לא איפשר לתזמן הערה ממצב שינה. ההשכמה תעבוד רק כשהמחשב ער והאפליקציה ליד השעון');
    tasksOk = ok;
  }

  // ---- Every second: alarms, recordings, sleep timer
  let beat = 0;
  function tick() {
    const now = Date.now();
    waker.tick(now); recorder.tick(now);
    if (sleepAt && now >= sleepAt) {
      sleepAt = 0;
      js('window.appSleepFire&&appSleepFire()').then(() => setTimeout(() => { if (!win) return; if (busy()) { win.loadURL(START); win.hide(); refresh(); } else exit(); }, 2500));
    }
    if (++beat % 30 === 0) { awake(); arm(); }
    // nothing playing, planned or open any more (the alarm it was started for has ended): no reason to stay
    if (!win && !busy() && beat > 5) exit();
  }

  // ---- Updates, from the repository's releases
  let updater = null, updating = false, offered = '';
  async function update(asked) {
    const say = message => { if (asked) dialog.showMessageBox(win || undefined, { message, buttons: ['סגירה'] }); };
    if (!app.isPackaged) return say('זו גרסת פיתוח.');
    if (updating) return; updating = true;
    try {
      if (!updater) { updater = require('electron-updater').autoUpdater; updater.autoDownload = false; updater.autoInstallOnAppQuit = false; updater.on('error', () => {}); }
      const r = await updater.checkForUpdates();
      if (!r || !r.isUpdateAvailable) return say(`זו הגרסה האחרונה (${app.getVersion()}).`);
      const v = r.updateInfo.version;
      if (!asked && offered === v) return;
      offered = v;
      const a = await dialog.showMessageBox(win || undefined, { type: 'info', message: `יש גרסה חדשה של מרכז המדיה (${v})`, detail: 'ההתקנה נמשכת כדקה, והאפליקציה נפתחת שוב לבד. כל ההגדרות, השירים וההקלטות נשמרים.', buttons: ['לעדכן עכשיו', 'אחר כך'], defaultId: 0, cancelId: 1 });
      if (a.response !== 0) return;
      await updater.downloadUpdate();
      if (recorder.active()) return dialog.showMessageBox({ message: 'העדכון ירד. יש הקלטה פעילה, אז הוא יותקן כשתבקשו שוב אחרי שתסתיים.', buttons: ['סגירה'] });
      quitting = true; updater.quitAndInstall(true, true);
    } catch (e) { console.error('update', e.message); say('לא הצלחתי לבדוק עדכון. בדקו את החיבור לאינטרנט ונסו שוב.'); } finally { updating = false; }
  }

  // ---- Start
  app.on('second-instance', (e, argv, cwd) => {
    if (argv.includes('--timer')) return;  // Windows' timer: this copy already keeps the time
    const n = takeFiles(argv, cwd);
    if (n && win && inSite(win.webContents.getURL()) && win.webContents.getURL().includes('/player/')) { open(); js('window.appOpenFiles&&appOpenFiles()'); } else open(n ? START + 'player/?open=1' : '');
  });
  app.on('window-all-closed', () => {});  // stays next to the clock; exit() ends the app
  app.on('before-quit', () => { quitting = true; });
  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    protocol.handle('mcfile', async r => {
      const f = opened.get(new URL(r.url).pathname.slice(1));
      if (!f) return new Response('', { status: 404 });
      const x = await net.fetch(pathToFileURL(f).toString());
      return new Response(x.body, { headers: { 'Content-Type': x.headers.get('Content-Type') || 'application/octet-stream', 'Access-Control-Allow-Origin': SITE.origin } });
    });
    const s = session.defaultSession, OK = ['fullscreen', 'persistent-storage', 'clipboard-sanitized-write', 'speaker-selection', 'screen-wake-lock', 'notifications'];
    s.setUserAgent(s.getUserAgent().replace(/ (Electron|media-center|MediaCenter|Media Center)\/\S+/gi, ''));
    s.setPermissionRequestHandler((w, p, cb, d) => cb(p === 'fullscreen' || OK.includes(p) && inSite(d.requestingUrl)));
    // 'media' in a check only lets the page read the names of the speakers; the microphone itself is asked for above, and refused
    s.setPermissionCheckHandler((w, p, origin) => p === 'fullscreen' || (OK.includes(p) || p === 'media') && String(origin).replace(/\/$/, '') === SITE.origin);
    const bs = session.fromPartition('alarm');
    bs.setPermissionCheckHandler((w, p) => p === 'media' || p === 'speaker-selection');
    bs.setPermissionRequestHandler((w, p, cb) => cb(p === 'speaker-selection'));

    tray = new Tray(nativeImage.createFromPath(path.join(__dirname, 'icon-small.png')).resize({ width: 32, height: 32 }));
    tray.on('click', () => open());
    const files = takeFiles(process.argv);
    if (!process.argv.includes('--timer')) open(files ? START + 'player/?open=1' : '');
    refresh(); tick(); setInterval(tick, 1000);
    powerMonitor.on('resume', tick);
    // started by Windows' timer for nothing (the alarm was deleted meanwhile): leave
    if (!win && !busy()) return exit();
    if (win) setTimeout(() => update(false), 8000);
    setInterval(() => { if (win && win.isVisible()) update(false); }, 6 * 3600000);
  });
  if (process.env.MC_TEST) global.mc = { waker, recorder, tv, tasks, volume, api, get win() { return win; }, get bell() { return bell; }, get ring() { return ring; }, open };
}
