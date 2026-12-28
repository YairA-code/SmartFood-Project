// ============================================================
// Tavitly — החומרים שמסומנים אצלנו "בעייתי", לפי מספר E או שם
// אותו חומר מקבל אותו סימון בכל צורת כתיבה: "E-250", "ניטריט הנתרן", "חומרים משמרים (E262 E250)"
// ============================================================
import { withoutNegations } from './declared.js?v=199';

const AZO = ['צבע אזו סינתטי. באיחוד האירופי מוצר שמכיל אותו חייב באזהרה על השפעה אפשרית על הפעילות והקשב של ילדים.',
  'A synthetic azo dye. In the EU, products containing it must carry a warning about a possible effect on children’s activity and attention.'];
const NIT = ['ניטריט או ניטרט, חומר משמר שנמצא בעיקר בבשר מעובד. ארגון הבריאות העולמי מסווג בשר מעובד כמסרטן לבני אדם.',
  'A nitrite or nitrate, a preservative found mostly in processed meat. The WHO classifies processed meat as carcinogenic to humans.'];
// [מספרי E, שמות, שם בעברית, שם באנגלית, הסבר]
const LIST = [
  [[102], /ט[א]?ר?טר?א?זין/, 'טרטרזין (E102)', 'Tartrazine (E102)', AZO],
  [[110], /ס[א]?נסט\s*ילו/, 'סאנסט ילו (E110)', 'Sunset yellow (E110)', AZO],
  [[122], /אזורובין|כרמואזין|קרמואזין/, 'אזורובין (E122)', 'Azorubine (E122)', AZO],
  [[124], /פונסו/, 'פונסו 4R (E124)', 'Ponceau 4R (E124)', AZO],
  [[129], /אדום\s*אלו{1,2}רה|אלורה\s*רד/, 'אדום אלורה (E129)', 'Allura red (E129)', AZO],
  [[171], /טיטניום/, 'טיטניום דו-חמצני (E171)', 'Titanium dioxide (E171)',
    ['צבע לבן שנאסר לשימוש במזון באיחוד האירופי ב-2022, כי לא ניתן היה לשלול נזק לחומר הגנטי.', 'A white coloring banned in food in the EU in 2022, because damage to genetic material could not be ruled out.']],
  [[249, 250], /ניטריט/, 'ניטריט', 'Nitrite', NIT],
  // במים מינרליים "ניטרט 5 מ"ג" הוא נתון בדיקה ולא חומר משמר
  [[251, 252], /ניטר(?:אט|ט)(?![א-ת])(?!\s*[:(\-]?\s*(?:NO|\d|פחות))/, 'ניטרט', 'Nitrate', NIT],
  [[320], /(?:^|[^A-Za-z])BHA(?![A-Za-z])|בוטיל\S*\s*הידרוקסי\s*-?\s*אני[סז]ול/, 'BHA (E320)', 'BHA (E320)',
    ['נוגד חמצון סינתטי. הסוכנות הבינלאומית לחקר הסרטן מסווגת אותו כ"מסרטן אפשרי" (קבוצה 2B).', 'A synthetic antioxidant. The International Agency for Research on Cancer classifies it as "possibly carcinogenic" (Group 2B).']],
];
// ויטמין B1 נקרא "תיאמין מונוניטראט", והוא לא חומר משמר
const B1 = /ת[יא]{1,3}מין[\s\-(]*(?:מונו|הידרו)?[\s\-]*ניטר\S*|מונו[\s\-]*ניטר\S*/g;
// "E250", "E-326, 250", "250 E"
const CODES = /E\s*-?\s*\d{3,4}[a-z]*(?:\s*[,/]\s*-?\d{3,4}(?![\d%.]))*|(?:^|[^\d.])\d{3}\s?E(?![\w-])/gi;

export function hazards(text) {
  const s = withoutNegations(String(text)).replace(B1, ' ');
  const codes = new Set((s.match(CODES) || []).flatMap(c => c.match(/\d{3,4}/g)).map(Number));
  return LIST.filter(([nums, re]) => nums.some(n => codes.has(n)) || re.test(s)).map(([, , he, en, why]) => ({ he, en, why }));
}
