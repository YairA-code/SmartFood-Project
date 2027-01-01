#!/usr/bin/env python3
"""תמונות מוצר על רקע לבן (תמונות היצרן מקטלוג GS1) מדפי המוצר של ויקטורי אונליין.

שימוש: collect_images.py <repo> [שניות_תקציב]
- עובר על מפת האתר של ויקטורי (robots.txt מתיר), בקצב איטי.
- תמונה נשמרת רק אם הברקוד בדף (gtin) הוא מוצר עם רכיבים אצלנו, וגם הברקוד מופיע בכתובת התמונה עצמה
  (/gs1/<ברקוד>/...). כך אין אפשרות לשייך תמונה למוצר הלא נכון.
- התמונה מוקטנת ל-320×320 על רקע לבן ונשמרת ב-img/p/<ברקוד>.webp; בקטלוג מסומן ph=1.
"""
import datetime, glob, io, json, os, re, sys, time, urllib.parse, urllib.request
from PIL import Image, ImageChops

REPO = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else '.')
try: BUDGET = float(sys.argv[2]) if len(sys.argv) > 2 and sys.argv[2] != 'mark' else 6 * 3600
except ValueError: BUDGET = 6 * 3600  # כשמייבאים את הקובץ מסקריפט אחר
STATE = os.path.expanduser('~/Tavitly-collector/state/images-victory.json')
OUT = os.path.join(REPO, 'img', 'p')
UA = {'User-Agent': 'Mozilla/5.0 (compatible; Tavitly-ingredients; +https://tavitly.co.il/)'}
SITEMAP = 'https://www.victoryonline.co.il/sitemap/products.xml'
DELAY = 2.5
SIZE = 320
DUPES = os.path.expanduser('~/Tavitly-collector/state/photo-dupes.json')  # ברקודים שהתמונה שלהם הייתה כפולה


def review():
    # תמונות שנבדקו בעין: photo-review.json
    try: r = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'photo-review.json'), encoding='utf-8'))
    except Exception: r = {}
    return set(r.get('ok', [])), set(r.get('bad', {}))


def dupes():
    ok, wrong = review()
    try: return (set(json.load(open(DUPES, encoding='utf-8'))) - ok) | wrong
    except Exception: return wrong
TODAY = datetime.date.today().isoformat()
start = time.time()


def get(url, binary=False):
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=40) as r:
            b = r.read()
            return r.status, b if binary else b.decode('utf-8', 'replace')
    except Exception:
        return 0, b'' if binary else ''


def product(page):
    for m in re.finditer(r'<script type="application/ld\+json">(.*?)</script>', page, re.S):
        try: d = json.loads(m.group(1))
        except Exception: continue
        if isinstance(d, dict) and d.get('@type') == 'Product':
            code = str(d.get('gtin') or d.get('sku') or '').strip().lstrip('0')
            imgs = d.get('image') or []
            if isinstance(imgs, str): imgs = [imgs]
            return code, [str(u) for u in imgs]
    return '', []


