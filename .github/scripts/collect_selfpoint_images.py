#!/usr/bin/env python3
"""תמונות יצרן (GS1 ישראל) למוצרים שמוצגים באתר בלי תמונה, מארבע רשתות על הפלטפורמה של Self-Point (Stor.ai).

טיב טעם, סופר יודה, סופר דוש ופרש מרקט בנויות על אותה פלטפורמה, עם אותו ממשק ציבורי לחיפוש לפי ברקוד
(/v2/retailers/<רשת>/products), בלי הרשמה ובלי כניסה לחשבון. robots.txt של כולן זהה: Crawl-delay של 4
שניות (כאן 5 לכל אתר), ונתיב /v2 לא חסום. כשאתר מחזיר משהו שאינו JSON (למשל דף בדיקת בוטים), לא מנסים
לעקוף: האתר יוצא מהריצה.

מה נשמר, ובאילו תנאים (אותו כלל כמו בויקטורי ובטיב טעם):
  1. המוצר שהרשת מחזירה רשום על אותו ברקוד בדיוק (שדה barcode).
  2. כתובת התמונה היא של מאגר GS1 בפלטפורמה (/gs1-products/<רשת>/<גודל>/<ברקוד>-... או <ברקוד>.jpg),
     והברקוד בכתובת זהה לברקוד שלנו. תמונה שהרשת העלתה בעצמה (product-images) לא נשמרת.
  3. התמונה עוברת את square() מ-collect_images.py (320×320 על רקע לבן). תמונה גבוהה וצרה (בקבוק,
     185×600) מקבלת קודם שוליים לבנים עד ריבוע, כי square() פוסלת צד קצר מ-200 פיקסלים.
  4. ברקוד ב-photo-dupes.json לא מקבל תמונה. תמונה זהה על שני ברקודים יורדת משניהם בשלב mark של
     collect_images.py, שרץ אחרי הסקריפט הזה.

נשאלים רק מוצרים עם רכיבים ובלי img/p/<ברקוד>.webp. כל ברקוד נבדק שוב רק אחרי 30 יום
(~/Tavitly-collector/state/selfpoint-images.json). קודם ברקודים שאינם 7296073 (שם נמצאו כמעט כל ההתאמות).

usage: collect_selfpoint_images.py <repo> <seconds>
"""
import datetime, glob, io, json, os, re, sys, time, urllib.parse, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from PIL import Image
from collect_images import square, dupes

REPO = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else '.')
BUDGET = float(sys.argv[2]) if len(sys.argv) > 2 else 900
STATE = os.environ.get('SELFPOINT_STATE') or os.path.expanduser('~/Tavitly-collector/state/selfpoint-images.json')
OUT = os.path.join(REPO, 'img', 'p')
TODAY = datetime.date.today()
DELAY, RECHECK = 5, 30
UA = {'User-Agent': 'Mozilla/5.0 (compatible; Tavitly-catalog; +https://tavitly.co.il/)', 'Accept': 'application/json'}
# לפי שיעור ההתאמות במדגם (19.12.2026, 20 ברקודים בלי תמונה): טיב טעם 6, סופר יודה 3, סופר דוש 1, פרש מרקט 0
SITES = [('www.tivtaam.co.il', 1062), ('www.yuda.co.il', 1492), ('www.superdosh.co.il', 1582), ('www.freshmarket.co.il', 1522)]
GS1 = re.compile(r'/gs1-products/\d+/[^/]+/(\d{8,14})(?=[-.])')


def load(p, default):
    try: return json.load(open(p, encoding='utf-8'))
    except Exception: return default


def lookup(dom, rid, code):
    f = urllib.parse.quote(json.dumps({'must': {'term': {'barcode': code}}}))
    url = f'https://{dom}/v2/retailers/{rid}/products?appId=4&filters={f}&from=0&size=3'
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30) as r:
        return (json.load(r) or {}).get('products') or []  # לא JSON: ValueError, והאתר יוצא מהריצה


def gs1_url(p, code):
    """כתובת תמונת GS1 של המוצר, רק אם המוצר והתמונה רשומים על הברקוד שלנו"""
    if str(p.get('barcode', '')).lstrip('0') != code.lstrip('0'): return None
    for img in [p.get('image') or {}] + list(p.get('images') or []):
        url = str((img or {}).get('url', ''))
        m = GS1.search(url)
        if m and m.group(1).lstrip('0') == code.lstrip('0'):
            url = url.replace('{{size}}', 'large').replace("{{extension||'jpg'}}", 'jpg')
            # אותו קובץ באחסון של הפלטפורמה (העותק ב-storage.googleapis.com מחזיר 403)
            return url.replace('https://storage.googleapis.com/sp-public/', 'https://public-cdn-prd.self-point.com/')
    return None


