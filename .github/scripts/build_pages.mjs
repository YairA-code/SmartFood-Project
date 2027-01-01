// ============================================================
// Tavitly: דף HTML סטטי לכל מוצר עם רשימת רכיבים, כדי שמנועי חיפוש ימצאו אותו
// האפליקציה עצמה עובדת עם # בכתובת, ומנועי חיפוש לא רואים את התוכן שלה.
// כאן מריצים את אותו ניתוח של האתר (widgets.js, score.js) וכותבים לכל מוצר דף קל,
// בלי JavaScript, עם קישור לפתיחה באפליקציה.
//
// פלט:
//   p/<ברקוד>.html   דף לכל מוצר
//   p/all-<n>.html   רשימות של כל המוצרים (קישורים פנימיים לסריקה של מנועי חיפוש)
//   p/i/<רכיב>.html  דף לכל רכיב ותוסף (E621 וכו') שמופיע בלפחות 3 מוצרים, עם המוצרים שמכילים אותו
//   p/ingredients.html  מילון כל הרכיבים
//   p/c/<סוג>.html   דירוג לכל סוג מוצר (טחינה, דגני בוקר…) לפי ציון Tavitly, מ-categories.json
//   p/c/index.html   כל הדירוגים
//   sitemap.xml      עמוד הבית, הרשימות וכל דפי המוצרים
//
// הסקריפט רץ אחרי build_analysis.mjs (משתמש בחלופות שב-data/analysis).
// usage: node build_pages.mjs <repo-dir>
// ============================================================
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';

globalThis.window = globalThis;
globalThis.localStorage = { getItem() { return null; }, setItem() {}, removeItem() {} };
globalThis.document = { documentElement: { lang: 'he', dataset: {} }, addEventListener() {}, querySelector() { return null; }, querySelectorAll() { return []; } };

const repo = path.resolve(process.argv[2] || '.');
const VERSION = (fs.readFileSync(path.join(repo, 'sw.js'), 'utf8').match(/VERSION = 'v?(\d+)'/) || [])[1] || '';
const url = f => pathToFileURL(path.join(repo, f)).href + (VERSION ? `?v=${VERSION}` : '');
const W = await import(url('js/widgets.js'));
const S = await import(url('js/score.js'));
const V = await import(url('js/verdict.js'));
const O = await import(url('js/overall.js'));
const NU = await import(url('js/nutrition.js'));
const C = await import(url('js/components.js'));
const G = await import(url('js/glossary.js'));
const B = await import(url('js/business.js'));
const { escapeHtml: esc } = await import(url('js/utils.js'));
const { completeGeneric } = await import(url('js/generic.js'));
const { guessArt } = await import(url('js/guess.js'));
const { expandName, cleanBrand } = await import(url('js/names.js'));
const { INGREDIENTS } = await import(url('js/ingredients.js'));

const SITE = 'https://tavitly.co.il/';
const LIST_SIZE = 400;
const OUT = path.join(repo, 'p');

const SOURCE = {
  shufersal: ['שופרסל אונליין', c => `https://www.shufersal.co.il/online/he/x/p/P_${encodeURIComponent(c.u || c.c)}`],
  victory: ['ויקטורי אונליין', c => (c.u ? `https://www.victoryonline.co.il/product/${encodeURIComponent(c.u)}` : '')],
  label: ['צילום של האריזה עצמה', () => ''],
  freshmarket: ['פרש מרקט אונליין (נתוני היצרן)', c => (c.u ? `https://www.freshmarket.co.il/?catalogProduct=${encodeURIComponent(c.u)}` : '')],
  superdosh: ['סופר דוש אונליין (נתוני היצרן)', c => (c.u ? `https://www.superdosh.co.il/?catalogProduct=${encodeURIComponent(c.u)}` : '')],
  yuda: ['סופר יודה אונליין (נתוני היצרן)', c => (c.u ? `https://www.yuda.co.il/?catalogProduct=${encodeURIComponent(c.u)}` : '')],
  tivtaam: ['טיב טעם אונליין (נתוני היצרן)', c => (c.u ? `https://www.tivtaam.co.il/?catalogProduct=${encodeURIComponent(c.u)}` : '')],
  hazihinam: ['חצי חינם אונליין (נתוני היצרן)', c => (/^\d+\/\d+$/.test(c.u || '') ? `https://shop.hazi-hinam.co.il/catalog/products/${c.u}/p` : '')],
  ramilevy: ['רמי לוי אונליין (נתוני היצרן)', c => (c.n ? `https://www.rami-levy.co.il/he/online/search?q=${encodeURIComponent(c.n0 || c.n)}` : '')],
  off: ['Open Food Facts (רישיון ODbL)', c => `https://world.openfoodfacts.org/product/${encodeURIComponent(c.c)}`],
  users: ['משתמשי Tavitly, מצילום האריזה', () => ''],
};

// ——— טעינה ———
const catDir = path.join(repo, 'data/catalog');
const products = [];
const gone = []; // לא נמצאו במכירה (z): הדף נשאר למי שסורק או שמר קישור, אבל בלי קישורים אליו ומחוץ לגוגל
const withIng = new Set(); // כל הברקודים במאגר שיש להם רשימת רכיבים
for (const f of fs.readdirSync(catDir).filter(f => /^c-\d\d\.json$/.test(f)).sort()) {
  for (const raw of JSON.parse(fs.readFileSync(path.join(catDir, f), 'utf8'))) {
    // דף משלו רק למוצר עם רשימה אמיתית. טבלה כללית (generic.js) מצטרפת, כדי שהציון יהיה זהה לציון באפליקציה
    const e = raw.i ? completeGeneric(raw) : raw;
    if (e.i) withIng.add(String(e.c));
    if (!e.i || !e.n || !/^\d{7,14}$/.test(e.c)) continue;
    // שם מקוצר מקובץ המחירים ("שוק.פרה") מוצג מפוענח; המקור נשמר ב-n0 לחיפוש ברמי לוי
    const full = expandName(e.n);
    if (full !== e.n) { e.n0 = e.n; e.n = full; }
    if (e.b) e.b = cleanBrand(e.b); // קוד פנימי של הרשת (CA, KRS) אינו שם יצרן
    const r = W.analyzeLabel(e.i, e.n);
    if (!r) continue;
    (e.z ? gone : products).push({ e, r });
  }
}
const have = new Set(products.map(x => x.e.c));
// אותו שם ויצרן בכמה ברקודים (גדלים או אריזות שונות): הברקוד נכנס לכותרת, כדי שלכל דף תהיה כותרת משלו
const nameCount = new Map();
for (const { e } of products) { const k = `${e.n.trim()}|${(e.b || '').trim()}`; nameCount.set(k, (nameCount.get(k) || 0) + 1); }
// תיאור לגוגל: עד כ-160 תווים, נחתך בסוף מילה
const clip = (t, n = 160) => t.length <= n ? t : t.slice(0, t.lastIndexOf(' ', n - 1)).replace(/[,.:;\s]+$/, '') + '…';

// ——— רכיבים: לכל ערך במילון, המוצרים שמכילים אותו ———
const MIN_PRODUCTS = 3;
const termProducts = new Map();
for (const x of [...products, ...gone]) {
  x.terms = x.r.items.map(i => { try { return G.termsOf(i.name).filter(Boolean); } catch (e) { return []; } });
  if (x.e.z) continue;
  for (const t of new Set(x.terms.flat())) {
    if (!termProducts.has(t)) termProducts.set(t, []);
    termProducts.get(t).push(x);
  }
}
const slugOf = t => (t.e && t.e.length ? t.e[0].toLowerCase().replace(/[^a-z0-9]/g, '') : 'x-' + createHash('sha1').update(t.id).digest('hex').slice(0, 10));
const termPages = [...termProducts].filter(([t, list]) => t.reason && list.length >= MIN_PRODUCTS)
  .map(([t, list]) => ({ t, list, slug: slugOf(t) }));
