// ============================================================
// Tavitly — קומפוננטות רינדור
// ============================================================

import { plateHTML } from './plate.js?v=213';
import { mysteryHTML } from './mystery.js?v=213';
import { TESTING_OPEN } from './config.js?v=213';
import { testersCard } from './testers.js?v=213';
import { categories, products, catArt } from './data.js?v=213';
import { flat, escapeHtml, reportLinkHTML, ico, photoSrc } from './utils.js?v=213';
import { productArt } from './art.js?v=213';
import { guessArt } from './guess.js?v=213';
import { homeToolsStrip, facts, ingListHTML, jumpsHTML } from './widgets.js?v=213';
import { scanButton } from './scan.js?v=213';
import { NOVA_GROUPS, getNova, novaReason, lookupIngredient, getScore, getAlternatives } from './nova.js?v=213';
import { PHOTOS, WHITE, FREE } from './photos.js?v=213';
import { OFF_PHOTOS, offPhotoSrc } from './off-photos.js?v=213';
import { redFlags } from './verdict.js?v=213';
import { accountIconHTML, saveButtonHTML } from './account.js?v=213';
import { listButtonHTML } from './lists.js?v=213';
import { inApp } from './app-home.js?v=213';
import { overallVerdict, overallHTML, wantsAlternative, betterAlternatives } from './overall.js?v=213';
import { avoidHTML } from './personal.js?v=213';
import { attachProducts, allTerms, findTerms, termSearchText } from './glossary.js?v=213';
import { tr, EN, loc } from './i18n.js?v=213';
import { cachedMeta, lookupAlts, cachedSummary, totalWithIngredients } from './catalog.js?v=213';
import { tavScore, scoreGaugeHTML, scoreExplainHTML } from './score.js?v=213';

// קישורים ישירים לדפי הדירוג הסטטיים. בלעדיהם גוגל מגיע מדף הבית רק לדף אחד או שניים (כתובות עם # אינן דפים נפרדים)
const RANK_LINKS = [
  ['bread', 'לחם', 'Bread'], ['cereal', 'דגני בוקר', 'Cereal'], ['yogurt', 'יוגורט', 'Yogurt'], ['tahini', 'טחינה', 'Tahini'],
  ['hummus', 'חומוס', 'Hummus'], ['mayonnaise', 'מיונז', 'Mayonnaise'], ['ketchup', 'קטשופ', 'Ketchup'], ['jam', 'ריבה', 'Jam'],
  ['tuna', 'טונה', 'Tuna'], ['tea', 'תה', 'Tea'], ['chocolate', 'שוקולד', 'Chocolate'], ['baby', 'מזון לתינוקות', 'Baby food'],
];
const CAT_HUE = { snacks: 38, sweets: 18, dairy: 205, drinks: 188, bread: 32, canned: 85, cereals: 46, spreads: 12, meat: 355, frozen: 198, instant: 26, fruits: 130 };
export const RISK = {
  safe: { label: tr('בטוח', 'Safe'), cls: 'risk-safe' },
  caution: { label: tr('במידה', 'In moderation'), cls: 'risk-caution' },
  danger: { label: tr('בעייתי', 'Problematic'), cls: 'risk-danger' },
};
export const ROLE = {
  whole: tr('מזון בסיסי', 'Whole food'),
  culinary: tr('רכיב בישול', 'Culinary ingredient'),
  processed: tr('רכיב מעובד', 'Processed ingredient'),
  additive: tr('תוסף', 'Additive'),
  marker: tr('סמן NOVA 4', 'NOVA 4 marker'),
};

const activeCategories = () => categories.filter(c => products.some(p => p.category === c.id));
export const catOf = p => categories.find(c => c.id === p.category) || { name: '', icon: '' };
export const ingLink = name => `#/ingredient/${encodeURIComponent(name)}`;
// מספר כל המוצרים עם רשימת רכיבים (המאגר המורחב + המוצרים הנבחרים). מתעדכן מ-meta.json אחרי הטעינה
export function catalogTotal() {
  const m = cachedMeta();
  const n = totalWithIngredients(m, products.length);
  const txt = n ? n.toLocaleString(tr('he-IL', 'en-US')) : tr('אלפי', 'thousands of');
  return `<span data-catalog-total>${txt}</span>`;
}

// ——————————————————————————————————————
// רכיבים קטנים
// ——————————————————————————————————————
export function novaBadge(product, size = '') {
  const n = getNova(product);
  return `<span class="nova-badge ${size}" style="--nova:${n.color};--nova-bg:${n.bg}" title="${n.name}">NOVA ${n.group} · ${n.short}</span>`;
}

// הציון המלא (0–100) מוצג בדף המוצר; בכרטיסים מספיק תג ה-NOVA
export function scoreChip() { return ''; }

// תמונה למוצר מהמאגר המורחב: תמונת יצרן (img/p), אחרת צילום בדוק מ-Open Food Facts (img/off), אחרת איור
// לפי סוג המוצר (ראו guess.js), עם תווית "איור". כך אין מוצר בלי תמונה, גם מוצר חדש
export function catalogArt(code, name, cls = '', ph) {
  const src = !/^\d{6,14}$/.test(String(code)) ? '' : ph ? photoSrc(code) : OFF_PHOTOS.has(String(code)) ? offPhotoSrc(code) : '';
  if (src) return `<div class="art art-photo art-white ${cls}" data-code="${code}" data-name="${escapeHtml(name)}" data-cls="${escapeHtml(cls)}"><img src="${src}" alt="${cls.includes('thumb') ? '' : escapeHtml(name)}" loading="lazy" decoding="async" width="320" height="320"></div>`;
  return guessedArt(code, name, cls);
}
function guessedArt(code, name, cls, dept) {
  const g = guessArt(name, dept);
  const html = productArt({ id: `c${code}`, name: g.short, short: g.short, generic: true, category: g.category, pack: g.pack, art: g.art }, cls);
  // בכרטיס גדול כתוב "איור", כדי שלא יחשבו שזו האריזה
  return cls.includes('art-card') ? html.replace(/<\/div>\s*$/, `<span class="art-tag">${tr('איור', 'Illustration')}</span></div>`) : html;
}
// בדף מוצר: האיור עם כיתוב מתחתיו
export function artFigureHTML(code, name, dept) {
  return `<figure class="barcode-fig barcode-art">${guessedArt(code, name, 'art-mini', dept)}<figcaption>${tr('איור להמחשה', 'Illustration')}</figcaption></figure>`;
}

// תמונה שלא נטענה (למשל קובץ שעוד לא עלה לאתר, או רשת שחוסמת): במקום תמונה שבורה, האיור
if (typeof document !== 'undefined') {
  document.addEventListener('error', (ev) => {
    const img = ev.target;
    if (!(img instanceof HTMLImageElement) || !/img\/(p|off)\/\d+\.webp|images\.openfoodfacts\.org/.test(img.src)) return;
    const box = img.closest('.art-photo[data-code]');
    if (box) { box.outerHTML = guessedArt(box.dataset.code, box.dataset.name, box.dataset.cls); return; }
    const fig = img.closest('figure, .barcode-white');
    if (fig && fig.dataset.code) fig.outerHTML = artFigureHTML(fig.dataset.code, fig.dataset.name, fig.dataset.dept);
    else if (fig) fig.remove(); else img.remove();
  }, true);
}

// ——— חלופות מהמאגר המורחב (ניתוח אוטומטי של רשימת הרכיבים) ———
function catalogAltCard(a) {
  const n = NOVA_GROUPS[a.g] || NOVA_GROUPS[4];
  return `
    <a class="product-card alt-card" href="#/barcode/${encodeURIComponent(a.c)}">
      ${catalogArt(a.c, a.n, 'art-card', a.ph)}
      <div class="card-body">
        <h3 class="card-title">${escapeHtml(a.n)}</h3>
        ${a.b ? `<p class="card-brand">${escapeHtml(a.b)}</p>` : ''}
        <div class="card-badges"><span class="nova-badge" style="--nova:${n.color};--nova-bg:${n.bg}" title="${n.name}">NOVA ${a.g} · ${n.short}</span></div>
      </div>
    </a>`;
}

// ממלא את <div id="more-alts" data-codes="..."> בחלופות מהמאגר, אחרי שהדף כבר מוצג
export async function fillMoreAlts(skip = []) {
  const box = document.getElementById('more-alts');
  if (!box || box.dataset.done) return;
  box.dataset.done = '1';
  const codes = (box.dataset.codes || '').split(',').filter(Boolean);
  let list = [];
  for (const c of codes) { list = await lookupAlts(c); if (list.length) break; }
  const own = new Set(codes.map(c => c.replace(/^0+/, '')));
  const shown = new Set(skip.flatMap(p => (p.barcodes || []).map(c => String(c).replace(/^0+/, ''))));
  list = list.filter(a => !own.has(a.c) && !shown.has(a.c));
  if (!list.length || !box.isConnected) return;
  box.innerHTML = `
    <div class="section-head start">
      <h2 class="section-title">${box.dataset.title || tr('חלופות פשוטות יותר', 'Simpler alternatives')}</h2>
      <p class="section-subtitle">${tr('מוצרים מאותו סוג במאגר, עם פחות עיבוד. הדירוג לפי ניתוח אוטומטי של רשימת הרכיבים, כדאי להשוות לאריזה.', 'Products of the same kind in our database, with less processing. Ranked by an automatic analysis of the ingredient list; compare with the package.')}</p>
    </div>
    <div class="products-grid">${list.map(catalogAltCard).join('')}</div>`;
  box.hidden = false;
}

// "מתוך כל 100 מוצרים": 100 ריבועים בצבעי NOVA. השארית מחולקת כך שהסכום תמיד 100
export function per100(counts) {
  const total = counts.reduce((a, b) => a + b, 0) || 1;
  const raw = counts.map(c => c / total * 100), out = raw.map(Math.floor);
  const rest = 100 - out.reduce((a, b) => a + b, 0);
  raw.map((r, i) => [r - out[i], i]).sort((a, b) => b[0] - a[0]).slice(0, rest).forEach(([, i]) => { out[i]++; });
  return out;
}
const NOVA_ART = { 1: 'red_apple', 2: 'butter', 3: 'cheese_wedge', 4: 'candy' };
export function shelf100Inner(counts) {
  const n = per100(counts);
  let k = 0;
  const cells = [4, 3, 2, 1].map(g => Array.from({ length: n[g - 1] }, () => `<i style="background:${NOVA_GROUPS[g].color};--k:${k++}"></i>`).join('')).join('');
  return `
    <div class="s100-text">
      <p class="s100-big"><strong>${n[3]}</strong><span>${tr('מתוך כל 100 מוצרים<br>במאגר הם אולטרה-מעובדים', 'of every 100 products<br>in our database are ultra-processed')}</span></p>
      <ul class="s100-legend">
        ${[4, 3, 2, 1].map(g => `<li><img src="img/art/${NOVA_ART[g]}.webp" alt="" width="34" height="34" loading="lazy" decoding="async"><span><b><span class="nova-dot" style="background:${NOVA_GROUPS[g].color}"></span>NOVA ${g} · ${NOVA_GROUPS[g].short}</b><small>${NOVA_GROUPS[g].examples}</small></span><strong>${n[g - 1]}</strong></li>`).join('')}
      </ul>
      <a href="#/nova" class="btn s100-btn">${tr('מה זה מדד NOVA?', 'What is the NOVA scale?')}</a>
    </div>
    <div class="s100-grid grow-in" aria-hidden="true">${cells}</div>`;
}
export function summaryCounts(sum) {
  return sum && sum.nova ? [1, 2, 3, 4].map(g => sum.nova[g] || 0) : null;
}

export function art(product, cls = '') {
  return productArt(product, cls);
}

