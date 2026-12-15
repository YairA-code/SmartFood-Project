# send-email: מיילי המערכת עם ספק גיבוי

כל מיילי המערכת של Tavitly (אישור הרשמה, איפוס סיסמה, קישור כניסה, שינוי מייל, קוד אימות) עוברים דרך הפונקציה הזו.

**איך זה עובד:** קודם מנסים לשלוח דרך **Resend**. אם זה נכשל (למשל כי המכסה היומית נגמרה או שהשירות לא זמין), עוברים ל-**Brevo**, אחריו ל-**Mailjet** ואחריו ל-**SMTP2GO**. ספק שאין לו מפתח בסודות מדלגים עליו. אם כולם נכשלים, המשתמש רואה באתר הודעה ברורה עם הכתובת info@tavitly.co.il.

| ספק | חינם | בתשלום |
|---|---|---|
| Resend | 100 ביום, 3,000 בחודש | Pro: 20$ לחודש, 50,000 בחודש |
| Brevo | 300 ביום | Starter: מ-9$ לחודש |
| Mailjet | 200 ביום, 6,000 בחודש | Essential: מ-15$ לחודש |
| SMTP2GO | 200 ביום, 1,000 בחודש | Starter: מ-15$ לחודש |
| **ביחד** | **כ-800 ביום** | |

## קבצים
- `index.ts`: הפונקציה עצמה. מוודאת שהבקשה באמת מגיעה מ-Supabase ושולחת.
- `email.ts`: תוכן המיילים בעברית (נושא, טקסט, HTML וגרסת טקסט רגיל).
- `providers.ts`: השליחה דרך ארבעת הספקים, לפי הסדר.
- `email_test.ts`: בדיקות. מריצים עם `node --experimental-strip-types supabase/functions/send-email/email_test.ts`.

## סודות
מגדירים ב-Supabase תחת **Edge Functions ← Secrets**. הם אף פעם לא נכנסים לקוד או לריפו.

| שם | מה זה |
|---|---|
| `SEND_EMAIL_HOOK_SECRET` | נוצר כשמפעילים את ה-Hook (מתחיל ב-`v1,whsec_`) |
| `RESEND_API_KEY` | מפתח Resend עם הרשאת Sending access, לדומיין tavitly.co.il |
| `BREVO_API_KEY` | מפתח API של Brevo |
| `MAILJET_API_KEY` | מפתח וסוד של Mailjet בפורמט `API_KEY:SECRET_KEY` (עם נקודתיים ביניהם) |
| `SMTP2GO_API_KEY` | מפתח API של SMTP2GO (מתחיל ב-`api-`), עם הרשאת שליחה בלבד |

## הפעלה (פעם אחת)
1. **Brevo:**
   - פותחים חשבון חינמי.
   - תחת Senders, Domains & Dedicated IPs מוסיפים את tavitly.co.il ומוסיפים את רשומות ה-DNS שמופיעות שם ב-Cloudflare.
   - יוצרים מפתח API.
2. **פריסת הפונקציה:** ב-Supabase, תחת **Edge Functions ← Deploy a new function ← Via Editor**:
   - שם הפונקציה: `send-email`.
   - מדביקים קובץ `index.ts` אחד: התוכן של `email.ts`, אחריו `providers.ts` ואחריו `index.ts`, בלי שורות ה-import בין הקבצים. ככה הפונקציה פורסמה ב-14.12.2026.
   - מכבים את **Enforce JWT verification**. ה-Hook נחתם בסוד משלו, והפונקציה בודקת את החתימה.
3. **הפעלת ה-Hook:** ב-Supabase, תחת **Authentication ← Hooks ← Send Email hook**:
   - סוג: HTTPS.
   - הכתובת: `https://fcwsxzsghqqljqwwgarv.supabase.co/functions/v1/send-email`.
   - לוחצים Generate secret ומעתיקים את הסוד.
4. **סודות:** מדביקים את שלושת הסודות. הסוד מהשלב הקודם נכנס בתור `SEND_EMAIL_HOOK_SECRET`.
5. **בדיקה:** שולחים איפוס סיסמה לחשבון בדיקה, ובודקים ב-Edge Functions ← Logs שמופיעה השורה `sent recovery via resend`.

אחרי שה-Hook פעיל, Supabase כבר לא משתמש בהגדרות ה-SMTP. התבניות שבלוח הבקרה של Supabase נשארות רק לגיבוי ידני.
