// Shared color themes for the radio and TV pages. Loaded in <head> so the colors apply before first paint.
(function(){
var THEMES=[
 {id:'',name:'מקורי',sw:['#0d2530','#ff5a4e','#f3ecdf']},
 {id:'red-black',name:'אדום ושחור',scheme:'dark',sw:['#0a0a0a','#e10600','#f5f5f5'],
  v:{bg:'#0a0a0a',panel:'#181818',ink:'#f5f5f5',mute:'#a1a1a1',line:'#2f2f2f',acc:'#e10600','on-acc':'#fff',acc2:'#ff3b30',glow:'#ff3b30',dial:'#000',btn:'#222','btn-h':'#2e2e2e'}},
 {id:'yellow-blue',name:'צהוב וכחול',scheme:'dark',sw:['#0b2a5b','#ffd60a','#fffbea'],
  v:{bg:'#0b2a5b',panel:'#12387a',ink:'#fffbea',mute:'#b8c7e6',line:'#2552a0',acc:'#ffd60a','on-acc':'#0b2a5b',acc2:'#ffd60a',glow:'#ffd60a',dial:'#071d42',btn:'#18438f','btn-h':'#1f4fa3'}},
 {id:'blue-red-white',name:'כחול, אדום ולבן',scheme:'light',sw:['#ffffff','#d62828','#0b2a5b'],
  v:{bg:'#ffffff',panel:'#f1f5fc',ink:'#0b2a5b',mute:'#50618a',line:'#cfd9ec',acc:'#d62828','on-acc':'#fff',acc2:'#1d4ed8',glow:'#1d4ed8',dial:'#0b2a5b',btn:'#e6edf9','btn-h':'#d9e3f5'}}
];
var KEY='app.theme',root=document.documentElement;
function get(){try{return localStorage.getItem(KEY)||''}catch(e){return ''}}
var css='';
THEMES.forEach(function(t){if(!t.v)return;var s='html[data-app-theme="'+t.id+'"]{color-scheme:'+t.scheme+';';
 for(var k in t.v)s+='--'+k+':'+t.v[k]+';';css+=s+'}\n'});
css+='html[data-app-theme] .sw b,html[data-app-theme] .play,html[data-app-theme] .btn.on,html[data-app-theme] .inst button:first-of-type{color:var(--on-acc)}\n'+
 '.sw{position:relative}.thm{border:0;background:transparent;min-height:40px;padding:0 12px;border-radius:20px;color:inherit;font:inherit;cursor:pointer;display:inline-flex;align-items:center;gap:6px}'+
 '.thm i{width:14px;height:14px;border-radius:50%;background:conic-gradient(var(--acc) 0 33%,var(--ink) 0 66%,var(--line) 0)}'+
 '.thp{position:absolute;top:calc(100% + 8px);inset-inline-start:0;z-index:20;background:var(--panel);color:var(--ink);border:1px solid var(--line);border-radius:16px;padding:8px;display:grid;gap:4px;min-width:250px;box-shadow:0 10px 30px rgba(0,0,0,.35)}'+
 '.thp button{display:flex;align-items:center;gap:10px;min-height:44px;padding:0 12px;border:0;border-radius:12px;background:transparent;color:inherit;font:inherit;text-align:start;cursor:pointer}'+
 '.thp button[aria-checked=true]{outline:2px solid var(--acc)}.thp span{display:inline-flex}.thp span b{width:18px;height:18px;border-radius:50%;border:1px solid rgba(128,128,128,.5);margin-inline-end:-5px}';
var st=document.createElement('style');st.textContent=css;document.head.appendChild(st);
function apply(id){
 if(id)root.setAttribute('data-app-theme',id);else root.removeAttribute('data-app-theme');
 var m=document.querySelector('meta[name=theme-color]'),t=THEMES.filter(function(x){return x.id===id})[0];
 if(m){if(!m.dataset.orig)m.dataset.orig=m.content;m.content=t&&t.v?t.v.bg:m.dataset.orig}
}
apply(get());
addEventListener('storage',function(e){if(e.key===KEY)apply(e.newValue||'')});
function picker(){
 var nav=document.querySelector('.sw');if(!nav)return;
 var b=document.createElement('button');b.className='thm';b.type='button';b.setAttribute('aria-expanded','false');b.innerHTML='<i></i>צבעים';
 var p=document.createElement('div');p.className='thp';p.hidden=true;p.setAttribute('role','radiogroup');p.setAttribute('aria-label','ערכת צבעים');
 function draw(){var cur=get();p.innerHTML=THEMES.map(function(t){return '<button type="button" role="radio" aria-checked="'+(t.id===cur)+'" data-id="'+t.id+'"><span>'+t.sw.map(function(c){return '<b style="background:'+c+'"></b>'}).join('')+'</span>'+t.name+'</button>'}).join('')}
 b.onclick=function(e){e.stopPropagation();draw();p.hidden=!p.hidden;b.setAttribute('aria-expanded',String(!p.hidden))};
 p.onclick=function(e){var x=e.target.closest('[data-id]');if(!x)return;var id=x.getAttribute('data-id');try{localStorage.setItem(KEY,id)}catch(err){}apply(id);draw()};
 document.addEventListener('click',function(e){if(!p.hidden&&!p.contains(e.target)){p.hidden=true;b.setAttribute('aria-expanded','false')}});
 document.addEventListener('keydown',function(e){if(e.key==='Escape'&&!p.hidden){p.hidden=true;b.focus()}});
 nav.appendChild(b);nav.appendChild(p);
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',picker);else picker();
})();
