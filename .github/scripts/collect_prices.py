"""ברקודים חדשים מקובצי המחירים שהרשתות מפרסמות לפי חוק קידום התחרות בענף המזון.

החוק מחייב כל רשת לפרסם לציבור קובץ מחירים מלא לכל סניף (PriceFull), עם ברקוד, שם
ויצרן לכל מוצר. כאן מורידים את הקבצים מאתרי הפרסום הציבוריים של הרשתות (בלי התחברות),
לוקחים רק מוצרי מזון עם ברקוד תקין שלא נמכרים במשקל, ומוסיפים למאגר ברקודים שעוד אין בו.
לא נלקחים מחירים ולא תמונות: רק ברקוד, שם ויצרן.

usage: python3 collect_prices.py <catalog-dir> <delta-out.json> [max-stores-per-chain]
"""
import gzip, html, io, json, os, re, sys, glob, time, datetime, urllib.request
import xml.etree.ElementTree as ET
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from foodclf import seed, classify, lead_food
from quality import junk_brand

cat, delta_path = sys.argv[1], sys.argv[2]
MAX_STORES = int(sys.argv[3]) if len(sys.argv) > 3 else 25
UA = {'User-Agent': 'Mozilla/5.0 (compatible; Tavitly-catalog; +https://tavitly.co.il/)'}
NAME = re.compile(r'PriceFull(\d+)-(\d+)-(\d+)-(\d{8})-?(\d{4,6})\.gz', re.I)

def get(url, timeout=60):
    if url.startswith('pp:'): return pp_get(url, timeout)
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=timeout) as r:
            return r.read()
    except Exception as e:
        print('  fetch failed', url[:90], type(e).__name__, flush=True)
        return b''

def latest_per_store(entries):
    """entries: [(name, url, size)] -> הקובץ האחרון של כל סניף, הגדולים קודם"""
    best = {}
    for name, url, size in entries:
        m = NAME.search(name)
        if not m: continue
        store, stamp = (m.group(1), m.group(2), m.group(3)), m.group(4) + m.group(5).ljust(6, '0')
        if store not in best or stamp > best[store][0]: best[store] = (stamp, url, size)
    files = sorted(best.values(), key=lambda v: -(v[2] or 0))
    return [u for _, u, _ in files[:MAX_STORES]]

def carrefour():
    page = get('https://prices.carrefour.co.il/').decode('utf-8', 'replace')
    path = re.search(r"const path = '(\d{8})'", page)
    files = re.search(r'const files = (\[.*?\]);', page, re.S)
    if not path or not files: return []
    base = f'https://prices.carrefour.co.il/{path.group(1)}/'
    return latest_per_store([(f['name'], base + f['name'], f.get('size', 0)) for f in json.loads(files.group(1))])

def hazi_hinam():
    links = []
    for p in range(1, 8):
        page = get(f'https://shop.hazi-hinam.co.il/Prices?p={p}&s=&f=&t=1&d=').decode('utf-8', 'replace')
        found = re.findall(r'href="(https://[^"]+/(PriceFull[^"/]+\.gz))"', page)
        links += [(n, u, 0) for u, n in found]
        if not found and p > 1: break
        time.sleep(2)
    return latest_per_store(links)

def post(url, data=b''):
    try:
        req = urllib.request.Request(url, data=data, headers=dict(UA, **{'Content-Type': 'application/x-www-form-urlencoded'}))
        with urllib.request.urlopen(req, timeout=60) as r: return r.read()
    except Exception as e:
        print('  post failed', url[:90], type(e).__name__, flush=True); return b''

def bina(host):
    """רשתות שמפרסמות דרך binaprojects.com: רשימת קבצים ב-MainIO_Hok.aspx, וקישור הורדה מ-Download.aspx"""
    def lister():
        try: files = json.loads(post(f'https://{host}/MainIO_Hok.aspx', b'WStore=0&WDate=&WFileType=4') or b'[]')
        except Exception: files = []
        chosen = latest_per_store([(f['FileNm'], f['FileNm'], 0) for f in files if str(f.get('FileNm', '')).lower().startswith('pricefull')])
        urls = []
        for name in chosen:
            try: urls.append(json.loads(post(f'https://{host}/Download.aspx?FileNm={name}'))[0]['SPath'])
            except Exception: pass
            time.sleep(1)
        return urls
    return lister

