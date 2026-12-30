"""איסוף יומי של רשימות רכיבים משופרסל אונליין למאגר המורחב.

מכבד את robots.txt של שופרסל: דף אחד כל 10 שניות, רק בין 04:00 ל-08:45 UTC.
לכל מוצר במאגר שאין לו רשימת רכיבים: מנסה את דף המוצר לפי הברקוד, ושומר את
רשימת הרכיבים עם קישור למקור, רק אחרי שלוש בדיקות אמינות:
  1. זהות: שם המוצר בדף שופרסל תואם לשם בקובץ המחירים (אותו ברקוד, אותו מוצר).
  2. צורה: עברית קריאה שנראית כמו רשימת רכיבים, בלי טבלה תזונתית או טקסט שיווקי.
  3. אורך סביר.
אם בשופרסל אין רשימה, נבדק Open Food Facts (רישיון ODbL) עם אותן בדיקות.
מוצר שאין לו רכיבים בשום מקור מסומן, ונבדק שוב רק אחרי 30 יום.
רשימות שנאספו מתרעננות כל 60 יום.

usage: python3 collect_shufersal.py <catalog-dir> [max-minutes]
"""
import gzip, json, os, re, sys, time, html, glob, datetime, urllib.request, urllib.parse

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from popularity import load_popularity
from quality import LIKELY_SINGLE

cat = sys.argv[1]
budget = float(sys.argv[2]) * 60 if len(sys.argv) > 2 else None
UA = {'User-Agent': 'Mozilla/5.0 (compatible; Tavitly-ingredients; +https://tavitly.co.il/)'}
OFF_UA = {'User-Agent': 'Tavitly/1.0 (open food label site; ingredient lookup)'}
TODAY = datetime.date.today()
start = time.time()

def allowed():
    if budget is not None and time.time() - start > budget: return False
    n = datetime.datetime.now(datetime.timezone.utc)
    return (4, 0) <= (n.hour, n.minute) < (8, 40)

STATUS = {}
PAGES = {}     # מה חזר בפועל: דף מוצר, הפניה (המוצר לא באתר), או משהו אחר
SAMPLES = []

def kind_of(page, final):
    if 'componentsText' in page or 'nutritionListTitle' in page: return 'product-with-info'
    if '/p/P_' in final: return 'product-no-info'
    if '/p/' not in final: return 'redirected'
    return 'other'

def get(url):
    st = _get(url); STATUS[st[0]] = STATUS.get(st[0], 0) + 1
    return st

def _get(url):
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30) as r:
            return r.status, r.read().decode('utf-8', 'replace'), r.geturl()
    except urllib.error.HTTPError as e:
        return e.code, '', url
    except Exception:
        return 0, '', url

# תמונת היצרן מדף המוצר שכבר נטען (בלי בקשת דף נוספת). נשמרת רק כשהברקוד עצמו מופיע בשם הקובץ,
# כדי שלא תיכנס תמונה של מוצר אחר. עד MAX_IMAGES בריצה, ורק למוצר שאין לו עדיין תמונה.
IMG_DIR = os.path.join(cat, '..', '..', 'img', 'p')
MAX_IMAGES = 600
IMAGES = {'saved': 0, 'no-match': 0, 'failed': 0}
# מוצרים שביקרנו בדף שלהם רק בשביל תמונה (במחשב של הבעלים): כל מוצר פעם ב-30 יום לכל היותר
PHOTO_TRIED_PATH = os.path.expanduser('~/Tavitly-collector/state/shufersal-photo-tried.json')
try: PHOTO_TRIED = json.load(open(PHOTO_TRIED_PATH, encoding='utf-8'))
except Exception: PHOTO_TRIED = {}
IMG_SAMPLES = []
try:
    from collect_images import dupes, square
    BAD = dupes()
except Exception:
    square = None; BAD = set()

