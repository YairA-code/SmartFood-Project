// השוואה אישית: עד 3 מוצרים מכל המאגר (לפי ברקוד) זה לצד זה.
// הרשימה נשמרת במכשיר בלבד (localStorage), והקישור #/cmp/<ברקוד>,<ברקוד> אפשר לשתף.
import { lookupCatalog, lookupPrices, searchCatalog } from './catalog.js?v=196';
import { analyzeLabel } from './widgets.js?v=196';
import { tavScore, scoreGaugeHTML } from './score.js?v=196';
import { redFlags } from './verdict.js?v=196';
import { escapeHtml, ico, photoSrc, emptyHTML } from './utils.js?v=196';
import { tr } from './i18n.js?v=196';
import { freshPrices, priceDate, chainName, shekel } from './prices.js?v=196';

const KEY = 'tavitly-compare';
const MAX = 3;
const okCode = c => /^\d{7,14}$/.test(c);

export function compareList() {
  try { return (JSON.parse(localStorage.getItem(KEY)) || []).filter(okCode).slice(0, MAX); } catch (e) { return []; }
}
function setList(list) {
  try { localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX))); } catch (e) { /* מצב פרטי: ההשוואה תעבוד רק בקישור */ }
  updateCompareBar();
}

export function compareButtonHTML(code) {
  if (!okCode(code)) return '';
  const on = compareList().includes(code);
  return `<button class="btn btn-ghost btn-sm cmp-toggle" type="button" data-c="${escapeHtml(code)}" aria-pressed="${on}">${on ? ico('check') + tr('בהשוואה', 'In comparison') : ico('compare') + tr('הוספה להשוואה', 'Add to compare')}</button>`;
}

document.addEventListener('click', e => {
  const btn = e.target.closest && e.target.closest('.cmp-toggle');
  if (!btn) return;
  const c = btn.dataset.c;
  let list = compareList();
  if (list.includes(c)) list = list.filter(x => x !== c);
  else {
    if (list.length >= MAX) list = list.slice(1); // הישן ביותר יוצא
    list.push(c);
  }
  setList(list);
  btn.outerHTML = compareButtonHTML(c);
});

// פס קטן מעל התפריט התחתון: כמה מוצרים בהשוואה, וקישור אליה
export function updateCompareBar() {
  let bar = document.getElementById('cmp-bar');
  const list = compareList();
  const onPage = location.hash.startsWith('#/cmp');
  if (!list.length || onPage) { if (bar) bar.remove(); return; }
  if (!bar) {
    // פס קטן ולא מכסה: קישור להשוואה וכפתור סגירה שמנקה אותה
    bar = document.createElement('div');
    bar.id = 'cmp-bar';
    bar.className = 'cmp-bar';
    bar.innerHTML = `<a class="cmp-bar-go"></a><button type="button" class="cmp-bar-x" aria-label="${tr('ניקוי ההשוואה', 'Clear comparison')}">✕</button>`;
    bar.querySelector('.cmp-bar-x').addEventListener('click', () => {
      setList([]);
      document.querySelectorAll('.cmp-toggle').forEach(b => { b.outerHTML = compareButtonHTML(b.dataset.c); });
    });
    document.body.appendChild(bar);
  }
  const go = bar.querySelector('.cmp-bar-go');
  go.href = `#/cmp/${list.join(',')}`;
  go.textContent = list.length === 1
    ? tr('מוצר 1 בהשוואה · הוסיפו עוד', '1 to compare · add another')
    : tr(`השוואת ${list.length} מוצרים ←`, `Compare ${list.length} products →`);
}

