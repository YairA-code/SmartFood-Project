// נבנה אוטומטית מ-send-email/email.ts, send-email/providers.ts, send-email/quota.ts, send-email/index.ts. לא לערוך ידנית: עורכים את המקור ומריצים שוב.
import { Webhook } from 'https://esm.sh/standardwebhooks@1.0.0';
// בניית מיילי המערכת של Tavitly (אישור הרשמה, איפוס סיסמה וכו').
// קוד "טהור": בלי רשת ובלי סודות, כדי שאפשר יהיה לבדוק אותו מקומית.

type User = { email: string; new_email?: string };
type EmailData = {
  token: string;
  token_hash: string;
  redirect_to: string;
  email_action_type: string;
  site_url?: string;
  token_new?: string;
  token_hash_new?: string;
};
type Message = { to: string; subject: string; html: string; text: string; headers?: Record<string, string> };

type Copy = { subject: string; title: string; body: string; button: string; note: string };

const COPY: Record<string, Copy> = {
  signup: {
    subject: 'אישור ההרשמה ל-Tavitly',
    title: 'ברוכים הבאים ל־Tavitly',
    body: 'תודה שנרשמתם! נשאר רק לאשר את כתובת המייל, ואז תוכלו לשמור סל, מוצרים מועדפים והעדפות תזונה.',
    button: 'אישור כתובת המייל',
    note: 'לא נרשמתם ל־Tavitly? אפשר פשוט להתעלם מהמייל הזה.',
  },
  recovery: {
    subject: 'איפוס סיסמה ב-Tavitly',
    title: 'איפוס סיסמה',
    body: 'קיבלנו בקשה לאפס את הסיסמה לחשבון שלכם ב־Tavitly. לחצו על הכפתור כדי לבחור סיסמה חדשה.',
    button: 'בחירת סיסמה חדשה',
    note: 'לא ביקשתם לאפס סיסמה? אפשר להתעלם מהמייל, והסיסמה הקיימת תישאר כפי שהיא.',
  },
  magiclink: {
    subject: 'קישור כניסה ל-Tavitly',
    title: 'כניסה ל־Tavitly',
    body: 'לחצו על הכפתור כדי להיכנס לחשבון שלכם. הקישור תקף לזמן קצר ולשימוש אחד.',
    button: 'כניסה לחשבון',
    note: 'לא ניסיתם להיכנס? אפשר להתעלם מהמייל הזה.',
  },
  invite: {
    subject: 'הוזמנתם ל-Tavitly',
    title: 'הוזמנתם ל־Tavitly',
    body: 'הוזמנתם לפתוח חשבון ב־Tavitly. לחצו על הכפתור כדי להשלים את ההרשמה.',
    button: 'השלמת ההרשמה',
    note: 'לא ציפיתם להזמנה? אפשר להתעלם מהמייל הזה.',
  },
  email_change: {
    subject: 'אישור כתובת מייל חדשה ב-Tavitly',
    title: 'אישור שינוי כתובת המייל',
    body: 'ביקשתם לשנות את כתובת המייל בחשבון Tavitly. לחצו לאישור.',
    button: 'אישור השינוי',
    note: 'לא ביקשתם את השינוי? כתבו לנו ל־info@tavitly.co.il.',
  },
};

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function verifyUrl(supabaseUrl: string, tokenHash: string, type: string, redirectTo: string): string {
  const q = new URLSearchParams({ token: tokenHash, type, redirect_to: redirectTo || 'https://tavitly.co.il/' });
  return `${supabaseUrl.replace(/\/$/, '')}/auth/v1/verify?${q.toString()}`;
}

function frame(title: string, inner: string, note: string): string {
  return `<!DOCTYPE html><html lang="he" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f6f7f2;font-family:Arial,Helvetica,sans-serif;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f6f7f2;padding:24px 0;"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border-radius:16px;padding:32px 28px;text-align:right;direction:rtl;">
<tr><td style="text-align:center;padding-bottom:16px;"><img src="https://tavitly.co.il/img/icon-192.png" width="56" height="56" alt="Tavitly" style="border-radius:12px;"></td></tr>
<tr><td style="font-size:22px;font-weight:bold;color:#14532d;padding-bottom:12px;">${esc(title)}</td></tr>
${inner}
<tr><td style="font-size:13px;line-height:1.6;color:#6b7280;">${esc(note)}</td></tr>
<tr><td style="font-size:12px;color:#9ca3af;padding-top:20px;border-top:1px solid #eef1e8;text-align:center;">Tavitly · מה באמת יש בתווית · <a href="https://tavitly.co.il" style="color:#15803d;">tavitly.co.il</a></td></tr>
</table></td></tr></table></body></html>`;
}

function linkMessage(to: string, c: Copy, url: string): Message {
  const inner = `<tr><td style="font-size:16px;line-height:1.6;color:#1f2937;padding-bottom:24px;">${esc(c.body)}</td></tr>
<tr><td style="text-align:center;padding-bottom:24px;"><a href="${esc(url)}" style="display:inline-block;background:#15803d;color:#ffffff;text-decoration:none;font-size:16px;font-weight:bold;padding:14px 28px;border-radius:999px;">${esc(c.button)}</a></td></tr>`;
  // גרסת טקסט רגיל לצד ה-HTML: עוזרת למיילים להגיע לתיבה הראשית ולא לספאם
  const text = `${c.title}\n\n${c.body}\n\n${c.button}:\n${url}\n\n${c.note}\n\nTavitly · tavitly.co.il`;
  return { to, subject: c.subject, html: frame(c.title, inner, c.note), text };
}

