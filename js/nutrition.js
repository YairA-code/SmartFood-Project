// ============================================================
// Tavitly — טבלת ערכים תזונתיים
// מקבלת ערכים ל-100 גרם (מדף המוצר בשופרסל אונליין, או מ-Open Food Facts)
// ומציגה אותם בסדר של הטבלה שעל האריזה, עם סימון כמותי עדין לנתרן, סוכר
// ושומן רווי לפי הספים של הסימון האדום בישראל. מידע כללי, לא ייעוץ תזונתי.
// ============================================================

import { escapeHtml } from './utils.js?v=134';
import { tr } from './i18n.js?v=134';

// שם בטבלה → [מפתח, שם באנגלית, האם שורת משנה]
const ROWS = [
  ['אנרגיה', 'kcal', 'Energy', false],
  ['שומנים', 'fat', 'Total fat', false],
  ['מתוכם שומן רווי', 'sat', 'Saturated fat', true],
  ['חומצות שומן טרנס', 'trans', 'Trans fat', true],
  ['כולסטרול', 'chol', 'Cholesterol', false],
  ['נתרן', 'na', 'Sodium', false],
  ['פחמימות', 'carb', 'Carbohydrates', false],
  ['סוכרים מתוך פחמימות', 'sugar', 'Sugars', true],
  ['מתוכם סוכר מוסף', 'added', 'Added sugar', true],
  ['כפיות סוכר', 'tsp', 'Teaspoons of sugar', true],
  ['רב-כהליים', 'polyol', 'Polyols', true],
  ['סיבים תזונתיים', 'fiber', 'Dietary fiber', false],
  ['חלבונים', 'prot', 'Protein', false],
  ['סידן', 'ca', 'Calcium', false],
  ['ויטמין D', 'vitd', 'Vitamin D', false],
];
const ALIAS = { 'D ויטמין': 'ויטמין D', 'סיבים': 'סיבים תזונתיים', 'סוכרים': 'סוכרים מתוך פחמימות', 'שומן רווי': 'מתוכם שומן רווי', 'שומן טרנס': 'חומצות שומן טרנס' };
const UNIT_EN = { 'גרם': 'g', 'מג': 'mg', 'מ"ג': 'mg', 'מקג': 'mcg', 'קל': 'kcal', 'קלוריות': 'kcal' };
const UNIT_HE = { 'קל': 'קק״ל', 'מג': 'מ״ג', 'מקג': 'מק״ג' };

// ספים לסימון אדום ל-100 גרם במוצר מוצק, ול-100 מ״ל במשקה (תקנות בריאות הציבור, 2020)
const HIGH = { na: 500, sugar: 10, sat: 5 };
const HIGH_LIQUID = { na: 300, sugar: 5, sat: 3 };

const num = v => { const m = String(v).replace(',', '.').match(/\d+(\.\d+)?/); return m ? Number(m[0]) : NaN; };

// אילו ערכים עוברים את סף הסימון האדום: ['sugar', 'na', 'sat']
export function highNutrients(v) {
  if (!v || !Array.isArray(v.r)) return [];
  const th = /מ"?ל|ml/i.test(String(v.p || '')) ? HIGH_LIQUID : HIGH;
  const keyOf = new Map(ROWS.map(row => [row[0], row[1]]));
  const out = new Set();
  for (const [name, val] of v.r) {
    const key = keyOf.get(ALIAS[name] || String(name).trim());
    if (key && th[key] && !/פחות/.test(String(val)) && num(val) >= th[key]) out.add(key);
  }
  return [...out];
}

// ממיר ערכים מ-Open Food Facts (nutriments, ל-100 גרם) לאותו מבנה
export function fromOff(n) {
  if (!n || typeof n !== 'object') return null;
  const g = k => (typeof n[k] === 'number' && isFinite(n[k]) ? n[k] : null);
  const r = [];
  const add = (name, v, unit, mul = 1) => { if (v !== null) r.push([name, String(Math.round(v * mul * 10) / 10), unit]); };
  add('אנרגיה', g('energy-kcal_100g'), 'קל');
  add('שומנים', g('fat_100g'), 'גרם');
  add('מתוכם שומן רווי', g('saturated-fat_100g'), 'גרם');
  add('חומצות שומן טרנס', g('trans-fat_100g'), 'גרם');
  add('נתרן', g('sodium_100g'), 'מג', 1000);
  add('פחמימות', g('carbohydrates_100g'), 'גרם');
  add('סוכרים מתוך פחמימות', g('sugars_100g'), 'גרם');
  add('סיבים תזונתיים', g('fiber_100g'), 'גרם');
  add('חלבונים', g('proteins_100g'), 'גרם');
  return r.length >= 3 ? { p: '100 גרם', r, off: true } : null;
}

