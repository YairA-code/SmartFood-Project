// ============================================================
// Tavitly — המעקב שלי
// המוצרים ששמרתם (☆ שמירה), עם המחיר הנמוך ביותר שמצאנו היום ומה השתנה מאז הביקור הקודם.
// המעקב פתוח למשתמשים רשומים. משתמש מחובר מקבל את אותה רשימה בכל המכשירים, ואם ביקש, גם מייל שבועי.
// ההשוואה היא תמיד בין המחיר הנמוך ביותר שמצאנו בקובצי המחירים של הרשתות ביום אחד
// לבין אותו מחיר ביום שבו ביקרתם. מבצעים והנחות מועדון לא נכללים.
// ============================================================

import { escapeHtml, ico, emptyHTML } from './utils.js?v=201';
import { catalogArt, art } from './components.js?v=201';
import { tr } from './i18n.js?v=201';
import { savedList, loggedIn } from './account.js?v=201';
import { lookupPrices } from './catalog.js?v=201';
import { chainName, shekel, freshPrices } from './prices.js?v=201';
import { BARCODES } from './barcodes.js?v=201';
import { products } from './data.js?v=201';
import { OFF_PHOTOS } from './off-photos.js?v=201';
import { getHistory } from './personal.js?v=201';

const SEEN = 'tavitly-seen';          // {code: {p: מחיר, d: תאריך}}: מה ראיתם בביקור הקודם
const BASE = 'tavitly-seen-base';     // עותק של הביקור הקודם לכל משך הביקור הנוכחי (sessionStorage)
const read = (s, k, f) => { try { return JSON.parse(s.getItem(k)) ?? f; } catch (e) { return f; } };
const write = (s, k, v) => { try { s.setItem(k, JSON.stringify(v)); } catch (e) {} };

const ddmm = d => d.split('-').slice(1).reverse().join('.');
export const watchHref = x => (x.k.startsWith('p:') ? `#/product/${encodeURIComponent(x.k.slice(2))}` : `#/barcode/${encodeURIComponent(x.k.slice(2))}`);
const codeOf = k => (k.startsWith('b:') ? k.slice(2) : (BARCODES[k.slice(2)] || [])[0] || null);
const nameOf = x => x.n || (x.k.startsWith('p:') ? (products.find(p => p.id === x.k.slice(2)) || {}).name : '') || x.k.slice(2);

// בתחילת כל ביקור: מה שראיתם בפעם הקודמת נשמר בצד, כדי שההבדלים יוצגו לאורך כל הביקור
function baseline() {
  let base = read(sessionStorage, BASE, null);
  if (!base) { base = read(localStorage, SEEN, {}); write(sessionStorage, BASE, base); }
  return base;
}

// כל המוצרים שבמעקב, עם המחיר היום וההבדל מהביקור הקודם
export async function watchItems(limit = Infinity) {
  const base = baseline();
  const seen = read(localStorage, SEEN, {});
  const list = savedList().slice(0, limit);
  const out = await Promise.all(list.map(async x => {
    const code = codeOf(x.k);
    const p = code ? await lookupPrices(code) : null;
    const item = { k: x.k, name: nameOf(x), href: watchHref(x), code };
    if (!p || !freshPrices(p)) return item;
    const [chain, lo] = p.rows[0];
    item.price = lo; item.chain = chain; item.date = p.date; item.chains = p.rows.length;
    const was = base[code];
    if (was && was.d < p.date && Math.abs(was.p - lo) >= 0.05) { item.was = was.p; item.wasDate = was.d; }
    seen[code] = { p: lo, d: p.date };
    return item;
  }));
  // שומרים רק מוצרים שעדיין במעקב
  const keep = {};
  for (const i of out) if (i.code && seen[i.code]) keep[i.code] = seen[i.code];
  write(localStorage, SEEN, keep);
  return out;
}

function changeHTML(i) {
  if (i.was == null) return '';
  const down = i.price < i.was;
  const diff = shekel(Math.abs(i.price - i.was).toFixed(2));
  return `<span class="watch-change ${down ? 'down' : 'up'}">${down ? '▼' : '▲'} ${down ? tr(`ירד ב-${diff}`, `down ${diff}`) : tr(`עלה ב-${diff}`, `up ${diff}`)}</span>
    <span class="muted small">${tr(`מ-<bdi dir="ltr">${shekel(i.was)}</bdi> ב-<bdi dir="ltr">${ddmm(i.wasDate)}</bdi>`, `from ${shekel(i.was)} on ${ddmm(i.wasDate)}`)}</span>`;
}

// מוצר נבחר: התמונה או האיור שלו. מוצר מהמאגר: תמונת היצרן, ואם אין כזו נכנס האיור (components.js, מאזין error)
function thumb(i) {
  const p = i.k.startsWith('p:') && products.find(x => x.id === i.k.slice(2));
  if (p) return art(p, 'art-xs thumb');
  return i.code ? catalogArt(i.code, i.name, 'art-xs thumb', !OFF_PHOTOS.has(String(i.code))) : '';
}

