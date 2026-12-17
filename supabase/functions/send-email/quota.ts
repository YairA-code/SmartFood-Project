// מונה המיילים המשותף (טבלת email_usage במסד הנתונים): כמה נשלח היום והחודש דרך כל ספק.
// מיילי החשבון (הרשמה, איפוס סיסמה) מקבלים את כל המכסה, והמייל השבועי רק עד 60% ממנה,
// כך שגם ביום עמוס תמיד נשאר מקום למי ששכח סיסמה.
import { LIMITS } from './providers.ts';

export const DIGEST_SHARE = 0.6;
export const RECIPIENT_DAY_CAP = 8; // מיילי חשבון ביום לאותה כתובת

// מפתח השירות: הישן (service_role) אם קיים, אחרת המפתח הסודי החדש
export function serviceKey(env: (k: string) => string | undefined): string {
  const legacy = env('SUPABASE_SERVICE_ROLE_KEY');
  if (legacy) return legacy;
  try { return (Object.values(JSON.parse(env('SUPABASE_SECRET_KEYS') || '{}'))[0] as string) || ''; } catch (_) { return ''; }
}
export function serviceHeaders(key: string): Record<string, string> {
  const h: Record<string, string> = { apikey: key, 'Content-Type': 'application/json' };
  if (key.startsWith('eyJ')) h.Authorization = `Bearer ${key}`; // מפתח JWT ישן
  return h;
}

export type Rpc = (fn: string, args: Record<string, unknown>) => Promise<unknown>;
export function rpcClient(url: string, key: string): Rpc {
  return async (fn, args) => {
    const r = await fetch(`${url}/rest/v1/rpc/${fn}`, { method: 'POST', headers: serviceHeaders(key), body: JSON.stringify(args), signal: AbortSignal.timeout(1500) });
    if (!r.ok) throw new Error(`rpc ${fn} ${r.status}`);
    return await r.json();
  };
}

// פונקציית take לשליחה: share=1 למיילי חשבון, DIGEST_SHARE למייל השבועי
export function taker(rpc: Rpc, kind: string, share = 1) {
  return async (provider: string) => {
    const L = LIMITS[provider];
    if (!L) return true;
    return (await rpc('email_take', { p_provider: provider, p_kind: kind, p_day_cap: Math.floor(L.day * share), p_month_cap: Math.floor(L.month * share) })) === true;
  };
}

export async function sha256hex(s: string): Promise<string> {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s.trim().toLowerCase())));
  return [...d].map(b => b.toString(16).padStart(2, '0')).join('');
}

// כמה מהמכסה החודשית נוצל, רק בספקים שיש להם מפתח (0 עד 1)
export function monthShare(usage: { provider: string; used: number }[], configured: string[]): number {
  const cap = configured.reduce((a, p) => a + (LIMITS[p]?.month || 0), 0);
  if (!cap) return 0;
  const used = usage.filter(u => configured.includes(u.provider)).reduce((a, u) => a + Number(u.used || 0), 0);
  return used / cap;
}
