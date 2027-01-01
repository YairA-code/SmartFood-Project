// ============================================================
// Tavitly — קריאת רשימת הרכיבים מתמונה (OCR) ומוצרים שהמשתמש הוסיף
// הזיהוי רץ בדפדפן בעזרת Tesseract (Apache-2.0), שמאוחסן באתר עצמו.
// התמונה לא נשלחת לשום שרת. התוצאה נשמרת רק במכשיר (localStorage),
// כדי שבסריקה הבאה של אותו ברקוד התשובה תופיע מיד.
// ============================================================

import { grayOf, normalize, dewarp, column } from './label-image.js?v=212';

const dir = () => new URL('js/vendor/tesseract/', document.baseURI).href;
const STORE = 'smart-food-my-labels';
export const PIONEER_AT = 5;

let loading = null;
function loadEngine() {
  if (window.Tesseract) return Promise.resolve(window.Tesseract);
  if (loading) return loading;
  loading = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = dir() + 'tesseract.min.js';
    s.onload = () => resolve(window.Tesseract);
    s.onerror = () => { loading = null; reject(new Error('engine')); };
    document.head.appendChild(s);
  });
  return loading;
}

const PX = 34; // גובה אות שבו הזיהוי הכי מדויק
function toCanvas(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
function scaled(src, x0, y0, w, h, s) {
  const c = toCanvas(w * s, h * s), ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingQuality = 'high'; ctx.drawImage(src, x0, y0, w, h, 0, 0, c.width, c.height);
  return c;
}

// איפה כתוב "רכיבים" בתמונה. מקבלים גם קריאה חלקית ("כיבים", "דכיבים"), ואם הכותרת לא נקראה:
// השורה הראשונה בגוש שיש בו הכי הרבה מילים מוכרות מרשימות רכיבים
function wordsOf(data) {
  const out = [];
  (data.blocks || []).forEach((b, bi) => b.paragraphs.forEach(p => p.lines.forEach(l => { const ws = l.words.map(w => ({ t: w.text, c: w.confidence, b: w.bbox, bi, l })); out.push(...ws); })));
  return out;
}
function findAnchor(data, V) {
  const ws = wordsOf(data); let best = null;
  for (const w of ws) {
    const t = w.t.replace(/[^א-ת:：]/g, ''), h = w.b.y1 - w.b.y0, core = t.replace(/[:：]/g, '');
    if (h < 8 || core.length < 4 || core.length > 8) continue;
    const d = Math.min(editDistance(core, 'רכיבים', 2), editDistance(core, 'הרכיבים', 2), editDistance(core, 'מרכיבים', 2));
    const colon = /[:：]/.test(w.t); if (d > (colon ? 2 : 1)) continue;
    const near = ws.filter(o => o !== w && o.b.x1 > w.b.x0 - 26 * h && o.b.x0 < w.b.x1 + h && o.b.y0 > w.b.y0 - h && o.b.y0 < w.b.y0 + 9 * h);
    const s = 3 - d + (colon ? 1.5 : 0) + w.c / 100 + Math.min(3, near.filter(o => /[א-ת]{3}/.test(o.t) && known(V, o.t.replace(/[^א-ת]/g, ''))).length / 3);
    if (!best || s > best.s) best = { s, box: [w.b.x0, w.b.y0, w.b.x1, w.b.y1] };
  }
  if (best) return { ...best, head: true };
  const by = {};
  for (const w of ws) { const t = w.t.replace(/[^א-ת]/g, ''); if (t.length > 2 && known(V, t)) (by[w.bi] ??= []).push(w); }
  const top = Object.values(by).sort((a, b) => b.length - a.length)[0];
  if (!top || top.length < 5) return null;
  const first = top.reduce((a, b) => (b.l.bbox.y0 < a.l.bbox.y0 ? b : a)), h = first.b.y1 - first.b.y0, x1 = Math.max(...top.map(w => w.b.x1));
  return { s: 0, head: false, box: [x1 - 4 * h, first.b.y0, x1, first.b.y1] };
}

// האזור של הרשימה, מיושר ונקי: קנבס שבו כל שורה ברצועה משלה
function cleanRows(bmp, box) {
  const h = box[3] - box[1], s = PX / h;
  const x0 = Math.max(0, box[0] - 36 * h), x1 = Math.min(bmp.width, box[2] + 2.2 * h), y0 = Math.max(0, box[1] - 3 * h), y1 = Math.min(bmp.height, box[1] + 44 * h);
  const c = scaled(bmp, x0, y0, x1 - x0, y1 - y0, s), W = c.width, H = c.height, a = box.map((v, i) => Math.round((v - (i % 2 ? y0 : x0)) * s));
  const g = grayOf(c.getContext('2d'), W, H), { ink } = normalize(g, W, H, PX, [a[0] - 4 * PX, 2 * PX, a[2], 8 * PX]);
  const q = column(dewarp(ink, W, H, PX, a[0]), W, H, PX, a);
  const P = Math.round(PX * 1.9), half = Math.round(PX * .72);
  return q.rows.filter(r => r[1] - r[0] > PX * .6).map(r => {
    const w = r[1] - r[0] + 60, o = toCanvas(w, P + 10), ctx = o.getContext('2d'), im = ctx.createImageData(w, P + 10); im.data.fill(255);
    for (let y = -half; y <= half; y++) for (let x = r[0] - 4; x <= r[1] + 4; x++) {
      const sy = r[2] + y; if (sy < 0 || sy >= H || x < 0 || x >= W) continue;
      const i = ((5 + (P >> 1) + y) * w + 30 + Math.round(x - r[0])) * 4; im.data[i] = im.data[i + 1] = im.data[i + 2] = 255 - 255 * Math.max(0, q.clean[sy * W + Math.round(x)]);
    }
    ctx.putImageData(im, 0, 0); return o;
  });
}

// אוצר המילים של רשימות הרכיבים במאגר (data/catalog/ocr-vocab.json, לפי שכיחות). משמש לשני דברים:
// לבחור בין שתי הקריאות (רגילה והפוכה) את זו שבה יותר מילים מוכרות, ולתקן מילה שנקראה עם אות או
// שתיים שגויות ("מפיסטר" ← "מפוסטר"). מילה קצרה (עד 3 אותיות) לא מתוקנת, כדי לא להמציא רכיב.
let vocabLoading = null;
function loadVocab() {
  if (!vocabLoading) vocabLoading = fetch(new URL('data/catalog/ocr-vocab.json', document.baseURI).href)
    .then(r => r.ok ? r.json() : []).catch(() => []).then(list => ({ list, set: new Set(list) }));
  return vocabLoading;
}
function editDistance(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]; let low = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      low = Math.min(low, cur[j]);
    }
    if (low > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}
