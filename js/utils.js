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

// ——— אייקונים לכפתורים: קו דק אחיד, כמו בסרגל העליון (במקום אימוג'י, שנראים שונה בכל מכשיר) ———
const ICON_PATHS = {
  cart: '<path d="M3 5h2.5l2.2 10.5h10.6L20.5 8H7"/><circle cx="9.5" cy="19.5" r="1.3"/><circle cx="17" cy="19.5" r="1.3"/>',
  compare: '<path d="M12 4v16M5 20h14"/><path d="M6 8h12"/><path d="m6 8-3 6a3 3 0 0 0 6 0Z"/><path d="m18 8-3 6a3 3 0 0 0 6 0Z"/>',
  star: '<path d="m12 3.8 2.5 5.1 5.6.8-4 4 .9 5.6-5-2.7-5 2.7.9-5.6-4-4 5.6-.8Z"/>',
  starFill: '<path fill="currentColor" d="m12 3.8 2.5 5.1 5.6.8-4 4 .9 5.6-5-2.7-5 2.7.9-5.6-4-4 5.6-.8Z"/>',
  link: '<path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1"/><path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1"/>',
  share: '<path d="M12 15V3.5"/><path d="m7.5 8 4.5-4.5L16.5 8"/><path d="M5 12.5V19a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19v-6.5"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
};
export function ico(name) {
  return `<svg class="btn-ico" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ICON_PATHS[name] || ''}</svg>`;
}