// שני ערכים עם אותו מספר E ראשי (נדיר): הראשון נשאר עם המספר, השני מקבל כתובת לפי השם
const slugSeen = new Set();
for (const tp of termPages) { if (slugSeen.has(tp.slug)) tp.slug = 'x-' + createHash('sha1').update(tp.t.id).digest('hex').slice(0, 10); slugSeen.add(tp.slug); }
const termSlug = new Map(termPages.map(tp => [tp.t, tp.slug]));
// ——— סוגי מוצרים: דירוג לפי ציון Tavitly (הגדרות ב-categories.json, לפי שם המוצר) ———
const CAT_MIN = 8;
const catDefs = JSON.parse(fs.readFileSync(path.join(repo, '.github/scripts/categories.json'), 'utf8'));
const catPages = [];
const catOf = new Map(); // ברקוד → דפי הסוג שלו
for (const d of catDefs) {
  const inc = new RegExp(d.include), exc = d.exclude ? new RegExp(d.exclude) : null;
  const needs = d.needs ? new RegExp(d.needs) : null; // מה חייב להופיע ברכיבים: מפריד סלט חומוס מגרגירים יבשים שנקראים גם הם "חומוס"
  const seenName = new Set();
  const list = [];
  const ranks = new Map();
  for (const x of products) {
    if (!inc.test(x.e.n) || (exc && exc.test(x.e.n)) || (needs && !needs.test(x.e.i || ''))) continue;
    // אותו מוצר בכמה ברקודים (אותו שם ויצרן): פעם אחת בדירוג
    const key = x.e.n.replace(/\s+/g, ' ').trim() + '|' + (x.e.b || '');
    if (seenName.has(key)) continue;
    seenName.add(key);
    list.push(x);
  }
  if (list.length < CAT_MIN) continue;
  for (const x of list) {
    x.sc = x.sc || S.tavScore({ items: x.r.items, nova: x.r.nova, processing: x.r.score, nutrition: x.e.v, alcohol: x.r.alcohol });
    if (!catOf.has(x.e.c)) catOf.set(x.e.c, []);
    catOf.get(x.e.c).push(d);
  }
  // הסדר לפי העיבוד בלבד (NOVA, ציון העיבוד, מספר הרכיבים): לא תלוי בשאלה אם יש לנו טבלה תזונתית,
  // כדי שמוצר לא יקבל מקום טוב יותר רק כי חסר לנו מידע עליו. מוצרים שווים חולקים את אותו מקום.
  const key = x => [x.r.nova.group, x.r.score, x.r.items.length];
  const cmp = (a, b) => { const ka = key(a), kb = key(b); return ka[0] - kb[0] || ka[1] - kb[1] || ka[2] - kb[2]; };
  list.sort((a, b) => cmp(a, b) || a.e.n.localeCompare(b.e.n, 'he'));
  list.forEach((x, i) => { x.rank = i && !cmp(list[i - 1], x) ? list[i - 1].rank : i + 1; ranks.set(x, x.rank); });
  catPages.push({ d, list, ranks });
}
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
function shell({ title, desc, canonical, body, jsonld = '', image = '', script = false, noindex = false }) {
  return `<!DOCTYPE html>
<html lang="he" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'self'; img-src 'self' https://images.openfoodfacts.org; script-src 'self' https://static.cloudflareinsights.com; connect-src 'self' https://cloudflareinsights.com; base-uri 'none'; form-action 'none'">
<meta name="referrer" content="no-referrer">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${canonical}">${noindex ? '\n<meta name="robots" content="noindex">' : ''}
<meta property="og:type" content="website">
<meta property="og:site_name" content="Tavitly">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${canonical}">
<meta property="og:image" content="${image || `${SITE}img/og.png`}">
<meta property="og:locale" content="he_IL">
<link rel="icon" href="/img/art/herb.webp">
${css}
${jsonld}
<script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='{"token": "742776660bc248bfa17a1e71d0095def"}'></script>
${script ? '<script defer src="/p/p.js"></script>\n' : ''}</head>
<body>
<header class="top"><a class="logo" href="/">Tavit<span>ly</span></a><a class="btn" href="/#/scan">סריקת ברקוד</a></header>
<main>
${body}
</main>
<footer class="foot">
<p>Tavitly (תוויתלי): מה באמת יש בתווית. ניתוח אוטומטי של רשימת הרכיבים לפי מדד NOVA, המלצות ארגון הבריאות העולמי וסף הסימון האדום של משרד הבריאות. מידע כללי, לא ייעוץ תזונתי או רפואי. התווית שעל האריזה היא הקובעת.</p>
<p><a href="/">דף הבית</a> · <a href="/p/all-1.html">כל המוצרים</a> · <a href="/p/ingredients.html">מילון רכיבים</a> · <a href="/p/c/index.html">מה הכי פחות מעובד</a> · <a href="/p/method.html">איך אנחנו בודקים</a> · <a href="/#/nova">מה זה NOVA</a> · <a href="/#/legal">תנאים ופרטיות</a></p>
</footer>
</body>
</html>
`;
}

const plural = (n, one, many) => (n === 1 ? one : `${n} ${many}`);

const termLinks = ts => {
  const linked = (ts || []).filter(t => termSlug.has(t));
  return linked.length ? ` <span class="muted">· על הרכיב: ${linked.map(t => `<a href="/p/i/${termSlug.get(t)}.html">${esc(t.name)}${t.e.length ? ` (<bdi>${esc(t.e[0])}</bdi>)` : ''}</a>`).join(', ')}</span>` : '';
};

