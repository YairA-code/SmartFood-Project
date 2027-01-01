// ============================================================
// המעטפת של האפליקציה ב-Google Play: כותרת, סרגל תחתון, מסך "שלי" וכרטיס הדוגמה.
// המסכים בנויים כמו באפליקציה לאייפון. כל מה שכאן רץ רק כשהאתר נפתח מתוך האפליקציה (inApp),
// ולכן שינוי כאן לא משפיע על האתר, ולא על האייפון, שהוא קוד נפרד לגמרי.
// ============================================================
import { tr, EN, loc } from './i18n.js?v=213';
import { escapeHtml } from './utils.js?v=213';
import { products } from './data.js?v=213';
import { getNova, getScore, lookupIngredient } from './nova.js?v=213';
import { tavScore, bandName, BAND } from './score.js?v=213';
import { lookupCatalog, lookupPrices } from './catalog.js?v=213';
import { freshPrices, chainName, shekel, priceDate } from './prices.js?v=213';
import { getHistory } from './personal.js?v=213';
import { savedList } from './account.js?v=213';
import { art } from './components.js?v=213';

const PATHS = {
  home: '<path d="M3 11 12 4l9 7"/><path d="M5.5 9.5V20h13V9.5"/><path d="M10 20v-5h4v5"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/>',
  scan: '<path d="M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16"/><path d="M8 9v6M10.7 9v6M13.3 9v6M16 9v6"/>',
  cart: '<path d="M3 5h2.5l2.2 10.5h10.6L20.5 8H7"/><circle cx="9.5" cy="19" r="1.3"/><circle cx="17" cy="19" r="1.3"/>',
  person: '<circle cx="12" cy="8" r="4"/><path d="M4 20c1.5-4 4.5-6 8-6s6.5 2 8 6"/>',
  gauge: '<circle cx="12" cy="12" r="8.5"/><path d="M12 13.5V8"/><circle cx="12" cy="14.5" r="1.2"/>',
  lines: '<path d="M4 7h12M4 12h12M4 17h12"/><path d="M20 7h.01M20 12h.01M20 17h.01" stroke-width="2.6"/>',
  tag: '<path d="M12.5 3.5H20V11l-8.8 8.8a1.6 1.6 0 0 1-2.3 0l-5.2-5.2a1.6 1.6 0 0 1 0-2.3Z"/><path d="M16 8h.01" stroke-width="2.6"/>',
  swap: '<path d="M7 7h13l-3.5-3.5M17 17H4l3.5 3.5"/>',
  book: '<path d="M12 6.5C10 5 7 4.5 3.5 5v13.5c3.5-.5 6.5 0 8.5 1.5 2-1.5 5-2 8.5-1.5V5C17 4.5 14 5 12 6.5Z"/><path d="M12 6.5V20"/>',
  alert: '<path d="M12 4 2.8 19.5h18.4Z"/><path d="M12 10v4.5"/><path d="M12 17h.01" stroke-width="2.6"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.5 2"/>',
  heart: '<path d="M12 20S3.5 15 3.5 9.2A4.4 4.4 0 0 1 12 7.6a4.4 4.4 0 0 1 8.5 1.6C20.5 15 12 20 12 20Z"/>',
  sliders: '<path d="M4 7h9M17.5 7H20M4 17h3M11.5 17H20"/><circle cx="15.3" cy="7" r="2.2"/><circle cx="9.3" cy="17" r="2.2"/>',
  people: '<circle cx="9" cy="8.5" r="3.5"/><path d="M2.5 19.5c1-3.5 3.5-5 6.5-5s5.5 1.5 6.5 5"/><path d="M15.5 5.3a3.5 3.5 0 0 1 0 6.4M17.5 14.8c2 .7 3.3 2.2 4 4.7"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5"/><path d="M12 7.8h.01" stroke-width="2.6"/>',
  moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z"/>',
  globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c5 5 5 12 0 17M12 3.5c-5 5-5 12 0 17"/>',
  tools: '<rect x="3" y="8" width="18" height="12" rx="1.5"/><path d="M9 8V5.5h6V8"/><path d="M3 13h18"/>',
};
export const sym = (name, size = 24) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PATHS[name]}</svg>`;

// ——— כותרת וסרגל תחתון ———
const tab = (href, page, icon, text) => `<a href="${href}" class="tab-link" data-tab="${page}"><span class="tab-ico">${sym(icon, 25)}</span>${text}</a>`;
export function renderAppHeader() {
  return `
    <a class="skip-link" href="#page-wrapper">${tr('דלג לתוכן', 'Skip to content')}</a>
    <header class="main-header app-header" id="main-header">
      <button type="button" class="app-back" id="app-back" aria-label="${tr('חזרה', 'Back')}"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${EN ? 'm14.5 5-7 7 7 7' : 'm9.5 5 7 7-7 7'}"/></svg></button>
      <a href="#/" class="logo" aria-label="${tr('Tavitly, דף הבית', 'Tavitly, home page')}"><img src="img/art/herb.webp" alt="" class="logo-mark" width="28" height="28"><span class="logo-text" dir="ltr">Tavit<span class="logo-highlight">ly</span></span></a>
    </header>
    <nav class="tabbar" aria-label="${tr('ניווט מהיר', 'Quick navigation')}">
      ${tab('#/', 'home', 'home', tr('בית', 'Home'))}
      ${tab('#/products', 'search', 'search', tr('חיפוש', 'Search'))}
      ${tab('#/scan', 'scan', 'scan', tr('סריקה', 'Scan'))}
      ${tab('#/list', 'list', 'cart', tr('הרשימה', 'List'))}
      ${tab('#/mine', 'mine', 'person', tr('שלי', 'Mine'))}
    </nav>`;
}
export const initAppHeader = () => document.getElementById('app-back')?.addEventListener('click', () => { if (history.length > 1) history.back(); else location.hash = '#/'; });

const TAB_OF = { home: 'home', products: 'search', categories: 'search', category: 'search', scan: 'scan', list: 'list', basket: 'list', mine: 'mine', account: 'mine', prefs: 'mine', watch: 'mine', recalls: 'mine', ingredients: 'mine', team: 'mine', about: 'mine', legal: 'mine', tools: 'mine' };
const ROOTS = ['home', 'products', 'scan', 'list', 'mine'];
export function paintAppTabs(page) {
  document.querySelectorAll('.tab-link').forEach(a => {
    const on = a.dataset.tab === TAB_OF[page];
    a.classList.toggle('active', on);
    if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  const back = document.getElementById('app-back');
  if (back) back.hidden = ROOTS.includes(page);
}

// ——— מסך הבית: שלושת הדברים שמקבלים מסריקה ———
export function getsHTML() {
  const part = (icon, title, text) => `<li>${sym(icon)}<strong>${title}</strong><span>${text}</span></li>`;
  return `<ul class="app-gets">${part('gauge', tr('ציון', 'Score'), tr('0 עד 100', '0 to 100'))}${part('lines', tr('רכיבים', 'Ingredients'), tr('עם הסבר', 'explained'))}${part('tag', tr('מחירים', 'Prices'), tr('השוואה ברשתות', 'across chains'))}</ul>`;
}

// ——— דוגמה חיה: מוצר אמיתי מהמאגר, עם הציון, הרכיבים והמחירים שלו כרגע ———
const SAMPLE = { id: 'bamba', code: '7290000066318' };
export const sampleHTML = () => `<a class="app-sec app-sample" id="app-sample" href="#/product/${SAMPLE.id}" hidden></a>`;
export async function initSample() {
  const box = document.getElementById('app-sample');
  const p = products.find(x => x.id === SAMPLE.id);
  if (!box || !p) return;
  const [entry, prices] = await Promise.all([lookupCatalog(SAMPLE.code).catch(() => null), lookupPrices(SAMPLE.code).catch(() => null)]);
  if (!box.isConnected) return;
  const items = p.ingredients.map(i => ({ name: i, ...lookupIngredient(i) }));
  const sc = tavScore({ items, nova: getNova(p), processing: getScore(p), nutrition: entry && entry.v });
  if (sc.value == null) return;
  const C = 2 * Math.PI * 54;
  const rows = freshPrices(prices) && prices.rows.length > 1 ? prices.rows : [];
  box.innerHTML = `
    <h2>${tr('ככה זה נראה', 'This is what you get')}</h2>
    <div class="app-sample-top">${art(p, 'app-sample-img')}
      <div><strong>${escapeHtml(p.name)}</strong><span class="${BAND[sc.band].cls}">${tr(`ציון ${bandName(sc.band)}`, `${bandName(sc.band)} score`)}</span></div>
      <div class="app-ring ${BAND[sc.band].cls}"><svg viewBox="0 0 120 120" aria-hidden="true"><circle class="gauge-bg" cx="60" cy="60" r="54"/><circle class="gauge-fill" cx="60" cy="60" r="54" style="stroke-dasharray:${C};stroke-dashoffset:${C * (1 - sc.value / 100)}"/></svg><b>${sc.value}</b></div>
    </div>
    <div class="app-sample-part"><h3>${tr(`${items.length} רכיבים, עם הסבר לכל אחד`, `${items.length} ingredients, each explained`)}</h3>
      ${items.slice(0, 3).map(i => `<p class="app-line"><i class="${i.risk}"></i><b>${escapeHtml(loc(i.name))}</b> ${escapeHtml(loc(i.reason))}</p>`).join('')}</div>
    ${rows.length ? `<div class="app-sample-part"><h3>${tr(`השוואת מחירים ב-${rows.length} רשתות`, `Prices at ${rows.length} chains`)}</h3>
      ${rows.slice(0, 3).map(([ch, lo], i) => `<p class="app-price${i ? '' : ' best'}"><span>${escapeHtml(chainName(ch))}</span><bdi dir="ltr">${shekel(lo)}</bdi></p>`).join('')}
      <small>${entry && entry.q ? `${escapeHtml(entry.q)} · ` : ''}${tr(`מחירים רגילים מקובצי הרשתות, ${priceDate(prices)}`, `Regular prices from the chains’ files, ${priceDate(prices)}`)}</small></div>` : ''}
    <span class="app-more">${tr('לדף המלא', 'See the full page')}</span>`;
  box.hidden = false;
}

// ——— מסך "שלי" ———
export function renderMine() {
  const row = (href, icon, text, n) => `<li><a href="${href}">${sym(icon, 22)}<span>${text}</span>${n ? `<em>${n}</em>` : ''}</a></li>`;
  const button = (id, icon, text) => `<li><button type="button" id="${id}">${sym(icon, 22)}<span>${text}</span></button></li>`;
  const list = getHistory().filter(h => h.code || h.id);
  const week = list.filter(h => h.at > Date.now() - 7 * 864e5);
  const ultra = week.filter(h => Number(h.nova) === 4).length;
  return `
  <main class="page page-app-home page-mine" id="page-content">
    <h1>${tr('שלי', 'Mine')}</h1>
    ${week.length ? `<section class="app-sec"><h2>${tr('השבוע שלכם', 'Your week')}</h2><div class="app-figures">
      <p><strong>${week.length}</strong>${week.length === 1 ? tr('מוצר נבדק', 'product checked') : tr('מוצרים נבדקו', 'products checked')}</p>
      ${week.some(h => h.nova) ? `<p><strong>${ultra}</strong>${tr('מהם אולטרה-מעובדים', 'of them ultra-processed')}</p>` : ''}</div></section>`
    : `<section class="app-sec app-empty"><img src="img/art/tomato.webp" alt="" width="72" height="72"><h2>${tr('כאן תראו את התמונה שלכם', 'Your summary will appear here')}</h2><p>${tr('אחרי כמה סריקות נציג כמה מוצרים בדקתם השבוע, וכמה מהם אולטרה-מעובדים.', 'After a few scans we’ll show how many products you checked this week, and how many are ultra-processed.')}</p></section>`}
    <ul class="app-rows">
      ${row('#/scan', 'clock', tr('היסטוריה', 'History'), list.length)}
      ${row('#/watch', 'heart', tr('מוצרים ששמרתי', 'Saved products'), savedList().length)}
      ${row('#/prefs', 'sliders', tr('ההעדפות שלי', 'My preferences'))}
      ${row('#/recalls', 'alert', tr('החזרות מוצרים (ריקול)', 'Product recalls'))}
      ${row('#/ingredients', 'book', tr('מילון רכיבים', 'Ingredient glossary'))}
      ${row('#/tools', 'tools', tr('עוד כלים', 'More tools'))}
      ${row('#/account', 'person', tr('החשבון שלי', 'My account'))}
      ${row('#/team', 'people', tr('הצוות', 'The team'))}
      ${row('#/about', 'info', tr('אודות ויצירת קשר', 'About and contact'))}
      ${row('#/legal', 'info', tr('תנאים ופרטיות', 'Terms and privacy'))}
      ${button('theme-toggle', 'moon', tr('מצב בהיר או כהה', 'Light or dark mode'))}
      ${button('lang-toggle', 'globe', tr('English', 'עברית'))}
    </ul>
  </main>`;
}
