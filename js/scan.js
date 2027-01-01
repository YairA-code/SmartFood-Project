// ============================================================
// Tavitly — סורק ברקוד
// סורקים ברקוד במצלמה (או מקלידים אותו), ומגיעים ישר לדף המוצר.
// מוצר שלא נמצא במאגר שלנו נבדק מול המאגר הפתוח Open Food Facts
// (ללא מפתח API וללא הרשמה), ורשימת הרכיבים שלו מנותחת בדפדפן.
// ============================================================

import { fillRecall } from './recalls.js?v=212';
import { products } from './data.js?v=212';
import { escapeHtml, reportLinkHTML, fillContactLinks, contactEmail, ico, photoSrc } from './utils.js?v=212';
import { breadcrumb, renderProductCard, fillMoreAlts, artFigureHTML } from './components.js?v=212';
import { OFF_PHOTOS, offPhotoSrc } from './off-photos.js?v=212';
import { analyzeLabel, labelResultHTML, readQuality, unreadable, unreadableNoteHTML, READ_OK, jumpsHTML, showJump } from './widgets.js?v=212';
import { tavScore, scoreGaugeHTML, scoreExplainHTML } from './score.js?v=212';
import { redFlags } from './verdict.js?v=212';
import { saveButtonHTML, joinCard } from './account.js?v=212';
import { overallVerdict, overallHTML, wantsAlternative } from './overall.js?v=212';
import { readLabel, myLabel, myLabelCount, saveMyLabel, removeMyLabel, offAddUrl, PIONEER_AT } from './ocr.js?v=212';
import { avoidHTML, addHistory, historyHTML, clearHistory, getHistory } from './personal.js?v=212';
import { getNova } from './nova.js?v=212';
import { lookupCatalog, catalogMissed, lookupPrices, lookupOther, similarByName, noListKind } from './catalog.js?v=212';
import { pricesHTML, shekel } from './prices.js?v=212';
import { listButtonHTML } from './lists.js?v=212';
import { compareButtonHTML } from './compare.js?v=212';
import { shareEnabled, wasShared, shareLabel, requestProduct } from './contribute.js?v=212';
import { tr, EN } from './i18n.js?v=212';
import { nutritionHTML, fromOff, nutGapHTML, partialListHTML, dietSugarHTML, veganGapHTML } from './nutrition.js?v=212';
import { shareCard, SITE_URL } from './share.js?v=212';

const OFF_API = 'https://world.openfoodfacts.org/api/v2/product/';
const OFF_PAGE = 'https://world.openfoodfacts.org/product/';
// תמונות המוצרים במאגר: הנתיב אחרי התחילית הזאת נשמר בשדה im (תמונת החזית מ-Open Food Facts, 200 פיקסלים)
const OFF_IMG_BASE = 'https://images.openfoodfacts.org/images/products/';
const OFF_FIELDS = 'code,product_name,product_name_he,product_name_en,brands,quantity,ingredients_text_he,ingredients_text,ingredients_text_en,image_front_small_url,nutriments';
const HEBREW = /[֐-׿]/;

// ——————————————————————————————————————
// ברקודים
// ——————————————————————————————————————
export const cleanCode = raw => String(raw || '').replace(/\D/g, '').slice(0, 14);

// בדיקת ספרת הביקורת של EAN-8 / UPC-A / EAN-13 / GTIN-14
export function validCode(code) {
  if (!/^(\d{8}|\d{12,14})$/.test(code)) return false;
  const digits = [...code].map(Number);
  const check = digits.pop();
  const sum = digits.reverse().reduce((s, d, i) => s + d * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === check;
}

// UPC-E (8 ספרות, ברקוד מקוצר של מוצרים אמריקאיים): מרחיבים ל-UPC-A כדי שספרת הביקורת תיבדק נכון
export function expandUpcE(code) {
  if (!/^[01]\d{7}$/.test(code)) return '';
  const [n, a, b, c, d, e, f, k] = code;
  const body = f <= '2' ? `${a}${b}${f}0000${c}${d}${e}` : f === '3' ? `${a}${b}${c}00000${d}${e}` : f === '4' ? `${a}${b}${c}${d}00000${e}` : `${a}${b}${c}${d}${e}0000${f}`;
  return n + body + k;
}
// ברקוד שנקרא מהמצלמה: ניקוי, ו-UPC-E מורחב כשהוא לא עובר כ-EAN-8
export function readCode(raw) {
  const code = cleanCode(raw);
  if (code.length === 8 && !validCode(code)) { const a = expandUpcE(code); if (a && validCode(a)) return a; }
  return code;
}

// אותו ברקוד יכול להופיע עם או בלי אפסים מובילים (UPC-A מול EAN-13)
const strip = code => code.replace(/^0+/, '');
let index = null;
export function findByBarcode(code) {
  if (!index) {
    index = new Map();
    products.forEach(p => (p.barcodes || []).forEach(b => index.set(strip(b), p)));
  }
  return index.get(strip(code)) || null;
}

// מוצר דומה מהמאגר שלנו, לפי שם ומותג (הצעה בלבד, לא התאמה ודאית)
const norm = s => String(s || '').toLowerCase().replace(/["'׳״`.,\-–()]/g, ' ').replace(/\s+/g, ' ').trim();
// מילים שבאות אחרי "ללא" / "בלי" / "דל" מתארות מה שאין במוצר, ולכן לא נחשבות התאמה
// (אחרת "משקה סויה ללא סוכר" מתאים ל"סוכר לבן")
const NEG = new Set(['ללא', 'בלי', 'דל', 'דלת', 'מופחת', 'מופחתת', 'נטול', 'נטולת']);
const SIM_STOP = new Set(['גרם', 'גר', 'ג', 'מל', 'ליטר', 'יח', 'מארז', 'טעם', 'בטעם', 'עם', 'של', 'מוצר', 'משקה']);
function simWords(s) {
  const out = []; let skip = false;
  for (const w of norm(s).split(' ')) {
    if (NEG.has(w)) { skip = true; continue; }
    if (skip) { skip = false; continue; }
    if (w.length > 1 && !/\d/.test(w) && !SIM_STOP.has(w)) out.push(w);
  }
  return out;
}
// מוצרים מהרשימה הנבחרת שהשם שלהם באמת דומה: לפחות שתי מילים משמעותיות משותפות,
// ורוב המילים של המוצר הנבחר מופיעות בשם. עדיף לא להציע כלום מאשר להציע מוצר לא קשור.
export function similarProducts(name, brand, limit = 3) {
  const words = new Set(simWords(name)), b = norm(brand);
  if (words.size < 2) return [];
  return products
    .map(p => {
      const pw = simWords(p.he ? p.he.name : p.name);
      const hit = pw.filter(w => words.has(w)).length;
      if (hit < 2 || hit < Math.ceil(pw.length * 2 / 3)) return null;
      const pb = norm(p.he ? p.he.brand : p.brand);
      const sameBrand = b && pb && !p.generic && (b.includes(pb) || pb.includes(b));
      return { p, rank: hit / pw.length + (sameBrand ? 1 : 0) + hit / 10 };
    })
    .filter(Boolean)
    .sort((x, y) => y.rank - x.rank)
    .slice(0, limit)
    .map(x => x.p);
}

// ——————————————————————————————————————
// דף הסריקה
// ——————————————————————————————————————
export function scanButton(cls = '') {
  return `<a href="#/scan" class="btn btn-scan ${cls}"><span class="scan-ico" aria-hidden="true"></span>${tr('סריקת ברקוד', 'Scan barcode')}</a>`;
}

export function renderScan() {
  return `
    <main class="page page-scan" id="page-content">
      ${breadcrumb([[tr('סריקת ברקוד', 'Barcode scan')]])}
      <section class="page-hero compact">
        <h1>${tr('סריקת ברקוד', 'Barcode scan')}</h1>
        <p>${tr('כוונו את המצלמה אל הברקוד שעל האריזה, ונקפיץ אתכם ישר לדף המוצר', 'Point your camera at the barcode on the package, and we’ll take you straight to the product page')}</p>
      </section>
      <div class="container narrow">
        <div class="scan-box">
          <div class="scan-view" id="scan-view">
            <video id="scan-video" playsinline muted autoplay aria-label="${tr('תצוגת המצלמה', 'Camera view')}"></video>
            <div class="scan-frame" aria-hidden="true"><span class="scan-line"></span></div>
            <div class="scan-idle" id="scan-idle">
              <span class="scan-idle-ico" aria-hidden="true"></span>
              <button class="btn btn-primary" id="scan-start">${tr('הפעלת המצלמה', 'Turn on camera')}</button>
              <p class="small">${tr('התמונה מהמצלמה נשארת במכשיר שלכם ולא נשלחת לשום מקום', 'The camera image stays on your device and is never sent anywhere')}</p>
            </div>
          </div>
          <p class="scan-status" id="scan-status" role="status" aria-live="polite"></p>
          <div class="scan-controls">
            <button class="btn btn-ghost btn-sm" id="scan-torch" hidden>${tr('פנס', 'Flashlight')}</button>
            <button class="btn btn-ghost btn-sm" id="scan-stop" hidden>${tr('עצירה', 'Stop')}</button>
            <label class="btn btn-ghost btn-sm scan-file">${ico('scan')}${tr('סריקה מתמונה', 'Scan from photo')}
              <input type="file" id="scan-file" accept="image/*" capture="environment" class="visually-hidden">
            </label>
          </div>
        </div>

        <form class="scan-manual" id="scan-form" novalidate>
          <label for="scan-code">${tr('או הקלידו את המספר שמתחת לברקוד', 'Or type the number under the barcode')}</label>
          <div class="scan-manual-row">
            <input id="scan-code" inputmode="numeric" pattern="[0-9]*" autocomplete="off" maxlength="14" placeholder="${tr('לדוגמה: 7290000066318', 'For example: 7290000066318')}" dir="ltr">
            <button class="btn btn-primary" type="submit">${tr('חיפוש', 'Search')}</button>
          </div>
          <p class="scan-error" id="scan-error" role="alert" hidden></p>
        </form>
        ${historyHTML(escapeHtml)}
      </div>
    </main>`;
}

// ——————————————————————————————————————
// זיהוי הברקוד: המנגנון המובנה בדפדפן אם יש, ואחרת ספריית ZXing המקומית
// ——————————————————————————————————————
const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e'];
let zxingLoad = null;
function loadZXing() {
  if (window.ZXing) return Promise.resolve(window.ZXing);
  if (!zxingLoad) {
    zxingLoad = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'js/vendor/zxing.min.js';
      s.onload = () => resolve(window.ZXing);
      s.onerror = () => { zxingLoad = null; reject(new Error('zxing')); };
      document.head.appendChild(s);
    });
  }
  return zxingLoad;
}

async function createDetector() {
  if ('BarcodeDetector' in window) {
    try {
      const supported = await window.BarcodeDetector.getSupportedFormats();
      const formats = FORMATS.filter(f => supported.includes(f));
      if (formats.length) {
        const native = new window.BarcodeDetector({ formats });
        return async source => {
          const found = await native.detect(source);
          return found.length ? found[0].rawValue : null;
        };
      }
    } catch (e) { /* ממשיכים לספרייה */ }
  }
  const Z = await loadZXing();
  const hints = new Map();
  hints.set(Z.DecodeHintType.POSSIBLE_FORMATS, [Z.BarcodeFormat.EAN_13, Z.BarcodeFormat.EAN_8, Z.BarcodeFormat.UPC_A, Z.BarcodeFormat.UPC_E]);
  hints.set(Z.DecodeHintType.TRY_HARDER, true);
  const reader = new Z.MultiFormatReader();
  reader.setHints(hints);
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const decode = () => {
    try {
      const bitmap = new Z.BinaryBitmap(new Z.HybridBinarizer(new Z.HTMLCanvasElementLuminanceSource(canvas)));
      return reader.decodeWithState(bitmap).getText();
    } catch (e) { return null; } finally { reader.reset(); }
  };
  let n = 0;
  return async source => {
    const w = source.videoWidth || source.naturalWidth || source.width;
    const h = source.videoHeight || source.naturalHeight || source.height;
    if (!w || !h) return null;
    // במצלמה: לסירוגין רק אמצע התמונה (איפה שהמסגרת, קריאה מהירה וחדה יותר) וכל התמונה.
    // בתמונה שהועלתה: קודם הכל ואחר כך האמצע.
    const live = !!source.videoWidth;
    const tries = live ? [(n++ % 2) ? 'full' : 'center'] : ['full', 'center'];
    for (const mode of tries) {
      if (mode === 'center') {
        const cw = Math.round(w * 0.8), ch = Math.round(h * 0.5);
        const scale = Math.min(2, 1280 / cw);
        canvas.width = Math.round(cw * scale); canvas.height = Math.round(ch * scale);
        ctx.drawImage(source, (w - cw) / 2, (h - ch) / 2, cw, ch, 0, 0, canvas.width, canvas.height);
      } else {
        const scale = Math.min(1, 1600 / Math.max(w, h));
        canvas.width = Math.round(w * scale); canvas.height = Math.round(h * scale);
        ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
      }
      const t = decode();
      if (t) return t;
    }
    return null;
  };
}

// ——————————————————————————————————————
// מצלמה
// ——————————————————————————————————————
let stream = null, timer = null, running = false;

export function stopScan() {
  running = false;
  clearTimeout(timer);
  if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; }
}