function productPage(x) {
  const { e, r } = x;
  const code = e.c;
  const name = e.n.trim();
  const brand = (e.b || '').trim();
  const flags = V.redFlags(r.items, r.nova);
  const sc = S.tavScore({ items: r.items, nova: r.nova, processing: r.score, nutrition: e.v, alcohol: r.alcohol });
  const noScore = sc.value == null; // משקה אלכוהולי
  const overall = O.overallVerdict({ items: r.items, nova: r.nova, score: r.score, flags, nutrition: e.v, name });
  const band = noScore ? '' : S.bandName(sc.band);
  const counts = { safe: 0, caution: 0, danger: 0 };
  r.items.forEach(i => { if (i.how !== 'unknown') counts[i.risk]++; });
  const src = SOURCE[e.s] || null;
  const srcUrl = src ? src[1](e) : '';
  const altList = alts(code);
  // דף הסוג הראשון של המוצר (טחינה, דגני בוקר...): לנתיב הניווט, ולשכנים בדירוג
  const cat0 = (catOf.get(code) || [])[0];
  const canonical = `${SITE}p/${code}.html`;
  // תמונת החזית מ-Open Food Facts (CC BY-SA), אם יש. הנתיב נבדק כדי שלא ייכנס לדף משהו אחר
  const img = /^[0-9][0-9/]*\/[a-z0-9_-]+\.[0-9]+$/.test(e.im || '') ? `https://images.openfoodfacts.org/images/products/${e.im}` : '';

  const dupName = nameCount.get(`${name}|${brand}`) > 1;
  const title = `${name}${brand ? ` (${brand})` : ''}${dupName ? ` · ${code}` : ''}: ${noScore ? 'מה רשום ברכיבים' : 'רכיבים וציון'} | Tavitly`;
  const desc = clip(`${name}${brand ? ` של ${brand}` : ''}: ${noScore ? 'משקה אלכוהולי' : `ציון Tavitly ${sc.value} מתוך 100 (${band})`}, NOVA ${r.nova.group} (${r.nova.name}). `
    + `${noScore ? 'הרכיבים שרשומים אצל המקור, עם הסבר' : `רשימת הרכיבים המלאה עם הסבר לכל אחד מ-${r.items.length} הרכיבים`}${e.v ? ' וערכים תזונתיים' : ''}${flags.length ? `. ${flags.join(', ')}` : ''}.`);

  // תמונת המוצר לגוגל ולשיתוף: תמונת היצרן שלנו, אחרת Open Food Facts
  const pageImage = e.ph && /^\d{6,14}$/.test(code) ? `${SITE}img/p/${code}.webp` : img ? `${img}.400.jpg` : '';
  // לא Product: גוגל דורש ל-Product מחיר (offers), ביקורת או דירוג, ואין לנו אף אחד מהם.
  // Product בלי אלה מסומן "לא תקין" ב-Search Console, ולכן הדף מתואר כ-WebPage.
  const jsonld = `<script type="application/ld+json">${JSON.stringify({
    '@context': 'https://schema.org', '@type': 'WebPage', name: title, url: canonical, inLanguage: 'he', description: desc,
    ...(pageImage ? { primaryImageOfPage: { '@type': 'ImageObject', url: pageImage } } : {}),
    isPartOf: { '@type': 'WebSite', name: 'Tavitly', url: SITE },
  }).replace(/</g, '\\u003c')}</script>
<script type="application/ld+json">${JSON.stringify({
    '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Tavitly', item: SITE },
      cat0 ? { '@type': 'ListItem', position: 2, name: cat0.name, item: `${SITE}p/c/${cat0.slug}.html` } : { '@type': 'ListItem', position: 2, name: 'כל המוצרים', item: `${SITE}p/all-1.html` },
      { '@type': 'ListItem', position: 3, name, item: canonical },
    ],
  }).replace(/</g, '\\u003c')}</script>`;

  const body = `
<nav class="crumbs" aria-label="מיקום באתר"><a href="/">Tavitly</a> › ${cat0 ? `<a href="/p/c/${cat0.slug}.html">${esc(cat0.name)}</a>` : '<a href="/p/all-1.html">כל המוצרים</a>'} › <span>${esc(name)}</span></nav>
<section class="hero">
  ${e.ph && /^\d{6,14}$/.test(code) ? `<figure class="pimg pimg-white"><img src="/img/p/${esc(code)}.webp" alt="${esc(name)}" width="120" height="120" loading="lazy" onerror="this.parentNode.remove()"><figcaption>${e.po ? 'צילום האריזה' : 'תמונת היצרן'}</figcaption></figure>` : img ? `<figure class="pimg"><img src="${esc(img)}.200.jpg" srcset="${esc(img)}.400.jpg 2x" alt="${esc(name)}" width="120" height="120" loading="lazy" referrerpolicy="no-referrer"><figcaption>תמונה: <a href="https://world.openfoodfacts.org/product/${esc(code)}" rel="noopener">Open Food Facts</a> (CC BY-SA)</figcaption></figure>` : `<figure class="pimg pimg-art"><img src="/img/art/${guessArt(name).art[0]}.webp" alt="" width="120" height="120"><figcaption>איור להמחשה</figcaption></figure>`}
  <div class="hero-text">
    <h1>${esc(name)}</h1>
    <p class="muted">${brand ? `${esc(brand)} · ` : ''}ברקוד <bdi>${esc(code)}</bdi></p>${e.z ? `
    <p class="muted">לא מצאנו את המוצר במכירה ברשתות שבדקנו ב-<bdi>${esc(e.z.split('-').reverse().join('.'))}</bdi>. ייתכן שהוא הופסק.</p>` : ''}
    <p class="nova nova-${r.nova.group}">NOVA ${r.nova.group} · ${esc(r.nova.name)}</p>
  </div>
  ${noScore ? '<div class="score no-score"><strong>בלי ציון</strong><span>משקה אלכוהולי</span></div>' : `<div class="score ${S.BAND[sc.band].cls}" aria-label="ציון Tavitly ${sc.value} מתוך 100, ${esc(band)}">
    <span class="score-num">${sc.value}</span><span class="score-max" dir="ltr">/100</span>
    <span class="score-band">ציון Tavitly · <strong>${esc(band)}</strong></span>
  </div>`}
</section>

<section class="card">
  <h2>בשורה התחתונה</h2>
  ${O.overallHTML(overall)}
  ${flags.length ? `<ul class="flags">${flags.map(f => `<li><span class="flag-mark" aria-hidden="true"></span>${esc(f)}</li>`).join('')}</ul>` : ''}
  ${noScore ? `<details class="explain"><summary>למה אין ציון?</summary><p>${esc(S.NO_SCORE())}</p><p class="muted">${esc(S.ALCO_LIST())}</p>${sc.hasNutrition ? '' : `<p class="muted">${esc(S.noTableText(sc))}</p>`}</details>` : `<details class="explain"><summary>איך מחושב הציון?</summary>
    <p>כל מוצר מתחיל ב-100 נקודות. מורידים נקודות לפי דרגת העיבוד, לפי חומרים שמסומנים אצלנו כבעייתיים, ולפי ערכים שעוברים את סף הסימון האדום של משרד הבריאות. הציון זהה לכל אחד, והוא מבוסס רק על מה שכתוב על האריזה.</p>
    <ul>${sc.parts.length ? sc.parts.map(p => `<li><b>${p.delta}</b> ${esc(p.text)}</li>`).join('') : '<li>לא נמצא שום דבר שמוריד מהציון.</li>'}</ul>
    ${sc.hasNutrition ? '' : `<p class="muted">${esc(S.noTableText(sc))}</p>`}
  </details>`}
  <div class="card-sub price" data-price-code="${esc(code)}" hidden></div>
  <p class="actions"><button class="btn btn-ghost" type="button" data-save="b:${esc(code)}" data-name="${esc(name)}" aria-pressed="false" hidden>☆ שמירה ומעקב מחיר</button> <a class="btn" href="/#/barcode/${esc(code)}">לפתוח באפליקציה</a> <a id="watch-link" href="/#/watch" hidden>⭐ למעקב שלי</a></p>
</section>

<section class="card">
  <h2>רשימת הרכיבים</h2>
  <p class="ing-text">${esc(e.i)}</p>
  ${NU.partialListHTML(e.n, r.items)}${NU.nutGapHTML ? NU.nutGapHTML(e.n, e.i) : ''}${NU.veganGapHTML(e.n, e.i)}${NU.dietSugarHTML(e.n, e.v, e.i)}
  <h2>ניתוח הרכיבים</h2>
  <p class="muted">${plural(r.items.length, 'רכיב אחד', 'רכיבים')}, לפי הסדר שבתווית: ${counts.safe} בטוחים, ${counts.caution} במידה, ${counts.danger} בעייתיים.</p>
  <ol class="ings">
    ${r.items.map((i, n) => `<li class="${i.how === 'unknown' ? 'unknown' : C.RISK[i.risk].cls}"><span class="tag">${i.how === 'unknown' ? '?' : esc(C.RISK[i.risk].label)}</span> <strong>${esc(i.name)}</strong>${termLinks(x.terms[n])}${i.type ? ` <span class="muted">· ${esc(i.type)}</span>` : ''}${i.reason ? `<br><span class="reason">${esc(i.reason)}</span>` : ''}</li>`).join('\n    ')}
  </ol>
</section>

${e.v ? `<section class="card">${NU.nutritionHTML(e.v, e.i)}</section>` : ''}

${catLinks(code)}
${neighbors(code, cat0, altList) || brandMore(x, altList) || listNear(x, altList)}
<p class="muted"><a href="/p/all-${Math.floor((posOf.get(code) || 0) / LIST_SIZE) + 1}.html">עוד מוצרים במאגר</a></p>
${altList.length ? `<section class="card">
  <h2>חלופות מעובדות פחות מאותו סוג</h2>
  <ul class="alts">${altList.map(([c, n, b, g]) => `<li><a href="/p/${esc(c)}.html">${esc(n)}</a>${b ? ` <span class="muted">· ${esc(b)}</span>` : ''} <span class="nova nova-${g}">NOVA ${g}</span></li>`).join('')}</ul>
</section>` : ''}

<p class="source">מקור רשימת הרכיבים: ${src ? (srcUrl ? `<a href="${esc(srcUrl)}" rel="nofollow noopener noreferrer">${esc(src[0])}</a>` : esc(src[0])) : 'לא ידוע'}${e.d ? ` (${esc(e.d)})` : ''}. הרשימה מנותחת לפי מילון הרכיבים שלנו ושיטת NOVA, ונבדקת מחדש באיסוף היומי. יצרנים מעדכנים מתכונים, ולכן התווית שעל האריזה היא הקובעת. מצאתם טעות? <a href="/#/barcode/${esc(code)}">דווחו לנו מדף המוצר</a>.</p>`;

  return shell({ title, desc, canonical, body, jsonld, image: pageImage, script: true, noindex: Boolean(e.z) });
}

