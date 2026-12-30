// Shared color themes and the settings panel (gear) for the radio and TV pages. Loaded in <head> so colors apply before first paint.
// Bump VERSION on every release: the "check for updates" button compares it with the published file.
/* In the Android app: favorites, settings and the player's library are also kept by the app itself, so they
   come back even if the page's storage was lost or the app was closed before the browser saved it. */
(function(){var A=window.RadioTVApp;if(!A||!A.kvSet||!A.kvAll)return;
 var SKIP=/^(tv\.health|pl\.(lyrc2|lyrc3|trc2|trc3|tData|pos)|i18n\.|sub\.tr\.|wake\.st|app\.sleepAt)/;
 var LS=window.localStorage,P=Storage.prototype,set0=P.setItem,rm0=P.removeItem,pend={},t=0;
 function flush(){t=0;for(var k in pend){try{A.kvSet(k,pend[k])}catch(e){}}pend={}}
 function q(k,v){if(SKIP.test(k))return;pend[k]=v;if(!t)t=setTimeout(flush,800)}
 try{var all=JSON.parse(A.kvAll()||'{}'),n=0,seeded=all['app.kvseed']==='1';
  if(seeded){for(var k in all){if(k==='app.kvseed')continue;try{if(LS.getItem(k)!==all[k]){set0.call(LS,k,all[k]);n++}}catch(e){}}}
  else{for(var i=0;i<LS.length;i++){var key=LS.key(i);if(!SKIP.test(key))try{A.kvSet(key,LS.getItem(key))}catch(e){}}A.kvSet('app.kvseed','1')}
 }catch(e){}
 P.setItem=function(k,v){if(this===LS)q(String(k),String(v));set0.call(this,k,v)};
 P.removeItem=function(k){rm0.call(this,k);if(this===LS)q(String(k),null)};
 addEventListener('pagehide',flush);document.addEventListener('visibilitychange',function(){if(document.hidden)flush()});
})();
/* On a computer. appWin = inside the Windows app, appPC = any Windows computer, appPc(text) = the same text, for a computer. */
(function(){var A=window.RadioTVApp;window.appWin=!!(A&&A.platform&&A.platform()==='win');window.appPC=window.appWin||(!A&&/Windows NT/.test(navigator.userAgent));
 window.appPc=function(t){return window.appPC?String(t).replace(/טלפון/g,'מחשב').replace(/\(Smart View\)/g,'(Windows + K)'):t};
 window.WIN_URL='https://github.com/ravigdor1-hue/radio/releases/latest/download/MediaCenter-Setup.exe';
 if(!window.appPC)return;
 document.addEventListener('DOMContentLoaded',function(){var w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT),n;while((n=w.nextNode()))if(/טלפון/.test(n.nodeValue)&&!/SCRIPT|STYLE/.test(n.parentNode.nodeName))n.nodeValue=window.appPc(n.nodeValue)});
})();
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
 '.gearw{display:flex;gap:6px;align-items:center;flex:none;margin-inline-start:auto}header .gearw{order:2}.gearw .gear{margin:0}.slp{flex:none;min-width:44px;height:44px;border-radius:22px;border:1px solid var(--line);background:var(--panel);color:var(--ink);display:flex;align-items:center;justify-content:center;gap:2px;padding:0 8px;cursor:pointer;font:600 14px Rubik,system-ui,sans-serif}.slp.on{background:var(--acc);color:var(--on-acc,#fff);border-color:var(--acc)}.slp b{font-weight:600;font-variant-numeric:tabular-nums}'+
 '.slg{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}.slg button,.slr button,.btr button{min-height:48px;border-radius:12px;border:1px solid var(--line);background:var(--panel);color:inherit;font:inherit;font-weight:500;cursor:pointer}.slg button.cur{outline:2px solid var(--acc)}'+
 '.slbig{font-size:40px;font-weight:700;text-align:center;margin:8px 0;font-variant-numeric:tabular-nums}.slr,.btr{display:flex;gap:8px;flex-wrap:wrap}.slr button,.btr button{flex:1;padding:0 12px}.slr .pri,.btr .pri{background:var(--acc);color:var(--on-acc,#fff);border-color:var(--acc)}.sln{color:var(--mute);font-size:14px;margin:10px 0 0}'+
 '.btst{display:flex;align-items:center;gap:8px;min-height:44px;margin-bottom:8px}.btst i{width:12px;height:12px;border-radius:50%;background:var(--mute);flex:none}.btst.on i{background:#22c55e}.btl{display:grid;gap:6px;margin-top:8px}.btl button{min-height:48px;border-radius:12px;border:1px solid var(--line);background:var(--panel);color:inherit;font:inherit;text-align:start;padding:0 12px;cursor:pointer}.btl button.cur{outline:2px solid var(--acc)}'+
 '.btv{display:flex;align-items:center;gap:10px;margin-top:12px}.btv input{flex:1;accent-color:var(--acc);height:32px}.btv b{min-width:44px;text-align:center;font-variant-numeric:tabular-nums}'+
 '.wkl{display:grid;gap:8px}.wk{display:flex;align-items:center;gap:10px;border:1px solid var(--line);border-radius:14px;background:var(--panel);padding:10px 12px}.wk.off{opacity:.55}.wk .t{flex:1;min-width:0}.wk .t b{font-size:26px;font-variant-numeric:tabular-nums;display:block;line-height:1.1}.wk .t small{color:var(--mute);display:block}.wk input{width:26px;height:26px;accent-color:var(--acc);flex:none}.wk button{min-height:44px;min-width:44px;border-radius:12px;border:1px solid var(--line);background:transparent;color:inherit;font:inherit;cursor:pointer}'+
 '.wkf{border:1px solid var(--acc);border-radius:14px;padding:12px;display:grid;gap:10px;margin-top:8px}.wkf input[type=time]{font:600 34px Rubik,system-ui,sans-serif;background:var(--panel);color:var(--ink);border:1px solid var(--line);border-radius:12px;padding:4px 12px;width:100%;box-sizing:border-box;text-align:center}.wkf select{min-height:48px;border-radius:12px;border:1px solid var(--line);background:var(--panel);color:var(--ink);font:inherit;padding:0 10px}'+
 '.wktm{display:flex;align-items:center;justify-content:center;gap:6px}.wktm select{font:700 44px Rubik,system-ui,sans-serif;min-height:76px;width:120px;text-align:center;text-align-last:center;border-radius:16px;border:1px solid var(--line);background:var(--panel);color:var(--ink);padding:0 6px;appearance:none;-webkit-appearance:none;cursor:pointer}.wktm b{font-size:40px}.wktb{font:700 44px Rubik,system-ui,sans-serif;min-height:76px;width:120px;border-radius:16px;border:1px solid var(--line);background:var(--panel);color:var(--ink);cursor:pointer;font-variant-numeric:tabular-nums}.wktb.on{border:3px solid var(--acc)}.wkgr{display:grid;grid-template-columns:repeat(6,1fr);gap:6px}.wkgr button{min-height:48px;border-radius:12px;border:1px solid var(--line);background:var(--panel);color:var(--ink);font:600 19px Rubik,system-ui,sans-serif;cursor:pointer;font-variant-numeric:tabular-nums;padding:0}.wkgr button.cur{background:var(--acc);color:var(--on-acc,#fff);border-color:var(--acc)}.wkold{border:1px solid #e5484d;border-radius:12px;padding:10px 12px;color:var(--ink);font-size:15px;line-height:1.45}.wkold a{color:var(--acc);font-weight:600}.wklog{margin-top:10px}.wklog summary{min-height:44px;display:flex;align-items:center;cursor:pointer;color:var(--acc);font-weight:600}.wklog pre{white-space:pre-wrap;font:14px/1.5 Rubik,system-ui,sans-serif;background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:10px;margin:0;max-height:260px;overflow:auto}.wksp{width:100%}'+
 '.wkmb{min-height:40px;border:0;background:none;color:var(--acc);font:inherit;font-size:15px;cursor:pointer;text-align:start;padding:0}.wkml{display:grid;gap:6px}.wkml div{display:flex;align-items:center;gap:8px;border:1px solid var(--line);border-radius:12px;background:var(--panel);padding:4px 4px 4px 12px;min-height:48px}.wkml div span{flex:1}.wkml div button{width:44px;height:44px;border-radius:50%;border:1px solid var(--line);background:transparent;color:inherit;font-size:16px;cursor:pointer}'+
 '.wkd{display:grid;grid-template-columns:repeat(7,1fr);gap:4px}.wkd button{min-height:44px;border-radius:50%;aspect-ratio:1;border:1px solid var(--line);background:var(--panel);color:inherit;font:inherit;font-weight:600;cursor:pointer;padding:0}.wkd button[aria-pressed=true]{background:var(--acc);color:var(--on-acc,#fff);border-color:var(--acc)}.wkc{display:flex;align-items:center;gap:10px;min-height:44px}.wkc input{width:24px;height:24px;accent-color:var(--acc)}'+
 '.wkring{position:fixed;top:0;right:0;bottom:0;left:0;z-index:70;background:var(--bg);color:var(--ink);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:20px;padding:24px;text-align:center;font:18px Rubik,system-ui,sans-serif}.wkring[hidden]{display:none}.wkring h2{font-size:34px;margin:0}.wkring .clk{font-size:64px;font-weight:700;font-variant-numeric:tabular-nums}.wkring button{min-height:64px;width:min(320px,90vw);border-radius:20px;border:1px solid var(--line);background:var(--panel);color:inherit;font:600 22px Rubik,system-ui,sans-serif;cursor:pointer}.wkring .pri{background:var(--acc);color:var(--on-acc,#fff);border-color:var(--acc)}'+
 '.setsh{position:fixed;top:0;right:0;bottom:0;left:0;z-index:40;background:rgba(0,0,0,.55);display:flex;align-items:flex-end;justify-content:center}.setsh[hidden]{display:none}'+
 '.setsh>div{background:var(--bg);color:var(--ink);width:min(560px,100%);max-height:88vh;overflow:auto;border-radius:18px 18px 0 0;padding:16px 16px 24px;font:16px/1.5 Rubik,system-ui,sans-serif}'+
 '.seth{display:flex;justify-content:space-between;align-items:center}.seth h2{margin:0;font-size:22px}.setsh h3{margin:18px 0 8px;font-size:16px;color:var(--mute);font-weight:500}'+
 '.setx{width:44px;height:44px;border-radius:50%;border:1px solid var(--line);background:var(--panel);color:inherit;font-size:18px;cursor:pointer}'+
 '.thp{display:grid;gap:4px}.thp button{display:flex;align-items:center;gap:10px;min-height:48px;padding:0 12px;border:1px solid var(--line);border-radius:12px;background:var(--panel);color:inherit;font:inherit;text-align:start;cursor:pointer}'+
 '.thp button[aria-checked=true]{outline:2px solid var(--acc)}.thp span{display:inline-flex}.thp span b{width:18px;height:18px;border-radius:50%;border:1px solid rgba(128,128,128,.5);margin-inline-end:-5px}'+
 // four tabs, the sleep button and the gear stay in one row on a phone
 '@media(max-width:480px){html:not(.bigt) header:has(>.sw){gap:6px;padding-left:12px;padding-right:12px}html:not(.bigt) .sw{gap:0}html:not(.bigt) .sw a,html:not(.bigt) .sw b{padding:0 9px;font-size:15px}html:not(.bigt) .gearw{gap:4px}html:not(.bigt) .slp{padding:0 4px}}'+
 // a wide screen with a mouse: windows open in the middle, thin scroll bars
 '@media(min-width:900px) and (hover:hover) and (pointer:fine){.setsh,.csh,.sheet,.pick{align-items:center!important}.setsh>div,.csh>div,.sheet>div,.pick>div{border-radius:18px!important;box-shadow:0 20px 60px #0009}}'+
 '@media(hover:hover) and (pointer:fine){*{scrollbar-width:thin;scrollbar-color:var(--line) transparent}}.setk{display:grid;grid-template-columns:auto 1fr;gap:6px 14px;margin:8px 0 0;font-size:15px}.setk kbd{font:600 14px Rubik,system-ui,sans-serif;direction:ltr;justify-self:start;border:1px solid var(--line);border-radius:8px;background:var(--panel);padding:2px 9px}'+
 '.setv{margin:0 0 8px}.setu{min-height:48px;padding:0 20px;border-radius:12px;border:0;background:var(--acc);color:var(--on-acc,#fff);font:inherit;font-weight:500;cursor:pointer}.setu:disabled{opacity:.6}.setm{color:var(--mute);font-size:14px;min-height:1.5em}';
