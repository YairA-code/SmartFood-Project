// ============================================================
// Tavitly — הכנת צילום של תווית לקריאה: איזון תאורה, יישור שורות עקומות (בקבוק, שקית מקומטת),
// וחיתוך של הטור שבו רשימת הרכיבים בלבד. חישוב טהור על מערכים, בלי ספריות.
// נבדק על צילומי לקוחות אמיתיים (1.1.2027): בלי זה הקריאה החזירה רצף אותיות חסר פשר.
// ============================================================

export function grayOf(ctx, w, h) { const d = ctx.getImageData(0, 0, w, h).data, g = new Float32Array(w * h); for (let i = 0; i < g.length; i++) g[i] = .299 * d[i * 4] + .587 * d[i * 4 + 1] + .114 * d[i * 4 + 2]; return g; }
function boxBlur(g, w, h, r) {
  const t = new Float32Array(g.length), o = new Float32Array(g.length);
  for (let y = 0; y < h; y++) { let s = 0, n = 0; for (let x = -r; x < w; x++) { if (x + r < w) { s += g[y * w + x + r]; n++; } if (x - r - 1 >= 0) { s -= g[y * w + x - r - 1]; n--; } if (x >= 0) t[y * w + x] = s / n; } }
  for (let x = 0; x < w; x++) { let s = 0, n = 0; for (let y = -r; y < h; y++) { if (y + r < h) { s += t[(y + r) * w + x]; n++; } if (y - r - 1 >= 0) { s -= t[(y - r - 1) * w + x]; n--; } if (y >= 0) o[y * w + x] = s / n; } }
  return o;
}
// נרמול תאורה: כל פיקסל ביחס לסביבה שלו, וקוטביות לפי המיעוט (האותיות תופסות פחות שטח מהרקע)
export function normalize(g, w, h, px, box) {
  const r = Math.round(px * 1.1), m = boxBlur(g, w, h, r), q = new Float32Array(g.length);
  for (let i = 0; i < g.length; i++) q[i] = (g[i] - m[i]) ** 2;
  const v = boxBlur(q, w, h, r); let sk = 0, n = 0;
  const [bx0, by0, bx1, by1] = box || [0, 0, w, h];
  for (let y = Math.max(0, by0 | 0); y < Math.min(h, by1); y += 2) for (let x = Math.max(0, bx0 | 0); x < Math.min(w, bx1); x += 2) { const i = y * w + x, sd = Math.sqrt(v[i]) + 4; sk += ((g[i] - m[i]) / sd) ** 3; n++; }
  const inv = sk > 0; // בהיר על כהה
  const ink = new Float32Array(g.length);
  for (let i = 0; i < g.length; i++) { const sd = Math.sqrt(v[i]); ink[i] = Math.max(0, Math.min(1, ((inv ? g[i] - m[i] : m[i] - g[i]) / (sd + 9) + .25) / 1.9)); }
  return { ink, inv };
}
// שדה הזזה אנכי: רצועות אנכיות, וקורלציה של פרופיל השורות בין רצועה לשכנתה
export function flow(ink, w, h, px) {
  const sw = Math.max(8, Math.round(px * 1.5)), ns = Math.ceil(w / sw), wy = Math.round(px * 3.2), ny = Math.max(2, Math.ceil(h / (px * 2))), R = Math.round(px * .42);
  const prof = Array.from({ length: ns }, (_, s) => { const p = new Float32Array(h); for (let y = 0; y < h; y++) { let a = 0; for (let x = s * sw; x < Math.min(w, (s + 1) * sw); x++) a += Math.max(0, ink[y * w + x] - .3); p[y] = a; } return p; });
  const step = []; // step[s][k] = הזזה בין s ל-s+1 סביב גובה k
  for (let s = 0; s + 1 < ns; s++) {
    const a = prof[s], b = prof[s + 1], row = [];
    for (let k = 0; k < ny; k++) {
      const c = Math.round((k + .5) * h / ny), y0 = Math.max(R, c - wy), y1 = Math.min(h - R, c + wy); let best = -2, bd = 0, cs = [], ma = 0, mb = 0;
      for (let y = y0; y < y1; y++) { ma += a[y]; mb += b[y]; } ma /= y1 - y0; mb /= y1 - y0;
      for (let d = -R; d <= R; d++) { let ab = 0, aa = 1, bb = 1; for (let y = y0; y < y1; y++) { const p = a[y] - ma, q = b[y + d] - mb; ab += p * q; aa += p * p; bb += q * q; } const c2 = ab / Math.sqrt(aa * bb) - Math.abs(d) * .002; cs.push(c2); if (c2 > best) { best = c2; bd = d; } }
      row.push([bd, Math.max(0, best - .25)]);
    }
    step.push(row);
  }
  // החלקה: ממוצע משוקלל עם השכנים
  const sm = step.map((row, s) => row.map((_, k) => { let a = 0, b = .05; for (let i = -2; i <= 2; i++) for (let j = -1; j <= 1; j++) { const e = step[s + i]?.[k + j]; if (e) { const wt = e[1] * (3 - Math.abs(i)) * (2 - Math.abs(j)); a += e[0] * wt; b += wt; } } return a / b; }));
  return { sm, sw, ns, ny };
}
export function dewarp(ink, w, h, px, ax) {
  const f = flow(ink, w, h, px), s0 = Math.min(f.ns - 1, Math.max(0, Math.floor(ax / f.sw)));
  const at = (s, y) => { if (s < 0 || s >= f.sm.length) return 0; const k = Math.max(0, Math.min(f.ny - 1, y / h * f.ny - .5)), k0 = Math.floor(k), t = k - k0; return f.sm[s][k0] * (1 - t) + f.sm[s][Math.min(f.ny - 1, k0 + 1)] * t; };
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const ys = new Float32Array(f.ns); ys[s0] = y;
    for (let s = s0; s + 1 < f.ns; s++) ys[s + 1] = ys[s] + at(s, ys[s]);
    for (let s = s0; s > 0; s--) ys[s - 1] = ys[s] - at(s - 1, ys[s]);
    for (let x = 0; x < w; x++) { const p = Math.max(0, Math.min(f.ns - 1, x / f.sw - .5)), i = Math.floor(p), t = p - i, sy = ys[i] * (1 - t) + ys[Math.min(f.ns - 1, i + 1)] * t, j = Math.floor(sy), u = sy - j; if (j >= 0 && j + 1 < h) out[y * w + x] = ink[j * w + x] * (1 - u) + ink[(j + 1) * w + x] * u; }
  }
  return out;
}

