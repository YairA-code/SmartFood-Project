// מאחד את קבצי הפונקציה לקובץ אחד (bundle.ts) להדבקה בעורך של Supabase: בלי שורות ה-import בין הקבצים.
import { readFileSync, writeFileSync } from 'node:fs';
const dir = new URL('.', import.meta.url), up = new URL('../send-email/', import.meta.url);
const strip = s => s.replace(/^import[^\n]*\n/gm, '').replace(/^export /gm, '');
const type = readFileSync(new URL('email.ts', up), 'utf8').match(/^export type Message[^\n]*\n/m)[0].replace('export ', '');
const out = ['// נבנה אוטומטית מ-email.ts, providers.ts, digest.ts ו-index.ts. לא לערוך ידנית.', type,
  strip(readFileSync(new URL('providers.ts', up), 'utf8')), strip(readFileSync(new URL('digest.ts', dir), 'utf8')), strip(readFileSync(new URL('index.ts', dir), 'utf8'))].join('\n');
writeFileSync(new URL('bundle.ts', dir), out);
console.log(`bundle.ts: ${out.length} chars`);
