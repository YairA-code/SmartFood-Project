// ============================================================
// Tavitly: מאכלים שהמוצר עצמו הוא הרכיב (עגבנייה, ביצים, עדשים, דבש)
// על פרי, ירק או שקית עדשים לא תמיד מודפסת רשימת רכיבים, ואף רשת לא מפרסמת אותה.
// המיזוג היומי מסמן מוצר כזה ב-g (generic_foods.py, רק כשכל השם מובן), וכאן משלימים
// רשימה של רכיב אחד וטבלה כללית ממאגר התזונה הלאומי של משרד הבריאות.
// נתון אמיתי של המוצר תמיד גובר, ובכל מסך כתוב שאלה ערכים כלליים ולא מהאריזה.
// ============================================================
import { GENERIC } from './generic-data.js?v=213';

const LIQUID = /^(water|coffee|instant|greentea|beer|redwine|whitewine|whisky|vodka|gin|rum|brandy)$/;

// g: 'tomato' רשימה וטבלה, 'tomato:i' רשימה בלבד, 'date:v' טבלה בלבד
export function completeGeneric(e) {
  if (!e || !e.g) return e;
  const [key, only] = e.g.split(':');
  const x = GENERIC[key];
  if (!x) return e;
  const [ing, official, fresh, alcohol, per, rows] = x;
  const out = { ...e };
  if (!e.i && only !== 'v' && ing) { out.i = ing; out.s = 'self'; }
  if (!e.v && only !== 'i' && rows.length) {
    out.v = { p: per || '100 גרם', r: rows, s: 'moh', m: official };
    if (fresh) out.v.f = 1;      // פרי וירק טריים: הסוכר שבהם טבעי, והסימון האדום לא חל עליהם
    if (alcohol) out.v.a = 1;
    if (LIQUID.test(key)) out.v.l = 1;
  }
  return out;
}
