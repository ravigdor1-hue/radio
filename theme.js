// Shared color themes and the settings panel (gear) for the radio and TV pages. Loaded in <head> so colors apply before first paint.
// Bump VERSION on every release: the "check for updates" button compares it with the published file.
(function(){
var THEMES=[
 {id:'',name:'מקורי',sw:['#0d2530','#ff5a4e','#f3ecdf']},
 {id:'red-black',name:'אדום ושחור',scheme:'dark',sw:['#0a0a0a','#e10600','#f5f5f5'],
  v:{bg:'#0a0a0a',panel:'#181818',ink:'#f5f5f5',mute:'#a1a1a1',line:'#2f2f2f',acc:'#e10600','on-acc':'#fff',acc2:'#ff3b30',glow:'#ff3b30',dial:'#000',btn:'#222','btn-h':'#2e2e2e'}},
 {id:'yellow-blue',name:'צהוב וכחול',scheme:'dark',sw:['#0b2a5b','#ffd60a','#fffbea'],
  v:{bg:'#0b2a5b',panel:'#12387a',ink:'#fffbea',mute:'#b8c7e6',line:'#2552a0',acc:'#ffd60a','on-acc':'#0b2a5b',acc2:'#ffd60a',glow:'#ffd60a',dial:'#071d42',btn:'#18438f','btn-h':'#1f4fa3'}},
 {id:'blue-red-white',name:'כחול, אדום ולבן',scheme:'light',sw:['#ffffff','#d62828','#0b2a5b'],
  v:{bg:'#ffffff',panel:'#f1f5fc',ink:'#0b2a5b',mute:'#50618a',line:'#cfd9ec',acc:'#d62828','on-acc':'#fff',acc2:'#1d4ed8',glow:'#1d4ed8',dial:'#0b2a5b',btn:'#e6edf9','btn-h':'#d9e3f5'}},
 {id:'soft-night',name:'לילה רך',scheme:'dark',sw:['#1b2230','#7cc4b8','#e6ebf2'],
  v:{bg:'#1b2230',panel:'#232c3d',ink:'#e6ebf2',mute:'#9aa6b8',line:'#323d52',acc:'#7cc4b8','on-acc':'#10231f',acc2:'#9fd8cd',glow:'#7cc4b8',dial:'#141a25',btn:'#2a3447','btn-h':'#333f55'}},
 {id:'lavender',name:'סגול רגוע',scheme:'dark',sw:['#221d33','#b9a4f5','#efeaff'],
  v:{bg:'#221d33',panel:'#2c2642',ink:'#efeaff',mute:'#aba3c4',line:'#3d3558',acc:'#b9a4f5','on-acc':'#1e1530',acc2:'#d2c4ff',glow:'#b9a4f5',dial:'#1a1626',btn:'#352e4e','btn-h':'#3f375c'}},
 {id:'forest',name:'ירוק יער',scheme:'dark',sw:['#15231c','#e3b65c','#eef2e8'],
  v:{bg:'#15231c',panel:'#1d2f26',ink:'#eef2e8',mute:'#a3b3a7',line:'#2c4237',acc:'#e3b65c','on-acc':'#1d1608',acc2:'#8fc79a',glow:'#e3b65c',dial:'#0f1914',btn:'#243a2f','btn-h':'#2c4538'}},
 {id:'sand',name:'חול ומנטה',scheme:'light',sw:['#f6f1e7','#2a9d8f','#2d2a26'],
  v:{bg:'#f6f1e7',panel:'#fffaf1',ink:'#2d2a26',mute:'#7a7266',line:'#e2d9c8',acc:'#2a9d8f','on-acc':'#fff',acc2:'#e76f51',glow:'#2a9d8f',dial:'#2d2a26',btn:'#efe7d8','btn-h':'#e6dcc9'}},
 {id:'sky',name:'אפור ותכלת',scheme:'light',sw:['#eef2f6','#3b82c4','#1f2a37'],
  v:{bg:'#eef2f6',panel:'#ffffff',ink:'#1f2a37',mute:'#64748b',line:'#d5dde7',acc:'#3b82c4','on-acc':'#fff',acc2:'#0ea5a4',glow:'#3b82c4',dial:'#1f2a37',btn:'#e3e9f0','btn-h':'#d8e0ea'}}
];
var KEY='app.theme',root=document.documentElement;
function get(){try{return localStorage.getItem(KEY)||''}catch(e){return ''}}
var css='';
THEMES.forEach(function(t){if(!t.v)return;var s='html[data-app-theme="'+t.id+'"]{color-scheme:'+t.scheme+';';
 for(var k in t.v)s+='--'+k+':'+t.v[k]+';';css+=s+'}\n'});
css+='html[data-app-theme] .sw b,html[data-app-theme] .play,html[data-app-theme] .btn.on,html[data-app-theme] .inst button:first-of-type{color:var(--on-acc)}\n'+
 '.topbar{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:14px}.topbar .sw{margin-bottom:0}'+
 'header .gear{order:2}header #q{order:3}.gear{flex:none;width:44px;height:44px;border-radius:50%;border:1px solid var(--line);background:var(--panel);color:var(--ink);display:grid;place-items:center;padding:0;cursor:pointer;margin-inline-start:auto}'+
 '.setsh{position:fixed;inset:0;z-index:40;background:rgba(0,0,0,.55);display:flex;align-items:flex-end;justify-content:center}.setsh[hidden]{display:none}'+
 '.setsh>div{background:var(--bg);color:var(--ink);width:min(560px,100%);max-height:88vh;overflow:auto;border-radius:18px 18px 0 0;padding:16px 16px 24px;font:16px/1.5 Rubik,system-ui,sans-serif}'+
 '.seth{display:flex;justify-content:space-between;align-items:center}.seth h2{margin:0;font-size:22px}.setsh h3{margin:18px 0 8px;font-size:16px;color:var(--mute);font-weight:500}'+
 '.setx{width:44px;height:44px;border-radius:50%;border:1px solid var(--line);background:var(--panel);color:inherit;font-size:18px;cursor:pointer}'+
 '.thp{display:grid;gap:4px}.thp button{display:flex;align-items:center;gap:10px;min-height:48px;padding:0 12px;border:1px solid var(--line);border-radius:12px;background:var(--panel);color:inherit;font:inherit;text-align:start;cursor:pointer}'+
 '.thp button[aria-checked=true]{outline:2px solid var(--acc)}.thp span{display:inline-flex}.thp span b{width:18px;height:18px;border-radius:50%;border:1px solid rgba(128,128,128,.5);margin-inline-end:-5px}'+
 '.setv{margin:0 0 8px}.setu{min-height:48px;padding:0 20px;border-radius:12px;border:0;background:var(--acc);color:var(--on-acc,#fff);font:inherit;font-weight:500;cursor:pointer}.setu:disabled{opacity:.6}.setm{color:var(--mute);font-size:14px;min-height:1.5em}';
var st=document.createElement('style');st.textContent=css;document.head.appendChild(st);
function apply(id){
 if(id)root.setAttribute('data-app-theme',id);else root.removeAttribute('data-app-theme');
 var m=document.querySelector('meta[name=theme-color]'),t=THEMES.filter(function(x){return x.id===id})[0];
 if(m){if(!m.dataset.orig)m.dataset.orig=m.content;m.content=t&&t.v?t.v.bg:m.dataset.orig}
}
apply(get());
addEventListener('storage',function(e){if(e.key===KEY)apply(e.newValue||'')});
// Coming back to the app while a stream plays in the background, some phones show a blank white screen
// until something on the page changes. Force a fresh frame when the page becomes visible again.
function repaint(){var b=document.body;if(!b)return;requestAnimationFrame(function(){b.style.opacity='0.99';
 requestAnimationFrame(function(){b.style.opacity='';window.scrollBy(0,1);window.scrollBy(0,-1);try{window.dispatchEvent(new Event('resize'))}catch(e){}})})}
document.addEventListener('visibilitychange',function(){if(!document.hidden){repaint();setTimeout(repaint,400)}});
addEventListener('pageshow',function(e){if(e.persisted)repaint()});
document.addEventListener('resume',repaint);
// Settings: gear button at the top-left with color themes and "check for updates"
// "Maximum quality" (on unless turned off): streams start and stay at their best level
// Keep the playing screen in view: once it scrolls off the top, it floats in a corner (✕ closes the float, ⤢ goes back up).
window.appFloat=function(el,active){if(!el||el.__fl)return;el.__fl=1;
 var st=document.createElement('style');st.textContent='.app-float{position:fixed!important;bottom:calc(env(safe-area-inset-bottom,0px) + 14px)!important;inset-inline-end:10px!important;top:auto!important;left:auto;width:min(58vw,360px)!important;height:auto!important;aspect-ratio:16/9!important;max-height:none!important;z-index:70!important;border-radius:12px!important;box-shadow:0 10px 32px #000c!important;animation:appfl .2s ease-out}'+
  '@keyframes appfl{from{opacity:0;transform:translateY(16px)}}.app-flb{display:none;position:absolute;top:4px;z-index:9;width:30px;height:30px;border-radius:50%;border:0;background:#000a;color:#fff;font-size:15px;line-height:30px;padding:0;cursor:pointer}'+
  '.app-float :not(.app-flb):not(video):not(iframe):not(canvas){font-size:12px!important;line-height:1.3!important}.app-float .app-flb{display:block}.app-flx{inset-inline-end:4px}.app-flu{inset-inline-start:4px}';document.head.appendChild(st);
 var ph=document.createElement('div');ph.style.display='none';el.parentNode.insertBefore(ph,el);
 var x=document.createElement('button');x.type='button';x.className='app-flb app-flx';x.textContent='✕';x.setAttribute('aria-label','סגירת החלון הצף');
 var u=document.createElement('button');u.type='button';u.className='app-flb app-flu';u.textContent='⤢';u.setAttribute('aria-label','חזרה למסך הניגון');
 el.appendChild(x);el.appendChild(u);
 var on=false,closed=false,raf=0;
 function set(v){if(v===on)return;on=v;if(v){ph.style.height=el.offsetHeight+'px';ph.style.display='block'}else ph.style.display='none';el.classList.toggle('app-float',v)}
 function check(){raf=0;var big=/landfs/.test(el.className)||document.body.classList.contains('apppip')||document.fullscreenElement;
  var r=(on?ph:el).getBoundingClientRect(),out=r.bottom<40&&r.height>0;if(!out)closed=false;
  var want=out&&!closed&&!big&&!el.hidden&&!(el.closest('[hidden]'))&&active();if(!want&&on&&r.height===0){set(false);return}set(want)}
 addEventListener('scroll',function(){if(!raf)raf=requestAnimationFrame(check)},{passive:true});addEventListener('resize',function(){if(!raf)raf=requestAnimationFrame(check)});
 setInterval(check,1500);
 x.onclick=function(e){e.stopPropagation();closed=true;set(false)};
 u.onclick=function(e){e.stopPropagation();set(false);closed=false;el.scrollIntoView({behavior:'smooth',block:'center'})};
 return {check:check}};
window.appAutoPip=function(){try{return localStorage.getItem('app.autopip')!=='0'}catch(e){return true}};
window.appHQ=function(){try{return localStorage.getItem('app.hq')!=='0'}catch(e){return true}};
window.appHlsCfg=function(base){base=base||{};if(!window.appHQ())return base;var o={};for(var k in base)o[k]=base[k];
 o.capLevelToPlayerSize=false;o.startLevel=-1;o.abrEwmaDefaultEstimate=12e6;o.abrBandWidthFactor=0.95;o.abrBandWidthUpFactor=0.9;o.testBandwidth=false;
 if((o.maxBufferLength||0)<30)o.maxBufferLength=30;return o};
// after the list of levels arrives: jump to the best one (still drops down by itself if the connection can't keep up)
window.appHlsBest=function(h,H){if(!window.appHQ()||!h||!H)return;h.on(H.Events.MANIFEST_PARSED,function(){try{var L=h.levels||[],b=0;for(var i=0;i<L.length;i++)if((L[i].bitrate||0)>(L[b].bitrate||0))b=i;h.nextLevel=b;
  var at=h.audioTracks||[];if(at.length>1){var bi=0;for(var j=0;j<at.length;j++)if((at[j].bitrate||0)>(at[bi].bitrate||0))bi=j;h.audioTrack=bi}}catch(e){}})};
var VERSION='1.39';
var SRC=(document.currentScript&&document.currentScript.src)||'theme.js';
function settings(){
 var nav=document.querySelector('.sw');if(!nav)return;
 var g=document.createElement('button');g.className='gear';g.type='button';g.setAttribute('aria-label','הגדרות');g.title='הגדרות';
 g.innerHTML='<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>';
 // put the gear on the left end of the top row
 var row=nav.parentElement;
 if(row.tagName!=='HEADER'){row=document.createElement('div');row.className='topbar';nav.parentElement.insertBefore(row,nav);row.appendChild(nav)}
 row.appendChild(g);
 var sh=document.createElement('div');sh.className='setsh';sh.hidden=true;
 sh.innerHTML='<div role="dialog" aria-modal="true" aria-labelledby="setT"><div class="seth"><h2 id="setT">הגדרות</h2><button type="button" class="setx" aria-label="סגירה">✕</button></div>'+
  '<h3>🌐 שפה · Language</h3><select class="setlang" translate="no" aria-label="Language" style="width:100%;min-height:48px;border-radius:12px;border:1px solid var(--line);background:var(--panel);color:var(--ink);font:inherit;font-size:17px;padding:0 12px"></select>'+
  '<h3>ערכת צבעים</h3><div class="thp" role="radiogroup" aria-label="ערכת צבעים"></div>'+
  '<h3>איכות שידור</h3><label class="seth" style="min-height:48px;gap:10px;cursor:pointer"><span>🎧 איכות מקסימלית<br><small style="color:var(--mute)">טלוויזיה ושידורים: תמיד הרזולוציה והסאונד הכי גבוהים שיש. בחיבור חלש עלול לגמגם.</small></span><input type="checkbox" class="sethq" style="width:26px;height:26px;accent-color:var(--acc);flex:none"></label>'+
  '<h3>חלון צף</h3><label class="seth" style="min-height:48px;gap:10px;cursor:pointer"><span>🗗 חלון צף אוטומטי ביציאה מהאפליקציה<br><small style="color:var(--mute)">כשיוצאים מהאפליקציה בזמן ניגון, הערוץ או השיר ממשיכים בחלון קטן.</small></span><input type="checkbox" class="setpip" style="width:26px;height:26px;accent-color:var(--acc);flex:none"></label>'+
  '<h3>גרסה</h3><p class="setv">גרסה '+VERSION+'</p><button type="button" class="setu">בדיקת עדכונים</button><p class="setm" aria-live="polite"></p></div>';
 document.body.appendChild(sh);
 var p=sh.querySelector('.thp'),msg=sh.querySelector('.setm'),ub=sh.querySelector('.setu');
 function draw(){var cur=get();p.innerHTML=THEMES.map(function(t){return '<button type="button" role="radio" aria-checked="'+(t.id===cur)+'" data-id="'+t.id+'"><span>'+t.sw.map(function(c){return '<b style="background:'+c+'"></b>'}).join('')+'</span>'+t.name+'</button>'}).join('')}
 var sl=sh.querySelector('.setlang');if(window.appLangs){sl.innerHTML=window.appLangs.map(function(l){return '<option value="'+l[0]+'"'+(l[0]===window.appLangChoice?' selected':'')+'>'+l[1]+'</option>'}).join('');sl.onchange=function(){window.appSetLang(sl.value)}}else sl.parentNode.removeChild(sl);
 var ap=sh.querySelector('.setpip');ap.checked=window.appAutoPip();ap.onchange=function(){try{localStorage.setItem('app.autopip',ap.checked?'1':'0')}catch(e){}};
 var hq=sh.querySelector('.sethq');hq.checked=window.appHQ();hq.onchange=function(){try{localStorage.setItem('app.hq',hq.checked?'1':'0')}catch(e){}try{window.dispatchEvent(new Event('app-hq'))}catch(e){}};
 function open(){draw();msg.textContent='';sh.hidden=false;sh.querySelector('.setx').focus()}
 function close(){sh.hidden=true;g.focus()}
 g.onclick=open;sh.querySelector('.setx').onclick=close;
 sh.onclick=function(e){if(e.target===sh)close()};
 document.addEventListener('keydown',function(e){if(e.key==='Escape'&&!sh.hidden)close()});
 p.onclick=function(e){var x=e.target.closest('[data-id]');if(!x)return;var id=x.getAttribute('data-id');try{localStorage.setItem(KEY,id)}catch(err){}apply(id);draw()};
 ub.onclick=function(){
  ub.disabled=true;msg.textContent='בודק אם יש גרסה חדשה…';
  fetch(SRC.split('?')[0]+'?t='+Date.now(),{cache:'no-store'}).then(function(r){return r.text()}).then(function(t){
   var m=t.match(/VERSION='([^']+)'/),latest=m?m[1]:VERSION;
   msg.textContent=latest!==VERSION?'נמצאה גרסה '+latest+'. מעדכן…':'זו הגרסה האחרונה. מרענן בכל זאת…';
  }).catch(function(){msg.textContent='מרענן…'}).then(function(){
   var jobs=[];
   if('caches' in window)jobs.push(caches.keys().then(function(ks){return Promise.all(ks.map(function(k){return caches.delete(k)}))}));
   if(navigator.serviceWorker)jobs.push(navigator.serviceWorker.getRegistrations().then(function(rs){return Promise.all(rs.map(function(r){return r.update().catch(function(){})}))}));
   return Promise.all(jobs).catch(function(){});
  }).then(function(){setTimeout(function(){location.reload()},600)});
 };
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',settings);else settings();
})();
