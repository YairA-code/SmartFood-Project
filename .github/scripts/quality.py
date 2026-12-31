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
FOOD_OK = re.compile(r'אוראו|יוגטה|נטפלקס|נטפליקס|פסיליום')
CHEM = re.compile(r'surfactant|\baqua\b|sodium laur|laureth|fipronil|פיפרוניל|cyhalothrin|cyphenothrin|bifenthrin|piperonyl|'
                  r'bleach|פעיל(י)? שטח|denatonium|parfum|cocamidopropyl|formic acid|isethionate|\bbutane\b|פרופאן בוטאן|'
                  r'enzisothiazolin|alky|תזקיקי נפט|סילקון דו חמצני|סודה קאוסטית|פוליאתילן|פוליפרופילן|רדיד אלומיניום|אלומיניום \(גרגרים\)|^סודיום\s*,', re.I)
# "1 ליטר PET" הוא בקבוק פלסטיק, לא מזון לחיות: PET אחרי נפח או משקל לא נחשב
PET_BOTTLE = re.compile(r'(\d\s*(ליטר|ל|מ"ל|מל|גרם|ג|L|ml))\W*PET\b(?!\s*food)|\bPET\W*\d|(?:צנצנת|בקבוק)\W*PET\b', re.I)
PET = re.compile(r'^א\.ש\.|נייטיב ווי|native way|(?:חטיף )?נייטיב (?:נתחי|ברווז)|מיסטיגריס|לכלב|לחתול|לכלבים|לחתולים|לגורים|חתלתול|^כלב |\bpurina\b|פנסי פיטס|פנסי נתחי|פריסקיז|friskies|\bלה קט\b|\bla cat\b|\bבונזו\b|\bבנוזו\b|דוגלי|פליקס|גורמה (?:גולד|perle|פרל)|פרמיו(?![א-ת])|נובילוס|סופר קט(?![א-ת])|'
                 r'פנסי ?פי?סט|fancy feast|whiskas|ויסקס|פדיגרי|pedigree|רויאל קנין|pet food|united pet|\bpet\b|'
                 r'מעדן חתול|חתול (סלמון|עוף|כבש|טונה|צייד|הודו)|פיי?ן ?קט|פיי?ן ?דוג|דנטלייף|מונג פרש|חטיף בריאות כלב|עצמות קלציום', re.I)
# מחלקה בחנות (השדה k): מוצרים לבעלי חיים
# מחלקות שאינן מזון, וחומרים של מוצרים שאינם מזון (מפות ניילון, צמר גפן, טמפונים)
NONFOOD_CAT = re.compile(r"דאודורנט|חד-פעמי|צמר-גפן|ניילון-נצמד|מוצרי-הגיינה|ג'ל-וסבון|שמפו|ניקיון-לבית|סודה-סטרים")
MATERIAL = re.compile(r'^\W*(100%\s*)?(ניילון( נצמד)?|כותנה)\W*$|זהורית|פוליאסטר|פלסטיק P[PS]|^\W*(?:חומרי? גלם|\d+ (?:שקיות|יחידות נייר))|^\W*(?:100% |95% )?(?:סוללות|תאית|סיליקון|נירוסטה|סיבי במבוק|שקית שומרת|מגשית|קרטון|ספוג|סודיום מלח\W*$|בקבוק פולי|חומר: 100% סיסל|עמוד גירוד)|^\W*(גומי )?לטקס')
# כך כתובים רכיבים של מזון לחיות: "בשר ונגזרותיו (46% מתוכם 26% עוף)"
PET_ING = re.compile(r'נגזרות(?:יו|יהם|יה|יהן)|נגזרות מן? ?הצומח|תוצרי לוואי (?:של|מן) (?:בשר|החי|עופות)|מוצרי לוואי מ(?:בשר|דגים|עוף|ן החי)')
COAL = re.compile(r'^\W*(?:פחם|פחמי|בריקט)(?! ?(?:פעיל|ן))(?![א-ת])')
PET_CAT = re.compile(r'מוצרים-לכלב|מוצרים-לחתול|בעלי-חיים|לחיות-מחמד')
NONFOOD_NAME = re.compile(r'סוגרים לשקיות|סוגר שקיות|^רפיל \d|^מכשיר \d|חול קריסטל|חול לחתול|חול מתגבש|^(סנו|K-?\d|K\d|פיירי|דאב|קולגייט|טיטולים|אולוויז|דאק|אובה|פיניש|וניש|לנור|ליסטרין|איירוויק|ג\'ילט|דיפנד)\b'
                          r'|מחצלת|למאור|סינטבון|אלסבון|תחבושות|מברשת שיניים|משחת שיניים|ג\'ל רחצה|תחליב רחצה|שקיות אשפה|מגבות נייר'
                          r'|לכביסה|אבקת כביסה|מרכך כביסה|\bטלק\b|איירוויק|\bרייד\b|קוטל|מקלות ריחניים|אירוסול'
                          r'|(?<![א-ת])אסלה|סתימות|רדיד|לאשפה|גלילונית|קונדום|דורקס|אקונומיקה|מטהר אוויר|נוזל ניקוי|לניקוי')
JUNK = re.compile(r'^\W*(אין|לא|יש|כן|על גבי.*|כמפורט.*|ראה.*|ל ?100 ?(גרם|מ"ל|מל).*|\d+ ?(גרם|מ"ל|מל)|רכיבים|מכיל|-'
                  r'|רשימת ה?רכיבים|לא רלוונטי|ללא|תבשיל|\d+ יחידות|מוצג על.*|כמופיע.*|מכיל:? ?(?:גלוטן|חלב|ביצים|סויה|בוטנים|אגוזים|שקדים|שומשום|דגים|אלכוהול)'  # סימון אלרגן, לא רשימת רכיבים
                  r'|ארוז באווירה מבוקרת.*|מצוין ע[לג] (גבי )?האריזה.*|(עלול|יכול) להכיל.*|ישנה|כפי ש.*|להעתיק.*|(?:בתווית|(?:כ|ככ|כמו|כמפ)?(?:רשום|כתוב|וצג)\s.*(?:אריזה|מוצר|תווית)|על המוצר|על ה?תוו?ית|יושלם.*|אין רכיבים)|ל- ?100 ?(גרם|מ"ל|מל).*)\W*$')