function codeMessage(to: string, code: string): Message {
  const title = 'קוד אימות';
  const body = 'כדי להמשיך, הקלידו את הקוד הזה באתר:';
  const note = 'לא ביקשתם קוד? אפשר להתעלם מהמייל הזה.';
  const inner = `<tr><td style="font-size:16px;line-height:1.6;color:#1f2937;padding-bottom:12px;">${esc(body)}</td></tr>
<tr><td style="text-align:center;padding-bottom:24px;font-size:30px;font-weight:bold;letter-spacing:6px;color:#14532d;direction:ltr;">${esc(code)}</td></tr>`;
  return { to, subject: 'קוד אימות מ-Tavitly', html: frame(title, inner, note), text: `${title}\n\n${body}\n${code}\n\n${note}` };
}

// מחזיר את כל המיילים שצריך לשלוח עבור בקשה אחת (בשינוי מייל מאובטח יש שניים)
function buildMessages(user: User, d: EmailData, supabaseUrl: string): Message[] {
  const type = d.email_action_type;
  if (type === 'reauthentication') return [codeMessage(user.email, d.token)];

  if (type === 'email_change') {
    const c = COPY.email_change;
    const out: Message[] = [];
    // שימו לב: לפי התיעוד של Supabase השמות הפוכים. token_hash_new הולך לכתובת הנוכחית, token_hash לכתובת החדשה
    if (d.token_hash_new && user.email) out.push(linkMessage(user.email, c, verifyUrl(supabaseUrl, d.token_hash_new, 'email_change', d.redirect_to)));
    if (d.token_hash && (user.new_email || !d.token_hash_new)) out.push(linkMessage(user.new_email || user.email, c, verifyUrl(supabaseUrl, d.token_hash, 'email_change', d.redirect_to)));
    return out;
  }

  const c = COPY[type] || COPY.magiclink;
  return [linkMessage(user.email, c, verifyUrl(supabaseUrl, d.token_hash, type, d.redirect_to))];
}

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

// Send Email Hook של Supabase: כל מיילי המערכת של Tavitly עוברים כאן.
// קודם מנסים לשלוח דרך Resend. אם זה נכשל או שהמכסה שלו נגמרה לפי המונה המשותף, עוברים לספק הבא.
// המונה (quota.sql) משותף עם המייל השבועי, שמקבל רק עד 60% מהמכסה: מיילי החשבון תמיד קודמים.
// אם המונה לא זמין, שולחים בכל זאת: משתמש ששכח סיסמה לא יישאר בלי מייל בגלל המונה.
//
// סודות (מוגדרים ב-Supabase תחת Edge Functions ← Secrets, אף פעם לא בקוד):
//   SEND_EMAIL_HOOK_SECRET  הסוד של ה-Hook (נוצר ב-Authentication ← Hooks)
//   RESEND_API_KEY          מפתח שליחה של Resend
//   BREVO_API_KEY           מפתח API של Brevo
// SUPABASE_URL מוגדר אוטומטית בכל Edge Function.


const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json(405, { error: { http_code: 405, message: 'method not allowed' } });

  const payload = await req.text();
  let user: User, emailData: EmailData;
  try {
    const secret = (Deno.env.get('SEND_EMAIL_HOOK_SECRET') ?? '').replace('v1,whsec_', '');
    ({ user, email_data: emailData } = new Webhook(secret).verify(payload, Object.fromEntries(req.headers)) as { user: User; email_data: EmailData });
  } catch {
    // בקשה שלא נחתמה על ידי Supabase: לא שולחים כלום
    return json(401, { error: { http_code: 401, message: 'invalid signature' } });
  }

  try {
    const env = (k: string) => Deno.env.get(k);
    const messages = buildMessages(user, emailData, env('SUPABASE_URL') ?? '');
    const key = serviceKey(env);
    const rpc = key ? rpcClient(env('SUPABASE_URL') ?? '', key) : null;
    for (const m of messages) {
      // הגנה מניצול: יותר מדי מיילים לאותה כתובת ביום לא נשלחים (בלי לחשוף את זה למי שמנסה)
      if (rpc) {
        let fine = true;
        try { fine = (await rpc('email_recipient_ok', { p_hash: await sha256hex(m.to), p_cap: RECIPIENT_DAY_CAP })) !== false; } catch (_) { fine = true; }
        if (!fine) { console.log(`skipped ${emailData.email_action_type}: daily cap for this address`); continue; }
      }
      const used = await send(m, env, rpc ? { take: taker(rpc, emailData.email_action_type) } : {});
      // ביומן רק סוג המייל והספק, בלי כתובות מייל
      console.log(`sent ${emailData.email_action_type} via ${used}`);
    }
    return json(200, {});
  } catch (e) {
    console.error(`send failed (${emailData.email_action_type}): ${(e as Error).message}`);
    // ההודעה הזו מגיעה לאתר, שמציג למשתמש "לא הצלחנו לשלוח את המייל כרגע"
    return json(500, { error: { http_code: 500, message: 'Error sending email' } });
  }
});
