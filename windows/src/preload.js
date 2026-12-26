// The bridge between the Media Center pages and this app. Same names as in the Android app, so the pages work with both.
const { contextBridge, ipcRenderer } = require('electron');

if (location.origin === ipcRenderer.sendSync('origin')) {
  // first run on a Hebrew or Israeli computer: the pages are in Hebrew (otherwise they follow the computer's language)
  try { if (!localStorage.getItem('app.lang') && ipcRenderer.sendSync('hebrew')) localStorage.setItem('app.lang', 'he'); } catch {}
  const call = (name, ...a) => ipcRenderer.sendSync('call', name, a);
  const names = ipcRenderer.sendSync('names');
  const api = {};
  for (const n of names) api[n] = (...a) => call(n, ...a);

  // Speakers of this computer (wired, built in, Bluetooth), for the alarm. The page asks at once, so the list is kept ready.
  let spk = [];
  const load = async () => {
    try {
      const l = await navigator.mediaDevices.enumerateDevices();
      spk = [...new Set(l.filter(d => d.kind === 'audiooutput' && !['default', 'communications'].includes(d.deviceId) && d.label).map(d => d.label))].map(n => ({ addr: n, name: n }));
    } catch {}
  };
  load();
  navigator.mediaDevices.addEventListener('devicechange', load);
  api.btList = () => JSON.stringify(spk);
  contextBridge.exposeInMainWorld('RadioTVApp', api);
}
