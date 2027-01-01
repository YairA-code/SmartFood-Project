// ============================================================
// Tavitly — ציון 0–100 אחיד לכל מוצר
// אותו ציון לכל אחד: בלי התאמה אישית ובלי המלצה רפואית.
// הציון נגזר רק ממה שכתוב על האריזה ומקריטריונים רשמיים:
//   1. דרגת העיבוד (NOVA) וסמני העיבוד התעשייתי ברשימת הרכיבים
//   2. חומרים שמסומנים כבעייתיים במילון הרכיבים (לפי עמדת רשויות המזון)
//   3. ערכים שעוברים את סף הסימון האדום של משרד הבריאות (סוכר, נתרן, שומן רווי)
// כל הורדה מוצגת למשתמש ב"איך מחושב הציון", כדי שהכול יהיה שקוף.
// מידע כללי, לא ייעוץ תזונתי.
// ============================================================

import { escapeHtml } from './utils.js?v=212';
import { tr, loc } from './i18n.js?v=212';
import { highNutrients, sugarMismatch, num, isLiquid } from './nutrition.js?v=212';

// ציון העיבוד הפנימי (1 עד 10) → נקודת הפתיחה של הציון
const BASE = { 1: 100, 2: 95, 3: 80, 4: 74, 5: 68, 6: 55, 7: 50, 8: 45, 9: 40, 10: 35 };
const DANGER_EACH = 8, DANGER_MAX = 16;
const RED_EACH = 12;
// שומן כולל: בישראל אין לו סימון אדום, ולכן משתמשים בסף "גבוה" של סימון הרמזור הבריטי (FSA)
const FAT_HIGH = 17.5, FAT_HIGH_LIQUID = 8.75, FAT_EACH = 6;
const RED_NAME = { sugar: ['סוכר', 'sugar'], na: ['נתרן', 'sodium'], sat: ['שומן רווי', 'saturated fat'] };

// סוכר חופשי כרכיב הראשון. "רכז רימונים" הוא מיץ שאידו ממנו את המים
export const FREE_SUGAR = /^(?:(?:מיוצר מקנה|קנה|אבקת|גבישי) ?סוכר|סוכר|סירופ|דבש|סילאן|מולסה|גלוקוז|פרוקטוז|דקסטרוז|מייפל|(?:צמח )?אגבה|(?:מיץ )?רכז (?:מיץ )?(?:רימונים|ענבים|תמרים|תפוחים))(?![א-ת])/;

const short = n => String(n || '').replace(/\s*\(.*\)$/, '');

// מוצרים שהחוק לא מחייב בטבלת ערכים (תקנות הסימון התזונתי, תשע"ח-2017, תקנה 3(ב)): מים, תבלין, קפה, תה,
// צמח מיובש לחליטה ושמרים. רק כשכל הרכיבים כאלה: "קפה עם סוכר" או תערובת עם תוספים לא נכללים
const EXEMPT_ITEM = /^(?:100 ?(?:%|אחוז) ?)?(?:קפה|פולי קפה|תה (?:שחור|ירוק|לבן)|תה$|מים(?: |$)|מי עדן|שמרים|שמרי )/;
export const tableExempt = items => items.length > 0 && items.every(i => {
  const n = String(i.name || '').trim();
  // עשבים שנמכרים בדרך כלל טריים: לא ברור שהם "תבלין" לפי התקנה
  if (/^(?:עלי )?(?:כוסברה|שמיר|פטרוזיל|עירית|למון גראס|בזיליקום|קורנית|נענע)[א-ת]*$/.test(n)) return false;
  return !/טרי(?:ים|ות|ה)?(?![א-ת])|סוכר|חלב|טעם|תמצית/.test(n) && ['whole', 'culinary', 'processed'].includes(i.nova)
    && (['תבלין', 'עשבי תיבול'].includes(i.type) || EXEMPT_ITEM.test(n));
});
export const noTableText = sc => sc.alcohol
  ? tr('במשקה אלכוהולי החוק מחייב לציין רק את הקלוריות, ולכן בדרך כלל אין על הבקבוק טבלת ערכים מלאה.', 'For alcoholic drinks the law only requires calories, so there is usually no full nutrition table on the bottle.')
  : sc.exempt
    ? tr('קפה, תה, חליטות, תבלינים, שמרים ומים פטורים בחוק מטבלת ערכים תזונתיים, ולכן בדרך כלל אין טבלה כזאת על האריזה.', 'Coffee, tea, herbal infusions, spices, yeast and water are exempt by law from a nutrition table, so there is usually none on the package.')
    : tr('אין לנו טבלת ערכים תזונתיים למוצר הזה, ולכן הציון מבוסס על רשימת הרכיבים בלבד.', "We don't have a nutrition table for this product, so the score is based on the ingredient list only.");