def nonfood(e):
    name, maker, ing = e.get('n', ''), e.get('b', ''), e.get('i', '') or ''
    if FOOD_OK.search(name): return None
    if seed({'name': name, 'man': maker}) == 0: return 'name'
    if NONFOOD_NAME.search(name): return 'name'
    if PET.search(PET_BOTTLE.sub(' ', name) + ' ' + maker) or PET_CAT.search(e.get('k', '') or ''): return 'pet'
    if NONFOOD_CAT.search(e.get('k', '') or '') or MATERIAL.search(ing): return 'material'
    if CHEM.search(ing): return 'chemical'
    if PET_ING.search(ing): return 'pet'
    if COAL.search(name) or COAL.search(ing): return 'material'
    return None


# רשימה שנחתכה באמצע מילה במקור ("..., סוכר, ציפוי [ס"): חלקית ומטעה, ולכן נמחקת והבוט מחפש אותה שוב
CUT = re.compile(r'[\[(]\s*[א-ת]{1,2}$|,\s*[א-ת]$')


# רשימה שהתחלתה חסרה במקור ("E-250), תבלינים" או "(סויה), שומשום")
HEADLESS = re.compile(r'^[^\w(]*(?:E-?\d{3}[a-z]?\)|\([א-ת ]{2,15}\)\s*,)')


def bad_ingredients(text):
    t = (text or '').strip()
    return bool(JUNK.match(t)) or len(re.sub(r'\W', '', t)) < 3 or bool(re.fullmatch(r'\W*אומגה ?3\W*', t)) or bool(CUT.search(t)) or bool(HEADLESS.match(t))


# ——— רשימה של מוצר אחר ———
# לפעמים אתר הרשת מציג רשימה של מוצר שכן: "שקד קלוי" עם "פיסטוק, מלח", "קמח חומוס" עם "100% שקדים".
# לאלרגיים זה מסוכן, ולכן רשימה קצרה שסותרת את שם המוצר נמחקת.
# "קבוקים" הם בוטנים מצופים; בלי זה גם "בקבוק" ו"בקבוקים" נקראו כבוטנים
_KINDS = {k: re.compile(r'(?<![א-ת])[ובהמלשכ]?(?:' + p + ')') for k, p in {
    'אננס': 'אננס', 'מנגו': 'מנגו', 'בננה': 'בננ', 'תות': 'תות', 'אגס': 'אגס', 'אפרסק': 'אפרסק', 'משמש': 'משמש', 'תמר': 'תמר|סילאן',
    'תאנה': 'תאנ', 'שזיף': 'שזיפ', 'ענב': 'ענב|צימוק', 'תפוז': 'תפוז', 'קיווי': 'קיווי', 'ליצי': 'ליצ', 'אוכמניות': 'אוכמני', 'חמוציות': 'חמוציו',
    'קוקוס': 'קוקוס', 'שקד': r'שקד(?!י מרק|יה| תבור)', 'קשיו': 'קשיו', 'פקאן': 'פקאן|פקן', 'פיסטוק': 'פיסטוק', 'בוטן': 'בוטנ|בוטן|(?<!ב)קבוקים',
    'חמנייה': 'חמני|גרעין שחור', 'אבטיח': 'אבטיח', 'דלעת': 'דלעת', 'אורז': 'אורז', 'חומוס': 'חומוס|חימצה|גרגירי', 'עדשים': 'עדש',
    'שעועית': 'שעועית|לוביה', 'כוסמת': 'כוסמת|כוסמין', 'קינואה': 'קינוא', 'תירס': 'תירס|פופקורן|קורנפל', 'אפונה': 'אפונ', 'לוז': 'לוז|אגחי לח',
    'אגוז מלך': 'אגוזי? מלך', 'כמון': 'כמון', 'כורכום': 'כורכום', 'קינמון': 'קינמון', 'פפריקה': 'פפריק|פלפל', 'זעתר': 'זעתר|אזוב', 'חרדל': 'חרדל',
    'דוחן': 'דוחן', 'סורגום': 'סורגום', 'שומשום': 'שומשו|טחינ'}.items()}
_MIXED = re.compile(r'בטעם|שמן|רוטב|יין|לחמני|חלבון|עוג|שקדיה|שקד תבור')


_NUTS = {'שקד', 'קשיו', 'פקאן', 'פיסטוק', 'בוטן', 'לוז', 'אגוז מלך'}


def _kinds(t): return {k for k, p in _KINDS.items() if p.search(t)}


# הבטחה בשם שהרשימה סותרת: "ללא גלוטן" עם קמח חיטה, "ללא סוכר" עם סוכר. לחולי צליאק וסוכרת זה מסוכן,
# ואי אפשר לדעת מה מהשניים נכון, ולכן הרשימה נמחקת. קמח חיטה שכתוב לידו "ללא גלוטן" הוא תקין.
_NO_GLUTEN = re.compile(r'ללא גלוטן|ל\.גלוטן|לל"ג(?![א-ת])')
_WHEAT = re.compile(r'קמח חיטה(?![^,]{0,15}(?:ללא|נטול) גלוטן)')
_NO_SUGAR = re.compile(r'ללא (?:תוספת )?סוכר|ל\.סוכר|לל"ס(?![א-ת])|ללת"ס(?![א-ת])')
_SUGAR = re.compile(r'(?:^|[,:(\[])\s*(?:אבקת )?סוכר(?: לבן| חום| קנים)?\s*(?=[(,.)\]]|$)')
_TRACES = re.compile(r'עלול|עשוי|עקבות|ייתכן|יתכן')


