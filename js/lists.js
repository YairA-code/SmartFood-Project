// ============================================================
// Tavitly — רשימת קניות לשיתוף
// תזונאית, מאמן או בן משפחה מרכיבים רשימה מכל המאגר, מוסיפים הערות ושולחים קישור.
// כל הרשימה כתובה בתוך הקישור עצמו, אחרי ה-#. הדפדפן לא שולח את החלק הזה לשרת,
// ולכן אין אצלנו עותק שלה. הטיוטה נשמרת במכשיר בלבד (localStorage).
// ============================================================
import { lookupCatalog, searchCatalog } from './catalog.js?v=196';
import { analyzeLabel } from './widgets.js?v=196';
import { tavScore, bandName } from './score.js?v=196';
import { escapeHtml, ico, photoSrc, emptyHTML } from './utils.js?v=196';
import { tr } from './i18n.js?v=196';
import { SITE_URL } from './config.js?v=196';

const KEY = 'tavitly-list';
const MAX = 60;
const LEN = { t: 60, by: 60, note: 400, n: 80 };
const okCode = c => /^\d{7,14}$/.test(c);
const cut = (s, k) => String(s == null ? '' : s).replace(/[\u0000-\u0008\u000b-\u001f\u202a-\u202e\u2066-\u2069]/g, '').slice(0, LEN[k]);
const empty = () => ({ t: '', by: '', note: '', items: [] });

// כל רשימה, מהמכשיר או מקישור של מישהו אחר, עוברת כאן: שדות ידועים, אורך מוגבל, ברקודים תקינים, בלי כפילויות
function clean(d) {
  const seen = new Set();
  const items = (Array.isArray(d && d.items) ? d.items : [])
    .map(x => ({ c: String((x && x.c) || ''), n: cut(x && x.n, 'n') }))
    .filter(x => okCode(x.c) && !seen.has(x.c) && seen.add(x.c)).slice(0, MAX);
  return { t: cut(d && d.t, 't'), by: cut(d && d.by, 'by'), note: cut(d && d.note, 'note'), items };
}

let memo = null; // מצב פרטי: בלי localStorage הטיוטה נשמרת עד סגירת הדף
function draft() {
  try { const s = localStorage.getItem(KEY); if (s) return clean(JSON.parse(s)); } catch (e) { /* */ }
  return memo ? clean(memo) : empty();
}
function setDraft(d) {
  memo = clean(d);
  try { localStorage.setItem(KEY, JSON.stringify(memo)); } catch (e) { /* */ }
}

// ——— הקישור: JSON קצר ב-base64url ———
export function encodeList(d) {
  const c = clean(d);
  const bytes = new TextEncoder().encode(JSON.stringify([1, c.t, c.by, c.note, c.items.map(x => (x.n ? [x.c, x.n] : x.c))]));
  let bin = '';
  bytes.forEach(b => { bin += String.fromCharCode(b); });
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function decodeList(s) {
  try {
    if (!s || s.length > 60000) return null;
    const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
    const a = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(bin, ch => ch.charCodeAt(0))));
    if (!Array.isArray(a) || a[0] !== 1 || !Array.isArray(a[4])) return null;
    const d = clean({ t: a[1], by: a[2], note: a[3], items: a[4].map(x => (Array.isArray(x) ? { c: x[0], n: x[1] } : { c: x })) });
    return d.items.length ? d : null;
  } catch (e) { return null; }
}
const linkOf = d => `${SITE_URL}#/list/${encodeList(d)}`;

// ——— הכפתור בדף מוצר ———
export function listButtonHTML(code) {
  if (!okCode(code)) return '';
  const on = draft().items.some(x => x.c === code);
  return `<button class="btn btn-ghost btn-sm list-toggle" type="button" data-c="${escapeHtml(code)}" aria-pressed="${on}">${on ? ico('check') + tr('ברשימה', 'On the list') : ico('cart') + tr('הוספה לרשימה', 'Add to list')}</button>${on ? `<a class="text-link list-open" href="#/list">${tr('לרשימה', 'Open list')}</a>` : ''}`;
}
if (typeof document !== 'undefined') document.addEventListener('click', e => {
  const btn = e.target.closest && e.target.closest('.list-toggle');
  if (!btn) return;
  const c = btn.dataset.c, d = draft(), on = d.items.some(x => x.c === c);
  if (!on && d.items.length >= MAX) { btn.textContent = tr(`הרשימה מלאה (${MAX})`, `The list is full (${MAX})`); return; }
  d.items = on ? d.items.filter(x => x.c !== c) : [...d.items, { c, n: '' }];
  setDraft(d);
  const box = btn.parentElement;
  box.querySelector('.list-open')?.remove();
  btn.outerHTML = listButtonHTML(c);
  box.querySelector('.list-toggle')?.focus();
});

