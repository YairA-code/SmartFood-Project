// ============================================================
// Tavitly — פונקציות עזר
// ============================================================

export function debounce(fn, delay = 300) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
}

// במקורות (Open Food Facts, אתרי רשתות) יש טקסט שנשמר כבר מקודד: 500 מ&quot;ל, ושות&#039;.
// מפענחים קודם, כדי שלא יוצג קוד במקום גרשיים. הפלט מקודד מחדש למטה, כך שאין פתח ל-XSS.
const ENT = { quot: '"', amp: '&', apos: "'", lt: '<', gt: '>', nbsp: ' ' };
export function decodeEntities(text) {
  let s = String(text ?? '');
  for (let i = 0; i < 3 && /&(?:#\d+|#x[0-9a-f]+|[a-z]+);/i.test(s); i++) {
    s = s.replace(/&(#\d+|#x[0-9a-f]+|[a-z]+);/gi, (m, e) => {
      if (e[0] === '#') {
        const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
        return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m;
      }
      return ENT[e.toLowerCase()] ?? m;
    });
  }
  return s;
}

// הגנה מ-XSS בהצגת טקסט
export function escapeHtml(text) {
  return decodeEntities(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// כתובת הקשר מורכבת רק בדפדפן, כדי שרובוטים שאוספים כתובות מקוד המקור לא ימצאו אותה
const CONTACT = ['info', ['tavitly', 'co', 'il'].join('.')]; // מועבר אוטומטית לתיבת הג'ימייל של הצוות (Cloudflare Email Routing)
export const contactEmail = () => CONTACT.join('@');
export function fillContactLinks(root = document) {
  root.querySelectorAll('[data-mail]').forEach(a => {
    const m = CONTACT.join('@');
    a.href = 'mailto:' + m;
    a.textContent = m;
  });
  // "דיווח על טעות": מייל עם שם המוצר, הברקוד והכתובת כבר בפנים
  root.querySelectorAll('[data-report]').forEach(a => {
    const subject = a.dataset.subject || 'Tavitly';
    const body = `${a.dataset.body || ''}\n${location.href}\n\n`;
    a.href = `mailto:${CONTACT.join('@')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  });
}

// קישור "מצאתם טעות?" לדף מוצר (הטקסטים מגיעים מהקורא, כדי לא לייבא כאן את i18n)
export function reportLinkHTML(label, subject, body) {
  return `<p class="report-line"><a class="report-link" data-report data-subject="${escapeHtml(subject)}" data-body="${escapeHtml(body)}" href="#">${escapeHtml(label)}</a></p>`;
}