def shufersal():
    """prices.shufersal.co.il: קודם שופרסל אונליין (סניף 413), ואחריו הסניפים שבעמוד הראשון"""
    links = []
    for q in ('storeId=413', 'storeId=0'):
        page = get(f'https://prices.shufersal.co.il/FileObject/UpdateCategory?catID=2&{q}').decode('utf-8', 'replace')
        links += [(n, html.unescape(u), 0) for u, n in re.findall(r'href="(https://[^"]+/(PriceFull[^"/?]+\.gz)[^"]*)"', page)]
        time.sleep(2)
    return latest_per_store(links)

SOURCES = {'carrefour': carrefour, 'hazi-hinam': hazi_hinam, 'shufersal': shufersal}

# url.publishedprices.co.il: הפורטל שרוב הרשתות הגדולות מפרסמות בו את הקבצים לפי החוק. כל רשת מפרסמת באתר שלה
# שם משתמש ציבורי לגישה, בלי סיסמה. נכנסים עם השם הזה בלבד, מורידים רק קובצי PriceFull, ולוקחים מהם רק ברקוד,
# שם ויצרן (כמו בשאר הרשתות). אין כאן שום פרט של הבעלים ואין עקיפה של שום הגנה.
PP = 'https://url.publishedprices.co.il'
PP_USERS = {'ramilevy': 'RamiLevi', 'osherad': 'osherad', 'tivtaam': 'TivTaam', 'keshet': 'Keshet',
            'freshmarket': 'freshmarket', 'doralon': 'doralon', 'yohananof': 'yohananof'}
_pp = {}
PP_STORES = 8  # הסניפים הגדולים בכל רשת (הקובץ הגדול קודם): כמעט כל המוצרים של הרשת, בלי להעמיס על הבוט

def pp_session(user):
    import http.cookiejar, urllib.parse
    if user in _pp: return _pp[user]
    op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
    try:
        page = op.open(urllib.request.Request(PP + '/login', headers=UA), timeout=30).read().decode('utf-8', 'replace')
        tok = re.search(r'name="csrftoken"\s+content="([^"]+)"', page).group(1)
        body = urllib.parse.urlencode({'r': '', 'username': user, 'password': '', 'Submit': 'Sign in', 'csrftoken': tok}).encode()
        r = op.open(urllib.request.Request(PP + '/login/user', data=body, headers=UA), timeout=30)
        page = r.read().decode('utf-8', 'replace')
        if '/login' in r.geturl(): raise ValueError('login refused')
        _pp[user] = (op, re.search(r'name="csrftoken"\s+content="([^"]+)"', page).group(1))
    except Exception as e:
        print('  publishedprices login failed', user, type(e).__name__, flush=True)
        _pp[user] = (None, None)
    return _pp[user]

def pp_get(url, timeout):
    import urllib.parse
    _, user, name = url.split(':', 2)
    op, _tok = pp_session(user)
    if not op: return b''
    try:
        with op.open(urllib.request.Request(PP + '/file/d/' + urllib.parse.quote(name), headers=UA), timeout=timeout) as r: return r.read()
    except Exception as e:
        print('  fetch failed', name[:60], type(e).__name__, flush=True); return b''

def published(user):
    def lister():
        import urllib.parse
        op, tok = pp_session(user)
        if not op: return []
        try:
            body = urllib.parse.urlencode({'sEcho': 1, 'iColumns': 5, 'iDisplayStart': 0, 'iDisplayLength': 100000,
                                           'sSearch': 'PriceFull', 'cd': '/', 'csrftoken': tok}).encode()
            rows = json.load(op.open(urllib.request.Request(PP + '/file/json/dir', data=body, headers=UA), timeout=60)).get('aaData') or []
        except Exception as e:
            print('  publishedprices list failed', user, type(e).__name__, flush=True); return []
        return latest_per_store([(x['name'], f'pp:{user}:{x["name"]}', x.get('size') or 0) for x in rows
                                 if str(x.get('name', '')).lower().startswith('pricefull')])[:PP_STORES]
    return lister

for chain, user in PP_USERS.items():
    SOURCES[chain] = published(user)
# רשתות נוספות שמפרסמות בגישה פתוחה (בלי משתמש וסיסמה)
for host in ('kingstore', 'maayan2000', 'shuk-hayir', 'zolvebegadol', 'ktshivuk', 'shefabirkathashem', 'superbareket'):
    SOURCES[host] = bina(f'{host}.binaprojects.com')

