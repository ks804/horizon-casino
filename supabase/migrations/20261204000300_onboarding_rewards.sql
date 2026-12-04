-- Onboarding, daily attendance, rescue and status RPCs (first client-callable functions).

-- Hashes of deleted accounts' identities; used to withhold the signup bonus on rejoin.
-- RLS on, no policies, no client grants: only SECURITY DEFINER code touches it.
create table public.deleted_identities (
  identity_hash text primary key,
  deleted_at timestamptz not null default now()
);
alter table public.deleted_identities enable row level security;
revoke all on public.deleted_identities from public, anon, authenticated;

-- Stable hash of the user's first auth identity (provider:provider_id).
create function public._identity_hash(p_uid uuid) returns text
  language sql stable security definer set search_path = ''
as $$
  select encode(extensions.digest(i.provider || ':' || i.provider_id, 'sha256'), 'hex')
  from auth.identities i
  where i.user_id = p_uid
  order by i.id
  limit 1
$$;

-- Daily reward and resulting streak. Raises already_claimed when p_last = p_today.
create function public._daily_amount(
  p_last date, p_streak int, p_today date, out amount int, out streak int
)
  language plpgsql stable security definer set search_path = ''
as $$
declare
  s public.app_settings%rowtype;
begin
  if p_last = p_today then
    raise exception using message = 'already_claimed';
  end if;
  select * into s from public.app_settings where id = 1;
  if p_last = p_today - 1 then
    streak := coalesce(p_streak, 0) + 1;
  else
    streak := 1;
  end if;
  amount := least(s.daily_base + (streak - 1) * s.daily_step, s.daily_max);
end;
$$;

create function public.complete_onboarding(
  p_nickname text, p_age_confirmed boolean, p_terms_agreed boolean
) returns bigint
  language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.profiles%rowtype;
  v_nick text := btrim(p_nickname);
  v_bonus int := 0;
  v_balance bigint := 0;
begin
  if v_uid is null then
    raise exception using message = 'not_authenticated';
  end if;

  select * into v_profile from public.profiles where id = v_uid for update;
  if not found then
    raise exception using message = 'not_authenticated';
  end if;
  if v_profile.onboarded_at is not null then
    raise exception using message = 'already_onboarded';
  end if;
  if p_age_confirmed is not true or p_terms_agreed is not true then
    raise exception using message = 'consent_required';
  end if;
  if v_nick is null or char_length(v_nick) not between 2 and 12 then
    raise exception using message = 'nickname_length';
  end if;
  if v_nick !~ '^[가-힣A-Za-z0-9_]+$' then
    raise exception using message = 'nickname_chars';
  end if;
  if exists (
    select 1 from public.banned_words w
    where position(lower(w.word) in lower(v_nick)) > 0
  ) then
    raise exception using message = 'nickname_banned';
  end if;

  if not exists (
    select 1 from public.deleted_identities d where d.identity_hash = public._identity_hash(v_uid)
  ) then
    select signup_bonus into v_bonus from public.app_settings where id = 1;
  end if;
  v_balance := v_bonus;

  begin
    update public.profiles
       set nickname = v_nick, onboarded_at = now(), balance = v_balance
     where id = v_uid;
  exception when unique_violation then
    raise exception using message = 'nickname_taken';
  end;

  if v_bonus > 0 then
    insert into public.ledger (user_id, kind, amount, balance_after)
      values (v_uid, 'signup_bonus', v_bonus, v_balance);
  end if;
  return v_balance;
end;
$$;

create function public.claim_daily() returns jsonb
  language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.profiles%rowtype;
  v_amount int;
  v_streak int;
  v_balance bigint;
begin
  if v_uid is null then
    raise exception using message = 'not_authenticated';
  end if;
  select * into v_profile from public.profiles where id = v_uid for update;
  if not found or v_profile.onboarded_at is null then
    raise exception using message = 'not_onboarded';
  end if;
  if v_profile.is_banned then
    raise exception using message = 'banned';
  end if;

  select d.amount, d.streak into v_amount, v_streak
    from public._daily_amount(
      v_profile.last_daily_date, v_profile.daily_streak, public._kst_date(now())
    ) d;

  v_balance := v_profile.balance + v_amount;
  update public.profiles
     set balance = v_balance, daily_streak = v_streak, last_daily_date = public._kst_date(now())
   where id = v_uid;
  insert into public.ledger (user_id, kind, amount, balance_after)
    values (v_uid, 'daily', v_amount, v_balance);
  return jsonb_build_object('amount', v_amount, 'streak', v_streak, 'balance', v_balance);
