// ============================================================
// Tavitly: ניתוח כל המאגר וחלופות פשוטות יותר
// מריץ את אותו ניתוח של האתר (widgets.js) על כל מוצר עם רשימת רכיבים, ומוצא לכל מוצר
// חלופות מאותו סוג שמעובדות פחות: קבוצת NOVA נמוכה יותר, או אותה קבוצה עם ציון עיבוד
// נמוך בלפחות 2. "אותו סוג": אותה קטגוריה בחנות, או אותה מילה ראשונה בשם ("טחינה", "עוגיות").
//
// פלט:
//   data/analysis/a-XX.json   ברקוד → [[ברקוד, שם, יצרן, NOVA, ציון], ...] (לפי שתי הספרות האחרונות)
//   data/analysis/summary.json  חלוקת NOVA של כל המאגר, למספרים בעמוד הבית
//
// usage: node build_analysis.mjs <repo-dir>
// ============================================================
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

// הקוד של האתר נכתב לדפדפן: מספיק לו מעט "דפדפן" כדי להיטען
globalThis.window = globalThis;
globalThis.localStorage = { getItem() { return null; }, setItem() {}, removeItem() {} };
globalThis.document = { documentElement: { lang: 'he', dataset: {} }, addEventListener() {}, querySelector() { return null; }, querySelectorAll() { return []; } };

const repo = path.resolve(process.argv[2] || '.');
// אותה גרסה (?v=) שהקבצים מייבאים זה מזה, כדי שכל מודול ייטען פעם אחת
const VERSION = (fs.readFileSync(path.join(repo, 'sw.js'), 'utf8').match(/VERSION = 'v?(\d+)'/) || [])[1] || '';
const url = f => pathToFileURL(path.join(repo, f)).href + (VERSION ? `?v=${VERSION}` : '');
const W = await import(url('js/widgets.js'));
const N = await import(url('js/nova.js'));
const D = await import(url('js/data.js'));
const { expandName } = await import(url('js/names.js'));

const MAX_ALTS = 4;
const strip = c => String(c).replace(/^0+/, '');
const ALCOHOL = /בירה|יין|קברנה|מרלו|שרדונה|סוביניון|מלבק|שיראז|למברוסקו|ריסלינג|מוסקטו|וודקה|ויסקי|וויסקי|ערק|ליקר|ברנדי|טקילה|קוניאק|אוזו|סמבוקה|ג'ין|רום |סיידר|שמפניה|פרוסקו/;
const NOT_DRINK = /חומץ|רוטב|שוקולד|עוגה|עוגת|ממרח/;
// מילים שאינן סוג המוצר (אריזה, מבצע, גודל)
const SKIP = new Set(['חמה', 'מאגדת', 'מארז', 'מיני', 'מיקס', 'ענק', 'חדש', 'חדשה', 'שלישיית', 'רביעיית', 'שישיית', 'זוג', 'אריזת', 'חבילת', 'מבצע', 'בטעם', 'עם', 'של', 'ללא', 'דל', 'דלת', 'מופחת', 'אורגני', 'אורגנית', 'טבעי', 'טבעית', 'קלאסי', 'קלאסית', 'פרימיום', 'גדול', 'קטן', 'ביתי', 'ביתית', 'גרם', 'גר', 'מל', 'ליטר', 'קג', 'יח', 'יחידות', 'יחי', 'ג', 'ל', 'מ', 'ק']);
const SYN = { 'גבינת': 'גבינה', 'גבי': 'גבינה', 'גב': 'גבינה', 'עוגת': 'עוגה', 'חטיפי': 'חטיף', 'גלידת': 'גלידה', 'עוג': 'עוגיות', 'עוגייה': 'עוגיות', 'לחמנייה': 'לחמניות', 'לחמניה': 'לחמניות', 'שמנת': 'שמנת', 'משקאות': 'משקה', 'רטבים': 'רוטב', 'ממרחים': 'ממרח', 'קרקרים': 'קרקר', 'דגני': 'דגנים', 'פתיתי': 'פתיתים' };
// מילים רחבות מדי: לוקחים גם את המילה הבאה ("רוטב סויה" ≠ "רוטב עגבניות")
const BROAD = new Set(['גבינה', 'מנה', 'שמנת', 'צילי', 'פלפל', 'נתחי', 'גרעיני', 'פרוסות', 'קרם', 'חטיף', 'מעדן', 'טבעות', 'נתח', 'משקה', 'רוטב', 'ממרח', 'תערובת', 'סלט', 'מיץ', 'שמן', 'קמח', 'תה', 'מרק', 'אבקת', 'רכז', 'תרכיז', 'סירופ', 'מחית', 'שימורי', 'קפה']);

