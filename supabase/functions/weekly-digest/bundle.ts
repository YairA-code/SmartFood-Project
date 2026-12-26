// נבנה אוטומטית מ-send-email/email.ts, send-email/providers.ts, send-email/quota.ts, weekly-digest/digest.ts, weekly-digest/index.ts. לא לערוך ידנית: עורכים את המקור ומריצים שוב.
type Message = { to: string; subject: string; html: string; text: string; headers?: Record<string, string> };

// שליחה דרך ספקי המייל, לפי סדר עדיפות: Resend, Brevo, Mailjet ואז SMTP2GO.
// ספק בלי מפתח מדלגים עליו, כך שאפשר להוסיף ספקים בלי לשנות את הקוד.

const FROM_EMAIL = 'noreply@tavitly.co.il';
const FROM_NAME = 'Tavitly';
const TIMEOUT_MS = 8000;

async function viaResend(m: Message, key: string): Promise<void> {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: `${FROM_NAME} <${FROM_EMAIL}>`, to: [m.to], subject: m.subject, html: m.html, text: m.text, headers: m.headers }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`resend ${res.status}`);
}

async function viaBrevo(m: Message, key: string): Promise<void> {
  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': key, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ sender: { name: FROM_NAME, email: FROM_EMAIL }, to: [{ email: m.to }], subject: m.subject, htmlContent: m.html, textContent: m.text, headers: m.headers }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`brevo ${res.status}`);
}

