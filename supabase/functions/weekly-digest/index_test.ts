// בדיקת הפונקציה כולה מול מסד נתונים מדומה: node --experimental-strip-types supabase/functions/weekly-digest/index_test.ts
import { readFileSync } from 'node:fs';
let fails = 0; const ok = (c: boolean, m: string) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

const U1 = '11111111-2222-3333-4444-555555555555', U2 = '21111111-2222-3333-4444-555555555555', U3 = '31111111-2222-3333-4444-555555555555';
const ENV: Record<string, string> = { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_ROLE_KEY: 'eyJservice', BREVO_API_KEY: 'b', RESEND_API_KEY: 'r' };
let handler: (r: Request) => Promise<Response> = async () => new Response();
(globalThis as any).Deno = { env: { get: (k: string) => ENV[k] }, serve: (h: any) => { handler = h; } };

const on = [{ on: true, at: 1 }];
const userData = [
  { user_id: U1, data: { 'tavitly-digest': on, 'tavitly-saved': [{ k: 'b:7290002587200', n: 'שמן' }] } },
  { user_id: U2, data: { 'tavitly-digest': [{ on: false, at: 2 }], 'tavitly-saved': [{ k: 'b:7290002587200', n: 'שמן' }] } },
  { user_id: U3, data: { 'tavitly-digest': on, 'tavitly-saved': [{ k: 'b:7290002587200', n: 'שמן' }] } },
];
let state: any[] = [], ings = 'שמן זית';
let usage = 0, quotaFull = false;
const sent: any[] = [], upserts: any[] = [], patches: any[] = [];
const today = new Date().toISOString().slice(0, 10);
globalThis.fetch = (async (url: string, init: any = {}) => {
  const u = String(url), body = init.body ? JSON.parse(init.body) : null;
  const j = (x: unknown, s = 200) => new Response(JSON.stringify(x), { status: s });
  if (u.endsWith('/rpc/digest_secret')) return j('topsecret');
  if (u.endsWith('/rpc/email_take')) { if (quotaFull || usage >= body.p_day_cap) return j(false); usage++; return j(true); }
  if (u.endsWith('/rpc/email_month_usage')) return j([{ provider: 'brevo', used: usage }]);
  if (u.endsWith('/rpc/email_alert_once')) return j(true);
  if (u.includes('/rest/v1/user_data?select=user_id,data')) return j(userData);
  if (u.includes('/rest/v1/user_data?select=data')) return j([{ data: userData[0].data }]);
  if (u.includes('/rest/v1/user_data?user_id=eq.')) { patches.push(body); return new Response(null, { status: 204 }); }
  if (u.includes('/rest/v1/digest_state?select=*')) return j(state);
  if (u.endsWith('/rest/v1/digest_state')) { upserts.push(body); return new Response(null, { status: 201 }); }
  if (u.includes('/auth/v1/admin/users/')) return j({ email: 'x@test.dev', email_confirmed_at: '2026-01-01' });
  if (u.endsWith('data/prices/meta.json')) return j({ date: today });
  if (u.endsWith('js/barcodes.js')) return new Response(readFileSync(new URL('../../../js/barcodes.js', import.meta.url), 'utf8'));
  if (u.includes('data/catalog/c-00.json')) return j([{ c: '7290002587200', n: 'שמן', i: ings }]);
  if (u.includes('data/prices/p-00.json')) return j({ '7290002587200': [['zolvebegadol', 21.9, 21.9, 1]] });
  if (u.includes('brevo.com')) { sent.push({ via: 'brevo', body }); return j({}, 201); }
  if (u.includes('resend.com')) { sent.push({ via: 'resend', body }); return j({}); }
  return new Response('not mocked ' + u, { status: 599 });
}) as typeof fetch;

await import('./index.ts');
const call = (secret: string, body = {}) => handler(new Request('https://sb.test/functions/v1/weekly-digest', { method: 'POST', headers: { 'x-digest-secret': secret }, body: JSON.stringify(body) }));

