// בדיקות מקומיות: node --experimental-strip-types supabase/functions/send-email/email_test.ts
import { buildMessages, verifyUrl } from './email.ts';
import { send } from './providers.ts';
let fails = 0; const ok = (c: boolean, m: string) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const SB = 'https://x.supabase.co';
const u = { email: 'a@test.dev', new_email: 'b@test.dev' };
const d = { token: '123456', token_hash: 'HASH', redirect_to: 'https://tavitly.co.il/', email_action_type: 'recovery' };
let ms = buildMessages(u, d, SB);
ok(ms.length === 1 && ms[0].to === 'a@test.dev', 'recovery: one mail to user');
ok(ms[0].subject === 'איפוס סיסמה ב-Tavitly', 'recovery: hebrew subject');
ok(ms[0].html.includes('https://x.supabase.co/auth/v1/verify?token=HASH&amp;type=recovery&amp;redirect_to=https%3A%2F%2Ftavitly.co.il%2F'), 'recovery: verify link in html');
ok(ms[0].text.includes('https://x.supabase.co/auth/v1/verify?token=HASH&type=recovery'), 'recovery: plain-text link');
ms = buildMessages(u, { ...d, email_action_type: 'signup' }, SB); ok(ms[0].subject.startsWith('אישור ההרשמה'), 'signup subject');
ms = buildMessages(u, { ...d, email_action_type: 'reauthentication' }, SB); ok(ms[0].html.includes('123456'), 'reauth shows code');
ms = buildMessages(u, { ...d, email_action_type: 'email_change', token_hash_new: 'CUR', token_new: '9' }, SB);
ok(ms.length === 2 && ms[0].to === 'a@test.dev' && ms[0].html.includes('token=CUR') && ms[1].to === 'b@test.dev' && ms[1].html.includes('token=HASH'), 'secure email change: 2 mails, reversed hashes');
ms = buildMessages(u, { ...d, email_action_type: 'email_change', token_hash_new: '' }, SB);
ok(ms.length === 1 && ms[0].to === 'b@test.dev', 'email change (non-secure): one mail to new address');
ok(verifyUrl(SB + '/', 'h', 'signup', '').includes('redirect_to=https%3A%2F%2Ftavitly.co.il%2F') , 'empty redirect falls back to site');

// fallback: Resend נכשל (429) ו-Brevo מצליח
const calls: string[] = [];
const env = (k: string) => ({ RESEND_API_KEY: 'r', BREVO_API_KEY: 'b' } as Record<string,string>)[k];
globalThis.fetch = (async (url: string) => { calls.push(String(url)); return new Response('{}', { status: String(url).includes('resend') ? 429 : 201 }); }) as typeof fetch;
const m = buildMessages(u, d, SB)[0];
ok(await send(m, env) === 'brevo' && calls.length === 2, 'falls back to brevo when resend fails');
calls.length = 0;
globalThis.fetch = (async (url: string) => { calls.push(String(url)); return new Response('{}', { status: 200 }); }) as typeof fetch;
ok(await send(m, env) === 'resend' && calls.length === 1, 'uses resend first when it works');
globalThis.fetch = (async () => new Response('{}', { status: 500 })) as typeof fetch;
let threw = false; try { await send(m, env); } catch { threw = true; } ok(threw, 'throws when both fail');
threw = false; try { await send(m, () => undefined); } catch { threw = true; } ok(threw, 'throws when no keys configured');
console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
