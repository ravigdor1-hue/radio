// The TV-box screen: live TV, radio, films and music, driven only by a remote.
// Keys arrive in key(name,down,repeat): from the Android app (window.boxKey) or from a keyboard in a browser.
// Favourites, films in progress and broken links are kept under the same names as on the phone pages (tv.*, radio.*, mv.*).
(function(){
'use strict';
var D=window.BOX,APP=window.RadioTVApp||null;
function $(id){return document.getElementById(id)}
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return '&#'+c.charCodeAt(0)+';'})}
// The app keeps a copy of what is saved, in case the page's own storage is lost (see the top of theme.js)
var KV={};try{if(APP&&APP.kvAll)KV=JSON.parse(APP.kvAll()||'{}')}catch(e){}
function get(k,d){var s=null;try{s=localStorage.getItem(k)}catch(e){}if(s===null&&KV[k]!==undefined)s=KV[k];if(s===null)return d;try{var x=JSON.parse(s);return x===null?d:x}catch(e){return d}}
function put(k,v){var s=JSON.stringify(v);try{localStorage.setItem(k,s)}catch(e){}if(APP&&APP.kvSet&&!/^(tv\.health|box\.epg)/.test(k))try{APP.kvSet(k,s)}catch(e){}}
function hm(t){return new Date(t).toLocaleTimeString('he-IL',{hour:'2-digit',minute:'2-digit'})}
function clock(s){s=Math.max(0,Math.floor(s||0));var h=Math.floor(s/3600),m=Math.floor(s/60)%60,x=s%60;return (h?h+':'+(m<10?'0':''):'')+m+':'+(x<10?'0':'')+x}
function toast(t){var el=$('toast');el.textContent=t;el.hidden=false;clearTimeout(toast.t);toast.t=setTimeout(function(){el.hidden=true},3200)}
function getText(u,ms){var c=window.AbortController?new AbortController():null,t=setTimeout(function(){if(c)c.abort()},ms||15000);
  return fetch(u,c?{signal:c.signal}:{}).then(function(r){if(!r.ok)throw new Error(r.status);return r.text()}).then(function(x){clearTimeout(t);return x},function(e){clearTimeout(t);throw e})}
function getJson(u,ms){return getText(u,ms).then(JSON.parse)}
function uniq(L,f){var s={};return L.filter(function(x){var k=f(x);return s[k]?false:(s[k]=1)})}

/* ---------- channels ---------- */
var REPO='https://raw.githubusercontent.com/iptv-org/iptv/';
var httpOk=!!APP||location.protocol!=='https:';
var israel=[],byCC={},world=null,alts=get('tv.alts',{}),favs=get('tv.favs',[]),recent=get('tv.recent',[]),health=get('tv.health',{});
// The numbers people know; the rest are numbered from 101 in the order of the list
var NUM={'כאן 11':11,'קשת 12':12,'רשת 13':13,'עכשיו 14':14,'i24NEWS עברית':15,'ערוץ הכנסת':99,'כאן חינוכית':23,'מכאן 33':33,'ערוץ 9':9,'ערוץ 24':24,'ספורט 5':55,'ספורט 5+':56,'ספורט 5 לייב':57,'ספורט 5 גולד':58,'ספורט 5 סטארס':59,'ONE':60,'ONE 2':61,'Comedy Channel':16};
function ilKey(n){return n.replace(/\s*\(Israel\)\s*/,' ').trim()}
var dn=null;try{dn=new Intl.DisplayNames(['he'],{type:'region'})}catch(e){}
var FALL={us:'ארצות הברית',uk:'בריטניה',fr:'צרפת',de:'גרמניה',it:'איטליה',es:'ספרד',ru:'רוסיה',ua:'אוקראינה'};
function cname(cc){try{if(dn)return dn.of(cc==='uk'?'GB':cc.toUpperCase())}catch(e){}return FALL[cc]||cc.toUpperCase()}
function catHe(c){return D.CAT[c]||c||''}
function title(c){return c.he||c.name}
function parse(text,cc0){var out=[],cur=null;
  text.split('\n').forEach(function(raw){var l=raw.trim();
    if(l.indexOf('#EXTINF')===0){
      var a=function(k){return (l.match(new RegExp(k+'="([^"]*)"'))||[])[1]||''},i=l.lastIndexOf('",'),name=i<0?l.slice(l.indexOf(',')+1):l.slice(i+2),id=a('tvg-id');
      cur={id:id,logo:a('tvg-logo'),cats:(a('group-title')||'Undefined').split(';'),cc:cc0||((id.match(/\.([a-z]{2})@/i)||[])[1]||'').toLowerCase(),
        q:(name.match(/\((\d{3,4}p)\)/)||[])[1]||'',notFull:/\[Not 24\/7\]/i.test(name),name:name.replace(/\s*\(\d{3,4}p\)/g,'').replace(/\s*\[[^\]]*\]/g,'').trim()}}
    else if(cur&&l&&l[0]!=='#'){cur.url=l;if(httpOk||l.indexOf('http:')!==0)out.push(cur);cur=null}});
  return uniq(out,function(c){return c.url})}
function sortIL(L){var at={};D.IL.forEach(function(x,i){at[x[0]]=[x[1],i]});
  L.forEach(function(c){var m=at[ilKey(c.name)]||at[c.name];c.rank=m?m[1]:999;if(m)c.he=m[0]});
  L.sort(function(a,b){return a.rank-b.rank||a.name.localeCompare(b.name)});
  var n=101;L.forEach(function(c){c.no=NUM[c.he||c.name]||n++});return L}
function loadIsrael(){
  return getText(REPO+'gh-pages/countries/il.m3u',9000).then(function(t){var L=sortIL(parse(t,'il'));if(!L.length)throw 0;israel=L;if(get('tv.ilList','')!==t)put('tv.ilList',t)})
   .catch(function(){if(!israel.length)israel=sortIL(parse(get('tv.ilList','')||'','il'));setTimeout(loadIsrael,20000)})
   .then(function(){if(!Object.keys(alts).length||!loadIsrael.a){loadIsrael.a=1;loadAlts()}changed()})}
