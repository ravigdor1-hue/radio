// one-off: which official channels have full films or series that may be watched in Israel
const K={'X-Goog-Api-Key':process.env.YT_KEY};let u=0;const g=async(p,q)=>{u++;const r=await fetch(`https://www.googleapis.com/youtube/v3/${p}?`+new URLSearchParams(q),{headers:K});const j=await r.json();if(!r.ok){if(/quota/i.test(JSON.stringify(j))){console.log('QUOTA',u);process.exit(0)}return {items:[]}}return j};
const mins=d=>{const m=(d||'').match(/P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?/)||[];return (+m[1]||0)*1440+(+m[2]||0)*60+(+m[3]||0)};
const H=process.argv[2].split(',');
for(const h of H){const c=(await g('channels',{part:'snippet,contentDetails,statistics',forHandle:h})).items?.[0];if(!c){console.log('--',h);continue}
 const ids=[];let pg='';for(let i=0;i<4;i++){const j=await g('playlistItems',{part:'contentDetails',maxResults:50,playlistId:c.contentDetails.relatedPlaylists.uploads,...(pg&&{pageToken:pg})});ids.push(...(j.items||[]).map(x=>x.contentDetails.videoId));pg=j.nextPageToken;if(!pg)break}
 const V=[];for(let i=0;i<ids.length;i+=50)V.push(...((await g('videos',{part:'snippet,contentDetails,status,statistics',id:ids.slice(i,i+50).join()})).items||[]));
 const long=V.filter(v=>mins(v.contentDetails.duration)>=65),ok=v=>{const r=v.contentDetails.regionRestriction;return v.status.embeddable&&!(r?.blocked?.includes('IL')||r?.allowed&&!r.allowed.includes('IL'))&&!v.contentDetails.contentRating?.ytRating},L=long.filter(ok).sort((a,b)=>b.statistics.viewCount-a.statistics.viewCount),ep=V.filter(v=>{const m=mins(v.contentDetails.duration);return m>=15&&m<65&&ok(v)});
 console.log(`## ${h} | ${c.id} | ${c.snippet.title} | subs ${c.statistics.subscriberCount} | videos ${c.statistics.videoCount} | seen ${V.length} long ${long.length} ok-IL ${L.length} episodes-ok ${ep.length} | he ${V.filter(v=>/^(iw|he)/.test(v.snippet.defaultAudioLanguage||'')).length}`);
 for(const v of L.slice(0,7))console.log('   ',v.statistics.viewCount,mins(v.contentDetails.duration),v.contentDetails.caption==='true'?'CC':'',v.snippet.title.slice(0,110));
 const PL=[];for(let i=0,pg="";i<4;i++){const j=await g("playlists",{part:"snippet,contentDetails",maxResults:50,channelId:c.id,...(pg&&{pageToken:pg})});PL.push(...(j.items||[]));pg=j.nextPageToken;if(!pg)break}
 for(const p of PL.filter(p=>p.contentDetails.itemCount>=5&&/season|series|full ep|episodes|עונה|פרקים|full movie|classic/i.test(p.snippet.title)).slice(0,40))console.log("    PL",p.id,p.contentDetails.itemCount,p.snippet.title.slice(0,80));
 if(!L.length)for(const v of ep.slice(0,3))console.log('    ep',v.statistics.viewCount,mins(v.contentDetails.duration),v.snippet.title.slice(0,100))}
console.log('units',u);