// ——————————————————————————————————————
// Header / Footer
// ——————————————————————————————————————
export function renderHeader() {
  return `
    <a class="skip-link" href="#page-wrapper">${tr('דלג לתוכן', 'Skip to content')}</a>
    <header class="main-header" id="main-header">
      <div class="header-inner">
        <a href="#/" class="logo" aria-label="${tr('Tavitly, דף הבית', 'Tavitly, home page')}">
          <img src="img/art/herb.webp" alt="" class="logo-mark" width="36" height="36">
          <span class="logo-text">Tavit<span class="logo-highlight">ly</span></span>
        </a>
        <nav class="main-nav" id="main-nav" aria-label="${tr('ניווט ראשי', 'Main navigation')}">
          <a href="#/" class="nav-link" data-page="home">${tr('דף הבית', 'Home')}</a>
          <a href="#/categories" class="nav-link" data-page="categories">${tr('קטגוריות', 'Categories')}</a>
          <a href="#/compare" class="nav-link" data-page="compare">${tr('השוואות', 'Comparisons')}</a>
          <a href="#/tools" class="nav-link" data-page="tools">${tr('כלים', 'Tools')}</a>
          <a href="#/ingredients" class="nav-link" data-page="ingredients">${tr('מילון רכיבים', 'Ingredient glossary')}</a>
          <a href="#/nova" class="nav-link" data-page="nova">${tr('מדד NOVA', 'NOVA scale')}</a>
          <a href="#/team" class="nav-link" data-page="team">${tr('צוות', 'Team')}</a>
          <a href="#/about" class="nav-link" data-page="about">${tr('אודות', 'About')}</a>
        </nav>
        <div class="header-actions">
          ${accountIconHTML()}
          <a href="#/basket" class="icon-btn basket-btn" id="basket-btn" aria-label="${tr('הסל שלי', 'My basket')}"><svg class="hdr-svg" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 5h2.5l2.2 10.5h10.6L20.5 8H7"/><circle cx="9.5" cy="19" r="1.3"/><circle cx="17" cy="19" r="1.3"/></svg><span class="basket-count" id="basket-count" hidden>0</span></a>
          <button class="icon-btn lang-toggle" id="lang-toggle" aria-label="${tr('EN: Switch to English', 'עב: מעבר לעברית')}" lang="${tr('en', 'he')}">${tr('EN', 'עב')}</button>
          <button class="icon-btn theme-toggle" id="theme-toggle" aria-label="${tr('מעבר בין מצב בהיר לכהה', 'Switch between light and dark mode')}">
            <span class="theme-icon-light" aria-hidden="true"><svg class="hdr-svg" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/></svg></span>
            <span class="theme-icon-dark" aria-hidden="true"><svg class="hdr-svg" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z"/></svg></span>
          </button>
          <button class="icon-btn mobile-menu-btn" id="mobile-menu-btn" aria-label="${tr('פתיחת תפריט', 'Open menu')}" aria-expanded="false" aria-controls="main-nav">
            <span></span><span></span><span></span>
          </button>
        </div>
      </div>
    </header>
    <nav class="tabbar" aria-label="${tr('ניווט מהיר', 'Quick navigation')}">
      <a href="#/" class="tab-link" data-page="home"><span class="tab-ico" aria-hidden="true"><svg class="tab-svg" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11 12 4l9 7"/><path d="M5.5 9.5V20h13V9.5"/><path d="M10 20v-5h4v5"/></svg></span>${tr('בית', 'Home')}</a>
      <a href="#/products" class="tab-link" data-page="products"><span class="tab-ico" aria-hidden="true"><svg class="tab-svg" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 5h2.5l2.2 10.5h10.6L20.5 8H7"/><circle cx="9.5" cy="19" r="1.3"/><circle cx="17" cy="19" r="1.3"/></svg></span>${tr('מוצרים', 'Products')}</a>
      <a href="#/scan" class="tab-link tab-scan" data-page="scan" aria-label="${tr('סריקה של ברקוד', 'Scan a barcode')}"><span class="tab-fab" aria-hidden="true"><span class="scan-ico"></span></span>${tr('סריקה', 'Scan')}</a>
      <a href="#/tools" class="tab-link" data-page="tools"><span class="tab-ico" aria-hidden="true"><svg class="tab-svg" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="8" width="18" height="12" rx="1.5"/><path d="M9 8V5.5h6V8"/><path d="M3 13h18"/></svg></span>${tr('כלים', 'Tools')}</a>
      <a href="#/ingredients" class="tab-link" data-page="ingredients"><span class="tab-ico" aria-hidden="true"><svg class="tab-svg" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 6.5C10 5 7 4.5 3.5 5v13.5c3.5-.5 6.5 0 8.5 1.5 2-1.5 5-2 8.5-1.5V5C17 4.5 14 5 12 6.5Z"/><path d="M12 6.5V20"/></svg></span>${tr('מילון', 'Glossary')}</a>
    </nav>
  `;
}

export function renderFooter() {
  return `
    <footer class="main-footer">
      <div class="footer-inner">
        <div class="footer-brand">
          <a href="#/" class="logo">
            <img src="img/art/herb.webp" alt="" class="logo-mark" width="32" height="32">
            <span class="logo-text">Tavit<span class="logo-highlight">ly</span></span>
          </a>
          <p>${tr('תוויתלי (Tavitly), מה באמת יש בתווית: ניתוח של מוצרי מזון מהסופר בישראל לפי מדד NOVA, עם הסבר פשוט לכל רכיב. המידע כללי ואינו ייעוץ רפואי או תזונתי.', "What's really on the label: an analysis of Israeli supermarket food products using the NOVA scale, with a simple explanation of every ingredient. The information is general and is not medical or nutritional advice.")}</p>
          <p class="footer-mail">${tr('חסר מוצר? כתבו לנו:', 'Missing a product? Write to us:')} <a data-mail href="#/team">${tr('צרו קשר', 'Contact us')}</a></p>
        </div>
        <div class="footer-col">
          <h2 class="footer-h">${tr('קטגוריות', 'Categories')}</h2>
          <ul>${activeCategories().slice(0, 6).map(c => `<li><a href="#/category/${c.id}">${c.name}</a></li>`).join('')}</ul>
        </div>
        <div class="footer-col">
          <p class="footer-h" aria-hidden="true">&nbsp;</p>
          <ul>${activeCategories().slice(6).map(c => `<li><a href="#/category/${c.id}">${c.name}</a></li>`).join('')}</ul>
        </div>
        <div class="footer-col">
          <h2 class="footer-h">${tr('לגלות עוד', 'Explore more')}</h2>
          <ul>
            <li><a href="#/scan">${tr('סריקת ברקוד', 'Scan a barcode')}</a></li>
            <li><a href="#/products">${tr('כל המוצרים', 'All products')}</a></li>
            <li><a href="#/compare">${tr('מעובד מול פשוט', 'Processed vs. simple')}</a></li>
            <li><a href="#/tools">${tr('כלים', 'Tools')}</a></li>
            <li><a href="#/team">${tr('הצוות', 'The team')}</a></li>
            <li><a href="#/nova">${tr('מה זה מדד NOVA?', 'What is the NOVA scale?')}</a></li>
            <li><a href="#/recalls">${tr('החזרות מוצרים', 'Food recalls')}</a></li>
            <li><a href="#/ingredients">${tr('מילון רכיבים', 'Ingredient glossary')}</a></li>
            <li><a href="p/all-1.html">${tr('כל המוצרים מא׳ עד ת׳', 'All products A–Z')}</a></li>
            <li><a href="p/c/index.html">${tr('דירוג לפי סוג מוצר', 'Rankings by product type (Hebrew)')}</a></li>
            <li><a href="p/ingredients.html">${tr('כל הרכיבים והמוצרים שבהם', 'All ingredients and their products (Hebrew)')}</a></li>
            <li><a href="#/calculators">${tr('מחשבונים', 'Calculators')}</a></li>
            <li><a href="#/about">${tr('אודות', 'About')}</a></li>
            <li><a href="${EN ? '#/business' : 'p/business.html'}">${tr('לעסקים', 'For businesses')}</a></li>
            <li><a href="p/method.html">${tr('איך אנחנו בודקים', 'How we check (Hebrew)')}</a></li>
            <li><a href="#/legal">${tr('תנאי שימוש ופרטיות', 'Terms of use and privacy')}</a></li>
            <li><a href="#/legal">${tr('הצהרת נגישות', 'Accessibility statement')}</a></li>
          </ul>
        </div>
      </div>
      <nav class="footer-ranks" aria-label="${tr('דירוגים לפי סוג מוצר', 'Rankings by product type')}">
        <b>${tr('מה הכי פחות מעובד:', 'Least processed (Hebrew):')}</b>
        ${RANK_LINKS.map(([slug, he, en]) => `<a href="p/c/${slug}.html">${tr(he, en)}</a>`).join('')}
      </nav>
      <div class="footer-bottom">
        <p>© ${new Date().getFullYear()} Tavitly · ${tr('כל הזכויות שמורות · שמות המוצרים והמותגים שייכים לבעליהם, והאתר אינו קשור ליצרנים · איורים: Microsoft Fluent Emoji (רישיון MIT)', 'All rights reserved · Product and brand names belong to their owners, and the site is not affiliated with the manufacturers · Illustrations: Microsoft Fluent Emoji (MIT license)')}</p>
      </div>
    </footer>
  `;
}

// ——————————————————————————————————————
// כרטיס מוצר
// ——————————————————————————————————————
export function renderProductCard(product) {
  const cat = catOf(product);
  return `
    <a class="product-card animate-item" href="#/product/${product.id}">
      ${art(product, 'art-card')}
      <div class="card-body">
        <span class="card-cat">${catArt(cat, 16)}${cat.name}</span>
        <h3 class="card-title">${escapeHtml(product.name)}</h3>
        <p class="card-brand">${escapeHtml(product.brand)}</p>
        <div class="card-badges">${novaBadge(product)}${scoreChip(product)}</div>
      </div>
    </a>
  `;
}

