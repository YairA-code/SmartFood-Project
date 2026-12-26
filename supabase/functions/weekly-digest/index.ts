// weekly-digest: מייל על שינויי מחיר ורכיבים במוצרים השמורים ובמוצרי הסל (השם נשאר מהגרסה השבועית).
// רץ פעם ביום (pg_cron). משתמש שביקש עדכון מקבל מייל רק כשיש שינוי, ולכל היותר פעם ב-3 ימים.
// המכסה: המייל השבועי משתמש רק עד 60% מהמכסה החינמית של כל ספק (לפי המונה המשותף), ומתחיל
// מ-Brevo (המכסה הגדולה), כך ש-Resend נשאר פנוי למיילי החשבון. כשהמכסה של היום נגמרת, השאר
// נדחים למחר (מי שלא קיבל מייל יותר משבוע נכנס לתור בכל יום, עד שיקבל).
// גם מטפל בקישור ההפסקה שבכל מייל. פרטים: README.md שבתיקייה.
import { send, LIMITS } from '../send-email/providers.ts';
import { serviceKey, serviceHeaders, rpcClient, taker, monthShare, DIGEST_SHARE } from '../send-email/quota.ts';
import { parseBarcodes, tracked, gapDays, buildItems, nextSnap, baseline, hasNews, compose, unsubToken, validUnsub, type PriceRows, type Snap, type Info } from './digest.ts';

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