// דרישות תזונה: מי שקונה מוצר כזה צריך חלופה כזו
const DIET = [/צמחוני|טבעוני|מן הצומח|מהצומח|טבעול/, /ללא גלוטן|נטול גלוטן|ל\.ג/, /ללא לקטוז|נטול לקטוז/];
// צורה שחייבת להיות זהה בשני הצדדים: סודה לשתייה (אפייה) ≠ סודה, קפוא ≠ חטיף, מזון לחיות ≠ מזון לאדם
const FORM = [/סודה לשתי|ללא אלומיניום/, /קפוא|מוקפא/, /תינוק|תינוקות|מטרנה|סימילאק/, /חתול|כלב|פנסי|ויסקס|פדיגרי|פריסקיז/, /מאגדת|מארז|\d\s*\*\s*\d/];
// מילים שלא מעידות על הרכיב העיקרי
const ING_STOP = new Set(['מים', 'סוכר', 'מלח', 'שמן', 'חומרי', 'טעם', 'וריח', 'צמחי', 'מזוכך', 'מוקשה', 'מוקשים', 'שולחן', 'מכיל', 'אבקת', 'תמצית', 'רכז', 'מיובש', 'מיובשת', 'טבעי', 'טבעית', 'לבן', 'בהיר', 'מלא', 'קמח', 'חיטה', 'גלוטן']);
const words = s => String(s || '').replace(/["'׳״`]/g, '').replace(/[^א-תA-Za-z ]/g, ' ').split(/\s+/).filter(w => w.length > 1);

// ——— טעינת המאגר ———
const catDir = path.join(repo, 'data/catalog');
const items = [];
for (const f of fs.readdirSync(catDir).filter(f => /^c-\d\d\.json$/.test(f))) {
  for (const e of JSON.parse(fs.readFileSync(path.join(catDir, f), 'utf8'))) {
    if (!e.i) continue;
    // z: לא נמצא במכירה. מקבל חלופות, אבל לא מוצע כחלופה ולא נספר
    const n = expandName(e.n || '');
    const r = W.analyzeLabel(e.i, n);
    if (!r) continue;
    items.push({ c: e.c, n, b: e.b || '', ph: e.ph ? 1 : 0, k: (e.k || '').split('/').pop(), g: r.nova.group, s: r.score, ing: W.splitIngredients(e.i), z: e.z ? 1 : 0 });
  }
}
// המוצרים שבאתר עם דף משלהם: גם הם מקבלים חלופות מהמאגר, וגם יכולים להיות חלופה
const seen = new Set(items.map(x => x.c));
for (const p of D.products) {
  const codes = (p.barcodes || []).map(strip).filter(Boolean);
  if (!codes.length) continue;
  const name = p.he ? p.he.name : p.name, brand = p.he ? p.he.brand : p.brand;
  const base = { n: name, b: p.generic ? '' : brand, k: '', g: N.getNova(p).group, s: N.getScore(p), cur: true, all: codes, ing: p.ingredients };
  if (codes.some(c => seen.has(c))) {
    // אותו ברקוד כבר במאגר: הניתוח של הדף הנבדק קובע
    for (const x of items) if (codes.includes(x.c)) Object.assign(x, base, { c: x.c });
  } else items.push({ ...base, c: codes[0] });
}

// ——— סוג המוצר ———
// מותג בתחילת השם: "טרולים - גביעי גלידה", "מאסטר שף רוטב בוטנים"
const firstCount = new Map(), firstMakers = new Map();
for (const x of items) {
  const w = words(x.n)[0]; if (!w) continue;
  firstCount.set(w, (firstCount.get(w) || 0) + 1);
  if (!firstMakers.has(w)) firstMakers.set(w, new Set());
  if (x.b) firstMakers.get(w).add(x.b);
}
// מילה ראשונה שמופיעה אצל יצרן אחד בלבד, ואחריה סוגי מוצרים שונים, היא כנראה שם מותג
// מילה שפותחת שמות רבים אבל כמעט אף פעם לא מופיעה באמצע שם: שם מותג ("מאסטר שף", "פילגד", "שוופס")
const midCount = new Map();
for (const x of items) words(x.n).slice(1).forEach(w => midCount.set(w, (midCount.get(w) || 0) + 1));
const onlyFirst = w => (firstCount.get(w) || 0) >= 4 && (midCount.get(w) || 0) <= (firstCount.get(w) || 0) * 0.05;
const brandWords = new Set();
for (const x of items) words(x.b).forEach(w => brandWords.add(w));
// שמות מותג שפותחים שמות של סוגי מוצרים שונים לגמרי ("שוופס טוניק" / "שוופס סודה", "צ'וקטה גריסיני" / "צ'וקטה שוקולד").
// בלי הרשימה המילה הראשונה נחשבה "סוג המוצר", והחלופה הייתה מוצר אחר של אותו מותג.
const KNOWN_BRANDS = new Set(['שוופס', 'ספרינג', 'פריגת', 'XL', 'צוקטה', 'סלים', 'דליס', 'אסם', 'מאסטר', 'שף', 'קראנץ', 'סוויטאנגו', 'פיטנס', 'אורביט', 'טמפו', 'נביעות', 'קנור', 'מילקי', 'קינדר', 'פרינגלס', 'מגנום', 'גלידל', 'טבעול', 'ליפטון', 'לינדט', 'מילקה', 'לואקר', 'ריטר', 'פריניר', 'סטארקיסט', 'האופה', 'ויליפוד', 'אוליביה', 'יכין', 'עלית', 'שטראוס', 'תנובה', 'טרה', 'יטבתה', 'מעדנות', 'זוגלובק', 'אחלה', 'ברמן', 'אנגל']);
const brandFirst = w => KNOWN_BRANDS.has(w) || ((firstCount.get(w) || 0) >= 3 && (firstMakers.get(w) || new Set()).size === 1)
  || (onlyFirst(w) && !BROAD.has(w)) || (brandWords.has(w) && (firstMakers.get(w) || new Set()).size <= 2 && !BROAD.has(w));
function typeKeys(x) {
  let name = x.n;
  const dash = name.split(/\s[-–]\s/);
  if (dash.length > 1 && words(dash[0]).length <= 3 && words(dash.slice(1).join(' ')).length) name = dash.slice(1).join(' ');
  let ws = words(name).map(w => SYN[w] || w);
  let branded = name !== x.n;
  while (ws.length > 1 && brandFirst(ws[0])) { ws = ws.slice(1); branded = true; }
  const content = ws.filter(w => !SKIP.has(w));
  const first = content[0];
  if (!first) return [];
  // אחרי שם מותג, או במילה רחבה: שתי מילים צריכות להתאים, כדי לא לקפוץ לסוג אחר ("פילדלפיה שום" ≠ "שום כתוש")
  if (branded || BROAD.has(first)) return content[1] ? [first + ' ' + content[1]] : (branded ? [] : [first]);
  return [first];
}
const byKey = new Map();
const add = (k, x) => { if (!byKey.has(k)) byKey.set(k, []); byKey.get(k).push(x); };
for (const x of items) {
  x.keys = typeKeys(x);
  x.keys.forEach(k => add('t:' + k, x));
  if (x.k) add('k:' + x.k, x);
  x.ws = new Set(words(x.n));
  x.diet = DIET.map(re => re.test(x.n));
  x.form = FORM.map(re => +re.test(x.n)).join('');
  // תחליף חלב מהצומח ("לאבנה שקדים") מקבל רק חלופה מהצומח
  x.plant = /לאבנה|גבינ|יוגורט|שמנת|חלב|מעדן|בולגרית|פטה|משקה/.test(x.n) && /שקד|סויה|קשיו|קוקוס|שיבולת|אורז|צמחי|מהצומח|טבעוני/.test(x.n);
  // מילים מ-3 הרכיבים הראשונים: הרכיב העיקרי
  x.main = new Set((x.ing || []).slice(0, 3).flatMap(i => words(i)).filter(w => !ING_STOP.has(w)));
  x.top = new Set((x.ing || []).slice(0, 5).flatMap(i => words(i)).filter(w => !ING_STOP.has(w)));
  x.norm = words(x.n).join(' ');
  x.liquid = /\d\s*(מ"ל|מ״ל|מל|ליטר|ל)(?![א-ת])|ליטר/.test(x.n) ? 1 : /\d\s*(גרם|גר|ג|ק"ג|קג)(?![א-ת])|גרם/.test(x.n) ? 0 : -1;
}
const shareMain = (a, x) => { if (!x.main.size) return true; for (const w of x.main) if (a.top.has(w)) return true; return false; };

// ——— חלופות ———
const better = (a, x) => a.g < x.g || (a.g === x.g && a.s <= x.s - 2);
const sim = (a, x) => { let n = 0; for (const w of a.ws) if (x.ws.has(w)) n++; return n; };
const out = {};
let withAlts = 0;
for (const x of items) {
  if (x.g === 1 && x.s <= 1) continue; // כבר הכי פשוט שיש
  if (ALCOHOL.test(x.n) && !NOT_DRINK.test(x.n)) continue; // אין "חלופה בריאה" למשקה אלכוהולי
  const pool = new Map();
  for (const k of x.keys) for (const a of byKey.get('t:' + k) || []) pool.set(a.c, a);
  pool.delete(x.c);
  const cands = [...pool.values()]
    .filter(a => !a.z && better(a, x) && !(ALCOHOL.test(a.n) && !NOT_DRINK.test(a.n)))
    .filter(a => !(x.k && a.k && x.k !== a.k)) // שתי קטגוריות שונות בחנות: לא אותו סוג
    .filter(a => x.diet.every((need, i) => !need || a.diet[i]))
    .filter(a => shareMain(a, x))
    .filter(a => a.form.slice(0, 4) === x.form.slice(0, 4) && (!x.plant || a.plant))
    .filter(a => a.liquid < 0 || x.liquid < 0 || a.liquid === x.liquid) // נוזל ↔ נוזל, מוצק ↔ מוצק
    .sort((a, b) => a.g - b.g || a.s - b.s || sim(b, x) - sim(a, x) || a.n.localeCompare(b.n, 'he'));
  const picked = [], brands = new Map(), names = new Set();
  for (const a of cands) {
    const bk = a.b || a.c;
    const nm = a.norm.replace(/\s*(גרם|גר|ג|מל|ליטר|קג|יח)(?![א-ת])/g, '').trim();
    if (names.has(nm)) continue;
    names.add(nm);
    if ((brands.get(bk) || 0) >= 2) continue;
    brands.set(bk, (brands.get(bk) || 0) + 1);
    picked.push(a.ph ? [a.c, a.n, a.b, a.g, a.s, 1] : [a.c, a.n, a.b, a.g, a.s]);
    if (picked.length >= MAX_ALTS) break;
  }
  if (!picked.length) continue;
  withAlts++;
  for (const c of x.all || [x.c]) {
    const shard = c.slice(-2).padStart(2, '0');
    (out[shard] ||= {})[c] = picked;
  }
}

// ——— כתיבה ———
const outDir = path.join(repo, 'data/analysis');
fs.mkdirSync(outDir, { recursive: true });
for (const f of fs.readdirSync(outDir)) if (/^a-\d\d\.json$/.test(f)) fs.rmSync(path.join(outDir, f));
for (const [shard, data] of Object.entries(out)) fs.writeFileSync(path.join(outDir, `a-${shard}.json`), JSON.stringify(data));
const nova = { 1: 0, 2: 0, 3: 0, 4: 0 };
const sold = items.filter(x => !x.z);
for (const x of sold) nova[x.g]++;
// כמה מוצרים בכל המאגר מכילים חומרי טעם וריח ומונוסודיום גלוטמט (ל"הידעת?" בעמוד הבית)
const has = re => sold.filter(x => (x.ing || []).some(i => re.test(String(i)))).length;
const flavor = has(/טעם וריח|חומרי טעם|חומר טעם/);
const msg = has(/גלוטמט/);
fs.writeFileSync(path.join(outDir, 'summary.json'), JSON.stringify({ products: sold.length, nova, with_alternatives: withAlts, flavor, msg }));
// המילון והמוצרים הנבחרים כנתונים בלבד, לאפליקציית האייפון: כך הסבר או סיווג שתוקן באתר מגיע אליה בלי גרסה חדשה.
// note: הודעה קצרה למשתמשי האפליקציה ({id, title, text, link, until}), או null
const { INGREDIENTS } = await import(url('js/ingredients.js'));
const notePath = path.join(repo, 'data/app-note.json');
fs.writeFileSync(path.join(outDir, 'content.json'), JSON.stringify({ schema: 1, note: fs.existsSync(notePath) ? JSON.parse(fs.readFileSync(notePath, 'utf8')) : null, ingredients: INGREDIENTS, products: D.products }));
console.log('analysis', JSON.stringify({ products: items.length, nova, with_alternatives: withAlts, shards: Object.keys(out).length }));
