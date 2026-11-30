"""איסוף רשימות רכיבים וטבלאות ערכים תזונתיים מדפי המוצרים של ויקטורי אונליין.

robots.txt של ויקטורי מתיר את כל האתר חוץ מ-/api. עוברים על מפת האתר (sitemap)
של המוצרים, דף אחד כל כמה שניות, ומכל דף לוקחים רק עובדות: ברקוד, שם, מותג,
רשימת רכיבים וטבלת ערכים תזונתיים. תמונות לא נלקחות (זכויות יוצרים).
מוצר שהברקוד שלו לא במאגר נוסף אליו. המקור מוצג באתר עם קישור לדף.

מה כבר נבדק נשמר בקובץ מצב, כדי שכל ריצה תמשיך מאיפה שהקודמת עצרה,
ודף נבדק שוב רק אחרי 60 יום.

usage: python3 collect_victory.py <catalog-dir> <state.json> <delta-out.json> [max-minutes] [delay-seconds]
"""
import json, os, re, sys, time, html, glob, datetime, urllib.request, urllib.parse

cat, state_path, delta_path = sys.argv[1], sys.argv[2], sys.argv[3]
budget = float(sys.argv[4]) * 60 if len(sys.argv) > 4 else 60 * 60
delay = float(sys.argv[5]) if len(sys.argv) > 5 else 6
UA = {'User-Agent': 'Mozilla/5.0 (compatible; Tavitly-ingredients; +https://yaira-code.github.io/SmartFood-Project/)'}
SITEMAP = 'https://www.victoryonline.co.il/sitemap/products.xml'
TODAY = datetime.date.today()
start = time.time()

def get(url):
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30) as r:
            return r.status, r.read().decode('utf-8', 'replace')
    except urllib.error.HTTPError as e:
        return e.code, ''
    except Exception:
        return 0, ''

def text(s):
    return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', s))).strip()

# מפתחות הטבלה של ויקטורי -> השם והיחידה בטבלה שלנו (js/nutrition.js)
KEYS = {
    'energy': ('אנרגיה', 'קל'), 'fat': ('שומנים', 'גרם'), 'saturatedFat': ('מתוכם שומן רווי', 'גרם'),
    'transFat': ('חומצות שומן טרנס', 'גרם'), 'cholesterol': ('כולסטרול', 'מג'), 'sodium': ('נתרן', 'מג'),
    'carbohydrates': ('פחמימות', 'גרם'), 'sugars': ('סוכרים מתוך פחמימות', 'גרם'),
    'sugarTeaspoons': ('כפיות סוכר', ''), 'polyols': ('רב-כהליים', 'גרם'), 'dietaryFiber': ('סיבים תזונתיים', 'גרם'),
    'fiber': ('סיבים תזונתיים', 'גרם'), 'protein': ('חלבונים', 'גרם'), 'proteins': ('חלבונים', 'גרם'),
    'calcium': ('סידן', 'מג'), 'vitaminD': ('ויטמין D', 'מקג'),
}
UNITS = {'קלוריות': 'קל', 'קק"ל': 'קל', 'קק״ל': 'קל', 'גרם': 'גרם', 'גר': 'גרם', 'מג': 'מג', 'מ"ג': 'מג', 'מ״ג': 'מג',
         'מיקרוגרם': 'מקג', 'מקג': 'מקג', 'מק"ג': 'מקג', 'מק״ג': 'מקג', 'כפיות': ''}

def valid_gtin(code):
    """ברקוד אמיתי (EAN-8/UPC-12/EAN-13/GTIN-14) עם ספרת ביקורת תקינה. קודים פנימיים של הרשת (מוצרים בשקילה) לא עוברים."""
    if not code.isdigit() or not 8 <= len(code) <= 14: return False
    digits = [int(x) for x in code]
    body, check = digits[:-1], digits[-1]
    # משקלים 3,1,3,1... מהספרה הימנית של הגוף
    total = sum(d * (3 if k % 2 == 0 else 1) for k, d in enumerate(reversed(body)))
    return (10 - total % 10) % 10 == check

