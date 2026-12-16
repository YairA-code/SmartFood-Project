-- העדכון השבועי: טבלה למצב השליחה, ותזמון יומי. מריצים פעם אחת ב-SQL Editor של Supabase.
-- את <DIGEST_SECRET> מחליפים בסוד שהוגדר ב-Edge Functions ← Secrets (אותו ערך בדיוק).

-- מה נשלח לכל משתמש בפעם האחרונה. רק הפונקציה (service role) קוראת וכותבת:
-- RLS פעיל ואין אף מדיניות, כך שמהדפדפן אין אליה גישה בכלל.
create table if not exists public.digest_state (
  user_id uuid primary key references auth.users (id) on delete cascade,
  snap jsonb not null default '{}'::jsonb,
  last_sent timestamptz,
  unsub_at timestamptz
);
alter table public.digest_state enable row level security;
revoke all on public.digest_state from anon, authenticated;

-- ריצה יומית ב-06:00 UTC (08:00 בחורף, 09:00 בקיץ). כל משתמש מקבל מייל ביום קבוע בשבוע.
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.unschedule('weekly-digest') where exists (select 1 from cron.job where jobname = 'weekly-digest');
select cron.schedule('weekly-digest', '0 6 * * *', $$
  select net.http_post(
    url := 'https://fcwsxzsghqqljqwwgarv.supabase.co/functions/v1/weekly-digest',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-digest-secret', '<DIGEST_SECRET>'),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
$$);
