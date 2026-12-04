-- Core schema: settings, profiles, ledger, game rounds, banned words.
-- Balances, ledger and rounds are readable by their owner only and writable by
-- no client role; later migrations add SECURITY DEFINER functions that write them.

create table public.app_settings (
  id smallint primary key check (id = 1),
  min_bet integer not null,
  max_bet integer not null,
  signup_bonus integer not null,
  daily_base integer not null,
  daily_step integer not null,
  daily_max integer not null,
  rescue_amount integer not null,
  rescue_cooldown interval not null,
  min_bet_interval interval not null
);

insert into public.app_settings
  (id, min_bet, max_bet, signup_bonus, daily_base, daily_step, daily_max,
   rescue_amount, rescue_cooldown, min_bet_interval)
values
  (1, 100, 5000, 10000, 1000, 100, 2000, 500, interval '1 hour', interval '300 milliseconds');

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  nickname text,
  balance bigint not null default 0 check (balance >= 0),
  onboarded_at timestamptz,
  is_banned boolean not null default false,
  daily_streak int not null default 0,
  last_daily_date date,
  last_rescue_at timestamptz,
  last_bet_at timestamptz,
  created_at timestamptz not null default now()
);

create unique index profiles_nickname_lower_key on public.profiles (lower(nickname));

create table public.ledger (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles on delete cascade,
  kind text not null
    check (kind in ('signup_bonus', 'daily', 'rescue', 'bet', 'payout', 'admin_adjust')),
  amount bigint not null,
  balance_after bigint not null,
  round_id uuid,
  created_at timestamptz not null default now()
);

create index ledger_user_id_idx on public.ledger (user_id, id desc);

create table public.game_rounds (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles on delete cascade,
  game text not null check (game in ('roulette', 'plinko', 'slots', 'mines')),
  bet bigint not null,
  payout bigint,
  multiplier numeric(12, 4),
  status text not null check (status in ('active', 'settled')),
  detail jsonb,
  created_at timestamptz not null default now(),
  settled_at timestamptz
);

create index game_rounds_user_id_idx on public.game_rounds (user_id, created_at desc);

create table public.banned_words (
  word text primary key
);

insert into public.banned_words (word) values ('관리자'), ('운영자'), ('admin'), ('gm');

-- New auth user -> empty profile.
create function public.handle_new_user() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, balance, nickname) values (new.id, 0, null);
  return new;
end;
$$;

revoke all on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- RLS everywhere.
alter table public.app_settings enable row level security;
alter table public.profiles enable row level security;
alter table public.ledger enable row level security;
alter table public.game_rounds enable row level security;
alter table public.banned_words enable row level security;

create policy app_settings_select on public.app_settings
  for select to authenticated using (true);
create policy profiles_select_own on public.profiles
  for select to authenticated using (id = (select auth.uid()));
create policy ledger_select_own on public.ledger
  for select to authenticated using (user_id = (select auth.uid()));
create policy game_rounds_select_own on public.game_rounds
  for select to authenticated using (user_id = (select auth.uid()));

-- Client roles never write; anon reads nothing.
revoke insert, update, delete, truncate, references, trigger
  on all tables in schema public from anon, authenticated;
revoke select on all tables in schema public from anon;
revoke select on public.banned_words from authenticated;
revoke all on all sequences in schema public from anon, authenticated;