def photo(page, code, c):
    if square is None or IMAGES['saved'] >= MAX_IMAGES or c in BAD: return
    out = os.path.join(IMG_DIR, c + '.webp')
    if os.path.exists(out): return
    urls = [html.unescape(u) for u in re.findall(r'https?://[^"\'\s<>()]+?\.(?:png|jpe?g|webp)', page)]
    urls = [u for u in urls if 'product_images' in u or 'cloudinary' in u]
    if len(IMG_SAMPLES) < 3 and urls: IMG_SAMPLES.append((c, urls[0][:140]))
    good = [u for u in urls if re.search(rf'(?<![0-9]){code}(?![0-9])', u.rsplit('/', 1)[-1])]
    if not good: IMAGES['no-match'] += 1; return
    good.sort(key=lambda u: (0 if re.search(r'zoom|large|_Z_|_L_', u) else 1, len(u)))
    # בדף המוצר יש לפעמים רק התמונה הבינונית (180 פיקסלים, קטנה מדי). אותו קובץ קיים גם בגדול:
    # products_medium/XXX_M_P_<ברקוד>_1.png -> products_zoom/XXX_Z_P_<ברקוד>_1.png (900 פיקסלים). אותו שם קובץ, אותו ברקוד
    tries = []
    for u in good[:2]:
        for a, b in (('/products_zoom/', '_Z_P_'), ('/products_large/', '_L_P_')):
            big = re.sub(r'/products_(medium|small|large|zoom)/', a, u)
            big = re.sub(r'_[SMLZ]_P_(?=' + code + r'(?![0-9]))', b, big)
            if big not in tries: tries.append(big)
        if u not in tries: tries.append(u)
    data = None
    for u in tries[:4]:
        try:
            with urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=30) as r:
                data = square(r.read())
        except Exception:
            data = None
        time.sleep(2)
        if data: break
    if not data: IMAGES['failed'] += 1; return
    os.makedirs(IMG_DIR, exist_ok=True)
    open(out, 'wb').write(data); IMAGES['saved'] += 1

def ingredients(page):
    t = re.sub(r'<script.*?</script>|<style.*?</style>', '', page, flags=re.S)
    t = html.unescape(re.sub(r'<[^>]+>', '\n', t)); t = re.sub(r'[ \t]+', ' ', t); t = re.sub(r'\n\s*\n+', '\n', t)
    name = html.unescape((re.search(r'<title>(.*?)</title>', page, re.S) or [None, ''])[1].split('|')[0].strip())
    m = re.search(r'\nרכיבים\n(.*?)\n(מאפיינים נוספים|מכיל|עלול להכיל|ערכים תזונתיים)', t, re.S)
    text = m.group(1).strip() if m else ''
    text = re.split(r'(מידע על אלרגנים|עלול להכיל|יכול להכיל)', text)[0]
    text = re.sub(r'\s+', ' ', text).strip()
    text = re.sub(r'(\s*\.|\s|(?<=[\u0590-\u05ff)\]]))\\?n$', '', text).strip(' .')  # שארית "n." שמופיעה בסוף חלק מהרשימות בשופרסל
    return name, text

def readable(text):
    letters = re.findall(r'[A-Za-z֐-׿؀-ۿ]', text)
    heb = re.findall(r'[֐-׿]', text)
    # רשימה ארוכה, או רכיב יחיד קצר ("100% בוטנים", "שמן זית"): 3 אותיות עברית לפחות, ורובן בעברית
    short = len(text.split()) <= 4 and len(heb) >= 3
    return (len(heb) > 12 or short) and len(heb) / max(1, len(letters)) > 0.85

# ——— בדיקות אמינות ———
JUNK = re.compile(r'ערכים תזונתיים|סימון תזונתי|קלוריות|אנרגיה \(|ל-?100 ?(גרם|מ"ל|גר)|שומנים|פחמימות|נתרן \(|מבצע|משלוח|הוסף לסל|יבואן|יצרן:')
def looks_like_ingredients(text):
    t = text.strip()
    if not (3 <= len(t) <= 1500): return False
    if JUNK.search(t): return False
    heb = re.findall(r'[֐-׿]', t)
    if len(heb) < 3: return False
    items = [x for x in re.split(r'[,،;]', t) if x.strip()]
    # רשימה של כמה רכיבים, או רכיב יחיד קצר (מים, שיבולת שועל, סוכר)
    # סיומת אלרגנים ("סולת חיטה - מכיל גלוטן") לא נספרת: בלעדיה מוצר מרכיב אחד נפסל כטקסט ארוך מדי
    core = re.sub(r'\s*[-–(,.]*\s*מכיל(ה)?\s.*$', '', t)
    return len(items) >= 2 or 1 <= len(core.split()) <= 4

