"""תמונות מוצרים מ-Open Food Facts (רישיון CC BY-SA) למאגר.

הקלט: קובץ JSONL עם שורה לכל מוצר מהייצוא הציבורי של Open Food Facts
(השדות code, product_name, brands, image_small_url), מסונן לברקודים שבמאגר.
לכל מוצר נשמר בשדה im רק הנתיב של תמונת החזית בלי הגודל, למשל
"729/000/068/8077/front_he.29". האתר מוסיף לו ".200.jpg" או ".400.jpg".

בדיקת התאמה: ברקוד ישראלי (729) לפעמים עובר ממוצר למוצר, ובמאגר הפתוח יש גם טעויות.
משווים את השם והיצרן אצלנו לשם ולמותג שם לפי צירופים של 3 אותיות (השמות ברשתות מקוצרים,
"יוג." במקום "יוגורט"). דמיון של פחות מ-15%: התמונה לא נכנסת. עדיף בלי תמונה מתמונה של מוצר אחר.
כשהשם במאגר הפתוח רק באנגלית אין במה להשוות, ובבדיקה מדגמית הם התאימו (תרגום של אותו מוצר).

usage: python3 add_images.py <catalog-dir> <off.jsonl>
       curl -s <ייצוא CSV של Open Food Facts> | gunzip | python3 add_images.py <catalog-dir> -
       (עם "-" הקלט הוא קובץ ה-CSV המלא, והסינון לברקודים שלנו נעשה תוך כדי קריאה, בלי לשמור אותו)
"""
import json, os, re, sys, glob

cat, src = sys.argv[1], sys.argv[2]
PATH = re.compile(r'^https://images\.openfoodfacts\.org/images/products/([0-9][0-9/]*/[a-z0-9_-]+\.[0-9]+)\.200\.jpg$')
FIN = str.maketrans('ךםןףץ', 'כמנפצ')


def grams(t):
    t = re.sub(r'[^\u05D0-\u05EAa-z]', ' ', str(t or '').lower().translate(FIN))
    return {w[i:i + 3] for w in t.split() if len(w) >= 3 for i in range(len(w) - 2)}


def similar(e, r):
    a = grams(e.get('n')) | grams(e.get('b'))
    b = grams(r.get('product_name')) | grams(r.get('brands'))
    if not a or not b: return True  # אין במה להשוות
    return len(a & b) / min(len(a), len(b)) >= 0.15


# טבלאות ערכים מועמדות למוצרים שאין להם טבלה אצלנו: לקובץ בדיקה בלבד, לא לקטלוג.
# נתוני מתנדבים, ולכן רק טבלה מלאה ל-100 שהקלוריות בה מתאימות לשאר הערכים, ושיש לה צילום טבלה להשוואה
TABLES_OUT = os.environ.get('OFF_TABLES_OUT', '')
NUT = ['energy-kcal_100g', 'fat_100g', 'saturated-fat_100g', 'carbohydrates_100g', 'sugars_100g', 'proteins_100g', 'sodium_100g']


def table(get):
    try: kcal, fat, sat, carb, sug, prot, na = (float(get(k)) for k in NUT)
    except ValueError: return None
    try: fiber = float(get('fiber_100g'))
    except ValueError: fiber = 0
    if kcal <= 5 or min(fat, sat, carb, sug, prot, na) < 0 or fat + carb + prot > 101 or na > 8: return None
    if sat > fat + .05 or sug > carb + .05: return None
    if abs(9 * fat + 4 * carb + 4 * prot + 2 * fiber - kcal) > max(8, .08 * kcal): return None
    return [round(x, 2) for x in (kcal, fat, sat, carb, sug, prot, na * 1000)]


off = {}
tables = {}
if src == '-':
    import csv
    csv.field_size_limit(10 ** 9)
    every = [e for f in glob.glob(os.path.join(cat, 'c-*.json')) for e in json.load(open(f, encoding='utf-8'))]
    mine = {e['c'].lstrip('0') for e in every}
    no_table = {e['c'].lstrip('0'): e for e in every if e.get('i') and not e.get('v')} if TABLES_OUT else {}
    rows = csv.reader(sys.stdin, delimiter='\t', quoting=csv.QUOTE_NONE)
    head = next(rows)
    ix = {k: head.index(k) for k in ('code', 'product_name', 'brands', 'image_small_url')}
    nx = {k: head.index(k) for k in NUT + ['fiber_100g', 'image_nutrition_url', 'quantity'] if k in head}
    for row in rows:
        if len(row) <= max(ix.values()): continue
        c = row[ix['code']].lstrip('0')
        if c in mine: off[c] = {k: row[i] for k, i in ix.items()}
        if c in no_table and len(nx) == len(NUT) + 3 and len(row) > max(nx.values()) and row[nx['image_nutrition_url']]:
            v = table(lambda k: row[nx[k]])
            if v: tables[no_table[c]['c']] = {'n': no_table[c]['n'], 'off': row[ix['product_name']], 'q': row[nx['quantity']], 'v': v, 'img': row[nx['image_nutrition_url']]}
    if len(off) < 1000:  # הייצוא נקטע או השתנה: לא נוגעים במאגר
        sys.exit(f'only {len(off)} products found in the export, skipping')
    if TABLES_OUT:
        json.dump(tables, open(TABLES_OUT, 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
        print('table candidates for review', len(tables))
else:
    for line in open(src, encoding='utf-8'):
        try: r = json.loads(line)
        except Exception: continue
        off[r['code'].lstrip('0')] = r

try: BAD_OFF = {k for k in json.load(open(os.path.join(cat, 'bad-off-images.json'), encoding='utf-8')) if not k.startswith('_')}
except Exception: BAD_OFF = set()
added = changed = removed = rejected = 0
for f in sorted(glob.glob(os.path.join(cat, 'c-*.json'))):
    entries = json.load(open(f, encoding='utf-8'))
    dirty = False
    for e in entries:
        r = off.get(e['c'].lstrip('0'))
        m = PATH.match((r or {}).get('image_small_url') or '')
        im = m.group(1) if m else None
        if im and e['c'].startswith('729') and re.search(r'[\u05D0-\u05EA]', r.get('product_name') or '') and not similar(e, r):
            im = None; rejected += 1
        if e['c'] in BAD_OFF: im = None  # סומנה ידנית כלא מתאימה
        if r is None:
            continue  # לא נמצא בייצוא: משאירים מה שיש
        if im and e.get('im') != im:
            if e.get('im'): changed += 1
            else: added += 1
            e['im'] = im; dirty = True
        elif not im and e.get('im'):
            e.pop('im'); removed += 1; dirty = True
    if dirty:
        json.dump(entries, open(f, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
total = sum(1 for f in glob.glob(os.path.join(cat, 'c-*.json')) for e in json.load(open(f, encoding='utf-8')) if e.get('im') and e.get('i'))
print('images added', added, 'changed', changed, 'removed', removed, 'rejected (name mismatch)', rejected, 'products with ingredients and image', total)