// מתוך תמונת הדיו המיושרת: שורות הרשימה בלבד (x0,x1,y0,y1 לכל שורה)
export function column(ink, w, h, px, a) { // a = [x0,y0,x1,y1] של "רכיבים" בתמונה הזו
  const T = .45, on = (x, y) => ink[y * w + x] > T;
  // קו אנכי: רצף דיו גבוה משורה וחצי. מוחקים אותו, והוא גבול של הטור. סובלים הטיה קלה
  const clean = Float32Array.from(ink), hbar = new Float32Array(h);
  // קו בודד ולא אותיות שנגעו זו בזו: משני צדדיו כמעט אין דיו
  const lone = (x, y0, y1) => { const e = Math.round(px * .3); let l = 0, r = 0; for (let y = y0; y < y1; y++) { if (x - e < 0 || on(x - e, y)) l++; if (x + e >= w || on(x + e, y)) r++; } return Math.min(l, r) < (y1 - y0) * .3 && l + r < (y1 - y0) * .9; };
  for (let x = 1; x < w - 1; x++) { let run = 0; for (let y = 0; y <= h; y++) { const o = y < h && (on(x, y) || on(x - 1, y) || on(x + 1, y)); if (o) run++; else { if (run > px * 3.2 && lone(x, y - run, y)) { for (let q = y - run; q < y; q++) for (let z = Math.max(0, x - 2); z <= Math.min(w - 1, x + 2); z++) clean[q * w + z] = -1; } run = 0; } } }
  for (let y = 1; y < h - 1; y++) { let run = 0; for (let x = 0; x <= w; x++) { const o = x < w && (on(x, y) || on(x, y - 1) || on(x, y + 1)); if (o) run++; else { if (run > px * 7 && x > a[0] - px * 6) hbar[y] = Math.max(hbar[y], run); run = 0; } } }
  const ink2 = (x, y) => Math.max(0, clean[y * w + x]);
  // הולכים מהעוגן שמאלה/ימינה בתוך שורה: עוצרים ברווח רחב או בקו
  const walk = (x, y0, y1, dir, gap) => { let last = x, e = 0; for (let i = x; i >= 0 && i < w; i += dir) { let s = 0, b = 0; for (let y = y0; y < y1; y++) { const v = clean[y * w + i]; if (v < 0) b++; else if (v > .62) s++; } if (b > (y1 - y0) * .6) break; if (s >= 2) { last = i; e = 0; } else if (++e > gap) break; } return last; };
  const right = walk(a[2] - 2, a[1], a[3], 1, px * .5);
  // פרופיל שורות לפי החלק הימני של הטור
  const lx = Math.max(0, Math.round(right - px * 6)), prof = new Float32Array(h);
  for (let y = 0; y < h; y++) { let s = 0; for (let x = lx; x <= Math.min(w - 1, right + 2); x++) if (ink2(x, y) > T) s++; prof[y] = s; }
  const sm = prof.map((_, y) => { let s = 0, n = 0; for (let d = -2; d <= 2; d++) if (y + d >= 0 && y + d < h) { s += prof[y + d]; n++; } return s / n; });
  const ac = Math.round((a[1] + a[3]) / 2), lines = [];
  // גובה שורה: אוטוקורלציה סביב העוגן ומטה
  let pitch = 0, best = -1; const span = sm.slice(a[1], Math.min(h, a[1] + px * 9 | 0)), mean = span.reduce((p, c) => p + c, 0) / span.length;
  for (let d = Math.round(px * 1.0); d < px * 2.3; d++) { let s = 0, n = 0; for (let y = 0; y + d < span.length; y++) { s += (span[y] - mean) * (span[y + d] - mean); n++; } s /= n; if (s > best * 1.08) { best = s; pitch = d; } }
  let c = ac;
  for (let i = 0; i < 40; i++) {
    if (i) { // מרכז השורה הבאה: המקום עם הכי הרבה דיו בחלון של pitch
      let b = -1, bc = 0; for (let y = Math.round(c + pitch * .7); y < Math.min(h - px * .5, c + pitch * 1.4); y++) { let s = 0; for (let d = -Math.round(px * .42); d <= px * .42; d++) s += sm[y + d] || 0; if (s > b * 1.0001) { b = s; bc = y; } }
      if (bc === 0) break; let hb = 0; for (let y = Math.round(c + px * .5); y < bc; y++) hb = Math.max(hb, hbar[y]); if (hb) break;
      const y0 = Math.round(bc - px * .5), y1 = Math.round(bc + px * .5); let s = 0; for (let y = y0; y < y1; y++) s += prof[y]; if (s < px * px * .22) break;
      c = bc;
    }
    lines.push(c);
  }
  const rows = lines.map((c) => { const y0 = Math.max(0, Math.round(c - px * .5)), y1 = Math.min(h, Math.round(c + px * .5)); const s = Math.round(right - px * 2), r = walk(s, y0, y1, 1, px * .9), l = walk(s, y0, y1, -1, px * 1.5); return [l, r, c]; });
  const ls = rows.map(r => r[0]).sort((p, q) => p - q), lim = ls[Math.floor(ls.length * .2)] - px * .5;
  for (const r of rows) r[0] = Math.max(r[0], lim);
  return { rows, right, pitch, clean };
}