/* Large system font: inside the Android app the phone's font size enlarges all text on the page but not the boxes around it.
   Measure by how much, and only then (html.bigt from 15%, html.bigt2 from 45%) rearrange rows and buttons to make room; the normal look has none of this.
   --tz = the enlargement. font-size:calc(Npx*var(--c1)) = N px, not enlarged; --c3 = enlarged up to 1.3 times; --c5 = up to 1.5 times. */
(function(){var p=document.createElement('div'),z=1;p.style.cssText='position:absolute;visibility:hidden;font-size:100px;line-height:1';p.textContent='א';
 root.appendChild(p);z=p.offsetHeight/100;p.remove();if(!(z>=1.15))return;
 root.classList.add('bigt');if(z>=1.45)root.classList.add('bigt2');var s=root.style;s.setProperty('--tz',z);
 s.setProperty('--c1',1/z);s.setProperty('--c3',Math.min(1,1.3/z));s.setProperty('--c5',Math.min(1,1.5/z))})();
css+=`
html.bigt .topbar,html.bigt header{flex-wrap:wrap}
html.bigt .sw{flex:1 1 auto;max-width:100%;overflow-x:auto;scrollbar-width:none}
html.bigt .sw a,html.bigt .sw b{flex:1 0 auto;justify-content:center;padding:0 10px;white-space:nowrap;font-size:calc(16px*var(--c5))}
html.bigt .slp{font-size:calc(14px*var(--c3))}
html.bigt .setx{flex:none;line-height:1;font-size:calc(18px*var(--c3))}
html.bigt .app-fold{line-height:1;font-size:calc(16px*var(--c1))}
html.bigt .seth{gap:10px}
html.bigt .seth h2{font-size:calc(22px*var(--c5))}
html.bigt .slg{grid-template-columns:repeat(auto-fit,minmax(min(100%,calc(66px*var(--tz))),1fr))}
html.bigt .slg button{padding:4px 6px;line-height:1.25}
html.bigt .slbig{font-size:calc(40px*var(--c3))}
html.bigt .slr button,html.bigt .btr button{flex:1 1 auto;padding:6px 10px}
html.bigt .setu{padding:8px 16px;line-height:1.3}
html.bigt2 .wk{flex-wrap:wrap}
html.bigt2 .wk .t{flex:1 1 100%}
html.bigt .wktm select,html.bigt .wktb{font-size:calc(44px*var(--c3))}
html.bigt .wktm b{font-size:calc(40px*var(--c3))}
html.bigt .wkd button{font-size:calc(16px*var(--c3))}
html.bigt .wkring h2{font-size:calc(34px*var(--c3))}
html.bigt .wkring .clk{font-size:calc(64px*var(--c3))}`;
css+=`
.gear{position:relative}.gear.upd::after{content:"";position:absolute;top:1px;inset-inline-end:1px;width:11px;height:11px;border-radius:50%;background:#e10600;border:2px solid var(--bg)}
.updw{position:fixed;top:0;right:0;bottom:0;left:0;z-index:60;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;padding:20px}
.updw>div{background:var(--bg);color:var(--ink);border:1px solid var(--line);border-top:6px solid var(--acc);border-radius:16px;width:100%;max-width:400px;max-height:100%;overflow:auto;box-sizing:border-box;padding:22px 18px;display:flex;flex-direction:column;gap:12px;text-align:center;box-shadow:0 10px 30px rgba(0,0,0,.5);font:16px/1.4 Rubik,system-ui,sans-serif}
.updw h2{margin:0;font-size:22px;font-weight:700}.updw p{margin:0}.updw small{font-size:13px;color:var(--mute);line-height:1.35}
.updw button{flex:none;border-radius:12px;font:600 16px/1.2 Rubik,system-ui,sans-serif;padding:12px;min-height:48px;cursor:pointer;background:transparent;color:inherit;border:2px solid var(--mute)}
.updw h3{margin:4px 0 -6px;font-size:16px;font-weight:600;text-align:start}.updn{margin:0;padding:0;padding-inline-start:1.5em;text-align:start;font-size:15px;line-height:1.4}.updn li{margin:0 0 6px;overflow-wrap:anywhere}.updw .updn{flex:0 1 auto;min-height:96px;max-height:34vh;overflow:auto}
.setn summary{cursor:pointer;min-height:44px;display:flex;align-items:center;font-weight:600}.setn b{display:block;margin:8px 0 4px}
.updw .y{background:var(--acc);color:var(--on-acc,#fff);border:0;font-size:18px;font-weight:700;padding:15px;min-height:54px}.updw button:disabled{opacity:.6}
.langw .lg{display:grid;grid-template-columns:1fr 1fr;gap:10px}.langw .lg button{font-size:18px;min-height:54px}
.langw select{width:100%;min-height:48px;border-radius:12px;border:1px solid var(--line);background:var(--panel);color:var(--ink);font:inherit;padding:0 12px}
html.bigt .langw .lg{grid-template-columns:1fr}html.bigt .langw .lg button{font-size:calc(17px*var(--c5))}
html.bigt .updw{padding:12px}html.bigt .updw>div{padding:16px 14px}
html.bigt .updw h3{font-size:calc(16px*var(--c5))}html.bigt .updw .updn{font-size:calc(15px*var(--c5))}html.bigt .updw h2{font-size:calc(22px*var(--c5))}html.bigt .updw>div,html.bigt .updw button{font-size:calc(16px*var(--c5))}html.bigt .updw .y{font-size:calc(18px*var(--c5))}html.bigt .updw small{font-size:calc(13px*var(--c5))}`;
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
// Keep the playing screen in view: once it reaches the top bar while scrolling, it stays pinned there
// at its normal size, and only what is below it scrolls.
// Pins the playing screen (and the rows above it, given in more) to the top of the window while the page scrolls.
// The top header is not sticky on these pages, so it scrolls away and only the pinned group stays.
window.appFloat=function(el,active,more){if(!el||el.__fl)return;el.__fl=1;
 var els=(more||[]).filter(Boolean).concat([el]);
 var st=document.createElement('style');st.textContent='body>header{position:relative!important}.app-pin{position:fixed!important;z-index:6!important;margin:0!important}.app-pinbg{position:fixed;left:0;right:0;top:0;z-index:5;background:var(--bg);box-shadow:0 10px 24px -8px #000c;pointer-events:none}.app-fold{position:fixed;left:50%;transform:translateX(-50%);z-index:7;width:60px;height:28px;border-radius:14px;border:1px solid var(--line);background:var(--panel);color:var(--ink);font-size:13px;line-height:1;padding:0;cursor:pointer;box-shadow:0 6px 14px -6px #000a}.app-fold[hidden]{display:none}';document.head.appendChild(st);
 var bg=document.createElement('div');bg.className='app-pinbg';bg.hidden=true;document.body.appendChild(bg);
 var phs=els.map(function(e){var ph=document.createElement('div');ph.style.display='none';e.parentNode.insertBefore(ph,e);return ph});
 var on=false,raf=0,off=[],folded=false;
 var fb=document.createElement('button');fb.type='button';fb.className='app-fold';fb.hidden=true;document.body.appendChild(fb);
 function fbDraw(){fb.hidden=!(on||folded);if(on){fb.textContent='▲';fb.setAttribute('aria-label','קיפול המסך');fb.style.top=Math.max(0,(parseFloat(bg.style.height)||0)-20)+'px'}else if(folded){fb.textContent='▼';fb.setAttribute('aria-label','הצגת המסך');fb.style.top='0px'}}
 fb.onclick=function(){folded=!folded;if(folded)set(false);check();fbDraw()};
 function place(){var h=0;els.forEach(function(e,i){var r=phs[i].getBoundingClientRect();e.style.top=(6+off[i])+'px';e.style.left=r.left+'px';e.style.width=r.width+'px';h=Math.max(h,6+off[i]+e.offsetHeight)});bg.style.height=(h+6)+'px';document.documentElement.style.setProperty('--pinh',(h+170>innerHeight?-999:h+6)+'px');fbDraw()}
 function set(v){if(v===on){if(v)place();return}on=v;
  if(v){var t0=els[0].getBoundingClientRect().top;off=els.map(function(e){return e.offsetHeight?e.getBoundingClientRect().top-t0:0});
   els.forEach(function(e,i){if(!e.offsetHeight)return;var ph=phs[i],cs=getComputedStyle(e);ph.style.height=e.offsetHeight+'px';ph.style.marginBottom=cs.marginBottom;ph.style.marginTop=cs.marginTop;ph.style.width='100%';ph.style.display='block';e.classList.add('app-pin')});bg.hidden=false;place()}
  else{els.forEach(function(e,i){phs[i].style.display='none';e.classList.remove('app-pin');e.style.top=e.style.left=e.style.width=''});bg.hidden=true;document.documentElement.style.removeProperty('--pinh')}fbDraw()}
 function check(){raf=0;var big=/landfs/.test(el.className)||document.body.classList.contains('apppip')||document.fullscreenElement;
  var r=(on?phs[0]:els[0]).getBoundingClientRect(),out=r.top<6&&el.getBoundingClientRect().height>0;
  if(!out)folded=false;
  set(out&&!folded&&!big&&!el.hidden&&!el.closest('[hidden]')&&active());fbDraw()}
 addEventListener('scroll',function(){if(!raf)raf=requestAnimationFrame(check)},{passive:true});addEventListener('resize',function(){if(on){set(false)}if(!raf)raf=requestAnimationFrame(check)});
 setInterval(check,1500);
 return {check:check}};
/* Swipe up / down on the right side of the playing screen: louder / quieter (touch only).
   In the Android app (28+) it moves the phone's own volume, elsewhere the page's volume.
   el = the screen; get()/set(0..1) = the page's volume (set also ends mute); muted() = the page is muted;
   from(e) = where the "right side" starts, as a part of the width (default half; a scrolling area gives a narrow strip, so it can still scroll).
   A swipe that starts elsewhere scrolls the page as always, and a sideways one is left to the page (seek). */
window.appVolSwipe=function(el,o){if(!el||el.__vs)return;el.__vs=1;
 var A=window.RadioTVApp,sys=!!(A&&A.volGet&&A.volSet),g=null,hideT=0;
 if(!document.getElementById('volcss')){var st=document.createElement('style');st.id='volcss';
  st.textContent='.volb{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);z-index:8;display:flex;align-items:center;gap:10px;direction:ltr;background:#000c;color:#fff;border-radius:16px;padding:10px 16px;font:600 18px Rubik,system-ui,sans-serif;pointer-events:none;white-space:nowrap}.volb[hidden]{display:none}.volb i{display:block;width:90px;height:6px;border-radius:3px;background:#fff4;overflow:hidden}.volb i b{display:block;height:100%;background:var(--acc)}.volb span{min-width:2.8em;text-align:end;font-variant-numeric:tabular-nums}html.bigt .volb{font-size:calc(18px*var(--c3))}';document.head.appendChild(st)}
 var b=document.createElement('div');b.className='volb';b.hidden=true;b.setAttribute('translate','no');b.innerHTML='<em style="font-style:normal">🔊</em><i><b></b></i><span></span>';
 function show(v){var n=Math.round(v*100);if(b.parentNode!==el)el.appendChild(b);b.firstChild.textContent=n?'🔊':'🔇';b.querySelector('b').style.width=n+'%';b.lastChild.textContent=n+'%';b.hidden=false;clearTimeout(hideT);hideT=setTimeout(function(){b.hidden=true},900)}
 el.addEventListener('touchstart',function(e){g=null;if(e.touches.length!==1||e.target.closest('input,select,textarea'))return;
  var t=e.touches[0],r=el.getBoundingClientRect(),f=o.from?o.from(e):.5;if(f==null||t.clientX<r.left+r.width*f)return;
  g={x:t.clientX,y:t.clientY,on:false,h:Math.max(180,Math.min(320,r.height*.7)),t:e.target,free:getComputedStyle(el).touchAction==='none'};
  // on the touched element itself: pages redraw their buttons, and a removed element's touches no longer reach el
  g.t.addEventListener('touchmove',move,{passive:false});g.t.addEventListener('touchend',end);g.t.addEventListener('touchcancel',end)},{passive:true});
 el.addEventListener('touchmove',function(){},{passive:false});
 function move(e){if(!g)return;if(e.touches.length!==1){g=null;return}var t=e.touches[0],dx=t.clientX-g.x,dy=t.clientY-g.y;
  if(!g.on){if(Math.abs(dx)>=Math.abs(dy)){if(Math.abs(dx)>8)g=null;return}
   if(e.cancelable)e.preventDefault();else if(!g.free){g=null;return}if(Math.abs(dy)<10)return;
   // ends whatever a button or the split screen started on the press (hold to run, long press)
   g.on=true;g.t.dispatchEvent(new PointerEvent('pointercancel',{bubbles:true}));
   g.y=t.clientY;dy=0;g.v=sys?A.volGet()/100:(o.muted()?0:o.get())}
  if(e.cancelable)e.preventDefault();var v=Math.max(0,Math.min(1,g.v-dy/g.h));
  if(sys){var n=Math.round(v*100);if(n!==g.n){g.n=n;A.volSet(n);if(dy<0&&(o.muted()||!o.get()))o.set(o.get()||1)}}else o.set(Math.round(v*100)/100);
  show(v)}
 function end(e){var t=e.currentTarget;t.removeEventListener('touchmove',move);t.removeEventListener('touchend',end);t.removeEventListener('touchcancel',end);if(g&&g.on)el.__volEnd=Date.now();g=null}
 // the end of a swipe is not a tap
 el.addEventListener('click',function(e){if(el.__volEnd&&Date.now()-el.__volEnd<350){e.stopPropagation();e.preventDefault()}},true)};
