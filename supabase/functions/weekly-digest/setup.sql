-- העדכון השבועי: טבלה למצב השליחה, סוד ותזמון יומי. מריצים פעם אחת ב-SQL Editor של Supabase.
-- אין כאן אף סוד להעתיק: מסד הנתונים מייצר אותו בעצמו ושומר אותו ב-Vault.

-- מה נשלח לכל משתמש בפעם האחרונה. רק הפונקציה (service role) קוראת וכותבת:
-- RLS פעיל ואין אף מדיניות, כך שמהדפדפן אין אליה גישה בכלל.
create table if not exists public.digest_state (
  user_id uuid primary key references auth.users (id) on delete cascade,
  snap jsonb not null default '{}'::jsonb,
  last_sent timestamptz,
  unsub_at timestamptz,
  pending boolean not null default false -- נדחה בגלל מכסה: יישלח בריצה הבאה
);
alter table public.digest_state add column if not exists pending boolean not null default false;
alter table public.digest_state enable row level security;
revoke all on public.digest_state from anon, authenticated;
-- בפרויקטים חדשים של Supabase ה-service role לא מקבל הרשאות לטבלאות אוטומטית: נותנים רק את מה שהפונקציה צריכה
grant select, insert, update on public.digest_state to service_role;
grant select, update on public.user_data to service_role;

-- הסוד שמגן על הריצה ועל קישורי ההפסקה: נוצר אקראית בתוך מסד הנתונים
select vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'digest_secret')
where not exists (select 1 from vault.secrets where name = 'digest_secret');

-- הפונקציה (Edge Function) קוראת את הסוד דרך service role בלבד
create or replace function public.digest_secret() returns text
language sql security definer set search_path = '' as $$
  select decrypted_secret from vault.decrypted_secrets where name = 'digest_secret' limit 1
$$;
revoke all on function public.digest_secret() from public, anon, authenticated;
grant execute on function public.digest_secret() to service_role;

-- ריצה יומית ב-06:00 UTC (08:00 בחורף, 09:00 בקיץ). כל משתמש מקבל מייל ביום קבוע בשבוע.
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.unschedule('weekly-digest') where exists (select 1 from cron.job where jobname = 'weekly-digest');
select cron.schedule('weekly-digest', '0 6 * * *', $$
  select net.http_post(
    url := 'https://fcwsxzsghqqljqwwgarv.supabase.co/functions/v1/weekly-digest',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-digest-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'digest_secret' limit 1)),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
$$);
