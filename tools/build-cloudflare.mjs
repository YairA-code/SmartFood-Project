// בונה את האתר בצורה שמתאימה ל-Cloudflare Pages החינמי. לא משנה כלום באתר הנוכחי (GitHub Pages).
//
// למה צריך: החינמי מוגבל ל-20,000 קבצים לאתר, ולנו יש כ-33,000, ועוד כ-200 נוספים כל יום.
//   site    האתר. דפי p/ נארזים בחבילות קטנות (_pack), ופונקציה אחת מחזירה כל דף בכתובת הרגילה שלו.
//           כך הכתובות נשארות עם .html, כמו שגוגל מכיר (בלי הפונקציה Cloudflare היה מפנה לכתובת בלי .html)
//   photos0 / photos1   תמונות היצרן, לפי הספרה האחרונה בברקוד (זוגית / אי-זוגית)
//
// שימוש: node tools/build-cloudflare.mjs site <תיקיית פלט> <כתובת photos0> <כתובת photos1>
//        node tools/build-cloudflare.mjs photos0 <תיקיית פלט>
// הוראות המעבר: docs/cloudflare.md
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const [, , target, outArg, ...hosts] = process.argv;
const LIMIT_FILES = 20000, LIMIT_BYTES = 25 * 1024 * 1024, WARN = 18000;
const PACKS = 2000;
const fail = m => { console.error(m); process.exit(1); };
if (!['site', 'photos0', 'photos1'].includes(target) || !outArg) fail('usage: node tools/build-cloudflare.mjs site|photos0|photos1 <out> [photos0-url photos1-url]');
const out = path.resolve(outArg);
if (fs.existsSync(out) && fs.readdirSync(out).length) fail(`output folder is not empty: ${out}`);
fs.mkdirSync(out, { recursive: true });


// השרת הקטן שרץ ב-Cloudflare: רק לכתובות שב-_routes.json. כל השאר קבצים רגילים
const worker = `export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method !== 'GET' && request.method !== 'HEAD') return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } });
    // Service Worker שומר את index.html, ואסור שיקבל הפניה
    if (url.pathname === '/index.html') return env.ASSETS.fetch(new Request(new URL('/', url), { headers: request.headers }));
    if (!url.pathname.startsWith('/p/')) return env.ASSETS.fetch(request);
    let key = '';
    try { key = decodeURIComponent(url.pathname.slice(3)); } catch (e) { key = ''; }
    if (key === 'c' || key === 'c/') return Response.redirect(new URL('/p/c/index.html', url).href, 301);
    const res = await env.ASSETS.fetch(new Request(new URL('/_pack/' + packOf(key) + '.json', url)));
    const pack = res.ok ? await res.json() : null;
    if (!pack) return new Response('temporarily unavailable', { status: 503, headers: { 'Retry-After': '60' } });
    const found = Object.hasOwn(pack, key);
    const body = found ? pack[key] : await (await env.ASSETS.fetch(new Request(new URL('/404', url)))).text();
    return new Response(request.method === 'HEAD' ? null : body, {
      status: found ? 200 : 404,
      headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': found ? 'public, max-age=600' : 'no-store', 'X-Content-Type-Options': 'nosniff' },
    });
  },
};
`;

const put = (rel, data) => { const fp = path.join(out, rel); fs.mkdirSync(path.dirname(fp), { recursive: true }); fs.writeFileSync(fp, data); };
const copy = (rel, filter) => fs.cpSync(path.join(root, rel), path.join(out, rel), { recursive: true, filter });
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');
const swap = (text, from, to, what) => { if (!text.includes(from)) fail(`not found: ${what}`); return text.replace(from, () => to); };

