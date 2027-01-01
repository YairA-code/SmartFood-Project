"""מחירים לדפי המוצר, מקובצי המחירים שהרשתות מפרסמות לפי חוק קידום התחרות בענף המזון.

collect_prices.py שומר לכל ברקוד, בכל רשת, את המחיר הנמוך והגבוה בסניפים שנבדקו ובכמה סניפים.
כאן בונים מזה קבצים קטנים לאתר, רק למוצרים שמוצגים באתר (עם רשימת רכיבים):

  data/prices/p-XX.json   ברקוד → [[רשת, מחיר נמוך, מחיר גבוה, סניפים], ...] מהזול ליקר (לפי שתי הספרות האחרונות)
  data/prices/meta.json   {"date": "YYYY-MM-DD", "products": N}

מחיר חריג מאוד ביחס לרשתות האחרות (פי 2.5 ומעלה, או פחות מ-40%) לא מוצג: כמעט תמיד זו טעות
יחידה בקובץ (מחיר לק"ג, למארז או ליחידה בודדת).

usage: python3 build_prices.py <prices.json> <catalog-dir> <out-dir>
"""
import datetime, glob, json, os, statistics, sys

src, cat, out = sys.argv[1], sys.argv[2], sys.argv[3]
data = json.load(open(src, encoding='utf-8'))
shown = set()
for f in glob.glob(os.path.join(cat, 'c-*.json')):
    for e in json.load(open(f, encoding='utf-8')):
        if e.get('i'): shown.add(e['c'])

# מוצר שסומן "לא נמצא במכירה" (z) וחזר לקובצי המחירים: הסימון יורד, והוא חוזר לחיפוש במיזוג הבא
for f in glob.glob(os.path.join(cat, 'c-*.json')):
    L = json.load(open(f, encoding='utf-8')); back = [e for e in L if e.get('z') and e['c'] in data['p']]
    for e in back: del e['z']
    if back: json.dump(L, open(f, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))

shards, n = {}, 0
for c, chains in data['p'].items():
    if c not in shown: continue
    rows = [[ch, round(v[0], 2), round(v[1], 2), v[2]] for ch, v in chains.items()]
    med = statistics.median(r[1] for r in rows)
    if len(rows) >= 3: rows = [r for r in rows if med * 0.4 <= r[1] <= med * 2.5]
    if not rows: continue
    rows.sort(key=lambda r: (r[1], r[0]))
    shards.setdefault(c[-2:], {})[c] = rows
    n += 1

# קובץ ריק או חלקי מאוד (נפילת רשת באיסוף) לא מוחק את המחירים שכבר באתר
# (תוצאה חלקית מתקבלת בכל זאת כשהמחירים שבאתר בני יותר משלושה ימים; תוצאה ריקה לעולם לא)
try:
    meta = json.load(open(os.path.join(out, 'meta.json'), encoding='utf-8'))
    age = (datetime.date.today() - datetime.date.fromisoformat(meta['date'])).days
    before = meta['products'] if age <= 3 else 0
except Exception: before = 0
if not n or n < before * 0.5:
    print('prices', n, 'products, was', before, '- keeping the existing files', flush=True)
    sys.exit(0)

os.makedirs(out, exist_ok=True)
for f in glob.glob(os.path.join(out, 'p-*.json')): os.remove(f)
for k, v in shards.items():
    json.dump(v, open(os.path.join(out, f'p-{k}.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
json.dump({'date': data['date'], 'products': n}, open(os.path.join(out, 'meta.json'), 'w'), separators=(',', ':'))
if data.get('x'):
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import scan_names
    scan_names.write(data['x'], cat, out)
print('prices', n, 'products in', len(shards), 'files, date', data['date'], flush=True)