function itemHTML(i) {
  return `<li class="watch-item">
    <div class="watch-row">
      ${thumb(i)}<a class="watch-name" href="${escapeHtml(i.href)}">${escapeHtml(i.name)}</a>
      <button class="link-btn save-toggle" type="button" data-k="${escapeHtml(i.k)}" data-name="${escapeHtml(i.name)}" aria-pressed="true" aria-label="${escapeHtml(tr(`הסרה מהמעקב: ${i.name}`, `Remove from watchlist: ${i.name}`))}">✕</button>
    </div>
    <div class="watch-row watch-info">${i.price != null
      ? `<span class="watch-price"><strong><bdi dir="ltr">${shekel(i.price)}</bdi></strong> ${tr('ב', 'at ')}${escapeHtml(chainName(i.chain))}</span>${changeHTML(i)}`
      : `<span class="muted small">${tr('אין לנו מחיר עדכני למוצר הזה', 'We have no current price for this product')}</span>`}</div>
  </li>`;
}

const priceNote = d => tr(
  `המחיר הוא המחיר הרגיל הנמוך ביותר שמצאנו בקובצי המחירים של הרשתות (${ddmm(d)}). ההשוואה היא לאותו מחיר ביום שבו ביקרתם בפעם הקודמת. לא כולל מבצעים והנחות מועדון, והמחיר בסניף שלכם עשוי להיות שונה.`,
  `The price is the lowest regular price we found in the chains’ price files (${ddmm(d)}). It is compared with the same price on the day of your previous visit. Excludes promotions and club discounts; your store’s price may differ.`);

function summaryLine(items) {
  const ch = items.filter(i => i.was != null);
  const down = ch.filter(i => i.price < i.was).length, up = ch.length - down;
  if (!ch.length) return tr('אין שינויי מחיר מאז הביקור הקודם.', 'No price changes since your last visit.');
  return [down && tr(down === 1 ? 'מוצר אחד ירד במחיר' : `${down} מוצרים ירדו במחיר`, `${down} got cheaper`), up && tr(up === 1 ? 'מוצר אחד עלה במחיר' : `${up} מוצרים עלו במחיר`, `${up} got pricier`)].filter(Boolean).join(tr(' ו', ' and ')) + tr(' מאז הביקור הקודם.', ' since your last visit.');
}

// מי שלא מחובר: המוצרים ששמר בעבר לא נמחקו, והם מחכים לו בחשבון
const gateText = n => (n
  ? tr(n === 1 ? 'המוצר ששמרתם מחכה לכם. התחברו או הירשמו בחינם כדי להמשיך לעקוב אחריו.' : `${n} המוצרים ששמרתם מחכים לכם. התחברו או הירשמו בחינם כדי להמשיך לעקוב אחריהם.`, n === 1 ? 'The product you saved is waiting. Log in or sign up free to keep following it.' : `The ${n} products you saved are waiting. Log in or sign up free to keep following them.`)
  : tr('המעקב פתוח למשתמשים רשומים. נרשמים בחינם, שומרים מוצרים ורואים מתי המחיר משתנה.', 'The watchlist is for registered users. Sign up free, save products and see when prices change.'));
const gateButtons = () => `<a class="btn btn-primary" href="#/account/signup">${tr('הרשמה', 'Sign up')}</a><a class="btn btn-ghost" href="#/account">${tr('כניסה', 'Log in')}</a>`;
const gateHTML = n => `<p>${gateText(n)}</p><div class="join-actions">${gateButtons()}</div>`;

