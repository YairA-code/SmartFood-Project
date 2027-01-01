// ============================================================
// Tavitly — שורה אחת שאומרת כמה המוצר טוב בסך הכול
// הדירוג נגזר מדרגת העיבוד (NOVA), מהדגלים האדומים, ואם יש טבלה
// גם מסף הסימון האדום לסוכר ולנתרן. הניסוחים נשענים על המלצות מקובלות:
// ארגון הבריאות העולמי (סוכר חופשי ומלח), התזונה הים-תיכונית,
// וסקירת-העל ב-BMJ (2024) על מזון אולטרה-מעובד. מידע כללי, לא ייעוץ תזונתי.
// ============================================================

import { escapeHtml } from './utils.js?v=213';
import { tr } from './i18n.js?v=213';
import { highNutrients, sugarMismatch } from './nutrition.js?v=213';
import { getNova, getScore, lookupIngredient, getAlternatives } from './nova.js?v=213';
import { isAlcoholic } from './alcohol.js?v=213';
import { redFlags } from './verdict.js?v=213';
import { tavScore, FREE_SUGAR } from './score.js?v=213';

// הרכיב העיקרי → קבוצת מזון, עם משפט קצר על מה שהיא נותנת
const GROUPS = [
  [/שומשום|טחינה|שקד|אגוז|בוטנ|קשיו|פיסטוק|פקאן|לוז|גרעיני|זרעי|צ'יה|פשתן/, 'nuts',
    'זרעים ואגוזים (כמו שומשום) הם מקור לשומן בלתי רווי, לחלבון, לסיבים ולמינרלים כמו סידן ומגנזיום. מחקרים קושרים אכילה קבועה שלהם לבריאות לב טובה יותר.',
    'Seeds and nuts (like sesame) provide unsaturated fat, protein, fiber and minerals such as calcium and magnesium. Studies link eating them regularly to better heart health.'],
  [/שמן זית/, 'olive',
    'שמן זית עשיר בשומן חד בלתי רווי, והוא חלק מרכזי בתזונה הים-תיכונית.',
    'Olive oil is rich in monounsaturated fat and a core part of the Mediterranean diet.'],
  [/גרגרי חומוס|^חומוס|עדשים|עדש|שעועית|אפונה|פול|פולי סויה/, 'legumes',
    'קטניות הן מקור טוב לחלבון מהצומח, לסיבים תזונתיים ולברזל.',
    'Legumes are a good source of plant protein, dietary fiber and iron.'],
  [/מלא|שיבולת שועל|קינואה|בורגול|כוסמת/, 'whole-grain',
    'דגנים מלאים מספקים סיבים תזונתיים, ותפריט עשיר בהם קשור לסיכון נמוך יותר למחלות לב ולסוכרת מסוג 2.',
    'Whole grains provide dietary fiber, and diets rich in them are linked to a lower risk of heart disease and type 2 diabetes.'],
  [/טונה|סלמון|סרדינ|מקרל|דגים|^דג |בקלה|אמנון|לוקוס|הרינג/, 'fish',
    'דגים הם מקור לחלבון איכותי, ודגים שמנים גם לאומגה 3.',
    'Fish provide high-quality protein, and oily fish also provide omega-3.'],
  [/^ביצ/, 'eggs',
    'ביצים הן מקור לחלבון איכותי, לוויטמין B12 ולכולין.',
    'Eggs provide high-quality protein, vitamin B12 and choline.'],
  [/^חלב|יוגורט|גבינ|^לבן|קפיר|לאבנה|קוטג/, 'dairy',
    'מוצרי חלב הם מקור לחלבון ולסידן.',
    'Dairy products provide protein and calcium.'],
  [/עגבני|מלפפון|גזר|תפוח|בננה|תפוז|ענב|אבוקדו|פלפל|בצל|שום|תרד|ברוקולי|כרובית|דלעת|קישוא|חציל|תמר|תאנ|משמש|אפרסק|תות|אוכמנ|פטרי|תירס|סלק|בטטה|לימון|אגס|מנגו|אננס|כרוב|חסה/, 'produce',
    'ירקות ופירות מספקים ויטמינים, מינרלים וסיבים תזונתיים.',
    'Vegetables and fruit provide vitamins, minerals and dietary fiber.'],
];
const SUGARY = /^(סוכר|סירופ|דבש|סילאן|מולסה|גלוקוז|פרוקטוז|ממתיק)/;
const SALT = /^מלח/;
const JUICE = /(^|\s)מיץ(?!\s*לימון)|נקטר|^סחוט/;
const SWEET_NAME = /רכז רימונים|רכז ענבים|דבש תמרים|סילאן|דבש|סירופ|סוכר(?! ?ללא)|ריבת|קונפיטור|ממרח תמרים/;
// "ללא תוספת סוכר" בשם (גם בקיצור) לא אומר שהמוצר הוא סוכר
const NO_SUGAR = /(?:ללא|בלי|מופחתי?|0%) ?(?:תוספת )?סוכר|ללת"?ס|לל"ס|סוכר 0%/g;
const WATER = /^מים/;
const UPF_NOTE = [
  'סקירת-על גדולה (BMJ, 2024) מצאה שצריכה גבוהה של מזון אולטרה-מעובד קשורה לסיכון גבוה יותר להשמנה, לסוכרת מסוג 2 ולמחלות לב.',
  'A large umbrella review (BMJ, 2024) found that high intake of ultra-processed food is linked to a higher risk of obesity, type 2 diabetes and heart disease.',
];

