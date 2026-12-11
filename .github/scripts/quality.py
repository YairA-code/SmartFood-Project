"""בדיקות איכות למוצרי המאגר, לפני שהם מוצגים באתר.

nonfood(e): מוצר שאינו מזון. מזוהה לפי השם (foodclf), לפי רשימת רכיבים
            כימית (חומרי ניקוי, קוטלי חרקים, קוסמטיקה) או לפי מזון לחיות.
bad_ingredients(text): "רכיבים" שאינם רשימת רכיבים, כמו "אין" או "ל 100 גרם".
"""
import html
import re

try: from foodclf import seed
except Exception: seed = lambda x: None

# שמות שהמסווג טועה בהם ושהם כן מזון
FOOD_OK = re.compile(r'אוראו')
CHEM = re.compile(r'surfactant|\baqua\b|sodium laur|laureth|fipronil|פיפרוניל|cyhalothrin|cyphenothrin|bifenthrin|piperonyl|'
                  r'bleach|פעיל(י)? שטח|denatonium|parfum|cocamidopropyl|formic acid|isethionate|\bbutane\b|פרופאן בוטאן|'
                  r'enzisothiazolin|alky', re.I)
PET = re.compile(r'לכלב|לחתול|לכלבים|לחתולים|לגורים|פריסקיז|friskies|\bלה קט\b|\bla cat\b|\bבונזו\b|דוגלי|פליקס|גורמה גולד|'
                 r'פנסי ?פי?סט|fancy feast|whiskas|ויסקס|פדיגרי|pedigree|רויאל קנין|pet food|united pet|\bpet\b|'
                 r'מעדן חתול|חתול (סלמון|עוף|כבש|טונה|צייד|הודו)|פיי?ן ?קט|פיי?ן ?דוג|דנטלייף|מונג פרש|חטיף בריאות כלב|עצמות קלציום', re.I)
# מחלקה בחנות (השדה k): מוצרים לבעלי חיים
PET_CAT = re.compile(r'מוצרים-לכלב|מוצרים-לחתול|בעלי-חיים|לחיות-מחמד')
NONFOOD_NAME = re.compile(r'^(סנו|K-?\d|K\d|פיירי|דאב|קולגייט|טיטולים|אולוויז|דאק|אובה|פיניש|וניש|לנור|ליסטרין|איירוויק|ג\'ילט|דיפנד)\b'
                          r'|מחצלת|למאור|סינטבון|אלסבון|תחבושות|מברשת שיניים|משחת שיניים|ג\'ל רחצה|תחליב רחצה|שקיות אשפה|מגבות נייר'
                          r'|לכביסה|אבקת כביסה|מרכך כביסה|\bטלק\b|איירוויק|\bרייד\b|קוטל|מקלות ריחניים|אירוסול')
JUNK = re.compile(r'^\W*(אין|לא|יש|כן|על גבי.*|כמפורט.*|ראה.*|ל ?100 ?(גרם|מ"ל|מל).*|\d+ ?(גרם|מ"ל|מל)|רכיבים|מכיל|-'
                  r'|ארוז באווירה מבוקרת.*|מצוין ע[לג] (גבי )?האריזה.*|(עלול|יכול) להכיל.*|ישנה|כפי שכתוב.*|להעתיק.*|ל- ?100 ?(גרם|מ"ל|מל).*)\W*$')


def nonfood(e):
    name, maker, ing = e.get('n', ''), e.get('b', ''), e.get('i', '') or ''
    if FOOD_OK.search(name): return None
    if seed({'name': name, 'man': maker}) == 0: return 'name'
    if NONFOOD_NAME.search(name): return 'name'
    if PET.search(name + ' ' + maker) or PET_CAT.search(e.get('k', '') or ''): return 'pet'
    if CHEM.search(ing): return 'chemical'
    return None


def bad_ingredients(text):
    t = (text or '').strip()
    return bool(JUNK.match(t)) or len(re.sub(r'\W', '', t)) < 3


# ——— ניקוי טקסט הרכיבים ———
# שארית של ירידת שורה ("\n") שנשארה כאות n בתוך הטקסט, בעיקר בשופרסל: "ונילין.nכלל" → "ונילין. כלל"
STRAY_N = re.compile(r'\\?n(?=[\u05d0-\u05ea"(])|(?<=[\u05d0-\u05ea.)\],:;%])\\?n(?![A-Za-z])')
# אותה שארית בסוף הטקסט: "(E330).nn"
TAIL_N = re.compile(r'(?:(?<=[^A-Za-z])|(?<=Bio)|(?<=CO2))[nt]*n[nt]*$|(?<=[^A-Za-z])t{3,}(?=\s*$)')
LABEL = re.compile(r'^\s*(מ?רכיבים)\s*:\s*')
# סוגריים הפוכים מהמקור (בעיקר בויקטורי): "(422E(" → "(422E)"
MIRRORED = re.compile(r'\(([A-Za-z0-9][A-Za-z0-9 .\-]{0,20})\(')