// ——— בדף הבית ———
// מי שעוד לא שמר כלום, אבל כבר בדק מוצרים, מקבל הזמנה לשמור אותם
export async function fillHomeWatch() {
  const slot = document.getElementById('watch-home');
  if (!slot) return;
  const saved = savedList();
  if (saved.length && !loggedIn()) {
    slot.innerHTML = `<div class="watch-box"><h2 class="section-title">${tr('המעקב שלי', 'My watchlist')}</h2>${gateHTML(saved.length)}</div>`;
    slot.hidden = false;
    return;
  }
  if (!saved.length) {
    const recent = getHistory().filter(h => h.code).slice(0, 3);
    if (!recent.length) return;
    slot.innerHTML = `<div class="watch-box">
      <h2 class="section-title">${tr('לעקוב אחרי המחירים?', 'Track the prices?')}</h2>
      <p>${tr('שמרו מוצרים שאתם קונים, ונראה לכם כאן בכל ביקור איפה הם הכי זולים ומה השתנה.', 'Save products you buy, and every visit we’ll show you here where they’re cheapest and what changed.')}</p>
      <ul class="watch-list">${recent.map(h => `<li class="watch-item"><div class="watch-row">${thumb({ k: h.id ? `p:${h.id}` : `b:${h.code}`, code: h.code, name: h.name || "" })}<a class="watch-name" href="#/barcode/${encodeURIComponent(h.code)}">${escapeHtml(h.name || h.code)}</a><button class="btn btn-ghost btn-sm save-toggle" type="button" data-k="${escapeHtml(h.id ? 'p:' + h.id : 'b:' + h.code)}" data-name="${escapeHtml(h.name || '')}" aria-pressed="false">${ico('star')}${tr('שמירה', 'Save')}</button></div></li>`).join('')}</ul>
    </div>`;
    slot.hidden = false;
    return;
  }
  const items = await watchItems(6);
  if (!document.body.contains(slot)) return;
  const dated = items.find(i => i.date);
  slot.innerHTML = `<div class="watch-box">
    <div class="section-head start rail-head"><h2 class="section-title">${tr('המעקב שלי', 'My watchlist')}</h2><a class="text-link" href="#/watch">${tr(`לכל ${saved.length} המוצרים`, `All ${saved.length} products`)}</a></div>
    ${dated ? `<p class="watch-summary">${summaryLine(items)}</p>` : ''}
    <ul class="watch-list">${items.map(itemHTML).join('')}</ul>
    ${dated ? `<p class="muted small">${priceNote(dated.date)}</p>` : ''}
  </div>`;
  slot.hidden = false;
}

// ——— דף המעקב המלא ———
export function renderWatch(crumb) {
  return `<main class="page" id="page-content">${crumb([[tr('המעקב שלי', 'My watchlist')]])}
    <section class="page-hero">
      <h1>${tr('המעקב שלי', 'My watchlist')}</h1>
      <p>${tr('המוצרים ששמרתם, עם המחיר הנמוך ביותר שמצאנו היום ומה השתנה מאז הביקור הקודם.', 'The products you saved, with the lowest price we found today and what changed since your last visit.')}</p>
    </section>
    <section class="container narrow">
      <div id="watch-full"><p class="muted">${tr('טוענים מחירים…', 'Loading prices…')}</p></div>
    </section></main>`;
}

export async function initWatch() {
  const box = document.getElementById('watch-full');
  if (!box) return;
  if (!loggedIn()) {
    const n = savedList().length;
    box.innerHTML = emptyHTML(['cheese_wedge', 'glass_of_milk', 'bread'], n ? tr('המוצרים שלכם מחכים', 'Your products are waiting') : tr('המקום למוצרים שאתם קונים', 'A place for the products you buy'), gateText(n), gateButtons());
    return;
  }
  if (!savedList().length) {
    box.innerHTML = emptyHTML(['cheese_wedge', 'glass_of_milk', 'bread'], tr('עוד לא שמרתם מוצרים', 'Nothing saved yet'), tr('בכל דף מוצר יש כפתור „שמירה”, והמוצר יופיע כאן עם המחיר שלו.', 'Every product page has a “Save” button, and the product will show up here with its price.'), `<a class="btn btn-primary" href="#/scan">${ico('scan')}${tr('לסריקת ברקוד', 'Scan a barcode')}</a><a class="btn btn-ghost" href="#/products">${tr('לכל המוצרים', 'All products')}</a>`);
    return;
  }
  const items = await watchItems();
  if (!document.body.contains(box)) return;
  const dated = items.find(i => i.date);
  const total = items.filter(i => i.price != null).reduce((s, i) => s + i.price, 0);
  box.innerHTML = `
    ${dated ? `<p class="watch-summary">${summaryLine(items)}</p>` : ''}
    <ul class="watch-list">${items.map(itemHTML).join('')}</ul>
    ${dated && total ? `<p class="watch-total">${tr('סכום המחירים הנמוכים של המוצרים שיש להם מחיר:', 'Sum of the lowest prices of the products that have one:')} <strong><bdi dir="ltr">${shekel(total.toFixed(2))}</bdi></strong>. ${tr('כל מוצר במחיר הנמוך שלו, לפעמים ברשתות שונות.', 'Each product at its own lowest price, sometimes at different chains.')}</p>` : ''}
    ${dated ? `<p class="muted small">${priceNote(dated.date)}</p>` : ''}
    ${loggedIn() ? `<p class="small"><a href="#/account">${tr('מייל על שינויים: בהגדרות החשבון', 'Change emails: in your account settings')}</a></p>` : `<p class="small"><a href="#/account/signup">${tr('הירשמו', 'Sign up')}</a> ${tr('כדי לקבל את הרשימה בכל מכשיר, ועדכון שבועי במייל אם תרצו.', 'to get the list on every device, plus a weekly email if you like.')}</p>`}`;
}