export function nutritionHTML(v) {
  if (!v || !Array.isArray(v.r) || !v.r.length) return '';
  const known = new Map(ROWS.map((row, i) => [row[0], i]));
  const rows = v.r
    .map(([name, val, unit]) => [ALIAS[name] || String(name).trim(), String(val).trim(), String(unit || '').trim()])
    .filter(([name, val]) => name && val)
    .sort((a, b) => (known.has(a[0]) ? known.get(a[0]) : 99) - (known.has(b[0]) ? known.get(b[0]) : 99));
  if (!rows.length) return '';
  const per = String(v.p || '100 גרם');
  const th = /מ"?ל|ml/i.test(per) ? HIGH_LIQUID : HIGH;
  const flags = [];
  const body = rows.map(([name, val, unit]) => {
    const def = known.has(name) ? ROWS[known.get(name)] : null;
    const key = def && def[1];
    const high = key && th[key] && !/פחות/.test(val) && num(val) >= th[key];
    if (high) flags.push(tr(def[0].replace('מתוכם ', '').replace(' מתוך פחמימות', ''), def[2].toLowerCase()));
    const label = def ? tr(def[0], def[2]) : name;
    const shownVal = tr(val, val.replace('פחות מ', '<'));
    const u = tr(UNIT_HE[unit] || unit, UNIT_EN[unit] || unit);
    return `<tr class="${def && def[3] ? 'sub' : ''}${high ? ' high' : ''}"><th scope="row">${escapeHtml(label)}</th><td><bdi>${escapeHtml(shownVal)}</bdi>${u ? ` ${escapeHtml(u)}` : ''}</td></tr>`;
  }).join('');
  return `
    <section class="nutri" aria-labelledby="nutri-title">
      <div class="nutri-head">
        <h2 id="nutri-title" class="nutri-title">${tr('ערכים תזונתיים', 'Nutrition facts')}</h2>
        <span class="nutri-per">${tr(`ל-${escapeHtml(per)}`, `per ${escapeHtml(per.replace('גרם', 'g').replace('מ"ל', 'ml').replace('מל', 'ml'))}`)}</span>
      </div>
      ${flags.length ? `<p class="nutri-flag">${tr('כמות גבוהה של', 'High in')} ${escapeHtml(flags.join(tr(', ', ', ')))} ${tr('(לפי הסף של הסימון האדום)', '(by the red-label threshold)')}</p>` : ''}
      <table class="nutri-table"><tbody>${body}</tbody></table>
      <p class="nutri-src">${v.off ? `${tr('לפי המאגר הפתוח', 'From the open database')} <a href="https://world.openfoodfacts.org/" target="_blank" rel="noopener noreferrer">Open Food Facts</a> ${tr('(רישיון ODbL)', '(ODbL license)')}` : v.s === 'ramilevy' ? tr('כפי שמופיע ברמי לוי אונליין (נתוני היצרן)', 'As shown on Rami Levy Online (manufacturer data)') : v.s === 'hazihinam' ? tr('כפי שמופיע בדף המוצר בחצי חינם אונליין (נתוני היצרן)', 'As shown on the product page at Hazi Hinam Online (manufacturer data)') : v.s === 'tivtaam' ? tr('כפי שמופיע בדף המוצר בטיב טעם אונליין (נתוני היצרן)', 'As shown on the product page at Tiv Taam Online (manufacturer data)') : v.s === 'victory' ? tr('כפי שמופיע בדף המוצר בויקטורי אונליין', 'As shown on the product page at Victory Online') : tr('כפי שמופיע בדף המוצר בשופרסל אונליין', 'As shown on the product page at Shufersal Online')} · ${tr('מידע כללי, לא ייעוץ תזונתי', 'General information, not nutrition advice')}</p>
    </section>`;
}
