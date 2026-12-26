const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('alarm', {
  onRing: f => ipcRenderer.on('ring', (e, a) => f(a)),
  ready: () => ipcRenderer.send('alarm', 'ready'),
  stop: () => ipcRenderer.send('alarm', 'stop'),
  snooze: () => ipcRenderer.send('alarm', 'snooze'),
  log: t => ipcRenderer.send('alarm', 'log', String(t)),
});
