// דוח "ניתוח רכיבים" לעסק: מקבל רשימת מוצרים ומפיק את מה שנמסר ללקוח.
// אותו מנוע של האתר (js/widgets.js), בלי ציון: דרגת עיבוד, תוספים והסבר לכל רכיב.
// שימוש: node --no-warnings tools/label-report.mjs <קלט.json> <תיקיית פלט>
//   קלט: { "client": "שם העסק", "date": "23.12.2026", "sample": true, "source": "מאיפה הרשימות", "intro": "פתיח להערות",
//          "products": [{ "n": "שם", "i": "רכיבים", "url": "קישור", "check": ["הערה לבדיקה"] }] }
//   פלט: report.html (להדפסה או ל-PDF), products.csv (לאקסל), snippets.html (קטעים להדבקה בדפי המוצר)
// קבצים של לקוחות לא נשמרים במאגר הזה: הוא ציבורי.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

globalThis.window = globalThis;
globalThis.localStorage = { getItem() { return null; }, setItem() {}, removeItem() {} };
globalThis.document = { documentElement: { lang: 'he', dataset: {} }, addEventListener() {}, querySelector() { return null; }, querySelectorAll() { return []; } };

const root = fileURLToPath(new URL('..', import.meta.url));
const [, , input, outDir] = process.argv;
if (!input || !outDir) { console.error('usage: node tools/label-report.mjs <input.json> <out-dir>'); process.exit(2); }
if (path.resolve(outDir).startsWith(path.resolve(root) + path.sep)) { console.error('the repository is public: choose an output folder outside it'); process.exit(2); }

const V = (fs.readFileSync(path.join(root, 'sw.js'), 'utf8').match(/VERSION = '(\d+)'/) || [])[1];
const load = f => import(pathToFileURL(path.join(root, f)).href + `?v=${V}`);
const W = await load('js/widgets.js');
const { escapeHtml: esc } = await load('js/utils.js');
const job = JSON.parse(fs.readFileSync(input, 'utf8'));

const NOVA_TEXT = {
  1: 'מזון לא מעובד או מעובד מעט', 2: 'רכיב בישול', 3: 'מזון מעובד',
  4: 'אולטרה-מעובד: יש ברשימה לפחות רכיב אחד שמשמש בעיקר בתעשייה',
};
// "תבלינים: תמצית שמרים" היא כותרת שעל התווית ולא חלק משם הרכיב
const nm = n => n.replace(/^תבלינים:\s*/, '');
const rows = job.products.map(p => {
  const r = W.analyzeLabel(p.i, p.n);
  if (!r) throw new Error(`no ingredients found: ${p.n}`);
  const unknown = r.items.filter(i => i.how === 'unknown').map(i => i.name);
  const markers = (r.nova.markers || []).map(m => (typeof m === 'string' ? m : m.name)).map(m => m && nm(m)).filter(Boolean);
  return { p, r, unknown, markers };
});

const line = i => i.how === 'unknown'
  ? `<li><strong>${esc(nm(i.name))}</strong> <span class="q">לא זוהה. כדאי לבדוק את השם המלא על התווית</span></li>`
  : `<li><strong>${esc(nm(i.name))}</strong>${i.type ? ` <span class="t">${esc(i.type)}</span>` : ''}${i.reason ? `<br>${esc(i.reason)}` : ''}</li>`;
const markerText = m => (m.length ? `הסיווג נקבע בגלל: ${m.join(', ')}.` : 'לא נמצאו ברשימה רכיבים שמשמשים בעיקר בתעשייה.');

