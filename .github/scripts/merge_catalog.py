"""מיזוג תוצאות האיסוף היומי לגרסה העדכנית של המאגר.

האיסוף רץ כמה שעות. אם בזמן הזה עודכן המאגר ב-main, rebase של קבצי JSON בשורה
אחת תמיד מתנגש. לכן האיסוף שומר רק את המוצרים שהשתנו (delta), ושלב השמירה
מושך את main העדכני ומחיל עליו את השינויים לפי ברקוד, בלי למחוק מידע חדש יותר.

usage: python3 merge_catalog.py <catalog-dir> <delta.json>
"""
import json, os, re, sys, glob

cat, delta_path = sys.argv[1], sys.argv[2]
delta = json.load(open(delta_path, encoding='utf-8'))
shards = {f: json.load(open(f, encoding='utf-8')) for f in sorted(glob.glob(os.path.join(cat, 'c-*.json')))}
ING = ('i', 's', 'u', 'd')
applied = 0
# מוצרים שאינם מזון: נמחקים מהמאגר בכל מיזוג ולא נכנסים שוב (רשימה ב-nonfood.json)
HERE = os.path.dirname(os.path.abspath(__file__))
try: BLOCK = set(json.load(open(os.path.join(HERE, 'nonfood.json'), encoding='utf-8'))['codes'])
except Exception: BLOCK = set()
sys.path.insert(0, HERE)
from generic_foods import mark as generic_mark
try: from foodclf import seed
except Exception: seed = lambda x: None
from quality import nonfood, bad_ingredients, contradicts, clean_ingredients, bad_nutrition, dedupe_nutrition, cooked_basis, liquid_kind, tidy_text, tidy_name, truncated_by, junk_brand, word_counts, join_split_words
try: WRONG = {c: t for c, t in json.load(open(os.path.join(HERE, 'bad-ingredients.json'), encoding='utf-8')).items() if c.isdigit()}
except Exception: WRONG = {}
# טבלאות שנפסלו בבדיקה ידנית (למשל ערכים של מנה שסומנו כ-100 גרם): ברקוד והאנרגיה שבטבלה השגויה. טבלה אחרת כן מתקבלת
try: WRONG_V = {c: t for c, t in json.load(open(os.path.join(HERE, 'bad-tables.json'), encoding='utf-8')).items() if c.isdigit()}
except Exception: WRONG_V = {}
def wrong_table(c, v, i): return bad_nutrition(v, i) or (c in WRONG_V and any(r[0] == 'אנרגיה' and str(r[1]) == WRONG_V[c] for r in v.get('r', []) if len(r) > 1))
# רשימה שאינה של המוצר הזה: טקסט שאינו רכיבים, רשימה שסותרת את השם, או רשימה שנפסלה בבדיקה ידנית
# ההשוואה לפי אותיות וספרות בלבד: אותו טקסט שגוי מגיע מרשת אחרת עם רווחים או פסיקים אחרים. לברקוד אפשר טקסט אחד או כמה
def _key(t): return re.sub(r'[\W_]+', '', t or '')
WRONG = {c: {_key(x) for x in (t if isinstance(t, list) else [t])} for c, t in WRONG.items()}
def wrong_list(c, name, i): return bad_ingredients(i) or contradicts(name, i) or (c in WRONG and _key(i) in WRONG[c])
# קוד פנימי של חנות: אותו מספר הוא קישואים ברשת אחת ואגסים ברשת אחרת, ולכן אי אפשר לדעת איזה מוצר נסרק
INTERNAL = re.compile(r'^7290000000\d{3}$')
removed = 0
for f in shards:
    keep = [e for e in shards[f] if e['c'] not in BLOCK and not INTERNAL.match(e['c']) and not nonfood(e)]
    removed += len(shards[f]) - len(keep); shards[f] = keep
if removed: print('removed non-food', removed, flush=True)
applied += removed
# "רכיבים" שאינם רשימת רכיבים (כמו "אין" או "ל 100 גרם") נמחקים, והמוצר חוזר לתור של הבוט
junk = 0
for entries in shards.values():
    for e in entries:
        if e.get('i') and e.get('s') != 'label' and wrong_list(e['c'], e.get('n', ''), e['i']):
            for k in ING: e.pop(k, None)
            junk += 1