if (target !== 'site') {
  const want = target === 'photos0' ? 0 : 1;
  fs.mkdirSync(path.join(out, 'img/p'), { recursive: true });
  for (const f of fs.readdirSync(path.join(root, 'img/p'))) {
    const m = f.match(/(\d)\.webp$/);
    if (m && Number(m[1]) % 2 === want) fs.copyFileSync(path.join(root, 'img/p', f), path.join(out, 'img/p', f));
  }
  put('_headers', '/img/p/*\n  Cache-Control: public, max-age=86400\n  X-Robots-Tag: all\n');
  put('404.html', '<!doctype html><meta charset="utf-8"><title>404</title>');
} else {
  if (hosts.length !== 2 || !hosts.every(h => /^https:\/\/[a-z0-9.-]+\/$/.test(h))) fail('two photo addresses are needed, like https://photos0.example.com/');
  for (const d of ['css', 'data', 'fonts']) copy(d);
  copy('img', src => path.relative(root, src) !== path.join('img', 'p'));
  copy('js', src => src.endsWith('js') || !path.extname(src) || src.includes(`${path.sep}vendor${path.sep}`));
  for (const f of fs.readdirSync(root)) if (/^(sitemap.*\.xml|robots\.txt|manifest\.webmanifest|sw\.js|[0-9a-f]{32}\.txt)$/.test(f)) fs.copyFileSync(path.join(root, f), path.join(out, f));

  // כתובות התמונות: בקוד, במדיניות האבטחה של הדפים ובדפים הסטטיים
  const origins = hosts.map(h => h.slice(0, -1)).join(' ');
  const photo = code => `${hosts[Number(code.slice(-1)) % 2]}img/p/${code}.webp`;
  const bundle = read('js/app.bundle.js');
  const m = bundle.match(/([A-Za-z_$][\w$]*)=\[\](?=[,;][^;]{0,80}?=>\(?\1\.length\?)/);
  if (!m) fail('photo hosts list not found in js/app.bundle.js');
  put('js/app.bundle.js', bundle.replace(m[0], () => `${m[1]}=${JSON.stringify(hosts)}`));
  put('js/utils.js', swap(read('js/utils.js'), 'const PHOTO_HOSTS = [];', `const PHOTO_HOSTS = ${JSON.stringify(hosts)};`, 'PHOTO_HOSTS'));
  put('index.html', swap(read('index.html'), "img-src 'self'", `img-src 'self' ${origins}`, 'image policy'));

  const packs = Array.from({ length: PACKS }, () => ({}));
  const walk = dir => fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap(e => (e.isDirectory() ? walk(`${dir}/${e.name}`) : [`${dir}/${e.name}`]));
  let pages = 0;
  for (const rel of walk('p')) {
    if (!rel.endsWith('.html')) { put(rel, fs.readFileSync(path.join(root, rel))); continue; }
    const html = swap(read(rel), "img-src 'self'", `img-src 'self' ${origins}`, `image policy in ${rel}`)
      .replace(/(?:https:\/\/tavitly\.co\.il)?\/img\/p\/(\d+)\.webp/g, (_, c) => photo(c));
    const key = rel.slice(2);
    packs[packOf(key)][key] = html; pages++;
  }
  packs.forEach((p, n) => put(`_pack/${n}.json`, JSON.stringify(p)));
  const notFound = `<!doctype html><html lang="he" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>הדף לא נמצא | Tavitly</title><link rel="stylesheet" href="/p/p.css"><main><h1>הדף לא נמצא</h1><p>ייתכן שהמוצר הוסר או שהכתובת השתנתה.</p><p><a class="btn" href="/">לדף הבית של Tavitly</a></p></main></html>`;
  put('404.html', notFound);
  put('_headers', '/_pack/*\n  X-Robots-Tag: noindex\n');
  put('_routes.json', JSON.stringify({ version: 1, include: ['/p/*', '/index.html'], exclude: ['/p/p.css', '/p/p.js'] }));
  // _worker.js: קובץ אחד בתוך הפלט, כדי שלא יהיה תלוי במיקום של תיקיית functions
  put('_worker.js', `const PACKS = ${PACKS};\n${packOf}\n${worker}`);
  console.log(`pages packed: ${pages}`);
}

// אותה פונקציה בבנייה ובשרת
function packOf(key) { let h = 0; for (const c of key) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h % PACKS; }

const all = fs.readdirSync(out, { recursive: true, withFileTypes: true }).filter(e => e.isFile());
const big = all.filter(e => fs.statSync(path.join(e.parentPath, e.name)).size > LIMIT_BYTES);
console.log(`${target}: ${all.length} files`);
if (all.length > LIMIT_FILES) fail('too many files for the free plan');
if (big.length) fail(`file over 25 MB: ${big.map(e => e.name).join(', ')}`);
if (all.length > WARN) console.warn('warning: close to the 20,000-file limit');