const nameOf = i => String((i && (i.name || i.key)) || '').replace(/^[^א-תA-Za-z]+/, '').trim();
const SPICE = /פפריקה|תבלין|תבלינים|טימין|כמון|קארי|כורכום|פלפל שחור|פלפל לבן|זעתר|אורגנו|קינמון|ציפורן|ג'ינג'ר טחון|זנגביל טחון|תערובת תיבול|בהרט|סומק|עשבי תיבול|חוואיג'|ראס אל|צ'ילי גרוס|שום גרוס|אבקת שום|אבקת בצל|מלח לימון/;
const MEAT = /בשר|המבורגר|בורגר|קציצ|נקניק|עוף|הודו|אנטריקוט|סטייק|פרגית|שניצל|כבד/;
const DRINK_PLAIN = /^(תה|קפה|חליטת|חליטה)|(\s)(תה|קפה)(\s|$)/;
// שמן או סוכר בין שלושת הרכיבים הראשונים: מוצר מעובד שכדאי במידה (חטיפים, קטשופ)
const HEAVY = /^(שמן|שוקולד|סוכר|סירופ|גלוקוז|פרוקטוז|דבש|חמאה|מרגרינה|שמנת)/;

function mainGroup(items) {
  const main = items.slice(0, 2).map(nameOf).find(n => n && !WATER.test(n)) || '';
  return main ? GROUPS.find(([re]) => re.test(main)) || null : null;
}