export function renderCmp(arg, breadcrumb) {
  return `
    <main class="page" id="page-content">
      ${breadcrumb([[tr('השוואה', 'Compare')]])}
      <section class="page-hero"><h1>${tr('השוואה בין מוצרים', 'Compare products')}</h1><p>${tr('עד 3 מוצרים זה לצד זה: ציון, דרגת עיבוד, רכיבים ומחיר. מוסיפים מוצר מהחיפוש כאן, או בכפתור "הוספה להשוואה" בדף של כל מוצר.', 'Up to 3 products side by side: score, processing level, ingredients and price. Add a product from the search here, or with the "Add to compare" button on any product page.')}</p></section>
      <div class="container">
        <div class="cmp-add">
          <label for="cmp-q" class="visually-hidden">${tr('חיפוש מוצר להוספה', 'Search a product to add')}</label>
          <input id="cmp-q" type="search" autocomplete="off" placeholder="${tr('חיפוש מוצר להוספה, למשל: טחינה', 'Search a product to add, e.g. tahini')}">
          <ul id="cmp-results" class="cmp-results" role="listbox"></ul>
        </div>
        <div id="cmp-grid" class="cmp-grid" aria-live="polite"><p class="muted">${tr('טוען…', 'Loading…')}</p></div>
        <p class="muted small cmp-foot">${tr('הציון ודרגת העיבוד מחושבים אוטומטית מרשימת הרכיבים לפי מילון הרכיבים שלנו ושיטת NOVA. מידע כללי ולא ייעוץ תזונתי. המחירים הם המחירים הרגילים מקובצי המחירים של הרשתות, ואריזות בגדלים שונים לא ניתנות להשוואה ישירה לפי המחיר.', 'The score and processing level are computed automatically from the ingredient list, using our ingredient dictionary and the NOVA method. General information, not nutrition advice. Prices are the regular prices from the chains’ price files, and packages of different sizes can’t be compared directly by price.')}</p>
      </div>
    </main>`;
}

async function column(code) {
  const [cat, pr] = await Promise.all([lookupCatalog(code), lookupPrices(code)]);
  const remove = `<button class="btn btn-ghost btn-sm cmp-remove" type="button" data-c="${escapeHtml(code)}">✕ ${tr('הסרה', 'Remove')}</button>`;
  if (!cat || !cat.i) return { html: `<div class="cmp-col"><p><bdi>${escapeHtml(code)}</bdi></p><p class="muted">${tr('המוצר לא נמצא במאגר.', 'Product not found in the database.')}</p>${remove}</div>` };
  const r = analyzeLabel(cat.i, cat.n);
  const tav = r && tavScore({ items: r.items, nova: r.nova, processing: r.score, nutrition: cat.v, alcohol: r.alcohol });
  const flags = r ? redFlags(r.items, r.nova) : [];
  const price = freshPrices(pr) ? pr : null;
  const best = price && price.rows[0];
  const img = cat.ph ? `<img class="cmp-img" src="${photoSrc(escapeHtml(code))}" alt="" width="72" height="72" loading="lazy">` : '';
  const html = `<div class="cmp-col">
      <a class="cmp-head" href="#/barcode/${encodeURIComponent(code)}">${img}<h2 class="cmp-name">${escapeHtml(cat.n)}</h2></a>
      <p class="muted small">${escapeHtml([cat.b, cat.q].filter(Boolean).join(' · '))}</p>
      ${tav ? scoreGaugeHTML(tav, true) : ''}
      <dl class="cmp-stats">
        <div><dt>${tr('דרגת עיבוד', 'Processing')}</dt><dd>NOVA ${r ? r.nova.group : '?'}</dd></div>
        <div><dt>${tr('רכיבים', 'Ingredients')}</dt><dd>${r ? r.items.length : '?'}</dd></div>
        <div><dt>${tr('מחיר נמוך שמצאנו', 'Lowest price found')}</dt><dd>${best ? `<bdi dir="ltr">${shekel(best[1])}</bdi><span class="muted small cmp-where">${escapeHtml(chainName(best[0]))}, ${priceDate(price)}</span>` : `<span class="muted small">${tr('אין נתון', 'No data')}</span>`}</dd></div>
      </dl>
      ${flags.length ? `<ul class="cmp-flags">${flags.map(f => `<li>⚠️ ${escapeHtml(f)}</li>`).join('')}</ul>` : r && r.alcohol ? `<p class="muted small">${tr('משקה אלכוהולי. לפי ארגון הבריאות העולמי אין כמות אלכוהול שבטוחה לבריאות.', 'Alcoholic drink. According to the WHO there is no amount of alcohol that is safe for health.')}</p>` : `<p class="cmp-ok">✓ ${tr('לא נמצאו רכיבים שדורשים תשומת לב', 'No ingredients that need attention')}</p>`}
      ${remove}
    </div>`;
  return { html, name: cat.n, score: tav ? tav.value : null, alcohol: !!(r && r.alcohol) };
}

