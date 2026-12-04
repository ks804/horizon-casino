-- Hardening wave from the final review: normalized roulette detail, onboarding
-- balance accumulation, sequence privileges, rescue_amount in status, banned word fix.

create or replace function public.complete_onboarding(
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
  v_balance := v_profile.balance + v_bonus;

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
    'max_bet', v_settings.max_bet,
    'rescue_amount', v_settings.rescue_amount
  );
end;
$$;

create or replace function public.play_roulette(p_bets jsonb) returns jsonb
  language plpgsql volatile security definer set search_path = ''
as $$
declare
  c_red constant int[] := array[1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36];
  v_total bigint;
  v_round uuid;
  v_result int;
  v_payout bigint;
  v_balance bigint;
  v_mult numeric;
  v_bets jsonb;
begin
  v_total := public._validate_roulette_bets(p_bets);
  -- Store only the fields the game uses; clients cannot attach extra payload.
  select jsonb_agg(
           case when b ->> 'type' = 'number'
                then jsonb_build_object('type', b -> 'type', 'amount', b -> 'amount', 'number', b -> 'number')
                else jsonb_build_object('type', b -> 'type', 'amount', b -> 'amount') end
           order by o)
    into v_bets
    from jsonb_array_elements(p_bets) with ordinality as e(b, o);
  v_round := public._begin_round(auth.uid(), 'roulette', v_total);
  v_result := public._random_int(37);
  v_payout := public._roulette_payout(v_bets, v_result);
  v_mult := round(v_payout::numeric / v_total, 4);
  v_balance := public._settle_round(
    v_round, v_payout, v_mult,
    jsonb_build_object('bets', v_bets, 'result', v_result)
  );
  return jsonb_build_object(
    'round_id', v_round,
    'result', v_result,
    'color', case when v_result = 0 then 'green'
                  when v_result = any (c_red) then 'red' else 'black' end,
    'payout', v_payout,
    'multiplier', v_mult,
    'balance', v_balance
  );
end;
$$;

revoke all on function public.complete_onboarding(text, boolean, boolean) from public, anon;
revoke all on function public.get_my_status() from public, anon;
revoke all on function public.play_roulette(jsonb) from public, anon;
grant execute on function public.complete_onboarding(text, boolean, boolean) to authenticated;
grant execute on function public.get_my_status() to authenticated;
grant execute on function public.play_roulette(jsonb) to authenticated;

-- Substring matching made 'gm' block ordinary words (Sigma, Enigma, Dogma).
delete from public.banned_words where word = 'gm';

-- Clients never touch sequences directly (identity columns need no client grant).
revoke all on all sequences in schema public from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
