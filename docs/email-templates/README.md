# תבניות מייל בעברית ל-Supabase

כל תבנית מודבקת ב-Supabase תחת **Authentication ← Email Templates**.

| קובץ | תבנית ב-Supabase | נושא (Subject) |
|---|---|---|
| confirm-signup.html | Confirm signup | אישור ההרשמה ל-Tavitly |
| reset-password.html | Reset Password | איפוס סיסמה ב-Tavitly |
| magic-link.html | Magic Link | קישור כניסה ל-Tavitly |
| change-email.html | Change Email Address | אישור כתובת מייל חדשה ב-Tavitly |

ב-HTML משתמשים רק במשתנה `{{ .ConfirmationURL }}` של Supabase. אין בקבצים מפתחות או מידע סודי.

## שליחה דרך Resend (SMTP)
ההגדרה נמצאת ב-Supabase תחת **Authentication ← SMTP Settings**.

| שדה | ערך |
|---|---|
| Host | smtp.resend.com |
| Port | 465 |
| Username | resend |
| Password | מפתח API של Resend (הרשאת Sending access בלבד, דומיין tavitly.co.il) |
| Sender email | noreply@tavitly.co.il |
| Sender name | Tavitly |

המפתח לא נשמר בריפו ולא בשום קובץ. מדביקים אותו רק ב-Supabase.
