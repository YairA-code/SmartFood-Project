// ============================================================
// Tavitly — קוד שרץ לפני הציור הראשון
// (קובץ נפרד ולא קוד בתוך ה-HTML, כדי שמדיניות האבטחה תוכל לחסום כל סקריפט מוטמע)
// ============================================================
(function () {
  // מניעת הטמעה של האתר בתוך מסגרת של אתר אחר (clickjacking)
  if (window.top !== window.self) {
    try { window.top.location = window.self.location.href; } catch (e) { document.documentElement.style.display = 'none'; }
  }

  // ערכת הנושא נקבעת מוקדם, כדי שלא יהיה הבהוב
  try {
    var t = localStorage.getItem('smart-food-theme');
    if (t !== 'dark' && t !== 'light') t = null;
    // ברירת המחדל היא המצב הבהיר; הכפתור שומר בחירה אחרת
    if (!t) t = 'light';
    if (t) document.documentElement.setAttribute('data-theme', t);
  } catch (e) {}

  // שורת הסטטוס של הטלפון בצבע של האתר, גם במצב כהה. התגית נמצאת אחרי הקובץ הזה, ולכן מחכים לסוף הטעינה
  document.addEventListener('DOMContentLoaded', function () {
    var m = document.querySelector('meta[name="theme-color"]');
    if (m && document.documentElement.getAttribute('data-theme') === 'dark') m.content = '#1c1510';
  });

  // נפתח מתוך האפליקציה: הכתובת שלה כוללת ?app=<מספר גרסה>. נשמר לחלון הזה בלבד, כי הדפדפן והאפליקציה חולקים אחסון
  var app = false;
  try {
    var av = (location.search.match(/[?&]app=(\d+)/) || [])[1];
    // קישור לאתר שנפתח ישר באפליקציה (בלי ?app=): אנדרואיד מוסר מי פתח את הדף
    if (!av && document.referrer.indexOf('android-app://il.co.tavitly.app') === 0 && !sessionStorage.getItem('tavitly-app')) av = '1';
    if (av) sessionStorage.setItem('tavitly-app', av);
    app = !!sessionStorage.getItem('tavitly-app');
    if (app) document.documentElement.classList.add('in-app');
  } catch (e) {}

  // ההעתק הסטטי של דף הבית (index.html) מתאים רק לדף הבית בעברית. בכניסה ישירה לדף אחר מוצג רק הלוגו
  try {
    var deep = location.hash && !/^#\/?$/.test(location.hash);
    var en = /[?&]lang=en\b/.test(location.search) || (!/[?&]lang=he\b/.test(location.search) && localStorage.getItem('smart-food-lang') === 'en');
    if (deep || en || app) document.documentElement.classList.add('boot-deep');
  } catch (e) {}

  // שפה: ?lang=en או ?lang=he בכתובת נשמרים במכשיר. באנגלית הדף עובר לכיוון שמאל-לימין
  try {
    var q = (location.search.match(/[?&]lang=(en|he)\b/) || [])[1];
    if (q) localStorage.setItem('smart-food-lang', q);
    if (localStorage.getItem('smart-food-lang') === 'en') {
      document.documentElement.setAttribute('lang', 'en');
      document.documentElement.setAttribute('dir', 'ltr');
    }
  } catch (e) {}

  // הדפדפן מציע להתקין את האתר: עוצרים תמיד את ההודעה הקופצת שלו, ושומרים את ההצעה לכפתור שבדף (install.js).
  // זה כאן ולא בקוד הראשי, כי ההצעה יכולה להגיע לפני שהקוד הראשי נטען
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    window.__tavInstall = e;
    window.dispatchEvent(new Event('tavitly-install'));
  });

  // הודעה ידידותית רק אם הדף באמת לא נטען. שגיאה של תוסף בדפדפן או של סקריפט חיצוני
  // (כמו הסטטיסטיקה) לא מציגה הודעה כשהאתר עצמו עובד
  function showError() {
    var box = document.getElementById('error-display');
    if (!box || !document.querySelector('#app .boot')) return; // האתר כבר צויר: אין מה להציג
    if (document.documentElement.lang === 'en') box.textContent = 'Something went wrong while loading the page. Please refresh.';
    box.hidden = false;
  }
  window.addEventListener('error', function (e) {
    var f = (e && e.filename) || '';
    if (f && f.indexOf(location.origin) !== 0) return; // שגיאה מקוד שאינו שלנו
    setTimeout(showError, 1500);
  });
  // אם אחרי 12 שניות הדף עדיין לא צויר, כנראה שמשהו נכשל
  setTimeout(showError, 12000);

  // סטטיסטיקת ביקורים אנונימית, בלי עוגיות (Cloudflare Web Analytics; הקוד ציבורי מטבעו).
  // לא נטענת בדפדפן שמופעל אוטומטית (navigator.webdriver: בדיקות ובוטים), כדי שהמספרים יהיו של אנשים
  if (!navigator.webdriver) window.addEventListener('load', function () {
    var s = document.createElement('script');
    s.defer = true;
    s.src = 'https://static.cloudflareinsights.com/beacon.min.js';
    s.setAttribute('data-cf-beacon', '{"token": "742776660bc248bfa17a1e71d0095def"}');
    document.body.appendChild(s);
  });
})();
