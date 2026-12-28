// Shared world picker for radio + TV: country list with search, regions/cities, and a spinning globe.
// WorldPick.open(opts) opens the list; WorldPick.globe(opts) opens the globe directly.
// opts: {title, unit, allLabel, fix(cc), counts():Promise<{cc:n}>, subs(cc):Promise<[{key,name,n,kids:[{key,name,n}]}]>,
//        searchSubs(q):Promise<[{cc,key,name,path}]>, sel:{cc,key}, onPick({cc,key,name})}
(()=>{
const GMAP='533aw,004af,024ao,660ai,248ax,008al,020ad,784ae,032ar,051am,016as,010aq,260tf,028ag,036au,040at,031az,108bi,056be,204bj,854bf,050bd,100bg,048bh,044bs,070ba,652bl,654sh,112by,084bz,060bm,068bo,535bq,076br,052bb,096bn,064bt,074bv,072bw,140cf,124ca,166cc,756ch,152cl,156cn,384ci,120cm,180cd,178cg,184ck,170co,174km,132cv,188cr,192cu,531cw,162cx,136ky,196cy,203cz,276de,262dj,212dm,208dk,214do,012dz,218ec,818eg,232er,732eh,724es,233ee,231et,246fi,242fj,238fk,250fr,234fo,583fm,266ga,826gb,268ge,831gg,288gh,292gi,324gn,312gp,270gm,624gw,226gq,300gr,308gd,304gl,320gt,254gf,316gu,328gy,344hk,334hm,340hn,191hr,332ht,348hu,360id,833im,356in,086io,372ie,364ir,368iq,352is,376il,380it,388jm,832je,400jo,392jp,398kz,404ke,417kg,116kh,296ki,659kn,410kr,414kw,418la,422lb,430lr,434ly,662lc,438li,144lk,426ls,440lt,442lu,428lv,446mo,663mf,504ma,492mc,498md,450mg,462mv,484mx,584mh,807mk,466ml,470mt,104mm,499me,496mn,580mp,508mz,478mr,500ms,474mq,480mu,454mw,458my,175yt,516na,540nc,562ne,574nf,566ng,558ni,570nu,528nl,578no,524np,520nr,554nz,512om,586pk,591pa,612pn,604pe,608ph,585pw,598pg,616pl,630pr,408kp,620pt,600py,275ps,258pf,634qa,638re,642ro,643ru,646rw,682sa,729sd,686sn,702sg,239gs,744sj,090sb,694sl,222sv,674sm,706so,666pm,688rs,728ss,678st,740sr,703sk,705si,752se,748sz,534sx,690sc,760sy,796tc,148td,768tg,764th,762tj,772tk,795tm,626tl,776to,780tt,788tn,792tr,798tv,158tw,834tz,800ug,804ua,581um,858uy,840us,860uz,336va,670vc,862ve,092vg,850vi,704vn,548vu,876wf,882ws,887ye,710za,894zm,716zw';
const GDOTS='aw13,-70 ai18,-63 ax60,20 ad43,2 as-14,-170 ag17,-62 bh26,51 bl19,-63 sh-16,-6 bm32,-65 bq12,-68 bb13,-60 bv-54,3 cc-12,97 ck-21,-160 km-12,44 cv16,-24 cw12,-69 cx-10,106 ky20,-80 dm15,-61 fo62,-7 fm7,158 gg49,-3 gi36,-5 gp16,-62 gd12,-62 gf4,-53 gu13,145 hk22,114 hm-53,73 im54,-4 io-6,72 je49,-2 ki1,173 kn17,-63 xk43,21 lc14,-61 li47,10 mo22,114 mf18,-64 mc44,7 mv3,73 mh9,168 mt36,15 mp15,146 ms17,-62 mq15,-61 mu-20,58 yt-13,45 nf-29,168 nu-19,-170 nr-1,167 pn-25,-130 pw8,135 pf-15,-140 re-21,56 sg1,104 gs-54,-37 sj78,20 sm44,12 pm47,-56 st1,7 sx18,-63 sc-5,56 tc22,-72 tk-9,-172 to-20,-175 tv-8,178 um19,167 va42,12 vc13,-61 vg18,-65 vi18,-65 wf-13,-176 ws-14,-172';
const JSD='https://cdn.jsdelivr.net/npm/';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let dn,en;try{dn=new Intl.DisplayNames([({'zh-CN':'zh-Hans','zh-TW':'zh-Hant'})[window.appLang]||window.appLang||'he'],{type:'region'});en=new Intl.DisplayNames(['en'],{type:'region'})}catch{}
const UP=cc=>cc==='uk'?'GB':String(cc||'').toUpperCase();
const cname=cc=>{if(!cc)return 'כל המדינות';try{return dn?dn.of(UP(cc)):UP(cc)}catch{return UP(cc)}};
const ename=cc=>{try{return en?en.of(UP(cc)):''}catch{return ''}};
const flag=cc=>{if(!cc||cc.length!==2)return '🌐';return String.fromCodePoint(...[...UP(cc)].map(c=>0x1F1A5+c.charCodeAt(0)))};
const norm=t=>(t||'').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
const fmt=n=>n>=1000?(n/1000).toFixed(1).replace(/\.0$/,'')+'K':String(n);

const css=`.wp-sheet{position:fixed;top:0;right:0;bottom:0;left:0;z-index:45;background:#0009;display:flex;align-items:flex-end;justify-content:center}
.wp-sheet[hidden],.wp-globe[hidden],.wp-sug[hidden]{display:none}
.wp-box{background:#0d1626;color:#fff;width:min(720px,100%);height:88dvh;border-radius:18px 18px 0 0;display:flex;flex-direction:column;overflow:hidden;font-family:inherit}
.wp-top{display:flex;align-items:center;gap:8px;padding:12px 14px 6px}
.wp-top h3{flex:1;margin:0;font-size:18px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.wp-row{display:flex;gap:8px;padding:6px 14px 10px}
.wp-in{flex:1;min-width:0;height:44px;border-radius:12px;border:1px solid #ffffff33;background:#ffffff14;color:#fff;padding:0 12px;font:inherit;font-size:16px}
.wp-b{min-height:44px;padding:0 14px;border-radius:12px;border:1px solid #ffffff33;background:#ffffff14;color:#fff;font:inherit;display:inline-flex;align-items:center;gap:6px;cursor:pointer;white-space:nowrap}
.wp-b.on{background:#ff3b5c;border-color:#ff3b5c}
.wp-list{flex:1;overflow:auto;list-style:none;margin:0;padding:0 8px calc(14px + env(safe-area-inset-bottom,0px))}
.wp-list li{display:flex;align-items:center;gap:10px;padding:11px 10px;border-bottom:1px solid #ffffff12;cursor:pointer;border-radius:10px}
.wp-list li:hover{background:#ffffff12}
.wp-list li.cur{background:#ffcc3326;outline:1px solid #ffcc33aa}
.wp-list .f{font-size:24px;width:30px;text-align:center}
.wp-list .n{flex:1;min-width:0}
.wp-list .n small{display:block;color:#9fb0c8;font-size:12px}
.wp-list .c{color:#9fb0c8;font-size:14px}
.wp-list .go{color:#9fb0c8;font-size:18px}
.wp-list li.kid{padding-inline-start:44px;font-size:15px}
.wp-list li.kid .f{font-size:14px;width:16px}
.wp-list li.back{color:#ffcc33}
.wp-list li.msg{cursor:default;color:#9fb0c8;justify-content:center;border:0}
.wp-list li.sec{cursor:default;color:#9fb0c8;font-size:13px;border:0;padding:12px 10px 4px}
.wp-globe{position:fixed;top:0;right:0;bottom:0;left:0;z-index:46;background:radial-gradient(circle at 50% 45%,#10223d,#03070f 70%);color:#fff;display:flex;flex-direction:column}
.wp-ghead{display:flex;gap:8px;padding:10px 12px 0;padding-top:max(10px,env(safe-area-inset-top));position:relative;z-index:2}
.wp-sug{position:absolute;top:58px;left:12px;right:12px;z-index:3;list-style:none;margin:0;padding:4px;background:#0d1626f2;border:1px solid #ffffff2a;border-radius:12px;max-height:50vh;overflow:auto}
.wp-sug li{padding:10px 12px;border-radius:9px;cursor:pointer;display:flex;justify-content:space-between;gap:8px}
.wp-sug li:hover,.wp-sug li.on{background:#ffffff1c}
.wp-sug small{color:#9fb0c8}
.wp-gwrap{flex:1;position:relative;min-height:0;touch-action:none}
.wp-gwrap canvas{position:absolute;top:0;right:0;bottom:0;left:0;width:100%;height:100%;cursor:grab}
.wp-hint{position:absolute;top:6px;left:0;right:0;text-align:center;font-size:13px;color:#9fb0c8;pointer-events:none;margin:0}
.wp-card{margin:0 12px calc(12px + env(safe-area-inset-bottom,0px));padding:12px 14px;border-radius:16px;background:#0d1626ee;border:1px solid #ffffff2a;display:flex;align-items:center;gap:10px;min-height:64px;flex-wrap:wrap}
.wp-card .gf{font-size:34px;line-height:1}
.wp-card .gn{flex:1;min-width:120px}
.wp-card b{display:block;font-size:18px}
.wp-card small{color:#9fb0c8}
.wp-zoom{position:absolute;bottom:10px;inset-inline-end:12px;display:flex;flex-direction:column;gap:6px}
.wp-zoom .wp-b{width:44px;padding:0;justify-content:center;font-size:20px}
/* large system font, see theme.js */
html.bigt .wp-top h3{white-space:normal;line-height:1.25;font-size:calc(18px*var(--c5))}
html.bigt .wp-row{flex-wrap:wrap}
html.bigt .wp-row .wp-in{flex:1 1 100%}
html.bigt .wp-row .wp-b{flex:1 1 auto;justify-content:center}
html.bigt .wp-in,html.bigt .wp-b{font-size:calc(16px*var(--c5))}
html.bigt .wp-top .wp-b,html.bigt .wp-ghead .wp-b{font-size:calc(16px*var(--c3))}
html.bigt .wp-list .f{width:auto;flex:none;font-size:calc(24px*var(--c3))}
html.bigt .wp-list li.kid .f{width:auto;font-size:calc(14px*var(--c3))}
html.bigt .wp-list li.kid{padding-inline-start:24px}
html.bigt .wp-list .n{line-height:1.3}
html.bigt .wp-list .c{flex:none;font-size:calc(14px*var(--c3))}
html.bigt .wp-zoom .wp-b{line-height:1;font-size:calc(20px*var(--c1))}
html.bigt .wp-card .gf{font-size:calc(34px*var(--c1))}
html.bigt .wp-card b{font-size:calc(18px*var(--c5))}`;
let built=false,O=null;
const el=id=>document.getElementById(id);
function build(){
  if(built)return;built=true;
  const st=document.createElement('style');st.textContent=css;document.head.appendChild(st);
  const d=document.createElement('div');d.innerHTML=`<div class="wp-sheet" id="wpSheet" hidden><div class="wp-box" role="dialog" aria-label="בחירת מדינה">
  <div class="wp-top"><h3 id="wpTitle">בחירת מדינה</h3><button class="wp-b" id="wpX" aria-label="סגירה">✕</button></div>
  <div class="wp-row"><input class="wp-in" id="wpQ" type="search" placeholder="🔎 חיפוש מדינה, אזור או עיר" autocomplete="off"><button class="wp-b on" id="wpG">🌍 בחר מהגלובוס</button></div>
  <ul class="wp-list" id="wpList"></ul></div></div>
<div class="wp-globe" id="wpGlobe" hidden role="dialog" aria-label="בחירת מדינה מהגלובוס">
  <div class="wp-ghead"><input class="wp-in" id="wpGq" type="search" placeholder="🔎 חיפוש מדינה (עברית או אנגלית)" autocomplete="off"><button class="wp-b" id="wpGx" aria-label="סגירה">✕</button></div>
  <ul class="wp-sug" id="wpSug" hidden></ul>
  <div class="wp-gwrap" id="wpGwrap"><canvas id="wpCv"></canvas><p class="wp-hint" id="wpHint">סובבו את הגלובוס באצבע והקישו על מדינה</p>
    <div class="wp-zoom"><button class="wp-b" id="wpZi" aria-label="הגדלה">＋</button><button class="wp-b" id="wpZo" aria-label="הקטנה">－</button></div></div>
  <div class="wp-card" id="wpCard"></div>
</div>`;
  document.body.append(...d.children);
  el('wpX').onclick=closeSheet;el('wpSheet').onclick=e=>{if(e.target.id==='wpSheet')closeSheet()};
  el('wpG').onclick=()=>openGlobe();
  let qt;el('wpQ').oninput=()=>{clearTimeout(qt);qt=setTimeout(drawList,180)};
  el('wpList').onclick=onListClick;
  el('wpGx').onclick=closeGlobe;
  addEventListener('keydown',e=>{if(e.key!=='Escape')return;if(!el('wpGlobe').hidden)closeGlobe();else if(!el('wpSheet').hidden)closeSheet()});
  addEventListener('resize',()=>{if(!el('wpGlobe').hidden&&G){gSize();gDraw()}});
  globeEvents();globeSearch();
}

// ---------- list sheet ----------
let N={},level='',subsCache={},subHits=[],subSeq=0;
const unit=()=>O&&O.unit||'ערוצים';
const countLine=n=>n?`${fmt(n)} ${unit()}`:'';
async function loadCounts(){try{N=(await O.counts())||{}}catch{N={}}}
async function getSubs(cc){if(!O.subs)return [];if(subsCache[cc])return subsCache[cc];try{return subsCache[cc]=(await O.subs(cc))||[]}catch{return []}}
function countries(){return Object.keys(N).filter(cc=>N[cc]>0).map(cc=>({cc,he:cname(cc),en:ename(cc)}))}
function rowC(c){const cur=O.sel&&O.sel.cc===c.cc&&!O.sel.key;return `<li data-cc="${esc(c.cc)}"${cur?' class="cur"':''}><span class="f">${flag(c.cc)}</span><span class="n">${esc(c.he)}${c.en&&c.en!==c.he?`<small>${esc(c.en)}</small>`:''}</span><span class="c">${countLine(N[c.cc])}</span><span class="go">‹</span></li>`}
async function drawList(){
  const L=el('wpList'),q=norm(el('wpQ').value);
  if(level){ // regions of one country
    const cc=level,subs=await getSubs(cc);if(level!==cc)return;
    const m=x=>!q||norm(x.name).includes(q);
    let h=`<li class="back" data-back="1"><span class="f">→</span><span class="n">חזרה לכל המדינות</span></li>`;
    h+=`<li data-cc="${esc(cc)}" data-key=""${O.sel&&O.sel.cc===cc&&!O.sel.key?' class="cur"':''}><span class="f">${flag(cc)}</span><span class="n"><b>כל ${esc(cname(cc))}</b></span><span class="c">${countLine(N[cc])}</span></li>`;
    if(subs.length)h+=`<li class="sec">אזורים וערים</li>`;
    for(const s of subs){const kids=(s.kids||[]).filter(m);if(!m(s)&&!kids.length)continue;
      h+=`<li data-cc="${esc(cc)}" data-key="${esc(s.key)}" data-name="${esc(s.name)}"${O.sel&&O.sel.key===s.key?' class="cur"':''}><span class="f">📍</span><span class="n">${esc(s.name)}</span><span class="c">${countLine(s.n)}</span></li>`;
      for(const k of (m(s)?s.kids||[]:kids))h+=`<li class="kid${O.sel&&O.sel.key===k.key?' cur':''}" data-cc="${esc(cc)}" data-key="${esc(k.key)}" data-name="${esc(k.name)}"><span class="f">•</span><span class="n">${esc(k.name)}</span><span class="c">${countLine(k.n)}</span></li>`}
    L.innerHTML=h;return;
  }
  let cs=countries();
  if(q)cs=cs.map(c=>{const h=norm(c.he),e=norm(c.en);return [h.startsWith(q)||e.startsWith(q)||c.cc===q?0:h.includes(q)||e.includes(q)?1:9,c]}).filter(x=>x[0]<9).sort((a,b)=>a[0]-b[0]||a[1].he.localeCompare(b[1].he,'he')).map(x=>x[1]);
  else cs.sort((a,b)=>a.he.localeCompare(b.he,'he'));
  let h='';
  if(!q&&O.allLabel)h+=`<li data-cc="" data-key=""${O.sel&&!O.sel.cc?' class="cur"':''}><span class="f">🌐</span><span class="n">${esc(O.allLabel)}</span><span class="c">${countLine(Object.values(N).reduce((a,b)=>a+b,0))}</span></li>`;
  h+=cs.map(rowC).join('');
  if(q&&subHits.length)h+=`<li class="sec">אזורים וערים</li>`+subHits.map(s=>`<li data-cc="${esc(s.cc)}" data-key="${esc(s.key)}" data-name="${esc(s.name)}"><span class="f">${flag(s.cc)}</span><span class="n">${esc(s.name)}<small>${esc(s.path||cname(s.cc))}</small></span><span class="c">${countLine(s.n)}</span></li>`).join('');
  if(!h)h=`<li class="msg">${Object.keys(N).length?'לא נמצא. נסו שם אחר.':'טוען את רשימת המדינות…'}</li>`;
  L.innerHTML=h;
  if(q&&O.searchSubs&&q.length>=2&&subHits.q!==q){const my=++subSeq;O.searchSubs(el('wpQ').value.trim()).then(r=>{if(my!==subSeq)return;subHits=(r||[]).slice(0,40);subHits.q=q;drawList()}).catch(()=>{})}
  if(!q)subHits=[];
}
async function onListClick(e){
  const li=e.target.closest('li');if(!li||li.classList.contains('msg')||li.classList.contains('sec'))return;
  if(li.dataset.back){level='';el('wpQ').value='';drawList();return}
  const cc=li.dataset.cc,key=li.dataset.key;
  if(key!==undefined&&(key||level||!cc)){pick(cc,key||'',li.dataset.name||'');return}
  // a country row: show its regions if it has any
  li.querySelector('.go')&&(li.querySelector('.go').textContent='…');
  const subs=await getSubs(cc);
  if(subs.length){level=cc;el('wpQ').value='';drawList();el('wpList').scrollTop=0}else pick(cc,'','');
}
function pick(cc,key,name){closeGlobe();closeSheet();O.onPick({cc,key,name})}
function closeSheet(){el('wpSheet').hidden=true;document.body.style.overflow=''}
async function open(o,cc){
  O=o;build();level='';subHits=[];el('wpQ').value='';el('wpTitle').textContent=o.title||'בחירת מדינה';
  el('wpSheet').hidden=false;document.body.style.overflow='hidden';
  el('wpList').innerHTML='<li class="msg">טוען את רשימת המדינות…</li>';
  await loadCounts();
  if(cc){const s=await getSubs(cc);if(s.length)level=cc}
  drawList();
}

// ---------- globe ----------
let G=null,gBusy=null,gProj=null,gRaf=0,gAnim=null;
const loadJs=u=>new Promise((ok,no)=>{const s=document.createElement('script');s.src=u;s.onload=ok;s.onerror=no;document.head.appendChild(s)});
function globeLib(){
  if(G)return Promise.resolve(G);
  return gBusy=gBusy||(async()=>{
    if(!window.d3||!d3.geoOrthographic){await loadJs(JSD+'d3-array@3/dist/d3-array.min.js');await loadJs(JSD+'d3-geo@3/dist/d3-geo.min.js')}
    if(!window.topojson)await loadJs(JSD+'topojson-client@3/dist/topojson-client.min.js');
    const topo=await (await fetch(JSD+'world-atlas@2/countries-110m.json')).json();
    const m={};GMAP.split(',').forEach(x=>m[x.slice(0,3)]=x.slice(3));
    const feats=topojson.feature(topo,topo.objects.countries).features.map(f=>{f.a2=m[f.id]||(f.properties.name==='Kosovo'?'xk':'');f.c=d3.geoCentroid(f);f.a=d3.geoArea(f);return f});
    const has=new Set(feats.map(f=>f.a2));
    const dots=GDOTS.split(' ').map(x=>{const r=x.match(/^([a-z]{2})(-?\d+),(-?\d+)$/);return r&&{a2:r[1],c:[+r[3],+r[2]]}}).filter(d=>d&&!has.has(d.a2));
    G={feats,dots,rot:[-35,-25],zoom:1,sel:'',auto:true,grat:d3.geoGraticule10()};
    return G;
  })().catch(e=>{gBusy=null;throw e});
}
const fx=a2=>O&&O.fix?O.fix(a2):a2;
function gSize(){const cv=el('wpCv'),r=el('wpGwrap').getBoundingClientRect(),d=Math.min(devicePixelRatio||1,2);cv.width=Math.round(r.width*d);cv.height=Math.round(r.height*d)}
function gDraw(){
  if(!G||el('wpGlobe').hidden)return;
  const cv=el('wpCv'),ctx=cv.getContext('2d'),W=cv.width,H=cv.height;if(!W||!H)return;
  const R=Math.min(W,H)/2*0.92*G.zoom;
  gProj=d3.geoOrthographic().scale(R).translate([W/2,H/2]).rotate(G.rot).clipAngle(90).precision(0.6);
  const path=d3.geoPath(gProj,ctx);
  ctx.clearRect(0,0,W,H);
  const gr=ctx.createRadialGradient(W/2-R*.3,H/2-R*.35,R*.1,W/2,H/2,R);gr.addColorStop(0,'#1f5f9a');gr.addColorStop(1,'#0a2240');
  ctx.beginPath();path({type:'Sphere'});ctx.fillStyle=gr;ctx.fill();
  ctx.beginPath();path(G.grat);ctx.strokeStyle='#ffffff14';ctx.lineWidth=1;ctx.stroke();
  const mx=Math.log(1+Math.max(1,...Object.values(N)));
  const col=a2=>{const cc=fx(a2);if(cc&&cc===G.sel)return '#ffcc33';const n=N[cc]||0;if(!n)return '#3d4a5c';const t=Math.log(1+n)/mx;return `hsl(${160-t*25} ${55+t*25}% ${34+t*24}%)`};
  for(const f of G.feats){ctx.beginPath();path(f);ctx.fillStyle=col(f.a2);ctx.fill();ctx.strokeStyle='#0b1a2e';ctx.lineWidth=.8;ctx.stroke()}
  const ctr=[-G.rot[0],-G.rot[1]],dpr=W/(el('wpGwrap').clientWidth||W);
  for(const d of G.dots){const cc=fx(d.a2);if(!N[cc]&&cc!==G.sel)continue;if(d3.geoDistance(d.c,ctr)>Math.PI/2-.02)continue;const p=gProj(d.c);ctx.beginPath();ctx.arc(p[0],p[1],(cc===G.sel?6:4)*dpr,0,7);ctx.fillStyle=col(d.a2);ctx.fill();ctx.strokeStyle='#fff8';ctx.lineWidth=dpr;ctx.stroke()}
  { const ga=d3.geoPath(gProj),boxes=[],fs=11*dpr;ctx.font=`600 ${fs}px system-ui,sans-serif`;ctx.textAlign='center';ctx.textBaseline='middle';
    const vis=G.feats.filter(f=>f.a2&&fx(f.a2)!==G.sel&&d3.geoDistance(f.c,ctr)<Math.PI/2-.15).map(f=>[ga.area(f),f]).filter(x=>x[0]>900*dpr*dpr).sort((a,b)=>b[0]-a[0]);
    for(const [,f] of vis){const p=gProj(f.c);if(!p)continue;const t=cname(fx(f.a2)),w=ctx.measureText(t).width+6*dpr,h=fs+4*dpr,b=[p[0]-w/2,p[1]-h/2,p[0]+w/2,p[1]+h/2];
      if(b[0]<2||b[2]>W-2||b[1]<2||b[3]>H-2||boxes.some(o=>b[0]<o[2]&&b[2]>o[0]&&b[1]<o[3]&&b[3]>o[1]))continue;boxes.push(b);
      ctx.lineWidth=3*dpr;ctx.strokeStyle='#000a';ctx.strokeText(t,p[0],p[1]);ctx.fillStyle='#fff';ctx.fillText(t,p[0],p[1])}
    ctx.textBaseline='alphabetic'}
  const sf=G.sel&&(G.feats.find(f=>fx(f.a2)===G.sel)||G.dots.find(d=>fx(d.a2)===G.sel));
  if(sf&&d3.geoDistance(sf.c,ctr)<Math.PI/2-.05){const p=gProj(sf.c);const t=cname(G.sel);ctx.font=`bold ${14*dpr}px system-ui,sans-serif`;ctx.textAlign='center';ctx.lineWidth=4*dpr;ctx.strokeStyle='#000c';ctx.strokeText(t,p[0],p[1]-10*dpr);ctx.fillStyle='#fff';ctx.fillText(t,p[0],p[1]-10*dpr)}
  ctx.beginPath();path({type:'Sphere'});ctx.strokeStyle='#7fb6ff55';ctx.lineWidth=2*dpr;ctx.stroke();
}
function gLoop(){
  gRaf=0;if(el('wpGlobe').hidden||!G)return;
  if(gAnim){const t=Math.min(1,(performance.now()-gAnim.t0)/gAnim.d),e=t<.5?2*t*t:1-(-2*t+2)**2/2;
    G.rot=[gAnim.a[0]+gAnim.da*e,gAnim.a[1]+(gAnim.b[1]-gAnim.a[1])*e];G.zoom=gAnim.za+(gAnim.zb-gAnim.za)*e;if(t>=1)gAnim=null}
  else if(G.auto)G.rot=[G.rot[0]+.12,G.rot[1]];
  gDraw();if(gAnim||G.auto)gRaf=requestAnimationFrame(gLoop);
}
const gKick=()=>{if(!gRaf)gRaf=requestAnimationFrame(gLoop)};
function gGo(c,zoom){G.auto=false;let da=(-c[0]-G.rot[0])%360;if(da>180)da-=360;if(da<-180)da+=360;
  gAnim={t0:performance.now(),d:800,a:G.rot.slice(),da,b:[0,Math.max(-70,Math.min(70,-c[1]))],za:G.zoom,zb:zoom||G.zoom};gKick()}
async function gSelect(cc,fly){
  if(!G)return;G.sel=cc;el('wpSug').hidden=true;el('wpHint').hidden=true;
  const f=G.feats.find(x=>fx(x.a2)===cc),d=!f&&G.dots.find(x=>fx(x.a2)===cc);
  if(fly&&(f||d))gGo((f||d).c,f?(f.a<.004?3.2:f.a<.03?2:Math.max(1,Math.min(G.zoom,1.4))):3.5);
  const n=N[cc]||0;
  const card=h=>{el('wpCard').innerHTML=`<span class="gf">${flag(cc)}</span><span class="gn"><b>${esc(cname(cc))}</b><small>${n?countLine(n):`אין כרגע ${unit()} מהמדינה הזאת`}</small></span>`+h};
  card(n?`<button class="wp-b on" id="wpGo">הצג ${unit()}</button>`:'');
  const b=el('wpGo');if(b)b.onclick=()=>pick(cc,'','');
  gDraw();
  if(n&&O.subs){const subs=await getSubs(cc);if(G.sel!==cc||!subs.length)return;
    const r=document.createElement('button');r.className='wp-b';r.textContent='📍 אזורים וערים';
    r.onclick=()=>{closeGlobe();if(el('wpSheet').hidden){el('wpSheet').hidden=false;document.body.style.overflow='hidden'}level=cc;el('wpQ').value='';drawList()};
    el('wpCard').appendChild(r)}
}
async function openGlobe(o){
  if(o){O=o;build();await loadCounts()}
  el('wpGlobe').hidden=false;document.body.style.overflow='hidden';el('wpGq').value='';el('wpSug').hidden=true;
  el('wpHint').hidden=false;el('wpHint').textContent='טוען את הגלובוס…';
  el('wpCard').innerHTML=`<span class="gf">🌍</span><span class="gn"><b>בחרו מדינה</b><small>כל מדינה צבועה לפי כמות ה${unit()} שלה</small></span>`;
  try{await globeLib()}catch{el('wpHint').textContent='לא הצלחנו לטעון את הגלובוס. בדקו את החיבור לאינטרנט.';return}
  el('wpHint').textContent='סובבו את הגלובוס באצבע והקישו על מדינה';
  if(!Object.keys(N).length)await loadCounts();
  gSize();
  const want=O.sel&&O.sel.cc||'';
  if(want)gSelect(want,G.sel!==want);else if(G.sel)gSelect(G.sel,false);
  gDraw();gKick();
}
function closeGlobe(){if(!built)return;el('wpGlobe').hidden=true;if(el('wpSheet').hidden)document.body.style.overflow='';if(gRaf)cancelAnimationFrame(gRaf);gRaf=0}
function globeEvents(){
  const cv=el('wpCv'),pts=new Map();let moved=0,pinch=0;
  cv.onpointerdown=e=>{if(!G)return;el('wpHint').hidden=true;cv.setPointerCapture(e.pointerId);pts.set(e.pointerId,[e.clientX,e.clientY]);G.auto=false;gAnim=null;moved=0;if(pts.size===2){const [a,b]=[...pts.values()];pinch=Math.hypot(a[0]-b[0],a[1]-b[1])}};
  cv.onpointermove=e=>{if(!G||!pts.has(e.pointerId))return;const p=pts.get(e.pointerId),dx=e.clientX-p[0],dy=e.clientY-p[1];pts.set(e.pointerId,[e.clientX,e.clientY]);
    if(pts.size>=2){const [a,b]=[...pts.values()],d=Math.hypot(a[0]-b[0],a[1]-b[1]);if(pinch){G.zoom=Math.max(.8,Math.min(8,G.zoom*d/pinch))}pinch=d;moved=99}
    else{moved+=Math.abs(dx)+Math.abs(dy);const k=0.35/G.zoom;G.rot=[G.rot[0]+dx*k,Math.max(-80,Math.min(80,G.rot[1]-dy*k))]}
    gDraw()};
  const up=e=>{if(!pts.has(e.pointerId))return;pts.delete(e.pointerId);if(pts.size<2)pinch=0;
    if(moved<8&&G&&gProj&&!pts.size){const r=cv.getBoundingClientRect(),k=cv.width/r.width,x=(e.clientX-r.left)*k,y=(e.clientY-r.top)*k;
      const ctr=[-G.rot[0],-G.rot[1]];let best=null,bd=14*k;
      for(const d of G.dots){const cc=fx(d.a2);if(!N[cc]||d3.geoDistance(d.c,ctr)>Math.PI/2)continue;const p=gProj(d.c),dd=Math.hypot(p[0]-x,p[1]-y);if(dd<bd){bd=dd;best=cc}}
      if(!best){const ll=gProj.invert([x,y]);if(ll&&d3.geoDistance(ll,ctr)<Math.PI/2){const f=G.feats.find(f=>d3.geoContains(f,ll));if(f&&f.a2)best=fx(f.a2)}}
      if(best)gSelect(best,false)}};
  cv.onpointerup=up;cv.onpointercancel=up;
  cv.onwheel=e=>{if(!G)return;e.preventDefault();G.auto=false;G.zoom=Math.max(.8,Math.min(8,G.zoom*(e.deltaY<0?1.15:1/1.15)));gDraw()};
  const zb=f=>()=>{if(!G)return;G.auto=false;gAnim={t0:performance.now(),d:250,a:G.rot.slice(),da:0,b:G.rot.slice(),za:G.zoom,zb:Math.max(.8,Math.min(8,G.zoom*f))};gKick()};
  el('wpZi').onclick=zb(1.6);el('wpZo').onclick=zb(1/1.6);
}
function globeSearch(){
  let sug=[],si=0;
  const all=()=>{const s=new Set(Object.keys(N));if(G){G.feats.forEach(f=>f.a2&&s.add(fx(f.a2)));G.dots.forEach(d=>s.add(fx(d.a2)))}
    return [...s].map(cc=>({cc,he:cname(cc),en:ename(cc)}))};
  const show=()=>{el('wpSug').innerHTML=sug.map((c,i)=>`<li data-cc="${esc(c.cc)}"${i===si?' class="on"':''}><span>${flag(c.cc)} ${esc(c.he)}${c.en&&c.en!==c.he?` <small>${esc(c.en)}</small>`:''}</span><small>${N[c.cc]?countLine(N[c.cc]):'אין '+unit()}</small></li>`).join('');el('wpSug').hidden=!sug.length};
  el('wpGq').oninput=e=>{const q=norm(e.target.value);si=0;if(!q){sug=[];show();return}
    sug=all().map(c=>{const h=norm(c.he),n=norm(c.en);const r=h.startsWith(q)||n.startsWith(q)||c.cc===q?0:h.includes(q)||n.includes(q)?1:9;return [r,c]}).filter(x=>x[0]<9)
      .sort((a,b)=>a[0]-b[0]||(N[b[1].cc]?1:0)-(N[a[1].cc]?1:0)||a[1].he.localeCompare(b[1].he,'he')).slice(0,10).map(x=>x[1]);show()};
  el('wpGq').onkeydown=e=>{if(!sug.length)return;if(e.key==='ArrowDown'){si=(si+1)%sug.length;show();e.preventDefault()}else if(e.key==='ArrowUp'){si=(si-1+sug.length)%sug.length;show();e.preventDefault()}
    else if(e.key==='Enter'){e.preventDefault();el('wpGq').blur();gSelect(sug[si].cc,true)}};
  el('wpSug').onclick=e=>{const li=e.target.closest('[data-cc]');if(li){el('wpGq').value=cname(li.dataset.cc);el('wpGq').blur();gSelect(li.dataset.cc,true)}};
}
window.WorldPick={open,globe:openGlobe,cname,flag,
  // re-read counts while the picker is open (e.g. more channels arrived)
  refresh(){if(!O||!built)return;loadCounts().then(()=>{if(!el('wpSheet').hidden)drawList();gDraw()})}};
})();
