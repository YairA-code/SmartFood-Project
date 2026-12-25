// מוסתר כרגע: הכרטיס, הקישור והדף יחזרו כשתהיה אפליקציה. boot.js ממשיך לחסום את ההודעה הקופצת של הדפדפן.
// "Tavitly בטלפון": הוספת האתר למסך הבית, בלי שום הודעה קופצת.
// בעבר הופיע כאן חלון בתחתית המסך. מי שלא לחץ עליו ראה אותו בכל כניסה, ולכן ההצעה היא עכשיו חלק מהדף:
// כרטיס בדף הבית (בטלפון בלבד) ודף #/app עם כפתור התקנה, ואם הדפדפן לא תומך בכפתור, הסבר לפי הדפדפן.
// boot.js עוצר תמיד את ההודעה של הדפדפן עצמו ושומר אותה ב-window.__tavInstall, כדי שהכפתור יוכל להפעיל אותה.
import { tr } from './i18n.js?v=176';
import { ico } from './utils.js?v=176';

const DONE = 'tavitly-installed';
const ua = navigator.userAgent;
const isIOS = /iPhone|iPad|iPod/i.test(ua) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(ua));
const isPhone = isIOS || /Android/i.test(ua);
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const done = () => { try { return localStorage.getItem(DONE) === '1'; } catch (e) { return false; } };

