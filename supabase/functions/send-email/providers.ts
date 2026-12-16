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

// שולח מייל אחד: עובר על הספקים לפי הסדר עד שאחד מצליח
export async function send(m: Message, env: (k: string) => string | undefined): Promise<string> {
  const providers: [string, (m: Message, k: string) => Promise<void>, string | undefined][] = [
    ['resend', viaResend, env('RESEND_API_KEY')],
    ['brevo', viaBrevo, env('BREVO_API_KEY')],
    ['mailjet', viaMailjet, env('MAILJET_API_KEY')],
    ['smtp2go', viaSmtp2go, env('SMTP2GO_API_KEY')],
  ];
  const errors: string[] = [];
  for (const [name, fn, key] of providers) {
    if (!key) continue;
    try { await fn(m, key); return name; }
    catch (e) { errors.push(String((e as Error).message || e)); }
  }
  throw new Error(`all providers failed: ${errors.join(', ') || 'no provider configured'}`);
}