// items: רכיבים מנותחים, nova: תוצאת הסיווג, processing: ציון העיבוד 1–10,
// nutrition: טבלת הערכים (אם יש). מחזיר { value, band, parts, hasNutrition }
export function tavScore({ items = [], nova, processing, nutrition = null, alcohol = false }) {
  // משקה אלכוהולי לא מקבל ציון: ציון שנגזר מהרכיבים היה יכול להציג יין או בירה כבחירה "מצוינת"
  if (alcohol) return { value: null, band: 'none', parts: [], alcohol: true, hasNutrition: !!(nutrition && Array.isArray(nutrition.r) && nutrition.r.length) };
  const parts = [];
  const g = nova ? nova.group : 4;
  const s = Math.max(1, Math.min(10, processing || 1));
  let value = BASE[s];
  if (value < 100) parts.push({ delta: value - 100, text: tr(`דרגת עיבוד NOVA ${g}${nova && nova.markers && nova.markers.length ? ` (${nova.markers.length === 1 ? 'רכיב אחד' : nova.markers.length + ' רכיבים'} של עיבוד תעשייתי)` : ''}`, `Processing level NOVA ${g}${nova && nova.markers && nova.markers.length ? ` (${nova.markers.length} industrial-processing ${nova.markers.length === 1 ? 'ingredient' : 'ingredients'})` : ''}`) });

  // ב-NOVA 4 רכיב בעייתי כבר נספר בציון העיבוד; בשאר הדרגות מורידים עליו כאן
  const seen = new Set();
  const danger = items.filter(i => i.risk === 'danger' && !seen.has(i.key || i.name) && seen.add(i.key || i.name));
  if (g === 4 && danger.length && parts.length) {
    parts[0].text += tr(`, כולל רכיב בעייתי: ${danger.slice(0, 2).map(i => short(i.name || i.key)).join(', ')}`, `, including a problematic ingredient: ${danger.slice(0, 2).map(i => short(loc(i.name || i.key))).join(', ')}`);
  }
  if (g < 4) {
    if (danger.length) {
      const d = Math.min(DANGER_MAX, danger.length * DANGER_EACH);
      value -= d;
      parts.push({ delta: -d, text: tr(`רכיב בעייתי: ${danger.slice(0, 2).map(i => short(i.name || i.key)).join(', ')}`, `Problematic ingredient: ${danger.slice(0, 2).map(i => short(loc(i.name || i.key))).join(', ')}`) });
    }
  }

  // שורה או שתיים אינן טבלה: אסור שהציון ייראה כאילו הוא מבוסס גם על ערכים שאין לנו
  const hasNutrition = !!(nutrition && Array.isArray(nutrition.r) && nutrition.r.length >= 2);
  // רשימה שלא מסבירה את הסוכר שבטבלה (כנראה חלקית): הטבלה קובעת גם במזון "טבעי"
  const doubt = hasNutrition && sugarMismatch(nutrition, items.map(i => i.name || i.key || ''));
  if (doubt && value > BASE[5]) {
    parts.push({ delta: BASE[5] - value, text: tr('רשימת הרכיבים כנראה חלקית (יש בטבלה סוכר שלא מופיע ברשימה)', 'The ingredient list is probably incomplete (the table shows sugar the list doesn’t explain)') });
    value = BASE[5];
  }
  // משקה עם הרבה סוכר, גם טבעי (כמו מיץ סחוט): לפי ארגון הבריאות העולמי זה "סוכר חופשי"
  const sweetDrink = hasNutrition && isLiquid(nutrition) && highNutrients(nutrition).includes('sugar');
  if (sweetDrink && value > BASE[3]) {
    parts.push({ delta: BASE[3] - value, text: tr('משקה עם הרבה סוכר, גם אם טבעי ("סוכר חופשי" לפי ארגון הבריאות העולמי)', 'A drink high in sugar, even if natural ("free sugar" per the WHO)') });
    value = BASE[3];
  }
  // המוצר הוא בעצמו סוכר (סוכר, דבש, סילאן, מייפל) או מלח: רכיב יחיד ופשוט, אבל לא בחירה "מצוינת"
  const first = String((items[0] && (items[0].name || items[0].key)) || '').replace(/^[^א-ת]+/, '');
  const syrup = items.some(i => i.syrup) || (g < 4 && FREE_SUGAR.test(first));
  const salt = !syrup && g < 4 && /^מלח(?! לימון)(?![א-ת])/.test(first);
  if ((syrup || salt) && value > BASE[6]) {
    parts.push({ delta: BASE[6] - value, text: syrup
      ? tr('הרכיב העיקרי הוא סוכר חופשי (כמו סוכר, דבש, סילאן או סירופ). ארגון הבריאות העולמי ממליץ להגביל אותו', 'The main ingredient is free sugar (such as sugar, honey, date syrup or maple). The WHO recommends limiting it')
      : tr('הרכיב העיקרי הוא מלח. ארגון הבריאות העולמי ממליץ להגביל אותו', 'The main ingredient is salt. The WHO recommends limiting it') });
    value = BASE[6];
  }
  if (hasNutrition && (g > 1 || doubt || sweetDrink || syrup)) {
    for (const k of highNutrients(nutrition)) {
      if (!RED_NAME[k] || (syrup && k === 'sugar') || (salt && k === 'na')) continue; // כבר ירד למעלה
      value -= RED_EACH;
      parts.push({ delta: -RED_EACH, text: tr(`סימון אדום: הרבה ${RED_NAME[k][0]}`, `Red label: high in ${RED_NAME[k][1]}`) });
    }
    const fatRow = nutrition.r.find(([n]) => String(n).trim() === 'שומנים');
    const liquid = isLiquid(nutrition);
    if (fatRow && !/פחות/.test(String(fatRow[1])) && num(fatRow[1]) > (liquid ? FAT_HIGH_LIQUID : FAT_HIGH)) {
      value -= FAT_EACH;
      parts.push({ delta: -FAT_EACH, text: tr('הרבה שומן (לפי הסף של סימון הרמזור הבריטי)', 'High in fat (by the UK traffic-light threshold)') });
    }
  }

  value = Math.max(0, Math.min(100, Math.round(value)));
  const band = value >= 80 ? 'great' : value >= 60 ? 'good' : value >= 40 ? 'fair' : 'poor';
  return { value, band, parts, hasNutrition, exempt: !hasNutrition && tableExempt(items) };
}

