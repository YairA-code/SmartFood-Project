"""תשובה לסריקה של מוצר שאין לו אצלנו רשימת רכיבים: השם מקובצי המחירים, והאם הוא בכלל מזון.

מי שסורק מי פה, קרם לשיער או אוכל לחתולים קיבל "לא נמצא". עכשיו הוא מקבל את שם המוצר ו"זה לא מזון".
  data/prices/x-XX.json   ברקוד → [שם, 1 = לא מזון / 0 = לא ידוע] (לפי שתי הספרות האחרונות)
"""
import glob, json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from foodclf import lead_food
from quality import nonfood, tidy_name

# נבדק על 15,519 מוצרי מזון: 15 טעויות (0.1%). הביטויים כאן משלימים ומתקנים את nonfood
MORE = re.compile(r'(?<![א-ת])מי[ -]פה(?![א-ת])|תיאדנט|(?:קרם|מסכ[הת]|שמן|סרום|ספריי|ג\'ל|צבע|מרכך|תחליב).{0,25}שיער|בונזו|גורמה (?:פאוצ|פרלה|גולד|פנסי)|פנסי פי|בנוזו|משחת שיניים|מגבונ|חיתול|סיגריות|(?<![א-ת])(?:סנו|סנובון|סנוקליר|סנומט|ריצפז|ריצפ|פוליוקס|דורגול|דזיטול|כביסכל|בדין|וניש|וולייט|אנטי ?קאלק|מלרוד|TNX|פלמוליב|דאב|דאו|ספיד סטיק|פינוק שמ|נקה 7|בלונס|האגיס|טמפוני|תחבושת|מגני תחתון|תחתוני|לוקטייט|פלאקרס|קונדישנר|ולוטה)(?![א-ת])'
                  r'|אסלות|לאסלה|קרצוף|כביסה|מייבש כביסה|למייבש|למדיח|למכונות שטיפה|רצפות|לרצפה|לניקוי|חיטוי|עובש|יתושים|תיקנים|ניילון|מפיות|מפות שולחן|נייר טואלט|מגבת|מגבות|מטלית|ספוג(?:ית)?(?![א-ת])|כפפות|סכיני גילוח|גילוח|סבון|שמפו|דאודורנט|קרם (?:גוף|ידיים|פנים|החתלה|לחות|הגנה)|בייבי שמן|פטרוליום|מקלות אוזניים|לאוזניים|קישקשים|צימרוני|שקיות (?:אוכל|אשפה|צלייה|לצלייה|מזון|בד|רב)|מבשם|מפיץ ריח|סוללות|נורת|מברשת|(?<![א-ת])נרות|(?<![א-ת])אדפ(?![א-ת])|(?<![א-ת])אדט(?![א-ת])')
FOOD = re.compile(r'^גבינ[הת]|^עוגי|^עוג[הת] |גביעי? (?:ו?ופל|גלידה|לגלידה)|גביעי ?ופל|מייק אנד אייק|סוכרין|^תה ירוק|לחמני|קינדר|עוג[הת] ספוג|עוגת|מאפה|^יין(?![א-ת])|^שמן זית|סנגריה|בצק|יוגטה|מייק & אייק|קישוט לעוגה|מנטוס|לינדור|^פלחי|^חמוציות|אקווה ויטמין|קנולה|^שמנת|^תחליב שומן')

# נסרקו באתר, ונמצאו בקטלוג של רשת אבל לא בקובצי המחירים
EXTRA = {'855958006587': ['חטיף לחתולים Churu', 1], '7290006496409': ['מי ורדים לחיץ 250 מ"ל', 0]}


def not_food(name, maker=''):
    if FOOD.search(name) or lead_food(name): return False
    return bool(MORE.search(name) or nonfood({'c': '', 'n': name, 'b': maker}))


# ברקודים שנבדקו אחד אחד ואינם מזון: הסריקה אומרת זאת גם כשהשם לבדו לא מספיק כדי לדעת
BLOCK = set(json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'nonfood.json'), encoding='utf-8'))['codes'])


def write(names, cat, out):
    """names: ברקוד → [שם, יצרן]. cat: תיקיית המאגר. מוצר עם רשימת רכיבים לא צריך את זה"""
    have = {}
    for f in glob.glob(os.path.join(cat, 'c-*.json')):
        for e in json.load(open(f, encoding='utf-8')): have[e['c']] = bool(e.get('i'))
    shards, n = {}, [0, 0]
    for c, (name, maker) in sorted(names.items()):
        if have.get(c) or len(c) < 7: continue
        kind = int(c in BLOCK or not_food(name, maker or ''))
        if c in have and not kind: continue  # השם כבר במאגר
        shards.setdefault(c[-2:], {})[c] = [tidy_name(name).strip(' `.,')[:70], kind]; n[kind] += 1
    for c, e in EXTRA.items():
        if not have.get(c): shards.setdefault(c[-2:], {})[c] = e
    if sum(n) < 5000: print('scan names', n, 'too few, keeping the existing files', flush=True); return
    for f in glob.glob(os.path.join(out, 'x-*.json')): os.remove(f)
    for k, v in shards.items():
        json.dump(v, open(os.path.join(out, f'x-{k}.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print('scan names: not food', n[1], 'name only', n[0], flush=True)
