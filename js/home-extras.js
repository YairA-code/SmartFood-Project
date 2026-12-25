// ============================================================
// דף הבית: חידון "מה יותר מעובד?", מספרים שסופרים, "הפתיעו אותי" ועובדות מתחלפות
// הכול מנתוני האתר עצמם (זוגות ההשוואה, דרגות NOVA ורשימות הרכיבים), בלי מספרים מומצאים
// ============================================================

import { products } from './data.js?v=180';
import { escapeHtml } from './utils.js?v=180';
import { getNova } from './nova.js?v=180';
import { tr } from './i18n.js?v=180';
import { dailyOrder, doneToday, finishDaily, dailyDoneHTML, lastRight } from './app-home.js?v=180';
import { comparePairs, art, novaBadge } from './components.js?v=180';

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const byId = id => products.find(p => p.id === id);

// רק זוגות שבהם המוצר "המעובד" באמת בדרגת NOVA גבוהה יותר, כדי שהתשובה תהיה חד-משמעית
function quizPairs() {
  return comparePairs.map(x => ({ ...x, pa: byId(x.a), pb: byId(x.b) }))
    .filter(x => x.pa && x.pb && getNova(x.pa).group > getNova(x.pb).group);
}

const ingCount = p => {
  const n = p.ingredients.length;
  return n === 1 ? tr('רכיב אחד', '1 ingredient') : tr(`${n} רכיבים`, `${n} ingredients`);
};

// האתגר היומי באפליקציה: אותו משחק, 3 זוגות קבועים לכל יום
export function initDailyQuiz() {
  const box = document.getElementById('home-quiz-play');
  if (!box) return;
  if (doneToday()) { box.innerHTML = dailyDoneHTML(lastRight()); return; }
  initHomeQuiz(dailyOrder(quizPairs().length), right => { finishDaily(right); box.innerHTML = dailyDoneHTML(right); });
}

// fixed: סדר קבוע של זוגות; onEnd: נקרא אחרי האחרון שבהם
export function initHomeQuiz(fixed = null, onEnd = null) {
  const box = document.getElementById('home-quiz-play');
  if (!box) return;
  const pairs = quizPairs();
  if (!pairs.length) { box.closest('section')?.remove(); return; }
  // סדר אקראי, בלי חזרה עד שכל הזוגות הוצגו
  const order = fixed || pairs.map((_, i) => i).sort(() => Math.random() - .5);
  let k = 0, right = 0, played = 0;

  const side = (p, pos) => `
    <button type="button" class="hq-pick" data-pos="${pos}" aria-label="${escapeHtml(tr(`${p.name} יותר מעובד`, `${p.name} is more processed`))}">
      <span class="hq-art">${art(p, 'art-mini')}</span>
      <span class="hq-name">${escapeHtml(p.name)}</span>
      <span class="hq-brand">${escapeHtml(p.brand || '')}</span>
      <span class="hq-reveal" aria-hidden="true">${novaBadge(p)}<small>${ingCount(p)}</small></span>
    </button>`;

  const show = () => {
    const x = pairs[order[k % order.length]];
    const flip = Math.random() < .5;
    const [l, r] = flip ? [x.pb, x.pa] : [x.pa, x.pb];
    box.innerHTML = `
      <div class="hq-pair">${side(l, flip ? 'simple' : 'processed')}<span class="hq-vs" aria-hidden="true">VS</span>${side(r, flip ? 'processed' : 'simple')}</div>
      <p class="hq-result" aria-live="polite"></p>
      <div class="hq-actions" hidden>
        <button type="button" class="btn btn-primary hq-next">${onEnd ? (k + 1 < order.length ? tr('הבא', 'Next') : tr('סיום', 'Finish')) : tr('עוד זוג', 'Another pair')}</button>
        <a class="text-link" href="#/product/${x.pa.id}">${tr('למה הוא מעובד יותר?', 'Why is it more processed?')}</a>
      </div>`;
    box.querySelectorAll('.hq-pick').forEach(b => b.addEventListener('click', () => {
      if (box.classList.contains('answered')) return;
      box.classList.add('answered');
      const ok = b.dataset.pos === 'processed';
      played++; if (ok) right++;
      if (onEnd && navigator.vibrate) navigator.vibrate(ok ? 30 : [30, 60, 30]);
      b.classList.add(ok ? 'is-right' : 'is-wrong');
      box.querySelector('.hq-pick[data-pos="processed"]').classList.add('is-processed');
      b.setAttribute('aria-pressed', 'true');
      const res = box.querySelector('.hq-result');
      res.innerHTML = `<strong>${ok ? tr('נכון!', 'Correct!') : tr('לא בדיוק.', 'Not quite.')}</strong> ${escapeHtml(tr(
        `${x.pa.name}: ${ingCount(x.pa)}, NOVA ${getNova(x.pa).group}. ${x.pb.name}: ${ingCount(x.pb)}, NOVA ${getNova(x.pb).group}.`,
        `${x.pa.name}: ${ingCount(x.pa)}, NOVA ${getNova(x.pa).group}. ${x.pb.name}: ${ingCount(x.pb)}, NOVA ${getNova(x.pb).group}.`))}
        <span class="hq-note">${escapeHtml(x.note)}</span>`;
      const score = document.getElementById('home-quiz-score');
      if (score) score.textContent = tr(`${right} מתוך ${played}`, `${right} of ${played}`);
      const act = box.querySelector('.hq-actions');
      act.hidden = false;
      act.querySelector('.hq-next').addEventListener('click', () => { k++; box.classList.remove('answered'); if (onEnd && k >= order.length) { onEnd(right); return; } show(); box.querySelector('.hq-pick')?.focus(); });
    }));
  };
  show();
}

