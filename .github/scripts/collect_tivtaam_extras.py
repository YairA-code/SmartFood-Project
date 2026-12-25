#!/usr/bin/env python3
"""שמות מלאים ותמונות יצרן מטיב טעם אונליין, לפי ברקוד (רץ במחשב של הבעלים, בתוך האיסוף הלילי).

הבעיה: בקובצי המחירים של חלק מהרשתות השם נחתך אחרי 20 תווים ("מונסטר אנרג'י רוזי פ"), ולשליש מהמוצרים
אין תמונה. טיב טעם מציגה לכל מוצר את נתוני היצרן מ-GS1 ישראל: שם מלא ותמונה על רקע לבן.

מה נלקח, ובאילו תנאים:
  - תמונה: רק אם כתובת התמונה עצמה רשומה ב-GS1 על אותו ברקוד (/gs1-products/<חנות>/<גודל>/<ברקוד>-...),
    כמו בתמונות מויקטורי. כך אין אפשרות לשייך תמונה למוצר הלא נכון.
  - שם: רק אם לשם אצלנו יש סימן חיתוך, המוצר בטיב טעם רשום ב-GS1 על אותו ברקוד, והשם שם מכיל את רוב המילים
    של השם אצלנו וארוך ממנו.
  - בינתיים, לשם שנחתך ואין לו עדיין שם מלא, יורדת רק האות התלויה בסוף ("רוזי פ" נהיה "רוזי").
  - תיקונים ידניים (data/catalog/name-fixes.json) גוברים על הכול.
מכבד את robots.txt של טיב טעם: Crawl-delay של 4 שניות (כאן 5). כל ברקוד נבדק פעם ב-60 יום לכל היותר.

usage: collect_tivtaam_extras.py <repo> <seconds> [collect]
  seconds=0: רק החלת מה שכבר נאסף, בלי בקשות. collect: רק איסוף, בלי לגעת בקטלוג
"""
import datetime, glob, json, os, re, sys, time
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from quality import tidy_name, truncated_by

REPO = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else '.')
BUDGET = float(sys.argv[2]) if len(sys.argv) > 2 else 1800
STATE = os.path.expanduser('~/Tavitly-collector/state/tivtaam-extras.json')
DUPES = os.path.expanduser('~/Tavitly-collector/state/photo-dupes.json')
OUT = os.path.join(REPO, 'img', 'p')
CAT = os.path.join(REPO, 'data', 'catalog')
TODAY = datetime.date.today()
DELAY, RECHECK = 5, 60
GS1 = re.compile(r'/gs1-products/\d+/[^/]+/(\d{8,14})-')


API = 'https://www.tivtaam.co.il/v2/retailers/1062/branches/924/products'
UA = {'User-Agent': 'Mozilla/5.0 (compatible; Tavitly-catalog; +https://tavitly.co.il/)'}


def lookup(code):
    import urllib.parse, urllib.request
    f = urllib.parse.quote(json.dumps({'must': {'term': {'barcode': code}}}))
    with urllib.request.urlopen(urllib.request.Request(f'{API}?appId=4&filters={f}&from=0&size=3', headers=UA), timeout=30) as r:
        return (json.load(r) or {}).get('products') or []


def gs1_code(p):
    for img in [p.get('image') or {}] + list(p.get('images') or []):
        m = GS1.search(str((img or {}).get('url', '')))
        if m: return m.group(1).lstrip('0')
    return ''


def load(p, default):
    try: return json.load(open(p, encoding='utf-8'))
    except Exception: return default


def truncated(n):
    """שם שנראה חתוך: בדיוק 20 תווים (המגבלה בקובצי המחירים), או 19-26 תווים שנגמרים בשבר מילה"""
    n = str(n or '')
    if len(n) == 20: return True
    t = n.split()
    return 19 <= len(n) <= 26 and len(t) >= 2 and fragment(t)


def fragment(t):
    """המילה האחרונה היא שבר של 1-2 אותיות. אחרי מספר זו יחידה ("500 ג"), אחרת שבר ("חומוס אורגני ל")"""
    return bool(re.fullmatch(r'[א-ת]{1,2}', t[-1])) and not re.search(r'\d', t[-2])


DANGLING = {'עם', 'של', 'בטעם', 'בסגנון', 'במילוי', 'בתוספת', 'ובטעם', 'ללא', 'מ', 'ו', 'ב', 'ל', 'על', 'או', 'עד', '-', 'ומ', 'וב', 'בתוספת', 'מועשר'}


def vocabulary(names):
    """מילים שלמות מכל השמות במאגר (בלי השמות שנחתכו ב-20 תווים, ובלי המילה האחרונה שלהם)"""
    from collections import Counter
    v = Counter()
    for n in names:
        t = str(n or '').split()
        if len(n or '') == 20: t = t[:-1]
        v.update(w.strip('.,()"\'') for w in t)
    return v