// more addresses of the same channel
function loadAlts(){getText(REPO+'master/streams/il.m3u').then(function(t){var id=null,got={};
  t.split('\n').forEach(function(raw){var l=raw.trim();if(l.indexOf('#EXTINF')===0)id=(l.match(/tvg-id="([^"]*)"/)||[])[1]||null;else if(id&&l&&l[0]!=='#'){(got[id]=got[id]||[]).push(l);id=null}});
  if(Object.keys(got).length){alts=got;put('tv.alts',got)}}).catch(function(){})}
function sources(c){var L=uniq([c.url].concat(alts[c.id]||[]).filter(function(u){return u&&(httpOk||u.indexOf('http:')!==0)}),String),p=D.PREFER[c.id];
  if(p){p=new RegExp(p);L.sort(function(a,b){return p.test(b)-p.test(a)})}return L.length?L:[c.url]}
function same(a,b){return !!a&&!!b&&a.url===b.url}
function known(c){for(var i=0;i<israel.length;i++)if(israel[i].url===c.url||c.id&&israel[i].id===c.id&&israel[i].name===c.name)return israel[i];return c}
function slim(c){return {id:c.id,name:c.name,he:c.he,logo:c.logo,cats:c.cats,cc:c.cc,url:c.url,q:c.q,notFull:c.notFull}}
function dead(c){var h=health[c.url];return c.cc!=='il'&&!!h&&!h[0]&&Date.now()-h[1]<(h[2]?216e5:1728e5)}
function mark(c,ok){health[c.url]=[ok?1:0,Date.now()];var k=Object.keys(health);if(k.length>600)k.sort(function(a,b){return health[a][1]-health[b][1]}).slice(0,k.length-600).forEach(function(x){delete health[x]});put('tv.health',health)}
function isFav(k,x){return (k==='tv'?favs:rfavs).some(function(f){return k==='tv'?f.url===x.url:f.id===x.id})}
function toggleFav(k,x){var on=isFav(k,x);
  if(k==='tv'){favs=on?favs.filter(function(f){return f.url!==x.url}):favs.concat(slim(x));put('tv.favs',favs)}
  else{rfavs=on?rfavs.filter(function(f){return f.id!==x.id}):rfavs.concat(x);put('radio.favs',rfavs)}
  toast((on?'הוסר מהמועדפים: ':'★ נוסף למועדפים: ')+title(x))}

/* ---------- radio ---------- */
var R=D.RADIO,rfavs=get('radio.favs',[]);
var RB=['https://de1.api.radio-browser.info','https://fi1.api.radio-browser.info','https://de2.api.radio-browser.info'];
function rb(path){var i=0;function next(){return i>=RB.length?Promise.reject(new Error('net')):getJson(RB[i++]+path,9000).catch(next)}return next()}
function fromRB(s){return {id:'rb:'+s.stationuuid,name:s.name.trim(),fq:'',logo:s.favicon||'',country:s.country,tags:(s.tags||'').split(',').slice(0,2).join(', '),urls:[s.url_resolved||s.url],uuid:s.stationuuid}}

/* ---------- what is on now ---------- */
var guide={},chanAt={};
function loadGuide(){getJson('../epg.json').then(function(j){if(!j||!j.channels)return;for(var k in j.channels)guide[k]=j.channels[k].programmes||[];refreshNow()}).catch(function(){})}
function freeId(c){var m=/^(\w+)\.il(@|$)/.exec(c.id||'');return m&&D.FREE_IDS[m[1]]}
function shardKey(c){var m=/^https?:\/\/jmp2\.uk\/((?:plu|stvp)-[^.\/?]+)/.exec(c.url||'');return m?m[1]:freeId(c)?'free-'+freeId(c):null}
function gKey(c){if(!c)return null;if(!c.cc||c.cc==='il')for(var k in D.EPG_HE)if(guide[k]&&(D.EPG_HE[k]===c.he||D.EPG_HE[k]===c.name))return k;var s=shardKey(c);return s&&guide[s]?s:null}
function progs(c){var L=guide[gKey(c)]||[],t=Date.now();return L.filter(function(p){return p.e>t&&p.t})}
function nowOn(c){var p=progs(c)[0];return p&&p.s<=Date.now()?p:null}
// channels that are not in epg.json: only when they are opened
function loadChan(c){var k=shardKey(c),t=Date.now();if(!k||t-(chanAt[k]||0)<6e5||progs(c).length>2)return;chanAt[k]=t;
  var iso=function(x){return encodeURIComponent(new Date(x).toISOString().slice(0,16)+'Z')},h=0,p;
  if(k.indexOf('free-')===0)p=getJson('https://web.freetv.tv/api/products/lives/programmes?liveId[]='+k.slice(5)+'&since='+iso(t-216e5)+'&till='+iso(t+108e6)+'&lang=HEB&platform=BROWSER')
    .then(function(a){return (Array.isArray(a)?a:[]).filter(function(x){return x.since&&x.till}).map(function(x){return {t:x.title||'',s:Date.parse(x.since),e:Date.parse(x.till)}}).sort(function(x,y){return x.s-y.s})});
  else{for(var i=0;i<k.length;i++)h=(h*31+k.charCodeAt(i))>>>0;
    p=getJson('https://raw.githubusercontent.com/ravigdor1-hue/radio/guide-data/g/'+(h%64)+'.json').then(function(j){return (j.c[k]||[]).map(function(x){return {t:x[2],s:x[0]*6e4,e:x[1]*6e4}})})}
  p.then(function(L){if(L.length){guide[k]=L;refreshNow()}}).catch(function(){})}

/* ---------- playing ----------
   cur = {t:'tv'|'radio'|'film'|'song', x:the item, L:its list (for ▲▼), g:name of the list, ep:episode} */
var v=$('v'),a=$('a'),cur=null,hls=null,run=0,wdT=0,reT=0,tries=0,wasLive=false,srcs=[],si=0,yt=null,ys=-1,yT=0,yD=0,yR=0,state='',away=false,sleepAt=0,sleepT=0;
function med(){return cur&&cur.t==='radio'||cur&&cur.t==='song'&&!yt?a:v}
function live(){return !!cur&&(cur.t==='tv'||cur.t==='radio')}
var waT=0;
function wipe(){run++;clearTimeout(wdT);clearTimeout(waT);clearTimeout(reT);if(hls){hls.destroy();hls=null}
  [v,a].forEach(function(m){m.pause();m.removeAttribute('src');m.load()});if(yt){yt.remove();yt=null}$('yt').hidden=true;ys=-1;yT=yD=0}
function stop(){keepPos();wipe();cur=null;setState('');$('aud').hidden=true;msg('')}
function msg(t,sub,spin){var m=$('msg');m.hidden=!t;m.innerHTML=t?'<div>'+(spin?'<div class="spin"></div>':'')+'<b dir="auto">'+esc(t)+'</b>'+(sub?'<span>'+esc(sub)+'</span>':'')+'</div>':''}
function setState(s){state=s;if(APP&&APP.keepScreen)try{APP.keepScreen(s==='play'||s==='load')}catch(e){}if(!$('osd').hidden)drawOsd()}
function playing(){return yt?ys===1||ys===3:!med().paused}

function start(c){ // c = cur-like
  var again=cur&&cur.t===c.t&&(c.t==='tv'?same(cur.x,c.x):c.x.id&&cur.x.id===c.x.id&&cur.ep===c.ep);
  keepPos();wipe();cur=c;if(!again)wasLive=false;tries=0;clearTimeout(zapT);
  $('aud').hidden=!(c.t==='radio'||c.t==='song');if(!$('aud').hidden)drawAud();
  if(c.t==='tv'){recent=[slim(c.x)].concat(recent.filter(function(r){return r.url!==c.x.url})).slice(0,30);put('tv.recent',recent);put('box.last',slim(c.x));loadChan(c.x);srcs=sources(c.x);si=0;tryTv()}
  else if(c.t==='radio'){put('radio.last',c.x);srcs=(c.x.urls||[]).slice();si=0;c.x.looked=false;tryRadio()}
  else playFile();
  osd()}
/* smooth before sharp: maxH = the tallest picture this box gets. 0 = no limit */
var pic=get('box.pic','auto'),auto=get('box.cap2',null),stalls=[],stallN=0;
if(auto&&Date.now()-auto[1]>6048e5)auto=null; // tried again after a week
function maxH(){return pic==='auto'?auto?auto[0]:0:+pic}
function limit(){var m=Math.min(maxH()||1e4,Math.max(480,innerHeight*(window.devicePixelRatio||1)*1.1)),L=hls&&hls.levels||[],c=-1;if(!hls)return;if(L.length>1){c=0;L.forEach(function(l,i){if(!l.height||l.height<=m)c=Math.max(c,i)});if(c===L.length-1)c=-1}hls.autoLevelCapping=c}
function lower(h){if(pic!=='auto'||h>=(maxH()||1e4))return;auto=[h,Date.now()];put('box.cap2',auto);limit()}
// one size down, but never by itself below about 480 lines: on a TV that is a blur
function down(){var L=hls&&hls.levels||[],i=hls?hls.currentLevel:-1;if(i>0&&L[i]&&L[i-1].height>=480&&L[i-1].height<L[i].height)lower(L[i-1].height)}
// a picture that stops again and again
function stalled(){var t=Date.now();stallN++;stalls=stalls.filter(function(x){return t-x<12e4}).concat(t);if(stalls.length>=3){stalls=[];down()}}
// the box can't draw this size in time: over a quarter of the frames lost, twice in a row. Not counted while a menu covers the picture or right after the start
var playAt=0,q0=null,lost=0;
setInterval(function(){var q=v.getVideoPlaybackQuality&&v.getVideoPlaybackQuality();
  if(!q||mode!=='play'||!cur||cur.t!=='tv'||state!=='play'||away||Date.now()-playAt<8000){q0=null;lost=0;return}
  if(q0){var n=q.totalVideoFrames-q0[0],d=q.droppedVideoFrames-q0[1];if(n>50&&d>n/4){if(++lost>=2){lost=0;down()}}else lost=0}
  q0=[q.totalVideoFrames,q.droppedVideoFrames]},5000);
function go(m){setState('load');var id=run,p=m.play();if(p&&p.catch)p.catch(function(e){if(id!==run||!e||e.name!=='NotAllowedError')return;
  // a browser that wants a touch before it lets sound out (the Android app doesn't)
  m.muted=true;m.play().catch(function(){});toast('הדפדפן התחיל בלי קול. לחצו על מקש כלשהו.')})}
function hlsOn(u,m,bad){var H=window.Hls,id=run;
  if(H&&H.isSupported()&&!/\.(mp4|webm|mp3|aac)(\?|$)/i.test(u)){
    hls=new H({maxBufferLength:20,maxMaxBufferLength:40,maxBufferSize:3e7,backBufferLength:20,abrBandWidthUpFactor:.6,manifestLoadingMaxRetry:1,levelLoadingMaxRetry:2});var h=hls,med1=0;
    h.on(H.Events.ERROR,function(e,d){if(!d.fatal||id!==run)return;if(d.type===H.ErrorTypes.MEDIA_ERROR&&med1++<2){h.recoverMediaError();return}bad()});
    h.on(H.Events.MANIFEST_PARSED,function(){if(id===run)limit()});
    h.loadSource(u);h.attachMedia(m)}
  else m.src=u;
  go(m)}
function tryTv(){var c=cur.x,id;wipe();id=run;msg(title(c),tries?'מתחבר מחדש…':'טוען…',true);
  var bad=function(){if(id===run)failTv()};wdT=setTimeout(bad,15000);hlsOn(srcs[si],v,bad)}
function online(){return navigator.onLine===false?Promise.resolve(false):getText('../manifest.webmanifest?fresh='+Date.now(),6000).then(function(){return true},function(){return false})}
function failTv(){var c=cur.x;clearTimeout(wdT);
  if(++si<srcs.length){tryTv();return}
  si=0;wipe();var id=run;setState('load');
  online().then(function(up){if(id!==run||!cur)return;
    if(!up){msg('אין חיבור לאינטרנט','השידור יחזור לבד כשהחיבור יחזור.',true);tries++;reT=setTimeout(function(){if(id===run)tryTv()},5000);return}
    if(wasLive&&tries<8){msg('השידור נקטע','מתחבר מחדש…',true);tries++;reT=setTimeout(function(){if(id===run)tryTv()},Math.min(30,2*tries*tries)*1000);return}
    mark(c,false);setState('bad');msg('הערוץ לא זמין כרגע','לחצו ▲ או ▼ למעבר לערוץ אחר')})}
function tryRadio(){var s=cur.x,id;wipe();id=run;setState('load');drawAud('מתחבר…');
  var bad=function(){if(id!==run)return;si++;tryRadio()};
  if(si<srcs.length){wdT=setTimeout(bad,10000);if(/\.m3u8(\?|$)/i.test(srcs[si]))hlsOn(srcs[si],a,bad);else{a.src=srcs[si];go(a)}return}
  if(!s.looked){s.looked=true;var q=s.q||s.name,cc=s.cc||(s.q?'IL':'');
    rb('/json/stations/search?name='+encodeURIComponent(q)+(cc?'&countrycode='+cc:'')+'&hidebroken=true&order=clickcount&reverse=true&limit=6').then(function(r){return r.map(function(x){return x.url_resolved||x.url})},function(){return []})
     .then(function(L){if(id!==run)return;L.forEach(function(u){if(u&&srcs.indexOf(u)<0&&(httpOk||u.indexOf('http:')!==0))srcs.push(u)});if(si<srcs.length)tryRadio();else retryRadio(id)});return}
  retryRadio(id)}
function retryRadio(id){if(wasLive&&tries<20||!tries&&navigator.onLine===false){tries++;drawAud('השידור נקטע. מתחבר מחדש…');reT=setTimeout(function(){if(id===run){si=0;tryRadio()}},Math.min(30,2*tries)*1000)}
  else{setState('bad');drawAud('התחנה לא זמינה כרגע. לחצו ▲ או ▼ לתחנה אחרת')}}
[v,a].forEach(function(m){
  m.addEventListener('playing',function(){if(!cur||m!==med())return;clearTimeout(wdT);clearTimeout(waT);msg('');if(state!=='play')playAt=Date.now();setState('play');if(!live())return;
    wasLive=true;if(cur.t==='tv')mark(cur.x,true);else drawAud();var id=run;setTimeout(function(){if(id===run)tries=0},20000)});
  m.addEventListener('pause',function(){if(cur&&m===med()&&m.getAttribute('src')!==null||cur&&m===med()&&hls)if(!m.ended){setState('pause');keepPos()}});
  m.addEventListener('waiting',function(){if(!cur||m!==med())return;if(!live()){setState('load');return}
    // a live picture that stopped: say so, instead of a frozen picture with no word
    if(cur.t==='tv'&&state==='play'&&!m.seeking&&!away){var id=run;clearTimeout(waT);waT=setTimeout(function(){if(id===run&&m.readyState<3&&!m.paused){stalled();msg('רגע, ממשיך…','',true)}},1500)}});
  m.addEventListener('error',function(){if(!cur||m!==med()||hls||!m.getAttribute('src'))return;
    if(cur.t==='tv')failTv();else if(cur.t==='radio'){si++;tryRadio()}else songOrFilmBad()});
  m.addEventListener('ended',function(){if(!cur||m!==med())return;if(cur.t==='radio'){si=0;tryRadio()}else if(cur.t==='tv')failTv();else over()})});
// no error and no progress: after 7 seconds jump to where the broadcast is now, after 15 connect again
var lt=-1,lat=Date.now(),nudged=false;
setInterval(function(){var m=med();if(!cur||!live()||state!=='play'||m.paused||m.currentTime!==lt||away){lt=m.currentTime;lat=Date.now();nudged=false;return}
  var d=Date.now()-lat;
  if(d>7000&&!nudged&&cur.t==='tv'&&hls){nudged=true;hls.startLoad();var e=hls.liveSyncPosition;if(e&&e>m.currentTime+1)try{m.currentTime=e}catch(x){}lt=m.currentTime;return}
  if(d>15000){lat=Date.now();nudged=false;if(cur.t==='tv'){si=srcs.length;failTv()}else{si=0;tryRadio()}}},1000);

/* films and songs: a file, or YouTube's own player */
var pos=get('mv.pos',{}),lastEp=get('mv.last',{}),saved=get('mv.saved',[]),mvBad=get('mv.bad',{}),muBad=get('box.muBad',{});
function unit(){return cur&&(cur.ep||cur.x)}
function playFile(){var u=unit(),p=pos[u.id],film=cur.t==='film',at=film&&p&&p[0]>10&&p[0]<p[1]-30?Math.floor(p[0]):0;
  setState('load');msg(film?cur.x.n:'','טוען…',true);if(!film)msg('');
  if(film&&cur.x.eps){lastEp[cur.x.id]=u.id;put('mv.last',lastEp)}
  if(u.yt){var f=document.createElement('iframe'),id=run;f.allow='autoplay; encrypted-media';f.tabIndex=-1;f.title='YouTube';
    f.src='https://www.youtube-nocookie.com/embed/'+u.yt+'?autoplay=1&controls=0&disablekb=1&fs=0&iv_load_policy=3&playsinline=1&enablejsapi=1&rel=0&hl=iw'+(film?'&cc_lang_pref=iw&cc_load_policy=1':'')+(at?'&start='+at:'')+'&origin='+encodeURIComponent(location.origin);
    f.onload=function(){if(f.contentWindow)f.contentWindow.postMessage(JSON.stringify({event:'listening',id:1,channel:'widget'}),'*')};
    ytSize(f);yt=f;yR=0;$('yt').hidden=false;$('yt').appendChild(f);$('aud').hidden=true;
    wdT=setTimeout(function(){if(id===run&&ys<0)ytBad()},25000);return}
  var m=med();if(at)m.addEventListener('loadedmetadata',function f(){m.removeEventListener('loadedmetadata',f);m.currentTime=at});
  m.src=u.v||'https://archive.org/download/'+u.u;go(m)}
// YouTube picks the picture size by the size of its window. Full HD there is often too much for a box,
// so its window is 720 (or less) and is stretched over the screen
function ytSize(f){var h=pic==='auto'?Math.min(720,maxH()||720):+pic||0,k=h?h/(innerHeight*(window.devicePixelRatio||1)):1;if(k>=1)return;k=Math.max(k,.3);
  f.style.width=f.style.height=k*100+'%';f.style.transformOrigin='0 0';f.style.transform='scale('+1/k+')'}
function ytDo(f,args){if(yt&&yt.contentWindow)yt.contentWindow.postMessage(JSON.stringify({event:'command',func:f,args:args||[]}),'*')}
addEventListener('message',function(e){if(!yt||e.source!==yt.contentWindow)return;var d;try{d=JSON.parse(e.data)}catch(x){return}
  if(d.event==='onError'){ytBad(+d.info);return}
  if(d.event==='onReady')ytDo('playVideo');
  var i=d.info||{};if(typeof i.currentTime==='number')yT=i.currentTime;if(i.duration)yD=i.duration;
  if(typeof i.playerState==='number'&&i.playerState!==ys){ys=i.playerState;
    if(ys===1){clearTimeout(wdT);msg('');muFails=0;setState('play')}else if(ys===2){keepPos();setState('pause')}else if(ys===3)setState('load');else if(ys===0)over();
    else if(ys===5&&yR++<3)ytDo('playVideo')}});
var muFails=0;
// YouTube gives the same error for a removed video and for a passing refusal, so a video leaves the list only when it fails again later
function twice(y){var o=get('box.once',{}),t=Date.now(),w=o[y];if(w&&t-w>6e5)return true;if(!w){for(var k in o)if(t-o[k]>2592e6)delete o[k];o[y]=t;put('box.once',o)}return false}
function ytBad(code){console.log('youtube error',code,unit().yt);var u=unit();if((code===100||code===101||code===150)&&twice(u.yt)){if(cur.t==='film'){mvBad[u.yt]=Date.now();put('mv.bad',mvBad)}else{muBad[u.yt]=Date.now();put('box.muBad',muBad)}}songOrFilmBad()}
function songOrFilmBad(){if(cur.t==='song'&&++muFails<6&&step(1,true))return;
  wipe();setState('bad');msg(cur.t==='song'?'השיר לא זמין כרגע':'הסרטון לא זמין כרגע','לחצו על "חזור" ובחרו משהו אחר')}
function over(){if(cur.t==='song'){if(!step(1,true))back()}else{pos[unit().id]=[1,1,Date.now()];put('mv.pos',pos);if(!step(1,true)){stop();openHome()}}}
function time(){return yt?[yT,yD]:[med().currentTime||0,isFinite(med().duration)?med().duration:0]}
function keepPos(){if(!cur||cur.t!=='film')return;var t=time(),u=unit();if(!(t[0]>5&&t[1]))return;pos[u.id]=[Math.round(t[0]),Math.round(t[1]),Date.now()];
  var k=Object.keys(pos);if(k.length>300)k.sort(function(x,y){return pos[x][2]-pos[y][2]}).slice(0,k.length-300).forEach(function(x){delete pos[x]});put('mv.pos',pos)}
setInterval(function(){if(cur&&cur.t==='film'&&state==='play')keepPos()},20000);
function toggle(on){if(!cur)return;var p=playing();if(on===p)return;
  if(state==='bad'){start(cur);return}
  if(yt)ytDo(p?'pauseVideo':'playVideo');
  else if(p)med().pause();
  else if(cur.t==='radio'){si=0;tryRadio()}
  else med().play().catch(function(){});
  osd()}

/* ▲▼ : the next in the list. Quick presses only move the name; the channel opens when the presses stop */
var zapT=0,pend=null;
function step(d,now){if(!cur)return false;var L,i;
  if(cur.t==='film'){if(!cur.x.eps)return false;L=cur.x.eps;i=L.indexOf(cur.ep)+d;if(i<0||i>=L.length)return false;start({t:'film',x:cur.x,ep:L[i]});return true}
  L=cur.L&&cur.L.length?cur.L:cur.t==='tv'?israel:R.il;var base=pend||cur.x;i=-1;
  for(var k=0;k<L.length;k++)if(cur.t==='tv'?same(L[k],base):L[k]===base||L[k].id&&L[k].id===base.id){i=k;break}
  if(cur.t==='song'&&(i+d<0||i+d>=L.length))return false;
  var x=L[i<0?0:(i+d+L.length)%L.length],c={t:cur.t,x:x,L:L,g:cur.g};
  if(now){start(c);return true}
  pend=x;osd();clearTimeout(zapT);zapT=setTimeout(function(){pend=null;start(c)},450);return true}
function seek(s){if(!cur)return;if(cur.t==='radio')return;
  if(cur.t==='tv'){var k=v.seekable;if(!k.length)return;var end=liveEnd(),t=Math.min(end,Math.max(k.start(0)+1,v.currentTime+s));v.currentTime=t;osd();return}
  var n=time(),to=Math.max(0,Math.min((n[1]||1e9)-2,n[0]+s));if(yt){yT=to;ytDo('seekTo',[to,true])}else med().currentTime=to;osd()}
function liveEnd(){var k=v.seekable;return hls&&hls.liveSyncPosition||(k.length?k.end(k.length-1)-3:0)}
function behind(){if(!cur||cur.t!=='tv'||!v.seekable.length)return 0;var b=liveEnd()-v.currentTime;return b>12?Math.round(b):0}

/* ---------- the bar while watching ---------- */
var osdT=0;
function osd(ms){$('osd').hidden=false;drawOsd();clearTimeout(osdT);osdT=setTimeout(function(){if(state==='pause'&&mode==='play'&&!live())return;$('osd').hidden=true},ms||5000)}
function keysHtml(L){return L.map(function(k){return '<span><kbd>'+k[0]+'</kbd>'+k[1]+'</span>'}).join('')}
function logo(x,cls){var n=x.no||'';return '<div class="lg '+(cls||'')+(x.he==='עכשיו 14'?' n14':'')+'">'+(x.he==='עכשיו 14'?'14':esc(x.fq||(x.he||x.name||'').slice(0,2))+(x.logo?'<img src="'+esc(small(x.logo))+'" alt="" loading="lazy" referrerpolicy="no-referrer">':''))+'</div>'}
function drawOsd(){if(!cur)return;var x=pend||cur.x,u=unit(),h='',t,p,b;
  if(cur.t==='tv'){p=nowOn(x);var nx=progs(x).filter(function(q){return !p||q.s>=p.e})[0];b=pend?0:behind();
    h='<div class="top">'+logo(x)+'<div class="tx"><h1 class="cut" dir="auto">'+(x.no?'<bdi>'+x.no+'</bdi> · ':'')+esc(title(x))+(isFav('tv',x)?' ★':'')+(state==='pause'&&!pend?'<i>מושהה</i>':b?'<i>'+clock(b)+' מאחור</i>':'')+'</h1>'+
      '<div class="pr cut">'+esc(p?p.t:(x.cats||[]).map(catHe).join(', '))+'</div>'+(nx?'<div class="nx cut">ב־'+hm(nx.s)+': '+esc(nx.t)+'</div>':'')+'</div><div class="clk">'+hm(Date.now())+'</div></div>'+
      (p?'<div class="bar"><i style="width:'+Math.round((Date.now()-p.s)/(p.e-p.s)*100)+'%"></i></div><div class="tm"><span>'+hm(p.s)+'</span><span>'+hm(p.e)+'</span></div>':'')+
      '<div class="keys">'+keysHtml([['▲▼','ערוץ'],['OK','רשימת ערוצים'],['◀▶','10 שניות'],['חזור','תפריט']])+'</div>'}
  else if(cur.t==='radio')h=(pend?'<div class="top">'+logo(x)+'<div class="tx"><h1 class="cut" dir="auto">'+esc(x.name)+'</h1></div></div>':'')+'<div class="keys">'+keysHtml([['▲▼','תחנה'],['OK','רשימת תחנות'],['חזור','תפריט']])+'</div>';
  else{t=time();h='<div class="top"><div class="tx"><h1 class="cut" dir="auto">'+esc(x.n)+(state==='pause'?'<i>מושהה</i>':'')+'</h1><div class="pr cut" dir="auto">'+esc(cur.ep?cur.ep.n:pend?x.a:cur.x.a&&cur.t==='song'?cur.x.a:cur.x.o||'')+'</div></div><div class="clk">'+hm(Date.now())+'</div></div>'+
      '<div class="bar" dir="ltr"><i style="width:'+(t[1]&&!pend?t[0]/t[1]*100:0)+'%"></i></div><div class="tm" dir="ltr"><span>'+clock(pend?0:t[0])+'</span><span>'+(t[1]&&!pend?clock(t[1]):'')+'</span></div>'+
      '<div class="keys">'+keysHtml([['OK',state==='pause'?'המשך':'עצירה'],['◀▶','10 שניות']].concat(cur.t==='song'?[['▲▼','שיר']]:cur.ep?[['▲▼','פרק']]:[],[['חזור','תפריט']]))+'</div>'}
  $('osd').innerHTML='<div class="in">'+h+'</div>'}
function drawAud(note){var x=cur.x,el=$('aud');el.classList.remove('dim');el.querySelector('.face').innerHTML=esc(x.fq||(cur.t==='song'?'♪':(x.name||'').slice(0,2)))+(x.logo?'<img src="'+esc(small(x.logo))+'" alt="" referrerpolicy="no-referrer">':'');
  el.querySelector('h1').textContent=x.name||x.n;el.querySelector('p').textContent=note||(cur.t==='song'?x.a:x.fq?'FM '+x.fq:x.country||'')}
// music for hours: the still picture dims and moves a little, so it doesn't burn into the screen
var idle=Date.now();
setInterval(function(){tick();if($('aud').hidden)return;var d=Date.now()-idle>90000&&mode==='play';$('aud').classList.toggle('dim',d);
  $('aud').firstElementChild.style.transform=d?'translate('+Math.round(Math.random()*40-20)+'rem,'+Math.round(Math.random()*16-8)+'rem)':''},15000);
setInterval(function(){if(!$('osd').hidden&&!live())drawOsd()},1000);
function tick(){var c=$('rclk');if(c)c.textContent=hm(Date.now());refreshNow();
  if(sleepAt&&Date.now()>=sleepAt)sleepNow()}
function sleepNow(){sleepAt=0;stop();msg('לילה טוב','הטיימר עצר את הניגון. לחצו על מקש כלשהו כדי להמשיך.')}
window.appSleepFire=sleepNow;

/* ---------- moving with the arrows ----------
   A screen is a column of .row boxes, each with .f items. .grid = one row that wraps (data-n columns). */
var mode='play',zone='body',foc=null;   // mode: play | home | list | dlg
function setF(el,quick){if(foc===el||!el)return;if(foc)foc.classList.remove('foc');foc=el;el.classList.add('foc');
  if(mode==='list')near(el);
  // no gliding: on a weak box it is what makes the arrows feel late
  if(zone==='body'||mode==='list'){try{el.scrollIntoView({block:'center',inline:'center'})}catch(e){el.scrollIntoView()}
    if(el.closest){var r=el.closest('.row');if(r){r._i=items(r).indexOf(el);if(r===rowsOf($('body'))[0]&&(!r.classList.contains('grid')||r._i<+r.getAttribute('data-n')))$('body').scrollTop=0}}}
  if(page&&zone==='body'){near(el);hint(el)}}
function items(r){return [].filter.call(r.children,function(x){return x.classList.contains('f')&&!x.hidden})}
function rowsOf(root){return [].filter.call(root.querySelectorAll('.row'),function(r){return items(r).length})}
// true when there was somewhere to go
function move(root,d,quick){if(!foc||!root.contains(foc)){return focusIn(root)}
  var r=foc.closest('.row'),L=items(r),i=L.indexOf(foc),n=r.classList.contains('grid')?+r.getAttribute('data-n'):0,R0,k,t;
  if(d==='left'||d==='right'){k=i+(d==='left'?1:-1);if(n&&d==='right'&&i%n===0)return false;if(k<0||k>=L.length)return false;if(n&&d==='left'&&k%n===0)return true;setF(L[k],quick);return true}
  if(r.classList.contains('opts')){k=i+(d==='down'?1:-1);if(L[k]){setF(L[k],quick);return true}}
  if(n){k=i+(d==='down'?n:-n);if(k>=0&&k<L.length){setF(L[k],quick);return true}if(d==='down'&&Math.floor(i/n)<Math.floor((L.length-1)/n)){setF(L[L.length-1],quick);return true}}
  R0=rowsOf(root);k=R0.indexOf(r)+(d==='down'?1:-1);t=R0[k];if(!t)return false;
  more(t,(t._i||0)+1);L=items(t);var m=t.classList.contains('grid')?+t.getAttribute('data-n'):0;
  if(t.classList.contains('kb')||r.classList.contains('kb')&&!m){ // the keyboard: the key right above or below
    if(t.classList.contains('kb')){var x=foc.getBoundingClientRect(),cx=x.left+x.width/2,b=1e9,w=L[0];L.forEach(function(e){var q=e.getBoundingClientRect(),z=Math.abs(q.left+q.width/2-cx);if(z<b){b=z;w=e}});setF(w,quick);return true}}
  var j=t._i||0;if(m&&d==='up')j=Math.floor((L.length-1)/m)*m;else if(m)j=0;setF(L[Math.min(j,L.length-1)],quick);return true}
function focusIn(root){var R0=rowsOf(root);if(!R0.length)return false;more(R0[0],(R0[0]._i||0)+1);setF(items(R0[0])[R0[0]._i||0]||items(R0[0])[0],true);return true}
function act(el,hold){if(!el)return;var o=el._o;if(!o)return;if(hold){if(o.hold)o.hold(el);else if(o.ok)o.ok(el)}else if(o.ok)o.ok(el)}

/* ---------- the menu ---------- */
var IC={tv:'<rect x="2.5" y="5" width="19" height="13" rx="2"/><path d="M8 21h8"/>',radio:'<rect x="3" y="8" width="18" height="12" rx="2"/><path d="M6 8l11-5"/><circle cx="8.5" cy="14" r="2.5"/><path d="M14.5 12.500h3.500M14.500 16h3.500"/>',
 film:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M8 4v16M16 4v16M3 9h5M3 15h5M16 9h5M16 15h5"/>',song:'<circle cx="7" cy="18" r="3"/><circle cx="18" cy="16" r="3"/><path d="M10 18V6l11-2v12"/>',
 guide:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 2.500v4M16 2.500v4"/>',find:'<circle cx="11" cy="11" r="7"/><path d="M16.500 16.500L21 21"/>',
 set:'<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2.200"/><circle cx="8" cy="17" r="2.200"/>',back:'<path d="M7 4.500v15l12-7.500z" fill="currentColor"/>'};
var SEC=[['tv','טלוויזיה'],['radio','רדיו'],['film','סרטים'],['song','מוזיקה'],['guide','לוח שידורים'],['find','חיפוש'],['set','הגדרות']];
var sec='tv',stack=[],page=null,drawT=0;
function drawRail(){var h='<div class="logo"><img src="../appicon-192.png" alt="">מרכז המדיה</div>';
  if(cur)h+='<div class="f back" data-k="back"><svg viewBox="0 0 24 24">'+IC.back+'</svg><span class="cut">'+(cur.t==='tv'?'חזרה לשידור':cur.t==='radio'?'חזרה לרדיו':cur.t==='film'?'חזרה לסרט':'חזרה לשיר')+'</span></div>';
  SEC.forEach(function(s){h+='<div class="f'+(s[0]===sec?' sel':'')+'" data-k="'+s[0]+'"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'+IC[s[0]]+'</svg>'+s[1]+'</div>'});
  $('rail').innerHTML=h+'<div class="clk" id="rclk">'+hm(Date.now())+'</div>';
  [].forEach.call($('rail').querySelectorAll('.f'),function(el){var k=el.getAttribute('data-k');el._o={ok:function(){if(k==='back')toPlay();else{if(sec!==k||stack.length>1)openSec(k);toBody()}}}})}
function railF(k){var L=[].slice.call($('rail').querySelectorAll('.f')),el=L.filter(function(x){return x.getAttribute('data-k')===(k||sec)})[0];zone='rail';setF(el);$('hint').innerHTML=keysHtml([['▲▼','בחירה'],['◀','כניסה'],['חזור',cur?'חזרה לצפייה או יציאה':'יציאה']])}
var want=false; // the screen was opened before its list arrived: go in when it does
function toBody(){zone='body';want=!page||!focusIn($('body'));if(want)railF()}
function openHome(k,toRail){mode='home';$('list').hidden=true;$('osd').hidden=true;$('home').hidden=false;if(cur&&!k&&!page)k={tv:'tv',radio:'radio',film:'film',song:'song'}[cur.t];
  if(k&&k!==sec||!page)openSec(k||sec);else{drawRail();redraw()}
  if(toRail)railF();else if(zone!=='rail'||!foc||!$('rail').contains(foc))toBody()}
function toPlay(){if(!cur){toast('בחרו מה לראות או לשמוע');return}mode='play';foc&&foc.classList.remove('foc');foc=null;zone='body';$('home').hidden=true;$('list').hidden=true;osd()}
function openSec(k){sec=k;stack=[];[].forEach.call($('rail').children,function(x){x.classList.toggle('sel',x.getAttribute('data-k')===k)});if(!$('rail').children.length)drawRail();push(PAGES[k]())}
function push(p){if(page)save();stack.push(p);show(p);if(stack.length>1){zone='body';focusIn($('body'))}}
function show(p){page=p;var b=$('body');b.innerHTML='';b.scrollTop=0;foc=foc&&foc.isConnected===false?null:foc;p.draw(b);if(foc&&!document.body.contains(foc))foc=null}
function save(){if(!page)return;var b=$('body');page.at=null;if(foc&&b.contains(foc)){var r=foc.closest('.row');page.at=[rowsOf(b).indexOf(r),items(r).indexOf(foc)]}page.sc=[].map.call(b.querySelectorAll('.row'),function(r){return r._i||0})}
function restore(){var b=$('body'),R0=rowsOf(b);[].forEach.call(b.querySelectorAll('.row'),function(r,i){r._i=page.sc&&page.sc[i]||0});
  var r=page.at&&R0[Math.min(page.at[0],R0.length-1)];if(r)more(r,page.at[1]+1);var L=r&&items(r);if(L&&L.length)setF(L[Math.min(page.at[1],L.length-1)],true);else if(!focusIn(b)&&stack.length<2)railF()}
function redraw(){if(!page)return;var inB=zone==='body'&&foc&&$('body').contains(foc);if(inB||page.at===undefined)save();var k=zone;show(page);if(inB||k==='body'&&mode==='home'){zone='body';restore()}}
// lists that arrived from the network: the open screen is drawn again, with the focus where it was
var chT=0;function changed(){clearTimeout(chT);chT=setTimeout(function(){if(mode==='home'&&page&&!page.still){redraw();if(want&&zone==='rail')toBody()}if(!$('osd').hidden)drawOsd()},150)}
function pop(){if(stack.length<2)return false;stack.pop();var p=stack[stack.length-1];page=null;foc=null;show(p);zone='body';restore();return true}

/* building blocks */
function el(cls,html,o){var e=document.createElement('div');e.className='f '+cls;e.innerHTML=html;e._o=o||{};e.setAttribute('role','button');return e}
function head(b,t,tag){var h=document.createElement(tag||'h1');h.innerHTML=t;b.appendChild(h);return h}
function row(b,t,L,make,o){o=o||{};if(!L.length)return null;if(t)head(b,t,'h2');var r=document.createElement('div');r.className='row'+(o.n?' grid':'')+(o.cls?' '+o.cls:'');
  if(o.n){r.setAttribute('data-n',o.n);r.style.gridTemplateColumns='repeat('+o.n+',minmax(0,1fr))';r.style.gridGap='1.7rem'}
  // Weak boxes: only the cards on the screen and a few around them exist; the rest are made as the focus comes near (see near)
  var max=Math.min(o.max||L.length,L.length),n=0,all=!o.n&&/kb|opts/.test(o.cls||'')&&max<30;
  r._more=function(to){for(;n<max&&n<to;n++)r.appendChild(make(L[n],n));if(n>=max){if(o.more&&L.length>max)r.appendChild(el('card go','הכול<br>('+L.length+')',{ok:o.more}));r._more=null}};
  r._more(all?max:o.n?AHEAD*o.n:b.querySelectorAll('.row').length<4?ROWN:1);b.appendChild(r);return r}
var ROWN=9,AHEAD=6;
function more(r,to){if(r&&r._more)r._more(to)}
function near(e){var r=e.closest&&e.closest('.row');if(!r)return;var i=items(r).indexOf(e),n=+r.getAttribute('data-n')||0;more(r,i+(n?AHEAD*n:ROWN));
  for(var k=0,x=r;k<3&&(x=x.nextElementSibling);)if(x.classList.contains('row')){more(x,(x._i||0)+ROWN);k++}
  for(k=0,x=r;k<2&&(x=x.previousElementSibling);)if(x.classList.contains('row')){more(x,(x._i||0)+ROWN);k++}}
function grid(b,L,make,n){return row(b,'',L,make,{n:n})}
// Wikimedia's logos are listed 960 pixels wide, which takes 2 MB of memory each: the small size is enough
function small(u){return String(u).replace(/^(https:\/\/upload\.wikimedia\.org\/.+\/thumb\/.+\/)960px-/,'$1250px-')}
function img(u){return u?'<img src="'+esc(small(u))+'" alt="" loading="lazy" referrerpolicy="no-referrer">':''}
document.addEventListener('error',function(e){if(e.target&&e.target.tagName==='IMG')e.target.remove()},true);

function chCard(L,g){return function(c){var x=c.no?c:known(c),p=nowOn(x);
  var e=el('card ch'+(x.he==='עכשיו 14'?' n14':'')+(cur&&cur.t==='tv'&&same(cur.x,x)?' now':'')+(dead(x)?' dead':''),
   (isFav('tv',x)?'<span class="fav">★</span>':'')+'<div class="pic">'+(x.he==='עכשיו 14'?'14':esc(title(x).slice(0,2))+img(x.logo))+'</div><div class="t"><b>'+(x.no?'<i>'+x.no+'</i>':'')+'<span class="cut" dir="auto">'+esc(title(x))+'</span></b><span class="two np">'+esc(p?p.t:dead(x)?'לא זמין כרגע':(x.cats||[]).map(catHe).slice(0,2).join(', '))+'</span></div>',
   {ok:function(){start({t:'tv',x:x,L:L.map(function(y){return y.no?y:known(y)}),g:g});toPlay()},hold:function(){toggleFav('tv',x);redraw()},tip:'fav'});e._c=x;return e}}
function refreshNow(){[].forEach.call(document.querySelectorAll('.np'),function(s){var h=s.parentNode;while(h&&!h._c)h=h.parentNode;var p=h&&nowOn(h._c);if(p&&s.textContent!==p.t)s.textContent=p.t});if(!$('osd').hidden&&cur&&live())drawOsd()}
function stCard(L,g){return function(s){var e=el('card st'+(cur&&cur.t==='radio'&&cur.x.id===s.id?' now':''),(isFav('radio',s)?'<span class="fav">★</span>':'')+'<div class="pic">'+esc(s.fq||s.cc||'♪')+img(s.logo)+'</div><div class="t"><b><span class="cut" dir="auto">'+esc(s.name)+'</span></b><span class="two">'+esc(s.fq?'FM '+s.fq:[s.country,s.tags].filter(Boolean).join(' · '))+'</span></div>',
  {ok:function(){start({t:'radio',x:s,L:L,g:g});toPlay()},hold:function(){toggleFav('radio',s);redraw()},tip:'fav'});return e}}
function hint(e){var L=[['OK',e._o.say||'בחירה']];if(e._o.tip==='fav')L=[['OK','הפעלה'],['OK ארוך','הוספה למועדפים או הסרה']];
  L.push(['חזור',stack.length>1?'למסך הקודם':'לתפריט']);$('hint').innerHTML=keysHtml(L)}

var PAGES={};
PAGES.tv=function(){return {draw:function(b){
  head(b,'טלוויזיה');if(!israel.length&&!favs.length)head(b,'טוען את רשימת הערוצים…','p');
  row(b,'★ המועדפים שלי',favs,chCard(favs,'fav'));
  var main=israel.filter(function(c){return c.rank<8||c.name==='Comedy Channel'});row(b,'הערוצים הראשיים',main,chCard(israel,'il'));
  var rec=recent.slice(0,15);row(b,'צפית לאחרונה',rec,chCard(rec,'recent'));
  var rest=israel.filter(function(c){return main.indexOf(c)<0}),by=[['ספורט',/^(5|One)/],['סרטים וסדרות',/Movies|Series|Drama|Viva|Vamos|Comedy|Reality|Nehederet/],['ילדים',/Kids|Yeladim|Junior|Baby|Yalduti|Yoyo|Pele|Logi|Kochavim/]],used={};
  by.forEach(function(g){var L=rest.filter(function(c){return !used[c.url]&&g[1].test(c.name)&&(used[c.url]=1)});row(b,g[0],L,chCard(L.concat(israel.filter(function(c){return L.indexOf(c)<0})),'il'))});
  var oth=rest.filter(function(c){return !used[c.url]});row(b,'עוד ערוצים מישראל',oth,chCard(israel,'il'));
  row(b,'ערוצים מהעולם',TOP.slice(0,12).map(function(c){return {cc:c}}).concat({all:1}),function(c){return c.all?el('card go','כל המדינות',{ok:countries}):ccCard(c.cc)})}}};
var TOP='us uk fr de it es ru ua tr in br ar mx ca au pt ro pl nl be ch at gr cy hu cz sk bg rs hr al ge am az kz by md lt lv ee fi se no dk is ie eg jo lb ma tn dz iq sa ae qa kw bh om sy ir af pk bd th vn ph id my sg kr jp cn tw hk cl co pe ve ec uy py bo cr pa do cu gt hn ni sv pr za ng ke gh et ug tz sn cm'.split(' ');
function flag(cc){var C=(cc==='uk'?'GB':cc).toUpperCase();return String.fromCodePoint(0x1F1A5+C.charCodeAt(0),0x1F1A5+C.charCodeAt(1))}
function ccCard(cc){return el('card go','<span style="font-size:3rem;margin-left:1rem">'+flag(cc)+'</span>'+esc(cname(cc)),{ok:function(){country(cc)},say:'פתיחה'})}
function countries(){push({draw:function(b){head(b,'ערוצים מהעולם');row(b,'',TOP,ccCard,{n:4})}})}
function country(cc){var cat='';push({draw:function(b){var L=byCC[cc];head(b,flag(cc)+' '+esc(cname(cc)));
  if(!L){head(b,'טוען ערוצים…','p');if(!country[cc]){country[cc]=1;getText(REPO+'gh-pages/countries/'+cc+'.m3u').then(function(t){byCC[cc]=parse(t,cc)},function(){byCC[cc]=null;toast('הרשימה לא נטענה. נסו שוב.')}).then(function(){country[cc]=0;if(byCC[cc])changed()})}return}
  if(!L.length){head(b,'לא נמצאו ערוצים במדינה הזו.','p');return}
  var n={};L.forEach(function(c){c.cats.forEach(function(k){if(k!=='Undefined')n[k]=(n[k]||0)+1})});
  var K=Object.keys(n).sort(function(x,y){return n[y]-n[x]}).slice(0,12);
  if(K.length>1)row(b,'',[''].concat(K),function(k){var e=el('btn',(k===cat?'● ':'')+esc(k?catHe(k):'הכול'),{ok:function(){cat=k;redraw()}});return e});
  var S=L.filter(function(c){return !cat||c.cats.indexOf(cat)>=0});S=S.filter(function(c){return !dead(c)}).concat(S.filter(dead));grid(b,S,chCard(S,cname(cc)),4)}})}

PAGES.radio=function(){return {draw:function(b){head(b,'רדיו');row(b,'★ התחנות שלי',rfavs,stCard(rfavs,'fav'));
  var o=get('radio.order',{});[['il','ישראל'],['us','אמריקה'],['eu','אירופה']].forEach(function(g){var L=R[g[0]],w=o&&o[g[0]];
    if(Array.isArray(w))L.sort(function(x,y){var i=w.indexOf(x.id),j=w.indexOf(y.id);return (i<0?1e6:i)-(j<0?1e6:j)});row(b,g[1],L,stCard(L,g[0]))});
  row(b,'מהעולם',TOP.slice(0,30),function(cc){return el('card go','<span style="font-size:3rem;margin-left:1rem">'+flag(cc)+'</span>'+esc(cname(cc)),{ok:function(){radioOf(cc)},say:'פתיחה'})})}}};
function radioOf(cc){var L=null,err=0;push({draw:function(b){head(b,flag(cc)+' רדיו מ'+esc(cname(cc)));
  if(L){if(L.length)grid(b,L,stCard(L,cname(cc)),4);else head(b,'לא נמצאו תחנות.','p');return}
  head(b,err?'אין חיבור למאגר התחנות כרגע. נסו שוב מאוחר יותר.':'טוען תחנות…','p')}});
  var C=(cc==='uk'?'gb':cc).toUpperCase();rb('/json/stations/search?countrycode='+C+'&hidebroken=true&order=clickcount&reverse=true&limit=200').then(function(r){L=uniq(r,function(x){return x.name.trim().toLowerCase()}).map(fromRB).filter(function(s){return httpOk||s.urls[0].indexOf('https')===0})},function(){err=1}).then(changed)}

/* films */
var films=null,fT=0;
function loadFilms(){if(films||fT)return;fT=1;getJson('../movies.json',30000).then(function(j){films=j.items||[];changed()},function(){fT=0})}
function okYt(y){return !(y&&mvBad[y]&&Date.now()-mvBad[y]<2592e6)}
function filmL(){return (films||[]).filter(function(f){return f.eps?f.eps.some(function(e){return okYt(e.yt)}):okYt(f.yt)}).sort(function(x,y){return (y.a||0)-(x.a||0)})}
function part(u){var p=pos[u.id];return p&&p[1]?Math.min(1,p[0]/p[1]):0}
function epOf(f){return f.eps?f.eps.filter(function(e){return e.id===lastEp[f.id]})[0]||f.eps[0]:null}
function subs(f){var L=f.eps||[f],he=L.every(function(x){return x.l==='he'});if(he)return 'דובר עברית';if(L.every(function(x){return (x.s||[]).indexOf('he')>=0}))return 'כתוביות בעברית';return L.some(function(x){return x.has||x.s&&x.s.length})?'יש כתוביות':''}
function filmCard(f){var u=epOf(f)||f,p=part(u),s=subs(f);return el('card film','<div class="pic">'+img(f.p)+(s?'<span class="cc">'+s+'</span>':'')+'</div><div class="t"><b><span class="two" dir="auto">'+esc(f.n)+'</span></b><span class="cut">'+esc(f.eps?(f.eps.length===1?'פרק אחד':f.eps.length+' פרקים'):[f.y,f.m?f.m+' דק׳':''].filter(Boolean).join(' · '))+'</span></div>'+(p?'<div class="bar" dir="ltr"><i style="width:'+p*100+'%"></i></div>':''),{ok:function(){filmPage(f)},say:'פרטים וצפייה'})}
// what to go on with: a finished episode leads to the next one, and what is finished drops out
function goOn(f){if(!f.eps){var p=pos[f.id];return p&&p[0]>30&&part(f)<.95?f:null}
  for(var i=0;i<f.eps.length;i++)if(f.eps[i].id===lastEp[f.id])return part(f.eps[i])<.95?f.eps[i]:f.eps[i+1]||null;return null}
function contCard(f){var e=goOn(f)||f,p=part(e),q=pos[e.id],m=q&&q[1]?Math.max(1,Math.round((q[1]-q[0])/60)):0;
  return el('card cont','<div class="pic">'+img(e.yt?'https://i.ytimg.com/vi/'+e.yt+'/hqdefault.jpg':f.p)+'<span class="pl"><svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z" fill="currentColor"/></svg></span><span class="left">'+(p?'נשארו '+m+' דק׳':f.eps?'הפרק הבא':'')+'</span>'+(p?'<div class="bar" dir="ltr"><i style="width:'+p*100+'%"></i></div>':'')+'</div><div class="t"><b><span class="cut" dir="auto">'+esc(f.n)+'</span></b><span class="cut" dir="auto">'+esc(f.eps?e.n:f.y||'')+'</span></div>',
   {ok:function(){start({t:'film',x:f,ep:f.eps?e:undefined});toPlay()},say:'המשך צפייה'})}
PAGES.film=function(){loadFilms();return {draw:function(b){head(b,'סרטים וסדרות');if(!films){head(b,'טוען את הרשימה…','p');return}
  var L=filmL(),when=function(f){var p=pos[(epOf(f)||f).id];return p?p[2]:0};
  row(b,'המשך צפייה',L.filter(goOn).sort(function(x,y){return when(y)-when(x)}).slice(0,20),contCard);
  row(b,'★ שמורים',L.filter(function(f){return saved.indexOf(f.id)>=0}),filmCard);
  var more=function(t,S){row(b,t,S,filmCard,{max:20,more:function(){push({draw:function(b){head(b,t);grid(b,S,filmCard,3)}})}})};
  var best=function(S){return S.slice().sort(function(x,y){return (y.h||0)-(x.h||0)||(y.a||0)-(x.a||0)})};
  if(L.some(function(f){return f.h}))more('מומלצים',best(L).slice(0,60));
  more('סדרות',best(L).filter(function(f){return f.k==='series'}));more('חדשים',L.filter(function(f){return f.k==='film'}));
  more('בעברית',L.filter(function(f){var s=subs(f);return s==='דובר עברית'||s==='כתוביות בעברית'}));
  var n={};L.forEach(function(f){(f.g||[]).forEach(function(g){n[g]=(n[g]||0)+1})});
  Object.keys(n).sort(function(x,y){return n[y]-n[x]}).slice(0,12).forEach(function(g){more(esc(g),best(L).filter(function(f){return (f.g||[]).indexOf(g)>=0}))})}}};
function filmPage(f){push({draw:function(b){var u=epOf(f)||f,p=part(u),on=saved.indexOf(f.id)>=0,h=document.createElement('div');h.className='hero';
  h.innerHTML='<div class="pic">'+img(f.p)+'</div><div><h1 style="padding:0" dir="auto">'+esc(f.n)+'</h1><p>'+esc([f.y,f.m?f.m+' דק׳':'',f.eps?(f.eps.length===1?'פרק אחד':f.eps.length+' פרקים'):'',(f.g||[]).join(', '),f.c].filter(Boolean).join(' · '))+'</p><p>'+esc(subs(f))+'</p><p>'+esc((f.d||'').slice(0,240))+'</p></div>';b.appendChild(h);
  var play=function(e,fresh){if(fresh)delete pos[(e||f).id];start({t:'film',x:f,ep:e});toPlay()},B=[el('btn',p>.01&&p<.95?'▶ המשך צפייה'+(f.eps?' · '+esc(u.n.slice(0,28)):''):f.eps?'▶ '+esc(u.n.slice(0,34)):'▶ צפייה',{ok:function(){play(f.eps?u:null)}})];
  if(p>.01)B.push(el('btn','מההתחלה',{ok:function(){play(f.eps?u:null,true)}}));
  B.push(el('btn',on?'★ שמור':'☆ שמירה',{ok:function(){var i=saved.indexOf(f.id);if(i<0)saved.unshift(f.id);else saved.splice(i,1);put('mv.saved',saved);redraw()}}));
  row(b,'',B,function(x){return x});
  if(f.eps)row(b,'פרקים',f.eps.filter(function(e){return okYt(e.yt)}),function(e){var q=part(e),x=el('opt','<span class="cut" dir="auto">'+esc(e.n)+'</span><em>'+(q>.95?'נצפה':q?Math.round(q*100)+'%':'')+'</em>',{ok:function(){play(e)},say:'צפייה'});return x},{cls:'opts'})}})}

/* music */
var songs=null,sT=0;
function loadSongs(){if(songs||sT)return;sT=1;getJson('../music.json',30000).then(function(j){songs=j;changed()},function(){sT=0})}
function songL(k){var t=Date.now()/1e3,L=songs.songs.filter(function(s){return !(muBad[s.yt]&&Date.now()-muBad[s.yt]<2592e6)});L.forEach(function(s){s.id='mu:'+(s.yt||s.u)});
  if(songs.lists[k]){var by={};L.forEach(function(s){if(s.yt)by[s.yt]=s});return songs.lists[k].map(function(y){return by[y]}).filter(Boolean)}
  if(k==='new')return L.filter(function(s){return s.d&&t-s.d<90*86400}).sort(function(x,y){return y.d-x.d});
  L=L.filter(function(s){return s.s===k});if(!L.length||L[0].u)return L;var n={};
  return L.sort(function(x,y){return y.v-x.v}).map(function(s){return [n[s.a]=(n[s.a]||0)+1,s]}).sort(function(x,y){return x[0]-y[0]||y[1].v-x[1].v}).map(function(x){return x[1]})}
function songCard(L,g){return function(s){return el('card film','<div class="pic">♪'+img(s.yt?'https://i.ytimg.com/vi/'+s.yt+'/mqdefault.jpg':'https://archive.org/services/img/'+encodeURIComponent(s.u.split('/')[0]))+'</div><div class="t"><b><span class="cut" dir="auto">'+esc(s.n)+'</span></b><span class="cut" dir="auto">'+esc(s.a)+'</span></div>',{ok:function(){muFails=0;start({t:'song',x:s,L:L,g:g});toPlay()},say:'ניגון, והשירים הבאים ימשיכו לבד'})}}
PAGES.song=function(){loadSongs();return {draw:function(b){head(b,'מוזיקה');if(!songs){head(b,'טוען את השירים…','p');return}
  D.MU.forEach(function(m){var L=songL(m[0]);row(b,esc(m[1]),L,songCard(L,m[0]),{max:20,more:function(){push({draw:function(b){head(b,esc(m[1]));grid(b,L,songCard(L,m[0]),3)}})}})})}}};

/* TV guide */
PAGES.guide=function(){return {draw:function(b){head(b,'לוח שידורים');var L=israel.filter(function(c){return progs(c).length});if(!L.length){head(b,'לוח השידורים עוד לא נטען. בדקו את החיבור לאינטרנט.','p');return}
  L.forEach(function(c){row(b,'<span class="gh">'+logo(c)+(c.no?c.no+' · ':'')+esc(title(c))+'</span>',progs(c).slice(0,14),function(p){var on=p.s<=Date.now();return el('card prg'+(on?' live':''),'<small>'+(on?'● עכשיו, עד '+hm(p.e):hm(p.s))+'</small><b>'+esc(p.t)+'</b>',
    {ok:function(){if(!on)toast('התוכנית תתחיל ב־'+hm(p.s)+'. עוברים לערוץ.');start({t:'tv',x:c,L:israel,g:'il'});toPlay()},say:'מעבר לערוץ'})})})}}};

/* search: our own keyboard, because the boxes' keyboards often have no Hebrew */
var KB={he:['אבגדהוזחטיכ','למנסעפצקרשת'],en:['abcdefghijklm','nopqrstuvwxyz'],num:['1234567890']},q='',kb='he',wide=null,wideQ='';
function norm(s){return String(s||'').toLowerCase().replace(/[\u0591-\u05c7'"`׳״’‘.\-]/g,'').replace(/ך/g,'כ').replace(/ם/g,'מ').replace(/ן/g,'נ').replace(/ף/g,'פ').replace(/ץ/g,'צ').replace(/\s+/g,' ').trim()}
var HEBN=D.HEB.map(function(x){return [norm(x[0]),x[1]]}).sort(function(x,y){return y[0].length-x[0].length});
function finder(){var n=norm(q),Q=[n],t=' '+n+' ';HEBN.forEach(function(h){t=t.replace(' '+h[0]+' ',' '+h[1]+' ')});t=t.trim();if(t!==n)Q.push(t);
  return function(text){var s=' '+norm(text);return Math.min.apply(0,Q.map(function(x){if(s.indexOf(' '+x)>=0)return s.trim().indexOf(x)===0?0:1;return x.split(' ').every(function(w){return s.indexOf(w)>=0})?2:9}))}}
function best(L,f){return L.map(function(x,i){return [f(x),i,x]}).filter(function(x){return x[0]<9}).sort(function(x,y){return x[0]-y[0]||x[1]-y[1]}).map(function(x){return x[2]})}
PAGES.find=function(){loadFilms();loadSongs();return {draw:function(b){
  var f=document.createElement('div');f.id='qv';f.className=q?'':'none';f.dir='auto';f.textContent=q||'חיפוש ערוץ, תחנה, סרט או שיר';b.appendChild(f);
  var key=function(c,say,fn,w){return el('key'+(w?' w':''),c,{ok:fn,say:say})},type=function(c){return function(){if(c===' '&&(!q||/ $/.test(q)))return;q+=c;retype()}};
  KB[kb].concat(KB.num).forEach(function(r){row(b,'',r.split(''),function(c){return key(c,'הקלדה',type(c))},{cls:'kb'+(kb==='en'&&r!==KB.num[0]?' ltr':'')})});
  [].forEach.call(b.querySelectorAll('.ltr'),function(r){r.style.flexDirection='row'});
  row(b,'',[key('מחיקה','מחיקת אות',function(){q=q.slice(0,-1);retype()},1),key('רווח','רווח',type(' '),1),key('ניקוי','ניקוי',function(){q='';retype()},1),key(kb==='he'?'English':'עברית','החלפת שפה',function(){kb=kb==='he'?'en':'he';redraw()},1)],function(x){return x},{cls:'kb'});
  results(b)}}};
function retype(){redraw()}
function results(b){if(norm(q).length<1)return;var f=finder(),W=world||[].concat.apply([],Object.keys(byCC).map(function(k){return byCC[k]||[]})),il={};israel.forEach(function(c){il[c.url]=1});
  var T=best(israel.concat(W.filter(function(c){return !il[c.url]})),function(c){return f((c.he||'')+' '+c.name)}).slice(0,60);
  var S=uniq(rfavs.concat(R.il,R.us,R.eu,wide&&wideQ===q?wide:[]),function(s){return s.id});S=wide&&wideQ===q?uniq(best(S,function(s){return f(s.name+' '+(s.q||''))}).concat(wide),function(s){return s.id}):best(S,function(s){return f(s.name+' '+(s.q||''))});
  var F=films?best(filmL(),function(x){return f(x.n+' '+(x.o||''))}).slice(0,30):[],M=songs?best(songs.songs,function(x){x.id='mu:'+(x.yt||x.u);return f(x.a+' '+x.n)}).slice(0,30):[];
  row(b,'טלוויזיה',T,chCard(T,'find'));row(b,'רדיו',S.slice(0,40),stCard(S,'find'));row(b,'סרטים וסדרות',F,filmCard);row(b,'מוזיקה',M,songCard(M,'find'));
  if(!T.length&&!S.length&&!F.length&&!M.length)head(b,'לא נמצא כאן. אפשר לחפש גם בכל העולם:','p');
  if(!world||wideQ!==q)row(b,'',[el('btn','🌍 חיפוש בערוצים ובתחנות מכל העולם',{ok:searchAll})],function(x){return x})}
function searchAll(){var w=q;toast('מחפש בכל העולם…');
  if(!world)getText(REPO+'gh-pages/index.m3u',60000).then(function(t){world=parse(t);changed()},function(){toast('הרשימה העולמית לא נטענה. נסו שוב.')});
  var name=w;HEBN.forEach(function(h){if(h[0]===norm(w))name=h[1]});
  rb('/json/stations/search?name='+encodeURIComponent(name)+'&hidebroken=true&order=clickcount&reverse=true&limit=40').then(function(r){return r.map(fromRB)},function(){return []}).then(function(L){wide=L.filter(function(s){return httpOk||s.urls[0].indexOf('https')===0});wideQ=w;changed()})}

/* settings */
var margin=get('box.margin',0),fill=get('box.fill',false),first=get('box.start','tv');
function look(){document.documentElement.style.setProperty('--m',margin+'vw');document.body.classList.toggle('fill',fill)}look();
PAGES.set=function(){return {still:true,draw:function(b){head(b,'הגדרות');var next=function(L,x){return L[(L.indexOf(x)+1)%L.length]},ver=0;try{ver=APP&&APP.appVersion?APP.appVersion():0}catch(e){}
  var left=sleepAt?Math.max(1,Math.round((sleepAt-Date.now())/6e4)):0,noStat=false;try{noStat=localStorage.getItem('stat.off')==='1'}catch(e){}
  var O=[['מה נפתח בהפעלה','הערוץ האחרון מתחיל לבד, או קודם התפריט',first==='tv'?'הערוץ האחרון':'התפריט',function(){first=first==='tv'?'home':'tv';put('box.start',first)}],
   ['טיימר שינה','הניגון נעצר והאפליקציה נסגרת',left?'עוד '+left+' דקות':'כבוי',function(){sleepSel=next([0,30,60,90,120],sleepAt?sleepSel:0);sleepAt=sleepSel?Date.now()+sleepSel*6e4:0;if(APP&&APP.sleepSet)try{APP.sleepSet(sleepAt)}catch(e){}}],
   ['מילוי המסך','מגדיל תמונה עם פסים שחורים. הקצוות נחתכים',fill?'פועל':'כבוי',function(){fill=!fill;put('box.fill',fill);look()}],
   ['איכות תמונה','אם התמונה נתקעת, בחרו חסכונית',{auto:'אוטומטית',720:'חסכונית',480:'הכי חסכונית',0:'הכי חדה'}[pic],function(){pic=next(['auto','720','480','0'],String(pic));put('box.pic',pic);limit()}],
   ['שוליים','אם קצוות התפריט נחתכים בטלוויזיה שלכם',margin?margin+'%':'בלי',function(){margin=next([0,1.5,3,4.5],margin);put('box.margin',margin);look()}],
   ['איך משתמשים בשלט','','הצגה',function(){how()}],
   ['ספירת משתמשים','סופרת כמה משתמשים יש, במספר בלבד. לא נשמרים פרטים עליכם או על המכשיר',noStat?'כבוי':'פועל',function(){try{localStorage.setItem('stat.off',noStat?'0':'1')}catch(e){}}]];
  O.push(['מידע לתמיכה','דגם המכשיר ומצב התמונה, לצילום אם משהו לא עובד','הצגה',info]);
  if(APP&&APP.setTvMode)O.push(['מעבר לתצוגה של הטלפון','מתאים למסך מגע או לעכבר','מעבר',function(){dlg('<h1>לעבור לתצוגה של הטלפון?</h1><p style="max-width:56rem;font-size:2.1rem">היא מתאימה למגע ולעכבר, ולא נוחה עם שלט. לחזרה: ⚙️ ואז "חזרה למסך הטלוויזיה".</p>',[['להישאר כאן'],['מעבר',function(){try{localStorage.setItem('box.left','1')}catch(e){}APP.setTvMode(false)}]])}]);
  row(b,'',O,function(o){return el('opt','<div>'+o[0]+(o[1]?'<small>'+o[1]+'</small>':'')+'</div><em>'+o[2]+'</em>',{ok:function(){o[3]();if(mode==='home')redraw()},say:'שינוי'})},{cls:'opts'});
  head(b,(ver?'אפליקציה '+ver+' · ':'')+'המסכים, הערוצים והסרטים מתעדכנים לבד.','p')}}};
var sleepSel=0;
// everything needed to understand a stuck picture from one photo of the screen
function info(){var U=navigator.userAgent,q=v.getVideoPlaybackQuality?v.getVideoPlaybackQuality():null,n=navigator.connection||{},ver=0;try{ver=APP&&APP.appVersion?APP.appVersion():0}catch(e){}
  var I=[['מכשיר',(U.match(/\((?:Linux; )?([^)]*)\)/)||[])[1]||'?'],['דפדפן',(U.match(/Chrome\/([\d.]+)/)||[])[1]||'?'],['אפליקציה',ver||'אתר'],
   ['זיכרון, ליבות',(navigator.deviceMemory||'?')+'GB, '+(navigator.hardwareConcurrency||'?')],['מסך',Math.round(innerWidth*devicePixelRatio)+'x'+Math.round(innerHeight*devicePixelRatio)],
   ['ערוץ',cur&&cur.t==='tv'?title(cur.x):'-'],['תמונה',v.videoWidth?v.videoWidth+'x'+v.videoHeight:'-'],['תמונות שאבדו',q&&q.totalVideoFrames?q.droppedVideoFrames+' / '+q.totalVideoFrames:'-'],
   ['עצירות מאז ההפעלה',stallN],['הגבלת גובה',maxH()||'אין'],['קליטה',hls&&hls.bandwidthEstimate?(hls.bandwidthEstimate/1e6).toFixed(1)+' Mb/s':(n.downlink?n.downlink+' Mb/s':'-')]];
  dlg('<h1>מידע לתמיכה</h1><div class="how" style="font-size:1.8rem;grid-gap:.4rem 1.6rem">'+I.map(function(x){return '<span>'+x[0]+'</span><b dir="auto">'+esc(x[1])+'</b>'}).join('')+'</div>',[['סגירה']])}

/* ---------- list over the picture ---------- */
var groups=[],gi=0;
function openList(){var tv=cur.t==='tv';mode='list';$('osd').hidden=true;
  groups=tv?[['fav','★ מועדפים',favs.map(known)],['il','ישראל',israel],['recent','אחרונים',recent.slice(0,20).map(known)]]:[['fav','★ מועדפים',rfavs],['il','ישראל',R.il],['us','אמריקה',R.us],['eu','אירופה',R.eu]];
  if(cur.g&&!groups.some(function(g){return g[0]===cur.g})&&cur.L)groups.push([cur.g,cur.g==='find'?'חיפוש':cur.g,cur.L.slice(0,300)]);
  groups=groups.filter(function(g){return g[2].length});gi=0;
  groups.forEach(function(g,i){if(g[0]===cur.g&&has(g[2]))gi=i});if(!groups.length)return toPlay();if(!has(groups[gi][2]))groups.forEach(function(g,i){if(has(g[2]))gi=i});
  $('list').hidden=false;drawList(cur.x)}
function has(L){return L.some(function(x){return cur.t==='tv'?same(x,cur.x):x.id===cur.x.id})}
function drawList(at){var tv=cur.t==='tv',L=groups[gi][2],box=$('items'),r=document.createElement('div'),hit=null;
  $('list').firstElementChild.innerHTML=(groups.length>1?'<kbd>◀▶</kbd>':'')+groups.map(function(g,i){return Math.abs(i-gi)<3?'<span class="'+(i===gi?'sel':'')+'">'+esc(g[1])+'</span>':''}).join('');
  r.className='row opts';r.style.overflow='visible';r.style.padding='0';
  var at0=0;L.forEach(function(x,i){if(at&&(tv?same(x,at):x.id===at.id))at0=i});
  var make=function(x){var on=tv?same(x,cur.x):x.id===cur.x.id,p=tv&&nowOn(x),e=el('li'+(on?' now':''),(x.no?'<div class="no">'+x.no+'</div>':'')+logo(x)+'<div class="tx"><b class="cut" dir="auto">'+(isFav(cur.t,x)?'<u>★</u>':'')+esc(title(x))+'</b><small class="cut np">'+esc(p?p.t:tv?(x.cats||[]).map(catHe).join(', '):x.fq?'FM '+x.fq:x.country||'')+'</small></div>',
    {ok:function(){if(on){toPlay();return}start({t:cur.t,x:x,L:L,g:groups[gi][0]});toPlay()},hold:function(){toggleFav(cur.t,x);if(groups[gi][0]==='fav')groups[gi][2]=tv?favs.map(known):rfavs;if(!groups[gi][2].length){openList();return}drawList(x)}});
    if(tv)e._c=x;return e},n=0;
  r._more=function(to){for(;n<L.length&&n<to;n++)r.appendChild(make(L[n]));if(n>=L.length)r._more=null};r._more(at0+14);hit=r.children[at0];
  box.innerHTML='';box.appendChild(r);foc=null;setF(hit||r.firstElementChild,true)}

/* ---------- windows ---------- */
var dlgBack=null;
function dlg(html,B){dlgBack={mode:mode,foc:foc,zone:zone};var d=$('dlg');d.innerHTML='<div>'+html+'</div>';var r=document.createElement('div');r.className='row';B.forEach(function(x){r.appendChild(el('btn',x[0],{ok:function(){closeDlg();if(x[1])x[1]()}}))});
  d.firstElementChild.appendChild(r);d.hidden=false;mode='dlg';foc=null;setF(r.firstElementChild,true)}
function closeDlg(){var b=dlgBack;$('dlg').hidden=true;mode=b.mode;zone=b.zone;foc=null;if(b.foc&&document.body.contains(b.foc))setF(b.foc,true)}
function how(){dlg('<h1>כך משתמשים בשלט</h1><div class="how"><kbd>▲ ▼</kbd><span>הערוץ הבא או הקודם</span><kbd>OK</kbd><span>רשימת הערוצים, עם מה שמשודר עכשיו</span><kbd>◀ ▶</kbd><span>10 שניות אחורה או קדימה</span><kbd>חזור</kbd><span>התפריט: רדיו, סרטים, מוזיקה, חיפוש</span><kbd>OK ארוך</kbd><span>הוספת ערוץ או תחנה למועדפים</span><kbd>12</kbd><span>מקישים מספר ועוברים לערוץ</span></div>',[['הבנתי']])}
function askExit(){dlg('<h1>לצאת ממרכז המדיה?</h1>',(cur?[['חזרה לצפייה',toPlay]]:[['להישאר']]).concat([['יציאה',exit]]))}
function exit(){stop();if(APP&&APP.appExit)APP.appExit();else{window.close();toast('אפשר לסגור את הדף')}}

/* ---------- keys ---------- */
var num='',numT=0;
function digit(d){if(mode==='home'&&sec==='find'&&stack.length===1){q+=d;retype();return}if(mode==='dlg'||!israel.length)return;num=(num+d).slice(-3);var n=+num,c=israel.filter(function(x){return x.no===n})[0];
  $('num').hidden=false;$('num').innerHTML=esc(num)+(c?'<small>'+esc(title(c))+'</small>':'');clearTimeout(numT);
  numT=setTimeout(function(){num='';$('num').hidden=true;if(!c){toast('אין ערוץ '+n);return}start({t:'tv',x:c,L:israel,g:'il'});toPlay()},num.length>2?500:1500)}
function back(){
  if(mode==='dlg'){closeDlg();return}
  if(mode==='list'){toPlay();return}
  if(mode==='play'){if(zapT&&pend){clearTimeout(zapT);pend=null}if(cur&&!live()){if(playing())toggle(false)}openHome();return}
  if(zone==='rail'){askExit();return}
  if(!pop())railF()}
var held=null,holdT=0;
function key(k,down,rep){idle=Date.now();$('aud').classList.remove('dim');
  if(v.muted||a.muted){v.muted=a.muted=false}
  // OK acts when it is released, so that a long press can mean something else
  if(k==='ok'){if(down){if(rep||held)return;held=foc||1;var f=foc;holdT=setTimeout(function(){holdT=0;if(mode!=='play'&&foc===f)act(f,true)},600)}
    else{var h=held;held=null;if(!h)return;if(holdT){clearTimeout(holdT);holdT=0;ok()}}return}
  if(!down)return;
  if(/^d\d$/.test(k)){digit(k[1]);return}
  if(!$('msg').hidden&&!cur&&mode==='play'&&k!=='back'){msg('');boot(true);return}
  switch(k){
    case 'back':if(!rep)back();return;
    case 'home':case 'menu':if(rep||mode==='dlg')return;if(mode==='home'){if(cur)toPlay()}else openHome(null,true);return;
    case 'toggle':toggle();return;case 'playonly':toggle(true);return;case 'pause':toggle(false);return;
    case 'stop':if(cur){stop();openHome()}return;
    case 'next':case 'chup':if(mode==='play')step(1);return;
    case 'prev':case 'chdown':if(mode==='play')step(-1);return;
    case 'ff':seek(30);return;case 'rw':seek(-30);return;
    case 'guide':if(mode!=='dlg')openHome('guide');return;case 'search':if(mode!=='dlg')openHome('find');return;
    case 'info':if(mode==='play'&&cur)osd(8000);return}
  if(!/^(up|down|left|right)$/.test(k))return;
  if(mode==='play'){if(!cur){openHome();return}if(k==='up'||k==='down'){if(cur.t==='film'&&!cur.ep||rep&&cur.t==='film'){osd();return}var s=k==='up'?1:-1;if(cur.t==='film'||cur.t==='song')s=-s;if(!step(s))osd()}else seek((k==='right'?1:-1)*(rep?20:10));return}
  if(mode==='dlg'){move($('dlg'),k,rep);return}
  if(mode==='list'){if(k==='left'||k==='right'){if(groups.length<2)return;gi=(gi+(k==='left'?1:-1)+groups.length)%groups.length;drawList(cur.x)}else move($('items'),k,rep);return}
  if(zone==='rail'){var L=[].slice.call($('rail').querySelectorAll('.f')),i=L.indexOf(foc);
    if(k==='left'){if(foc)act(foc);return}if(k==='right')return;want=false;i+=k==='down'?1:-1;if(i<0||i>=L.length)return;setF(L[i]);
    // the screen behind follows the menu, once the presses stop
    clearTimeout(drawT);var g=L[i].getAttribute('data-k');if(g!=='back')drawT=setTimeout(function(){if(zone==='rail'&&(g!==sec||stack.length>1))openSec(g)},260);return}
  if(!move($('body'),k,rep)&&k==='right'){save();railF()}}
function ok(){if(mode==='play'){if(!cur)openHome();else if(live())openList();else toggle();return}
  if(!foc&&mode==='home'){toBody();return}act(foc)}
window.boxKey=key;
var KEYS={ArrowUp:'up',ArrowDown:'down',ArrowLeft:'left',ArrowRight:'right',Enter:'ok',Escape:'back',Backspace:'back',GoBack:'back',BrowserBack:'back',XF86Back:'back',ContextMenu:'menu',MediaPlayPause:'toggle',MediaPlay:'playonly',MediaPause:'pause',MediaStop:'stop',MediaTrackNext:'next',MediaTrackPrevious:'prev',MediaFastForward:'ff',MediaRewind:'rw',ChannelUp:'chup',ChannelDown:'chdown',PageUp:'chup',PageDown:'chdown',' ':'toggle'};
function dom(e){if(e.ctrlKey||e.altKey||e.metaKey)return;var k=e.key,down=e.type==='keydown',n=/^\d$/.test(k)?'d'+k:KEYS[k]||(e.keyCode===461?'back':'');
  if(mode==='home'&&sec==='find'&&stack.length===1&&down&&(/^[a-zא-ת]$/i.test(k)||k==='Backspace'&&q||k===' '&&q)){q=k==='Backspace'?q.slice(0,-1):q+k;retype();e.preventDefault();return}
  if(!n)return;e.preventDefault();key(n,down,e.repeat)}
document.addEventListener('keydown',dom);document.addEventListener('keyup',dom);
// remotes that move a pointer, and a mouse
var mx=-1,my=-1,mT=0;
document.addEventListener('mousemove',function(e){if(e.clientX===mx&&e.clientY===my)return;var firstMove=mx<0;mx=e.clientX;my=e.clientY;if(firstMove)return;idle=Date.now();document.body.classList.add('mouse');clearTimeout(mT);mT=setTimeout(function(){document.body.classList.remove('mouse')},4000);
  var f=e.target.closest&&e.target.closest('.f');if(f&&f!==foc&&mode!=='play'){if(mode==='home')zone=$('rail').contains(f)?'rail':'body';if(foc)foc.classList.remove('foc');foc=f;f.classList.add('foc');var r=f.closest('.row');if(r){r._i=items(r).indexOf(f);near(f)}}});
document.addEventListener('click',function(e){idle=Date.now();var f=e.target.closest&&e.target.closest('.f');if(mode==='play'){ok();return}if(f){if(mode==='home')zone=$('rail').contains(f)?'rail':'body';setF(f,true);act(f)}else if(mode==='list')toPlay()});
document.addEventListener('contextmenu',function(e){e.preventDefault();var f=e.target.closest&&e.target.closest('.f');if(f)act(f,true)});
document.addEventListener('wheel',function(e){var B=mode==='home'?$('body'):mode==='list'?$('items'):null;if(!B)return;B.scrollTop+=e.deltaY;rowsOf(B).forEach(function(r){more(r,items(r).length+ROWN)})},{passive:true});

/* ---------- leaving and coming back: on a TV the sound must not go on after the Home button ---------- */
function hide(){if(away)return;away=true;keepPos();if(!cur)return;hide.on=playing()||state==='load';if(live())wipe();else if(yt)ytDo('pauseVideo');else med().pause();if(APP&&APP.keepScreen)try{APP.keepScreen(false)}catch(e){}}
function unhide(){if(!away)return;away=false;if(cur&&live()&&hide.on)start(cur)}
window.boxHide=hide;window.boxShow=unhide;
document.addEventListener('visibilitychange',function(){if(document.hidden)hide();else unhide()});
addEventListener('pagehide',keepPos);
addEventListener('online',function(){if(cur&&cur.t==='tv'&&state==='load'&&tries){si=0;tryTv()}});

/* ---------- start ---------- */
function boot(again){var P=new URLSearchParams(location.search).get('open'),last=get('box.last',null);
  if(P&&!again){openHome(P);return}
  if(first==='home'&&!again){openHome('tv');return}
  var c=last?known(last):israel[0]&&(israel.filter(function(x){return x.he==='קשת 12'})[0]||israel[0]);
  if(c)start({t:'tv',x:c,L:israel,g:c.cc==='il'?'il':''});else openHome('tv');
  if(!get('box.how',0)){put('box.how',1);how()}}
// the same anonymous "+1" as on the phone (see theme.js): the first use, and once a day
function count(){try{var L=localStorage,g=function(k){return L.getItem('stat.'+k)},day=new Date().toDateString();if(!g('kind'))L.setItem('stat.kind','new');if(g('off')==='1'||g('day')===day)return;
  var isNew=g('in')!=='1',was=g('day');L.setItem('stat.day',day);L.setItem('stat.in','1');
  fetch('https://media-center-alerts.ravigdor1.workers.dev/count',{method:'POST',keepalive:true,body:JSON.stringify({app:'media',event:isNew?g('kind'):'day'})}).then(function(r){if(!r.ok)throw 0}).catch(function(){if(was)L.setItem('stat.day',was);else L.removeItem('stat.day');if(isNew)L.removeItem('stat.in')})}catch(e){}}
msg('מרכז המדיה','טוען ערוצים…',true);
var cached=get('tv.ilList','');if(cached)israel=sortIL(parse(cached,'il'));
if(israel.length){msg('');boot();loadIsrael()}else loadIsrael().then(function(){msg('');boot()});
loadGuide();setInterval(loadGuide,36e5);
if(location.hostname!=='localhost')setTimeout(count,4000);
if('serviceWorker' in navigator&&location.protocol==='https:')navigator.serviceWorker.register('../sw.js',{scope:'../'}).catch(function(){});
})();