// מספר שעולה מ-0 כשהוא נכנס למסך. היעד נקרא מחדש בכל צעד, כי המספרים המעודכנים מגיעים מהרשת תוך כדי
export function initCountUp() {
  const els = [...document.querySelectorAll('.stats-band .stat-number')];
  if (!els.length || reduced() || !('IntersectionObserver' in window)) return;
  const num = el => Number((el.dataset.n || el.textContent).replace(/[^\d]/g, '')) || 0;
  const fmt = n => n.toLocaleString(tr('he-IL', 'en-US'));
  const run = el => {
    const t0 = performance.now(), dur = 1100;
    el.classList.add('counting');
    const step = now => {
      if (!el.isConnected) return;
      const target = num(el);
      const p = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - p, 3);
      el.textContent = fmt(Math.round(target * e));
      if (p < 1) requestAnimationFrame(step); else { el.textContent = fmt(target); el.classList.remove('counting'); }
    };
    requestAnimationFrame(step);
    // רשת ביטחון: אם הדפדפן עצר את האנימציה (לשונית ברקע, חיסכון בסוללה), המספר הסופי מוצג בכל מקרה
    setTimeout(() => { if (el.isConnected && el.classList.contains('counting')) { el.classList.remove('counting'); el.textContent = fmt(num(el)); } }, dur + 400);
  };
  // הקוד שמעדכן את המספר מהרשת כותב אותו גם ל-data-n, כדי שהספירה תגיע ליעד הנכון
  els.forEach(el => { el.dataset.n = String(num(el)); new MutationObserver(() => { if (!el.classList.contains('counting')) el.dataset.n = String(num(el)); }).observe(el, { childList: true, characterData: true, subtree: true }); });
  const obs = new IntersectionObserver(es => es.forEach(en => { if (en.isIntersecting) { obs.unobserve(en.target); run(en.target); } }), { threshold: .4 });
  els.forEach(el => obs.observe(el));
}

// מעדכן את data-n לפני שמחליפים את הטקסט (נקרא מהקוד שמביא את המספרים מהרשת)
export function setStat(el, text) {
  if (!el) return;
  el.dataset.n = String(text).replace(/[^\d]/g, '');
  if (!el.classList.contains('counting')) el.textContent = text;
}

export function initSurprise() {
  document.getElementById('surprise-me')?.addEventListener('click', () => {
    const pool = products.filter(p => p.ingredients && p.ingredients.length);
    const p = pool[Math.floor(Math.random() * pool.length)];
    if (p) location.hash = `#/product/${p.id}`;
  });
}