// items: רכיבים מנותחים, nova: תוצאת הסיווג, flags: הדגלים האדומים, nutrition: טבלה (לא חובה)
// מחזיר { tier, icon, title, text }; tier אחד מ: great, good, ok, moderate, limit, problem
export function overallVerdict({ items, nova, score, flags = [], nutrition = null, name = '' }) {
  const g = nova.group;
  const group = mainGroup(items);
  const groupLine = group ? tr(group[2], group[3]) : '';
  const first = nameOf(items[0]);
  const markers = (nova.markers || []).length;
  const danger = items.some(i => i.risk === 'danger');
  const join = (...parts) => parts.filter(Boolean).join(' ');

  const alcoholic = isAlcoholic(name, items);
  if (alcoholic) return { tier: 'limit', icon: '🍷', alt: false,
    title: tr('משקה אלכוהולי', 'An alcoholic drink'),
    text: tr('לפי ארגון הבריאות העולמי אין כמות אלכוהול שבטוחה לבריאות, וכמה שפחות, יותר טוב.', 'According to the WHO there is no amount of alcohol that is safe for health, and less is better.') };

  const sweetGap = sugarMismatch(nutrition, (items || []).map(nameOf));
  if (sweetGap && g <= 3) return { tier: 'moderate', icon: '🟡', alt: false,
    title: tr('הטבלה והרכיבים לא מתיישבים', 'The table and the ingredients don’t match'),
    text: tr(`לפי הטבלה יש בו ${sweetGap} גרם סוכרים ל-100, אבל ברשימת הרכיבים שקיבלנו אין מקור לסוכר. כנראה שהרשימה אצל המקור חלקית, ולכן לא נותנים לו ציון של מזון טבעי. כדאי לבדוק על האריזה.`,
      `The table shows ${sweetGap} g of sugars per 100, but the ingredient list we received has no source of sugar. The source’s list is probably incomplete, so we don’t rate it as a natural food. Check the package.`) };
  if (g <= 3 && (SUGARY.test(first) || FREE_SUGAR.test(first) || SWEET_NAME.test(String(name).replace(NO_SUGAR, '')))) return { tier: 'moderate', icon: '🟡', alt: false,
    title: tr('סוכר: כדאי במידה', 'Sugar: use in moderation'),
    text: tr('זה סוכר בצורה כזו או אחרת, גם כשהוא טבעי. ארגון הבריאות העולמי ממליץ שסוכר חופשי יהיה פחות מ-10% מהקלוריות ביום, ועדיף פחות מ-5%.',
      'This is sugar in one form or another, even when it’s natural. The WHO recommends keeping free sugars under 10% of daily calories, ideally under 5%.') };

  if (g === 4) {
    const what = tr(
      `יש בו ${markers === 1 ? 'רכיב אחד שמאפיין' : `${markers} רכיבים שמאפיינים`} עיבוד תעשייתי${danger ? ', ורכיב שמסומן אצלנו כבעייתי' : ''}.`,
      `It has ${markers === 1 ? 'one ingredient' : `${markers} ingredients`} typical of industrial processing${danger ? ', and an ingredient we flag as problematic' : ''}.`);
    // הכיתוב נגזר מאותו ציון שמוצג לידו: "בינוני" לא יופיע ליד כיתוב אדום, ולהפך
    if (tavScore({ items, nova, processing: score, nutrition }).band === 'poor') return { tier: 'problem', icon: '🔴',
      title: tr('אולטרה-מעובד עם ציון נמוך: עדיף משהו פשוט יותר', 'Ultra-processed with a low score: something simpler is better'),
      text: join(what, tr(UPF_NOTE[0], UPF_NOTE[1]), tr('עדיף לבחור חלופה פשוטה יותר.', 'A simpler alternative is a better choice.')) };
    return { tier: 'limit', icon: '🟠',
      title: tr('מוצר אולטרה-מעובד: כדאי לצמצם', 'Ultra-processed: best kept to a minimum'),
      text: join(what, tr(UPF_NOTE[0], UPF_NOTE[1]), tr('מדי פעם זה בסדר, אבל עדיף שלא יהיה בסיס התפריט.', 'Now and then is fine, but it’s better not to make it a staple.')) };
  }

  if (g <= 2 && DRINK_PLAIN.test(name)) return { tier: 'ok', icon: '🟢', alt: false,
    title: tr('משקה בלי תוספים', 'A drink with no additives'),
    text: tr('תה או קפה בלי תוספים. כדאי לשים לב לכמות הסוכר שמוסיפים בבית.', 'Tea or coffee with no additives. Watch how much sugar you add at home.') };

  if (g <= 2 && SPICE.test(name)) return { tier: 'ok', icon: '🟢', alt: false,
    title: tr('תבלין', 'A spice'),
    text: tr('מוסיף טעם בכמויות קטנות, בלי תוספים. תבלינים הם דרך טובה לתבל בלי להוסיף הרבה מלח.', 'Adds flavor in small amounts, with no additives. Spices are a good way to season without adding much salt.') };
  if (g === 2 && items.length <= 3 && items[0] && items[0].nova === 'culinary' && !MEAT.test(name)) {
    if (SALT.test(first)) return { tier: 'moderate', icon: '🟡', alt: false,
      title: tr('מלח: כדאי במידה', 'Salt: use in moderation'),
      text: tr('ארגון הבריאות העולמי ממליץ על פחות מ-5 גרם מלח ביום (כפית אחת), כולל המלח שכבר נמצא במזון.',
        'The WHO recommends less than 5 grams of salt a day (one teaspoon), including the salt already in food.') };
    if (group && group[1] === 'olive') return { tier: 'good', icon: '✅',
      title: tr('רכיב בישול טוב', 'A good cooking ingredient'), text: groupLine };
    if (group) return { tier: 'good', icon: '✅',
      title: tr('מוצר טוב ומזין', 'A good, nourishing product'), text: groupLine };
    return { tier: 'ok', icon: '🟢',
      title: tr('רכיב בישול בסיסי', 'A basic cooking ingredient'),
      text: tr('מיועד לבישול ולאפייה, ולא נאכל לבד. בסדר כחלק מתפריט מאוזן, בכמות סבירה.',
        'Meant for cooking and baking, not eaten on its own. Fine as part of a balanced diet, in sensible amounts.') };
  }

  // NOVA 1 או 3: לפי הטבלה, אם יש. בפירות ובמזון לא מעובד לא מורידים דירוג על סוכר טבעי.
  const high = g === 1 ? [] : highNutrients(nutrition).filter(k => k === 'sugar' || k === 'na');
  const highText = high.map(k => (k === 'sugar' ? tr('סוכר', 'sugar') : tr('נתרן', 'sodium'))).join(tr(' ו', ' and '));

  if (JUICE.test(name) && g <= 3) return { tier: 'moderate', icon: '🟡',
    title: tr('מיץ פירות: כדאי במידה', 'Fruit juice: in moderation'),
    text: tr('גם מיץ טבעי, בלי סוכר מוסף, נחשב לפי ארגון הבריאות העולמי "סוכר חופשי", ואין בו את הסיבים של הפרי. עדיף לאכול את הפרי השלם.',
      'Even natural juice with no added sugar counts as "free sugar" by WHO standards, and it lacks the fruit’s fiber. Whole fruit is the better choice.') };

  if (g === 1) return { tier: 'great', icon: '✅',
    title: group ? tr('מזון טבעי ומזין', 'A natural, nourishing food') : tr('מזון טבעי, בלי תוספים', 'A natural food, with no additives'),
    text: join(tr('מזון שלם או מעובד מינימלית, בלי תוספים.', 'A whole or minimally processed food, with no additives.'), groupLine) };

  const heavy = items.slice(0, 3).some(i => HEAVY.test(nameOf(i)));
  const middling = ['fair', 'poor'].includes(tavScore({ items, nova, processing: score, nutrition }).band);
  if (flags.length || high.length || heavy || middling) return { tier: 'moderate', icon: '🟡',
    title: high.length && !flags.length
      ? tr(`מוצר סביר, אבל עתיר ${highText}`, `A reasonable product, but high in ${highText}`)
      : tr('מוצר מעובד: בסדר במידה', 'Processed: fine in moderation'),
    text: join(
      tr('אין בו רכיבים שמאפיינים עיבוד תעשייתי.', 'It has no ingredients typical of industrial processing.'),
      heavy && !high.length ? tr('אבל שמן או סוכר נמצאים בראש רשימת הרכיבים, כלומר יש מהם כמות גדולה.', 'But oil or sugar is near the top of the ingredient list, so there is a lot of it.') : '',
      high.length ? tr(`לפי טבלת הערכים יש בו הרבה ${highText} (מעל סף הסימון האדום).`, `By the nutrition table it’s high in ${highText} (above the red-label threshold).`) : '',
      flags.length ? tr('שימו לב לדגלים שלמטה.', 'Note the flags below.') : '',
      middling && !flags.length && !high.length && !heavy ? tr('הציון ירד בגלל ערכי הטבלה. הפירוט ב"איך מחושב הציון".', 'The nutrition values lowered its score. See "How the score is calculated".') : '') };

  return { tier: 'good', icon: '✅',
    title: group ? tr('מוצר טוב ומזין', 'A good, nourishing product') : tr('מוצר טוב בסך הכול', 'A good product overall'),
    text: join(tr('מזון שעבר עיבוד פשוט (כמו טחינה, גבינה, לחם או שימורים), בלי רכיבים של עיבוד תעשייתי ובלי תוספים שמסומנים אצלנו כבעייתיים.',
      'A simply processed food (like tahini, cheese, bread or canned goods), with no industrial-processing ingredients and no additives we flag.'), groupLine) };
}

