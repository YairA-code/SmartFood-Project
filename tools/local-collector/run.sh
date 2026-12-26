#!/bin/bash
# ============================================================
# Tavitly: איסוף מהמחשב של בעל האתר
# launchd מריץ את הקובץ כל שעה (בדקה 1). שעה שהוחמצה בזמן שהמחשב ישן רצה כשהוא מתעורר.
#  - שופרסל אונליין: דף כל 10 שניות, רק בשעות ש-robots.txt שלהם מתיר (04:00-08:40 UTC), פעם ביום.
#  - קובצי המחירים שהרשתות מפרסמות לפי חוק (קרפור, חצי חינם ו-6 רשתות ב-binaprojects): ברקודים חדשים
#    של מוצרי מזון, פעם ביום.
#  - ויקטורי אונליין: דף כל 6 שניות, לפי מפת המוצרים שלהם (robots.txt מתיר), כל שעה שהמחשב
#    ער ומחובר לחשמל. על סוללה לא אוספים מויקטורי, כדי לא לרוקן את המחשב.
# מה שנאסף נשמר בקבצי "ממתין" ב-state, ובסוף כל ריצה מוחל על main העדכני:
# pull request אחד ליום (catalog-YYYY-MM-DD), שמתעדכן במהלך היום. לא דוחף ל-main.
# יומן נשמר ב-~/Tavitly-collector/logs.
# ============================================================
set -uo pipefail
# bash קורא את הקובץ תוך כדי ריצה. כדי שעדכון של run.sh באמצע ריצה לא ישבור אותה, רצים מעותק
if [ -z "${TAVITLY_RUN_COPY:-}" ]; then
  mkdir -p "$HOME/Tavitly-collector/state"
  COPY="$HOME/Tavitly-collector/state/run-$$.sh"; cp "$0" "$COPY"
  TAVITLY_RUN_COPY=1 bash "$COPY" "$@"; rc=$?; rm -f "$COPY"; exit $rc
fi
export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"
DIR="$HOME/Tavitly-collector"
REPO="$DIR/repo"
STATE="$DIR/state"
TODAY=$(date +%F)
mkdir -p "$DIR/logs" "$STATE"
exec >>"$DIR/logs/$TODAY.log" 2>&1

# הודעה על המסך (מרכז ההודעות של macOS)
notify() { /usr/bin/osascript -e "display notification \"$1\" with title \"Tavitly\"" >/dev/null 2>&1 || true; }
# כישלון: הודעה אחת ביום לכל היותר
trap 'rc=$?; if [ $rc -ne 0 ] && [ ! -f "$STATE/failed-$TODAY" ]; then touch "$STATE/failed-$TODAY"; notify "האיסוף נכשל (קוד $rc). פרטים ביומן ב-Tavitly-collector/logs"; fi; [ -n "${LOCKED:-}" ] && rm -rf "$STATE/lock"' EXIT

# ריצה אחת בכל פעם. נעילה שנשארה מריצה שמתה משתחררת
if ! mkdir "$STATE/lock" 2>/dev/null; then
  pid=$(cat "$STATE/lock/pid" 2>/dev/null)
  if [ -n "$pid" ] && kill -0 "$pid" 2>/dev/null; then exit 0; fi
  rm -rf "$STATE/lock"; mkdir "$STATE/lock" || exit 0
fi
LOCKED=1; echo $$ >"$STATE/lock/pid"
# חיבור תקוע ל-GitHub לא יחסום את הבוט: git מוותר אם אין התקדמות דקה שלמה
export GIT_HTTP_LOW_SPEED_LIMIT=1000 GIT_HTTP_LOW_SPEED_TIME=60
RUN_START=$(date +%s)
echo "=== start $(date)"

# Python שיודע לאמת אישורי HTTPS (ה-Python של המערכת ב-/usr/local לא תמיד יודע)
PY=""
for c in /opt/anaconda3/bin/python3 /opt/homebrew/bin/python3 /usr/bin/python3 python3; do
  if command -v "$c" >/dev/null && "$c" -I -c 'import urllib.request; urllib.request.urlopen("https://github.com", timeout=20)' 2>/dev/null; then PY="$c"; break; fi