def broken_claim(name, ing):
    """True כשהרשימה סותרת הבטחה שבשם המוצר"""
    name, main = name or '', _TRACES.split(ing or '')[0]
    return bool(_NO_GLUTEN.search(name) and _WHEAT.search(main) or _NO_SUGAR.search(name) and _SUGAR.search(main))


def contradicts(name, ing):
    """True כשרשימה קצרה (עד 4 רכיבים) פותחת בפרי, אגוז או קטנית אחרים מאלה שבשם, ואף אחד מהשם לא מופיע בה,
    או כשהיא סותרת "ללא גלוטן" או "ללא סוכר" (broken_claim)"""
    if broken_claim(name, ing): return True
    parts = re.split(r',(?![^(]*\))', ing or '')
    # אגוז שכתוב בשם ולא ברשימה, כשיש בה אגוז אחר ("חמאת בוטנים" עם "חמאת אגוזי לוז"): רשימה של טעם אחר באותה סדרה
    if ing and len(parts) <= 7 and not re.search('בטעם|שקד תבור', name or ''):
        main = _TRACES.split(ing)[0]
        want, got = _kinds(name or '') & _NUTS, _kinds(main) & _NUTS
        if want and got and not want & got: return True
    if not ing or len(parts) > 4 or _MIXED.search(name or ''): return False
    a = _kinds(name or '')
    return bool(a) and bool(_kinds(parts[0])) and not a & _kinds(ing)


# ——— רכיב יחיד ———
# מוצרים כמו אורז, קמח, שמן זית, קפה, תבלינים או דג מכילים רכיב אחד ("100% בוטנים", "שמן זית").
# עד 19.12.2026 הבוטים פסלו רשימה של פחות מ-13 אותיות, וכך מוצרים כאלה לא נכנסו לאתר.
LIKELY_SINGLE = re.compile(
    r"אורז|עדשים|חומוס|שעועית|גרגירי|(?<![א-ת])פול(?![א-ת])|אפונה|בורגול|קינואה|כוסמת|גריסים|שיבולת שועל|קוואקר|"
    r"קמח|סוכר|(?<![א-ת])מלח|פלפל שחור|פפריקה|כמון|כורכום|קינמון|אורגנו|בזיליקום|זעתר|סומק|ג'ינג'ר|ציפורן|"
    r"(?<![א-ת])הל(?![א-ת])|כוסברה|שומשום|אגוז|שקד|קשיו|פקאן|פיסטוק|בוטנ|גרעיני|צנובר|לוז|צימוק|תמר|מיובש|"
    r"חמוציות|קפה|(?<![א-ת])תה(?![א-ת])|שמן|דבש|סילאן|טחינה|חמאת|תירס|ברוקולי|כרובית|במיה|תרד|(?<![א-ת])דג(?![א-ת])|"
    r"פילה|סלמון|טונה|בקלה|אמנון|בשר|עוף|הודו|חזה|כרעיים|(?<![א-ת])חלב(?![א-ת])|ביצים|שמרים|קקאו|וניל|ג'לטין|"
    r"עמילן|קוקוס|פשתן|צ'יה|אניס|שמיר|פטרוזיליה|נענע|לימון|מים מינרליים|זיתים")


def readable(text):
    """טקסט רכיבים בעברית: רשימה ארוכה, או רכיב יחיד קצר (עד 4 מילים, 3 אותיות עברית לפחות)"""
    text = text or ''
    letters = re.findall(r'[A-Za-z\u0590-\u05FF\u0600-\u06FF]', text)
    heb = re.findall(r'[\u0590-\u05FF]', text)
    short = len(text.split()) <= 4 and len(heb) >= 3
    return (len(heb) > 12 or short) and len(heb) / max(1, len(letters)) > 0.85


# ——— ניקוי טקסט הרכיבים ———
# שארית של ירידת שורה ("\n") שנשארה כאות n בתוך הטקסט, בעיקר בשופרסל: "ונילין.nכלל" → "ונילין. כלל"
STRAY_N = re.compile(r'\\?n(?=[\u05d0-\u05ea"(])|(?<=[\u05d0-\u05ea.)\],:;%])\\?n(?![A-Za-z])')
# אותה שארית בסוף הטקסט: "(E330).nn"
TAIL_N = re.compile(r'(?:(?<=[^A-Za-z])|(?<=Bio)|(?<=CO2))[nt]*n[nt]*$|(?<=[^A-Za-z])t{3,}(?=\s*$)')
LABEL = re.compile(r'^[\s:.]*(?:(?:רשימת\s+ה?|ה|מ)?רכיבים|כיבים)\s*:\s*')
# כפתור "לפרט הכל" ותו טאב שנשאר כאות t ("(לפרט הכל)tקמח חיטה")
STRAY_T = re.compile(r'\(\s*לפרט הכל\s*\)|(?<![A-Za-z])t(?=[\u05d0-\u05ea])')
INNER_LABEL = re.compile(r'(?<![\u05d0-\u05ea])ה?רכיבים\s*:\s*')
ALLERGEN = re.compile(r'גלוטן|חיטה|חלב|ביצ|סויה|אגוז|בוטנ|שקד|שומשום|דגים|חרדל|סלרי|לוז|פיסטוק')
# סוגריים הפוכים מהמקור (בעיקר בויקטורי): "(422E(" → "(422E)"
MIRRORED = re.compile(r'\(([A-Za-z0-9][A-Za-z0-9 .\-]{0,20})\(')


# משפטים מהאריזה שנכנסו לאמצע הרשימה ("לשמור במקום קריר ויבש", "עדיף להשתמש לפני התאריך...")
STRAY_SENTENCE = re.compile(r'\s*(?:יש\s+)?לשמור\s+במקום[^.\]\)]{0,40}(?:ויבש|יבש|קריר|מוצל)\.?'
                            r'|\s*ע\s?דיף\s+להשתמש\s+לפני\s+התאריך\s+המודפס[^.,]*?האריזה')
