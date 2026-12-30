"""רשימות רכיבים, טבלאות תזונתיות ותמונות מרמי לוי אונליין.

רמי לוי מציגה באתר את נתוני היצרן מהמאגר של GS1 ישראל (שדה gs): רכיבים וערכים תזונתיים.
הקטלוג המלא של הסניף המקוון (כ-7,600 פריטים) עובר בכ-80 בקשות של 100 פריטים, אחת לכמה שניות,
בלי הרשמה ובלי כניסה לחשבון. robots.txt של האתר מתיר את הנתיבים האלה.

נשמר רק מה שעובר את בדיקות האמינות (עברית קריאה שנראית כמו רשימת רכיבים, טבלה תקינה),
ורק כשאין לנו עדיין רכיבים או טבלה ממקור אחר (חוץ מ-Open Food Facts).
מוצר שאין לנו בכלל נוסף כמוצר חדש עם השם והמותג מרמי לוי, אם הוא מזון.
תמונה (img/p/<ברקוד>.webp, אם אין עדיין): רק כשהברקוד מופיע בכתובת התמונה.

usage: python3 collect_ramilevy.py <catalog-dir> <delta.json> [max-minutes] [repo-dir-for-images]
"""
import datetime, glob, io, json, os, re, sys, time, urllib.request

cat, delta_path = sys.argv[1], sys.argv[2]
minutes = float(sys.argv[3]) if len(sys.argv) > 3 else 30
repo = sys.argv[4] if len(sys.argv) > 4 else ''
API = 'https://www.rami-levy.co.il/api/catalog'
IMG = 'https://img.rami-levy.co.il'
STORE = '331'  # הסניף המקוון עם הקטלוג הגדול ביותר
UA = {'User-Agent': 'Mozilla/5.0 (compatible; Tavitly-ingredients; +https://tavitly.co.il/)', 'Content-Type': 'application/json'}
DELAY = 4
PAGE = 100
MAX_IMAGES = 400  # בכל ריצה, כדי שהורדת התמונות לא תקצר את איסוף הנתונים
TODAY = datetime.date.today().isoformat()
start = time.time()
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from quality import nonfood, bad_ingredients, clean_ingredients, bad_nutrition, alcohol_energy


def readable(text):
    letters = re.findall(r'[A-Za-z֐-׿]', text)
    heb = re.findall(r'[֐-׿]', text)
    # רשימה ארוכה, או רכיב יחיד קצר ("100% בוטנים", "שמן זית"): 3 אותיות עברית לפחות, ורובן בעברית
    short = len(text.split()) <= 4 and len(heb) >= 3
    return (len(heb) > 12 or short) and len(heb) / max(1, len(letters)) > 0.85


JUNK = re.compile(r'ערכים תזונתיים|סימון תזונתי|קלוריות|ל-?100 ?(גרם|מ"ל|גר)|מבצע|משלוח|הוסף לסל|יבואן|יצרן:')
def looks_like_ingredients(t):
    t = t.strip()
    if not (3 <= len(t) <= 1500) or JUNK.search(t) or bad_ingredients(t): return False
    items = [x for x in re.split(r'[,،;]', t) if x.strip()]
    # סיומת אלרגנים ("סולת חיטה - מכיל גלוטן") לא נספרת: בלעדיה מוצר מרכיב אחד נפסל כטקסט ארוך מדי
    core = re.sub(r'\s*[-–(,.]*\s*מכיל(ה)?\s.*$', '', t)
    return len(items) >= 2 or 1 <= len(core.split()) <= 4


def row_name(n):
    n = n.replace('‎', '').strip()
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
def nutrition(gs, name=''):
    rows, per = [], ''
    for r in gs.get('Nutritional_Values') or []:
        f = next((x for x in r.get('fields') or [] if '100' in str(x.get('col_label', ''))), None)
        if not f or f.get('value') in (None, ''): continue
        per = per or str(f['col_label']).replace('ל-', '').strip()
        val = str(f['value']).strip()
        if val.startswith('L '): val = 'פחות מ ' + val[2:].strip()
        unit = str(f.get('UOM') or '').strip()
        rows.append([row_name(str(r.get('label', ''))), val[:40], UNIT.get(unit, unit)[:10]])
    v = {'p': (per or '100 גרם')[:40], 'r': rows[:20], 's': 'ramilevy'}
    if len(rows) < 3: return alcohol_energy(name, v)
    return v if not bad_nutrition(v) else None