const go = code => { stopScan(); location.hash = `#/barcode/${code}`; };

export function initScan() {
  document.getElementById('history-clear')?.addEventListener('click', () => { clearHistory(); document.getElementById('history')?.remove(); });
  const video = document.getElementById('scan-video');
  const view = document.getElementById('scan-view');
  const status = document.getElementById('scan-status');
  const idle = document.getElementById('scan-idle');
  const stopBtn = document.getElementById('scan-stop');
  const torchBtn = document.getElementById('scan-torch');
  if (!video) return;
  const say = t => { status.textContent = t; };
  // דפדפן פנימי של אינסטגרם/פייסבוק/טיקטוק וכו': שם המצלמה לפעמים חסומה. מציעים לפתוח בדפדפן הרגיל
  const inApp = /Instagram|FBAN|FBAV|FB_IAB|Line\/|TikTok|musical_ly|Snapchat|LinkedInApp/i.test(navigator.userAgent);
  const camFail = t => say(inApp
    ? t + ' ' + tr('נראה שהאתר נפתח בתוך אפליקציה. אפשר לפתוח אותו בדפדפן הרגיל דרך התפריט (⋯), ושם המצלמה תעבוד.', 'It looks like the site opened inside an app. Open it in your regular browser from the menu (⋯) and the camera will work.')
    : t);

  const reset = () => {
    stopScan();
    video.srcObject = null;
    view.classList.remove('live');
    idle.hidden = false; stopBtn.hidden = true; torchBtn.hidden = true;
  };

  const start = async () => {
    if (running) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      camFail(tr('הדפדפן הזה לא מאפשר גישה למצלמה. אפשר לצלם את הברקוד או להקליד את המספר.', 'This browser doesn’t allow camera access. You can take a photo of the barcode or type the number.'));
      return;
    }
    say(tr('מפעילים את המצלמה…', 'Starting the camera…'));
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
      });
    } catch (e) {
      camFail(e && e.name === 'NotAllowedError'
        ? tr('אין הרשאה למצלמה. אפשר לאשר אותה בהגדרות הדפדפן, לצלם את הברקוד או להקליד את המספר.', 'No camera permission. You can allow it in your browser settings, take a photo of the barcode or type the number.')
        : tr('לא הצלחנו להפעיל את המצלמה. אפשר לצלם את הברקוד או להקליד את המספר.', 'We couldn’t start the camera. You can take a photo of the barcode or type the number.'));
      return;
    }
    // ייתכן שהמשתמש עזב את הדף בזמן בקשת ההרשאה
    if (!document.body.contains(video)) { stopScan(); return; }
    running = true;
    video.srcObject = stream;
    try { await video.play(); } catch (e) { /* autoplay */ }
    view.classList.add('live');
    idle.hidden = true; stopBtn.hidden = false;

    const track = stream.getVideoTracks()[0];
    const caps = track && track.getCapabilities ? track.getCapabilities() : {};
    // פוקוס רציף, כדי שהברקוד יהיה חד גם מקרוב (במכשירים שתומכים)
    if (caps.focusMode && caps.focusMode.includes('continuous')) track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {});
    if (caps.torch) {
      let on = false;
      torchBtn.hidden = false;
      torchBtn.onclick = () => { on = !on; track.applyConstraints({ advanced: [{ torch: on }] }).catch(() => {}); torchBtn.setAttribute('aria-pressed', String(on)); };
    }

    let detect;
    try { detect = await createDetector(); }
    catch (e) { say(tr('לא הצלחנו לטעון את הסורק. אפשר להקליד את המספר שמתחת לברקוד.', 'We couldn’t load the scanner. You can type the number under the barcode.')); reset(); return; }
    say(tr('מחפשים ברקוד… החזיקו את האריזה יציבה ובאור טוב', 'Looking for a barcode… Hold the package steady in good light'));

    let last = '', streak = 0;
    const tick = async () => {
      if (!running) return;
      let code = null;
      try { if (video.readyState >= 2) code = readCode(await detect(video)); } catch (e) { /* פריים שלא נקרא */ }
      if (!running) return;
      if (code && validCode(code)) {
        // שתי קריאות זהות ברצף, כדי למנוע קריאה שגויה
        streak = code === last ? streak + 1 : 1; last = code;
        if (streak >= 2) {
          if (navigator.vibrate) navigator.vibrate(60);
          go(code);
          return;
        }
      }
      timer = setTimeout(tick, 120);
    };
    tick();
  };

  document.getElementById('scan-start').addEventListener('click', start);
  // הגיעו מ"סריקת מוצר נוסף": המצלמה נפתחת מיד
  let auto = false;
  try { auto = sessionStorage.getItem('tav-autoscan') === '1'; sessionStorage.removeItem('tav-autoscan'); } catch {}
  if (auto) start();
  stopBtn.addEventListener('click', () => { reset(); say(''); });

  // סריקה מתמונה: מצלמים או בוחרים תמונה של הברקוד
  document.getElementById('scan-file').addEventListener('change', async e => {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    say(tr('קוראים את התמונה…', 'Reading the image…'));
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = url; });
      const detect = await createDetector();
      const code = readCode(await detect(img));
      if (code && validCode(code)) go(code);
      else say(tr('לא מצאנו ברקוד בתמונה. נסו לצלם מקרוב ובאור טוב, או הקלידו את המספר.', 'We didn’t find a barcode in the image. Try a close-up in good light, or type the number.'));
    } catch (err) {
      say(tr('לא הצלחנו לקרוא את התמונה. אפשר להקליד את המספר שמתחת לברקוד.', 'We couldn’t read the image. You can type the number under the barcode.'));
    } finally { URL.revokeObjectURL(url); }
  });

  // הקלדה ידנית
  const input = document.getElementById('scan-code');
  const error = document.getElementById('scan-error');
  input.addEventListener('input', () => { input.value = cleanCode(input.value); error.hidden = true; });
  document.getElementById('scan-form').addEventListener('submit', e => {
    e.preventDefault();
    const code = cleanCode(input.value);
    if (!validCode(code)) {
      error.textContent = tr('המספר לא נראה כמו ברקוד תקין. ברקוד של מוצר הוא בדרך כלל 13 ספרות (לפעמים 8 או 12). בדקו שלא התפספסה ספרה.', 'That number doesn’t look like a valid barcode. Product barcodes usually have 13 digits (sometimes 8 or 12). Check that no digit is missing.');
      error.hidden = false; input.focus();
      return;
    }
    go(code);
  });
}

