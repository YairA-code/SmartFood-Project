// ============================================================
// Tavitly — טבלת ערכים תזונתיים
// מקבלת ערכים ל-100 גרם (מדף המוצר בשופרסל אונליין, או מ-Open Food Facts)
// ומציגה אותם בסדר של הטבלה שעל האריזה, עם סימון כמותי עדין לנתרן, סוכר
// ושומן רווי לפי הספים של הסימון האדום בישראל. מידע כללי, לא ייעוץ תזונתי.
// ============================================================

import { escapeHtml } from './utils.js?v=212';
import { tr } from './i18n.js?v=212';
import { additivesOnly } from './alcohol.js?v=212';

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
  ['ברזל', 'iron', 'Iron', false],
  ['אשלגן', 'k', 'Potassium', false],
  ['ויטמין C', 'vitc', 'Vitamin C', false],
];
const ALIAS = { 'D ויטמין': 'ויטמין D', 'סיבים': 'סיבים תזונתיים', 'סוכרים': 'סוכרים מתוך פחמימות', 'שומן רווי': 'מתוכם שומן רווי', 'שומן טרנס': 'חומצות שומן טרנס' };
const UNIT_EN = { 'גרם': 'g', 'מג': 'mg', 'מ"ג': 'mg', 'מקג': 'mcg', 'קל': 'kcal', 'קלוריות': 'kcal' };
const UNIT_HE = { 'קל': 'קק״ל', 'מג': 'מ״ג', 'מקג': 'מק״ג' };

// ספים לסימון אדום ל-100 גרם במוצר מוצק, ול-100 מ״ל במשקה: תקנה 5 לתקנות הגנה על בריאות הציבור (מזון) (סימון תזונתי).
// הסימון חל על כמות *העולה על* הסף. (500 מ״ג נתרן ו-5 גרם שומן רווי היו ספי המעבר, רק לשנת 2020)
const HIGH = { na: 400, sugar: 10, sat: 4 };
const HIGH_LIQUID = { na: 300, sugar: 5, sat: 3 };

// "5,600" הוא 5600 (פסיק של אלפים), ו-"0,5" הוא 0.5 (פסיק עשרוני)
export const num = v => {
  const m = String(v).replace(/(^|\D)([1-9]\d{0,2}),(\d{3})(?!\d)/, '$1$2$3').replace(',', '.').match(/\d+(\.\d+)?/);
  return m ? Number(m[0]) : NaN;
};

