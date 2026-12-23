// הסברים קצרים לרכיבים שזוהו לפי קטגוריה כללית, מילת מפתח או מספר E.
// לכל רכיב: מה הוא, ומה כדאי לדעת (בטוח, במידה או כדאי להיזהר).
// המקורות: עמדות הרשות האירופית לבטיחות מזון (EFSA), ארגון הבריאות העולמי (WHO),
// הסוכנות הבינלאומית לחקר הסרטן (IARC) ותקנות האיחוד האירופי. מידע כללי, לא ייעוץ רפואי.

const S = 'safe', CA = 'caution', D = 'danger';

// ——— קטגוריה כללית, בלי פירוט של החומר עצמו ———
// [שם באנגלית, סיכון, עברית, אנגלית]
export const GENERIC = {
  'חומר משמר': ['Preservative', CA,
    'חומר שמונע קלקול ומאריך את חיי המדף. יש חומרים משמרים עדינים (כמו סורבט) ויש כאלה שכדאי להיזהר מהם (כמו ניטריט בבשר מעובד). מוצר בלי חומרים משמרים עדיף.',
    'Prevents spoilage and extends shelf life. Some preservatives are mild (like sorbate) and some are worth avoiding (like nitrite in processed meat). A product without preservatives is preferable.'],
  'מווסת חומציות': ['Acidity regulator', S,
    'קובע את רמת החמיצות של המוצר, ומשפר טעם ושימור. רוב מווסתי החומציות, כמו חומצת לימון, נחשבים בטוחים.',
    'Sets the product’s acidity and helps flavor and shelf life. Most acidity regulators, like citric acid, are considered safe.'],
  'צבע מאכל': ['Food coloring', CA,
    'נוסף רק בשביל המראה ולא תורם לתזונה. חלק מהצבעים הסינתטיים (E102, E110, E122, E124, E129) מחייבים באיחוד האירופי אזהרה שהם עלולים לפגוע בפעילות ובקשב אצל ילדים. כדאי במידה.',
    'Added only for looks, with no nutritional value. Some synthetic colors (E102, E110, E122, E124, E129) require an EU warning that they may affect activity and attention in children. Best in moderation.'],
  'מתחלב': ['Emulsifier', CA,
    'מחבר בין שומן למים ושומר על מרקם אחיד. מחקרים תצפיתיים גדולים מצרפת (2023-2024) קשרו צריכה גבוהה של מתחלבים לסיכון מוגבר למחלות לב ולסוכרת מסוג 2. הקשר עוד לא הוכח, אבל זה סימן למזון אולטרה-מעובד. כדאי במידה.',
    'Binds fat and water for an even texture. Large French observational studies (2023–2024) linked high emulsifier intake to higher risk of heart disease and type 2 diabetes. Not proven, but a sign of ultra-processed food. Best in moderation.'],
  'מייצב / מסמיך': ['Stabilizer / thickener', S,
    'שומר על המרקם ומונע הפרדה. רוב המייצבים, כמו פקטין, גואר או קסנטן, הם סיבים מצמחים ונחשבים בטוחים. הם סימן לעיבוד תעשייתי.',
    'Keeps the texture and stops separation. Most stabilizers, like pectin, guar or xanthan, are plant fibers and considered safe. They are a sign of industrial processing.'],
  'חומרי טעם': ['Flavorings', CA,
    'תמציות טעם, טבעיות או סינתטיות. היצרן לא חייב לפרט מה הן. הן מאושרות לשימוש, אבל נועדו לחקות טעם של מזון אמיתי, וזה סימן למזון אולטרה-מעובד.',
    'Natural or synthetic flavor extracts. Manufacturers don’t have to say what they are. They are approved, but are meant to imitate the taste of real food, a sign of ultra-processed food.'],
  'מחזק טעם': ['Flavor enhancer', CA,
    'מגביר את הטעם המלוח-עשיר (אומאמי), כמו מונוסודיום גלוטמט (E621). הרשות האירופית לבטיחות מזון (EFSA) קבעה שהוא בטוח בכמויות רגילות. הוא נפוץ במזון מלוח ומעובד, ולכן כדאי במידה.',
    'Boosts the savory (umami) taste, like monosodium glutamate (E621). EFSA considers it safe in normal amounts. It is common in salty, processed food, so best in moderation.'],
  'ממתיק': ['Sweetener', CA,
    'נותן טעם מתוק בלי סוכר או עם מעט קלוריות. ארגון הבריאות העולמי (2023) ממליץ לא להסתמך על ממתיקים כדי לרדת במשקל, כי לא נמצאה תועלת לטווח הארוך. כדאי במידה.',
    'Sweet taste with little or no sugar. The WHO (2023) advises against relying on sweeteners for weight loss, as no long-term benefit was found. Best in moderation.'],
  'סוכר תעשייתי': ['Industrial sugar', CA,
    'סוכר מעובד, למשל סירופ גלוקוז-פרוקטוז מעמילן תירס. לגוף זה סוכר לכל דבר. ארגון הבריאות העולמי ממליץ שסוכר חופשי יהיה פחות מ-10% מהקלוריות ביום, ועדיף פחות מ-5%. כדאי במידה.',
    'Processed sugar, such as glucose-fructose syrup from corn starch. For the body it is sugar like any other. The WHO recommends free sugars stay under 10% of daily calories, ideally under 5%. Best in moderation.'],
  'עמילן מעובד': ['Modified starch', S,
    'עמילן שעבר טיפול כדי שיסמיך טוב יותר ויחזיק בחימום ובהקפאה. נחשב בטוח, אבל הוא סימן לעיבוד תעשייתי.',
    'Starch treated so it thickens better and holds up to heating and freezing. Considered safe, but a sign of industrial processing.'],
  'שומן מוקשה': ['Hardened fat', CA,
    'שמן צמחי שהוקשה בתהליך תעשייתי. הקשיה חלקית יוצרת שומן טראנס, שמעלה את הסיכון למחלות לב, וארגון הבריאות העולמי פועל לסלק אותו מהמזון. כדאי להימנע ככל האפשר.',
    'Vegetable oil hardened industrially. Partial hardening creates trans fat, which raises heart-disease risk, and the WHO is working to eliminate it from food. Best avoided.'],
  'חלבון מבודד': ['Protein isolate', S,
    'חלבון שהופרד ממקורו (חלב, סויה או חיטה) בתהליך תעשייתי. בטוח, אבל סימן לעיבוד תעשייתי.',
    'Protein separated from its source (milk, soy or wheat) industrially. Safe, but a sign of industrial processing.'],
  'העשרה': ['Fortification', S,
    'ויטמינים או מינרלים שהוספו למוצר. לא מזיקים, אבל לא הופכים מוצר מעובד לבריא.',
    'Added vitamins or minerals. Not harmful, but they don’t make a processed product healthy.'],
  'תוסף טכנולוגי': ['Processing aid', S,
    'חומר שעוזר בייצור: מווסת חמיצות, מתפיח או מונע חמצון. רובם, כמו חומצת לימון או סודה לשתייה, נחשבים בטוחים.',
    'Helps production: regulates acidity, leavens or prevents oxidation. Most, like citric acid or baking soda, are considered safe.'],
  'חומר הלחה': ['Humectant', S,
    'שומר על רכות ומונע התייבשות, למשל גליצרול. נחשב בטוח.',
    'Keeps food soft and stops it drying out, for example glycerol. Considered safe.'],
  'חומר התפחה': ['Raising agent', S,
    'גורם לבצק לתפוח באפייה, כמו סודה לשתייה או אבקת אפייה. בטוח.',
    'Makes dough rise when baked, like baking soda or baking powder. Safe.'],
  'נוגד חמצון': ['Antioxidant', S,
    'מונע מהשמן להתקלקל ושומר על הצבע, למשל ויטמין C או ויטמין E. בטוח.',
    'Stops fats going rancid and keeps the color, for example vitamin C or vitamin E. Safe.'],
  'תרבית חיידקים': ['Live cultures', S,
    'חיידקים "טובים" (כמו ביפידוס ולקטובצילוס) שמתסיסים את החלב ליוגורט. הם חלק טבעי ממוצרי חלב מותססים ונחשבים בטוחים.',
    'Beneficial bacteria (like bifidus and lactobacillus) that ferment milk into yogurt. A natural part of fermented dairy, considered safe.'],
  'רכיב מעובד': ['Processed ingredient', CA,
    'רכיב שהוא בעצמו מוצר מעובד, כמו גבינה, לחם או שוקולד. הרכיבים שלו לא תמיד מפורטים בתווית.',
    'An ingredient that is itself a processed product, like cheese, bread or chocolate. Its own ingredients aren’t always listed.'],
};

