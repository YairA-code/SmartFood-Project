#!/usr/bin/env python3
"""קטלוג שלם של רשת על הפלטפורמה של Self-Point, בעמודים של 100 מוצרים, במקום שאילתה לכל ברקוד.

אותו ממשק ציבורי ואותם כללי אמינות כמו ב-collect_tivtaam.py (המודול הזה משתמש בפונקציות שלו), אבל רשת שלמה
עוברת בכ-150–400 בקשות במקום בעשרות אלפים. כך מגיעים גם ברקודים שלא היו במאגר בכלל. robots.txt של הרשתות:
Crawl-delay של 4 שניות (כאן 5), ונתיב /v2 לא חסום.

מה נשמר לכל מוצר:
  - ברקוד שבמאגר: רכיבים או טבלה רק אם חסרים (או אם הרשימה משופרסל נקטעה בנקודה-פסיק, list_cut_by). הברקוד הרשום בתמונת GS1 זהה, או שהברקוד זהה והשמות דומים.
  - ברקוד חדש: רק אם הוא נמכר עכשיו ברשת, עם ספרת ביקורת תקינה, תמונת GS1 על אותו ברקוד, רשימת רכיבים תקינה ושם של מזון.
  - כתובת תמונת GS1 לכל ברקוד (photos.json), כדי ש-collect_selfpoint_images.py לא ישאל שוב על כל ברקוד.

הסריקה ממשיכה מהמקום שבו נעצרה, ואחרי סיבוב שלם מתחילה שוב רק כעבור 7 ימים.

usage: collect_catalog_walk.py <catalog-dir> <state.json> <delta.json> <max-minutes> <photos.json>
       (TT_SITE כמו ב-collect_tivtaam.py; בלי TT_SITE: טיב טעם)
"""
import datetime, glob, json, os, re, sys, time, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import collect_tivtaam as T
from quality import nonfood, clean_ingredients, list_cut_by

PAGE, EVERY = 100, 7
# מחלקות של הרשתות שאינן מזון (גם "מזון לבעלי חיים", קופונים ומארזי מתנה בלי רשימה משלהם)
NOT_FOOD = re.compile(r'חד.?פעמי|כלי בית|כלי מטבח|פנאי|חשמל|ניקיון|ניקוי|כביסה|טואלט|פארם ותינוקות|פארם טבעי|קוסמט|היגיינ|(?<!מ)חיות|בעלי חיים|קופונ|'
                      r'ניילון|סוללות|נרות|צעצוע|טקסטיל|פרחים|עיתונ|סיגר|טבק|קמפינג|גינה|שיער|אלומיניום')
NOT_FOOD_NAME = re.compile(r'^קופון|מדיח|^פריט חדש|לא קיים במגוון|אנתוש|סבון|שמפו')
PHOTO = re.compile(r'/gs1-products/\d+/[^/]+/(\d{8,14})(?=[-.])')


def ean_ok(c):
    if not re.fullmatch(r'\d{8}|\d{12,13}', c) or T.INTERNAL.match(c): return False
    d = [int(x) for x in c]
    return (10 - sum(x * (3 if i % 2 == 0 else 1) for i, x in enumerate(reversed(d[:-1]))) % 10) % 10 == d[-1]


def photo_url(p, code):
    for img in [p.get('image') or {}] + list(p.get('images') or []):
        url = str((img or {}).get('url', '')); m = PHOTO.search(url)
        if m and m.group(1).lstrip('0') == code.lstrip('0'):
            return url.replace('{{size}}', 'large').replace("{{extension||'jpg'}}", 'jpg').replace(
                'https://storage.googleapis.com/sp-public/', 'https://public-cdn-prd.self-point.com/')
    return None


def categories(p):
    """מסלול הקטגוריות של הרשת, למשל "קפואים > ירקות קפואים" (ריק כשהרשת לא קבעה)"""
    fam = p.get('family') or {}
    names = [str(((c or {}).get('names') or {}).get('1') or '') for c in fam.get('categories') or []]
    return ' > '.join(x for x in names if x)


def on_sale(p):
    """נמכר עכשיו: פעיל ומוצג בסניף אחד לפחות. הקטלוג של הרשתות כולל גם אלפי מוצרים שהופסקו"""
    return any(b.get('isActive') and b.get('isVisible', True) for b in (p.get('branches') or {}).values() if isinstance(b, dict))


def department(p): return str((p.get('department') or {}).get('name') or '')


def best_name(p):
    """השם של הרשת. בטיב טעם הוא נחתך אחרי 20 תווים, ואז לוקחים את השם המלא של היצרן"""
    local = re.sub(r'\s+', ' ', str(p.get('localName') or '')).strip()
    full = re.sub(r'\s+', ' ', str(((p.get('names') or {}).get('1') or {}).get('long') or '')).strip()
    return full if len(full) > len(local) and (not local or len(local) in range(18, 26)) else local or full