# תווים שאינם עברית, אנגלית או סימנים רגילים (סינית, קוריאנית): קידוד שהשתבש במקור
GARBAGE = re.compile(r'[\u0590-\u05cf\u05eb-\u05ff\u0600-\u06ff\u3000-\u9fff\uac00-\ud7af\ue000-\uf8ff\ufffd]+')


def _balanced(t):
    d = 0
    for c in t:
        d += (c == '(') - (c == ')')
        if d < 0: return False
    return d == 0


def fix_parens(t):
    """סוגריים הפוכים מהעתקה מימין לשמאל: ")מכיל גלוטן(" → "(מכיל גלוטן)".
    כשכל הסוגריים הפוכים מחליפים את כולם; אחרת מתקנים זוג הפוך בודד לפי מה שמסביב."""
    if '(' not in t and ')' not in t or _balanced(t): return t
    sw = t.translate(str.maketrans('()', ')('))
    if _balanced(sw) and not re.search(r'\(\s*[,.;]|[,;]\s*\)', sw): return sw
    for _ in range(4):
        prev = t
        t = re.sub(r'(^|[\s,\[])\)([^()]{1,60})\((?=\s*(?:[,.;:\]]|$))', r'\1(\2)', t)
        if t.count(')') > t.count('('): t = re.sub(r'(^|[\s,\[])\)([^()]{1,60})\)', r'\1(\2)', t, count=1)
        if t.count('(') > t.count(')'): t = re.sub(r'\(([^()]{1,60})\((?=\s*(?:[,.;:\]]|$))', r'(\1)', t, count=1)
        if t == prev or _balanced(t): break
    return t


def drop_intro(t):
    """כותרת שיווקית לפני הרשימה עצמה: "מכיל 10 סוגים של ויטמינים ומינרלים רכיבים: סוכר..." → "סוכר...".
    רק כשיש "רכיבים:" אחד בטקסט (לא מארז של כמה מוצרים), ורק כשאף אלרגן מהכותרת לא הולך לאיבוד."""
    m = INNER_LABEL.findall(t)
    if len(m) != 1: return t
    m = INNER_LABEL.search(t)
    head, rest = t[:m.start()], t[m.end():]
    if len(head) > 70 or re.search(r'[,(\[{]', head) or len(rest) < 8: return t
    return rest if all(a in rest for a in ALLERGEN.findall(head)) else t


def clean_ingredients(text):
    import html
    t = html.unescape(str(text or ''))
    t = re.sub(r'</?[a-zA-Z][^>]{0,40}>', '', t)  # תגיות HTML מהמקור (<strong>חלמון ביצה</strong>)
    t = re.sub(r'#([^#,()]{1,30})#', r'\1', t)  # סימון אלרגנים של חלק מהרשתות: #חיטה#
    t = GARBAGE.sub('', t)
    t = t.replace('טהנור', 'טהור')
    if t.count('+') > 2 and ',' not in t: t = re.sub(r'\s*\+\s*', ', ', t)  # "מים+סוכר+מלח"
    t = re.sub(r'(?<=[\u05D0-\u05EA]ים)ן(?=$|[\s,.;)\]])', '', t)  # "בוטניםן": אין בעברית מילה שנגמרת ב-ימן
    t = STRAY_SENTENCE.sub('', t)
    t = fix_parens(t)
    if t.startswith(']') and t.endswith('[') and '[' not in t[:-1] and ']' not in t[1:]: t = '[' + t[1:-1] + ']'
    while t.count('(') > t.count(')') and re.search(r'\(\(\s*(?=[A-Za-z])', t):  # "(( Oncorhynchus" → "(Oncorhynchus"
        t = re.sub(r'\(\(\s*(?=[A-Za-z])', '(', t, count=1)
    for _ in range(3):  # "nn" ורצפים: עד שהטקסט מתייצב
        prev = t
        t = STRAY_N.sub(' ', t)
        t = re.sub(r'\s+', ' ', t).strip()
        t = STRAY_T.sub(' ', t).strip()
        t = LABEL.sub('', t).strip()
        t = drop_intro(t)
        t = MIRRORED.sub(r'(\1)', t)
        t = TAIL_N.sub('', t).strip()
        t = re.sub(r'(?<=[^A-Za-z])\s*t{3,}\s*$', '', t).strip()
        t = re.sub(r'\s*,(\s*,)+\s*', ', ', t)  # פסיקים כפולים: "חיטה, , סוכר" / "חומץ,,מלח"
        t = re.sub(r'^[\s,]+|[\s,]+$', '', t)
        if t == prev: break
    # הרשימה כולה מופיעה פעמיים ברצף (העתקה כפולה במקור): משאירים פעם אחת
    h = len(t) // 2
    for k in (h - 1, h, h + 1):
        a, b = t[:k].strip(' ,.;'), t[k:].strip(' ,.;')
        if len(a) > 40 and a == b: t = a; break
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
    t = re.sub(r'(?<=[a-z])n(?=[א-ת])', ' ', t)  # שורה חדשה שהפכה ל-n בקובץ המקור ("Cookiesnבצק")
    t = re.sub(r'\s*\([^()]*$', '', t)  # סוגר שנפתח בסוף השם ונחתך ("קולה זירו (330")
    t = re.sub(r'(?<=[א-ת"])t{2,}$', '', t)  # טאבים שהפכו ל-t בסוף השם ("700 מ"לtttt")
    t = re.sub(r'^[\s\-/,.]+|[\s\-/,]+$', '', t)
    t = re.sub(r"^['`](?=[^'`]*$)", '', t)  # גרש בודד בתחילת השם, בלי גרש סוגר ("'מעדן ביו סויה")  # מקף או לוכסן תלוי בסוף השם: "מרשמלו מסולסל ארוך -"
    t = re.sub(r'(?<=\S)\s+-?\s*(פיקדון|פקדון|פיקוח)$', '', t)  # הערות של הקופה ("1.5 ליטר פיקדון"), לא חלק מהשם
    # סימוני מחסן של הרשת בסוף השם: "1103 1/10" (קוד ואריזה בקרטון), "(חב=5יח)", "(ק)", "(כ) (Zhejiang)". שבר קטן ("1/2") נשאר
    for _ in range(3):
        t = re.sub(r'\s*(?:\(חב\s*=[^()]*\)|\([כקפ]\)|\((?:Zhejiang|fu)\))$', '', t)
        t = re.sub(r'(?<=\S)(?:\s+\d{4})?\s+1/(?:[5-9]|\d{2})$', '', t)
    t = re.sub(r'^\*\s*(.*\S)\s*\*$', r'\1', t)  # "*חלב טרי בקרטון 3%*"
    return t