ok((await call('wrong')).status === 403, 'run without the secret is refused');
let r = await (await call('topsecret', { only: U1 })).json();
ok(r.sent === 1 && sent.length === 1 && sent[0].via === 'brevo', 'first digest goes out via brevo (resend kept for account emails)');
ok(sent[0].body.subject === 'Tavitly: המחירים של המוצרים ששמרתם' && sent[0].body.headers['List-Unsubscribe'].includes(`u=${U1}`), 'subject and unsubscribe header');
ok(upserts.at(-1).last_sent && upserts.at(-1).pending === false && upserts.at(-1).snap['7290002587200'].p === 21.9, 'state saved after sending');
r = await (await call('topsecret', { only: U2 })).json();
ok(r.candidates === 0, 'user who turned the email off gets nothing');

// מכסה: המונה מלא -> לא נשלח, המשתמשים מסומנים כממתינים, ונשלחת התראה (שגם היא נעצרת במונה המלא)
sent.length = 0; upserts.length = 0; quotaFull = true;
r = await (await call('topsecret', { only: U3 })).json();
ok(r.sent === 0 && r.deferred === 1 && sent.every(x => (x.body.to?.[0]?.email || x.body.to?.[0]) === 'info@tavitly.co.il'), 'quota full -> digest deferred, no digest sent');
ok(sent.length === 1 && /התראת מכסת/.test(sent[0].body.subject), 'quota alert goes to info@ (once)');
ok(upserts.some(x => Array.isArray(x) && x[0].user_id === U3 && x[0].pending === true), 'deferred user marked pending');
quotaFull = false; state = [{ user_id: U3, pending: true, last_sent: null, snap: {}, unsub_at: null }];
r = await (await call('topsecret')).json();
ok(r.sent >= 1 && sent.some(s => s.via === 'brevo'), 'pending user is picked up on the next daily run, regardless of weekday');

// שינוי ברכיבים: מייל אחרי 3 ימים למי שביקש "כשיש שינוי", ואחרי שבוע למי שאישר מייל שבועי
const ago = (d: number) => new Date(Date.now() - d * 864e5).toISOString();
const { ingKey } = await import('./digest.ts');
const snap0 = { '7290002587200': { p: 21.9, d: '2026-01-01', i: ingKey('שמן זית') } };
const st = (id: string, d: number, snap: object = snap0) => ({ user_id: id, pending: false, last_sent: ago(d), snap, unsub_at: null });
(userData[0].data as any)['tavitly-digest'] = [{ on: true, at: 1, f: 'c' }];
ings = 'שמן זית, מלח';
sent.length = 0; state = [st(U1, 2), st(U3, 4)];
r = await (await call('topsecret')).json();
ok(r.candidates === 0 && !sent.length, 'no email before 3 days (or a week, for weekly consent)');
state = [st(U1, 3), st(U3, 4)];
r = await (await call('topsecret')).json();
ok(r.sent === 1 && /רכיבים/.test(sent[0].body.subject), 'ingredient change is emailed after 3 days');
ings = 'שמן זית'; sent.length = 0; upserts.length = 0; state = [st(U1, 30), st(U3, 30, {})];
r = await (await call('topsecret')).json();
ok(r.sent === 0 && r.nothing === 2 && !sent.length, 'nothing changed: no email');
ok(upserts.length === 1 && upserts[0].user_id === U3 && upserts[0].snap['7290002587200'].p === 21.9 && !('last_sent' in upserts[0]), 'new product gets a baseline without an email');

// קישור ההפסקה
const { unsubToken } = await import('./digest.ts');
const t = await unsubToken('topsecret', U1);
let res = await handler(new Request(`https://sb.test/functions/v1/weekly-digest?u=${U1}&t=${t}`));
ok(res.status === 303 && res.headers.get('location')!.endsWith('#/account/unsubscribed'), 'valid unsubscribe link redirects to the confirmation page');
ok(patches.at(-1)['data']['tavitly-digest'][0].on === false && upserts.some(x => !Array.isArray(x) && x.user_id === U1 && x.unsub_at), 'unsubscribe turns the email off and records it');
res = await handler(new Request(`https://sb.test/functions/v1/weekly-digest?u=${U1}&t=forged`));
ok(res.status === 303 && res.headers.get('location')!.endsWith('#/account'), 'forged link does nothing');
res = await handler(new Request(`https://sb.test/functions/v1/weekly-digest?u=${U1}&t=${t}`, { method: 'POST' }));
ok(res.status === 200, 'one-click unsubscribe from the mail app (POST)');
console.log(fails ? `${fails} FAILED` : 'ALL PASSED'); if (fails) process.exit(1);