def nutrition(page):
    """טבלת הערכים התזונתיים מאותו דף מוצר (בלי בקשה נוספת): {'p': '100 גרם', 'r': [[שם, ערך, יחידה], ...]}"""
    i = page.find('nutritionListTitle')
    if i < 0: return None
    per = re.search(r'class="subInfo">([^<]*)<', page[i:i + 600])
    j = page.find('</ul>', i)
    rows = re.findall(r'class="nutritionItem">\s*<div class="number[^>]*>\s*([^<]*?)\s*</div>\s*<div class="name">\s*([^<]*?)\s*</div>\s*<div class="text">\s*([^<]*?)\s*</div>',
                      page[i:j if j > 0 else i + 20000])
    r = [[html.unescape(t)[:40], html.unescape(n)[:20], html.unescape(u)[:10]] for n, u, t in rows if t.strip() and n.strip()][:20]
    return {'p': html.unescape(per.group(1).strip())[:40] if per else '100 גרם', 'r': r} if len(r) >= 3 else None


def category(final_url):
    # הקטגוריה של המוצר באתר שופרסל, מתוך כתובת הדף אחרי ההפניה:
    # .../online/he/קטגוריות/סופרמרקט/משקאות/משקאות-קלים/<שם>/p/P_<ברקוד>
    parts = urllib.parse.unquote(final_url).split('/')
    if 'קטגוריות' not in parts or 'p' not in parts: return ''
    a, b = parts.index('קטגוריות') + 1, len(parts) - 1 - parts[::-1].index('p') - 1
    return '/'.join(parts[a:b])[:200]

SIZE = re.compile(r'\d+([.,]\d+)?|ליטר|מ"ל|מל|גרם|גר|ג|ק"ג|יח|מארז|בקבוק|פחית')
def words(s):
    s = SIZE.sub(' ', str(s).lower().replace('-', ' '))
    return set(w for w in re.sub(r'[^֐-׿a-z ]', ' ', s).split() if len(w) > 1)
def same_product(catalog_name, page_name):
    a, b = words(catalog_name), words(page_name)
    if not a or not b: return False
    return len(a & b) / min(len(a), len(b)) >= 0.5

def from_off(code):
    try:
        url = f'https://world.openfoodfacts.org/api/v2/product/{code}.json?fields=product_name,product_name_he,ingredients_text_he'
        with urllib.request.urlopen(urllib.request.Request(url, headers=OFF_UA), timeout=20) as r:
            p = (json.load(r) or {}).get('product') or {}
    except Exception:
        return None
    ing = re.sub(r'\s+', ' ', p.get('ingredients_text_he') or '').strip()
    ing = re.split(r'(מידע על אלרגנים|מידע לגבי|עלול להכיל|יכול להכיל|ערכים תזונתיים|סימון תזונתי)', ing)[0].strip(' .')
    name = p.get('product_name_he') or p.get('product_name') or ''
    return (name, ing) if ing else None

def age(d):
    try: return (TODAY - datetime.date.fromisoformat(d)).days
    except Exception: return 10**6

# עד 30.11.2026 האיסוף רץ משרתי GitHub, ושופרסל החזירה להם דפים בלי מידע על המוצר.
# סימוני "אין רכיבים" מהתקופה הזאת לא אמינים, ולכן המוצרים האלה נבדקים שוב.
CLOUD_ERA_END = '2026-11-30'
def tried_age(e):
    x = e.get('x', '')
    return 10**6 if x and x <= CLOUD_ERA_END else age(x)