/* What happens when leaving or closing the app while something plays (setting app.leave):
   'pip' (default) = floating window for video, and sound in the background for the rest (radio, headphones mode, or when no window opens);
   'audio' = always sound only in the background, also after closing the app (like YouTube); 'stop' = stop. */
// (stored under a new name: the user asked that the floating window open only from its button, so everyone starts again from 'audio')
window.appLeave=function(){try{var v=localStorage.getItem('app.leave2');if(v==='audio'||v==='pip'||v==='stop')return v}catch(e){}return 'audio'};
window.appAutoPip=function(){return window.appLeave()==='pip'};
// buttons of the app's floating window: 'yt' = 🎧 ⏯ ⏭ (like YouTube, default), 'arrows' = ⏮ ⏯ ⏭
window.appPipLayout=function(){try{return localStorage.getItem('app.piplay')==='arrows'?'arrows':'yt'}catch(e){return 'yt'}};
function pipLaySend(){var A=window.RadioTVApp;if(A&&A.pipLayout)try{A.pipLayout(window.appPipLayout())}catch(e){}}
pipLaySend();
/* Background sound in the Android app: pages report what is playing now (appBgNow), and when the app goes to the background
   the app itself keeps playing it with the phone's player and a notification, even after the app is closed.
   On return the app hands it back: 'appbgin' event with the item, and the page goes on playing it. */
var bgItem=null;
function bgApp(){var A=window.RadioTVApp;return A&&A.bgSet?A:null}
function bgSend(){var A=bgApp();if(!A)return;try{A.bgSet(bgItem&&window.appLeave()!=='stop'?JSON.stringify(bgItem):'')}catch(e){}}
window.appBgOk=function(){return !!bgApp()};
// Newer app versions have more buttons in the media notification (⏮ ⏭ and more): there the page reports in the background also
// while paused or switching. sw = when a switch started: until it plays (up to 8 seconds) it counts as playing, not as paused.
window.appBgMore=function(){var A=bgApp();return !!(document.hidden&&A&&A.bgCmds)};
var bgLate;
window.appBgPaused=function(m,sw,rep){if(!m.paused)return false;if(Date.now()-(sw||0)>8000)return true;clearTimeout(bgLate);bgLate=setTimeout(rep,8500);return false};
// what ⏮ ⏭ move through once the app is closed and the page is gone: up to 15 on each side of what plays, in the order of ⏭
window.appBgList=function(L,i,f){var n=L.length,q=[],qi=0;if(i<0||n<2)return {};var k=Math.min(15,Math.floor((n-1)/2)),a=-k,b=n<=31?n-1-k:15;
 for(var d=a;d<=b;d++){if(!d)qi=q.length;q.push(f(L[((i+d)%n+n)%n]))}return {q:q,qi:qi}};
window.appBgNow=function(it){bgItem=it&&it.url?it:null;bgSend()};
function bgPeek(){var A=bgApp();if(!A||!A.bgPeek)return null;try{var s=A.bgPeek();return s?JSON.parse(s):null}catch(e){return null}}
// the app took over the sound: pages stop their own playback (without counting it as the user's pause)
window.appBgOut=function(){window.appBgAway=true;try{window.dispatchEvent(new Event('appbgout'))}catch(e){}};
// back in the app (or opened again after it was closed): the page of that kind takes the sound back from the app
window.appBgIn=function(){window.appBgAway=false;var it=bgPeek();if(!it)return;
 if(it.kind!==window.appBgKind){if(it.kind==='tv'||it.kind==='radio'){var base=SRC.split('?')[0].replace(/theme\.js$/,'');location.href=base+(it.kind==='tv'?'tv/':'')}return}
 try{bgApp().bgTake()}catch(e){}try{window.dispatchEvent(new CustomEvent('appbgin',{detail:it}))}catch(e){}};
// setting 'stop': leaving the app stops playing (not while a floating window is open)
document.addEventListener('visibilitychange',function(){if(!document.hidden||window.appLeave()!=='stop'||document.pictureInPictureElement||document.body.classList.contains('apppip'))return;
 setTimeout(function(){if(document.hidden&&!document.body.classList.contains('apppip'))window.appBgOut()},800)});
// back on screen and the app's player isn't holding the sound: the page is in charge again
document.addEventListener('visibilitychange',function(){if(!document.hidden&&window.appBgAway&&!bgPeek())window.appBgAway=false});
/* A phone call (also WhatsApp and the like): the Android app calls appHold(true) when it rings or is dialled, and appHold(false) when it is over.
   What was playing is paused and then goes on; what was already paused stays so. Pages say how through window.appCallPage:
   on() = something is playing, pause(), play(), here() = can go on only while it is on screen. */
(function(){var held=false,late=false,at=0,touch=0,cut=0;
 window.appTouch=function(){touch=Date.now()};
 ['pointerdown','keydown'].forEach(function(e){document.addEventListener(e,window.appTouch,true)});
 // the phone may take the sound a moment before the app hears of the call: a pause nobody asked for still counts as playing
 window.appCutNow=function(){if(Date.now()-touch>1500)cut=Date.now()};
 window.appCut=function(){return Date.now()-cut<3000};
 document.addEventListener('pause',function(e){if(!e.target.ended)window.appCutNow()},true);
 // Started during the call: by the user, it is theirs from now on. By itself (a channel that finished loading, a reconnect), it is paused again.
 document.addEventListener('playing',function(){if(!held)return;if(touch>at)held=false;else setTimeout(function(){if(held)window.appCallPage.pause()},0)},true);
 // YouTube's player: touches inside it can't be seen here
 window.appHeldPlay=function(){if(held&&Date.now()-at>3000)held=false};
 function go(){held=late=false;window.appCallPage.play()}
 window.appHold=function(on){var p=window.appCallPage;if(!p)return false;
  if(on){late=false;if(held)return true;if(!p.on())return false;held=true;at=Date.now();p.pause();return true}
  if(!held)return false;
  if(document.hidden&&(window.appLeave()==='stop'||p.here&&p.here()))late=true;else go();
  return true};
 document.addEventListener('visibilitychange',function(){if(!document.hidden&&late)setTimeout(function(){if(late&&held)go()},300)});
 addEventListener('appsleep',function(){held=late=false})})();
/* Inside the Android app: tell it whether something is playing, so leaving the app opens the floating window (radio, TV, player). Follows the setting. */
var APK_URL='https://raw.githubusercontent.com/ravigdor1-hue/radio/apk-release/media-center.apk',flNow=false;
window.appPipState=function(on){flNow=!!on;var A=window.RadioTVApp;if(!A||!A.setVideoPlaying)return;try{A.setVideoPlaying(flNow&&window.appAutoPip())}catch(e){}};
addEventListener('pagehide',function(){var A=window.RadioTVApp;if(A&&A.setVideoPlaying)try{A.setVideoPlaying(false)}catch(e){}});
/* The screen stays on while a picture is being watched, and may turn off as usual for sound only or a paused picture.
   Pages say what is on through window.appWatch: 'play' = a picture is playing, 'wait' = loading or reconnecting, '' = nothing to look at.
   The Android app (31 and up) holds the screen itself; in a browser, and in older apps where possible, the page asks for it. */
(function(){var on=false,seen=0,lock=null,asking=false,retry=0,WAIT=120000;
 function ask(){if(lock||asking||!navigator.wakeLock||document.hidden||Date.now()<retry)return;asking=true;
  navigator.wakeLock.request('screen').then(function(l){asking=false;if(!on){l.release().catch(function(){});return}lock=l;l.addEventListener('release',function(){if(lock===l)lock=null})},function(){asking=false;retry=Date.now()+30000})}
 function set(v){var A=window.RadioTVApp,own=A&&A.keepScreen;
  if(v!==on){on=v;if(own)try{A.keepScreen(v)}catch(e){}if(!v&&lock){var l=lock;lock=null;l.release().catch(function(){})}}
  if(on&&!own)ask()}
 function check(){var s='';try{s=window.appWatch?window.appWatch():''}catch(e){}
  if(s==='play')seen=Date.now();
  // a broken broadcast doesn't keep the screen on all night
  set(s==='play'||s==='wait'&&Date.now()-seen<WAIT)}
 setInterval(check,2000);
 ['playing','pause','ended'].forEach(function(e){document.addEventListener(e,function(){setTimeout(check,50)},true)});
 document.addEventListener('visibilitychange',function(){retry=0;check()});
 addEventListener('appsleep',function(){seen=0;setTimeout(check,50)});
 addEventListener('pagehide',function(){set(false)})})();
window.appHQ=function(){try{return localStorage.getItem('app.hq')!=='0'}catch(e){return true}};
window.appHlsCfg=function(base){base=base||{};if(!window.appHQ())return base;var o={};for(var k in base)o[k]=base[k];
 o.capLevelToPlayerSize=false;o.startLevel=-1;o.abrEwmaDefaultEstimate=12e6;o.abrBandWidthFactor=0.95;o.abrBandWidthUpFactor=0.9;o.testBandwidth=false;
 if((o.maxBufferLength||0)<30)o.maxBufferLength=30;return o};
// after the list of levels arrives: jump to the best one (still drops down by itself if the connection can't keep up)
window.appHlsBest=function(h,H){if(!window.appHQ()||!h||!H)return;h.on(H.Events.MANIFEST_PARSED,function(){try{var L=h.levels||[],b=0;for(var i=0;i<L.length;i++)if((L[i].bitrate||0)>(L[b].bitrate||0))b=i;h.nextLevel=b;
  var at=h.audioTracks||[];if(at.length>1){var bi=0;for(var j=0;j<at.length;j++)if((at[j].bitrate||0)>(at[bi].bitrate||0))bi=j;h.audioTrack=bi}}catch(e){}})};
// With every new VERSION add its line to news.json: what is new, in plain Hebrew, for the update window.
var VERSION='2.15';
var SRC=(document.currentScript&&document.currentScript.src)||'theme.js';
var KEYS=[['רווח','ניגון או עצירה'],['M','השתקה'],['F','מסך מלא'],['↑ ↓','בטלוויזיה: ערוץ קודם או הבא. ברדיו ובנגן: עוצמת הקול'],['← →','10 שניות אחורה או קדימה'],['11 … 15','בטלוויזיה: מקלידים את מספר הערוץ'],['N  P','בנגן: השיר הבא או הקודם'],['G  R','בטלוויזיה: לוח שידורים, הקלטה']].concat(window.appWin?[['Ctrl+1 2 3','רדיו, טלוויזיה, נגן'],['Ctrl + −','הגדלה או הקטנה של התצוגה'],['F11','החלון על כל המסך']]:[]);
// one place to decide whether a key press is for the page: not while typing, not in an open window, not with Ctrl/Alt
window.appKey=function(e){if(e.ctrlKey||e.altKey||e.metaKey||e.defaultPrevented)return '';var t=e.target;
 if(t.closest&&t.closest('input:not([type=range]):not([type=checkbox]),select,textarea,[contenteditable],[role=dialog]'))return '';
 var c=e.code;if(c==='Space'&&t.closest&&t.closest('button,a,summary,[tabindex]'))return '';if(/^Arrow/.test(c)&&t.type==='range')return '';return c};