export async function initCmp(arg) {
  const grid = document.getElementById('cmp-grid');
  if (!grid) return;
  const here = location.hash;
  // קישור משותף קובע את הרשימה; בלי קישור משתמשים במה שנשמר במכשיר
  const fromUrl = String(arg || '').split(',').map(s => s.replace(/\D/g, '')).filter(okCode).slice(0, MAX);
  if (fromUrl.length) { try { localStorage.setItem(KEY, JSON.stringify(fromUrl)); } catch (e) { /* */ } }
  const list = fromUrl.length ? fromUrl : compareList();
  if (!fromUrl.length && list.length) { history.replaceState(null, '', `#/cmp/${list.join(',')}`); }
  if (!list.length) grid.innerHTML = emptyHTML(['lemon', 'tomato', 'avocado'], tr('עוד לא נבחרו מוצרים', 'No products chosen yet'), tr('חפשו מוצר למעלה, או לחצו „הוספה להשוואה” בדף של מוצר.', 'Search above, or tap “Add to compare” on a product page.'));
  else {
    const cols = await Promise.all(list.map(column));
    if (location.hash !== here && !location.hash.startsWith('#/cmp')) return;
    const scored = cols.filter(c => c.score != null);
    let verdict = '';
    const unscored = cols.some(c => c.alcohol);
    // משקה אלכוהולי לא מקבל ציון, ולכן אין לפי מה לקבוע מי עדיף: לא מכריזים על "מנצח"
    if (unscored) verdict = tr('יש כאן משקה אלכוהולי. הוא לא מקבל ציון, ולכן אין כאן קביעה איזה מוצר עדיף.', 'This includes an alcoholic drink. It has no score, so we don’t say which product is better.');
    else if (scored.length >= 2) {
      const top = Math.max(...scored.map(c => c.score));
      const winners = scored.filter(c => c.score === top);
      if (winners.length === scored.length) verdict = tr(`לכל המוצרים אותו ציון (${top}/100).`, `All products have the same score (${top}/100).`);
      else winners.forEach(c => { c.html = c.html.replace('<div class="cmp-col">', `<div class="cmp-col is-top"><p class="cmp-top">${tr('הציון הגבוה בהשוואה', 'Highest score here')}</p>`); });
    }
    grid.innerHTML = `${verdict ? `<p class="vs-verdict${unscored ? ' is-neutral' : ''}">${verdict}</p>` : ''}<div class="cmp-cols cmp-n${cols.length}">${cols.map(c => c.html).join('')}</div>`;
  }
  grid.addEventListener('click', e => {
    const b = e.target.closest('.cmp-remove');
    if (!b) return;
    const next = compareList().filter(x => x !== b.dataset.c);
    setList(next);
    location.hash = next.length ? `#/cmp/${next.join(',')}` : '#/cmp';
  });
  // חיפוש מוצר להוספה
  const q = document.getElementById('cmp-q'), out = document.getElementById('cmp-results');
  let timer;
  q.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      const found = q.value.trim().length > 1 ? await searchCatalog(q.value, 6) : [];
      out.innerHTML = found.map(f => `<li><button type="button" class="cmp-pick" data-c="${escapeHtml(f.c)}">${escapeHtml(f.n)}${f.b ? ` <span class="muted small">${escapeHtml(f.b)}</span>` : ''}</button></li>`).join('')
        || (q.value.trim().length > 1 ? `<li class="muted small">${tr('לא נמצא מוצר בשם הזה', 'No product by that name')}</li>` : '');
    }, 200);
  });
  out.addEventListener('click', e => {
    const b = e.target.closest('.cmp-pick');
    if (!b) return;
    let next = compareList().filter(x => x !== b.dataset.c);
    if (next.length >= MAX) next = next.slice(1);
    next.push(b.dataset.c);
    setList(next);
    location.hash = `#/cmp/${next.join(',')}`;
  });
}
