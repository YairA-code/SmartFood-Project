// ============================================================
// Tavitly — כלים: בודק תווית, השוואה חופשית, חידון, הסל שלי,
// תובנות מהמאגר, ודף הצוות
// ============================================================

import { respell } from './spelling.js?v=212';
import { NOT_INGREDIENT, NEW_KEYS } from './ingredients-catalog.js?v=212';
import { alcoholKind } from './alcohol.js?v=212';
import { hazards } from './hazards.js?v=212';
import { GENERIC, genericKind, eInfo, basicInfo } from './ingredient-info.js?v=212';
import { products, categories, catArt } from './data.js?v=212';
import { INGREDIENTS, getIngredient, canonicalName } from './ingredients.js?v=212';
import { cachedSummary } from './catalog.js?v=212';
import { NOVA_GROUPS, getNova, getScore, getAlternatives, lookupIngredient, classifyItems, scoreItems, novaReason } from './nova.js?v=212';
import { declared } from './declared.js?v=212';
import { productVerdict, wantsAlternative, betterAlternatives } from './overall.js?v=212';
import { escapeHtml, ico, emptyHTML } from './utils.js?v=212';
import { art, breadcrumb, novaBadge, scoreChip, renderProductCard, RISK, ROLE, catOf, ingLink, catalogTotal, terms } from './components.js?v=212';
import { renderCalculators, initCalculators } from './calculators.js?v=212';
import { joinLine } from './account.js?v=212';
import { tr, EN, loc } from './i18n.js?v=212';
import { tavScore, scoreGaugeHTML, scoreExplainHTML } from './score.js?v=212';

const byId = id => products.find(p => p.id === id);
const pageHero = (icon, title, text) => `
  <section class="page-hero">
    <h1>${title}</h1>
    <p>${text}</p>
  </section>`;

const TOOLS_CRUMB = [tr('כלים', 'Tools'), '#/tools'];

// ——————————————————————————————————————
// מרכז הכלים
// ——————————————————————————————————————
export const TOOLS = [
  { href: '#/scan', icon: '📷', ic: 'scan', title: tr('סריקת ברקוד', 'Barcode scan'), text: tr('סורקים את הברקוד שעל האריזה במצלמת הטלפון, ומגיעים ישר לדף המוצר.', 'Scan the barcode on the package with your phone camera and go straight to the product page.') },
  { href: '#/prefs', icon: '⚙️', ic: 'sliders', title: tr('ההעדפות שלי', 'My preferences'), text: tr('בוחרים ממה רוצים להימנע (ממתיקים, צבעי מאכל, שמן דקלים…), ובכל מוצר רואים מיד אם הוא מתאים.', 'Choose what you want to avoid (sweeteners, food colorings, palm oil…), and see right away whether each product fits.') },
  { href: '#/label', icon: '🔬', ic: 'label', title: tr('בודק התווית', 'Label checker'), text: tr('מדביקים רשימת רכיבים מכל מוצר, ומקבלים סיווג NOVA, ציון עיבוד והסבר לכל רכיב.', 'Paste a Hebrew ingredient list from any product and get a NOVA classification, a processing score and an explanation for every ingredient.') },
  { href: '#/calculators', icon: '🧮', ic: 'calc', title: tr('מחשבונים', 'Calculators'), text: document.documentElement.classList?.contains('in-app') ? tr('כמה כפיות סוכר יש במוצר', 'Teaspoons of sugar in a product') : tr('כפיות סוכר במוצר, BMI, צריכת קלוריות יומית ויחס מותניים-ירכיים, לפי נוסחאות מקובלות.', 'Teaspoons of sugar in a product, BMI, daily calorie needs and waist-to-hip ratio, using standard formulas.') },
  { href: 'p/c/index.html', icon: '🏆', ic: 'rank', title: tr('מה הכי פחות מעובד?', 'What’s least processed?'), text: tr('לכל סוג מוצר, כמו טחינה, דגני בוקר או יוגורט, כל המוצרים מסודרים מהפשוט למעובד.', 'For each product type, like tahini, cereal or yogurt, every product ordered from simple to processed (in Hebrew).') },
  { href: '#/cmp', icon: '🔍', ic: 'compare', title: tr('השוואה בין מוצרים', 'Compare products'), text: tr('עד 3 מוצרים מכל המאגר זה לצד זה: ציון, דרגת עיבוד, רכיבים שדורשים תשומת לב ומחיר.', 'Up to 3 products from the whole database side by side: score, processing level, ingredients to watch and price.') },
  { href: '#/vs', icon: '⚖️', ic: 'compare', title: tr('השוואה חופשית', 'Compare any two'), text: tr('בוחרים שני מוצרים מהמאגר ורואים אותם זה לצד זה, רכיב מול רכיב.', 'Pick two products from the database and see them side by side, ingredient by ingredient.') },
  { href: '#/quiz', icon: '🎯', ic: 'quiz', title: tr('חידון NOVA', 'NOVA quiz'), text: tr('עשר שאלות: נחשו כמה מעובד כל מוצר, ובדקו כמה טוב אתם מכירים את המדף.', 'Ten questions: guess how processed each product is, and see how well you know the shelf.') },
  { href: '#/basket', icon: '🛒', ic: 'cart', title: tr('הסל שלי', 'My basket'), text: tr('מוסיפים מוצרים לסל ומקבלים ציון עיבוד לכל הסל, עם הצעות להחלפה.', 'Add products to your basket and get a processing score for the whole basket, with swap suggestions.') },
  { href: '#/list', icon: '📝', ic: 'share', title: tr('רשימת קניות לשיתוף', 'Shareable shopping list'), text: tr('בוחרים מוצרים מכל המאגר, מוסיפים הערות ושולחים קישור. מתאים גם לתזונאיות ולמאמנים.', 'Pick products from the whole database, add notes and send a link. Also for dietitians and coaches.') },
  { href: '#/insights', icon: '📊', ic: 'chart', title: tr('תובנות מהמאגר', 'Database insights'), text: tr('גרפים על כל המאגר: איזו קטגוריה הכי מעובדת, ואילו תוספים הכי נפוצים.', 'Charts on the whole database: which category is the most processed, and which additives are the most common.') },
  { href: '#/random', icon: '🎲', ic: 'dice', title: tr('מוצר אקראי', 'Random product'), text: tr('לא יודעים מאיפה להתחיל? קחו מוצר אקראי מהמאגר.', 'Not sure where to start? Grab a random product from the database.') },
];

// שורת הכלים בראש דף הבית: כותרת ושורת הסבר קצרה לכל כלי
const SHORT = {
  '#/label': tr('מצלמים או מדביקים רשימת רכיבים', 'Photograph or paste an ingredient list'),
  '#/calculators': document.documentElement.classList?.contains('in-app') ? tr('כפיות סוכר במוצר', 'Sugar teaspoons') : tr('כפיות סוכר, BMI וקלוריות ביום', 'Sugar teaspoons, BMI and daily calories'),
  '#/cmp': tr('עד 3 מוצרים זה לצד זה', 'Up to 3 products side by side'),
  '#/prefs': tr('סימון מוצרים לפי מה שחשוב לכם', 'Flag products by what matters to you'),
  'p/c/index.html': tr('דירוג מהפשוט למעובד, לכל סוג מוצר', 'Simplest to most processed, per product type'),
  '#/basket': tr('ציון עיבוד לכל סל הקניות', 'A processing score for your whole basket'),
  '#/ingredients': tr('כל רכיב, בשפה פשוטה', 'Every ingredient, in plain words'),
  '#/quiz': tr('עשר שאלות: כמה מעובד המוצר?', 'Ten questions: how processed is it?'),
};
const HOME_TOOLS = ['#/label', '#/calculators', '#/cmp', '#/prefs', 'p/c/index.html', '#/basket', '#/ingredients', '#/quiz'];

export function homeToolsStrip() {
  const glossary = { href: '#/ingredients', ic: 'book', title: tr('מילון רכיבים', 'Ingredient glossary') };
  const list = HOME_TOOLS.map(h => h === '#/ingredients' ? glossary : TOOLS.find(t => t.href === h)).filter(Boolean);
  return `
    <section class="home-tools" aria-labelledby="home-tools-title">
      <div class="home-tools-head">
        <h2 id="home-tools-title">${tr('הכלים של תוויתלי', 'Tavitly tools')}</h2>
        <a class="text-link" href="#/tools">${tr(`לכל ${TOOLS.length} הכלים`, `All ${TOOLS.length} tools`)}</a>
      </div>
      <div class="home-tools-grid">${list.map(t => `
        <a class="ht" href="${t.href}">
          <span class="ht-ico" aria-hidden="true">${ico(t.ic)}</span>
          <span class="ht-txt"><strong>${t.title}</strong><span>${SHORT[t.href] || ''}</span></span>
        </a>`).join('')}
      </div>
    </section>`;
}

export function toolCards(list = TOOLS) {
  return `<div class="tools-grid">${list.map(t => `
    <a class="tool-card animate-item" href="${t.href}">
      <span class="tool-icon tool-ico" aria-hidden="true">${ico(t.ic)}</span>
      <h3>${t.title}</h3>
      <p>${t.text}</p>
      <span class="tool-go" aria-hidden="true">←</span>
    </a>`).join('')}</div>`;
}

export function renderTools() {
  return `
    <main class="page" id="page-content">
      ${breadcrumb([[tr('כלים', 'Tools')]])}
      ${pageHero('🧰', tr('כלים', 'Tools'), tr('כלים קטנים שעוזרים להבין מה יש באוכל: לבדוק תווית, להשוות, לשחק וללמוד', 'Small tools that help you understand what\'s in your food: check a label, compare, play and learn'))}
      <div class="container"><h2 class="visually-hidden">${tr('כל הכלים', 'All tools')}</h2>${toolCards()}</div>
    </main>`;
}

// ——————————————————————————————————————
// בודק התווית
// ——————————————————————————————————————

// תפקיד לפי מספר E, כשהרכיב לא נמצא במילון
function roleByENumber(code) {
  const n = parseInt(code, 10);
  if (n === 322) return ['מתחלב', 'safe', 'marker'];
  if (n === 170) return ['מונע התגיישות', 'safe', 'additive']; // סידן פחמתי
  if (n >= 100 && n < 200) return ['צבע מאכל', 'caution', 'marker'];
  if (n === 260 || n === 270 || n === 296 || n === 297) return ['מווסת חומציות', 'safe', 'additive']; // חומצה אצטית, לקטית, מאלית
  if (n >= 200 && n < 300) return ['חומר משמר', n === 250 || n === 251 || n === 252 ? 'danger' : 'caution', 'additive'];
  if (n >= 300 && n < 400) return ['נוגד חמצון / מווסת חומציות', 'safe', 'additive'];
  if (n >= 400 && n < 500) return ['מסמיך / מתחלב / מייצב', 'caution', 'marker'];
  if ((n >= 551 && n <= 559) || [530, 535, 536, 538].includes(n)) return ['מונע התגיישות', 'safe', 'additive'];
  if (n >= 500 && n < 600) return ['מווסת חומציות / חומר תפיחה', 'safe', 'additive'];
  if (n >= 600 && n < 700) return ['מחזק טעם', 'caution', 'marker'];
  if (n >= 900 && n < 910) return ['חומר הברקה', 'safe', 'marker'];
  if ([950, 951, 952, 954, 955, 961, 962, 969].includes(n)) return ['ממתיק מלאכותי', 'caution', 'marker'];
  if (n >= 950 && n < 970) return ['ממתיק', 'caution', 'marker'];
  if (n >= 920 && n < 950) return ['חומר עזר', 'safe', 'additive'];
  if (n >= 1400 && n < 1500) return ['עמילן מעובד', 'safe', 'marker'];
  if (n === 1520 || n === 1505 || n === 1518) return ['חומר הלחה', 'safe', 'marker'];
  return null;
}