// the wheel moves rows of buttons sideways
addEventListener('wheel',function(e){if(e.deltaX||e.shiftKey||e.ctrlKey)return;var r=e.target.closest&&e.target.closest('.chips,.tabs,.pls,.src,.fqr');if(!r||r.scrollWidth<=r.clientWidth+2)return;r.scrollLeft+=(getComputedStyle(r).direction==='rtl'?-1:1)*e.deltaY;e.preventDefault()},{passive:false});
function settings(){
 var nav=document.querySelector('.sw');if(!nav)return;
 var g=document.createElement('button');g.className='gear';g.type='button';g.setAttribute('aria-label','הגדרות');g.title='הגדרות';
 g.innerHTML='<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>';
 // put the gear on the left end of the top row
 var row=nav.parentElement;
 if(row.tagName!=='HEADER'){row=document.createElement('div');row.className='topbar';nav.parentElement.insertBefore(row,nav);row.appendChild(nav)}
 var gw=document.createElement('div');gw.className='gearw';gw.appendChild(g);row.appendChild(gw);if(window.appSleepBtn)gw.appendChild(window.appSleepBtn());
 var sh=document.createElement('div');sh.className='setsh';sh.hidden=true;
 sh.innerHTML='<div role="dialog" aria-modal="true" aria-labelledby="setT"><div class="seth"><h2 id="setT">הגדרות</h2><button type="button" class="setx" aria-label="סגירה">✕</button></div>'+
  '<div class="setfb"></div><h3>🌐 שפה · Language</h3><select class="setlang" translate="no" aria-label="Language" style="width:100%;min-height:48px;border-radius:12px;border:1px solid var(--line);background:var(--panel);color:var(--ink);font:inherit;font-size:17px;padding:0 12px"></select>'+
  '<h3>ערכת צבעים</h3><div class="thp" role="radiogroup" aria-label="ערכת צבעים"></div>'+
  '<h3>איכות שידור</h3><label class="seth" style="min-height:48px;gap:10px;cursor:pointer"><span>🎧 איכות מקסימלית<br><small style="color:var(--mute)">טלוויזיה ושידורים: תמיד הרזולוציה והסאונד הכי גבוהים שיש. בחיבור חלש עלול לגמגם.</small></span><input type="checkbox" class="sethq" style="width:26px;height:26px;accent-color:var(--acc);flex:none"></label>'+
  '<h3>כשיוצאים או סוגרים את האפליקציה</h3><div class="setleave" role="radiogroup" aria-label="כשיוצאים מהאפליקציה">'+
  [['audio','🎧 שמע בלבד ברקע','ביציאה מהאפליקציה, גם אחרי שסוגרים אותה, השידור ממשיך בלי תמונה. חלון צף נפתח רק בכפתור חלון צף. עוצרים מההתראה.'],
   ['pip','חלון צף אוטומטי','ביציאה מהאפליקציה טלוויזיה ווידאו עוברים לחלון קטן מעצמם. סגירת החלון (✕) ממשיכה בשמע בלבד.'],
   ['stop','⏹ לעצור','הניגון נעצר כשיוצאים מהאפליקציה.']].map(function(o){return window.appWin?[o[0],{audio:'🎧 להמשיך ברקע',pip:'חלון צף אוטומטי',stop:'⏹ לעצור'}[o[0]],{audio:'כשסוגרים את החלון (✕) הצליל ממשיך. עוצרים או פותחים מהסמל ליד השעון.',pip:'כשממזערים את החלון, הווידאו עובר לחלון קטן מעל שאר התוכנות. סגירת החלון (✕) ממשיכה בצליל.',stop:'הניגון נעצר כשסוגרים את החלון.'}[o[0]]]:o}).map(function(o){return '<label class="seth" style="min-height:48px;gap:10px;cursor:pointer;justify-content:flex-start"><input type="radio" name="setleave" value="'+o[0]+'" style="width:24px;height:24px;accent-color:var(--acc);flex:none"><span>'+o[1]+'<br><small style="color:var(--mute)">'+o[2]+'</small></span></label>'}).join('')+'</div>'+
  '<p class="sln setapk" hidden style="margin:4px 0 0"></p>'+
  (window.RadioTVApp&&!window.appWin?'<h3>כפתורי החלון הצף</h3><div class="setpl" role="radiogroup" aria-label="כפתורי החלון הצף">'+
   [['yt','<span dir="ltr" style="display:inline-block;direction:ltr;unicode-bidi:isolate">🎧 ⏯ ⏭</span> כמו ביוטיוב','אוזניות לשמע בלבד, ניגון/השהיה, והבא.'],['arrows','<span dir="ltr" style="display:inline-block;direction:ltr;unicode-bidi:isolate">⏮ ⏯ ⏭</span> חצים לשני הצדדים','הקודם, ניגון/השהיה, והבא.']].map(function(o){return '<label class="seth" style="min-height:48px;gap:10px;cursor:pointer;justify-content:flex-start"><input type="radio" name="setpl" value="'+o[0]+'" style="width:24px;height:24px;accent-color:var(--acc);flex:none"><span>'+o[1]+'<br><small style="color:var(--mute)">'+o[2]+'</small></span></label>'}).join('')+
   '<p class="sln" style="margin:4px 0 0">בטלפון שמרשה ארבעה כפתורים יופיעו כולם: <span dir="ltr" style="display:inline-block;direction:ltr;unicode-bidi:isolate">🎧 ⏮ ⏯ ⏭</span>.</p></div>'+
   (window.RadioTVApp.bgLog?'<details class="setbgl" style="margin-top:8px"><summary>📋 יומן שמע ברקע</summary><pre dir="rtl" style="white-space:pre-wrap;font-size:13px;color:var(--mute)"></pre></details>':''):'')+
  (window.RadioTVApp?'':window.appPC?'<p class="sln" style="margin:4px 0 0">⚠️ בדפדפן השמע נעצר כשסוגרים אותו. באפליקציה לווינדוס הוא ממשיך, ויש בה גם הקלטה, שעון מעורר ושידור לטלוויזיה. <a href="'+window.WIN_URL+'" style="color:var(--acc);font-weight:600">הורדת האפליקציה לווינדוס</a></p>':'<p class="sln" style="margin:4px 0 0">⚠️ בדפדפן (גם כשהאתר מותקן מכרום) אנדרואיד לא מרשה לפתוח חלון צף לבד, והשמע נעצר כשסוגרים את הדפדפן. חלון צף אוטומטי ושמע ברקע אחרי סגירה עובדים באפליקציית האנדרואיד של מרכז המדיה. <a href="'+APK_URL+'" style="color:var(--acc);font-weight:600">הורדת האפליקציה</a></p>')+
  (matchMedia('(hover:hover) and (pointer:fine)').matches?'<h3>⌨️ קיצורי מקלדת</h3><details><summary style="cursor:pointer">הצגת הרשימה</summary><div class="setk">'+KEYS.map(function(k){return '<kbd>'+k[0]+'</kbd><span>'+k[1]+'</span>'}).join('')+'</div></details>':'')+
  '<h3>גרסה</h3><p class="setv" data-v="'+VERSION+'">גרסה '+VERSION+' · '+(window.appWin?'💻 אפליקציית ווינדוס '+RadioTVApp.winVersion():window.RadioTVApp&&RadioTVApp.isApp?'📱 אפליקציית האנדרואיד'+(RadioTVApp.appVersion?' '+RadioTVApp.appVersion():' (ישנה, כדאי לעדכן)'):'🌐 בדפדפן (לא באפליקציה)')+'</p><button type="button" class="setu">בדיקת עדכונים</button>'+(window.RadioTVApp?' <button type="button" class="setu setapp">'+(window.appWin?'💻 עדכון אפליקציית ווינדוס':'📲 עדכון האפליקציה')+'</button>':'')+'<p class="setm" aria-live="polite"></p></div>';
 document.body.appendChild(sh);
 var p=sh.querySelector('.thp'),msg=sh.querySelector('.setm'),ub=sh.querySelector('.setu');
 function draw(){var cur=get();p.innerHTML=THEMES.map(function(t){return '<button type="button" role="radio" aria-checked="'+(t.id===cur)+'" data-id="'+t.id+'"><span>'+t.sw.map(function(c){return '<b style="background:'+c+'"></b>'}).join('')+'</span>'+t.name+'</button>'}).join('')}
 var sl=sh.querySelector('.setlang');if(window.appLangs){sl.innerHTML=window.appLangs.map(function(l){return '<option value="'+l[0]+'"'+(l[0]===window.appLangChoice?' selected':'')+'>'+l[1]+'</option>'}).join('');sl.onchange=function(){window.appSetLang(sl.value)}}else sl.parentNode.removeChild(sl);
 // In the Android app: compare the installed app with the newest published one, and offer the update right here
 var apkP=sh.querySelector('.setapk');function apkCheck(){var A=window.RadioTVApp;if(!A||!apkP||window.appWin)return;var mine=0;try{mine=A.appVersion?A.appVersion():0}catch(e){}
  fetch('https://raw.githubusercontent.com/ravigdor1-hue/radio/apk-release/latest.json?t='+Date.now(),{cache:'no-store'}).then(function(r){return r.json()}).then(function(j){var n=+j.versionCode||0;
   apkNew=n;var ab=sh.querySelector('.setapp');if(ab)ab.textContent=n>mine?'📲 עדכון האפליקציה לגרסה '+n:'📲 האפליקציה מעודכנת ('+mine+')';
   if(n>mine){apkP.innerHTML='⚠️ יש גרסה חדשה של האפליקציה: '+n+' (אצלך '+(mine||'ישנה')+'). לחצו על "עדכון האפליקציה" למטה.';apkP.hidden=false}else apkP.hidden=true}).catch(function(){})}
 g.addEventListener('click',apkCheck);var apkNew=0;
 // update the app to the newest published version (18, 19, 20…): app 32 and up opens the download in the browser, 19-31 install it themselves, older ones download the file
 var ab=sh.querySelector('.setapp');if(ab)ab.onclick=function(){var A=window.RadioTVApp;if(window.appWin){A.appUpdate();return}
  if(A.appUpdate){msg.textContent=A.appVersion&&A.appVersion()>=32?'אם יש גרסה חדשה, הקובץ יירד בדפדפן. בסיום פתחו אותו ואשרו את ההתקנה.':'מוריד את הגרסה החדשה ומתקין… אם הטלפון שואל, אשרו את ההתקנה.';try{A.appUpdate()}catch(e){}}
  else{msg.textContent='מוריד את הקובץ. בסיום פתחו אותו ואשרו התקנה (כל ההגדרות נשמרות).';location.href=APK_URL+'?v='+(apkNew||Date.now())}};
 var pl=sh.querySelector('.setpl');if(pl){pl.querySelectorAll('input').forEach(function(r){r.checked=r.value===window.appPipLayout()});pl.onchange=function(e){try{localStorage.setItem('app.piplay',e.target.value)}catch(err){}pipLaySend()}}
 var bgl=sh.querySelector('.setbgl');if(bgl)bgl.addEventListener('toggle',function(){if(!bgl.open)return;var t='';try{t=RadioTVApp.bgLog()}catch(e){}bgl.querySelector('pre').textContent=t?t.split('\n').reverse().join('\n'):'עוד אין רישומים. אחרי שתצאו מהאפליקציה בזמן ניגון יופיע כאן מה קרה.'});
 var lv=sh.querySelector('.setleave');lv.querySelectorAll('input').forEach(function(r){r.checked=r.value===window.appLeave()});lv.onchange=function(e){try{localStorage.setItem('app.leave2',e.target.value)}catch(err){}window.appPipState(flNow);bgSend()};
 var hq=sh.querySelector('.sethq');hq.checked=window.appHQ();hq.onchange=function(){try{localStorage.setItem('app.hq',hq.checked?'1':'0')}catch(e){}try{window.dispatchEvent(new Event('app-hq'))}catch(e){}};
 function open(){draw();msg.textContent='';sh.hidden=false;sh.querySelector('.setx').focus()}
 function close(){sh.hidden=true;g.focus()}
 g.onclick=open;sh.querySelector('.setx').onclick=close;
 sh.onclick=function(e){if(e.target===sh)close()};
 document.addEventListener('keydown',function(e){if(e.key==='Escape'&&!sh.hidden)close()});
 p.onclick=function(e){var x=e.target.closest('[data-id]');if(!x)return;var id=x.getAttribute('data-id');try{localStorage.setItem(KEY,id)}catch(err){}apply(id);draw()};
 ub.onclick=function(){ub.disabled=true;msg.textContent='בודק אם יש גרסה חדשה…';
  updRun(function(v){msg.textContent=v!==VERSION?'נמצאה גרסה '+v+'. מעדכן…':'זו הגרסה האחרונה. מרענן בכל זאת…'},
   function(){ub.disabled=false;msg.textContent='לא הצלחתי לבדוק עדכון. בדקו את החיבור לאינטרנט ונסו שוב.'})};
}

