// weekly-digest: המייל השבועי עם המחירים של המוצרים השמורים.
// רץ פעם ביום (pg_cron), וכל משתמש שביקש עדכון מקבל אותו ביום קבוע בשבוע.
// גם מטפל בקישור ההפסקה שבכל מייל. פרטים: README.md שבתיקייה.
import { send } from '../send-email/providers.ts';
import { parseBarcodes, weekday, buildItems, nextSnap, compose, unsubToken, validUnsub, type Saved, type PriceRows, type Snap } from './digest.ts';

const env = (k: string) => Deno.env.get(k);
const SB = env('SUPABASE_URL') || '';
const SR = env('SUPABASE_SERVICE_ROLE_KEY') || '';
const SITE_URL = 'https://tavitly.co.il/';
const MAX_PER_RUN = 80; // מתחת למכסה היומית החינמית של Resend (100), עם מקום למיילי ההרשמה והסיסמה

type State = { user_id: string; snap: Snap | null; last_sent: string | null; unsub_at: string | null };

async function db(path: string, init: RequestInit = {}): Promise<Response> {
  return fetch(SB + path, { ...init, headers: { apikey: SR, Authorization: `Bearer ${SR}`, 'Content-Type': 'application/json', ...(init.headers || {}) } });
}
async function json<T>(r: Response): Promise<T> { if (!r.ok) throw new Error(`HTTP ${r.status}`); return await r.json() as T; }

// הסוד נשמר ב-Vault של מסד הנתונים ונקרא דרך service role, כך שאף אדם לא צריך להעתיק אותו
let secret = '';
async function getSecret(): Promise<string> {
  if (!secret) { try { secret = (await json<string>(await db('/rest/v1/rpc/digest_secret', { method: 'POST', body: '{}' }))) || ''; } catch (_) { secret = ''; } }
  return secret;
}

async function saveState(row: Partial<State> & { user_id: string }) {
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
  const day = now.getUTCDay();
  const users: { user_id: string; data: Record<string, unknown> }[] = [];
  for (let from = 0; ; from += 1000) {
    const page = await json<typeof users>(await db(`/rest/v1/user_data?select=user_id,data&order=user_id`, { headers: { Range: `${from}-${from + 999}` } }));
    users.push(...page);
    if (page.length < 1000) break;
  }
  const states = new Map((await json<State[]>(await db('/rest/v1/digest_state?select=*'))).map(s => [s.user_id, s]));

  const wants = users.filter(u => {
    if (only && u.user_id !== only) return false;
    const pick = (Array.isArray(u.data?.['tavitly-digest']) ? u.data['tavitly-digest'] as { on?: boolean; at?: number }[] : [])[0];
    if (!pick || pick.on !== true) return false;
    const st = states.get(u.user_id);
    if (st?.unsub_at && new Date(st.unsub_at).getTime() >= (pick.at || 0)) return false;
    if (only) return true;
    if (weekday(u.user_id) !== day) return false;
    return !st?.last_sent || now.getTime() - new Date(st.last_sent).getTime() > 6 * 864e5;
  });
  const report = { candidates: wants.length, sent: 0, nothing: 0, failed: 0 };
  if (!wants.length) return report;

  const meta = await json<{ date: string }>(await fetch(`${SITE_URL}data/prices/meta.json`));
  const barcodes = parseBarcodes(await (await fetch(`${SITE_URL}js/barcodes.js`)).text());
  const shards = new Map<string, Record<string, PriceRows>>();
  const prices = (code: string) => shards.get(code.slice(-2))?.[code];

  for (const u of wants) {
    if (report.sent >= MAX_PER_RUN) break;
    try {
      const saved = (Array.isArray(u.data?.['tavitly-saved']) ? u.data['tavitly-saved'] as Saved[] : []).filter(s => s && typeof s.k === 'string');
      if (!saved.length) { report.nothing++; continue; }
      for (const s of saved) {
        const code = s.k.startsWith('b:') ? s.k.slice(2) : barcodes[s.k.slice(2)];
        const key = code ? code.slice(-2) : '';
        if (key && !shards.has(key)) { const r = await fetch(`${SITE_URL}data/prices/p-${key}.json`); shards.set(key, r.ok ? await r.json() : {}); }
      }
      const st = states.get(u.user_id);
      const items = buildItems(saved, barcodes, prices, meta.date, st?.snap || {}, now);
      const user = await json<{ email?: string; email_confirmed_at?: string }>(await db(`/auth/v1/admin/users/${u.user_id}`));
      if (!user.email || !user.email_confirmed_at) { report.nothing++; continue; }
      const unsub = `${SB}/functions/v1/weekly-digest?u=${u.user_id}&t=${await unsubToken(await getSecret(), u.user_id)}`;
      const msg = compose(user.email, items, meta.date, !st?.last_sent, unsub);
      if (!msg) { report.nothing++; continue; }
      await send(msg, env);
      await saveState({ user_id: u.user_id, snap: nextSnap(items, meta.date), last_sent: now.toISOString() });
      report.sent++;
    } catch (e) {
      report.failed++;
      console.log(`digest failed: ${String((e as Error).message || e)}`); // בלי פרטי המשתמש בלוג
    }
  }
  return report;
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
