// שליחה דרך ספקי המייל, לפי סדר עדיפות: Resend, Brevo, Mailjet ואז SMTP2GO.
// ספק בלי מפתח מדלגים עליו, כך שאפשר להוסיף ספקים בלי לשנות את הקוד.
import type { Message } from './email.ts';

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
export const LIMITS: Record<string, { day: number; month: number }> = {
  resend: { day: 95, month: 2900 },     // Resend: 100 ביום, 3,000 בחודש
  brevo: { day: 290, month: 8700 },     // Brevo: 300 ביום
  mailjet: { day: 190, month: 5800 },   // Mailjet: 200 ביום, 6,000 בחודש
  smtp2go: { day: 190, month: 950 },    // SMTP2GO: 200 ביום, 1,000 בחודש
};
const VIA: Record<string, [(m: Message, k: string) => Promise<void>, string]> = {
  resend: [viaResend, 'RESEND_API_KEY'], brevo: [viaBrevo, 'BREVO_API_KEY'],
  mailjet: [viaMailjet, 'MAILJET_API_KEY'], smtp2go: [viaSmtp2go, 'SMTP2GO_API_KEY'],
};
export const ORDER = ['resend', 'brevo', 'mailjet', 'smtp2go'];

// take(provider): בודק במונה המשותף שנשארה מכסה, ואם כן סופר את המייל. false = לדלג על הספק.
// strict: אם המונה אומר שכל הספקים מלאים, לא שולחים (למייל השבועי).
// בלי strict (מיילי החשבון): אם כולם מלאים לפי המונה, מנסים בכל זאת, כי עדיף לנסות מאשר להשאיר משתמש בלי סיסמה.
export type SendOptions = { order?: string[]; take?: (provider: string) => Promise<boolean>; strict?: boolean };

// שולח מייל אחד: עובר על הספקים לפי הסדר עד שאחד מצליח
export async function send(m: Message, env: (k: string) => string | undefined, opts: SendOptions = {}): Promise<string> {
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