// ——————————————————————————————————————
// דף תוצאת הברקוד
// ——————————————————————————————————————
const shell = (code, inner) => `
  <main class="page page-barcode" id="page-content">
    ${breadcrumb([[tr('סריקת ברקוד', 'Barcode scan'), '#/scan'], [code]])}
    <div class="container narrow" id="barcode-body">${inner}</div>
  </main>`;

const again = `<a class="btn btn-ghost btn-sm scan-again" href="#/scan">${tr('סריקת מוצר נוסף', 'Scan another product')}</a>`;
// כפתור בולט מתחת לתוצאה: פותח ישר את המצלמה, בלי לחזור לדף הבית
const againTop = `<a class="btn btn-scan scan-again scan-again-top" href="#/scan"><span class="scan-ico" aria-hidden="true"></span>${tr('סריקת מוצר נוסף', 'Scan another product')}</a>`;
// לחיצה על "סריקת מוצר נוסף" מסמנת שהמצלמה צריכה להיפתח מיד בדף הסריקה
document.addEventListener('click', e => { if (e.target.closest && e.target.closest('.scan-again')) { try { sessionStorage.setItem('tav-autoscan', '1'); } catch {} } });

export function renderBarcode(raw) {
  const code = cleanCode(raw);
  if (!validCode(code)) {
    return shell(code || tr('ברקוד', 'Barcode'), `
      <div class="empty-note big"><h1 class="barcode-h">${tr('הברקוד לא תקין', 'Invalid barcode')}</h1>
      <p>${tr(`המספר ${escapeHtml(code)} לא עובר את בדיקת התקינות של ברקוד. נסו לסרוק שוב.`, `The number ${escapeHtml(code)} doesn’t pass the barcode check. Try scanning again.`)}</p>
      <div class="barcode-actions">${again}</div></div>`);
  }
  return shell(code, `
    <div class="barcode-loading" aria-busy="true"><span class="spinner" aria-hidden="true"></span><p>${tr(`מחפשים את המוצר ${escapeHtml(code)}…`, `Looking up product ${escapeHtml(code)}…`)}</p></div>`);
}

// ——————————————————————————————————————
// מוצר שלא נמצא: מצלמים את רשימת הרכיבים ומקבלים ציון מיד
// ——————————————————————————————————————
function pioneerHTML() {
  const n = myLabelCount();
  if (n >= PIONEER_AT) return `<p class="pioneer is-on"><strong>${tr('חלוץ Tavitly', 'Tavitly Pioneer')}</strong> · ${tr(`הוספתם ${n} מוצרים שלא היו במאגר`, `You’ve added ${n} products that weren’t in the database`)}</p>`;
  return n ? `<p class="pioneer">${tr(`הוספתם ${n} ${n === 1 ? 'מוצר' : 'מוצרים'}. עוד ${PIONEER_AT - n} לתג „חלוץ Tavitly”`, `You’ve added ${n} ${n === 1 ? 'product' : 'products'}. ${PIONEER_AT - n} more to earn the “Tavitly Pioneer” badge`)}</p>` : '';
}

function captureHTML(code, lead) {
  return `
    <section class="capture" id="capture" data-code="${escapeHtml(code)}">
      <h2 class="capture-title">${lead || tr('צלמו את רשימת הרכיבים', 'Photograph the ingredient list')}</h2>
      <p class="muted">${tr('צלמו מקרוב רק את רשימת הרכיבים שעל האריזה, באור טוב. הטקסט נקרא במכשיר שלכם, והתמונה לא נשלחת לשום מקום.', 'Take a close-up of just the ingredient list on the package, in good light. Reads ingredient lists printed in Hebrew. The text is read on your device, and the photo is never sent anywhere.')}</p>
      <label class="btn btn-primary capture-btn">
        <input type="file" accept="image/*" capture="environment" id="capture-file" hidden>
        ${tr('צילום התווית', 'Photograph the label')}
      </label>
      <p class="capture-progress" id="capture-progress" hidden aria-live="polite"></p>
      <button type="button" class="capture-type" id="capture-type">${tr('להקליד במקום לצלם', 'Type it instead')}</button>
      <div class="capture-edit" id="capture-edit" hidden>
        <label for="capture-name" class="label-title">${tr('שם המוצר (לא חובה)', 'Product name (optional)')}</label>
        <input type="text" id="capture-name" maxlength="80" autocomplete="off" placeholder="${tr('למשל: חטיף תירס בטעם גבינה', 'For example: cheese-flavored corn snack')}">
        <label for="capture-text" class="label-title">${tr('רשימת הרכיבים: השוו לאריזה, תקנו אם צריך, ולחצו על בדיקה', 'Ingredient list: compare with the package, fix if needed, then tap Check')}</label>
        <textarea id="capture-text" rows="5"></textarea>
        <div class="label-actions"><button class="btn btn-primary" id="capture-run">${tr('בדיקה ושמירה', 'Check and save')}</button></div>
      </div>
      <div id="capture-result" aria-live="polite"></div>
    </section>`;
}

// שליחת הצילום לצוות: אם הקריאה לא הצליחה, או שמשהו נראה לא נכון. אין שרת ואין עלות:
// בטלפון נפתח חלון השיתוף עם התמונה מצורפת (בוחרים אפליקציית מייל), ותמיד יש גם קישור מייל רגיל.
function sendPhotoHTML(code) {
  const m = contactEmail();
  return `
    <div class="send-photo" id="send-photo">
      <p><strong>${tr('רוצים שנבדוק בעצמנו?', 'Want us to check it?')}</strong> ${tr('שלחו לנו את הצילום, והצוות יקליד את הרכיבים ויוסיף את המוצר לאתר. התמונה נשלחת רק אם תלחצו, ורק אלינו.', 'Send us the photo, and our team will type in the ingredients and add the product to the site. The photo is sent only if you tap, and only to us.')}</p>
      <div class="label-actions">
        <button class="btn btn-primary btn-sm" id="send-photo-btn" hidden>${ico('share')}${tr('שליחת הצילום אלינו', 'Send us the photo')}</button>
        <a class="btn btn-ghost btn-sm" href="mailto:${m}?subject=${encodeURIComponent(`${tr('תווית לבדיקה, ברקוד', 'Label to check, barcode')} ${code}`)}&body=${encodeURIComponent(tr(`ברקוד: ${code}\nשם המוצר:\n\n(צרפו את הצילום של רשימת הרכיבים)`, `Barcode: ${code}\nProduct name:\n\n(attach the photo of the ingredient list)`))}">✉️ ${tr('שליחה במייל', 'Send by email')}</a>
      </div>
      <p class="muted small">${tr('הכתובת שלנו:', 'Our address:')} <bdi>${escapeHtml(m)}</bdi></p>
    </div>`;
}
function initSendPhoto(photo, code) {
  const btn = document.getElementById('send-photo-btn');
  if (!btn || !photo || !navigator.canShare) return;
  const file = new File([photo], `tavitly-${code}.jpg`, { type: photo.type || 'image/jpeg' });
  if (!navigator.canShare({ files: [file] })) return;
  btn.hidden = false;
  btn.addEventListener('click', () => {
    navigator.share({ files: [file], title: 'Tavitly', text: tr(`תווית לבדיקה, ברקוד ${code}. לשלוח אל ${contactEmail()}`, `Label to check, barcode ${code}. Send to ${contactEmail()}`) }).catch(() => {});
  });
}