done
[ -n "$PY" ] || { echo "no python with working HTTPS (offline?)"; exit 0; }

caffeinate -i -s -w $$ &

[ -d "$REPO/.git" ] || git clone -q https://github.com/YairA-code/SmartFood-Project.git "$REPO" || exit 1
cd "$REPO" || exit 1
git fetch -q origin || { echo "fetch failed"; exit 1; }
git checkout -q -f -B collect origin/main
SCRIPTS="$STATE/scripts"
rm -rf "$SCRIPTS"; cp -R .github/scripts "$SCRIPTS"

# ——— מה מריצים בשעה הזו ———
NOWMIN=$(( 10#$(date -u +%H) * 60 + 10#$(date -u +%M) ))
SHUF=no
if [ "$NOWMIN" -ge 240 ] && [ "$NOWMIN" -lt 515 ] && [ ! -f "$STATE/shufersal-done-$TODAY" ]; then SHUF=yes; fi
VIC=no; VMIN=${VICTORY_MINUTES:-50}
# ויקטורי (דפדפן, כבד יותר): בחשמל תמיד, ובסוללה רק כשהסוללה ב-50% ומעלה
BATT=$(pmset -g batt | grep -o '[0-9]*%' | head -1 | tr -d %)
if pmset -g batt | head -1 | grep -q "AC Power" || [ "${BATT:-0}" -ge 50 ]; then VIC=yes; fi
# בזמן ששופרסל רץ (עד סוף החלון), ויקטורי רץ לצידו באותו זמן
[ "$SHUF" = yes ] && VMIN=$(( 520 - NOWMIN ))
echo "python: $PY  shufersal: $SHUF  victory: $VIC (${VMIN} min)"

# תוצאות של ריצה קודמת שנכשלה לפני השמירה (למשל בלי אינטרנט) לא נמחקות: עוברות לקובץ "שארית"
"$PY" -I - "$STATE" <<'PYEOF'
import json, os, sys
st = sys.argv[1]
for src in ('shufersal', 'victory', 'prices', 'tivtaam', 'ramilevy', 'hazihinam', 'selfpoint'):
    d, l = os.path.join(st, f'{src}-delta.json'), os.path.join(st, f'{src}-leftover.json')
    try: delta = json.load(open(d, encoding='utf-8'))
    except Exception: continue
    try: left = json.load(open(l, encoding='utf-8'))
    except Exception: left = {}
    left.update(delta)
    json.dump(left, open(l, 'w', encoding='utf-8'), ensure_ascii=False)
    os.remove(d)
    print(src, 'kept from an unfinished run:', len(delta), flush=True)
PYEOF
# רשימות רכיבים שמשתמשים שיתפו מצילום התווית (טופס גוגל), בכל ריצה. רץ לפני האוספים, כי הוא גם מעדכן את
# wanted.json (ברקודים שנסרקו באתר ולא נמצאו), וכך טיב טעם, חצי חינם ושופרסל מחפשים אותם כבר בריצה הזו
if [ -f "$SCRIPTS/collect_contrib.py" ]; then
  TAVITLY_WANTED="$STATE/wanted.json" "$PY" -I "$SCRIPTS/collect_contrib.py" data/catalog "$STATE/contrib-collected.json" || echo "contrib failed"
fi
# קובצי המחירים שהרשתות מפרסמות לפי חוק: ברקודים חדשים, פעם ביום.
# רק מ-06:00: הרשתות מעלות את הקבצים של היום בין 03:00 ל-05:30, ובחצות הרשימה של קרפור עוד ריקה.
PRICES=no
if [ "$(( 10#$(date +%H) ))" -ge 6 ] && [ ! -f "$STATE/prices-done-$TODAY" ] && [ -f "$SCRIPTS/collect_prices.py" ]; then
  PRICES=yes; rm -rf "$STATE/catalog-prices"; cp -R data/catalog "$STATE/catalog-prices"
  ( PRICES_OUT="$STATE/prices-today.json" "$PY" -I "$SCRIPTS/collect_prices.py" "$STATE/catalog-prices" "$STATE/prices-delta.json" 25 && touch "$STATE/prices-done-$TODAY" ) &
  PRICESJOB=$!
fi
# קטלוג שלם של רשת בעמודים של 100 מוצרים (collect_catalog_walk.py), פעם בשבוע לכל רשת, ורק אחריו, בזמן שנשאר,
# השאילתות לפי ברקוד. לעולם לא שניהם במקביל לאותו אתר
walk_then_ask() {  # $1 = TT_SITE (ריק: טיב טעם)  $2 = שם המקור
  local t0=$(date +%s) max=${TIVTAAM_MINUTES:-53} left
  if [ -f "$SCRIPTS/collect_catalog_walk.py" ]; then
    TT_SITE="$1" "$PY" -I "$SCRIPTS/collect_catalog_walk.py" data/catalog "$STATE/walk-$2-state.json" "$STATE/sp-walk-$2-delta.json" "$max" "$STATE/walk-$2-photos.json" || echo "walk failed $2"
  fi
  left=$(( max - ($(date +%s) - t0) / 60 ))
  [ "$left" -ge 2 ] || return 0
  if [ -z "$1" ]; then
    "$PY" -I "$SCRIPTS/collect_tivtaam.py" data/catalog "$STATE/tivtaam-state.json" "$STATE/tivtaam-delta.json" "$left" "$STATE/wanted.json"
  else
    TT_SITE="$1" TT_CHECKED="$STATE/tivtaam-state.json" "$PY" -I "$SCRIPTS/collect_tivtaam.py" data/catalog "$STATE/sp-$2-state.json" "$STATE/sp-$2-delta.json" "$left"
  fi
}
# טיב טעם (נתוני היצרן מ-GS1): כל ריצה, ברקודים שנסרקו באתר ולא נמצאו קודם
TTJOB=
if [ -f "$SCRIPTS/collect_tivtaam.py" ]; then
  walk_then_ask "" tivtaam &
  TTJOB=$!
  sleep 20  # שהסקריפט יקרא את המאגר לפני ששופרסל מתחילה לכתוב אליו
fi
# עוד שלוש רשתות על הפלטפורמה של טיב טעם (פרש מרקט, סופר דוש, סופר יודה): רכיבים וטבלאות למוצרים שטיב טעם
# כבר בדק ולא מצא. כל אתר בנפרד, בקשה כל 5 שניות, במקביל לשאר
SPJOBS=
if grep -q "TT_SITE" "$SCRIPTS/collect_tivtaam.py" 2>/dev/null; then
  for site in www.freshmarket.co.il:1522:freshmarket www.superdosh.co.il:1582:superdosh www.yuda.co.il:1492:yuda; do
    src=${site##*:}
    walk_then_ask "$site" "$src" &
    SPJOBS="$SPJOBS $!"
  done
fi
# חצי חינם (נתוני היצרן מ-GS1): כל ריצה. תמונות למוצרים שמוצגים בלי תמונה, רכיבים למוצרים שאין להם,
# וטבלאות חסרות. רק ברקודים שבקובץ המחירים של חצי חינם, בקשה כל 3 שניות
HHJOB=
if [ -f "$SCRIPTS/collect_hazihinam.py" ] && [ -s "$STATE/prices-today.json" ] && ! pgrep -f "collect_hazihinam.py" >/dev/null; then
  "$PY" -I "$SCRIPTS/collect_hazihinam.py" . "$STATE/hazihinam-state.json" "$STATE/hazihinam-delta.json" "${HAZIHINAM_MINUTES:-50}" "$STATE/prices-today.json" "$STATE/wanted.json" &
  HHJOB=$!
fi
# רמי לוי (נתוני היצרן מ-GS1): פעם ביום, כל הקטלוג של הסניף המקוון בכ-80 בקשות, ועד 400 תמונות
RLJOB=
if [ -f "$SCRIPTS/collect_ramilevy.py" ] && [ ! -f "$STATE/ramilevy-done-$TODAY" ]; then
  rm -rf "$STATE/catalog-rl"; cp -R data/catalog "$STATE/catalog-rl"
  ( "$PY" -I "$SCRIPTS/collect_ramilevy.py" "$STATE/catalog-rl" "$STATE/ramilevy-delta.json" 25 . && touch "$STATE/ramilevy-done-$TODAY" ) &
  RLJOB=$!
fi
if [ "$VIC" = yes ]; then
  rm -rf "$STATE/catalog-copy"; cp -R data/catalog "$STATE/catalog-copy"
  "$PY" -I "$SCRIPTS/collect_victory.py" "$STATE/catalog-copy" "$STATE/victory-state.json" "$STATE/victory-delta.json" "$VMIN" 6 &
  VICTORY=$!
fi
if [ "$SHUF" = yes ]; then
  CATALOG_DELTA="$STATE/shufersal-delta.json" "$PY" -I "$SCRIPTS/collect_shufersal.py" data/catalog && touch "$STATE/shufersal-done-$TODAY"
fi
[ "$VIC" = yes ] && wait "$VICTORY"
[ "$PRICES" = yes ] && wait "$PRICESJOB"
[ -n "$TTJOB" ] && wait "$TTJOB"
for j in $SPJOBS; do wait "$j"; done
# שלוש הרשתות לקובץ אחד (selfpoint), שעובר את אותו מיזוג כמו שאר המקורות
"$PY" -I - "$STATE" <<'PYEOF'
import glob, json, os, sys
st = sys.argv[1]; out = {}
for f in sorted(glob.glob(os.path.join(st, 'sp-*-delta.json'))):
    try: d = json.load(open(f, encoding='utf-8'))
    except Exception: d = {}
    for c, e in d.items():  # הרכיבים יחד עם המקור שלהם; טבלה ושאר השדות מכל רשת שיש לה
        cur = out.setdefault(c, {})
        if e.get('i') and not cur.get('i'): cur.update({k: e[k] for k in ('i', 's', 'u', 'd') if k in e})
        for k, x in e.items():
            if k not in ('i', 's', 'u', 'd'): cur.setdefault(k, x)
    os.remove(f)
if out: json.dump(out, open(os.path.join(st, 'selfpoint-delta.json'), 'w', encoding='utf-8'), ensure_ascii=False)
print('selfpoint changed', len(out), flush=True)
PYEOF
[ -n "$HHJOB" ] && wait "$HHJOB"
# שמות מלאים ותמונות יצרן מטיב טעם (collect_tivtaam_extras.py): אחרי שהאיסוף הרגיל מטיב טעם הסתיים, כדי
# שלא יהיו שתי בקשות במקביל לאותו אתר, ורק בזמן שנשאר מהשעה. מה שנאסף נשמר במטמון ב-state ומוחל בהמשך
if [ -f "$SCRIPTS/collect_tivtaam_extras.py" ] && ! pgrep -f "collect_tivtaam_extras.py" >/dev/null; then
  TTX=$(( 3000 - ($(date +%s) - RUN_START) ))
  [ "$TTX" -gt 120 ] && { "$PY" -I "$SCRIPTS/collect_tivtaam_extras.py" . "$TTX" collect || echo "tivtaam extras failed"; }
fi
[ -n "$RLJOB" ] && wait "$RLJOB"

# ——— תוויות ממשתמשים: לא נכנסות למאגר ישירות. PR נפרד לבדיקה (data/contrib/review-YYYY-MM-DD.json),
# ורק אחרי שהבעלים ממזג אותו, הריצה הבאה מכניסה את הרכיבים למאגר דרך ה-PR היומי ———
if [ -s "$STATE/contrib-collected.json" ]; then
  "$PY" -I - "$STATE" <<'PYEOF' || echo "contrib filter failed"
import json, os, sys
st = sys.argv[1]
def load(p):
    try: return json.load(open(p, encoding='utf-8'))
    except Exception: return {}
got = load(os.path.join(st, 'contrib-collected.json'))
proposed = load(os.path.join(st, 'contrib-proposed.json'))
new = {c: e for c, e in got.items() if proposed.get(c) != e.get('i')}
json.dump(new, open(os.path.join(st, 'contrib-new.json'), 'w', encoding='utf-8'), ensure_ascii=False)
print('contrib new for review', len(new), flush=True)
PYEOF
  rm -f "$STATE/contrib-collected.json"
fi
if [ -s "$STATE/contrib-new.json" ] && [ "$(cat "$STATE/contrib-new.json")" != "{}" ]; then
  CB="contrib-$TODAY"
  git fetch -q origin "+refs/heads/$CB:refs/remotes/origin/$CB" 2>/dev/null || true
  if git rev-parse -q --verify "origin/$CB" >/dev/null; then git checkout -q -f -B "$CB" "origin/$CB"; else git checkout -q -f -B "$CB" origin/main; fi
  mkdir -p data/contrib
  if "$PY" -I - "$STATE" "data/contrib/review-$TODAY.json" data/catalog <<'PYEOF'
import json, os, sys, glob
st, out, cat = sys.argv[1], sys.argv[2], sys.argv[3]
def load(p):
    try: return json.load(open(p, encoding='utf-8'))
    except Exception: return {}
items = load(out); items.update(load(os.path.join(st, 'contrib-new.json')))
json.dump(items, open(out, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
names = {}
for f in glob.glob(os.path.join(cat, 'c-*.json')):
    for e in json.load(open(f, encoding='utf-8')): names[e['c']] = (e.get('n', ''), e.get('b', ''))
esc = lambda t: str(t).replace('|', '/').replace('`', "'").replace('\n', ' ')
rows = []
for c, e in items.items():
    n, b = names.get(c, (e.get('n', ''), e.get('b', '')))
    new = '' if c in names else ' (מוצר חדש)'
    t = e.get('i', '')
    rows.append(f"| {c} | {esc(n)}{new} | {esc(b)} | {esc(t[:400])}{'…' if len(t) > 400 else ''} |")
body = ("רשימות רכיבים שמשתמשים צילמו מהאריזה ושיתפו. הן עברו בדיקה אוטומטית (ברקוד תקין, טקסט בעברית "
        "שנראה כמו רשימת רכיבים, בלי קישורים), אבל **עוד לא באתר**.\n\n"
        "**לפני מיזוג:** כדאי לעבור על הטבלה ולוודא שהרכיבים מתאימים לשם המוצר. רשימה שנראית לא קשורה "
        "או מזויפת: אפשר למחוק את השורה שלה מהקובץ, או לסגור את ה-PR בלי מיזוג. אחרי מיזוג, הרכיבים "
        "נכנסים למאגר בריצה הבאה של הבוט.\n\n"
        f"{len(items)} רשימות:\n\n| ברקוד | מוצר | יצרן | רכיבים |\n|---|---|---|---|\n" + "\n".join(rows))
open(os.path.join(st, 'contrib-body.md'), 'w', encoding='utf-8').write(body[:60000])
PYEOF
  then
  if git add data/contrib && git commit -q -m "תוויות ממשתמשים לבדיקה ($TODAY)" && git push -q origin "HEAD:refs/heads/$CB"; then
    R=YairA-code/SmartFood-Project
    CPR=$(gh pr list --repo $R --head "$CB" --state open --json number -q '.[0].number')
    if [ -z "$CPR" ]; then
      gh pr create --repo $R --head "$CB" --base main --title "תוויות ממשתמשים לבדיקה ($TODAY)" --body-file "$STATE/contrib-body.md" && notify "יש תוויות ממשתמשים שמחכות לבדיקה שלך"
    else
      gh pr edit "$CPR" --repo $R --body-file "$STATE/contrib-body.md" >/dev/null || true
    fi
    "$PY" -I - "$STATE" <<'PYEOF'
import json, os, sys
st = sys.argv[1]
def load(p):
    try: return json.load(open(p, encoding='utf-8'))
    except Exception: return {}
prop = load(os.path.join(st, 'contrib-proposed.json'))
for c, e in load(os.path.join(st, 'contrib-new.json')).items(): prop[c] = e.get('i')
json.dump(prop, open(os.path.join(st, 'contrib-proposed.json'), 'w', encoding='utf-8'), ensure_ascii=False)
PYEOF
    rm -f "$STATE/contrib-new.json"; echo "contrib review PR updated"
  else echo "contrib review publish failed (will retry next run)"; fi
  fi
fi

# ——— קבצי "ממתין": מוסיפים את מה שנאסף עכשיו, ומורידים מה שכבר נמצא ב-main ———
git fetch -q origin && git checkout -q -f -B "catalog-$TODAY" origin/main || exit 1
# כללי הסינון העדכניים: אם מוזג תיקון באמצע הריצה, הפרסום עובד לפיו ולא לפי העותק מתחילת הריצה
if [ -f .github/scripts/merge_catalog.py ]; then rm -rf "$SCRIPTS"; cp -R .github/scripts "$SCRIPTS"; fi
# תמונות שנאספו ועוד לא מוזגו נשמרות במאגר קבוע ב-state, כי ענף היום נבנה מחדש מ-main ומוחק אותן
mkdir -p "$STATE/photos" img/p && rsync -a --ignore-existing "$STATE/photos/" img/p/
"$PY" -I - "$STATE" data/catalog <<'PYEOF' || exit 1
import json, os, sys, glob
state, cat = sys.argv[1], sys.argv[2]
sys.path.insert(0, os.path.join(state, 'scripts'))
try: from quality import clean_ingredients, bad_nutrition, dedupe_nutrition
except Exception: clean_ingredients = bad_nutrition = dedupe_nutrition = None
main = {}
for f in glob.glob(os.path.join(cat, 'c-*.json')):
    for e in json.load(open(f, encoding='utf-8')): main[e['c']] = e
def load(p):
    try: return json.load(open(p, encoding='utf-8'))
    except Exception: return {}
for src in ('shufersal', 'victory', 'prices', 'tivtaam', 'ramilevy', 'hazihinam', 'selfpoint', 'contrib'):
    pend = load(os.path.join(state, f'pending-{src}.json'))
    if src == 'contrib':
        # רק תוויות שהבעלים אישר (מיזג את ה-PR שלהן ל-main)
        for f in sorted(glob.glob(os.path.join(os.path.dirname(cat), 'contrib', 'review-*.json'))): pend.update(load(f))
    else:
        pend.update(load(os.path.join(state, f'{src}-leftover.json')))
        pend.update(load(os.path.join(state, f'{src}-delta.json')))
    out = {}
    for c, e in pend.items():
        m = main.get(c)
        e = dict(e)
        # אותו ניקוי כמו במיזוג, כדי שמוצר שכבר נוקה ב-main לא ייחשב "חדש" בכל ריצה
        if e.get('i') and clean_ingredients: e['i'] = clean_ingredients(e['i'])
        if e.get('v') and dedupe_nutrition: e['v'] = dedupe_nutrition(e['v'])
        if e.get('v') and bad_nutrition and bad_nutrition(e['v']): e.pop('v')
        if src == 'contrib' and m and m.get('i'): continue  # בינתיים הגיעה רשימה ממקור אחר
        if src == 'victory' and m:
            # ויקטורי לא דורס רכיבים או טבלה שהגיעו בינתיים ממקור אחר (חוץ מ-Open Food Facts)
            if e.get('i') and m.get('i') and m.get('s') not in ('off', 'victory'): e.pop('i', None)
            if e.get('v') and m.get('v') and not m['v'].get('off') and m['v'].get('s') != 'victory': e.pop('v', None)
        if m and all(not e.get(k) or m.get(k) == e[k] for k in ('i', 'v', 'k')) and (not e.get('x') or m.get('x') or m.get('i')) \
                and (not e.get('nf') or len(m.get('n', '')) >= len(e['nf'])):
            continue  # כבר ב-main
        out[c] = e
    json.dump(out, open(os.path.join(state, f'pending-{src}.json'), 'w', encoding='utf-8'), ensure_ascii=False)
    print(src, 'pending', len(out), flush=True)
PYEOF
rm -f "$STATE"/{victory,shufersal,prices,tivtaam,ramilevy,hazihinam,selfpoint}-{delta,leftover}.json
for d in "$STATE/pending-prices.json" "$STATE/pending-shufersal.json" "$STATE/pending-victory.json" "$STATE/pending-tivtaam.json" "$STATE/pending-ramilevy.json" "$STATE/pending-hazihinam.json" "$STATE/pending-selfpoint.json" "$STATE/pending-contrib.json"; do
  [ -s "$d" ] && "$PY" -I "$SCRIPTS/merge_catalog.py" data/catalog "$d"
done
# תמונות מוצרים מ-Open Food Facts (CC BY-SA), פעם בשבוע: הייצוא הציבורי (כ-1.5GB) עובר בזרימה
# דרך הסינון לברקודים שלנו ולא נשמר בדיסק. בלי התחברות ובלי עומס על ה-API שלהם
WEEK=$(date +%G-%V)
if [ -f "$SCRIPTS/add_images.py" ] && [ ! -f "$STATE/images-$WEEK" ]; then
  if curl -sfL --max-time 3600 https://static.openfoodfacts.org/data/en.openfoodfacts.org.products.csv.gz | gunzip | "$PY" -I "$SCRIPTS/add_images.py" data/catalog -; then
    touch "$STATE/images-$WEEK"
  else
    echo "images failed"  # הסקריפט כותב רק אחרי שקרא הכול, ומוצר שלא נמצא בקלט נשאר כמו שהוא
  fi
fi
# שמות שנחתכו בקובצי המחירים: שם מלא מטיב טעם, או לפחות בלי שבר המילה שבסוף. גם תיקונים ידניים (name-fixes.json)
[ -f "$SCRIPTS/collect_tivtaam_extras.py" ] && { "$PY" -I "$SCRIPTS/collect_tivtaam_extras.py" . 0 || echo "names failed"; }
# תמונות יצרן (GS1) ממאגר הפלטפורמה של טיב טעם, סופר יודה, סופר דוש ופרש מרקט, למוצרים שמוצגים בלי תמונה:
# רק כשהמוצר והתמונה רשומים על הברקוד שלנו. בקשה כל 5 שניות לכל אתר, עד 15 דקות בריצה, כל ברקוד פעם ב-30 יום.
# רץ לפני collect_images.py, כדי ששלב mark יוריד גם כאן תמונה כפולה ויסמן ph=1
if [ -f "$SCRIPTS/collect_selfpoint_images.py" ] && ! pgrep -f "collect_selfpoint_images.py" >/dev/null; then
  "$PY" -I "$SCRIPTS/collect_selfpoint_images.py" . "${SELFPOINT_SECONDS:-1500}" || echo "selfpoint photos failed"
fi
# תמונות יצרן על רקע לבן מדפי המוצר של ויקטורי (robots.txt מתיר): עד 20 דקות בכל ריצה, ממשיך מאיפה שעצר.
# הברקוד בדף חייב להיות זהה לברקוד שלנו. מסמן ph=1 בקטלוג לכל מוצר שיש לו img/p/<ברקוד>.webp
if [ -f "$SCRIPTS/collect_images.py" ]; then
  if ! pgrep -f "collect_images.py" >/dev/null; then "$PY" -I "$SCRIPTS/collect_images.py" . 1200 || echo "photos failed"; fi
  "$PY" -I "$SCRIPTS/collect_images.py" . mark || true
  # המאגר הקבוע משקף את מה שעבר את הבדיקות (תמונה שנמחקה ככפולה או לא מאומתת יוצאת גם ממנו)
  rsync -a --delete img/p/ "$STATE/photos/"
fi
# ניתוח NOVA וחלופות פשוטות יותר לכל המאגר (data/analysis), מתוך קוד האתר עצמו
if [ -f "$SCRIPTS/build_analysis.mjs" ] && [ -d js ]; then
  /opt/homebrew/bin/node --no-warnings "$SCRIPTS/build_analysis.mjs" . || { echo "analysis failed"; git checkout -q -- data/analysis 2>/dev/null; }
fi
# דף סטטי לכל מוצר (p/) ו-sitemap.xml, למנועי חיפוש
if [ -f "$SCRIPTS/build_pages.mjs" ] && [ -d js ]; then
  /opt/homebrew/bin/node --no-warnings "$SCRIPTS/build_pages.mjs" . || { echo "pages failed"; git checkout -q -- p 'sitemap*.xml' 2>/dev/null; git clean -qfd -- p 2>/dev/null; }
fi
# מחירים לדפי המוצר (data/prices), מקובצי המחירים של היום
if [ -f "$SCRIPTS/build_prices.py" ] && [ -s "$STATE/prices-today.json" ]; then
  "$PY" -I "$SCRIPTS/build_prices.py" "$STATE/prices-today.json" data/catalog data/prices || { echo "prices build failed"; git checkout -q -- data/prices 2>/dev/null; }
fi
if [ -z "$(git status --porcelain -- data/catalog data/analysis data/prices)" ]; then echo "nothing new to publish"; echo "=== done $(date)"; exit 0; fi

git add data/catalog
[ -d data/analysis ] && git add data/analysis
[ -d data/prices ] && git add -A data/prices
[ -d p ] && git add -A p 'sitemap*.xml'
[ -d img/p ] && git add img/p
SUMMARY=$("$PY" -I - data/catalog/meta.json <<'PYEOF'
import json, sys
m = json.load(open(sys.argv[1]))
print(f"{m['with_ingredients']:,} מוצרים עם רכיבים באתר, מהם {m.get('with_both', 0):,} גם עם טבלה ({m['products']:,} ברקודים בתור של הבוט)")
PYEOF
)
git commit -q -m "מאגר מורחב: איסוף יומי משופרסל, ויקטורי ורמי לוי ($TODAY)

$SUMMARY"
# בלי דחיפה בכוח (המאגר חוסם אותה): אם הענף של היום כבר קיים, התוכן החדש נכנס אליו כקומיט
# מיזוג שההורים שלו הם הענף הקיים ו-main העדכני, כך שהדחיפה תמיד "קדימה" וה-PR נקי מהתנגשויות
REMOTE="origin/catalog-$TODAY"
git fetch -q origin "+refs/heads/catalog-$TODAY:refs/remotes/$REMOTE" 2>/dev/null || true
if git rev-parse -q --verify "$REMOTE" >/dev/null; then
  if [ "$(git rev-parse "$REMOTE^{tree}")" = "$(git rev-parse "HEAD^{tree}")" ]; then
    echo "already published: nothing changed since the last run"; echo "=== done $(date)"; exit 0
  fi
  NEW=$(git commit-tree "HEAD^{tree}" -p "$REMOTE" -p origin/main -F <(git log -1 --format=%B HEAD)) || exit 1
  git push -q origin "$NEW:refs/heads/catalog-$TODAY" || { echo "push failed"; exit 1; }
else
  git push -q -u origin "HEAD:refs/heads/catalog-$TODAY" || { echo "push failed"; exit 1; }
fi
BODY="$(printf 'איסוף אוטומטי מהמחשב של בעל האתר: שופרסל אונליין, ויקטורי אונליין ורמי לוי אונליין, בקצב ובשעות ש-robots.txt שלהם מתיר. הענף מתעדכן כל שעה במהלך היום.\n\nאחרי המיזוג: %s.\n\nהיומן המלא: ~/Tavitly-collector/logs/%s.log' "$SUMMARY" "$TODAY")"
R=YairA-code/SmartFood-Project
PR=$(gh pr list --repo $R --head "catalog-$TODAY" --state open --json number -q '.[0].number')
if [ -z "$PR" ]; then
  gh pr create --repo $R --head "catalog-$TODAY" --base main --title "מאגר מורחב: איסוף יומי ($TODAY)" --body "$BODY" || exit 1
  PR=$(gh pr list --repo $R --head "catalog-$TODAY" --state open --json number -q '.[0].number')
  # PR של ימים קודמים שלא מוזג: כל מה שבו נכלל גם ב-PR של היום, אז סוגרים אותו
  for old in $(gh pr list --repo $R --state open --search 'איסוף יומי in:title' --json number,headRefName -q ".[] | select(.headRefName != \"catalog-$TODAY\" and (.headRefName | startswith(\"catalog-\"))) | .number"); do
    gh pr close "$old" --repo $R --comment "הוחלף ב-#$PR, שכולל גם את השינויים מכאן." || true
  done
  notify "איסוף: $SUMMARY. PR חדש מחכה למיזוג"
else
  gh pr edit "$PR" --repo $R --body "$BODY" >/dev/null || true
fi
echo "published: PR $PR — $SUMMARY"
echo "=== done $(date)"