if junk: print('removed bad ingredient lists', junk, flush=True)
applied += junk
# ניקוי הטקסט (שארית "n" של ירידת שורה, "רכיבים:" בהתחלה, קודי HTML), וטבלאות ערכים בלתי אפשריות
cleaned = dropped_v = 0
try: BAD_OFF = {k for k in json.load(open(os.path.join(cat, 'bad-off-images.json'), encoding='utf-8')) if not k.startswith('_')}
except Exception: BAD_OFF = set()
for entries in shards.values():
    for e in entries:
        if e.get('im') and e['c'] in BAD_OFF: e.pop('im'); cleaned += 1  # תמונת Open Food Facts שסומנה כלא מתאימה
        if e.get('i'):
            t = clean_ingredients(tidy_text(e['i']))
            if t != e['i']: e['i'] = t; cleaned += 1
        for k in ('n', 'b', 'q'):
            if e.get(k):
                t = tidy_name(e[k]) if k == 'n' else tidy_text(e[k], brand=(k == 'b'))
                if t != e[k]: e[k] = t; cleaned += 1
        if e.get('v'):
            d = dedupe_nutrition(e['v'])
            if d is not e['v']: e['v'] = d; cleaned += 1
        if e.get('v') and wrong_table(e['c'], e['v'], e.get('i')):
            e.pop('v'); dropped_v += 1  # המוצר חוזר לתור השלמת הטבלאות
        if e.get('v'):
            d = liquid_kind(e.get('n', ''), e.get('i', ''), cooked_basis(e.get('n', ''), e.get('i', ''), e['v']))
            if d is not e['v']: e['v'] = d; cleaned += 1
# מילה שנחתכה ברווח ("מל ח" → "מלח"), לפי המילים של כל המאגר
VOCAB = word_counts([e.get('i') for entries in shards.values() for e in entries] + [n.get('i') for n in delta.values()])
for entries in shards.values():
    for e in entries:
        if e.get('i'):
            t = join_split_words(e['i'], VOCAB)
            if t != e['i']: e['i'] = t; cleaned += 1
if cleaned: print('cleaned ingredient text / nutrition rows', cleaned, flush=True)
if dropped_v: print('removed impossible nutrition tables', dropped_v, flush=True)
applied += cleaned + dropped_v
# מוצר בלי שם ובלי רשימה: אין מה להציג עליו, וסריקה שלו צריכה להגיע למסך "לא נמצא"
for entries in shards.values():
    keep = [e for e in entries if e.get('n', '').strip() or e.get('i')]
    if len(keep) != len(entries): cleaned += len(entries) - len(keep); entries[:] = keep
names_now = {e['c']: e.get('n', '') for entries in shards.values() for e in entries}
for c, new in delta.items():
    if new.get('i'): new['i'] = join_split_words(clean_ingredients(tidy_text(new['i'])), VOCAB)
    for k in ('n', 'b', 'q'):
        if new.get(k): new[k] = tidy_name(new[k]) if k == 'n' else tidy_text(new[k], brand=(k == 'b'))
    if new.get('v'): new['v'] = dedupe_nutrition(new['v'])
    if new.get('v') and wrong_table(c, new['v'], new.get('i')): new.pop('v')
    if new.get('v'): new['v'] = liquid_kind(names_now.get(c) or new.get('n', ''), new.get('i', ''), cooked_basis(names_now.get(c) or new.get('n', ''), new.get('i', ''), new['v']))
    if new.get('i') and wrong_list(c, names_now.get(c) or new.get('n', ''), new['i']):
        for k in ING: new.pop(k, None)
for entries in shards.values():
    for idx, cur in enumerate(entries):
        new = delta.get(cur['c'])
        if not new: continue
        merged = dict(cur)
        if new.get('i'):
            for k in ING: merged.pop(k, None)
            merged.update({k: new[k] for k in ING if k in new}); merged.pop('x', None)
        elif not cur.get('i') and new.get('x'):
            merged['x'] = new['x']  # סימון "אין רכיבים" רק אם גם בגרסה העדכנית אין
        for k in ('k', 'v'):
            if new.get(k): merged[k] = new[k]
        # שם מלא מרשת אחרת במקום שם שנחתך ("משקה אנרגיה מונסטר מ")
        if new.get('nf') and truncated_by(merged.get('n', ''), new['nf']): merged['n'] = tidy_name(new['nf'])[:120]
        # יצרן מרשת אחרת, רק במקום יצרן חסר או קוד פנימי (לא מחליפים יצרן אמיתי)
        if new.get('bf') and junk_brand(merged.get('b')) and not junk_brand(new['bf']): merged['b'] = tidy_text(new['bf'], brand=True)[:60]
        if new.get('xv') and not merged.get('v'): merged['xv'] = new['xv']  # לא נמצאה טבלה בשופרסל
        if merged.get('v'): merged.pop('xv', None)
        if merged != cur: entries[idx] = merged; applied += 1
# מוצרים חדשים (ברקוד שלא היה במאגר): לקובץ לפי שתי הספרות האחרונות של הברקוד, כמו ב-js/catalog.js
known = {e['c'] for entries in shards.values() for e in entries}
added_new = 0
for c, new in delta.items():
    if c in known or not new.get('n') or c in BLOCK or INTERNAL.match(c) or new['n'].strip().isdigit(): continue  # שם שהוא רק ברקוד
    if seed({'name': new['n'], 'man': new.get('b', '')}) == 0: continue  # שם של מוצר שאינו מזון
    if nonfood(new): continue
    f = os.path.join(cat, f'c-{c[-2:]}.json')
    shards.setdefault(f, []).append({k: v for k, v in new.items() if k in ('c', 'n', 'b', 'i', 's', 'u', 'd', 'k', 'v', 'x')})
    applied += 1; added_new += 1
