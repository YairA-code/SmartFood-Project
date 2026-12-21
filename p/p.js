// דפי המוצר הסטטיים: המחיר הנמוך ביותר שמצאנו היום, וכפתור שמירה למעקב.
// המחיר נטען בדפדפן מאותם קבצים של האתר, כדי שהדף עצמו לא ישתנה כל יום.
// השמירה נכנסת לאותה רשימה של „המעקב שלי” באתר (localStorage באותו דומיין).
(function () {
  var CHAINS = { 'shufersal': 'שופרסל', 'carrefour': 'קרפור', 'hazi-hinam': 'חצי חינם', 'kingstore': 'קינג סטור', 'maayan2000': 'מעיין 2000', 'shuk-hayir': 'שוק העיר', 'zolvebegadol': 'זול ובגדול', 'ktshivuk': 'קי טי יבוא ושיווק', 'shefabirkathashem': 'שפע ברכת השם', 'superbareket': 'סופר ברקת', 'ramilevy': 'רמי לוי', 'osherad': 'אושר עד', 'tivtaam': 'טיב טעם', 'keshet': 'קשת טעמים', 'freshmarket': 'פרש מרקט', 'doralon': 'דור אלון', 'yohananof': 'יוחננוף' };
  var shekel = function (v) { return '₪' + Number(v).toFixed(2).replace(/\.00$/, ''); };
  var ddmm = function (d) { return d.split('-').slice(1).reverse().join('.'); };
  var el = function (tag, cls, text) { var x = document.createElement(tag); if (cls) x.className = cls; if (text != null) x.textContent = text; return x; };
  var getJSON = function (u) { return fetch(u, { credentials: 'omit' }).then(function (r) { return r.ok ? r.json() : null; }); };

  var slot = document.querySelector('[data-price-code]');
  if (slot && window.fetch) {
    var code = slot.getAttribute('data-price-code');
    getJSON('/data/prices/meta.json').then(function (meta) {
      if (!meta || !/^\d{4}-\d{2}-\d{2}$/.test(meta.date)) return;
      if ((Date.now() - new Date(meta.date + 'T00:00:00').getTime()) / 864e5 >= 7) return; // מחיר ישן לא מוצג
      return getJSON('/data/prices/p-' + code.slice(-2) + '.json').then(function (shard) {
        var rows = shard && shard[code];
        if (!rows || !rows.length) return;
        var best = rows[0], stores = rows.reduce(function (a, r) { return a + r[3]; }, 0);
        slot.textContent = '';
        slot.appendChild(el('h2', null, '🛒 כמה זה עולה'));
        var lead = el('p', 'price-lead');
        lead.appendChild(document.createTextNode(rows.length > 1 ? 'המחיר הנמוך ביותר שמצאנו: ' : 'ב' + (CHAINS[best[0]] || best[0]) + ': '));
        var b = el('strong', null, rows.length > 1 || best[1] === best[2] ? shekel(best[1]) : shekel(best[1]) + '–' + shekel(best[2])); b.dir = 'ltr'; lead.appendChild(b);
        if (rows.length > 1) lead.appendChild(document.createTextNode(' ב' + (CHAINS[best[0]] || best[0]) + ' (מתוך ' + rows.length + ' רשתות)'));
        slot.appendChild(lead);
        slot.appendChild(el('p', 'muted', 'המחירים הרגילים מקובצי המחירים שהרשתות מפרסמות לפי חוק, ב-' + stores + ' סניפים שנבדקו ב-' + ddmm(meta.date) + '. לא כל הסניפים והרשתות נבדקו, והמחיר בסניף שלכם עשוי להיות שונה. לא כולל מבצעים, הנחות מועדון או דמי משלוח.'));
        slot.hidden = false;
      });
    }).catch(function () {});
  }

  var KEY = 'tavitly-saved';
  var read = function () { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) { return []; } };
  var btn = document.querySelector('button[data-save]');
  if (btn) {
    var k = btn.getAttribute('data-save'), n = btn.getAttribute('data-name') || '';
    var paint = function () {
      var on = read().some(function (x) { return x && x.k === k; });
      btn.textContent = on ? '★ נשמר במעקב' : '☆ שמירה ומעקב מחיר';
      btn.setAttribute('aria-pressed', String(on));
      var link = document.getElementById('watch-link');
      if (link) link.hidden = !on;
    };
    btn.addEventListener('click', function () {
      var list = read().filter(function (x) { return x && x.k; });
      if (list.some(function (x) { return x.k === k; })) list = list.filter(function (x) { return x.k !== k; });
      else list = [{ k: k, n: n.slice(0, 120), at: Date.now() }].concat(list).slice(0, 200);
      try { localStorage.setItem(KEY, JSON.stringify(list)); } catch (e) {}
      paint();
    });
    btn.hidden = false;
    paint();
  }
})();
