// ============================================================
// Tavitly: דף HTML סטטי לכל מוצר עם רשימת רכיבים, כדי שמנועי חיפוש ימצאו אותו
// האפליקציה עצמה עובדת עם # בכתובת, ומנועי חיפוש לא רואים את התוכן שלה.
// כאן מריצים את אותו ניתוח של האתר (widgets.js, score.js) וכותבים לכל מוצר דף קל,
// בלי JavaScript, עם קישור לפתיחה באפליקציה.
//
// פלט:
//   p/<ברקוד>.html   דף לכל מוצר
//   p/all-<n>.html   רשימות של כל המוצרים (קישורים פנימיים לסריקה של מנועי חיפוש)
//   sitemap.xml      עמוד הבית, הרשימות וכל דפי המוצרים
//
// הסקריפט רץ אחרי build_analysis.mjs (משתמש בחלופות שב-data/analysis).
// usage: node build_pages.mjs <repo-dir>
// ============================================================
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

globalThis.window = globalThis;
globalThis.localStorage = { getItem() { return null; }, setItem() {}, removeItem() {} };
globalThis.document = { documentElement: { lang: 'he', dataset: {} }, addEventListener() {}, querySelector() { return null; }, querySelectorAll() { return []; } };

const repo = path.resolve(process.argv[2] || '.');
const VERSION = (fs.readFileSync(path.join(repo, 'sw.js'), 'utf8').match(/VERSION = '(\d+)'/) || [])[1] || '';
const url = f => pathToFileURL(path.join(repo, f)).href + (VERSION ? `?v=${VERSION}` : '');
const W = await import(url('js/widgets.js'));
const S = await import(url('js/score.js'));
const V = await import(url('js/verdict.js'));
const O = await import(url('js/overall.js'));
const NU = await import(url('js/nutrition.js'));
const C = await import(url('js/components.js'));
const { escapeHtml: esc } = await import(url('js/utils.js'));

const SITE = 'https://tavitly.co.il/';
const LIST_SIZE = 400;
const OUT = path.join(repo, 'p');

const SOURCE = {
  shufersal: ['שופרסל אונליין', c => `https://www.shufersal.co.il/online/he/x/p/P_${encodeURIComponent(c.u || c.c)}`],
  victory: ['ויקטורי אונליין', c => (c.u ? `https://www.victoryonline.co.il/product/${encodeURIComponent(c.u)}` : '')],
  tivtaam: ['טיב טעם אונליין (נתוני היצרן)', c => (c.u ? `https://www.tivtaam.co.il/?catalogProduct=${encodeURIComponent(c.u)}` : '')],
  off: ['Open Food Facts (רישיון ODbL)', c => `https://world.openfoodfacts.org/product/${encodeURIComponent(c.c)}`],
  users: ['משתמשי Tavitly, מצילום האריזה', () => ''],
};

// ——— טעינה ———
const catDir = path.join(repo, 'data/catalog');
const products = [];
for (const f of fs.readdirSync(catDir).filter(f => /^c-\d\d\.json$/.test(f)).sort()) {
  for (const e of JSON.parse(fs.readFileSync(path.join(catDir, f), 'utf8'))) {
    if (!e.i || !e.n || !/^\d{7,14}$/.test(e.c)) continue;
    const r = W.analyzeLabel(e.i, e.n);
    if (!r) continue;
    products.push({ e, r });
  }
}
const have = new Set(products.map(x => x.e.c));
const altShards = new Map();
function alts(code) {
  const key = code.slice(-2);
  if (!altShards.has(key)) {
    try { altShards.set(key, JSON.parse(fs.readFileSync(path.join(repo, `data/analysis/a-${key}.json`), 'utf8'))); }
    catch (e) { altShards.set(key, {}); }
  }
  return (altShards.get(key)[code] || []).filter(a => have.has(a[0]));
}

// ——— תבנית ———
const css = `<link rel="stylesheet" href="/p/p.css">`;
function shell({ title, desc, canonical, body, jsonld = '' }) {
  return `<!DOCTYPE html>
<html lang="he" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'">
<meta name="referrer" content="no-referrer">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${canonical}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Tavitly">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${canonical}">
<meta property="og:image" content="${SITE}img/og.png">
<meta property="og:locale" content="he_IL">
<link rel="icon" href="/img/art/herb.webp">
${css}
${jsonld}
</head>
<body>
<header class="top"><a class="logo" href="/">Tavit<span>ly</span></a><a class="btn" href="/#/scan">📷 סריקת ברקוד</a></header>
<main>
${body}
</main>
<footer class="foot">
<p>Tavitly: מה באמת יש בתווית. ניתוח אוטומטי של רשימת הרכיבים לפי מדד NOVA, המלצות ארגון הבריאות העולמי וסף הסימון האדום של משרד הבריאות. מידע כללי, לא ייעוץ תזונתי או רפואי. התווית שעל האריזה היא הקובעת.</p>
<p><a href="/">דף הבית</a> · <a href="/p/all-1.html">כל המוצרים</a> · <a href="/#/nova">מה זה NOVA</a> · <a href="/#/legal">תנאים ופרטיות</a></p>
</footer>
</body>
</html>
`;
}

