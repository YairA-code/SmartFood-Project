// ============================================================
// Tavitly — נתונים: קטגוריות, מוצרים ומילון רכיבים
// ============================================================

import { products } from './products.js?v=148';
import { INGREDIENTS } from './ingredients.js?v=148';
import { tr } from './i18n.js?v=148';

export { products };

// מוצר כללי (פרי, ירק, מצרך יסוד): הסימון נשמר כדגל, כי שם המותג מתורגם באנגלית
products.forEach(p => { p.generic = p.brand === 'מוצר כללי'; });
export const ingredientDB = INGREDIENTS;

export const categories = [
  { id: 'snacks', art: 'popcorn', name: tr('חטיפים', 'Snacks'), icon: '🍿', description: tr('חטיפים מלוחים מתירס, חיטה ותפוחי אדמה', 'Salty snacks made from corn, wheat and potatoes') },
  { id: 'sweets', art: 'chocolate_bar', name: tr('ממתקים ושוקולד', 'Sweets & chocolate'), icon: '🍫', description: tr('שוקולדים, ופלים, סוכריות ועוגות', 'Chocolate, wafers, candy and cakes') },
  { id: 'dairy', art: 'glass_of_milk', name: tr('מוצרי חלב', 'Dairy'), icon: '🥛', description: tr('חלב, יוגורטים, גבינות, חמאה ומעדנים', 'Milk, yogurt, cheese, butter and desserts') },
  { id: 'drinks', art: 'cup_with_straw', name: tr('משקאות', 'Drinks'), icon: '🥤', description: tr('משקאות קלים, מיצים, מים ומשקאות חלב', 'Soft drinks, juices, water and milk drinks') },
  { id: 'bread', art: 'bread', name: tr('לחם ומאפים', 'Bread & bakery'), icon: '🍞', description: tr('פיתות, לחמים, חלות וטורטיות', 'Pita, bread, challah and tortillas') },
  { id: 'canned', art: 'spaghetti', name: tr('מזווה', 'Pantry'), icon: '🥫', description: tr('שימורים, פסטה, אורז, קטניות ושמנים', 'Canned goods, pasta, rice, legumes and oils') },
  { id: 'cereals', art: 'bowl_with_spoon', name: tr('דגני בוקר', 'Breakfast cereals'), icon: '🥣', description: tr('קורנפלקס, כריות ושיבולת שועל', 'Cornflakes, filled pillows and oats') },
  { id: 'spreads', art: 'honey_pot', name: tr('ממרחים ורטבים', 'Spreads & sauces'), icon: '🫙', description: tr('חומוס, טחינה, ממרחים מתוקים, קטשופ ומיונז', 'Hummus, tahini, sweet spreads, ketchup and mayonnaise') },
  { id: 'meat', art: 'poultry_leg', name: tr('בשר, עוף וביצים', 'Meat, chicken & eggs'), icon: '🍗', description: tr('עוף טרי, ביצים, נקניקים ונקניקיות', 'Fresh chicken, eggs, cold cuts and sausages') },
  { id: 'frozen', art: 'snowflake', name: tr('קפואים', 'Frozen'), icon: '🧊', description: tr('ירקות, שניצלים, צ\'יפס, מאפים ופיצה', 'Vegetables, schnitzels, fries, pastries and pizza') },
  { id: 'instant', art: 'steaming_bowl', name: tr('מזון מהיר', 'Quick meals'), icon: '🍜', description: tr('מנות מוכנות, אבקות מרק ופירה', 'Ready meals, soup powders and mashed potatoes') },
  { id: 'fruits', art: 'carrot', name: tr('פירות וירקות', 'Fruits & vegetables'), icon: '🥕', description: tr('פירות וירקות טריים, הבסיס של מזון לא מעובד', 'Fresh fruits and vegetables, the basis of unprocessed food') },
];

export function getStats() {
  const unique = new Set();
  products.forEach(p => p.ingredients.forEach(i => unique.add(i.replace(/\s*\(\d+(\.\d+)?%\)/g, '').trim())));
  return {
    totalProducts: products.length,
    totalIngredients: unique.size,
    totalCategories: categories.filter(c => products.some(p => p.category === c.id)).length,
  };
}

// איור תלת-ממדי לקטגוריה (img/art, Fluent Emoji של Microsoft ברישיון MIT, כמו באיור של עמוד הבית).
// אחיד בכל מכשיר, בניגוד לאימוג'י. size בפיקסלים; בלי איור (קטגוריה לא מוכרת) חוזר האימוג'י
export function catArt(c, size = 20) {
  if (!c) return '';
  if (!c.art) return c.icon || '';
  return `<img class="cat-art" src="img/art/${c.art}.webp" alt="" width="${size}" height="${size}" loading="lazy" decoding="async">`;
}