def items_of(blob):
    try: data = gzip.decompress(blob)
    except Exception: data = blob
    out = []
    try: root = ET.parse(io.BytesIO(data)).getroot()
    except Exception: return out
    for it in root.iter():
        if it.tag.lower() != 'item': continue
        f = {c.tag.lower(): (c.text or '').strip() for c in it}
        out.append({'code': f.get('itemcode', ''), 'name': f.get('itemname', ''),
                    'man': f.get('manufacturername') or f.get('manufacturename', ''), 'w': f.get('bisweighted', '').lower(),
                    'price': f.get('itemprice', '')})
    return out

# מילים שמסמנות מוצר שאינו מזון גם כשהמסווג טועה (כלי מטבח, אחזקה, ביגוד, מזון לבעלי חיים)
NONFOOD = re.compile(r'מחבת|סוטז|סוטאז|סיר |תבנית|ניילון|נייר |רדיד|גפרור|מצית|נר |נרות|נעלי|נעל |גרבי|חולצ|מכנס|פיג|בגד|'
                     r'ראנר|מפת |מגבת|כרית|שמיכ|חתול|כלב|ציפור|דגי נוי|טייפ|פלסטר|תחבוש|מאפינס צבעוני|מנז|בוצר|קופסת|קופסא ל|'
                     r'מגש|צלחת|קערה|קערת|כוס |כוסות|ספל|סכין|סכו"ם|מזלג|כפית|כף |מצקת|מסננת|קרש|כלי |בקבוק שתיה|שייקר|'
                     r'מברשת|ספוג|סבון|שמפו|מרכך|קרם |דאודורנט|בושם|מסכה|ג\'ל |נוזל |טבליות|אבקת כביסה|מטהר|מנקה|אקונומיקה|'
                     r'סוללה|סוללות|נורה|כבל|מטען|צעצוע|בובה|משחק|ספר |מחברת|עט |עפרון|דבק|מספריים|שקית|שקיות|חיתול|מגבונ|'
                     r'סטנד|מעמד|מתקן|מגירה|ארגונית|סל |סלסל|עציץ|זרע|דשן|אדנית|ויטמין לצמח|כלוב|רצועה|קופסא |קופסה |יחידות חד|חד פעמי|'
                     r'תרמוס|חטיפי ברווז|GOODY|לה קט|אורבן צ\'ויס|מיאו|פריסקיז|ויסקס|פדיגרי|בונזו|רויאל קנין|פרו פלאן|לגורים|לחתול|לכלב|סיגרי|טבק|'
                     r'מכשיר|מוצץ|ברונזר|פילינג|חמאת גוף|חלב גוף|משזפ|שמן בסיס|שמן שקדים|SPF|ק\.גוף|ק\.ידיים|ק\.פנים|ת\.חלב|'
                     r'ס\.נוזלי|ס\.מוצק|קליפס|מסכת|מסיכה|קעריות|לכביסה|משאבת|פיור אויל|קולגן|מונג |\d+ ?טב\b|\d+ ?טבל|כמוסות|קפליות')
# יצרנים של קוסמטיקה, תרופות, תוספים וכלים: מה שהם מייצרים לא נכנס למאגר המזון
NONFOOD_MAKER = re.compile(r'נאופארם|אסתי לאודר|פישר מעבדות|קולגייט|פלמוליב|INGLOT|טטרה פארם|אליזבט ארדן|BALI BODY|SOL DE JANEIRO|'
                           r'חלאבין|פאר פארם|AMBROZIA|אלטמן|BIBS|E\.LSA|גליל כימיקלים|פאלאס|דין דיאגנוסטיקה|MARSHAL|קוטי|'
                           r'מעבדות קשמיר|TAMAR MARKETING|לוריאל|ניוואה|פרוקטר|סנו |קימברלי|הוגו בוס|ד"ר פישר', re.I)

# מזון לבעלי חיים, צעצועים וכלים שהמסווג עלול לטעות בהם (נבדק ידנית על ~470 פריטים)
NONFOOD_EXTRA = re.compile(r"פרמיו|חתלתול|לגור |עצמות|לעיסה|מעור |מזון חיות|מזון שימורים לכ|פליקס|צ'אנקיז|pet food|מפרץ ההרפתקאות|"
                           r"ברקוד מש|קופת חיסכון|יו יו|לתוכי|לאוגר|לארנב|לדגים|ציפורים|גביעי יין|מי גוף|ערכת נסיעות|HEALTH&BEYOND|"
                           r"מסכם|בוקט|קוואטר|פתיל|סט מלח|נטור קארינג|פורמולה לפני אימון|צמר גפן|המבשם|למינציה|ספרון|פאזל|פנדה אומגה|^בקבוק לחיץ|ערכה ליצירת|מגנטים|מגבות נייר|לשטיפה וניקוי|לניקוי פירות", re.I)

