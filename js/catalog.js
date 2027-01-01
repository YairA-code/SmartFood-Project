// ============================================================
// Tavitly — המאגר המורחב
// כל מוצרי המזון מקובצי המחירים שהרשתות מפרסמות לפי חוק (שם, יצרן,
// ברקוד), ולחלקם רשימת רכיבים בעברית מהמאגר הפתוח Open Food Facts
// (רישיון ODbL). הנתונים מחולקים לקבצים קטנים לפי שתי הספרות האחרונות של
// הברקוד, כך שסריקה טוענת רק קובץ אחד. רשימת השמות לחיפוש נטענת רק
// כשמחפשים. הניתוח של המוצרים האלה אוטומטי ולא נבדק ידנית.
// ============================================================

import { expandName, cleanBrand } from './names.js?v=212';
import { completeGeneric } from './generic.js?v=212';

const BASE = 'data/catalog/';
const shards = new Map();
let names = null, namesLoading = null, meta = null;

const norm = code => String(code || '').replace(/\D/g, '').replace(/^0+/, '');

async function getJSON(path, signal) {
  // no-cache: הדפדפן בודק מול השרת אם יש גרסה חדשה (המאגר מתעדכן כמה פעמים ביום), ומקבל 304 קצר כשלא
  const res = await fetch(BASE + path, { credentials: 'omit', cache: 'no-cache', signal });
  if (!res.ok) throw new Error(String(res.status));
  return res.json();
}

export async function lookupCatalog(code) {
  const c = norm(code);
  if (c.length < 7) return null;
  const key = c.slice(-2);
  // קליטה חלשה בסופר: עוד ניסיון אחד לפני שמוותרים
  for (let attempt = 0; attempt < 2 && !shards.has(key); attempt++) {
    // שמות מקובצי המחירים מקוצרים ("שוק.פרה"): מציגים אותם מפוענחים, ושומרים את המקור ב-n0
    try { shards.set(key, (await getJSON(`c-${key}.json`, AbortSignal.timeout ? AbortSignal.timeout(12000) : undefined)).map(e => { const n = expandName(e.n), b = cleanBrand(e.b); return completeGeneric(n === e.n && b === (e.b || '') ? e : { ...e, n, b, n0: e.n }); })); } catch (e) { /* ננסה שוב */ }
  }
  return shards.has(key) ? shards.get(key).find(e => e.c === c) || null : null;
}

// הקובץ של הברקוד לא נטען (אין קליטה): אי אפשר לדעת אם המוצר אצלנו, ואסור לומר שהוא לא
export const catalogMissed = code => { const c = norm(code); return c.length >= 7 && !shards.has(c.slice(-2)); };

function loadNames() {
  if (names) return Promise.resolve(names);
  if (!namesLoading) namesLoading = getJSON('names.json').then(d => (names = d.map(r => { const n = expandName(r[1]), b = cleanBrand(r[2]); return n === r[1] && b === (r[2] || '') ? r : [r[0], n, b, r[3], r[1]]; }))).catch(() => { namesLoading = null; return []; });
  return namesLoading;
}

