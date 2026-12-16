// מאחד את קבצי פונקציה לקובץ אחד (bundle.ts) להדבקה בעורך של Supabase.
// imports בין הקבצים שלנו יורדים, imports חיצוניים (https://) נשארים בראש הקובץ.
// שימוש: node supabase/functions/bundle.mjs send-email   |   node supabase/functions/bundle.mjs weekly-digest
import { readFileSync, writeFileSync } from 'node:fs';
const FILES = {
  'send-email': ['send-email/email.ts', 'send-email/providers.ts', 'send-email/quota.ts', 'send-email/index.ts'],
  'weekly-digest': ['send-email/email.ts:Message', 'send-email/providers.ts', 'send-email/quota.ts', 'weekly-digest/digest.ts', 'weekly-digest/index.ts'],
};
const fn = process.argv[2];
if (!FILES[fn]) { console.error('usage: bundle.mjs send-email|weekly-digest'); process.exit(1); }
const external = new Set(), parts = [];
for (const spec of FILES[fn]) {
  const [path, only] = spec.split(':');
  let src = readFileSync(new URL(path, import.meta.url), 'utf8');
  for (const m of src.matchAll(/^import[^\n]*['"]https:\/\/[^\n]*\n/gm)) external.add(m[0].trim());
  if (only === 'Message') src = src.match(/^export type Message[^\n]*\n/m)[0];
  parts.push(src.replace(/^import[^\n]*\n/gm, '').replace(/^export /gm, ''));
}
const out = [`// נבנה אוטומטית מ-${FILES[fn].map(f => f.split(':')[0]).join(', ')}. לא לערוך ידנית: עורכים את המקור ומריצים שוב.`, ...external, ...parts].join('\n');
writeFileSync(new URL(`${fn}/bundle.ts`, import.meta.url), out);
console.log(`${fn}/bundle.ts: ${out.length} chars`);