def page(frm):
    body = json.dumps({'store': STORE, 'aggs': 0, 'from': frm, 'size': PAGE}).encode()
    with urllib.request.urlopen(urllib.request.Request(API, data=body, headers=UA, method='POST'), timeout=60) as r:
        return json.load(r)


def save_image(code, path):
    if not repo or not re.fullmatch(rf'/product/{code}/(trim|large|small)\.jpg', path or ''): return False
    out = os.path.join(repo, 'img', 'p', code + '.webp')
    if os.path.exists(out) or code in BAD: return False
    try:
        from collect_images import square
        with urllib.request.urlopen(urllib.request.Request(IMG + path, headers={'User-Agent': UA['User-Agent']}), timeout=40) as r:
            data = square(r.read())
    except Exception:
        return False
    if not data: return False
    os.makedirs(os.path.dirname(out), exist_ok=True)
    open(out, 'wb').write(data)
    return True


try:
    from collect_images import dupes
    BAD = dupes()
except Exception:
    BAD = set()


def main():
    have = {}
    for f in glob.glob(os.path.join(cat, 'c-*.json')):
        for e in json.load(open(f, encoding='utf-8')): have[e['c']] = e
    delta = {}
    st = {'items': 0, 'ingredients': 0, 'nutrition': 0, 'new': 0, 'images': 0, 'errors': 0}
    frm, total = 0, None
    while total is None or frm < total:
        if time.time() - start > minutes * 60: break
        try: d = page(frm)
        except Exception:
            st['errors'] += 1
            if st['errors'] >= 5: break
            time.sleep(DELAY * 5); continue
        total = int(d.get('total') or 0)
        items = d.get('data') or []
        if not items: break
        frm += PAGE
        time.sleep(DELAY)
        for p in items:
            st['items'] += 1
            c = str(p.get('barcode') or '').strip().lstrip('0')
            if not re.fullmatch(r'\d{8,14}', c) or re.match(r'^7290000000\d{3}$', c): continue
            gs = p.get('gs') or {}
            cur = have.get(c)
            e = {'c': c}
            ing = clean_ingredients(re.sub(r'\s+', ' ', str(gs.get('Ingredient_Sequence_and_Name') or '')).strip(' .'))
            if ing and readable(ing) and looks_like_ingredients(ing) and (not cur or not cur.get('i') or cur.get('s') == 'off'):
                e.update({'i': ing[:1500], 's': 'ramilevy', 'u': str(p.get('id') or ''), 'd': TODAY})
                st['ingredients'] += 1
            v = nutrition(gs, cur['n'] if cur else str(p.get('name') or ''))
            if v and (not cur or not cur.get('v') or cur['v'].get('off')):
                e['v'] = v; st['nutrition'] += 1
            k = '/'.join(x for x in ((p.get('department') or {}).get('slug'), (p.get('group') or {}).get('slug'), (p.get('subGroup') or {}).get('slug')) if x)
            if not cur:
                name = str(p.get('name') or '').strip()
                brand = str(gs.get('BrandName') or '').strip()
                if not e.get('i') or not name or nonfood({'c': c, 'n': name, 'b': brand, 'i': e.get('i', ''), 'k': k}): continue
                e.update({'n': name[:120], 'b': brand[:60]})
                if k: e['k'] = k[:200]
                st['new'] += 1
            if st['images'] < MAX_IMAGES and (e.get('i') or (cur and cur.get('i'))) and save_image(c, ((p.get('images') or {}).get('trim') or (p.get('images') or {}).get('original') or '')):
                st['images'] += 1
                time.sleep(1)
            if len(e) > 1: delta[c] = e
    json.dump(delta, open(delta_path, 'w', encoding='utf-8'), ensure_ascii=False)
    print('ramilevy', st, 'total', total, 'changed', len(delta), flush=True)


if __name__ == '__main__':
    main()
