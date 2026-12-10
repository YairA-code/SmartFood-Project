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

// הגנה מ-XSS בהצגת טקסט
export function escapeHtml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// כתובת הקשר מורכבת רק בדפדפן, כדי שרובוטים שאוספים כתובות מקוד המקור לא ימצאו אותה
const CONTACT = ['tavitlyinc', ['gmail', 'com'].join('.')];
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
