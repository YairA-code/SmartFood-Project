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

// הכנת התמונה: גודל שבו האותיות בגובה שטסרקט קורא היטב, גווני אפור, וסף מקומי (Bradley)
// שהופך את הטקסט לשחור על לבן גם כשהתאורה לא אחידה, יש צל של היד או ברק על האריזה.
async function prepare(bmp, binarize) {
  const long = Math.max(bmp.width, bmp.height);
  const scale = long > 2400 ? 2400 / long : long < 1600 ? Math.min(2, 1600 / long) : 1;
  const w = Math.round(bmp.width * scale), h = Math.round(bmp.height * scale);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bmp, 0, 0, w, h);
  const img = ctx.getImageData(0, 0, w, h); const d = img.data;
  if (!binarize) {
    for (let i = 0; i < d.length; i += 4) {
      const v = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      d[i] = d[i + 1] = d[i + 2] = Math.max(0, Math.min(255, (v - 128) * 1.35 + 128));
    }
    ctx.putImageData(img, 0, 0);
    return c;
  }
  const g = new Float32Array(w * h);
  for (let i = 0, j = 0; j < g.length; i += 4, j++) g[j] = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
  const I = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) {
    let row = 0;
    for (let x = 0; x < w; x++) { row += g[y * w + x]; I[(y + 1) * (w + 1) + x + 1] = I[y * (w + 1) + x + 1] + row; }
  }
  const r = Math.max(8, Math.round(Math.max(w, h) / 32)), T = 0.12;
  let dark = 0;
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1);
      const area = (y1 - y0) * (x1 - x0);
      const s = I[y1 * (w + 1) + x1] - I[y0 * (w + 1) + x1] - I[y1 * (w + 1) + x0] + I[y0 * (w + 1) + x0];
      const v = g[y * w + x] * area < s * (1 - T) ? 0 : 255;
      const k = (y * w + x) * 4; d[k] = d[k + 1] = d[k + 2] = v; d[k + 3] = 255;
      if (!v) dark++;
    }
  }
  // טקסט בהיר על רקע כהה (נפוץ באריזות): אם רוב התמונה יצאה שחורה, הופכים
  if (dark > w * h * 0.5) for (let k = 0; k < d.length; k += 4) d[k] = d[k + 1] = d[k + 2] = 255 - d[k];
  ctx.putImageData(img, 0, 0);
  return c;
}

export async function readLabel(file, onProgress = () => {}) {
  const T = await loadEngine();
  const worker = await T.createWorker('heb', 1, {
    workerPath: dir() + 'worker.min.js', corePath: dir(), langPath: dir(), workerBlobURL: false, gzip: true,
    logger: m => { if (m.status === 'recognizing text') onProgress(m.progress); },
  });
  try {
    // שתי גרסאות של אותה תמונה: אפור עם ניגודיות (טוב לצילום נקי) ושחור-לבן בסף מקומי (טוב לתאורה
    // לא אחידה). בוחרים את הקריאה שבה יותר אותיות נקראו בביטחון גבוה.
    const bmp = await createImageBitmap(file);
    let best = null;
    for (const bin of [false, true]) {
      const { data } = await worker.recognize(await prepare(bmp, bin), {}, { text: true, blocks: true });
      const r = cleanLines(data);
      if (!best || r.score > best.score) best = r;
    }
    return ingredientsPart(best.text);
  } finally { worker.terminate(); }
}

// משאירים רק שורות שנקראו בביטחון סביר ושיש בהן בעיקר אותיות. שורות של רעש ("- 2 1 . / , . / / ₪--")
// נוצרות מברקוד, מטבלה או מקצה האריזה, ומלכלכות את הרשימה.
export function cleanLines(data) {
  const lines = [];
  for (const b of data.blocks || []) for (const p of b.paragraphs || []) for (const l of p.lines || []) lines.push(l);
  if (!lines.length) return { text: data.text || '', score: 0 };
  let score = 0;
  const kept = lines.filter(l => {
    const t = (l.text || '').trim();
    const letters = (t.match(/[א-תA-Za-z]/g) || []).length;
    const visible = t.replace(/\s/g, '').length || 1;
    const ok = letters >= 3 && letters / visible >= 0.5 && (l.confidence ?? 100) >= 55;
    if (ok) score += letters * (l.confidence ?? 50) / 100 * (/ר[כב]י?[בכ]ים/.test(t) ? 2 : 1);
    return ok;
  });
  // בתוך שורה טובה: מורידים מילים בודדות שנקראו בביטחון נמוך (כתמים, קצה האריזה)
  const lineText = l => {
    if (!l.words || !l.words.length) return l.text;
    const good = l.words.filter(w => (w.confidence ?? 100) >= 30).map(w => w.text).join(' ');
    return good.length >= l.text.trim().length * 0.6 ? good : l.text;
  };
  return { text: kept.map(l => lineText(l).trim()).join('\n'), score };
}

// רק החלק של רשימת הרכיבים: מהמילה "רכיבים" ועד הסימון התזונתי או האלרגנים.
// סובלני לטעויות קריאה נפוצות: ב/כ מתחלפות ("רביבים"), י חסרה ("רכבים").
export function ingredientsPart(text) {
  let t = String(text).replace(/\r/g, '').replace(/[|_~^<>\[\]{}]/g, ' ');
  const start = t.search(/(ה?מ?ר[כב]י?[בכ]ים|[כב]י[בכ]ים\s*[:：]|ingredients)\s*[:：.;]?/i);
  if (start >= 0) t = t.slice(start).replace(/^(ה?מ?ר[כב]י?[בכ]ים|[כב]י[בכ]ים|ingredients)\s*[:：.;]?\s*/i, 'רכיבים: ');
  t = t.split(/(ערכים תזונת|סימון תזונתי|מידע תזונתי|אלרגנ|[מז]?\u05b4?ידע על|עלול להכיל|יכול להכיל|לשמור ב|בתוקף עד|יצרן|מיוצר|י?בואן|משווק ע)/)[0];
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
