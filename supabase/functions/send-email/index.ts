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

import { Webhook } from 'https://esm.sh/standardwebhooks@1.0.0';
import { buildMessages, type User, type EmailData } from './email.ts';
import { send } from './providers.ts';
import { serviceKey, rpcClient, taker, sha256hex, RECIPIENT_DAY_CAP } from './quota.ts';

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
