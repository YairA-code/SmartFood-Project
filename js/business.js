// דף לעסקים: מה אפשר להזמין מ-Tavitly, כמה זה עולה, איך משלמים, ומה לא עומד למכירה.
// אותו תוכן מוצג גם בדף סטטי לגוגל (p/business.html), שנבנה ב-build_pages.mjs מ-businessContent().
// באתר עצמו אין תשלום ואין שדות של כרטיס אשראי: משלמים רק אחרי הצעת מחיר בכתב, מחוץ לאתר.
import { tr } from './i18n.js?v=190';
import { escapeHtml, contactEmail } from './utils.js?v=190';

export function businessContent() {
  return {
    title: tr('Tavitly לעסקים', 'Tavitly for businesses'),
    lead: tr('אנחנו הופכים רשימות רכיבים להסברים קצרים וברורים, שהלקוחות שלכם מבינים. שולחים לנו 5 מוצרים ומקבלים דוגמה בחינם.',
      'We turn ingredient lists into short, clear explanations your customers understand. Send us 5 products and get a free sample.'),
    offers: [
      { id: 'analysis', name: tr('ניתוח רכיבים למוצרים שלכם', 'Ingredient analysis for your products'), price: '750 ₪', unit: tr('עד 100 מוצרים', 'up to 100 products'),
        who: tr('לחנויות אונליין, לאפליקציות ולמערכות תזונה', 'For online stores, apps and nutrition platforms'),
        gets: [
          tr('לכל מוצר: דרגת עיבוד (NOVA), התוספים שזוהו והסבר בעברית לכל רכיב', 'For each product: NOVA group, the additives identified and a Hebrew explanation of each ingredient'),
          tr('קטע מוכן להדבקה בדף המוצר, וקובץ אקסל', 'A ready-to-paste block for the product page, and a spreadsheet'),
          tr('רשימה של פערים שמצאנו בדפים, כמו רכיבים שהועתקו ממוצר אחר', 'A list of inconsistencies we found, such as ingredients copied from another product'),
        ],
        mail: tr('ניתוח רכיבים: אשמח לדוגמה של 5 מוצרים', 'Ingredient analysis: I’d like a 5-product sample'),
        ask: tr('שם העסק:\nקישור לאתר:\nכמה מוצרים בערך:\n5 מוצרים לדוגמה (שמות או קישורים):', 'Business name:\nWebsite:\nRoughly how many products:\n5 products for the sample (names or links):'),
        cta: tr('לדוגמה בחינם', 'Get a free sample') },
      { id: 'lists', name: tr('רשימות קניות ללקוחות', 'Shopping lists for your clients'), price: tr('חינם', 'Free'), unit: tr('בתקופת הניסיון', 'during the trial'),
        who: tr('לדיאטניות, לתזונאים ולמאמנים', 'For dietitians, nutritionists and coaches'),
        gets: [
          tr('בוחרים מוצרים מכל המאגר, עם תמונה, ציון ודרגת עיבוד', 'Pick products from the whole database, with photo, score and processing level'),
          tr('מוסיפים שם, הערה לכל מוצר ושולחים קישור. הלקוח לא צריך להירשם', 'Add your name and a note per product, then send a link. Your client doesn’t need to sign up'),
          tr('אין אצלנו עותק של הרשימה', 'We keep no copy of the list'),
        ],
        href: '#/list',
        cta: tr('להכין רשימה', 'Make a list') },
      { id: 'recipe', name: tr('בדיקת מתכון ליצרנים', 'Recipe check for manufacturers'), price: '500 ₪', unit: tr('למוצר', 'per product'),
        who: tr('ליצרנים קטנים ולמפתחי מוצרים', 'For small manufacturers and product developers'),
        gets: [
          tr('אילו רכיבים מעלים את דרגת העיבוד, ולמה', 'Which ingredients raise the processing level, and why'),
          tr('מה היה משתנה בציון בלי כל אחד מהם', 'How the score would change without each of them'),
        ],
        mail: tr('בדיקת מתכון', 'Recipe check'),
        ask: tr('שם העסק:\nשם המוצר:\nרשימת הרכיבים:', 'Business name:\nProduct name:\nIngredient list:'),
        cta: tr('לשאול על בדיקת מתכון', 'Ask about a recipe check') },
      { id: 'workshop', name: tr('סדנה: איך קוראים תווית', 'Workshop: how to read a label'), price: '900 ₪', unit: tr('לסדנה של שעה וחצי', 'for a 90-minute workshop'),
        who: tr('למקומות עבודה, לבתי ספר ולקהילות', 'For workplaces, schools and communities'),
        gets: [
          tr('עובדים על מוצרים אמיתיים מהסופר הישראלי', 'Hands-on with real products from Israeli supermarkets'),
          tr('לומדים להבין רשימת רכיבים, תוספים וטבלת ערכים', 'Learn to understand ingredient lists, additives and nutrition tables'),
        ],
        mail: tr('סדנה על קריאת תוויות', 'Label-reading workshop'),
        ask: tr('שם הארגון:\nעיר:\nכמה משתתפים בערך:\nתאריכים אפשריים:', 'Organization:\nCity:\nRoughly how many participants:\nPossible dates:'),
        cta: tr('לשאול על סדנה', 'Ask about a workshop') },
    ],
    priceNote: tr('אלה מחירי השקה לשלושת הלקוחות הראשונים בכל שירות. המחיר הסופי נקבע בהצעת מחיר בכתב, לפני שמתחילים.', 'These are launch prices for the first three customers of each service. The final price is set in a written quote before any work starts.'),
    exampleTitle: tr('כך זה נראה בדף מוצר', 'What it looks like on a product page'),
    exampleNote: tr('דוגמה על מוצר דמיוני, אבקת מרק.', 'An example for a made-up soup powder.'),
    example: {
      nova: tr('דרגת עיבוד (NOVA): 4 מתוך 4', 'Processing level (NOVA): 4 out of 4'),
      items: [
        [tr('עמילן תירס', 'Corn starch'), tr('עמילן מתירס, משמש להסמכה. נפוץ גם במטבח הביתי.', 'Starch from corn, used for thickening. Common in home kitchens too.')],
        [tr('תמצית שמרים', 'Yeast extract'), tr('עשירה בגלוטמט טבעי. משמשת כמחזק טעם, לעיתים במקום MSG.', 'Rich in natural glutamate. Used as a flavor enhancer, sometimes instead of MSG.')],
        [tr('סיליקון דיאוקסיד (E551)', 'Silicon dioxide (E551)'), tr('מונע התגבשות באבקות. נחשב בטוח.', 'Prevents caking in powders. Considered safe.')],
      ],
    },
    stepsTitle: tr('איך זה עובד', 'How it works'),
    steps: [
      tr('כותבים לנו מייל עם הפרטים. הכפתורים למעלה פותחים מייל מוכן למילוי.', 'Email us the details. The buttons above open a ready-to-fill email.'),
      tr('בניתוח רכיבים מקבלים קודם דוגמה של 5 מוצרים, בחינם ובלי התחייבות.', 'For ingredient analysis you first get a 5-product sample, free and with no commitment.'),
      tr('מקבלים הצעת מחיר בכתב: מה כלול, מתי מוסרים, איך משלמים ומה קורה אם מבטלים.', 'You get a written quote: what is included, when it is delivered, how to pay and what happens if you cancel.'),
      tr('משלמים רק אחרי שאישרתם את ההצעה. באתר הזה אין תשלום, ואנחנו לא מבקשים פרטי אשראי בו, במייל או בטלפון.', 'You pay only after approving the quote. There is no payment on this site, and we never ask for card details here, by email or by phone.'),
    ],
    rulesTitle: tr('מה לא עומד למכירה', 'What is not for sale'),
    rules: [
      tr('תשלום לא משנה ציון, סיווג או סדר של מוצרים באתר.', 'Payment never changes a score, a classification or the order of products on the site.'),
      tr('תיקון של מידע שגוי הוא תמיד בחינם, לכל יצרן.', 'Correcting wrong information is always free, for every manufacturer.'),
      tr('אנחנו לא מוכרים מידע על משתמשים.', 'We do not sell information about users.'),
      tr('השירותים הם מידע כללי. הם לא ייעוץ תזונתי, לא בדיקת אלרגנים ולא אישור שהתווית עומדת בחוק.', 'Our services are general information. They are not nutritional advice, an allergen check or confirmation that a label complies with the law.'),
    ],
  };
}