// אותו דירוג למוצר מהמאגר הנבחר
export function productVerdict(p) {
  const nova = getNova(p);
  const items = p.ingredients.map(i => ({ name: i, ...lookupIngredient(i) }));
  return overallVerdict({ items, nova, score: getScore(p), flags: redFlags(items, nova), name: p.name });
}

// חלופה חייבת להיות טובה יותר גם בשורה התחתונה, ולפחות "במידה"
const RANK = { great: 0, good: 1, ok: 2, moderate: 3, limit: 4, problem: 5 };
export function betterAlternatives(p, limit = 3) {
  const own = RANK[productVerdict(p).tier];
  return getAlternatives(p, 40)
    .map(a => ({ a, r: RANK[productVerdict(a).tier] }))
    .filter(x => x.r < own && x.r <= 2) // רק חלופה שהיא בעצמה בחירה טובה
    .sort((x, y) => x.r - y.r)
    .slice(0, limit).map(x => x.a);
}

// האם להציע "חלופה מעובדת פחות": רק כשיש באמת מה לשפר
export const wantsAlternative = v => v.alt !== false && (v.tier === 'moderate' || v.tier === 'limit' || v.tier === 'problem');

export function overallHTML(v) {
  return `
    <div class="overall overall-${v.tier}">
      <span class="overall-icon ov-${v.tier}" aria-hidden="true"></span>
      <div class="overall-body">
        <strong class="overall-title">${escapeHtml(v.title)}</strong>
        ${v.text ? `<p class="overall-text">${escapeHtml(v.text)}</p>` : ''}
      </div>
    </div>`;
}