def _name_key(s):
    return re.sub(r'\s+', ' ', tidy_name(s).replace('״', '"').replace('׳', "'")).strip()


# שם יצרן שאינו שם אמיתי: ריק, "כללי", או קוד פנימי קצר של הרשת באותיות לטיניות (CA, KRS, MKN)
BRAND_CODES = {'CA', 'CP', 'CPU', 'DSH', 'EDNK', 'GO', 'HRT', 'KRS', 'KZP', 'MKN', 'MZA', 'NAT', 'OB', 'PT', 'TVZ', 'XL', 'BHBH', 'AFP'}
def junk_brand(b):
    t = re.sub(r'\s+', ' ', str(b or '')).strip(' ,.-')
    return (not t or t in ('---', 'כללי', 'לא ידוע', 'ללא', 'שונות', 'אחר', 'מותגים', 'גבינות מדף') or t.upper() in BRAND_CODES
            or re.search(r'בפיקוח|קוד יצרן|^יבואן$|^ספק', t)
            or not re.search(r'[A-Za-z\u0590-\u05FF]', t) or len(t) < 2)


def truncated_by(cur, full):
    """השם במאגר נחתך (בקובצי המחירים של חלק מהרשתות השם נחתך אחרי 20-25 תווים, "משקה אנרגיה מונסטר מ"),
    ו-full הוא שם של אותו ברקוד מרשת אחרת שמתחיל בדיוק באותו טקסט וממשיך."""
    a, b = _name_key(cur), _name_key(full)
    return 12 <= len(a) <= 26 and len(b) >= len(a) + 2 and b.startswith(a)


# ——— טבלת ערכים שאינה אפשרית (טעות הקלדה במקור) ———
def _num(x):
    # "5,600" הוא 5600 (פסיק של אלפים), ו-"0,5" הוא 0.5
    try: return float(re.sub(r'^([1-9]\d{0,2}),(\d{3})$', r'\1\2', str(x).strip()).replace(',', '.'))
    except Exception: return None


POLYOLS = re.compile(r'מלטיטול|סורביטול|קסיליטול|איזומלט|מניטול|אריתריטול|לקטיטול|רב[ -]?כהל|E ?9(?:65|66|67|53|21|68)')


# מזון שלא יכול להיות "אפס בכל השורות": קמח, לתת, אלכוהול, שמן, או תבלין טחון שנמכר לבדו
_NOT_ZERO = re.compile(r'קמח|לתת|אלכוהול|שמן|^\s*(?:כמון|כורכום|פפריקה|שום|עלי אורגנו|פלפל (?:שחור|לבן))(?![א-ת])[^,]*$')
# מקור כלשהו של מלח ברשימת הרכיבים (אצות מלוחות מטבען)
_SALT_SOURCE = re.compile(r'מלח|מלוח|נתרן|סודיום|סויה|גבינ|E ?-?\d{3}|גלוטמט|ביקרבונט|סודה|אבקת אפי|ציר|מרק|אנשובי|זית|תבלינ|צלפים|כבוש|אצ[הו]')


GRAIN_FLOUR = re.compile(r'^\s*(?:100% ?)?קמח (?:תירס|חיטה|אורז|שיפון|כוסמין)[^,]*$')


# אנרגיה שלא באה משומן, פחמימות וחלבון (אלכוהול), או פחמימות כמעט בלי קלוריות. באבקות צמחים הסיבים הרבה פעמים לא רשומים
_OTHER_ENERGY = re.compile(r'אלולוז|אלכוהול|כו?הל אתילי|אתנול|(?<![א-ת])יין|בירה|ליקר|לתת|פולידקסטר|^אבקת ')