const plural = (n, one, many) => (n === 1 ? one : `${n} ${many}`);

function productPage({ e, r }) {
  const code = e.c;
  const name = e.n.trim();
  const brand = (e.b || '').trim();
  const flags = V.redFlags(r.items, r.nova);
  const sc = S.tavScore({ items: r.items, nova: r.nova, processing: r.score, nutrition: e.v });
  const overall = O.overallVerdict({ items: r.items, nova: r.nova, score: r.score, flags, nutrition: e.v, name });
  const band = S.bandName(sc.band);
  const counts = { safe: 0, caution: 0, danger: 0 };
  r.items.forEach(i => { if (i.how !== 'unknown') counts[i.risk]++; });
  const src = SOURCE[e.s] || null;
  const srcUrl = src ? src[1](e) : '';
  const altList = alts(code);
  const canonical = `${SITE}p/${code}.html`;

  const title = `${name}${brand ? ` (${brand})` : ''}: רכיבים, ערכים תזונתיים וציון | Tavitly`;
  const desc = `${name}${brand ? ` של ${brand}` : ''}: ציון Tavitly ${sc.value} מתוך 100 (${band}), NOVA ${r.nova.group} (${r.nova.name}). `
    + `רשימת הרכיבים המלאה עם הסבר לכל אחד מ-${r.items.length} הרכיבים${e.v ? ' וערכים תזונתיים' : ''}${flags.length ? `. ${flags.join(', ')}` : ''}.`;

  const gtin = /^\d{8}$|^\d{12,14}$/.test(code) ? { [`gtin${code.length === 8 ? 8 : code.length}`]: code } : {};
  const jsonld = `<script type="application/ld+json">${JSON.stringify({
    '@context': 'https://schema.org', '@type': 'Product', name, ...(brand ? { brand: { '@type': 'Brand', name: brand } } : {}), ...gtin, url: canonical,
    description: desc,
  }).replace(/</g, '\\u003c')}</script>
<script type="application/ld+json">${JSON.stringify({
    '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Tavitly', item: SITE },
      { '@type': 'ListItem', position: 2, name: 'כל המוצרים', item: `${SITE}p/all-1.html` },
      { '@type': 'ListItem', position: 3, name, item: canonical },
    ],
  }).replace(/</g, '\\u003c')}</script>`;

  const body = `
<nav class="crumbs" aria-label="מיקום באתר"><a href="/">Tavitly</a> › <a href="/p/all-1.html">כל המוצרים</a> › <span>${esc(name)}</span></nav>
<section class="hero">
  <div class="hero-text">
    <h1>${esc(name)}</h1>
    <p class="muted">${brand ? `${esc(brand)} · ` : ''}ברקוד <bdi>${esc(code)}</bdi></p>
    <p class="nova nova-${r.nova.group}">NOVA ${r.nova.group} · ${esc(r.nova.name)}</p>
  </div>
  <div class="score ${S.BAND[sc.band].cls}" aria-label="ציון Tavitly ${sc.value} מתוך 100, ${esc(band)}">
    <span class="score-num">${sc.value}</span><span class="score-max" dir="ltr">/100</span>
    <span class="score-band">ציון Tavitly · <strong>${esc(band)}</strong></span>
  </div>
</section>

<section class="card">
  <h2>בשורה התחתונה</h2>
  ${O.overallHTML(overall)}
  ${flags.length ? `<ul class="flags">${flags.map(f => `<li>🚩 ${esc(f)}</li>`).join('')}</ul>` : ''}
  <details class="explain"><summary>איך מחושב הציון?</summary>
    <p>כל מוצר מתחיל ב-100 נקודות. מורידים נקודות לפי דרגת העיבוד, לפי חומרים שמסומנים אצלנו כבעייתיים, ולפי ערכים שעוברים את סף הסימון האדום של משרד הבריאות. הציון זהה לכל אחד, והוא מבוסס רק על מה שכתוב על האריזה.</p>
    <ul>${sc.parts.length ? sc.parts.map(p => `<li><b>${p.delta}</b> ${esc(p.text)}</li>`).join('') : '<li>לא נמצא שום דבר שמוריד מהציון.</li>'}</ul>
    ${sc.hasNutrition ? '' : '<p class="muted">אין לנו טבלת ערכים תזונתיים למוצר הזה, ולכן הציון מבוסס על רשימת הרכיבים בלבד.</p>'}
  </details>
  <p><a class="btn" href="/#/barcode/${esc(code)}">לפתוח באפליקציה</a></p>
</section>

${e.v ? `<section class="card">${NU.nutritionHTML(e.v)}</section>` : ''}

<section class="card">
  <h2>רשימת הרכיבים</h2>
  <p class="ing-text">${esc(e.i)}</p>
  <h2>ניתוח הרכיבים</h2>
  <p class="muted">${plural(r.items.length, 'רכיב אחד', 'רכיבים')}, לפי הסדר שבתווית: ${counts.safe} בטוחים, ${counts.caution} במידה, ${counts.danger} בעייתיים.</p>
  <ol class="ings">
    ${r.items.map(i => `<li class="${i.how === 'unknown' ? 'unknown' : C.RISK[i.risk].cls}"><span class="tag">${i.how === 'unknown' ? '?' : esc(C.RISK[i.risk].label)}</span> <strong>${esc(i.name)}</strong>${i.type ? ` <span class="muted">· ${esc(i.type)}</span>` : ''}${i.reason ? `<br><span class="reason">${esc(i.reason)}</span>` : ''}</li>`).join('\n    ')}
  </ol>
</section>

${altList.length ? `<section class="card">
  <h2>חלופות מעובדות פחות מאותו סוג</h2>
  <ul class="alts">${altList.map(([c, n, b, g]) => `<li><a href="/p/${esc(c)}.html">${esc(n)}</a>${b ? ` <span class="muted">· ${esc(b)}</span>` : ''} <span class="nova nova-${g}">NOVA ${g}</span></li>`).join('')}</ul>
</section>` : ''}

<p class="source">מקור רשימת הרכיבים: ${src ? (srcUrl ? `<a href="${esc(srcUrl)}" rel="nofollow noopener noreferrer">${esc(src[0])}</a>` : esc(src[0])) : 'לא ידוע'}${e.d ? ` (${esc(e.d)})` : ''}. הניתוח אוטומטי ולא נבדק ידנית. יצרנים מעדכנים מתכונים, ולכן כדאי להשוות לתווית שעל האריזה. מצאתם טעות? <a href="/#/barcode/${esc(code)}">דווחו לנו מדף המוצר</a>.</p>`;

  return shell({ title, desc, canonical, body, jsonld });
}

