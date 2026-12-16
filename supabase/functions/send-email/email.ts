// בניית מיילי המערכת של Tavitly (אישור הרשמה, איפוס סיסמה וכו').
// קוד "טהור": בלי רשת ובלי סודות, כדי שאפשר יהיה לבדוק אותו מקומית.

export type User = { email: string; new_email?: string };
export type EmailData = {
  token: string;
  token_hash: string;
  redirect_to: string;
  email_action_type: string;
  site_url?: string;
  token_new?: string;
  token_hash_new?: string;
};
export type Message = { to: string; subject: string; html: string; text: string; headers?: Record<string, string> };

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

export function verifyUrl(supabaseUrl: string, tokenHash: string, type: string, redirectTo: string): string {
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
export function buildMessages(user: User, d: EmailData, supabaseUrl: string): Message[] {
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