function flagsHTML(r, nutrition = null, name = '', withOverall = true) {
  const flags = redFlags(r.items, r.nova);
  const overall = overallVerdict({ items: r.items, nova: r.nova, score: r.score, flags, nutrition, name });
  return `${withOverall ? overallHTML(overall) : ''}${flags.length
    ? `<ul class="verdict-flags capture-flags">${flags.map(f => `<li><span class="flag-mark" aria-hidden="true"></span>${escapeHtml(f)}</li>`).join('')}</ul>` : ''}${avoidHTML(r.items, r.nova)}`;
}

// שיתוף עם כל המשתמשים: רק בלחיצה, ורק ברקוד, שם ורכיבים
function shareHTML(code, text) {
  if (!shareEnabled()) return '';
  if (wasShared(code, text)) return `<p class="share-done">${tr('✓ שיתפתם את רשימת הרכיבים. אחרי בדיקה היא תופיע באתר לכולם.', '✓ You shared this ingredient list. After a check it will appear on the site for everyone.')}</p>`;
  return `
    <div class="share-box" id="share-box" data-code="${escapeHtml(code)}">
      <p><strong>${tr('רוצים שגם אחרים יקבלו תשובה על המוצר הזה?', 'Want others to get an answer for this product too?')}</strong> ${tr('שתפו את רשימת הרכיבים עם Tavitly. נשלחים רק הברקוד, שם המוצר והרכיבים, בלי תמונה ובלי שום פרט עליכם. לפני השיתוף כדאי לוודא שרשימת הרכיבים תואמת את האריזה.', 'Share the ingredient list with Tavitly. Only the barcode, product name and ingredients are sent, with no photo and nothing about you. Before sharing, check that the ingredient list matches the package.')}</p>
      <button class="btn btn-primary btn-sm" id="share-label">${tr('שיתוף עם כולם', 'Share with everyone')}</button>
      <p class="muted small" id="share-status" role="status"></p>
    </div>`;
}
function initShare(getText, getName) {
  const btn = document.getElementById('share-label');
  if (!btn || btn.dataset.bound) return;
  btn.dataset.bound = '1';
  const box = document.getElementById('share-box');
  const status = document.getElementById('share-status');
  btn.addEventListener('click', async () => {
    const code = box.dataset.code;
    const text = getText();
    if (!analyzeLabel(text)) { status.textContent = tr('אין כאן רשימת רכיבים שאפשר לשתף. תקנו את הטקסט בתיבה ונסו שוב.', 'There’s no ingredient list here to share. Fix the text in the box and try again.'); return; }
    btn.disabled = true; status.textContent = tr('שולחים…', 'Sending…');
    try {
      await shareLabel(code, getName(), text);
      box.outerHTML = shareHTML(code, text);
    } catch (e) {
      btn.disabled = false;
      status.textContent = tr('השליחה לא הצליחה. בדקו את החיבור ונסו שוב.', 'Sending failed. Check your connection and try again.');
    }
  });
}

function savedResultHTML(code, entry) {
  const r = analyzeLabel(entry.text);
  return `
    <section class="barcode-head"><div>
      <p class="eyebrow">${tr('ברקוד', 'Barcode')} <bdi>${escapeHtml(code)}</bdi> · ${tr('נשמר במכשיר שלכם', 'Saved on your device')}</p>
      <h1 class="barcode-h">${escapeHtml(entry.name || tr('מוצר שהוספתם', 'Product you added'))}</h1>
    </div></section>
    ${againTop}
    <p class="barcode-note">${tr('את המוצר הזה הוספתם בעצמכם מצילום התווית ב-', 'You added this product yourself from a photo of the label on ')}<bdi>${escapeHtml(entry.savedAt || '')}</bdi>${tr('. הניתוח אוטומטי, ונשמר רק במכשיר הזה.', '. The analysis is automatic and is saved only on this device.')}</p>
    ${r && !unreadable(readQuality(r)) ? flagsHTML(r) + labelResultHTML(r) : unreadableNoteHTML()}
    <div class="barcode-actions">
      <button class="btn btn-ghost btn-sm" id="capture-again">${tr('צילום מחדש', 'Retake photo')}</button>
      <button class="btn btn-ghost btn-sm" id="capture-forget">${tr('מחיקה מהמכשיר', 'Delete from device')}</button>
      ${shareEnabled() ? '' : `<a class="btn btn-ghost btn-sm" href="${offAddUrl(code)}" target="_blank" rel="noopener noreferrer">${tr('הוספה למאגר הפתוח', 'Add to the open database')}</a>`}
      ${again}
    </div>
    ${r && !unreadable(readQuality(r)) ? shareHTML(code, entry.text) : ''}
    <div id="capture-slot"></div>`;
}