function listPage(n, pages, slice) {
  const canonical = `${SITE}p/all-${n}.html`;
  const nav = `<nav class="pager" aria-label="עמודים">${Array.from({ length: pages }, (_, i) => i + 1)
    .map(i => (i === n ? `<span>${i}</span>` : `<a href="/p/all-${i}.html">${i}</a>`)).join(' ')}</nav>`;
  const body = `
<nav class="crumbs" aria-label="מיקום באתר"><a href="/">Tavitly</a> › <span>כל המוצרים</span></nav>
<h1>כל המוצרים עם רשימת רכיבים${pages > 1 ? ` (עמוד ${n} מתוך ${pages})` : ''}</h1>
<p class="muted">${products.length.toLocaleString('he-IL')} מוצרים מהסופר בישראל, לכל אחד ציון Tavitly, דרגת עיבוד NOVA והסבר לכל רכיב.</p>
${nav}
<ul class="list">${slice.map(({ e, r }) => `<li><a href="/p/${esc(e.c)}.html">${esc(e.n)}</a>${e.b ? ` <span class="muted">· ${esc(e.b)}</span>` : ''} <span class="nova nova-${r.nova.group}">NOVA ${r.nova.group}</span></li>`).join('')}</ul>
${nav}`;
  return shell({ title: `כל המוצרים${pages > 1 ? ` (עמוד ${n})` : ''} | Tavitly`, desc: `רשימת ${products.length.toLocaleString('he-IL')} מוצרי מזון מהסופר עם רשימת רכיבים, ציון ודרגת עיבוד.`, canonical, body });
}

// ——— כתיבה (רק קבצים שהשתנו, ומחיקת דפים של מוצרים שירדו) ———
fs.mkdirSync(OUT, { recursive: true });
let written = 0;
const keep = new Set(['p.css']);
const write = (file, html) => {
  keep.add(file);
  const fp = path.join(OUT, file);
  if (fs.existsSync(fp) && fs.readFileSync(fp, 'utf8') === html) return;
  fs.writeFileSync(fp, html); written++;
};
for (const x of products) write(`${x.e.c}.html`, productPage(x));
products.sort((a, b) => a.e.n.localeCompare(b.e.n, 'he'));
const pages = Math.ceil(products.length / LIST_SIZE);
for (let n = 1; n <= pages; n++) write(`all-${n}.html`, listPage(n, pages, products.slice((n - 1) * LIST_SIZE, n * LIST_SIZE)));
let removed = 0;
for (const f of fs.readdirSync(OUT)) if (!keep.has(f)) { fs.rmSync(path.join(OUT, f)); removed++; }

const today = new Date().toISOString().slice(0, 10);
const urls = [`<url><loc>${SITE}</loc><lastmod>${today}</lastmod><changefreq>daily</changefreq><priority>1.0</priority></url>`]
  .concat(Array.from({ length: pages }, (_, i) => `<url><loc>${SITE}p/all-${i + 1}.html</loc><changefreq>weekly</changefreq><priority>0.5</priority></url>`))
  .concat(products.map(({ e }) => `<url><loc>${SITE}p/${e.c}.html</loc>${/^\d{4}-\d\d-\d\d$/.test(e.d || '') ? `<lastmod>${e.d}</lastmod>` : ''}<priority>0.7</priority></url>`));
fs.writeFileSync(path.join(repo, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`);
console.log('pages', JSON.stringify({ products: products.length, lists: pages, written, removed }));