// חיפוש לפי שם או יצרן: כל המילים שהוקלדו צריכות להופיע.
// הדירוג: מילה שלמה לפני חלק ממילה ("שוקו" לפני "שוקולד"), שם שמתחיל במילה, התאמה בשם ולא רק ביצרן,
// מוצר עם תמונה, ושם קצר יותר (בדרך כלל המוצר הבסיסי)
const WB = '(^|[\\s,.\'"()\\-/%*+\\d])';
const reEsc = w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const flatName = s => String(s || '').toLowerCase().replace(/[׳'`]/g, '');

// משקאות צמחיים נקראים בחנות "משקה סויה", ואנשים מחפשים "חלב סויה"
const PLANT = /^(סויה|שקדים|שקד|שיבולת|קוקוס|אורז|אגוזים|קשיו)$/;

// מרחק עריכה עד max: כמה אותיות צריך לשנות כדי להגיע ממילה למילה
function near(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (Math.min(...cur) > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}

// אוצר המילים של שמות המוצרים (מילה → בכמה מוצרים), נבנה רק כשחיפוש לא מצא כלום
let vocab = null;
function fixTypos(words, list) {
  if (!vocab) {
    vocab = new Map();
    for (const [, n, b, hasIng] of list) if (hasIng) for (const w of new Set(flatName(n + ' ' + (b || '')).split(/[^\u05d0-\u05eaa-z]+/))) if (w.length > 2) vocab.set(w, (vocab.get(w) || 0) + 1);
  }
  return words.map(w => {
    if (w.length < 3 || /\d/.test(w) || vocab.has(w)) return w;
    const max = w.length > 5 ? 2 : 1;
    let best = w, bestD = max + 1, bestN = 1;
    for (const [v, count] of vocab) {
      if (count < 2) continue;
      const d = near(w, v, max);
      if (d < bestD || (d === bestD && d <= max && count > bestN)) { best = v; bestD = d; bestN = count; }
    }
    return best;
  });
}

export async function searchCatalog(query, limit = 8) {
  const words = flatName(query).trim().split(/\s+/).filter(w => w.length > 1);
  if (!words.length) return [];
  const list = await loadNames();
  if (words[0] === 'חלב' && PLANT.test(words[1] || '')) {
    const plant = rank(['משקה', ...words.slice(1)], list, limit);
    if (plant.length) return plant;
  }
  const found = rank(words, list, limit);
  if (found.length > 2) return found;
  // מעט מדי תוצאות: מנסים גם רבים ("עגבניה" → "עגבניות") ותיקון שגיאת כתיב ("נוטלא" → "נוטלה")
  const plural = words.map(w => /[\u05d0-\u05ea]{3}ה$/.test(w) ? w.slice(0, -1) + 'ות' : w);
  const have = new Set(found.map(x => x.c));
  for (const alt of [plural, fixTypos(words, list)]) {
    if (alt.every((w, i) => w === words[i])) continue;
    for (const x of rank(alt, list, limit)) if (!have.has(x.c)) { have.add(x.c); found.push(x); }
  }
  return found.slice(0, limit);
}

function rank(words, list, limit) {
  const whole = words.map(w => new RegExp(`${WB}${reEsc(w)}($|[\\s,.'"()\\-/%*+\\d])`));
  const out = [];
  for (const [c, n, b, hasIng, n0] of list) {
    if (!hasIng) continue; // באתר מוצגים רק מוצרים עם רשימת רכיבים
    const name = flatName(n + (n0 ? ' ' + n0 : '')), brand = flatName(b); // "ציפס" מוצא גם "צ'יפס
    const hay = name + ' ' + brand;
    if (!words.every(w => hay.includes(w))) continue;
    let score = 0;
    words.forEach((w, i) => {
      if (whole[i].test(name)) score += 4; else if (name.includes(w)) score += 2; else if (whole[i].test(brand)) score += 1;
    });
    if (name.startsWith(words[0])) score += 3;
    if (hasIng === 2) score += 1;
    score -= Math.min(n.length, 60) / 30;
    out.push({ c, n, b, hasIng: true, ph: hasIng === 2, score });
  }
  out.sort((x, y) => y.score - x.score);
  // אותו שם פעמיים (ברקודים שונים לאותו מוצר): מציגים פעם אחת
  const seen = new Set();
  return out.filter(x => { const k = x.n.trim().replace(/[׳`]/g, "'").replace(/\s+/g, ' '); if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, limit)
    .map(({ score, ...x }) => x);
}

export async function catalogMeta() {
  if (meta) return meta;
  try {
    meta = await getJSON('meta.json');
    try { localStorage.setItem('tavitly-meta', JSON.stringify({ with_ingredients: meta.with_ingredients, with_both: meta.with_both, curated_extra: meta.curated_extra })); } catch (e) {}
  } catch (e) { meta = null; }
  return meta;
}

// המספר האחרון שידוע (מהביקור הקודם), כדי שהמספר יופיע מיד בלי לחכות לרשת
export function cachedMeta() {
  try { return JSON.parse(localStorage.getItem('tavitly-meta')) || null; } catch (e) { return null; }
}

// כל המוצרים עם רשימת רכיבים: המאגר + המוצרים הנבחרים שאינם כבר בו (בלי לספור פעמיים)
export function totalWithIngredients(m, curatedCount) {
  if (!m || !m.with_ingredients) return 0;
  return m.with_ingredients + (Number.isFinite(m.curated_extra) ? m.curated_extra : curatedCount);
}

// ——— חלופות פשוטות יותר וסיכום NOVA (נבנים כל יום מתוך המאגר) ———
const altShards = new Map();
export async function lookupAlts(code) {
  const c = norm(code);
  if (c.length < 7) return [];
  const key = c.slice(-2);
  if (!altShards.has(key)) {
    try {
      const res = await fetch(`data/analysis/a-${key}.json`, { credentials: 'omit', cache: 'no-cache' });
      altShards.set(key, res.ok ? await res.json() : {});
    } catch (e) { return []; }
  }
  return (altShards.get(key)[c] || []).map(([c2, n, b, g, s, ph]) => ({ c: c2, n: expandName(n), b, g, s, ph }));
}

// ——— מחירים בסופרמרקטים (מקובצי המחירים שהרשתות מפרסמות לפי חוק, מתעדכן כל יום) ———
const priceShards = new Map();
let priceMeta;
export async function lookupPrices(code) {
  const c = norm(code);
  if (c.length < 7) return null;
  const key = c.slice(-2);
  try {
    if (priceMeta === undefined) {
      const m = await fetch('data/prices/meta.json', { credentials: 'omit', cache: 'no-cache' });
      priceMeta = m.ok ? await m.json() : null;
    }
    if (!priceMeta) return null;
    if (!priceShards.has(key)) {
      const res = await fetch(`data/prices/p-${key}.json`, { credentials: 'omit', cache: 'no-cache' });
      priceShards.set(key, res.ok ? await res.json() : {});
    }
  } catch (e) { return null; }
  const rows = priceShards.get(key)[c];
  return rows && rows.length ? { date: priceMeta.date, rows } : null;
}

// מוצר בלי רשימת רכיבים אצלנו: השם מקובצי המחירים של הרשתות, והאם הוא בכלל מזון (x-XX.json, ראו scan_names.py)
export async function lookupOther(code) {
  const c = norm(code);
  if (c.length < 7) return null;
  try {
    const res = await fetch(`data/prices/x-${c.slice(-2)}.json`, { credentials: 'omit', cache: 'no-cache' });
    const e = res.ok ? (await res.json())[c] : null;
    return e ? { n: expandName(e[0]), food: !e[1] } : null;
  } catch (e) { return null; }
}

// מוצרים דומים שכן יש להם רשימה, לפי השם: קודם שלוש המילים הראשונות, ואם אין מספיק, שתיים
export async function similarByName(name, limit = 4) {
  const words = flatName(name).replace(/\d+([.,*x×]\d+)*/g, ' ').split(/[\s,.\-/"()%*+]+/).filter(w => w.length > 2 && !/^(גרם|ליטר|מארז|יחידות|יחידה|קלוריות|אריזה|מהדרין|בטעם|במילוי|ללא|עם|חדש)$/.test(w));
  const list = await loadNames();
  for (const n of [3, 2]) {
    if (words.length < n) continue;
    const found = rank(words.slice(0, n), list, limit);
    if (found.length) return found;
  }
  return [];
}

let summary = null;
export function cachedSummary() {
  try { return JSON.parse(localStorage.getItem('tavitly-summary')) || null; } catch (e) { return null; }
}
export async function analysisSummary() {
  if (summary) return summary;
  try {
    const res = await fetch('data/analysis/summary.json', { credentials: 'omit', cache: 'no-cache' });
    if (res.ok) summary = await res.json();
    try { localStorage.setItem('tavitly-summary', JSON.stringify(summary)); } catch (e) {}
  } catch (e) {}
  return summary;
}

// מוצרים שלרוב אין על האריזה שלהם רשימת רכיבים, ולכן אין טעם לחפש אותה: אלכוהול, ופירות, ירקות וביצים טריים
const ALCOHOL = /^(?!גבינ)(?:^(יין|בירה|וודקה|ויסקי|וויסקי|ברנדי|ליקר|ערק|ג'ין|גין|רום|טקילה|שמפניה|קוניאק|גראפה|סאקה)(?![א-ת])(?!.*(ללא אלכוהול|לא אלכוהולי|שחורה|מאלט|חומץ)))|^(?!גבינ)(?:.*[ -])?(?:(קברנה|מרלו|שרדונה|סוביניון|שיראז|גוורצטרמינר|ריזלינג|מלבק|פינו נואר|פינו גריג'יו|למברוסקו|פרוסקו|מוסקאטו)(?![א-ת])(?!.*(ללא אלכוהול|לא אלכוהולי|חומץ|מיץ|רוטב|סלמי|גבינ|ענבים)))/;
const FRESH = /^(?:מארז |צמד |זוג |שלישיית |\d+ ?)?(?:פטריות|פטריית|חסה|פטרוזיליה|כוסברה|שמיר|נענע|בזיליקום|סלרי|עלי תרד|תרד|רוקט|רוקולה|כרוב|כרובית|ברוקולי|בצל|בצלצלי|בצלי|שום|גזר|חטיפוני גזר|עגבניות|עגבניה|עגבניית|מלפפון|מלפפונים|קישוא|קישואים|חציל|חצילים|פלפל|פלפלים|בטטה|תפוח|תפוחי|תפו"א|בננה|בננות|תפוז|תפוזים|קלמנטינה|קלמנטינות|אשכולית|לימון|לימונים|אגס|אגסים|אבוקדו|מנגו|אננס|ענבים|תות|תותים|רימון|אפרסק|נקטרינה|שזיף|מלון|אבטיח|קיווי|אפרסמון|צנונית|צנון|לפת|סלק|קולורבי|דלעת|דלורית|אספרגוס|ג'ינג'ר|זנגביל|חסות|עירית|טימין|רוזמרין|מרווה|ביצים|ביצי|לבבות חסה)(?![א-ת])(?!.*(?:מבושל|מוקפא|קפוא|קפואה|מוחמצ|צנצנת|צלי|כתוש|מומלח|ממולח|מינרית|גורבושה|גומי|קרמיק|דקורטיב|גביש|חומוס|קפס|שק'|צומה|שיפקה|שאטה|קוריאני|בטחינה|ליטר|מלח|בניחוח|מטחנה|קורנישון|מאמוצקה|ולימון|רפואית|מיונז|תערובת|יין|פסטה|אורז|בשר|מקל(?![א-ת])|חמוציות|מוברק|פקיסטני|קצוצות|מרוסקות|דק|חתוכות|מקולפות|אלבוסתאן|בולגרי|מקסיקני|אלתית|פורל|סלמון|קוויאר|מיובש|יבש|יבשה|יבשות|כבוש|כבושים|חמוץ|חמוצים|במלח|חומץ|מטוגנ|חסילונים|קוביות|בשמן|ברוטב|ממרח|רוטב|סלט|קולסלאו|צ'יפס|ציפס|חטיף|טעם|בטעם|תבלין|אבקת|אבקה|טחון|טחונה|גרוס|משקה|מיץ|נקטר|סירופ|רסק|מרוסק|קלוי|מטוגן|ממולא|ממולאים|שימורי|שימורים|בסירופ|תה|חליטה|ריבת|ריבה|קונפיטורה|סוכר|מסוכר|שוקולד|קינדר|הפתעה|גר קופסא|קופסא|קופסה|קופסת|שחור פלפל|שחור|לבן טחון|חריף|מתוק|סודני|אנגלי|מיובשות|גרגרי|גלידה|ארטיק|עוגה|עוגת|פיצה|בורקס|במילוי|מארז שי|קרם|מחית|פירה|גבינ|חצילים ב|קלוף ב|מעושן|פרוסות|פריך|פריכות|כמוסות|צבעוני|סוס|מצופ|חלב|קרוטונ|גביע|גוגל|מרק|מלוח|מרינד|פריד|חלמון|חלבון|נוזלי|מפוסטר|תחליף|שליו ב|מגורר))/;
export const noListKind = name => ALCOHOL.test(name || '') ? 'alcohol' : FRESH.test(name || '') ? 'fresh' : '';