/* ---------- App-wide sleep timer (radio, TV and player) ---------- */
var SK='app.sleepAt',isApp=!!(window.RadioTVApp&&RadioTVApp.sleepSet),slpBtn=null,slpSh=null,fadeOn=false;
function sAt(){try{return +localStorage.getItem(SK)||0}catch(e){return 0}}
function sSet(t){try{if(t)localStorage.setItem(SK,String(t));else localStorage.removeItem(SK)}catch(e){}if(isApp)try{RadioTVApp.sleepSet(t||0)}catch(e){}if(!t)unfade();tick()}
function mm(ms){var s=Math.max(0,Math.ceil(ms/1000)),h=Math.floor(s/3600),m=Math.floor(s%3600/60),x=s%60;return (h?h+':'+(m<10?'0':''):'')+m+':'+(x<10?'0':'')+x}
function medias(){return Array.prototype.slice.call(document.querySelectorAll('video,audio'))}
function unfade(){if(!fadeOn)return;fadeOn=false;medias().forEach(function(m){if(m.__sv!=null){m.volume=m.__sv;m.__sv=null}})}
function fade(k){fadeOn=true;medias().forEach(function(m){if(m.__sv==null)m.__sv=m.volume;try{m.volume=Math.max(0,Math.min(1,m.__sv*k))}catch(e){}})}
window.appSleepFire=function(){var had=sAt();try{localStorage.removeItem(SK)}catch(e){}
 medias().forEach(function(m){try{m.pause()}catch(e){}});unfade();
 Array.prototype.forEach.call(document.querySelectorAll('iframe'),function(f){try{f.contentWindow.postMessage('{"event":"command","func":"pauseVideo","args":""}','*')}catch(e){}});
 try{window.dispatchEvent(new Event('appsleep'))}catch(e){}
 if(had||isApp)toast('😴 טיימר השינה כיבה את הנגינה. לילה טוב');tick()};
function toast(t){var d=document.createElement('div');d.textContent=t;d.setAttribute('role','status');d.style.cssText='position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:60;background:var(--panel,#222);color:var(--ink,#fff);border:1px solid var(--line,#444);padding:12px 18px;border-radius:14px;font:16px Rubik,system-ui,sans-serif;max-width:90vw;text-align:center';document.body.appendChild(d);setTimeout(function(){d.remove()},5000)}
function tick(){var at=sAt(),left=at-Date.now();
 if(at&&left<=0){window.appSleepFire();return}
 if(at&&left<30000)fade(left/30000);else unfade();
 if(slpBtn){slpBtn.classList.toggle('on',!!at);slpBtn.innerHTML=at?'😴 <b>'+mm(left)+'</b>':'😴⏰';slpBtn.setAttribute('aria-label',at?'טיימר שינה: נשארו '+mm(left):'טיימר שינה ושעון מעורר')}
 if(slpSh&&!slpSh.hidden){var b=slpSh.querySelector('.slbig');if(b)b.textContent=at?mm(left):''}}
setInterval(tick,1000);addEventListener('storage',function(e){if(e.key===SK)tick()});
if(isApp&&sAt())try{RadioTVApp.sleepSet(sAt())}catch(e){}
window.appSleepBtn=function(){slpBtn=document.createElement('button');slpBtn.type='button';slpBtn.className='slp';slpBtn.title='טיימר שינה ושעון מעורר';slpBtn.onclick=sheet;tick();return slpBtn};
var MINS=[10,15,20,30,45,60,90,120];
function sheet(){if(!slpSh){slpSh=document.createElement('div');slpSh.className='setsh';slpSh.hidden=true;document.body.appendChild(slpSh);
  slpSh.onclick=function(e){if(e.target===slpSh){close();return}var x=e.target.closest('[data-m]');if(x){var m=+x.getAttribute('data-m');sSet(m>0?Date.now()+m*60000:0);if(m<=0){close();return}draw();return}
   var y=e.target.closest('[data-add]');if(y){sSet(Math.max(sAt(),Date.now())+15*60000);draw();return}if(e.target.closest('.setx'))close()};
  document.addEventListener('keydown',function(e){if(e.key==='Escape'&&!slpSh.hidden)close()})}
 draw();slpSh.hidden=false;slpSh.querySelector('.setx').focus()}
window.appSleepSheet=function(){sheet()};
function close(){slpSh.hidden=true;if(slpBtn)slpBtn.focus()}
function draw(){var at=sAt();
 slpSh.innerHTML='<div role="dialog" aria-modal="true" aria-labelledby="slT"><div class="seth"><h2 id="slT">😴 שינה והשכמה</h2><button type="button" class="setx" aria-label="סגירה">✕</button></div>'+
  '<h3 style="font-size:18px;color:var(--ink);font-weight:600">😴 טיימר שינה</h3>'+(at?'<p class="slbig" aria-live="off"></p><div class="slr"><button type="button" data-add>עוד 15 דקות</button><button type="button" class="pri" data-m="0">ביטול הטיימר</button></div><h3>או זמן אחר</h3>':'<h3>לכבות בעוד</h3>')+
  '<div class="slg">'+MINS.map(function(m){return '<button type="button" data-m="'+m+'">'+(m<60?m+' דקות':m===60?'שעה':m===90?'שעה וחצי':'שעתיים')+'</button>'}).join('')+'</div>'+
  '<p class="sln">'+(isApp?'בסוף הזמן הקול יורד בהדרגה, הנגינה נעצרת והאפליקציה נסגרת. עובד ברדיו, בטלוויזיה ובנגן, גם כשהאפליקציה ברקע. הקלטות ממשיכות.':'בסוף הזמן הקול יורד בהדרגה והנגינה נעצרת, ברדיו, בטלוויזיה ובנגן.')+'</p><h3 style="font-size:18px;color:var(--ink);font-weight:600;margin-top:26px">⏰ השכמה</h3><div class="wkbox"></div></div>';
 tick();wkDraw(slpSh.querySelector('.wkbox'))}

/* ---------- Alarm clock: wakes with a radio station, through the app's Bluetooth speaker (Android app) ---------- */
var wkApp=!!(window.RadioTVApp&&RadioTVApp.wakeList),wkEdit=null,wkTesting=false;
var DAYN=['א','ב','ג','ד','ה','ו','ש'],DAYL=['ראשון','שני','שלישי','רביעי','חמישי','שישי','שבת'];
function wkStations(){var a=[];try{a=JSON.parse(localStorage.getItem('wake.st')||'[]')}catch(e){}
 try{var l=JSON.parse(localStorage.getItem('radio.last')||'null');if(l&&l.urls&&l.urls.length&&!a.some(function(x){return x.id===l.id}))a.unshift({id:l.id,name:l.name,urls:l.urls})}catch(e){}
 if(!a.length)a=[{id:'glglz',name:'גלגלצ',urls:['https://glzicylive.bynetcdn.com/glglz_mp3']},{id:'kanbet',name:'כאן ב',urls:['https://playerservices.streamtheworld.com/api/livestream-redirect/KAN_BET.mp3']}];return a}
