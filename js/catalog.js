// ============================================================
// Tavitly — המאגר המורחב
// כל מוצרי המזון מקובצי המחירים שהרשתות מפרסמות לפי חוק (שם, יצרן,
// ברקוד), ולחלקם רשימת רכיבים בעברית מהמאגר הפתוח Open Food Facts
// (רישיון ODbL). הנתונים מחולקים לקבצים קטנים לפי שתי הספרות האחרונות של
// הברקוד, כך שסריקה טוענת רק קובץ אחד. רשימת השמות לחיפוש נטענת רק
// כשמחפשים. הניתוח של המוצרים האלה אוטומטי ולא נבדק ידנית.
// ============================================================

import { expandName, cleanBrand } from './names.js?v=179';

const BASE = 'data/catalog/';
const shards = new Map();
let names = null, namesLoading = null, meta = null;

const norm = code => String(code || '').replace(/\D/g, '').replace(/^0+/, '');

async function getJSON(path) {
  // no-cache: הדפדפן בודק מול השרת אם יש גרסה חדשה (המאגר מתעדכן כמה פעמים ביום), ומקבל 304 קצר כשלא
  const res = await fetch(BASE + path, { credentials: 'omit', cache: 'no-cache' });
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
    try { shards.set(key, (await getJSON(`c-${key}.json`)).map(e => { const n = expandName(e.n), b = cleanBrand(e.b); return n === e.n && b === (e.b || '') ? e : { ...e, n, b, n0: e.n }; })); } catch (e) { /* ננסה שוב */ }
  }
  return shards.has(key) ? shards.get(key).find(e => e.c === c) || null : null;
}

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
export async function searchCatalog(query, limit = 8) {
  const words = String(query).trim().toLowerCase().replace(/[׳'`]/g, '').split(/\s+/).filter(w => w.length > 1);
  if (!words.length) return [];
  const list = await loadNames();
  const whole = words.map(w => new RegExp(`${WB}${reEsc(w)}($|[\\s,.'"()\\-/%*+\\d])`));
  const out = [];
  for (const [c, n, b, hasIng, n0] of list) {
    if (!hasIng) continue; // באתר מוצגים רק מוצרים עם רשימת רכיבים
    const name = (n + (n0 ? ' ' + n0 : '')).toLowerCase().replace(/[׳'`]/g, ''), brand = String(b || '').toLowerCase().replace(/[׳'`]/g, ''); // "ציפס" מוצא גם "צ'יפס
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
