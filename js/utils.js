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

// תמונת היצרן של מוצר. ב-GitHub Pages התמונות יושבות באתר עצמו, ולכן הרשימה ריקה.
// ב-Cloudflare יש מגבלה על מספר הקבצים, והתמונות מחולקות לשני אתרים: tools/build-cloudflare.mjs ממלא כאן את הכתובות
const PHOTO_HOSTS = []; // cloudflare:photo-hosts
export const photoSrc = code => (PHOTO_HOSTS.length ? PHOTO_HOSTS[Number(String(code).slice(-1)) % PHOTO_HOSTS.length] : '') + `img/p/${code}.webp`;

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
  scan: '<path d="M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16"/><path d="M8 9v6M11 9v6M14 9v6M17 9v6"/>',
  label: '<path d="M14 3.5H7A1.5 1.5 0 0 0 5.5 5v14A1.5 1.5 0 0 0 7 20.5h4.5"/><path d="M14 3.5l4.5 4.5v3"/><path d="M8.5 9h5M8.5 12.5h3"/><circle cx="16.5" cy="16.5" r="3"/><path d="m18.7 18.7 2 2"/>',
  calc: '<rect x="5" y="3" width="14" height="18" rx="2.5"/><path d="M8.5 7.5h7"/><path d="M8.7 12h.01M12 12h.01M15.3 12h.01M8.7 15.5h.01M12 15.5h.01M15.3 15.5h.01M8.7 18h.01M12 18h.01M15.3 18h.01" stroke-width="2.6"/>',
  sliders: '<path d="M4 7h9M17.5 7H20M4 17h3M11.5 17H20"/><circle cx="15.3" cy="7" r="2.2"/><circle cx="9.3" cy="17" r="2.2"/>',
  rank: '<path d="M4 20h16"/><path d="M7 20v-4M11 20v-8M15 20v-11M19 20V5" stroke-width="2.4"/>',
  book: '<path d="M12 6.5C10 5 7 4.6 4 5v13.6c3-.4 6 0 8 1.4 2-1.4 5-1.8 8-1.4V5c-3-.4-6 0-8 1.5Z"/><path d="M12 6.5V20"/>',
  quiz: '<circle cx="12" cy="12" r="8.5"/><path d="M9.6 9.6a2.5 2.5 0 1 1 3.4 2.3c-.6.3-1 .8-1 1.5v.3"/><path d="M12 16.7h.01" stroke-width="2.6"/>',
  chart: '<path d="M4 4v16h16"/><path d="m7.5 14.5 3.5-4 3 3 5-6"/>',
  dice: '<rect x="4" y="4" width="16" height="16" rx="3.5"/><path d="M8.6 8.6h.01M15.4 15.4h.01M12 12h.01M15.4 8.6h.01M8.6 15.4h.01" stroke-width="2.8"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5"/><path d="M12 7.8h.01" stroke-width="2.6"/>',
  mail: '<rect x="3.5" y="5.5" width="17" height="13" rx="2.2"/><path d="m4.5 7.5 7.5 5.5 7.5-5.5"/>',
  phone: '<rect x="7" y="3" width="10" height="18" rx="2.4"/><path d="M11 17.8h2"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="2.2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
  eye: '<path d="M2.8 12S6.2 5.8 12 5.8 21.2 12 21.2 12 17.8 18.2 12 18.2 2.8 12 2.8 12Z"/><circle cx="12" cy="12" r="2.8"/>',
  eyeOff: '<path d="M9.6 6.1a8.6 8.6 0 0 1 2.4-.3c5.8 0 9.2 6.2 9.2 6.2a15 15 0 0 1-2.6 3.2M6.3 7.7A15.3 15.3 0 0 0 2.8 12S6.2 18.2 12 18.2a8.6 8.6 0 0 0 4-1"/><path d="m4 4 16 16"/>',
  devices: '<rect x="3" y="5" width="13" height="9.5" rx="1.6"/><path d="M2 18h9"/><rect x="14.5" y="10" width="6.5" height="10.5" rx="1.5" fill="var(--ico-bg, none)"/>',
  list: '<path d="M9 6.5h11M9 12h11M9 17.5h11"/><path d="m3.8 6.5 1 1 1.7-2M3.8 12l1 1 1.7-2M3.8 17.5l1 1 1.7-2"/>',
  arrow: '<path d="M19 12H5"/><path d="m11 6-6 6 6 6"/>',
};
export function ico(name) {
  return `<svg class="btn-ico" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ICON_PATHS[name] || ''}</svg>`;
}

// מסך שעוד אין בו כלום: איור, משפט אחד ומה עושים עכשיו. art = שמות קבצים מ-img/art, האמצעי גדול
export const emptyHTML = (art, title, text, actions = '') => `<div class="empty-art">
    <div class="ea-pic" aria-hidden="true">${art.map(a => `<img src="img/art/${a}.webp" alt="" width="256" height="256" decoding="async">`).join('')}</div>
    <h2>${title}</h2>${text ? `<p>${text}</p>` : ''}${actions ? `<div class="label-actions center">${actions}</div>` : ''}
  </div>`;

// להשוואה בחיפוש: בלי גרשים, כדי ש"ציפס" ימצא גם "צ'יפס" ולהפך
export const flat = s => String(s || '').toLowerCase().replace(/[׳'`]/g, '');