export function initCapture() {
  const box = document.getElementById('capture');
  const again2 = document.getElementById('capture-again');
  if (again2) {
    again2.addEventListener('click', () => {
      const slot = document.getElementById('capture-slot');
      slot.innerHTML = captureHTML(location.hash.slice(10), tr('צילום מחדש של רשימת הרכיבים', 'Retake the ingredient list photo'));
      initCapture();
    });
    document.getElementById('capture-forget')?.addEventListener('click', () => {
      removeMyLabel(location.hash.slice(10)); location.reload();
    });
    const saved = myLabel(location.hash.slice(10));
    if (saved) initShare(() => saved.text, () => saved.name);
  }
  if (!box) return;
  const code = box.dataset.code;
  const file = document.getElementById('capture-file');
  const prog = document.getElementById('capture-progress');
  const edit = document.getElementById('capture-edit');
  const type = document.getElementById('capture-type');
  if (type) type.addEventListener('click', () => { edit.hidden = false; type.hidden = true; document.getElementById('capture-text').focus(); });
  const text = document.getElementById('capture-text');
  const name = document.getElementById('capture-name');
  const out = document.getElementById('capture-result');
  let photo = null;
  const showSend = lead => { out.innerHTML = lead + sendPhotoHTML(code); initSendPhoto(photo, code); out.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  const run = () => {
    const r = analyzeLabel(text.value);
    if (!r) { out.innerHTML = labelResultHTML(null); return; }
    // טקסט שרובו לא זוהה: לא מציגים ציון ולא שומרים
    if (unreadable(readQuality(r))) { showSend(unreadableNoteHTML()); return; }
    const isNew = saveMyLabel(code, { text: text.value.trim(), name: name.value.trim() });
    document.querySelectorAll('#share-box, .share-done').forEach(el => el.remove()); // צילום מחדש: תיבת שיתוף אחת בלבד
    out.innerHTML = `
      ${flagsHTML(r)}
      ${labelResultHTML(r)}
      <div class="capture-saved">
        <p><strong>${tr('✓ נשמר במכשיר שלכם.', '✓ Saved on your device.')}</strong> ${tr('בפעם הבאה שתסרקו את הברקוד הזה, התשובה תופיע מיד.', 'Next time you scan this barcode, the answer will appear right away.')}</p>
        ${isNew ? pioneerHTML() : ''}
        ${shareHTML(code, text.value)}
        ${shareEnabled() ? '' : `<p class="muted small">${tr('רוצים שגם אחרים יקבלו תשובה על המוצר הזה? הוסיפו אותו למאגר הפתוח Open Food Facts, שממנו Tavitly בודק מוצרים שלא נמצאים אצלנו. ההוספה נעשית באתר שלהם, עם חשבון משלכם.', 'Want others to get an answer for this product too? Add it to the open Open Food Facts database, which Tavitly checks for products we don’t have. You add it on their site, with your own account.')}</p>
        <a class="btn btn-ghost btn-sm" href="${offAddUrl(code)}" target="_blank" rel="noopener noreferrer">${tr('הוספה למאגר הפתוח', 'Add to the open database')}</a>`}
      </div>`;
    initShare(() => text.value, () => name.value);
    out.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  file.addEventListener('change', async () => {
    const f = file.files && file.files[0];
    if (!f) return;
    photo = f;
    prog.hidden = false; prog.textContent = tr('טוענים את מנוע הקריאה… (בפעם הראשונה זה לוקח כמה שניות)', 'Loading the text reader… (the first time takes a few seconds)');
    edit.hidden = true; out.innerHTML = '';
    try {
      const t = await readLabel(f, p => { prog.textContent = `${tr('קוראים את התווית…', 'Reading the label…')} ${Math.round(p * 100)}%`; });
      prog.hidden = true; edit.hidden = false;
      const r = t ? analyzeLabel(t) : null;
      const q = readQuality(r);
      // מוצר עם רכיב אחד ("רכיבים: סירופ מייפל") תקין, אם הכותרת נקראה והרכיב זוהה
      const enough = q.known >= 2 || (q.known === 1 && q.total === 1 && /^רכיבים:/.test(t));
      if (r && q.ratio >= READ_OK && enough) { text.value = t; run(); }
      else if (r && !unreadable(q) && q.known >= 2) {
        // קריאה חלקית: מציגים את הטקסט לתיקון, בלי ציון עד שהמשתמש בודק ולוחץ
        text.value = t;
        out.innerHTML = `<div class="empty-note"><p><strong>${tr('חלק מהמילים לא נקראו בבירור.', 'Some words weren’t read clearly.')}</strong> ${tr('לא זיהינו:', 'We didn’t recognize:')} ${q.unknown.slice(0, 8).map(u => `<bdi>${escapeHtml(u)}</bdi>`).join(tr(', ', ', '))}. ${tr('תקנו אותן בתיבה לפי האריזה, ולחצו על "בדיקה ושמירה".', 'Fix them in the box to match the package, then tap “Check and save”.')}</p></div>`;
        text.focus();
      } else {
        // הקריאה לא הצליחה: לא מציגים ג'יבריש. מציעים לצלם שוב, להקליד, או לשלוח לנו
        text.value = '';
        showSend(`<div class="empty-note"><p><strong>${tr('לא הצלחנו לקרוא את התווית מהצילום.', 'We couldn’t read the label from the photo.')}</strong></p><ul class="tips"><li>${tr('צלמו מקרוב רק את רשימת הרכיבים, כשהטקסט ממלא את רוב התמונה', 'Take a close-up of just the ingredient list, with the text filling most of the photo')}</li><li>${tr('באור טוב, בלי ברק של תאורה על האריזה', 'In good light, without glare on the package')}</li><li>${tr('אריזה מעוגלת: יישרו אותה ככל האפשר', 'Curved package: flatten it as much as you can')}</li></ul><p>${tr('אפשר גם להקליד את הרכיבים בתיבה.', 'You can also type the ingredients in the box.')}</p></div>`);
      }
    } catch (e) {
      prog.textContent = tr('לא הצלחנו לקרוא את התמונה. אפשר להקליד את רשימת הרכיבים בתיבה.', 'We couldn’t read the image. You can type the ingredient list in the box.');
      edit.hidden = false;
      showSend('');
    } finally { file.value = ''; }
  });
  document.getElementById('capture-run').addEventListener('click', run);
}

// מוצר שמופיע במאגר (שם ויצרן מקובצי המחירים) אבל עוד בלי רשימת רכיבים
function knownNoIngHTML(code, cat) {
  const kind = noListKind(cat.n);
  const photo = cat.ph && /^\d{6,14}$/.test(code) ? photoSrc(code) : '';
  return `
    <section class="barcode-head">${photo ? `<figure class="barcode-fig barcode-white" data-code="${escapeHtml(code)}" data-name="${escapeHtml(cat.n || '')}" data-dept="${escapeHtml(cat.k || '')}"><img class="barcode-img" src="${escapeHtml(photo)}" alt="${escapeHtml(cat.n || '')}" width="96" height="96" loading="lazy"><figcaption>${tr('תמונת היצרן', 'Manufacturer image')}</figcaption></figure>` : ''}<div>
      <p class="eyebrow">${tr('נמצא לפי ברקוד', 'Found by barcode')} <bdi>${escapeHtml(code)}</bdi></p>
      <h1 class="barcode-h">${escapeHtml(cat.n || tr('מוצר ללא שם', 'Unnamed product'))}</h1>
      <p class="muted">${escapeHtml([cat.b, cat.q].filter(Boolean).join(' · '))}</p>
      ${cat.off ? `<p class="muted small">${tr('השם והטבלה מהמאגר הפתוח Open Food Facts, שנכתב על ידי מתנדבים', 'Name and table from the open Open Food Facts database, written by volunteers')}</p>` : EN ? '<p class="muted small">Product name as published by the Israeli retailer.</p>' : ''}
    </div></section>
    <section class="partial">
      <h2 class="partial-title">${kind === 'alcohol' ? tr('משקה אלכוהולי, ולכן בלי ציון', 'An alcoholic drink, so it has no score') : cat.v ? tr('ניתוח חלקי: יש טבלה, חסרה רשימת הרכיבים', 'Partial analysis: we have the table, the ingredient list is missing') : tr('זיהינו את המוצר, חסרה רשימת הרכיבים', 'We recognized the product; its ingredient list is missing')}</h2>
      <ul class="partial-steps">
        <li class="ok">${tr('שם המוצר', 'Product name')}</li>
        <li class="${cat.v ? 'ok' : 'no'}">${tr('טבלה תזונתית', 'Nutrition table')}</li>
        <li class="no">${kind === 'alcohol' ? tr('רשימת רכיבים', 'Ingredient list') : tr('רכיבים וציון', 'Ingredients and score')}</li>
      </ul>
      <p>${noListKind(cat.n) === 'fresh' ? tr('אם זה פרי, ירק או ביצים טריים בלי תוספות, לרוב לא מודפסת עליהם רשימת רכיבים: המוצר עצמו הוא הרכיב. אם יש רשימה על האריזה, צלמו אותה ותקבלו ציון.', 'Fresh fruit, vegetables and eggs with nothing added usually carry no ingredient list: the product itself is the ingredient. If there is a list on the package, photograph it to get a score.') : noListKind(cat.n) === 'alcohol' ? tr('על משקאות אלכוהוליים לרוב לא מודפסת רשימת רכיבים, ולכן ייתכן שלא יהיה לו ציון.', 'Alcoholic drinks usually don’t carry an ingredient list, so it may never get a score.') : tr('צלמו את רשימת הרכיבים מהאריזה, ותקבלו ציון תוך כמה שניות.', 'Photograph the ingredient list on the package and get a score in seconds.')}</p>
    </section>
    ${cat.v ? nutritionHTML(cat.v) : ''}
    ${noListKind(cat.n) ? '' : `<p class="barcode-note" id="requested-note" hidden>${tr('רשמנו את הברקוד (רק המספר, בלי שום מידע עליכם), והבוט שלנו יחפש את המוצר בימים הקרובים. נסו לסרוק שוב בעוד כמה ימים.', 'We noted this barcode (just the number, nothing about you), and our bot will look for the product in the coming days. Try scanning again in a few days.')}</p>`}
    <div id="similar" data-name="${escapeHtml(cat.n || '')}"></div>
    ${captureHTML(code)}
    <div class="barcode-actions"><a class="btn btn-ghost btn-sm" href="#/products">${tr('חיפוש לפי שם', 'Search by name')}</a>${again}</div>`;
}

// מוצרים דומים שיש להם ציון, כדי שגם סריקה בלי רשימה תיתן תשובה שימושית
async function fillSimilar(body) {
  const box = body.querySelector('#similar');
  if (!box || !box.dataset.name) return;
  const list = await similarByName(box.dataset.name);
  if (!list.length || !box.isConnected) return;
  box.innerHTML = `<section class="similar"><h2>${tr('מוצרים דומים שיש להם ציון', 'Similar products with a score')}</h2><p class="muted small">${tr('אלה מוצרים אחרים, והרכיבים שלהם יכולים להיות שונים.', 'These are other products, and their ingredients may differ.')}</p><ul>${list.map(x => `<li><a href="#/barcode/${x.c}">${escapeHtml(x.n)}</a></li>`).join('')}</ul></section>`;
}

// מי פה, קרם לשיער, אוכל לחתולים: אומרים מה זה, במקום "לא נמצא"
function notFoodHTML(code, name) {
  return `
    <section class="barcode-head"><div>
      <p class="eyebrow">${tr('נמצא לפי ברקוד', 'Found by barcode')} <bdi>${escapeHtml(code)}</bdi></p>
      <h1 class="barcode-h">${escapeHtml(name)}</h1>
    </div></section>
    <div class="empty-note">
      <p><strong>${tr('לפי השם, זה לא מוצר מזון.', 'By its name, this isn’t a food product.')}</strong> ${tr('Tavitly בודקת רק מזון ומשקאות לאנשים, ולכן אין לו ציון.', 'Tavitly only checks food and drinks for people, so it has no score.')}</p>
    </div>
    <div class="barcode-actions">${again}</div>
    <details class="not-food"><summary>${tr('זה כן מזון? צלמו את רשימת הרכיבים', 'It is food? Photograph the ingredient list')}</summary>${captureHTML(code)}</details>`;
}

// מדבקה שהחנות מדפיסה (שקילה, מעדנייה, מאפים): המספר כולל את המשקל או את המחיר, ומשתנה בכל אריזה
const storeCode = code => /^(0?2\d{12}|2\d{7})$/.test(code);
function storeCodeHTML(code) {
  return `
    <div class="empty-note big">
      <h1 class="barcode-h">${tr('זו מדבקה של החנות', 'This is a store label')}</h1>
      <p>${tr('המספר ', 'The number ')}<bdi>${escapeHtml(code)}</bdi>${tr(' הודפס בחנות, בדרך כלל למוצר שנשקל או נארז במקום. הוא משתנה מחנות לחנות, ולכן אי אפשר לזהות לפיו את המוצר. אם יש על האריזה ברקוד נוסף, סרקו אותו. אם יש רשימת רכיבים, צלמו אותה ותקבלו ציון.', ' was printed in the store, usually for a product weighed or packed there. It differs between stores, so it can’t identify the product. If there’s another barcode on the package, scan that one. If there’s an ingredient list, photograph it to get a score.')}</p>
    </div>
    ${captureHTML(code)}
    <div class="barcode-actions"><a class="btn btn-ghost btn-sm" href="#/products">${tr('חיפוש לפי שם', 'Search by name')}</a>${again}</div>`;
}

function notFoundHTML(code, why) {
  if (why === 'offline') return `
    <div class="empty-note big">
      <h1 class="barcode-h">${tr('אין כרגע קליטה', 'No connection right now')}</h1>
      <p>${tr('לכן לא הצלחנו לבדוק את הברקוד ', 'So we couldn’t check barcode ')}<bdi>${escapeHtml(code)}</bdi>${tr('. נבדוק שוב לבד כשהחיבור יחזור.', '. We’ll check again by ourselves when the connection is back.')}</p>
      <button type="button" class="btn btn-primary" id="scan-retry">${tr('לנסות שוב', 'Try again')}</button>
      <p class="muted small">${tr('לא רוצים לחכות? צלמו את רשימת הרכיבים, ותקבלו ציון.', 'Don’t want to wait? Photograph the ingredient list to get a score.')}</p>
    </div>
    ${captureHTML(code)}
    <div class="barcode-actions">${again}</div>`;
  return `
    <div class="empty-note big">
      <h1 class="barcode-h">${tr('המוצר הזה עוד לא אצלנו', 'We don’t have this product yet')}</h1>
      <p>${tr('לא מצאנו את הברקוד ', 'We didn’t find barcode ')}<bdi>${escapeHtml(code)}</bdi>${tr(', לא במאגר שלנו ולא במאגר הפתוח. צלמו את רשימת הרכיבים, ותקבלו ציון תוך כמה שניות.', ' in our database or in the open database. Photograph the ingredient list and get a score in seconds.')}</p>
    </div>
    <p class="barcode-note" id="requested-note" hidden>${tr('רשמנו את הברקוד (רק המספר, בלי שום מידע עליכם), והבוט שלנו יחפש את המוצר בימים הקרובים. נסו לסרוק שוב בעוד כמה ימים.', 'We noted this barcode (just the number, nothing about you), and our bot will look for the product in the coming days. Try scanning again in a few days.')}</p>
    ${captureHTML(code)}
    <div class="barcode-actions"><a class="btn btn-ghost btn-sm" href="#/products">${tr('חיפוש לפי שם', 'Search by name')}</a>${again}</div>`;
}

// שם המוצר מ-Open Food Facts: בעברית כמו תמיד; באנגלית מעדיפים את השם באנגלית
const offName = p => (EN ? p.product_name_en || p.product_name || p.product_name_he : p.product_name_he || p.product_name);
// רשימת הרכיבים באנגלית, רק במצב אנגלית (להצגה בלבד; הניתוח מבין עברית בלבד)
const enIngredients = p => {
  const t = EN ? String(p.ingredients_text_en || '').trim() : '';
  return t && !HEBREW.test(t) ? t : '';
};

function offProductHTML(code, p, src, retailer) {
  src = src || { label: 'Open Food Facts', url: `${OFF_PAGE}${encodeURIComponent(code)}`, license: tr(' (רישיון ODbL)', ' (ODbL license)'), note: tr('הנתונים מגיעים מהמאגר הפתוח Open Food Facts, שנכתב על ידי מתנדבים', 'The data comes from the open Open Food Facts database, written by volunteers') };
  const name = offName(p) || tr('מוצר ללא שם', 'Unnamed product');
  const brand = (p.brands || '').split(',')[0].trim();
  const text = HEBREW.test(p.ingredients_text_he || '') ? p.ingredients_text_he
    : HEBREW.test(p.ingredients_text || '') ? p.ingredients_text : '';
  const result = text ? analyzeLabel(text, `${p.product_name_he || ''} ${p.product_name || ''}`) : null;
  // באנגלית: מציגים את הרשימה באנגלית אם יש, אבל הניתוח נשאר על הטקסט העברי
  const en = retailer ? '' : enIngredients(p);
  const enList = en ? `<p class="barcode-note"><strong>Ingredients:</strong> ${escapeHtml(en)}</p>` : '';
  const nutrition = p.nutrition || fromOff(p.nutriments);
  const overall = result && overallVerdict({ items: result.items, nova: result.nova, score: result.score, flags: redFlags(result.items, result.nova), nutrition, name });
  const tav = result && tavScore({ items: result.items, nova: result.nova, processing: result.score, nutrition, alcohol: result.alcohol });
  shareData = result ? { name, brand, nova: result.nova, score: tav.value, flags: redFlags(result.items, result.nova),
    url: `${SITE_URL}#/barcode/${encodeURIComponent(code)}` } : null;
  const similar = result ? [] : similarProducts(name, brand);
  const img = /^https:\/\/images\.openfoodfacts\.org\//.test(p.image_front_small_url || '') ? p.image_front_small_url : '';
  const off = OFF_PHOTOS.has(String(code));
  const offCredit = `<figcaption>${tr('תמונה', 'Photo')}: <a href="${OFF_PAGE}${encodeURIComponent(code)}" target="_blank" rel="noopener noreferrer">Open Food Facts</a> (CC BY-SA)</figcaption>`;
  // אם התמונה לא נטענת, האיור נכנס במקומה (components.js, מאזין error)
  const figData = ` data-code="${escapeHtml(code)}" data-name="${escapeHtml(name)}" data-dept="${escapeHtml(p.dept || '')}"`;
  return `
    <section class="barcode-head">
      ${p.photo ? `<figure class="barcode-fig barcode-white"${figData}><img class="barcode-img" src="${escapeHtml(p.photo)}" alt="${escapeHtml(name)}" width="96" height="96" loading="lazy"><figcaption>${p.own ? tr('צילום האריזה', 'Photo of the package') : tr('תמונת היצרן', 'Manufacturer image')}</figcaption></figure>` : off ? `<figure class="barcode-fig barcode-white"${figData}><img class="barcode-img" src="${offPhotoSrc(code)}" alt="${escapeHtml(name)}" width="96" height="96" loading="lazy">${offCredit}</figure>` : img ? `<figure class="barcode-fig"${figData}><img class="barcode-img" src="${escapeHtml(img)}"${/\.200\.jpg$/.test(img) ? ` srcset="${escapeHtml(img.replace(/\.200\.jpg$/, '.400.jpg'))} 2x"` : ''} alt="" width="96" height="96" loading="lazy" referrerpolicy="no-referrer">${offCredit}</figure>` : artFigureHTML(code, name, p.dept)}
      <div>
        <p class="eyebrow">${tr('נמצא לפי ברקוד', 'Found by barcode')} <bdi>${escapeHtml(code)}</bdi></p>
        <h1 class="barcode-h">${escapeHtml(name)}</h1>
        <p class="muted">${escapeHtml([brand, p.quantity].filter(Boolean).join(' · '))}</p>
        ${retailer ? `${EN ? '<p class="muted small">Product name as published by the Israeli retailer.</p>' : ''}` : ''}
      </div>
      ${tav ? scoreGaugeHTML(tav, true) : ''}
    </section>
    ${againTop}
    ${overall ? `<div class="barcode-overall">${overallHTML(overall)}${scoreExplainHTML(tav)}</div>` : ''}
    ${jumpsHTML(result ? result.items.length : 0, !!nutritionHTML(nutrition, text))}
    <p class="barcode-note">${escapeHtml(src.note)}.${src.label === 'Open Food Facts' ? tr(' נתוני מתנדבים, ולכן כדאי להשוות לרשימה שעל האריזה.', ' Volunteer data, so it’s worth comparing with the list on the package.') : ''}</p>
    ${enList}
    ${result ? partialListHTML(name, result.items) : ''}
    ${nutGapHTML(p.product_name_he || p.product_name, text)}
    ${veganGapHTML(p.product_name_he || p.product_name, text)}
    ${dietSugarHTML(p.product_name_he || p.product_name, nutrition, text)}
    ${result ? flagsHTML(result, nutrition, name, false) + labelResultHTML(result, nutrition, false) : `
      ${en ? '<p class="barcode-note">Automatic analysis is available for Hebrew ingredient lists only.</p>' : ''}
      ${captureHTML(code, tr('אין כאן רשימת רכיבים בעברית. צלמו אותה מהאריזה', 'No Hebrew ingredient list here. Photograph it from the package'))}
      ${similar.length ? `
      <div class="section-head start"><h2 class="section-title">${tr('מוצרים דומים עם רשימת רכיבים', 'Similar products with an ingredient list')}</h2><p class="section-subtitle">${tr('לפי השם בלבד, כדאי לבדוק שזה אותו סוג מוצר', 'Matched by name only; check it is the same kind of product')}</p></div>
      <div class="products-grid">${similar.map(renderProductCard).join('')}</div>` : ''}`}
    ${nutritionHTML(nutrition, text)}
    <div id="price-slot"></div>
    ${overall && wantsAlternative(overall) ? `<section id="more-alts" hidden data-codes="${escapeHtml(code)}"></section>` : ''}
    ${reportLinkHTML(tr('מצאתם טעות ברכיבים או בטבלה? דווחו לנו', 'Found a mistake in the ingredients or table? Tell us'), `${tr('טעות במוצר', 'Mistake in product')}: ${name} (${code})`, tr('מה לא נכון? (אפשר לצרף תמונה של התווית)', 'What is wrong? (you can attach a photo of the label)'))}
    <p class="source-note">${tr('מקור רשימת הרכיבים:', 'Ingredient list source:')} ${src.url ? `<a href="${escapeHtml(src.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(src.label)}</a>` : escapeHtml(src.label)}${src.license || ''}.</p>
    <div class="barcode-actions">${saveButtonHTML('b:' + code, name)}${result ? compareButtonHTML(code) + listButtonHTML(code) : ''}${result ? `<button class="btn btn-primary btn-sm" id="share-barcode" type="button">${ico('share')}${tr('שיתוף בוואטסאפ', 'Share on WhatsApp')}</button>` : ''}${again}</div>
    ${result ? joinCard(getHistory().length) : ''}`;
}

// שיתוף מוצר שנמצא לפי ברקוד: אותו כרטיס כמו במוצרים הנבחרים, עם קישור לדף הברקוד.
// הנתונים נשמרים בזמן הציור, והלחיצה נתפסת פעם אחת לכל האתר.
let shareData = null;
document.addEventListener('click', async e => {
  const btn = e.target.closest && e.target.closest('#share-barcode');
  if (!btn || !shareData) return;
  btn.disabled = true; btn.textContent = tr('מכינים את התמונה…', 'Preparing the image…');
  try { await shareCard(shareData); }
  finally { btn.disabled = false; btn.innerHTML = `${ico('share')}${tr('שיתוף בוואטסאפ', 'Share on WhatsApp')}`; }
});

// תמונת המוצר מ-Open Food Facts (רישיון CC BY-SA), גם למוצרים שמזוהים מקובצי המחירים.
// נטענת אחרי שהדף כבר מוצג, כדי שהתשובה לא תחכה לתמונה.
const OFF_IMG = /^https:\/\/images\.openfoodfacts\.org\//;
function unsoldHTML(day) {
  const d = `<bdi>${escapeHtml(day.split('-').reverse().join('.'))}</bdi>`;
  return `<p class="barcode-note">${tr(`לא מצאנו את המוצר במכירה ברשתות שבדקנו ב-${d}. ייתכן שהוא הופסק, ושהרכיבים השתנו מאז. בדקו מול האריזה שבידכם.`, `We didn’t find this product on sale at the chains we checked on ${d}. It may be discontinued and its ingredients may have changed. Check the package you have.`)}</p>`;
}
let scanned = '';
export async function fillPrices(codes, here) {
  if (Array.isArray(codes)) return fillPacks(codes, here);
  const p = await lookupPrices(codes);
  const slot = document.getElementById('price-slot');
  if (!slot || location.hash !== here) return;
  const html = p ? pricesHTML(p) : '';
  if (html) { slot.innerHTML = html; priceJump(p); return; }
  // z: התאריך שבו בדקנו ולא מצאנו את המוצר במכירה. לא מופיע בחיפוש, אבל מי שסורק אותו עדיין מקבל תשובה
  const c = await lookupCatalog(codes);
  if (c && /^\d{4}-\d\d-\d\d$/.test(c.z || '') && location.hash === here) slot.innerHTML = unsoldHTML(c.z);
}
const priceJump = p => showJump('#price-slot', `<bdi dir="ltr">${shekel(p.rows[0][1])}</bdi>`, p.rows.length === 1 ? tr('המחיר שמצאנו, ברשת אחת', 'the price we found, at one chain') : tr(`הנמוך שמצאנו, ב-${p.rows.length} רשתות`, `lowest we found, ${p.rows.length} chains`));

// למוצר מוכר יש כמה אריזות, ולכל אחת מחיר אחר. מציגים את האריזה שנסרקה, ואם לא נסרקה בוחרים מתוך הרשימה
async function fillPacks(codes, here) {
  const packs = (await Promise.all(codes.map(async code => {
    const [p, c] = await Promise.all([lookupPrices(code), lookupCatalog(code)]);
    return p && c && c.n && pricesHTML(p) ? { code, p, name: [c.n, c.q].filter(Boolean).join(' · ') } : null;
  }))).filter(Boolean);
  const slot = document.getElementById('price-slot');
  if (!slot || location.hash !== here || !packs.length) return;
  const mine = packs.findIndex(x => x.code === scanned);
  const show = i => {
    slot.innerHTML = `<div class="packs"><p>${tr('המחיר לאריזה:', 'Price for the package:')} <strong>${packs.length > 1 ? '' : escapeHtml(packs[i].name)}</strong></p>${packs.length > 1
      ? `<select id="pack-pick" aria-label="${tr('בחירת אריזה', 'Choose a package')}">${packs.map((x, n) => `<option value="${n}"${n === i ? ' selected' : ''}>${escapeHtml(x.name)}</option>`).join('')}</select>` : ''}</div>${pricesHTML(packs[i].p)}`;
    const pick = document.getElementById('pack-pick');
    if (pick) pick.addEventListener('change', () => { show(+pick.value); document.getElementById('pack-pick').focus(); });
  };
  show(Math.max(mine, 0));
  if (mine >= 0 || packs.length === 1) priceJump(packs[Math.max(mine, 0)].p);
  else showJump('#price-slot', tr('מחירים', 'Prices'), tr(`השוואה ל-${packs.length} אריזות`, `${packs.length} package sizes`));
}

async function addOffImage(code, here) {
  const head = document.querySelector('#barcode-body .barcode-head');
  if (!head || head.querySelector('.barcode-img')) return;
  try {
    const res = await fetch(`${OFF_API}${code}.json?fields=image_front_small_url`, { credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (!res.ok) return;
    const data = await res.json();
    const url = data && data.product && data.product.image_front_small_url;
    if (!OFF_IMG.test(url || '') || location.hash !== here || head.querySelector('.barcode-img') || !head.isConnected) return;
    // טוענים קודם, ומציגים רק תמונה שבאמת נטענה: אחרת נשארת מסגרת לבנה וריקה
    const ok = await new Promise(res => { const im = new Image(); im.referrerPolicy = 'no-referrer'; im.onload = () => res(im.naturalWidth > 20); im.onerror = () => res(false); im.src = url; });
    if (!ok || location.hash !== here || head.querySelector('.barcode-img') || !head.isConnected) return;
    head.querySelector('.barcode-art')?.remove();
    head.insertAdjacentHTML('afterbegin', `<figure class="barcode-fig"><img class="barcode-img" src="${escapeHtml(url)}" alt="" width="96" height="96" referrerpolicy="no-referrer"><figcaption>${tr('תמונה', 'Photo')}: <a href="${OFF_PAGE}${encodeURIComponent(code)}" target="_blank" rel="noopener noreferrer">Open Food Facts</a> (CC BY-SA)</figcaption></figure>`);
  } catch (e) { /* בלי תמונה */ }
}

export async function initBarcode(raw, onDone) {
  const code = cleanCode(raw);
  if (!validCode(code)) return;
  const local = findByBarcode(code);
  if (local) { addHistory({ code, id: local.id, name: local.name, nova: getNova(local).group }); scanned = code; location.replace(`#/product/${local.id}`); return; }
  const mine = myLabel(code);
  if (mine) {
    const mr = analyzeLabel(mine.text);
    addHistory({ code, name: mine.name || tr('מוצר שהוספתם', 'Product you added'), nova: mr && mr.nova.group });
    const body = document.getElementById('barcode-body');
    if (body) { body.innerHTML = savedResultHTML(code, mine); initCapture(); if (onDone) onDone(); }
    return;
  }
  const here = location.hash;
  let html;
  const cat = await lookupCatalog(code);
  if (cat && cat.i) {
    addHistory({ code, name: cat.n });
    const body = document.getElementById('barcode-body');
    if (body && location.hash === here) {
      // תאריך הבדיקה בפורמט מקומי, ו"נתוני היצרן" באותם סוגריים (במקום "(...) (2026-12-09)")
      const dd = /^\d{4}-\d{2}-\d{2}$/.test(cat.d || '') ? cat.d.split('-').reverse().join('.') : '';
      const when = extra => { const parts = [extra, dd && tr(`נבדק ב-${dd}`, `checked ${dd}`)].filter(Boolean); return parts.length ? ` (${parts.join(', ')})` : ''; };
      const src = cat.s === 'shufersal'
        ? { label: tr('שופרסל אונליין', 'Shufersal Online'), url: `https://www.shufersal.co.il/online/he/x/p/P_${encodeURIComponent(cat.u || cat.c)}`, note: `${tr('רשימת הרכיבים נלקחה מדף המוצר בשופרסל אונליין', 'The ingredient list was taken from the product page on Shufersal Online')}${when()}` }
        : cat.s === 'victory'
        ? { label: tr('ויקטורי אונליין', 'Victory Online'), url: `https://www.victoryonline.co.il/product/${cat.u || ''}`, note: `${tr('רשימת הרכיבים נלקחה מדף המוצר בויקטורי אונליין', 'The ingredient list was taken from the product page on Victory Online')}${when()}` }
        : cat.s === 'tivtaam'
        ? { label: tr('טיב טעם אונליין', 'Tiv Taam Online'), url: `https://www.tivtaam.co.il/?catalogProduct=${encodeURIComponent(cat.u || '')}`, note: `${tr('רשימת הרכיבים נלקחה מדף המוצר בטיב טעם אונליין', 'The ingredient list was taken from the product page on Tiv Taam Online')}${when(tr('נתוני היצרן', 'manufacturer data'))}` }
        : cat.s === 'freshmarket'
        ? { label: tr('פרש מרקט אונליין', 'Fresh Market Online'), url: `https://www.freshmarket.co.il/?catalogProduct=${encodeURIComponent(cat.u || '')}`, note: `${tr('רשימת הרכיבים נלקחה מדף המוצר בפרש מרקט אונליין', 'The ingredient list was taken from the product page on Fresh Market Online')}${when(tr('נתוני היצרן', 'manufacturer data'))}` }
        : cat.s === 'superdosh'
        ? { label: tr('סופר דוש אונליין', 'Super Dosh Online'), url: `https://www.superdosh.co.il/?catalogProduct=${encodeURIComponent(cat.u || '')}`, note: `${tr('רשימת הרכיבים נלקחה מדף המוצר בסופר דוש אונליין', 'The ingredient list was taken from the product page on Super Dosh Online')}${when(tr('נתוני היצרן', 'manufacturer data'))}` }
        : cat.s === 'yuda'
        ? { label: tr('סופר יודה אונליין', 'Super Yuda Online'), url: `https://www.yuda.co.il/?catalogProduct=${encodeURIComponent(cat.u || '')}`, note: `${tr('רשימת הרכיבים נלקחה מדף המוצר בסופר יודה אונליין', 'The ingredient list was taken from the product page on Super Yuda Online')}${when(tr('נתוני היצרן', 'manufacturer data'))}` }
        : cat.s === 'hazihinam'
        ? { label: tr('חצי חינם אונליין', 'Hazi Hinam Online'), url: /^\d+\/\d+$/.test(cat.u || '') ? `https://shop.hazi-hinam.co.il/catalog/products/${cat.u}/p` : '', note: `${tr('רשימת הרכיבים נלקחה מדף המוצר בחצי חינם אונליין', 'The ingredient list was taken from the product page on Hazi Hinam Online')}${when(tr('נתוני היצרן', 'manufacturer data'))}` }
        : cat.s === 'ramilevy'
        ? { label: tr('רמי לוי אונליין', 'Rami Levy Online'), url: `https://www.rami-levy.co.il/he/online/search?q=${encodeURIComponent(cat.n0 || cat.n || '')}`, note: `${tr('רשימת הרכיבים נלקחה מרמי לוי אונליין', 'The ingredient list was taken from Rami Levy Online')}${when(tr('נתוני היצרן', 'manufacturer data'))}` }
        : cat.s === 'label'
        ? { label: tr('האריזה עצמה', 'the package itself'), note: `${cat.v ? tr('רשימת הרכיבים והטבלה הועתקו מצילום של האריזה עצמה', 'The ingredient list and table were copied from a photo of the package itself') : tr('רשימת הרכיבים הועתקה מצילום של האריזה עצמה', 'The ingredient list was copied from a photo of the package itself')}${when()}` }
        : cat.s === 'self'
        ? { label: tr('המוצר עצמו הוא הרכיב', 'the product itself is the ingredient'), note: tr('זיהינו לפי השם מזון בסיסי, שהוא עצמו הרכיב היחיד. אם על האריזה מודפסת רשימת רכיבים, היא הקובעת', 'By its name this is a basic food, which is itself the only ingredient. If a list is printed on the package, that list is what counts') }
        : cat.s === 'users'
        ? { label: tr('משתמשי Tavitly', 'Tavitly users'), note: `${tr('רשימת הרכיבים צולמה מהאריזה ונשלחה על ידי משתמשי Tavitly', 'The ingredient list was photographed from the package and sent by Tavitly users')}${when()}` }
        : null;
      body.innerHTML = offProductHTML(code, { product_name_he: cat.n, brands: cat.b, quantity: cat.q, ingredients_text_he: cat.i, nutrition: cat.v, dept: cat.k, own: cat.po, photo: cat.ph && /^\d{6,14}$/.test(code) ? photoSrc(code) : '', image_front_small_url: /^[0-9][0-9/]*\/[a-z0-9_-]+\.[0-9]+$/.test(cat.im || '') ? `${OFF_IMG_BASE}${cat.im}.200.jpg` : '' }, src, true);
      initCapture(); fillContactLinks(body); if (onDone) onDone();
      // בלי שאילתה חיה ל-Open Food Facts: תמונות משם נאספות פעם בשבוע (add_images.py), עם בדיקה שהשם תואם למוצר
      fillMoreAlts(); fillPrices(code, here); fillRecall([code], here);
    }
    return;
  }
  // השם מקובצי המחירים, כשאין אצלנו רשימת רכיבים
  const other = storeCode(code) ? null : await lookupOther(code);
  if (location.hash !== here) return;
  const named = cat || (other && { n: other.n });
  try {
    if (other && !other.food) html = notFoodHTML(code, (cat && cat.n) || other.n);
    else if (!cat && storeCode(code)) html = storeCodeHTML(code);
    if (html) throw new Error('answered');
    if (!cat && catalogMissed(code)) throw new Error('offline');
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 12000);
    const res = await fetch(`${OFF_API}${code}.json?fields=${OFF_FIELDS}`, { signal: ctrl.signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
    clearTimeout(t);
    if (res.status === 404) { html = named ? knownNoIngHTML(code, named) : notFoundHTML(code); }
    else if (!res.ok) html = html || (named ? knownNoIngHTML(code, named) : notFoundHTML(code, 'offline'));
    else {
      const data = await res.json();
      const found = data && data.status === 1 && data.product;
      const hasIng = found && (HEBREW.test(data.product.ingredients_text_he || data.product.ingredients_text || '') || !!enIngredients(data.product));
      // מוצר מוצג רק עם רשימת רכיבים; בלעדיה מבקשים לצלם את התווית
      // מוצר שקיים במאגר הפתוח בלי רשימת רכיבים: מציגים את השם (והטבלה, אם יש), ולא "לא מצאנו"
      const offKnown = found && !cat && offName(data.product) ? { n: offName(data.product), b: (data.product.brands || '').split(',')[0].trim(), q: String(data.product.quantity || '').replace(/\s+e$/, ''), v: fromOff(data.product.nutriments), off: true } : null;
      html = hasIng ? offProductHTML(code, data.product) : cat ? knownNoIngHTML(code, cat) : offKnown ? knownNoIngHTML(code, offKnown) : named ? knownNoIngHTML(code, named) : notFoundHTML(code);
      if (hasIng) addHistory({ code, name: offName(data.product) || '' });
      else if (named || offKnown) addHistory({ code, name: (cat || offKnown || named).n || '' });
    }
  } catch (e) { html = html || (named ? knownNoIngHTML(code, named) : notFoundHTML(code, 'offline')); }
  if (location.hash !== here) return;
  const body = document.getElementById('barcode-body');
  if (body) {
    body.innerHTML = html; initCapture(); fillContactLinks(body); if (onDone) onDone(); addOffImage(code, here); fillMoreAlts(); fillPrices(code, here); fillRecall([code], here); fillSimilar(body);
    const retry = document.getElementById('scan-retry');
    if (retry) {
      const again = () => { window.removeEventListener('online', again); if (retry.isConnected && location.hash === here) { retry.disabled = true; retry.textContent = tr('בודקים...', 'Checking...'); initBarcode(raw, onDone); } };
      retry.addEventListener('click', again); window.addEventListener('online', again);
    }
    // מוצר שחסר לנו: הברקוד נכנס לתור של הבוט
    const note = document.getElementById('requested-note');
    if (note) requestProduct(code).then(ok => { if (ok && note.isConnected) note.hidden = false; });
  }
}
