-- Task 2: get_my_status() also reports balance_version (latest ledger id of the
-- caller, 0 when none) so the client can tell a fresh server balance from a stale one.

create or replace function public.get_my_status() returns jsonb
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
  v_version bigint;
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

  select coalesce(max(l.id), 0) into v_version from public.ledger l where l.user_id = v_uid;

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
    'max_bet', v_settings.max_bet,
    'rescue_amount', v_settings.rescue_amount,
    'balance_version', v_version
  );
end;
$$;