// "עודכן היום/אתמול/בתאריך" ליד הכותרת, מתוך תאריך העדכון של המאגר
export function fillUpdated(meta) {
  const el = document.querySelector('[data-updated]');
  if (!el || !meta || !/^\d{4}-\d{2}-\d{2}$/.test(meta.updated || '')) return;
  const day = s => Math.floor(new Date(s + 'T12:00:00').getTime() / 864e5);
  const now = new Date(), today = day(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`);
  const diff = today - day(meta.updated);
  const [y, m, d] = meta.updated.split('-');
  el.textContent = diff <= 0 ? tr('עודכן היום', 'updated today') : diff === 1 ? tr('עודכן אתמול', 'updated yesterday') : tr(`עודכן ב-${+d}.${+m}`, `updated ${+d}/${+m}`);
  el.hidden = false;
}

// עובדה חדשה כל 8 שניות, עם פס התקדמות. נעצר כשהעכבר או המיקוד על הקופסה, כשהלשונית מוסתרת, או במצב "פחות תנועה"
export function autoRotateFacts(next) {
  const box = document.getElementById('fact-box');
  if (!box || reduced()) return;
  let paused = false, timer;
  const tick = () => { clearTimeout(timer); timer = setTimeout(() => { if (!box.isConnected) return; if (!paused && !document.hidden) next(); tick(); }, 8000); box.style.setProperty('--cycle', '8s'); box.classList.remove('cycling'); void box.offsetWidth; box.classList.add('cycling'); };
  ['mouseenter', 'focusin'].forEach(e => box.addEventListener(e, () => { paused = true; box.classList.add('paused'); }));
  ['mouseleave', 'focusout'].forEach(e => box.addEventListener(e, () => { if (box.matches(':hover') || box.contains(document.activeElement)) return; paused = false; box.classList.remove('paused'); tick(); }));
  box.addEventListener('fact-manual', tick);
  tick();
}

// ריבועים ופסים שגדלים פעם אחת כשהם נכנסים למסך. בלי JS או במצב "פחות תנועה" הם פשוט מוצגים
export function initGrow() {
  if (reduced() || !('IntersectionObserver' in window)) return;
  const obs = new IntersectionObserver(es => es.forEach(en => { if (en.isIntersecting) { obs.unobserve(en.target); en.target.classList.add('growing'); } }), { rootMargin: '0px 0px -8% 0px' });
  document.querySelectorAll('.grow-in:not(.growing)').forEach(el => obs.observe(el));
}

// "באיזה מדף הכי הרבה עיבוד": מהדירוגים לפי סוג מוצר, שנבנים מחדש בכל עדכון (data/analysis/shelves.json)
const SHELVES = { bread: 'Bread', 'soft-drinks': 'Soft drinks', cereal: 'Cereal', baby: 'Baby food', yogurt: 'Yogurt', crackers: 'Crackers', hummus: 'Hummus', tahini: 'Tahini', pasta: 'Pasta & noodles', tuna: 'Canned fish' };
export async function fillShelves() {
  const sec = document.getElementById('home-shelves');
  if (!sec) return;
  let all;
  try { const r = await fetch('data/analysis/shelves.json', { credentials: 'omit', cache: 'no-cache' }); if (!r.ok) return; all = await r.json(); } catch (e) { return; }
  const list = all.filter(x => SHELVES[x.s] && x.n >= 20).map(x => ({ ...x, pc: Math.round(x.u / x.n * 100) })).sort((a, b) => b.pc - a.pc);
  if (list.length < 4 || !sec.isConnected) return;
  sec.querySelector('.shelves').innerHTML = list.map(x => `
    <a class="shelf-row" href="p/c/${x.s}.html"><span class="shelf-name">${escapeHtml(tr(x.t, SHELVES[x.s]))}</span>
      <span class="shelf-bar grow-in" aria-hidden="true"><i style="width:${Math.max(1, x.pc)}%"></i></span>
      <span class="shelf-pc">${x.pc}%<small>${tr(`${x.u} מתוך ${x.n}`, `${x.u} of ${x.n}`)}</small></span></a>`).join('');
  sec.hidden = false;
  initGrow();
}
