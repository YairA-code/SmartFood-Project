// ============================================================
// Tavitly — אפליקציה ראשית + ניתוב
// ============================================================

import { products, categories } from './data.js?v=213';
import { flat, debounce, fillContactLinks, escapeHtml, ico } from './utils.js?v=213';
import { searchCatalog, catalogMeta, lookupCatalog, analysisSummary, totalWithIngredients } from './catalog.js?v=213';
import { nutritionHTML } from './nutrition.js?v=213';
import { getNova, getScore, lookupIngredient, getAlternatives } from './nova.js?v=213';
import { redFlags } from './verdict.js?v=213';
import { productVerdict, wantsAlternative, betterAlternatives } from './overall.js?v=213';
import { initPlate } from './plate.js?v=213';
import { initMystery } from './mystery.js?v=213';
import { shareCard, SITE_URL } from './share.js?v=213';
import { paintInstall, initInstall } from './install.js?v=213';
import { inApp, renderAppHome } from './app-home.js?v=213';
import { renderAppHeader, initAppHeader, paintAppTabs, renderMine, initSample } from './app-shell.js?v=213';
import { registerServiceWorker, refreshIfStale, watchForUpdates } from './pwa.js?v=213';
import { tr, EN, setLang } from './i18n.js?v=213';
import { loadEnglish } from './i18n-data.js?v=213';
import { renderPrefs, initPrefs } from './personal.js?v=213';
import {
  renderHeader, renderFooter, renderHome, renderCategory, renderProduct,
  renderCategoriesPage, renderAbout, renderNotFound, renderSearchResults,
  renderProductCard, renderNova, renderAllProducts, renderCompare, renderIngredients, renderIngredient, renderLegal, breadcrumb, fillMoreAlts, shelf100Inner, summaryCounts, novaCountText, rescoreProduct, catalogArt } from './components.js?v=213';
import {
  renderTools, renderLabel, initLabel, renderVs, initVs, renderQuiz, initQuiz,
  renderBasket, initBasket, renderInsights, renderTeam, renderCalcPage, initCalculators, toggleBasket, inBasket, basketCount, onBasket, facts,
  showJump,
} from './widgets.js?v=213';
import { renderScan, initScan, stopScan, renderBarcode, initBarcode, fillPrices } from './scan.js?v=213';
import { renderCmp, initCmp, updateCompareBar } from './compare.js?v=213';
import { renderAccount, initAccount, initSession, accountIconHTML, handleAuthRedirect } from './account.js?v=213';
import { renderWatch, initWatch, fillHomeWatch } from './watch.js?v=213';
import { renderList, initList } from './lists.js?v=213';
import { renderBusiness } from './business.js?v=213';
import { renderRecalls, initRecalls, fillRecall } from './recalls.js?v=213';
import { renderTesters } from './testers.js?v=213';
import { initHomeQuiz, initDailyQuiz, initCountUp, initSurprise, setStat, fillUpdated, autoRotateFacts, initGrow, fillShelves } from './home-extras.js?v=213';

// הגנה מפני הטמעת האתר בתוך אתר זר (clickjacking): GitHub Pages לא מאפשר כותרת X-Frame-Options,
// ו-frame-ancestors לא עובד בתג meta. אם האתר נטען בתוך מסגרת, יוצאים ממנה ולא מציגים דבר בתוכה.
const FRAMED = (() => { try { return window.top !== window.self; } catch (e) { return true; } })();
if (FRAMED) {
  document.documentElement.hidden = true;
  try { window.top.location.replace(window.location.href); } catch (e) { /* מסגרת חסומה: האתר נשאר מוסתר */ }
  throw new Error('Tavitly cannot be displayed inside a frame');
}

// פענוח בטוח של הכתובת: כתובת פגומה לא תפיל את האתר
function safeDecode(str) {
  try { return decodeURIComponent(str); } catch (e) { return ''; }
}

