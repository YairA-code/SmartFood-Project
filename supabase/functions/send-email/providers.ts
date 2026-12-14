// שליחה דרך ספקי המייל, לפי סדר עדיפות: Resend ואז Brevo
import type { Message } from './email.ts';

const FROM_EMAIL = 'noreply@tavitly.co.il';
const FROM_NAME = 'Tavitly';
const TIMEOUT_MS = 8000;

async function viaResend(m: Message, key: string): Promise<void> {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: `${FROM_NAME} <${FROM_EMAIL}>`, to: [m.to], subject: m.subject, html: m.html, text: m.text }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`resend ${res.status}`);
}

async function viaBrevo(m: Message, key: string): Promise<void> {
  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': key, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ sender: { name: FROM_NAME, email: FROM_EMAIL }, to: [{ email: m.to }], subject: m.subject, htmlContent: m.html, textContent: m.text }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`brevo ${res.status}`);
}

// שולח מייל אחד: עובר על הספקים לפי הסדר עד שאחד מצליח
export async function send(m: Message, env: (k: string) => string | undefined): Promise<string> {
  const providers: [string, (m: Message, k: string) => Promise<void>, string | undefined][] = [
    ['resend', viaResend, env('RESEND_API_KEY')],
    ['brevo', viaBrevo, env('BREVO_API_KEY')],
  ];
  const errors: string[] = [];
  for (const [name, fn, key] of providers) {
    if (!key) continue;
    try { await fn(m, key); return name; }
    catch (e) { errors.push(String((e as Error).message || e)); }
  }
  throw new Error(`all providers failed: ${errors.join(', ') || 'no provider configured'}`);
}
