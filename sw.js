// App files open from the saved copy at once and refresh in the background; "check for updates" clears the saved copy. Audio/video streams and channel lists always go to the network.
const CACHE='radio-v113';
const SHELL=['./','./index.html','./tv/','./tv/index.html','./player/','./player/index.html','./movies/','./movies/index.html','./movies.json','./theme.js','./i18n.js','./world.js','./subs.js','./box/','./box/index.html','./box/box.js','./box/data.js','./manifest.webmanifest','./epg.json','./appicon-192.png','./appicon-512.png'];
const LIBS=/^https:\/\/(cdn\.jsdelivr\.net\/npm\/hls\.js@|fonts\.googleapis\.com\/|fonts\.gstatic\.com\/)/;
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL)).catch(()=>{}));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)))));self.clients.claim()});
self.addEventListener('fetch',e=>{
  const req=e.request,u=new URL(req.url);
  if(req.method!=='GET')return;
  if(u.searchParams.has('fresh'))return; // theme.js asks for the published version: straight to the network
  if(LIBS.test(req.url)){ // pinned libraries and fonts: cache first
    e.respondWith(caches.match(req).then(hit=>hit||fetch(req).then(r=>{const c=r.clone();caches.open(CACHE).then(x=>x.put(req,c));return r})));return}
  if(u.origin!==location.origin||u.pathname.includes('/__appfile/'))return; // epg.json, movies.json and music.json included: saved copy opens at once, fresh copy loads in the background
  // app pages and files: the saved copy opens at once (no white screen when coming back to the app),
  // and a fresh copy is fetched in the background for next time. With nothing saved yet, the network is used.
  e.respondWith(caches.open(CACHE).then(cache=>cache.match(req,{ignoreSearch:true}).then(hit=>{
    const net=fetch(req,{cache:'no-cache'}).then(r=>{if(r.ok)cache.put(req,r.clone());return r});
    if(hit){e.waitUntil(net.catch(()=>{}));return hit}
    return net.catch(()=>cache.match('./index.html'));
  })));
});