// Mailjet: מפתח וסוד, בפורמט "API_KEY:SECRET_KEY" בסוד אחד
async function viaMailjet(m: Message, key: string): Promise<void> {
  const res = await fetch('https://api.mailjet.com/v3.1/send', {
    method: 'POST',
    headers: { Authorization: `Basic ${btoa(key)}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ Messages: [{ From: { Email: FROM_EMAIL, Name: FROM_NAME }, To: [{ Email: m.to }], Subject: m.subject, HTMLPart: m.html, TextPart: m.text, Headers: m.headers }] }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`mailjet ${res.status}`);
  const d = await res.json().catch(() => null);
  if (!d || !Array.isArray(d.Messages) || d.Messages[0]?.Status !== 'success') throw new Error('mailjet rejected');
}

async function viaSmtp2go(m: Message, key: string): Promise<void> {
  const res = await fetch('https://api.smtp2go.com/v3/email/send', {
    method: 'POST',
    headers: { 'X-Smtp2go-Api-Key': key, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ sender: `${FROM_NAME} <${FROM_EMAIL}>`, to: [m.to], subject: m.subject, html_body: m.html, text_body: m.text, custom_headers: m.headers ? Object.entries(m.headers).map(([header, value]) => ({ header, value })) : undefined }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`smtp2go ${res.status}`);
  const d = await res.json().catch(() => null);
  if (!d || !d.data || !(d.data.succeeded >= 1)) throw new Error('smtp2go rejected');
}

// המכסות החינמיות של כל ספק (קצת מתחת לגבול האמיתי, ליתר ביטחון)
const LIMITS: Record<string, { day: number; month: number }> = {
  resend: { day: 95, month: 2900 },     // Resend: 100 ביום, 3,000 בחודש
  brevo: { day: 290, month: 8700 },     // Brevo: 300 ביום
  mailjet: { day: 190, month: 5800 },   // Mailjet: 200 ביום, 6,000 בחודש
  smtp2go: { day: 190, month: 950 },    // SMTP2GO: 200 ביום, 1,000 בחודש
};
const VIA: Record<string, [(m: Message, k: string) => Promise<void>, string]> = {
  resend: [viaResend, 'RESEND_API_KEY'], brevo: [viaBrevo, 'BREVO_API_KEY'],
  mailjet: [viaMailjet, 'MAILJET_API_KEY'], smtp2go: [viaSmtp2go, 'SMTP2GO_API_KEY'],
};
const ORDER = ['resend', 'brevo', 'mailjet', 'smtp2go'];

// take(provider): בודק במונה המשותף שנשארה מכסה, ואם כן סופר את המייל. false = לדלג על הספק.
// strict: אם המונה אומר שכל הספקים מלאים, לא שולחים (למייל השבועי).
// בלי strict (מיילי החשבון): אם כולם מלאים לפי המונה, מנסים בכל זאת, כי עדיף לנסות מאשר להשאיר משתמש בלי סיסמה.
type SendOptions = { order?: string[]; take?: (provider: string) => Promise<boolean>; strict?: boolean };

// שולח מייל אחד: עובר על הספקים לפי הסדר עד שאחד מצליח
async function send(m: Message, env: (k: string) => string | undefined, opts: SendOptions = {}): Promise<string> {
  const order = (opts.order || ORDER).filter(name => VIA[name] && env(VIA[name][1]));
  const errors: string[] = [];
  const skipped: string[] = [];
  const attempt = async (name: string) => {
    try { await VIA[name][0](m, env(VIA[name][1]) as string); return true; }
    catch (e) { errors.push(String((e as Error).message || e)); return false; }
  };
  for (const name of order) {
    let allowed = true;
    if (opts.take) { try { allowed = await opts.take(name); } catch (_) { allowed = !opts.strict; } }
    if (!allowed) { skipped.push(name); continue; }
    if (await attempt(name)) return name;
  }
  if (!opts.strict) for (const name of skipped) if (await attempt(name)) return name;
  if (skipped.length && opts.strict && !errors.length) throw new Error('quota');
  throw new Error(`all providers failed: ${errors.join(', ') || (skipped.length ? 'quota' : 'no provider configured')}`);
}

// מונה המיילים המשותף (טבלת email_usage במסד הנתונים): כמה נשלח היום והחודש דרך כל ספק.
// מיילי החשבון (הרשמה, איפוס סיסמה) מקבלים את כל המכסה, והמייל השבועי רק עד 60% ממנה,
// כך שגם ביום עמוס תמיד נשאר מקום למי ששכח סיסמה.

const DIGEST_SHARE = 0.6;
const RECIPIENT_DAY_CAP = 8; // מיילי חשבון ביום לאותה כתובת

// מפתח השירות: הישן (service_role) אם קיים, אחרת המפתח הסודי החדש
function serviceKey(env: (k: string) => string | undefined): string {
  const legacy = env('SUPABASE_SERVICE_ROLE_KEY');
  if (legacy) return legacy;
  try { return (Object.values(JSON.parse(env('SUPABASE_SECRET_KEYS') || '{}'))[0] as string) || ''; } catch (_) { return ''; }
}
function serviceHeaders(key: string): Record<string, string> {
  const h: Record<string, string> = { apikey: key, 'Content-Type': 'application/json' };
  if (key.startsWith('eyJ')) h.Authorization = `Bearer ${key}`; // מפתח JWT ישן
  return h;
}

type Rpc = (fn: string, args: Record<string, unknown>) => Promise<unknown>;
function rpcClient(url: string, key: string): Rpc {
  return async (fn, args) => {
    const r = await fetch(`${url}/rest/v1/rpc/${fn}`, { method: 'POST', headers: serviceHeaders(key), body: JSON.stringify(args), signal: AbortSignal.timeout(1500) });
    if (!r.ok) throw new Error(`rpc ${fn} ${r.status}`);
    return await r.json();
  };
}

// פונקציית take לשליחה: share=1 למיילי חשבון, DIGEST_SHARE למייל השבועי
function taker(rpc: Rpc, kind: string, share = 1) {
  return async (provider: string) => {
    const L = LIMITS[provider];
    if (!L) return true;
    return (await rpc('email_take', { p_provider: provider, p_kind: kind, p_day_cap: Math.floor(L.day * share), p_month_cap: Math.floor(L.month * share) })) === true;
  };
}

async function sha256hex(s: string): Promise<string> {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s.trim().toLowerCase())));
  return [...d].map(b => b.toString(16).padStart(2, '0')).join('');
}

// כמה מהמכסה החודשית נוצל, רק בספקים שיש להם מפתח (0 עד 1)
function monthShare(usage: { provider: string; used: number }[], configured: string[]): number {
  const cap = configured.reduce((a, p) => a + (LIMITS[p]?.month || 0), 0);
  if (!cap) return 0;
  const used = usage.filter(u => configured.includes(u.provider)).reduce((a, u) => a + Number(u.used || 0), 0);
  return used / cap;
}

// המייל על שינויים במוצרים של Tavitly: קוד "טהור" בלי רשת ובלי סודות, כדי שאפשר יהיה לבדוק אותו מקומית.
// מקבל את המוצרים השמורים של משתמש, את המחירים של היום ואת מה ששלחנו לו בפעם הקודמת,
// ומחזיר מייל, או null כשאין מה לספר.

type Saved = { k: string; n?: string };
type PriceRows = [string, number, number, number][];
type Snap = Record<string, { p?: number; d: string; i?: string }>; // p: מחיר, i: סימן של רשימת הרכיבים
type Info = { n?: string; i?: string };
type Item = { name: string; code: string; href: string; price?: number; chain?: string; was?: number; wasDate?: string; ing?: string; ingChanged?: boolean };

const SITE = 'https://tavitly.co.il/';
const MAX_ITEMS = 30;
const CHAINS: Record<string, string> = {
  'shufersal': 'שופרסל', 'carrefour': 'קרפור', 'hazi-hinam': 'חצי חינם', 'kingstore': 'קינג סטור', 'maayan2000': 'מעיין 2000',
  'shuk-hayir': 'שוק העיר', 'zolvebegadol': 'זול ובגדול', 'ktshivuk': 'קי טי יבוא ושיווק', 'shefabirkathashem': 'שפע ברכת השם', 'superbareket': 'סופר ברקת', 'ramilevy': 'רמי לוי', 'osherad': 'אושר עד', 'tivtaam': 'טיב טעם', 'keshet': 'קשת טעמים', 'freshmarket': 'פרש מרקט', 'doralon': 'דור אלון', 'yohananof': 'יוחננוף',
};
const chainName = (k: string) => CHAINS[k] || k;
const shekel = (v: number) => `₪${v.toFixed(2).replace(/\.00$/, '')}`;
const ddmm = (d: string) => d.split('-').slice(1).reverse().join('.');
const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));

// מוצרים נבחרים (p:<id>) מקבלים ברקוד מקובץ הברקודים של האתר
function parseBarcodes(js: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of js.matchAll(/^\s*([a-z0-9_]+):\s*\['(\d{8,14})'/gm)) if (!out[m[1]]) out[m[1]] = m[2];
  return out;
}

// המוצרים שבמעקב: השמורים, ואחריהם מוצרי הסל (מזהים בלי שם), בלי כפילויות
function tracked(data: Record<string, unknown>): Saved[] {
  const arr = (k: string) => (Array.isArray(data?.[k]) ? data[k] as unknown[] : []);
  const saved = arr('tavitly-saved').filter((s): s is Saved => !!s && typeof (s as Saved).k === 'string');
  const basket = arr('smart-food-basket').filter((x): x is string => typeof x === 'string').map(id => ({ k: `p:${id}` }));
  const seen = new Set<string>();
  return [...saved, ...basket].filter(s => !seen.has(s.k) && seen.add(s.k));
}

// כמה ימים לחכות בין מיילים: מי שביקש "כשיש שינוי" 3 ימים, ומי שאישר פעם מייל שבועי נשאר בשבועי
const gapDays = (pick: { f?: string }) => (pick.f === 'c' ? 3 : 7);

// סימן קצר של רשימת הרכיבים: לא מושפע מסדר, מרווחים, פיסוק או אותיות גדולות
function ingKey(text?: string): string | undefined {
  const parts = String(text || '').toLowerCase().split(/[,;()\[\]]/).map(x => x.replace(/[^a-z0-9\u05d0-\u05ea]/g, '')).filter(Boolean).sort();
  if (!parts.length) return undefined;
  let h = 2166136261;
  for (const ch of parts.join('|')) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return h.toString(36);
}

// מחירים ישנים (שבוע ומעלה) לא נשלחים, בדיוק כמו באתר
function fresh(date: string, now: Date): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(date) && (now.getTime() - new Date(`${date}T00:00:00Z`).getTime()) / 864e5 < 7;
}

function buildItems(saved: Saved[], barcodes: Record<string, string>, prices: (code: string) => PriceRows | undefined, date: string, snap: Snap, now: Date, info: (code: string) => Info | undefined = () => undefined): Item[] {
  const ok = fresh(date, now);
  return saved.map(s => {
    const code = s.k.startsWith('b:') ? s.k.slice(2) : barcodes[s.k.slice(2)] || '';
    const href = SITE + (s.k.startsWith('p:') ? `#/product/${encodeURIComponent(s.k.slice(2))}` : `#/barcode/${encodeURIComponent(code)}`);
    const cat = code ? info(code) : undefined, was = snap[code];
    const item: Item = { name: (s.n || cat?.n || (s.k.startsWith('b:') ? code : '')).slice(0, 120), code, href, ing: ingKey(cat?.i) };
    if (item.ing && was?.i && was.i !== item.ing) item.ingChanged = true;
    const rows = code && ok ? prices(code) : undefined;
    if (!rows || !rows.length) return item;
    item.price = rows[0][1]; item.chain = rows[0][0];
    // במייל רק שינוי משמעותי: לפחות 2% וגם לפחות 20 אגורות (פחות מיילים על שינויים זניחים)
    if (was && was.p != null && was.d < date && Math.abs(was.p - item.price) >= Math.max(0.2, was.p * 0.02)) { item.was = was.p; item.wasDate = was.d; }
    return item;
  }).filter(i => i.name).slice(0, MAX_ITEMS); // מוצר סל בלי שם במאגר: אי אפשר להציג אותו
}

// מה נשמר לפעם הבאה: המחיר וסימן הרכיבים שהופיעו במייל הזה. מה שחסר היום נשאר כמו שהיה
function nextSnap(items: Item[], date: string, prev: Snap = {}): Snap {
  const s: Snap = {};
  for (const i of items) {
    if (!i.code) continue;
    const old = prev[i.code], ing = i.ing || old?.i;
    if (i.price != null) s[i.code] = { p: i.price, d: date, ...(ing ? { i: ing } : {}) };
    else if (ing || old) s[i.code] = { ...(old || { d: date }), ...(ing ? { i: ing } : {}) };
  }
  return s;
}
// מוצר שנוסף אחרי המייל האחרון: רושמים נקודת התחלה, כדי שהשינוי הבא שלו יזוהה. null כשאין מה להוסיף
function baseline(items: Item[], date: string, prev: Snap): Snap | null {
  const add: Snap = {};
  for (const i of items) {
    if (!i.code) continue;
    const old = prev[i.code];
    if (i.price != null && old?.p == null) add[i.code] = { p: i.price, d: date, ...((old?.i || i.ing) ? { i: old?.i || i.ing } : {}) };
    else if (i.ing && !old?.i) add[i.code] = { ...(old || { d: date }), i: i.ing };
  }
  return Object.keys(add).length ? { ...prev, ...add } : null;
}
const hasNews = (items: Item[]) => items.some(i => i.was != null || i.ingChanged);

function compose(to: string, items: Item[], date: string, first: boolean, unsubUrl: string): Message | null {
  const priced = items.filter(i => i.price != null);
  const changed = priced.filter(i => i.was != null), ing = items.filter(i => i.ingChanged);
  // לא שולחים מייל כשאין מה לספר (חוץ מהמייל הראשון, שמראה את המחירים של היום)
  if (first ? !priced.length : !hasNews(items)) return null;
  const down = changed.filter(i => i.price! < i.was!), up = changed.filter(i => i.price! > i.was!);
  const parts = [down.length && (down.length === 1 ? 'מוצר אחד ירד במחיר' : `${down.length} מוצרים ירדו במחיר`), up.length && (up.length === 1 ? 'מוצר אחד עלה במחיר' : `${up.length} מוצרים עלו במחיר`),
    ing.length && (ing.length === 1 ? 'רשימת רכיבים אחת עודכנה' : `${ing.length} רשימות רכיבים עודכנו`)].filter(Boolean) as string[];
  const joined = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} ו${parts.at(-1)}` : parts[0];
  const headline = first ? 'המחירים של המוצרים ששמרתם' : `${joined} מאז העדכון הקודם`;
  const subject = first ? 'Tavitly: המחירים של המוצרים ששמרתם' : `Tavitly: ${joined}`;
  // קודם מה שהשתנה (ירידות לפני עליות), אחר כך השאר
  const order = [...down, ...up, ...ing.filter(i => i.was == null), ...priced.filter(i => i.was == null && !i.ingChanged)];
  // לא אומרים שהיצרן שינה את המתכון: אצלנו הרשימה עודכנה, וזה יכול להיות גם תיקון של המקור
  const ingNote = 'רשימת הרכיבים שלו עודכנה אצלנו. כדאי לבדוק על האריזה.';
  const price = (i: Item) => i.price == null ? 'אין לנו מחיר עדכני' : `${shekel(i.price)} ב${chainName(i.chain!)}`;
  const change = (i: Item) => i.was == null ? '' : `${i.price! < i.was ? '▼ ירד' : '▲ עלה'} ב-${shekel(Math.abs(i.price! - i.was))} (מ-${shekel(i.was)} ב-${ddmm(i.wasDate!)})`;
  const rowsHtml = order.map(i => `<tr><td style="padding:10px 0;border-top:1px solid #e1e6dc"><a href="${esc(i.href)}" style="color:#15261b;font-weight:600;text-decoration:none">${esc(i.name)}</a><br><span style="color:#3d4b42">${esc(price(i))}</span>${i.was != null ? `<br><span style="color:${i.price! < i.was ? '#15803d' : '#b45309'};font-weight:600">${esc(change(i))}</span>` : ''}${i.ingChanged ? `<br><span style="color:#15261b;font-weight:600">${ingNote}</span>` : ''}</td></tr>`).join('');
  const note = `המחיר הוא המחיר הרגיל הנמוך ביותר שמצאנו בקובצי המחירים שהרשתות מפרסמות לפי חוק (${ddmm(date)}). לא כולל מבצעים והנחות מועדון, והמחיר בסניף שלכם עשוי להיות שונה.`;
  const missing = items.length - priced.length - ing.filter(i => i.price == null).length;
  const html = `<!doctype html><html lang="he" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head><body style="margin:0;background:#f6f7f2;font-family:Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border-radius:16px;padding:24px;text-align:right" dir="rtl">
<tr><td><p style="margin:0 0 4px;color:#15803d;font-weight:700">Tavitly · המעקב שלי</p><h1 style="margin:0 0 12px;font-size:20px;color:#15261b">${esc(headline)}</h1></td></tr>
${rowsHtml}
${missing ? `<tr><td style="padding:10px 0;border-top:1px solid #e1e6dc;color:#5a665e">ול-${missing === 1 ? 'מוצר אחד' : missing + ' מוצרים'} מהרשימה אין לנו מחיר עדכני.</td></tr>` : ''}
<tr><td style="padding-top:16px"><a href="${SITE}#/watch" style="display:inline-block;background:#15803d;color:#fff;padding:12px 20px;border-radius:999px;text-decoration:none;font-weight:600">למעקב המלא באתר</a></td></tr>
<tr><td style="padding-top:16px;color:#5a665e;font-size:13px;line-height:1.5">${esc(note)}</td></tr>
<tr><td style="padding-top:16px;color:#5a665e;font-size:13px;line-height:1.5">קיבלתם את המייל כי ביקשתם עדכון על שינויים בחשבון שלכם ב-Tavitly. <a href="${esc(unsubUrl)}" style="color:#5a665e">להפסקת המיילים האלה בלחיצה אחת</a>. שאלות: info@tavitly.co.il</td></tr>
</table></td></tr></table></body></html>`;
  const text = [`Tavitly · המעקב שלי`, headline, '', ...order.map(i => `${i.name}: ${price(i)}${i.was != null ? `. ${change(i)}` : ''}${i.ingChanged ? `. ${ingNote}` : ''}\n${i.href}`),
    missing ? `\nול-${missing === 1 ? 'מוצר אחד' : missing + ' מוצרים'} מהרשימה אין לנו מחיר עדכני.` : '', '', `למעקב המלא: ${SITE}#/watch`, '', note, '',
    `קיבלתם את המייל כי ביקשתם עדכון על שינויים בחשבון שלכם ב-Tavitly. להפסקה: ${unsubUrl}`].join('\n');
  return { to, subject, html, text, headers: { 'List-Unsubscribe': `<${unsubUrl}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } };
}

// קישור ההפסקה חתום, כדי שאי אפשר יהיה להפסיק את המייל של מישהו אחר
async function hmac(secret: string, msg: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode('unsub:' + msg)));
  return btoa(String.fromCharCode(...sig)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
async function unsubToken(secret: string, userId: string) { return hmac(secret, userId); }
async function validUnsub(secret: string, userId: string, token: string): Promise<boolean> {
  if (!/^[0-9a-f-]{36}$/.test(userId) || !token) return false;
  const want = await hmac(secret, userId);
  if (want.length !== token.length) return false;
  let d = 0;
  for (let i = 0; i < want.length; i++) d |= want.charCodeAt(i) ^ token.charCodeAt(i);
  return d === 0;
}

// weekly-digest: מייל על שינויי מחיר ורכיבים במוצרים השמורים ובמוצרי הסל (השם נשאר מהגרסה השבועית).
// רץ פעם ביום (pg_cron). משתמש שביקש עדכון מקבל מייל רק כשיש שינוי, ולכל היותר פעם ב-3 ימים.
// המכסה: המייל השבועי משתמש רק עד 60% מהמכסה החינמית של כל ספק (לפי המונה המשותף), ומתחיל
// מ-Brevo (המכסה הגדולה), כך ש-Resend נשאר פנוי למיילי החשבון. כשהמכסה של היום נגמרת, השאר
// נדחים למחר (מי שלא קיבל מייל יותר משבוע נכנס לתור בכל יום, עד שיקבל).
// גם מטפל בקישור ההפסקה שבכל מייל. פרטים: README.md שבתיקייה.

const env = (k: string) => Deno.env.get(k);
const SB = env('SUPABASE_URL') || '';
const SR = serviceKey(env);
const rpc = rpcClient(SB, SR);
const ALERT_TO = 'info@tavitly.co.il';
const SITE_URL = 'https://tavitly.co.il/';
const MAX_PER_RUN = 150; // תקרה נוספת לריצה אחת. בפועל המונה עוצר קודם, לפי מה שנשאר מהמכסה

type State = { user_id: string; snap: Snap | null; last_sent: string | null; unsub_at: string | null; pending?: boolean };

async function db(path: string, init: RequestInit = {}): Promise<Response> {
  return fetch(SB + path, { ...init, headers: { ...serviceHeaders(SR), ...(init.headers || {}) } });
}
async function json<T>(r: Response): Promise<T> { if (!r.ok) throw new Error(`HTTP ${r.status}`); return await r.json() as T; }

// הסוד נשמר ב-Vault של מסד הנתונים ונקרא דרך service role, כך שאף אדם לא צריך להעתיק אותו
let secret = '';
async function getSecret(): Promise<string> {
  if (!secret) { try { secret = (await json<string>(await db('/rest/v1/rpc/digest_secret', { method: 'POST', body: '{}' }))) || ''; } catch (_) { secret = ''; } }
  return secret;
}

async function saveState(row: (Partial<State> & { user_id: string }) | (Partial<State> & { user_id: string })[]) {
  await db('/rest/v1/digest_state', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(row) });
}

async function unsubscribe(userId: string) {
  // הסימון בטבלה נפרדת: גם אם הדפדפן ישלח אחר כך את הבחירה הישנה, המייל לא יישלח
  await saveState({ user_id: userId, unsub_at: new Date().toISOString() });
  const rows = await json<{ data: Record<string, unknown> }[]>(await db(`/rest/v1/user_data?select=data&user_id=eq.${userId}`));
  if (rows[0]) {
    const data = { ...(rows[0].data || {}), 'tavitly-digest': [{ on: false, at: Date.now() }] };
    await db(`/rest/v1/user_data?user_id=eq.${userId}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ data }) });
  }
}