def bad_nutrition(v, ing=''):
    """טבלה שאסור להציג: יותר מ-100 גרם רכיבים ב-100 גרם, אנרגיה מעל 950 קל',
    סוכרים יותר מפחמימות, שומן רווי יותר משומן, נתרן שאינו אפשרי, או אנרגיה שלא מתאימה לרכיבים.
    ing: רשימת הרכיבים, אם יש (רב-כהלים כמו במסטיקים מסבירים אנרגיה נמוכה מהפחמימות)."""
    if not v or not v.get('r'): return False
    if '100' not in str(v.get('p', '')): return False  # רק טבלאות ל-100 גרם/מ"ל
    rows = {}
    for r in v['r']:
        if len(r) > 1 and r[0] not in rows: rows[r[0]] = _num(r[1])
    en, fat, carb, prot = rows.get('אנרגיה'), rows.get('שומנים'), rows.get('פחמימות'), rows.get('חלבונים')
    sug, sat = rows.get('סוכרים') if rows.get('סוכרים') is not None else rows.get('סוכרים מתוך פחמימות'), rows.get('מתוכם שומן רווי')
    fib, na = rows.get('סיבים תזונתיים'), rows.get('נתרן')
    base = [rows.get(k) for k in ('אנרגיה', 'שומנים', 'פחמימות', 'חלבונים', 'נתרן')]
    if sum(x is not None for x in base) >= 3 and not any(base) and _NOT_ZERO.search(ing or ''): return True
    if en is not None and en > 950: return True  # שמן טהור: כ-900–930
    # קמח דגן שכולו רכיב אחד הוא לפחות 40% פחמימות ודל שומן: אחרת זו טבלה של מוצר אחר
    if GRAIN_FLOUR.match(ing or '') and (fat is not None and fat > 20 or carb is not None and carb < 30): return True
    if sum(x for x in (fat, carb, prot) if x is not None) > 105: return True
    if any(x is not None and x > 100 for x in (fat, carb, prot, sug, fib)): return True
    if na is not None and na > 40000: return True  # מלח טהור: כ-39,000 מ"ג נתרן ב-100 גרם
    # גם המלח שוקל: 2.54 גרם מלח על כל גרם נתרן
    if na and sum(x for x in (fat, carb, prot) if x is not None) + na * 2.54 / 1000 > 110: return True
    if na is not None and na > 3000 and ing and not _SALT_SOURCE.search(ing): return True
    if sug is not None and carb is not None and sug > carb * 1.03 + 0.85: return True  # עיגול
    # שומן רווי הוא חלק מהשומן: מותר רק הפרש של עיגול. "פחות מ 0.5" נחשב כאן 0.5
    if sat is not None and sat > 0.5:
        top = fat
        if top is None:
            m = next((re.search(r'(?:פחות מ|<)[ -]*(\d+(?:\.\d+)?)', str(r[1])) for r in v['r'] if len(r) > 1 and r[0] == 'שומנים'), None)
            top = float(m.group(1)) if m else None
        if top is not None and sat > top * 1.03 + 0.35: return True
    if None not in (en, fat, carb, prot) and en > 40:
        calc = 9 * fat + 4 * carb + 4 * prot
        if calc == 0: return True  # אנרגיה בלי שומן, פחמימות וחלבון
        explained = any(k in rows for k in ('רב כהלים', 'רב-כהלים', 'אלכוהול')) or POLYOLS.search(ing or '') or (fib or 0) >= 8
        if calc / en > 2.5: return True
        # אנרגיה גבוהה בהרבה מהרכיבים: רק כשאין הסבר (אלכוהול או רב-כהלים)
        if en > 150 and calc / en < 0.4 and not any(k in rows for k in ('רב כהלים', 'רב-כהלים', 'אלכוהול')): return True
        # סטייה של יותר מ-60% בין האנרגיה לרכיבים, כשאין סיבים, רב-כהלים או אלכוהול שמסבירים אותה
        if not explained and en >= 60 and (calc / en > 1.6 or calc / en < 0.5): return True
        # אנרגיה גבוהה ביותר מ-140 קל' ממה שהרכיבים יכולים לתת, גם אחרי הסיבים: שומן, פחמימות או חלבון שגויים
        if en - calc - 2 * (fib or 0) > 140 and calc / en < 0.7 and not any(k in rows for k in ('רב כהלים', 'רב-כהלים', 'אלכוהול')): return True
    # הטווח שהרכיבים יכולים לתת: למעלה עם הסיבים, למטה בלי הסיבים ובלי רב-כהלים. מחוץ לטווח ביותר מ-20% ו-30 קל': הטבלה שגויה
    if ing and None not in (en, fat, carb, prot) and not _OTHER_ENERGY.search(ing) and rows.get('אלכוהול') is None:
        poly = rows.get('רב כהלים') or rows.get('רב-כהלים') or (carb if POLYOLS.search(ing) else 0)
        top = 9 * fat + 4 * carb + 4 * prot + 2 * (fib or 0)
        if en > top * 1.2 + 30 or en < (top - 6 * (fib or 0) - 4 * poly) * 0.8 - 30: return True
    # אנרגיה עד 40 קל' (גם 0) כשהרכיבים נותנים הרבה יותר. אלולוז הוא סוכר כמעט בלי קלוריות, ולכן תקין
    if None not in (en, fat, carb, prot) and en <= 40 and 'אלולוז' not in (ing or '') and not POLYOLS.search(ing or '') \
            and not any(k in rows for k in ('רב כהלים', 'רב-כהלים')):
        if 9 * fat + 4 * carb + 4 * prot - 4 * (fib or 0) > 2.5 * en + 60: return True
    return False


# דגן או קטנית יבשים עם 80–230 קל' ל-100 גרם: הטבלה היא של המוצר אחרי בישול, גם כשהמקור כתב רק "100 גרם".
# יבש הוא תמיד מעל 300 קל', ולכן מציינים זאת ליד הטבלה במקום להטעות.
_STAPLE = re.compile(r'^(?:סוגת )?(?:אורז|פסטה|ספגטי|פנה|קוסקוס|קינואה|בורגול|עדשים|שיבולת שועל)(?![א-ת])')
_NOT_DRY = re.compile(r'מבושל|מוכן|מוקפא|קפוא|טרי|שימור|ביתי|קונג|קנג|משקה|מאודה|נבט|סלט|תבשיל|חלב|אורז ועדשים|טונה|בולונז|נקניק|ממולא|קרפלך|מלח|ירקות')
_ONE_GRAIN = re.compile(r"^(?:\d+% ?|מים, )*(?:קמח |סולת |סמולינה |גרעיני |תערובת )*(?:אורז|אורז?|חיט|דורום|כוסמין|קינוא|עדש|בורגול|שיבולת שועל|מחיטת)")


def cooked_basis(name, ing, v):
    """מחזיר טבלה עם ציון "כנראה אחרי בישול" כשהיא בוודאות לא של המוצר היבש, או את אותה טבלה"""
    if not v or not v.get('r') or not re.fullmatch(r'(?:ל-?)?\s*100 גרם', str(v.get('p', '')).strip()): return v
    if not _STAPLE.search(name or '') or _NOT_DRY.search((name or '') + ' ' + (ing or '')) or not _ONE_GRAIN.search((ing or '').strip()): return v
    en = next((_num(r[1]) for r in v['r'] if len(r) > 1 and r[0] == 'אנרגיה'), None)
    if en is None or not 80 <= en <= 230: return v
    v = dict(v); v['p'] = '100 גרם (כנראה אחרי בישול)'
    return v