export const BAND = {
  great: { he: 'מצוין', en: 'Excellent', cls: 'score-low' },
  good: { he: 'טוב', en: 'Good', cls: 'score-low' },
  fair: { he: 'בינוני', en: 'Fair', cls: 'score-mid' },
  poor: { he: 'נמוך', en: 'Low', cls: 'score-high' },
};
export const bandName = b => tr(BAND[b].he, BAND[b].en);

const C = 2 * Math.PI * 54;
export function scoreGaugeHTML(sc, small = false) {
  if (sc.value == null) return `
    <div class="tav-score no-score" id="tav-score"><strong>${tr('בלי ציון', 'No score')}</strong><span>${tr('משקה אלכוהולי', 'Alcoholic drink')}</span></div>`;
  const b = BAND[sc.band];
  return `
    <div class="gauge tav-score ${small ? 'small' : ''} ${b.cls}" id="tav-score" aria-label="${tr(`ציון Tavitly ${sc.value} מתוך 100, ${b.he}`, `Tavitly score ${sc.value} out of 100, ${b.en}`)}">
      <svg viewBox="0 0 120 120" class="gauge-svg" aria-hidden="true">
        <circle class="gauge-bg" cx="60" cy="60" r="54"/>
        <circle class="gauge-fill" cx="60" cy="60" r="54" style="stroke-dasharray:${C};stroke-dashoffset:${C * (1 - sc.value / 100)}"/>
      </svg>
      <div class="gauge-center${sc.value >= 100 ? ' is-full' : ''}"><span class="gauge-number">${sc.value}</span><span class="gauge-max">/100</span></div>
      <span class="gauge-label">${tr('ציון Tavitly', 'Tavitly score')} · <strong>${bandName(sc.band)}</strong></span>
    </div>`;
}

