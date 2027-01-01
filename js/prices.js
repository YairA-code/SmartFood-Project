// מחירים בסופרמרקטים: מקובצי המחירים שהרשתות מפרסמות לפי חוק קידום התחרות בענף המזון.
// מוצגים רק מחירים רגילים, עם תאריך ומספר הסניפים שנבדקו, ולא מחירים בני יותר משבוע.
import { escapeHtml } from './utils.js?v=208';
import { tr } from './i18n.js?v=208';

const CHAINS = {
  'shufersal': ['שופרסל', 'Shufersal'], 'carrefour': ['קרפור', 'Carrefour'], 'hazi-hinam': ['חצי חינם', 'Hazi Hinam'],
  'kingstore': ['קינג סטור', 'King Store'], 'maayan2000': ['מעיין 2000', 'Maayan 2000'], 'shuk-hayir': ['שוק העיר', 'Shuk Hayir'],
  'zolvebegadol': ['זול ובגדול', 'Zol Vebegadol'], 'ktshivuk': ['קי טי יבוא ושיווק', 'KT Import & Marketing'],
  'shefabirkathashem': ['שפע ברכת השם', 'Shefa Birkat Hashem'], 'superbareket': ['סופר ברקת', 'Super Bareket'],
  'ramilevy': ['רמי לוי', 'Rami Levy'], 'osherad': ['אושר עד', 'Osher Ad'], 'tivtaam': ['טיב טעם', 'Tiv Taam'], 'keshet': ['קשת טעמים', 'Keshet Teamim'],
  'freshmarket': ['פרש מרקט', 'Fresh Market'], 'doralon': ['דור אלון', 'Dor Alon'], 'yohananof': ['יוחננוף', 'Yochananof'],
};
export const chainName = k => (CHAINS[k] ? tr(...CHAINS[k]) : k);
export const shekel = v => `₪${Number(v).toFixed(2).replace(/\.00$/, '')}`;
// מחירים ישנים לא מוצגים: עדיף בלי מחיר מאשר מחיר שכבר לא נכון
export function freshPrices(p) {
  if (!p || !/^\d{4}-\d{2}-\d{2}$/.test(p.date) || !p.rows || !p.rows.length) return false;
  return (Date.now() - new Date(`${p.date}T00:00:00`).getTime()) / 864e5 < 7;
}
export const priceDate = p => p.date.split('-').reverse().join('.');

export function pricesHTML(p) {
  if (!freshPrices(p)) return '';
  const dd = p.date.split('-').reverse().join('.');
  const best = p.rows[0];
  const stores = p.rows.reduce((a, r) => a + r[3], 0);
  const cell = (lo, hi) => `<bdi dir="ltr">${lo === hi ? shekel(lo) : `${shekel(lo)}–${shekel(hi)}`}</bdi>`;
  const rows = p.rows.map(([ch, lo, hi, n], i) => `<tr${i === 0 && p.rows.length > 1 ? ' class="price-best"' : ''}><th scope="row">${escapeHtml(chainName(ch))}</th><td>${cell(lo, hi)}</td><td class="muted small">${n === 1 ? tr('סניף אחד', '1 store') : tr(`${n} סניפים`, `${n} stores`)}</td></tr>`).join('');
  return `<section class="price-box" aria-labelledby="price-h">
    <h2 id="price-h" class="price-title">${tr('השוואת מחירים ברשתות', 'Compare prices at the chains')}</h2>
    <p class="price-lead">${p.rows.length > 1
      ? tr(`המחיר הנמוך ביותר שמצאנו: <strong>${cell(best[1], best[1])}</strong> ב<strong>${escapeHtml(chainName(best[0]))}</strong>`, `Lowest price we found: <strong>${cell(best[1], best[1])}</strong> at <strong>${escapeHtml(chainName(best[0]))}</strong>`)
      : tr(`ב${escapeHtml(chainName(best[0]))}: <strong>${cell(best[1], best[2])}</strong>`, `At ${escapeHtml(chainName(best[0]))}: <strong>${cell(best[1], best[2])}</strong>`)}</p>
    <table class="price-table"><tbody>${rows}</tbody></table>
    <p class="muted small">${tr(`המחירים הרגילים מקובצי המחירים שהרשתות מפרסמות לפי חוק, ב-${stores} סניפים שנבדקו ב-${dd}. לא כל הסניפים והרשתות נבדקו, והמחיר בסניף שלכם עשוי להיות שונה. לא כולל מבצעים, הנחות מועדון או דמי משלוח.`, `Regular prices from the price files the chains publish by law, in ${stores} stores checked on ${dd}. Not every store or chain was checked, and the price at your store may differ. Excludes promotions, club discounts and delivery fees.`)}</p>
  </section>`;
}