async function run(only?: string) {
  const now = new Date();
  const users: { user_id: string; data: Record<string, unknown> }[] = [];
  for (let from = 0; ; from += 1000) {
    const page = await json<typeof users>(await db(`/rest/v1/user_data?select=user_id,data&order=user_id`, { headers: { Range: `${from}-${from + 999}` } }));
    users.push(...page);
    if (page.length < 1000) break;
  }
  const states = new Map((await json<State[]>(await db('/rest/v1/digest_state?select=*'))).map(s => [s.user_id, s]));

  const wants = users.filter(u => {
    if (only && u.user_id !== only) return false;
    const pick = (Array.isArray(u.data?.['tavitly-digest']) ? u.data['tavitly-digest'] as { on?: boolean; at?: number; f?: string }[] : [])[0];
    if (!pick || pick.on !== true) return false;
    const st = states.get(u.user_id);
    if (st?.unsub_at && new Date(st.unsub_at).getTime() >= (pick.at || 0)) return false;
    if (only) return true;
    const since = st?.last_sent ? now.getTime() - new Date(st.last_sent).getTime() : Infinity;
    return !!st?.pending || since > (gapDays(pick) - 0.2) * 864e5; // נדחה בגלל מכסה: בתור בכל יום עד שיקבל
  });
  const report = { candidates: wants.length, sent: 0, nothing: 0, failed: 0, deferred: 0 };
  if (!wants.length) { await quotaAlert(report); return report; }

  const meta = await json<{ date: string }>(await fetch(`${SITE_URL}data/prices/meta.json`));
  const barcodes = parseBarcodes(await (await fetch(`${SITE_URL}js/barcodes.js`)).text());
  const shards = new Map<string, Record<string, PriceRows>>();
  const prices = (code: string) => shards.get(code.slice(-2))?.[code];
  // מהמאגר שומרים בזיכרון רק את המוצרים שבמעקב, כי כל קובץ מכיל מאות מוצרים
  const codeOf = (k: string) => (k.startsWith('b:') ? k.slice(2) : barcodes[k.slice(2)] || '');
  const wanted = new Set(wants.flatMap(u => tracked(u.data).map(s => codeOf(s.k))).filter(Boolean));
  const infos = new Map<string, Info>(), loaded = new Set<string>();

  for (const u of wants) {
    if (report.sent >= MAX_PER_RUN) { await defer(wants.slice(wants.indexOf(u)), report); break; }
    try {
      const saved = tracked(u.data);
      if (!saved.length) { report.nothing++; continue; }
      for (const s of saved) {
        const code = codeOf(s.k);
        const key = code ? code.slice(-2) : '';
        if (key && !shards.has(key)) { const r = await fetch(`${SITE_URL}data/prices/p-${key}.json`); shards.set(key, r.ok ? await r.json() : {}); }
        if (key && !loaded.has(key)) {
          loaded.add(key);
          const r = await fetch(`${SITE_URL}data/catalog/c-${key}.json`);
          if (r.ok) for (const e of await r.json() as { c: string; n?: string; i?: string }[]) if (wanted.has(e.c)) infos.set(e.c, { n: e.n, i: e.i });
        }
      }
      const st = states.get(u.user_id);
      const items = buildItems(saved, barcodes, prices, meta.date, st?.snap || {}, now, c => infos.get(c));
      if (st?.last_sent && !hasNews(items)) {
        const base = baseline(items, meta.date, st.snap || {});
        if (base || st.pending) await saveState({ user_id: u.user_id, pending: false, ...(base ? { snap: base } : {}) });
        report.nothing++; continue;
      }
      const user = await json<{ email?: string; email_confirmed_at?: string }>(await db(`/auth/v1/admin/users/${u.user_id}`));
      if (!user.email || !user.email_confirmed_at) { report.nothing++; continue; }
      const unsub = `${SB}/functions/v1/weekly-digest?u=${u.user_id}&t=${await unsubToken(await getSecret(), u.user_id)}`;
      const msg = compose(user.email, items, meta.date, !st?.last_sent, unsub);
      if (!msg) { report.nothing++; continue; }
      try { await send(msg, env, { order: ['brevo', 'mailjet', 'smtp2go', 'resend'], take: taker(rpc, 'digest', DIGEST_SHARE), strict: true }); }
      catch (e) { if ((e as Error).message === 'quota') { await defer(wants.slice(wants.indexOf(u)), report); break; } throw e; }
      await saveState({ user_id: u.user_id, snap: nextSnap(items, meta.date, st?.snap || {}), last_sent: now.toISOString(), pending: false });
      report.sent++;
    } catch (e) {
      report.failed++;
      console.log(`digest failed: ${String((e as Error).message || e)}`); // בלי פרטי המשתמש בלוג
    }
  }
  await quotaAlert(report);
  return report;
}