// מוצרים סמוכים בדירוג של אותו סוג: עוד קישורים פנימיים בין מוצרים קרובים, שעוזרים לגוגל להבין את המבנה
function neighbors(code, d, altList) {
  const cp = d && catPages.find(o => o.d === d);
  if (!cp) return '';
  const skip = new Set([code, ...altList.map(a => a[0])]);
  const i = cp.list.findIndex(x => x.e.c === code);
  const near = cp.list.slice(Math.max(0, i - 3), i + 4).filter(x => !skip.has(x.e.c)).slice(0, 6);
  return near.length ? `<h2>עוד ${esc(d.name)} בדירוג</h2>
  <ul class="alts">${near.map(x => `<li><a href="/p/${esc(x.e.c)}.html">${esc(x.e.n)}</a>${x.e.b ? ` <span class="muted">· ${esc(x.e.b)}</span>` : ''} <span class="nova nova-${x.r.nova.group}">NOVA ${x.r.nova.group}</span></li>`).join('')}</ul>` : '';
}

// מוצר בלי סוג מוכר: עוד מוצרים של אותו יצרן. כך לכל דף מוצר יש קישורים פנימיים, וגוגל מגיע לכל הדפים
const posOf = new Map(products.map((x, i) => [x.e.c, i]));
const byBrand = new Map();
for (const x of products) {
  const b = (x.e.b || '').trim();
  if (b) { if (!byBrand.has(b)) byBrand.set(b, []); byBrand.get(b).push(x); }
}
function brandMore(x, altList) {
  const b = (x.e.b || '').trim();
  const list = byBrand.get(b) || [];
  if (list.length < 2) return '';
  const skip = new Set([x.e.c, ...altList.map(a => a[0])]);
  const i = list.indexOf(x);
  const near = [...list.slice(i + 1), ...list.slice(0, i)].filter(y => !skip.has(y.e.c)).slice(0, 6);
  return near.length ? `<h2>עוד מוצרים של ${esc(b)}</h2>
  <ul class="alts">${near.map(y => `<li><a href="/p/${esc(y.e.c)}.html">${esc(y.e.n)}</a></li>`).join('')}</ul>` : '';
}

// בלי סוג ובלי יצרן: מוצרים סמוכים ברשימת המאגר
function listNear(x, altList) {
  const i = posOf.get(x.e.c) || 0;
  const skip = new Set([x.e.c, ...altList.map(a => a[0])]);
  const near = products.slice(Math.max(0, i - 3), i + 4).filter(y => !skip.has(y.e.c)).slice(0, 6);
  return near.length ? `<h2>עוד מוצרים במאגר</h2>
  <ul class="alts">${near.map(y => `<li><a href="/p/${esc(y.e.c)}.html">${esc(y.e.n)}</a>${y.e.b ? ` <span class="muted">· ${esc(y.e.b)}</span>` : ''}</li>`).join('')}</ul>` : '';
}

