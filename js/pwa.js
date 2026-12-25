// ============================================================
// Tavitly — שמירת האתר במכשיר ועדכון גרסה
// (הוספה למסך הבית: install.js)
// ============================================================

export function registerServiceWorker() {
  if (!('serviceWorker' in navigator) || location.protocol !== 'https:' && location.hostname !== 'localhost') return;
  window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => {}); });
}

// ——— לשונית שנשארה פתוחה אחרי עדכון של האתר ———
// מעבר בין עמודים (#/...) לא טוען את האתר מחדש, ולכן לשונית ישנה ממשיכה להריץ קוד ישן: עמוד חדש נראה בה כאילו
// הוא לא קיים. בודקים מה הגרסה באוויר, ואם היא חדשה יותר טוענים מחדש, רק במעבר בין עמודים כדי לא למחוק טקסט שמקלידים.
const CHECK_EVERY = 10 * 60e3;
let lastCheck = Date.now(), newer = '';
const myVersion = () => (document.querySelector('script[src*="app.bundle.js"]')?.src.match(/v=(\d+)/) || [])[1] || '';

async function findNewer() {
  lastCheck = Date.now();
  try {
    const res = await fetch('sw.js?t=' + lastCheck, { cache: 'no-store' });
    const live = res.ok ? ((await res.text()).match(/VERSION = 'v?(\d+)'/) || [])[1] : '';
    if (live && myVersion() && Number(live) > Number(myVersion())) newer = live;
  } catch (e) { /* בלי קליטה: ממשיכים עם הגרסה הקיימת */ }
  return newer;
}

// טעינה מחדש פעם אחת לכל גרסה, כדי שלא תיווצר לולאה אם הדפדפן עדיין מקבל דף ישן
function reloadOnce() {
  try {
    if (sessionStorage.getItem('tavitly-reloaded') === newer) return false;
    sessionStorage.setItem('tavitly-reloaded', newer);
  } catch (e) { return false; }
  location.reload();
  return true;
}

// נקרא בכל מעבר עמוד. notFound: העמוד לא מוכר לקוד הזה, אז בודקים מיד ולא מחכים
export function refreshIfStale(notFound = false) {
  if (newer) { reloadOnce(); return; }
  if (notFound) findNewer().then(v => { if (v) reloadOnce(); });
  else if (Date.now() - lastCheck > CHECK_EVERY) findNewer();
}

export function watchForUpdates() {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && Date.now() - lastCheck > CHECK_EVERY) findNewer();
  });
}