const PREFIX = /^[והבמלש]/;
const known = (V, w) => V.set.has(w) || (PREFIX.test(w) && V.set.has(w.slice(1)));
export function vocabScore(text, V) {
  const ws = String(text).match(/[א-ת]{2,}/g) || [];
  return ws.length && V.list.length ? ws.filter(w => known(V, w)).length / ws.length : 0;
}
// אותיות שנראות דומה בדפוס: החלפה ביניהן "עולה" מעט, וכל החלפה אחרת עולה מלא
const TWINS = ['קחתהג', 'מפטסם', 'רדוךי', 'בכנגפ', 'ןוזיך', 'עשצ', 'לכ', 'סם', 'חת', 'הח', 'תח'];
const twin = (a, b) => TWINS.some(g => g.includes(a) && g.includes(b));
function looks(a, b, max) { // מרחק עם משקל לדמיון
  if (Math.abs(a.length - b.length) > 1) return 9;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]; let low = i;
    for (let j = 1; j <= b.length; j++) { cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : twin(a[i - 1], b[j - 1]) ? .45 : 1)); low = Math.min(low, cur[j]); }
    if (low > max) return 9;
    prev = cur;
  }
  return prev[b.length];
}
const memo = new Map();
function fixWord(w, V) {
  if (known(V, w)) return w;
  if (memo.has(w)) return memo.get(w);
  // מילה של 3 אותיות: רק אות אחת, ורק אם היא נראית דומה ("חמח" ← "קמח")
  const max = w.length < 3 ? 0 : w.length === 3 ? .45 : w.length === 4 ? .9 : w.length === 5 ? 1 : w.length <= 7 ? 1.5 : 2;
  let best = w, bd = max + .001;
  if (max) V.list.forEach((v, i) => { const d = looks(w, v, max) + i / V.list.length * .3; if (d < bd) { bd = d; best = v; } });
  memo.set(w, best); return best;
}
export function correctWords(text, V) {
  return V.list.length ? String(text).replace(/[א-ת]{2,}/g, w => fixWord(w, V)) : text;
}