const TITLES = {
  legal: tr('תנאי שימוש, פרטיות ונגישות', 'Terms, privacy & accessibility') + ' | Tavitly',
  calculators: tr('מחשבונים', 'Calculators') + ' | Tavitly',
  home: tr('Tavitly תוויתלי | מה באמת יש בתווית', "Tavitly | What's really on the label"),
  categories: tr('קטגוריות', 'Categories') + ' | Tavitly',
  compare: tr('מעובד מול פשוט', 'Processed vs. simple') + ' | Tavitly',
  nova: tr('מה זה מדד NOVA', 'What is the NOVA scale') + ' | Tavitly',
  ingredients: tr('מילון רכיבים', 'Ingredient dictionary') + ' | Tavitly',
  about: tr('אודות', 'About') + ' | Tavitly',
  tools: tr('כלים', 'Tools') + ' | Tavitly',
  products: tr('כל המוצרים', 'All products') + ' | Tavitly',
  label: tr('בודק התווית', 'Label checker') + ' | Tavitly',
  vs: tr('השוואה חופשית', 'Free comparison') + ' | Tavitly',
  quiz: tr('חידון NOVA', 'NOVA quiz') + ' | Tavitly',
  basket: tr('הסל שלי', 'My basket') + ' | Tavitly',
  watch: tr('המעקב שלי', 'My watchlist') + ' | Tavitly',
  insights: tr('תובנות מהמאגר', 'Database insights') + ' | Tavitly',
  team: tr('הצוות', 'The team') + ' | Tavitly',
  app: tr('Tavitly בטלפון', 'Tavitly on your phone') + ' | Tavitly',
  list: tr('רשימת קניות לשיתוף', 'Shareable shopping list') + ' | Tavitly',
  business: tr('לעסקים', 'For businesses') + ' | Tavitly',
  recalls: tr('החזרות מוצרים', 'Product recalls') + ' | Tavitly',
  testers: tr('בודקים לאפליקציה', 'App testers') + ' | Tavitly',
  scan: tr('סריקת ברקוד', 'Barcode scan') + ' | Tavitly',
  prefs: tr('ההעדפות שלי', 'My preferences') + ' | Tavitly',
  barcode: tr('תוצאת סריקה', 'Scan result') + ' | Tavitly',
  account: tr('החשבון שלי', 'My account') + ' | Tavitly',
};