function wkList(){try{return JSON.parse(RadioTVApp.wakeList())}catch(e){return []}}
function p2(n){return (n<10?'0':'')+n}
function wkDays(d){if(!d)return 'פעם אחת';if(d===127)return 'כל יום';if(d===31)return 'ראשון עד חמישי';if(d===62)return 'שני עד שישי';if(d===65)return 'סוף שבוע';if(d===63)return 'ראשון עד שישי';var o=[];for(var i=0;i<7;i++)if(d&1<<i)o.push(DAYN[i]+'׳');return o.join(' ')}
function wkWhen(t){if(!t)return '';var l=t-Date.now(),h=Math.floor(l/3600000),m=Math.round(l%3600000/60000);if(m===60){h++;m=0}return 'בעוד '+(h?(h===1?'שעה':h+' שעות')+(m?' ו-':''):'')+(m||!h?(m===1?'דקה':m+' דקות'):'')}
function wkBt(){try{return JSON.parse(RadioTVApp.btState())}catch(e){return {}}}
function wkDraw(el){if(!el)return;if(!wkEdit)wkPick='';
 if(!wkApp&&window.appPC){el.innerHTML='<p class="sln" style="margin:0">השעון המעורר (מעיר עם תחנת רדיו, גם כשהמחשב במצב שינה) עובד באפליקציה לווינדוס, כי דפדפן לא יכול להעיר את המחשב.</p><div class="slr" style="margin-top:8px"><a class="pri" href="'+window.WIN_URL+'" style="flex:1;min-height:48px;border-radius:12px;display:flex;align-items:center;justify-content:center;text-decoration:none;font-weight:600">📥 הורדת האפליקציה לווינדוס</a></div>';return}
 if(!wkApp){var dl='<div class="slr" style="margin-top:8px"><a class="pri" href="'+APK_URL+'" style="flex:1;min-height:48px;border-radius:12px;display:flex;align-items:center;justify-content:center;text-decoration:none;font-weight:600">📥 '+(window.RadioTVApp?'הורדת הגרסה החדשה':'הורדת האפליקציה')+'</a></div>';
  el.innerHTML=window.RadioTVApp
   ?'<p class="sln" style="margin:0">השעון המעורר נמצא כאן, אבל הוא צריך את הגרסה החדשה של האפליקציה (גרסה 11). סגרו את האפליקציה לגמרי ופתחו אותה שוב, ובחלון "יש גרסה חדשה" לחצו "לעדכן עכשיו". אם החלון לא מופיע, לחצו על הכפתור למטה ופתחו את הקובץ שירד. הכול נשמר.</p>'+dl
   :'<p class="sln" style="margin:0">השעון המעורר (מעיר עם תחנת רדיו, גם כשהטלפון נעול, דרך רמקול הבלוטות\') עובד רק באפליקציית האנדרואיד של מרכז המדיה, כי דפדפן לא יכול להעיר את הטלפון. מורידים את האפליקציה, פותחים את הקובץ שירד ומתקינים. אחר כך פותחים בה את הכפתור ⏰😴, וכאן יופיע "＋ השכמה חדשה".</p>'+dl;return}
 var L=wkList(),bt=wkBt();
 var h=(L.length?'<div class="wkl">'+L.map(function(w){return '<div class="wk'+(w.on===false?' off':'')+'"><div class="t"><b>'+p2(w.h)+':'+p2(w.m)+'</b><small><span translate="no">'+esc(w.name||'')+'</span> · '+wkDays(w.days)+(w.addr?' · 🔊 <span translate="no">'+esc(w.aname||'')+'</span>':'')+(w.on!==false&&w.next?' · '+wkWhen(w.next):'')+'</small></div><input type="checkbox" data-wt="'+w.id+'" aria-label="השכמה פעילה"'+(w.on!==false?' checked':'')+'><button type="button" data-we="'+w.id+'" aria-label="עריכה">✎</button></div>'}).join('')+'</div>':'<p class="sln" style="margin:0 0 8px">אין עדיין השכמות.</p>');
 if(wkEdit){var w=wkEdit,st=wkStations();if(w.sid&&!st.some(function(x){return x.id===w.sid}))st.unshift({id:w.sid,name:w.name,urls:w.urls});
  var gr='';if(wkPick){var nn=wkPick==='h'?24:60,cv=wkPick==='h'?w.h:w.m;gr='<div class="wkgr'+(wkPick==='m'?' m':'')+'" dir="ltr" role="group" aria-label="'+(wkPick==='h'?'בחירת שעה':'בחירת דקות')+'">';for(var i=0;i<nn;i++)gr+='<button type="button" data-wv="'+i+'"'+(i===cv?' class="cur" aria-pressed="true"':'')+'>'+p2(i)+'</button>';gr+='</div>'}
  var vw=0;try{vw=RadioTVApp.appVersion?RadioTVApp.appVersion():0}catch(e){}
  var sp=wkSpk(),so='<option value="">'+(window.appPC?'💻 הרמקול הרגיל של המחשב':'📱 רמקול הטלפון')+'</option>';
  if(sp==='perm')so+='<option disabled>צריך לאשר גישה לבלוטות\' (חלון האישור נפתח)</option>';else if(typeof sp==='string')so+='<option disabled>הבלוטות\' כבוי או לא זמין</option>';
  else{if(w.addr&&!sp.some(function(d){return d.addr===w.addr}))sp.unshift({addr:w.addr,name:w.aname||w.addr});so+=sp.map(function(d){return '<option value="'+esc(d.addr)+'"'+(d.addr===w.addr?' selected':'')+' translate="no">🔊 '+esc(d.name)+'</option>'}).join('')}
  h+='<div class="wkf">'+(vw<15?'<div class="wkold">⚠️ כדי שהרדיו יתנגן בהשכמה צריך את גרסה 15 של האפליקציה (מותקנת: '+(vw||'ישנה')+'). <a href="'+APK_URL+'">📥 להורדה והתקנה</a></div>':'')+'<div class="wktm" dir="ltr"><button type="button" class="wktb'+(wkPick==='h'?' on':'')+'" data-wp="h" aria-label="שעה '+p2(w.h)+', לחיצה לבחירה">'+p2(w.h)+'</button><b>:</b><button type="button" class="wktb'+(wkPick==='m'?' on':'')+'" data-wp="m" aria-label="דקות '+p2(w.m)+', לחיצה לבחירה">'+p2(w.m)+'</button></div>'+gr+
   '<div class="wkd" role="group" aria-label="ימים">'+DAYN.map(function(d,i){return '<button type="button" data-wd="'+i+'" aria-label="'+DAYL[i]+'" aria-pressed="'+(!!(w.days&1<<i))+'">'+d+'</button>'}).join('')+'</div>'+
   '<small class="sln" style="margin:0">'+(w.days?wkDays(w.days):'בלי ימים מסומנים: פעם אחת, בפעם הבאה שהשעה מגיעה')+'</small>'+
   '<select class="wkst" aria-label="תחנה">'+st.map(function(x){return '<option value="'+esc(x.id)+'"'+(x.id===w.sid?' selected':'')+' translate="no">'+esc(x.name)+'</option>'}).join('')+'</select>'+
   '<label class="btv" style="margin:0"><span>ווליום</span><input type="range" class="wkvol" min="5" max="100" value="'+w.vol+'"><b>'+w.vol+'%</b></label>'+
   '<label class="wkc" style="display:grid;gap:4px"><span>לאן להשמיע</span><select class="wksp" aria-label="רמקול ההשכמה">'+so+'</select></label>'+
   '<button type="button" class="wkmb" data-wa="pair">＋ קישור מכשיר בלוטות\' חדש</button>'+
   (typeof sp!=='string'?'<button type="button" class="wkmb" data-wa="mng">'+(wkMng?'סיום עריכת הרשימה':'✎ עריכת רשימת המכשירים')+'</button>'+(wkMng?'<div class="wkml">'+sp.map(function(d){return '<div><span translate="no">🔊 '+esc(d.name)+'</span><button type="button" data-wx="'+esc(d.addr)+'" aria-label="הסרה מהרשימה">✕</button></div>'}).join('')+(wkHid().length?'<button type="button" class="wkmb" data-wa="unhide">הצגת כל המכשירים שהוסרו ('+wkHid().length+')</button>':'')+'</div>':''):'')+
   '<div class="slr"><button type="button" class="pri" data-wa="save">שמירה</button><button type="button" data-wa="test">'+(wkTesting?'⏹ עצירת הניסיון':'▶ ניסיון')+'</button>'+(w.id?'<button type="button" data-wa="del">מחיקה</button>':'')+'<button type="button" data-wa="cancel">ביטול</button></div></div>';
 }else h+='<div class="slr" style="margin-top:8px"><button type="button" class="pri" data-wa="new">＋ השכמה חדשה</button></div>';
 if(window.appWin)h+='<p class="sln">בשעת ההשכמה המחשב מתעורר ממצב שינה, הקול של ווינדוס נפתח לעוצמה שבחרתם (גם אם הוא מושתק), והתחנה מתחזקת בהדרגה במשך דקה. אם היא לא עולה, יתנגן צליל השכמה. ⚠️ מחשב כבוי לגמרי לא יכול להתעורר: השאירו אותו דלוק או במצב שינה. במחשב נייד כדאי גם לחבר לחשמל ולהשאיר את המכסה פתוח.</p>';
 else h+='<p class="sln">בשעת ההשכמה האפליקציה מתחברת לרמקול, גם אם הטלפון מחובר באותו רגע לאוזניות או לרכב, מעלה את הקול בהדרגה במשך דקה ומנגנת את התחנה. אם התחנה לא עולה, יתנגן צליל ההשכמה של הטלפון. אפשר לכבות או לדחות ב-9 דקות מההתראה.</p>';
 if(RadioTVApp.wakeLog){var lg='';try{lg=RadioTVApp.wakeLog()}catch(e){}h+='<details class="wklog"><summary>📋 יומן ההשכמה</summary>'+(lg?'<pre dir="rtl">'+esc(lg.split('\n').reverse().join('\n'))+'</pre>':'<p class="sln">עוד אין רישומים. אחרי ההשכמה הבאה (או ניסיון) יופיע כאן מה קרה.</p>')+'</details>'}
 el.innerHTML=h;
 el.onclick=function(e){if(e.target.closest('.btbox'))return;var t=e.target.closest('[data-wt],[data-we],[data-wd],[data-wa],[data-wx],[data-wp],[data-wv]');if(!t)return;
  if(t.hasAttribute('data-wp')){wkRead(el);var k=t.getAttribute('data-wp');wkPick=wkPick===k?'':k;wkDraw(el);var g=el.querySelector('.wkgr .cur');if(g)g.focus();return}
  if(t.hasAttribute('data-wv')){wkRead(el);var v0=+t.getAttribute('data-wv');if(wkPick==='h'){wkEdit.h=v0;wkPick='m'}else{wkEdit.m=v0;wkPick=''}wkDraw(el);var g2=el.querySelector(wkPick?'.wkgr .cur':'[data-wp="m"]');if(g2)g2.focus();return}
  if(t.hasAttribute('data-wx')){wkRead(el);var hd=wkHid(),ad=t.getAttribute('data-wx');if(hd.indexOf(ad)<0)hd.push(ad);try{localStorage.setItem('wake.hide',JSON.stringify(hd))}catch(err){}if(wkEdit&&wkEdit.addr===ad){wkEdit.addr='';wkEdit.aname=''}wkDraw(el);return}
  if(t.hasAttribute('data-wt')){var o=wkList().filter(function(x){return x.id===t.getAttribute('data-wt')})[0];if(o){o.on=t.checked;delete o.next;RadioTVApp.wakeSave(JSON.stringify(o))}wkDraw(el);return}
  if(t.hasAttribute('data-we')){var o2=wkList().filter(function(x){return x.id===t.getAttribute('data-we')})[0];if(o2){wkEdit=o2;if(o2.vol==null)o2.vol=100}wkDraw(el);return}
  if(t.hasAttribute('data-wd')){wkRead(el);wkEdit.days^=1<<+t.getAttribute('data-wd');wkDraw(el);return}
  var a=t.getAttribute('data-wa');
  if(a==='mng'){wkRead(el);wkMng=!wkMng;wkDraw(el);return}
  if(a==='pair'){wkRead(el);wkPair(el);return}
  if(a==='unhide'){wkRead(el);try{localStorage.removeItem('wake.hide')}catch(err){}wkDraw(el);return}
  if(a==='new'){var s0=wkStations()[0]||{};var b0=wkBt();var ls0={};try{ls0=JSON.parse(localStorage.getItem('wake.spk')||'null')||{addr:b0.addr||'',aname:b0.name||''}}catch(err){}wkEdit={h:7,m:0,days:31,sid:s0.id,name:s0.name,urls:s0.urls,vol:100,addr:ls0.addr||'',aname:ls0.aname||'',bt:true,on:true};wkDraw(el);return}
  if(a==='cancel'){wkStop();wkEdit=null;wkPick='';wkDraw(el);return}
  wkRead(el);
  if(a==='save'){try{localStorage.setItem('wake.spk',JSON.stringify({addr:wkEdit.addr||'',aname:wkEdit.aname||''}));if(wkEdit.addr)RadioTVApp.btPick(wkEdit.addr,wkEdit.aname);else if(RadioTVApp.btForget)RadioTVApp.btForget()}catch(err){}var o3=JSON.parse(JSON.stringify(wkEdit));o3.on=true;delete o3.next;delete o3.snooze;RadioTVApp.wakeSave(JSON.stringify(o3));wkStop();wkEdit=null;wkDraw(el);var n=wkList().filter(function(x){return x.h===o3.h&&x.m===o3.m})[0];if(n&&n.next)toast('⏰ ההשכמה תצלצל '+wkWhen(n.next));return}
  if(a==='del'){RadioTVApp.wakeDel(wkEdit.id);wkStop();wkEdit=null;wkDraw(el);return}
  if(a==='test'){if(wkTesting)wkStop();else{wkTesting=true;medias().forEach(function(m){try{m.pause()}catch(err){}});RadioTVApp.wakeTest(JSON.stringify(wkEdit))}wkDraw(el)}};
 var r=el.querySelector('.wkvol');if(r)r.oninput=function(){r.nextElementSibling.textContent=r.value+'%'}}
// the alarm's own window (Windows app) was closed there: the test button goes back
addEventListener('wakeend',function(){if(!wkTesting)return;wkTesting=false;var b=slpSh&&!slpSh.hidden&&slpSh.querySelector('.wkbox');if(b){wkRead(b);wkDraw(b)}});
function wkStop(){if(wkTesting){wkTesting=false;try{RadioTVApp.wakeStop()}catch(e){}}}
function wkHid(){try{return JSON.parse(localStorage.getItem('wake.hide')||'[]')}catch(e){return []}}
function wkSpkAll(){try{var r=RadioTVApp.btList();if(r==='perm'||r==='off'||r==='none'||r==='err')return r;var a=JSON.parse(r),seen={};return a.filter(function(d){if(seen[d.addr])return false;seen[d.addr]=1;return true})}catch(e){return 'err'}}
function wkSpk(){var a=wkSpkAll();if(typeof a==='string')return a;var hd=wkHid();return a.filter(function(d){return hd.indexOf(d.addr)<0})}
var wkMng=false,wkPick='',wkPairEl=null;
/* opens the phone's Bluetooth settings to pair a new device; the list refreshes on return */
function wkPair(el){wkPairEl=el;
 if(RadioTVApp.btSettings){RadioTVApp.btSettings();return}
 /* older app: the connect call opens the Bluetooth settings when it can't connect, so aim it at no device, then put the saved speaker back */
 var b=wkBt();try{RadioTVApp.btPick('00:00:00:00:00:00','');RadioTVApp.btConnect()}catch(e){}
 setTimeout(function(){try{if(b.addr)RadioTVApp.btPick(b.addr,b.name||'');else RadioTVApp.btForget()}catch(e){}},4000);
 toast('נפתחות הגדרות הבלוטות\'. מצמידים שם את המכשיר וחוזרים לכאן')}
