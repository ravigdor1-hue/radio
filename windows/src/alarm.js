// Plays the alarm: the station, slowly getting louder over a minute. If it doesn't start, tries again, and in the end a beep.
const $ = id => document.getElementById(id), a = $('a');
let cur = null, hls = null, timer = 0, ramp = 0, urls = [], ix = 0, round = 0, moved = 0, lastT = -1, playing = false, beeping = false;

const clock = () => { const d = new Date(); $('clk').textContent = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
clock(); setInterval(clock, 1000);
$('stop').onclick = () => alarm.stop();
$('snooze').onclick = () => alarm.snooze();
addEventListener('keydown', e => { if (e.key === 'Escape') alarm.stop(); });

/** Sound goes to the chosen speaker; if it is not connected, to the computer's usual one. */
async function speaker() {
  let id = '';
  if (cur.addr) {
    for (let i = 0; i < 10 && !id; i++) {
      const d = (await navigator.mediaDevices.enumerateDevices().catch(() => [])).find(x => x.kind === 'audiooutput' && x.label === cur.addr && !['default', 'communications'].includes(x.deviceId));
      if (d) id = d.deviceId; else await new Promise(r => setTimeout(r, 1000));
    }
    alarm.log(id ? 'הרמקול מחובר: ' + cur.addr : 'הרמקול לא מחובר, מנגן ברמקול הרגיל של המחשב');
  }
  try { await a.setSinkId(id); } catch { try { await a.setSinkId(''); } catch {} }
}

function clear() { clearTimeout(timer); if (hls) { hls.destroy(); hls = null; } a.pause(); a.removeAttribute('src'); a.loop = false; playing = false; lastT = -1; }

function next() {
  clear();
  if (ix >= urls.length) {
    if (urls.length && round < 2) { round++; ix = 0; alarm.log(`התחנה לא עלתה, מנסה שוב (${round + 1}/3)`); timer = setTimeout(next, 3000); return; }
    return beep();
  }
  const u = urls[ix++];
  $('st').textContent = 'מתחבר ל' + (cur.name || 'תחנה') + '…';
  timer = setTimeout(() => { alarm.log('השידור לא התחיל תוך 20 שניות'); next(); }, 20000);
  if (/\.m3u8(\?|$)/i.test(u) && Hls.isSupported()) {
    hls = new Hls({ enableWorker: false });
    hls.on(Hls.Events.ERROR, (e, d) => { if (d.fatal) next(); });
    hls.loadSource(u); hls.attachMedia(a);
  } else a.src = u;
  a.play().catch(e => { if (e.name !== 'AbortError' && a.error) return; });
}
a.onplaying = () => { if (beeping || !cur) return; clearTimeout(timer); if (!playing) alarm.log('🎵 הרדיו מתנגן'); playing = true; moved = Date.now(); $('st').textContent = 'מתנגן: ' + (cur.name || ''); };
a.onerror = () => { if (cur && !beeping && !hls && a.getAttribute('src')) next(); };
a.onended = () => { if (cur && !beeping) { ix = Math.max(0, ix - 1); next(); } };
// the station went silent in the middle
setInterval(() => { if (!playing || beeping) return; if (a.currentTime !== lastT) { lastT = a.currentTime; moved = Date.now(); } else if (Date.now() - moved > 12000) { alarm.log('השידור נקטע'); ix = Math.max(0, ix - 1); next(); } }, 1000);

/** Four short beeps and a pause, over and over. Made here, so it needs no internet. */
function beep() {
  clear(); beeping = true;
  alarm.log('התחנה לא עלתה, מנגן צליל השכמה'); $('st').textContent = 'התחנה לא עלתה, זה צליל ההשכמה';
  const R = 22050, n = R * 1.6, b = new DataView(new ArrayBuffer(44 + n * 2)), w = (o, s) => [...s].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); b.setUint32(4, 36 + n * 2, true); w(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, R, true); b.setUint32(28, R * 2, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); w(36, 'data'); b.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) { const t = i / R, k = t % 0.2; b.setInt16(44 + i * 2, t < 0.8 && k < 0.1 ? Math.sin(2 * Math.PI * 988 * t) * 24000 * Math.min(1, k * 200, (0.1 - k) * 200) : 0, true); }
  a.src = URL.createObjectURL(new Blob([b.buffer], { type: 'audio/wav' })); a.loop = true; a.play().catch(e => alarm.log('הצליל לא התנגן: ' + e.message));
}

alarm.onRing(async o => {
  cur = o; urls = (o.urls || []).filter(u => /^https?:/i.test(u)); ix = round = 0; beeping = false; clear();
  clearInterval(ramp); let k = 0; a.volume = 0.25;
  ramp = setInterval(() => { a.volume = Math.min(1, 0.25 + 0.75 * ++k / 12); if (k >= 12) clearInterval(ramp); }, 5000);
  $('stop').focus(); $('snooze').hidden = !o.id;
  await speaker();
  // after sleep the Wi-Fi can take a while to come back
  let s = 0; while (!navigator.onLine && s < 40) { $('st').textContent = 'מחכה לאינטרנט…'; await new Promise(r => setTimeout(r, 1000)); s++; }
  if (s) alarm.log(navigator.onLine ? `האינטרנט חזר אחרי ${s} שניות` : 'אין אינטרנט אחרי 40 שניות');
  if (cur === o) next();
});
alarm.ready();
