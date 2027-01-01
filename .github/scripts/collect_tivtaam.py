"""רשימות רכיבים וטבלאות תזונתיות מטיב טעם אונליין, לפי ברקוד.

טיב טעם מציגה בדף המוצר את נתוני היצרן מהמאגר של GS1 ישראל (רכיבים וערכים תזונתיים).
הנתונים זמינים בממשק הציבורי של האתר, בלי הרשמה ובלי כניסה לחשבון.
מכבד את robots.txt של טיב טעם: Crawl-delay של 4 שניות (כאן 5), ונתיב /v2 לא חסום שם.

לכל ברקוד במאגר שאין לו רכיבים (או שיש רכיבים ואין טבלה): שאילתה אחת לפי ברקוד.
נשמר רק מה שעובר את בדיקות האמינות:
  1. זהות: התמונה של המוצר בטיב טעם רשומה ב-GS1 על אותו ברקוד, או שהשמות דומים.
  2. צורה: עברית קריאה שנראית כמו רשימת רכיבים.
ברקודים שנסרקו באתר ולא נמצאו (wanted.json) נבדקים לפני כל השאר.
ברקוד שנבדק ולא נמצא נבדק שוב רק אחרי 30 יום (state.json, במחשב של הבעלים בלבד).

usage: python3 collect_tivtaam.py <catalog-dir> <state.json> <delta.json> <max-minutes> [wanted.json]
"""
import datetime, glob, json, os, re, sys, time, urllib.parse, urllib.request

cat, state_path, delta_path, minutes = sys.argv[1], sys.argv[2], sys.argv[3], float(sys.argv[4])
wanted_path = sys.argv[5] if len(sys.argv) > 5 else ''
API = 'https://www.tivtaam.co.il/v2/retailers/1062/branches/924/products'
PAGE = 'https://www.tivtaam.co.il/?catalogProduct='
SRC = 'tivtaam'
# רשתות נוספות על אותה פלטפורמה (Self-Point), עם אותו ממשק ציבורי ואותו מאגר GS1:
# TT_SITE=<דומיין>:<מספר רשת>:<שם מקור>. במצב הזה נשאלים רק מוצרים בלי רכיבים שטיב טעם כבר בדק ולא מצא
# (TT_CHECKED = קובץ המצב של טיב טעם), כדי לא לשאול שני אתרים על אותו מוצר סתם
SITE = os.environ.get('TT_SITE', '')
if SITE:
    _dom, _rid, SRC = SITE.split(':')
    API = f'https://{_dom}/v2/retailers/{_rid}/products'
    PAGE = f'https://{_dom}/?catalogProduct='
UA = {'User-Agent': 'Mozilla/5.0 (compatible; Tavitly-ingredients; +https://tavitly.co.il/)'}
DELAY = 5
TODAY = datetime.date.today()
start = time.time()
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from popularity import load_popularity
from quality import nonfood, bad_ingredients, clean_ingredients, bad_nutrition, alcohol_name, alcohol_energy


def load(p, default):
    try: return json.load(open(p, encoding='utf-8'))
    except Exception: return default


def age(d):
    try: return (TODAY - datetime.date.fromisoformat(d)).days
    except Exception: return 10**6


def readable(text):
    # קודי E ושמות מדעיים בסוגריים ("דג הרינג (Clupea Harengus)") הם חלק מרשימה בעברית, ולא סימן לשפה זרה
    text = re.sub(r'\bE ?-? ?\d{3,4} ?(\([ivx]+\)|[a-hivx]+)?|\([A-Za-z .,-]+\)', ' ', text)
    letters = re.findall(r'[A-Za-z֐-׿]', text)
    heb = re.findall(r'[֐-׿]', text)
    # רשימה ארוכה, או רכיב יחיד קצר ("100% בוטנים", "שמן זית"): 3 אותיות עברית לפחות, ורובן בעברית
    short = (len(text.split()) <= 4 or len(text) <= 60) and len(heb) >= 3
    return (len(heb) > 12 or short) and len(heb) / max(1, len(letters)) > 0.85


