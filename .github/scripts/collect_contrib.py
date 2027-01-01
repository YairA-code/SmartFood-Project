"""רשימות רכיבים שמשתמשים שיתפו מצילום התווית (טופס גוגל → גיליון שפורסם כ-CSV).

כל תשובה עוברת בדיקה: ברקוד תקין, טקסט בעברית שנראה כמו רשימת רכיבים,
לא מוצר שאינו מזון, ורק למוצרים שעוד אין להם רכיבים. מה שעובר לא נכנס למאגר ישירות:
הבוט פותח PR נפרד לבדיקה (data/contrib/review-*.json) עם טבלה קריאה, ורק אחרי שהבעלים
ממזג אותו הרכיבים נכנסים למאגר בריצה הבאה. כך אף אחד מבחוץ לא יכול לפרסם באתר בלי אישור.

usage: python3 collect_contrib.py <catalog-dir> <delta.json>
כתובת ה-CSV נשמרת רק במחשב של הבעלים: בקובץ שבמשתנה TAVITLY_CONTRIB_CONFIG
(ברירת מחדל ~/Tavitly-collector/contrib.json). כשאין כתובת, הסקריפט לא עושה כלום.
"""
import csv, glob, io, json, os, re, sys, urllib.request
from datetime import date

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from quality import nonfood, bad_ingredients

CSV_URL = re.compile(r'^https://docs\.google\.com/spreadsheets/d/e/[\w-]+/pub\?(?:[\w=&-]*&)?output=csv(?:&[\w=-]*)?$')
MAX_PER_RUN = 60          # יותר מזה בריצה אחת זה כנראה הצפה, והשאר מחכה לריצה הבאה
MAX_TEXT = 1500           # רשימת רכיבים אמיתית כמעט אף פעם לא ארוכה מזה
WANTED_MARK = '#חסר'     # האתר שולח רק ברקוד + הסימון הזה כשמוצר שנסרק לא נמצא
MAX_WANTED = 300
SPAMMY = re.compile(r'https?:|www\.|\.com\b|\.co\.il|@|\d{7,}|(.)\1{6,}', re.I)


def clean(t, limit):
    t = re.sub(r'[\x00-\x1f<>]', ' ', str(t or ''))
    return re.sub(r'\s+', ' ', t).strip()[:limit]


def valid_gtin(code):
    # ספרת הביקורת של EAN-8 / UPC-A / EAN-13 / GTIN-14, כדי שמספר אקראי לא ייכנס
    if not re.fullmatch(r'\d{8}|\d{12,14}', code): return False
    d = [int(x) for x in code]
    check = d.pop()
    s = sum(x * (3 if i % 2 == 0 else 1) for i, x in enumerate(reversed(d)))
    return (10 - s % 10) % 10 == check


def looks_like_ingredients(t):
    if len(t) < 3 or len(t) > MAX_TEXT or bad_ingredients(t) or SPAMMY.search(t): return False
    letters = re.findall(r'[A-Za-zא-ת]', t)
    if not letters or sum(1 for ch in letters if 'א' <= ch <= 'ת') / len(letters) < 0.6: return False
    if len(re.findall(r'[,،;]', t)) >= 2: return True  # רשימה של כמה רכיבים, לא משפט אחד
    return single_ingredient(t)


# רכיב יחיד מהתווית ("100% בוטנים", "שמן זית כתית מעולה"): עד 4 מילים, וכל מילה מוכרת מרשימות
# הרכיבים שכבר במאגר (ocr-vocab.json), כדי שמשפט אקראי לא ייכנס בתור רשימת רכיבים
VOCAB = set()
def single_ingredient(t):
    if re.search(r'[^\u05D0-\u05EA\s%\d.,()\-]', t): return False
    words = re.findall(r'[\u05D0-\u05EA]{2,}', t)
    if not (1 <= len(words) <= 4) or sum(len(w) for w in words) < 3: return False
    return all(w in VOCAB or (w[0] in 'והבלמש' and w[1:] in VOCAB) for w in words)


def column(header, *keys):
    for i, h in enumerate(header):
        if any(k in h.lower() for k in keys): return i
    return None


