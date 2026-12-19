// Live translated subtitles ("תרגום סימולטני") for a <video>.
// Sources: a subtitle file (srt/vtt) given by the page, or any text track the stream carries
// (HLS subtitles, CEA-608 closed captions from TV channels). Each line is translated while it plays.
(function(){
var TL=window.appLang&&appLang!=='he'?appLang:'iw';
function lsGet(k,d){try{var v=localStorage.getItem(k);return v==null?d:JSON.parse(v)}catch(e){return d}}
function lsSet(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}
var cache=lsGet('sub.tr.'+TL,{}),cacheN=Object.keys(cache).length,saveT=0;
function remember(src,out){cache[src]=out;if(++cacheN>3000){cache={};cacheN=0}clearTimeout(saveT);saveT=setTimeout(function(){lsSet('sub.tr.'+TL,cache)},1500)}
var pend={},queue=[],busy=false,waiters=[];
function clean(x){return String(x||'').replace(/<[^>]+>/g,'').replace(/\{\\[^}]*\}/g,'').replace(/[ \t]+/g,' ').trim()}
// Translate many lines in one request (lines joined by newlines). Calls back when done.
function translate(lines,cb){
  var need=[];lines.forEach(function(x){x=clean(x);if(x&&cache[x]==null&&!pend[x]&&need.indexOf(x)<0)need.push(x)});
  if(!need.length){if(cb&&lines.some(function(x){x=clean(x);return x&&pend[x]}))waiters.push(cb);return}
  need.forEach(function(x){pend[x]=1});queue.push({need:need,cb:cb});pump()}
function pump(){if(busy||!queue.length)return;busy=true;var job=queue.shift();
  var chunks=[],c=[],len=0;job.need.forEach(function(x){var f=x.replace(/\n/g,' ');if(len+f.length>1200&&c.length){chunks.push(c);c=[];len=0}c.push(x);len+=f.length+1});if(c.length)chunks.push(c);
  var i=0;(function next(){if(i>=chunks.length){busy=false;job.cb&&job.cb();var w=waiters;waiters=[];w.forEach(function(f){f()});pump();return}var ch=chunks[i++];
    fetch('https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl='+TL+'&dt=t&q='+encodeURIComponent(ch.map(function(x){return x.replace(/\n/g,' ')}).join('\n')))
    .then(function(r){return r.json()}).then(function(j){var out=(j[0]||[]).map(function(x){return x[0]||''}).join('').split('\n');ch.forEach(function(x,k){delete pend[x];remember(x,(out[k]||'').trim())})})
    .catch(function(){ch.forEach(function(x){delete pend[x]})}).then(next)})()}

function parseTime(t){var m=String(t).trim().replace(',','.').split(':');var s=0;m.forEach(function(p){s=s*60+parseFloat(p)});return s}
window.appParseSubs=function(text){var out=[];String(text||'').replace(/\r/g,'').split(/\n\s*\n/).forEach(function(b){
  var L=b.split('\n'),k=L.findIndex(function(l){return l.indexOf('-->')>0});if(k<0)return;
  var tm=L[k].split('-->');var x=clean(L.slice(k+1).join('\n'));if(x)out.push({s:parseTime(tm[0]),e:parseTime(tm[1].trim().split(/\s/)[0]),x:x})});
  return out.sort(function(a,b){return a.s-b.s})};

// o: {video, box: element to draw in, btn: toggle button, cues(): parsed file cues or null,
//     needFile(): called when turned on and there is nothing to translate, onToggle(on)}
window.appSubs=function(o){
  var v=o.video,box=o.box,on=lsGet('sub.on',false),last='';
  if(!document.getElementById('subcss')){var st=document.createElement('style');st.id='subcss';
    st.textContent='.subx{position:absolute;inset-inline:0;bottom:12%;z-index:4;display:flex;flex-direction:column;align-items:center;gap:3px;pointer-events:none;padding:0 12px;text-align:center}'
    +'.subx b{background:#000c;color:#fff;font-size:18px;font-weight:700;padding:3px 10px;border-radius:7px;line-height:1.35;white-space:pre-line;max-width:100%}'
    +'.subx span{background:#0009;color:#ffffffb0;font-size:12px;padding:1px 8px;border-radius:5px;line-height:1.3;white-space:pre-line}'
    +'.subx.wait b{opacity:.75}.subx:empty,.subx b:empty,.subx span:empty{display:none}'
    +':fullscreen .subx b{font-size:28px}:fullscreen .subx span{font-size:17px}';
    document.head.appendChild(st)}
  var ov=document.createElement('div');ov.className='subx';ov.hidden=true;ov.setAttribute('translate','no');ov.setAttribute('aria-live','polite');
  ov.innerHTML='<b></b><span></span>';box.appendChild(ov);var B=ov.firstChild,S=ov.lastChild;
  function track(){var T=v.textTracks;if(!T)return null;for(var i=0;i<T.length;i++)if(T[i].kind==='subtitles'||T[i].kind==='captions')return T[i];return null}
  function fileCues(){return o.cues&&o.cues()||null}
  function current(){var t=v.currentTime,fc=fileCues();
    if(fc){var r=[];for(var i=0;i<fc.length&&fc[i].s<=t+.05;i++)if(fc[i].e>t)r.push(fc[i].x);return r.join('\n')}
    var tr=track();if(!tr||!tr.activeCues)return '';var a=[];for(var k=0;k<tr.activeCues.length;k++)a.push(clean(tr.activeCues[k].text));return a.join('\n')}
  function upcoming(){var t=v.currentTime,fc=fileCues(),r=[];
    if(fc){fc.forEach(function(c){if(c.e>t&&c.s<t+90)r.push(c.x)});return r}
    var tr=track();if(tr&&tr.cues)for(var k=0;k<tr.cues.length;k++){var c=tr.cues[k];if(c.endTime>t&&c.startTime<t+60)r.push(c.text)}return r}
  function render(){if(!on){ov.hidden=true;return}
    var x=current();ov.hidden=!x;if(!x){B.textContent='';S.textContent='';last='';return}
    var lines=x.split('\n').map(clean).filter(Boolean),tr=lines.map(function(l){return cache[l]});
    var miss=tr.some(function(y){return y==null});
    if(miss&&x!==last){last=x;translate(lines,function(){if(on)setTimeout(render,0)})}last=x;
    var t=tr.map(function(y,i){return y==null?'':y}).join('\n').trim();
    B.textContent=miss&&!t?lines.join('\n'):t;S.textContent=miss&&!t?'':(t===lines.join('\n')?'':lines.join('\n'));
    ov.classList.toggle('wait',miss&&!t)}
  var pre=0;function prefetch(){if(!on)return;var now=Date.now();if(now-pre<4000)return;pre=now;translate(upcoming())}
  function hookTracks(){var T=v.textTracks;if(!T)return;for(var i=0;i<T.length;i++){var tr=T[i];
      if(tr.kind!=='subtitles'&&tr.kind!=='captions')continue;
      if(on&&tr.mode!=='hidden')tr.mode='hidden';
      if(!tr.__sb){tr.__sb=1;tr.addEventListener('cuechange',function(){render();prefetch()})}}}
  if(v.textTracks){v.textTracks.addEventListener('addtrack',function(){hookTracks();sync()});v.textTracks.addEventListener('change',hookTracks)}
  v.addEventListener('timeupdate',function(){if(on&&fileCues()){render();prefetch()}});
  v.addEventListener('seeked',function(){pre=0;render();prefetch()});
  function has(){return !!(fileCues()&&fileCues().length)||!!track()}
  function sync(){if(o.btn){o.btn.classList.toggle('on',on);o.btn.setAttribute('aria-pressed',on)}render()}
  function set(x){on=x;lsSet('sub.on',on);hookTracks();
    if(!on){var T=v.textTracks;if(T)for(var i=0;i<T.length;i++)if(T[i].mode==='hidden')T[i].mode='disabled'}
    pre=0;sync();prefetch();o.onToggle&&o.onToggle(on)}
  if(o.btn)o.btn.addEventListener('click',function(e){e.stopPropagation();
    if(!on&&!has()&&!(o.canDo&&o.canDo())){o.needFile&&o.needFile();return}
    set(!on)});
  hookTracks();sync();
  var noteT=0;function note(t){clearTimeout(noteT);ov.hidden=false;ov.classList.remove('wait');B.textContent=t;S.textContent='';noteT=setTimeout(function(){noteT=0;render()},7000)}
  var r0=render;render=function(){if(noteT)return;r0()};
  return {note:note,get on(){return on},set:set,has:has,refresh:function(){hookTracks();pre=0;sync();prefetch()},translate:translate,lang:TL};
};
})();
