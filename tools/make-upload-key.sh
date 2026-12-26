#!/bin/bash
# יוצר פעם אחת את מפתח ההעלאה לחנות Google Play, ושומר אותו כסוד ב-GitHub.
# הסיסמה מוקלדת כאן, לא מוצגת על המסך ולא נכתבת לשום קובץ. עותק של המפתח נשמר מחוץ לריפו.
# הרצה: bash tools/make-upload-key.sh        בדיקה בלי לשלוח ל-GitHub: DRY=1 bash tools/make-upload-key.sh
set -euo pipefail
umask 077
REPO=YairA-code/SmartFood-Project
DIR="${KEY_DIR:-$HOME/Tavitly-app-key}"
KEY="$DIR/upload.p12"
SSL=/usr/bin/openssl

if [ -e "$KEY" ]; then echo "כבר יש מפתח: $KEY. לא נגעתי בו."; exit 1; fi
[ -n "${DRY:-}" ] || gh auth status >/dev/null 2>&1 || { echo "צריך קודם להתחבר ל-GitHub: gh auth login"; exit 1; }

printf 'בחרו סיסמה למפתח (לפחות 12 תווים באנגלית, לא יוצג כלום בזמן ההקלדה): '; read -rs P1; echo
printf 'שוב אותה סיסמה: '; read -rs P2; echo
[ "$P1" = "$P2" ] || { echo "הסיסמאות לא זהות. לא נוצר כלום."; exit 1; }
[ ${#P1} -ge 12 ] || { echo "הסיסמה קצרה מ-12 תווים. לא נוצר כלום."; exit 1; }
if printf %s "$P1" | LC_ALL=C grep -q '[^ -~]'; then echo "רק אותיות באנגלית, ספרות וסימנים. לא נוצר כלום."; exit 1; fi

TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
"$SSL" req -x509 -newkey rsa:4096 -sha256 -nodes -days 10950 -subj "/CN=Tavitly upload" \
  -keyout "$TMP/k.pem" -out "$TMP/c.pem" 2>/dev/null
printf %s "$P1" | "$SSL" pkcs12 -export -name upload -inkey "$TMP/k.pem" -in "$TMP/c.pem" -out "$TMP/upload.p12" -passout stdin
mkdir -p "$DIR"; mv "$TMP/upload.p12" "$KEY"

if [ -z "${DRY:-}" ]; then
  base64 < "$KEY" | gh secret set ANDROID_UPLOAD_KEYSTORE --repo "$REPO"
  printf %s "$P1" | gh secret set ANDROID_UPLOAD_PASSWORD --repo "$REPO"
fi
echo "המפתח מוכן ונשמר ב-$KEY"
echo "שמרו את הסיסמה במנהל הסיסמאות שלכם. היא לא נשמרה במחשב."