// "איך מחושב הציון": כל הורדה בשורה משלה
export const NO_SCORE = () => tr('לא נותנים ציון למשקאות אלכוהוליים. הציון נגזר מרשימת הרכיבים ומדרגת העיבוד, והוא לא מודד את ההשפעה של האלכוהול עצמו.', 'We don’t score alcoholic drinks. The score comes from the ingredient list and the processing level, and it doesn’t measure the effect of the alcohol itself.');
export const ALCO_LIST = () => tr('בחלק מהמשקאות האלכוהוליים מופיעים אצל המקור רק חומרים משמרים ואלרגנים, ולא רשימת רכיבים מלאה.', 'For some alcoholic drinks the source lists only preservatives and allergens, not a full ingredient list.');
export function scoreExplainHTML(sc) {
  if (sc.value == null) return `
    <details class="score-explain" id="score-explain">
      <summary>${tr('למה אין ציון?', 'Why is there no score?')}</summary>
      <p>${NO_SCORE()}</p>
      <p class="muted small">${ALCO_LIST()}</p>
      ${sc.hasNutrition ? '' : `<p class="muted small">${noTableText(sc)}</p>`}
    </details>`;
  const rows = sc.parts.length
    ? sc.parts.map(p => `<li><span class="score-delta">${p.delta}</span> ${escapeHtml(p.text)}</li>`).join('')
    : `<li>${tr('לא נמצא שום דבר שמוריד מהציון.', 'Nothing was found that lowers the score.')}</li>`;
  return `
    <details class="score-explain" id="score-explain">
      <summary>${tr('איך מחושב הציון?', 'How is the score calculated?')}</summary>
      <p>${tr('כל מוצר מתחיל ב-100 נקודות. מורידים נקודות לפי דרגת העיבוד, לפי חומרים שמסומנים אצלנו כבעייתיים, ולפי ערכים שעוברים את סף הסימון האדום של משרד הבריאות (ולשומן, שאין לו סימון אדום בישראל, את הסף של סימון הרמזור הבריטי). מוצר שהרכיב העיקרי שלו הוא סוכר או מלח לא מקבל יותר מ-55. הציון זהה לכל אחד, והוא מבוסס רק על מה שכתוב על האריזה.', 'Every product starts at 100 points. Points are deducted for the processing level, for substances we mark as problematic, and for values above the Israeli Ministry of Health red-label threshold (and, for fat, which has no Israeli red label, the UK traffic-light threshold). A product whose main ingredient is sugar or salt can’t score above 55. The score is the same for everyone and is based only on what is written on the package.')}</p>
      <ul class="score-parts">${rows}</ul>
      ${sc.hasNutrition ? '' : `<p class="muted small">${noTableText(sc)}</p>`}
      <p class="muted small">${tr('80 ומעלה: מצוין · 60–79: טוב · 40–59: בינוני · מתחת ל-40: נמוך. מידע כללי, לא ייעוץ תזונתי או רפואי.', '80+: excellent · 60–79: good · 40–59: fair · below 40: low. General information, not nutritional or medical advice.')}</p>
    </details>`;
}
