// ============================================================
// Tavitly — קריאת רשימת הרכיבים מתמונה (OCR) ומוצרים שהמשתמש הוסיף
// הזיהוי רץ בדפדפן בעזרת Tesseract (Apache-2.0), שמאוחסן באתר עצמו.
// התמונה לא נשלחת לשום שרת. התוצאה נשמרת רק במכשיר (localStorage),
// כדי שבסריקה הבאה של אותו ברקוד התשובה תופיע מיד.
// ============================================================

const dir = () => new URL('js/vendor/tesseract/', document.baseURI).href;
const STORE = 'smart-food-my-labels';
export const PIONEER_AT = 5;

let loading = null;
function loadEngine() {
  if (window.Tesseract) return Promise.resolve(window.Tesseract);
  if (loading) return loading;
  loading = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = dir() + 'tesseract.min.js';
    s.onload = () => resolve(window.Tesseract);
    s.onerror = () => { loading = null; reject(new Error('engine')); };
    document.head.appendChild(s);
  });
  return loading;
}

// הכנת התמונה: הצלע הארוכה ב-2000 פיקסלים (אותיות בגובה שטסרקט קורא היטב), גווני אפור, ואפשרות
// להפוך צבעים (טקסט בהיר על רקע כהה, נפוץ באריזות). בדקנו על צילומי תוויות אמיתיים (19.12.2026):
// אפור פשוט קרא יותר מילים נכון מסף מקומי (Bradley) ומהגברת ניגודיות, שמחקו חלקים מהאותיות.
function prepare(bmp, invert, side = 2000) {
  const s = side / Math.max(bmp.width, bmp.height);
  const w = Math.round(bmp.width * s), h = Math.round(bmp.height * s);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bmp, 0, 0, w, h);
  const img = ctx.getImageData(0, 0, w, h); const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    let v = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    if (invert) v = 255 - v;
    d[i] = d[i + 1] = d[i + 2] = v;
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

// אוצר המילים של רשימות הרכיבים במאגר (data/catalog/ocr-vocab.json, לפי שכיחות). משמש לשני דברים:
// לבחור בין שתי הקריאות (רגילה והפוכה) את זו שבה יותר מילים מוכרות, ולתקן מילה שנקראה עם אות או
// שתיים שגויות ("מפיסטר" ← "מפוסטר"). מילה קצרה (עד 3 אותיות) לא מתוקנת, כדי לא להמציא רכיב.
let vocabLoading = null;
function loadVocab() {
  if (!vocabLoading) vocabLoading = fetch(new URL('data/catalog/ocr-vocab.json', document.baseURI).href)
    .then(r => r.ok ? r.json() : []).catch(() => []).then(list => ({ list, set: new Set(list) }));
  return vocabLoading;
}
function editDistance(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]; let low = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      low = Math.min(low, cur[j]);
    }
    if (low > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}
const PREFIX = /^[והבמלש]/;
const known = (V, w) => V.set.has(w) || (PREFIX.test(w) && V.set.has(w.slice(1)));
export function vocabScore(text, V) {
  const ws = String(text).match(/[א-ת]{2,}/g) || [];
  return ws.length && V.list.length ? ws.filter(w => known(V, w)).length / ws.length : 0;
}
export function correctWords(text, V) {
  if (!V.list.length) return text;
  return String(text).replace(/[א-ת]{2,}/g, w => {
    if (known(V, w)) return w;
    const max = w.length <= 3 ? 0 : w.length <= 5 ? 1 : 2;
    if (!max) return w;
    for (const v of V.list) if (editDistance(w, v, max) <= max) return v;  // הרשימה לפי שכיחות: הנפוצה קודם
    return w;
  });
}

