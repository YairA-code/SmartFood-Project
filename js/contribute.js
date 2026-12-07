// ============================================================
// Tavitly — שיתוף רשימת רכיבים מצילום התווית עם כל המשתמשים
// המשתמש בוחר לשתף, ורק אז נשלחים לטופס גוגל הברקוד, שם המוצר ורשימת הרכיבים.
// לא נשלחים תמונה, מידע אישי או מזהה של המכשיר. אין כאן שום מפתח סודי:
// כתובת הטופס ציבורית ממילא. הבוט קורא את התשובות, מסנן אותן בבדיקת האיכות,
// והן נכנסות לאתר רק אחרי שהבעלים ממזג את ה-PR היומי.
// כל עוד FORM.action ריק, כפתור השיתוף לא מוצג.
// ============================================================

export const FORM = {
  action: 'https://docs.google.com/forms/d/e/1FAIpQLScWXx6dw6LRjjQLG6O98uJf5LAbrD-IfO9veU-SKd_qmuPhUA/formResponse', // https://docs.google.com/forms/d/e/<id>/formResponse
  code: 'entry.1850304535', // entry.<מספר> של שדה הברקוד
  name: 'entry.1611421562', // entry.<מספר> של שדה שם המוצר
  text: 'entry.1388037761', // entry.<מספר> של שדה רשימת הרכיבים
};

const STORE = 'smart-food-shared';
export const shareEnabled = () => /^https:\/\/docs\.google\.com\/forms\/d\/e\/[\w-]+\/formResponse$/.test(FORM.action) && FORM.code && FORM.text;

function all() { try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch (e) { return {}; } }
// מה ששותף: טביעה של הטקסט, כדי שאחרי תיקון אפשר יהיה לשתף שוב
const sig = t => String(t || '').replace(/\s+/g, ' ').trim();
export const wasShared = (code, text) => all()[code] === sig(text);

export async function shareLabel(code, name, text) {
  if (!shareEnabled()) throw new Error('disabled');
  const body = new URLSearchParams();
  body.set(FORM.code, String(code));
  if (FORM.name) body.set(FORM.name, String(name || '').slice(0, 200));
  body.set(FORM.text, sig(text).slice(0, 4000));
  // גוגל לא מחזיר תשובה שאפשר לקרוא (no-cors); שגיאת רשת בכל זאת זורקת
  await fetch(FORM.action, { method: 'POST', mode: 'no-cors', body, credentials: 'omit', referrerPolicy: 'no-referrer' });
  const list = all(); list[code] = sig(text);
  try { localStorage.setItem(STORE, JSON.stringify(list)); } catch (e) {}
}