// נוזל נבדק לפי סף אחר. v.l נקבע במיזוג (quality.py): 1 = משקה, גם כשהרשת כתבה "100 גרם"; 0 = חלב רגיל, שהסוכר בו הוא לקטוז טבעי
export const isLiquid = v => (v.l === 0 ? false : v.l === 1 || /מ["״']{0,2}ל(?![א-ת])|ml/i.test(String(v.p || '')));
// הספים הם ל-100. כוס או בקבוק של משקה גדולים מ-100 מ"ל, ולכן טבלה "למנה" של משקה אי אפשר להשוות אליהם.
// מנה של מזון מוצק קטנה בדרך כלל מ-100 גרם, ומי שעובר את הסף כבר במנה אחת בוודאי עובר אותו ב-100 גרם
const per100 = v => !v.p || /100/.test(String(v.p)) || v.l === undefined;

// אילו ערכים עוברים את סף הסימון האדום: ['sugar', 'na', 'sat']
export function highNutrients(v) {
  if (!v || v.f || !Array.isArray(v.r) || !per100(v)) return [];
  const th = isLiquid(v) ? HIGH_LIQUID : HIGH;
  const keyOf = new Map(ROWS.map(row => [row[0], row[1]]));
  const out = new Set();
  for (const [name, val] of v.r) {
    const key = keyOf.get(ALIAS[name] || String(name).trim());
    if (key && th[key] && !/פחות/.test(String(val)) && num(val) > th[key]) out.add(key);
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

// הטבלה והרכיבים סותרים: הרבה נתרן בטבלה, אבל ברשימת הרכיבים אין שום מקור של מלח
// (למשל "100% בוטנים" עם 670 מ"ג נתרן). אחד מהשניים שגוי אצל המקור, ואנחנו לא יודעים איזה,
// ולכן מציגים את שניהם כמו שהם, עם הערה גלויה. סף: 300 מ"ג ל-100
const SALTY = /מלח|מלוח|נתרן|סודיום|sodium|salt|סויה|גבינ|E ?-?\d{3}|גלוטמט|ביקרבונט|סודה|אבקת אפי|תרכיז|ציר|מרק|רוטב|חמוץ|כבוש|מעושן|נקניק|פוספט|ציטרט|אלגינט|ניטר|בנזואט|אסקורבט|אצות|ספירולינה|דג|טונה|סרדינ|אנשובי|זית|חלב|ביצ|שמרים|מחמצת|לחם|קמח|פירורי|תבלין|תיבול|מינרל|מי ים|טעם וריח|מייצב|מווסת|חומר משמר|מתחלב|מסמיך/i;
export function sodiumMismatch(v, ingredients) {
  const text = Array.isArray(ingredients) ? ingredients.join(', ') : String(ingredients || '');
  if (!v || !Array.isArray(v.r) || !text.trim() || SALTY.test(text)) return 0;
  for (const [name, val, unit] of v.r) {
    if (!/^נתרן/.test(String(name).trim()) || /פחות/.test(String(val))) continue;
    let n = num(val);
    if (/^גר/.test(String(unit || '').trim())) n *= 1000;
    return n >= 300 ? n : 0;
  }
  return 0;
}

// כנ"ל לסוכר: הרבה סוכר בטבלה (15 גרם ל-100 גרם, 8 במשקה), אבל ברשימת הרכיבים אין שום מקור של סוכר
// (למשל "פקאן" בלבד, כשעל האריזה כתוב "אגוזי פקאן, סוכר, שמן, דבש"). כנראה הרשימה אצל המקור חלקית,
// ולכן לא נותנים למוצר כזה ציון של "מזון טבעי" רק לפי הרשימה.
const SWEET = /סוכר|דבש|סילאן|סירופ|גלוקוז|פרוקטוז|דקסטרוז|מלטוז|מלטודקסטרין|לקטוז|חלב|גבינ|יוגורט|שמנת|לבן|מלבי|פודינג|פרי|פירות|מיץ|רכז|תמר|צימוק|ענב|תאנ|משמש|שזיף|חמוצי|דובדבן|תות|בננ|תפוח|תפו"ע|תפוז|אגס|מנגו|אננס|קוקוס|פיטאיה|חרוב|ריבה|קונפיטורה|ממרח|שוקולד|קקאו|קרמל|ממתיק|סטיביה|סוכרלוז|אספרטם|מולסה|אגבה|מייפל|לפת|סלק|גזר|בטטה|תירס|בצל|שום|עגבני|דלעת|כרוב|ירקות|עולש|ציקור|אגוזי נמר|E ?-?9\d\d|sugar|honey|syrup|fruit|juice|milk|ליקר|יין|בירה|ופל|עוגי|ביסקוויט|מאפה|גרנולה|מוזלי|קרם|מילוי|ציפוי|טעם|תמצית|וניל|מתוק|מסוכר|ממותק|פטל|אוכמנ|לימון|ליים|אשכולית|פסיפלורה|גויאבה|פפאיה|קיווי|רימון|אפרסק|נקטרינ|מלון|אבטיח|גוג|ג.לי|ממתק|סוכרי|פונדנט|מרציפן|נוגט|חלבה|ערמונ|אינולין|פוליד|מלטיטול|סורביטול|קסיליטול|אריתריטול|איזומלט/i;
export function sugarMismatch(v, ingredients) {
  const text = Array.isArray(ingredients) ? ingredients.join(', ') : String(ingredients || '');
  if (!v || !Array.isArray(v.r) || !text.trim() || SWEET.test(text)) return 0;
  const liquid = isLiquid(v);
  for (const [name, val] of v.r) {
    if (!/^סוכרים/.test(String(name).trim()) || /פחות/.test(String(val))) continue;
    const n = num(val);
    return n >= (liquid ? 8 : 15) ? n : 0;
  }
  return 0;
}

// אגוז, בוטן או שומשום שמופיע בשם המוצר ולא מופיע ברשימת הרכיבים. לרוב זה רק חומר טעם ("קפה בטעם אגוזי לוז"),
// אבל לפעמים הרשימה אצל המקור חלקית, ומי שאלרגי צריך לדעת את זה.
const PRE = '(?:^|[^א-ת])[ובהלטמ]?';
const NUTS = [
  ['שקדים', 'almonds', 'שקד(?!יה|י מרק| תבור)', /שקד/], ['אגוזי לוז', 'hazelnuts', 'לוז(?![א-ת])', /לוז/], ['פיסטוק', 'pistachio', 'פיסטו?ק', /פיסט/],
  ['פקאן', 'pecans', 'פקא?ן', /פקא?ן/], ['קשיו', 'cashews', 'קשיו', /קשיו/], ['אגוזי מלך', 'walnuts', 'אגוזי? מלך', /מלך/],
  ['בוטנים', 'peanuts', 'בוטנ|בוטן', /בוטנ|בוטן/], ['שומשום', 'sesame', 'שומשום|טחינה', /שומשו|סומסו|טחינ|חלוו|חלבה/],
].map(([he, en, inName, inList]) => ({ he, en, inName: new RegExp(PRE + '(?:' + inName + ')'), inList }));
// "תבלין לטחינה" הוא לא טחינה, ולכן בלי האות ל לפני המילה
NUTS[NUTS.length - 1].inName = /(?:^|[^א-ת])(?:[ובהלטמ]?שומשום|[ובהטמ]?(?:טחינה|חלווה|חלבה)(?![א-ת]|.*חמני))/;
export function nutGap(name, ingredients) {
  const text = Array.isArray(ingredients) ? ingredients.join(', ') : String(ingredients || '');
  if (!name || !text.trim()) return [];
  // "אגוזים" בלי פירוט מכסה כל אגוז, אבל לא בוטנים ושומשום
  const anyNut = /אגוזים|אגוזי עץ/.test(text);
  return NUTS.filter(n => n.inName.test(name) && !n.inList.test(text) && !(anyNut && !/peanuts|sesame/.test(n.en)));
}
// יין או משקה חריף שהמקור רושם בו רק תוסף: אומרים שהרשימה חלקית
export function partialListHTML(name, items) {
  if (!additivesOnly(name, items)) return '';
  return `<p class="nutri-mismatch" role="note"><strong>${tr('הרשימה חלקית.', 'This list is partial.')}</strong> ${tr('המקור מציין כאן רק תוספים (כמו חומר משמר או צבע), ולא את כל מה שיש במשקה.', 'The source lists only additives here (such as a preservative or colouring), not everything in the drink.')}</p>`;
}

export function nutGapHTML(name, ingredients) {
  const gap = nutGap(name, ingredients);
  if (!gap.length) return '';
  const he = gap.map(n => n.he).join(', '), en = gap.map(n => n.en).join(', ');
  return `<p class="nutri-mismatch" role="note"><strong>${tr(`שימו לב, אלרגיים: בשם המוצר מופיע ${he}, אבל לא ברשימת הרכיבים שבידינו.`, `Allergy note: the product name mentions ${en}, but our ingredient list doesn’t.`)}</strong> ${tr('ייתכן שזה רק חומר טעם, וייתכן שהרשימה חלקית. בדקו את סימון האלרגנים שעל האריזה.', 'It may be only a flavoring, or the list may be incomplete. Check the allergen statement on the package.')}</p>`;
}

// "דיאט" בשם, אבל יש הרבה סוכר בטבלה (סירופים לדילול). לסוכרתיים זה חשוב, ולכן אומרים את זה בגלוי
export function dietSugarHTML(name, v, ingredients) {
  if (!/(?:^|[^א-ת])דיאט(?![א-ת])/.test(String(name || '')) || !v || !Array.isArray(v.r)) return '';
  const row = v.r.find(([n]) => /^סוכרים/.test(String(n).trim()));
  const n = row && !/פחות/.test(String(row[1])) ? num(row[1]) : 0;
  if (!(n >= 10) || !/סוכר(?!לוז)/.test(String(ingredients || ''))) return '';
  return `<p class="nutri-mismatch" role="note"><strong>${tr('שימו לב: בשם כתוב "דיאט", אבל יש במוצר סוכר.', 'Note: the name says "diet", but the product contains sugar.')}</strong> ${tr(`לפי הטבלה יש בו ${n} גרם סוכרים ל-100, לפני דילול. כדאי לבדוק על האריזה.`, `The table lists ${n} g of sugars per 100, before diluting. Check the package.`)}</p>`;
}

// "טבעוני" או "מן הצומח" בשם, אבל ברשימה יש ביצים, חלב, דבש או ג'לטין. לפי התווית בלבד, ובלי מה ש"עלול להכיל"
const ANIMAL = [['ביצים', 'eggs', /(?:^|[^א-ת])(?:ביצים|ביצה)(?![א-ת])/], ['חלב', 'milk', /אבקת חלב|חלב (?:פרה|בקר|מפוסטר|מלא|כחוש)|אבקת מי גבינה|קזאין/], ['דבש', 'honey', /(?:^|[^א-ת])דבש(?![א-ת])/], ["ג'לטין", 'gelatin', /ג'?לטין/]];
export function animalInVegan(name, ingredients) {
  if (!/טבעוני|מן הצומח/.test(String(name || ''))) return [];
  const text = String(ingredients || '').split(/עלול|עשוי|יכול להכיל/)[0].replace(/(?:ללא|נטול|תחליף|אינו מכיל|לא מכיל|בטעם)\s+[^,.()]+/g, ' ');
  return ANIMAL.filter(a => a[2].test(text));
}
export function veganGapHTML(name, ingredients) {
  const found = animalInVegan(name, ingredients);
  if (!found.length) return '';
  return `<p class="nutri-mismatch" role="note"><strong>${tr(`שימו לב, טבעונים: ברשימת הרכיבים מופיע ${found.map(a => a[0]).join(', ')}.`, `Note for vegans: the ingredient list includes ${found.map(a => a[1]).join(', ')}.`)}</strong> ${tr('"מן הצומח" בשם לא תמיד אומר טבעוני. כדאי לבדוק על האריזה.', '"Plant-based" in the name doesn’t always mean vegan. Check the package.')}</p>`;
}

// טבלה כללית: אומרים בדיוק מאיפה היא, ושהיא לא מהאריזה הזו
const generalNote = v => tr(`ערכים כלליים של "${escapeHtml(v.m)}" ממאגר התזונה הלאומי של משרד הבריאות, ולא מהאריזה הזו. ${v.a ? 'הקלוריות משתנות לפי אחוז האלכוהול.' : 'במוצר עצמו ייתכנו הבדלים קטנים.'}`, `General values for "${escapeHtml(v.m)}" from the Israeli Ministry of Health national nutrition database, not from this package. ${v.a ? 'Calories vary with the alcohol content.' : 'The product itself may differ slightly.'}`) + ` <a href="https://data.gov.il/dataset/nutrition-database" target="_blank" rel="noopener noreferrer">${tr('למאגר', 'Database')}</a>`;

export function nutritionHTML(v, ingredients) {
  if (!v || !Array.isArray(v.r) || !v.r.length) return '';
  const known = new Map(ROWS.map((row, i) => [row[0], i]));
  const rows = v.r
    .map(([name, val, unit]) => [ALIAS[name] || String(name).trim(), String(val).trim(), String(unit || '').trim()])
    .filter(([name, val]) => name && val)
    .sort((a, b) => (known.has(a[0]) ? known.get(a[0]) : 99) - (known.has(b[0]) ? known.get(b[0]) : 99));
  if (!rows.length) return '';
  // המקור כותב לפעמים "ל-100 גרם" (הקידומת מתווספת כאן שוב) או חותך את סוף הטקסט
  const per = String(v.p || '100 גרם').replace(/^ל[-\s]*(?=\d)/, '').replace(/לפני בי$/, 'לפני בישול').replace(/לאחר סי$/, 'לאחר סינון').replace(/תערובת יבש$/, 'תערובת יבשה');
  const th = v.f || !per100(v) ? {} : isLiquid(v) ? HIGH_LIQUID : HIGH;
  const flags = [];
  const mismatch = sodiumMismatch(v, ingredients);
  const sweetGap = sugarMismatch(v, ingredients);
  const body = rows.map(([name, val, unit]) => {
    const def = known.has(name) ? ROWS[known.get(name)] : null;
    const key = def && def[1];
    const high = key && th[key] && !/פחות/.test(val) && num(val) > th[key];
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
        ${v.s === 'moh' ? `<span class="nutri-general">${tr('ערכים כלליים', 'General values')}</span>` : ''}<span class="nutri-per">${tr(`ל-${escapeHtml(per)}`, `per ${escapeHtml(per.replace('גרם', 'g').replace('(כנראה אחרי בישול)', '(probably after cooking)').replace('מ"ל', 'ml').replace('מל', 'ml'))}`)}</span>
      </div>
      ${mismatch ? `<p class="nutri-mismatch" role="note"><strong>${tr('שימו לב: הטבלה והרכיבים לא מתיישבים.', 'Note: the table and the ingredients don’t match.')}</strong> ${tr(`בטבלה ${Math.round(mismatch).toLocaleString('he-IL')} מ״ג נתרן, אבל ברשימת הרכיבים אין מלח או רכיב מלוח. כך זה מופיע אצל המקור, ואחד מהשניים כנראה שגוי. כדאי לבדוק על האריזה.`, `The table shows ${Math.round(mismatch).toLocaleString('en-US')} mg of sodium, but the ingredient list has no salt or salty ingredient. That is how the source lists it, and one of the two is probably wrong. Check the package.`)}</p>` : ''}
      ${sweetGap ? `<p class="nutri-mismatch" role="note"><strong>${tr('שימו לב: הטבלה והרכיבים לא מתיישבים.', 'Note: the table and the ingredients don’t match.')}</strong> ${tr(`בטבלה ${sweetGap.toLocaleString('he-IL')} גרם סוכרים, אבל ברשימת הרכיבים אין סוכר או רכיב מתוק. כנראה שהרשימה אצל המקור חלקית. כדאי לבדוק על האריזה.`, `The table shows ${sweetGap.toLocaleString('en-US')} g of sugars, but the ingredient list has no sugar or sweet ingredient. The source’s list is probably incomplete. Check the package.`)}</p>` : ''}
      ${flags.length ? `<div class="nutri-badges" role="note" aria-label="${tr('כמות גבוהה לפי הסף של הסימון האדום', 'High by the red-label threshold')}">${flags.map(f => `<span class="red-badge"><small>${tr('גבוה ב', 'High in')}</small>${escapeHtml(f)}</span>`).join('')}<span class="red-badge-note">${tr('לפי הסף של הסימון האדום', 'By the red-label threshold')}</span></div>` : ''}
      <table class="nutri-table"><tbody>${body}</tbody></table>
      <p class="nutri-src">${v.s === 'moh' ? generalNote(v) : v.off ? `${tr('לפי המאגר הפתוח', 'From the open database')} <a href="https://world.openfoodfacts.org/" target="_blank" rel="noopener noreferrer">Open Food Facts</a> ${tr('(רישיון ODbL)', '(ODbL license)')}` : v.s === 'label' ? tr('כפי שמופיע על האריזה (צילום תווית)', 'As printed on the package (label photo)') : v.s === 'ramilevy' ? tr('כפי שמופיע ברמי לוי אונליין (נתוני היצרן)', 'As shown on Rami Levy Online (manufacturer data)') : v.s === 'hazihinam' ? tr('כפי שמופיע בדף המוצר בחצי חינם אונליין (נתוני היצרן)', 'As shown on the product page at Hazi Hinam Online (manufacturer data)') : v.s === 'tivtaam' ? tr('כפי שמופיע בדף המוצר בטיב טעם אונליין (נתוני היצרן)', 'As shown on the product page at Tiv Taam Online (manufacturer data)') : v.s === 'freshmarket' ? tr('כפי שמופיע בדף המוצר בפרש מרקט אונליין (נתוני היצרן)', 'As shown on the product page at Fresh Market Online (manufacturer data)') : v.s === 'superdosh' ? tr('כפי שמופיע בדף המוצר בסופר דוש אונליין (נתוני היצרן)', 'As shown on the product page at Super Dosh Online (manufacturer data)') : v.s === 'yuda' ? tr('כפי שמופיע בדף המוצר בסופר יודה אונליין (נתוני היצרן)', 'As shown on the product page at Super Yuda Online (manufacturer data)'): v.s === 'victory' ? tr('כפי שמופיע בדף המוצר בויקטורי אונליין', 'As shown on the product page at Victory Online') : tr('כפי שמופיע בדף המוצר בשופרסל אונליין', 'As shown on the product page at Shufersal Online')} · ${tr('מידע כללי, לא ייעוץ תזונתי', 'General information, not nutrition advice')}</p>
    </section>`;
}
