// ============================================================
// Tavitly — חשבון משתמש (Supabase)
// ההרשמה והכניסה נעשות מול Supabase Auth: הסיסמה נשלחת רק לשם ונשמרת שם
// מוצפנת (hash). בדפדפן נשמר רק מפתח כניסה זמני (access token לשעה + refresh token).
// המפתח שבקובץ הוא המפתח הציבורי (publishable), שבנוי להיות גלוי. ההגנה על
// הנתונים היא בכללי Row Level Security בטבלאות: כל משתמש קורא וכותב רק את השורה שלו.
// הסריקה וכל הכלים פתוחים לכולם. משתמש מחובר מקבל בנוסף:
// מוצרים שמורים, וסנכרון של הסל, ההעדפות וההיסטוריה בין מכשירים.
// ============================================================

import { escapeHtml, ico } from './utils.js?v=194';
import { tr } from './i18n.js?v=194';
import { plateHTML } from './plate.js?v=194';

import { SITE_URL as SITE, API_URL as SB_URL, API_KEY as SB_KEY } from './config.js?v=194';
const SESSION = 'tavitly-session';
const SAVED = 'tavitly-saved';
const DIGEST = 'tavitly-digest'; // [{on, at, f}]: מייל על שינויים במוצרים (הבחירה האחרונה גוברת). f: 'c' = כשיש שינוי, בלי f = הסכמה ישנה למייל שבועי
const NEWS = 'tavitly-news';     // [{on, at}]: הסכמה מפורשת לחדשות ותוכן פרסומי במייל
const PENDING = 'tavitly-pending'; // {k, n, back, at}: מוצר שביקשו לשמור לפני ההרשמה
const SYNC_KEYS = ['smart-food-avoid', 'smart-food-history', 'smart-food-basket', SAVED, DIGEST, NEWS];
const SAVED_MAX = 200;

