// One Windows Task Scheduler entry that wakes the computer from sleep and starts the app a minute before the next alarms
// and recordings. This is what makes them work after the app was closed or the computer restarted.
const fs = require('fs'), os = require('os'), path = require('path'), { execFile } = require('child_process');
const NAME = 'MediaCenterTimer', EARLY = 60000;

const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** Local wall-clock time, the way Task Scheduler wants it. */
const local = t => { const d = new Date(t); return new Date(t - d.getTimezoneOffset() * 60000).toISOString().slice(0, 19); };

/** The next start times: soonest first, no doubles, up to 20, always in the future. */
function times(list, now = Date.now()) { return [...new Set(list.filter(t => t > now + 5000).map(t => Math.max(t - EARLY, now + 5000)))].sort((a, b) => a - b).slice(0, 20); }

function xml(exe, args, at) {
  return `<?xml version="1.0" encoding="UTF-16"?>
<Task version="1.2" xmlns="http://schemas.microsoft.com/windows/2004/02/mit/task">
  <RegistrationInfo><Description>Media Center: alarms and scheduled recordings</Description></RegistrationInfo>
  <Triggers>${at.map(t => `<TimeTrigger><StartBoundary>${local(t)}</StartBoundary><Enabled>true</Enabled></TimeTrigger>`).join('')}</Triggers>
  <Principals><Principal id="Author"><LogonType>InteractiveToken</LogonType><RunLevel>LeastPrivilege</RunLevel></Principal></Principals>
  <Settings>
    <MultipleInstancesPolicy>Parallel</MultipleInstancesPolicy>
    <DisallowStartIfOnBatteries>false</DisallowStartIfOnBatteries>
    <StopIfGoingOnBatteries>false</StopIfGoingOnBatteries>
    <AllowHardTerminate>false</AllowHardTerminate>
    <StartWhenAvailable>true</StartWhenAvailable>
    <WakeToRun>true</WakeToRun>
    <ExecutionTimeLimit>PT0S</ExecutionTimeLimit>
    <Priority>5</Priority>
  </Settings>
  <Actions Context="Author"><Exec><Command>${esc(exe)}</Command><Arguments>${esc(args)}</Arguments></Exec></Actions>
</Task>`;
}

const run = a => new Promise(ok => execFile('schtasks.exe', a, { windowsHide: true }, (e, out, err) => ok({ ok: !e, text: String(out || '') + String(err || '') })));

let last = '', busy = Promise.resolve();
/** Makes the Windows entry match the given times. Returns false when Windows refused. */
function sync(list, exe, args) {
  if (process.platform !== 'win32') return Promise.resolve(true);
  return busy = busy.then(async () => {
    const at = times(list), key = at.join();
    if (key === last) return true;
    let r;
    if (!at.length) { r = await run(['/Delete', '/TN', NAME, '/F']); last = key; return true; }
    const f = path.join(os.tmpdir(), `media-center-${process.pid}.xml`);
    fs.writeFileSync(f, '\ufeff' + xml(exe, args, at), 'utf16le');
    r = await run(['/Create', '/TN', NAME, '/XML', f, '/F']);
    fs.rmSync(f, { force: true });
    if (r.ok) last = key; else console.error('schtasks', r.text);
    return r.ok;
  }).catch(e => { console.error('schtasks', e.message); return false; });
}
module.exports = { sync, times, xml, NAME };
