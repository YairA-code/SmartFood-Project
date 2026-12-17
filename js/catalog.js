// ============================================================
// Tavitly — המאגר המורחב
// כל מוצרי המזון מקובצי המחירים שהרשתות מפרסמות לפי חוק (שם, יצרן,
// ברקוד), ולחלקם רשימת רכיבים בעברית מהמאגר הפתוח Open Food Facts
// (רישיון ODbL). הנתונים מחולקים לקבצים קטנים לפי שתי הספרות האחרונות של
// הברקוד, כך שסריקה טוענת רק קובץ אחד. רשימת השמות לחיפוש נטענת רק
// כשמחפשים. הניתוח של המוצרים האלה אוטומטי ולא נבדק ידנית.
// ============================================================

import { expandName } from './names.js?v=125';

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
    try { shards.set(key, (await getJSON(`c-${key}.json`)).map(e => { const n = expandName(e.n); return n === e.n ? e : { ...e, n, n0: e.n }; })); } catch (e) { /* ננסה שוב */ }
  }
  return shards.has(key) ? shards.get(key).find(e => e.c === c) || null : null;
}

function loadNames() {
  if (names) return Promise.resolve(names);
  if (!namesLoading) namesLoading = getJSON('names.json').then(d => (names = d.map(r => { const n = expandName(r[1]); return n === r[1] ? r : [r[0], n, r[2], r[3], r[1]]; }))).catch(() => { namesLoading = null; return []; });
  return namesLoading;
}

// חיפוש לפי שם או יצרן: כל המילים שהוקלדו צריכות להופיע
export async function searchCatalog(query, limit = 8) {
  const words = String(query).trim().toLowerCase().split(/\s+/).filter(w => w.length > 1);
  if (!words.length) return [];
  const list = await loadNames();
  const out = [];
  for (const [c, n, b, hasIng, n0] of list) {
    if (!hasIng) continue; // באתר מוצגים רק מוצרים עם רשימת רכיבים
    const hay = (n + ' ' + b + (n0 ? ' ' + n0 : '')).toLowerCase();
    if (words.every(w => hay.includes(w))) { out.push({ c, n, b, hasIng: true, ph: hasIng === 2 }); if (out.length >= limit * 3) break; }
  }
  return out.slice(0, limit);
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
