const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), os = require('os'), path = require('path');
const Waker = require('../src/waker'), tasks = require('../src/tasks');
const at = (...a) => new Date(...a).getTime(), make = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'mc-wake-')), rang = []; const w = new Waker({ file: d + '/a.json', logFile: d + '/l.json', onRing: a => rang.push(a) }); return { w, rang }; };

test('next ring: today, tomorrow, chosen days, snooze', () => {
  const sat = at(2026, 11, 26, 9, 0);  // a Saturday
  assert.equal(Waker.next({ h: 9, m: 30, days: 0 }, sat), at(2026, 11, 26, 9, 30));
  assert.equal(Waker.next({ h: 7, m: 0, days: 0 }, sat), at(2026, 11, 27, 7, 0));
  assert.equal(Waker.next({ h: 7, m: 0, days: 31 }, sat), at(2026, 11, 27, 7, 0));
  assert.equal(Waker.next({ h: 7, m: 0, days: 62 }, sat), at(2026, 11, 28, 7, 0));
  assert.equal(Waker.next({ h: 7, m: 0, days: 64 }, sat), at(2027, 0, 2, 7, 0));
  assert.equal(Waker.next({ h: 7, m: 0, days: 31, snooze: sat + 540000 }, sat), sat + 540000);
  assert.equal(Waker.next({ h: 7, m: 0, days: 31, on: false }, sat), 0);
});
test('rings once, turns itself off, snoozes, and skips what is long past', () => {
  const { w, rang } = make(), d = new Date(Date.now() - 120000);
  w.save({ h: d.getHours(), m: d.getMinutes(), days: 0, name: 'x', urls: [] });
  const a = w.store.get()[0], t = a.at;
  w.tick(t - 1); assert.equal(rang.length, 0); w.tick(t); w.tick(t + 1000); assert.equal(rang.length, 1); assert.equal(w.list()[0].on, false);
  w.snooze(a.id); assert.equal(w.list()[0].on, true); assert.ok(Math.abs(w.list()[0].next - Date.now() - 540000) < 2000);
  w.tick(Date.now() + 541000); assert.equal(rang.length, 2); assert.equal(w.list()[0].on, false);
  w.save({ h: d.getHours(), m: d.getMinutes(), days: 127, name: 'y', urls: [] });
  const b = w.store.get()[1]; w.tick(b.at + 3600e3); assert.equal(rang.length, 2); assert.match(w.logText(), /פוספסה/); assert.ok(b.at > t);
  assert.equal(w.save({ h: 99, m: 0 }).length, 2);
});
test('Windows timer: a minute before, soonest first', () => {
  const now = at(2026, 11, 26, 9, 0);
  assert.deepEqual(tasks.times([now + 600000, now + 120000, now + 600000, now - 5], now), [now + 60000, now + 540000]);
  const x = tasks.xml('C:\\A & B\\m.exe', '--timer', [now]);
  assert.match(x, /<StartBoundary>2026-12-26T09:00:00</); assert.match(x, /A &amp; B/); assert.match(x, /<WakeToRun>true/);
});
