// ============================================================
// Tavitly — החזרות מוצרים (ריקול): מה שמשרד הבריאות פרסם, בלי פרשנות שלנו
// הנתונים: data/catalog/recalls.json (collect_recalls.py, פעם ביום). ההתאמה למוצר היא רק לפי ברקוד
// שכתוב בהודעה עצמה. ההודעה חלה לרוב על אצווה או תאריך מסוימים, ולכן תמיד מפנים אליה.
// ============================================================
import { tr } from './i18n.js?v=205';
import { escapeHtml as e } from './utils.js?v=205';

export const RECENT_DAYS = 180;
const OFFICIAL = 'https://www.gov.il/he/collectors/news?officeId=104cb0f4-d65a-4692-b590-94af928c19c0&TopicId=3f9fe17e-8c90-4328-a968-b6be5f3c14da&SubTopicId=f2b1d480-79c0-4023-a44a-0457bfaf2268';
const page = r => `https://www.gov.il/he/pages/${encodeURIComponent(r.id)}`;
const day = s => s.split('-').reverse().join('.');
let loading = null;
const load = () => (loading ||= fetch('data/catalog/recalls.json').then(r => (r.ok ? r.json() : Promise.reject())).catch(() => { loading = null; return null; }));

// "ריקול (החזרה יזומה) - חברת..." → בלי הפתיח שחוזר בכל הודעה
export const shortTitle = t => String(t).replace(/^(?:ריקול\s*\(החזרה יזומה\)|הודעה על החזרה יזומה(?:\s*\(Recall\))?|החזרה יזומה\s*\(Recall\)|הודעת RECALL|הודעה לציבור)\s*[-–:]*\s*/i, '').trim() || t;
export const matchRecalls = (items, code, today = new Date()) => {
  const c = String(code).replace(/^0+/, '');
  return c.length < 7 ? [] : items.filter(r => r.codes.includes(c) && today - new Date(r.date) < RECENT_DAYS * 864e5);
};

export async function fillRecall(codes, here) {
  const d = await load();
  if (!d || location.hash !== here) return;
  const hit = [...new Set(codes.flatMap(c => matchRecalls(d.items, c)))];
  const head = document.querySelector('#barcode-body .barcode-head, #page-wrapper .product-hero');
  if (!hit.length || !head || document.querySelector('.recall-note')) return;
  head.insertAdjacentHTML('afterend', hit.map(r => `<aside class="barcode-note recall-note" role="note">
    <strong>${tr(`משרד הבריאות פרסם ב-${day(r.date)} הודעת החזרה שבה מופיע הברקוד הזה`, `On ${day(r.date)} the Israeli Ministry of Health published a recall notice listing this barcode`)}</strong>
    <span lang="he" dir="rtl">${e(shortTitle(r.title))}</span>
    <span>${tr('ההודעה חלה בדרך כלל רק על אצוות או תאריכים מסוימים. בדקו אותם מול האריזה שבידכם.', 'A notice usually covers specific batches or dates only. Compare them with your package.')} <a href="${page(r)}" target="_blank" rel="noopener noreferrer">${tr('להודעה הרשמית', 'Official notice (Hebrew)')}</a></span></aside>`).join(''));
}

export function renderRecalls(breadcrumb) {
  return `
    <main class="page page-recalls">
      ${breadcrumb([[tr('החזרות מוצרים', 'Product recalls')]])}
      <section class="page-hero"><h1>${tr('החזרות מוצרים (ריקול)', 'Food recalls')}</h1>
        <p>${tr('הודעות של משרד הבריאות על מוצרי מזון שהוחזרו מהמדפים. אנחנו בודקים פעם ביום.', 'Israeli Ministry of Health notices about recalled food. We check once a day.')}</p></section>
      <div class="container narrow"><div id="recall-list" aria-live="polite"><p class="muted">${tr('טוענים…', 'Loading…')}</p></div>
        <p class="source-note">${tr('המקור: משרד הבריאות, gov.il. ייתכנו הודעות שעוד לא הגיעו אלינו, ולכן הרשימה הקובעת היא', 'Source: Ministry of Health, gov.il. Some notices may not have reached us yet; the authoritative list is')} <a href="${OFFICIAL}" target="_blank" rel="noopener noreferrer">${tr('הרשימה הרשמית', 'the official one')}</a>.</p></div>
    </main>`;
}
export async function initRecalls() {
  const d = await load(), box = document.getElementById('recall-list');
  if (!box) return;
  if (!d) { box.innerHTML = `<p class="empty-note">${tr('הרשימה לא נטענה. נסו שוב כשיש קליטה.', 'The list did not load. Try again when you are online.')}</p>`; return; }
  box.innerHTML = d.items.filter(r => new Date() - new Date(r.date) < 365 * 864e5).map(r => `<article class="prose-card recall-card" lang="he" dir="rtl">
    <p class="muted small">${day(r.date)}</p><h2>${e(shortTitle(r.title))}</h2>${r.why ? `<p>${e(r.why)}</p>` : ''}
    <p>${r.codes.map(c => `<a class="btn btn-ghost btn-sm" href="#/barcode/${c}">${tr('בדיקת הברקוד', 'Check barcode')} <bdi>${c}</bdi></a>`).slice(0, 4).join(' ')} <a href="${page(r)}" target="_blank" rel="noopener noreferrer">${tr('להודעה הרשמית', 'Official notice')}</a></p></article>`).join('');
}
