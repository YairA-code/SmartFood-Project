// בדיקת ניגודיות בכל המסכים, בדפדפן המקומי בלבד: לטעון ואז await __contrast('light') או 'dark'
window.__contrast = async (theme, menu) => {
  if (location.hostname !== 'localhost') return 'local only';
  const rgb = s => (s.match(/[\d.]+/g) || []).map(Number);
  const cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const px = s => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = s; cv.fillRect(0, 0, 1, 1); const d = cv.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
  const lum = c => { const f = c.slice(0, 3).map(v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * f[0] + .7152 * f[1] + .0722 * f[2]; };
  const over = (a, b) => [0, 1, 2].map(i => a[i] * a[3] + b[i] * (1 - a[3])).concat(1);
  const bgOf = e => { const st = []; for (let n = e; n; n = n.parentElement) { const s = getComputedStyle(n); if (s.backgroundImage !== 'none') return null; const c = px(s.backgroundColor); if (c[3] > 0) { st.push(c); if (c[3] > .99) break; } } return st.reverse().reduce((b, c) => over(c, b), [255, 255, 255, 1]); };
  const st = document.createElement('style'); st.textContent = '*,*::before,*::after{transition:none!important;animation:none!important}'; document.head.append(st);
  const out = [];
  const routes = ['#/', '#/product/bamba', '#/product/bamba_nougat', '#/barcode/7290008961851', '#/barcode/8000500172810', '#/products', '#/tools', '#/calculators', '#/cmp', '#/prefs', '#/basket', '#/ingredients', '#/nova', '#/quiz', '#/label', '#/scan', '#/compare', '#/watch', '#/about', '#/team', '#/business', '#/list', '#/testers', '#/account', '#/categories'];
  for (const h of routes) {
    location.hash = h; await new Promise(r => setTimeout(r, 900));
    document.documentElement.dataset.theme = theme;
    await new Promise(r => setTimeout(r, 350));
    const seen = new Set();
    for (const e of document.querySelectorAll(menu ? '.main-nav *, nav *' : 'main *, footer *, .tabbar *')) {
      if (![...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) || !e.offsetParent) continue;
      if (e.closest('.skip-link, .visually-hidden, [disabled], .art, svg')) continue;
      const s = getComputedStyle(e), bg = bgOf(e); if (!bg || +s.opacity < 1) continue;
      const fg = over(px(s.color), bg), a = lum(fg), b = lum(bg), r = (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
      const size = parseFloat(s.fontSize), big = size >= 24 || (size >= 18.6 && +s.fontWeight >= 700);
      if (r < (big ? 3 : 4.5)) seen.add(`${e.tagName}.${String(e.className).slice(0, 30)} ${r.toFixed(1)} "${e.textContent.trim().slice(0, 18)}"`);
    }
    if (seen.size) out.push(h + ': ' + [...seen].slice(0, 7).join(' | '));
  }
  return out;
};