end;
$$;

create function public.claim_rescue() returns jsonb
  language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.profiles%rowtype;
  v_settings public.app_settings%rowtype;
  v_next timestamptz;
  v_balance bigint;
begin
  if v_uid is null then
    raise exception using message = 'not_authenticated';
  end if;
  select * into v_profile from public.profiles where id = v_uid for update;
  if not found or v_profile.onboarded_at is null then
    raise exception using message = 'not_onboarded';
  end if;
  if v_profile.is_banned then
    raise exception using message = 'banned';
  end if;

  select * into v_settings from public.app_settings where id = 1;
  if v_profile.balance >= v_settings.min_bet then
    raise exception using message = 'rescue_not_needed';
  end if;
  if v_profile.last_rescue_at is not null then
    v_next := v_profile.last_rescue_at + v_settings.rescue_cooldown;
    if now() < v_next then
      raise exception using message = 'rescue_cooldown',
        detail = to_char(v_next at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"');
    end if;
  end if;

  v_balance := v_profile.balance + v_settings.rescue_amount;
  update public.profiles set balance = v_balance, last_rescue_at = now() where id = v_uid;
  insert into public.ledger (user_id, kind, amount, balance_after)
    values (v_uid, 'rescue', v_settings.rescue_amount, v_balance);
  return jsonb_build_object('amount', v_settings.rescue_amount, 'balance', v_balance);
end;
$$;

-- Read-only; also valid before onboarding (returns onboarded: false).
create function public.get_my_status() returns jsonb
  language plpgsql stable security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.profiles%rowtype;
  v_settings public.app_settings%rowtype;
  v_today date := public._kst_date(now());
  v_claimed boolean;
  v_next_amount int;
  v_cooldown_end timestamptz;
  v_cooling boolean := false;
begin
  if v_uid is null then
    raise exception using message = 'not_authenticated';
  end if;
  select * into v_profile from public.profiles where id = v_uid;
  select * into v_settings from public.app_settings where id = 1;

  v_claimed := v_profile.last_daily_date is not null and v_profile.last_daily_date = v_today;
  if v_claimed then
    select d.amount into v_next_amount
      from public._daily_amount(v_profile.last_daily_date, v_profile.daily_streak, v_today + 1) d;
  else
    select d.amount into v_next_amount
      from public._daily_amount(v_profile.last_daily_date, v_profile.daily_streak, v_today) d;
  end if;

  if v_profile.last_rescue_at is not null then
    v_cooldown_end := v_profile.last_rescue_at + v_settings.rescue_cooldown;
    v_cooling := now() < v_cooldown_end;
  end if;

  return jsonb_build_object(
    'balance', coalesce(v_profile.balance, 0),
    'nickname', v_profile.nickname,
    'onboarded', v_profile.onboarded_at is not null,
    'daily_claimed_today', v_claimed,
    'daily_streak', coalesce(v_profile.daily_streak, 0),
    'next_daily_amount', v_next_amount,
    'rescue_available',
      v_profile.onboarded_at is not null and not coalesce(v_profile.is_banned, false)
      and coalesce(v_profile.balance, 0) < v_settings.min_bet and not v_cooling,
    'rescue_available_at', case when v_cooling then v_cooldown_end end,
    'min_bet', v_settings.min_bet,
    'max_bet', v_settings.max_bet
  );
end;
$$;

revoke all on function public._identity_hash(uuid) from public, anon, authenticated;
revoke all on function public._daily_amount(date, int, date) from public, anon, authenticated;
revoke all on function public.complete_onboarding(text, boolean, boolean) from public, anon;
revoke all on function public.claim_daily() from public, anon;
revoke all on function public.claim_rescue() from public, anon;
revoke all on function public.get_my_status() from public, anon;
grant execute on function public.complete_onboarding(text, boolean, boolean) to authenticated;
grant execute on function public.claim_daily() to authenticated;
grant execute on function public.claim_rescue() to authenticated;
grant execute on function public.get_my_status() to authenticated;
