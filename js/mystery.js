// ============================================================
// "התווית המסתורית": חידה יומית. רואים רק את סוף רשימת הרכיבים, ומנחשים איזה מוצר זה.
// הרשימות הן של מוצרי האתר (products.js). אותה חידה לכולם, וחידה חדשה בכל חצות.
// ההתקדמות נשמרת רק בדפדפן (localStorage) ולא נשלחת לשום מקום.
// ============================================================
import { products } from './data.js?v=186';
import { escapeHtml, ico } from './utils.js?v=186';
import { getNova } from './nova.js?v=186';
import { tr, loc } from './i18n.js?v=186';
import { art, novaBadge } from './components.js?v=186';

const KEY = 'tavitly-mystery'; // {day, id, wrong:[id], hints, done, won, streak}
const dayNo = (d = new Date()) => Math.floor((d.getTime() - d.getTimezoneOffset() * 60e3) / 864e5);
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } };
const save = s => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {} };

const bare = s => String(s).replace(/\([^)]*\)/g, ' ').replace(/[\d.,%]+/g, ' ').replace(/\s+/g, ' ').trim();
const overlap = (a, b) => {
  const x = new Set(a.ingredients.map(bare)), y = new Set(b.ingredients.map(bare));
  const both = [...x].filter(i => y.has(i)).length;
  return both / Math.min(x.size, y.size);
};
const pool = () => products.filter(p => p.category !== 'fruits' && p.ingredients && p.ingredients.length >= 4 && p.ingredients.length <= 20).sort((a, b) => (a.id < b.id ? -1 : 1));
// ערבוב קבוע לפי מספר, כדי שלכולם תהיה אותה חידה באותו יום
function shuffled(list, seed) {
  const out = list.slice(); let s = (seed * 2654435761) >>> 0 || 1;
  for (let i = out.length - 1; i > 0; i--) { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; const j = s % (i + 1); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}
export function puzzle(day, id) {
  const all = pool();
  if (all.length < 8) return null;
  // כל מוצר מופיע פעם אחת עד שכולם הופיעו, ואז סדר חדש
  const answer = all.find(p => p.id === id) || shuffled(all, Math.floor(day / all.length) + 7)[day % all.length];
  // אפשרויות מאותה מחלקה, אבל לא מוצר עם כמעט אותם רכיבים: אחרת אי אפשר לדעת
  const others = shuffled(all.filter(p => p.id !== answer.id && overlap(p, answer) < .6), day + 101);
  const near = others.filter(p => p.category === answer.category), far = others.filter(p => p.category !== answer.category);
  return { answer, options: shuffled([answer, ...[...near, ...far].slice(0, 3)], day + 31) };
}

// מילה מהשם או מהמותג בתוך רכיב מסגירה את התשובה, ולכן היא מוסתרת עד הסוף
export function maskName(text, p) {
  const words = `${p.name} ${p.brand || ''}`.split(/[^א-תA-Za-z'"]+/).filter(w => w.length >= 3).map(w => w.replace(/^[בהלמוכ](?=[א-ת]{4})/, ''));
  return words.reduce((t, w) => t.split(w).join('▇▇▇'), String(text));
}

const stars = s => (s.won ? Math.max(1, 3 - s.wrong.length - (s.hints || 0)) : 0);
const starText = n => '★'.repeat(n) + '☆'.repeat(3 - n);
const streakOf = s => (s.done && s.day >= dayNo() - 1 ? s.streak || 0 : 0);
const streakText = n => (n > 1 ? tr(`${n} ימים ברצף`, `${n}-day streak`) : n === 1 ? tr('יום ראשון ברצף', 'Day 1 of your streak') : tr('חידה חדשה כל יום', 'A new one every day'));

export const mysteryHTML = () => `
  <section class="section mystery" id="mystery" aria-labelledby="mystery-title">
    <div class="mystery-card">
      <div class="mystery-head">
        <h2 class="section-title" id="mystery-title">${tr('התווית המסתורית', 'The mystery label')}</h2>
        <span class="mystery-streak" id="mystery-streak"></span>
      </div>
      <p class="mystery-sub">${tr('אלה הרכיבים. איזה מוצר זה?', 'These are the ingredients. Which product is it?')}</p>
      <div class="mystery-play" id="mystery-play"></div>
    </div>
  </section>`;

export function initMystery() {
  const box = document.getElementById('mystery-play');
  if (!box) return;
  let prev = load();
  const today = dayNo();
  let s = prev.day === today && prev.id ? prev : { day: today, wrong: [], hints: 0, done: false, won: false, streak: streakOf(prev) };
  const p = puzzle(today, s.id);
  if (!p) { document.getElementById('mystery')?.remove(); return; }
  s.id = p.answer.id;
  const list = p.answer.ingredients, n = list.length, step = Math.max(1, Math.ceil(n / 3));
  const nova = getNova(p.answer);
  let shown = 0;
  const opened = () => (s.done ? n : Math.min(n, step * (1 + s.wrong.length + (s.hints || 0))));

  const render = (celebrate = false) => {
    const open = opened(), left = Math.ceil((n - open) / step);
    const rows = list.map((ing, i) => {
      const vis = i >= n - open, fresh = vis && i < n - shown;
      const text = s.done ? loc(ing) : maskName(loc(ing), p.answer);
      return `<li class="${vis ? 'is-open' : 'is-shut'}${fresh ? ' is-fresh' : ''}" style="--k:${Math.max(0, n - shown - 1 - i)}">${vis ? escapeHtml(text) : `<span class="visually-hidden">${tr('רכיב מוסתר', 'Hidden ingredient')}</span><i aria-hidden="true" style="width:${38 + (i * 23) % 47}%"></i>`}</li>`;
    }).join('');
    shown = open;
    const got = stars(s);
    const side = s.done ? `
      <div class="mystery-end${celebrate ? ' is-new' : ''}">
        ${celebrate && s.won ? `<span class="mystery-pop" aria-hidden="true">${Array.from({ length: 14 }, (_, i) => `<i style="--a:${i * 26}deg;--c:var(--${['tomato', 'lemon', 'leaf', 'plum'][i % 4]})"></i>`).join('')}</span>` : ''}
        <span class="mystery-art">${art(p.answer, 'art-mini')}</span>
        <p class="mystery-verdict" role="status"><strong>${s.won ? tr('נכון!', 'Correct!') : tr('הפעם לא.', 'Not this time.')}</strong> ${tr('זה', "It's")} ${escapeHtml(p.answer.name)}</p>
        <p class="mystery-stars" aria-label="${tr(`${got} כוכבים מתוך 3`, `${got} of 3 stars`)}">${starText(got)}</p>
        <p class="mystery-note">${tr(`${n} רכיבים, NOVA ${nova.group}. בתווית הרכיבים מסודרים לפי כמות: מהראשון יש בדרך כלל הכי הרבה.`, `${n} ingredients, NOVA ${nova.group}. Ingredients are listed by amount: there is usually most of the first one.`)}</p>
        <div class="mystery-actions"><button type="button" class="btn btn-primary" id="mystery-share">${ico('share')}${tr('לאתגר חברים', 'Challenge friends')}</button><a class="btn btn-ghost" href="#/product/${p.answer.id}">${tr('מה יש בו?', "What's in it?")}</a></div>
        <p class="mystery-next">${tr('חידה חדשה מחכה מחר.', 'A new one is waiting tomorrow.')}</p>
      </div>` : `
      <div class="mystery-opts" role="group" aria-label="${tr('בחרו מוצר', 'Choose a product')}">
        ${p.options.map(o => `<button type="button" class="mystery-opt${s.wrong.includes(o.id) ? ' is-out' : ''}" data-id="${escapeHtml(o.id)}" ${s.wrong.includes(o.id) ? 'disabled' : ''}>${art(o, 'art-xs')}<span>${escapeHtml(o.name)}</span></button>`).join('')}
      </div>
      <p class="mystery-msg" role="status">${s.wrong.length ? tr('לא זה. גילינו לכם עוד רכיבים.', 'Not that one. We uncovered more ingredients.') : ''}</p>
      ${left > 0 ? `<button type="button" class="text-link mystery-hint" id="mystery-hint">${tr('עוד רמז (מוריד כוכב)', 'Another hint (costs a star)')}</button>` : ''}`;
    box.innerHTML = `<ol class="mystery-label" aria-label="${tr('רשימת הרכיבים', 'Ingredient list')}">${rows}</ol><div class="mystery-side">${side}</div>`;
    const st = document.getElementById('mystery-streak');
    if (st) st.textContent = streakText(s.done ? s.streak : streakOf(prev));

    box.querySelectorAll('.mystery-opt').forEach(b => b.addEventListener('click', () => guess(b.dataset.id)));
    box.querySelector('#mystery-hint')?.addEventListener('click', () => { s.hints = (s.hints || 0) + 1; save(s); render(); (box.querySelector('#mystery-hint') || box.querySelector('.mystery-opt:not(:disabled)'))?.focus({ preventScroll: true }); });
    box.querySelector('#mystery-share')?.addEventListener('click', e => share(e.currentTarget));
  };
  const finish = won => { s.done = true; s.won = won; s.streak = streakOf(prev) + 1; save(s); render(true); box.querySelector('#mystery-share')?.focus({ preventScroll: true }); };
  const guess = id => {
    const ok = id === p.answer.id;
    if (navigator.vibrate) navigator.vibrate(ok ? 30 : [30, 60, 30]);
    if (ok) return finish(true);
    s.wrong.push(id);
    if (s.wrong.length >= 3) return finish(false);
    save(s); render();
    box.querySelector('.mystery-opt:not(:disabled)')?.focus({ preventScroll: true });
  };
  const share = async btn => {
    const text = tr(`התווית המסתורית של Tavitly ${starText(stars(s))}\nמצליחים לזהות מוצר רק לפי הרכיבים?`, `Tavitly mystery label ${starText(stars(s))}\nCan you name a product just from its ingredients?`);
    const url = 'https://tavitly.co.il/';
    if (navigator.share) { try { await navigator.share({ text, url }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
    try { await navigator.clipboard.writeText(`${text}\n${url}`); btn.textContent = tr('הועתק, אפשר להדביק', 'Copied, ready to paste'); } catch (e) { btn.textContent = url; }
  };
  render();
}
