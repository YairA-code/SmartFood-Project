// ============================================================
// Tavitly — כל הכתובות במקום אחד
// מחליפים שרת? משנים כאן, מעדכנים את connect-src בראש index.html, ומריצים node tools/build-js.mjs
// (הבנייה נכשלת אם שכחו). האפליקציה טוענת את האתר עצמו, ולכן אין צורך להעלות גרסה חדשה לחנות. ראו docs/app.md
// ============================================================
export const SITE_URL = 'https://tavitly.co.il/';
// שרת החשבונות. המפתח הוא המפתח הציבורי (publishable), שמיועד להופיע בקוד של האתר
export const API_URL = 'https://fcwsxzsghqqljqwwgarv.supabase.co';
export const API_KEY = 'sb_publishable_DwBuaHhVcL0rIIRn6Xw_GA_RLe1xUrM';
// גרסת האפליקציה הנמוכה ביותר שהאתר עדיין תומך בה. מעלים רק אם פעם יהיה שינוי שמחייב עדכון מהחנות
export const MIN_APP_VERSION = 1;
export const STORE_URL = 'https://play.google.com/store/apps/details?id=il.co.tavitly.app';
// מדליקים כשנפתח מסלול הבדיקה בחנות: מציג בעמוד הבית הזמנה לבודקים (#/testers). מכבים כשהבדיקה נגמרת
export const TESTING_OPEN = false;