const css = `@page{size:A4;margin:16mm}*{box-sizing:border-box}body{margin:0;background:#fff;color:#2b1d14;font:15px/1.6 system-ui,-apple-system,"Segoe UI",Arial,sans-serif}
main{max-width:760px;margin:0 auto;padding:28px 20px}h1{font-size:1.7rem;line-height:1.25;margin:0 0 6px}h2{font-size:1.2rem;margin:0 0 4px}.muted,.t,.q{color:#6e5b4c}.t,.q{font-size:.85rem}
.brand{font-weight:800;font-size:1.2rem;margin-bottom:20px}.brand span{color:#cf3d25}section{border-top:1px solid #e6d5bd;padding:20px 0}h2,.nova,.ing{break-after:avoid}li,.check{break-inside:avoid}
.nova{font-weight:700;margin:0 0 8px}.ing{background:#fcefdc;padding:10px 14px;border-radius:8px}ul{padding-inline-start:20px;margin:10px 0}li{margin-bottom:7px}
.check{border-inline-start:4px solid #cf3d25;padding:4px 14px;margin:12px 0}.check p{margin:4px 0}a{color:#a52c17}@media print{main{padding:0}}`;
const checks = rows.filter(x => (x.p.check || []).length);
const html = `<!DOCTYPE html><html lang="he" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>ניתוח רכיבים: ${esc(job.client)}</title><style>${css}</style></head><body><main>
<div class="brand">Tavit<span>ly</span></div>
<h1>ניתוח רכיבים ל${esc(job.client)}</h1>
<p class="muted">${job.sample ? 'דוגמה בחינם · ' : ''}${rows.length} מוצרים · ${esc(job.date)}</p>
${checks.length ? `<section><h2>כדאי לבדוק בדפי המוצר</h2><p>${esc(job.intro || 'מצאנו פערים בין חלקים שונים של הדף. ייתכן שיש להם הסבר, והתווית שעל האריזה היא הקובעת.')}</p>${checks.map(x => `<div class="check"><p><strong>${x.p.url ? `<a href="${esc(x.p.url)}">${esc(x.p.n)}</a>` : esc(x.p.n)}</strong></p>${x.p.check.map(c => `<p>${esc(c)}</p>`).join('')}</div>`).join('')}</section>` : ''}
${rows.map(({ p, r, markers }) => `<section><h2>${esc(p.n)}</h2>
<p class="nova">דרגת עיבוד (NOVA) ${r.nova.group} מתוך 4: ${NOVA_TEXT[r.nova.group]}</p>
<p>${esc(markerText(markers))}</p>
<p class="ing">${esc(p.i)}</p>
<ul>${r.items.map(line).join('')}</ul></section>`).join('\n')}
<section class="muted"><p>${esc(job.source || 'הניתוח מבוסס על רשימת הרכיבים שמופיעה בדפי המוצר')}, לפי שיטת NOVA ומילון הרכיבים של Tavitly. NOVA מתארת עיבוד, לא בטיחות. זה מידע כללי, לא ייעוץ תזונתי ולא בדיקת אלרגנים או עמידה בחוק.</p><p>Tavitly · tavitly.co.il · info@tavitly.co.il</p></section>
</main></body></html>`;

const cell = s => { const t = String(s ?? ''); return `"${(/^[=+\-@\t\r]/.test(t) ? "'" + t : t).replace(/"/g, '""')}"`; };
const csv = '\ufeff' + [['מוצר', 'קישור', 'דרגת NOVA', 'סמני עיבוד', 'מספר רכיבים', 'לא זוהו', 'לבדיקה']]
  .concat(rows.map(({ p, r, markers, unknown }) => [p.n, p.url || '', r.nova.group, markers.join(', '), r.items.length, unknown.join(', '), (p.check || []).join(' ')]))
  .map(r => r.map(cell).join(',')).join('\r\n');
const snippets = rows.map(({ p, r, markers }) => `<!-- ${esc(p.n).replace(/--/g, '')} -->
<details dir="rtl"><summary>מה יש ברכיבים?</summary>
<p>דרגת עיבוד (NOVA): ${r.nova.group} מתוך 4. ${esc(markerText(markers))}</p>
<ul>
${r.items.filter(i => i.how !== 'unknown' && i.reason).map(i => `  <li><strong>${esc(nm(i.name))}</strong>: ${esc(i.reason)}</li>`).join('\n')}
</ul>
<p><small>הסבר: Tavitly. מידע כללי, לא ייעוץ תזונתי. התווית שעל האריזה היא הקובעת.</small></p>
</details>`).join('\n\n');

fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'report.html'), html);
fs.writeFileSync(path.join(outDir, 'products.csv'), csv);
fs.writeFileSync(path.join(outDir, 'snippets.html'), snippets);
for (const x of rows) console.log(`NOVA ${x.r.nova.group} | ${x.p.n} | markers: ${x.markers.join(', ') || '-'} | unknown: ${x.unknown.join(', ') || '-'}`);
