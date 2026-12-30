#!/usr/bin/env python3
"""הודעות ההחזרה (ריקול) של משרד הבריאות על מזון → data/recalls.json

usage: collect_recalls.py <out.json>

המקור: דפי ההודעות הרשמיים ב-gov.il, דרך אותה כתובת ציבורית שהדפים עצמם קוראים. בקשה כל 3 שניות, והודעה
שכבר נקראה לא נקראת שוב אלא אם הכותרת שלה השתנתה. נשמר רק מה שכתוב בהודעה: כותרת, תאריך, הסיבה, והברקודים שמופיעים
בטקסט ועוברים את ספרת הביקורת. הודעה בלי ברקוד נשמרת לרשימה, אבל לא מסומנת על אף מוצר.
"""
import datetime, html, json, os, re, sys, time, urllib.parse, urllib.request

API = 'https://openapi-gc.digital.gov.il/pub/cio/govil/rest/'
OFFICE = '104cb0f4-d65a-4692-b590-94af928c19c0'  # משרד הבריאות
KEEP_DAYS = 400


def get(path):
    req = urllib.request.Request(API + path, headers={'User-Agent': 'TavitlyBot/1.0 (+https://tavitly.co.il)', 'Accept': 'application/json'})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)


def valid(code):
    d = [int(c) for c in code]
    if len(d) not in (8, 12, 13, 14): return False
    return (10 - sum(x * (3 if i % 2 == 0 else 1) for i, x in enumerate(reversed(d[:-1]))) % 10) % 10 == d[-1]


def text(h):
    h = re.sub(r'<(?:br|/p|/li|/tr|/td|/th|/h\d|/div)[^>]*>', '\n', h or '')
    h = html.unescape(re.sub(r'<[^>]+>', '', h)).replace('\xa0', ' ')
    h = re.sub(r'[\u200b-\u200f\u202a-\u202e]', '', h)
    return re.sub(r'\n\s*\n+', '\n', re.sub(r'[ \t]+', ' ', h)).strip()


def barcodes(t):
    # גם "7 290003 434664" ו-"729-0003434664" הם ברקוד. רווח בין שני ברקודים שונים לא מחבר אותם, כי ספרת הביקורת נבדקת
    out = []
    for m in re.finditer(r'(?<!\d)\d[\d \-]{6,17}\d(?!\d)', t):
        for part in [re.sub(r'\D', '', m[0])] + re.findall(r'\d{8,14}', m[0]):
            # 8 ספרות הן לרוב תאריך או אצווה: רק כשכתוב "ברקוד" ממש לפני
            near = 'ברקוד' in t[max(0, m.start() - 25):m.start()]
            # בלי אפסים מובילים, כמו במאגר
            if valid(part) and (len(part) >= 12 or near) and part.lstrip('0') not in out: out.append(part.lstrip('0'))
    return out


def main(out):
    try: old = {r['id']: r for r in json.load(open(out, encoding='utf-8'))['items']}
    except Exception: old = {}
    # הסינון של האתר הממשלתי עצמו: נושא "ריקול (קריאה להחזרה)", נושא משני "מזון"
    q = urllib.parse.urlencode({'CollectorType': 'news', 'OfficeId': OFFICE, 'TopicId': '3f9fe17e-8c90-4328-a968-b6be5f3c14da',
                                'SubTopicId': 'f2b1d480-79c0-4023-a44a-0457bfaf2268', 'skip': 0, 'limit': 50, 'culture': 'he'})
    first = datetime.date.today() - datetime.timedelta(days=KEEP_DAYS)
    items = []
    for x in get('collectors/v1/api/DataCollector/GetResults?' + q)['results']:
        meta = x['tags']['metaData']
        names = lambda k: [t['title'] for t in meta.get(k) or []]
        if 'מזון' not in names('נושא משני'): continue
        day = datetime.datetime.strptime(names('תאריך פרסום')[0], '%d.%m.%Y').date()
        pid = x['url'].rsplit('/', 1)[-1]
        upd = (names('תאריך עדכון') or [''])[0]
        if day < first or not re.fullmatch(r'[\w\-]+', pid): continue
        if pid in old and (old[pid]['title'], old[pid].get('upd', '')) == (x['title'].strip(), upd): items.append(old[pid]); continue
        time.sleep(3)
        page = get(f'contentpage/v1/api/content-pages/{pid}?culture=he')
        body = '\n'.join(text(h['sectionData']) for h in page['contentMain'].get('htmlContents') or [])
        rec = {'id': pid, 'date': day.isoformat(), 'title': re.sub(r'\s+', ' ', x['title']).strip(), 'why': re.sub(r'\s+', ' ', html.unescape(x.get('description') or '')).strip(),
               'codes': barcodes((x.get('description') or '') + '\n' + body), 'text': body[:1500]}
        if upd: rec['upd'] = upd
        items.append(rec)
        print(rec['date'], pid, rec['codes'], rec['title'][:80], flush=True)
    if not items: sys.exit('no recalls read, file left as it was')
    # אותה הודעה פורסמה לפעמים בשתי כתובות: נשמרת זו שיש בה פרטים
    best = {}
    for r in items:
        k = (r['date'], r['title'])
        if k not in best or len(r['text']) > len(best[k]['text']): best[k] = r
    seen = {r['id'] for r in items}
    items = list(best.values())
    items += [r for r in old.values() if r['id'] not in seen and r['date'] >= first.isoformat() and (r['date'], r['title']) not in best]
    items.sort(key=lambda r: (r['date'], r['id']), reverse=True)
    if [r for r in items] == list(old.values()): print('recalls: nothing new', len(items)); return
    tmp = out + '.tmp'
    json.dump({'updated': datetime.date.today().isoformat(), 'items': items}, open(tmp, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    os.replace(tmp, out)
    print('recalls', len(items), 'with barcode', sum(1 for r in items if r['codes']))


main(sys.argv[1])