def cut_word(t, vocab):
    """המילה האחרונה בשם של 20 תווים בדיוק נחתכה באמצע: היא לא מילה שמופיעה במאגר,
    אבל היא תחילת מילה שכן מופיעה ("ליט" מתוך "ליטר", "WHE" מתוך "WHEY")"""
    if not vocab or len(t) < 3: return False
    w = t[-1].strip('.,()"\'')
    if not w or vocab.get(w, 0) >= 2 or re.search(r'\d', w): return False
    if re.fullmatch(r'[A-Za-z]{1,4}', w): return True
    return bool(re.fullmatch(r'[א-ת]{1,6}', w)) and any(x.startswith(w) and len(x) > len(w) and c >= 3 for x, c in vocab.items() if x[:1] == w[:1])


def complete_word(w, vocab):
    """השלמה של מילה שנחתכה, רק כשיש תשובה ברורה: המילה הנפוצה ביותר במאגר שמתחילה בשבר,
    עם לפחות 3 הופעות ולפחות 80% מכל המילים שמתחילות בו ("קרוטונ" ← "קרוטונים", "ליט" ← "ליטר")"""
    cands = {x: c for x, c in vocab.items() if len(x) > len(w) and x.startswith(w) and c >= 2 and not re.search(r'\d', x)}
    if not cands: return ''
    best = max(cands, key=cands.get)
    return best if cands[best] >= 3 and cands[best] >= 0.8 * sum(cands.values()) else ''


def strip_tail(n, vocab=None):
    """מוריד את מה שנחתך בסוף, ואחריו מילות חיבור שנשארו תלויות ("עגבניות מרוסקות עם ב" -> "עגבניות מרוסקות").
    בשם של 20 תווים בדיוק גם מספר בלי יחידה בסוף נחתך כנראה באמצע ("ריקוטה 50" מתוך "500 גרם"), ומספר
    שגוי הוא הטעיה, ולכן הוא יורד. כך גם סוגר שנפתח ("(")"""
    t = n.split()
    if len(n) == 20 and cut_word(t, vocab):
        full = complete_word(t[-1].strip('.,()"\''), vocab)
        if full:
            t = t[:-1] + [full]
            while len(t) > 2 and t[-1].strip('-,.:;/(') in DANGLING: t = t[:-1]  # "משקה מוגז בטעם" ← "משקה מוגז"
            return ' '.join(t).rstrip(' -,.:;/(*')
    cut = len(t) >= 3 and (fragment(t) or t[-1] in ('(', '-', '*') or (len(n) == 20 and (re.fullmatch(r'[\d.,*]+', t[-1]) or cut_word(t, vocab))))
    if not cut: return n
    t = t[:-1]
    while len(t) > 2 and t[-1].strip('-,.:;/(') in DANGLING: t = t[:-1]
    return ' '.join(t).rstrip(' -,.:;/(*')


def words(s):
    s = re.sub(r'\d+([.,]\d+)?|ליטר|מ"ל|מל|גרם|גר|ק"ג|יח', ' ', str(s).lower().replace('-', ' ').replace("'", ''))
    return set(w for w in re.sub(r'[^֐-׿a-z ]', ' ', s).split() if len(w) > 1)


def better_name(cur, full):
    """השם המלא מטיב טעם מתאים לשם החתוך: רוב המילים השלמות של השם אצלנו מופיעות בו, והוא ארוך יותר"""
    full = tidy_name(str(full or '')).strip()[:120]
    if len(full) < len(cur) + 2: return ''
    a = words(strip_tail(cur)) if truncated(cur) else words(cur)
    if not a: return ''
    b = words(full)
    # המילה האחרונה בשם חתוך יכולה להיות חלקית ("ירוקמ"): מספיק שהיא תחילת מילה בשם המלא
    hit = sum(1 for w in a if w in b or any(x.startswith(w) for x in b))
    return full if hit / len(a) >= 0.6 else ''


def catalog():
    out = {}
    for f in glob.glob(os.path.join(CAT, 'c-*.json')):
        for e in json.load(open(f, encoding='utf-8')):
            if e.get('i'): out[e['c']] = e
    return out


