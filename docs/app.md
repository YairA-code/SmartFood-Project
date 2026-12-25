# האפליקציה לאנדרואיד

האפליקציה פותחת את `https://tavitly.co.il/?app=<גרסה>` במסך מלא (Trusted Web Activity). אין בה תוכן משלה, ולכן **כל שינוי באתר מופיע בה מיד, בלי גרסה חדשה בחנות**.

| מה משתנה | מה עושים | צריך גרסה חדשה בחנות? |
|---|---|---|
| עיצוב, מוצרים, מחירים, מסכים | PR רגיל לאתר | לא |
| אחסון האתר (GitHub Pages → שרת אחר) | מעבירים את הקבצים ומפנים את הדומיין. חובה שגם `/.well-known/assetlinks.json` יוגש משם | לא |
| שרת החשבונות (Supabase) | `API_URL` ו-`API_KEY` ב-`js/config.js`, ו-`connect-src` ב-`index.html`. הבנייה נכשלת אם שכחו | לא |
| הדומיין עצמו | `host` ב-`android/app/build.gradle`. להשאיר את הדומיין הישן מפנה לחדש | כן |
| שם, אייקון, קיצורי דרך, דרישות חדשות של גוגל | `android/`, ולהעלות את `code` ב-1 | כן |

**לא משתנה לעולם:** מזהה האפליקציה `il.co.tavitly.app`.

## איך זה מחובר
- `js/boot.js` מזהה `?app=` ומוסיף `html.in-app`. `js/app-home.js` הוא מסך הבית של האפליקציה. לצפייה בדפדפן: `https://tavitly.co.il/?app=1`.
- `MIN_APP_VERSION` ב-`js/config.js`: אם פעם גרסה ישנה מדי, משתמשים יראו הודעת עדכון.
- הבנייה רצה ב-GitHub Actions (`android.yml`). קובץ הניסיון בלבד נבנה ב-PR.

## לפני ההעלאה הראשונה
1. ליצור מפתח העלאה, ולשמור אותו כסודות בריפו: `ANDROID_UPLOAD_KEYSTORE` (base64), `ANDROID_UPLOAD_PASSWORD`. הכינוי של המפתח: `upload`. המפתח לא נכנס לריפו.
2. אחרי ההעלאה הראשונה, להעתיק מ-Play Console (App integrity → App signing) את טביעת SHA-256 אל `.well-known/assetlinks.json`. עד אז מופיעה שורת כתובת בראש האפליקציה.