# ——— משקאות ———
# הסף של הסימון האדום לנוזל נמוך בחצי מזה של מוצק, אבל חלק מהרשתות כותבות "100 גרם" גם למשקה.
# v.l = 1: משקה. v.l = 0: חלב רגיל בלי תוספת סוכר (לקטוז טבעי, לא "סוכר חופשי"). בלי l: לפי יחידת המידה שבטבלה.
# שם שהוא בוודאות משקה, או שם שמתאים גם לחטיף ("שוקו", "קולה", "XL") ולכן צריך לידו נפח
_BEV = re.compile(r"^(?:[א-ת'\"&+ ]{0,22} )?(?:משקה|מיץ|נקטר|מי קוקוס|מי סודה|מי טוניק)(?![א-ת])|(?<![א-ת])(?:פפסי|ספרייט|פאנטה|פנטה|נביעות|סאן בנדטו|מירינדה|שוו?פס|פיוז ?טי|אייס טי|נסטי|תה קר|מונסטר|רד בול|גזוז|תירוש|נורדיק|תפוזינה|אורנג'דה|איי?רן|לימונדה|קוקה[- ]*קולה|דיאט קולה|מוגז|מים מינרל|מיצוי מימי|מיצוי מיץ|טמפו סודה|קינלי)(?![א-ת])|^(?:בירה|יין) |^פחית |Red Bull")
_BEV_WEAK = re.compile(r'(?<![א-ת])(?:שוקו|קולה|XL|סיידר|סודה|טוניק|בירה|יין|מים|מיץ|משקה|לימונית)(?![א-ת])')
_VOLUME = re.compile(r"\d\s*(?:מ[\"״']{0,2}ל|ליטר|ל(?![א-ת\"]))|ליטר|\d+מ(?![א-ת\"])|לי$")
_NOT_BEV = re.compile(r"גליד|קרמיסימו|קרמריה|פנטסיה|חומץ|מרק|פיינט|אבק(?!ת סוכר)|להכנת|קפסול|תערובת|נמס|רוטב|מיונז|מחי|עוג(?!יות \d+מ)|חטיף|(?<!כדורי )(?<!עם )(?<!לאטה )(?<!ויגן )(?<!קריאטין )שוקולד|ממרח|סוכרי|סוכ\.|גבינ|מעדן|ביס|לחם|סירופ|תרכיז|רכז|(?<![א-ת])קרח|שלגון|לשתי?יה|חמאה|ריב[הת]|שמנת|ופל|פודינג|מרוכז|ממותק|יבש|מתבל|מצופ|ג'לי|גומי|מסטיק|דגני|פתית|פריכיות|בשר|שרימפס|הרינג|דג |תמצית|נקניק|טופ|קורנפל|עוף|בצק|מאפה(?! קינמון)|שימור|כבוש|חמוצי(?!ות)|חמוץ|חמצוצ|מקל|לקקן|טבלה|טבלת|חליט|תה ירוק|פתי בר|גוש|פטה|יוגורט עיזים|שוק\.|שוקו\.|לוקיטוס|טורטי|בייגלה|קסטה|מרשמלו|גרם(?! משקה)|\dג(?:ר|')?(?![א-ת])")
_PLAIN_MILK = re.compile(r'(?<![א-ת])חלב(?![א-ת])')
_ADDED_SUGAR = re.compile(r'סוכר|סירופ|גלוקוז|פרוקטוז|דבש')


def _sugar(v):
    for r in v['r']:
        if str(r[0]).startswith('סוכרים'):
            try: return float(re.sub(r'[^\d.]', '', str(r[1])) or 0)
            except ValueError: return 0
    return 0


def liquid_kind(name, ing, v):
    """מחזיר טבלה עם הסימון l (1 משקה, 0 חלב רגיל), או את אותה טבלה כשאין מה לשנות"""
    if not v or not v.get('r'): return v
    name = name or ''
    want = None
    # "משקה ..." שנמכר לפי נפח הוא משקה גם כשבשם יש "שוקולד", "יופלה" או "מקופלת"
    sure = re.match(r'משקה |הסודה של טמפו|הייניקן|מים מינרל|אקווה ויטמין|מארז 3יח (?:מיץ|נקטר)|שוקו מקופלת', name) and not re.search(r'אבק|להכנת|תרכיז|נמס|גרם|\dג', name)
    if (sure or not _NOT_BEV.search(name)) and not (re.search(r'קוקוס', name) and re.search(r'(?<![א-ת])חלב', name)):
        ml = re.search(r'מ["״\']{0,2}ל(?![א-ת])', str(v.get('p') or ''))
        first = re.split(r'[,(]', ing or '')[0]
        if _PLAIN_MILK.search(name) and _PLAIN_MILK.search(first) and not _ADDED_SUGAR.search(ing or '') and _sugar(v) <= 6: want = 0
        elif sure or _BEV.search(name) or _BEV_WEAK.search(name) and (ml or _VOLUME.search(name)): want = 1
    if v.get('l') == want: return v
    v = {k: x for k, x in v.items() if k != 'l'}
    if want is not None: v['l'] = want
    return v


# המספר גלש לעמודת היחידה: ['אנרגיה', '0', '179'] הוא 179 קל'
_UNIT = {'אנרגיה': 'קל', 'נתרן': 'מג', 'כולסטרול': 'מג', 'כפיות סוכר': ''}


def _shifted(r):
    if len(r) > 2 and str(r[1]).strip() == '0':
        m = re.fullmatch(r'(\d+(?:\.\d+)?)n?', str(r[2]).strip())
        if m: return [r[0], m.group(1), _UNIT.get(r[0], 'גרם')] + list(r[3:])
    return r