// האות E נקראת לפעמים כספרה 6 או 8 ("6300" במקום E300). מתקנים רק כשהמשך הוא מספר E אפשרי
export const fixENumbers = text => String(text).replace(/(^|[\s(,])[568€₪](1(?:4[0-5]\d|505|51[89]|52[01])|[1-9]\d\d)(?![\d%]|\.\d)/g, '$1E$2');

const STOP = /([לס]ימון\s+\S+\s+ל?ב?-?\s?100|ערכים תזונת|סימון תזונתי|מידע תזונתי|מידע על|עלול להכיל|יכול להכיל|אלרגנ|לשמור ב|הוראות א|בתוקף עד|היצרן|יצרן:|מיוצר|משווק ע|אזהרה)/;
// כמה מהשורה מוכר: אותיות במילים מוכרות מתוך כל האותיות, עם משקל קטן לביטחון של הזיהוי
function lineScore(text, V, conf) {
  const ws = text.match(/[א-ת]{2,}/g) || []; let all = 0, ok = 0;
  for (const w of ws) { all += w.length; if (known(V, w)) ok += w.length; else if (fixWord(w, V) !== w) ok += w.length * .6; }
  return { part: all ? ok / all : 0, all, s: (all ? ok / all : 0) + conf / 400 };
}

// שני שלבים: קודם מוצאים איפה הרשימה, ואז קוראים רק אותה, שורה אחר שורה, אחרי יישור וניקוי.
// מחזיר '' כשהקריאה לא אמינה: עדיף לבקש צילום חוזר מאשר להציג רכיבים שלא כתובים שם.
export async function readLabel(file, onProgress = () => {}) {
  const T = await loadEngine();
  const V = await loadVocab();
  const worker = await T.createWorker('heb', 1, { workerPath: dir() + 'worker.min.js', corePath: dir(), langPath: dir(), workerBlobURL: false, gzip: true });
  try {
    const raw = await createImageBitmap(file); onProgress(.05);
    const k = Math.min(1, 3200 / Math.max(raw.width, raw.height)), bmp = k < 1 ? scaled(raw, 0, 0, raw.width, raw.height, k) : raw;
    const read = async (canvas, psm) => { await worker.setParameters({ tessedit_pageseg_mode: psm }); return (await worker.recognize(canvas, {}, { blocks: true, text: true })).data; };
    // איתור: ניתוח פריסה, ואז טקסט מפוזר, ואז בגדלים אחרים
    let spot = null, tries = 0;
    for (const [side, psm] of [[2000, '3'], [2000, '11'], [1300, '3'], [1300, '11'], [2800, '11']]) {
      const s = side / Math.max(bmp.width, bmp.height); if (s > 2.5 && tries) continue;
      const a = findAnchor(await read(scaled(bmp, 0, 0, bmp.width, bmp.height, s), psm), V); onProgress(Math.min(.5, .1 + ++tries * .1));
      if (a && (!spot || a.s > spot.s)) spot = { ...a, box: a.box.map(v => v / s) };
      if (spot?.head) break;
    }
    let text = '';
    if (spot) {
    const rows = cleanRows(bmp, spot.box), lines = []; let weak = 0;
    for (let i = 0; i < rows.length; i++) {
      let best = null;
      for (const z of [1, 1.25, .8]) {
        const d = await read(z === 1 ? rows[i] : scaled(rows[i], 0, 0, rows[i].width, rows[i].height, z), '7'), text = tidyLine(d.text), sc = lineScore(text, V, d.confidence || 0);
        if (!best || sc.s > best.s) best = { ...sc, text };
        if (best.part > .97 && best.all > 8) break;
      }
      onProgress(.5 + .5 * (i + 1) / rows.length);
      if (i && STOP.test(correctWords(best.text, V))) { lines.push(best); break; }
      // שתי שורות רצופות בלי מילים מוכרות: יצאנו מהרשימה
      weak = best.part < .35 ? weak + 1 : 0; lines.push(best);
      if (weak === 2) { lines.splice(-2); break; }
    }
    text = lines.map(l => l.text).join('\n');
    }
    const polish = t => fixBrackets(fixENumbers(correctWords(fixBrackets(ingredientsPart(correctWords(t, V))), V)));
    const weigh = t => { const body = t.replace(/^רכיבים:\s*/, ''), part = vocabScore(body, V); return { t, part, all: part * part * (body.match(/[א-ת]/g) || []).length }; };
    let best = weigh(polish(text));
    // קריאה לא שלמה: מנסים גם את כל התמונה כבלוק אחד (טוב לצילום ישר של תווית בלבד), ולוקחים את מה שמובן יותר
    if (best.part < .93 || best.all < 60) for (const side of [2000, 1000]) {
      const d = await read(scaled(bmp, 0, 0, bmp.width, bmp.height, side / Math.max(bmp.width, bmp.height)), '6');
      if (!/[רכב][יו]?[בכ][יו]ם|ינים\s*[:：]/.test(d.text)) continue;
      const w = weigh(polish(d.text)); if (w.part >= .7 && w.all > best.all * 1.1) best = w;
    }
    onProgress(1);
    const table = (best.t.match(/אנרגי|שומנים|כולסטרול|נתרן \(|פחמימות|חלבונים/g) || []).length;
    if (V.list.length && (best.part < .7 || table > 2)) return '';
    return best.t;
  } finally { worker.terminate(); }
}

// רעש בקצוות השורה: סימנים וספרות בודדות שאינם אחוז, מספר E או סוגר
const tidyLine = t => String(t).replace(/[\u200e\u200f\u0591-\u05c7]/g, '').replace(/\s+/g, ' ').replace(/[”“„]/g, '"').trim()
  .replace(/^(?:[^\sא-ת%(A-Z]{1,3}\s+)+(?=[א-ת(])/, '').replace(/(?:\s+(?![^\s]*[%)]|k|[A-Z]\b)[^\sא-ת]{1,4})+$/i, '');
// בגופנים של תוויות הסוגריים נראים כמו קו, והזיהוי מחזיר במקומם "ן", "!" או "\\"
export const fixBrackets = t => String(t)
  .replace(/([68€₪5E]\d{3}[a-z]?)[ןו!|\\]+/g, '$1)').replace(/גלוט(?:ו?ןן|וןן|ון)/g, 'גלוטן)').replace(/(^|[\s(,])[\\|](?=[א-ת\d])/g, '$1(')
  .replace(/([א-ת])[!|\\](?=[\s,.]|$)/g, '$1)').replace(/\(\s+/g, '(')
  // מספרי E שאיבדו אות או סוגר: "(E466 חומר" ← "(E466), חומר", "(200, E287)" ← "(E200, E287)"
  .replace(/\((\d{3}),\s*(?=E\d)/g, '(E$1, ').replace(/(E\d{3}[a-z]?,\s*)(\d{3})(?=[),])/g, '$1E$2').replace(/\((E\d{3}[a-z]?(?:,\s*E\d{3}[a-z]?)*),?\s+(?=[א-ת]{2})/g, '($1), ')
  .replace(/ ?,(?=[^\s\d])/g, ', ').replace(/([.)])\s*[^\s%)]{1,5}$/, (m, a) => (/[א-ת]{3}/.test(m) ? m : a));

// רק החלק של רשימת הרכיבים: מהמילה "רכיבים" ועד הסימון התזונתי או האלרגנים.
// סובלני לטעויות קריאה נפוצות: ב/כ מתחלפות ("רביבים"), י חסרה ("רכבים").
export function ingredientsPart(text) {
  let t = String(text).replace(/\r/g, '').replace(/[|_~^<>\[\]{}]/g, ' ');
  const start = t.search(/(ה?מ?ר[כב]י?[בכ]ים|(?:^|[^א-ת])[א-ת]{0,4}[כב]?ינים\s*[:：]|ingredients)\s*[:：.;]?/i);
  if (start >= 0) t = t.slice(start).replace(/^(ה?מ?ר[כב]י?[בכ]ים|[^א-ת]?[א-ת]{0,4}[כב]?ינים|ingredients)\s*[:：.;]?\s*/i, 'רכיבים: ');
  t = t.split(/([לס]ימון\s+\S+\s+ל?ב?-?\s?100|ערכים תזונת|סימון תזונתי|מידע תזונתי|[אע]?[לכ]רגנ|מידע על|[מז]?\u05b4?ידע על|עלול להכיל|יכול להכיל|לשמור ב|בתוקף עד|יצרן|מיוצר|י?בואן|משווק ע)/)[0];
  // "מילים" ארוכות עם מעט אותיות שונות ("ההההאאהה") הן רעש של קצה האריזה או ברקוד
  t = t.split(/\s+/).filter(w => w.length < 6 || new Set(w).size > 3).join(' ');
  return t.replace(/\n+/g, ' ').replace(/\s+([,.:;)])/g, '$1').replace(/\s{2,}/g, ' ')
    .replace(/\.{2,}/g, '.').replace(/[,.]\s*[,.]/g, ',').trim()
    // שאריות קצרות בסוף ("5 - 2", "בש ה") הן רעש של השורה הבאה, לא רכיב
    .replace(/(\s+[^\s]{1,2})+$/, m => /\d%/.test(m) ? m : '').replace(/[^א-תA-Za-z0-9%)]+$/, '');
}

// ——— מוצרים שהמשתמש הוסיף (נשמרים רק במכשיר) ———
function all() { try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch (e) { return {}; } }
export function myLabel(code) { return all()[code] || null; }
export function myLabelCount() { return Object.keys(all()).length; }
export function saveMyLabel(code, entry) {
  const list = all(); const isNew = !list[code];
  list[code] = { ...entry, savedAt: new Date().toISOString().slice(0, 10) };
  try { localStorage.setItem(STORE, JSON.stringify(list)); } catch (e) { return false; }
  return isNew;
}
export function removeMyLabel(code) {
  const list = all(); delete list[code];
  try { localStorage.setItem(STORE, JSON.stringify(list)); } catch (e) {}
}

export const offAddUrl = code => `https://world.openfoodfacts.org/cgi/product.pl?type=search_or_add&action=process&code=${encodeURIComponent(code)}`;