def square(raw):
    im = Image.open(io.BytesIO(raw))
    if im.width < 200 or im.height < 200: return None
    if im.mode in ('RGBA', 'LA', 'P'):
        im = im.convert('RGBA')
        bg = Image.new('RGBA', im.size, (255, 255, 255, 255)); bg.alpha_composite(im); im = bg
    im = im.convert('RGB')
    # חיתוך שוליים לבנים, ואז מרווח אחיד סביב המוצר
    diff = ImageChops.difference(im, Image.new('RGB', im.size, (255, 255, 255))).convert('L').point(lambda v: 255 if v > 18 else 0)
    box = diff.getbbox()
    if not box: return None
    w, h = box[2] - box[0], box[3] - box[1]
    if w * h < 0.02 * im.width * im.height: return None  # כמעט ריק
    im = im.crop(box)
    side = int(max(w, h) * 1.12)
    canvas = Image.new('RGB', (side, side), (255, 255, 255))
    canvas.paste(im, ((side - w) // 2, (side - h) // 2))
    canvas = canvas.resize((SIZE, SIZE), Image.LANCZOS)
    buf = io.BytesIO(); canvas.save(buf, 'WEBP', quality=78, method=6)
    return buf.getvalue()


def load_catalog():
    want, slugs = set(), set()
    for f in glob.glob(os.path.join(REPO, 'data', 'catalog', 'c-*.json')):
        for e in json.load(open(f, encoding='utf-8')):
            if e.get('i'):
                want.add(e['c'])
                if e.get('u') and not str(e['u']).isdigit(): slugs.add(str(e['u']))
    return want, slugs


def drop_duplicates():
    # אותה תמונה בדיוק על שני ברקודים שונים (למשל שני טעמים שקיבלו את אותה תמונה): לא ידוע איזה מהם נכון,
    # ולכן התמונה יורדת משניהם והם מקבלים איור
    import hashlib
    seen = {}
    for p in sorted(glob.glob(os.path.join(OUT, '*.webp'))):
        try:
            im = Image.open(p).convert('RGB').resize((32, 32))
            key = hashlib.md5(bytes(v >> 4 for v in im.tobytes())).hexdigest()
        except Exception:
            continue
        seen.setdefault(key, []).append(p)
    bad, ok = dupes(), review()[0]
    for ps in seen.values():
        if len(ps) > 1:
            for p in ps:
                c = os.path.basename(p)[:-5]
                if c not in ok: os.remove(p); bad.add(c)
    try: json.dump(sorted(bad), open(DUPES, 'w', encoding='utf-8'))
    except Exception: pass
    return len(bad)


def mark_catalog():
    print('duplicate photos removed', drop_duplicates())
    # תמונה שנפסלה בעין (photo-review.json) יורדת תמיד, גם כשהיא חוזרת מהעותק המקומי של האוסף (state/photos)
    for c in review()[1]:
        p = os.path.join(OUT, f'{c}.webp')
        if os.path.exists(p): os.remove(p); print('rejected photo removed', c)
    have = {os.path.basename(p)[:-5] for p in glob.glob(os.path.join(OUT, '*.webp'))}
    n = 0
    for f in glob.glob(os.path.join(REPO, 'data', 'catalog', 'c-*.json')):
        L = json.load(open(f, encoding='utf-8')); ch = False
        for e in L:
            on = e['c'] in have
            if on and e.get('ph') != 1: e['ph'] = 1; ch = True
            elif not on and 'ph' in e: e.pop('ph'); ch = True
            n += on
        if ch: json.dump(L, open(f, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    # גם החיפוש באתר (names.json: 2 = רכיבים ותמונה) צריך לדעת על התמונות
    nf = os.path.join(REPO, 'data', 'catalog', 'names.json')
    try: rows = json.load(open(nf, encoding='utf-8'))
    except Exception: rows = None
    if rows:
        ch = False
        for r in rows:
            want = (2 if r[0] in have else 1) if r[3] else 0
            if r[3] != want: r[3] = want; ch = True
        if ch: json.dump(rows, open(nf, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    return n


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    if len(sys.argv) > 2 and sys.argv[2] == 'mark':
        print('marked', mark_catalog()); sys.exit(0)
    want, slugs = load_catalog()
    bad = dupes()
    try: state = json.load(open(STATE, encoding='utf-8'))
    except Exception: state = {}
    st, xml = get(SITEMAP)
    urls = re.findall(r'<loc>([^<]+)</loc>', xml) if st == 200 else []
    todo = [u for u in urls if u not in state]
    # קודם דפים של מוצרים שכבר אצלנו
    todo.sort(key=lambda u: urllib.parse.urlparse(u).path.split('/product/', 1)[-1] not in slugs)
    print('sitemap', st, len(urls), 'to check', len(todo), flush=True)
    pages = saved = 0
    for u in todo:
        if time.time() - start > BUDGET: break
        status, page = get(u)
        pages += 1
        time.sleep(DELAY)
        if pages % 50 == 0:
            print('pages', pages, 'saved', saved, flush=True)
            json.dump(state, open(STATE, 'w', encoding='utf-8'))
        if status != 200: continue
        code, imgs = product(page)
        state[u] = TODAY
        if not code or code not in want or code in bad: continue
        dest = os.path.join(OUT, code + '.webp')
        # רק תמונת היצרן מקטלוג GS1 (הברקוד בכתובת התמונה). תמונה שהרשת העלתה בעצמה עלולה להיות של טעם אחר,
        # ולכן לא נשמרת, ותמונה קיימת שאין לה אישור כזה נמחקת
        img = next((i for i in imgs if f'/gs1/{code}/' in i or f'/gs1/{code.zfill(13)}/' in i), None)
        if not img:
            if os.path.exists(dest): os.remove(dest)
            continue
        if os.path.exists(dest): continue
        if not img: continue
        s2, raw = get(img, binary=True)
        time.sleep(1)
        if s2 != 200 or not raw: continue
        try: out = square(raw)
        except Exception: out = None
        if not out: continue
        open(dest, 'wb').write(out)
        saved += 1
    json.dump(state, open(STATE, 'w', encoding='utf-8'))
    print(f'victory images: pages={pages} saved={saved} total={len(glob.glob(os.path.join(OUT, "*.webp")))}', flush=True)