function catLinks(code) {
  const ds = catOf.get(code) || [];
  return ds.length ? `<p class="muted">איך הוא בהשוואה לאחרים מאותו סוג: ${ds.map(d => `<a href="/p/c/${d.slug}.html">דירוג ${esc(d.the)}</a>`).join(' · ')}</p>` : '';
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

const RISK_TEXT = { safe: 'בטוח', caution: 'במידה', danger: 'בעייתי' };
const ROLE_TEXT = {
  whole: 'מזון בסיסי, כמעט בלי עיבוד (NOVA 1)',
  culinary: 'רכיב בישול כמו שמן, סוכר או מלח (NOVA 2)',
  processed: 'רכיב שהוא בעצמו מזון מעובד (NOVA 3)',
  additive: 'תוסף לשימור, לתפיחה או להעשרה, שלא מעיד לבדו על עיבוד תעשייתי',
  marker: 'רכיב שמאפיין מזון אולטרה-מעובד (NOVA 4)',
};
const SHOW_PRODUCTS = 120;
// תשובה עם מקור רשמי ל"האם זה בריא", לרכיבים שמחפשים בגוגל. חסר קובץ או רכיב: הדף נשאר כמו שהיה
let E_FACTS = {};
try { E_FACTS = JSON.parse(fs.readFileSync(new URL('./e-facts.json', import.meta.url), 'utf8')); } catch { /* אין קובץ */ }

function termPage({ t, list }) {
  const canonical = `${SITE}p/i/${termSlug.get(t)}.html`;
  const eTxt = t.e.length ? ` (${t.e.join(', ')})` : '';
  const forms = t.keys.filter(k => k !== t.name).slice(0, 15);
  const sorted = list.slice().sort((a, b) => a.r.nova.group - b.r.nova.group || a.e.n.localeCompare(b.e.n, 'he'));
  const byNova = [1, 2, 3, 4].map(g => list.filter(x => x.r.nova.group === g).length);
  const title = `${t.name}${eTxt}: מה זה, האם זה בריא ובאילו מוצרים יש | Tavitly`;
  const fact = E_FACTS[termSlug.get(t)];
  const desc = clip(fact ? `${t.name}${eTxt}: האם זה בריא? ${fact.a}` : `${t.name}${eTxt}: ${t.reason} נמצא ב-${list.length.toLocaleString('he-IL')} מוצרים מהסופר בישראל.`);
  const faq = {
    '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: [
      { '@type': 'Question', name: `מה זה ${t.name}${eTxt}?`, acceptedAnswer: { '@type': 'Answer', text: `${t.type}. ${t.reason}` } },
      ...(fact ? [{ '@type': 'Question', name: `${t.name}${eTxt}: האם זה בריא?`, acceptedAnswer: { '@type': 'Answer', text: [fact.a, ...fact.f].join(' ') } }] : []),
      { '@type': 'Question', name: `באילו מוצרים יש ${t.name}?`, acceptedAnswer: { '@type': 'Answer', text: `במאגר של Tavitly הוא מופיע ב-${list.length} מוצרים, למשל ${sorted.slice(0, 5).map(x => x.e.n).join(', ')}.` } },
    ],
  };
  const jsonld = `<script type="application/ld+json">${JSON.stringify(faq).replace(/</g, '\\u003c')}</script>`;
  const body = `
<nav class="crumbs" aria-label="מיקום באתר"><a href="/">Tavitly</a> › <a href="/p/ingredients.html">מילון רכיבים</a> › <span>${esc(t.name)}</span></nav>
<section class="card">
  <h1>${esc(t.name)}${t.e.length ? ` <bdi class="muted">${esc(t.e.join(', '))}</bdi>` : ''}</h1>
  <p><span class="tag-big risk-${t.risk}">${RISK_TEXT[t.risk]}</span> <span class="muted">${esc(t.type)} · ${esc(ROLE_TEXT[t.nova] || '')}</span></p>
  <p class="lead">${esc(t.reason)}</p>
  ${forms.length ? `<details class="muted"><summary>איך זה כתוב על התוויות</summary><p>${forms.map(esc).join(' · ')}</p></details>` : ''}
  <p class="muted">רמת הסיכון מתייחסת לרכיב בכמויות הרגילות במזון, לפי עמדת רשויות המזון והמחקר הקיים. זה מידע כללי ולא ייעוץ רפואי.</p>
</section>${fact ? `
<section class="card">
  <h2>${esc(t.name)}: האם זה בריא?</h2>
  <p>${esc(fact.a)}</p>
  <ul>${fact.f.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
  <p class="source">מקור: ${fact.s.map(([n, u]) => `<a href="${esc(u)}" rel="noopener noreferrer">${esc(n)}</a>`).join(' · ')}</p>
</section>` : ''}
<section class="card">
  <h2>נמצא ב-${list.length.toLocaleString('he-IL')} מוצרים</h2>
  <p class="muted">לפי דרגת עיבוד: ${byNova.map((n, g) => n ? `NOVA ${g + 1}: ${n}` : '').filter(Boolean).join(' · ')}. המעובדים פחות מופיעים ראשונים.</p>
  <ul class="list">${sorted.slice(0, SHOW_PRODUCTS).map(x => `<li><a href="/p/${esc(x.e.c)}.html">${esc(x.e.n)}</a>${x.e.b ? ` <span class="muted">· ${esc(x.e.b)}</span>` : ''} <span class="nova nova-${x.r.nova.group}">NOVA ${x.r.nova.group}</span></li>`).join('')}</ul>
  ${list.length > SHOW_PRODUCTS ? `<p class="muted">ועוד ${(list.length - SHOW_PRODUCTS).toLocaleString('he-IL')} מוצרים. אפשר לחפש אותם <a href="/#/products">באתר</a>.</p>` : ''}
</section>`;
  return shell({ title, desc, canonical, body, jsonld });
}

function termIndex() {
  const groups = [['danger', 'בעייתיים'], ['caution', 'במידה'], ['safe', 'בטוחים']];
  const sorted = termPages.slice().sort((a, b) => b.list.length - a.list.length);
  const body = `
<nav class="crumbs" aria-label="מיקום באתר"><a href="/">Tavitly</a> › <span>מילון רכיבים</span></nav>
<h1>מילון רכיבים ותוספי מזון</h1>
<p class="muted">${termPages.length} רכיבים ותוספים (כולל מספרי E) שמופיעים במוצרים מהסופר בישראל. לכל אחד הסבר פשוט, רמת סיכון ורשימת המוצרים שמכילים אותו.</p>
${groups.map(([risk, label]) => {
    const g = sorted.filter(tp => tp.t.risk === risk);
    return g.length ? `<section class="card"><h2>${label} (${g.length})</h2><ul class="list cols">${g.map(tp => `<li><a href="/p/i/${tp.slug}.html">${esc(tp.t.name)}</a>${tp.t.e.length ? ` <bdi class="muted" dir="ltr">${esc(tp.t.e[0])}</bdi>` : ''} <span class="muted">(${tp.list.length.toLocaleString('he-IL')} מוצרים)</span></li>`).join('')}</ul></section>` : '';
  }).join('')}`;
  return shell({ title: 'מילון רכיבים ותוספי מזון (מספרי E) | Tavitly', desc: `${termPages.length} רכיבים ותוספי מזון עם הסבר פשוט, רמת סיכון ורשימת המוצרים מהסופר שמכילים אותם.`, canonical: `${SITE}p/ingredients.html`, body });
}

const METHOD = 'הסדר נקבע לפי רשימת הרכיבים שעל האריזה בלבד: קודם דרגת העיבוד לפי שיטת NOVA, אחר כך כמה רכיבים של עיבוד תעשייתי יש במוצר, ואחר כך מספר הרכיבים. מוצרים שווים בכל אלה חולקים את אותו מקום. ציון Tavitly מוצג לידם לעיון: הוא כולל גם רכיבים שמסומנים אצלנו כבעייתיים וערכים תזונתיים כשיש לנו אותם, ולכן הוא לא קובע את הסדר. הדירוג לא מתייחס לטעם, למחיר או לאיכות הייצור, והוא מידע כללי ולא ייעוץ תזונתי. יצרנים מעדכנים מתכונים, ולכן התווית שעל האריזה היא הקובעת.';

function catPage({ d, list, ranks }) {
  const canonical = `${SITE}p/c/${d.slug}.html`;
  const n = list.length;
  const firsts = list.filter(x => ranks.get(x) === 1);
  const top = firsts.length >= 3 ? firsts : list.slice(0, 3);
  const shownTop = top.slice(0, 5);
  const byNova = [1, 2, 3, 4].map(g => list.filter(x => x.r.nova.group === g).length);
  const ultra = Math.round(byNova[3] / n * 100);
  const title = `${d.name}: מה הכי פחות מעובד? השוואה של ${n} מוצרים | Tavitly`;
  const desc = clip(`${n} מוצרים של ${d.name} מהסופר בישראל, מסודרים לפי דרגת העיבוד (NOVA) ורשימת הרכיבים. בראש הדירוג: ${shownTop.map(x => x.e.n).join(', ')}.`);
  const jsonld = `<script type="application/ld+json">${JSON.stringify({
    '@context': 'https://schema.org', '@type': 'ItemList', name: `${d.the} לפי דרגת העיבוד`, numberOfItems: n,
    itemListElement: list.slice(0, 20).map((x, i) => ({ '@type': 'ListItem', position: i + 1, name: x.e.n, url: `${SITE}p/${x.e.c}.html` })),
  }).replace(/</g, '\\u003c')}</script>
<script type="application/ld+json">${JSON.stringify({
    '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: [
      { '@type': 'Question', name: `איזה מוצר של ${d.name} הכי פחות מעובד?`, acceptedAnswer: { '@type': 'Answer', text: `מבין ${n} המוצרים שבדקנו, לפי רשימת הרכיבים שעל האריזה, הפחות מעובדים הם ${shownTop.map(x => `${x.e.n} (NOVA ${x.r.nova.group}, ${plural(x.r.items.length, 'רכיב אחד', 'רכיבים')})`).join(', ')}${firsts.length > shownTop.length ? `, ועוד ${firsts.length - shownTop.length} מוצרים באותה דרגה` : ''}.` } },
      { '@type': 'Question', name: `כמה מהמוצרים של ${d.name} הם אולטרה-מעובדים?`, acceptedAnswer: { '@type': 'Answer', text: `${byNova[3]} מתוך ${n} (${ultra}%) מסווגים NOVA 4, כלומר אולטרה-מעובדים, לפי רשימת הרכיבים שלהם.` } },
    ],
  }).replace(/</g, '\\u003c')}</script>`;
  const row = x => `<tr><td class="rank">${ranks.get(x)}</td><td><a href="/p/${esc(x.e.c)}.html">${esc(x.e.n)}</a>${x.e.b ? `<br><span class="muted">${esc(x.e.b)}</span>` : ''}</td><td><span class="nova nova-${x.r.nova.group}">NOVA ${x.r.nova.group}</span></td><td class="muted">${x.r.items.length}</td><td>${x.sc.value == null ? '<span class="muted">בלי ציון</span>' : `<span class="mini-score ${S.BAND[x.sc.band].cls}">${x.sc.value}</span>`}</td></tr>`;
  const body = `
<nav class="crumbs" aria-label="מיקום באתר"><a href="/">Tavitly</a> › <a href="/p/c/index.html">דירוגים לפי סוג מוצר</a> › <span>${esc(d.name)}</span></nav>
<section class="card">
  <h1>${esc(d.name)}: מה הכי פחות מעובד?</h1>
  <p class="lead">בדקנו ${n} מוצרים של ${esc(d.name)} מהסופר בישראל, וסידרנו אותם מהפחות מעובד למעובד ביותר, לפי רשימת הרכיבים שלהם. ${byNova[3] ? `${byNova[3]} מהם (${ultra}%) אולטרה-מעובדים (NOVA 4).` : 'אף אחד מהם לא אולטרה-מעובד (NOVA 4).'}</p>
  <p class="muted">לפי דרגת עיבוד: ${byNova.map((c, g) => c ? `NOVA ${g + 1}: ${c}` : '').filter(Boolean).join(' · ')}</p>
  <h2>הכי פחות מעובדים</h2>
  ${firsts.length > 3 ? `<p class="muted">${firsts.length} מוצרים חולקים את המקום הראשון, ברמת עיבוד זהה. למשל:</p>` : ''}
  <ol class="list">${shownTop.map(x => `<li><a href="/p/${esc(x.e.c)}.html">${esc(x.e.n)}</a>${x.e.b ? ` <span class="muted">· ${esc(x.e.b)}</span>` : ''}: ${x.sc.value == null ? '' : `ציון ${x.sc.value}, `}NOVA ${x.r.nova.group}, ${plural(x.r.items.length, 'רכיב אחד', 'רכיבים')}</li>`).join('')}</ol>
</section>
<section class="card">
  <h2>כל המוצרים, מהפחות מעובד</h2>
  <div class="table-wrap"><table class="rank-table">
    <thead><tr><th>מקום</th><th>מוצר</th><th>עיבוד</th><th>רכיבים</th><th>ציון Tavitly</th></tr></thead>
    <tbody>${list.map(row).join('')}</tbody>
  </table></div>
  <p class="muted">${METHOD}</p>
  <p><a class="btn" href="/#/cmp">להשוואה בין מוצרים באתר</a></p>
</section>
<p class="source">עוד דירוגים: ${catPages.filter(o => o.d !== d).slice(0, 12).map(o => `<a href="/p/c/${o.d.slug}.html">${esc(o.d.name)}</a>`).join(' · ')} · <a href="/p/c/index.html">כולם</a></p>`;
  return shell({ title, desc, canonical, body, jsonld });
}

function catIndex() {
  const body = `
<nav class="crumbs" aria-label="מיקום באתר"><a href="/">Tavitly</a> › <span>דירוגים לפי סוג מוצר</span></nav>
<h1>מה הכי פחות מעובד? דירוגים לפי סוג מוצר</h1>
<p class="muted">לכל סוג מוצר, כל המוצרים שבמאגר מסודרים לפי דרגת העיבוד שלהם, מהפשוט למעובד, לפי רשימת הרכיבים שעל האריזה.</p>
<section class="card"><ul class="list cols">${catPages.map(({ d, list }) => `<li><a href="/p/c/${d.slug}.html">${esc(d.name)}</a> <span class="muted">(${list.length} מוצרים)</span></li>`).join('')}</ul>
<p class="muted">${METHOD}</p></section>`;
  return shell({ title: 'מה הכי פחות מעובד? דירוגים לפי סוג מוצר | Tavitly', desc: `${catPages.length} השוואות של מוצרים מהסופר בישראל לפי דרגת העיבוד: טחינה, דגני בוקר, יוגורט, לחם ועוד.`, canonical: `${SITE}p/c/index.html`, body });
}

// ——— דף השיטה: איך בודקים, מאיפה המידע ומה המגבלות (לאנשי מקצוע, לעיתונאים ולכל מי שרוצה לדעת) ———
function methodPage() {
  let pmeta = null;
  try { pmeta = JSON.parse(fs.readFileSync(path.join(repo, 'data/prices/meta.json'), 'utf8')); } catch (e) { /* אין מחירים */ }
  const chains = new Set();
  try {
    for (const f of fs.readdirSync(path.join(repo, 'data/prices'))) if (/^p-\d+\.json$/.test(f))
      for (const rows of Object.values(JSON.parse(fs.readFileSync(path.join(repo, 'data/prices', f), 'utf8')))) for (const r of rows) chains.add(r[0]);
  } catch (e) { /* אין מחירים */ }
  const nf = n => n.toLocaleString('he-IL');
  const body = `
<nav class="crumbs" aria-label="מיקום באתר"><a href="/">Tavitly</a> › <span>איך אנחנו בודקים</span></nav>
<h1>איך Tavitly בודק מוצרים: השיטה, המקורות והמגבלות</h1>
<p class="muted">הכול כאן נגזר מרשימת הרכיבים ומהטבלה התזונתית שעל האריזה. אין התאמה אישית, אין מימון מיצרנים, וכל הורדה בציון מוצגת בדף המוצר.</p>
<section class="card"><h2>במספרים</h2><ul class="list">
<li>${nf(products.length)} מוצרים עם רשימת רכיבים ודף משלהם</li>
<li>${nf(Object.keys(INGREDIENTS).length)} רכיבים במילון, לכל אחד סוג, תפקיד בסיווג NOVA והסבר</li>
<li>${catPages.length} דירוגים לפי סוג מוצר</li>
${pmeta && chains.size ? `<li>מחירים ל-${nf(pmeta.products)} מוצרים מ-${chains.size} רשתות</li>` : ''}
</ul></section>
<section class="card"><h2>1. מאיפה הרכיבים</h2>
<p>רשימות הרכיבים נאספות מדפי המוצר הציבוריים של רשתות השיווק (שופרסל אונליין, ויקטורי, טיב טעם ורמי לוי), מהמאגר הפתוח Open Food Facts ומתוויות שמשתמשים צילמו ושיתפו, אחרי בדיקה. הברקודים מגיעים גם מקובצי המחירים שהרשתות מפרסמות לפי חוק. האיסוף רץ כל לילה: רשימה שהשתנתה מתעדכנת, ורשימה שנחתכה או שאינה רשימת רכיבים נפסלת ונאספת מחדש. בכל דף מוצר כתוב מאיפה הרשימה נלקחה ומתי.</p></section>
<section class="card"><h2>2. איך מנתחים רשימה</h2>
<p>הרשימה מפוצלת לרכיבים, וכל רכיב מזוהה מול מילון הרכיבים שלנו: לפי השם המלא, לפי מספר E, לפי מילות מפתח (כמו "חומרי טעם וריח") ולפי כתיב חלופי. לכל רכיב נקבע תפקיד: מזון שלם, רכיב בישול (כמו שמן, סוכר או מלח), מזון מעובד, תוסף טכנולוגי, או סמן של עיבוד תעשייתי. רכיב שלא נמצא במילון מסומן בדף המוצר כ"לא מזוהה", כדי שיהיה ברור מה לא נבדק מול המילון.</p></section>
<section class="card"><h2>3. דרגת העיבוד (NOVA)</h2>
<p>NOVA היא שיטת סיווג שפותחה באוניברסיטת סאו פאולו ומשמשת במחקרים ובהמלצות תזונה בעולם. היא מחלקת מזון לארבע דרגות לפי מידת העיבוד, ולא לפי ערכים תזונתיים:</p>
<ul class="list">
<li><b>NOVA 1:</b> מזון לא מעובד או מעובד מינימלית.</li>
<li><b>NOVA 2:</b> רכיבי בישול, כמו שמן, סוכר, מלח וחמאה.</li>
<li><b>NOVA 3:</b> מזון מעובד, כמו לחם בסיסי, גבינה או שימורים.</li>
<li><b>NOVA 4:</b> מוצר אולטרה-מעובד: יש בו לפחות רכיב אחד שמשמש בעיקר בתעשייה, כמו חומרי טעם וריח, ממתיקים, מתחלבים, צבעי מאכל, עמילן מעובד או חלבון מבודד.</li>
</ul>
<p>הדרגה נקבעת לפי הרכיב המעובד ביותר ברשימה. ויטמינים ומינרלים שהוספו להעשרה לא משנים אותה.</p></section>
<section class="card"><h2>4. ציון Tavitly (0 עד 100)</h2>
<ul class="list">
<li><b>נקודת הפתיחה</b> נקבעת לפי דרגת העיבוד: 100 למזון לא מעובד, 95 לרכיב בישול, בין 68 ל-80 למזון מעובד, ובין 35 ל-55 למוצר אולטרה-מעובד, לפי מספר סמני העיבוד.</li>
<li><b>רכיב שמסומן כבעייתי במילון</b> (לפי עמדת רשויות המזון): מינוס 8 לכל רכיב, עד מינוס 16. במוצר אולטרה-מעובד הוא כבר נספר בנקודת הפתיחה.</li>
<li><b>סימון אדום של משרד הבריאות</b> (סוכר, נתרן או שומן רווי מעל הסף): מינוס 12 לכל אחד, כשיש לנו את הטבלה התזונתית.</li>
<li><b>הרבה שומן</b> (לפי הסף של סימון הרמזור הבריטי, כי בישראל אין סימון אדום לשומן): מינוס 6.</li>
</ul>
<p>מ-80 ומעלה: מצוין. 60 עד 79: טוב. 40 עד 59: בינוני. מתחת ל-40: נמוך. בדף כל מוצר, "איך מחושב הציון" מפרט כל הורדה.</p></section>
<section class="card"><h2>5. דירוגים לפי סוג מוצר</h2>
<p>ב<a href="/p/c/index.html">דירוגים</a> המוצרים מסודרים רק לפי רשימת הרכיבים: קודם דרגת NOVA, אחר כך מספר סמני העיבוד, ואחר כך מספר הרכיבים. כך מוצר לא מקבל מקום טוב יותר רק כי חסרה לנו הטבלה התזונתית שלו. מוצרים שווים חולקים את אותו מקום.</p></section>
<section class="card"><h2>6. מחירים</h2>
<p>המחירים הם המחירים הרגילים מקובצי המחירים שהרשתות מפרסמות לפי חוק קידום התחרות בענף המזון, במדגם של סניפים. מחיר מוצג רק כששם המוצר בקובץ תואם לשם המוצר אצלנו, מחירים חריגים מסוננים, ומחיר שלא עודכן שבוע לא מוצג. המחירים לא כוללים מבצעים, הנחות מועדון או דמי משלוח, והמחיר הקובע הוא המחיר בקופה. אנחנו לא משווים מחירים בין מוצרים שונים.</p></section>
<section class="card"><h2>7. המגבלות</h2>
<ul class="list">
<li>התווית שעל האריזה היא הקובעת. יצרנים משנים מתכונים, ורשימה יכולה להתעדכן אצלנו רק אחרי האיסוף הבא.</li>
<li>NOVA מתארת עיבוד, לא בטיחות. כל המוצרים באתר נמכרים כחוק, וכל הרכיבים בהם מותרים לשימוש.</li>
<li>הסיווג נעשה לפי שם הרכיב, ולא לפי הכמות שלו במוצר.</li>
<li>זה מידע כללי, לא ייעוץ רפואי או תזונתי, ולא תחליף לדיאטנית.</li>
</ul></section>
<section class="card"><h2>תיקונים, שאלות ופניות</h2>
<p>מצאתם טעות? יצרן שמבקש לתקן מידע על מוצר שלו? דיאטנית, חוקר או עיתונאי עם שאלה על השיטה? כתבו ל-<a href="mailto:info@tavitly.co.il">info@tavitly.co.il</a>. אנחנו בודקים כל פנייה ומתקנים בהקדם. חנות, אפליקציה או יצרן? <a href="/p/business.html">השירותים שלנו לעסקים</a>.</p></section>`;
  return shell({ title: 'איך Tavitly בודק מוצרים: השיטה, המקורות והמגבלות | Tavitly', desc: 'מאיפה רשימות הרכיבים, איך נקבעת דרגת העיבוד (NOVA), איך מחושב ציון Tavitly, מאיפה המחירים, ומה המגבלות.', canonical: `${SITE}p/method.html`, body });
}

// דף לעסקים: אותו תוכן כמו #/business באפליקציה (js/business.js), כדי שעסקים ימצאו אותו בגוגל
function businessPage() {
  const c = B.businessContent();
  const body = `
<nav class="crumbs" aria-label="מיקום באתר"><a href="/">Tavitly</a> › <span>לעסקים</span></nav>
<h1>${esc(c.title)}</h1>
<p class="lead">${esc(c.lead)}</p>
${B.businessBody(c, 'card', '../')}`;
  return shell({ title: 'ניתוח רכיבים, רשימות לתזונאיות, בדיקת מתכון וסדנאות תוויות | Tavitly לעסקים', desc: 'הסברי רכיבים בעברית לדפי המוצר של חנויות ואפליקציות, בדיקת מתכון ליצרנים וסדנאות קריאת תוויות. דוגמה של 5 מוצרים בחינם.', canonical: `${SITE}p/business.html`, body });
}

// ——— כתיבה (רק קבצים שהשתנו, ומחיקת דפים של מוצרים שירדו) ———
fs.mkdirSync(path.join(OUT, 'i'), { recursive: true });
fs.mkdirSync(path.join(OUT, 'c'), { recursive: true });
let written = 0;
const keep = new Set(['p.css', 'p.js']);
const write = (file, html) => {
  keep.add(file);
  const fp = path.join(OUT, file);
  if (fs.existsSync(fp) && fs.readFileSync(fp, 'utf8') === html) return;
  fs.writeFileSync(fp, html); written++;
};
for (const x of [...products, ...gone]) write(`${x.e.c}.html`, productPage(x));
for (const tp of termPages) write(`i/${tp.slug}.html`, termPage(tp));
write('ingredients.html', termIndex());
for (const cp of catPages) write(`c/${cp.d.slug}.html`, catPage(cp));
// לדף הבית: כמה מהמוצרים בכל סוג הם אולטרה-מעובדים (אותם מספרים כמו בדפי הדירוג)
fs.writeFileSync(path.join(repo, 'data/analysis/shelves.json'), JSON.stringify(catPages.map(({ d, list }) => ({ s: d.slug, t: d.name, n: list.length, u: list.filter(x => x.r.nova.group === 4).length }))));
write('c/index.html', catIndex());
write('method.html', methodPage());
write('business.html', businessPage());
// דף פרטיות ומחיקת חשבון בכתובת קבועה: נדרש בחנויות האפליקציות. אותו נוסח כמו בדף התנאים באתר
function privacyPage() {
  const legal = C.renderLegal();
  const ul = legal.match(/<h2[^>]*>[^<]*פרטיות<\/h2>\s*(<ul[\s\S]*?<\/ul>)/);
  if (!ul) throw new Error('privacy section not found in renderLegal');
  const list = ul[1].replace(/<ul[^>]*>/, '<ul class="list">').replace(/href="#\//g, 'href="/#/');
  const body = `
<nav class="crumbs" aria-label="מיקום באתר"><a href="/">Tavitly</a> › <span>פרטיות ומחיקת חשבון</span></nav>
<h1>פרטיות ומחיקת חשבון</h1>
<section class="card" id="delete"><h2>איך מוחקים את החשבון</h2>
<ol class="list"><li>נכנסים ל<a href="/#/account">דף החשבון</a>.</li><li>לוחצים „מחיקת החשבון” ומאשרים.</li></ol>
<p>המייל, הטלפון והמוצרים השמורים נמחקים מהשרת, ואי אפשר לשחזר אותם. לא מצליחים להיכנס? כתבו ל-<a href="mailto:info@tavitly.co.il">info@tavitly.co.il</a> מהמייל שאיתו נרשמתם, ונמחק את החשבון תוך 30 יום לכל היותר.</p>
<p><strong>על מה זה חל:</strong> על החשבון באפליקציה „Tavitly: סורק מזון ומחירים” לאנדרואיד ובאתר tavitly.co.il. זה אותו חשבון, והמחיקה חלה על שניהם.</p>
<p><strong>מה נמחק:</strong> המייל, הטלפון, הסיסמה, המוצרים השמורים, הרשימה, ההיסטוריה, ההעדפות והבחירות לגבי מיילים.</p>
<p><strong>מה לא נמחק עם החשבון:</strong> ברקודים ורשימות רכיבים ששותפו, כי הם נשלחים בלי שום פרט מזהה ואי אפשר לקשר אותם לחשבון; מה ששמור במכשיר עצמו, ונמחק דרך הגדרות הדפדפן או האפליקציה; ויומנים טכניים אצל ספקי האחסון והמיילים, שנשמרים לפי המדיניות שלהם.</p></section>
<section class="card" lang="en" dir="ltr"><h2>Delete your Tavitly account</h2>
<p>Applies to the Android app “Tavitly: סורק מזון ומחירים” and to tavitly.co.il (one shared account).</p>
<ol class="list"><li>Open the <a href="/#/account">account page</a> and sign in.</li><li>Tap “Delete account” (מחיקת החשבון) and confirm. The account is deleted immediately and cannot be restored.</li></ol>
<p>Can’t sign in? Email <a href="mailto:info@tavitly.co.il">info@tavitly.co.il</a> from your registered address and we will delete the account within 30 days.</p>
<p><strong>Deleted:</strong> email, phone, password, saved products, shopping list, history and preferences. <strong>Not deleted:</strong> barcodes and ingredient lists shared without any identifying details, data stored on your own device, and technical logs kept by our hosting and email providers under their policies.</p></section>
<section class="card"><h2>מדיניות הפרטיות</h2>${list}</section>
<p><a href="/#/legal">תנאי השימוש והצהרת הנגישות</a></p>`;
  return shell({ title: 'פרטיות ומחיקת חשבון | Tavitly', desc: 'איזה מידע Tavitly שומר, איפה הוא נשמר, ואיך מוחקים את החשבון ואת כל המידע שבו.', canonical: `${SITE}p/privacy.html`, body });
}
write('privacy.html', privacyPage());
products.sort((a, b) => a.e.n.localeCompare(b.e.n, 'he'));
const pages = Math.ceil(products.length / LIST_SIZE);
for (let n = 1; n <= pages; n++) write(`all-${n}.html`, listPage(n, pages, products.slice((n - 1) * LIST_SIZE, n * LIST_SIZE)));
let removed = 0;
for (const f of fs.readdirSync(OUT)) if (f !== 'i' && f !== 'c' && !keep.has(f)) { fs.rmSync(path.join(OUT, f)); removed++; }
for (const f of fs.readdirSync(path.join(OUT, 'i'))) if (!keep.has(`i/${f}`)) { fs.rmSync(path.join(OUT, 'i', f)); removed++; }
for (const f of fs.readdirSync(path.join(OUT, 'c'))) if (!keep.has(`c/${f}`)) { fs.rmSync(path.join(OUT, 'c', f)); removed++; }

const today = new Date().toISOString().slice(0, 10);
const coreUrls = [`<url><loc>${SITE}</loc><lastmod>${today}</lastmod><changefreq>daily</changefreq><priority>1.0</priority></url>`]
  .concat(Array.from({ length: pages }, (_, i) => `<url><loc>${SITE}p/all-${i + 1}.html</loc><changefreq>weekly</changefreq><priority>0.5</priority></url>`))
  .concat([`<url><loc>${SITE}p/ingredients.html</loc><changefreq>weekly</changefreq><priority>0.8</priority></url>`])
  .concat([`<url><loc>${SITE}p/c/index.html</loc><changefreq>weekly</changefreq><priority>0.9</priority></url>`, `<url><loc>${SITE}p/method.html</loc><changefreq>monthly</changefreq><priority>0.6</priority></url>`, `<url><loc>${SITE}p/business.html</loc><changefreq>monthly</changefreq><priority>0.6</priority></url>`])
  .concat(catPages.map(cp => `<url><loc>${SITE}p/c/${cp.d.slug}.html</loc><changefreq>daily</changefreq><priority>0.9</priority></url>`))
  .concat(termPages.map(tp => `<url><loc>${SITE}p/i/${tp.slug}.html</loc><priority>0.8</priority></url>`));
const productUrls = products.map(({ e }) => `<url><loc>${SITE}p/${e.c}.html</loc>${/^\d{4}-\d\d-\d\d$/.test(e.d || '') ? `<lastmod>${e.d}</lastmod>` : ''}<priority>0.7</priority></url>`);
// מפת אתר מפוצלת: עמודי הליבה בנפרד, והמוצרים בקבצים של 5,000. ב-Search Console רואים כמה נכנסו מכל קובץ,
// וגוגל מעבד קבצים קטנים מהר יותר
const XML = '<?xml version="1.0" encoding="UTF-8"?>\n';
const urlset = list => `${XML}<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${list.join('\n')}\n</urlset>\n`;
for (const f of fs.readdirSync(repo)) if (/^sitemap-.*\.xml$/.test(f)) fs.unlinkSync(path.join(repo, f));
const maps = ['sitemap-pages.xml'];
fs.writeFileSync(path.join(repo, 'sitemap-pages.xml'), urlset(coreUrls));
for (let n = 0; n * 5000 < productUrls.length; n++) {
  const name = `sitemap-products-${n + 1}.xml`;
  maps.push(name);
  fs.writeFileSync(path.join(repo, name), urlset(productUrls.slice(n * 5000, (n + 1) * 5000)));
}
fs.writeFileSync(path.join(repo, 'sitemap.xml'), `${XML}<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${maps.map(m => `<sitemap><loc>${SITE}${m}</loc><lastmod>${today}</lastmod></sitemap>`).join('\n')}\n</sitemapindex>\n`);
// ——— המספר באתר: מוצרים נבחרים שאינם כבר במאגר, כדי שאף מוצר לא ייספר פעמיים ———
const { products: curated } = await import(url('js/products.js'));
const curatedExtra = curated.filter(p => !(p.barcodes || []).some(b => withIng.has(String(b)))).length;
const metaPath = path.join(catDir, 'meta.json');
if (fs.existsSync(metaPath)) {
  const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
  if (meta.curated_extra !== curatedExtra) { meta.curated_extra = curatedExtra; fs.writeFileSync(metaPath, JSON.stringify(meta)); }
}
console.log('pages', JSON.stringify({ products: products.length, ingredients: termPages.length, categories: catPages.length, lists: pages, written, removed, curatedExtra }));