// ——— שורת מוצר ———
async function info(code) {
  const p = await lookupCatalog(code);
  if (!p || !p.i) return { code, name: p ? p.n : '' };
  const r = analyzeLabel(p.i, p.n);
  const sc = r && tavScore({ items: r.items, nova: r.nova, processing: r.score, nutrition: p.v, alcohol: r.alcohol });
  return { code, name: p.n, brand: p.b, ph: p.ph, nova: r && r.nova.group, score: sc && sc.value != null ? sc.value : null, band: sc && sc.value != null && sc.band ? bandName(sc.band) : '' };
}
const face = p => `
    ${p.ph ? `<img class="watch-img" src="${photoSrc(escapeHtml(p.code))}" alt="" width="56" height="56" loading="lazy" decoding="async">` : '<span class="watch-img list-noimg" aria-hidden="true"></span>'}
    <div class="list-main">
      <a class="watch-name" href="#/barcode/${encodeURIComponent(p.code)}">${escapeHtml(p.name || p.code)}</a>
      <span class="muted small">${[p.brand && escapeHtml(p.brand), p.score != null && tr(`ציון ${p.score} · ${p.band}`, `Score ${p.score} · ${p.band}`), p.nova && `<bdi>NOVA ${p.nova}</bdi>`].filter(Boolean).join(' · ') || (p.name ? '' : tr('המוצר לא נמצא במאגר', 'Not found in the database'))}</span>`;

