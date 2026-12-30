"""מסמן מוצרים שלא נמצאו במכירה (z = תאריך הבדיקה): הם יוצאים מהחיפוש, מהרשימות ומההמלצות, וסריקה שלהם עדיין עובדת.

מסומן רק מוצר שמתקיימים בו כל התנאים:
  - המקור שלו הוא טיב טעם או פרש מרקט, ששתיהן מפרסמות קובצי מחירים, והוא לא מופיע במחירים של אף רשת:
    לא היום ולא במחירים שפרסמנו בשבועיים האחרונים (recent.json)
  - ארבע רשתות נשאלו עליו עכשיו לפי הברקוד, ובאף אחת הוא לא פעיל בשום סניף
  - אין לו צילום אריזה של הבעלים, ואף אחד לא סרק אותו לאחרונה (keep.json)
מקורות אחרים לא מסומנים: אין איך לדעת. ביקורת: 50 מוצרים שיש להם היום מחיר בטיב טעם חייבים לחזור כ"נמכרים",
אחרת התשובה של האתר לא אמינה ולא מסמנים כלום. מוצר שחוזר לקובצי המחירים יורד מהסימון ב-build_prices.py.

usage: mark_unsold.py <catalog-dir> <prices-today.json> <recent.json> <keep.json>
"""
import datetime, glob, json, os, sys, time, urllib.parse, urllib.request

UA = {'User-Agent': 'Mozilla/5.0 (compatible; Tavitly-ingredients; +https://tavitly.co.il/)'}
SITES = {'tivtaam': ('www.tivtaam.co.il', 1062), 'freshmarket': ('www.freshmarket.co.il', 1522),
         'superdosh': ('www.superdosh.co.il', 1582), 'yuda': ('www.yuda.co.il', 1492)}
OWN = ('tivtaam', 'freshmarket')
BATCH, DELAY = 90, 5
load = lambda p: json.load(open(p, encoding='utf-8'))
key = lambda c: str(c).lstrip('0')


def sold(site, codes):
    """הברקודים מתוך הרשימה שפעילים עכשיו בסניף אחד לפחות"""
    host, rid = SITES[site]
    q = urllib.parse.quote(json.dumps({'must': {'term': {'barcode': codes}}}))
    url = f'https://{host}/v2/retailers/{rid}/products?appId=4&filters={q}&from=0&size=100'
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=40) as r: prods = json.load(r)['products']
    time.sleep(DELAY)
    ask = {key(c) for c in codes}
    if any(key(p.get('barcode')) not in ask for p in prods): sys.exit(f'{site}: הסינון לא עבד, לא מסמנים כלום')
    return {key(p['barcode']) for p in prods if any(b.get('isActive') and b.get('isVisible', True)
            for b in (p.get('branches') or {}).values() if isinstance(b, dict))}


cat, prices, recent, keep = sys.argv[1:5]
prices = load(prices)['p']
if len(prices) < 20000: sys.exit('קובצי המחירים חלקיים, לא מסמנים כלום')
safe = {key(c) for c in prices} | {key(c) for c in load(recent)} | {key(c) for c in load(keep)}
files = {f: load(f) for f in sorted(glob.glob(os.path.join(cat, 'c-*.json')))}
todo = [e['c'] for L in files.values() for e in L if e.get('i') and not e.get('po') and (e.get('z') or e.get('s') in OWN) and key(e['c']) not in safe]
control = [c for c, v in prices.items() if 'tivtaam' in v][:50]
if len(sold('tivtaam', control)) < 45: sys.exit('הביקורת נכשלה, לא מסמנים כלום')
for s in SITES:
    for i in range(0, len(todo), BATCH): safe |= sold(s, todo[i:i + BATCH])
gone, day, n, back = {key(c) for c in todo} - safe, datetime.date.today().isoformat(), 0, 0
for f, L in files.items():
    for e in L:
        if key(e['c']) in gone: n += 1; e['z'] = day
        elif e.pop('z', None): back += 1
    json.dump(L, open(f, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print('asked', len(todo), 'unsold', n, 'back', back)
