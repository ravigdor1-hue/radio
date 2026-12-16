// Always tries the network first so updates show up right away; if the network takes over 3 seconds,
// the saved copy opens instead (no white screen). Audio/video streams and channel lists always go to the network.
const CACHE='radio-v21';
const SHELL=['./','./index.html','./tv/','./tv/index.html','./player/','./player/index.html','./theme.js','./manifest.webmanifest','./tvicon-192.png','./tvicon-512.png'];
const LIBS=/^https:\/\/(cdn\.jsdelivr\.net\/npm\/hls\.js@|fonts\.googleapis\.com\/|fonts\.gstatic\.com\/)/;
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL)).catch(()=>{}));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)))));self.clients.claim()});
self.addEventListener('fetch',e=>{
  const req=e.request,u=new URL(req.url);
  if(req.method!=='GET')return;
  if(LIBS.test(req.url)){ // pinned libraries and fonts: cache first
    e.respondWith(caches.match(req).then(hit=>hit||fetch(req).then(r=>{const c=r.clone();caches.open(CACHE).then(x=>x.put(req,c));return r})));return}
  if(u.origin!==location.origin||u.pathname.endsWith('/epg.json'))return;
  // app pages and files: fresh from the network, but if it takes over 3 seconds show the saved copy
  e.respondWith(caches.open(CACHE).then(cache=>{
    const net=fetch(req,{cache:'no-cache'}).then(r=>{if(r.ok)cache.put(req,r.clone());return r});
    const slow=new Promise(ok=>setTimeout(ok,3000)).then(()=>cache.match(req,{ignoreSearch:true})).then(hit=>hit||net);
    return Promise.race([net,slow]).catch(()=>cache.match(req,{ignoreSearch:true}).then(hit=>hit||caches.match('./index.html')));
  }));
});