export function renderList(arg, breadcrumb) {
  const crumbs = breadcrumb([[tr('כלים', 'Tools'), '#/tools'], [tr('רשימת קניות לשיתוף', 'Shareable shopping list')]]);
  if (arg) {
    const d = decodeList(arg);
    if (!d) return `<main class="page" id="page-content">${crumbs}<div class="container narrow"><div class="empty-note big">
        <h1 class="barcode-h">${tr('הקישור לא שלם', 'The link is incomplete')}</h1>
        <p>${tr('כנראה חלק ממנו נחתך בדרך. בקשו ממי ששלח לכם לשלוח אותו שוב.', 'Part of it was probably cut off. Ask the sender to send it again.')}</p>
        <a class="btn btn-primary" href="#/list">${tr('להכין רשימה חדשה', 'Make a new list')}</a></div></div></main>`;
    return `<main class="page list-page" id="page-content">${crumbs}
      <div class="container narrow">
        <h1 class="section-title">${escapeHtml(d.t || tr('רשימת קניות', 'Shopping list'))}</h1>
        ${d.by ? `<p class="muted">${tr('הכין/ה:', 'Made by:')} ${escapeHtml(d.by)}</p>` : ''}
        ${d.note ? `<p class="list-note">${escapeHtml(d.note)}</p>` : ''}
        <ul class="watch-list list-view" id="list-view" aria-live="polite"><li class="muted">${tr('טוען…', 'Loading…')}</li></ul>
        <div class="barcode-actions list-actions">
          <button class="btn btn-primary btn-sm" type="button" id="list-print">${tr('הדפסה', 'Print')}</button>
          <button class="btn btn-ghost btn-sm" type="button" id="list-copy">${tr('עריכת עותק שלי', 'Edit my own copy')}</button>
        </div>
        <p class="muted small">${tr('השם, ההערות ובחירת המוצרים נכתבו על ידי מי ששלח את הקישור, ולא על ידי Tavitly. הציון מחושב אצלנו מרשימת הרכיבים. זה מידע כללי ולא ייעוץ תזונתי, ובאלרגיה בודקים תמיד את האריזה.', 'The name, notes and choice of products were written by whoever sent the link, not by Tavitly. We calculate the score from the ingredient list. This is general information, not nutrition advice. With an allergy, always check the package.')}</p>
      </div></main>`;
  }
  const d = draft();
  const field = (id, k, label, ph, area) => `<div class="list-field"><label for="${id}">${label}</label>${area
    ? `<textarea id="${id}" data-k="${k}" rows="3" maxlength="${LEN[k]}" placeholder="${ph}">${escapeHtml(d[k])}</textarea>`
    : `<input id="${id}" data-k="${k}" type="text" autocomplete="off" maxlength="${LEN[k]}" placeholder="${ph}" value="${escapeHtml(d[k])}">`}</div>`;
  return `<main class="page list-page" id="page-content">${crumbs}
    <section class="page-hero"><h1>${tr('רשימת קניות לשיתוף', 'Shareable shopping list')}</h1><p>${tr('בוחרים מוצרים מכל המאגר, מוסיפים הערות ושולחים קישור. מתאים לתזונאיות, למאמנים ולמשפחה.', 'Pick products from the whole database, add notes and send a link. For dietitians, coaches and families.')}</p></section>
    <div class="container narrow">
      <div class="cmp-add">
        <label for="list-q" class="visually-hidden">${tr('חיפוש מוצר להוספה', 'Search a product to add')}</label>
        <input id="list-q" type="search" autocomplete="off" placeholder="${tr('חיפוש מוצר להוספה, למשל: טחינה', 'Search a product to add, e.g. tahini')}">
        <ul id="list-results" class="cmp-results"></ul>
      </div>
      <p id="list-status" class="muted small" role="status"></p>
      <ul class="watch-list" id="list-items"></ul>
      <div class="list-fields">
        ${field('list-t', 't', tr('שם הרשימה', 'List name'), tr('למשל: קניות לשבוע', 'e.g. Weekly shopping'))}
        ${field('list-by', 'by', tr('מי הכין (לא חובה)', 'Made by (optional)'), tr('השם שלכם או של הקליניקה', 'Your name or clinic'))}
        ${field('list-note', 'note', tr('הערה כללית (לא חובה)', 'General note (optional)'), '', true)}
      </div>
      <div class="barcode-actions list-actions" id="list-send" hidden>
        <button class="btn btn-primary" type="button" id="list-share">${ico('share')}${tr('שליחת הרשימה', 'Send the list')}</button>
        <button class="btn btn-ghost" type="button" id="list-link">${ico('link')}${tr('העתקת קישור', 'Copy link')}</button>
        <a class="btn btn-ghost" id="list-preview" href="#/list">${tr('תצוגה מקדימה', 'Preview')}</a>
        <button class="btn btn-ghost" type="button" id="list-clear">${tr('רשימה חדשה', 'New list')}</button>
      </div>
      <p class="muted small">${tr('הרשימה כתובה בתוך הקישור, ואין אצלנו עותק שלה. כל מי שמקבל את הקישור יכול לקרוא אותה, ולכן לא כותבים בה שם של מטופל או מידע רפואי. כדי לחזור לרשימה בעתיד, שמרו את הקישור.', 'The list is written inside the link, and we keep no copy. Anyone who gets the link can read it, so don’t write a patient’s name or medical details. To return to the list later, keep the link.')}</p>
    </div></main>`;
}

async function initView(arg) {
  const d = decodeList(arg), ul = document.getElementById('list-view');
  if (!d || !ul) return;
  document.getElementById('list-print').addEventListener('click', () => window.print());
  document.getElementById('list-copy').addEventListener('click', e => {
    const has = draft().items.length;
    // מחיקת טיוטה קיימת רק אחרי לחיצה שנייה
    if (has && !e.currentTarget.dataset.sure) { e.currentTarget.dataset.sure = '1'; e.currentTarget.textContent = tr('להחליף את הרשימה שכבר התחלתם?', 'Replace the list you already started?'); return; }
    setDraft(d); location.hash = '#/list';
  });
  const rows = await Promise.all(d.items.map(x => info(x.c)));
  if (!document.body.contains(ul)) return;
  ul.innerHTML = rows.map((p, i) => `<li class="watch-item list-row"><input type="checkbox" class="list-check" aria-label="${escapeHtml(tr(`לקחתי: ${p.name || p.code}`, `Got it: ${p.name || p.code}`))}">${face(p)}
      ${d.items[i].n ? `<span class="list-item-note">${escapeHtml(d.items[i].n)}</span>` : ''}</div></li>`).join('');
}