# משרתי GitHub שופרסל לא מחזירה מידע על מוצרים, אז האיסוף רץ מהמחשב של בעל האתר
# (tools/local-collector). בענן הסקריפט יוצא מיד, אלא אם הוגדר TAVITLY_CLOUD_COLLECT=1.
if os.environ.get('GITHUB_ACTIONS') and os.environ.get('TAVITLY_CLOUD_COLLECT') != '1':
    print('shufersal collection runs from the owner\'s computer; skipping in the cloud', flush=True)
    out = os.environ.get('GITHUB_OUTPUT')
    if out:
        with open(out, 'a') as f: f.write('added=0\nrefreshed=0\nmissing=0\nqueue=0\nwindow=no\nproduct_pages=0\n')
    json.dump({}, open(os.environ.get('CATALOG_DELTA', os.path.join(cat, '..', 'catalog-delta.json')), 'w'))
    sys.exit(0)

def online_codes():
    """הברקודים ששופרסל אונליין (סניף 413) מוכרת, מקובץ PriceFull שהחוק מחייב לפרסם לציבור"""
    try:
        listing = _get('https://prices.shufersal.co.il/FileObject/UpdateCategory?catID=2&storeId=413')[1]
        m = re.search(r'href="(https://[^"]+PriceFull[^"]+)"', listing)
        if not m: return None
        with urllib.request.urlopen(urllib.request.Request(html.unescape(m.group(1)), headers=UA), timeout=120) as r:
            data = gzip.decompress(r.read())
        codes = {c.lstrip('0') for c in re.findall(rb'<ItemCode>\s*(\d+)\s*</ItemCode>', data, re.I) for c in [c.decode()]}
        return codes if len(codes) > 1000 else None
    except Exception as e:
        print('shufersal assortment failed', type(e).__name__, flush=True)
        return None

def in_shufersal(c):
    return SELLS is not None and (c in SELLS or (len(c) == 13 and c.startswith('729000') and str(int(c[6:])) in SELLS))

SELLS = online_codes()
print('shufersal online assortment', len(SELLS) if SELLS is not None else 'unavailable', flush=True)

# עד 4.12.2026 בדיקת הזהות השוותה רק שמות, ופסלה מוצרים נכונים ששמם מקוצר בקובץ המחירים.
# מוצר ששופרסל מוכרת וסומן "אין רכיבים" עד אז נבדק שוב.
IDENTITY_FIX = '2026-12-04'
# ברקודים שגולשים סרקו באתר ולא מצאו (wanted.json, נאסף מהטופס ב-collect_contrib.py): נבדקים שוב כבר
# למחרת, ולא אחרי 30 יום. 19.12.2026: גלילי ופל שסומנו "אין רכיבים" ב-7.12, ושופרסל כבר הוסיפה להם רשימה.
try: WANTED = set(json.load(open(os.environ.get('TAVITLY_WANTED') or os.path.expanduser('~/Tavitly-collector/state/wanted.json'))))
except Exception: WANTED = set()
# עד 19.12.2026 רשימה של פחות מ-13 אותיות נפסלה, ומוצרים עם רכיב יחיד (אורז, קמח, שמן, תבלינים) סומנו
# "אין רכיבים". מוצר כזה ששופרסל מוכרת נבדק שוב, לפני שאר המוצרים.
SHORT_FIX = '2026-12-19'
def short_fix(e):
    x = e.get('x', '')
    return bool(x and x <= SHORT_FIX and LIKELY_SINGLE.search(e.get('n', '')) and in_shufersal(e['c']))
def due(e):
    x = e.get('x', '')
    if e['c'] in WANTED: return tried_age(e) >= 1
    return tried_age(e) > 30 or (x and x <= IDENTITY_FIX and in_shufersal(e['c'])) or short_fix(e)