def _bad_trans(rows):
    """שומן טרנס שלא ייתכן: יותר מרבע מכל השומן (999, 800, 33 מתוך 33), או 5 במקום "פחות מ-0.5" שהנקודה נפלה ממנו.
    מוחקים את השורה ולא מנחשים ערך אחר."""
    val = {r[0]: _num(r[1]) for r in rows if r and len(r) > 1}
    t, fat = val.get('חומצות שומן טרנס'), val.get('שומנים')
    return t is not None and t >= 2 and (t == 5 or (fat is not None and t > fat / 4))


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
    # יחידה עם שארית "n" של ירידת שורה ("קלוריותn")
    rows = [_shifted(r) for r in rows]
    rows = [r[:2] + [re.sub(r'(?<=[א-ת])n$', '', r[2])] + r[3:] if len(r) > 2 and isinstance(r[2], str) else r for r in rows]
    if _bad_trans(rows): rows = [r for r in rows if not r or r[0] != 'חומצות שומן טרנס']
    if len(rows) == len(v['r']) and rows == v['r'] and p == v.get('p'): return v
    v = dict(v); v['r'] = rows
    if p: v['p'] = p
    return v


# ——— מילה שנחתכה ברווח באמצע ("מל ח", "חומ ציות", "ט עם וריח") ———
HEB_WORD = re.compile(r'[א-ת]+')


def word_counts(texts):
    """כמה פעמים כל מילה עברית מופיעה בכל רשימות הרכיבים במאגר"""
    from collections import Counter
    c = Counter()
    for t in texts: c.update(HEB_WORD.findall(t or ''))
    return c


def join_split_words(text, vocab):
    """מחבר שני חלקים צמודים כשהחיבור הוא מילה נפוצה במאגר (לפחות 30 פעמים)
    ואחד החלקים כמעט לא מופיע לבד (עד 3 פעמים): "מל ח" → "מלח", "שול חן" → "שולחן"."""
    def fix(m):
        a, b = m.group(1), m.group(2)
        j = a + b
        if vocab.get(j, 0) >= 30 and min(vocab.get(a, 0), vocab.get(b, 0)) <= 3 and vocab.get(j, 0) >= 10 * min(vocab.get(a, 0), vocab.get(b, 0)):
            return j
        return m.group(0)
    prev = None
    while prev != text:
        prev = text
        text = re.sub(r'(?<![א-ת])([א-ת]+) ([א-ת]+)(?![א-ת])', fix, text)
    return text


# ——— קלוריות בלבד במשקה אלכוהולי ———
# על יין, בירה ומשקאות מזוקקים היצרן מפרסם בדרך כלל רק קלוריות ל-100 מ"ל, ולא טבלה מלאה. שורה כזאת מתקבלת
# רק למשקה אלכוהולי, ורק אם היא סבירה לסוג המשקה ולאחוז האלכוהול שבשם (ערך "למנה" בטעות נפסל)
_ALCO_NAME = re.compile(r"(?:^|[^א-ת])(?:יין|יינות|בירה|לאגר|וודקה|וויסקי|ויסקי|ערק|ג'ין|ג׳ין|רום|ליקר|ברנדי|טקילה|קוניאק|אוזו|קברנה|מרלו|שרדונה|סוביניון|מלבק|שיראז|שירז|למברוסקו|ריזלינג|ריסלינג|מוסקטו|גוורצטרמינר|קאווה|שמפניה|פרוסקו)(?![א-ת])")
_ALCO_NOT = re.compile(r'חומץ|רוטב|שוקולד|עוג|ממרח|תמצית|גבינ|פסטה|קמח|חרדל|נקניק|סלמי|בטעם (?:רום|יין|ליקר)|(?:ללא|נטול|נטולת|בלי) אלכוהול|(?<![\d.])0%|(?<![\d.])0\.0(?!\d)|מאלט|שחורה|לבישול')
_SPIRIT_NAME = re.compile(r"וודקה|וויסקי|ויסקי|ערק|ג['׳]ין|טקילה|ברנדי|קוניאק|אוזו")
# מותגים, ושמות שהם משקה רק כשהמוצר נמכר בנפח ("רוזה 750 מ"ל", "מוסקט", "קוקטייל")
_ALCO_BRAND = re.compile(r"(?:^|[^א-ת])(?:גולדסטאר|טובורג|קרלסברג|היינקן|הוגארדן|קופרברג|מרטיני|קמפרי|באזז|ורדי ספרקלטיני|בלו נאן|סמירנוף)(?![א-ת])")
_ALCO_WEAK = re.compile(r"(?:^|[^א-ת])(?:רוזה|מוסקט|ורדי|מונלייט)(?![א-ת]).*(?:750|700|ליטר)")
def alcohol_name(name):
    n = str(name or '')
    return bool(_ALCO_NAME.search(n) or _ALCO_BRAND.search(n) or _ALCO_WEAK.search(n)) and not _ALCO_NOT.search(n.replace('סינגל מאלט', ''))


def alcohol_energy(name, v):
    """טבלה עם שורת הקלוריות בלבד, או None אם היא לא מתאימה למשקה."""
    if not v or not alcohol_name(name) or '100' not in str(v.get('p', '')): return None
    row = next((r for r in v.get('r') or [] if r[0] == 'אנרגיה'), None)
    if not row or row[2] != 'קל' or not re.fullmatch(r'\d+(?:\.\d+)?', str(row[1])): return None
    kcal = float(row[1])
    lo, hi = (150, 330) if _SPIRIT_NAME.search(name) else (20, 110) if re.search(r'בירה|לאגר|גולדסטאר|טובורג|קרלסברג|היינקן|הוגארדן|קופרברג', name) else (40, 350)
    m = re.search(r'(\d+(?:\.\d+)?)\s*%', name)
    if m and 3 <= float(m.group(1)) <= 60: lo = max(lo if float(m.group(1)) >= 30 else 20, float(m.group(1)) * 5.5 * 0.9)  # הקלוריות של האלכוהול עצמו
    return dict(v, r=[row]) if lo <= kcal <= hi else None