export async function initList(arg) {
  if (arg) return initView(arg);
  const ul = document.getElementById('list-items');
  if (!ul) return;
  const status = document.getElementById('list-status'), send = document.getElementById('list-send');
  const say = t => { status.textContent = t; };
  let turn = 0;
  const tools = () => {
    const d = draft();
    send.hidden = !d.items.length;
    document.getElementById('list-preview').href = `#/list/${encodeList(d)}`;
  };
  const paint = async () => {
    const mine = ++turn, d = draft();
    tools();
    if (!d.items.length) { ul.innerHTML = `<li>${emptyHTML(['carrot', 'egg', 'grapes'], tr('הרשימה עוד ריקה', 'The list is still empty'), tr('חפשו מוצר למעלה, או לחצו „הוספה לרשימה” בדף של מוצר.', 'Search above, or tap “Add to list” on a product page.'))}</li>`; return; }
    const rows = await Promise.all(d.items.map(x => info(x.c)));
    if (mine !== turn || !document.body.contains(ul)) return;
    ul.innerHTML = rows.map((p, i) => `<li class="watch-item list-row">${face(p)}
        <input class="list-n" type="text" maxlength="${LEN.n}" data-c="${p.code}" value="${escapeHtml(d.items[i].n)}" autocomplete="off" placeholder="${tr('הערה, למשל: במקום הרגילה', 'Note, e.g. instead of the usual one')}" aria-label="${escapeHtml(tr(`הערה על ${p.name || p.code}`, `Note on ${p.name || p.code}`))}"></div>
        <button class="link-btn list-x" type="button" data-c="${p.code}" aria-label="${escapeHtml(tr(`הסרה: ${p.name || p.code}`, `Remove: ${p.name || p.code}`))}">✕</button></li>`).join('');
  };
  ul.addEventListener('input', e => {
    if (!e.target.matches('.list-n')) return;
    const d = draft(), it = d.items.find(x => x.c === e.target.dataset.c);
    if (it) { it.n = e.target.value; setDraft(d); tools(); }
  });
  ul.addEventListener('click', e => {
    const b = e.target.closest('.list-x');
    if (!b) return;
    const d = draft(); d.items = d.items.filter(x => x.c !== b.dataset.c); setDraft(d); say(tr('הוסר מהרשימה', 'Removed')); paint();
  });
  document.querySelectorAll('.list-fields [data-k]').forEach(el => el.addEventListener('input', () => { const d = draft(); d[el.dataset.k] = el.value; setDraft(d); tools(); }));

  const q = document.getElementById('list-q'), out = document.getElementById('list-results');
  let timer;
  q.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      const text = q.value.trim();
      const found = text.length > 1 ? await searchCatalog(text, 8) : [];
      if (q.value.trim() !== text) return;
      out.innerHTML = found.map(f => `<li><button type="button" class="cmp-pick" data-c="${escapeHtml(f.c)}">${escapeHtml(f.n)}${f.b ? ` <span class="muted small">${escapeHtml(f.b)}</span>` : ''}</button></li>`).join('')
        || (text.length > 1 ? `<li class="muted small">${tr('לא נמצא מוצר בשם הזה', 'No product by that name')}</li>` : '');
    }, 200);
  });
  out.addEventListener('click', e => {
    const b = e.target.closest('.cmp-pick');
    if (!b) return;
    const d = draft(), c = b.dataset.c;
    if (d.items.some(x => x.c === c)) say(tr('המוצר כבר ברשימה', 'Already on the list'));
    else if (d.items.length >= MAX) say(tr(`אפשר עד ${MAX} מוצרים ברשימה`, `Up to ${MAX} products per list`));
    else { d.items.push({ c, n: '' }); setDraft(d); say(tr('נוסף לרשימה', 'Added')); paint(); }
    out.innerHTML = ''; q.value = ''; q.focus();
  });

  const copy = async () => {
    const url = linkOf(draft());
    try { await navigator.clipboard.writeText(url); say(tr('הקישור הועתק', 'Link copied')); }
    catch (e) { window.prompt(tr('העתיקו את הקישור:', 'Copy the link:'), url); }
  };
  document.getElementById('list-link').addEventListener('click', copy);
  document.getElementById('list-share').addEventListener('click', async () => {
    const d = draft(), title = d.t || tr('רשימת קניות', 'Shopping list');
    if (!navigator.share) return copy();
    try { await navigator.share({ title, text: title, url: linkOf(d) }); } catch (e) { if (e && e.name !== 'AbortError') copy(); }
  });
  document.getElementById('list-clear').addEventListener('click', e => {
    const b = e.currentTarget;
    if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = tr('למחוק הכול?', 'Delete everything?'); return; }
    setDraft(empty());
    delete b.dataset.sure; b.textContent = tr('רשימה חדשה', 'New list');
    document.querySelectorAll('.list-fields [data-k]').forEach(el => { el.value = ''; });
    say(''); paint();
  });
  await paint();
}