// ——————————————————————————————————————
// דף הבית
// ——————————————————————————————————————
export function renderHome() {
  const novaCounts = summaryCounts(cachedSummary()) || [1, 2, 3, 4].map(g => products.filter(p => getNova(p).group === g).length);
  const teaser = comparePairs.slice(0, 6).map(x => ({ ...x, pa: products.find(p => p.id === x.a), pb: products.find(p => p.id === x.b) })).filter(x => x.pa && x.pb);

  return `
    <main class="page page-home" id="page-content">
      <section class="hero">
        <div class="hero-inner">
          <div class="hero-text">
            <span class="hero-live"><span class="live-dot" aria-hidden="true"></span>${tr('המאגר מתעדכן כל יום', 'Updated every day')}<span class="hero-live-date" data-updated hidden></span></span>
            <h1 class="hero-title">${tr('מה באמת יש <span class="hl">בתווית?<svg class="hl-line" viewBox="0 0 200 14" preserveAspectRatio="none" aria-hidden="true"><path d="M3 9C40 3 72 12 104 7S168 4 197 8"/></svg></span>', 'What\'s really on <span class="hl">the label?<svg class="hl-line" viewBox="0 0 200 14" preserveAspectRatio="none" aria-hidden="true"><path d="M3 9C40 3 72 12 104 7S168 4 197 8"/></svg></span>')}</h1>
            <p class="hero-subtitle">${tr(`${catalogTotal()} מוצרים מהסופר עם רשימת רכיבים. סורקים ברקוד ורואים ציון, הסבר פשוט לכל רכיב, והשוואת מחירים בין רשתות בארץ.`, `${catalogTotal()} supermarket products with an ingredient list. Scan a barcode to see a score, a simple explanation of every ingredient, and a price comparison between Israeli chains.`)}</p>
            <div class="hero-scan">
              ${scanButton()}
              <span class="hero-scan-hint">${tr('עומדים מול המדף? סרקו את האריזה וקבלו תשובה מיד', 'Standing at the shelf? Scan the package and get an answer right away')}</span>
            </div>
            <div class="hero-search" id="hero-search">
              <label for="global-search" class="visually-hidden">${tr('חיפוש מוצר, מותג או רכיב', 'Search for a product, brand or ingredient')}</label>
              <div class="search-wrapper">
                <span class="search-icon" aria-hidden="true"></span>
                <input type="search" id="global-search" class="search-input" placeholder="${tr('או חפשו מוצר, מותג, רכיב או ברקוד', 'Or search a product, brand, ingredient or barcode')}" autocomplete="off" />
              </div>
              <div class="search-results" id="search-results" role="listbox"></div>
            </div>
          </div>
          ${plateHTML()}
        </div>
      </section>

      ${mysteryHTML()}

      <section class="section watch-home" id="watch-home" hidden aria-live="polite"></section>

      ${TESTING_OPEN ? testersCard() : ''}

      ${homeToolsStrip()}


      <section class="entries-wrap" aria-label="${tr('המאגר במספרים', 'Our database in numbers')}">
        <p class="label-head" aria-hidden="true"><span>${tr('המאגר במספרים', 'Our database in numbers')}</span><small>${tr('נספר מחדש בכל עדכון', 'Recounted with every update')}</small></p>
        <div class="stats-band" aria-label="${tr('המאגר במספרים', 'Our database in numbers')}">
          <a class="stat-item c-tomato" href="#/scan"><span class="stat-number" id="stat-all">${catalogTotal()}</span><span class="stat-label">${tr('מוצרים עם רשימת רכיבים', 'products with an ingredient list')}</span></a>
          <a class="stat-item c-lemon" href="#/scan"><span class="stat-number" id="stat-nut">${(cachedMeta() || {}).with_both ? cachedMeta().with_both.toLocaleString(tr('he-IL', 'en-US')) : ''}</span><span class="stat-label">${tr('גם עם טבלת ערכים תזונתיים', 'also with a nutrition table')}</span></a>
          <a class="stat-item c-leaf" href="#/ingredients"><span class="stat-number">${terms().length}</span><span class="stat-label">${tr('רכיבים מוסברים', 'ingredients explained')}</span></a>
          <a class="stat-item c-plum" href="#/nova"><span class="stat-number" id="stat-ultra">${novaCounts[3].toLocaleString(tr("he-IL", "en-US"))}</span><span class="stat-label">${tr('מוצרים אולטרה-מעובדים', 'ultra-processed products')}</span></a>
        </div>
      </section>

      <section class="section facts-wrap" aria-label="${tr('הידעת?', 'Did you know?')}">
        <div class="fact-box fact-banner" id="fact-box">
          <div><strong class="fact-kicker">${tr('הידעת?', 'Did you know?')}</strong> <span id="fact-text">${escapeHtml(facts()[0])}</span></div>
          <button class="icon-btn" id="fact-next" aria-label="${tr('עובדה נוספת', 'Another fact')}" title="${tr('עובדה נוספת', 'Another fact')}">↻</button>
          <span class="fact-progress" aria-hidden="true"></span>
        </div>
      </section>

      <section class="section section-rail">
        <div class="section-head start rail-head">
          <h2 class="section-title">${tr('מכל מדף במאגר', 'A taste of every aisle')}</h2>
          <span class="rail-actions">
            <button type="button" class="btn btn-ghost btn-surprise" id="surprise-me">${ico('dice')}${tr('הפתיעו אותי', 'Surprise me')}</button>
            <a href="#/products" class="text-link">${tr('לכל המוצרים', 'All products')}</a>
          </span>
        </div>
        <div class="product-rail">${railPicks().map(renderProductCard).join('')}</div>
      </section>

      <section class="section band band-leaf home-quiz" aria-labelledby="home-quiz-title">
        <div class="home-quiz-card">
          <div class="home-quiz-head">
            <span class="quiz-kicker">${tr('משחק קצר', 'Quick game')}</span>
            <h2 class="section-title" id="home-quiz-title">${tr('איזה מהשניים יותר מעובד?', 'Which one is more processed?')}</h2>
            <p class="section-subtitle">${tr('בחרו מוצר, ונראה לכם מה אומרת רשימת הרכיבים. ', 'Pick a product and we\'ll show you what the ingredient list says. ')}<span class="quiz-score-wrap">${tr('הניקוד שלכם:', 'Your score:')} <strong id="home-quiz-score">0</strong></span></p>
          </div>
          <div class="home-quiz-play" id="home-quiz-play"></div>
        </div>
      </section>

      <section class="section">
        <div class="section-head">
          <h2 class="section-title">${tr('קטגוריות', 'Categories')}</h2>
          <p class="section-subtitle">${tr('בחרו קטגוריה וגלו מה יש במוצרים שאתם קונים', "Pick a category and find out what's in the products you buy")}</p>
        </div>
        ${renderCategoryGrid()}
      </section>

      <section class="section band band-dark" aria-labelledby="s100-title">
        <h2 class="section-title" id="s100-title">${tr('מה יש על המדף?', "What's on the shelf?")}</h2>
        <div class="s100" id="home-nova-bar">${shelf100Inner(novaCounts)}</div>
      </section>

      <section class="section section-pairs">
        <div class="section-head">
          <h2 class="section-title">${tr('כמה רכיבים צריך?', 'How many ingredients does it take?')}</h2>
          <p class="section-subtitle">${tr('מוצרים שאפשר להחליף זה בזה, ורשימת רכיבים אחרת לגמרי', 'Products you can swap for each other, with completely different ingredient lists')}</p>
        </div>
        <div class="pair-rail">${teaser.map(pairCard).join('')}</div>
        <div class="center-cta"><a href="#/compare" class="btn btn-ghost">${tr(`לכל ${comparePairs.length} ההשוואות`, `See all ${comparePairs.length} comparisons`)}</a></div>
      </section>

      <section class="section band band-soft" id="home-shelves" hidden aria-labelledby="shelves-title">
        <div class="section-head">
          <h2 class="section-title" id="shelves-title">${tr('באיזה מדף הכי הרבה עיבוד?', 'Which aisle is the most processed?')}</h2>
          <p class="section-subtitle">${tr('כמה מהמוצרים בכל מדף הם אולטרה-מעובדים. לחצו על מדף כדי לראות את הפחות מעובדים בו.', 'The share of ultra-processed products in each aisle. Tap one to see its least processed products (in Hebrew).')}</p>
        </div>
        <div class="shelves"></div>
        <div class="center-cta"><a href="p/c/index.html" class="btn btn-ghost">${tr('לכל הדירוגים', 'All rankings (Hebrew)')}</a></div>
      </section>

      <section class="band band-tomato home-end" aria-labelledby="home-end-title">
        <div class="home-end-in">
          <div>
            <h2 class="section-title" id="home-end-title">${tr('לפני ששמים בעגלה', 'Before it goes in the cart')}</h2>
            <p>${tr('מכוונים את המצלמה לברקוד, ורואים מה יש במוצר. בחינם ובלי הרשמה.', "Point the camera at the barcode and see what's inside. Free, no sign-up.")}</p>
            <a href="#/scan" class="btn home-end-btn">${ico('scan')}${tr('סריקת ברקוד', 'Scan a barcode')}</a>
          </div>
          <div class="home-end-art" aria-hidden="true">${['tomato', 'glass_of_milk', 'bread', 'cheese_wedge', 'broccoli', 'egg'].map(a => `<img src="img/art/${a}.webp" alt="" width="72" height="72" loading="lazy" decoding="async">`).join('')}</div>
        </div>
      </section>
    </main>
  `;
}

// שני מוצרים זה מול זה, ופס באורך של רשימת הרכיבים
function pairCard({ pa, pb }) {
  const max = Math.max(pa.ingredients.length, pb.ingredients.length);
  const row = p => {
    const n = p.ingredients.length;
    return `<div class="pair-row">${art(p, 'art-mini')}<div class="pair-info"><b>${escapeHtml(p.name)}</b>
      <span class="pair-bar grow-in"><i style="width:${Math.max(6, n / max * 100)}%;background:${NOVA_GROUPS[getNova(p).group].color}"></i></span>
      <small>${n === 1 ? tr('רכיב אחד', '1 ingredient') : tr(`${n} רכיבים`, `${n} ingredients`)} · NOVA ${getNova(p).group}</small></div></div>`;
  };
  return `<a class="pair-card" href="#/compare">${row(pa)}${row(pb)}</a>`;
}

// מוצר אחד או שניים מכל קטגוריה, לשורה הנגללת בדף הבית
function railPicks() {
  return activeCategories().flatMap(c => products.filter(p => p.category === c.id).slice(0, 1)).slice(0, 12);
}

function renderCategoryGrid() {
  return `
    <div class="categories-grid">
      ${activeCategories().map(c => {
        return `
          <a href="#/category/${c.id}" class="category-card animate-item" style="--h:${CAT_HUE[c.id] ?? 120}">
            <span class="category-icon" aria-hidden="true">${catArt(c, 40)}</span>
            <h3 class="category-name">${c.name}</h3>
            <p class="category-desc">${c.description}</p>
          </a>`;
      }).join('')}
    </div>`;
}

// ——————————————————————————————————————
// קטגוריות
// ——————————————————————————————————————
export function renderCategoriesPage() {
  const nCats = activeCategories().length;
  return `
    <main class="page" id="page-content">
      ${breadcrumb([[tr('כל הקטגוריות', 'All categories')]])}
      <section class="page-hero">
        <h1>${tr('כל הקטגוריות', 'All categories')}</h1>
        <p>${tr(`מוצרים נבחרים לפי ${nCats} קטגוריות, עם הסבר מלא וחלופות. את כל ${catalogTotal()} המוצרים אפשר למצוא בחיפוש ובסריקה.`, `Featured products in ${nCats} ${nCats === 1 ? 'category' : 'categories'}, with full explanations and alternatives. All ${catalogTotal()} products are available through search and scanning.`)}</p>
        <a href="#/products" class="btn btn-primary">${tr('לכל המוצרים, עם חיפוש וסינון', 'All products, with search and filters')}</a>
      </section>
      <div class="container"><h2 class="visually-hidden">${tr('כל הקטגוריות', 'All categories')}</h2>${renderCategoryGrid()}</div>
    </main>
  `;
}

export function renderCategory(categoryId) {
  const cat = categories.find(c => c.id === categoryId);
  if (!cat) return renderNotFound();
  const list = products.filter(p => p.category === categoryId).sort((a, b) => getNova(a).group - getNova(b).group || getScore(a) - getScore(b));
  const groups = [1, 2, 3, 4].filter(g => list.some(p => getNova(p).group === g));

  return `
    <main class="page page-category" id="page-content">
      ${breadcrumb([[tr('קטגוריות', 'Categories'), '#/categories'], [cat.name]])}
      <section class="page-hero">
        <span class="page-hero-icon" aria-hidden="true">${catArt(cat, 46)}</span>
        <h1>${cat.name}</h1>
        <p>${cat.description}</p>
      </section>
      <div class="container">
        <div class="toolbar">
          <div class="filters" role="group" aria-label="${tr('סינון לפי NOVA', 'Filter by NOVA')}">
            <button class="filter-btn active" data-filter="all">${tr('הכל', 'All')}</button>
            ${groups.map(g => `<button class="filter-btn filter-nova" data-filter="nova${g}" style="--nova:${NOVA_GROUPS[g].color}">NOVA ${g}</button>`).join('')}
          </div>
          <label class="sorting">${tr('מיון:', 'Sort:')}
            <select id="sort-select">
              <option value="nova-asc">${tr('הכי פחות מעובד', 'Least processed')}</option>
              <option value="nova-desc">${tr('הכי מעובד', 'Most processed')}</option>
              <option value="name">${tr('א-ב', 'A–Z')}</option>
            </select>
          </label>
        </div>
        <div class="products-grid" id="products-grid">${list.map(renderProductCard).join('')}</div>
      </div>
    </main>
  `;
}

// ——————————————————————————————————————
// כל המוצרים
// ——————————————————————————————————————
export function renderAllProducts() {
  const sorted = [...products].sort((a, b) => a.name.localeCompare(b.name, 'he'));
  return `
    <main class="page" id="page-content">
      ${breadcrumb([[tr('קטגוריות', 'Categories'), '#/categories'], [tr('כל המוצרים', 'All products')]])}
      <section class="page-hero">
        
        <h1>${tr('מוצרים נבחרים', 'Featured products')}</h1>
        <p>${tr('מוצרים מוכרים מהסופר, עם הסבר לכל רכיב וחלופה פשוטה יותר. חפשו, סננו לפי קטגוריה ודרגת עיבוד, ומיינו.', 'Well-known supermarket products, with an explanation of every ingredient and a simpler alternative. Search, filter by category and processing level, and sort.')}</p>
        <p class="page-hero-more">${tr('החיפוש כאן עובר גם על כל המאגר, אלפי מוצרים עם רשימת רכיבים. אפשר גם לסרוק ברקוד.', 'Search here also covers the full database: thousands of products with an ingredient list. You can also scan a barcode.')} <a href="#/scan">${tr('לסריקה', 'Scan')}</a></p>
      </section>
      <div class="container">
        <div class="toolbar toolbar-all">
          <label class="search-inline"><span class="visually-hidden">${tr('חיפוש מוצר', 'Search for a product')}</span>
            <input type="search" id="all-search" placeholder="${tr('חפשו מוצר או מותג', 'Search a product or brand')}" autocomplete="off">
          </label>
          <label class="sorting">${tr('קטגוריה:', 'Category:')}
            <select id="all-cat">
              <option value="">${tr('כל הקטגוריות', 'All categories')}</option>
              ${activeCategories().map(c => `<option value="${c.id}">${c.name}</option>`).join('')}
            </select>
          </label>
          <div class="filters" role="group" aria-label="${tr('סינון לפי NOVA', 'Filter by NOVA')}">
            <button class="filter-btn active" data-nova="all" aria-pressed="true">${tr('הכל', 'All')}</button>
            ${[1, 2, 3, 4].map(g => `<button class="filter-btn filter-nova" data-nova="${g}" aria-pressed="false" style="--nova:${NOVA_GROUPS[g].color}">NOVA ${g}</button>`).join('')}
          </div>
          <label class="sorting">${tr('מיון:', 'Sort:')}
            <select id="all-sort">
              <option value="name">${tr('א-ב', 'A–Z')}</option>
              <option value="nova-asc">${tr('הכי פחות מעובד', 'Least processed')}</option>
              <option value="nova-desc">${tr('הכי מעובד', 'Most processed')}</option>
              <option value="ings">${tr('הכי מעט רכיבים', 'Fewest ingredients')}</option>
            </select>
          </label>
        </div>
        <p class="muted" id="all-count" aria-live="polite"></p>
        <h2 class="visually-hidden">${tr('רשימת המוצרים', 'Product list')}</h2>
        <div class="products-grid" id="all-grid">${sorted.map(renderProductCard).join('')}</div>
        <div class="empty-note" id="all-empty" hidden>${tr('אין התאמה בין המוצרים הנבחרים.', 'No match among the featured products.')}</div>
        <section id="all-more" hidden aria-live="polite"></section>
      </div>
    </main>
  `;
}

