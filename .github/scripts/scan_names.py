"""תשובה לסריקה של מוצר שאין לו אצלנו רשימת רכיבים: השם מקובצי המחירים, והאם הוא בכלל מזון.

מי שסורק מי פה, קרם לשיער או אוכל לחתולים קיבל "לא נמצא". עכשיו הוא מקבל את שם המוצר ו"זה לא מזון".
  data/prices/x-XX.json   ברקוד → [שם, 1 = לא מזון / 0 = לא ידוע] (לפי שתי הספרות האחרונות)
"""
import glob, json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from quality import nonfood, tidy_name

# נבדק על 15,519 מוצרי מזון: 15 טעויות (0.1%). הביטויים כאן משלימים ומתקנים את nonfood
MORE = re.compile(r'(?<![א-ת])מי[ -]פה(?![א-ת])|תיאדנט|(?:קרם|מסכ[הת]|שמן|סרום|ספריי|ג\'ל|צבע|מרכך|תחליב).{0,25}שיער|בונזו|גורמה (?:פאוצ|פרלה|גולד|פנסי)|פנסי פי|בנוזו|משחת שיניים|מגבונ|חיתול|סיגריות|(?<![א-ת])אדפ(?![א-ת])|(?<![א-ת])אדט(?![א-ת])')
FOOD = re.compile(r'^יין(?![א-ת])|^שמן זית|סנגריה|בצק|יוגטה|מייק & אייק|קישוט לעוגה|מנטוס|לינדור|^פלחי|^חמוציות|אקווה ויטמין|קנולה|^שמנת|^תחליב שומן')

# נסרקו באתר, ונמצאו בקטלוג של רשת אבל לא בקובצי המחירים
EXTRA = {'855958006587': ['חטיף לחתולים Churu', 1], '7290006496409': ['מי ורדים לחיץ 250 מ"ל', 0]}


def not_food(name, maker=''):
    if FOOD.search(name): return False
    return bool(MORE.search(name) or nonfood({'c': '', 'n': name, 'b': maker}))


def write(names, cat, out):
    """names: ברקוד → [שם, יצרן]. cat: תיקיית המאגר. מוצר עם רשימת רכיבים לא צריך את זה"""
    have = {}
    for f in glob.glob(os.path.join(cat, 'c-*.json')):
        for e in json.load(open(f, encoding='utf-8')): have[e['c']] = bool(e.get('i'))
    shards, n = {}, [0, 0]
    for c, (name, maker) in sorted(names.items()):
        if have.get(c) or len(c) < 7: continue
        kind = int(not_food(name, maker or ''))
        if c in have and not kind: continue  # השם כבר במאגר
        shards.setdefault(c[-2:], {})[c] = [tidy_name(name).strip(' `.,')[:70], kind]; n[kind] += 1
    for c, e in EXTRA.items():
        if not have.get(c): shards.setdefault(c[-2:], {})[c] = e
    if sum(n) < 5000: print('scan names', n, 'too few, keeping the existing files', flush=True); return
    for f in glob.glob(os.path.join(out, 'x-*.json')): os.remove(f)
    for k, v in shards.items():
        json.dump(v, open(os.path.join(out, f'x-{k}.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print('scan names: not food', n[1], 'name only', n[0], flush=True)