JUNK = re.compile(r'ערכים תזונתיים|סימון תזונתי|קלוריות|ל-?100 ?(גרם|מ"ל|גר)|מבצע|משלוח|הוסף לסל|יבואן|יצרן:')
def looks_like_ingredients(t):
    t = t.strip()
    if not (3 <= len(t) <= 1500) or JUNK.search(t) or bad_ingredients(t): return False
    items = [x for x in re.split(r'[,،;]', t) if x.strip()]
    # סיומת אלרגנים ("סולת חיטה - מכיל גלוטן") לא נספרת: בלעדיה מוצר מרכיב אחד נפסל כטקסט ארוך מדי
    core = re.sub(r'\s*[-–(,.]*\s*מכיל(ה)?\s.*$', '', t)
    # רכיב יחיד בתיאור ארוך יותר: "100% קמח סמולינה מחיטת דורום", "קמח עדשים צהובות אורגני 100%"
    single = re.search(r'100 ?%', core) and len(core.split()) <= 10 and not re.search(r'שוקולד|ללא|תוספ|טעם|%.*%', core)
    return len(items) >= 2 or 1 <= len(core.split()) <= 4 or bool(single)


SIZE = re.compile(r'\d+([.,]\d+)?|ליטר|מ"ל|מל|גרם|גר|ג|ק"ג|יח|מארז|בקבוק|פחית')
def words(s):
    s = SIZE.sub(' ', str(s).lower().replace('-', ' '))
    return set(w for w in re.sub(r'[^֐-׿a-z ]', ' ', s).split() if len(w) > 1)


def same_product(a, b):
    a, b = words(a), words(b)
    return bool(a and b) and len(a & b) / min(len(a), len(b)) >= 0.5


def gs1_code(p):
    # כתובת התמונה של GS1 כוללת את הברקוד הרשום: .../gs1-products/1062/{size}/7290000066134-1015973/...
    for img in [p.get('image') or {}] + list(p.get('images') or []):
        m = re.search(r'/gs1-products/\d+/[^/]+/(\d{8,14})-', str((img or {}).get('url', '')))
        if m: return m.group(1).lstrip('0')
    return ''


# שמות השורות בטבלה של טיב טעם ← השמות שהאתר מכיר (js/nutrition.js)
def row_name(n):
    if n.startswith('אנרגיה'): return 'אנרגיה'
    if 'רוויות' in n or 'רווי' in n: return 'מתוכם שומן רווי'
    if 'טראנס' in n or 'טרנס' in n: return 'חומצות שומן טרנס'
    if n.startswith('שומנים'): return 'שומנים'
    if n.startswith('כולסטרול'): return 'כולסטרול'
    if n.startswith('נתרן'): return 'נתרן'
    if 'כפיות' in n: return 'כפיות סוכר'
    if n.startswith('סוכרים'): return 'סוכרים מתוך פחמימות'
    if 'פחמימות' in n: return 'פחמימות'
    if n.startswith('סיבים'): return 'סיבים תזונתיים'
    if n.startswith('חלבונים'): return 'חלבונים'
    return re.sub(r'\s*\(.*?\)\s*', ' ', n).strip()[:20]


UNIT = {'קלוריות': 'קל', 'קק"ל': 'קל', 'מ"ג': 'מג', 'מק"ג': 'מקג'}
def nutrition(p, name=''):
    nv = p.get('nutritionValues') or {}
    sizes = nv.get('sizes') or []
    size = next((s for s in sizes if '100' in str((s.get('names') or {}).get('1', ''))), None)
    if not size: return None
    per = str(size['names']['1']).replace('ל-', '').replace('ל ', '').strip() or '100 גרם'
    r = []
    for v in nv.get('values') or []:
        name = row_name(str((v.get('names') or {}).get('1', '')).strip())
        sv = next((x for x in v.get('sizeValues') or [] if x.get('sizeId') == size.get('id')), None)
        if not name or not sv or sv.get('value') is None: continue
        unit = str(((sv.get('unitOfMeasure') or {}).get('names') or {}).get('1', '')).strip()
        val = ('פחות מ ' if sv.get('valueLessThan') else '') + str(sv['value'])
        r.append([name, val[:40], UNIT.get(unit, unit)[:10]])
    v = {'p': per[:40], 'r': r[:20], 's': SRC}
    if len(r) < 3: return alcohol_energy(name, v)
    return v if not bad_nutrition(v) else None


# קודים פנימיים של חנות (פירות, ירקות, לחם במשקל): אין להם נתוני יצרן
INTERNAL = re.compile(r'^7290000000\d{3}$|^\d{1,7}$')
PACKED = re.compile(r'\d\s*(גרם|גר|ג|מ"ל|מל|ליטר|ל|ק"ג|יח)(?![א-ת])|\*')


def lookup(code):
    f = urllib.parse.quote(json.dumps({'must': {'term': {'barcode': code}}}))
    url = f'{API}?appId=4&filters={f}&from=0&size=3'
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30) as r:
        return (json.load(r) or {}).get('products') or []