const mailHref = o => `mailto:${contactEmail()}?subject=${encodeURIComponent(o.mail)}&body=${encodeURIComponent(o.ask + '\n')}`;

// תוכן הדף, בלי המסגרת. משותף לאפליקציה ולדף הסטטי
export function businessBody(c = businessContent(), card = 'prose-card biz-card', root = '') {
  const e = escapeHtml;
  return `
    <div class="biz-offers">${c.offers.map(o => `
      <section class="${card} biz-offer" id="biz-${o.id}">
        <h2>${e(o.name)}</h2>
        <p class="biz-who">${e(o.who)}</p>
        <p class="biz-price"><strong>${e(o.price)}</strong> ${e(o.unit)}</p>
        <ul>${o.gets.map(g => `<li>${e(g)}</li>`).join('')}</ul>
        <p class="biz-cta"><a class="btn${o.id === 'analysis' ? ' btn-primary' : ' btn-ghost'}" href="${e(o.href ? root + o.href : mailHref(o))}">${e(o.cta)}</a></p>
      </section>`).join('')}
    </div>
    <p class="biz-note">${e(c.priceNote)}</p>
    <section class="${card}">
      <h2>${e(c.exampleTitle)}</h2>
      <p>${e(c.exampleNote)}</p>
      <div class="biz-example">
        <p><strong>${e(c.example.nova)}</strong></p>
        <dl>${c.example.items.map(([n, t]) => `<div><dt>${e(n)}</dt><dd>${e(t)}</dd></div>`).join('')}</dl>
      </div>
    </section>
    <section class="${card}">
      <h2>${e(c.stepsTitle)}</h2>
      <ol class="biz-steps">${c.steps.map(s => `<li>${e(s)}</li>`).join('')}</ol>
    </section>
    <section class="${card}">
      <h2>${e(c.rulesTitle)}</h2>
      <ul>${c.rules.map(r => `<li>${e(r)}</li>`).join('')}</ul>
    </section>
    <p class="biz-note">${tr('הכפתור לא פותח מייל? כתבו לנו:', 'Button doesn’t open an email? Write to us:')} <a href="mailto:${contactEmail()}"><bdi>${contactEmail()}</bdi></a></p>`;
}

export function renderBusiness(breadcrumb) {
  const c = businessContent();
  return `
    <main class="page" id="page-content">
      ${breadcrumb([[tr('לעסקים', 'For businesses')]])}
      <section class="page-hero">
        <h1>${escapeHtml(c.title)}</h1>
        <p>${escapeHtml(c.lead)}</p>
      </section>
      <div class="container narrow biz">${businessBody(c)}</div>
    </main>`;
}
