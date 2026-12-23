"""כמה רשתות מוכרות כל ברקוד היום, לפי קובצי המחירים (prices-today.json של האוסף המקומי).
משמש לסידור התור: קודם מוצרים שנמכרים בהרבה רשתות, כי אותם אנשים סורקים הכי הרבה.
בלי הקובץ (למשל ב-GitHub Actions) כולם שווים, והתור נשאר בסדר הקודם."""
import json, os

def load_popularity(path=None):
    path = path or os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'prices-today.json')
    try: return {c: len(v) for c, v in json.load(open(path, encoding='utf-8'))['p'].items()}
    except Exception: return {}