def parse(page):
    prod = None
    for m in re.finditer(r'<script type="application/ld\+json">(.*?)</script>', page, re.S):
        try: d = json.loads(m.group(1))
        except Exception: continue
        if isinstance(d, dict) and d.get('@type') == 'Product': prod = d; break
    if not prod: return None
    code = re.sub(r'\D', '', str(prod.get('sku', ''))).lstrip('0')
    if not valid_gtin(code): return None
    brand = prod.get('brand') or {}
    out = {'c': code, 'n': html.unescape(str(prod.get('name', '')))[:120].strip(),
           'b': html.unescape(str(brand.get('name', '') if isinstance(brand, dict) else brand))[:60].strip()}
    m = re.search(r'>רשימת רכיבים</p>\s*<p[^>]*>(.*?)</p>', page, re.S)
    ing = text(m.group(1)) if m else ''
    if ing and len(ing) <= 1500 and re.search(r'[֐-׿]', ing): out['i'] = ing
    t = re.search(r'data-role="nutrition-table".*?</table>', page, re.S)
    if t:
        tb = t.group(0)
        per = re.search(r'scope="col">\s*ל-?\s*([^<]+?)\s*</th>', tb)
        rows, seen = [], set()
        for key, name, val in re.findall(r'data-nutrient-key="([^"]+)"><td[^>]*>(.*?)</td><td[^>]*>(.*?)</td>', tb, re.S):
            val = text(val)
            if not val: continue
            # "L 0.5" ו-"<0.5" בדף של ויקטורי פירושם "פחות מ-0.5"
            vm = re.match(r'^(פחות מ-?\s*|L\s*|<\s*)?([\d.,]+)\s*(.*)$', val)
            less = 'פחות מ ' if vm and vm.group(1) else ''
            if key in KEYS:
                he, unit = KEYS[key]
                if vm: num, unit = less + vm.group(2), UNITS.get(vm.group(3).strip(), unit)
                else: num = val
            else:
                he = re.sub(r'\s*\([^)]*\)\s*$', '', text(name))
                num, unit = (less + vm.group(2), UNITS.get(vm.group(3).strip(), vm.group(3).strip())) if vm else (val, '')
            num = num.strip()
            if he in seen: continue
            seen.add(he); rows.append([he, num[:20], unit[:10]])
        if len(rows) >= 3:
            out['v'] = {'p': (per.group(1).strip() if per else '100 גרם')[:20], 'r': rows[:20], 's': 'victory'}
    return out

# ——— מצב: אילו דפים כבר נבדקו ———
try: state = json.load(open(state_path, encoding='utf-8'))
except Exception: state = {}
st, xml = get(SITEMAP)
urls = re.findall(r'<loc>([^<]+)</loc>', xml) if st == 200 else []
print('sitemap', st, len(urls), flush=True)
def due(u):
    d = state.get(u)
    try: return d is None or (TODAY - datetime.date.fromisoformat(d)).days > 60
    except Exception: return True
todo = [u for u in urls if due(u)]
print('to check', len(todo), flush=True)

shards = {}
for f in sorted(glob.glob(os.path.join(cat, 'c-*.json'))):
    for e in json.load(open(f, encoding='utf-8')): shards[e['c']] = e

delta, pages, found_i, found_v, new = {}, 0, 0, 0, 0
for u in todo:
    if time.time() - start > budget: break
    status, page = get(u)
    pages += 1
    time.sleep(delay)
    if status != 200 or not page: continue
    state[u] = TODAY.isoformat()
    p = parse(page)
    if not p: continue
    slug = urllib.parse.urlparse(u).path.split('/product/', 1)[-1]
    cur = shards.get(p['c'])
    entry = dict(cur) if cur else {'c': p['c'], 'n': p['n'], 'b': p['b']}
    changed = False
    # רשימת רכיבים: רק אם אין לנו עדיין, או שמה שיש מגיע מ-Open Food Facts
    if p.get('i') and (not entry.get('i') or entry.get('s') == 'off'):
        entry.update(i=p['i'], s='victory', u=slug, d=TODAY.isoformat()); entry.pop('x', None)
        changed = True; found_i += 1
    # טבלה: אם אין, או שהקיימת מ-Open Food Facts (הטבלה מדף הרשת עדכנית יותר)
    if p.get('v') and (not entry.get('v') or entry['v'].get('off')):
        entry['v'] = p['v']
        if 'u' not in entry: entry['u'] = slug
        changed = True; found_v += 1
    if changed or not cur:
        if not cur: new += 1
        delta[p['c']] = entry
        shards[p['c']] = entry
    if pages % 100 == 0:
        print('pages', pages, 'ingredients', found_i, 'nutrition', found_v, 'new', new, flush=True)
        json.dump(state, open(state_path, 'w', encoding='utf-8'), ensure_ascii=False)

json.dump(state, open(state_path, 'w', encoding='utf-8'), ensure_ascii=False)
json.dump(delta, open(delta_path, 'w', encoding='utf-8'), ensure_ascii=False)
print(f'victory pages={pages} ingredients={found_i} nutrition={found_v} new_products={new} changed={len(delta)}', flush=True)