class SmartFoodApp {
  constructor() {
    this.root = document.getElementById('app');
    this.page = '';
    this.root.innerHTML = (inApp() ? renderAppHeader() : renderHeader()) + '<div id="page-wrapper" tabindex="-1"></div>' + renderFooter();
    initSession(); // קישור מהמייל (אישור הרשמה / איפוס סיסמה) נקלט לפני הניתוב
    window.addEventListener('hashchange', () => { this.route(); refreshIfStale(this.page === '404'); });
    // קישור "דלג לתוכן": מעביר את הפוקוס לתוכן בלי לשנות את הכתובת (שינוי כתובת היה מוביל ל"הדף לא נמצא")
    document.addEventListener('click', e => {
      const skip = e.target.closest('.skip-link');
      if (!skip) return;
      e.preventDefault();
      const target = document.getElementById('page-content') || document.getElementById('page-wrapper');
      if (target) { if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1'); target.focus(); }
    });
    this.initTheme();
    if (inApp()) initAppHeader();
    // באפליקציה הכפתורים נמצאים במסך "שלי" ונבנים מחדש בכל כניסה אליו, לכן ההאזנה היא על כל הדף
    document.addEventListener('click', e => { if (e.target.closest('#lang-toggle')) setLang(EN ? 'he' : 'en'); });
    this.initMobileMenu();
    onBasket(() => this.updateBasketCount());
    this.updateBasketCount();
    document.addEventListener('click', e => {
      if (!e.target.closest('.hero-search')) document.getElementById('search-results')?.classList.remove('visible');
    });
    this.route();
  }

  route() {
    if (handleAuthRedirect()) return this.route();
    const hash = safeDecode(window.location.hash || '#/') || '#/404';
    const wrapper = document.getElementById('page-wrapper');
    let html, title;
    stopScan();

    if (hash === '#/' || hash === '#' || hash === '#/app') { // #/app: דף ההוספה לטלפון מוסתר עד שתהיה אפליקציה
      html = inApp() ? renderAppHome() : renderHome(); this.page = 'home'; }
    else if (hash === '#/categories') { html = renderCategoriesPage(); this.page = 'categories'; }
    else if (hash === '#/cmp' || hash.startsWith('#/cmp/')) { html = renderCmp(hash.slice(6), breadcrumb); this.page = 'cmp'; title = tr('השוואה בין מוצרים', 'Compare products') + ' | Tavitly'; }
    else if (hash === '#/compare') { html = renderCompare(); this.page = 'compare'; }
    else if (hash === '#/nova') { html = renderNova(); this.page = 'nova'; }
    else if (hash === '#/ingredients') { html = renderIngredients(); this.page = 'ingredients'; }
    else if (hash === '#/about') { html = renderAbout(); this.page = 'about'; }
    else if (hash === '#/products') { html = renderAllProducts(); this.page = 'products'; }
    else if (hash === '#/tools') { html = renderTools(); this.page = 'tools'; }
    else if (hash === '#/label') { html = renderLabel(); this.page = 'label'; }
    else if (hash === '#/quiz') { html = renderQuiz(); this.page = 'quiz'; }
    else if (hash === '#/basket') { html = renderBasket(); this.page = 'basket'; }
    else if (hash === '#/watch') { html = renderWatch(breadcrumb); this.page = 'watch'; }
    else if (hash === '#/insights') { html = renderInsights(); this.page = 'insights'; }
    else if (hash === '#/scan') { html = renderScan(); this.page = 'scan'; }
    else if (hash === '#/account' || hash.startsWith('#/account/')) { html = renderAccount(hash.slice(10).replace(/^\//, ''), breadcrumb); this.page = 'account'; }
    else if (hash === '#/prefs') { html = renderPrefs(breadcrumb); this.page = 'prefs'; }
    else if (hash.startsWith('#/barcode/')) { html = renderBarcode(hash.slice(10)); this.page = 'barcode'; }
    else if (hash === '#/mine' && inApp()) { html = renderMine(); this.page = 'mine'; title = tr('שלי', 'Mine') + ' | Tavitly'; }
    else if (hash === '#/team') { html = renderTeam(); this.page = 'team'; }
    else if (hash === '#/recalls') { html = renderRecalls(breadcrumb); this.page = 'recalls'; }
    else if (hash === '#/testers') { html = renderTesters(breadcrumb); this.page = 'testers'; }
    else if (hash === '#/list' || hash.startsWith('#/list/')) { html = renderList(hash.slice(7), breadcrumb); this.page = 'list'; }
    else if (hash === '#/business') { html = renderBusiness(breadcrumb); this.page = 'business'; }
    else if (hash === '#/legal') { html = renderLegal(); this.page = 'legal'; }
    else if (hash === '#/calculators') { html = renderCalcPage(); this.page = 'calculators'; }
    else if (hash === '#/random') {
      const p = products[Math.floor(Math.random() * products.length)];
      location.replace(`#/product/${p.id}`);
      return;
    }
    else if (hash === '#/vs' || hash.startsWith('#/vs/')) {
      const [, , a, b] = hash.split('/');
      html = renderVs(a && a !== '-' ? a : '', b && b !== '-' ? b : '');
      this.page = 'vs';
    }
    else if (hash.startsWith('#/category/')) {
      html = renderCategory(hash.slice(11)); this.page = 'category';
      const c = categories.find(x => x.id === hash.slice(11));
      if (c) title = `${c.name} | Tavitly`;
    }
    else if (hash.startsWith('#/product/')) {
      const p = products.find(x => x.id === hash.slice(10));
      html = renderProduct(hash.slice(10)); this.page = 'product';
      if (p) title = `${p.name} | Tavitly`;
    }
    else if (hash.startsWith('#/ingredient/')) {
      const key = hash.slice(13);
      html = renderIngredient(key); this.page = 'ingredient';
      const h1 = html.match(/<h1>([^<]*)/);
      title = `${h1 ? h1[1].trim() : key} | ${tr('מילון רכיבים', 'Ingredient dictionary')}`;
    }
    else { html = renderNotFound(); this.page = '404'; title = `${tr('הדף לא נמצא', 'Page not found')} | Tavitly`; }

    wrapper.innerHTML = html;
    document.body.dataset.page = this.page; // איור לכל דף בכותרת (styles.css, --ph)
    const acc = document.getElementById('account-btn');
    if (acc) acc.outerHTML = accountIconHTML();
    document.title = title || TITLES[this.page] || 'Tavitly';
    window.scrollTo({ top: 0 });
    this.updateActiveNav();
    this.initSearch();
    if (this.page === 'category') this.initCategoryFilters();
    if (this.page === 'ingredients') this.initIngredientFilters();
    if (this.page === 'products') this.initAllProducts();
    if (this.page === 'label') initLabel();
    if (this.page === 'account') initAccount(() => this.route());
    if (this.page === 'calculators') initCalculators();
    // חלוקת NOVA של כל המאגר (נבנית כל יום), בעמוד הבית ובעמוד NOVA
    if (document.querySelector('#home-nova-bar, [data-nova-count]')) analysisSummary().then(sum => {
      const counts = summaryCounts(sum);
      if (!counts) return;
      const bar = document.getElementById('home-nova-bar'), ultra = document.getElementById('stat-ultra');
      if (bar) { bar.innerHTML = shelf100Inner(counts); initGrow(); }
      if (ultra) setStat(ultra, counts[3].toLocaleString(tr('he-IL', 'en-US')));
      document.querySelectorAll('[data-nova-count]').forEach(el => { el.textContent = novaCountText(Number(el.dataset.novaCount), sum); });
    });
    const cc = document.getElementById('catalog-count');
    // מספר כל המוצרים עם רכיבים, בכל מקום שמופיע בעמוד
    if (document.querySelector('[data-catalog-total]')) catalogMeta().then(m => {
      if (!m || !m.with_ingredients) return;
      const t = totalWithIngredients(m, products.length).toLocaleString(tr('he-IL', 'en-US'));
      document.querySelectorAll('[data-catalog-total]').forEach(el => { el.textContent = t; });
    });
    // המספרים בעמוד הבית: כל המאגר (המוצרים עם דף + המאגר המורחב), מתעדכנים עם כל עדכון של המאגר
    if (cc || document.getElementById('stat-nut')) catalogMeta().then(m => {
      if (!m) return;
      const fmt = n => n.toLocaleString(tr('he-IL', 'en-US'));
      // נספרים רק מוצרים עם רשימת רכיבים, כי רק הם מוצגים באתר
      const withIng = totalWithIngredients(m, products.length) || products.length;
      if (cc && cc.isConnected) cc.textContent = `${fmt(withIng)} ${tr('מוצרים עם רשימת רכיבים', 'products with an ingredient list')}`;
      const all = document.getElementById('stat-all'), nut = document.getElementById('stat-nut');
      if (all) setStat(all, fmt(withIng));
      if (nut && m.with_both) setStat(nut, fmt(m.with_both));
      fillUpdated(m);
    });
    if (this.page === 'scan') initScan();
    if (this.page === 'prefs') initPrefs();
    if (this.page === 'barcode') initBarcode(hash.slice(10), () => this.animateElements());
    if (this.page === 'vs') initVs();
    if (this.page === 'cmp') initCmp(hash.slice(6));
    if (this.page === 'list') initList(hash.slice(7));
    updateCompareBar();
    if (this.page === 'quiz') initQuiz();
    if (this.page === 'basket') initBasket(() => { const y = window.scrollY; this.route(); window.scrollTo(0, y); });
    if (this.page === 'recalls') initRecalls();
    if (this.page === 'product') { this.initProductActions(); const own = products.find(p => p.id === hash.slice(10)); if (own && own.barcodes) { fillRecall(own.barcodes, location.hash); fillPrices(own.barcodes, location.hash); } }
    paintInstall();
    if (this.page === 'home' && inApp()) { initSample(); fillHomeWatch(); initDailyQuiz(); initMystery(); initSurprise(); }
    else if (this.page === 'home') { this.initFacts(); initPlate(); initMystery(); fillHomeWatch(); initHomeQuiz(); initSurprise(); initCountUp(); initGrow(); fillShelves(); }
    if (this.page === 'watch') initWatch();
    this.animateElements();
    fillContactLinks();
  }

  updateActiveNav() {
    if (inApp()) return paintAppTabs(this.page);
    const map = { barcode: 'scan', products: 'categories', category: 'categories', ingredient: 'ingredients', label: 'tools', calculators: 'tools', vs: 'tools', quiz: 'tools', basket: 'tools', list: 'tools', insights: 'tools' };
    const current = map[this.page] || this.page;
    document.querySelectorAll('.nav-link, .tab-link').forEach(link => {
      if (link.classList.contains('tab-link')) { const t = link.dataset.page; const on = t === this.page || (t === 'products' && ['categories', 'category', 'product'].includes(this.page)) || (t === 'scan' && this.page === 'barcode') || (t === 'tools' && current === 'tools') || (t === 'ingredients' && current === 'ingredients'); link.classList.toggle('active', on); if (on) link.setAttribute('aria-current', 'page'); else link.removeAttribute('aria-current'); return; }
      const active = link.dataset.page === current;
      link.classList.toggle('active', active);
      if (active) link.setAttribute('aria-current', 'page'); else link.removeAttribute('aria-current');
    });
  }

  updateBasketCount() {
    const el = document.getElementById('basket-count');
    if (!el) return;
    const n = basketCount();
    el.textContent = n;
    el.hidden = n === 0;
    document.getElementById('basket-btn')?.setAttribute('aria-label', tr(`הסל שלי, ${n} מוצרים`, `My basket, ${n} ${n === 1 ? 'product' : 'products'}`));
  }

  initProductActions() {
    // חלופות מהמאגר המורחב, בלי לחזור על המוצרים שכבר מוצגים בדף
    const shownIds = [...document.querySelectorAll('.page-product a.product-card[href^="#/product/"]')].map(a => a.getAttribute('href').slice(10));
    fillMoreAlts(products.filter(p => shownIds.includes(p.id)));
    // ערכים תזונתיים מהמאגר המורחב, לפי הברקוד של המוצר (אם יש)
    const nutri = document.getElementById('product-nutri');
    const pr = nutri && products.find(x => x.id === nutri.dataset.id);
    if (pr && (pr.barcodes || []).length) {
      (async () => {
        for (const b of pr.barcodes) {
          const e = await lookupCatalog(b);
          if (e && e.v && document.body.contains(nutri)) { nutri.innerHTML = nutritionHTML(e.v, pr.ingredients); nutri.hidden = false; showJump('.nutri'); rescoreProduct(pr, e.v); return; }
        }
      })();
    }
    const btn = document.getElementById('basket-toggle');
    if (btn) {
      const paint = () => {
        const on = inBasket(btn.dataset.id);
        btn.innerHTML = on ? ico('check') + tr('בסל שלי', 'In my basket') : ico('cart') + tr('הוספה לסל', 'Add to basket');
        btn.setAttribute('aria-pressed', String(on));
        btn.classList.toggle('btn-primary', !on);
        btn.classList.toggle('btn-ghost', on);
      };
      paint();
      btn.addEventListener('click', () => { toggleBasket(btn.dataset.id); paint(); });
    }
    const share = document.getElementById('share-card');
    share?.addEventListener('click', async () => {
      const p = products.find(x => x.id === share.dataset.id);
      if (!p) return;
      const nova = getNova(p);
      const items = p.ingredients.map(i => ({ name: i, ...lookupIngredient(i) }));
      const alt = wantsAlternative(productVerdict(p)) ? betterAlternatives(p, 1)[0] : null;
      share.disabled = true; share.textContent = tr('מכינים את התמונה…', 'Preparing the image…');
      try {
        await shareCard({ name: p.name, brand: p.brand, nova: { group: nova.group, ...nova }, score: Number(document.querySelector('#tav-score .gauge-number')?.textContent) || 0,
          flags: redFlags(items, nova), alt: alt && alt.name, url: `${SITE_URL}#/product/${p.id}` });
      } finally { share.disabled = false; share.innerHTML = ico('share') + tr('שיתוף בוואטסאפ', 'Share on WhatsApp'); }
    });
    const copy = document.getElementById('copy-link');
    copy?.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(location.href); copy.innerHTML = ico('check') + tr('הקישור הועתק', 'Link copied'); }
      catch (e) { copy.textContent = tr('לא הצלחנו להעתיק', "Couldn't copy"); }
      setTimeout(() => { copy.innerHTML = ico('link') + tr('העתקת קישור', 'Copy link'); }, 2000);
    });
  }

  initFacts() {
    let list = facts();
    let i = 0;
    const text = document.getElementById('fact-text');
    // בביקור ראשון עוד אין סיכום של כל המאגר, והאחוז מחושב ממדגם קטן.
    // כשהסיכום מגיע (אותו סיכום של הגרף ליד), מחשבים מחדש כדי שהמספרים יתאימו.
    analysisSummary().then(sum => {
      if (!sum || !text) return;
      list = facts();
      text.textContent = list[i];
    });
    // מעבר לעובדה הבאה עם דהייה קצרה
    const next = () => {
      i = (i + 1) % list.length;
      text.classList.add('fade');
      setTimeout(() => { text.textContent = list[i]; text.classList.remove('fade'); }, 180);
    };
    document.getElementById('fact-next')?.addEventListener('click', () => {
      next();
      document.getElementById('fact-box')?.dispatchEvent(new Event('fact-manual'));
    });
    autoRotateFacts(next);
  }

  initSearch() {
    const input = document.getElementById('global-search');
    const box = document.getElementById('search-results');
    if (!input || !box) return;
    let seq = 0;
    const run = debounce(async q => {
      const my = ++seq;
      box.innerHTML = renderSearchResults(q);
      box.classList.toggle('visible', box.innerHTML.trim().length > 0);
      if (q.trim().length < 2 || /^\d{8,14}$/.test(q.trim())) return;
      const more = await searchCatalog(q, 6);
      if (my !== seq || !more.length) return;
      if (box.querySelector('.search-empty')) box.innerHTML = '';
      box.querySelector('[data-inside]')?.remove(); // נמצאו מוצרים בשם הזה, אז אין צורך ב"מוצרים שמכילים"
      box.insertAdjacentHTML('beforeend', `<div class="search-group">${tr('מהמאגר המורחב · ניתוח אוטומטי', 'Extended database · automatic analysis')}</div>${more.map(m => `
        <a href="#/barcode/${encodeURIComponent(m.c)}" class="search-result-item" role="option">
          ${catalogArt(m.c, m.n, 'art-xs', m.ph)}
          <span class="search-result-info"><span class="search-result-name">${escapeHtml(m.n)}</span><span class="search-result-brand">${escapeHtml([m.b, m.hasIng ? tr('יש רשימת רכיבים', 'Ingredient list available') : tr('אפשר לצלם את התווית', 'You can photograph the label')].filter(Boolean).join(' · '))}</span></span>
        </a>`).join('')}`);
      box.classList.add('visible');
    }, 150);
    // בטלפון: כשהרשימה נפתחת, מגלגלים את שדה החיפוש לראש המסך כדי שהתוצאות ייראו מעל המקלדת
    const reveal = () => {
      if (!box.classList.contains('visible') || !matchMedia('(max-width: 768px)').matches) return;
      const top = input.getBoundingClientRect().top;
      if (top > 140 || top < 60) input.closest('.hero-search')?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    };
    new MutationObserver(reveal).observe(box, { attributes: true, attributeFilter: ['class'] });
    input.addEventListener('input', e => run(e.target.value));
    input.addEventListener('keydown', e => {
      if (e.key === 'Enter') { const first = box.querySelector('a'); if (first) location.hash = first.getAttribute('href'); }
      if (e.key === 'Escape') box.classList.remove('visible');
    });
  }

  initCategoryFilters() {
    const grid = document.getElementById('products-grid');
    if (!grid) return;
    const id = safeDecode(location.hash).replace('#/category/', '');
    const list = products.filter(p => p.category === id);
    let filter = 'all';
    const sortSel = document.getElementById('sort-select');
    const apply = () => {
      let out = list.filter(p => filter === 'all' || getNova(p).group === Number(filter.slice(4)));
      const s = sortSel.value;
      if (s === 'name') out.sort((a, b) => a.name.localeCompare(b.name, 'he'));
      else if (s === 'nova-desc') out.sort((a, b) => getNova(b).group - getNova(a).group || getScore(b) - getScore(a));
      else out.sort((a, b) => getNova(a).group - getNova(b).group || getScore(a) - getScore(b));
      grid.innerHTML = out.map(renderProductCard).join('');
      this.animateElements();
    };
    document.querySelectorAll('.filter-btn').forEach(btn => btn.addEventListener('click', () => {
      document.querySelectorAll('.filter-btn').forEach(b => { b.classList.remove('active'); b.setAttribute('aria-pressed', 'false'); });
      btn.classList.add('active'); btn.setAttribute('aria-pressed', 'true');
      filter = btn.dataset.filter; apply();
    }));
    sortSel.addEventListener('change', apply);
  }

  initAllProducts() {
    const grid = document.getElementById('all-grid');
    if (!grid) return;
    const q = document.getElementById('all-search');
    const cat = document.getElementById('all-cat');
    const sort = document.getElementById('all-sort');
    const count = document.getElementById('all-count');
    const empty = document.getElementById('all-empty');
    let nova = 'all';
    const apply = () => {
      const term = q.value.trim().toLowerCase();
      let out = products.filter(p =>
        (!cat.value || p.category === cat.value) &&
        (nova === 'all' || getNova(p).group === Number(nova)) &&
        (!term || flat(p.name).includes(flat(term)) || flat(p.brand).includes(flat(term))));
      const s = sort.value;
      if (s === 'name') out.sort((a, b) => a.name.localeCompare(b.name, 'he'));
      else if (s === 'nova-desc') out.sort((a, b) => getNova(b).group - getNova(a).group || getScore(b) - getScore(a));
      else if (s === 'ings') out.sort((a, b) => a.ingredients.length - b.ingredients.length || a.name.localeCompare(b.name, 'he'));
      else out.sort((a, b) => getNova(a).group - getNova(b).group || getScore(a) - getScore(b));
      grid.innerHTML = out.map(renderProductCard).join('');
      count.textContent = tr(`${out.length} מוצרים`, `${out.length} ${out.length === 1 ? 'product' : 'products'}`);
      // חיפוש בלי התאמה בין הנבחרים: מדלגים ישר לתוצאות מהמאגר המלא, בלי "0 מוצרים"
      const searching = q.value.trim().length >= 2;
      count.hidden = searching && !out.length;
      empty.hidden = out.length > 0 || searching;
      this.animateElements();
      more(q.value.trim());
    };
    // החיפוש עובר גם על כל המאגר (אלפי מוצרים עם רשימת רכיבים), לא רק על המוצרים הנבחרים
    const moreBox = document.getElementById('all-more');
    let seq = 0;
    const more = async term => {
      const my = ++seq;
      if (!moreBox) return;
      if (/^\d{8,14}$/.test(term)) {
        moreBox.innerHTML = `<p class="empty-note"><a class="btn btn-primary btn-sm" href="#/barcode/${encodeURIComponent(term)}">${tr('לבדיקת הברקוד', 'Look up this barcode')} <bdi>${escapeHtml(term)}</bdi></a></p>`;
        moreBox.hidden = false; return;
      }
      if (term.length < 2) { moreBox.hidden = true; moreBox.innerHTML = ''; return; }
      const found = await searchCatalog(term, 24);
      if (my !== seq || !moreBox.isConnected) return;
      moreBox.innerHTML = found.length ? `
        <div class="section-head start"><h2 class="section-title">${tr('מהמאגר המלא', 'From the full database')}</h2><p class="section-subtitle">${tr('מוצרים מהסופר עם רשימת רכיבים וניתוח אוטומטי', 'Supermarket products with an ingredient list and automatic analysis')}</p></div>
        <div class="search-list">${found.map(m => `
          <a href="#/barcode/${encodeURIComponent(m.c)}" class="search-result-item">
            ${catalogArt(m.c, m.n, 'art-xs', m.ph)}
            <span class="search-result-info"><span class="search-result-name">${escapeHtml(m.n)}</span><span class="search-result-brand">${escapeHtml(m.b || '')}</span></span>
          </a>`).join('')}</div>`
        : `<p class="empty-note">${tr('לא מצאנו את זה גם במאגר המלא. אפשר לסרוק את הברקוד או לצלם את רשימת הרכיבים.', 'Not found in the full database either. You can scan the barcode or photograph the ingredient list.')} <a href="#/scan">${tr('לסריקה', 'Scan')}</a></p>`;
      moreBox.hidden = false;
    };
    q.addEventListener('input', debounce(apply, 150));
    cat.addEventListener('change', apply);
    sort.addEventListener('change', apply);
    document.querySelectorAll('[data-nova]').forEach(btn => btn.addEventListener('click', () => {
      document.querySelectorAll('[data-nova]').forEach(b => { b.classList.remove('active'); b.setAttribute('aria-pressed', 'false'); });
      btn.classList.add('active'); btn.setAttribute('aria-pressed', 'true');
      nova = btn.dataset.nova; apply();
    }));
  }

  initIngredientFilters() {
    const input = document.getElementById('ing-search');
    const cards = [...document.querySelectorAll('.ing-card')];
    const count = document.getElementById('ing-count');
    let role = 'all';
    const apply = () => {
      const q = input.value.trim().toLowerCase().replace(/^e[\s-]+(?=\d)/, 'e');
      let shown = 0;
      cards.forEach(c => {
        const ok = (role === 'all' || c.dataset.role === role) && (!q || c.dataset.search.includes(q));
        c.hidden = !ok; if (ok) shown++;
      });
      count.textContent = tr(`${shown} רכיבים`, `${shown} ${shown === 1 ? 'ingredient' : 'ingredients'}`);
    };
    input.addEventListener('input', apply);
    document.querySelectorAll('[data-role]').forEach(btn => {
      if (btn.tagName !== 'BUTTON') return;
      btn.addEventListener('click', () => {
        document.querySelectorAll('button[data-role]').forEach(b => b.classList.remove('active'));
        btn.classList.add('active'); role = btn.dataset.role; apply();
      });
    });
  }

  animateElements() {
    const items = document.querySelectorAll('.animate-item:not(.visible)');
    if (!('IntersectionObserver' in window)) { items.forEach(el => el.classList.add('visible')); return; }
    const obs = new IntersectionObserver(entries => entries.forEach(en => {
      if (en.isIntersecting) { en.target.classList.add('visible'); obs.unobserve(en.target); }
    }), { threshold: 0.01, rootMargin: '0px 0px 160px 0px' });
    items.forEach(el => obs.observe(el));
    // רשת ביטחון: אם הדפדפן לא מדווח על גלילה (למשל בלשונית ברקע), התוכן לא יישאר מוסתר
    setTimeout(() => items.forEach(el => { if (el.isConnected) el.classList.add('visible'); }), 2500);
  }

  initTheme() {
    const meta = document.querySelector('meta[name="color-scheme"]');
    let saved = null;
    try { saved = localStorage.getItem('smart-food-theme'); } catch (e) {}
    const set = t => {
      document.documentElement.setAttribute('data-theme', t);
      if (meta) meta.content = t;
      const bar = document.querySelector('meta[name="theme-color"]');
      if (bar) bar.content = t === 'dark' ? '#1c1510' : '#fff8ee';
    };
    const system = 'light';
    set(saved === 'dark' || saved === 'light' ? saved : system);
    document.addEventListener('click', e => {
      if (!e.target.closest('#theme-toggle')) return;
      const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      set(next);
      try { localStorage.setItem('smart-food-theme', next); } catch (e) {}
    });
  }

  initMobileMenu() {
    const btn = document.getElementById('mobile-menu-btn');
    const nav = document.getElementById('main-nav');
    if (!btn || !nav) return;
    const close = () => { nav.classList.remove('open'); btn.classList.remove('open'); btn.setAttribute('aria-expanded', 'false'); };
    btn.addEventListener('click', () => {
      const open = nav.classList.toggle('open');
      btn.classList.toggle('open', open);
      btn.setAttribute('aria-expanded', String(open));
    });
    nav.addEventListener('click', e => { if (e.target.closest('.nav-link')) close(); });
    window.addEventListener('hashchange', close);
  }
}

registerServiceWorker();
document.addEventListener('DOMContentLoaded', async () => { await loadEnglish(); const app = new SmartFoodApp(); if (app.page === '404') refreshIfStale(true); watchForUpdates(); initInstall(); });