const read = (k, f) => { try { return JSON.parse(localStorage.getItem(k)) ?? f; } catch (e) { return f; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
const remove = k => { try { localStorage.removeItem(k); } catch (e) {} };
const redirect = () => (location.origin.startsWith('http://localhost') ? location.origin + location.pathname : SITE);

// ——— בקשות ל-Supabase ———
async function api(path, { method = 'GET', body, token, prefer } = {}) {
  const headers = { apikey: SB_KEY, 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (prefer) headers.Prefer = prefer;
  const res = await fetch(SB_URL + path, { method, headers, body: body ? JSON.stringify(body) : undefined, credentials: 'omit', referrerPolicy: 'no-referrer' });
  let data = null;
  try { data = await res.json(); } catch (e) {}
  if (!res.ok) {
    const err = new Error((data && (data.msg || data.message || data.error_description || data.error)) || `HTTP ${res.status}`);
    err.status = res.status; err.code = data && (data.error_code || data.code);
    throw err;
  }
  return data;
}

// ——— סשן ———
export const session = () => read(SESSION, null);
export const loggedIn = () => !!session();
function keep(d) {
  if (!d || !d.access_token) return null;
  const s = { access_token: d.access_token, refresh_token: d.refresh_token, expires_at: d.expires_at || Math.floor(Date.now() / 1000) + (d.expires_in || 3600), user: { id: d.user && d.user.id, email: d.user && d.user.email } };
  write(SESSION, s);
  return s;
}
async function token() {
  const s = session();
  if (!s) return null;
  if (s.expires_at - 60 > Date.now() / 1000) return s.access_token;
  try { return keep(await api('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: s.refresh_token } })).access_token; }
  catch (e) { if (e.status === 400 || e.status === 401) remove(SESSION); return null; }
}

// קישור מהמייל (אישור הרשמה / איפוס סיסמה) חוזר עם הטוקנים אחרי ה-#
export function handleAuthRedirect() {
  const h = location.hash || '';
  if (!/^#(access_token|error)=/.test(h)) return false;
  const p = new URLSearchParams(h.slice(1));
  if (p.get('access_token')) {
    keep({ access_token: p.get('access_token'), refresh_token: p.get('refresh_token'), expires_at: Number(p.get('expires_at')) || 0, expires_in: Number(p.get('expires_in')) || 3600, user: {} });
    const type = p.get('type');
    history.replaceState(null, '', location.pathname + location.search + (type === 'recovery' ? '#/account/reset' : '#/account/welcome'));
    fillUser().then(u => { if (type !== 'recovery') applyWant(u && u.user_metadata && u.user_metadata.want); return pullAndMerge(); });
  } else {
    history.replaceState(null, '', location.pathname + location.search + '#/account/expired');
  }
  return true;
}
async function fillUser() {
  const t = await token();
  if (!t) return;
  try {
    const u = await api('/auth/v1/user', { token: t });
    const s = session();
    if (s) { s.user = { id: u.id, email: u.email }; write(SESSION, s); }
    return u;
  } catch (e) {}
}

// ——— בדיקות קלט ———
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export function normPhone(v) {
  let p = String(v || '').replace(/[\s\-()]/g, '');
  if (p.startsWith('+972')) p = '0' + p.slice(4);
  else if (p.startsWith('972')) p = '0' + p.slice(3);
  return p;
}
const goodPhone = p => /^05\d{8}$/.test(p);
const goodPassword = p => p.length >= 8 && /[A-Za-z]/.test(p) && /\d/.test(p);

function message(e) {
  const m = String(e && e.message || '');
  if (/database error saving new user/i.test(m)) return tr('מספר הטלפון הזה כבר רשום, או שהוא לא תקין.', 'This phone number is already registered, or it isn’t valid.');
  if (/already registered|already been registered|user_already_exists/i.test(m) || e.code === 'user_already_exists') return tr('המייל הזה כבר רשום. אפשר להתחבר, ואם שכחתם את הסיסמה לחצו על "שכחתי סיסמה".', 'This email is already registered. Log in, or click "Forgot password" if you don’t remember it.');
  if (/invalid login credentials/i.test(m)) return tr('המייל או הסיסמה לא נכונים.', 'Wrong email or password.');
  if (/email not confirmed/i.test(m)) return tr('צריך קודם לאשר את המייל: חפשו אצלכם מייל מ-Tavitly (אם אין, בדקו גם בספאם) ולחצו על הקישור.', 'Please confirm your email first: look for an email from Tavitly (check spam too) and click the link.');
  if (/rate limit|too many|security purposes/i.test(m) || e.status === 429) return tr('יותר מדי ניסיונות. נסו שוב בעוד כמה דקות.', 'Too many attempts. Try again in a few minutes.');
  if (/different from the old|same_password/i.test(m) || e.code === 'same_password') return tr('הסיסמה החדשה צריכה להיות שונה מהנוכחית.', 'The new password must be different from the current one.');
  if (/weak|password/i.test(m)) return tr('הסיסמה חלשה מדי: לפחות 8 תווים, עם אותיות וספרות.', 'The password is too weak: at least 8 characters, with letters and digits.');
  // שליחת המייל נכשלה (למשל המכסה היומית של שירות המיילים נגמרה): אומרים את זה בכנות ונותנים דרך לקבל עזרה
  if (/error sending|sending .*email|smtp/i.test(m) || (e.status >= 500 && /mail/i.test(m))) return tr('לא הצלחנו לשלוח את המייל כרגע. נסו שוב בעוד שעה, או כתבו לנו ל-info@tavitly.co.il ונעזור.', "We couldn't send the email right now. Try again in an hour, or write to info@tavitly.co.il and we'll help.");
  if (/failed to fetch|network/i.test(m)) return tr('אין חיבור לרשת. נסו שוב.', 'No network connection. Try again.');
  return tr('משהו השתבש. נסו שוב.', 'Something went wrong. Try again.');
}

// ——— פעולות ———
async function signUp(email, phone, password, want) {
  const d = await api(`/auth/v1/signup?redirect_to=${encodeURIComponent(redirect())}`, { method: 'POST', body: { email, password, data: { phone, want } } });
  // מייל שכבר רשום: Supabase מחזיר משתמש בלי זהויות, כדי לא לחשוף מי רשום
  if (d && d.user && Array.isArray(d.user.identities) && !d.user.identities.length) return 'exists';
  if (d && d.identities && !d.identities.length) return 'exists';
  if (d && d.access_token) { keep(d); return 'in'; }
  return 'confirm';
}
async function signIn(email, password) {
  keep(await api('/auth/v1/token?grant_type=password', { method: 'POST', body: { email, password } }));
  await pullAndMerge();
}
async function recover(email) {
  await api(`/auth/v1/recover?redirect_to=${encodeURIComponent(redirect())}`, { method: 'POST', body: { email } });
}
async function setPassword(password) {
  await api('/auth/v1/user', { method: 'PUT', token: await token(), body: { password } });
}
// שינוי סיסמה: קודם מוודאים את הסיסמה הנוכחית (כניסה מחדש), ורק אז מעדכנים
async function changePassword(current, next) {
  if (!(session().user || {}).email) await fillUser();
  const email = (session().user || {}).email;
  try { keep(await api('/auth/v1/token?grant_type=password', { method: 'POST', body: { email, password: current } })); }
  catch (e) { if (/invalid login credentials/i.test(e.message)) { const x = new Error('wrong current'); x.wrongCurrent = true; throw x; } throw e; }
  await setPassword(next);
}
async function signOut() {
  clearTimeout(pushTimer);
  const stored = await push();
  const t = await token();
  if (t) { try { await api('/auth/v1/logout', { method: 'POST', token: t }); } catch (e) {} }
  remove(SESSION);
  // מחשב משותף: ההסכמות למייל והמוצרים השמורים שייכים לחשבון, ולא עוברים למי שיתחבר אחר כך
  remove(DIGEST); remove(NEWS); remove(PENDING);
  if (stored) remove(SAVED);
}
async function deleteAccount() {
  await api('/rest/v1/rpc/delete_my_account', { method: 'POST', token: await token(), body: {} });
  remove(SESSION); remove(SAVED); remove(DIGEST); remove(NEWS); remove(PENDING);
}
async function profile() {
  const rows = await api('/rest/v1/profiles?select=phone', { token: await token() });
  return rows && rows[0];
}

// ——— סנכרון בין מכשירים ———
const byKey = (list, key) => { const m = new Map(); for (const x of list) if (x && x[key] != null && !m.has(x[key])) m.set(x[key], x); return [...m.values()]; };
function merge(key, local, cloud) {
  local = Array.isArray(local) ? local : []; cloud = Array.isArray(cloud) ? cloud : [];
  if (key === 'smart-food-history') return byKey([...local, ...cloud].sort((a, b) => (b.at || 0) - (a.at || 0)), 'code').slice(0, 20);
  if (key === DIGEST || key === NEWS) return [...local, ...cloud].filter(x => x && typeof x.on === 'boolean').sort((a, b) => (b.at || 0) - (a.at || 0)).slice(0, 1);
  if (key === SAVED) return byKey([...local, ...cloud].sort((a, b) => (b.at || 0) - (a.at || 0)), 'k').slice(0, SAVED_MAX);
  return [...new Set([...local, ...cloud])];
}
// מה שנבחר בטופס ההרשמה נשמר גם בחשבון, כדי שיעבוד כשמאשרים את המייל במכשיר או בדפדפן אחר
function applyWant(w) {
  if (!w || typeof w !== 'object') return;
  const at = Number(w.at) || Date.now();
  if (w.d === 1) write(DIGEST, merge(DIGEST, read(DIGEST, []), [{ on: true, at, f: 'c' }]));
  if (w.w === 1) write(NEWS, merge(NEWS, read(NEWS, []), [{ on: true, at }]));
  if (Array.isArray(w.s)) addSaved(w.s[0], w.s[1]);
}
const okKey = k => /^(p:[a-z0-9_]{1,60}|b:\d{7,14})$/.test(String(k || ''));
function addSaved(k, n) {
  const list = savedList();
  if (!okKey(k) || list.some(x => x.k === k)) return;
  write(SAVED, [{ k, n: String(n || '').slice(0, 120), at: Date.now() }, ...list].slice(0, SAVED_MAX));
}
// המוצר שביקשו לשמור לפני ההתחברות נשמר עכשיו, וחוזרים לדף שלו
function applyPending() {
  const p = read(PENDING, null);
  remove(PENDING);
  if (!p || !okKey(p.k) || Date.now() - (p.at || 0) > 7 * 864e5) return '';
  addSaved(p.k, p.n);
  return /^#\/(product|barcode)\//.test(p.back || '') ? p.back : '#/watch';
}
async function pullAndMerge() {
  const t = await token();
  if (!t) return;
  const back = applyPending();
  if (back) { try { sessionStorage.setItem('tavitly-just-saved', '1'); } catch (e) {} if (location.hash !== back) location.hash = back; }
  try {
    const rows = await api('/rest/v1/user_data?select=data', { token: t });
    const cloud = (rows && rows[0] && rows[0].data) || {};
    let changed = false;
    for (const k of SYNC_KEYS) {
      const before = JSON.stringify(read(k, []));
      const after = merge(k, read(k, []), cloud[k]);
      if (JSON.stringify(after) !== before) { write(k, after); changed = true; }
    }
    await push();
    // הסל נטען לזיכרון בתחילת הביקור: אחרי מיזוג מרעננים פעם אחת
    if (changed && !sessionStorage.getItem('tavitly-merged')) { sessionStorage.setItem('tavitly-merged', '1'); location.reload(); return; }
  } catch (e) {}
  if (back) justSaved();
}
let pushTimer = null;
async function push() {
  const t = await token();
  const s = session();
  if (!t || !s || !s.user || !s.user.id) return;
  const data = {};
  for (const k of SYNC_KEYS) data[k] = read(k, []);
  try { await api(`/rest/v1/user_data?user_id=eq.${encodeURIComponent(s.user.id)}`, { method: 'PATCH', token: t, body: { data, updated_at: new Date().toISOString() }, prefer: 'return=minimal' }); return true; } catch (e) { return false; }
}
// כל שמירה של סל, העדפות, היסטוריה או מוצרים שמורים נשלחת לחשבון (אחרי 2 שניות שקט)
(function watch() {
  try {
    const orig = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      orig.call(this, k, v);
      if (this === window.localStorage && SYNC_KEYS.includes(k) && loggedIn()) { clearTimeout(pushTimer); pushTimer = setTimeout(push, 2000); }
    };
  } catch (e) {}
})();

// ——— מוצרים שמורים: רק למשתמשים רשומים. מה שנשמר בדפדפן לפני כן לא נמחק, ועובר לחשבון בכניסה ———
export const savedList = () => read(SAVED, []);
const isSaved = k => savedList().some(x => x.k === k);
// k: "p:<id>" למוצר נבחר, "b:<barcode>" למוצר מברקוד
export function saveButtonHTML(k, name) {
  const on = isSaved(k);
  return `<button class="btn btn-ghost btn-sm save-toggle" type="button" data-k="${escapeHtml(k)}" data-name="${escapeHtml(name)}" aria-pressed="${on}">${on ? ico('starFill') + tr('שמור', 'Saved') : ico('star') + tr('שמירה', 'Save')}</button>`;
}
document.addEventListener('click', e => {
  const btn = e.target.closest && e.target.closest('.save-toggle');
  if (!btn) return;
  const k = btn.dataset.k;
  let list = savedList();
  if (!loggedIn() && !list.some(x => x.k === k)) { askToJoin(k, String(btn.dataset.name || '')); return; }
  if (list.some(x => x.k === k)) list = list.filter(x => x.k !== k);
  else list = [{ k, n: String(btn.dataset.name || '').slice(0, 120), at: Date.now() }, ...list].slice(0, SAVED_MAX);
  write(SAVED, list);
  const on = list.some(x => x.k === k);
  btn.setAttribute('aria-pressed', String(on));
  if (btn.textContent.trim() !== '✕') btn.innerHTML = on ? ico('starFill') + tr('שמור', 'Saved') : ico('star') + tr('שמירה', 'Save');
  if (on && !btn.closest('.watch-list')) justSaved();
  if (!on && btn.closest('.watch-item')) btn.closest('.watch-item').remove();
});
function toast(text) {
  let t = document.getElementById('save-toast');
  if (!t) { t = document.createElement('a'); t.id = 'save-toast'; t.className = 'save-toast'; t.href = '#/watch'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
  t.textContent = '⭐ ' + text; t.classList.add('show');
  clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 4000);
}
// אחרי שמירה: אישור קצר, ובפעם הראשונה שאלה אחת אם לשלוח מייל על שינויים
function justSaved() {
  try { sessionStorage.removeItem('tavitly-just-saved'); } catch (e) {}
  if (!read(DIGEST, []).length) return askAboutEmail();
  toast(tr('נשמר. תמצאו אותו ב„המעקב שלי”, עם המחיר הנמוך ביותר שמצאנו.', 'Saved. You’ll find it in “My watchlist”, with the lowest price we found.'));
}

// ——— חלונית קטנה: הזמנה להירשם, או שאלה על המייל ———
function sheet(html, onClick, icon = 'star') {
  document.getElementById('join-sheet')?.remove();
  const d = document.createElement('dialog');
  if (!d.showModal) return false; // דפדפן ישן מאוד
  d.id = 'join-sheet'; d.className = 'join-sheet'; d.setAttribute('aria-labelledby', 'join-title');
  d.innerHTML = `<div class="join-in"><span class="auth-solo-ico">${ico(icon)}</span>${html}</div>`; // לחיצה על המסגרת עצמה היא לחיצה על הרקע
  d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-close]')) d.close(); else onClick(e, d); });
  d.addEventListener('close', () => d.remove());
  document.body.appendChild(d);
  d.showModal();
  return true;
}
function askToJoin(k, n) {
  write(PENDING, { k, n: n.slice(0, 120), back: location.hash, at: Date.now() });
  const ok = sheet(`
    <h2 id="join-title">${tr('כדי לעקוב אחרי המוצר צריך חשבון', 'You need an account to follow a product')}</h2>
    <p>${tr('ההרשמה בחינם. אחריה נשמור את המוצר, ותוכלו לקבל מייל כשהמחיר או הרכיבים שלו משתנים.', 'It’s free. We’ll then save the product, and you can get an email when its price or ingredients change.')}</p>
    <div class="join-actions"><a class="btn btn-primary" href="#/account/signup" data-go>${tr('הרשמה', 'Sign up')}</a><a class="btn btn-ghost" href="#/account" data-go>${tr('יש לי חשבון', 'I have an account')}</a></div>
    <button class="link-btn" type="button" data-close>${tr('לא עכשיו', 'Not now')}</button>`,
  (e, d) => { if (e.target.closest('[data-go]')) { d.dataset.go = '1'; d.close(); } });
  // מי שבחר „לא עכשיו”: המוצר לא יישמר מעצמו בכניסה הבאה
  document.getElementById('join-sheet')?.addEventListener('close', e => { if (!e.target.dataset.go) remove(PENDING); });
  if (!ok) location.hash = '#/account/signup';
}
function askAboutEmail() {
  sheet(`
    <h2 id="join-title">${tr('המוצר נשמר. לשלוח מייל כשהוא משתנה?', 'Saved. Email you when it changes?')}</h2>
    <p>${tr('נכתוב כשהמחיר או רשימת הרכיבים של מוצר ששמרתם או שבסל שלכם משתנים, לכל היותר פעם ב-3 ימים. אפשר להפסיק בלחיצה.', 'We’ll write when the price or ingredient list of a saved or basket product changes, at most once every 3 days. Stop with one click.')}</p>
    <div class="join-actions"><button class="btn btn-primary" type="button" data-mail="1">${tr('כן, שלחו לי', 'Yes, email me')}</button><button class="btn btn-ghost" type="button" data-mail="0">${tr('לא, תודה', 'No, thanks')}</button></div>`,
  (e, d) => { const b = e.target.closest('[data-mail]'); if (!b) return; setDigest(b.dataset.mail === '1'); d.close(); }, 'mail');
}
const setDigest = on => write(DIGEST, [{ on, at: Date.now(), f: 'c' }]);

// שורת הזמנה עדינה במקומות שבהם חשבון באמת עוזר. לא מוצגת למי שמחובר
export const joinLine = text => (loggedIn() ? '' : `<p class="join-line small">${text} <a href="#/account/signup">${tr('להרשמה בחינם', 'Sign up free')}</a></p>`);
// כרטיס חד-פעמי למי שכבר בדק כמה מוצרים. מי שסגר אותו לא יראה אותו שוב
const CARD_OFF = 'tavitly-join-off';
export function joinCard(seen) {
  if (loggedIn() || seen < 5 || read(CARD_OFF, 0)) return '';
  return `<aside class="join-card"><button class="link-btn" type="button" id="join-card-x" aria-label="${tr('סגירה', 'Close')}">✕</button>
    <strong>${tr(`כבר בדקתם ${seen} מוצרים`, `You’ve checked ${seen} products`)}</strong>
    <p>${tr('עם חשבון חינמי ההיסטוריה וההעדפות נשמרות בכל מכשיר, ואפשר לעקוב אחרי מוצרים.', 'With a free account your history and preferences are kept on every device, and you can follow products.')}</p>
    <a class="btn btn-ghost btn-sm" href="#/account/signup">${tr('הרשמה', 'Sign up')}</a></aside>`;
}
document.addEventListener('click', e => { if (e.target.closest && e.target.closest('#join-card-x')) { write(CARD_OFF, 1); e.target.closest('.join-card').remove(); } });

export const newsOn = () => !!(read(NEWS, [])[0] || {}).on;
export const digestOn = () => !!(read(DIGEST, [])[0] || {}).on;

// ——— דף החשבון ———
export function accountIconHTML() {
  return `<a href="#/account" class="icon-btn account-btn" id="account-btn" aria-label="${loggedIn() ? tr('החשבון שלי', 'My account') : tr('כניסה או הרשמה', 'Log in or sign up')}"><svg class="hdr-svg" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 20c1.5-4 4.5-6 8-6s6.5 2 8 6"/></svg>${loggedIn() ? '<span class="account-dot" aria-hidden="true"></span>' : ''}</a>`;
}

const NEWS_TEXT = tr('שלחו לי במייל חדשות מ-Tavitly, כולל תוכן פרסומי. אפשר להפסיק בכל רגע', 'Email me Tavitly news, including promotional content. I can stop at any time');
// [אייקון, כותרת, הסבר]
const PERKS = [
  ['star', tr('עוקבים אחרי מוצרים', 'Follow products'), tr('ורואים את המחירים שלהם בכל מכשיר', 'and see their prices on every device')],
  ['mail', tr('מייל כשמשהו משתנה', 'An email when something changes'), tr('במחיר או ברכיבים של מוצר שלכם, ורק אם תרצו', 'in the price or ingredients of your products, only if you like')],
  ['devices', tr('הכול עובר איתכם', 'Everything comes with you'), tr('הסל, ההעדפות וההיסטוריה, בטלפון ובמחשב', 'basket, preferences and history, on phone and computer')],
];
const perksHTML = () => `<ul class="auth-perks">${PERKS.map(([i, t, d]) => `<li><span class="ap-ico">${ico(i)}</span><span><strong>${t}</strong> ${d}</span></li>`).join('')}</ul>`;

// שדה עם אייקון. בסיסמה: כפתור הצגה. המייל, הטלפון והסיסמה נכתבים משמאל לימין בשתי השפות
const field = (id, icon, label, attrs) => {
  const pw = attrs.includes('type="password"');
  return `<div class="f"><label for="${id}">${label}</label>
    <span class="f-box" dir="ltr">${ico(icon)}<input id="${id}" ${attrs} required dir="ltr">${pw
      ? `<button class="f-eye" type="button" aria-pressed="false" aria-label="${tr('הצגת הסיסמה', 'Show password')}">${ico('eye')}${ico('eyeOff')}</button>` : ''}</span></div>`;
};
const rulesHTML = id => `<ul class="pw-rules" id="${id}" aria-label="${tr('הסיסמה צריכה', 'The password needs')}">
  <li data-r="len">${ico('check')}${tr('8 תווים לפחות', 'At least 8 characters')}</li><li data-r="abc">${ico('check')}${tr('אות באנגלית', 'An English letter')}</li><li data-r="num">${ico('check')}${tr('ספרה', 'A digit')}</li></ul>`;

// הודעה בודדת: אישור, קישור שפג, סיסמה חדשה
const solo = (icon, title, inner) => `<div class="auth-solo"><span class="auth-solo-ico">${ico(icon)}</span><h1>${title}</h1>${inner}</div>`;

export function renderAccount(sub = '', crumb) {
  const head = crumb ? crumb([[tr('החשבון שלי', 'My account')]]) : '';
  const wrap = (inner, cls = '') => `<main class="page" id="page-content">${head}<section class="container account-page ${cls}">${inner}</section></main>`;
  if (sub === 'unsubscribed') return wrap(solo('mail', `${tr('המייל על שינויים הופסק', 'Change emails are off')}`, `<p>${tr('לא נשלח לכם יותר מיילים על שינויים במוצרים. המוצרים השמורים נשארים במעקב באתר, ואפשר להפעיל את המייל מחדש בכל רגע בדף החשבון.', 'We won’t email you about product changes anymore. Your saved products stay in the watchlist on the site, and you can turn the email back on any time in your account page.')}</p><a class="btn btn-primary" href="#/watch">⭐ ${tr('למעקב שלי', 'My watchlist')}</a>`));
  if (sub === 'expired') return wrap(solo('link', `${tr('הקישור פג תוקף', 'The link has expired')}`, `<p>${tr('הקישור מהמייל כבר לא בתוקף. אפשר להתחבר או לבקש קישור חדש.', 'The email link is no longer valid. You can log in or request a new link.')}</p><a class="btn btn-primary" href="#/account">${tr('לכניסה', 'Log in')}</a>`));
  if (sub === 'reset' && loggedIn()) return wrap(solo('lock', tr('בחירת סיסמה חדשה', 'Choose a new password'), `
    <form class="account-form" id="reset-form" novalidate>
      ${field('reset-pw', 'lock', tr('סיסמה חדשה', 'New password'), 'type="password" name="password" autocomplete="new-password" minlength="8" aria-describedby="reset-rules" data-rules="reset-rules"')}
      ${rulesHTML('reset-rules')}
      <button class="btn btn-primary btn-wide" type="submit">${tr('שמירה', 'Save')}</button>
      <p class="account-msg" role="status" aria-live="polite"></p>
    </form>`));
  if (loggedIn()) {
    const s = session();
    const saved = savedList();
    const mail = (s.user && s.user.email) || '';
    const tile = (href, icon, label, note) => `<a class="acc-tile" href="${href}"><span class="ap-ico">${ico(icon)}</span><strong>${label}</strong><span>${note}</span></a>`;
    const toggle = (id, on, text) => `<label class="acc-switch"><span>${text}</span><input type="checkbox" role="switch" id="${id}" ${on ? 'checked' : ''}></label>`;
    return wrap(`
      ${sub === 'welcome' ? `<p class="account-welcome" role="status">${ico('check')}${tr('המייל אושר ואתם מחוברים. ברוכים הבאים!', 'Your email is confirmed and you’re logged in. Welcome!')}</p>` : ''}
      <div class="acc-head">
        <span class="acc-face" id="account-face" aria-hidden="true">${escapeHtml(mail.slice(0, 1).toUpperCase() || 'T')}</span>
        <div><h1>${tr('החשבון שלי', 'My account')}</h1>
          <p><bdi id="account-email">${escapeHtml(mail || '…')}</bdi></p>
          <p><span class="visually-hidden">${tr('טלפון:', 'Phone:')}</span> <bdi id="account-phone">…</bdi></p></div>
      </div>
      <nav class="acc-tiles" aria-label="${tr('הדברים שלי', 'My things')}">
        ${tile('#/watch', 'star', tr('המעקב שלי', 'My watchlist'), saved.length ? tr(saved.length === 1 ? 'מוצר אחד שמור' : `${saved.length} מוצרים שמורים`, `${saved.length} saved`) : tr('עוד לא שמרתם מוצרים', 'Nothing saved yet'))}
        ${tile('#/basket', 'cart', tr('הסל שלי', 'My basket'), tr('ציון לכל הסל והצעות להחלפה', 'A score for the whole basket'))}
        ${tile('#/prefs', 'sliders', tr('ההעדפות שלי', 'My preferences'), tr('ממה אתם מעדיפים להימנע', 'What you prefer to avoid'))}
        ${tile('#/list', 'list', tr('רשימת קניות', 'Shopping list'), tr('בוחרים מוצרים ושולחים קישור', 'Pick products and send a link'))}
      </nav>
      <p class="muted small acc-sync">${ico('devices')}${tr('הסל, ההעדפות וההיסטוריה מסונכרנים לחשבון.', 'Your basket, preferences and history are synced to your account.')}</p>
      <div class="account-card">
        <h2>${tr('מיילים מאיתנו', 'Emails from us')}</h2>
        ${toggle('digest-toggle', digestOn(), tr('שלחו לי מייל כשהמחיר או רשימת הרכיבים של מוצר ששמרתי או שבסל שלי משתנים, לכל היותר פעם ב-3 ימים', 'Email me when the price or ingredient list of a product I saved or put in my basket changes, at most once every 3 days'))}
        <p class="muted small">${tr('בכל מייל יש קישור להפסקה בלחיצה אחת. בלי פרסומות, ולא נשלח מייל כשאין שינוי.', 'Every email has a one-click unsubscribe link. No ads, and no email when nothing changed.')}</p>
        ${toggle('news-toggle', newsOn(), NEWS_TEXT)}
        <p class="account-msg" id="account-msg-main" role="status" aria-live="polite"></p>
      </div>
      <details class="account-card account-pass">
        <summary>${ico('lock')}${tr('שינוי סיסמה', 'Change password')}</summary>
        <form class="account-form" id="pass-form" novalidate>
          ${field('pass-now', 'lock', tr('סיסמה נוכחית', 'Current password'), 'type="password" name="current" autocomplete="current-password"')}
          ${field('pass-new', 'lock', tr('סיסמה חדשה', 'New password'), 'type="password" name="password" autocomplete="new-password" minlength="8" aria-describedby="pass-rules" data-rules="pass-rules"')}
          ${rulesHTML('pass-rules')}
          ${field('pass-again', 'lock', tr('הסיסמה החדשה שוב', 'New password again'), 'type="password" name="confirm" autocomplete="new-password" minlength="8"')}
          <button class="btn btn-primary btn-wide" type="submit">${tr('עדכון הסיסמה', 'Update password')}</button>
          <button class="link-btn" id="forgot-current" type="button">${tr('שכחתי את הסיסמה הנוכחית', 'I forgot my current password')}</button>
          <p class="account-msg" role="status" aria-live="polite"></p>
        </form>
      </details>
      <div class="account-actions">
        <button class="btn btn-ghost" id="logout-btn" type="button">${tr('יציאה מהחשבון', 'Log out')}</button>
        <button class="link-btn danger" id="delete-btn" type="button">${tr('מחיקת החשבון', 'Delete account')}</button>
      </div>`);
  }
  const signup = sub === 'signup';
  const pending = read(PENDING, null);
  const check = (name, text, req = '') => `<label class="account-check"><input type="checkbox" name="${name}" ${req}> <span>${text}</span></label>`;
  return wrap(`
    <div class="auth">
      <div class="auth-top"><div class="auth-plate">${plateHTML(false)}</div>
        <p class="auth-hi">${signup ? tr('המוצרים שלכם, במקום אחד', 'Your products, in one place') : tr('טוב לראות אתכם שוב', 'Good to see you again')}</p></div>
      <div class="auth-why">${perksHTML()}
        <p class="auth-free">${tr('הסריקה וכל הכלים פתוחים לכולם, גם בלי חשבון.', 'Scanning and all tools are open to everyone, even without an account.')}</p></div>
      <div class="auth-main">
        <nav class="auth-tabs" aria-label="${tr('כניסה או הרשמה', 'Log in or sign up')}">
          <a href="#/account" ${!signup ? 'aria-current="page"' : ''}>${tr('כניסה', 'Log in')}</a>
          <a href="#/account/signup" ${signup ? 'aria-current="page"' : ''}>${tr('הרשמה', 'Sign up')}</a>
        </nav>
        <h1>${signup ? tr('הרשמה ל-Tavitly', 'Sign up to Tavitly') : tr('כניסה ל-Tavitly', 'Log in to Tavitly')}</h1>
        ${pending ? `<p class="account-welcome">${ico('star')}<span>${tr('אחרי הכניסה נשמור את', 'After you log in we’ll save')} <strong>${escapeHtml(String(pending.n || '').slice(0, 120))}</strong></span></p>` : ''}
        ${signup ? `
        <form class="account-form" id="signup-form" novalidate>
          ${field('su-email', 'mail', tr('מייל', 'Email'), 'type="email" name="email" autocomplete="email" inputmode="email"')}
          ${field('su-phone', 'phone', tr('טלפון נייד', 'Mobile phone'), 'type="tel" name="phone" autocomplete="tel" inputmode="numeric" placeholder="05XXXXXXXX"')}
          ${field('su-pass', 'lock', tr('סיסמה', 'Password'), 'type="password" name="password" autocomplete="new-password" minlength="8" aria-describedby="su-rules" data-rules="su-rules"')}
          ${rulesHTML('su-rules')}
          <div class="auth-checks">
            ${check('terms', tr('קראתי ואני מסכים/ה ל<a href="#/legal">תנאי השימוש ומדיניות הפרטיות</a>', 'I have read and agree to the <a href="#/legal">terms of use and privacy policy</a>'), 'required')}
            ${check('digest', tr('שלחו לי מייל כשהמחיר או הרכיבים של מוצר ששמרתי או שבסל שלי משתנים (לא חובה)', 'Email me when the price or ingredients of a product I saved or put in my basket change (optional)'))}
            ${check('news', `${NEWS_TEXT} ${tr('(לא חובה)', '(optional)')}`)}
          </div>
          <input type="text" name="website" tabindex="-1" autocomplete="off" aria-hidden="true" class="hp-field">
          <button class="btn btn-primary btn-wide" type="submit">${tr('הרשמה', 'Sign up')}</button>
          <p class="account-msg" role="status" aria-live="polite"></p>
          <p class="muted small">${tr('כל מייל וכל מספר טלפון יכולים להירשם פעם אחת בלבד.', 'Each email and phone number can sign up only once.')}</p>
        </form>` : `
        <form class="account-form" id="login-form" novalidate>
          ${field('li-email', 'mail', tr('מייל', 'Email'), 'type="email" name="email" autocomplete="username" inputmode="email"')}
          ${field('li-pass', 'lock', tr('סיסמה', 'Password'), 'type="password" name="password" autocomplete="current-password"')}
          <button class="link-btn" id="forgot-btn" type="button">${tr('שכחתי סיסמה', 'Forgot password')}</button>
          <button class="btn btn-primary btn-wide" type="submit">${tr('כניסה', 'Log in')}</button>
          <p class="account-msg" role="status" aria-live="polite"></p>
          <p class="auth-switch">${tr('עוד אין לכם חשבון?', 'No account yet?')} <a href="#/account/signup">${tr('נרשמים בחינם', 'Sign up free')}</a></p>
        </form>`}
      </div>
    </div>`, 'is-auth');
}

function busy(form, on) { form.classList.toggle('is-busy', on); form.querySelectorAll('button,input').forEach(el => { el.disabled = on; }); }
function say(form, text, ok = false) { const m = form ? form.querySelector('.account-msg') : document.getElementById('account-msg-main'); if (m) { m.textContent = text; m.classList.toggle('ok', ok); } }

// שדה שצריך תיקון: מסומן, והסמן עובר אליו
function bad(form, name, text) {
  form.querySelectorAll('[aria-invalid]').forEach(el => el.removeAttribute('aria-invalid'));
  const el = form.elements[name];
  if (el) { el.setAttribute('aria-invalid', 'true'); el.focus(); }
  say(form, text);
}
// הצגת הסיסמה, וסימון חי של מה שכבר מולא נכון
function initFields() {
  document.querySelectorAll('.f-eye').forEach(b => b.addEventListener('click', () => {
    const input = b.parentElement.querySelector('input'), show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    b.setAttribute('aria-pressed', String(show));
  }));
  document.querySelectorAll('.f-box input').forEach(input => input.addEventListener('input', () => input.removeAttribute('aria-invalid')));
  document.querySelectorAll('input[data-rules]').forEach(input => {
    const box = document.getElementById(input.dataset.rules);
    input.addEventListener('input', () => {
      const v = input.value, ok = { len: v.length >= 8, abc: /[A-Za-z]/.test(v), num: /\d/.test(v) };
      box.querySelectorAll('li').forEach(li => li.classList.toggle('is-ok', ok[li.dataset.r]));
    });
  });
}

export function initAccount(rerender) {
  initFields();
  const emailEl = document.getElementById('account-email');
  if (emailEl && emailEl.textContent === '…') fillUser().then(() => { const m = ((session() || {}).user || {}).email; emailEl.textContent = m || '—'; if (m) document.getElementById('account-face').textContent = m[0].toUpperCase(); });
  const pass = document.getElementById('pass-form');
  pass?.addEventListener('submit', async e => {
    e.preventDefault();
    const f = new FormData(pass);
    const current = String(f.get('current') || ''), next = String(f.get('password') || ''), again = String(f.get('confirm') || '');
    if (!current) return bad(pass, 'current', tr('צריך להקליד את הסיסמה הנוכחית.', 'Please type your current password.'));
    if (!goodPassword(next)) return bad(pass, 'password', tr('הסיסמה החדשה צריכה לפחות 8 תווים, עם אותיות וספרות.', 'The new password needs at least 8 characters, with letters and digits.'));
    if (next !== again) return bad(pass, 'confirm', tr('שתי הסיסמאות החדשות לא זהות.', 'The two new passwords don’t match.'));
    if (next === current) return bad(pass, 'password', tr('הסיסמה החדשה צריכה להיות שונה מהנוכחית.', 'The new password must be different from the current one.'));
    busy(pass, true); say(pass, tr('מעדכנים…', 'Updating…'));
    try { await changePassword(current, next); pass.reset(); say(pass, '✓ ' + tr('הסיסמה עודכנה.', 'Your password was updated.'), true); }
    catch (err) { say(pass, err.wrongCurrent ? tr('הסיסמה הנוכחית לא נכונה.', 'The current password is wrong.') : message(err)); }
    busy(pass, false);
  });
  document.getElementById('forgot-current')?.addEventListener('click', async () => {
    if (!((session() || {}).user || {}).email) await fillUser();
    const email = ((session() || {}).user || {}).email;
    if (!email) return say(pass, message(new Error('')));
    busy(pass, true);
    try { await recover(email); say(pass, tr(`שלחנו אל ${email} קישור לבחירת סיסמה חדשה. הוא תקף לשעה.`, `We sent a link to choose a new password to ${email}. It is valid for one hour.`), true); }
    catch (err) { say(pass, message(err)); }
    busy(pass, false);
  });
  document.getElementById('digest-toggle')?.addEventListener('change', e => {
    setDigest(e.target.checked);
    say(null, e.target.checked ? '✓ ' + tr('נכתוב לכם כשמשהו משתנה.', 'We’ll write when something changes.') : tr('המייל על שינויים הופסק.', 'Change emails are off.'));
  });
  document.getElementById('news-toggle')?.addEventListener('change', e => {
    write(NEWS, [{ on: e.target.checked, at: Date.now() }]);
    say(null, e.target.checked ? '✓ ' + tr('נרשמתם לחדשות.', 'You’re signed up for news.') : tr('לא נשלח לכם חדשות.', 'We won’t send you news.'));
  });
  const phoneEl = document.getElementById('account-phone');
  if (phoneEl) profile().then(p => { phoneEl.textContent = (p && p.phone) || '—'; }).catch(() => { phoneEl.textContent = '—'; });

  const signup = document.getElementById('signup-form');
  const opened = Date.now();
  signup?.addEventListener('submit', async e => {
    e.preventDefault();
    const f = new FormData(signup);
    const email = String(f.get('email') || '').trim().toLowerCase();
    const phone = normPhone(f.get('phone'));
    const password = String(f.get('password') || '');
    if (!EMAIL.test(email)) return bad(signup, 'email', tr('כתובת המייל לא נראית תקינה.', 'That email address doesn’t look valid.'));
    if (!goodPhone(phone)) return bad(signup, 'phone', tr('מספר הטלפון צריך להיות נייד ישראלי: 10 ספרות שמתחילות ב-05.', 'The phone number must be an Israeli mobile: 10 digits starting with 05.'));
    if (!goodPassword(password)) return bad(signup, 'password', tr('הסיסמה צריכה לפחות 8 תווים, עם אותיות וספרות.', 'The password needs at least 8 characters, with letters and digits.'));
    if (!f.get('terms')) return bad(signup, 'terms', tr('צריך לאשר את תנאי השימוש ומדיניות הפרטיות.', 'Please accept the terms of use and privacy policy.'));
    // הגנה מבוטים: שדה נסתר שרק בוט ממלא, או טופס שנשלח פחות מ-3 שניות אחרי שנפתח
    if (f.get('website') || Date.now() - opened < 3000) return say(signup, tr('משהו השתבש. נסו שוב בעוד כמה שניות.', 'Something went wrong. Try again in a few seconds.'));
    busy(signup, true); say(signup, tr('נרשמים…', 'Signing up…'));
    try {
      const p = read(PENDING, null);
      const want = { at: Date.now(), d: f.get('digest') ? 1 : 0, w: f.get('news') ? 1 : 0, ...(p && okKey(p.k) ? { s: [p.k, p.n] } : {}) };
      const r = await signUp(email, phone, password, want);
      if (r === 'in') { applyWant(want); await pullAndMerge(); if (location.hash.startsWith('#/account')) location.hash = '#/account/welcome'; return; }
      signup.innerHTML = `<div class="auth-done" role="status"><span class="auth-solo-ico">${ico('mail')}</span><strong>${tr('בדקו את תיבת המייל', 'Check your inbox')}</strong><p>${r === 'exists'
        ? tr('אם המייל הזה עוד לא רשום, שלחנו אליו קישור לאישור. אם כבר נרשמתם, אפשר פשוט להתחבר.', 'If this email isn’t registered yet, we sent it a confirmation link. If you already signed up, just log in.')
        : tr(`שלחנו קישור לאישור אל ${escapeHtml(email)}. לחצו עליו כדי לסיים את ההרשמה (כדאי לבדוק גם בספאם).`, `We sent a confirmation link to ${escapeHtml(email)}. Click it to finish signing up (check spam too).`)}</p></div>`;
    } catch (err) { say(signup, message(err)); busy(signup, false); }
  });

  const login = document.getElementById('login-form');
  login?.addEventListener('submit', async e => {
    e.preventDefault();
    const f = new FormData(login);
    const email = String(f.get('email') || '').trim().toLowerCase();
    const password = String(f.get('password') || '');
    if (!EMAIL.test(email) || !password) return bad(login, EMAIL.test(email) ? 'password' : 'email', tr('צריך מייל וסיסמה.', 'Email and password are required.'));
    busy(login, true); say(login, tr('מתחברים…', 'Logging in…'));
    try { await signIn(email, password); if (location.hash.startsWith('#/account')) rerender(); }
    catch (err) { say(login, message(err)); busy(login, false); }
  });
  document.getElementById('forgot-btn')?.addEventListener('click', async () => {
    const email = String(new FormData(login).get('email') || '').trim().toLowerCase();
    if (!EMAIL.test(email)) return bad(login, 'email', tr('כתבו את המייל שלכם בשדה למעלה, ואז לחצו שוב.', 'Type your email in the field above, then click again.'));
    busy(login, true);
    try { await recover(email); say(login, tr('אם המייל רשום אצלנו, שלחנו אליו קישור לבחירת סיסמה חדשה.', 'If this email is registered, we sent it a link to choose a new password.'), true); }
    catch (err) { say(login, message(err)); }
    busy(login, false);
  });

  const reset = document.getElementById('reset-form');
  reset?.addEventListener('submit', async e => {
    e.preventDefault();
    const password = String(new FormData(reset).get('password') || '');
    if (!goodPassword(password)) return bad(reset, 'password', tr('הסיסמה צריכה לפחות 8 תווים, עם אותיות וספרות.', 'The password needs at least 8 characters, with letters and digits.'));
    busy(reset, true);
    try { await setPassword(password); reset.innerHTML = `<p class="account-welcome" role="status">✓ ${tr('הסיסמה עודכנה.', 'Your password was updated.')} <a href="#/account">${tr('לחשבון שלי', 'My account')}</a></p>`; }
    catch (err) { say(reset, message(err)); busy(reset, false); }
  });

  document.getElementById('logout-btn')?.addEventListener('click', async () => { await signOut(); location.hash = '#/account'; rerender(); });
  document.getElementById('delete-btn')?.addEventListener('click', async () => {
    if (!confirm(tr('למחוק את החשבון לצמיתות? המייל, הטלפון והמוצרים השמורים יימחקו מהשרת, ואי אפשר לשחזר אותם.', 'Delete your account permanently? Your email, phone and saved products will be erased from the server and can’t be restored.'))) return;
    try { await deleteAccount(); location.hash = '#/account'; rerender(); }
    catch (err) { say(null, message(err)); }
  });
}

// בכל טעינה: אם יש סשן, מוודאים שהוא עדיין תקף ומושכים שינויים ממכשירים אחרים
export function initSession() {
  if (handleAuthRedirect()) return;
  let saved = false;
  try { saved = sessionStorage.getItem('tavitly-just-saved') === '1'; } catch (e) {}
  if (saved && loggedIn()) setTimeout(justSaved, 600); // אחרי ריענון הדף שבסוף ההתחברות
  if (loggedIn()) token().then(t => { if (t) pullAndMerge(); });
}
