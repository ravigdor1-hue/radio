// Alarm clock: when each alarm rings. The ringing itself is in alarm.html.
// Alarm: {id,h,m,days (bit 0 = Sunday … bit 6 = Saturday; 0 = once),on,name,urls[],vol,addr,aname}. Same format as the Android app.
const makeStore = require('./store');

const LATE = 15 * 60000;  // the computer woke late: still ring if it is up to a quarter of an hour
const SNOOZE = 9 * 60000;

/** Next ring time (ms), or 0. */
function next(o, now = Date.now()) {
  if (o.on === false) return 0;
  let best = 0;
  for (let d = 0; d < 8 && !best; d++) {
    const t = new Date(now); t.setDate(t.getDate() + d); t.setHours(o.h, o.m, 0, 0);
    if (t.getTime() > now && (!o.days || o.days & (1 << t.getDay()))) best = t.getTime();
  }
  return o.snooze > now && (!best || o.snooze < best) ? o.snooze : best;
}

class Waker {
  /** @param o {file, logFile, onRing, onChange} */
  constructor(o) {
    Object.assign(this, { onRing() {}, onChange() {} }, o);
    this.store = makeStore(o.file, []);
    this.logs = makeStore(o.logFile, []);
  }
  find(id) { return this.store.get().find(a => a.id === id); }
  put() { this.store.set(this.store.get()); this.onChange(); }
  list() { return this.store.get().map(({ at, ...a }) => ({ ...a, next: a.on === false ? 0 : at || 0 })); }
  upcoming() { return this.store.get().filter(a => a.on !== false && a.at).map(a => a.at); }

  save(a) {
    if (!a || !(a.h >= 0 && a.h < 24) || !(a.m >= 0 && a.m < 60)) return this.list();
    const L = this.store.get(), o = { ...a, id: a.id || 'w' + Date.now() };
    delete o.next; o.at = next(o);
    const i = L.findIndex(x => x.id === o.id);
    if (i >= 0) L[i] = o; else L.push(o);
    if (o.at) this.log('נקבעה השכמה ל-' + stamp(o.at).slice(0, 11));
    this.put();
    return this.list();
  }
  del(id) { this.store.set(this.store.get().filter(a => a.id !== id)); this.onChange(); return this.list(); }

  snooze(id) { const a = this.find(id); if (!a) return; a.snooze = Date.now() + SNOOZE; a.on = true; a.at = next(a); this.put(); }

  /** Called every second. */
  tick(now = Date.now()) {
    let changed = false;
    for (const a of this.store.get()) {
      if (a.on === false || !a.at || now < a.at) continue;
      const late = now - a.at;
      delete a.snooze;
      if (!a.days) a.on = false;
      a.at = next(a, now); changed = true;
      if (late > LATE) { this.log('ההשכמה פוספסה: המחשב היה כבוי או ישן'); continue; }
      this.log('⏰ ההשכמה הופעלה' + (late > 5000 ? ` (באיחור של ${Math.round(late / 1000)} שניות)` : ''));
      this.onRing({ ...a });
    }
    if (changed) this.put();
  }
  log(t) { this.logs.set([...this.logs.get(), stamp(Date.now()) + '  ' + t].slice(-40)); }
  logText() { return this.logs.get().join('\n'); }
}
function stamp(t) { const d = new Date(t), p = n => String(n).padStart(2, '0'); return `${p(d.getDate())}.${p(d.getMonth() + 1)} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`; }

module.exports = Waker;
module.exports.next = next;