def norm(code):
    c = re.sub(r'\D', '', str(code)).lstrip('0')
    return c if 8 <= len(c) <= 14 else None

def valid(c):
    d = [int(x) for x in c]; k = d.pop()
    return (10 - sum(x * (3 if i % 2 == 0 else 1) for i, x in enumerate(reversed(d))) % 10) % 10 == k

# בדיקת התאמה בין השם בקובץ המחירים לשם במאגר: מחיר מוצג רק כששני השמות מדברים על אותו מוצר,
# כדי שברקוד שרשת משתמשת בו למוצר אחר לא יציג מחיר שגוי
_STOP = {'גרם', 'גר', 'מל', 'ליטר', 'יחידות', 'יח', 'קג', 'במשקל', 'מארז', 'אריזת', 'אריזה', 'בטעם', 'עם', 'ללא', 'של'}
def _toks(t):
    t = str(t).lower().replace('"', '').replace("'", '').replace('`', '')
    return {w for w in re.findall(r'[א-תa-z]{3,}', t) if w not in _STOP}
def _bare(w): return re.sub(r'[וי]', '', w)  # כתיב מלא וחסר: חלוה/חלווה, רויון/ריויון
def same_product(a, b):
    ta, tb = _toks(a), _toks(b)
    if not ta or not tb: return False
    if ta & tb: return True
    na = {_bare(x) for x in ta if len(_bare(x)) >= 3}; nb = {_bare(x) for x in tb if len(_bare(x)) >= 3}
    if na & nb: return True
    # קיצורים בקובצי המחירים ("שוקולד" / "שוקו")
    return (any(len(x) >= 4 and len(y) >= 4 and x[:4] == y[:4] for x in ta for y in tb)
            or any(x[:3] == y[:3] for x in na for y in nb))

known, known_b = {}, {}
for f in glob.glob(os.path.join(cat, 'c-*.json')):
    for e in json.load(open(f, encoding='utf-8')): known[e['c']] = e.get('n', ''); known_b[e['c']] = e.get('b', '')
makers = {}  # ברקוד -> {שם יצרן: כמה סניפים/רשתות פרסמו אותו}, למוצרים שאצלנו בלי יצרן

seen, stats, train, longest, prices, mismatch = {}, {}, {}, {}, {}, {}
for chain, lister in SOURCES.items():
    urls = lister()
    stats[chain] = {'files': len(urls), 'items': 0}
    print(chain, 'files', len(urls), flush=True)
    for u in urls:
        blob = get(u, timeout=120)
        time.sleep(2)
        for x in items_of(blob):
            stats[chain]['items'] += 1
            if x['w'] in ('1', 'true'): continue
            c = norm(x['code'])
            if not c or not valid(c): continue
            name = re.sub(r'\s+', ' ', x['name']).strip()
            if len(name) < 3: continue
            # מחיר: המחיר הנמוך והגבוה בכל רשת ובכמה סניפים נבדק (רק למוצרים שכבר במאגר)
            if c in known and x.get('w') not in ('1', 'true') and same_product(name, known[c]):
                try: pr = float(x.get('price') or 0)
                except ValueError: pr = 0
                if 0.5 <= pr <= 2000:
                    a = prices.setdefault(c, {}).setdefault(chain, [pr, pr, 0])
                    a[0] = min(a[0], pr); a[1] = max(a[1], pr); a[2] += 1
                if junk_brand(known_b.get(c)) and not junk_brand(x.get('man')):
                    m = makers.setdefault(c, {}); k = re.sub(r'^(מיוצר|יוצר)\s+(על ידי|ע"י)\s*', '', re.sub(r'\s+', ' ', x['man']).strip(' ,.-'))[:60]; m[k] = m.get(k, 0) + 1
            elif c in known and known[c] and not same_product(name, known[c]):
                mismatch.setdefault(c, (name, known[c], chain))
            train.setdefault(c, dict(x, c=c, name=name))
            if len(name) > len(longest.get(c, '')): longest[c] = name  # השם הארוך ביותר בין הרשתות
            if c in known or c in seen: continue
            seen[c] = dict(x, c=c, name=name)

