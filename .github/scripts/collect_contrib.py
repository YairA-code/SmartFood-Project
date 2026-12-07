"""רשימות רכיבים שמשתמשים שיתפו מצילום התווית (טופס גוגל → גיליון שפורסם כ-CSV).

כל תשובה עוברת בדיקה: ברקוד תקין, טקסט בעברית שנראה כמו רשימת רכיבים,
לא מוצר שאינו מזון, ורק למוצרים שעוד אין להם רכיבים. מה שעובר נכנס ל-PR היומי,
ומתפרסם רק אחרי שהבעלים ממזג אותו.

usage: python3 collect_contrib.py <catalog-dir> <delta.json>
כתובת ה-CSV נמצאת ב-contrib.json שליד הסקריפט. כשהיא ריקה, הסקריפט לא עושה כלום.
"""
import csv, glob, io, json, os, re, sys, urllib.request
from datetime import date

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from quality import nonfood, bad_ingredients

CSV_URL = re.compile(r'^https://docs\.google\.com/spreadsheets/d/e/[\w-]+/pub\?(?:[\w=&-]*&)?output=csv(?:&[\w=-]*)?$')
MAX_PER_RUN = 300


def clean(t, limit):
    t = re.sub(r'[\x00-\x1f<>]', ' ', str(t or ''))
    return re.sub(r'\s+', ' ', t).strip()[:limit]


def looks_like_ingredients(t):
    if len(t) < 15 or bad_ingredients(t): return False
    letters = re.findall(r'[A-Za-zא-ת]', t)
    if not letters or sum(1 for ch in letters if 'א' <= ch <= 'ת') / len(letters) < 0.6: return False
    return len(re.findall(r'[,،;]', t)) >= 2  # רשימה של כמה רכיבים, לא משפט אחד


def column(header, *keys):
    for i, h in enumerate(header):
        if any(k in h.lower() for k in keys): return i
    return None


def main(cat, out_path):
    try: url = json.load(open(os.path.join(HERE, 'contrib.json'), encoding='utf-8')).get('csv', '')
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

    have = {}
    for f in glob.glob(os.path.join(cat, 'c-*.json')):
        for e in json.load(open(f, encoding='utf-8')): have[e['c']] = e

    today = date.today().isoformat()
    delta, stats = {}, {'rows': len(rows), 'bad_code': 0, 'has_ingredients': 0, 'bad_text': 0, 'nonfood': 0, 'no_name': 0}
    for r in rows:  # מהישן לחדש: תשובה מאוחרת יותר לאותו ברקוד מחליפה את הקודמת
        get = lambda i: r[i] if i is not None and i < len(r) else ''
        code = re.sub(r'\D', '', get(ci))
        if not 8 <= len(code) <= 14: stats['bad_code'] += 1; continue
        cur = have.get(code)
        if cur and cur.get('i'): stats['has_ingredients'] += 1; continue
        text, name = clean(get(ti), 4000), clean(get(ni), 200)
        if not looks_like_ingredients(text): stats['bad_text'] += 1; continue
        if not cur and not name: stats['no_name'] += 1; continue
        probe = {'c': code, 'n': (cur or {}).get('n') or name, 'b': (cur or {}).get('b', ''), 'i': text}
        if nonfood(probe): stats['nonfood'] += 1; continue
        entry = {'c': code, 'i': text, 's': 'users', 'd': today}
        if not cur: entry.update({'n': name, 'b': ''})
        delta[code] = entry
        if len(delta) >= MAX_PER_RUN: break
    json.dump(delta, open(out_path, 'w', encoding='utf-8'), ensure_ascii=False)
    print('contrib', len(delta), 'accepted', stats, flush=True)


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