// מילות מפתח, כשהרכיב לא נמצא במילון
const KEYWORDS = [
  [/צבע(?!ונ)|קרוטן|כורכומין|אנאטו/, 'צבע מאכל', 'caution', 'marker'],
  [/טעם וריח|חומרי טעם|חומר טעם|ונילין|ארומה/, 'חומרי טעם', 'caution', 'marker'],
  [/גלוטמט|מחזק|מחזקי|הידרוליזט|תמצית שמרים|ריבונוקלאוטיד|אינוזינאט|גואנילאט/, 'מחזק טעם', 'caution', 'marker'],
  [/מתחלב|לציטין|מונו ודי/, 'מתחלב', 'safe', 'marker'],
  [/מייצב|מסמיך|גאם|קרגינן|פקטין|ג'לטין|אגר|צלולוז/, 'מייצב / מסמיך', 'safe', 'marker'],
  [/סו[כב]ר?לוז|אספרטיים|אצסולפם|סו?כרין|ציקלמט/, 'ממתיק מלאכותי', 'caution', 'marker'],
  [/סטיביה|ממתיק|מלטיטול|סורביטול|אריתריטול|קסיליטול/, 'ממתיק', 'caution', 'marker'],
  [/סירופ|גלוקוז|דקסטרוז|פרוקטוז|מלטודקסטרין|סוכר אינברטי|אינוורט/, 'סוכר תעשייתי', 'caution', 'marker'],
  [/עמילן מעובד|עמילן מותאם/, 'עמילן מעובד', 'safe', 'marker'],
  [/מוקש(?:ה|ים|ות)|בהקשיי?ה|מרגרינה|שומן צמחי מוצק/, 'שומן מוקשה', 'caution', 'marker'],
  [/איזולט|מבודד|חלבון מי גבינה|קזאינט|גלוטן חיטה/, 'חלבון מבודד', 'safe', 'marker'],
  [/פוליסורבא?ט/, 'מסמיך / מתחלב / מייצב', 'caution', 'marker'], // לא סורבט (חומר משמר)
  [/משמר|ניטריט|ניטרט|סורבט|בנזואט|פרופיונאט|סולפיט/, 'חומר משמר', 'caution', 'additive'],
  [/ויטמין|ויטמנים|מינרל|ברזל|סידן|קלציום|אבץ|העשרה|חומצה פולית|רטיניל|תיאמין|ריבופל|ריבופלו|ניאצין|ניקוטינ|פנטותנ|פירידוקס|ביוטין|קובלמין|קלציפרול|כולכלציפרול|טוקופריל|פילוקינון|סלניט|סלנאט|יודיד|יודאט|יודט|גלוקונאט|פומראט|מנגן|נחושת|כרום|מוליבד|קרניטין|קרטינין|טאורין|כולין|אינוזיטול|נוקלאוטיד|חד ?-? ?פוספט|לאוצין|ואלין|גליצין|טריפטופן|ארגינין|גלוטמין|ליזין|ציסטאין|ציסטין|מתיונין|פנילאלנין|היסטידין|לוטאין|^B\d{0,2}$/, 'העשרה', 'safe', 'additive'],
  [/ביפידו|לקטובצ|לקטוקוק|סטרפטוקוק|פרוביוטי|תרבי(ו)?ת|חיידק|אצידופ|אצי דופ|L\.?\s?reuteri/i, 'תרבית חיידקים', 'safe', 'whole'],
  [/חומצ|מווסת|ציטרט|ציטראט|לקטט|חומר תפיחה|מתפיח|סודה לשתייה|ביקרבונט|מעכב חמצון|נוגד חמצון|פחמן דו/, 'תוסף טכנולוגי', 'safe', 'additive'],
  [/שמן|סוכר|מלח|חמאה|דבש|חומץ/, 'רכיב בישול', 'caution', 'culinary'],
  [/גבינה|לחם|ביסקוויט|שוקולד|נקניק|בצק/, 'רכיב מעובד', 'caution', 'processed'],
];

// תצוגה באנגלית לסוגים שהבודק מייצר בעצמו (הסוג עצמו נשאר בעברית, כי הניתוח נשען עליו)
const TYPE_EN = {
  'דגן': 'Grain', 'חלבון': 'Protein', 'בסיס': 'Base', 'מוצר חלב': 'Dairy product', 'משקה מותסס': 'Fermented drink', 'צמח לחליטה': 'Herbal infusion', 'מינרלים טבעיים': 'Natural minerals',
  'אגוזים וזרעים': 'Nuts and seeds', 'ירקות כבושים': 'Pickled vegetables', 'מיץ': 'Juice', 'רכז פירות': 'Fruit concentrate', 'ממרח': 'Spread',
  'מתחלב': 'Emulsifier',
  'צבע מאכל': 'Food coloring',
  'חומר משמר': 'Preservative',
  'נוגד חמצון / מווסת חומציות': 'Antioxidant / acidity regulator',
  'מסמיך / מתחלב / מייצב': 'Thickener / emulsifier / stabilizer',
  'מווסת חומציות / חומר תפיחה': 'Acidity regulator / raising agent',
  'מחזק טעם': 'Flavor enhancer',
  'חומר הברקה': 'Glazing agent',
  'מונע התגיישות': 'Anti-caking agent',
  'ממתיק': 'Sweetener',
  'חומר עזר': 'Processing aid',
  'עמילן מעובד': 'Modified starch',
  'חומר הלחה': 'Humectant',
  'חומרי טעם': 'Flavorings',
  'מייצב / מסמיך': 'Stabilizer / thickener',
  'סוכר תעשייתי': 'Industrial sugar',
  'שומן מוקשה': 'Hydrogenated fat',
  'חלבון מבודד': 'Protein isolate',
  'העשרה': 'Fortification',
  'תוסף טכנולוגי': 'Technical additive',
  'רכיב בישול': 'Culinary ingredient',
  'רכיב מעובד': 'Processed ingredient',
  'רכיב מורכב': 'Compound ingredient',
  'אלכוהול מזוקק (רכיב)': 'Distilled alcohol (ingredient)',
  'תרבית חיידקים': 'Live cultures',
  'לא מזוהה': 'Unrecognized',
};
const showType = t => (EN && TYPE_EN[t]) || loc(t);

let plainCache = null;
const plainKeys = () => plainCache || (plainCache = Object.keys(INGREDIENTS).map(k => [k, k.replace(/\s*\(.*\)\s*$/, '').trim()]));

// הסבר כללי לפי סוג הרכיב (לסוגים של מספרי E ושל מילות מפתח)
const KIND_OF_TYPE = {
  'נוגד חמצון / מווסת חומציות': 'נוגד חמצון', 'מסמיך / מתחלב / מייצב': 'מייצב / מסמיך',
  'מווסת חומציות / חומר תפיחה': 'מווסת חומציות', 'חומר עזר': 'תוסף טכנולוגי', 'חומר הברקה': 'תוסף טכנולוגי',
};
const genericReason = type => { const g = GENERIC[type] || GENERIC[KIND_OF_TYPE[type]]; return g ? tr(g[2], g[3]) : null; };

// שגיאות כתיב נפוצות ברשימות של הרשתות: מתקנים רק לצורך הזיהוי, והשם מוצג כפי שנכתב
const TYPOS = [
  [/מולטודקסטרין/g, 'מלטודקסטרין'], [/מלטוד[יו]?קס[טת]?רין|מלטודקסרין|מלטודיסטרין|מלטודקסין/g, 'מלטודקסטרין'], [/דקסטורוזה|דקסטקורזה|דקטרוזה?|דקסטרוזה/g, 'דקסטרוז'],
  [/גלקוזה|גלוקוזה/g, 'גלוקוז'], [/מונו?סודיום גלוטומט/g, 'מונוסודיום גלוטמט'], [/דיסודיום דיפוסט/g, 'דיסודיום דיפוספט'],
  [/אססולפאם|אססולפם|אצסולפאם/g, 'אצסולפם'], [/אספרט(?:אם|ם)(?![א-ת])/g, 'אספרטיים'], [/%(\d{1,3})(?=\s*[א-ת])/g, '$1%'], [/דקסטורה/g, 'דקסטרוז'], [/^100% פרי$/g, 'סוג הפרי לא צוין'], [/^בינין$/g, 'כינין'], [/זרעי קניאה/g, 'זרעי קינואה'], [/^חומר ממר$/g, 'חומר משמר'], [/^טף חום/g, 'טף'], [/אדום אל[ו]{1,2}רה/g, 'אדום אלורה'], [/^קמח מכיל גלוטן$/g, 'קמח'], [/^שומנים מן הצומח/g, 'שומנים מהצומח'], [/^שומנים צמחי(?=\s|$)/g, 'שומנים צמחיים'], [/^שומנים צמחיים ?\(חלקם מוקשים\)/g, 'שומנים מהצומח (חלקם מוקשים)'], [/^חלבונים מפורקים חלקית/g, 'הידרוליזט חלבון צמחי'], [/^חלבונים (?=\d+%)/g, 'חלבונים צמחיים '], [/\s*\(ללא מונוסודיום גלוט[א-ת]+\)/g, ''], [/תיאמי[ןם] מונוניטר[אי]?ט/g, 'תיאמין'], [/קרגנן/g, 'קרגינן'], [/סרביטול/g, 'סורביטול'], [/פטרוזליה/g, 'פטרוזיליה'],
  [/מסת קאו/g, 'מסת קקאו'], [/אבקת קקאן/g, 'אבקת קקאו'], [/סוכן לבן/g, 'סוכר לבן'], [/שמו קנולה/g, 'שמן קנולה'],
  [/שבבי קוקס/g, 'שבבי קוקוס'], [/מיץ עבניות/g, 'מיץ עגבניות'], [/פילפל/g, 'פלפל'], [/ג' ?לטין|גלטין/g, "ג'לטין"],
  [/מיצוי זנגויל/g, 'מיצוי זנגביל'], [/ג'לאן/g, "ג'לן גאם"], [/סיביים תזונתיים/g, 'סיבים תזונתיים'], [/ויטמנים/g, 'ויטמינים'],
  [/קלציום פרופיונט/g, 'סידן פרופיונט'], [/מיצוי למון גראס/g, 'למון גראס'], [/פחמדן דו חמצי/g, 'פחמן דו חמצני'],
  [/דקסרוז|דקסטורוז/g, 'דקסטרוז'], [/מלטודסטרין|מלטודקסטקסטרין/g, 'מלטודקסטרין'], [/קרגינאן/g, 'קרגינן'],
  [/גורפית/g, 'גופרית'], [/^(גופרית|גפרית) דו\s*-\s*חמצנית$/g, '$1 דו חמצנית'], [/^דו\s*-\s*תחמוצת הגופרית$/g, 'דו תחמוצת הגופרית'], [/^סוכל /g, 'סוכר '], [/^צי?'?לי|^צי'לי/g, "צ'ילי"],
  [/מעי קולוגן/g, 'מעי קולגן'], [/חיידיקים/g, 'חיידקים'], [/פחדמן/g, 'פחמן'], [/^שמתן/g, 'שמן'],
  [/בזליקום|בזילקום/g, 'בזיליקום'], [/גריעני/g, 'גרעיני'], [/שיבלת שועל|שיבול שועל/g, 'שיבולת שועל'], [/^גפתיתי/g, 'פתיתי'],
  [/עמילינים/g, 'עמילנים'], [/^עמילנין$/g, 'עמילן'], [/מישמש/g, 'משמש'], [/דומדומניות/g, 'דומדמניות'], [/אינזים/g, 'אנזים'],
  [/חומרי עם וריח/g, 'חומרי טעם וריח'], [/אבקת אאנס/g, 'אבקת אננס'], [/במננה/g, 'בננה'],
  [/גרגירי חומס/g, 'גרגירי חומוס'], [/פירופספט/g, 'פירופוספט'], [/^סורבית$/g, 'סורביטול'],
  [/שמנים צמחים|שמנים מעורבים מהצומח/g, 'שמנים צמחיים'], [/^משפר אפיה$/g, 'משפר אפייה'], [/שמרי אפיה/g, 'שמרים'],
  [/^גווארנה$/g, 'גוארנה'], [/ליקורץ/g, 'ליקוריץ'], [/^סמולינה/g, 'סולת'], [/^סילן$/g, 'סילאן'], [/^לוז$/g, 'אגוזי לוז'],
  [/^יטמין/g, 'ויטמין'], [/^מונע חימצון$/g, 'נוגד חמצון'], [/^סודיום L אסקורבט$/g, 'נתרן אסקורבט'], [/קפאים/g, 'קפאין'],
  [/צהע מאכל/g, 'צבע מאכל'], [/אדום אלוורה( AC)?/g, 'אדום אלורה E129'], [/סונסט ילו/g, 'E110'], [/הרניג/g, 'הרינג'],
  [/^m-?\s*א ?ינוזיטול$/g, 'אינוזיטול'], [/^חמנייה$|^חמניה$|^חמניות$/g, 'גרעיני חמנייה'],
  [/^גינג'ר|^גי'נג'ר/g, "ג'ינג'ר"],
  [/^א\.אפיה$/g, 'אבקת אפייה'], [/^ממס \(פרופילן, ?גליקול\)$/g, 'ממס: פרופילן גליקול'], [/^(גליקול|פרופילן)$/g, 'פרופילן גליקול'],
  [/^שמנים אורגניים$|^שמני קנולה וחמניות$/g, 'שמנים צמחיים'], [/^חומר הזנה/g, 'חומר זיגוג'], [/^שעוות דבורים כחומר זיגוג$/g, 'שעוות דבורים'],
  [/^מכיל \d+(\.\d+)?% /g, ''], [/^(\d+% )?(ענבי )?(קברנה סוביניון|מלבק|מרלו)$/g, 'ענבים'], [/צ'ייה|צ'יאה/g, "צ'יה"], [/פישתן/g, 'פשתן'],
  [/^חלמונים$/g, 'חלמון'], [/^אפונים ירוקות/g, 'אפונה ירוקה'], [/גליקוזידים של סטיביול/g, 'סטיביה'], [/^משפר מרקם \((.+)\)$/g, '$1'],
  [/סודיום סלינט/g, 'נתרן סלניט'], [/^אנתוצינין$/g, 'אנטוציאנינים'], [/^ליצי(?=\s|$|\()/g, "ליצ'י"], [/אבקת קאו(?=\s|$|\()/g, 'אבקת קקאו'],
  [/מגנזיום\s+(?:סטא?רא?ט|סטיא?רא?ט|סוטרט)/g, 'מגנזיום סטארט'],
  [/לי קוריץ/g, 'ליקוריץ'], [/^מיץ \(עשוי מרכז\)$/g, 'מיץ פרי מרכז'], [/שיבלות שועל/g, 'שיבולת שועל'], [/^מחמצ /g, 'מחמצת '],
  [/צילי(?=\s|$|\))/g, "צ'ילי"], [/^אסרולה/g, 'אצרולה'], [/[eE]\s*[–—]\s*(\d)/g, 'E$1'], [/^סודיום אסיד$/g, 'פירופוספט'],
  [/רכז זגר/g, 'רכז גזר'], [/^גדים שפרוטים/g, 'שפרוטים'], [/^גבינת מוצרה$/g, 'גבינת מוצרלה'], [/^גבינת פרמג'אנו רג'אנו.*$/g, 'גבינת פרמזן'],
  [/^פטריית מאי טאקי$/g, 'פטריית מאיטאקי'], [/^מיץ מנדרינות מרכז/g, 'מיץ מנדרינות'], [/^רכז מיץ פיטאיה$/g, 'פיטאיה'], [/^אבקת רכז מיץ פרי \(אצרולה\)$/g, 'אצרולה'],
  [/^חומרי הדף: ?איזו ?בוטאן$|^(פרופאן|בוטאן)$/g, 'חומרי הדף'], [/^שורש שון הארי$/g, 'שורש שן הארי'], [/^אבקת תיבול$|^תיבול$/g, 'תערובת תבלינים'],
  [/^(?:בצלצל(?:ים|י שאלוט)(?: \(שאלוט\))?|בצבצלים|(?:מחית )?שאלוט(?: חתוך| מפוסטרת)?)$/g, 'בצל שאלוט'], [/^(?:100% )?(?:סומלינה מ)?חיטת דורום(?: \(סמולינה\))?/g, 'חיטת דורום'],
  [/^אנוצמאין$/g, 'אנתוציאנין'], [/^פחם שחור$|^שחור פחם$/g, 'פחם צמחי'], [/טטרזין/g, 'טרטרזין'], [/קסטרוז אנהידרוס|דקסטרוז אנהידרוס/g, 'דקסטרוז'], [/^(?:זקסטרוזה|דקסטור?זה|דקסטר רוז|%96 דקסטורה)$/g, 'דקסטרוז'],
  [/^איטריות/g, 'אטריות'], [/^עי?ש?בי תיבול$|^עישבי תיבול$/g, 'עשבי תיבול'], [/^גלוטומט$/g, 'מונוסודיום גלוטמט'], [/^(?:חוצה|ח\.) ?(?:סיטרית|ציטרית)$/g, 'חומצת לימון'], [/חוצה אסקורבית/g, 'חומצה אסקורבית'],
  [/^חומרי? טעם וריח ?: ?סירופ מייפל$/g, 'חומרי טעם וריח'], [/^100% מייפל$|^(?:100% )?סירופ מייפל(?: (?:אורגני|טהור|טבעי|מופק)[^,(]*)?$/g, 'סירופ מייפל'], [/^(?:100% )?(?:זעפרן|זפרן)(?: טהור)?$/g, 'זעפרן'], [/^100% הל טהור$/g, 'הל'], [/^100% אגוז נמר$/g, 'אגוז נמר'], [/^לוקוז$/g, 'גלוקוז'], [/^פרוטוקוז$/g, 'פרוקטוז'], [/^(?:סוכירם|סוגר חום|סכור דמררה|חום קנים אורגני)$/g, 'סוכר חום'],
  [/^(?:לב מפוסטר)$/g, 'חלב מפוסטר'], [/^(?:פחפל|פלפים) /g, 'פלפל '], [/^אינזמים$|^אמימים$/g, 'אנזימים'], [/^קימנון/g, 'קינמון'], [/^מלטודקסטי?רי?ן?(?=\s|$)/g, 'מלטודקסטרין'], [/^זזיתים|^זיתם$/g, 'זיתים'], [/^(?:שוםמיובש|שןם מיובש)$/g, 'שום מיובש'],
  [/^(?:פטרחיליה|פטרוזילה)/g, 'פטרוזיליה'], [/^צפוחי אדמה/g, 'תפוחי אדמה'], [/^(?:ג'ינג'ק|ג''ינג''ר|גינגר|גנגר)/g, "ג'ינג'ר"], [/^עמילנין /g, 'עמילן '], [/^רכז תפו"ע$|^מחית תפו"ע מרוכזת/g, 'רכז תפוחים'], [/^יטה מלאה/g, 'חיטה מלאה'],
  // סירופים שהם ממתיק מטבח (כמו דבש או סוכר) ולא סוכר תעשייתי כמו גלוקוז
  [/סירופ אגבה(?: אורגני| כהה| בהיר)?(?![א-ת])/g, 'אגבה'], [/^סילאן סירופ תמרים(?![א-ת])|סירופ תמרים(?: טבעי| אורגני)?(?![א-ת])/g, 'סילאן'], [/^סירופ מייפל (?:קנדי|טהור|אורגני)(?= *[(\d]|$)/g, 'סירופ מייפל'], [/^סירופ (?:קנה סוכר|סוכר קנים)(?: אורגני)?(?= *[(\d]|$)/g, 'סירופ סוכר'],
  [/^גבינת גורגונזלה$/g, 'גבינת גורגונזולה'], [/^DL אלפא טוקופרול$/g, 'E307'],
  [/[\u200b-\u200f\u2060]/g, ''], [/''/g, "'"], [/^צי'+(ה|לי)/g, "צ'$1"], [/^זרעי צי'+ה/g, "זרעי צ'יה"], [/^סוי(?:ה)?מים/g, 'סויה'], [/^נוזל סויה.*$/g, 'רוטב סויה'],
  [/^L ?- ?אסקורביל פלמיטט$/g, 'אסקורביל פלמיטט'], [/^DL ?-? ?α-טוקופרול$/g, 'טוקופרולים'], [/^שמריי אפייה$/g, 'שמרי אפייה'], [/^טעמים טבעיים ?\(.*$/g, 'חומרי טעם וריח'],
  // "שמן דקלים לא מוקשה" הוא לא שומן מוקשה
  [/\s*\(\s*(?:לא|אינו|אינם|בלתי) ?מוקש(?:ה|ים|ות)\s*\)|[\s,]+(?:לא|אינו|אינם|בלתי) ?מוקש(?:ה|ים|ות)/g, ''],
  [/חלבון ביצים/g, 'חלבון ביצה'], [/^חלבון שקדים אורגני$/g, 'חלבון שקדים'], [/מרוכז וממותק/g, 'מרוכז ממותק'], [/^חלב רזה מרוכז ממותק/g, 'חלב מרוכז ממותק'],
  [/^עמילני?ם? (?:(?!לא )[^,():])*מפורק(?:ים|ית)?(?: חלקית)?/g, 'עמילן מפורק'], [/^עמילן (?:(?!לא )[^,():])+ מעובד/g, 'עמילן מעובד'],
  [/^חלבוני סויה/g, 'חלבון סויה'], [/^חלבון תירס שעבר הידרוליזה/g, 'חלבון צמחי מפורק'], [/^E ?\(E.*$/g, 'ויטמין E'], [/גופית דו חמצנית/g, 'גופרית דו חמצנית'],
  [/^שמרי טעם$/g, 'תמצית שמרים'], [/^ס\s?וכר/g, 'סוכר'], [/^מי מעיין$/g, 'מים'], [/^פחמן-דו חמצני$/g, 'פחמן דו חמצני'], [/^אסקורביל פלמיטט\..*$/g, 'אסקורביל פלמיטט'],
  [/^משפר(?:י)?(?: בייגל)?$/g, 'משפר אפייה'], [/^(?:אבקת )?תיבול(?=\s*(?:\(|$))/g, 'תבלינים'], [/^חבלינים$/g, 'תבלינים'], [/^מיצב /g, 'מייצב '], [/צלוליז/g, 'צלולוז'],
  [/^תירוש ענבים.*$/g, 'תירוש ענבים'], [/^שעועיות אדומה/g, 'שעועית אדומה'], [/^אפונת גן$/g, 'אפונה'], [/^אבקת קקאןו$/g, 'אבקת קקאו'], [/^אבקת חרובין$/g, 'אבקת חרובים'],
  [/^ירוקות מיובשים|^ירק מיובש$/g, 'ירקות מיובשים'], [/^אצום ים$/g, 'אצות ים'], [/^מונע התגבשות \(2551\)$/g, 'E551'], [/^חומר(?:ים)? מונע(?:ים)? התגישות(?: \(.*)?$|^חומרים מונעים התגיישות$/g, 'חומר מונע התגיישות'],
  [/^חומר סופג לחו$/g, 'סופח לחות'], [/^צמאקו/g, 'צימאקאו'], [/^מיץ (?:מנדרינה|קלמטינה)(?= |$).*$/g, 'מיץ מנדרינות'], [/^תמצית גווארנה$/g, 'גוארנה'], [/^אבקת ש ום גבישי$/g, 'אבקת שום'],
  [/^שינוקי ומלך היער$/g, 'פטריות'], [/^שושמשום/g, 'שומשום'], [/^רכז אשכוליות(?=\s*(?:\(|$)).*$/g, 'רכז מיץ אשכוליות'], [/^מלפפוני(?=\s|$)|^מלפפנים/g, 'מלפפונים'], [/^זרעי חמניות$/g, 'גרעיני חמנייה'],
  [/^מיץ לימו$/g, 'מיץ לימון'], [/^קליפת לימו$/g, 'קליפת לימון'], [/^אבקת עגבניה$/g, 'אבקת עגבניות'], [/^אבקת מי גביה$/g, 'אבקת מי גבינה'], [/^תפ"א מיובשים$/g, 'תפוחי אדמה מיובשים'],
  [/^תפו"ע/g, 'תפוח עץ'], [/^חומר משמשר$/g, 'חומר משמר'], [/^אקסלפם$/g, 'אצסולפם K'], [/^(?:חולג'אן)$/g, 'גלנגל'], [/^תבליןפטריות.*$/g, 'פטריות'], [/^מסמכים\((.+)\)$/g, 'מסמיכים ($1)'],
  [/^אגוז \(מלך\)$/g, 'אגוזי מלך'], [/^ןיטמין E$/g, 'ויטמין E'], [/^אבקת שיבולת שואל/g, 'שיבולת שועל'], [/^לפתית מזוכך$/g, 'שמן לפתית'], [/^%4 אספרטם$/g, 'אספרטם'],
  [/^טעם עשן$|^טעם היקורי מעושן טבעי$/g, 'חומרי טעם וריח'], [/^טעמים טבעיים ומלאכותיים$/g, 'חומרי טעם וריח'], [/^עיסת קקאן$/g, 'עיסת קקאו'], [/^מחית אפרקסים/g, 'מחית אפרסקים'],
  [/^מיץ אשכוליוטת.*$/g, 'רכז מיץ אשכוליות'], [/^פפלפל שטה חריף$/g, 'פלפל'], [/^עלה דפנה$/g, 'עלי דפנה'], [/^שם קצוץ$/g, 'שום'], [/^מכיל סולופיט$/g, 'סולפיט'], [/^ממס \(פרופלין גליקול\)$/g, 'ממס: פרופילן גליקול'],
  [/^רכז פירות$/g, 'רכזי פירות'], [/^מיץ פרי(?=\s*(?:\(|$)).*$/g, 'מיצי פירות'], [/^שאור נבט.*$/g, 'מחמצת'], [/^ניאצינמיד$/g, 'ניאצין'], [/^דומדמנית/g, 'דומדמניות'],
  // רכיב שהופק ממזון הוא לא המזון עצמו: תמצית שמרים היא לא שמרים, וחלבון אורז הוא לא אורז
  [/^(?:אבקת )?(?:אוטוליזט|מיצוי|תמצית) (?:של )?שמרים(?= |$|\()/g, 'תמצית שמרים'],
  [/^סיבי (?:חיטה|תירס|אפונה|תפוח(?:ים| עץ)?|ירקות|תפו"א|תפוחי? אדמה|סויה|הדרים|שיבולת שועל)(?: מסיסים)?(?=\s*(?:\(|\d|$))/g, 'סיבים תזונתיים'],
  [/^חלבון (?:אורז|חומוס|פול|חרובים|שקדים|תפוח[ -]?אדמה|תירס|מורטב מן הצומח)(?=\s*(?:\(|\d|$))/g, 'חלבון שהופק מצמחים'],
  [/^עמילני? (?:תירס|תפוחי? אדמה|תפו"א|טפיוקה|חיטה) מעובד(?:ים)?(?=\s*(?:\(|\d|$))/g, 'עמילן מעובד'],
  [/^מים מינרלי?ים(?: טבעיים)?(?: מבעבעים| מוגזים)?(?=\s*(?:\(|\d|$))/g, 'מים מינרליים טבעיים'],
  [/^קמח (?:חטה|חיטב|יחטה|חחיטה|חיט(?= לבן))(?=\s|\(|$)/g, 'קמח חיטה'], [/^קמח שפון/g, 'קמח שיפון'], [/^קמח זויה$/g, 'קמח סויה'], [/^קמח כוסמיין/g, 'קמח כוסמין'], [/^קמח כוסמיןמלא/g, 'קמח כוסמין מלא'],
  [/^קמח זרעי פשתה/g, 'זרעי פשתן'], [/^קמח זרעי גואר/g, 'גואר גאם'], [/^קמח קונגאק/g, "קנג'אק"],
  [/^קמח חיטה( לבן)? מועשר(?=\s*(?:\(|\d|$)).*$/g, 'קמח חיטה$1'],
  [/^שמן (חמניות|קנולה|לפתית)[^,:()]*חומצה (?:אולאית|טולאית).*$/g, 'שמן $1'], [/^שמן (חמניות|לפתית)[^,:()]*בחומצה אולאית.*$/g, 'שמן $1'],
];
const fixTypos = s => TYPOS.reduce((t, [re, to]) => t.replace(re, to), s);

// ——— חומר מסוים בתוך קבוצה ———
// המילון מכיל קבוצות של מוצרים מסוימים, כמו "חומר משמר (E202)". אסור להשתמש בהסבר שלהן למוצר אחר
// שכתוב בו "חומר משמר (נתרן בנזואט)": מסבירים את מה שכתוב בסוגריים, ולא את מה שהיה במוצר מהמילון.
const FUNC_NAME = '(?:חומר(?:י|ים)?\\s+)?(?:משמר(?:ים)?|מווסת(?:י)?\\s+חומציות|חומציות|מאכל|צבע(?:י|ים)?(?:\\s+מאכל)?(?:\\s+טבעי(?:ים)?)?|מתחלב(?:ים)?|מייצב(?:ים)?(?:\\s+צמחי(?:ים)?)?|מסמיך|מסמיכים|הסמכה|מקריש(?:ים)?|ממתיק(?:ים)?|מחזק(?:י)?\\s+טעם|מגביר(?:י)?\\s+(?:טעם|חוזק)|הלחה|התפחה|תפיחה|מתפיח(?:ים)?|(?:מעכב|נוגד|מונע)(?:י)?\\s+חי?מצון|(?:מונע|מונעי)\\s+(?:התגיישות|התגבשות)|למניעת\\s+התגיישות|(?:ל)?טיפול\\s+בקמח|הזגה|זיגוג|הברקה|מילוי|משפר(?:י)?\\s+אפי+ה|חומצ(?:ה|ות|ת)(?:\\s+מאכל)?|עמיל(?:ן|נים)\\s+(?:מעובד(?:ים)?|מותאם))';
const FUNC = new RegExp(`^${FUNC_NAME}$`);
const FUNC_PREFIX = new RegExp(`^${FUNC_NAME}\\s*[:\\-–]?\\s+(?=\\S)`);
// שמות חומרים בעברית, בכל צורות הכתיב הנפוצות, ומספר ה-E שלהם
const SALT = { K: '(?:אשלגן|פוטסיום)', NA: '(?:נתרן|סודיום)', CA: '(?:סידן|קלציום)' };
const SUBSTANCES = [
  [`${SALT.K}\\s+סורב(?:ט|אט)|סורב(?:ט|אט)\\s+${SALT.K}`, 202], ['חומצה\\s+סורבית', 200],
  [`${SALT.NA}\\s+בנזו?אט|בנזו?אט\\s+${SALT.NA}`, 211], [`${SALT.K}\\s+בנזו?אט`, 212], ['חומצה\\s+בנזואית', 210],
  [`${SALT.CA}\\s+פרופיונ(?:ט|אט)`, 282], [`${SALT.NA}\\s+ניטריט`, 250], [`${SALT.K}\\s+ניטריט`, 249], [`${SALT.NA}\\s+ניטרט`, 251], [`${SALT.K}\\s+ניטרט`, 252],
  [`${SALT.NA}\\s+(?:מטא?\\s?ביסולפיט|מטא?ביסולפיט)`, 223], [`${SALT.K}\\s+(?:מטא?\\s?ביסולפיט)`, 224], [`${SALT.NA}\\s+ביסולפיט`, 222], ['גופרית\\s+דו[\\s-]*חמצנית', 220],
  ['חומצ(?:ת\\s+לימון|ה\\s+(?:ציטרית|ציטריט))', 330], ['חומצה\\s+לקטית', 270], ['חומצה\\s+אצטית', 260], ['חומצ(?:ה\\s+מאלית|ת\\s+תפוחים)', 296], ['חומצה\\s+(?:זרחתית|זרחנית|פוספורית)', 338],
  ['חומצה\\s+אסקורבית|ויטמין\\s+C', 300], [`${SALT.NA}\\s+אסקורבט`, 301],
  [`(?:תלת\\s*|טרי\\s*|דו\\s*|די\\s*)?${SALT.NA}\\s+(?:טרי\\s*)?ציטר(?:ט|אט)|טרי\\s?${SALT.NA}\\s+ציטר(?:ט|אט)`, 331], [`${SALT.K}\\s+ציטר(?:ט|אט)`, 332], [`${SALT.CA}\\s+ציטר(?:ט|אט)`, 333],
  [`${SALT.NA}\\s+לקטא?ט`, 325], [`${SALT.K}\\s+לקטא?ט`, 326],
  [`${SALT.NA}\\s+(?:די[\\s-]*|דו[\\s-]*)?אצטט|${SALT.NA}\\s+דיאצטט`, 262], [`${SALT.NA}\\s+(?:אריתורבט|אריטורבט|איזואסקורבט)`, 316], ['אסקורביל\\s+פלמי?טט', 304], ['חומצה\\s+פומרית', 297], ['(?:מיצוי|תמצית)\\s+רוזמרין', 392], ['ביוטילייטד\\s+הידרוקסיאניסול|בוטיליטיד\\s+הידרוקסיאניזול|BHA', 320],
  ['אספרט(?:יים|אם|יים)', 951], ['א[צס]ס?ולפא?ם(?:[\\s-]*(?:K|קיי?|אשלגן))?', 950], ['סוכרלוז', 955], ['סכרין', 954], ['ציקלמט', 952], ['סטיביה|סטביה|סטיביול\\s+גליקוזידים?|גליקוזידים\\s+של\\s+סטיביול', 960],
  ['מלטיטול', 965], ['סורביטול', 420], ['קסיליטול', 967], ['אריתרי[טת]ול', 968], ['מניטול', 421],
  ['(?:גואר\\s+גא?ם|גומי\\s+גואר|גאם\\s+גואר|שרף\\s+גואר|גואר)', 412], ['(?:קסנטה?ן|קסנתא?ן|קסאנטן)(?:\\s+גא?ם)?|(?:גאם|גומי)\\s+קסנטן', 415], ["קר[אג]?ג'?י?נ+[אי]?ן|קרג'?י?ננ?ן|קראג'?ינאן|קרגינן|קראגינן|קראגנן", 407],
  ['גאם\\s+חרובים|(?:לוקוסט|לוקסט)\\s+בין\\s+גאם|גומי\\s+(?:מזרעי\\s+)?חרובים', 410], ['(?:גומי\\s+ערביק?|גאם\\s+(?:ערבי|ערביק|אקציה)|גומי\\s+אקציה|גאם\\s+אראביק)', 414], ["ג'?ל[אי]?ן\\s+גאם|ג'לאן\\s+גאם", 418],
  ['פקטין', 440], ['אגא?ר(?:[\\s-]*אגא?ר)?', 406], [`${SALT.NA}\\s+אלגינט`, 401], ['(?:קרבוקסי\\s*מתיל\\s*(?:צלולוז|תאית)|CMC)', 466], ['(?:מיקרו\\s*קריסטלין\\s+)?צלולוז(?:\\s+מיקרו\\s*קריסטלינית)?', 460],
  ['מונו\\s*(?:ו|\\/|-)?\\s*(?:ו?-?\\s*)?די[\\s-]*גליצרידים?(?:\\s+של\\s+חומצות\\s+שומן)?', 471], ['לציטין(?:\\s+(?:מ)?(?:סויה|לפתית|ליפתית|חמניות|חמנייה|קנולה))?|ליציטין(?:\\s+\\S+)?|לציטינים', 322], ['גליצר(?:ול|ין)', 422], ['פרופילן\\s+גליקול', 1520],
  [`(?:סודה\\s+לשתי+ה|${SALT.NA}\\s+(?:מימן\\s+)?(?:ביקרבונט|ביקרובנט|קרבונט(?:ים)?|פחמתי|הידרוג'?ן\\s+קרבונט))`, 500], [`${SALT.K}\\s+(?:ביקרבונט|קרבונט)`, 501], ["אמוניום\\s+(?:ביקרבונט|קרבונט|הידרוג'?ן\\s+קרבונט)", 503],
  [`(?:די|דו)\\s*${SALT.NA}\\s+(?:די|דו|פירו)\\s*פוספט|${SALT.NA}\\s+(?:פירופוספט|חומצי\\s+פירופוספט)|דיפוספט(?:ים)?|פירופוספט`, 450], ['(?:פנטסודיום\\s+)?טרי\\s*פוליפוספט|(?:פנטסודיום\\s+)?טרי\\s*פוספט(?:ים)?', 451], ['פולי\\s*פוספט(?:ים)?', 452],
  [`(?:מונו|טרי|חד|תלת)?\\s*${SALT.CA}\\s+פוספט`, 341], [`${SALT.NA}\\s+פוספט`, 339], [`${SALT.K}\\s+פוספט`, 340], [`${SALT.CA}\\s+כלורי?ד?`, 509], [`${SALT.K}\\s+כלורי?ד?`, 508], ['סיליקון\\s+(?:דיאוקסיד|די\\s*אוקסיד|דו[\\s-]*חמצני)|צורן\\s+דו[\\s-]*חמצני', 551],
  ['מונוסודיום\\s+גלוטמט|מונו\\s+סודיום\\s+גלוטמט|MSG', 621], ['(?:דיסודיום|די\\s+סודיום|דינתרן)\\s+אינוזי?נ(?:ט|אט)', 631], ['(?:דיסודיום|די\\s+סודיום|דינתרן)\\s+גואנילא?ט', 627],
  ['קרמל', 150], ['כורכומין', 100], ['קרמין|קוצ\'ינאל', 120], ['(?:בטא[\\s-]*)?קרוטן|קרוטנואידים', 160], ['אנ[טת]וציאנינים?(?:\\s+מ.*)?', 163], ['(?:רכז\\s+(?:מיץ\\s+)?|תמצית\\s+)סלק(?:\\s+אדום)?|אדום\\s+סלק', 162], ['אנא?טו|ליקופן|תמצית\\s+פפריקה', 160], ['(?:בריליאנט\\s+בלו|כחול\\s+מבריק).*', 133], ['כלורופיל', 140], ['כלורופילין', 141], ['טרטרזין', 102], ['פונסו(?:\\s+4R)?', 124],
  ['(?:שעוו?[הת]\\s+)?קא?רנא?ובה(?:\\s+ווקס)?', 903], ['שעוות\\s+דבורים', 901], ['שלא?ק', 904],
].map(([src, e]) => [new RegExp(`^(?:${src})$`, 'i'), e]);

// "פוטסיום סורבט" → 202; null כשהשם אינו חומר מוכר
export function substanceCode(name) {
  const n = String(name || '').replace(/\([^)]*\)/g, ' ').replace(/\d+(\.\d+)?\s*%/g, ' ').replace(/[*"]/g, '').replace(/\s+/g, ' ').replace(/^[\s.:-]+|[\s.:-]+$/g, '');
  if (!n || n.length > 45) return null;
  const hit = SUBSTANCES.find(([re]) => re.test(n));
  return hit ? hit[1] : null;
}
function fromCode(name, code) {
  const r = roleByENumber(code), info = eInfo(code);
  if (!r || !info) return null;
  return { name, type: r[0], risk: info[1] || r[1], nova: r[2], reason: tr(`${info[0]} (E${code}). ${info[2]}`, `E${code}. ${info[3]}`), how: 'enum' };
}

const RISK_ORDER = { safe: 0, caution: 1, danger: 2 };
const NOVA_ORDER = { whole: 0, culinary: 1, additive: 2, processed: 3, marker: 4 };
const worst = (list, order, f) => list.reduce((a, x) => (order[f(x)] > order[a] ? f(x) : a), f(list[0]));
// מה כתוב בסוגריים: "E-407, E-412" / "גואר גאם, קסנטן" / "471"
function groupParts(inner) {
  const text = inner.trim().replace(/^[([{]+|[)\]}]+$/g, '').replace(/\s*\+\s*/g, ', ')
    // "E500ii", "E-450(i)", "ii460E", "471-E", "1442E" → E500, E450, E460...
    .replace(/E\s*-?\s*(\d{3,4})\s*(?:\([ivx]+\)|[a-z]{1,3}(?![a-z]))?/gi, 'E$1')
    .replace(/(^|[^\dE])(?:[ivx]{1,3})?(\d{3,4})\s*(?:[a-z]{1,3})?\s*-?\s*E(?![a-z\d])/gi, '$1E$2');
  return splitIngredients(text)
    .flatMap(p => /^[^()]*\sו-?\s?[^()]*$/.test(p) && p.split(/\sו-?\s?/).every(x => substanceCode(x) || /^E?\s?-?\d{3,4}/i.test(x)) ? p.split(/\sו-?\s?/) : [p])
    .map(p => (/^\d{3,4}[a-z]{0,3}$/i.test(p.trim()) ? `E${p.trim()}` : p.trim()))
    .filter(p => p.length > 1);
}
const firstSentence = t => { const m = String(t).match(/^.*?[^\s\d.]{2,}\)?\.(?=\s|$)/); return m ? m[0] : String(t); };
// הסבר לקבוצה לפי הרכיבים שבתוכה. base: המונח שלפני הסוגריים, dict: הערך של הקבוצה במילון (אם יש)
function explainGroup(name, base, inner, dict) {
  const isFunc = FUNC.test(base);
  const parts = groupParts(inner).map(p => identifyIngredient(p)).filter(p => p.how !== 'unknown' && p.how !== 'partial');
  const kind = genericKind(base);
  const g = kind && GENERIC[kind];
  // "ממתיק" במילון שאול ממוצר עם אספרטיים. מלטיטול, אריתריטול וסטיביה אינם ממתיקים מלאכותיים
  const artificial = !dict || dict.type !== 'ממתיק מלאכותי' || parts.some(p => p.type === 'ממתיק מלאכותי');
  const type = dict ? (artificial ? dict.type : 'ממתיק') : kind || (base === 'מילוי' ? 'רכיב מורכב' : parts[0] && parts[0].type);
  const baseNova = dict ? dict.nova : kind ? (['חומר משמר', 'מווסת חומציות', 'חומר התפחה', 'נוגד חמצון', 'חומר הלחה'].includes(kind) ? 'additive' : 'marker') : null;
  if (!parts.length) {
    if (g) return { name, type, risk: g[1], nova: baseNova, reason: tr(g[2], g[3]), how: 'generic' };
    if (dict) return { name, type, risk: dict.risk, nova: dict.nova, reason: tr(`${loc(type)}. התווית לא מפרטת מספיק כדי להסביר יותר.`, `${showType(type)}. The label doesn’t give enough detail to say more.`), how: 'generic' };
    return null;
  }
  const sorted = [...parts].sort((a, b) => RISK_ORDER[b.risk] - RISK_ORDER[a.risk]);
  const seen = new Set(), lines = [];
  for (const p of sorted) {
    const full = loc(p.reason), text = p.risk === 'safe' && parts.length > 1 ? firstSentence(full) : full;
    if (seen.has(text)) continue;
    seen.add(text);
    const label = p.name.replace(/\s*\(.*$/, '').trim();
    lines.push(p.how === 'enum' || full.startsWith(label) ? text : `${loc(label)}: ${text}`);
  }
  const more = lines.length - 4;
  const reason = lines.slice(0, 4).join(' ') + (more > 0 ? tr(more === 1 ? ' ועוד רכיב אחד.' : ` ועוד ${more} רכיבים.`, ` And ${more} more.`) : '');
  const partNova = worst(parts, NOVA_ORDER, p => p.nova);
  // תוסף: התפקיד קובע את הסיווג. מזון מורכב (שוקולד, רוטב): הרכיב המעובד ביותר קובע
  const nova = isFunc && baseNova ? baseNova : baseNova && NOVA_ORDER[baseNova] > NOVA_ORDER[partNova] ? baseNova : partNova;
  return { name, type, risk: worst(parts, RISK_ORDER, p => p.risk), nova, reason, how: 'group', parts };
}
// השם מופיע כמילה: לפניו אין אות (חוץ מאות שימוש אחת) ואחריו אין אות (חוץ מסיומת רבים)
const wholeWord = (text, w) => {
  for (let i = text.indexOf(w); i >= 0; i = text.indexOf(w, i + 1)) {
    const before = text.slice(0, i), after = text.slice(i + w.length);
    if (/(?:^|[^א-ת])[ובמלהשכ]?$/.test(before) && /^(?:ים|ות|י|ה|ת)?(?:$|[^א-ת])/.test(after)) return true;
  }
  return false;
};
const norm = s => String(s).replace(/[^א-תA-Za-z0-9]/g, '').toLowerCase();

// חומר שמסומן "בעייתי" מקבל את הסימון גם כשהוא כתוב בתוך סוגריים, אחרי נקודתיים או בקוד בלבד
export function identifyIngredient(raw) {
  const r = identify(raw);
  if (r.risk === 'danger') return r;
  const found = hazards(raw);
  if (!found.length) return r;
  // ההסבר הקיים כבר אומר את זה: רק הסימון חסר, ואין טעם לכתוב פעמיים
  if (found.length === 1 && r.how !== 'unknown' && !/רק בשביל המראה|only for (?:looks|appearance)/i.test(loc(r.reason || '')) && /באיחוד האירופי|ניטריט או ניטרט|קבוצה 2B|European Union|in the EU|Nitrite or nitrate|Group 2B/i.test(loc(r.reason || ''))) return { ...r, risk: 'danger' };
  const note = found.map(h => `${tr(h.he, h.en)}: ${tr(h.why[0], h.why[1])}`).join(' ');
  const color = /\(E1/.test(found[0].he);
  if (r.how === 'unknown') return { ...r, type: color ? 'צבע מאכל' : 'חומר משמר', risk: 'danger', nova: color ? 'marker' : 'additive', reason: note, how: 'enum' };
  return { ...r, risk: 'danger', reason: `${note} ${loc(r.reason || '')}`.trim() };
}

function identify(raw) {
  const name = raw.trim();
  const fixed = fixTypos(name);
  // הסימון joined עובר הלאה, אחרת כלל שמפריד מילים וחיבור מילים היו קוראים זה לזה בלי סוף
  if (fixed !== name) { const r = identifyIngredient(raw.joined ? Object.assign(new String(fixed), { joined: true }) : fixed); if (r.how !== 'unknown') return { ...r, name }; }
  const hit = getIngredient(name);
  if (hit) return { name, ...hit, key: INGREDIENTS[name] ? name : canonicalName(name), how: 'exact' };
  const clean = canonicalName(name);
  // שם כללי בלי פירוט ("חומר משמר", "מייצבים"): הסבר כללי, ולא ההסבר של חומר מסוים מהמילון
  const kind = genericKind(clean);
  if (kind) {
    const g = GENERIC[kind];
    const nova = ['חומר משמר', 'מווסת חומציות', 'חומר התפחה', 'נוגד חמצון', 'חומר הלחה'].includes(kind) ? 'additive' : 'marker';
    return { name, type: kind, risk: g[1], nova, reason: tr(`${g[2]} התווית לא מפרטת איזה חומר בדיוק.`, `${g[3]} The label doesn’t say exactly which one.`), how: 'generic' };
  }
  // "חומר משמר: נתרן בנזואט": מזהים את החומר שאחרי הנקודתיים
  const colon = clean.indexOf(':'), paren = clean.indexOf('(');
  if (colon > 0 && (paren < 0 || colon < paren)) {
    const sub = clean.slice(colon + 1).trim();
    if (sub && sub.length >= 3) {
      const head = clean.slice(0, colon).trim();
      if (FUNC.test(head) && (/^[([]/.test(sub) || groupParts(sub).length > 1)) { const g = explainGroup(name, head, sub, null); if (g && g.how === 'group') return g; }
      const r = identifyIngredient(sub);
      if (r && ['exact', 'dict', 'enum', 'group'].includes(r.how)) return { ...r, name };
    }
  }
  // התאמה לפי מילון בלי סוגריים
  const base = clean.replace(/\s*\(.*\)\s*$/, '').trim();
  // אם בסוגריים יש תוסף ("פירות יער (תות, פרוקטוז)"), השם שבחוץ לא קובע לבד, כדי לא להעלים את התוסף
  const inner = clean.slice(base.length);
  const hidesAdditive = NEW_KEYS.has(base) && /מתחלב|מייצב|ממתיק|טעם וריח|צבע|פרוקטוז|סירופ|E-?\s?\d{3}/i.test(inner);
  if (inner && FUNC.test(base)) {
    const d = plainKeys().find(([, plain]) => plain === base);
    const r = explainGroup(name, base, inner, d && INGREDIENTS[d[0]]);
    if (r) return r;
  }
  if (!hidesAdditive) {
    // קודם ערך של השם עצמו, ורק אחריו קבוצה מהמילון, ורק אם מה שבסוגריים זהה או שאין סוגריים
    if (INGREDIENTS[base]) {
      const own = INGREDIENTS[base];
      // "שוקולד חלב (סוכר, חמאת קקאו, מתחלב E476)": ההסבר של השוקולד, אבל התוספים שבתוכו נספרים
      const parts = inner && inner.includes(',') ? groupParts(inner).map(p => identifyIngredient(p)).filter(p => !['unknown', 'partial'].includes(p.how)) : [];
      const nova = parts.length ? worst([own, ...parts], NOVA_ORDER, p => p.nova) : own.nova;
      return { name, ...own, nova, key: base, how: 'dict' };
    }
    const d = plainKeys().find(([, plain]) => plain === base);
    if (d) {
      const dInner = d[0].slice(d[1].length), own = INGREDIENTS[d[0]];
      const eOnly = /^\s*\(\s*E\s*-?\s*\d{3,4}[a-z]*\s*\)$/i.test(dInner) && !FUNC.test(base); // "חומצה סורבית (E200)": אותו חומר
      if (eOnly || norm(dInner) === norm(inner)) return { name, ...own, key: d[0], how: 'dict' };
      return explainGroup(name, base, inner, own);
    }
  }
  const code = substanceCode(clean.replace(FUNC_PREFIX, ''));
  if (code) { const r = fromCode(name, code); if (r) return r; }
  // מספר E
  // גם בכתיב ההפוך של חלק מהרשתות: "422E" במקום "E422"
  const e = clean.match(/E\s*-?\s*(\d{3,4})/i) || clean.match(/(?:^|[^\d])(\d{3,4})[a-z]{0,3}\s*-?\s*E(?![a-z])/i);
  // "מילוי בטעם תות (סוכר, פקטין, E333, צבעי מאכל E124)": מסבירים את כל מה שבסוגריים, ולא רק את התוסף הראשון
  // "רוטב [מי גבינה, מלטודקסטרין, גבינה (חלב)]": הפירוט מתחיל בסוגר המרובע. באבקת אפייה התוספים הם חומרי תפיחה, ולא סימן לעיבוד
  const square = clean.match(/^([^()[\]]*)(\[.*)$/);
  const head = square ? square[1].trim() : base, detail = square ? square[2] : inner;
  const insideOnly = re => detail.includes(',') && !re.test(head) && !FUNC.test(head) && !/^(?!.*מייצב).*(?:אבק[הת]? ?ת? ?אפי+ה|[אט]בקות אפי+ה|תפיח|טפיחה|התפח|מתפיח)/.test(head);
  // כשבסוגריים יש רק תוספים ("חומרים מייצבים ומתחלבים (E471, גואר גאם)") שומרים את סוג התוסף
  // התוסף שזוהה נשמר ברשימה גם כשהוא בסוגריים פנימיים ("חומץ (סולפיט)"), כדי שלא ייעלם מהאזהרות
  const compound = (type, risk, nova, keep = true) => {
    const g = explainGroup(name, head, detail, null);
    if (!g || g.how !== 'group') return null;
    return { ...g, type: g.parts.every(p => p.nova === 'additive' || p.nova === 'marker') ? type : 'רכיב מורכב',
      risk: worst([g, { risk }], RISK_ORDER, p => p.risk),
      parts: keep && !g.parts.some(p => p.type === type) ? [...g.parts, { name, type, risk, nova, how: 'keep' }] : g.parts };
  };
  if (e && insideOnly(/E\s*-?\s*\d{3}|\d{3}\s*-?\s*E/i)) { const r = roleByENumber(e[1]); const g = r && compound(r[0], r[1], r[2], e[1] !== '170'); if (g) return g; }
  if (e) {
    const r = roleByENumber(e[1]);
    if (r) {
      const info = eInfo(e[1]);
      if (info) return { name, type: r[0], risk: info[1], nova: r[2], reason: tr(`${info[0]} (E${e[1]}). ${info[2]}`, `E${e[1]}. ${info[3]}`), how: 'enum' };
      const g = genericReason(r[0]);
      return { name, type: r[0], risk: r[1], nova: r[2], reason: g ? tr(`E${e[1]}: ${g}`, `E${e[1]}: ${g}`) : tr(`זוהה לפי מספר E${e[1]}: ${r[0]}.`, `Identified by its E-number, E${e[1]}: ${showType(r[0]).toLowerCase()}.`), how: 'enum' };
    }
  }
  for (const [re, type, risk, nova] of KEYWORDS) {
    if (re.test(clean)) {
      // "ממרח פטריות (פטריות, שמן חמניות, זיתים)": השמן כתוב רק בסוגריים, ולכן זה רכיב מורכב ולא שמן
      if (insideOnly(re)) { const g = compound(type, risk, nova); if (g) return g; }
      const b = type === 'רכיב בישול' ? basicInfo(clean) : null;
      if (b) return { name, type, risk: b.risk, nova, reason: tr(b.he, b.en), how: 'keyword' };
      const g = genericReason(type);
      return { name, type, risk, nova, reason: g || tr(`זוהה לפי מילת מפתח: ${type}.`, `Identified by a keyword: ${showType(type).toLowerCase()}.`), how: 'keyword' };
    }
  }
  // מילה שנחתכה ברווח בטקסט המקור ("מ לח", "סו כר", "חומרי טע ם וריח"): מחברים כל פעם רווח אחד,
  // ומקבלים רק התאמה מדויקת למילון, כדי לא לזהות בטעות רכיב אחר
  if (!raw.joined && /\s/.test(base) && !/[:()]/.test(base) && base.length <= 40) {
    const parts = base.split(/\s+/);
    for (let i = 0; i < parts.length - 1; i++) {
      const joined = [...parts.slice(0, i), parts[i] + parts[i + 1], ...parts.slice(i + 2)].join(' ');
      const r = identifyIngredient(Object.assign(new String(joined), { joined: true }));
      if (r && ['exact', 'dict', 'generic', 'enum'].includes(r.how)) return { ...r, name };
    }
  }
  // רכיב שמכיל שם מהמילון (המילה הארוכה ביותר)
  // בגבול מילה בלבד ("אינזימים" אינם מים), ובלי מה שבא אחרי "ללא" או "דל" ("חלב ללא שומן" הוא חלב)
  const core = clean.replace(/\s(?:ללא|נטול|נטולת|דל|דלת|בלי|נארז|המוצר|רכיב זה|שאינם|שאינו|לשמירה|לשמירת)(?=\s).*$/, '')
    .replace(/\([^()]*גלוטן[^()]*\)/g, ' ')
    .replace(/^([\u05d0-\u05ea]+)\s+משומר(?=$|[\s:]).*$/, '$1'); // "שום משומר" הוא שום, ולא התבלין שומר
  // "אבקה בטעם עוף" אינה עוף: מה שבא אחרי "בטעם" הוא טעם ולא רכיב
  const flavored = core.search(/(?:^|\s)בטעם(?=\s|$)/);
  const find = flavored < 0 ? core : core.slice(0, flavored);
  let best = null;
  for (const [k, plain] of plainKeys()) if (plain.length >= 3 && (!best || plain.length > best[1].length) && find.includes(plain) && wholeWord(find, plain)) best = [k, plain];
  if (!best && flavored >= 0) return { name, type: 'חומרי טעם', risk: 'caution', nova: 'marker', reason: tr('רכיב "בטעם": הטעם מגיע בדרך כלל מחומרי טעם, ולא בהכרח מהמזון שמופיע בשם.', 'A "flavored" ingredient: the taste usually comes from flavorings, not necessarily from the food it is named after.'), how: 'keyword' };
  if (best) {
    const own = INGREDIENTS[best[0]];
    // "מחיות פרי (בננה, אפרסק, תפוח)": ההתאמה נמצאת רק בתוך הסוגריים, ולכן מסבירים את כל מה שכתוב שם ולא פרי אחד
    if (inner.includes(',') && !wholeWord(base, best[1])) {
      const g = explainGroup(name, base, inner, null);
      if (g && g.how === 'group') return { ...g, type: 'רכיב מורכב' };
    }
    if (best[0] !== best[1] && !INGREDIENTS[best[1]]) return explainGroup(name, best[1], inner, own);
    const k = INGREDIENTS[best[1]] ? best[1] : best[0];
    return { name, ...INGREDIENTS[k], key: k, how: 'partial' };
  }
  const again = respell(name);
  if (again) { const r = identifyIngredient(again); if (r.how !== 'unknown') return { ...r, name }; }
  return { name, type: 'לא מזוהה', risk: 'caution', nova: 'whole', reason: tr('הרכיב לא נמצא במילון שלנו. הוא נספר כמזון בסיסי, ולכן כדאי לבדוק אותו בעצמכם.', 'This ingredient isn\'t in our dictionary. It\'s counted as a basic food, so it\'s worth checking it yourself.'), how: 'unknown' };
}

// מקורות ששכחו פסיקים: "(E422) מתחלב (E471) חומר תפיחה" הם שלושה תוספים ולא אחד.
// מוסיפים פסיק רק אחרי סוגר או מספר E, ורק לפני מילה שפותחת רכיב חדש
const ADDITIVE_START = '(?:חומרי?ם? (?:טעם|משמר|מתחלב|מייצב|מווסת|מונע|תפיחה|התפחה|הלחה|מתפיח|מחזק)|מתחלב|מייצב|מייצבים|מתחלבים|מווסתי? חומציות|מעכבי? חמצון|מונעי? |צבעי? מאכל|מסמיך|מסמיכים|מחזקי? טעם|ממתיק|ממתיקים|מלח|סוכר|תבלינים)(?![א-ת])';
const NO_COMMA_CODE = new RegExp(`(\\)|(?:^|[^A-Za-z0-9])E\\s?-?\\s?\\d{3,4}[a-z]{0,3})\\s+(?=${ADDITIVE_START})`, 'gi');
// רשימה בלי אף מפריד: "אפונה 65% מלטוז תירס שמן צמחי דקלים מלח"
const NO_COMMA_WORD = /(אבקת|בלי|ללא|ו)?\s+(?=(?:סוכר|מים|מלח|קמח|שמן|סירופ|עמילן|חומרי? (?:טעם|משמר|מתחלב|מייצב)|חומרים (?:מייצבים|מתחלבים|משמרים)|מייצבים|מתחלב|מעכב|צבעי? מאכל|מלטוז|מלטודקסטרין|תבלינים)(?![א-ת]))/g;
function addMissingCommas(t) {
  t = t.replace(NO_COMMA_CODE, '$1, ');
  if (!/[,،;\n()]/.test(t)) {
    let n = 0; // "אבקת סוכר", "ללא מלח": לא מפרידים
    const out = t.replace(NO_COMMA_WORD, (m, before) => before ? m : (n++, ', '));
    if (n >= 2) t = out;
  }
  return t;
}

const PACKED = /(?:המוצר\s+)?(?:נארז|ארוז)ה?\s+ב(?:אוו?יר\s?ה|סביבה|אריזה|וואקום)[^,.;()]*(?:\([^()]*\))?\.?/g;
// "ללא גלוטן", "ללא חומרים משמרים": הצהרה על מה שאין במוצר. בלי הסינון הן נספרו כגלוטן וכחומר משמר
const ABSENT = /^["*\s]*(?:ללא|נטול(?:ת|י|ות)?|בלי|לא מכיל|אינו מכיל)\s[^():]*$/;

// פיצול רשימת רכיבים לפי פסיקים, בלי לפצל בתוך סוגריים
// פסיק של המקור באמצע שם אחד: "קלציום ,כלוריד", "סוכר ,אינברטי", "חלב פרה, עיזים"
const CUT_PAIRS = [
  [/(קלציום|סידן|מגנזיום|אשלגן|נתרן|סודיום|פוטסיום)\s*,\s*(כלוריד|כלורי|קרבונט|אוקסיד|ציטראט|ציטרט|לקטאט|לקטט|סולפאט|סולפט|סורבט|פוספאט|פוספט)(?=\s*(?:[,.;)(]|$))/g, '$1 $2'],
  [/(אשלגן)\s*,\s*סורבת(?![א-ת])/g, '$1 סורבט'], [/מים\s+קלצום\s*,\s*קרבונט/g, 'מים, קלציום קרבונט'], [/קלצום\s*,\s*קרבונט/g, 'קלציום קרבונט'], [/אבץ\s*,\s*סולפאט/g, 'אבץ סולפאט'],
  [/סוכר\s*,\s*(?=אינברטי|אינוורטי)/g, 'סוכר '], [/גופרית\s*,\s*(?=דו[\s-]*חמצנית)/g, 'גופרית '],
  [/חומר\s*,\s*(?=התפחה)/g, 'חומר '], [/הדרוליזט\s*,\s*חלבון/g, 'הידרוליזט חלבון'], [/רגולטור\s*,\s*חומציות/g, 'מווסת חומציות'],
  [/(ויטמין A)\s*,\s*(?=פלמיטט)/g, '$1 '], [/חלב פרה\s*,\s*עיזים\s*,\s*כבשים/g, 'חלב פרה, חלב עיזים, חלב כבשים'],
];
export function splitIngredients(text) {
  let t = String(text || '').replace(/\r/g, '')
    .replace(/&#0?39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&');
  t = t.replace(/^\s*(רכיבים|מרכיבים)\s*[:：]\s*/, '');
  // "המוצר נארז באווירה מבוקרת לשמירה על איכות המוצר (חנקן)" הוא משפט על האריזה, ולא רכיב
  t = t.replace(PACKED, ', ');
  t = t.split(/(עלול ל ?הכיל|יכול להכיל|עשוי להכיל עקבות|מיוצר במפעל|ערכים תזונתיים|אלרגנים|תכולה תזונתית)/)[0];
  // "מכיל:" בסוף הרשימה הוא הצהרת אלרגנים (מכיל: גלוטן, סויה). "מכיל:" באמצע, כמו "מעטפת (60%), מכיל: מים, בורגול", הוא חלק מהרכיבים
  const whole = t;
  t = t.replace(/(^|[.\s])(המוצר\s+)?מכיל\s*:\s*(?:(?:גלוטן|חיטה|שעורה|שיבולת שועל|חלב|לקטוז|סויה|ביצים|ביצה|אגוזים|אגוזי עץ|בוטנים|שומשום|סלרי|חרדל|דגים|סולפיטים|גופרית דו חמצנית|לופין|רכיכות|סרטנים|שקדים|ו|\s|,|\.|\(|\))+)$/, '$1');
  if (!t.trim()) t = whole.replace(/^\s*(המוצר\s+)?מכיל\s*:\s*/, ''); // כל הרשימה היא "מכיל: גופרית דו חמצנית" (יין): זה הרכיב היחיד שפורט
  // סוגריים הפוכים מהמקור, כמו "(422E(" או "(E500ii(": מתקנים ל-"(E422)"
  t = t.replace(/\(([A-Za-z0-9][A-Za-z0-9 .\-]{0,20})\(/g, '($1)');
  // סוגר שלא נסגר (או שלא נפתח) לא אמור להדביק את כל שאר הרשימה לרכיב אחד: מוחקים רק אותו
  const open = [], drop = new Set();
  [...t].forEach((ch, i) => { if (ch === '(') open.push(i); else if (ch === ')') { if (open.length) open.pop(); else drop.add(i); } });
  open.forEach(i => drop.add(i));
  if (drop.size) t = [...t].filter((_, i) => !drop.has(i)).join('');
  // "צבע מאכל, (E-122)": הקוד שייך לרכיב שלפניו. "משמרים (E202), (E250)": קוד נפרד
  t = t.replace(/((?:צבע|צבעי|משמר|משמרים|מייצב|מייצבים|מתחלב|מתחלבים|מסמיך|מסמיכים|מאכל|חומציות|חמצון|טעם)\s*),\s*(?=\(\s*E\s*-?\s*\d{3})/g, '$1 ')
    .replace(/,\s*\(\s*(E\s*-?\s*\d{3}[^()]*)\)/g, ', $1');
  for (const [re, to] of CUT_PAIRS) t = t.replace(re, to);
  t = addMissingCommas(t);
  const out = []; let depth = 0, cur = '';
  for (const ch of t) {
    if ('([{'.includes(ch)) depth++;
    if (')]}'.includes(ch)) depth = Math.max(0, depth - 1);
    if (depth === 0 && /[,،;\n]/.test(ch)) { out.push(cur); cur = ''; continue; }
    cur += ch;
  }
  out.push(cur);
  return out
    .map(s => s.replace(/^[\s.\-–•*]+|[\s.]+$/g, '').trim())
    // "מעטפת: ...", "מכיל: מים", "תוספת: גופרית דו חמצנית": רק הרכיב עצמו
    .map(s => s.replace(/^(?:[^:()]{0,24}\s)?(?:מכיל|מכילה|רכיבים|תוספת|תוספות)\s*:\s*/, '').trim())
    // תרגום לאנגלית שמופיע אחרי הרשימה העברית (additives: sulphur dioxide)
    .map(s => s.replace(/\.\s*[A-Za-z][A-Za-z\s:,()-]*$/, '').trim())
    .filter(s => !NOT_INGREDIENT.test(s) && !ABSENT.test(s))
    .filter(s => s.length > 1 && (/[\u0590-\u05FF]/.test(s) || /^(E\s*-?\s*\d{3,4}[a-z]{0,3}|[A-Z]\d{0,2})\b/i.test(s)));
}

// משקאות אלכוהוליים לפי NOVA: בירה, יין וסיידר (מותססים) הם לפחות קבוצה 3; משקאות מזוקקים הם קבוצה 4.
// רשימת הרכיבים שלהם קצרה ("מים, לתת, כשות") ולא מגלה את זה, ולכן מזהים לפי שם המוצר.
export function analyzeLabel(text, name = '') {
  const items = splitIngredients(text).map(identifyIngredient);
  if (!items.length) return null;
  let nova = classifyItems(items, name);
  const n = String(name || '');
  const bump = (group, marker) => { nova = { ...nova, ...NOVA_GROUPS[group], group, markers: marker ? [...nova.markers, marker] : nova.markers }; };
  // צבע מאכל, מחזק טעם, ממתיק מלאכותי או שומן מוקשה שכתובים בתוך רכיב אחר
  const inside = nova.group < 4 && declared(items).find(([type]) => type !== 'חומר משמר');
  if (inside) bump(4, inside[1]);
  const kind = alcoholKind(n, items);
  if (kind === 'spirit' && nova.group < 4) bump(4, tr('משקה אלכוהולי מזוקק', 'distilled spirit'));
  else if (kind === 'fermented' && nova.group < 3) bump(3);
  // בירה ללא אלכוהול היא משקה מותסס ומעובד, ולא מזון טבעי
  else if (nova.group < 3 && /(^|[^א-ת])בירה/.test(n) && items.some(i => /לתת/.test(i.name || ''))) bump(3);
  // סילאן שרשום עליו רק "תמרים" הוא סירופ: סוכר חופשי כמו דבש ומייפל, ולא הפרי השלם
  if (items.length === 1 && /^(תמר|סילאן)/.test(String(items[0].name || '').replace(/^[^א-ת]+/, '')) && /(^|[\s(])(סילאן|דבש תמרים|סירופ תמרים)/.test(n)) items[0].syrup = true;
  // "רוטב רימונים" מרימונים בלבד הוא רכז: מיץ שאידו ממנו את המים
  if (items.length === 1 && /^(100% ?)?רימונ/.test(String(items[0].name || '')) && /(רוטב|רכז|דבש|סירופ) רימונים/.test(n)) items[0].syrup = true;
  const score = scoreItems(items, nova);
  return { items, nova, score, alcohol: !!kind };
}

const LABEL_EXAMPLE = 'קמח חיטה, סוכר, שמן דקלים, אבקת קקאו (5%), סירופ גלוקוז, מלח, מתחלב (לציטין סויה), חומרי תפיחה (E500, E503), חומרי טעם וריח';

export function renderLabel() {
  return `
    <main class="page" id="page-content">
      ${breadcrumb([TOOLS_CRUMB, [tr('בודק התווית', 'Label checker')]])}
      ${pageHero('🔬', tr('בודק התווית', 'Label checker'), tr('העתיקו את רשימת הרכיבים מאריזה של מוצר כלשהו, וקבלו סיווג NOVA, ציון עיבוד והסבר לכל רכיב', 'The checker reads ingredient lists written in Hebrew, as on Israeli labels. Copy the list from any product\'s package and get a NOVA classification, a processing score and an explanation for every ingredient'))}
      <div class="container narrow">
        <div class="label-box">
          <label for="label-input" class="label-title">${tr('רשימת הרכיבים, כפי שהיא כתובה על האריזה', 'The ingredient list in Hebrew, exactly as written on the package')}</label>
          <textarea id="label-input" rows="5" placeholder="${tr('לדוגמה', 'For example')}: ${LABEL_EXAMPLE}"></textarea>
          <div class="label-actions">
            <button class="btn btn-primary" id="label-run">${tr('בדיקה', 'Check')}</button>
            <button class="btn btn-ghost" id="label-example">${tr('דוגמה', 'Example')}</button>
            <button class="btn btn-ghost" id="label-clear">${tr('ניקוי', 'Clear')}</button>
          </div>
          <p class="muted small">${tr('הניתוח נעשה בדפדפן, לפי מילון הרכיבים שלנו וחוקי NOVA. רכיב שלא זוהה מסומן, וכדאי לבדוק אותו בעצמכם.', 'The analysis runs in your browser, using our ingredient dictionary and the NOVA rules. It works on Hebrew ingredient lists only. Unrecognized ingredients are flagged, so it\'s worth checking them yourself.')}</p>
        </div>
        <div id="label-result" aria-live="polite"></div>
      </div>
    </main>`;
}

// כמה מהרכיבים זוהו במילון. ברשימות אמיתיות כמעט הכל מזוהה (ב-95% מהמוצרים במאגר לפחות 83%),
// ואילו טקסט שנקרא לא נכון מצילום כמעט לא מזוהה בכלל. מתחת לסף לא מציגים ציון שעלול להטעות.
export const READ_OK = 0.8, READ_MIN = 0.5;
export function readQuality(r) {
  if (!r || !r.items.length) return { ratio: 0, known: 0, total: 0, unknown: [] };
  const unknown = r.items.filter(i => i.how === 'unknown');
  const known = r.items.length - unknown.length;
  return { ratio: known / r.items.length, known, total: r.items.length, unknown: unknown.map(i => i.name) };
}
export const unreadable = q => q.known === 0 || q.ratio < READ_MIN;
export function unreadableNoteHTML() {
  return `<div class="empty-note"><p><strong>${tr('את רוב המילים לא זיהינו כרכיבי מזון, ולכן לא נציג ציון שעלול להטעות.', 'We didn’t recognize most of the words as food ingredients, so we won’t show a score that could mislead.')}</strong> ${tr('בדקו שהטקסט הוא רשימת הרכיבים מהאריזה ושהוא כתוב נכון.', 'Check that the text is the ingredient list from the package and that it’s spelled correctly.')}</p></div>`;
}

// מה יש בדף, במבט אחד: רכיבים, מחירים וערכים. המחיר והטבלה נטענים אחר כך, והכפתור שלהם מופיע כשהם מוכנים
const jump = (to, title, text, hidden = false) => `<button type="button" data-jump="${to}"${hidden ? ' hidden' : ''}><strong>${title}</strong><span>${text}</span></button>`;
export function jumpsHTML(count, nutrition = false) {
  return `<div class="jumps">
    ${count ? jump('.ing-tools', count === 1 ? tr('רכיב אחד', '1 ingredient') : tr(`${count} רכיבים`, `${count} ingredients`), count === 1 ? tr('עם הסבר', 'explained') : tr('הסבר לכל אחד', 'each one explained')) : ''}
    ${jump('#price-slot', '', '', true)}
    ${jump('.nutri', tr('ערכים תזונתיים', 'Nutrition'), tr('הטבלה המלאה', 'full table'), !nutrition)}
  </div>`;
}
export function showJump(to, title = '', text = '') {
  const b = document.querySelector(`[data-jump="${to}"]`);
  if (!b) return;
  if (title) b.innerHTML = `<strong>${title}</strong><span>${text}</span>`;
  b.hidden = false;
}
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('[data-jump]');
  const to = b && document.querySelector(b.dataset.jump);
  if (to) window.scrollTo({ top: to.getBoundingClientRect().top + window.scrollY - 90, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
});

// רשימת רכיבים קריאה: שורה לכל רכיב עם הדירוג שלו, ולחיצה פותחת את ההסבר.
// ההסברים פתוחים מההתחלה: זה מה שאנשים באים לקרוא. מי שרוצה רשימה קצרה סוגר בלחיצה
export function ingListHTML(items, typeOf = loc) {
  return `
    <div class="ing-tools"><span>${tr('הסבר לכל רכיב', 'Every ingredient explained')}</span>
      <button type="button" class="text-link" data-ing-all>${tr('סגירת כל ההסברים', 'Close all')}</button></div>
    <ol class="ing-list">
      ${items.map(i => `
        <li class="ing-line ${i.how === 'unknown' ? 'is-unknown' : ''}"><details open>
          <summary><span class="ing-name">${escapeHtml(loc(i.name))}</span>${i.nova === 'marker' ? `<span class="nova-marker">${tr('סמן NOVA 4', 'NOVA 4 marker')}</span>` : ''}<span class="ing-risk ${RISK[i.risk].cls}">${i.how === 'unknown' ? tr('לא זוהה', 'Unknown') : RISK[i.risk].label}</span></summary>
          <div class="ing-more">
            <p class="ing-reason">${escapeHtml(loc(i.reason))}</p>
            <p class="ing-type">${escapeHtml(typeOf(i.type))}${i.how && i.how !== 'unknown' ? ` · ${ROLE[i.nova]}` : ''}${i.key ? ` · <a href="${ingLink(i.key)}">${tr('עוד על הרכיב', 'More about it')}</a>` : ''}</p>
          </div></details></li>`).join('')}
    </ol>`;
}
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('[data-ing-all]');
  if (!b) return;
  const all = [...b.closest('.ing-tools').nextElementSibling.querySelectorAll('details')], open = all.some(d => !d.open);
  all.forEach(d => { d.open = open; });
  b.textContent = open ? tr('סגירת כל ההסברים', 'Close all') : tr('פתיחת כל ההסברים', 'Open all');
});

export function labelResultHTML(r, nutrition = null, withScore = true) {
  if (!r) return `<div class="empty-note">${tr('לא נמצאו רכיבים. הדביקו רשימה שהרכיבים בה מופרדים בפסיקים.', 'No ingredients found. Paste a list with the ingredients separated by commas.')}</div>`;
  const { items, nova, score } = r;
  const tav = tavScore({ items, nova, processing: score, nutrition, alcohol: r.alcohol });
  const unknown = items.filter(i => i.how === 'unknown').length;
  const counts = { safe: 0, caution: 0, danger: 0 };
  items.forEach(i => counts[i.risk]++);
  const reason = nova.group === 4
    ? tr(`${nova.markers.length === 1 ? 'נמצא רכיב אחד שמאפיין' : `נמצאו ${nova.markers.length} רכיבים שמאפיינים`} עיבוד תעשייתי: ${nova.markers.map(escapeHtml).join(', ')}.`,
      `Found ${nova.markers.length === 1 ? 'one ingredient' : nova.markers.length + ' ingredients'} typical of industrial processing: ${nova.markers.map(m => escapeHtml(loc(m))).join(', ')}.`)
    : nova.group === 3 ? tr('מזון בסיסי עם מלח, סוכר, שמן או תוספים לשימור, בלי רכיבים שמאפיינים עיבוד תעשייתי.', 'Basic food with salt, sugar, oil or preserving additives, and no ingredients typical of industrial processing.')
    : nova.group === 2 ? tr('רכיבי בישול בלבד.', 'Culinary ingredients only.') : tr('כל הרכיבים שזוהו הם מזון בסיסי.', 'All the recognized ingredients are basic foods.');
  return `
    <div class="label-summary nova-panel" style="--nova:${nova.color};--nova-bg:${nova.bg}">
      <div class="nova-panel-num" aria-hidden="true">${nova.group}</div>
      <div class="nova-panel-body">
        <p class="eyebrow">${tr('תוצאה', 'Result')}</p>
        <h2 class="nova-panel-title">NOVA ${nova.group}: ${nova.name}</h2>
        <p class="nova-panel-text">${escapeHtml(reason)}</p>
        <div class="risk-summary">
          <span class="count-badge risk-safe">${counts.safe} ${tr('בטוחים', 'safe')}</span>
          <span class="count-badge risk-caution">${counts.caution} ${tr('במידה', 'in moderation')}</span>
          <span class="count-badge risk-danger">${counts.danger} ${tr('בעייתיים', 'problematic')}</span>
          ${unknown ? `<span class="count-badge unknown">${unknown} ${tr('לא זוהו', 'unrecognized')}</span>` : ''}
        </div>
      </div>
      ${withScore ? scoreGaugeHTML(tav, true) : ''}
    </div>
    ${withScore ? scoreExplainHTML(tav) : ''}
    ${ingListHTML(items, showType)}
    <p class="source-note">${tr('זו הערכה אוטומטית לפי רשימת הרכיבים בלבד, ולא סיווג רשמי. מידע כללי ולא ייעוץ תזונתי.', 'This is an automatic estimate based on the ingredient list only, not an official classification. General information, not nutritional advice.')}</p>`;
}

export function initLabel() {
  const input = document.getElementById('label-input');
  const out = document.getElementById('label-result');
  if (!input) return;
  const run = () => { const r = analyzeLabel(input.value); out.innerHTML = r && unreadable(readQuality(r)) ? unreadableNoteHTML() : labelResultHTML(r); };
  document.getElementById('label-run').addEventListener('click', run);
  document.getElementById('label-example').addEventListener('click', () => { input.value = LABEL_EXAMPLE; run(); });
  document.getElementById('label-clear').addEventListener('click', () => { input.value = ''; out.innerHTML = ''; input.focus(); });
  input.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) run(); });
}

// ——————————————————————————————————————
// השוואה חופשית
// ——————————————————————————————————————
function productSelect(id, selected) {
  return `
    <select id="${id}" class="vs-select">
      <option value="">${tr('בחרו מוצר…', 'Choose a product…')}</option>
      ${categories.filter(c => products.some(p => p.category === c.id)).map(c => `
        <optgroup label="${c.name}">
          ${products.filter(p => p.category === c.id).sort((a, b) => a.name.localeCompare(b.name, 'he')).map(p => `<option value="${p.id}" ${p.id === selected ? 'selected' : ''}>${escapeHtml(p.name)} · ${escapeHtml(p.brand)}</option>`).join('')}
        </optgroup>`).join('')}
    </select>`;
}

function vsColumn(p) {
  if (!p) return `<div class="vs-col vs-empty"><span aria-hidden="true">➕</span><p>${tr('בחרו מוצר מהרשימה', 'Choose a product from the list')}</p></div>`;
  const n = getNova(p);
  const items = p.ingredients.map(i => ({ name: i, ...lookupIngredient(i) }));
  const counts = { safe: 0, caution: 0, danger: 0 };
  items.forEach(i => counts[i.risk]++);
  return `
    <div class="vs-col">
      <a href="#/product/${p.id}" class="vs-head">
        ${art(p, 'art-card')}
        <h3>${escapeHtml(p.name)}</h3>
        <p class="card-brand">${escapeHtml(p.brand)}</p>
      </a>
      <div class="card-badges">${novaBadge(p)}${scoreChip(p)}</div>
      <dl class="vs-stats">
        <div><dt>${tr('רכיבים', 'Ingredients')}</dt><dd>${p.ingredients.length}</dd></div>
        <div><dt>${tr('סמני עיבוד', 'Processing markers')}</dt><dd>${n.markers.length}</dd></div>
        <div><dt>${tr('בעייתיים', 'Problematic')}</dt><dd>${counts.danger}</dd></div>
      </dl>
      <ul class="vs-ings">
        ${items.map(i => `<li class="${i.nova === 'marker' ? 'is-marker' : ''}"><span class="dot ${RISK[i.risk].cls}" aria-hidden="true"></span><a href="${ingLink(i.key)}">${escapeHtml(loc(i.name))}</a>${i.nova === 'marker' ? `<span class="nova-marker">${tr('סמן', 'marker')}</span>` : ''}</li>`).join('')}
      </ul>
    </div>`;
}

export function renderVs(a, b) {
  const pa = byId(a), pb = byId(b);
  let verdict = '';
  if (pa && pb && pa !== pb) {
    const sa = getScore(pa), sb = getScore(pb), na = getNova(pa).group, nb = getNova(pb).group;
    if (na === nb && sa === sb) verdict = tr(`לשני המוצרים אותה דרגת עיבוד (NOVA ${na}).`, `Both products are equally processed (NOVA ${na}).`);
    else {
      const [win, lose] = (na < nb || (na === nb && sa < sb)) ? [pa, pb] : [pb, pa];
      verdict = tr(`<strong>${escapeHtml(win.name)}</strong> מעובד פחות: NOVA ${getNova(win).group}, לעומת NOVA ${getNova(lose).group}.`,
        `<strong>${escapeHtml(win.name)}</strong> is less processed: NOVA ${getNova(win).group}, vs. NOVA ${getNova(lose).group}.`);
    }
  }
  return `
    <main class="page" id="page-content">
      ${breadcrumb([TOOLS_CRUMB, [tr('השוואה חופשית', 'Compare any two')]])}
      ${pageHero('⚖️', tr('השוואה חופשית', 'Compare any two'), tr('בחרו שני מוצרים מכל המאגר ורואים אותם זה לצד זה', 'Pick any two products from the database and see them side by side'))}
      <div class="container">
        <div class="vs-pickers">
          <label><span>${tr('מוצר ראשון', 'First product')}</span>${productSelect('vs-a', a)}</label>
          <button class="icon-btn" id="vs-swap" aria-label="${tr('החלפת הצדדים', 'Swap sides')}" title="${tr('החלפת הצדדים', 'Swap sides')}">⇄</button>
          <label><span>${tr('מוצר שני', 'Second product')}</span>${productSelect('vs-b', b)}</label>
        </div>
        ${verdict ? `<p class="vs-verdict">${verdict}</p>` : ''}
        <div class="vs-grid">${vsColumn(pa)}${vsColumn(pb)}</div>
      </div>
    </main>`;
}

export function initVs() {
  const A = document.getElementById('vs-a'), B = document.getElementById('vs-b');
  if (!A) return;
  const go = () => { location.hash = `#/vs/${A.value || '-'}/${B.value || '-'}`; };
  A.addEventListener('change', go);
  B.addEventListener('change', go);
  document.getElementById('vs-swap').addEventListener('click', () => { [A.value, B.value] = [B.value, A.value]; go(); });
}

// ——————————————————————————————————————
// חידון NOVA
// ——————————————————————————————————————
const quiz = { list: [], i: 0, score: 0, answered: false };

function newQuiz() {
  const pool = [...products];
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  // לפחות שני מוצרים מכל קבוצה כשאפשר, כדי שהחידון לא יהיה רק "4"
  const pick = [];
  [1, 2, 3, 4].forEach(g => pick.push(...pool.filter(p => getNova(p).group === g).slice(0, g === 4 ? 4 : 2)));
  for (let i = pick.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pick[i], pick[j]] = [pick[j], pick[i]]; }
  Object.assign(quiz, { list: pick.slice(0, 10), i: 0, score: 0, answered: false });
}

function quizCard() {
  if (quiz.i >= quiz.list.length) {
    const s = quiz.score, n = quiz.list.length;
    const msg = s === n ? tr('מושלם. אתם מכירים את המדף בעל פה.', 'Perfect. You know the shelf by heart.')
      : s >= n * 0.7 ? tr('יפה מאוד, עין חדה לתוויות.', 'Very nice, you have a sharp eye for labels.')
      : s >= n * 0.4 ? tr('לא רע. שווה להציץ בדף מדד NOVA.', 'Not bad. It\'s worth a look at the NOVA scale page.')
      : tr('זה מפתיע הרבה אנשים. הדף על מדד NOVA יעזור.', 'This surprises a lot of people. The page on the NOVA scale will help.');
    return `
      <div class="quiz-card quiz-end">
        
        <h2>${tr(`${s} מתוך ${n}`, `${s} out of ${n}`)}</h2>
        <p>${msg}</p>
        <div class="label-actions center"><button class="btn btn-primary" id="quiz-again">${tr('משחק חדש', 'New game')}</button><a class="btn btn-ghost" href="#/nova">${tr('מה זה מדד NOVA?', 'What is the NOVA scale?')}</a></div>
      </div>`;
  }
  const p = quiz.list[quiz.i];
  return `
    <div class="quiz-card">
      <div class="quiz-progress" role="img" aria-label="${tr(`שאלה ${quiz.i + 1} מתוך ${quiz.list.length}`, `Question ${quiz.i + 1} of ${quiz.list.length}`)}">
        ${quiz.list.map((_, k) => `<span class="${k < quiz.i ? 'done' : k === quiz.i ? 'now' : ''}"></span>`).join('')}
      </div>
      <p class="muted">${tr(`שאלה ${quiz.i + 1} מתוך ${quiz.list.length} · ניקוד: ${quiz.score}`, `Question ${quiz.i + 1} of ${quiz.list.length} · Score: ${quiz.score}`)}</p>
      <div class="quiz-product">${art(p, 'art-card')}<h2>${escapeHtml(p.name)}</h2><p class="card-brand">${escapeHtml(p.brand)}</p></div>
      <p class="quiz-q">${tr('באיזו קבוצת NOVA המוצר הזה?', 'Which NOVA group is this product in?')}</p>
      <div class="quiz-options" role="group" aria-label="${tr('תשובות', 'Answers')}">
        ${[1, 2, 3, 4].map(g => `<button class="quiz-opt" data-g="${g}" style="--nova:${NOVA_GROUPS[g].color};--nova-bg:${NOVA_GROUPS[g].bg}"><strong>${g}</strong><span>${NOVA_GROUPS[g].short}</span></button>`).join('')}
      </div>
      <div id="quiz-feedback" aria-live="polite"></div>
    </div>`;
}

export function renderQuiz() {
  if (!quiz.list.length || quiz.i >= quiz.list.length) newQuiz();
  return `
    <main class="page" id="page-content">
      ${breadcrumb([TOOLS_CRUMB, [tr('חידון NOVA', 'NOVA quiz')]])}
      ${pageHero('🎯', tr('חידון NOVA', 'NOVA quiz'), tr('עשרה מוצרים מהמאגר. נחשו כמה כל אחד מעובד', 'Ten products from the database. Guess how processed each one is'))}
      <div class="container narrow" id="quiz-root">${quizCard()}</div>
    </main>`;
}

export function initQuiz() {
  const root = document.getElementById('quiz-root');
  if (!root) return;
  root.addEventListener('click', e => {
    if (e.target.closest('#quiz-again')) { newQuiz(); root.innerHTML = quizCard(); return; }
    if (e.target.closest('#quiz-next')) { quiz.i++; quiz.answered = false; root.innerHTML = quizCard(); root.querySelector('.quiz-card')?.scrollIntoView({ block: 'nearest' }); return; }
    const opt = e.target.closest('.quiz-opt');
    if (!opt || quiz.answered) return;
    quiz.answered = true;
    const p = quiz.list[quiz.i];
    const right = getNova(p).group;
    const ok = Number(opt.dataset.g) === right;
    if (ok) quiz.score++;
    root.querySelectorAll('.quiz-opt').forEach(b => {
      b.disabled = true;
      if (Number(b.dataset.g) === right) b.classList.add('correct');
      else if (b === opt) b.classList.add('wrong');
    });
    document.getElementById('quiz-feedback').innerHTML = `
      <div class="quiz-feedback ${ok ? 'ok' : 'no'}">
        <strong>${ok ? tr('נכון.', 'Correct.') : tr(`לא בדיוק. התשובה: NOVA ${right}`, `Not quite. The answer: NOVA ${right}`)}</strong>
        <p>${escapeHtml(novaReason(p))}</p>
        <div class="label-actions"><button class="btn btn-primary" id="quiz-next">${quiz.i + 1 < quiz.list.length ? tr('לשאלה הבאה', 'Next question') : tr('לתוצאה', 'See result')}</button><a class="btn btn-ghost" href="#/product/${p.id}">${tr('לדף המוצר', 'Product page')}</a></div>
      </div>`;
  });
}

// ——————————————————————————————————————
// הסל שלי (נשמר בדפדפן)
// ——————————————————————————————————————
const KEY = 'smart-food-basket';
let basket = [];
try { basket = JSON.parse(localStorage.getItem(KEY) || '[]').filter(byId); } catch (e) { basket = []; }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(basket)); } catch (e) {} };
const listeners = new Set();
export const onBasket = fn => listeners.add(fn);
export const inBasket = id => basket.includes(id);
export const basketCount = () => basket.length;
export function toggleBasket(id) {
  basket = inBasket(id) ? basket.filter(x => x !== id) : [...basket, id];
  save(); listeners.forEach(fn => fn());
  return inBasket(id);
}
function setBasket(list) { basket = list; save(); listeners.forEach(fn => fn()); }

export function renderBasket() {
  const list = basket.map(byId).filter(Boolean);
  const head = `
    ${breadcrumb([TOOLS_CRUMB, [tr('הסל שלי', 'My basket')]])}
    ${pageHero('🛒', tr('הסל שלי', 'My basket'), tr('הוסיפו מוצרים מכל דף מוצר בכפתור "הוספה לסל", וקבלו תמונה של כל הסל', 'Add products from any product page with the "Add to basket" button, and get the full picture of your basket'))}`;
  if (!list.length) {
    return `<main class="page" id="page-content">${head}
      <div class="container narrow">${emptyHTML(['red_apple', 'bread', 'glass_of_milk'], tr('הסל מחכה למוצר הראשון', 'Your basket is waiting for its first product'), tr('מתחילים מאחת הקטגוריות, או ממלאים את הסל בדוגמה כדי לראות איך זה נראה.', 'Start from one of the categories, or fill the basket with an example to see how it looks.'), `<a class="btn btn-primary" href="#/categories">${tr('לקטגוריות', 'Browse categories')}</a><button class="btn btn-ghost" id="basket-demo">${tr('סל לדוגמה', 'Example basket')}</button>`)}
      </div></main>`;
  }
  const groups = [1, 2, 3, 4].map(g => list.filter(p => getNova(p).group === g).length);
  const tavOf = p => tavScore({ items: p.ingredients.map(i => ({ name: i, ...lookupIngredient(i) })), nova: getNova(p), processing: getScore(p) }).value;
  const avg = Math.round(list.reduce((s, p) => s + tavOf(p), 0) / list.length);
  const ultraShare = Math.round((groups[3] / list.length) * 100);
  const swaps = list.filter(p => wantsAlternative(productVerdict(p))).map(p => ({ p, alt: betterAlternatives(p, 1)[0] })).filter(x => x.alt);
  const level = avg >= 60 ? 'low' : avg >= 40 ? 'mid' : 'high';
  return `
    <main class="page" id="page-content">${head}
      <div class="container">
        <div class="basket-summary">
          <div class="stat-tile"><span class="stat-number">${list.length}</span><span class="stat-label">${tr('מוצרים בסל', list.length === 1 ? 'product in basket' : 'products in basket')}</span></div>
          <div class="stat-tile score-${level}"><span class="stat-number">${avg}</span><span class="stat-label">${tr('ציון Tavitly ממוצע לפי הרכיבים (מתוך 100)', 'Average Tavitly score by ingredients (out of 100)')}</span></div>
          <div class="stat-tile"><span class="stat-number">${ultraShare}%</span><span class="stat-label">${tr('אולטרה-מעובדים', 'ultra-processed')}</span></div>
        </div>
        <div class="nova-bar" role="img" aria-label="${[1, 2, 3, 4].map(g => `NOVA ${g}: ${groups[g - 1]}`).join(', ')}">
          ${[1, 2, 3, 4].map(g => groups[g - 1] ? `<span class="nova-bar-seg" style="flex:${groups[g - 1]};background:${NOVA_GROUPS[g].color};color:${NOVA_GROUPS[g].on}" title="NOVA ${g}: ${groups[g - 1]} ${tr('מוצרים', groups[g - 1] === 1 ? 'product' : 'products')}"><span>${groups[g - 1]}</span></span>` : '').join('')}
        </div>
        <div class="nova-legend">${[1, 2, 3, 4].map(g => `<span class="nova-legend-item"><span class="nova-dot" style="background:${NOVA_GROUPS[g].color};color:${NOVA_GROUPS[g].on}"></span>NOVA ${g} · ${NOVA_GROUPS[g].short}</span>`).join('')}</div>

        ${swaps.length ? `
          <div class="section-head start"><h2 class="section-title">${tr('הצעות להחלפה', 'Swap suggestions')}</h2><p class="section-subtitle">${tr('חלופה מעובדת פחות מאותו סוג, לכל מוצר שאפשר', 'A less processed alternative of the same kind, wherever there is one')}</p></div>
          <div class="swap-list">
            ${swaps.map(({ p, alt }) => `
              <div class="swap-row">
                <a href="#/product/${p.id}" class="swap-side">${art(p, 'art-xs')}<span>${escapeHtml(p.name)}</span>${novaBadge(p)}</a>
                <span class="teaser-arrow" aria-hidden="true">${tr('←', '→')}</span>
                <a href="#/product/${alt.id}" class="swap-side">${art(alt, 'art-xs')}<span>${escapeHtml(alt.name)}</span>${novaBadge(alt)}</a>
                <button class="btn btn-ghost btn-sm" data-swap="${p.id}" data-to="${alt.id}">${tr('החלפה בסל', 'Swap in basket')}</button>
              </div>`).join('')}
          </div>` : ''}

        <div class="section-head start"><h2 class="section-title">${tr('המוצרים בסל', 'Products in your basket')}</h2></div>
        <div class="products-grid">${list.map(p => `<div class="basket-item">${renderProductCard(p)}<button class="basket-remove" data-remove="${p.id}" aria-label="${tr(`הסרת ${escapeHtml(p.name)} מהסל`, `Remove ${escapeHtml(p.name)} from basket`)}">✕</button></div>`).join('')}</div>
        ${joinLine(tr('רוצים מייל כשמחיר של מוצר בסל משתנה?', 'Want an email when a basket product’s price changes?'))}
        <div class="center-cta"><button class="btn btn-ghost" id="basket-clear">${tr('ריקון הסל', 'Empty basket')}</button></div>
      </div>
    </main>`;
}

export function initBasket(rerender) {
  const root = document.getElementById('page-content');
  if (!root) return;
  root.addEventListener('click', e => {
    const rm = e.target.closest('[data-remove]');
    const sw = e.target.closest('[data-swap]');
    if (rm) { e.preventDefault(); toggleBasket(rm.dataset.remove); rerender(); }
    else if (sw) { setBasket(basket.map(x => x === sw.dataset.swap ? sw.dataset.to : x).filter((x, i, a) => a.indexOf(x) === i)); rerender(); }
    else if (e.target.closest('#basket-clear')) { setBasket([]); rerender(); }
    else if (e.target.closest('#basket-demo')) { setBasket(['bamba_nougat', 'cola', 'hot_dogs', 'cornflakes', 'white_cheese', 'apple', 'pita', 'hummus']); rerender(); }
  });
}

// ——————————————————————————————————————
// תובנות מהמאגר
// ——————————————————————————————————————
export function renderInsights() {
  const cats = categories.filter(c => products.some(p => p.category === c.id)).map(c => {
    const list = products.filter(p => p.category === c.id);
    const g = [1, 2, 3, 4].map(n => list.filter(p => getNova(p).group === n).length);
    return { c, list, g, ultra: g[3] / list.length };
  }).sort((a, b) => b.ultra - a.ultra);

  // הסמנים הנפוצים ביותר, לפי משפחה
  const FAMILY = [
    [tr('חומרי טעם וריח', 'Flavorings'), /טעם וריח|חומרי טעם|חומר טעם|ונילין/],
    [tr('מחזקי טעם', 'Flavor enhancers'), /גלוטמט|E6\d\d|תמצית שמרים|הידרוליזט|חלבון צמחי מפורק/],
    [tr('מתחלבים', 'Emulsifiers'), /לציטין|מתחלב|E47\d|E4[78]\d/],
    [tr('סוכרים תעשייתיים', 'Industrial sugars'), /סירופ גלוקוז|גלוקוז|דקסטרוז|פרוקטוז|מלטודקסטרין/],
    [tr('צבעי מאכל', 'Food colorings'), /צבע/],
    [tr('מייצבים ומסמיכים', 'Stabilizers and thickeners'), /מייצב|מסמיך|גאם|קרגינן|E4[0-6]\d|תאית/],
    [tr('עמילן מעובד', 'Modified starch'), /עמילן מעובד/],
    [tr('שומן מוקשה או מרגרינה', 'Hydrogenated fat or margarine'), /(?:^|[^\sא(]\s*|[^ל]א\s+)מוקשה|מרגרינה/],
    [tr('ממתיקים מלאכותיים', 'Artificial sweeteners'), /אספרטיים|אצסולפם|סוכרלוז/],
  ];
  const fam = FAMILY.map(([label, re]) => ({
    label,
    n: products.filter(p => p.ingredients.some(i => lookupIngredient(i).nova === 'marker' && re.test(i))).length,
  })).filter(x => x.n).sort((a, b) => b.n - a.n);
  const maxFam = Math.max(...fam.map(x => x.n));

  const avgIngs = [1, 2, 3, 4].map(g => {
    const l = products.filter(p => getNova(p).group === g);
    return l.length ? l.reduce((s, p) => s + p.ingredients.length, 0) / l.length : 0;
  });
  const maxAvg = Math.max(...avgIngs);
  const most = [...products].sort((a, b) => b.ingredients.length - a.ingredients.length)[0];

  return `
    <main class="page" id="page-content">
      ${breadcrumb([TOOLS_CRUMB, [tr('תובנות מהמאגר', 'Database insights')]])}
      ${pageHero('📊', tr('תובנות מהמאגר', 'Database insights'), tr('מה אפשר ללמוד מהמוצרים הנבחרים במאגר', 'What we can learn from the featured products in our database'))}
      <div class="container">
        <section class="chart-card">
          <h2>${tr('כמה מעובדת כל קטגוריה?', 'How processed is each category?')}</h2>
          <p class="muted">${tr('חלוקת המוצרים בכל קטגוריה לפי קבוצת NOVA, מהקטגוריה עם הכי הרבה מוצרים אולטרה-מעובדים', 'Products in each category by NOVA group, starting with the category with the most ultra-processed products')}</p>
          <div class="nova-legend start">${[1, 2, 3, 4].map(g => `<span class="nova-legend-item"><span class="nova-dot" style="background:${NOVA_GROUPS[g].color};color:${NOVA_GROUPS[g].on}"></span>NOVA ${g} · ${NOVA_GROUPS[g].short}</span>`).join('')}</div>
          <div class="hbar-chart">
            ${cats.map(({ c, list, g }) => `
              <a class="hbar-row" href="#/category/${c.id}">
                <span class="hbar-label">${catArt(c, 16)}${c.name}</span>
                <span class="hbar-track stacked">
                  ${g.map((n, k) => n ? `<span class="hbar-seg" style="flex:${n};background:${NOVA_GROUPS[k + 1].color};color:${NOVA_GROUPS[k + 1].on}" title="NOVA ${k + 1}: ${tr(`${n} מתוך ${list.length}`, `${n} of ${list.length}`)}">${n}</span>` : '').join('')}
                </span>
                <span class="hbar-value">${Math.round((g[3] / list.length) * 100)}%</span>
              </a>`).join('')}
          </div>
          <p class="muted small">${tr('המספר משמאל: אחוז המוצרים האולטרה-מעובדים בקטגוריה.', 'The percentage next to each bar: the share of ultra-processed products in the category.')}</p>
        </section>

        <div class="chart-pair">
          <section class="chart-card">
            <h2>${tr('התוספים הנפוצים ביותר', 'The most common additives')}</h2>
            <p class="muted">${tr('בכמה מוצרים מופיע כל סוג של סמן עיבוד תעשייתי', 'How many products contain each type of industrial processing marker')}</p>
            <div class="hbar-chart">
              ${fam.map(x => `
                <div class="hbar-row" title="${x.label}: ${x.n} ${tr('מוצרים', x.n === 1 ? 'product' : 'products')}">
                  <span class="hbar-label">${x.label}</span>
                  <span class="hbar-track"><span class="hbar-fill" style="width:${(x.n / maxFam) * 100}%"></span></span>
                  <span class="hbar-value">${x.n}</span>
                </div>`).join('')}
            </div>
          </section>
          <section class="chart-card">
            <h2>${tr('כמה רכיבים יש במוצר?', 'How many ingredients does a product have?')}</h2>
            <p class="muted">${tr('ממוצע מספר הרכיבים בכל קבוצת NOVA', 'Average number of ingredients in each NOVA group')}</p>
            <div class="hbar-chart">
              ${avgIngs.map((v, k) => v ? `
                <div class="hbar-row" title="NOVA ${k + 1}: ${tr(`${v.toFixed(1)} רכיבים בממוצע`, `${v.toFixed(1)} ingredients on average`)}">
                  <span class="hbar-label">NOVA ${k + 1} · ${NOVA_GROUPS[k + 1].short}</span>
                  <span class="hbar-track"><span class="hbar-fill" style="width:${(v / maxAvg) * 100}%;background:${NOVA_GROUPS[k + 1].color};color:${NOVA_GROUPS[k + 1].on}"></span></span>
                  <span class="hbar-value">${v.toFixed(1)}</span>
                </div>` : '').join('')}
            </div>
            <p class="insight-note">${tr('הכי ארוכה במאגר:', 'Longest list in the database:')} <a href="#/product/${most.id}">${escapeHtml(most.name)}</a>${tr(`, עם ${most.ingredients.length} רכיבים.`, `, with ${most.ingredients.length} ingredients.`)}</p>
          </section>
        </div>
      </div>
    </main>`;
}

// ——————————————————————————————————————
// הידעת? — עובדות שמחושבות מהמאגר
// ——————————————————————————————————————
export function facts() {
  const n = products.length || 1;
  const pct = x => Math.round(x / n * 100);
  const cnt = re => products.filter(p => p.ingredients.some(i => re.test(i))).length;
  const sum = cachedSummary();
  const ultraPct = sum && sum.nova && sum.products ? Math.round(sum.nova[4] / sum.products * 100) : pct(products.filter(p => getNova(p).group === 4).length);
  // מכל המאגר כשיש סיכום יומי, אחרת ממדגם המוצרים המוכרים
  const full = !!(sum && sum.products && sum.flavor != null && sum.msg != null);
  const flavor = full ? Math.round(sum.flavor / sum.products * 100) : pct(cnt(/טעם וריח|חומרי טעם|חומר טעם/));
  const msg = full ? Math.round(sum.msg / sum.products * 100) : pct(cnt(/גלוטמט/));
  const scope = full ? tr('מהמוצרים במאגר', 'of the products in our database') : tr('מהמוצרים המוכרים במאגר', 'of the well-known products in our database');
  return [
    tr(`כ-${ultraPct}% מהמוצרים במאגר מסווגים כאולטרה-מעובדים (NOVA 4).`, `About ${ultraPct}% of the products in our database are classified as ultra-processed (NOVA 4).`),
    tr(`"חומרי טעם וריח" מופיעים בכ-${flavor}% ${scope}. היצרן לא חייב לפרט מה הם.`, `"Flavorings" appear in about ${flavor}% ${scope}. Manufacturers don't have to say what they are.`),
    tr(`מונוסודיום גלוטמט (E621) נמצא בכ-${msg}% ${scope}, בעיקר בחטיפים מלוחים ובמנות מוכנות.`, `Monosodium glutamate (E621) is found in about ${msg}% ${scope}, mostly in salty snacks and ready meals.`),
    tr('יש במאגר מוצרים עם רכיב אחד בלבד, כמו חלב, עדשים ודבש. הם בדרך כלל גם הכי פחות מעובדים.', 'Some products in our database have just one ingredient, like milk, lentils and honey. They are usually also the least processed.'),
    tr('לפי רשימת הרכיבים, באבקת "מרק בטעם עוף" של אסם אין עוף, והרכיב הראשון הוא מלח.', 'According to its ingredient list, Osem\'s "chicken-flavored soup" powder contains no chicken, and its first ingredient is salt.'),
    tr('גם שוקולד מריר 70% מסווג כאולטרה-מעובד אם הוסיפו לו ונילין, חומר טעם תעשייתי.', 'Even 70% dark chocolate is classified as ultra-processed if vanillin, an industrial flavoring, was added.'),
  ];
}

// ——————————————————————————————————————
// הצוות
// ——————————————————————————————————————
const TEAM = [
  { name: tr('יאיר אברישמן', 'Yair Abrishman'), role: tr('מייסד ומנכ״ל · מוביל פיתוח', 'Founder & CEO · Lead Developer'), hue: 145, lead: true, tags: [tr('הנהלה', 'Management'), tr('פיתוח', 'Development')] },
  { name: tr('ליאם כהן', 'Liam Cohen'), role: tr('סמנכ״ל ומפתח', 'VP & Developer'), hue: 205, lead: true, tags: [tr('הנהלה', 'Management'), tr('פיתוח', 'Development')] },
  { name: tr('אוהד קראוזמן', 'Ohad Krauzman'), role: tr('מפתח תוכנה', 'Software Developer'), hue: 28, tags: [tr('פיתוח', 'Development')] },
  { name: tr('נעה אברהמי', 'Noa Avrahami'), role: tr('מובילת איכות מוצר (QA), צמיחה (Growth) וסושיאל', 'Product Quality (QA), Growth & Social Lead'), hue: 330, tags: [tr('איכות מוצר', 'QA'), tr('צמיחה', 'Growth'), tr('סושיאל', 'Social')] },
];

export function renderTeam() {
  const initials = n => n.split(' ').map(w => w[0]).slice(0, 2).join('');
  const card = m => `
    <li class="tm${m.lead ? ' tm-lead' : ''} animate-item" style="--h:${m.hue}">
      <span class="tm-cover" aria-hidden="true"></span>
      <span class="tm-mono" aria-hidden="true">${initials(m.name)}</span>
      <strong class="tm-name">${m.name}</strong>
      <span class="tm-role">${m.role}</span>
      <span class="tm-tags">${m.tags.map(t => `<span>${t}</span>`).join('')}</span>
    </li>`;
  const principles = [
    [tr('מקור לכל נתון', 'A source for every fact'), tr('ליד כל רשימת רכיבים וטבלת ערכים כתוב מאיפה הם הגיעו.', 'Every ingredient list and nutrition table says where it came from.')],
    [tr('שפה פשוטה', 'Plain language'), tr('כל רכיב מוסבר כך שאפשר להבין אותו בלי רקע במדע המזון.', 'Every ingredient is explained so you can understand it without a food-science background.')],
    [tr('חינם לכולם', 'Free for everyone'), tr('האתר פתוח לכל אחד, בלי חובת הרשמה ובלי תשלום.', 'The site is open to everyone, with no required sign-up and no payment.')],
  ];
  return `
    <main class="page page-team" id="page-content">
      ${breadcrumb([[tr('הצוות', 'Team')]])}
      <section class="team-hero container">
        <p class="team-eyebrow">${tr('הצוות של תוויתלי', 'The Tavitly team')}</p>
        <h1>${tr('האנשים שמאחורי התווית', 'The people behind the label')}</h1>
        <p>${tr('ארבעה אנשים שבונים את Tavitly: מאגר המוצרים, האתר והקשר עם הקהילה.', 'Four people building Tavitly: the product database, the website and the community.')}</p>
      </section>
      <div class="container">
        <h2 class="visually-hidden">${tr('חברי הצוות', 'Team members')}</h2>
        <ul class="team-cards" role="list">${TEAM.map(card).join('')}</ul>

        <dl class="team-facts">
          <div><dt>${catalogTotal()}</dt><dd>${tr('מוצרים עם רשימת רכיבים', 'products with an ingredient list')}</dd></div>
          <div><dt>${terms().length}</dt><dd>${tr('רכיבים מוסברים בשפה פשוטה', 'ingredients explained in plain words')}</dd></div>
          <div><dt>${categories.length}</dt><dd>${tr('קטגוריות מוצרים', 'product categories')}</dd></div>
        </dl>

        <section class="team-story2">
          <h2>${tr('למה הקמנו את Tavitly', 'Why we built Tavitly')}</h2>
          <p>${tr('רובנו לא יודעים מה באמת יש באוכל שאנחנו קונים. הקמנו את Tavitly כדי שכל אחד יוכל לקרוא תווית רכיבים ולהבין אותה, בלי תואר בכימיה.', 'Most of us don\'t know what\'s really in the food we buy. We built Tavitly so anyone can read an ingredient label and understand it, no chemistry degree required.')}</p>
          <ol class="team-principles">${principles.map(([t, d], i) => `<li><span class="tp-num" aria-hidden="true">0${i + 1}</span><strong>${t}</strong><span>${d}</span></li>`).join('')}</ol>
        </section>

        <aside class="team-cta">
          <div>
            <h2>${tr('דברו איתנו', 'Talk to us')}</h2>
            <p>${tr('חסר מוצר? מצאתם טעות? רוצים לשתף פעולה?', 'Missing a product? Found a mistake? Want to work with us?')}</p>
          </div>
          <a class="btn btn-primary" data-mail href="#/team">${tr('צרו קשר', 'Contact us')}</a>
        </aside>
      </div>
    </main>`;
}

// דף המחשבונים (ראו calculators.js)
export const renderCalcPage = () => renderCalculators(breadcrumb, pageHero);
export { initCalculators };