// מי שלא הספקנו לשלוח לו היום מסומן "ממתין", ונכנס לתור מחר בלי לחכות שבוע
async function defer(rest: { user_id: string }[], report: { deferred: number }) {
  report.deferred = rest.length;
  if (rest.length) await saveState(rest.map(u => ({ user_id: u.user_id, pending: true })));
}

// התראה ל-info@ כשהמכסה החודשית מגיעה ל-70% או 90%, או כשמיילים נדחו בגלל מכסה (פעם אחת לכל רמה בחודש)
async function quotaAlert(report: { deferred: number }) {
  try {
    const month = new Date().toISOString().slice(0, 7);
    const configured = Object.keys(LIMITS).filter(p => env(({ resend: 'RESEND_API_KEY', brevo: 'BREVO_API_KEY', mailjet: 'MAILJET_API_KEY', smtp2go: 'SMTP2GO_API_KEY' } as Record<string, string>)[p]));
    const usage = (await rpc('email_month_usage', {})) as { provider: string; used: number }[];
    const share = monthShare(usage, configured);
    const level = report.deferred ? 'deferred' : share >= 0.9 ? '90' : share >= 0.7 ? '70' : '';
    if (!level || (await rpc('email_alert_once', { p_month: month, p_level: level })) !== true) return;
    const lines = usage.map(u => `${u.provider}: ${u.used}${LIMITS[u.provider] ? ` מתוך ${LIMITS[u.provider].month}` : ''}`).join('\n');
    const what = level === 'deferred' ? `מיילים על שינויים נדחו היום כי המכסה היומית נגמרה (${report.deferred}). הם יישלחו בימים הבאים.` : `נוצלו ${Math.round(share * 100)}% מהמכסה החודשית החינמית של המיילים.`;
    const text = `התראת מכסה מ-Tavitly\n\n${what}\n\nשימוש החודש לפי ספק:\n${lines}\n\nמה אפשר לעשות בלי עלות: להוסיף ספק חינמי נוסף (Mailjet או SMTP2GO, הקוד כבר מוכן ורק צריך מפתח). מיילי ההרשמה והסיסמה מוגנים: המייל השבועי משתמש רק עד 60% מהמכסה.`;
    await send({ to: ALERT_TO, subject: 'Tavitly: התראת מכסת מיילים', html: `<div dir="rtl" style="font-family:Arial,sans-serif;white-space:pre-line">${text.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c] as string))}</div>`, text }, env, { take: taker(rpc, 'alert') });
  } catch (_) { /* ההתראה לא חשובה מספיק כדי להפיל את הריצה */ }
}

Deno.serve(async req => {
  const url = new URL(req.url);
  // קישור ההפסקה מהמייל: GET מהדפדפן, או POST מתוכנת המייל (List-Unsubscribe-Post)
  if (url.searchParams.has('u')) {
    const u = url.searchParams.get('u') || '', t = url.searchParams.get('t') || '';
    const key = await getSecret();
    const ok = !!key && await validUnsub(key, u, t);
    if (ok) await unsubscribe(u);
    if (req.method === 'POST') return new Response(null, { status: ok ? 200 : 400 });
    return Response.redirect(ok ? `${SITE_URL}#/account/unsubscribed` : `${SITE_URL}#/account`, 303);
  }
  const key = await getSecret();
  if (req.method !== 'POST' || !key || req.headers.get('x-digest-secret') !== key) return new Response('forbidden', { status: 403 });
  let only: string | undefined;
  try { only = ((await req.json()) as { only?: string })?.only; } catch (_) { /* בלי גוף: ריצה רגילה */ }
  const report = await run(only);
  console.log(`digest run: ${JSON.stringify(report)}`);
  return new Response(JSON.stringify(report), { headers: { 'Content-Type': 'application/json' } });
});
