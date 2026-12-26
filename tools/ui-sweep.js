// בדיקת מסכים אוטומטית לפני כל גרסה (רק בשרת מקומי, לא נטען באתר).
// טוענים בדפדפן כ-<script src="/tools/ui-sweep.js"> ומריצים: await __sweep()
// עוברת על כל המסכים ומחפשת: גלישה לרוחב, תמונות שבורות, "undefined" בטקסט, כפתורים מוסתרים וטקסט חתוך,
// ולבסוף פותחת את רשימת החיפוש ובודקת ששום דבר בדף לא מופיע מעליה.
window.__sweep=async()=>{const R=['#/','#/categories','#/compare','#/nova','#/ingredients','#/about','#/products','#/tools','#/label','#/quiz','#/basket','#/watch','#/insights','#/scan','#/account','#/prefs','#/team','#/business','#/list','#/testers','#/legal','#/calculators','#/vs','#/cmp','#/category/snacks','#/category/bread','#/category/dairy','#/barcode/8000500172810','#/barcode/7290008961851','#/barcode/7290019603207','#/barcode/123','#/ingredient/e435','#/xyz'];
const out=[];const S=ms=>new Promise(r=>setTimeout(r,ms));
for(const h of R){location.hash=h;await S(650);const p=[];
if(document.documentElement.scrollWidth>innerWidth+1)p.push('overflow '+document.documentElement.scrollWidth);
const m=document.querySelector('#app')||document.body;const t=m.innerText;
const u=t.match(/.{0,25}(undefined|NaN|\[object|null).{0,25}/);if(u)p.push('text:'+u[0]);
if((m.querySelector('main')||m).innerText.trim().length<60)p.push('empty');
document.querySelectorAll('.animate-item').forEach(e=>e.classList.add('visible'));
for(const i of document.images)if(i.complete&&!i.naturalWidth&&i.offsetParent)p.push('img '+i.src.slice(-50));
const H=document.body.scrollHeight;let c=0,seen=new Set();
for(let y=0;y<Math.min(H,6500)&&c<14;y+=Math.round(innerHeight*.7)){scrollTo(0,y);await S(12);
for(const e of document.querySelectorAll('main a,main button,main input,main select,main h1,main h2,main h3')){const r=e.getBoundingClientRect();if(r.width<4||r.height<4||r.top<90||r.bottom>innerHeight-110||seen.has(e))continue;seen.add(e);const cs=getComputedStyle(e);if(cs.visibility=='hidden'||cs.pointerEvents=='none'||+cs.opacity<.1)continue;
const z=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);if(z&&z!==e&&!e.contains(z)&&!z.contains(e)&&!z.closest('label')){p.push('covered:'+(e.innerText||e.id||e.className).slice(0,25)+' <= '+(z.className||z.tagName).toString().slice(0,30));c++}
if(cs.overflow=='hidden'&&cs.textOverflow!='ellipsis'&&!cs.webkitLineClamp.match(/\d/)&&e.scrollHeight>e.clientHeight+6&&e.clientHeight){p.push('clipped:'+e.innerText.slice(0,25));c++}}}
if(p.length)out.push([h,[...new Set(p)].slice(0,8)])}scrollTo(0,0);
location.hash='#/';await S(900);const q=document.querySelector('#global-search');q.focus();q.value='חלב';q.dispatchEvent(new Event('input',{bubbles:true}));await S(2500);
const b=document.querySelector('.search-results.visible');if(!b)out.push(['search',['list did not open']]);else{const r=b.getBoundingClientRect(),o=new Set();
for(let y=Math.max(r.top,70)+6;y<Math.min(r.bottom,innerHeight-90)-6;y+=10)for(let x=r.left+6;x<r.right-6;x+=20){const e=document.elementFromPoint(x,y);if(e&&!b.contains(e))o.add('over list: '+(e.className||e.tagName))}
if(o.size)out.push(['search',[...o]])}
return {w:innerWidth,n:R.length,out}};
