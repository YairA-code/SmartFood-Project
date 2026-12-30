#!/usr/bin/env python3
"""רכיבים, ערכים תזונתיים ותמונות יצרן מחצי חינם אונליין, לפי ברקוד (רץ במחשב של הבעלים, בתוך האיסוף השעתי).

חצי חינם מציגה בדף המוצר את נתוני היצרן מהמאגר של GS1 ישראל. הנתונים זמינים בממשק הציבורי של האתר,
עם האסימון האנונימי שהאתר נותן לכל מבקר, בלי הרשמה ובלי כניסה לחשבון. robots.txt של האתר מתיר
(חסומים שם רק סל, חשבון ותשלום). בקשה כל 3 שניות לכל היותר.

מה נלקח, ובאילו תנאים:
  1. זהות: הברקוד שחצי חינם מחזירה (גם בנתוני GS1) זהה לברקוד שלנו.
  2. תמונה: רק אם הברקוד מופיע בכתובת התמונה עצמה (/Production/<ברקוד>/), כמו בויקטורי ובטיב טעם.
  3. רכיבים: עברית קריאה שנראית כמו רשימת רכיבים, אותן בדיקות כמו בשאר המקורות.
  4. שם מלא: רק אם השם אצלנו נחתך והשם בחצי חינם מכיל אותו (quality.truncated_by, גם בשלב המיזוג).

נשאלים רק ברקודים שמופיעים בקובץ המחירים הציבורי של חצי חינם (אחרת זו בקשה מבוזבזת). סדר: מה שנסרק
באתר ולא נמצא, מוצרים שמוצגים באתר בלי תמונה, מוצרים בלי רכיבים, ואחרונים מוצרים בלי טבלה תזונתית.
ברקוד שנבדק נבדק שוב רק אחרי 30 יום (state.json, במחשב של הבעלים בלבד).

usage: collect_hazihinam.py <repo> <state.json> <delta.json> <max-minutes> <prices-today.json> [wanted.json]
"""
import datetime, glob, json, os, re, sys, time, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from quality import nonfood, bad_ingredients, clean_ingredients, bad_nutrition, alcohol_energy, truncated_by, tidy_name

BASE = 'https://shop.hazi-hinam.co.il/proxy/'
UA = {'User-Agent': 'Mozilla/5.0 (compatible; Tavitly-catalog; +https://tavitly.co.il/)', 'Accept': 'application/json'}
DELAY, RECHECK = 3, 30
TODAY = datetime.date.today()
INTERNAL = re.compile(r'^7290000000\d{3}$|^\d{1,7}$')


def load(p, default):
    try: return json.load(open(p, encoding='utf-8'))
    except Exception: return default


def age(d):
    try: return (TODAY - datetime.date.fromisoformat(d)).days
    except Exception: return 10**6


def readable(text):
    letters = re.findall(r'[A-Za-z֐-׿]', text)
    heb = re.findall(r'[֐-׿]', text)
    # רכיב יחיד ("גרגירי חומוס", "100% קמח תירס") קצר מ-12 אותיות. כאן הזהות כבר אומתה לפי ברקוד GS1,
    # ולכן רשימה של עד 4 מילים מספיקה, כל עוד היא בעברית
    return len(heb) >= 4 and len(heb) / max(1, len(letters)) > 0.85 and (len(heb) > 12 or len(text.split()) <= 4)


JUNK = re.compile(r'ערכים תזונתיים|סימון תזונתי|קלוריות|ל-?100 ?(גרם|מ"ל|גר)|מבצע|משלוח|הוסף לסל|יבואן|יצרן:')
def looks_like_ingredients(t):
    t = t.strip()
    if not (3 <= len(t) <= 1500) or JUNK.search(t) or bad_ingredients(t): return False
    items = [x for x in re.split(r'[,،;]', t) if x.strip()]
    # סיומת אלרגנים ("סולת חיטה - מכיל גלוטן") לא נספרת: בלעדיה מוצר מרכיב אחד נפסל כטקסט ארוך מדי
    core = re.sub(r'\s*[-–(,.]*\s*מכיל(ה)?\s.*$', '', t)
    return len(items) >= 2 or 1 <= len(core.split()) <= 4


