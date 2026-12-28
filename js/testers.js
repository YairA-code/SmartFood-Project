// דף הזמנה לבודקי האפליקציה (#/testers). גוגל דורשת 12 בודקים ל-14 ימים רצופים לפני שמפרסמים אפליקציה.
// כל עוד TESTING_OPEN כבוי, הדף נגיש רק למי שקיבל קישור, ואין אליו הפניה מהבית.
import { tr } from './i18n.js?v=199';
import { escapeHtml, contactEmail } from './utils.js?v=199';

const mail = () => `mailto:${contactEmail()}?subject=${encodeURIComponent(tr('רוצה לבדוק את האפליקציה', 'I want to test the app'))}&body=${encodeURIComponent(tr(
  'שם פרטי:\nכתובת הג\'ימייל שמחוברת לחנות Google Play בטלפון:\nדגם הטלפון (לא חובה):\n\nאני מאשר/ת לצרף את הכתובת לרשימת הבודקים.\n',
  'First name:\nGmail address used in Google Play on the phone:\nPhone model (optional):\n\nI agree to be added to the testers list.\n'))}`;

export function renderTesters(breadcrumb) {
  const e = escapeHtml, li = a => a.map(x => `<li>${e(x)}</li>`).join('');
  return `
    <main class="page" id="page-content">
      ${breadcrumb([[tr('בודקים לאפליקציה', 'App testers')]])}
      <section class="page-hero">
        <h1>${e(tr('רוצים לנסות את האפליקציה ראשונים?', 'Want to try the app first?'))}</h1>
        <p>${e(tr('אנחנו מכינים אפליקציה לאנדרואיד, ומחפשים 20 אנשים שיבדקו אותה שבועיים לפני שהיא יוצאת לכולם.', 'We are preparing an Android app and looking for 20 people to test it for two weeks before it is released.'))}</p>
      </section>
      <div class="container narrow biz">
        <section class="prose-card biz-card">
          <h2>${e(tr('מה צריך', 'What you need'))}</h2>
          <ul>${li([
            tr('טלפון אנדרואיד, כמו סמסונג, שיאומי או גוגל פיקסל. באייפון זה עדיין לא אפשרי.', 'An Android phone, such as Samsung, Xiaomi or Google Pixel. iPhone is not supported yet.'),
            tr('חשבון ג\'ימייל שמחובר לחנות Google Play.', 'A Gmail account signed in to Google Play.'),
            tr('להישאר רשומים לבדיקה 14 ימים ברצף, עם האפליקציה מותקנת, ולהשתמש בה כשנוח לכם. מי שיוצא באמצע לא נספר אצל גוגל.', 'Stay opted in for 14 days in a row with the app installed, and use it when it suits you. Google does not count testers who leave midway.'),
          ])}</ul>
        </section>
        <section class="prose-card biz-card">
          <h2>${e(tr('איך זה עובד', 'How it works'))}</h2>
          <ol class="biz-steps">${li([
            tr('שולחים לנו מייל. הכפתור למטה פותח מייל מוכן למילוי.', 'Send us an email. The button below opens a ready-to-fill one.'),
            tr('כשהבדיקה נפתחת, מקבלים קישור להתקנה מחנות Google Play.', 'When testing opens, you get an install link from Google Play.'),
            tr('סורקים מוצרים כרגיל, וכותבים לנו אם משהו לא עובד או לא ברור.', 'Scan products as usual, and tell us if something is broken or unclear.'),
          ])}</ol>
          <p class="biz-cta"><a class="btn btn-primary" href="${e(mail())}">${e(tr('אני רוצה לבדוק', 'I want to test'))}</a></p>
        </section>
        <section class="prose-card biz-card">
          <h2>${e(tr('חשוב לדעת', 'Good to know'))}</h2>
          <ul>${li([
            tr('הבדיקה בחינם ובהתנדבות. אפשר להפסיק בכל רגע.', 'Testing is free and voluntary. You can stop at any time.'),
            tr('הכתובת שלכם משמשת רק לרשימת הבודקים בגוגל, ואנחנו מוחקים אותה כשהבדיקה נגמרת.', 'Your address is used only for the Google testers list, and we delete it when testing ends.'),
            tr('לא צריך לדרג את האפליקציה או לכתוב ביקורת חיובית. אנחנו רוצים לשמוע מה לא עובד.', 'You don’t need to rate the app or write a positive review. We want to hear what doesn’t work.'),
          ])}</ul>
        </section>
        <p class="biz-note">${tr('הכפתור לא פותח מייל? כתבו לנו:', 'Button doesn’t open an email? Write to us:')} <a href="mailto:${contactEmail()}"><bdi>${contactEmail()}</bdi></a></p>
      </div>
    </main>`;
}

// כרטיס קטן בעמוד הבית, רק כשהבדיקה פתוחה ורק במכשיר אנדרואיד
export const testersCard = () => `
  <section class="container"><div class="prose-card testers-card">
    <h2>${escapeHtml(tr('עוזרים לנו לבדוק את האפליקציה?', 'Help us test the app?'))}</h2>
    <p>${escapeHtml(tr('מחפשים 20 אנשים עם טלפון אנדרואיד, לשבועיים.', 'We are looking for 20 people with an Android phone, for two weeks.'))}</p>
    <a class="btn btn-ghost btn-sm" href="#/testers">${escapeHtml(tr('לפרטים', 'Details'))}</a>
  </div></section>`;