def collect(budget):
    """שלב האיסוף: בקשה אחת לכל ברקוד, שם ותמונה נשמרים במטמון (state) ובתיקיית התמונות"""
    if budget <= 0: return
    from collect_images import square
    state = load(STATE, {})
    from collect_images import dupes
    bad = dupes()
    have_img = {os.path.basename(p)[:-5] for p in glob.glob(os.path.join(OUT, '*.webp'))}
    cat = catalog()
    def due(c):
        d = (state.get(c) or {}).get('d')
        try: return (TODAY - datetime.date.fromisoformat(d)).days >= RECHECK
        except Exception: return True
    queue = [c for c, e in cat.items() if due(c) and ((c not in have_img and c not in bad) or truncated(e.get('n')))]
    # קודם מוצרים בלי תמונה וגם עם שם חתוך, אחר כך בלי תמונה, ובסוף רק שם
    queue.sort(key=lambda c: (c in have_img, not truncated(cat[c].get('n')), not c.startswith('729'), c))
    start, stats, errors = time.time(), {'asked': 0, 'found': 0, 'names': 0, 'images': 0}, 0
    os.makedirs(OUT, exist_ok=True)
    print('tivtaam extras queue', len(queue), flush=True)
    for c in queue:
        if time.time() - start > budget: break
        stats['asked'] += 1
        try: prods = lookup(c)
        except Exception:
            errors += 1
            if errors >= 10: print('tivtaam extras: too many errors, stopping', flush=True); break
            time.sleep(DELAY * 3); continue
        finally: time.sleep(DELAY)
        rec = {'d': TODAY.isoformat()}
        p = next((x for x in prods if gs1_code(x) == c.lstrip('0')), None)
        if p:
            stats['found'] += 1
            full = str(((p.get('names') or {}).get('1') or {}).get('long') or '').strip()
            if full: rec['n'] = full[:160]; stats['names'] += 1
            if c not in have_img and c not in bad:
                for img in [p.get('image') or {}] + list(p.get('images') or []):
                    url = str((img or {}).get('url', ''))
                    m = GS1.search(url)
                    if not m or m.group(1).lstrip('0') != c.lstrip('0'): continue
                    url = url.replace('{{size}}', 'large').replace("{{extension||'jpg'}}", 'jpg')
                    try:
                        import urllib.request
                        with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=40) as r:
                            data = square(r.read())
                    except Exception:
                        data = None
                    if data:
                        open(os.path.join(OUT, f'{c}.webp'), 'wb').write(data); rec['img'] = 1; stats['images'] += 1
                        # גם למאגר התמונות הקבוע: ענף היום נבנה מחדש מ-main, והתמונות משוחזרות משם
                        keep = os.path.expanduser('~/Tavitly-collector/state/photos')
                        if os.path.isdir(keep): open(os.path.join(keep, f'{c}.webp'), 'wb').write(data)
                    break
        state[c] = rec
        if stats['asked'] % 50 == 0: json.dump(state, open(STATE, 'w', encoding='utf-8'), ensure_ascii=False)
    json.dump(state, open(STATE, 'w', encoding='utf-8'), ensure_ascii=False)
    print('tivtaam extras', stats, flush=True)


def apply_names():
    """שלב ההחלה: מעדכן שמות בקטלוג וב-names.json. מהיר, בלי בקשות, ואפשר להריץ שוב ושוב"""
    state = load(STATE, {})
    fixes = load(os.path.join(CAT, 'name-fixes.json'), {})
    fixes = {c: n for c, n in fixes.items() if not c.startswith('_')}
    new, changed = {}, 0
    vocab = vocabulary(e.get('n0') or e.get('n') for f in glob.glob(os.path.join(CAT, 'c-*.json')) for e in json.load(open(f, encoding='utf-8')))
    for f in glob.glob(os.path.join(CAT, 'c-*.json')):
        L = json.load(open(f, encoding='utf-8')); ch = False
        for e in L:
            cur = e.get('n', '')
            orig = e.get('n0') or cur  # השם המקורי מהרשת, לפני כל תיקון: כל ריצה מחשבת מחדש ממנו
            if e['c'] in fixes: n = fixes[e['c']]
            elif not truncated(orig) and tidy_name(orig) != orig and tidy_name(orig): n = tidy_name(orig)  # ניקוי של שם ישן
            elif truncated(orig):
                # שם מלא שכבר הגיע מרשת אחרת (חצי חינם, קובצי מחירים) נשאר; אחרת השם מטיב טעם, או הקיצוץ
                n = better_name(orig, (state.get(e['c']) or {}).get('n')) \
                    or (cur if cur != orig and truncated_by(orig, cur) else strip_tail(orig, vocab))
            else: n = cur
            if n != cur or ('n0' in e) != (n != orig):
                e['n'] = n
                if n != orig: e['n0'] = orig
                else: e.pop('n0', None)
                ch = True; changed += 1
            new[e['c']] = e['n']
        if ch: json.dump(L, open(f, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    nf = os.path.join(CAT, 'names.json')
    rows = load(nf, None)
    if rows:
        ch = 0
        for r in rows:
            if r[0] in new and r[1] != new[r[0]]: r[1] = new[r[0]]; ch += 1
        if ch: json.dump(rows, open(nf, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print('names changed now', changed, 'fixed in total', sum(1 for f in glob.glob(os.path.join(CAT, 'c-*.json')) for e in json.load(open(f, encoding='utf-8')) if 'n0' in e), flush=True)


if __name__ == '__main__':
    collect(BUDGET)
    if not (len(sys.argv) > 3 and sys.argv[3] == 'collect'): apply_names()