shards = {f: json.load(open(f, encoding='utf-8')) for f in sorted(glob.glob(os.path.join(cat, 'c-*.json')))}
queue = []
for f, entries in shards.items():
    for e in entries:
        if not e.get('i') and due(e): queue.append((0, e))                    # עוד לא נבדק
        elif e.get('s') == 'shufersal' and age(e.get('d', '')) > 60: queue.append((1, e))  # רענון
        # מוצר שמוצג באתר (יש רכיבים, למשל מויקטורי) אבל בלי טבלה תזונתית: מחפשים לו טבלה בשופרסל,
        # רק אם שופרסל אונליין מוכרת אותו, ולא יותר מפעם בחודש (xv = התאריך שבו לא נמצאה טבלה)
        elif e.get('i') and not e.get('v') and in_shufersal(e['c']) and age(e.get('xv', '')) > 30: queue.append((2, e))
        # מוצר שמוצג באתר בלי תמונה: מביקור בדף המוצר בשופרסל לוקחים רק את התמונה (אם הברקוד בכתובת שלה).
        # נבדק שוב כל יום עד שיש תמונה (מ-20.12.2026; קודם פעם ב-30 יום)
        elif e.get('i') and square and in_shufersal(e['c']) and e['c'] not in BAD and age(PHOTO_TRIED.get(e['c'], '')) >= 1 \
                and not os.path.exists(os.path.join(IMG_DIR, e['c'] + '.webp')): queue.append((4, e))
# קודם המוצרים ששופרסל אונליין באמת מוכרת (לפי קובץ המחירים הציבורי שלה), כי רק להם יש
# דף מוצר. אחריהם מוצרים ישראליים (ברקוד 729), ואחרונים מוצרי יבוא. בלי הרשימה, רוב הבקשות
# חזרו 404 (3.12.2026: 302 דפים מתוך 1,587 בקשות).
# סדר: מוצרים חדשים ששופרסל מוכרת, אחריהם השלמת טבלאות למוצרים שכבר באתר, ואז כל השאר
GROUP = lambda q: (0 if in_shufersal(q[1]['c']) else 2) if q[0] == 0 else (1 if q[0] in (2, 4) else 3)
# מוצרים שמוצגים באתר בלי תמונה ראשונים: מעטים, ועד 20.12.2026 הזמן של היום נגמר לפני שהגיע אליהם
POP = load_popularity()  # כמה רשתות מוכרות את המוצר: הנפוצים קודם
queue.sort(key=lambda q: (q[0] != 4, q[1]['c'] not in WANTED, GROUP(q), not (q[0] == 0 and short_fix(q[1])), not in_shufersal(q[1]['c']), -POP.get(q[1]['c'], 0), not q[1]['c'].startswith('729'), q[1]['c']))
print('queue', len(queue), 'sold online', sum(1 for _, e in queue if in_shufersal(e['c'])), flush=True)
before = {e['c']: json.dumps(e, sort_keys=True, ensure_ascii=False) for _, e in queue}

added = refreshed = missing = from_off_count = rejected = nutrition_filled = 0
for kind, e in queue:
    if not allowed(): break
    c = e['c']
    cands = [c] + ([str(int(c[6:]))] if len(c) == 13 and c.startswith('729000') else [])
    if SELLS is not None and in_shufersal(c): cands = [x for x in cands if x in SELLS]  # בלי בקשה מבוזבזת לצורה שלא קיימת
    found = None; mismatch = False
    if kind == 4: PHOTO_TRIED[c] = TODAY.isoformat()
    for code in cands:
        if not allowed(): break
        st, page, final = get(f'https://www.shufersal.co.il/online/he/x/p/P_{code}')
        time.sleep(10)
        if st == 200 and page:
            pk = kind_of(page, final); PAGES[pk] = PAGES.get(pk, 0) + 1
            if pk in ('other', 'product-no-info') and len(SAMPLES) < 3:
                title = re.sub(r'\s+', ' ', html.unescape((re.search(r'<title>(.*?)</title>', page, re.S) or [None, ''])[1]))[:80]
                SAMPLES.append((code, pk, len(page), urllib.parse.urlparse(final).path[:60], title))
            name, ing = ingredients(page)
            # אותו מוצר: הדף נשאר על הברקוד שביקשנו (שופרסל לא הפנתה למוצר אחר), או שהשמות דומים.
            # שמות בקובצי המחירים מקוצרים ("מחית פרות מעורב190פרינוק"), ולכן השם לבדו פסל מוצרים נכונים.
            same = bool(re.search(rf'/p/P_{code}(?![0-9])', final)) or same_product(e['n'], name)
            k = category(final)
            if k and same: e['k'] = k
            v = nutrition(page)
            if v and same: e['v'] = v
            if kind == 4:
                if same: photo(page, code, c)
                break
            if kind == 2:
                if same: photo(page, code, c)
                if v and same: break
                continue
            if ing and readable(ing) and looks_like_ingredients(ing):
                if same:
                    found = (code, ing); photo(page, code, c); break
                rejected += 1; mismatch = True; print('identity mismatch', c, e['n'], '|', name, final[-40:], flush=True)
    if kind == 4: continue
    if kind == 2:
        if e.get('v'): e.pop('xv', None); nutrition_filled += 1
        else: e['xv'] = TODAY.isoformat()
        continue
    if found:
        e['i'] = found[1][:1500]; e['s'] = 'shufersal'; e['u'] = found[0]; e['d'] = TODAY.isoformat(); e.pop('x', None)
        if kind: refreshed += 1
        else: added += 1
    elif not kind:
        off = from_off(c)
        if off and readable(off[1]) and looks_like_ingredients(off[1]) and (not off[0] or same_product(e['n'], off[0])):
            e['i'] = off[1][:1500]; e['s'] = 'off'; e['d'] = TODAY.isoformat(); e.pop('x', None); e.pop('u', None)
            added += 1; from_off_count += 1
        elif not mismatch:  # מוצר שנפסל רק בבדיקת הזהות לא מסומן "אין רכיבים", ונבדק שוב מחר
            e['x'] = TODAY.isoformat(); missing += 1