// האות E נקראת לפעמים כספרה 6 או 8 ("6300" במקום E300). מתקנים רק כשהמשך הוא מספר E אפשרי
export const fixENumbers = text => String(text).replace(/(^|[\s(,])[68€](1(?:4[0-5]\d|505|51[89]|52[01])|[1-9]\d\d)(?![\d%]|\.\d)/g, '$1E$2');

export async function readLabel(file, onProgress = () => {}) {
  const T = await loadEngine();
  const V = await loadVocab();
  let pass = 0;
  const worker = await T.createWorker('heb', 1, {
    workerPath: dir() + 'worker.min.js', corePath: dir(), langPath: dir(), workerBlobURL: false, gzip: true,
    logger: m => { if (m.status === 'recognizing text') onProgress((pass + m.progress) / 2); },
  });
  try {
    // בלוק טקסט אחד (PSM 6) קרא את התוויות טוב יותר מחלוקה אוטומטית לבלוקים
    await worker.setParameters({ tessedit_pageseg_mode: '6' });
    const bmp = await createImageBitmap(file);
    let best = null;
    const attempt = async (invert, side) => {
      const { data } = await worker.recognize(prepare(bmp, invert, side));
      const score = vocabScore(data.text, V);
      if (!best || score > best.score) best = { text: data.text, score, invert };
      pass = Math.min(pass + 1, 1);
    };
    for (const invert of [false, true]) await attempt(invert, 2000);
    // צילום מקרוב: האותיות ענקיות אחרי ההגדלה ל-2000, וטסרקט קורא אותן גרוע. מנסים גם קטן יותר
    for (const side of [1000, 600]) if (best.score < 0.75) for (const invert of [false, true]) await attempt(invert, side);
    // רוב המילים לא מוכרות: זו לא קריאה אלא רעש. עדיף לבקש צילום חוזר מאשר להציג רכיבים שלא כתובים שם
    if (V.list.length && best.score < 0.4) return '';
    // קודם מוצאים את החלק של הרכיבים בטקסט כפי שנקרא, ורק אז מתקנים מילים (כדי שהתיקון לא ישנה את הכותרת)
    return fixENumbers(correctWords(ingredientsPart(best.text), V));
  } finally { worker.terminate(); }
}

// רק החלק של רשימת הרכיבים: מהמילה "רכיבים" ועד הסימון התזונתי או האלרגנים.
// סובלני לטעויות קריאה נפוצות: ב/כ מתחלפות ("רביבים"), י חסרה ("רכבים").
export function ingredientsPart(text) {
  let t = String(text).replace(/\r/g, '').replace(/[|_~^<>\[\]{}]/g, ' ');
  const start = t.search(/(ה?מ?ר[כב]י?[בכ]ים|(?:^|[^א-ת])[א-ת]{0,4}[כב]?ינים\s*[:：]|ingredients)\s*[:：.;]?/i);
  if (start >= 0) t = t.slice(start).replace(/^(ה?מ?ר[כב]י?[בכ]ים|[^א-ת]?[א-ת]{0,4}[כב]?ינים|ingredients)\s*[:：.;]?\s*/i, 'רכיבים: ');
  t = t.split(/([לס]ימון\s+\S+\s+ל?ב?-?\s?100|ערכים תזונת|סימון תזונתי|מידע תזונתי|[אע]?[לכ]רגנ|מידע על|[מז]?\u05b4?ידע על|עלול להכיל|יכול להכיל|לשמור ב|בתוקף עד|יצרן|מיוצר|י?בואן|משווק ע)/)[0];
  // "מילים" ארוכות עם מעט אותיות שונות ("ההההאאהה") הן רעש של קצה האריזה או ברקוד
  t = t.split(/\s+/).filter(w => w.length < 6 || new Set(w).size > 3).join(' ');
  return t.replace(/\n+/g, ' ').replace(/\s+([,.:;)])/g, '$1').replace(/\s{2,}/g, ' ')
    .replace(/\.{2,}/g, '.').replace(/[,.]\s*[,.]/g, ',').trim()
    // שאריות קצרות בסוף ("5 - 2", "בש ה") הן רעש של השורה הבאה, לא רכיב
    .replace(/(\s+[^\s]{1,2})+$/, m => /\d%/.test(m) ? m : '').replace(/[^א-תA-Za-z0-9%)]+$/, '');
}

// ——— מוצרים שהמשתמש הוסיף (נשמרים רק במכשיר) ———
function all() { try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch (e) { return {}; } }
export function myLabel(code) { return all()[code] || null; }
export function myLabelCount() { return Object.keys(all()).length; }
export function saveMyLabel(code, entry) {
  const list = all(); const isNew = !list[code];
  list[code] = { ...entry, savedAt: new Date().toISOString().slice(0, 10) };
  try { localStorage.setItem(STORE, JSON.stringify(list)); } catch (e) { return false; }
  return isNew;
}
export function removeMyLabel(code) {
  const list = all(); delete list[code];
  try { localStorage.setItem(STORE, JSON.stringify(list)); } catch (e) {}
}

export const offAddUrl = code => `https://world.openfoodfacts.org/cgi/product.pl?type=search_or_add&action=process&code=${encodeURIComponent(code)}`;
