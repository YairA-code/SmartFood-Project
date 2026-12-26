// המייל על שינויים במוצרים של Tavitly: קוד "טהור" בלי רשת ובלי סודות, כדי שאפשר יהיה לבדוק אותו מקומית.
// מקבל את המוצרים השמורים של משתמש, את המחירים של היום ואת מה ששלחנו לו בפעם הקודמת,
// ומחזיר מייל, או null כשאין מה לספר.
import type { Message } from '../send-email/email.ts';

export type Saved = { k: string; n?: string };
export type PriceRows = [string, number, number, number][];
export type Snap = Record<string, { p?: number; d: string; i?: string }>; // p: מחיר, i: סימן של רשימת הרכיבים
export type Info = { n?: string; i?: string };
export type Item = { name: string; code: string; href: string; price?: number; chain?: string; was?: number; wasDate?: string; ing?: string; ingChanged?: boolean };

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
export function parseBarcodes(js: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of js.matchAll(/^\s*([a-z0-9_]+):\s*\['(\d{8,14})'/gm)) if (!out[m[1]]) out[m[1]] = m[2];
  return out;
}

// המוצרים שבמעקב: השמורים, ואחריהם מוצרי הסל (מזהים בלי שם), בלי כפילויות
export function tracked(data: Record<string, unknown>): Saved[] {
  const arr = (k: string) => (Array.isArray(data?.[k]) ? data[k] as unknown[] : []);
  const saved = arr('tavitly-saved').filter((s): s is Saved => !!s && typeof (s as Saved).k === 'string');
  const basket = arr('smart-food-basket').filter((x): x is string => typeof x === 'string').map(id => ({ k: `p:${id}` }));
  const seen = new Set<string>();
  return [...saved, ...basket].filter(s => !seen.has(s.k) && seen.add(s.k));
}

// כמה ימים לחכות בין מיילים: מי שביקש "כשיש שינוי" 3 ימים, ומי שאישר פעם מייל שבועי נשאר בשבועי
export const gapDays = (pick: { f?: string }) => (pick.f === 'c' ? 3 : 7);

// סימן קצר של רשימת הרכיבים: לא מושפע מסדר, מרווחים, פיסוק או אותיות גדולות
export function ingKey(text?: string): string | undefined {
  const parts = String(text || '').toLowerCase().split(/[,;()\[\]]/).map(x => x.replace(/[^a-z0-9\u05d0-\u05ea]/g, '')).filter(Boolean).sort();
  if (!parts.length) return undefined;
  let h = 2166136261;
  for (const ch of parts.join('|')) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return h.toString(36);
}

// מחירים ישנים (שבוע ומעלה) לא נשלחים, בדיוק כמו באתר
export function fresh(date: string, now: Date): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(date) && (now.getTime() - new Date(`${date}T00:00:00Z`).getTime()) / 864e5 < 7;
}

export function buildItems(saved: Saved[], barcodes: Record<string, string>, prices: (code: string) => PriceRows | undefined, date: string, snap: Snap, now: Date, info: (code: string) => Info | undefined = () => undefined): Item[] {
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
export function nextSnap(items: Item[], date: string, prev: Snap = {}): Snap {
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
export function baseline(items: Item[], date: string, prev: Snap): Snap | null {
  const add: Snap = {};
  for (const i of items) {
    if (!i.code) continue;
    const old = prev[i.code];
    if (i.price != null && old?.p == null) add[i.code] = { p: i.price, d: date, ...((old?.i || i.ing) ? { i: old?.i || i.ing } : {}) };
    else if (i.ing && !old?.i) add[i.code] = { ...(old || { d: date }), i: i.ing };
  }
  return Object.keys(add).length ? { ...prev, ...add } : null;
}
export const hasNews = (items: Item[]) => items.some(i => i.was != null || i.ingChanged);

export function compose(to: string, items: Item[], date: string, first: boolean, unsubUrl: string): Message | null {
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
export async function unsubToken(secret: string, userId: string) { return hmac(secret, userId); }
export async function validUnsub(secret: string, userId: string, token: string): Promise<boolean> {
  if (!/^[0-9a-f-]{36}$/.test(userId) || !token) return false;
  const want = await hmac(secret, userId);
  if (want.length !== token.length) return false;
  let d = 0;
  for (let i = 0; i < want.length; i++) d |= want.charCodeAt(i) ^ token.charCodeAt(i);
  return d === 0;
}