// ——————————————————————————————————————
// דף מוצר
// ——————————————————————————————————————
// אחרי שטבלת הערכים נטענת: מחשבים שוב את הציון, עם הסימון האדום
export function rescoreProduct(product, nutrition) {
  const items = product.ingredients.map(i => ({ name: i, ...lookupIngredient(i) }));
  const sc = tavScore({ items, nova: getNova(product), processing: getScore(product), nutrition });
  const g = document.getElementById('tav-score'), ex = document.getElementById('score-explain');
  if (g) g.outerHTML = scoreGaugeHTML(sc);
  // גם השורה התחתונה, כדי שתתאים לציון המעודכן
  const nova = getNova(product), ov = document.querySelector('.page-product .overall');
  if (ov) ov.outerHTML = overallHTML(overallVerdict({ items, nova, score: getScore(product), flags: redFlags(items, nova), nutrition, name: product.name }));
  if (ex) { const open = ex.open; ex.outerHTML = scoreExplainHTML(sc); if (open) document.getElementById('score-explain').open = true; }
}

export function renderProduct(productId) {
  const product = products.find(p => p.id === productId);
  if (!product) return renderNotFound();
  const cat = catOf(product);
  const nova = getNova(product);
  const score = getScore(product);
  const items = product.ingredients.map(i => ({ name: i, ...lookupIngredient(i) }));
  const counts = { safe: 0, caution: 0, danger: 0 };
  items.forEach(i => counts[i.risk]++);

  const pair = comparePairs.find(x => x.a === product.id);
  const pairProduct = pair && products.find(p => p.id === pair.b);
  const flags = redFlags(items, nova);
  const overall = overallVerdict({ items, nova, score, flags, name: product.name });
  // מוצר שכבר טוב לא מקבל "חלופה בריאה יותר"
  const showAlts = wantsAlternative(overall);
  const alts = showAlts ? betterAlternatives(product, 4).filter(p => !pairProduct || p.id !== pairProduct.id) : [];
  const altList = showAlts ? [pairProduct, ...alts].filter(Boolean).slice(0, 3) : [];

  const tav = tavScore({ items, nova, processing: score });
  const better = alts[0];

  return `
    <main class="page page-product" id="page-content">
      ${breadcrumb([[cat.name, `#/category/${product.category}`], [product.name]])}

      <section class="container product-hero">
        ${art(product, 'art-hero')}
        <div class="product-hero-info">
          <span class="card-cat">${catArt(cat, 16)}${cat.name}</span>
          <h1 class="product-title">${escapeHtml(product.name)}</h1>
          <p class="product-brand">${escapeHtml(product.brand)}</p>
          <div class="card-badges">${novaBadge(product, 'lg')}</div>
          <p class="product-summary">${escapeHtml(product.summary)}</p>
          <div class="product-actions">
            ${inApp() && (product.barcodes || []).length ? listButtonHTML(product.barcodes[0]) : `<button class="btn btn-primary btn-sm" id="basket-toggle" data-id="${product.id}" aria-pressed="false">${ico('cart')}${tr('הוספה לסל', 'Add to basket')}</button>`}
            <a class="btn btn-ghost btn-sm" href="#/vs/${product.id}/${altList[0] ? altList[0].id : '-'}">${ico('compare')}${tr('השוואה למוצר אחר', 'Compare with another product')}</a>
            ${saveButtonHTML('p:' + product.id, product.name)}
            <button class="btn btn-ghost btn-sm" id="copy-link">${ico('link')}${tr('העתקת קישור', 'Copy link')}</button>
          </div>
        </div>
        ${scoreGaugeHTML(tav)}
      </section>

      <section class="container">${jumpsHTML(items.length)}</section>

      <section class="container">
        <div class="verdict" id="verdict">
          <div class="verdict-main">
            <p class="eyebrow">${tr('בשורה התחתונה', 'The bottom line')}</p>
            ${overallHTML(overall)}
            ${flags.length ? `<ul class="verdict-flags">${flags.map(f => `<li><span class="flag-mark" aria-hidden="true"></span>${escapeHtml(f)}</li>`).join('')}</ul>` : ''}
            ${avoidHTML(items, nova)}
            ${better ? `<a class="verdict-alt" href="#/product/${better.id}"><span>${tr('חלופה מעובדת פחות:', 'Less processed alternative:')}</span> <strong>${escapeHtml(better.name)}</strong> ${novaBadge(better)}</a>` : ''}
            ${scoreExplainHTML(tav)}
          </div>
          <button class="btn btn-primary btn-sm verdict-share" id="share-card" data-id="${product.id}">${ico('share')}${tr('שיתוף בוואטסאפ', 'Share on WhatsApp')}</button>
        </div>
      </section>

      <section class="container">
        <div class="nova-panel" style="--nova:${nova.color};--nova-bg:${nova.bg}">
          <div class="nova-panel-num" aria-hidden="true">${nova.group}</div>
          <div class="nova-panel-body">
            <p class="eyebrow">${tr('סיווג NOVA', 'NOVA classification')}</p>
            <h2 class="nova-panel-title">NOVA ${nova.group}: ${nova.name}</h2>
            <p class="nova-panel-text">${escapeHtml(novaReason(product))}</p>
            <div class="nova-scale" aria-hidden="true">
              ${[1, 2, 3, 4].map(g => `<span class="nova-scale-step ${g === nova.group ? 'current' : ''}" style="background:${NOVA_GROUPS[g].color};color:${NOVA_GROUPS[g].on}">${g}</span>`).join('')}
            </div>
            <a href="#/nova" class="text-link">${tr('מה זה מדד NOVA ואיך הוא מחושב? ←', 'What is the NOVA scale and how is it calculated? →')}</a>
          </div>
        </div>
      </section>

      <section class="container">
        <div class="section-head start">
          <h2 class="section-title">${tr('ניתוח הרכיבים', 'Ingredient analysis')}</h2>
          <p class="section-subtitle">${tr(`${items.length} רכיבים, לפי הסדר שבתווית (מהכמות הגדולה לקטנה)`, `${items.length} ${items.length === 1 ? 'ingredient' : 'ingredients'}, in label order (largest amount first)`)}</p>
        </div>
        <div class="risk-summary">
          <span class="count-badge risk-safe">${counts.safe} ${tr('בטוחים', 'safe')}</span>
          <span class="count-badge risk-caution">${counts.caution} ${tr('במידה', 'in moderation')}</span>
          <span class="count-badge risk-danger">${counts.danger} ${tr('בעייתיים', 'problematic')}</span>
        </div>
        ${ingListHTML(items)}
        ${EN ? '<p class="muted small translation-note">Ingredient list translated from the Hebrew label by Tavitly. The label on the package is the binding version.</p>' : ''}
        ${WHITE[product.id] ? `<p class="source-note">${tr('תמונת המוצר: תמונת היצרן, כפי שמופיעה באתרי הרשתות. האריזה בחנות עשויה להיראות אחרת.', 'Product photo: the manufacturer image, as shown on the chains’ websites. The package in the store may look different.')}</p>` : PHOTOS[product.id] ? `<p class="source-note">${tr('תמונת המוצר: מתנדבי', 'Product photo: volunteers of')} <a href="https://world.openfoodfacts.org/product/${escapeHtml(PHOTOS[product.id])}" target="_blank" rel="noopener noreferrer">Open Food Facts</a>, ${tr('ברישיון CC BY-SA 3.0. האריזה בחנות עשויה להיראות אחרת.', 'under the CC BY-SA 3.0 license. The package in the store may look different.')}</p>` : FREE[product.id] ? `<p class="source-note">${tr('תמונה להמחשה. צילום:', 'Illustrative photo by')} <bdi>${escapeHtml(FREE[product.id][0])}</bdi>, <a href="https://commons.wikimedia.org/wiki/${escapeHtml(encodeURIComponent(FREE[product.id][2]))}" target="_blank" rel="noopener noreferrer">Wikimedia Commons</a>, ${FREE[product.id][3] ? `<a href="${escapeHtml(FREE[product.id][3])}" target="_blank" rel="noopener noreferrer">${escapeHtml(FREE[product.id][1])}</a>` : escapeHtml(FREE[product.id][1])}${tr('. התמונה הוקטנה ונחתכה.', '. Resized and cropped.')}</p>` : product.generic ? '' : `<p class="source-note">${tr('בדף הזה מוצג איור להמחשה, ולא צילום של האריזה.', 'This page shows an illustration, not a photo of the package.')}</p>`}
        <p class="source-note">${product.source
          ? `${tr('מקור רשימת הרכיבים:', 'Ingredient list source:')} ${product.source.url ? `<a href="${/^https:\/\//.test(product.source.url) ? escapeHtml(product.source.url) : '#'}" target="_blank" rel="noopener noreferrer">${escapeHtml(product.source.label)}</a>` : escapeHtml(product.source.label)}. ${tr('יצרנים מעדכנים מתכונים מדי פעם, ולכן כדאי לבדוק תמיד את התווית שעל האריזה.', "Manufacturers update recipes from time to time, so it's always worth checking the label on the package.")}`
          : product.generic
            ? tr('מוצר כללי: רשימת הרכיבים מתארת את המוצר הבסיסי, בלי מותג מסוים.', 'Generic product: the ingredient list describes the basic product, without a specific brand.')
            : tr('רשימת הרכיבים מבוססת על התווית של היצרן כפי שהופיעה בעבר, ועוד לא אומתה מול מקור פתוח עדכני. מצאתם הבדל? כתבו לנו ונתקן.', "The ingredient list is based on the manufacturer's label as it appeared in the past, and hasn't yet been verified against an up-to-date open source. Found a difference? Write to us and we'll fix it.")}</p>
        ${reportLinkHTML(tr('מצאתם טעות ברכיבים? דווחו לנו', 'Found a mistake in the ingredients? Tell us'), `${tr('טעות במוצר', 'Mistake in product')}: ${product.name}`, tr('מה לא נכון? (אפשר לצרף תמונה של התווית)', 'What is wrong? (you can attach a photo of the label)'))}
      </section>

      <section class="container product-nutri" id="product-nutri" data-id="${product.id}" hidden></section>
      <section class="container"><div id="price-slot"></div></section>

      ${showAlts ? `<section class="container">
        <div class="section-head start">
          <h2 class="section-title">${tr('חלופות פשוטות יותר', 'Simpler alternatives')}</h2>
          <p class="section-subtitle">${altList.length ? tr('מוצרים מאותו סוג, עם פחות עיבוד', 'Products of the same kind, with less processing') : ''}</p>
        </div>
        ${altList.length ? `
          ${pair && pairProduct ? `<p class="pair-note">${escapeHtml(pair.note)}</p>` : ''}
          <div class="products-grid">${altList.map(renderProductCard).join('')}</div>
        ` : `
          <div class="empty-note">${nova.group <= 2
            ? tr('המוצר הזה כבר נמצא בדרגת העיבוד הנמוכה ביותר בקבוצה שלו. בחירה טובה.', 'This product is already at the lowest processing level in its group. Good choice.')
            : tr('אין במאגר שלנו חלופה מעובדת פחות מאותו סוג. אפשר לחפש בסופר מוצר עם רשימת רכיבים קצרה יותר, בלי צבעי מאכל, חומרי טעם ומתחלבים.', "Our database has no less processed alternative of the same kind. At the supermarket, look for a product with a shorter ingredient list, without food coloring, flavorings or emulsifiers.")}</div>
        `}
      </section>` : ''}
      ${showAlts ? `<section class="container" id="more-alts" hidden data-codes="${escapeHtml((product.barcodes || []).join(','))}" data-title="${escapeHtml(altList.length ? tr('עוד חלופות מהמאגר', 'More alternatives from our database') : tr('חלופות מהמאגר', 'Alternatives from our database'))}"></section>` : ''}
    </main>
  `;
}

// ——————————————————————————————————————
// מעובד מול פשוט
// ——————————————————————————————————————
export const comparePairs = [
  { a: 'bamba_nougat', b: 'bamba', note: tr('אותה במבה, בלי קרם הנוגט, המתחלב וחומרי הטעם', 'The same Bamba, without the nougat cream, emulsifier and flavorings') },
  { a: 'bisli_grill', b: 'tapuchips', note: tr('חטיף מלוח משלושה רכיבים בלבד, בלי מחזקי טעם', 'A salty snack with just three ingredients, no flavor enhancers') },
  { a: 'milki', b: 'yogurt_greek', note: tr('מעדן חלבי בלי סוכר, עמילן מעובד וקרגינן', 'A dairy treat without sugar, modified starch or carrageenan') },
  { a: 'daniela', b: 'eshel', note: tr('מוצר חלב מותסס מרכיב אחד בלבד', 'A fermented dairy product with just one ingredient') },
  { a: 'emek', b: 'white_cheese', note: tr('גבינה מחלב ומלח, בלי צבע מאכל וחומר משמר', 'Cheese made from milk and salt, without food coloring or preservatives') },
  { a: 'cola', b: 'water_mineral', note: tr('בלי סוכר, צבע קרמל וקפאין', 'No sugar, caramel color or caffeine') },
  { a: 'cola_zero', b: 'orange_juice', note: tr('מיץ סחוט במקום ממתיקים מלאכותיים', 'Fresh-squeezed juice instead of artificial sweeteners') },
  { a: 'kariot', b: 'quaker', note: tr('דגן מלא אחד במקום קרם נוגט ושמן מוקשה', 'A single whole grain instead of nougat cream and hydrogenated oil') },
  { a: 'hot_dogs', b: 'chicken_breast', note: tr('בשר אמיתי, בלי חלבון סויה, ניטריט וצבעי מאכל', 'Real meat, without soy protein, nitrite or food coloring') },
  { a: 'pastrami', b: 'sardines', note: tr('מילוי לכריך: דג, שמן זית ומלח בלבד', 'A sandwich filling of just fish, olive oil and salt') },
  { a: 'corn_schnitzel', b: 'peas', note: tr('ירק קפוא בלי ציפוי ובלי חלבון חיטה', 'A frozen vegetable with no coating and no wheat protein') },
  { a: 'noodles', b: 'pasta_whole', note: tr('חיטה מלאה בלבד, בלי ארבעה מחזקי טעם ומלטודקסטרין', 'Just whole wheat, without four flavor enhancers and maltodextrin') },
  { a: 'mayo', b: 'tahini', note: tr('ממרח מרכיב אחד: שומשום טחון', 'A one-ingredient spread: ground sesame') },
  { a: 'mekupelet', b: 'banana', note: tr('חטיף מתוק ומשביע, בלי סוכר מוסף', 'A sweet, filling snack with no added sugar') },
  { a: 'cheetos', b: 'rice_cakes', note: tr('חטיף פריך משני רכיבים: אורז מלא ומלח', 'A crunchy snack with two ingredients: brown rice and salt') },
  { a: 'neviot_grape', b: 'water_mineral', note: tr('אותם מים, בלי פרוקטוז וחומרי טעם וריח', 'The same water, without fructose or flavorings') },
  { a: 'salami', b: 'eggs', note: tr('חלבון לכריך, בלי ניטריט, פוספטים ומחזקי טעם', 'Protein for a sandwich, without nitrite, phosphates or flavor enhancers') },
  { a: 'chicken_soup', b: 'lentils', note: tr('מרק עדשים ביתי מרכיב בסיסי אחד, בלי אבקת מרק', 'Homemade lentil soup from one basic ingredient, no soup powder') },
  { a: 'cornflakes', b: 'cornflakes_whole', note: tr('קורנפלקס מתירס מלא, בלי חומרי טעם וריח', 'Cornflakes made from whole corn, without flavorings') },
];

function compareSide(p, kind) {
  const n = getNova(p);
  return `
    <a href="#/product/${p.id}" class="compare-side ${kind}">
      ${art(p, 'art-mini')}
      <div class="compare-side-body">
        <span class="compare-kind">${kind === 'processed' ? tr('המוצר המעובד', 'The processed product') : tr('החלופה הפשוטה', 'The simple alternative')}</span>
        <h3>${escapeHtml(p.name)}</h3>
        <p class="card-brand">${escapeHtml(p.brand)}</p>
        <div class="card-badges">${novaBadge(p)}${scoreChip(p)}</div>
        <p class="compare-ings"><strong>${p.ingredients.length}</strong> ${p.ingredients.length === 1 ? tr('רכיב', 'ingredient') : tr('רכיבים', 'ingredients')}${n.markers.length ? ` · <strong>${n.markers.length}</strong> ${tr('סמני עיבוד תעשייתי', n.markers.length === 1 ? 'industrial processing marker' : 'industrial processing markers')}` : ''}</p>
      </div>
    </a>`;
}

export function renderCompare() {
  const pairs = comparePairs.map(x => ({ ...x, pa: products.find(p => p.id === x.a), pb: products.find(p => p.id === x.b) })).filter(x => x.pa && x.pb);
  return `
    <main class="page" id="page-content">
      ${breadcrumb([[tr('מעובד מול פשוט', 'Processed vs. simple')]])}
      <section class="page-hero">
        
        <h1>${tr('מעובד מול פשוט', 'Processed vs. simple')}</h1>
        <p>${tr(`${pairs.length} השוואות בין מוצר מעובד לחלופה פשוטה שממלאת את אותו צורך. לחצו על מוצר כדי לראות את כל הרכיבים.`, `${pairs.length} ${pairs.length === 1 ? 'comparison' : 'comparisons'} between a processed product and a simple alternative that meets the same need. Tap a product to see all its ingredients.`)}</p>
      </section>
      <div class="container compare-list"><h2 class="visually-hidden">${tr('ההשוואות', 'Comparisons')}</h2>
        ${pairs.map(x => `
          <article class="compare-row animate-item">
            ${compareSide(x.pa, 'processed')}
            <div class="compare-vs" aria-hidden="true">${tr('←', '→')}</div>
            ${compareSide(x.pb, 'simple')}
            <p class="compare-note">${escapeHtml(x.note)}</p>
          </article>`).join('')}
      </div>
    </main>
  `;
}

// ——————————————————————————————————————
// מדד NOVA
// ——————————————————————————————————————
// כמה מוצרים במאגר בכל קבוצת NOVA (מהניתוח היומי)
export function novaCountText(g, sum = cachedSummary()) {
  const n = sum && sum.nova && sum.nova[g];
  if (!n) return '';
  const pct = Math.round(n / (sum.products || 1) * 100);
  return tr(`${pct}% מהמוצרים במאגר (${n.toLocaleString('he-IL')})`, `${pct}% of products in our database (${n.toLocaleString('en-US')})`);
}

export function renderNova() {
  return `
    <main class="page" id="page-content">
      ${breadcrumb([[tr('מדד NOVA', 'The NOVA scale')]])}
      <section class="page-hero">
        <h1>${tr('מה זה מדד NOVA?', 'What is the NOVA scale?')}</h1>
        <p>${tr('סיווג בינלאומי שמחלק את כל המזון לארבע קבוצות לפי מידת העיבוד התעשייתי, ולא לפי קלוריות', 'An international classification that sorts all food into four groups by degree of industrial processing, not by calories')}</p>
      </section>
      <div class="container">
        <p class="nova-total-note">${tr(`הסיווג מחושב אוטומטית לכל ${catalogTotal()} המוצרים עם רשימת רכיבים. סרקו ברקוד או חפשו מוצר כדי לראות את הקבוצה שלו. למטה: דוגמאות מוכרות לכל קבוצה.`, `The group is calculated automatically for all ${catalogTotal()} products with an ingredient list. Scan a barcode or search for a product to see its group. Below: familiar examples for each group.`)} <a href="#/scan">${tr('לסריקה', 'Scan')}</a></p>
        <div class="nova-groups">
          ${[1, 2, 3, 4].map(g => {
            const G = NOVA_GROUPS[g];
            const list = products.filter(p => getNova(p).group === g);
            return `
              <section class="nova-group-card animate-item" style="--nova:${G.color};--nova-bg:${G.bg}">
                <div class="nova-group-head">
                  <span class="nova-group-num">${g}</span>
                  <div><h2>${G.name}</h2><p class="muted" data-nova-count="${g}">${novaCountText(g)}</p></div>
                </div>
                <p>${G.desc}</p>
                <p class="muted"><strong>${tr('דוגמאות:', 'Examples:')}</strong> ${G.examples}</p>
                ${list.length ? `<div class="chips">${list.map(p => `<a href="#/product/${p.id}" class="chip">${escapeHtml(p.name)}</a>`).join('')}</div>` : ''}
              </section>`;
          }).join('')}
        </div>

        <section class="prose-card">
          <h2>${tr('איך אנחנו מחשבים את הסיווג?', 'How do we calculate the classification?')}</h2>
          <p>${tr('כל רכיב במילון הרכיבים שלנו מסומן לפי התפקיד שלו, והסיווג של המוצר נקבע לפי הרכיבים:', "Every ingredient in our glossary is tagged by its role, and a product's classification is determined by its ingredients:")}</p>
          <ul>
            <li><strong>NOVA 4</strong>: ${tr('יש לפחות רכיב אחד שמאפיין עיבוד תעשייתי, כמו צבעי מאכל, חומרי טעם וריח, מחזקי טעם, מתחלבים, מייצבים, ממתיקים, סירופ גלוקוז, מלטודקסטרין, עמילן מעובד או חלבון מבודד.', 'there is at least one ingredient typical of industrial processing, such as food coloring, flavorings, flavor enhancers, emulsifiers, stabilizers, sweeteners, glucose syrup, maltodextrin, modified starch or protein isolate.')}</li>
            <li><strong>NOVA 3</strong>: ${tr('מזון בסיסי שהוסיפו לו מלח, סוכר, שמן או חומר משמר.', 'a basic food with added salt, sugar, oil or a preservative.')}</li>
            <li><strong>NOVA 2</strong>: ${tr('רכיב בישול בלבד, כמו שמן או סוכר.', 'a culinary ingredient only, such as oil or sugar.')}</li>
            <li><strong>NOVA 1</strong>: ${tr('כל הרכיבים טבעיים או עברו עיבוד מינימלי, כמו ייבוש, הקפאה, פסטור או התססה. ויטמינים ומינרלים שהוספו להעשרה לא משנים את הדרגה.', "all ingredients are natural or minimally processed, for example dried, frozen, pasteurized or fermented. Vitamins and minerals added for fortification don't change the group.")}</li>
          </ul>
          <h3>${tr('ציון העיבוד (1 עד 10)', 'The processing score (1 to 10)')}</h3>
          <p>${tr('כדי להבדיל בין מוצרים באותה קבוצה, לכל מוצר יש גם ציון עיבוד: NOVA 1 מקבל 1, ו-NOVA 2 מקבל 2. NOVA 3 מקבל 3 עד 5, לפי תוספת סוכר וחומר משמר. NOVA 4 מקבל 6 עד 10, לפי מספר הסמנים התעשייתיים ולפי נוכחות רכיב בדרגת סיכון "בעייתי".', 'To tell apart products in the same group, every product also gets a processing score: NOVA 1 gets 1, and NOVA 2 gets 2. NOVA 3 gets 3 to 5, depending on added sugar and preservatives. NOVA 4 gets 6 to 10, depending on the number of industrial markers and on whether there is an ingredient rated "Problematic".')}</p>
          <p class="muted">${tr('מקור ההגדרות: מערכת NOVA שפותחה באוניברסיטת סאו פאולו (Monteiro ועמיתיו). הסיווג באתר מחושב מרשימת הרכיבים, ולכן הוא הערכה ולא סיווג רשמי.', "Source of the definitions: the NOVA system developed at the University of São Paulo (Monteiro and colleagues). The classification on this site is calculated from the ingredient list, so it's an estimate, not an official classification.")}</p>
        </section>
      </div>
    </main>
  `;
}

// ——————————————————————————————————————
// מילון רכיבים
// ——————————————————————————————————————
let termsReady = false;
export function terms() {
  if (!termsReady) { attachProducts(products); termsReady = true; }
  return allTerms().sort((a, b) => a.name.localeCompare(b.name, 'he'));
}
const eLabel = t => t.e.length ? (t.e.length > 3 ? `${t.e[0]}–${t.e[t.e.length - 1]}` : t.e.join(', ')) : '';
const countLabel = n => tr(`מופיע ב-${n} ${n === 1 ? 'מוצר' : 'מוצרים'}`, `Found in ${n} ${n === 1 ? 'product' : 'products'}`);

function termCard(t, tag = 'h3') {
  return `
    <a class="ing-card animate-item" href="${ingLink(t.id)}" data-role="${t.nova}" data-search="${escapeHtml(termSearchText(t))}">
      <div class="ing-card-head">
        <${tag}>${escapeHtml(t.name)}${t.e.length ? ` <span class="ing-e" dir="ltr">${escapeHtml(eLabel(t))}</span>` : ''}</${tag}>
        <span class="ing-risk ${RISK[t.risk].cls}">${RISK[t.risk].label}</span>
      </div>
      <p class="ing-type">${escapeHtml(loc(t.type))} · ${ROLE[t.nova]}</p>
      <p class="ing-reason">${escapeHtml(t.reason)}</p>
      <p class="muted small">${countLabel(t.products.size)}</p>
    </a>`;
}

export function renderIngredients() {
  const list = terms();
  const roles = ['marker', 'additive', 'culinary', 'processed', 'whole'];
  return `
    <main class="page" id="page-content">
      ${breadcrumb([[tr('מילון רכיבים', 'Ingredient glossary')]])}
      <section class="page-hero">
        <h1>${tr('מילון רכיבים', 'Ingredient glossary')}</h1>
        <p>${tr(`${list.length} רכיבים מכל המוצרים באתר, כל אחד פעם אחת ועם הסבר פשוט`, `${list.length} ingredients from all the products on the site, each listed once with a simple explanation`)}</p>
      </section>
      <div class="container">
        <div class="toolbar">
          <label class="search-inline"><span class="visually-hidden">${tr('חיפוש רכיב', 'Search for an ingredient')}</span>
            <input type="search" id="ing-search" placeholder="${tr('חפשו רכיב, למשל: לציטין, E471, סוכר', 'Search an ingredient, e.g. lecithin, E471, sugar')}" autocomplete="off">
          </label>
          <div class="filters" role="group" aria-label="${tr('סינון לפי תפקיד', 'Filter by role')}">
            <button class="filter-btn active" data-role="all">${tr('הכל', 'All')}</button>
            ${roles.map(r => `<button class="filter-btn" data-role="${r}">${ROLE[r]}</button>`).join('')}
          </div>
        </div>
        <p class="muted" id="ing-count">${list.length} ${tr('רכיבים', list.length === 1 ? 'ingredient' : 'ingredients')}</p>
        <h2 class="visually-hidden">${tr('רשימת הרכיבים', 'Ingredient list')}</h2>
        <div class="ing-grid" id="ing-grid">${list.map(t => termCard(t)).join('')}</div>
      </div>
    </main>
  `;
}

export function renderIngredient(key) {
  terms();
  const found = findTerms(key).filter(t => t && t.products.size);
  if (!found.length) return renderNotFound();
  if (found.length > 1) {
    return `
    <main class="page" id="page-content">
      ${breadcrumb([[tr('מילון רכיבים', 'Ingredient glossary'), '#/ingredients'], [loc(key)]])}
      <section class="page-hero">
        <h1>${escapeHtml(loc(key))}</h1>
        <p>${tr(`על התווית כתובים כאן ${found.length} חומרים. לחצו על כל אחד כדי לקרוא עליו.`, `On the label, this name covers ${found.length} different substances. Tap each one to read about it.`)}</p>
      </section>
      <div class="container"><div class="ing-grid">${found.map(t => termCard(t, 'h2')).join('')}</div></div>
    </main>`;
  }
  const t = found[0];
  const list = [...t.products];
  const forms = t.keys.filter(k => k !== t.name).slice(0, 12);
  return `
    <main class="page" id="page-content">
      ${breadcrumb([[tr('מילון רכיבים', 'Ingredient glossary'), '#/ingredients'], [t.name]])}
      <section class="container">
        <div class="prose-card ingredient-detail">
          <div class="ing-card-head">
            <h1>${escapeHtml(t.name)}${t.e.length ? ` <span class="ing-e" dir="ltr">${escapeHtml(t.e.join(', '))}</span>` : ''}</h1>
            <span class="ing-risk ${RISK[t.risk].cls}">${RISK[t.risk].label}</span>
          </div>
          <p class="ing-type">${escapeHtml(loc(t.type))} · ${ROLE[t.nova]}${t.nova === 'marker' ? ` <span class="nova-marker">${tr('מאפיין מזון אולטרה-מעובד', 'Typical of ultra-processed food')}</span>` : ''}</p>
          <p class="lead">${escapeHtml(t.reason)}</p>
          ${forms.length ? `<p class="muted small">${tr('על התוויות הוא מופיע גם כ:', 'On labels it also appears as:')} ${forms.map(k => escapeHtml(loc(k))).join(' · ')}</p>` : ''}
          <p class="muted small">${tr('רמת הסיכון מתייחסת לרכיב בכמויות הרגילות במזון, לפי עמדת רשויות המזון והמחקר הקיים. זה מידע כללי ולא ייעוץ רפואי.', 'The risk level refers to the ingredient in the amounts normally found in food, based on the position of food authorities and existing research. This is general information, not medical advice.')}</p>
        </div>
      </section>
      <section class="container">
        <div class="section-head start"><h2 class="section-title">${countLabel(list.length)}</h2></div>
        <div class="products-grid">${list.map(renderProductCard).join('')}</div>
      </section>
    </main>
  `;
}

// ——————————————————————————————————————
// אודות
// ——————————————————————————————————————
export function renderAbout() {
  return `
    <main class="page" id="page-content">
      ${breadcrumb([[tr('אודות', 'About')]])}
      <section class="page-hero">
        <h1>${tr('אודות Tavitly', 'About Tavitly')}</h1>
        <p>${tr('לדעת מה אנחנו מכניסים לפה, ומה אנחנו נותנים לילדים שלנו', "Knowing what we put in our mouths, and what we give our kids")}</p>
      </section>
      <div class="container about-grid">
        <section class="prose-card about-lead">
          <h2>${tr('למה אנחנו כאן', "Why we're here")}</h2>
          <p>${tr('רשימת הרכיבים על האריזה אמורה לספר לנו מה יש באוכל. בפועל היא כתובה באותיות קטנות, מלאה במספרי E ובשמות כימיים, ורובנו מוותרים עליה ומכניסים את המוצר לעגלה.', "The ingredient list on the package is supposed to tell us what's in our food. In practice it's printed in tiny letters, full of E numbers and chemical names, and most of us give up on it and just put the product in the cart.")}</p>
          <p>${tr('הקמנו את Tavitly בגלל הפער הזה. ריכזנו במקום אחד את רוב סוגי החומרים שנמצאים במזון, והסברנו כל אחד מהם בשפה פשוטה, כדי שכל אחד יוכל לדעת מה הוא מכניס לפה שלו ולפה של הילדים שלו.', 'We started Tavitly because of that gap. We gathered most of the kinds of substances found in food in one place and explained each one in plain language, so anyone can know what they are putting in their own mouth and in their kids\' mouths.')}</p>
          <p>${tr('אנחנו לא אומרים לכם מה לאכול. אנחנו רוצים שתבחרו כשאתם יודעים.', "We don't tell you what to eat. We want you to choose knowing what's in it.")}</p>
        </section>
        <section class="prose-card">
          <h2>${tr('מה תמצאו כאן', "What you'll find here")}</h2>
          <ul>
            <li><strong>${catalogTotal()} ${tr('מוצרים', 'products')}</strong> ${tr(`מהסופר, ולכל אחד רשימת הרכיבים, הסבר לכל רכיב וחלופות פשוטות יותר מאותו סוג.`, `from the supermarket, each with its ingredient list, an explanation of every ingredient and simpler alternatives of the same kind.`)}</li>
            <li><strong>${tr('סריקת ברקוד:', 'Barcode scanning:')}</strong> ${tr('סורקים את האריזה בטלפון ומגיעים ישר לדף המוצר.', 'scan the package with your phone and go straight to the product page.')}</li>
            <li><strong>${tr('מילון רכיבים:', 'Ingredient glossary:')}</strong> ${tr('מה כל חומר עושה במוצר, ומה ידוע עליו.', 'what each substance does in the product, and what is known about it.')}</li>
            <li><strong>${tr('חלופות:', 'Alternatives:')}</strong> ${tr('לכל מוצר מעובד מוצע מוצר פשוט יותר מאותו סוג.', 'every processed product comes with a simpler product of the same kind.')}</li>
            <li><strong>${tr('כלים:', 'Tools:')}</strong> ${tr('בודק תווית לכל מוצר שלא נמצא אצלנו, השוואה בין מוצרים ומחשבונים.', "a label checker for any product we don't have, product comparisons and calculators.")}</li>
          </ul>
        </section>
        <section class="prose-card">
          <h2>${tr('שני מדדים לכל מוצר', 'Two measures for every product')}</h2>
          <p>${tr('<strong>מדד NOVA (1 עד 4)</strong> הוא סיווג בינלאומי לפי מידת העיבוד התעשייתי. <a href="#/nova">הסבר מלא</a>.', '<strong>The NOVA scale (1 to 4)</strong> is an international classification by degree of industrial processing. <a href="#/nova">Full explanation</a>.')}</p>
          <p>${tr('<strong>ציון העיבוד (1 עד 10)</strong> מפרט יותר, ומבדיל בין מוצרים באותה קבוצה לפי מספר הסמנים התעשייתיים ולפי רכיבים בעייתיים.', '<strong>The processing score (1 to 10)</strong> is more detailed, and tells apart products in the same group by the number of industrial markers and by problematic ingredients.')}</p>
          <p>${tr('שני המדדים מחושבים מרשימת הרכיבים בלבד. הם הערכה שלנו, ולא סיווג רשמי של גוף כלשהו.', 'Both measures are calculated from the ingredient list only. They are our own estimate, not an official classification by any body.')}</p>
        </section>
        <section class="prose-card">
          <h2>${tr('מאיפה המידע', 'Where the information comes from')}</h2>
          <p>${tr('רשימות הרכיבים של המוצרים הממותגים מבוססות על התוויות שהיצרנים מדפיסים על האריזה. כשיש לנו מקור פתוח לבדיקה (המאגר Open Food Facts או אתר היצרן), הקישור מופיע בדף המוצר.', "The ingredient lists of branded products are based on the labels manufacturers print on the package. When we have an open source to check against (the Open Food Facts database or the manufacturer's website), the link appears on the product page.")}</p>
          <p>${tr('חלק מהמוצרים והברקודים מגיעים מהמאגר הפתוח <a href="https://world.openfoodfacts.org" target="_blank" rel="noopener noreferrer">Open Food Facts</a> (רישיון ODbL), שנכתב על ידי מתנדבים. ברקודים נוספים הותאמו מקובצי המחירים שרשתות השיווק מפרסמות לפי חוק שקיפות המחירים.', 'Some of the products and barcodes come from the open database <a href="https://world.openfoodfacts.org" target="_blank" rel="noopener noreferrer">Open Food Facts</a> (ODbL license), which is written by volunteers. Additional barcodes were matched from the price files that supermarket chains publish under the price transparency law.')}</p>
          <p>${tr('ההסברים על הרכיבים מבוססים על עמדות רשויות המזון (כמו רשות הבטיחות במזון האירופית וארגון הבריאות העולמי) ועל המחקר הקיים.', 'The ingredient explanations are based on the positions of food authorities (such as the European Food Safety Authority and the World Health Organization) and on existing research.')}</p>
        </section>
        <section class="prose-card">
          <h2>${tr('שקיפות', 'Transparency')}</h2>
          <p>${tr('ההסברים והסיווגים באתר נכתבו בעזרת כלי בינה מלאכותית, על בסיס המקורות שלמעלה. עשינו מאמץ לדייק, אבל ייתכנו טעויות.', 'The explanations and classifications on this site were written with the help of AI tools, based on the sources above. We have made an effort to be accurate, but there may be mistakes.')}</p>
          <p>${tr('יצרנים מעדכנים מתכונים מדי פעם, ולכן <strong>התווית שעל האריזה היא שקובעת</strong>. מצאתם טעות או מוצר שהשתנה? <a data-mail href="#/team">כתבו לנו</a> ונתקן.', 'Manufacturers update recipes from time to time, so <strong>the label on the package is the binding version</strong>. Found a mistake or a product that has changed? <a data-mail href="#/team">Write to us</a> and we\'ll fix it.')}</p>
          <p>${tr('אין באתר פרסומות.', 'There are no ads on this site.')}</p>
        </section>
        <section class="prose-card">
          <h2>${tr('הצוות', 'The team')}</h2>
          <p>${tr('יאיר אברישמן, ליאם כהן, אוהד קראוזמן ונעה אברהמי.', 'Yair Abrishman, Liam Cohen, Ohad Krauzman and Noa Avrahami.')} <a href="#/team">${tr('לדף הצוות', 'Meet the team')}</a></p>
          <p class="muted small">${tr('האיורים באתר: Microsoft Fluent Emoji, ברישיון MIT.', 'Illustrations on this site: Microsoft Fluent Emoji, under the MIT license.')}</p>
        </section>
        <section class="prose-card">
          <h2>${tr('פרטיות', 'Privacy')}</h2>
          <p>${tr('בלי חשבון, האתר לא אוסף מידע אישי, ואין בו עוגיות או מעקב אחרי מבקרים. הסל וערכת הנושא נשמרים במכשיר שלכם. מי שבוחר לפתוח חשבון מוסר מייל וטלפון, ואפשר למחוק את החשבון בכל רגע. <a href="#/legal">פרטים במדיניות הפרטיות</a>.', 'Without an account, the site collects no personal information and has no cookies or visitor tracking. Your basket and theme are saved on your device. If you choose to open an account you provide an email and phone, and you can delete the account at any time. <a href="#/legal">Details in the privacy policy</a>.')}</p>
          <p>${tr('המידע באתר הוא <strong>מידע כללי בלבד</strong>, ואינו ייעוץ רפואי או תזונתי. לכל שאלה בריאותית יש לפנות לרופא או לדיאטנית.', 'The information on this site is <strong>general information only</strong>, and is not medical or nutritional advice. For any health question, please consult a doctor or dietitian.')}</p>
        </section>
      </div>
    </main>
  `;
}

// ——————————————————————————————————————
// חיפוש
// ——————————————————————————————————————
export function renderSearchResults(query) {
  const q = (query || '').trim().toLowerCase();
  if (!q) return '';
  if (/^\d{8,14}$/.test(q)) return `<a href="#/barcode/${q}" class="search-result-item" role="option"><span class="search-ing-icon" aria-hidden="true">${ico('scan')}</span><span class="search-result-info"><span class="search-result-name">${tr(`חיפוש לפי ברקוד ${q}`, `Search by barcode ${q}`)}</span><span class="search-result-brand">${tr('לחצו כדי לבדוק את המוצר', 'Tap to check the product')}</span></span></a>`;
  const f = flat(q) || q;
  // מילה שלמה לפני חלק ממילה: "חלב" מביא חלב לפני חלבה
  const place = p => {
    const n = flat(p.name), i = n.indexOf(f);
    if (i < 0) return flat(p.brand).includes(f) ? 4 : 9;
    const full = [...n.matchAll(/[^\s,.()\-/]+/g)].some(m => n.startsWith(f, m.index) && !/[\u05d0-\u05eaa-z\d]/.test(n[m.index + f.length] || ''));
    return full ? (i === 0 ? 0 : 1) : i === 0 ? 2 : 3;
  };
  const prods = products.map(p => [place(p), p]).filter(x => x[0] < 9).sort((x, y) => x[0] - y[0]).slice(0, 6).map(x => x[1]);
  // מוצרים שרק מכילים את המילה ברכיבים ("חלב" → במבה): רק כשאין מוצר בשם הזה, ובכותרת משלהם
  const inside = prods.length ? [] : products.filter(p => p.ingredients.some(i => flat(i).includes(f))).slice(0, 4);
  const qe = q.replace(/^e[\s-]+(?=\d)/, 'e');
  const ings = terms().filter(t => termSearchText(t).includes(qe)).slice(0, 4);

  if (!prods.length && !ings.length && !inside.length) return `<div class="search-empty">${tr(`לא נמצאו תוצאות עבור "${escapeHtml(query)}"`, `No results for "${escapeHtml(query)}"`)}</div>`;
  const row = p => `
      <a href="#/product/${p.id}" class="search-result-item" role="option">
        ${art(p, 'art-xs')}
        <span class="search-result-info"><span class="search-result-name">${escapeHtml(p.name)}</span><span class="search-result-brand">${escapeHtml(p.brand)}</span></span>
        ${novaBadge(p)}
      </a>`;
  return `
    ${prods.map(row).join('')}
    ${ings.length ? `<div class="search-group">${tr('רכיבים', 'Ingredients')}</div>${ings.map(t => `
      <a href="${ingLink(t.id)}" class="search-result-item" role="option">
        <span class="search-ing-icon" aria-hidden="true">${ico('book')}</span>
        <span class="search-result-info"><span class="search-result-name">${escapeHtml(t.name)}</span><span class="search-result-brand">${escapeHtml([eLabel(t), loc(t.type)].filter(Boolean).join(' · '))}</span></span>
      </a>`).join('')}` : ''}
    ${inside.length ? `<div data-inside><div class="search-group">${tr('מוצרים שמכילים את זה', 'Products that contain it')}</div>${inside.map(row).join('')}</div>` : ''}
  `;
}

// ——————————————————————————————————————
// עזרים
// ——————————————————————————————————————
export function breadcrumb(parts) {
  return `
    <nav class="breadcrumbs container" aria-label="${tr('מיקום באתר', 'Breadcrumb')}">
      <a href="#/">${tr('דף הבית', 'Home')}</a>
      ${parts.map(([label, href]) => `<span aria-hidden="true">›</span>${href ? `<a href="${href}">${escapeHtml(label)}</a>` : `<span aria-current="page">${escapeHtml(label)}</span>`}`).join('')}
    </nav>`;
}

// ——— תנאי שימוש, פרטיות והצהרת נגישות ———
export function renderLegal() {
  return `
    <main class="page" id="page-content">
      ${breadcrumb([[tr('תנאי שימוש, פרטיות ונגישות', 'Terms of use, privacy and accessibility')]])}
      <section class="page-hero">
        <h1>${tr('תנאי שימוש, פרטיות ונגישות', 'Terms of use, privacy and accessibility')}</h1>
        <p>${tr('עודכן לאחרונה: דצמבר 2026', 'Last updated: December 2026')}</p>
      </section>
      <div class="container narrow legal">
        ${EN ? '<p class="muted small">This English version is a translation; if there is any difference, the Hebrew version prevails.</p>' : ''}
        <section class="prose-card" id="terms">
          <h2>${tr('תנאי שימוש', 'Terms of use')}</h2>
          <p>${tr('<strong>מידע כללי בלבד.</strong> המידע באתר נועד להסביר רשימות רכיבים של מוצרי מזון. הוא אינו ייעוץ רפואי, תזונתי או מקצועי, ואינו תחליף להתייעצות עם רופא או דיאטנית.', '<strong>General information only.</strong> The information on this site is intended to explain the ingredient lists of food products. It is not medical, nutritional or professional advice, and it is not a substitute for consulting a doctor or dietitian.')}</p>
          <p>${tr('<strong>המידע מוצג כמו שהוא.</strong> רשימות הרכיבים מבוססות על תוויות היצרנים במועד הבדיקה, וההסברים והסיווגים נכתבו בעזרת כלי בינה מלאכותית. ייתכנו טעויות או מידע שאינו עדכני, ויצרנים משנים מתכונים מדי פעם. <strong>התווית שעל האריזה היא הקובעת.</strong> השימוש במידע באתר הוא על אחריות המשתמש.', "<strong>The information is provided as is.</strong> The ingredient lists are based on the manufacturers' labels at the time they were checked, and the explanations and classifications were written with the help of AI tools. There may be errors or information that is not up to date, and manufacturers change recipes from time to time. <strong>The label on the package is the binding version.</strong> Use of the information on this site is at the user's own responsibility.")}</p>
          <p>${tr('<strong>הסיווגים הם הערכה.</strong> סיווג NOVA וציון העיבוד מחושבים באתר מרשימת הרכיבים בלבד, לפי שיטה שמוסברת ב<a href="#/nova">דף מדד NOVA</a>. הם מתארים את מידת העיבוד התעשייתי, ואינם קביעה על בטיחות, איכות או חוקיות של מוצר כלשהו. כל המוצרים באתר הם מוצרים שנמכרים כחוק, וכל הרכיבים בהם מותרים לשימוש.', '<strong>The classifications are estimates.</strong> The NOVA classification and the processing score are calculated on this site from the ingredient list only, using a method explained on the <a href="#/nova">NOVA scale page</a>. They describe the degree of industrial processing, and are not a determination about the safety, quality or legality of any product. All products on this site are lawfully sold products, and all of their ingredients are permitted for use.')}</p>
          <p>${tr('<strong>סימני מסחר.</strong> שמות המוצרים, המותגים והיצרנים באתר שייכים לבעליהם, ומופיעים רק כדי לזהות את המוצר. Tavitly אינו קשור ליצרנים, ואינו מקבל מהם מימון או חסות. אם נספק ליצרן שירות בתשלום (<a href="#/business">לעסקים</a>), זה לא ישפיע על הציון, על הסיווג או על סדר המוצרים. תמונות המוצרים מציגות את האריזה כפי שהיא נמכרת בחנויות, רק כדי לעזור לזהות את המוצר. הזכויות בעיצוב האריזה ובתמונות שייכות לבעליהן. האיורים הכלליים באתר נוצרו לאתר.', '<strong>Trademarks.</strong> The product, brand and manufacturer names on this site belong to their owners, and appear only to identify the product. Tavitly is not affiliated with the manufacturers and receives no funding or sponsorship from them. If we provide a manufacturer with a paid service (<a href="#/business">for businesses</a>), it will not affect the score, the classification or the order of products. Product photos show the package as it is sold in stores, only to help identify the product. The rights in the package design and in the photos belong to their owners. The generic illustrations on this site were created for the site.')}</p>
          <p>${tr('<strong>מקורות.</strong> המקור של רשימת הרכיבים מצוין בדף המוצר. חלק מהמידע והברקודים מגיע מהמאגר הפתוח <a href="https://world.openfoodfacts.org" target="_blank" rel="noopener noreferrer">Open Food Facts</a> (רישיון ODbL), וחלק מהברקודים מקובצי המחירים שרשתות השיווק מפרסמות לפי חוק קידום התחרות בענף המזון. <strong>המאגר המורחב</strong> (מוצרים שמזוהים בסריקה ואין להם דף מוצר משלהם) מבוסס על קובצי המחירים האלה, על דפי המוצר הציבוריים של שופרסל אונליין, ויקטורי אונליין, טיב טעם אונליין, חצי חינם אונליין ורמי לוי אונליין (עם קישור למקור בכל מוצר), על תוויות שמשתמשים שיתפו ונבדקו, ועל Open Food Facts. כל רשימה מנותחת לפי מילון הרכיבים שלנו וחוקי NOVA, ונבדקת מחדש באיסוף היומי. <strong>מחירים.</strong> המחירים בדפי המוצר הם המחירים הרגילים מקובצי המחירים שהרשתות מפרסמות לפי חוק, במדגם של סניפים, ומוצגים רק כשהשם בקובץ תואם למוצר. הם לא כוללים מבצעים או הנחות מועדון, אינם הצעה למכירה, והמחיר הקובע הוא המחיר בקופה.', '<strong>Sources.</strong> The source of each ingredient list is cited on the product page. Some of the information and barcodes come from the open database <a href="https://world.openfoodfacts.org" target="_blank" rel="noopener noreferrer">Open Food Facts</a> (ODbL license), and some of the barcodes come from the price files that supermarket chains publish under the Israeli Promotion of Competition in the Food Sector Law. <strong>The extended database</strong> (products identified by scanning that have no product page of their own) is based on these price files, on the public product pages of Shufersal Online, Victory Online, Tiv Taam Online, Hazi Hinam Online and Rami Levy Online (with a link to the source for every product), on labels shared by users and reviewed, and on Open Food Facts. Every list is analyzed with our ingredient dictionary and the NOVA rules, and rechecked in the daily collection. <strong>Prices.</strong> Prices on product pages are the regular prices from the price files the chains publish by law, in a sample of stores, shown only when the name in the file matches the product. They exclude promotions and club discounts, are not an offer to sell, and the price at the checkout is the one that counts.')}</p>
          <p>${tr('<strong>תיקונים והסרה.</strong> מצאתם טעות? יצרן שמבקש לתקן מידע על מוצר שלו? בעלי זכויות בתמונה שמבקשים להסיר אותה? <a data-mail href="#/legal">כתבו לנו</a>, ונבדוק ונתקן או נסיר את המידע או התמונה בהקדם.', '<strong>Corrections and removal.</strong> Found a mistake? A manufacturer asking to correct information about one of its products? A rights holder asking to remove a photo? <a data-mail href="#/legal">Write to us</a>, and we will look into it and correct or remove the information or photo as soon as possible.')}</p>
        </section>
        <section class="prose-card" id="privacy">
          <h2>${tr('פרטיות', 'Privacy')}</h2>
          <ul>
            <li>${tr('בלי חשבון, האתר לא אוסף מידע אישי. אין בו עוגיות, פרסומות או מעקב אחרי מבקרים. כדי לדעת כמה אנשים מבקרים ובאילו דפים, אנחנו משתמשים ב-Cloudflare Web Analytics: סטטיסטיקה כללית ואנונימית, בלי עוגיות, בלי טביעת אצבע של הדפדפן ובלי זיהוי של מבקר מסוים (לפי <a href="https://www.cloudflare.com/privacypolicy/" target="_blank" rel="noopener noreferrer">מדיניות הפרטיות של Cloudflare</a>).', 'Without an account, the site does not collect personal information. It has no cookies, ads, or visitor tracking. To know how many people visit and which pages, we use Cloudflare Web Analytics: general, anonymous statistics with no cookies, no browser fingerprinting and no identification of individual visitors (under <a href="https://www.cloudflare.com/privacypolicy/" target="_blank" rel="noopener noreferrer">Cloudflare’s privacy policy</a>).')}</li>
            <li>${tr('<strong>חשבון משתמש (לא חובה):</strong> מי שנרשם מוסר מייל, מספר טלפון נייד וסיסמה. המטרה: כניסה לחשבון, מניעת חשבונות כפולים, ושמירת המוצרים השמורים, הסל, ההעדפות וההיסטוריה כדי שיעברו בין המכשירים שלכם. הנתונים נשמרים אצל ספק התשתית Supabase (לפי <a href="https://supabase.com/privacy" target="_blank" rel="noopener noreferrer">מדיניות הפרטיות שלו</a>), והסיסמה נשמרת מוצפנת כך שגם אנחנו לא יכולים לראות אותה. אנחנו לא מוכרים ולא מעבירים את המידע לאף גורם, לא שולחים פרסומות בלי הסכמה, ולא משתמשים בטלפון אלא כדי למנוע הרשמות כפולות. אין חובה חוקית למסור את המידע, אבל בלעדיו אי אפשר לפתוח חשבון. אפשר לעיין במידע בדף „החשבון שלי”, ולמחוק את החשבון וכל המידע שבו בכל רגע מאותו דף. לבקשות תיקון או שאלות: דרך דף יצירת הקשר.', '<strong>User account (optional):</strong> to sign up you provide an email, a mobile phone number and a password. Purpose: logging in, preventing duplicate accounts, and keeping your saved products, basket, preferences and history in sync across your devices. The data is stored with our infrastructure provider Supabase (under <a href="https://supabase.com/privacy" target="_blank" rel="noopener noreferrer">its privacy policy</a>), and the password is stored encrypted so that even we cannot see it. We do not sell or share the information with anyone, do not send ads without consent, and use the phone number only to prevent duplicate sign-ups. You are not legally required to provide this information, but an account cannot be opened without it. You can view the information on the “My account” page, and delete the account and all its data at any time from that page. For corrections or questions: use the contact page.')}</li>
            <li>${tr('<strong>המעקב שלי והמייל על שינויים (לא חובה):</strong> המעקב פתוח למשתמשים רשומים. המוצרים ששומרים בכפתור „שמירה” נשמרים בחשבון ובמכשיר, והמחירים שראיתם בביקור הקודם נשמרים במכשיר. אפשר לבקש מייל כשהמחיר או רשימת הרכיבים של מוצר שמור, או של מוצר שבסל, משתנים. המייל נשלח רק למי שביקש, לכל היותר פעם ב-3 ימים, ובלי פרסומות. כדי לזהות שינוי נשמרים אצלנו המחיר האחרון וסימן של רשימת הרכיבים. בכל מייל יש קישור להפסקה בלחיצה אחת, ואפשר גם לכבות אותו בדף החשבון. כדי לשלוח אותו, הכתובת ותוכן המייל עוברים לספק המיילים (Resend, ואם הוא לא זמין, ספק גיבוי).', '<strong>My watchlist and change emails (optional):</strong> the watchlist is for registered users. Products you save with the “Save” button are stored in your account and on your device, and the prices you saw on your previous visit are stored on your device. You can ask for an email when the price or ingredient list of a saved or basket product changes. It is sent only to those who asked, at most once every 3 days, and without ads. To detect changes we store the last price and a fingerprint of the ingredient list. Every email has a one-click unsubscribe link, and you can also turn it off on the account page. To send it, the address and the email content pass through our email provider (Resend, or a backup provider if it is unavailable).')}</li>
            <li>${tr('כשמחוברים לחשבון, נשמר בדפדפן מפתח כניסה זמני (לא הסיסמה). „יציאה מהחשבון” מוחקת אותו.', 'While you are logged in, a temporary login key (not your password) is stored in your browser. “Log out” deletes it.')}</li>
            <li>${tr('מיילים מהאתר, כמו איפוס סיסמה, נשלחים דרך ספק שליחת מיילים, שמקבל רק את כתובת המייל ואת תוכן ההודעה. חדשות מ-Tavitly, כולל תוכן פרסומי, נשלחות במייל רק למי שסימן שהוא רוצה בהן. הסימון לא חובה, ואפשר לבטל אותו בכל רגע בדף החשבון.', 'Emails from the site, such as a password reset, are sent through an email delivery provider, which receives only your email address and the message. Tavitly news, including promotional content, is emailed only to people who ticked that they want it. It is optional, and you can cancel at any time on the account page.')}</li>
            <li>${tr('ערכת הנושא והגדרות דומות נשמרות רק בדפדפן שלכם (localStorage). גם הסל, ההעדפות וההיסטוריה נשמרים רק בדפדפן, אלא אם נכנסתם לחשבון: אז הם נשמרים גם בו. אפשר למחוק אותם בכל רגע דרך הגדרות הדפדפן.', 'Your theme and similar settings are saved only in your browser (localStorage). Your basket, preferences and history are also saved only in the browser, unless you log in to an account: then they are saved there too. You can delete them at any time through your browser settings.')}</li>
            <li>${tr('המחשבונים ובודק התווית מחשבים במכשיר שלכם בלבד.', 'The calculators and the label checker run only on your device.')}</li>
            <li>${tr('תמונת המצלמה בסורק הברקוד מעובדת במכשיר בלבד, ולא נשמרת ולא נשלחת.', 'The camera image in the barcode scanner is processed only on your device, and is neither saved nor sent.')}</li>
            <li>${tr('באפליקציה לאייפון אין חשבון. ההיסטוריה, הרשימה וההעדפות נשמרות במכשיר (ובגיבוי שלו, אם הפעלתם גיבוי), והתמונות לא נשלחות. האפליקציה מורידה נתונים ותמונות מהאתר שלנו והודעות החזרה מאתר משרד הבריאות, ובודקת מוצר שלא אצלנו לפי הברקוד ב-Open Food Facts. התראת ריקול נקבעת במכשיר: איש לא מקבל מאיתנו את רשימת המוצרים שלכם. ברקוד של מוצר שחסר לנו נשלח אלינו בלי שום פרט עליכם, ורשימת רכיבים שהקלדתם נשלחת רק אם לחצתם על שיתוף.', 'The iPhone app has no account. Your history, list and preferences stay on the device (and in its backup, if you enabled one), and photos are not sent. The app downloads data and photos from our site and recall notices from the Israeli Ministry of Health site, and looks up products we don’t have by barcode on Open Food Facts. Recall alerts are decided on the device: we never receive your list of products. The barcode of a product we are missing is sent to us with nothing about you, and an ingredient list you typed is sent only if you tap Share.')}</li>
            <li>${tr('כשמצלמים רשימת רכיבים של מוצר שלא נמצא, הטקסט נקרא מהתמונה במכשיר עצמו (בעזרת Tesseract, שמאוחסן באתר). התמונה לא נשלחת לשום מקום. הטקסט ושם המוצר נשמרים רק בדפדפן שלכם (localStorage), ואפשר למחוק אותם בכל רגע מדף המוצר.', "When you photograph the ingredient list of a product that wasn't found, the text is read from the image on the device itself (using Tesseract, which is hosted on this site). The image is not sent anywhere. The text and the product name are saved only in your browser (localStorage), and you can delete them at any time from the product page.")}</li>
            <li>${tr('כפתור „הוספה למאגר הפתוח” פותח את האתר של Open Food Facts. ההוספה נעשית שם, לפי תנאי השימוש שלהם ועם חשבון משלכם. אנחנו לא שולחים אליהם דבר.', 'The "Add to the open database" button opens the Open Food Facts website. The product is added there, under their terms of use and with your own account. We do not send them anything.')}</li>
            <li>${tr('אחרי צילום רשימת רכיבים אפשר ללחוץ „שיתוף עם כולם”. רק אז נשלחים לטופס של Tavitly ב-Google Forms מספר הברקוד, שם המוצר וטקסט הרכיבים, בלי התמונה ובלי פרטים מזהים, לפי <a href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer">מדיניות הפרטיות של גוגל</a>. אחרי בדיקה הרשימה מתפרסמת באתר לכולם.', 'After photographing an ingredient list you can tap "Share with everyone". Only then are the barcode number, product name and ingredient text sent to Tavitly\'s form on Google Forms, without the photo and without identifying details, under <a href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer">Google\'s privacy policy</a>. After a check, the list is published on the site for everyone.')}</li>
            <li>${tr('כשסורקים מוצר שעוד אין לנו את הרכיבים שלו, נשלח לטופס של Tavitly ב-Google Forms רק מספר הברקוד, כדי שהבוט יחפש את המוצר. בלי שם, בלי תמונה ובלי שום פרט מזהה, ופעם אחת לכל ברקוד.', "When you scan a product whose ingredients we don't have yet, only the barcode number is sent to Tavitly's Google Forms form, so our bot can look for the product. No name, no photo and no identifying details, and only once per barcode.")}</li>
            <li>${tr('כרטיס השיתוף לוואטסאפ נוצר במכשיר. הוא נשלח רק אם תבחרו לשתף אותו.', 'The WhatsApp share card is created on your device. It is sent only if you choose to share it.')}</li>
            <li>${tr('כשמוצר לא נמצא במאגר שלנו, או כשאין לנו תמונה שלו, מספר הברקוד (ורק הוא) נשלח למאגר הפתוח Open Food Facts כדי לחפש את המוצר או את התמונה שלו. הבקשה נשלחת בלי עוגיות ובלי פרטים מזהים.', "When a product isn't in our database, or we have no photo of it, the barcode number (and only that) is sent to the open database Open Food Facts to look up the product or its photo. The request is sent without cookies and without identifying details.")}</li>
            <li>${tr('האתר מאוחסן ב-GitHub Pages, שעשויה לשמור יומני גישה טכניים (כמו כתובת IP) לפי <a href="https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement" target="_blank" rel="noopener noreferrer">מדיניות הפרטיות של GitHub</a>.', 'The site is hosted on GitHub Pages, which may keep technical access logs (such as IP addresses) under <a href="https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement" target="_blank" rel="noopener noreferrer">GitHub\'s privacy policy</a>.')}</li>
          </ul>
        </section>
        <section class="prose-card" id="accessibility">
          <h2>${tr('הצהרת נגישות', 'Accessibility statement')}</h2>
          <p>${tr('אנחנו רוצים שכל אחד יוכל להשתמש באתר. עשינו מאמץ להנגיש אותו לפי הנחיות תקן ישראלי 5568 (המבוסס על WCAG 2.0 ברמה AA). בין השאר:', 'We want everyone to be able to use this site. We have made an effort to make it accessible according to the guidelines of Israeli Standard 5568 (based on WCAG 2.0 at level AA). Among other things:')}</p>
          <ul>
            <li>${tr('האתר זמין בעברית (מימין לשמאל) ובאנגלית (משמאל לימין), עם כותרות במבנה היררכי וקישור לדילוג לתוכן הראשי.', 'The site is available in Hebrew (right-to-left) and English (left-to-right), with headings in a hierarchical structure and a link to skip to the main content.')}</li>
            <li>${tr('אפשר לנווט בכל האתר במקלדת, ורכיבים אינטראקטיביים מסומנים בפוקוס ברור.', 'The entire site can be navigated with a keyboard, and interactive elements are marked with a clear focus indicator.')}</li>
            <li>${tr('תמונות ואיורים דקורטיביים מוסתרים מקוראי מסך, ולכפתורים יש תיאור טקסטואלי.', 'Decorative images and illustrations are hidden from screen readers, and buttons have a text description.')}</li>
            <li>${tr('יש מצב כהה, והאתר תומך בהגדלת טקסט של הדפדפן עד 200% בלי לאבד תוכן.', "There is a dark mode, and the site supports enlarging text with the browser's settings up to 200% without losing content.")}</li>
            <li>${tr('האתר מכבד את הגדרת "הפחתת תנועה" של מערכת ההפעלה.', 'The site respects the operating system\'s "reduce motion" setting.')}</li>
          </ul>
          <p>${tr('ייתכן שחלקים באתר עדיין אינם נגישים במלואם. נתקלתם בבעיה? פנו לרכז הנגישות, ונשתדל לתקן בהקדם.', 'Some parts of the site may not yet be fully accessible. Ran into a problem? Contact the accessibility coordinator, and we will try to fix it as soon as possible.')}</p>
          <p><strong>${tr('רכז הנגישות:', 'Accessibility coordinator:')}</strong> ${tr('ליאם כהן, טלפון', 'Liam Cohen, phone')} <a href="tel:+972506714777" dir="ltr">050-671-4777</a>, ${tr('או', 'or')} <a data-mail href="#/legal">${tr('בדואר אלקטרוני', 'by email')}</a>.</p>
        </section>
      </div>
    </main>`;
}

export function renderNotFound() {
  return `
    <main class="page" id="page-content">
      <section class="page-hero">
        
        <h1>${tr('הדף לא נמצא', 'Page not found')}</h1>
        <p>${tr('ייתכן שהקישור שגוי, או שהמוצר כבר לא במאגר.', 'The link may be wrong, or the product may no longer be in our database.')}</p>
        <a href="#/" class="btn btn-primary">${tr('חזרה לדף הבית', 'Back to home page')}</a>
      </section>
    </main>
  `;
}