document.addEventListener('visibilitychange',function(){if(document.visibilityState==='visible'&&wkPairEl&&wkPairEl.isConnected&&wkEdit){var e=wkPairEl;setTimeout(function(){wkRead(e);wkDraw(e)},600)}});
function wkRead(el){if(!wkEdit)return;
 var sp=el.querySelector('.wksp');if(sp){wkEdit.addr=sp.value;var op=sp.options[sp.selectedIndex];wkEdit.aname=sp.value&&op?op.textContent.replace(/^🔊 /,''):''}
 var s=el.querySelector('.wkst');if(s){var st=wkStations().filter(function(x){return x.id===s.value})[0];if(st){wkEdit.sid=st.id;wkEdit.name=st.name;wkEdit.urls=st.urls}}
 var v=el.querySelector('.wkvol');if(v)wkEdit.vol=+v.value;wkEdit.bt=true}
/* the "good morning" screen while the alarm rings */
var ringEl=null;
window.appWakeShow=function(){if(!wkApp)return;if(!ringEl){ringEl=document.createElement('div');ringEl.className='wkring';ringEl.setAttribute('role','alertdialog');ringEl.setAttribute('aria-label','השכמה');document.body.appendChild(ringEl);
  ringEl.onclick=function(e){var b=e.target.closest('[data-r]');if(!b)return;if(b.getAttribute('data-r')==='stop')RadioTVApp.wakeStop();else{RadioTVApp.wakeSnooze();toast('😴 עוד 9 דקות')}ringEl.hidden=true}}
 var d=new Date();ringEl.innerHTML='<h2>⏰ בוקר טוב</h2><div class="clk">'+p2(d.getHours())+':'+p2(d.getMinutes())+'</div><button type="button" class="pri" data-r="stop">⏹ כיבוי</button><button type="button" data-r="snooze">😴 עוד 9 דקות</button>';ringEl.hidden=false;ringEl.querySelector('.pri').focus()};
if(wkApp){var wq=/[?&]wake=1/.test(location.search);setTimeout(function(){try{if(wq||RadioTVApp.wakeRinging())appWakeShow()}catch(e){}},300)}

/* ---------- The app's own Bluetooth speaker (Android app only) ---------- */
var btEl=null,btList=null;
function btS(){try{return JSON.parse(RadioTVApp.btState())}catch(e){return {}}}
window.appBtDraw=function(el){btEl=el;if(!el)return;
 if(!(window.RadioTVApp&&RadioTVApp.btState)){el.innerHTML='<p class="sln" style="margin:0">בחירת רמקול קבוע עם ווליום משלו זמינה באפליקציית האנדרואיד של מרכז המדיה.</p>';return}
 var s=btS(),has=!!s.addr,v=s.vol>=0?s.vol:(s.now||50);
 el.innerHTML='<div class="btst'+(s.connected?' on':'')+'"><i></i><span>'+'🔊 רמקול ההשכמה: '+(has?'<b translate="no">'+esc(s.name)+'</b> · '+(s.connected?'מחובר':'לא מחובר כרגע (יתחבר לבד בהשכמה)'):'עוד לא נבחר')+'</span></div>'+
  '<div class="btr">'+'<button type="button" data-bt="list">'+(has?'החלפת רמקול':'בחירת רמקול')+'</button>'+(has?'<button type="button" data-bt="del">הסרה</button>':'')+'</div>'+
  '<div class="btl"></div>'+
  (has?'':'<p class="sln">בוחרים רמקול שכבר צומד לטלפון, ומאז כל ההשכמות יתנגנו דרכו.</p>');
 el.onclick=function(e){var b=e.target.closest('[data-bt]'),d=e.target.closest('[data-addr]');
  if(d){RadioTVApp.btPick(d.getAttribute('data-addr'),d.getAttribute('data-name'));btList=null;setTimeout(function(){appBtDraw(el)},300);if(slpSh&&!slpSh.hidden)setTimeout(draw,350);return}
  if(!b)return;var k=b.getAttribute('data-bt');
  if(k==='con'){RadioTVApp.btConnect();b.textContent='מתחבר…'}
  if(k==='del'){RadioTVApp.btForget();setTimeout(function(){appBtDraw(el);if(slpSh&&!slpSh.hidden)draw()},200)}
  if(k==='list')showList()};
 if(btList)showList()};
function esc(t){return String(t==null?'':t).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
function showList(){var L=btEl&&btEl.querySelector('.btl');if(!L)return;btList=1;var r=RadioTVApp.btList(),s=btS();
 if(r==='perm'){L.innerHTML='<p class="sln">צריך לאשר לאפליקציה גישה למכשירים בקרבת מקום (בלוטות\'). אחרי האישור הרשימה תופיע.</p>';return}
 if(r==='off'){L.innerHTML='<p class="sln">הבלוטות\' בטלפון כבוי. מדליקים אותו ובוחרים שוב.</p>';return}
 if(r==='none'||r==='err'){L.innerHTML='<p class="sln">אין גישה לבלוטות\' בטלפון הזה.</p>';return}
 var a=[];try{a=JSON.parse(r)}catch(e){}
 L.innerHTML=a.length?a.map(function(d){return '<button type="button" class="'+(d.addr===s.addr?'cur':'')+'" data-addr="'+esc(d.addr)+'" data-name="'+esc(d.name)+'">🔊 <span translate="no">'+esc(d.name)+'</span></button>'}).join(''):'<p class="sln">אין רמקולים מצומדים. מצמידים את הרמקול פעם אחת בהגדרות הבלוטות\' של הטלפון, וחוזרים לכאן.</p>'}
addEventListener('appbt',function(e){var d=e.detail||{};if(!btEl||!btEl.isConnected)return;
 if(d.type==='settings'){toast('הטלפון לא נותן להתחבר ישירות. בחר את הרמקול ברשימה שנפתחה');return}
 if(d.type==='perm'&&slpSh&&!slpSh.hidden&&wkEdit){var wb=slpSh.querySelector('.wkbox');if(wb){wkRead(wb);wkDraw(wb)}}if(d.type==='perm'&&btList){showList();return}
 appBtDraw(btEl)});
try{navigator.storage&&navigator.storage.persist&&navigator.storage.persisted().then(function(p){p||navigator.storage.persist()})}catch(e){}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',settings);else settings();

/* ---------- First opening: choosing a language ----------
   Shown until a language is chosen (app.lang, see i18n.js), on whichever page is opened first. Not when the page was opened
   to do something by itself (an alarm, a channel sent to the TV, a file), and not if this browser can't remember the choice. */
function langWin(){var L=window.appLangs,now=window.appLang;
 if(!L||!window.appLangNew||/[?&](wake|play|rec|open|url)=/.test(location.search))return;
 try{localStorage.setItem('app.t','1');localStorage.removeItem('app.t')}catch(e){return}
 var name={},main=[now];L.forEach(function(l){name[l[0]]=l[1]});
 [window.appLangPhone,'he','en','ar','ru','fr','es'].forEach(function(c){if(name[c]&&main.indexOf(c)<0&&main.length<6)main.push(c)});
 var ov=document.createElement('div'),back=document.activeElement;ov.className='updw langw';
 ov.innerHTML='<div role="dialog" aria-modal="true" aria-labelledby="lngT"><h2 id="lngT">🌐 בחירת שפה</h2>'+'<p>תמיד אפשר לשנות את השפה בהגדרות ⚙</p>'+(now==='en'?'':'<small translate="no" lang="en" dir="ltr">Choose your language. You can always change it in Settings.</small>')+
  '<div class="lg" translate="no">'+main.map(function(c){return '<button type="button" lang="'+c+'" data-l="'+c+'"'+(c===now?' class="y"':'')+'>'+name[c]+'</button>'}).join('')+'</div>'+
  '<select aria-label="שפות נוספות"><option value="">שפות נוספות…</option>'+L.filter(function(l){return l[0]!=='auto'&&main.indexOf(l[0])<0}).map(function(l){return '<option translate="no" value="'+l[0]+'">'+l[1]+'</option>'}).join('')+'</select></div>';
 function pick(c){if(c!==now){window.appSetLang(c);return}
  try{localStorage.setItem('app.lang',c)}catch(e){}
  var s=document.querySelector('.setlang');if(s)s.value=c;
  window.appLangNew=false;ov.remove();document.removeEventListener('keydown',key,true);if(back&&back.focus)back.focus({preventScroll:true})}
 function key(e){if(e.key==='Escape'){e.stopPropagation();pick(now)}else if(e.key==='Tab'){var f=ov.querySelectorAll('button,select'),a=document.activeElement,z=f[f.length-1];
  if(!ov.contains(a)||a===(e.shiftKey?f[0]:z)){e.preventDefault();(e.shiftKey?z:f[0]).focus()}}}
 ov.onclick=function(e){var b=e.target.closest('[data-l]');if(b)pick(b.getAttribute('data-l'))};
 ov.querySelector('select').onchange=function(){if(this.value)pick(this.value)};
 document.addEventListener('keydown',key,true);document.body.appendChild(ov);ov.querySelector('.y').focus({preventScroll:true})}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',langWin);else langWin();

/* ---------- "Software update" window ----------
   When the app is opened (first page of a visit, or back after 30 minutes away) and a newer version of the pages is published, a window offers it.
   It never opens over an open window, full screen, an alarm, or something the user is playing; then, and after "later", only a dot on the gear
   and the line in the settings tell about it. New versions of the Android and Windows apps themselves are offered by the apps, with their own window. */
var updNew='',updAway=0,UPD_AWAY=30*60000;
function ses(k,v){try{if(v===undefined)return sessionStorage.getItem(k);sessionStorage.setItem(k,v)}catch(e){}return null}
// the published version. sw.js lets addresses with "fresh" through to the network, everything else gets the saved copy
function updLatest(){return fetch(SRC.split('?')[0]+'?fresh=1',{cache:'no-cache'}).then(function(r){if(!r.ok)throw 0;return r.text()}).then(function(t){var m=t.match(/VERSION='([\d.]+)'/);if(!m)throw 0;return m[1]})}
// The picture fills the page because the phone was turned: the Android app (34 and up) hides the phone's own bars, which needs no permission from the browser.
// NAV: the back/home buttons hide too, a swipe from the edge brings them back (chosen 2026-12-30). False = no such app, use the browser's full screen.
window.appFullBars=function(on){var A=window.RadioTVApp,NAV=true;if(!A||!A.fullBars)return false;try{A.fullBars(!!on,NAV)}catch(e){return false}return true};
function verGt(a,b){a=a.split('.');b=b.split('.');for(var i=0;i<Math.max(a.length,b.length);i++){var d=(+a[i]||0)-(+b[i]||0);if(d)return d>0}return false}
// drop the saved copy and load the page again. The version is read first, so without internet the saved copy stays
function updRun(found,fail){updLatest().then(function(v){found(v);ses('upd.tried',v);var jobs=[];
  if('caches' in window)jobs.push(caches.keys().then(function(ks){return Promise.all(ks.map(function(k){return caches.delete(k)}))}));
  if(navigator.serviceWorker)jobs.push(navigator.serviceWorker.getRegistrations().then(function(rs){return Promise.all(rs.map(function(r){return r.update().catch(function(){})}))}));
  Promise.all(jobs).catch(function(){}).then(function(){setTimeout(function(){location.reload()},600)})},fail)}
function updDot(){var g=document.querySelector('.gear'),b=document.querySelector('.setsh .setv~.setu'),v=document.querySelector('.setsh .setv');if(!g||g.classList.contains('upd'))return;
 g.classList.add('upd');g.setAttribute('aria-label','הגדרות, יש גרסה חדשה');if(b)b.textContent='🔄 עדכן עכשיו';
 if(v){var n=document.createElement('p');n.className='setv';n.style.fontWeight='600';n.textContent='יש גרסה חדשה לאפליקציה.';v.parentNode.insertBefore(n,v.nextSibling)}}
function updPlaying(){return flNow||!!bgItem||medias().some(function(m){return !m.paused&&!m.ended})||!!document.querySelector('iframe[src*="youtube"]')}
function updBusy(first){var d=document,A=window.RadioTVApp;
 if(d.hidden||d.fullscreenElement||d.pictureInPictureElement||/\b(apppip|lfon|vfon)\b/.test(d.body.className)||/[?&](wake|play|rec|open|url)=/.test(location.search))return true;
 try{if(A&&A.wakeRinging&&A.wakeRinging())return true}catch(e){}
 if(Array.prototype.some.call(d.querySelectorAll('[role=dialog],[role=alertdialog]'),function(x){return x.getClientRects().length}))return true;
 var t=d.activeElement;if(t&&/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)&&t.type!=='range')return true;
 // a page that starts playing by itself on opening is fine: the window doesn't stop it. Something the user already touched is not
 return updPlaying()&&!(first&&!(navigator.userActivation&&navigator.userActivation.hasBeenActive))}
