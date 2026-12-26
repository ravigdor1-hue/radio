// The private statistics page. Everything from the server is written with textContent.
export const PAGE = `<!doctype html><html lang="he" dir="rtl"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>משתמשי מרכז המדיה</title>
<style>
:root{color-scheme:dark}*{box-sizing:border-box}
body{margin:0 auto;max-width:640px;padding:20px 16px 48px;background:#120406;color:#f7ecec;font:17px/1.5 system-ui,sans-serif}
h1{font-size:24px;margin:0 0 16px}h2{font-size:18px;margin:28px 0 8px}
input,button{font:inherit;min-height:48px;border-radius:12px;border:1px solid #57262c;padding:0 14px}
input{width:100%;background:#22090d;color:inherit;margin:8px 0}button{background:#e5232e;color:#fff;border:0;font-weight:700;cursor:pointer}
a{color:#ff8a90;display:inline-block;padding:10px 0;font-weight:700}button.quiet{background:#2c0f14;font-weight:400}
.top{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}.top div{background:#22090d;border-radius:14px;padding:12px;font-size:14px;color:#d3b7b9}
.top b{display:block;font-size:30px;line-height:1.2;color:#fff}
table{width:100%;border-collapse:collapse}td,th{padding:8px 4px;border-bottom:1px solid #34151a;text-align:right;font-weight:400}th{color:#d3b7b9;font-size:14px}
td:not(:first-child),th:not(:first-child){text-align:left;font-variant-numeric:tabular-nums}
#msg{min-height:1.5em;overflow-wrap:anywhere}[hidden]{display:none!important}
</style></head><body><h1>משתמשי מרכז המדיה</h1>
<form id="login"><label>סיסמה<input id="pw" type="password" autocomplete="current-password" required></label><button>כניסה</button></form>
<main id="main" hidden><div class="top"><div><b id="total"></b>סך הכול</div><div><b id="fresh"></b>חדשים היום</div><div><b id="active"></b>פעילים היום</div></div>
<h2>התראות טלגרם</h2><p id="send"></p><div id="link" hidden><p>1. פותחים את הבוט ולוחצים START.</p><a id="bot" target="_blank" rel="noopener">פתיחת הבוט בטלגרם</a><p>2. חוזרים לכאן ולוחצים:</p><button id="done" type="button">לחצתי START</button></div><button id="test" type="button">שליחת הודעת בדיקה</button>
<h2>מכשירים</h2><table id="platforms"></table><h2>מדינות</h2><table id="countries"></table>
<h2>30 הימים האחרונים</h2><table id="days"></table><p><button id="out" class="quiet" type="button">יציאה</button></p></main><p id="msg" role="status"></p>
<script>
const $=id=>document.getElementById(id);let key=localStorage.getItem('stats.key')||'';
const call=(p,o={})=>fetch(p,{...o,headers:{authorization:'Bearer '+key}});
function table(id,rows,head){const t=$(id);t.replaceChildren();for(const [i,r] of (head?[head,...rows]:rows).entries()){const tr=t.insertRow();
 for(const c of r){const e=document.createElement(head&&!i?'th':'td');e.textContent=c;tr.append(e)}}if(!rows.length)t.insertRow().insertCell().textContent='עוד אין נתונים'}
async function load(){let r;try{r=await call('/api/stats')}catch{$('msg').textContent='אין חיבור. נסה שוב.';return}
 if(r.status===401){localStorage.removeItem('stats.key');key='';$('main').hidden=true;$('login').hidden=false;$('msg').textContent='הסיסמה לא נכונה.';return}
 if(!r.ok){$('msg').textContent='שגיאה בטעינת הנתונים.';return}
 const d=await r.json();localStorage.setItem('stats.key',key);$('login').hidden=true;$('main').hidden=false;$('msg').textContent='';
 $('total').textContent=d.total;$('fresh').textContent=d.today.fresh;$('active').textContent=d.today.active;
 const s=d.lastSend;$('send').textContent=!s?'עוד לא נשלחה הודעה.':(s.state==='ok'?'ההודעה האחרונה נשלחה בתאריך ':'השליחה האחרונה נכשלה ('+s.state+') בתאריך ')+new Date(s.at).toLocaleString('he-IL');
 $('test').hidden=!d.connected;$('link').hidden=d.connected;if(!d.connected)link();
 table('platforms',d.platforms.map(x=>[x.name,x.n]));table('countries',d.countries.map(x=>[x.name,x.n]));
 table('days',d.days.map(x=>[x.day.split('-').reverse().join('.'),x.fresh,x.active]),['יום','חדשים','פעילים'])}
$('login').onsubmit=e=>{e.preventDefault();key=btoa(unescape(encodeURIComponent($('pw').value)));$('pw').value='';load()};
async function link(tried){let d;try{d=await(await call('/api/connect',{method:'POST'})).json()}catch{d={error:'אין חיבור'}}
 if(d.connected)return load();if(d.link)$('bot').href=d.link;$('msg').textContent=d.error||(tried?'עוד לא התקבלה לחיצה על START. נסה שוב.':'')}
$('done').onclick=()=>link(true);
$('test').onclick=async()=>{$('test').disabled=true;try{await call('/api/test',{method:'POST'});await load()}finally{$('test').disabled=false}};
$('out').onclick=()=>{localStorage.removeItem('stats.key');location.reload()};
if(key)load();
</script></body></html>`;
