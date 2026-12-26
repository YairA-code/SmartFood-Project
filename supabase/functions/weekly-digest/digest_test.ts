// בדיקות מקומיות: node --experimental-strip-types supabase/functions/weekly-digest/digest_test.ts
import { readFileSync } from 'node:fs';
import { parseBarcodes, tracked, gapDays, ingKey, baseline, buildItems, nextSnap, compose, unsubToken, validUnsub, fresh } from './digest.ts';
let fails = 0; const ok = (c: boolean, m: string) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

const bc = parseBarcodes(readFileSync(new URL('../../../js/barcodes.js', import.meta.url), 'utf8'));
ok(bc.bamba === '7290000066318' && bc.cornflakes === '7290112494351', 'barcodes parsed from the site file (first barcode per product)');
ok(gapDays({ f: 'c' }) === 3 && gapDays({}) === 7, 'people who agreed to a weekly email stay weekly');
ok(JSON.stringify(tracked({ 'tavitly-saved': [{ k: 'p:bamba', n: 'במבה' }, null, { k: 5 }], 'smart-food-basket': ['bamba', 'cola', 7] }).map(s => s.k)) === '["p:bamba","p:cola"]', 'saved and basket are merged without duplicates or junk');
ok(tracked({ 'tavitly-saved': 'x' } as any).length === 0, 'broken data gives an empty list');
ok(ingKey('סוכר, מים (מסונן)') === ingKey('מים(מסונן) ,סוכר.') && ingKey('סוכר, מים') !== ingKey('סוכר, מים, מלח') && ingKey('') === undefined, 'ingredient fingerprint ignores order and punctuation');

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

// רכיבים, מוצרי סל ונקודת התחלה
const inf = (i: string) => (c: string) => (c === '7290002587200' ? { n: 'שמן', i } : undefined);
const one = [{ k: 'b:7290002587200', n: 'שמן' }];
const s1 = nextSnap(buildItems(one, bc, c => P[c], '2026-12-16', {}, now, inf('שמן זית')), '2026-12-16');
ok(s1['7290002587200'].p === 21.9 && !!s1['7290002587200'].i, 'snapshot keeps price and ingredient fingerprint');
const ch = buildItems(one, bc, c => P[c], '2026-12-16', s1, now, inf('שמן זית, חומצת לימון'));
const cm = compose('a@test.dev', ch, '2026-12-16', false, 'u')!;
ok(cm.subject === 'Tavitly: רשימת רכיבים אחת עודכנה' && cm.html.includes('עודכנה אצלנו') && cm.text.includes('עודכנה אצלנו'), 'ingredient change sends an email, worded as our list being updated');
ok(compose('a@test.dev', buildItems(one, bc, () => undefined, '2026-12-16', s1, now, inf('אחר')), '2026-12-16', false, 'u')!.html.includes('אין לנו מחיר עדכני'), 'ingredient change without a price still renders');
ok(compose('a@test.dev', buildItems(one, bc, c => P[c], '2026-12-16', s1, now, inf('זית שמן').length ? inf('שמן זית.') : inf('')), '2026-12-16', false, 'u') === null, 'same list with other punctuation: no email');
ok(nextSnap(buildItems(one, bc, () => undefined, '2026-12-16', s1, now), '2026-12-16', s1)['7290002587200'].p === 21.9, 'missing price or list today keeps the previous values');
const b0 = baseline(buildItems(one, bc, c => P[c], '2026-12-16', {}, now, inf('שמן')), '2026-12-16', { x: { p: 1, d: 'd' } });
ok(b0!['7290002587200'].p === 21.9 && b0!.x.p === 1 && baseline(buildItems(one, bc, c => P[c], '2026-12-16', s1, now, inf('שמן זית')), '2026-12-16', s1) === null, 'product added after the last email gets a starting point, once');
ok(buildItems([{ k: 'p:nosuchthing' }], bc, c => P[c], '2026-12-16', {}, now).length === 0, 'basket product without a name is left out');

const uid = '11111111-2222-3333-4444-555555555555';
const t = await unsubToken('s3cret', uid);
ok(await validUnsub('s3cret', uid, t), 'unsubscribe token verifies');
ok(!(await validUnsub('s3cret', '11111111-2222-3333-4444-555555555556', t)) && !(await validUnsub('other', uid, t)) && !(await validUnsub('s3cret', 'x', t)), 'token is bound to the user and the secret');
console.log(fails ? `${fails} FAILED` : 'ALL PASSED'); if (fails) process.exit(1);
