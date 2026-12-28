// Interface language for radio, TV and player. Hebrew is the source; other languages are translated
// (ready-made files in i18n/<lang>.json first, then machine translation for anything new, saved on the phone).
// Names of channels, stations, songs and lyrics are marked translate="no" and stay as they are.
(function(){
var LANGS=[['auto','🌐 Auto'],['he','עברית'],['en','English'],['ar','العربية'],['ru','Русский'],['es','Español'],['fr','Français'],['de','Deutsch'],['it','Italiano'],['pt','Português'],
 ['tr','Türkçe'],['fa','فارسی'],['uk','Українська'],['pl','Polski'],['nl','Nederlands'],['ro','Română'],['el','Ελληνικά'],['hu','Magyar'],['cs','Čeština'],['sk','Slovenčina'],
 ['sv','Svenska'],['da','Dansk'],['no','Norsk'],['fi','Suomi'],['bg','Български'],['sr','Српски'],['hr','Hrvatski'],['lt','Lietuvių'],['lv','Latviešu'],['et','Eesti'],
 ['ka','ქართული'],['hy','Հայերեն'],['az','Azərbaycan'],['kk','Қазақ'],['uz','Oʻzbek'],['hi','हिन्दी'],['bn','বাংলা'],['ur','اردو'],['ta','தமிழ்'],['th','ไทย'],
 ['vi','Tiếng Việt'],['id','Bahasa Indonesia'],['ms','Bahasa Melayu'],['tl','Filipino'],['zh-CN','简体中文'],['zh-TW','繁體中文'],['ja','日本語'],['ko','한국어'],['sw','Kiswahili'],['am','አማርኛ'],['yi','ייִדיש']];
var RTL={he:1,ar:1,fa:1,ur:1,yi:1};
var HAS={};LANGS.forEach(function(l){HAS[l[0]]=1});
function ls(k,v){try{if(v===undefined)return localStorage.getItem(k);localStorage.setItem(k,v)}catch(e){}}
function phone(){var n=((navigator.languages&&navigator.languages[0])||navigator.language||'he').toLowerCase();
 if(/^(he|iw)/.test(n))return 'he';if(/^zh-(tw|hk|mo)|hant/.test(n))return 'zh-TW';if(/^zh/.test(n))return 'zh-CN';if(/^(nb|nn)/.test(n))return 'no';if(/^fil/.test(n))return 'tl';
 var b=n.split('-')[0];return HAS[b]?b:'en'}
// Until a language is chosen: Hebrew on a phone set to Israel time, whatever the browser's language is; elsewhere the phone's language.
function israel(){try{return /^(Asia\/(Jerusalem|Tel_Aviv)|Israel)$/.test(Intl.DateTimeFormat().resolvedOptions().timeZone)}catch(e){return false}}
var saved=ls('app.lang'),choice=saved||'auto';
var lang=!saved&&israel()?'he':choice==='auto'?phone():(HAS[choice]?choice:'he');
window.appLang=lang;window.appLangs=LANGS;window.appLangChoice=choice;window.appLangNew=!saved;window.appLangPhone=phone();
window.appSetLang=function(v){ls('app.lang',v);location.reload()};
// Localised names of countries, used by the TV and the world picker.
window.appRegionName=function(code){try{return new Intl.DisplayNames([lang==='zh-CN'?'zh-Hans':lang==='zh-TW'?'zh-Hant':lang],{type:'region'}).of(code)}catch(e){return code}};
var root=document.documentElement;
if(lang==='he')return;
root.lang=lang;root.dir=RTL[lang]?'rtl':'ltr';
var st=document.createElement('style');st.textContent='html.i18n-wait body{opacity:0!important}';document.head.appendChild(st);
root.classList.add('i18n-wait');setTimeout(function(){root.classList.remove('i18n-wait')},1800);

var HEB=/[\u0590-\u05FF]/,KEY='i18n.'+lang,cache={};
try{cache=JSON.parse(ls(KEY)||'{}')}catch(e){cache={}}
var base=(document.currentScript&&document.currentScript.src||'').replace(/i18n\.js.*$/,'');
var ready=fetch(base+'i18n/'+lang+'.json').then(function(r){return r.ok?r.json():{}}).then(function(d){for(var k in d)cache[k]=d[k]}).catch(function(){});
// Numbers are kept out of the text being translated, so "12 channels" and "13 channels" share one translation.
function key(s){var n=0,nums=[];var k=s.replace(/\s+/g,' ').trim().replace(/\d+(?:[.,:]\d+)*/g,function(m){nums.push(m);return '{'+(n++)+'}'});return {k:k,nums:nums}}
function fill(t,nums){return t.replace(/\{(\d+)\}/g,function(m,i){return nums[+i]!=null?nums[+i]:m})}
var nodes=new Set(),attrs=new Set(),want={},fails={},busy=false,timer=0;
var AT=['placeholder','aria-label','title','alt'];
function skip(el){return !el||el.closest('[translate="no"],.notranslate,script,style,textarea,code')}
function doText(n){var v=n.nodeValue;if(!v||!HEB.test(v))return;if(n.__t&&n.__t===v)return;var o=n.__o!=null&&n.__t===v?n.__o:v;n.__o=o;
 var p=key(o);if(p.k in cache){n.__t=v.replace(/\S[\s\S]*\S|\S/,fill(cache[p.k],p.nums));n.nodeValue=n.__t}else{want[p.k]=1;nodes.add(n)}}
function doAttr(el,a){var v=el.getAttribute(a);if(!v||!HEB.test(v))return;var m=el.__ta||(el.__ta={});if(m[a]&&m[a].t===v)return;var p=key(v);
 if(p.k in cache){var t=fill(cache[p.k],p.nums);m[a]={o:v,t:t};el.setAttribute(a,t)}else{want[p.k]=1;attrs.add([el,a])}}
function walk(r){if(!r)return;if(r.nodeType===3){if(!skip(r.parentElement))doText(r);return}if(r.nodeType!==1||skip(r))return;
 AT.forEach(function(a){if(r.hasAttribute(a))doAttr(r,a)});
 var w=document.createTreeWalker(r,NodeFilter.SHOW_TEXT|NodeFilter.SHOW_ELEMENT,{acceptNode:function(n){if(n.nodeType===1)return skip(n)?NodeFilter.FILTER_REJECT:NodeFilter.FILTER_SKIP;return HEB.test(n.nodeValue)?NodeFilter.FILTER_ACCEPT:NodeFilter.FILTER_SKIP}});
 var n;while((n=w.nextNode()))doText(n);
 r.querySelectorAll&&r.querySelectorAll('[placeholder],[aria-label],[title],[alt]').forEach(function(el){if(!skip(el))AT.forEach(function(a){if(el.hasAttribute(a))doAttr(el,a)})})}
function title(){if(HEB.test(document.title)){var p=key(document.title);if(p.k in cache)document.title=fill(cache[p.k],p.nums);else want[p.k]=1}}
function apply(){var a=Array.from(nodes),b=Array.from(attrs);nodes.clear();attrs.clear();a.forEach(function(n){if(n.isConnected)doText(n)});b.forEach(function(x){if(x[0].isConnected)doAttr(x[0],x[1])});title()}
function save(){try{ls(KEY,JSON.stringify(cache))}catch(e){}}
function translate(list){ // one request per batch: lines in, lines out
 var q=list.join('\n');
 return fetch('https://translate.googleapis.com/translate_a/single?client=gtx&sl=iw&tl='+encodeURIComponent(lang)+'&dt=t&q='+encodeURIComponent(q))
  .then(function(r){if(!r.ok)throw new Error(r.status);return r.json()}).then(function(j){var out=(j[0]||[]).map(function(s){return s[0]||''}).join('').split('\n');
   if(out.length!==list.length){if(list.length===1)out=[out.join(' ')];else return Promise.all(list.map(function(s){return translate([s])}))}
   list.forEach(function(s,i){var t=(out[i]||'').trim();if(t)cache[s]=t})})}
function flush(){if(busy)return;var ks=Object.keys(want).filter(function(k){return !(k in cache)&&!(fails[k]>Date.now()-60000)});want={};apply();
 if(!ks.length){root.classList.remove('i18n-wait');return}
 busy=true;var batches=[],cur=[],len=0;ks.forEach(function(k){if(len+k.length>700&&cur.length){batches.push(cur);cur=[];len=0}cur.push(k);len+=k.length+1});if(cur.length)batches.push(cur);
 Promise.all(batches.map(function(b){return translate(b).catch(function(){b.forEach(function(k){if(!(k in cache))fails[k]=Date.now()})})}))
  .then(function(){save();busy=false;apply();root.classList.remove('i18n-wait');if(Object.keys(want).length)sched()})}
function sched(){clearTimeout(timer);timer=setTimeout(flush,40)}
var mo=new MutationObserver(function(ms){ms.forEach(function(m){if(m.type==='characterData'){if(!skip(m.target.parentElement))doText(m.target)}
  else if(m.type==='attributes'){if(!skip(m.target))doAttr(m.target,m.attributeName)}
  else m.addedNodes.forEach(walk)});title();sched()});
function start(){ready.then(function(){walk(document.body);title();sched();
 mo.observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:AT});
 new MutationObserver(function(){title()}).observe(document.querySelector('title')||document.head,{childList:true,subtree:true,characterData:true})})}
if(document.body)start();else document.addEventListener('DOMContentLoaded',start);
// For building the ready-made files: window.appI18nDump() returns everything translated so far.
window.appI18nDump=function(){return cache};
})();
