# מרכז המדיה לווינדוס

An Electron app that shows the pages from the site (`/radio/`, `/radio/tv/`, `/radio/player/`) and gives them what a browser can't do, through the same `window.RadioTVApp` bridge the Android app has.

- `src/main.js` window, tray, bridge, updates · `src/recorder.js` recording (HLS to mp4) · `src/waker.js`, `src/alarm.*` alarm clock · `src/tasks.js` wakes the computer with Task Scheduler · `src/tv.js` LG (webOS) and DLNA · `src/volume.js` Windows volume for the alarm
- Run: `npm ci && npm start`. Test: `npm test`, `node test/e2e.js <folder with the site>`
- Release: raise `version` in package.json and push to `windows-app`. The build makes a draft release; publishing the draft updates everyone (electron-updater reads the latest release).