items = list(seen.values())
# רק מוצר ששמו מסמן מזון (מילון המילים של foodclf.py) ושאין בו מילה של מוצר שאינו מזון.
# זהיר בכוונה: עדיף להחמיץ מוצר מאשר להכניס למאגר המזון כלי מטבח או מזון לחתולים.
# מוצר ששמו לא במילון (למשל "עלי גפן", "חומץ בלסמי", "ריטר מריר 74%") נכנס רק כשהמסווג, שלומד מכל
# הפריטים בקבצים, בטוח בו מאוד (0.98), ובתנאי שאין בו מילה או יצרן של מוצר שאינו מזון.
TRAIN = list(train.values())
PF = dict(zip([x['c'] for x in TRAIN], classify(TRAIN))) if TRAIN else {}
def food(x):
    if lead_food(x['name']): return True
    if NONFOOD.search(x['name']) or NONFOOD_MAKER.search(x.get('man') or '') or NONFOOD_EXTRA.search(x['name'] + ' ' + (x.get('man') or '')): return False
    s = seed(x)
    return s == 1 or (s is None and PF.get(x['c'], 0) >= 0.98)
P = [1.0 if food(x) else 0.0 for x in items]
delta = {}
if os.environ.get('PRICES_DEBUG'):
    json.dump([[p, x['name'], x.get('man', '')] for x, p in zip(items, P)], open(os.environ['PRICES_DEBUG'], 'w', encoding='utf-8'), ensure_ascii=False)
for x, p in zip(items, P):
    if p < 1: continue
    man = re.sub(r'\s+', ' ', x.get('man') or '').strip(' ,.-')
    if man in ('---', 'כללי', 'לא ידוע', '-', ',', 'לא ידוע'): man = ''
    delta[x['c']] = {'c': x['c'], 'n': x['name'][:120], 'b': man[:60]}
# שמות מלאים למוצרים שכבר במאגר: בקובצי חלק מהרשתות השם נחתך אחרי 20-25 תווים
# ("משקה אנרגיה מונסטר מ"). אם רשת אחרת מפרסמת לאותו ברקוד שם שמתחיל באותו טקסט וממשיך, לוקחים אותו.
from quality import truncated_by
full = 0
for c, n in known.items():
    if c in longest and truncated_by(n, longest[c]):
        delta.setdefault(c, {'c': c})['nf'] = longest[c][:120]; full += 1
print('full names for truncated', full, flush=True)
# יצרן מרשת אחרת, למוצר שאצלנו בלי יצרן או עם קוד פנימי במקומו. רק כשאותו ברקוד ואותו שם מוצר (same_product למעלה),
# ולוקחים את השם שרוב הסניפים מפרסמים
filled = 0
for c, m in makers.items():
    best = max(m.items(), key=lambda kv: kv[1])[0]
    delta.setdefault(c, {'c': c})['bf'] = best; filled += 1
print('makers filled', filled, flush=True)
# המחירים של היום, לדפי המוצר (build_prices.py בונה מהם את data/prices)
lost = False
if os.environ.get('PRICES_OUT'):
    # נפילת רשת באמצע הריצה: רוב הקבצים לא ירדו. לא דורסים את המחירים הקודמים ויוצאים עם שגיאה, כדי שהריצה
    # הבאה תנסה שוב (24.12.2026: קובץ ריק כמעט מחק את כל המחירים מהאתר). קובץ קודם בן יותר משלושה ימים
    # כבר לא קובע, וכל תוצאה שאינה ריקה מחליפה אותו.
    try:
        prev = json.load(open(os.environ['PRICES_OUT'], encoding='utf-8'))
        age = (datetime.date.today() - datetime.date.fromisoformat(prev['date'])).days
        base = len(prev['p']) if age <= 3 else 0
    except Exception: base = 0
    lost = not prices or len(prices) < base * 0.6
    if lost: print(f'prices: only {len(prices)} products (previous {base}), keeping the previous file', flush=True)
if os.environ.get('PRICES_OUT') and not lost:
    json.dump({'date': datetime.date.today().isoformat(), 'p': prices, 'x': {c: [longest[c], t.get('man', '')] for c, t in train.items() if not re.match(r'2\d{12}$', c)}}, open(os.environ['PRICES_OUT'], 'w', encoding='utf-8'), separators=(',', ':'))
    print('prices for', len(prices), 'products; names that did not match (price not used):', len(mismatch), flush=True)
    if os.environ.get('PRICES_MISMATCH'): json.dump(mismatch, open(os.environ['PRICES_MISMATCH'], 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
json.dump(delta, open(delta_path, 'w', encoding='utf-8'), ensure_ascii=False)
print(f'prices stats={stats} new_barcodes={len(items)} new_food={len(delta)}', flush=True)
if lost: sys.exit(3)