print('new products', added_new, flush=True)
# תוויות שהבעלים צילם מהאריזה עצמה (data/labels.json): גוברות על כל מקור אחר, גם אם הרשת פרסמה
# רשימה קטועה או שגויה. מוחלות בכל מיזוג, כך שאיסוף מאוחר יותר מהרשתות לא דורס אותן.
try: LABELS = {c: e for c, e in json.load(open(os.path.join(os.path.dirname(os.path.abspath(cat)), 'labels.json'), encoding='utf-8')).items() if c.isdigit()}
except Exception: LABELS = {}
by_code = {e['c']: (f, i) for f, entries in shards.items() for i, e in enumerate(entries)}
labeled = 0
for c, lab in LABELS.items():
    if not lab.get('i'): continue
    f, idx = by_code.get(c, (os.path.join(cat, f'c-{c[-2:]}.json'), None))
    cur = shards[f][idx] if idx is not None else {'c': c}
    e = {k: v for k, v in cur.items() if k not in ('u', 'x', 'xv')}
    e.update({k: lab[k] for k in ('n', 'b', 'i', 'v', 'd', 'po') if lab.get(k)})  # po: גם התמונה היא צילום של האריזה
    e['s'] = 'label'
    if lab.get('v'): e['v'] = dict(lab['v'], s='label')
    if idx is None: shards.setdefault(f, []).append(e); labeled += 1
    elif e != cur: shards[f][idx] = e; labeled += 1
if labeled: print('owner labels applied', labeled, flush=True)
applied += labeled
# סימון "משקה" נקבע שוב על המצב הסופי, אחרת הוא תלוי בסדר המיזוגים. n0 הוא השם המקורי, ולפעמים רק בו רשום הנפח
for entries in shards.values():
    for e in entries:
        if not e.get('v'): continue
        v = liquid_kind(e.get('n', ''), e.get('i', ''), e['v'])
        if 'l' not in v and e.get('n0'): v = liquid_kind(e['n0'], e.get('i', ''), v)
        if v != e['v']: e['v'] = v; applied += 1
# g: מאכל שהוא עצמו הרכיב (עגבנייה, ביצים, עדשים). האתר והאפליקציה משלימים לפיו רשימה וטבלה כללית ממאגר משרד הבריאות,
# ואומרים זאת בגלוי. השדות i ו-v נשארים ריקים, ולכן איסוף של רשימה אמיתית ממשיך וגובר (generic_foods.py)
marked = 0
for entries in shards.values():
    for e in entries:
        g = generic_mark(e)
        if g != e.get('g', ''):
            marked += 1
            if g: e['g'] = g
            else: e.pop('g', None)
if marked: print('generic foods marked', marked, flush=True)
applied += marked
for f, entries in shards.items():
    json.dump(entries, open(f, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
allp = [e for entries in shards.values() for e in entries]
# z: לא נמצא במכירה באף רשת (mark_unsold.py), ולכן לא בחיפוש ולא בספירה. סריקה של הברקוד עדיין עובדת
# לחיפוש באתר רק מוצרים עם רשימת רכיבים; השאר נשארים במאגר כתור עבודה לבוט
names = [[e['c'], e['n'], e.get('b', ''), (2 if e.get('ph') else 1) if e.get('i') else 0] for e in sorted([x for x in allp if x.get('i') and not x.get('z')], key=lambda e: e['n'])]
json.dump(names, open(os.path.join(cat, 'names.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
# אוצר המילים של רשימות הרכיבים, לפי שכיחות: קורא התוויות באתר (js/ocr.js) מתקן לפיו מילים שנקראו לא נכון
import collections, re
words = collections.Counter(w for e in allp if e.get('i') for w in re.findall(r'[\u05D0-\u05EA]{2,}', e['i']))
json.dump([w for w, n in words.most_common() if n >= 4], open(os.path.join(cat, 'ocr-vocab.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
try: prev = json.load(open(os.path.join(cat, 'meta.json')))
except Exception: prev = {}
meta = dict(prev, products=len(allp), with_ingredients=sum(1 for e in allp if e.get('i') and not e.get('z')),
            with_nutrition=sum(1 for e in allp if len((e.get('v') or {}).get('r') or []) >= 3),  # קלוריות בלבד (אלכוהול) אינן טבלה
            with_both=sum(1 for e in allp if e.get('i') and not e.get('z') and len((e.get('v') or {}).get('r') or []) >= 3))
if applied and delta: meta['updated'] = max(str(prev.get('updated', '')), *(str(e.get('d') or e.get('x') or '') for e in delta.values()))
json.dump(meta, open(os.path.join(cat, 'meta.json'), 'w'), separators=(',', ':'))
print('merged', applied, 'of', len(delta), meta, flush=True)
