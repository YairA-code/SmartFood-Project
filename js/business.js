// דף לעסקים: מה אפשר להזמין מ-Tavitly, ומה לא עומד למכירה
import { tr } from './i18n.js?v=162';

export function renderBusiness(breadcrumb) {
  const services = [
    [tr('ניתוח רכיבים למוצרים שלכם', 'Ingredient analysis for your products'),
      tr('לחנויות אונליין, אפליקציות ומערכות תזונה. אתם שולחים רשימות רכיבים, ומקבלים לכל מוצר דרגת NOVA, תוספים שזוהו והסבר בעברית פשוטה.', 'For online stores, apps and nutrition platforms. You send ingredient lists and get a NOVA group, the additives we identified and a plain-Hebrew explanation for each product.')],
    [tr('בדיקת מתכון ליצרנים', 'Recipe check for manufacturers'),
      tr('איזה רכיבים מעלים את דרגת העיבוד של המוצר, ומה היה משתנה בציון בלעדיהם. לפי אותה שיטה שמוצגת באתר.', 'Which ingredients raise your product’s processing level, and how the score would change without them. Same method as on the site.')],
    [tr('סדנה או תוכן על קריאת תוויות', 'Workshops and content on reading labels'),
      tr('למקומות עבודה, לבתי ספר ולקהילות: איך קוראים רשימת רכיבים, עם דוגמאות ממוצרים שנמכרים בישראל. מידע כללי, לא ייעוץ תזונתי.', 'For workplaces, schools and communities: how to read an ingredient list, with examples of products sold in Israel. General information, not nutritional advice.')],
  ];
  const rules = [
    tr('תשלום לא משנה ציון, סיווג או סדר של מוצרים באתר.', 'Payment never changes a score, a classification or the order of products on the site.'),
    tr('תיקון של מידע שגוי הוא תמיד בחינם, לכל יצרן.', 'Correcting wrong information is always free, for every manufacturer.'),
    tr('אנחנו לא מוכרים מידע על משתמשים.', 'We do not sell information about users.'),
  ];
  return `
    <main class="page" id="page-content">
      ${breadcrumb([[tr('לעסקים', 'For businesses')]])}
      <section class="page-hero">
        <h1>${tr('Tavitly לעסקים', 'Tavitly for businesses')}</h1>
        <p>${tr('האתר חינם לכולם. לעסקים אנחנו מציעים עבודה לפי הזמנה, עם הצעת מחיר מראש.', 'The site is free for everyone. For businesses we offer work to order, quoted in advance.')}</p>
      </section>
      <div class="container narrow">
        ${services.map(([t, d]) => `<section class="prose-card biz-card"><h2>${t}</h2><p>${d}</p></section>`).join('')}
        <section class="prose-card biz-card">
          <h2>${tr('מה לא עומד למכירה', 'What is not for sale')}</h2>
          <ul>${rules.map(r => `<li>${r}</li>`).join('')}</ul>
        </section>
        <section class="prose-card biz-card">
          <h2>${tr('מתחילים בשיחה', 'Start with a conversation')}</h2>
          <p>${tr('כתבו לנו מי אתם, מה אתם צריכים ובערך כמה מוצרים:', 'Tell us who you are, what you need and roughly how many products:')} <a data-mail href="#/team">${tr('צרו קשר', 'Contact us')}</a></p>
        </section>
      </div>
    </main>`;
}