// דפדפן שנפתח בתוך אפליקציה אחרת (פייסבוק, אינסטגרם) לא יכול להוסיף למסך הבית
function browser() {
  if (/FBAN|FBAV|Instagram|Line\//i.test(ua)) return 'inapp';
  if (isIOS) return 'ios';
  if (/SamsungBrowser/i.test(ua)) return 'samsung';
  if (/Android/i.test(ua)) return 'chrome';
  return 'desktop';
}

const GUIDES = () => ({
  samsung: { name: tr('סמסונג (Samsung Internet)', 'Samsung Internet'), steps: [
    tr('לחצו על התפריט, שלושת הקווים בתחתית המסך', 'Tap the menu, the three lines at the bottom of the screen'),
    tr('בחרו "הוספת דף אל" ואז "מסך הבית"', 'Choose “Add page to”, then “Home screen”'),
    tr('אשרו ב"הוספה"', 'Confirm with “Add”')] },
  chrome: { name: tr('אנדרואיד (Chrome)', 'Android (Chrome)'), steps: [
    tr('לחצו על שלוש הנקודות בפינה העליונה', 'Tap the three dots in the top corner'),
    tr('בחרו "הוספה למסך הבית" או "התקנת האפליקציה"', 'Choose “Add to Home screen” or “Install app”'),
    tr('אשרו ב"התקנה"', 'Confirm with “Install”')] },
  ios: { name: tr('אייפון', 'iPhone'), steps: [
    tr('לחצו על כפתור השיתוף, ריבוע עם חץ למעלה', 'Tap the Share button, a square with an arrow pointing up'),
    tr('גללו ובחרו "הוספה למסך הבית"', 'Scroll and choose “Add to Home Screen”'),
    tr('אשרו ב"הוספה"', 'Confirm with “Add”')] },
});

const guide = (g, open) => `<details class="app-guide"${open ? ' open' : ''}><summary>${g.name}</summary><ol>${g.steps.map(s => `<li>${s}</li>`).join('')}</ol></details>`;

export function renderInstall(breadcrumb) {
  const b = browser(), G = GUIDES();
  const order = ['samsung', 'chrome', 'ios'].sort((x, y) => (y === b) - (x === b));
  return `
  <main class="page page-app" id="page-content">
    ${breadcrumb([[tr('Tavitly בטלפון', 'Tavitly on your phone')]])}
    <div class="container narrow">
      <section class="app-hero">
        <img src="img/icon-192.png" alt="" width="96" height="96">
        <h1>${tr('Tavitly בטלפון', 'Tavitly on your phone')}</h1>
        <p>${tr('הסמל של Tavitly יופיע ליד שאר האפליקציות. לחיצה אחת עליו, והסורק מוכן.', 'The Tavitly icon sits next to your other apps. One tap, and the scanner is ready.')}</p>
        <button type="button" class="btn btn-primary btn-lg app-go" data-install hidden>${tr('הוספה לטלפון', 'Add to phone')}</button>
        <p class="app-state" id="app-state" role="status" hidden></p>
        <ul class="app-facts"><li>${tr('חינם', 'Free')}</li><li>${tr('בלי הרשמה', 'No sign-up')}</li><li>${tr('מתעדכן לבד', 'Updates itself')}</li></ul>
      </section>
      ${b === 'inapp' ? `<p class="app-note">${tr('האתר פתוח עכשיו בתוך אפליקציה אחרת. פתחו את tavitly.co.il בדפדפן הרגיל של הטלפון, ואז אפשר להוסיף.', 'The site is open inside another app. Open tavitly.co.il in your phone’s regular browser to add it.')}</p>` : ''}
      <section class="app-steps" aria-labelledby="app-steps-title">
        <h2 id="app-steps-title">${tr('איך מוסיפים, צעד אחר צעד', 'How to add it, step by step')}</h2>
        ${order.map(k => guide(G[k], k === b)).join('')}
        <p class="app-small">${tr('שמות הכפתורים יכולים להיות קצת שונים, לפי גרסת הדפדפן.', 'Button names can differ slightly between browser versions.')}</p>
      </section>
      <section class="app-share">
        <h2>${tr('להוסיף גם להורים או לסבא וסבתא', 'Set it up for your parents or grandparents')}</h2>
        <p>${tr('שלחו להם את הדף הזה, ופתחו אותו יחד בטלפון שלהם.', 'Send them this page and open it together on their phone.')}</p>
        <button type="button" class="btn btn-ghost" id="app-share">${ico('share')}${tr('שליחת הדף', 'Send this page')}</button>
      </section>
    </div>
  </main>`;
}

// כרטיס בדף הבית. מוצג רק בטלפון, ורק למי שעוד לא הוסיף
export const installCard = () => `
  <section class="app-card" id="app-card" hidden aria-labelledby="app-card-title">
    <img src="img/icon-96.webp" alt="" width="56" height="56" loading="lazy">
    <div><h2 id="app-card-title">${tr('Tavitly ליד שאר האפליקציות', 'Tavitly next to your other apps')}</h2>
      <p>${tr('לחיצה אחת, והסורק מוכן. בחינם.', 'One tap, and the scanner is ready. Free.')}</p></div>
    <button type="button" class="btn btn-primary btn-sm" data-install hidden>${tr('הוספה לטלפון', 'Add to phone')}</button>
    <a class="btn btn-primary btn-sm" href="#/app" data-install-how>${tr('איך מוסיפים?', 'How to add it')}</a>
  </section>`;

// נקרא בכל מעבר עמוד, וגם כשהדפדפן מודיע שאפשר להתקין
export function paintInstall() {
  const ready = !!window.__tavInstall, has = standalone() || done();
  document.querySelectorAll('[data-install]').forEach(b => { b.hidden = !ready || standalone(); });
  document.querySelectorAll('[data-install-how]').forEach(a => { a.hidden = ready; });
  const card = document.getElementById('app-card');
  if (card) card.hidden = !isPhone || has;
  const st = document.getElementById('app-state');
  if (st && standalone()) { st.hidden = false; st.textContent = tr('Tavitly כבר נמצא בטלפון שלכם.', 'Tavitly is already on your phone.'); }
}

function markDone() {
  try { localStorage.setItem(DONE, '1'); } catch (e) {}
  window.__tavInstall = null;
  paintInstall();
  const st = document.getElementById('app-state');
  if (st) { st.hidden = false; st.textContent = tr('נוסף. חפשו את הסמל של Tavitly במסך הבית.', 'Added. Look for the Tavitly icon on your home screen.'); }
}

export function initInstall() {
  window.addEventListener('tavitly-install', paintInstall);
  window.addEventListener('appinstalled', markDone);
  document.addEventListener('click', async e => {
    const t = e.target.closest ? e.target : null;
    if (t && t.closest('[data-install]')) {
      const ev = window.__tavInstall;
      if (!ev) return;
      window.__tavInstall = null; // אפשר להשתמש בכל הצעה פעם אחת בלבד
      try { await ev.prompt(); const c = await ev.userChoice; if (c && c.outcome === 'accepted') { markDone(); return; } } catch (err) { /* הדפדפן סירב: נשארים ההסברים */ }
      paintInstall();
    } else if (t && t.closest('#app-share')) {
      const btn = t.closest('#app-share'), url = location.origin + '/#/app';
      try {
        if (navigator.share) { await navigator.share({ title: 'Tavitly', text: tr('סורקים ברקוד בסופר ורואים מה באמת יש במוצר', 'Scan a barcode and see what’s really in the product'), url }); return; }
        await navigator.clipboard.writeText(url); btn.textContent = tr('הקישור הועתק', 'Link copied');
      } catch (err) { /* ביטול */ }
    }
  });
  paintInstall();
}
