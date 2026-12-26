// ============================================================
// הצלחת בראש עמוד הבית: המאכלים נוחתים עליה, קו סריקה עובר פעם אחת, ונגיעה במאכל מציגה נתון אמיתי
// מהמאגר (data/analysis/shelves.json, נספר מחדש בכל עדכון). אין כאן מספרים כתובים ביד.
// ============================================================
import { tr } from './i18n.js?v=185';
import { escapeHtml } from './utils.js?v=185';

// [מפתח, תמונה, מדף במאגר, שם בעברית, שם באנגלית, עומק התנועה]
const FOODS = [
  ['bread', 'bread', 'bread', 'לחם', 'Bread', 5],
  ['avocado', 'avocado', 'salads', 'סלטים מוכנים', 'Ready-made salads', 11],
  ['tomato', 'tomato', 'ketchup', 'קטשופ', 'Ketchup', 14],
  ['cheese', 'cheese_wedge', 'yellow-cheese', 'גבינה צהובה', 'Yellow cheese', 9],
  ['lemon', 'lemon', 'soft-drinks', 'משקאות קלים', 'Soft drinks', 16],
  ['herb', 'herb', 'tea', 'תה וחליטות', 'Tea and infusions', 18],
  ['egg', 'egg', 'mayonnaise', 'מיונז', 'Mayonnaise', 20],
];
const pic = (img, first) => `<img src="img/art/${img}.webp" alt="" width="256" height="256" ${first ? 'fetchpriority="high"' : 'decoding="async"'}>`;

export function plateHTML(live = true) {
  const foods = FOODS.map(([key, img, , he, en, depth], i) => live
    ? `<button type="button" class="pa pa-${key}" data-food="${i}" style="--i:${i};--d:${depth}" aria-label="${tr(`${he}: כמה מהמוצרים אולטרה-מעובדים?`, `${en}: how many are ultra-processed?`)}">${pic(img, !i)}</button>`
    : `<span class="pa pa-${key}" style="--i:${i};--d:${depth}">${pic(img, !i)}</span>`).join('');
  return `<div class="hero-plate${live ? ' is-live' : ''}" ${live ? `role="group" aria-label="${tr('נתונים מהמאגר לפי סוג מאכל', 'Facts from our database by food')}"` : 'aria-hidden="true"'}>
    <span class="plate"></span>${foods}<span class="plate-scan" aria-hidden="true"><i></i></span>
    ${live ? `<p class="plate-tag" id="plate-tag" aria-live="polite"><span>${tr('געו במאכל שעל הצלחת', 'Tap a food on the plate')}</span></p>` : ''}
  </div>`;
}

export async function initPlate() {
  const plate = document.querySelector('.hero-plate.is-live');
  const tag = document.getElementById('plate-tag');
  if (!plate || !tag) return;
  // תזוזה עדינה בעקבות העכבר, רק במחשב
  if (matchMedia('(hover: hover) and (prefers-reduced-motion: no-preference)').matches) {
    const hero = plate.closest('.hero') || plate;
    hero.addEventListener('pointermove', e => {
      const b = plate.getBoundingClientRect();
      plate.style.setProperty('--mx', Math.max(-1, Math.min(1, (e.clientX - b.left - b.width / 2) / 600)).toFixed(3));
      plate.style.setProperty('--my', Math.max(-1, Math.min(1, (e.clientY - b.top - b.height / 2) / 400)).toFixed(3));
    }, { passive: true });
  }
  let shelves;
  try { const r = await fetch('data/analysis/shelves.json', { credentials: 'omit', cache: 'no-cache' }); shelves = r.ok ? await r.json() : null; } catch (e) { shelves = null; }
  if (!plate.isConnected) return;
  if (!shelves) { tag.remove(); plate.querySelectorAll('button.pa').forEach(b => { b.disabled = true; }); return; }
  const show = i => {
    const [, , slug, he, en] = FOODS[i];
    const s = shelves.find(x => x.s === slug);
    if (!s || !s.n) return;
    plate.querySelectorAll('.pa').forEach(b => { const on = Number(b.dataset.food) === i; b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', String(on)); });
    tag.innerHTML = `<a href="p/c/${slug}.html" class="plate-fact"><b>${escapeHtml(tr(he, en))}:</b> <span>${tr(`${s.u} מתוך ${s.n} במאגר <span class="nowrap">אולטרה-מעובדים</span>`, `${s.u} of ${s.n} in our database are <span class="nowrap">ultra-processed</span>`)}</span><i aria-hidden="true"><em style="width:${Math.round(s.u / s.n * 100)}%"></em></i></a>`;
  };
  let touched = false;
  plate.addEventListener('click', e => {
    const b = e.target.closest('button.pa');
    if (!b) return;
    touched = true; show(Number(b.dataset.food));
    b.classList.remove('hop'); void b.offsetWidth; b.classList.add('hop');
  });
  // בסוף הסריקה הראשונה מוצג נתון אחד לדוגמה. אחרי זה שום דבר לא זז בלי שנגעו
  setTimeout(() => { if (!touched && plate.isConnected) show(0); }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 2300);
}