def report(cat, have, wanted, path):
    """דוח יומי של סריקות בלי ציון (נשמר רק במחשב): מה זוהה, מה אינו מזון ומה לא נמצא בשום מקור. מחזיר רק מה שיש טעם לחפש"""
    out = {'date': date.today().isoformat(), 'not_food': {}, 'name_only': {}, 'unknown': []}
    keep = []
    for c in wanted:
        k = c.lstrip('0')
        cur = have.get(c) or have.get(k)
        if cur and cur.get('i'): continue  # בינתיים נוספה רשימה
        try: x = json.load(open(os.path.join(os.path.dirname(cat), 'prices', f'x-{k[-2:]}.json'), encoding='utf-8')).get(k)
        except Exception: x = None
        if x and x[1]: out['not_food'][c] = x[0]; continue
        keep.append(c)
        name = (cur or {}).get('n') or (x or [''])[0]
        if name: out['name_only'][c] = name
        else: out['unknown'].append(c)
    json.dump(out, open(path.replace('.json', '-report.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print('scan report: not food', len(out['not_food']), 'name only', len(out['name_only']), 'unknown', len(out['unknown']), flush=True)
    return keep


def main(cat, out_path):
    cfg = os.environ.get('TAVITLY_CONTRIB_CONFIG') or os.path.expanduser('~/Tavitly-collector/contrib.json')
    try: url = json.load(open(cfg, encoding='utf-8')).get('csv', '')
    except Exception: url = ''
    if not url:
        print('contrib: no form configured', flush=True); return
    if not CSV_URL.match(url):
        print('contrib: csv url is not a published Google Sheet, skipping', flush=True); return
    req = urllib.request.Request(url, headers={'User-Agent': 'Tavitly-collector'})
    raw = urllib.request.urlopen(req, timeout=60).read().decode('utf-8')
    rows = list(csv.reader(io.StringIO(raw)))
    if not rows: return
    header, rows = rows[0], rows[1:]
    ci, ni, ti = column(header, 'ברקוד', 'barcode'), column(header, 'שם', 'name'), column(header, 'רכיבים', 'ingredients')
    if ci is None or ti is None:
        print('contrib: form columns not found', header, flush=True); return

    try: VOCAB.update(json.load(open(os.path.join(cat, 'ocr-vocab.json'), encoding='utf-8')))
    except Exception: pass
    have = {}
    for f in glob.glob(os.path.join(cat, 'c-*.json')):
        for e in json.load(open(f, encoding='utf-8')): have[e['c']] = e

    today = date.today().isoformat()
    wanted = []  # ברקודים שנסרקו באתר ולא נמצאו: הבוט מחפש אותם קודם
    delta, stats = {}, {'rows': len(rows), 'bad_code': 0, 'has_ingredients': 0, 'bad_text': 0, 'nonfood': 0, 'no_name': 0, 'capped': 0}
    for r in rows:  # מהישן לחדש: תשובה מאוחרת יותר לאותו ברקוד מחליפה את הקודמת
        get = lambda i: r[i] if i is not None and i < len(r) else ''
        code = re.sub(r'\D', '', get(ci))
        if not valid_gtin(code): stats['bad_code'] += 1; continue
        cur = have.get(code)
        if cur and cur.get('i'): stats['has_ingredients'] += 1; continue
        text, name = clean(get(ti), 4000), clean(get(ni), 200)
        if text == WANTED_MARK:
            if re.fullmatch(r'0?2\d{12}|2\d{7}', code) or re.fullmatch(r'0+|7290000000\d{3}|1234567890\d+', code):
                stats['store_or_test'] = stats.get('store_or_test', 0) + 1; continue  # מדבקה של החנות או מספר לניסיון: אין מה לחפש
            if code in wanted: wanted.remove(code)
            wanted.append(code)
            continue
        if not looks_like_ingredients(text): stats['bad_text'] += 1; continue
        if not cur and (not name or SPAMMY.search(name)): stats['no_name'] += 1; continue
        probe = {'c': code, 'n': (cur or {}).get('n') or name, 'b': (cur or {}).get('b', ''), 'i': text}
        if nonfood(probe): stats['nonfood'] += 1; continue
        entry = {'c': code, 'i': text, 's': 'users', 'd': today}
        if not cur: entry.update({'n': name, 'b': ''})
        if code not in delta and len(delta) >= MAX_PER_RUN: stats['capped'] += 1; continue
        delta[code] = entry
    json.dump(delta, open(out_path, 'w', encoding='utf-8'), ensure_ascii=False)
    if os.environ.get('TAVITLY_WANTED'):
        wanted = report(cat, have, wanted, os.environ['TAVITLY_WANTED'])
        json.dump(wanted[-MAX_WANTED:][::-1], open(os.environ['TAVITLY_WANTED'], 'w'))  # החדשים קודם
    print('contrib wanted barcodes', len(wanted), flush=True)
    print('contrib', len(delta), 'accepted', stats, flush=True)


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
