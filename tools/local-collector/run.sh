#!/bin/bash
# ============================================================
# Tavitly: איסוף יומי מהמחשב של בעל האתר
# launchd מריץ את הקובץ כל בוקר ב-06:01 (שעון ישראל).
#  - שופרסל אונליין: דף כל 10 שניות, רק בשעות ש-robots.txt שלהם מתיר (04:00-08:40 UTC).
#  - ויקטורי אונליין: דף כל 6 שניות, לפי מפת המוצרים שלהם (robots.txt מתיר).
# בסוף: מחיל את השינויים על main העדכני ופותח pull request. לא דוחף ל-main.
# המחשב לא נרדם בזמן הריצה (caffeinate), ויומן נשמר ב-~/Tavitly-collector/logs.
# ============================================================
set -uo pipefail
export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"
DIR="$HOME/Tavitly-collector"
REPO="$DIR/repo"
STATE="$DIR/state"
TODAY=$(date +%F)
mkdir -p "$DIR/logs" "$STATE"
# Python שיודע לאמת אישורי HTTPS (ה-Python של המערכת ב-/usr/local לא תמיד יודע)
PY=""
for c in /opt/anaconda3/bin/python3 /opt/homebrew/bin/python3 /usr/bin/python3 python3; do
  if command -v "$c" >/dev/null && "$c" -I -c 'import urllib.request; urllib.request.urlopen("https://github.com", timeout=20)' 2>/dev/null; then PY="$c"; break; fi
done
exec >>"$DIR/logs/$TODAY.log" 2>&1
echo "=== start $(date)"
# הודעה על המסך של המחשב (מרכז ההודעות של macOS)
notify() { /usr/bin/osascript -e "display notification \"$1\" with title \"Tavitly\"" >/dev/null 2>&1 || true; }
trap 'rc=$?; [ $rc -ne 0 ] && notify "האיסוף היומי נכשל (קוד $rc). פרטים ביומן ב-Tavitly-collector/logs"' EXIT
[ -n "$PY" ] || { echo "no python with working HTTPS"; exit 1; }
echo "python: $PY"

# אותו בוקר כבר רץ? לא מריצים פעמיים
if [ -f "$STATE/done-$TODAY" ]; then echo "already ran today"; exit 0; fi

caffeinate -i -s -w $$ &

[ -d "$REPO/.git" ] || git clone -q https://github.com/YairA-code/SmartFood-Project.git "$REPO" || exit 1
cd "$REPO" || exit 1
git fetch -q origin || { echo "fetch failed"; exit 1; }
git checkout -q -B collect origin/main
# הסקריפטים מ-main; עד שהגרסה עם ויקטורי ממוזגת, משתמשים בעותק שהותקן כאן
SCRIPTS="$STATE/scripts"
if [ -f .github/scripts/collect_victory.py ]; then rm -rf "$SCRIPTS"; cp -R .github/scripts "$SCRIPTS"; fi
[ -f "$SCRIPTS/collect_victory.py" ] || { echo "no collector scripts"; exit 1; }
# כל עוד הגרסה ב-main עוד אוספת משופרסל מהענן, לא אוספים משופרסל גם מכאן (שלא יהיו שני סורקים)
SHUF=yes; grep -q TAVITLY_CLOUD_COLLECT .github/scripts/collect_shufersal.py || SHUF=no
echo "shufersal from here: $SHUF"

# ויקטורי קורא את המאגר מעותק, כדי לא להתנגש בשופרסל שכותבת למאגר בתיקייה
rm -rf "$STATE/catalog-copy"; cp -R data/catalog "$STATE/catalog-copy"
rm -f "$STATE/victory-delta.json"
"$PY" -I "$SCRIPTS/collect_victory.py" "$STATE/catalog-copy" "$STATE/victory-state.json" "$STATE/victory-delta.json" "${VICTORY_MINUTES:-270}" 6 &
VICTORY=$!
rm -f "$STATE/shufersal-delta.json"
[ "$SHUF" = yes ] && CATALOG_DELTA="$STATE/shufersal-delta.json" "$PY" -I "$SCRIPTS/collect_shufersal.py" data/catalog
wait "$VICTORY"

# מחילים את שני השינויים על main העדכני
git fetch -q origin && git reset -q --hard origin/main && git checkout -q -B "catalog-$TODAY"
for d in "$STATE/shufersal-delta.json" "$STATE/victory-delta.json"; do
  [ -s "$d" ] && "$PY" -I "$SCRIPTS/merge_catalog.py" data/catalog "$d"
done
if git diff --quiet -- data/catalog; then echo "no changes"; notify "האיסוף היומי הסתיים: לא נמצאו מוצרים חדשים היום"; touch "$STATE/done-$TODAY"; exit 0; fi

git add data/catalog
SUMMARY=$("$PY" -I - data/catalog/meta.json <<'PYEOF'
import json, sys
m = json.load(open(sys.argv[1]))
print(f"{m['products']:,} מוצרים, {m['with_ingredients']:,} עם רכיבים, {m.get('with_nutrition', 0):,} עם טבלה")
PYEOF
)
git commit -q -m "מאגר מורחב: איסוף יומי משופרסל וויקטורי ($TODAY)

$SUMMARY

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
git push -q -u origin "catalog-$TODAY" || { echo "push failed"; exit 1; }
gh pr create --repo YairA-code/SmartFood-Project --head "catalog-$TODAY" --base main \
  --title "מאגר מורחב: איסוף יומי ($TODAY)" \
  --body "$(printf 'איסוף אוטומטי מהמחשב של בעל האתר: שופרסל אונליין וויקטורי אונליין, בקצב ובשעות ש-robots.txt שלהם מתיר.\n\nאחרי המיזוג: %s.\n\nהיומן המלא: ~/Tavitly-collector/logs/%s.log\n\n🤖 Generated with [Claude Code](https://claude.com/claude-code)' "$SUMMARY" "$TODAY")"
touch "$STATE/done-$TODAY"
notify "האיסוף היומי הסתיים: $SUMMARY. PR חדש מחכה למיזוג"
echo "=== done $(date)"