def new_ok(name, shop, sold):
    """מוצר חדש נכנס רק אם הוא נמכר עכשיו ברשת, ולא ממחלקה או בשם של מוצר שאינו מזון"""
    return bool(sold and not NOT_FOOD.search(shop) and not NOT_FOOD_NAME.search(name))


def fetch(offset):
    # רשימת המוצרים ניתנת ברמת הרשת, לא ברמת הסניף
    api = re.sub(r'/branches/\d+/', '/', T.API)
    url = f'{api}?appId=4&from={offset}&size={PAGE}'
    with urllib.request.urlopen(urllib.request.Request(url, headers=T.UA), timeout=60) as r:
        return (json.load(r) or {}).get('products') or []


def extract(p, code, cur):
    """הרשומה החדשה למוצר, או None. cur: מה שכבר יש במאגר על הברקוד"""
    name = best_name(p)
    gs1 = T.gs1_code(p)
    if gs1 != code.lstrip('0') and not (cur and not gs1 and T.same_product(cur.get('n', ''), name)): return None
    e, day = {'c': code}, T.TODAY.isoformat()
    ing = clean_ingredients(re.sub(r'\s+', ' ', str(((p.get('data') or {}).get('1') or {}).get('ingredients') or '')).strip(' .'))
    have_i = (cur or {}).get('i')
    if not have_i or ((cur or {}).get('s') == 'shufersal' and list_cut_by(have_i, ing)):
        if ing and T.readable(ing) and T.looks_like_ingredients(ing):
            e.update({'i': ing[:1500], 's': T.SRC, 'u': str(p.get('productId') or ''), 'd': day})
    if not (cur or {}).get('v'):
        v = T.nutrition(p, cur['n'] if cur else name)
        if v: e['v'] = v
    if cur: return e if len(e) > 1 else None
    brand = str(((p.get('brand') or {}).get('names') or {}).get('1') or '').strip()
    if 'i' not in e or not ean_ok(code) or not re.search(r'[א-ת]{2}', name) or nonfood({'c': code, 'n': name, 'b': brand, 'i': e['i']}): return None
    if not new_ok(name, categories(p) + ' | ' + department(p), on_sale(p)): return None
    return dict(e, n=re.sub(r'^[\W_]*מבצע[\W_]+', '', name)[:120], b=brand[:60])


def main():
    cat, state_path, delta_path, minutes, photos_path = sys.argv[1], sys.argv[2], sys.argv[3], float(sys.argv[4]), sys.argv[5]
    start = time.time()
    st = T.load(state_path, {})
    if not st.get('from') and T.age(st.get('done', '')) < EVERY:
        print(T.SRC, 'walk: done', st['done'], flush=True); return
    have = {}
    for f in glob.glob(os.path.join(cat, 'c-*.json')):
        for e in json.load(open(f, encoding='utf-8')): have[e['c'].lstrip('0')] = e
    delta, photos = T.load(delta_path, {}), T.load(photos_path, {})
    offset, errors = int(st.get('from') or 0), 0
    n = {'pages': 0, 'products': 0, 'ingredients': 0, 'nutrition': 0, 'new': 0, 'photos': 0, 'errors': 0}

    def save(done=False):
        for path, obj in ((delta_path, delta), (photos_path, photos), (state_path, {'done': T.TODAY.isoformat()} if done else dict(st, **{'from': offset}))):
            tmp = path + '.tmp'; json.dump(obj, open(tmp, 'w', encoding='utf-8'), ensure_ascii=False); os.replace(tmp, path)

    finished = False
    while time.time() - start < minutes * 60:
        t = time.time()
        try: prods = fetch(offset); errors = 0
        except Exception as x:
            errors += 1; n['errors'] += 1
            if errors >= 5: print(T.SRC, 'walk: stopping,', type(x).__name__, flush=True); break
            time.sleep(T.DELAY * 4); continue
        if not prods: finished = True; break
        n['pages'] += 1; n['products'] += len(prods); offset += len(prods)
        for p in prods:
            raw = str(p.get('barcode') or '').strip()
            if not raw.isdigit() or len(raw) < 8: continue
            cur = have.get(raw.lstrip('0')); code = cur['c'] if cur else raw
            e = extract(p, code, cur)
            if e:
                delta[code] = {**delta.get(code, {}), **e}
                n['ingredients'] += 'i' in e; n['nutrition'] += 'v' in e; n['new'] += not cur
            if cur or e:
                u = photo_url(p, code)
                if u: n['photos'] += code not in photos; photos[code] = u
        if n['pages'] % 20 == 0: save()
        time.sleep(max(0, T.DELAY - (time.time() - t)))
    save(finished)
    print(T.SRC, 'walk', n, 'at', offset, 'finished' if finished else 'to be continued', flush=True)


if __name__ == '__main__':
    main()
