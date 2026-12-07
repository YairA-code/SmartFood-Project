"""בדיקות איכות למוצרי המאגר, לפני שהם מוצגים באתר.

nonfood(e): מוצר שאינו מזון. מזוהה לפי השם (foodclf), לפי רשימת רכיבים
            כימית (חומרי ניקוי, קוטלי חרקים, קוסמטיקה) או לפי מזון לחיות.
bad_ingredients(text): "רכיבים" שאינם רשימת רכיבים, כמו "אין" או "ל 100 גרם".
"""
import re

try: from foodclf import seed
except Exception: seed = lambda x: None

# שמות שהמסווג טועה בהם ושהם כן מזון
FOOD_OK = re.compile(r'אוראו')
CHEM = re.compile(r'surfactant|\baqua\b|sodium laur|laureth|fipronil|פיפרוניל|cyhalothrin|cyphenothrin|bifenthrin|piperonyl|'
                  r'bleach|פעיל(י)? שטח|denatonium|parfum|cocamidopropyl|formic acid|isethionate|\bbutane\b|פרופאן בוטאן|'
                  r'enzisothiazolin|alky', re.I)
PET = re.compile(r'לכלב|לחתול|לכלבים|לחתולים|לגורים|פריסקיז|friskies|\bלה קט\b|\bla cat\b|\bבונזו\b|דוגלי|פליקס|גורמה גולד|'
                 r'פנסי ?פי?סט|fancy feast|whiskas|ויסקס|פדיגרי|pedigree|רויאל קנין|pet food|united pet|\bpet\b', re.I)
NONFOOD_NAME = re.compile(r'^(סנו|K-?\d|K\d|פיירי|דאב|קולגייט|טיטולים|אולוויז|דאק|אובה|פיניש|וניש|לנור|ליסטרין|איירוויק|ג\'ילט|דיפנד)\b'
                          r'|מחצלת|למאור|סינטבון|אלסבון|תחבושות|מברשת שיניים|משחת שיניים|ג\'ל רחצה|תחליב רחצה|שקיות אשפה|מגבות נייר'
                          r'|לכביסה|אבקת כביסה|מרכך כביסה|\bטלק\b|איירוויק|\bרייד\b|קוטל|מקלות ריחניים|אירוסול')
JUNK = re.compile(r'^\W*(אין|לא|יש|כן|על גבי.*|כמפורט.*|ראה.*|ל ?100 ?(גרם|מ"ל|מל).*|רכיבים|מכיל|-)\W*$')


def nonfood(e):
    name, maker, ing = e.get('n', ''), e.get('b', ''), e.get('i', '') or ''
    if FOOD_OK.search(name): return None
    if seed({'name': name, 'man': maker}) == 0: return 'name'
    if NONFOOD_NAME.search(name): return 'name'
    if PET.search(name + ' ' + maker): return 'pet'
    if CHEM.search(ing): return 'chemical'
    return None


def bad_ingredients(text):
    t = (text or '').strip()
    return bool(JUNK.match(t)) or len(re.sub(r'\W', '', t)) < 3