// שמות כלליים שמופיעים בתווית בלי פירוט, וסוג ההסבר שמתאים להם
export const GENERIC_NAMES = [
  [/^(חומר(י)? משמר(ים)?|משמר(ים)?)$/, 'חומר משמר'],
  [/^(מווסת(י)? חומציות|חומר(י)? חומציות)$/, 'מווסת חומציות'],
  [/^(צבע(י)? מאכל|צבע|צבעים|צבע טבעי|צבעי מאכל טבעיים)$/, 'צבע מאכל'],
  [/^(מתחלב(ים)?|חומר(י)? מתחלב(ים)?|חומרים מייצבים ומתחלבים|מתחלבים ומייצבים)$/, 'מתחלב'],
  [/^(מייצב(ים)?|חומר(י)? מייצב(ים)?|מסמיך(ים)?|חומר(י)? הסמכה|חומר(י)? ג'ול)$/, 'מייצב / מסמיך'],
  [/^(ממתיק(ים)?|ממתיקים מלאכותיים|ממתיק מלאכותי)$/, 'ממתיק'],
  [/^(מחזק(י)? טעם)$/, 'מחזק טעם'],
  [/^(חומר(י)? הלחה|סופח(י)? לחות)$/, 'חומר הלחה'],
  [/^(חומר(י)? התפחה|חומר(י)? תפיחה|מתפיח(ים)?)$/, 'חומר התפחה'],
  [/^(נוגד(י)? חמצון|מעכב(י)? חמצון)$/, 'נוגד חמצון'],
];

export function genericKind(name) {
  const n = String(name || '').replace(/[:：]\s*$/, '').trim();
  for (const [re, kind] of GENERIC_NAMES) if (re.test(n)) return kind;
  return null;
}

// ——— מספרי E נפוצים ———
// [שם, סיכון או null (לפי הקבוצה), עברית, אנגלית]
const SOUTHAMPTON = ['צבע סינתטי. באיחוד האירופי מוצר שמכיל אותו חייב באזהרה שהוא "עלול לפגוע בפעילות ובקשב אצל ילדים". כדאי להימנע, בעיקר אצל ילדים.',
  'A synthetic color. In the EU, products containing it must carry a warning that it "may have an adverse effect on activity and attention in children". Best avoided, especially for children.'];
const SULFITE = ['סולפיט, חומר משמר. עלול לעורר תגובה אצל רגישים לסולפיטים ואצל חלק מחולי האסתמה. חייב סימון כאלרגן.',
  'A sulfite preservative. May trigger reactions in people sensitive to sulfites and in some asthma patients. Must be labeled as an allergen.'];
const NITRITE = ['ניטריט או ניטרט, חומר משמר בבשר מעובד. בבשר הוא עלול ליצור ניטרוזאמינים, וארגון הבריאות העולמי מסווג בשר מעובד כגורם מסרטן (קבוצה 1). כדאי להימנע ככל האפשר.',
  'Nitrite or nitrate, a preservative in processed meat. In meat it can form nitrosamines, and the WHO classifies processed meat as a carcinogen (Group 1). Best avoided.'];
const BENZOATE = ['בנזואט, חומר משמר. בשילוב עם ויטמין C עלול להיווצר בנזן בכמויות קטנות, ובמחקר בילדים (סאות\'המפטון, 2007) נקשר להיפראקטיביות יחד עם צבעים סינתטיים. כדאי במידה.',
  'A benzoate preservative. With vitamin C it can form small amounts of benzene, and in a study of children (Southampton, 2007) it was linked with hyperactivity together with synthetic colors. Best in moderation.'];
const PHOSPHATE = ['פוספט. מווסת חומציות או מייצב. פוספטים שמוספים למזון נספגים בקלות, וצריכה גבוהה נקשרה לבעיות כליה ולב. כדאי במידה.',
  'A phosphate, used to regulate acidity or stabilize. Added phosphates are absorbed easily, and high intake has been linked to kidney and heart problems. Best in moderation.'];
const POLYOL = ['סוכר כוהלי (פוליאול), ממתיק עם פחות קלוריות מסוכר. בכמות גדולה עלול לגרום לגזים ולשלשול. כדאי במידה.',
  'A sugar alcohol (polyol), a sweetener with fewer calories than sugar. In large amounts it can cause gas and diarrhea. Best in moderation.'];
const MOD_STARCH = ['עמילן מעובד. נחשב בטוח, אבל סימן לעיבוד תעשייתי.', 'Modified starch. Considered safe, but a sign of industrial processing.'];

export const E_INFO = {
  100: ['כורכומין', S, 'צבע צהוב מכורכום. צבע טבעי, נחשב בטוח.', 'Yellow color from turmeric. A natural color, considered safe.'],
  101: ['ריבופלבין', S, 'ויטמין B2, משמש גם כצבע צהוב. בטוח.', 'Vitamin B2, also used as a yellow color. Safe.'],
  102: ['טרטרזין', CA, ...SOUTHAMPTON],
  104: ['צהוב קינולין', CA, ...SOUTHAMPTON],
  110: ['סאנסט ילו', CA, ...SOUTHAMPTON],
  120: ['קרמין', S, 'צבע אדום שמופק מחרקים (כנימות). נחשב בטוח, אבל לא מתאים לטבעונים, ולעיתים רחוקות גורם לאלרגיה.', 'Red color made from insects (cochineal). Considered safe, but not vegan, and rarely causes allergy.'],
  122: ['אזורובין', CA, ...SOUTHAMPTON],
  124: ['פונסו 4R', CA, ...SOUTHAMPTON],
  129: ['אלורה אדום', CA, ...SOUTHAMPTON],
  133: ['כחול מבריק', CA, 'צבע כחול סינתטי. מאושר לשימוש, אבל נוסף רק בשביל המראה. כדאי במידה.', 'A synthetic blue color. Approved, but added only for looks. Best in moderation.'],
  140: ['כלורופיל', S, 'צבע ירוק מצמחים. בטוח.', 'Green color from plants. Safe.'],
  141: ['כלורופיל נחושה', S, 'צבע ירוק מכלורופיל. נחשב בטוח.', 'Green color from chlorophyll. Considered safe.'],
  150: ['צבע קרמל', S, 'צבע חום מסוכר מחומם. נחשב בטוח בכמויות המותרות. נוסף רק בשביל המראה.', 'Brown color from heated sugar. Considered safe at permitted levels. Added only for looks.'],
  160: ['קרוטנואידים', S, 'צבעים כתומים-אדומים מצמחים, כמו בטא קרוטן, אנאטו, פפריקה או ליקופן. נחשבים בטוחים.', 'Orange-red plant colors such as beta-carotene, annatto, paprika or lycopene. Considered safe.'],
  162: ['אדום סלק', S, 'צבע אדום מסלק. בטוח.', 'Red color from beetroot. Safe.'],
  163: ['אנתוציאנינים', S, 'צבעים סגולים-אדומים מפירות וירקות. בטוחים.', 'Purple-red colors from fruit and vegetables. Safe.'],
  200: ['חומצה סורבית', S, 'חומר משמר שמונע עובש ושמרים. נחשב מהבטוחים שבחומרים המשמרים.', 'A preservative against mold and yeast. One of the safest preservatives.'],
  202: ['אשלגן סורבט', S, 'חומר משמר שמונע עובש ושמרים. נחשב מהבטוחים שבחומרים המשמרים.', 'A preservative against mold and yeast. One of the safest preservatives.'],
  210: ['חומצה בנזואית', CA, ...BENZOATE],
  211: ['נתרן בנזואט', CA, ...BENZOATE],
  212: ['אשלגן בנזואט', CA, ...BENZOATE],
  220: ['גופרית דו-חמצנית', CA, ...SULFITE],
  221: ['נתרן סולפיט', CA, ...SULFITE],
  222: ['נתרן ביסולפיט', CA, ...SULFITE],
  223: ['נתרן מטאביסולפיט', CA, ...SULFITE],
  224: ['אשלגן מטאביסולפיט', CA, ...SULFITE],
  234: ['ניסין', S, 'חומר משמר טבעי שמיוצר בתסיסה. נחשב בטוח.', 'A natural preservative made by fermentation. Considered safe.'],
  249: ['אשלגן ניטריט', D, ...NITRITE],
  250: ['נתרן ניטריט', D, ...NITRITE],
  251: ['נתרן ניטרט', D, ...NITRITE],
  252: ['אשלגן ניטרט', D, ...NITRITE],
  260: ['חומצה אצטית', S, 'חומצת החומץ. בטוחה.', 'The acid in vinegar. Safe.'],
  262: ['נתרן אצטט', S, 'מלח של חומצת חומץ. מווסת חומציות ומעכב חיידקים. נחשב בטוח.', 'A salt of acetic acid. Regulates acidity and slows bacteria. Considered safe.'],
  297: ['חומצה פומרית', S, 'חומצת מאכל שנותנת טעם חמצמץ. נחשבת בטוחה.', 'A food acid that adds tartness. Considered safe.'],
  304: ['אסקורביל פלמיטט', S, 'צורה של ויטמין C שמסיסה בשומן. מעכב חמצון. נחשב בטוח.', 'A fat-soluble form of vitamin C. An antioxidant, considered safe.'],
  316: ['נתרן אריתורבט', S, 'מעכב חמצון, קרוב לוויטמין C. שומר על הצבע של בשר מעובד. נחשב בטוח.', 'An antioxidant related to vitamin C. Keeps the color of processed meat. Considered safe.'],
  392: ['תמצית רוזמרין', S, 'מעכב חמצון שמופק מרוזמרין. נחשב בטוח.', 'An antioxidant made from rosemary. Considered safe.'],
  270: ['חומצה לקטית', S, 'חומצה שנוצרת בתסיסה, כמו ביוגורט. בטוחה.', 'An acid formed in fermentation, as in yogurt. Safe.'],
  282: ['סידן פרופיונט', CA, 'חומר משמר נגד עובש, בעיקר בלחם. מאושר. יש דיווחים על רגישות אצל ילדים. כדאי במידה.', 'A preservative against mold, mainly in bread. Approved; some reports of sensitivity in children. Best in moderation.'],
  290: ['פחמן דו-חמצני', S, 'הגז שבמשקאות מוגזים. בטוח.', 'The gas in fizzy drinks. Safe.'],
  296: ['חומצה מאלית', S, 'חומצת פירות שנותנת טעם חמצמץ. בטוחה.', 'A fruit acid that adds tartness. Safe.'],
  300: ['ויטמין C', S, 'חומצה אסקורבית. נוגד חמצון. בטוח.', 'Ascorbic acid. An antioxidant. Safe.'],
  301: ['נתרן אסקורבט', S, 'צורה של ויטמין C. נוגד חמצון. בטוח.', 'A form of vitamin C. An antioxidant. Safe.'],
  306: ['ויטמין E', S, 'טוקופרולים. נוגד חמצון טבעי. בטוח.', 'Tocopherols. A natural antioxidant. Safe.'],
  307: ['ויטמין E', S, 'נוגד חמצון. בטוח.', 'An antioxidant. Safe.'],
  320: ['BHA', CA, 'נוגד חמצון סינתטי לשמנים. הסוכנות הבינלאומית לחקר הסרטן (IARC) מסווגת אותו "אולי מסרטן" (קבוצה 2B). כדאי להימנע ככל האפשר.', 'A synthetic antioxidant for fats. IARC classifies it as "possibly carcinogenic" (Group 2B). Best avoided.'],
  321: ['BHT', CA, 'נוגד חמצון סינתטי לשמנים. מאושר בכמות קטנה, אבל עדיף מוצר בלעדיו.', 'A synthetic antioxidant for fats. Approved in small amounts, but better without.'],
  322: ['לציטין', S, 'מתחלב טבעי מסויה, מחמניות או מלפתית. נחשב בטוח.', 'A natural emulsifier from soy, sunflower or rapeseed. Considered safe.'],
  325: ['נתרן לקטט', S, 'מלח של חומצה לקטית. מאריך חיי מדף. בטוח.', 'A salt of lactic acid. Extends shelf life. Safe.'],
  326: ['אשלגן לקטט', S, 'מעכב חיידקים בבשר מעובד. בטוח.', 'Inhibits bacteria in processed meat. Safe.'],
  330: ['חומצת לימון', S, 'חומצה ציטרית. מוסיפה חמיצות ועוזרת בשימור. בטוחה.', 'Citric acid. Adds tartness and helps preserve. Safe.'],
  331: ['נתרן ציטרט', S, 'מלח של חומצת לימון. מווסת חמיצות. בטוח.', 'A salt of citric acid. Regulates acidity. Safe.'],
  332: ['אשלגן ציטרט', S, 'מלח של חומצת לימון. מווסת חמיצות. בטוח.', 'A salt of citric acid. Regulates acidity. Safe.'],
  333: ['סידן ציטרט', S, 'מלח של חומצת לימון. בטוח.', 'A salt of citric acid. Safe.'],
  338: ['חומצה זרחתית', CA, 'חומצה שנותנת חמיצות למשקאות קולה. צריכה גבוהה נקשרה לירידה בצפיפות העצם ולפגיעה בשיניים. כדאי במידה.', 'Gives cola its tartness. High intake has been linked to lower bone density and tooth damage. Best in moderation.'],
  339: ['נתרן פוספט', CA, ...PHOSPHATE],
  340: ['אשלגן פוספט', CA, ...PHOSPHATE],
  341: ['סידן פוספט', CA, ...PHOSPHATE],
  401: ['נתרן אלגינט', S, 'מסמיך מאצות. בטוח.', 'A thickener from seaweed. Safe.'],
  406: ['אגר', S, 'מסמיך מאצות. בטוח.', 'A thickener from seaweed. Safe.'],
  407: ['קרגינן', CA, 'מסמיך מאצות אדומות. מחקרים בבעלי חיים קשרו אותו לדלקת במעי. הרשות האירופית לבטיחות מזון אישרה אותו, אבל ביקשה נתונים נוספים (2018). כדאי במידה.', 'A thickener from red seaweed. Animal studies linked it to gut inflammation. EFSA approved it but asked for more data (2018). Best in moderation.'],
  410: ['גאם חרובים', S, 'מסמיך מזרעי חרוב. בטוח.', 'A thickener from carob seeds. Safe.'],
  412: ['גואר', S, 'מסמיך מזרעי צמח הגואר. סיב תזונתי. בטוח.', 'A thickener from guar seeds. A dietary fiber. Safe.'],
  414: ['גאם ערבי', S, 'מסמיך משרף עץ השיטה. סיב תזונתי. בטוח.', 'A thickener from acacia sap. A dietary fiber. Safe.'],
  415: ['קסנטן', S, 'מסמיך שמיוצר בתסיסה. נחשב בטוח.', 'A thickener made by fermentation. Considered safe.'],
  418: ['ג\'לן', S, 'מסמיך שמיוצר בתסיסה. נחשב בטוח.', 'A thickener made by fermentation. Considered safe.'],
  420: ['סורביטול', CA, ...POLYOL],
  421: ['מניטול', CA, ...POLYOL],
  422: ['גליצרול', S, 'שומר על רכות ומונע התייבשות. נחשב בטוח.', 'Keeps food soft and moist. Considered safe.'],
  433: ['פוליסורבט 80', CA, 'מתחלב סינתטי. במחקרים בעכברים פגע בשכבת הריר של המעי ושינה את חיידקי המעי. מאושר, אבל כדאי במידה.', 'A synthetic emulsifier. In mouse studies it damaged the gut lining and changed gut bacteria. Approved, but best in moderation.'],
  440: ['פקטין', S, 'סיב מפירות שמקריש ריבות. בטוח.', 'A fruit fiber that sets jams. Safe.'],
  450: ['דיפוספט', CA, ...PHOSPHATE],
  451: ['טריפוספט', CA, ...PHOSPHATE],
  452: ['פוליפוספט', CA, ...PHOSPHATE],
  460: ['צלולוז', S, 'סיב צמחי. משמש כמסמיך או נגד התגבשות. בטוח.', 'A plant fiber, used as a thickener or anti-caking agent. Safe.'],
  466: ['CMC (קרבוקסימתיל צלולוז)', CA, 'מסמיך שמיוצר מצלולוז. בניסוי קטן בבני אדם (2022) הוא שינה את חיידקי המעי. מאושר, אבל כדאי במידה.', 'A thickener made from cellulose. In a small human trial (2022) it changed gut bacteria. Approved, but best in moderation.'],
  471: ['מונו ודי-גליצרידים', CA, 'מתחלב נפוץ מאוד. מחקר תצפיתי גדול מצרפת (2023) קשר צריכה גבוהה שלו לסיכון מוגבר למחלות לב. כדאי במידה.', 'A very common emulsifier. A large French observational study (2023) linked high intake to higher heart-disease risk. Best in moderation.'],
  472: ['אסטרים של מונו ודי-גליצרידים', CA, 'מתחלבים תעשייתיים. סימן למזון אולטרה-מעובד. כדאי במידה.', 'Industrial emulsifiers. A sign of ultra-processed food. Best in moderation.'],
  476: ['PGPR', CA, 'מתחלב תעשייתי, בעיקר בשוקולד זול, שמאפשר להשתמש בפחות חמאת קקאו. מאושר, אבל סימן לעיבוד תעשייתי.', 'An industrial emulsifier, mainly in cheaper chocolate, letting makers use less cocoa butter. Approved, but a sign of industrial processing.'],
  481: ['נתרן סטארויל לקטילט', CA, 'מתחלב תעשייתי במאפים. מאושר. סימן למזון אולטרה-מעובד.', 'An industrial emulsifier in baked goods. Approved. A sign of ultra-processed food.'],
  500: ['סודה לשתייה', S, 'נתרן ביקרבונט. חומר התפחה. בטוח.', 'Sodium bicarbonate. A raising agent. Safe.'],
  501: ['אשלגן קרבונט', S, 'מווסת חמיצות וחומר התפחה. בטוח.', 'Regulates acidity and leavens. Safe.'],
  503: ['אמוניום קרבונט', S, 'חומר התפחה לעוגיות. מתנדף באפייה. בטוח.', 'A raising agent for cookies. Evaporates during baking. Safe.'],
  508: ['אשלגן כלורי', S, 'תחליף מלח. בטוח לרוב האנשים. חולי כליה צריכים להתייעץ עם רופא.', 'A salt substitute. Safe for most people; kidney patients should ask their doctor.'],
  509: ['סידן כלורי', S, 'מייצב, או מקור לסידן. בטוח.', 'A firming agent or calcium source. Safe.'],
  551: ['סיליקון דו-חמצני', S, 'מונע התגבשות באבקות. נחשב בטוח.', 'Stops powders from caking. Considered safe.'],
  621: ['מונוסודיום גלוטמט', CA, 'מחזק טעם (אומאמי). הרשות האירופית לבטיחות מזון קבעה שהוא בטוח בכמויות רגילות, וחלק מהאנשים מדווחים על רגישות. הוא נפוץ במזון מלוח ומעובד, ולכן כדאי במידה.', 'A flavor enhancer (umami). EFSA considers it safe in normal amounts; some people report sensitivity. It is common in salty, processed food, so best in moderation.'],
  627: ['דינתרן גואנילט', CA, 'מחזק טעם שמשמש יחד עם גלוטמט. סימן למזון מעובד. כדאי במידה.', 'A flavor enhancer used with glutamate. A sign of processed food. Best in moderation.'],
  631: ['דינתרן אינוזינט', CA, 'מחזק טעם שמשמש יחד עם גלוטמט. סימן למזון מעובד. כדאי במידה.', 'A flavor enhancer used with glutamate. A sign of processed food. Best in moderation.'],
  635: ['ריבונוקלאוטידים', CA, 'מחזקי טעם שמשמשים יחד עם גלוטמט. סימן למזון מעובד. כדאי במידה.', 'Flavor enhancers used with glutamate. A sign of processed food. Best in moderation.'],
  900: ['דימתיל פוליסילוקסן', S, 'מונע הקצפה בטיגון. נחשב בטוח.', 'Prevents foaming in frying. Considered safe.'],
  901: ['שעוות דבורים', S, 'חומר הברקה. בטוח.', 'A glazing agent. Safe.'],
  903: ['שעוות קרנאובה', S, 'חומר הברקה מעלי דקל. בטוח.', 'A glazing agent from palm leaves. Safe.'],
  904: ['שלק', S, 'חומר הברקה שמופק מחרקים. בטוח, אבל לא מתאים לטבעונים.', 'A glazing agent made from insects. Safe, but not vegan.'],
  950: ['אססולפם K', CA, 'ממתיק מלאכותי. מאושר לשימוש. ארגון הבריאות העולמי (2023) ממליץ לא להסתמך על ממתיקים כדי לרדת במשקל. כדאי במידה.', 'An artificial sweetener. Approved. The WHO (2023) advises against relying on sweeteners for weight loss. Best in moderation.'],
  951: ['אספרטיים', CA, 'ממתיק מלאכותי. ב-2023 הסוכנות הבינלאומית לחקר הסרטן (IARC) סיווגה אותו "אולי מסרטן" (קבוצה 2B), והוועדה המשותפת של ארגון הבריאות העולמי השאירה את הכמות היומית המותרת. מכיל פנילאלנין, ולכן אסור לחולי PKU. כדאי במידה.', 'An artificial sweetener. In 2023 IARC classified it as "possibly carcinogenic" (Group 2B), while the joint WHO committee kept the acceptable daily intake. Contains phenylalanine, so not for people with PKU. Best in moderation.'],
  952: ['ציקלמט', CA, 'ממתיק מלאכותי. אסור לשימוש בארצות הברית ומותר באירופה ובישראל. כדאי במידה.', 'An artificial sweetener. Banned in the US, allowed in Europe and Israel. Best in moderation.'],
  954: ['סכרין', CA, 'ממתיק מלאכותי ותיק. מאושר לשימוש. ארגון הבריאות העולמי ממליץ לא להסתמך על ממתיקים כדי לרדת במשקל. כדאי במידה.', 'An old artificial sweetener. Approved. The WHO advises against relying on sweeteners for weight loss. Best in moderation.'],
  955: ['סוכרלוז', CA, 'ממתיק מלאכותי מסוכר. מאושר. מחקר מעבדה מ-2023 מצא שתוצר פירוק שלו עלול לפגוע בחומר התורשתי בתאים. כדאי במידה.', 'An artificial sweetener made from sugar. Approved. A 2023 lab study found a breakdown product may damage DNA in cells. Best in moderation.'],
  960: ['סטיביה', S, 'ממתיק מעלי צמח הסטיביה. נחשב בטוח. ארגון הבריאות העולמי ממליץ לא להסתמך על ממתיקים כדי לרדת במשקל.', 'A sweetener from stevia leaves. Considered safe. The WHO advises against relying on sweeteners for weight loss.'],
  965: ['מלטיטול', CA, ...POLYOL],
  967: ['קסיליטול', CA, 'סוכר כוהלי. טוב לשיניים, אבל בכמות גדולה עלול לגרום לשלשול. רעיל מאוד לכלבים. כדאי במידה.', 'A sugar alcohol. Good for teeth, but large amounts can cause diarrhea. Very toxic to dogs. Best in moderation.'],
  968: ['אריתריטול', CA, 'סוכר כוהלי בלי קלוריות. מחקר מ-2023 קשר רמות גבוהות שלו בדם לסיכון מוגבר לקרישי דם. כדאי במידה.', 'A zero-calorie sugar alcohol. A 2023 study linked high blood levels to higher clotting risk. Best in moderation.'],
  1404: ['עמילן מחומצן', S, ...MOD_STARCH], 1412: ['עמילן מעובד', S, ...MOD_STARCH], 1414: ['עמילן מעובד', S, ...MOD_STARCH],
  1420: ['עמילן מעובד', S, ...MOD_STARCH], 1422: ['עמילן מעובד', S, ...MOD_STARCH], 1442: ['עמילן מעובד', S, ...MOD_STARCH], 1450: ['עמילן מעובד', S, ...MOD_STARCH],
  1520: ['פרופילן גליקול', S, 'ממס לתמציות טעם ושומר לחות. מאושר בכמויות קטנות.', 'A solvent for flavorings and a humectant. Approved in small amounts.'],
};

// מספר E: קודם לפי המספר המלא (150c), אחר כך לפי שלוש הספרות (150)
export function eInfo(code) {
  const n = parseInt(code, 10);
  return E_INFO[n] || null;
}

// הסבר לרכיב בסיסי שזוהה לפי מילת מפתח (שמן, סוכר, מלח...)
const BASICS = [
  [/שמן דקל|שומן דקל|דקל/, CA, 'שמן דקל. כמחצית ממנו שומן רווי, וארגוני בריאות ממליצים להגביל שומן רווי. נפוץ במזון מעובד. כדאי במידה.', 'Palm oil. About half of it is saturated fat, which health bodies advise limiting. Common in processed food. Best in moderation.'],
  [/שמן קוקוס|שומן קוקוס/, CA, 'שמן קוקוס. כ-90% ממנו שומן רווי, יותר מבחמאה. כדאי במידה.', 'Coconut oil. About 90% saturated fat, more than butter. Best in moderation.'],
  [/שמן זית/, S, 'שמן זית. עשיר בשומן חד בלתי רווי, ונחשב לאחד השמנים הבריאים.', 'Olive oil. Rich in monounsaturated fat and considered one of the healthiest oils.'],
  [/שמן/, S, 'שמן צמחי. מקור לשומן ולקלוריות, ובכמות מתונה הוא חלק מתפריט מאוזן. שמן זית וקנולה עדיפים.', 'Vegetable oil. A source of fat and calories, fine in moderation. Olive and canola oil are better choices.'],
  [/חמאה|שומן חלב/, CA, 'חמאה. עשירה בשומן רווי. כדאי במידה.', 'Butter. Rich in saturated fat. Best in moderation.'],
  [/דבש/, CA, 'דבש. טבעי, אבל לגוף זה סוכר לכל דבר, ונספר כסוכר חופשי. כדאי במידה.', 'Honey. Natural, but for the body it is sugar, and it counts as free sugar. Best in moderation.'],
  [/סוכר/, CA, 'סוכר. ארגון הבריאות העולמי ממליץ שסוכר חופשי יהיה פחות מ-10% מהקלוריות ביום, ועדיף פחות מ-5%. כדאי במידה.', 'Sugar. The WHO recommends free sugars stay under 10% of daily calories, ideally under 5%. Best in moderation.'],
  [/מלח/, CA, 'מלח. ארגון הבריאות העולמי ממליץ על פחות מ-5 גרם מלח ביום, ועודף מלח מעלה את לחץ הדם. כדאי במידה.', 'Salt. The WHO recommends under 5 g of salt a day; too much raises blood pressure. Best in moderation.'],
  [/חומץ/, S, 'חומץ. מוסיף חמיצות ועוזר בשימור. בטוח.', 'Vinegar. Adds tartness and helps preserve. Safe.'],
];
export function basicInfo(name) {
  for (const [re, risk, he, en] of BASICS) if (re.test(name)) return { risk, he, en };
  return null;
}