// what is new, from news.json: {version: [lines]}. Resolves with the lines of the versions pick(version) accepts, newest first
function updNews(pick){return Promise.race([fetch(SRC.split('?')[0].replace(/theme\.js$/,'news.json')+'?fresh=1',{cache:'no-cache'}).then(function(r){if(!r.ok)throw 0;return r.json()}),new Promise(function(y,n){setTimeout(n,4000)})])
 .then(function(j){return Object.keys(j).filter(pick).sort(function(a,b){return verGt(a,b)?-1:1}).map(function(v){return {v:v,t:[].concat(j[v])}})})}
function newsList(ts){var u=document.createElement('ul');u.className='updn';ts.forEach(function(t){var li=document.createElement('li');li.textContent=t;u.appendChild(li)});return u}
function updWin(news){var ov=document.createElement('div'),back=document.activeElement;ov.className='updw';
 ov.innerHTML='<div role="dialog" aria-modal="true" aria-labelledby="updT"><h2 id="updT">🔄 עדכון תוכנה</h2><p>יש גרסה חדשה לאפליקציה. לעדכן עכשיו?</p><h3>✨ מה חדש</h3><button type="button" class="y">עדכן עכשיו</button><button type="button" class="l">מאוחר יותר</button><small aria-live="polite">אם תבחר "מאוחר יותר", הגרסה החדשה תיכנס לבד בפעם הבאה שהאפליקציה תיפתח מחדש.</small></div>';
 var y=ov.querySelector('.y'),l=ov.querySelector('.l'),n=ov.querySelector('small');
 y.parentNode.insertBefore(newsList(news.length?news:['שיפורים ותיקונים קטנים.']),y);
 function close(){ov.remove();document.removeEventListener('keydown',key,true);if(back&&back.focus)back.focus({preventScroll:true})}
 function key(e){if(e.key==='Escape'){e.stopPropagation();close()}else if(e.key==='Tab'){e.preventDefault();(document.activeElement===y?l:y).focus()}}
 l.onclick=close;y.onclick=function(){y.disabled=l.disabled=true;y.textContent='מעדכן…';
  updRun(function(){},function(){y.disabled=l.disabled=false;y.textContent='עדכן עכשיו';n.textContent='העדכון לא הצליח. בדקו את החיבור לאינטרנט ונסו שוב.'})};
 document.addEventListener('keydown',key,true);document.body.appendChild(ov);y.focus({preventScroll:true})}
function updCheck(open,first){updLatest().then(function(v){if(!verGt(v,VERSION))return;updNew=v;updDot();
  if(!open||ses('upd.tried')===v||document.querySelector('.updw'))return; // already tried and the old one came back: no window again, so no loop
  // the Android app is about to offer its own new version: one window at a time
  var A=window.RadioTVApp,app=A&&!window.appWin&&A.appVersion?fetch('https://raw.githubusercontent.com/ravigdor1-hue/radio/apk-release/latest.json?t='+Date.now(),{cache:'no-store'}).then(function(r){return r.json()}).then(function(j){return +j.versionCode>A.appVersion()}).catch(function(){return false}):Promise.resolve(false);
  if(updBusy(first))return;
  // everything added since the version on this phone, also when some versions were skipped
  var news=updNews(function(n){return verGt(n,VERSION)&&!verGt(n,v)}).then(function(a){return a.reduce(function(o,x){return o.concat(x.t)},[])}).catch(function(){return []});
  return Promise.all([app,news]).then(function(r){if(!r[0]&&!updBusy(first)&&!document.querySelector('.updw'))updWin(r[1])})}).catch(function(){})}
document.addEventListener('visibilitychange',function(){if(document.hidden){updAway=Date.now();return}if(updAway&&Date.now()-updAway>=UPD_AWAY)setTimeout(function(){updCheck(true,false)},1000)});
// settings: the same list for the version that is running and the ones before it, for whoever chose "later"
function newsSec(){var m=document.querySelector('.setsh .setm');if(!m)return;var d=document.createElement('details');d.className='setn';d.innerHTML='<summary>✨ מה חדש</summary><div></div>';m.parentNode.insertBefore(d,m.nextSibling);
 d.addEventListener('toggle',function(){var b=d.lastChild;if(!d.open||b.firstChild&&!b.dataset.err)return;delete b.dataset.err;b.textContent='טוען…';
  updNews(function(){return true}).then(function(a){b.textContent='';a.slice(0,10).forEach(function(x){var h=document.createElement('b');h.textContent='גרסה '+x.v;b.appendChild(h);b.appendChild(newsList(x.t))})}).catch(function(){b.dataset.err=1;b.textContent='אין חיבור לאינטרנט כרגע.'})})}
function updStart(){newsSec();var first=!ses('upd.seen');ses('upd.seen','1');updCheck(first,true)}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',updStart);else updStart();
})();
/* The service that counts users and passes feedback on (repo media-center-alerts). */
window.appService={url:'https://media-center-alerts.ravigdor1.workers.dev',platform:function(){var A=window.RadioTVApp;
 if(A){var p='';try{p=A.platform?A.platform():''}catch(e){}return p==='win'?'windows':'android'}
 return /iPhone|iPad|iPod/.test(navigator.userAgent)?'iphone':'web'}};
/* Feedback: a button at the top of the settings. appFeedback('channel name') opens it as a report about that channel. */
(function(){
function start(){
 var box=document.querySelector('.setsh .setfb'),gear=document.querySelector('.gear');if(!box||!gear)return;
 var st=document.createElement('style');st.textContent='.setfb{margin-top:12px}.setfb>.setu{width:100%}.setfb form{display:grid;gap:10px}.setfb form[hidden]{display:none}.setfb label{display:grid;gap:4px}.setfb textarea,.setfb input{width:100%;box-sizing:border-box;min-height:48px;padding:10px 12px;border-radius:12px;border:1px solid var(--line);background:var(--panel);color:var(--ink);font:inherit;font-size:17px}.setfb textarea{min-height:120px;resize:vertical}.setfb p{margin:0}.setfb small{color:var(--mute)}';document.head.appendChild(st);
 box.innerHTML='<button type="button" class="setu" aria-expanded="false">💬 משוב, הצעה או תקלה</button><form hidden><p class="fbch" hidden><span>📺 דיווח על הערוץ:</span> <b translate="no"></b></p>'+
  '<label><span class="fbl"></span><textarea maxlength="1300" dir="auto"></textarea></label>'+
  '<label><span>טלפון או מייל, אם רוצים תשובה (לא חובה)</span><input type="text" maxlength="100" dir="auto" autocomplete="off"></label>'+
  '<small>המשוב נשלח למפתח האפליקציה, עם סוג המכשיר, המדינה וגרסת האפליקציה.</small><button type="submit" class="setu">שליחה</button></form><p class="setm" role="status"></p>';
 var b=box.querySelector('button'),f=box.querySelector('form'),t=box.querySelector('textarea'),i=box.querySelector('input'),m=box.querySelector('.setm'),go=f.querySelector('button'),ch='';
 function show(on,c){ch=on&&c||'';f.hidden=!on;b.hidden=on;b.setAttribute('aria-expanded',String(on));m.textContent='';
  box.querySelector('.fbch').hidden=!ch;box.querySelector('b').textContent=ch;t.required=!ch;
  box.querySelector('.fbl').textContent=ch?'מה קורה בערוץ? (לא חובה)':'מה תרצו לספר לנו?';if(on)t.focus()}
 b.onclick=function(){show(true)};
 // opened from the gear: the plain button, unless there is a text that was not sent yet
 gear.addEventListener('click',function(){if(!t.value)show(false);m.textContent=''});
 window.appFeedback=function(c){gear.click();show(true,c)};
 f.onsubmit=function(e){e.preventDefault();var x=t.value.trim();if(!x&&!ch){t.value='';t.reportValidity();return}
  var v=(document.querySelector('.setsh .setv').dataset.v||''),A=window.RadioTVApp;
  try{if(window.appWin)v+=' / ווינדוס '+A.winVersion();else if(A&&A.appVersion)v+=' / אפליקציה '+A.appVersion()}catch(err){}
  go.disabled=true;m.textContent='שולח…';
  fetch(window.appService.url+'/feedback',{method:'POST',body:JSON.stringify({app:'media',platform:window.appService.platform(),version:v.slice(0,40),contact:i.value.trim(),text:(ch?'📺 הערוץ לא עובד: '+ch+(x?'\n':''):'')+x})})
   .then(function(r){if(!r.ok)throw r.status;t.value='';show(false);m.textContent='תודה! המשוב נשלח.'})
   .catch(function(s){m.textContent=s===429?'נשלחו הרבה משובים. נסו שוב מאוחר יותר.':'המשוב לא נשלח. בדקו את החיבור לאינטרנט ונסו שוב.'})
   .then(function(){go.disabled=false})}}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
})();
/* User count: only "+1" is sent, on the first use and once a day. Nothing about the person or the device, and no id.
   This phone remembers what was already reported. It can be turned off in the settings. */
(function(){
function ls(k,v){try{if(v===undefined)return localStorage.getItem(k);localStorage.setItem(k,v);return v}catch(e){return null}}
function del(k){try{localStorage.removeItem(k)}catch(e){}}
if(ls('stat.kind')===null){ // decided once: someone who used the app before counting began is counted, but is not a new user
 var old=ls('stat.old')==='1';
 if(ls('stat.id')===null)try{for(var i=0;i<localStorage.length;i++)if(/^(tv\.|radio\.|pl\.|app\.theme)/.test(localStorage.key(i))){old=true;break}}catch(e){return}
 if(ls('stat.day'))ls('stat.in','1'); // already counted by an earlier version
 ls('stat.kind',old?'old':'new');['id','old','seen'].forEach(function(k){del('stat.'+k)})} // what the earlier version kept
function off(){return ls('stat.off')==='1'}
function send(){var today=new Date().toDateString(),was=ls('stat.day'),first=ls('stat.in')!=='1';if(off()||was===today)return;
 // noted before sending, so that moving to another page can't count twice. No storage: every visit would look new, so nothing is sent
 if(!ls('stat.day',today)||!ls('stat.in','1'))return;
 function undo(){was?ls('stat.day',was):del('stat.day');if(first)del('stat.in')}
 fetch(window.appService.url+'/count',{method:'POST',keepalive:true,body:JSON.stringify({app:'media',event:first?ls('stat.kind'):'day'})})
  .then(function(r){if(!r.ok)undo()},undo)}
function start(){
 var v=document.querySelector('.setsh .setv');
 if(v){var l=document.createElement('div');l.innerHTML='<h3>פרטיות</h3><label class="seth" style="min-height:48px;gap:10px;cursor:pointer"><span>ספירת משתמשים<br><small style="color:var(--mute)">האפליקציה סופרת כמה משתמשים יש, במספר בלבד. לא נשמרים פרטים עליך או על המכשיר.</small></span><input type="checkbox" class="setstat" style="width:26px;height:26px;accent-color:var(--acc);flex:none"></label>';
  v.parentNode.insertBefore(l,v.previousElementSibling);var c=l.querySelector('input');c.checked=!off();c.onchange=function(){ls('stat.off',c.checked?'0':'1');send()}}
 if(!new URLSearchParams(location.search).has('wake'))send()} // an alarm that opened the app is not a use
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
})();
/* A TV box that was moved to the phone's screens by its remote: the way back to the TV screen, first in the settings (box/ sets box.left). */
(function(){var A=window.RadioTVApp;function go(){var h=document.querySelector('.setsh .seth');if(!h)return;var b=document.createElement('button');b.type='button';b.className='setbox';b.textContent='📺 חזרה למסך הטלוויזיה';
 b.style.cssText='display:block;width:100%;min-height:52px;margin:8px 0;border:0;border-radius:14px;background:#e8232c;color:#fff;font:inherit;font-weight:700;cursor:pointer';
 b.onclick=function(){try{localStorage.removeItem('box.left')}catch(e){}A.setTvMode(true)};h.parentNode.insertBefore(b,h.nextSibling)}
var on=false;try{on=localStorage.getItem('box.left')==='1'}catch(e){}if(!A||!A.setTvMode||!on)return;
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',go);else go()})();