def to_webp(raw):
    im = Image.open(io.BytesIO(raw))
    if max(im.size) < 400: return None  # תמונה קטנה מדי
    if min(im.size) < 200:
        # בקבוק גבוה וצר: שוליים לבנים עד ריבוע, ואז square() כרגיל (היא חותכת את השוליים ממילא)
        if im.mode in ('RGBA', 'LA', 'P'):
            im = im.convert('RGBA'); bg = Image.new('RGBA', im.size, (255, 255, 255, 255)); bg.alpha_composite(im); im = bg
        im = im.convert('RGB'); side = max(im.size)
        canvas = Image.new('RGB', (side, side), (255, 255, 255))
        canvas.paste(im, ((side - im.width) // 2, (side - im.height) // 2))
        buf = io.BytesIO(); canvas.save(buf, 'PNG'); raw = buf.getvalue()
    return square(raw)


def main():
    start = time.time()
    state, bad = load(STATE, {}), dupes()
    os.makedirs(OUT, exist_ok=True)
    have = {os.path.basename(p)[:-5] for p in glob.glob(os.path.join(OUT, '*.webp'))}
    want = set()
    for f in glob.glob(os.path.join(REPO, 'data', 'catalog', 'c-*.json')):
        for e in json.load(open(f, encoding='utf-8')):
            if e.get('i'): want.add(e['c'])
    def due(c):
        try: return (TODAY - datetime.date.fromisoformat(state.get(c, ''))).days >= RECHECK
        except Exception: return True
    # כתובות תמונה שכבר נראו בסריקת הקטלוגים (collect_catalog_walk.py): הורדה ישירה, בלי לשאול שוב על הברקוד
    known = {}
    for f in glob.glob(os.path.join(os.path.dirname(STATE), 'walk-*-photos.json')):
        for c, u in load(f, {}).items(): known.setdefault(c, []).append(u)
    queue = sorted((c for c in want if c not in have and c not in bad and (due(c) or c in known and 'walk:' + c not in state)),
                   key=lambda c: (c not in known, c.startswith('7296073'), not c.startswith('729'), c))
    print('selfpoint images queue', len(queue), flush=True)
    last = {dom: 0.0 for dom, _ in SITES}
    off, errors = set(), {dom: 0 for dom, _ in SITES}
    stats = {'asked': 0, 'requests': 0, 'saved': 0, 'rejected': 0}
    for c in queue:
        if time.time() - start > BUDGET or len(off) == len(SITES): break
        stats['asked'] += 1
        # קודם מאגר התמונות של רמי לוי: הברקוד הוא חלק מהכתובת, ולכן התמונה תמיד של אותו ברקוד
        try:
            with urllib.request.urlopen(urllib.request.Request(f'https://img.rami-levy.co.il/product/{c}/large.jpg', headers={'User-Agent': UA['User-Agent']}), timeout=20) as r:
                data = to_webp(r.read())
        except Exception:
            data = None
        time.sleep(1)
        if data:
            open(os.path.join(OUT, f'{c}.webp'), 'wb').write(data); stats['saved'] += 1
            state[c] = TODAY.isoformat(); print('ramilevy photo', c, flush=True)
            continue
        for url in known.get(c, []):
            time.sleep(1)
            try:
                with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': UA['User-Agent']}), timeout=40) as r:
                    data = to_webp(r.read())
            except Exception:
                data = None
            if data: break
        if c in known: state['walk:' + c] = TODAY.isoformat()
        if data:
            open(os.path.join(OUT, f'{c}.webp'), 'wb').write(data); stats['saved'] += 1
            state[c] = TODAY.isoformat(); print('walk photo', c, flush=True)
            continue
        if not due(c): continue
        for dom, rid in SITES:
            if dom in off: continue
            wait = last[dom] + DELAY - time.time()
            if wait > 0: time.sleep(wait)
            last[dom] = time.time(); stats['requests'] += 1
            try:
                prods = lookup(dom, rid, c); errors[dom] = 0
            except ValueError:
                print('selfpoint: not JSON from', dom, '(bot check?), skipping it this run', flush=True); off.add(dom); continue
            except Exception:
                errors[dom] += 1
                if errors[dom] >= 5: print('selfpoint: too many errors from', dom, flush=True); off.add(dom)
                continue
            url = next((u for u in (gs1_url(p, c) for p in prods) if u), None)
            if not url: continue
            try:
                with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': UA['User-Agent']}), timeout=40) as r:
                    data = to_webp(r.read())
            except Exception:
                data = None
            if not data: stats['rejected'] += 1; continue
            open(os.path.join(OUT, f'{c}.webp'), 'wb').write(data); stats['saved'] += 1
            print('selfpoint photo', c, dom, flush=True)
            break
        state[c] = TODAY.isoformat()
        if stats['asked'] % 25 == 0: json.dump(state, open(STATE, 'w', encoding='utf-8'))
    json.dump(state, open(STATE, 'w', encoding='utf-8'))
    print('selfpoint images', stats, flush=True)


if __name__ == '__main__':
    main()
