// ============================================================
// מסך הבית של האפליקציה (Google Play). אותו אתר, מסך אחר: בלי תפריט אתר ובלי כותרת תחתונה.
// boot.js מזהה את האפליקציה לפי ?app=<גרסה> בכתובת הפתיחה, ושומר את הגרסה עד שהחלון נסגר.
// ============================================================
import { tr } from './i18n.js?v=175';
import { escapeHtml, ico } from './utils.js?v=175';
import { getHistory } from './personal.js?v=175';
import { facts } from './widgets.js?v=175';
import { MIN_APP_VERSION, STORE_URL } from './config.js?v=175';

export const appVersion = () => { try { return Number(sessionStorage.getItem('tavitly-app')) || 0; } catch (e) { return 0; } };
export const inApp = () => appVersion() > 0;

const KEY = 'tavitly-daily'; // {day, streak, right}: האתגר היומי האחרון שהושלם
const dayNo = (d = new Date()) => Math.floor((d.getTime() - d.getTimezoneOffset() * 60e3) / 864e5);
const daily = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } };
export const DAILY_PAIRS = 3;
export const doneToday = () => daily().day === dayNo();
// רצף נשמר רק אם האתגר הושלם היום או אתמול
export const streak = () => { const d = daily(); return d.day >= dayNo() - 1 ? d.streak || 0 : 0; };
export function finishDaily(right) {
  if (!doneToday()) { try { localStorage.setItem(KEY, JSON.stringify({ day: dayNo(), streak: streak() + 1, right })); } catch (e) {} }
  const s = document.getElementById('app-streak');
  if (s) s.textContent = streakText();
}
// אותם זוגות לכל היום, ומחר זוגות אחרים
export const dailyOrder = n => Array.from({ length: Math.min(DAILY_PAIRS, n) }, (_, i) => (dayNo() * DAILY_PAIRS + i) % n);

const streakText = () => { const n = streak(); return n === 0 ? tr('3 שאלות, חצי דקה', '3 questions, half a minute') : n === 1 ? tr('יום ראשון ברצף', 'Day 1 of your streak') : tr(`${n} ימים ברצף`, `${n}-day streak`); };
export const dailyDoneHTML = right => `<p class="app-done"><img src="img/art/sparkles.webp" alt="" width="44" height="44"><span><strong>${tr(`${right} מתוך ${DAILY_PAIRS} נכונות`, `${right} of ${DAILY_PAIRS} correct`)}</strong>${tr('מחר מחכים לכם זוגות חדשים.', 'New pairs are waiting tomorrow.')}</span></p>
  <a class="btn btn-ghost btn-sm" href="#/quiz">${tr('לחידון המלא', 'Play the full quiz')}</a>`;
export const lastRight = () => daily().right || 0;

function hello() {
  const h = new Date().getHours();
  return h < 5 ? tr('לילה טוב', 'Good night') : h < 12 ? tr('בוקר טוב', 'Good morning') : h < 17 ? tr('צהריים טובים', 'Good afternoon') : h < 21 ? tr('ערב טוב', 'Good evening') : tr('לילה טוב', 'Good night');
}

const tile = (href, img, text) => `<a class="app-tile" href="${href}"><img src="img/art/${img}.webp" alt="" width="40" height="40">${text}</a>`;
function recentHTML() {
  const list = getHistory().filter(h => h.code || h.id).slice(0, 8);
  if (!list.length) return '';
  return `<section class="app-sec"><h2>${tr('סרקתם לאחרונה', 'Recently scanned')}</h2><div class="app-recent">
    ${list.map(h => `<a href="${h.id ? `#/product/${encodeURIComponent(h.id)}` : `#/barcode/${encodeURIComponent(h.code)}`}">${h.nova ? `<b class="n${Number(h.nova)}">${Number(h.nova)}</b>` : ''}<span>${escapeHtml(h.name || h.code || '')}</span></a>`).join('')}
  </div></section>`;
}

export function renderAppHome() {
  const old = appVersion() < MIN_APP_VERSION;
  const fact = facts();
  return `
  <main class="page page-app-home" id="page-content">
    ${old ? `<p class="app-update">${tr('יש גרסה חדשה של האפליקציה.', 'A new version of the app is available.')} <a href="${STORE_URL}">${tr('לעדכון', 'Update')}</a></p>` : ''}
    <section class="app-top">
      <div><p class="app-hello">${hello()}</p><h1>${tr('מה סורקים היום?', 'What are we scanning today?')}</h1></div>
      <div class="hero-plate" aria-hidden="true"><span class="plate"></span>
        ${['bread', 'avocado', 'tomato', 'cheese', 'lemon', 'herb', 'egg'].map(x => `<img src="img/art/${x === 'cheese' ? 'cheese_wedge' : x}.webp" alt="" width="256" height="256" class="pa pa-${x}">`).join('')}
      </div>
    </section>
    <a href="#/scan" class="btn btn-scan scan-again app-scan"><span class="scan-ico" aria-hidden="true"></span>${tr('סריקת ברקוד', 'Scan barcode')}</a>
    <div class="hero-search app-search" id="hero-search">
      <label for="global-search" class="visually-hidden">${tr('חיפוש מוצר, מותג או רכיב', 'Search for a product, brand or ingredient')}</label>
      <div class="search-wrapper"><span class="search-icon" aria-hidden="true"></span>
        <input type="search" id="global-search" class="search-input" placeholder="${tr('או חפשו לפי שם', 'Or search by name')}" autocomplete="off"></div>
      <div class="search-results" id="search-results" role="listbox"></div>
    </div>
    ${recentHTML()}
    <section class="app-sec app-daily">
      <div class="app-daily-head"><h2>${tr('האתגר היומי', 'Daily challenge')}</h2><span id="app-streak">${streakText()}</span></div>
      <p>${tr('איזה מהשניים יותר מעובד?', 'Which one is more processed?')} <span id="home-quiz-score" aria-live="polite"></span></p>
      <div class="home-quiz-play" id="home-quiz-play"></div>
    </section>
    <section class="watch-home" id="watch-home" hidden aria-live="polite"></section>
    <nav class="app-tiles" aria-label="${tr('קיצורים', 'Shortcuts')}">
      ${tile('#/basket', 'red_apple', tr('הסל שלי', 'My basket'))}
      ${tile('#/watch', 'high_voltage', tr('מעקב מחירים', 'Price watch'))}
      ${tile('#/vs', 'cheese_wedge', tr('השוואה', 'Compare'))}
      <button type="button" class="app-tile" id="surprise-me"><img src="img/art/popcorn.webp" alt="" width="40" height="40">${tr('הפתיעו אותי', 'Surprise me')}</button>
    </nav>
    <section class="app-sec app-fact"><h2>${tr('הידעת?', 'Did you know?')}</h2><p id="fact-text">${escapeHtml(fact[dayNo() % fact.length])}</p></section>
    <p class="app-legal"><a href="#/about">${tr('אודות', 'About')}</a><a href="#/legal">${tr('תנאים ופרטיות', 'Terms and privacy')}</a><a href="#/account">${tr('החשבון שלי', 'My account')}</a></p>
  </main>`;
}