# שמות השורות בטבלה ← השמות שהאתר מכיר (js/nutrition.js), כמו ב-collect_tivtaam.py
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


ORDER = ['אנרגיה', 'שומנים', 'מתוכם שומן רווי', 'חומצות שומן טרנס', 'כולסטרול', 'נתרן', 'פחמימות',
         'סוכרים מתוך פחמימות', 'כפיות סוכר', 'סיבים תזונתיים', 'חלבונים']
UNIT = {'קלוריות': 'קל', 'קק"ל': 'קל', 'מ"ג': 'מג', 'מק"ג': 'מקג'}
def nutrition(gs1, name=''):
    rows = gs1.get('NutritionalValues_For100Gr') or []
    if not rows: return None
    per = str(rows[0].get('MidaValue') or 'ל-100 גרם').replace('ל-', '').replace('ל ', '').strip() or '100 גרם'
    r = []
    for x in rows:
        name = row_name(str(x.get('NutritionalValueDescription') or x.get('NutritionalValue') or '').strip())
        q = str(x.get('Quantity') or '').strip()
        if not name or not q or name in [y[0] for y in r]: continue
        unit = str(x.get('UnitType') or '').strip()
        r.append([name, q[:40], UNIT.get(unit, unit)[:10]])
    r.sort(key=lambda y: ORDER.index(y[0]) if y[0] in ORDER else len(ORDER))
    v = {'p': per[:40], 'r': r[:20], 's': 'hazihinam'}
    if len(r) < 3: return alcohol_energy(name, v)
    return v if not bad_nutrition(v) else None


class Api:
    def __init__(self): self.tok = None; self.n = 0

    def token(self):
        with urllib.request.urlopen(urllib.request.Request(BASE + 'init', headers=UA), timeout=30) as r:
            self.tok = json.load(r)['Results']['AnonymousToken']['access_token']

    def get(self, path, binary=False, absolute=False):
        if not absolute and not self.tok: self.token()
        h = UA if absolute else dict(UA, Authorization='Bearer ' + self.tok)
        time.sleep(DELAY); self.n += 1
        try:
            with urllib.request.urlopen(urllib.request.Request(path if absolute else BASE + 'api/' + path, headers=h), timeout=40) as r:
                return r.read() if binary else json.load(r)
        except urllib.error.HTTPError as e:
            if e.code == 401 and not absolute:  # האסימון פג: אחד חדש, וניסיון נוסף
                self.token(); return self.get(path, binary)
            if e.code == 404: return None
            raise


