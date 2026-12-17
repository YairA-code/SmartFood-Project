// בדיקות מקומיות: node --experimental-strip-types supabase/functions/weekly-digest/digest_test.ts
import { readFileSync } from 'node:fs';
import { parseBarcodes, weekday, buildItems, nextSnap, compose, unsubToken, validUnsub, fresh } from './digest.ts';
let fails = 0; const ok = (c: boolean, m: string) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

const bc = parseBarcodes(readFileSync(new URL('../../../js/barcodes.js', import.meta.url), 'utf8'));
ok(bc.bamba === '7290000066318' && bc.cornflakes === '7290112494351', 'barcodes parsed from the site file (first barcode per product)');
ok(weekday('11111111-2222-3333-4444-555555555555') >= 0 && weekday('11111111-2222-3333-4444-555555555555') < 7, 'weekday in 0..6');

const now = new Date('2026-12-17T08:00:00Z');
ok(fresh('2026-12-16', now) && !fresh('2026-12-09', now) && !fresh('bad', now), 'prices older than a week are not used');
const P: Record<string, [string, number, number, number][]> = { '7290002587200': [['zolvebegadol', 21.9, 21.9, 1], ['shufersal', 25.9, 27.9, 4]], '7290000066318': [['carrefour', 3.9, 3.9, 5]], '7290017121000': [['ktshivuk', 11.9, 11.9, 4]] };
const saved = [{ k: 'b:7290002587200', n: 'שמן <זית>' }, { k: 'p:bamba', n: 'במבה' }, { k: 'b:7290017121000', n: 'קמח' }, { k: 'b:123456789', n: 'בלי מחיר' }];
const snap = { '7290002587200': { p: 23.9, d: '2026-12-09' }, '7290000066318': { p: 3.9, d: '2026-12-09' }, '7290017121000': { p: 11.5, d: '2026-12-09' } };
const items = buildItems(saved, bc, c => P[c], '2026-12-16', snap, now);
ok(items[0].price === 21.9 && items[0].chain === 'zolvebegadol' && items[0].was === 23.9, 'drop detected against last email');
ok(items[1].code === '7290000066318' && items[1].was === undefined, 'curated product priced via barcode file; no change -> no was');
ok(items[2].was === 11.5 && items[3].price === undefined, 'rise detected; product without price has none');
ok(buildItems([{ k: 'b:7290000066318' }], bc, c => P[c], '2026-12-16', { '7290000066318': { p: 3.85, d: '2026-12-09' } }, now)[0].was === undefined, 'tiny change (5 agorot) does not trigger an email');
ok(buildItems(saved, bc, c => P[c], '2026-12-01', snap, now).every(i => i.price === undefined), 'stale price file -> no prices at all');
ok(JSON.stringify(nextSnap(items, '2026-12-16')['7290002587200']) === '{"p":21.9,"d":"2026-12-16"}', 'snapshot keeps the emailed price');

const m = compose('a@test.dev', items, '2026-12-16', false, 'https://x/unsub?u=1&t=2')!;
ok(m.subject === 'Tavitly: מוצר אחד ירד במחיר ומוצר אחד עלה במחיר', 'subject summarises changes in correct Hebrew');
ok(m.html.includes('שמן &lt;זית&gt;') && !m.html.includes('<זית>'), 'product names are escaped');
ok(m.html.indexOf('שמן') < m.html.indexOf('קמח') && m.html.indexOf('קמח') < m.html.indexOf('במבה'), 'drops first, then rises, then unchanged');
ok(m.html.includes('ירד ב-₪2 (מ-₪23.90 ב-09.12)') && m.html.includes('עלה ב-₪0.40'), 'change amounts and dates');
ok(m.html.includes('https://x/unsub?u=1&amp;t=2') && m.text.includes('https://x/unsub?u=1&t=2') && m.headers!['List-Unsubscribe'] === '<https://x/unsub?u=1&t=2>', 'unsubscribe link in html, text and header');
ok(m.html.includes('לא כולל מבצעים') && m.html.includes('אין לנו מחיר עדכני'), 'price disclaimer and missing-price line');
const noChange = buildItems(saved, bc, c => P[c], '2026-12-16', nextSnap(items, '2026-12-09'), now);
ok(compose('a@test.dev', noChange, '2026-12-16', false, 'u') === null, 'no email when nothing changed');
ok(compose('a@test.dev', noChange, '2026-12-16', true, 'u')!.subject === 'Tavitly: המחירים של המוצרים ששמרתם', 'first email is sent even without changes');
ok(compose('a@test.dev', [{ name: 'x', code: '1', href: 'h' }], '2026-12-16', true, 'u') === null, 'no email when no saved product has a price');

const uid = '11111111-2222-3333-4444-555555555555';
const t = await unsubToken('s3cret', uid);
ok(await validUnsub('s3cret', uid, t), 'unsubscribe token verifies');
ok(!(await validUnsub('s3cret', '11111111-2222-3333-4444-555555555556', t)) && !(await validUnsub('other', uid, t)) && !(await validUnsub('s3cret', 'x', t)), 'token is bound to the user and the secret');
console.log(fails ? `${fails} FAILED` : 'ALL PASSED'); if (fails) process.exit(1);
