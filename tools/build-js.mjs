// מאחד את כל קבצי ה-JS של האתר לקובץ אחד מוקטן: js/app.bundle.js.
// למה: בטלפון כל קובץ הוא עוד סבב ברשת, והקבצים נטענים בשרשרת (קובץ מגלה את הבא רק אחרי שהגיע).
// קובץ אחד מוקטן = בקשה אחת, וכשליש מהגודל. קובצי המקור ב-js/ נשארים כמו שהם, ועורכים רק אותם.
// שימוש: node tools/build-js.mjs          (בונה)
//        node tools/build-js.mjs --check  (נכשל אם הקובץ לא מעודכן; רץ ב-GitHub Actions בכל PR)
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const out = join(root, 'js', 'app.bundle.js');
const tmp = mkdtempSync(join(tmpdir(), 'tavitly-js-'));
try {
  // ה-imports באתר כוללים ?v=N (לשבירת מטמון). ל-esbuild צריך נתיבים נקיים
  for (const f of readdirSync(join(root, 'js'))) {
    if (!f.endsWith('.js') || f === 'app.bundle.js' || f === 'boot.js') continue;
    const src = readFileSync(join(root, 'js', f), 'utf8').replace(/(from\s+['"]\.\/[\w.-]+\.js)\?v=\d+(['"])/g, '$1$2');
    writeFileSync(join(tmp, f), src);
  }
  const built = join(tmp, 'out.js');
  execFileSync('npx', ['-y', 'esbuild@0.24.0', join(tmp, 'app.js'), '--bundle', '--format=esm', '--minify',
    '--target=es2020', '--charset=utf8', '--legal-comments=none', `--outfile=${built}`, '--log-level=warning'], { stdio: 'inherit' });
  // מספר המוצרים בהעתק הסטטי של דף הבית (index.html), מתוך data/catalog/meta.json (כמו totalWithIngredients).
  // המספר רק עולה, כך שגם מספר מעט ישן נשאר נכון ("13,460 מוצרים") עד שהקוד מציג את המעודכן
  const meta = JSON.parse(readFileSync(join(root, 'data', 'catalog', 'meta.json'), 'utf8'));
  const total = (meta.with_ingredients + (meta.curated_extra || 0)).toLocaleString('en-US');
  const idx = join(root, 'index.html');
  const page = readFileSync(idx, 'utf8').replace(/(<p class="hero-subtitle"><span data-catalog-total>)[\d,]+(<\/span>)/, `$1${total}$2`);
  if (!process.argv.includes('--check')) writeFileSync(idx, page);
  const code = '// נבנה מ-js/*.js בפקודה node tools/build-js.mjs. לא לערוך ידנית.\n' + readFileSync(built, 'utf8');
  // ביטוי עם (?<! או (?<= מפיל את כל האתר באייפונים לפני iOS 16.4 (דף ריק), ולכן אסור
  if (/\(\?<[!=]/.test(code)) { console.error('lookbehind in js/*.js breaks Safari before 16.4: rewrite the regex'); process.exit(1); }
  // כתובת השרת ב-js/config.js חייבת להופיע גם במדיניות האבטחה של הדף, אחרת הדפדפן חוסם אותה
  const api = (readFileSync(join(root, 'js', 'config.js'), 'utf8').match(/API_URL = '([^']*)'/) || [])[1];
  if (!api || !(page.match(/connect-src[^;]*/) || [''])[0].includes(api)) { console.error(`index.html: connect-src does not allow API_URL (${api})`); process.exit(1); }
  // הגרסה ב-sw.js חייבת להיות אותו מספר כמו ?v= ב-index.html. כשהן שונות, מה שנשמר לשימוש בלי קליטה לא תואם לדף
  const sw = (readFileSync(join(root, 'sw.js'), 'utf8').match(/const VERSION = '([^']*)'/) || [])[1];
  const pageV = (page.match(/app\.bundle\.js\?v=([^"&]+)/) || [])[1];
  if (sw !== pageV) { console.error(`version mismatch: sw.js has '${sw}', index.html has v=${pageV}`); process.exitCode = 1; }
  if (process.argv.includes('--check')) {
    if (!existsSync(out) || readFileSync(out, 'utf8') !== code) { console.error('js/app.bundle.js is out of date: run node tools/build-js.mjs'); process.exit(1); }
    console.log('bundle up to date');
  } else {
    writeFileSync(out, code);
    console.log(`js/app.bundle.js: ${(code.length / 1024).toFixed(0)} KB`);
  }
} finally { rmSync(tmp, { recursive: true, force: true }); }