def clean_ingredients(text):
    import html
    t = html.unescape(str(text or ''))
    for _ in range(3):  # "nn" ורצפים: עד שהטקסט מתייצב
        prev = t
        t = STRAY_N.sub(' ', t)
        t = re.sub(r'\s+', ' ', t).strip()
        t = LABEL.sub('', t).strip()
        t = MIRRORED.sub(r'(\1)', t)
        t = TAIL_N.sub('', t).strip()
        t = re.sub(r'(?<=[^A-Za-z])\s*t{3,}\s*$', '', t).strip()
        t = re.sub(r'\s*,(\s*,)+\s*', ', ', t)  # פסיקים כפולים: "חיטה, , סוכר" / "חומץ,,מלח"
        t = re.sub(r'^[\s,]+|[\s,]+$', '', t)
        if t == prev: break
    return t


def tidy_text(text, brand=False):
    """שארית של קידוד במקור: \\" במקום ", \\n, לוכסנים הפוכים וסימני כיווניות נסתרים.
    בשם יצרן גם הסיומת בע"מ (שלפעמים נחתכה באמצע) יורדת."""
    t = str(text or '')
    for _ in range(3):  # קודי HTML שנשמרו במקור (מ&quot;ל, ושות&#039;), לפעמים מקודדים פעמיים
        u = html.unescape(t)
        if u == t: break
        t = u
    t = re.sub(r'\\[nrt]', ' ', t)
    t = t.replace('\\', '')
    t = re.sub(r'[‎‏‪-‮]', '', t)
    t = re.sub(r'\s+', ' ', t).strip()
    if brand:
        t = re.sub(r'[\s,]*(בע"מ|בע"|בעמ|בע)\s*$', '', t).strip(' ,')
    return t


def tidy_name(text):
    """שם מוצר: כמו tidy_text, ועוד רווח בין מילה לכמות שהודבקה אליה ("בקבוק64ג" ל"בקבוק 64ג")."""
    t = tidy_text(text)
    t = re.sub(r'([א-ת])(\d)', r'\1 \2', t)
    return t


# ——— טבלת ערכים שאינה אפשרית (טעות הקלדה במקור) ———
def _num(x):
    try: return float(str(x).replace(',', '.').strip())
    except Exception: return None


def bad_nutrition(v):
    """טבלה שאסור להציג: יותר מ-100 גרם רכיבים ב-100 גרם, אנרגיה מעל 950 קל',
    סוכרים יותר מפחמימות, שומן רווי יותר משומן, או אנרגיה שלא מתאימה בכלל לרכיבים."""
    if not v or not v.get('r'): return False
    if '100' not in str(v.get('p', '')): return False  # רק טבלאות ל-100 גרם/מ"ל
    rows = {}
    for r in v['r']:
        if len(r) > 1 and r[0] not in rows: rows[r[0]] = _num(r[1])
    en, fat, carb, prot = rows.get('אנרגיה'), rows.get('שומנים'), rows.get('פחמימות'), rows.get('חלבונים')
    sug, sat = rows.get('סוכרים'), rows.get('מתוכם שומן רווי')
    if en is not None and en > 950: return True  # שמן טהור: כ-900–930
    if sum(x for x in (fat, carb, prot) if x is not None) > 105: return True
    if sug is not None and carb is not None and sug > carb * 1.03 + 1: return True  # עיגול
    if sat is not None and fat is not None and sat > fat * 1.03 + 1: return True
    if None not in (en, fat, carb, prot) and en > 40:
        calc = 9 * fat + 4 * carb + 4 * prot
        if calc / en > 2.5: return True
        # אנרגיה גבוהה בהרבה מהרכיבים: רק כשאין הסבר (אלכוהול או רב-כהלים)
        if en > 150 and calc / en < 0.4 and not any(k in rows for k in ('רב כהלים', 'רב-כהלים', 'אלכוהול')): return True
    return False


def dedupe_nutrition(v):
    """בשופרסל הטבלה מגיעה עם שני גושים: ל-100 גרם ואחריו למנה. משאירים רק את הראשון מכל שורה (ל-100 גרם)."""
    if not v or not v.get('r'): return v
    seen, rows = set(), []
    for r in v['r']:
        if r and r[0] in seen: continue
        if r: seen.add(r[0])
        rows.append(r)
    p = tidy_text(v['p']) if v.get('p') else v.get('p')
    rows = [[tidy_text(r[0])] + list(r[1:]) if r and isinstance(r[0], str) else r for r in rows]
    if len(rows) == len(v['r']) and rows == v['r'] and p == v.get('p'): return v
    v = dict(v); v['r'] = rows
    if p: v['p'] = p
    return v