def main():
    state = load(state_path, {})          # ברקוד → תאריך הבדיקה האחרונה
    wanted = load(wanted_path, []) if wanted_path else []
    have = {}
    for f in glob.glob(os.path.join(cat, 'c-*.json')):
        for e in json.load(open(f, encoding='utf-8')): have[e['c']] = e
    queue = []
    for c in wanted:                      # נסרקו באתר ולא נמצאו: קודם, ופעם בשבוע לכל היותר
        if not have.get(c, {}).get('i') and age(state.get(c, '')) > 7: queue.append(c)
    seen = set(queue)
    # משקאות אלכוהוליים בלי קלוריות: עד 26.12.2026 שורת הקלוריות הבודדת שלהם נזרקה, ולכן בודקים אותם שוב בלי לחכות 30 יום
    recheck = lambda e: not SITE and bool(e.get('i')) and not e.get('v') and alcohol_name(e.get('n', '')) and state.get(e['c'], '') < '2026-12-26'
    rest = [e for e in have.values() if e['c'] not in seen and (age(state.get(e['c'], '')) > 30 or recheck(e))
            and (not e.get('i') or not e.get('v')) and not INTERNAL.match(e['c'])]
    if SITE:  # רק מה שטיב טעם כבר בדק ולא היו לו רכיבים
        tt = load(os.environ.get('TT_CHECKED', ''), {})
        rest = [e for e in rest if not e.get('i') and e['c'] in tt]
    # קודם מוצרים בלי רכיבים (הם לא מוצגים באתר בכלל), ומהם קודם מוצרים ארוזים (יש להם טבלה, או משקל/נפח בשם)
    # בתוך כל קבוצה: קודם מוצרים שנמכרים בהרבה רשתות
    pop = load_popularity()
    rest.sort(key=lambda e: (bool(e.get('i')) and not recheck(e), -pop.get(e['c'], 0), not e.get('v'), not PACKED.search(e.get('n', '')), not e['c'].startswith('729'), e['c']))
    queue += [e['c'] for e in rest]
    print(SRC, 'queue', len(queue), 'wanted', len(seen), flush=True)

    delta, stats = {}, {'asked': 0, 'found': 0, 'ingredients': 0, 'nutrition': 0, 'mismatch': 0, 'errors': 0}
    for c in queue:
        if time.time() - start > minutes * 60: break
        stats['asked'] += 1
        try: prods = lookup(c)
        except Exception:
            stats['errors'] += 1
            if stats['errors'] >= 10: print(SRC, ': too many errors, stopping', flush=True); break
            time.sleep(DELAY * 3); continue
        finally: time.sleep(DELAY)
        state[c] = TODAY.isoformat()
        cur = have.get(c)
        p = next((x for x in prods if gs1_code(x) == c.lstrip('0')), None)
        if not p and cur:
            p = next((x for x in prods if not gs1_code(x) and same_product(cur['n'], x.get('localName', ''))), None)
        if not p:
            if prods: stats['mismatch'] += 1
            continue
        stats['found'] += 1
        e = {'c': c}
        ing = clean_ingredients(re.sub(r'\s+', ' ', str(((p.get('data') or {}).get('1') or {}).get('ingredients') or '')).strip(' .'))
        if (not cur or not cur.get('i')) and ing and readable(ing) and looks_like_ingredients(ing):
            e.update({'i': ing[:1500], 's': SRC, 'u': str(p.get('productId') or ''), 'd': TODAY.isoformat()})
            stats['ingredients'] += 1
        v = nutrition(p, cur['n'] if cur else str(p.get('localName') or ''))
        if v and (not cur or not cur.get('v')):
            e['v'] = v; stats['nutrition'] += 1
        if len(e) == 1: continue
        if not cur:  # ברקוד שנסרק באתר ולא היה במאגר: מוצר חדש, עם השם מטיב טעם
            name = str(p.get('localName') or ((p.get('names') or {}).get('1') or {}).get('long') or '').strip()
            brand = str(((p.get('brand') or {}).get('names') or {}).get('1') or '').strip()
            if not name or nonfood({'c': c, 'n': name, 'b': brand, 'i': e.get('i', '')}): continue
            e.update({'n': name[:120], 'b': brand[:60]})
        delta[c] = e
    json.dump(delta, open(delta_path, 'w', encoding='utf-8'), ensure_ascii=False)
    json.dump(state, open(state_path, 'w', encoding='utf-8'))
    print(SRC, stats, 'changed', len(delta), flush=True)


if __name__ == '__main__':
    main()
