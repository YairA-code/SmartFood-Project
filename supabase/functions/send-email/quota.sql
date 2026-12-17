-- מונה מיילים משותף לכל הפונקציות (מיילי החשבון והמייל השבועי). מריצים פעם אחת ב-SQL Editor.
-- כל הטבלאות נעולות ב-RLS בלי מדיניות, והפונקציות פתוחות רק ל-service role: מהדפדפן אין גישה.

create table if not exists public.email_usage (
  day date not null, provider text not null, kind text not null, n int not null default 0,
  primary key (day, provider, kind)
);
create table if not exists public.email_recipient_day (
  day date not null, rhash text not null, n int not null default 0,
  primary key (day, rhash)
);
create table if not exists public.email_alerts (month text not null, level text not null, at timestamptz not null default now(), primary key (month, level));
alter table public.email_usage enable row level security;
alter table public.email_recipient_day enable row level security;
alter table public.email_alerts enable row level security;
revoke all on public.email_usage, public.email_recipient_day, public.email_alerts from anon, authenticated;

-- לוקח מקום במכסה של ספק: true אם נשאר מקום (וסופר את המייל), false אם הגענו לתקרה.
-- המייל השבועי שולח תקרה נמוכה יותר (60%), כך שתמיד נשאר מקום למיילי החשבון.
create or replace function public.email_take(p_provider text, p_kind text, p_day_cap int, p_month_cap int)
returns boolean language plpgsql security definer set search_path = '' as $$
declare today date := (now() at time zone 'utc')::date; d int; m int;
begin
  perform pg_advisory_xact_lock(hashtext('email:' || p_provider));
  select coalesce(sum(n), 0) into d from public.email_usage where day = today and provider = p_provider;
  select coalesce(sum(n), 0) into m from public.email_usage where day >= date_trunc('month', today)::date and provider = p_provider;
  if d >= p_day_cap or m >= p_month_cap then return false; end if;
  insert into public.email_usage (day, provider, kind, n) values (today, p_provider, p_kind, 1)
    on conflict (day, provider, kind) do update set n = public.email_usage.n + 1;
  return true;
end $$;

-- הגנה מניצול: עד p_cap מיילי חשבון ביום לאותה כתובת (נשמר רק hash של הכתובת, לא הכתובת עצמה)
create or replace function public.email_recipient_ok(p_hash text, p_cap int)
returns boolean language plpgsql security definer set search_path = '' as $$
declare today date := (now() at time zone 'utc')::date; c int;
begin
  delete from public.email_recipient_day where day < today - 1;
  insert into public.email_recipient_day (day, rhash, n) values (today, p_hash, 1)
    on conflict (day, rhash) do update set n = public.email_recipient_day.n + 1
    returning n into c;
  return c <= p_cap;
end $$;

-- השימוש החודשי לכל ספק, בשביל ההתראה על 70% ו-90%
create or replace function public.email_month_usage()
returns table (provider text, used bigint) language sql security definer set search_path = '' as $$
  select provider, sum(n) from public.email_usage
  where day >= date_trunc('month', (now() at time zone 'utc'))::date group by provider
$$;

-- התראה פעם אחת בלבד לכל רמה בכל חודש
create or replace function public.email_alert_once(p_month text, p_level text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  insert into public.email_alerts (month, level) values (p_month, p_level);
  return true;
exception when unique_violation then return false;
end $$;

revoke all on function public.email_take(text, text, int, int), public.email_recipient_ok(text, int), public.email_month_usage(), public.email_alert_once(text, text) from public, anon, authenticated;
grant execute on function public.email_take(text, text, int, int), public.email_recipient_ok(text, int), public.email_month_usage(), public.email_alert_once(text, text) to service_role;