# רק המוצרים שהשתנו, לשלב השמירה (merge_catalog.py מחיל אותם על main העדכני)
delta = {e['c']: e for _, e in queue if json.dumps(e, sort_keys=True, ensure_ascii=False) != before[e['c']]}
json.dump(delta, open(os.environ.get('CATALOG_DELTA', os.path.join(cat, '..', 'catalog-delta.json')), 'w', encoding='utf-8'), ensure_ascii=False)
for f, entries in shards.items():
    json.dump(entries, open(f, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
allp = [e for entries in shards.values() for e in entries]
# לחיפוש באתר רק מוצרים עם רשימת רכיבים; השאר נשארים במאגר כתור עבודה לבוט
names = [[e['c'], e['n'], e.get('b', ''), 1 if e.get('i') else 0] for e in sorted([x for x in allp if x.get('i')], key=lambda e: e['n'])]
json.dump(names, open(os.path.join(cat, 'names.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
try: prev = json.load(open(os.path.join(cat, 'meta.json')))
except Exception: prev = {}
meta = dict(prev, products=len(allp), with_ingredients=sum(1 for e in allp if e.get('i')),
            with_nutrition=sum(1 for e in allp if e.get('v')),
            with_both=sum(1 for e in allp if e.get('i') and e.get('v')),
            updated=TODAY.isoformat() if (added or refreshed or missing) else prev.get('updated', TODAY.isoformat()))
json.dump(meta, open(os.path.join(cat, 'meta.json'), 'w'), separators=(',', ':'))
print('shufersal status codes', dict(sorted(STATUS.items())), flush=True)
print('changed products', len(delta), 'with ingredients', sum(1 for e in delta.values() if e.get('i')),
      'with nutrition', sum(1 for e in delta.values() if e.get('v')), flush=True)
print('shufersal pages', dict(sorted(PAGES.items())), flush=True)
for smp in SAMPLES: print('sample', *smp, flush=True)
print('shufersal images', IMAGES, flush=True)
json.dump(PHOTO_TRIED, open(PHOTO_TRIED_PATH, 'w', encoding='utf-8'))
for smp in IMG_SAMPLES: print('image sample', *smp, flush=True)
print(f'added={added} (from OFF {from_off_count}) nutrition_filled={nutrition_filled} refreshed={refreshed} no_ingredients={missing} rejected={rejected}', meta, flush=True)
out = os.environ.get('GITHUB_OUTPUT')
if out:
    with open(out, 'a') as f:
        f.write(f'added={added}\nrefreshed={refreshed}\nmissing={missing}\nqueue={len(queue)}\nwith_ingredients={meta["with_ingredients"]}\n')
        f.write(f'window={"yes" if added + refreshed + missing else "no"}\n')
        f.write(f'product_pages={PAGES.get("product-with-info", 0)}\n')