def main():
    repo, state_path, delta_path, minutes, prices_path = sys.argv[1], sys.argv[2], sys.argv[3], float(sys.argv[4]), sys.argv[5]
    wanted = load(sys.argv[6], []) if len(sys.argv) > 6 else []
    start = time.time()
    state = load(state_path, {})
    sells = {c for c, v in (load(prices_path, {}).get('p') or {}).items() if 'hazi-hinam' in v}
    if not sells: print('hazihinam: no price data, skipping', flush=True); return
    out_dir = os.path.join(repo, 'img', 'p')
    have = {}
    for f in glob.glob(os.path.join(repo, 'data', 'catalog', 'c-*.json')):
        for e in json.load(open(f, encoding='utf-8')): have[e['c']] = e
    photos = {f.split('.')[0] for f in os.listdir(out_dir)} if os.path.isdir(out_dir) else set()
    try:
        from collect_images import square, dupes
        bad_photo = dupes()
    except Exception:
        square = None; bad_photo = set()

    def kind(c):
        e = have.get(c)
        if not e: return 0 if c in wanted else None
        if not e.get('i'): return 2
        if c not in photos and c not in bad_photo: return 1
        if not e.get('v'): return 3
        if re.search(r'\S', e.get('n', '')) and len(e.get('n', '')) == 20: return 4  # שם שנחתך בקובצי המחירים
        return None

    queue = []
    for c in set(wanted) | set(have):
        if c not in sells or INTERNAL.match(c) or age(state.get(c, '')) <= (7 if c in wanted else RECHECK): continue
        k = kind(c)
        if k is not None: queue.append((k, not c.startswith('729'), c))
    queue.sort()
    print('hazihinam queue', len(queue), {k: sum(1 for q in queue if q[0] == k) for k in range(5)}, flush=True)

    api = Api()
    delta = {}
    st = {'asked': 0, 'found': 0, 'ingredients': 0, 'nutrition': 0, 'images': 0, 'names': 0, 'mismatch': 0, 'errors': 0}
    for k, _, c in queue:
        if time.time() - start > minutes * 60: break
        st['asked'] += 1
        try:
            d = api.get(f'item/getItemByBarkod/{c}')
            it = ((d or {}).get('Results') or {}).get('Item')
            state[c] = TODAY.isoformat()
            if not it: continue
            if str(it.get('BarKod', '')).lstrip('0') != c.lstrip('0'): st['mismatch'] += 1; continue
            st['found'] += 1
            cur = have.get(c) or {}
            e = {'c': c}
            # תמונה: רק למוצר שיש לו (או יקבל עכשיו) רכיבים, ורק אם הברקוד בכתובת התמונה
            want_photo = square and c not in photos and c not in bad_photo
            gs1 = None
            if k in (0, 2, 3) or (k == 1 and not cur.get('v')):
                if it.get('IsAdditionalGS1Details') is not False:
                    g = api.get(f"item/GetItemGS1Details/{it['Id']}")
                    gs1 = (g or {}).get('Results') or None
                if gs1 and str(gs1.get('Barcode', '')).lstrip('0') != c.lstrip('0'): gs1 = None
            if gs1:
                ing = clean_ingredients(re.sub(r'\s+', ' ', str(gs1.get('IngredientSequenceandName') or '')).strip(' .'))
                if not cur.get('i') and ing and readable(ing) and looks_like_ingredients(ing):
                    e.update({'i': ing[:1500], 's': 'hazihinam', 'u': f"{it['Id']}/{c}", 'd': TODAY.isoformat()})
                    st['ingredients'] += 1
                v = nutrition(gs1, cur.get('n', ''))
                if v and not cur.get('v'): e['v'] = v; st['nutrition'] += 1
            has_ing = bool(cur.get('i') or e.get('i'))
            if want_photo and has_ing:
                urls = [x.get('FS_Image_File_Name') or x.get('Image_Url') for x in it.get('Images') or []] + [it.get('ImgBig')]
                good = [u for u in urls if u and re.search(rf'/Production/0*{c.lstrip("0")}/', u)]
                if good:
                    try:
                        data = square(api.get(good[0], binary=True, absolute=True))
                    except Exception:
                        data = None
                    if data:
                        os.makedirs(out_dir, exist_ok=True)
                        open(os.path.join(out_dir, c + '.webp'), 'wb').write(data); photos.add(c); st['images'] += 1
            name = tidy_name(str(it.get('Name') or '')).strip()
            if cur.get('n') and name and truncated_by(cur['n'], name): e['nf'] = name[:120]; st['names'] += 1
            if not cur:  # ברקוד שנסרק באתר ולא היה במאגר: מוצר חדש, עם השם מחצי חינם
                brand = str((gs1 or {}).get('ManufacturerName') or it.get('ManufacturerName') or '').strip()
                if not e.get('i') or not name or nonfood({'c': c, 'n': name, 'b': brand, 'i': e['i']}): continue
                e.update({'n': name[:120], 'b': brand[:60]})
            if len(e) > 1: delta[c] = e
        except Exception as ex:
            st['errors'] += 1
            print('hazihinam error', c, type(ex).__name__, flush=True)
            if st['errors'] >= 10: print('hazihinam: too many errors, stopping', flush=True); break
            time.sleep(DELAY * 5)
    json.dump(delta, open(delta_path, 'w', encoding='utf-8'), ensure_ascii=False)
    json.dump(state, open(state_path, 'w', encoding='utf-8'))
    print('hazihinam', st, 'requests', api.n, 'changed', len(delta), flush=True)


if __name__ == '__main__':
    main()
