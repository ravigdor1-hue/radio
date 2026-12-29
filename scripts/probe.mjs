import {readFileSync} from 'node:fs';
const K={'X-Goog-Api-Key':process.env.YT_KEY},g=async(p,q)=>{const r=await fetch(`https://www.googleapis.com/youtube/v3/${p}?`+new URLSearchParams(q),{headers:K});return [r.status,await r.json()]};
const d=JSON.parse(readFileSync('movies.json')).items,L=d.flatMap(x=>x.yt?[[x.c,x.n,x.yt]]:(x.eps||[]).map(e=>[x.c+'/'+x.n,e.n,e.yt]));
const info=new Map();for(let i=0;i<L.length;i+=50){const [s,j]=await g('videos',{part:'contentDetails,snippet',id:L.slice(i,i+50).map(x=>x[2]).join(',')});for(const v of j.items||[])info.set(v.id,v)}
const t={};for(const [c,n,y] of L){const v=info.get(y),k=`${c} | caption=${v?.contentDetails.caption} | audio=${v?.snippet.defaultAudioLanguage||'-'}`;t[k]=(t[k]||0)+1}
console.log(Object.entries(t).sort().map(x=>x.join(' : ')).join('\n'));
const by={};for(const x of L){const v=info.get(x[2]);const k=x[0]+v?.contentDetails.caption;(by[k]=by[k]||[]).push(x)}
let n=0;for(const k in by)for(const x of by[k].slice(0,/FilmRise M|Retro|Shem|Pop/.test(k)?2:1)){if(n++>40)break;const [s,j]=await g('captions',{part:'snippet',videoId:x[2]});console.log('CAP',s,k,x[1],s===200?j.items.map(i=>i.snippet.language+'/'+i.snippet.trackKind).join(' '):JSON.stringify(j.error?.message).slice(0,150));if(s!==200)break}
