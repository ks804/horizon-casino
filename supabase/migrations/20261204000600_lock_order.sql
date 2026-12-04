-- Lock order: profile first, then round, in every path (begin, settle, and later mines).
-- Prevents profile/round lock inversion deadlocks between concurrent calls.

create function public._lock_player(p_uid uuid) returns public.profiles
  language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_profile public.profiles%rowtype;
begin
  if p_uid is null then
    raise exception using message = 'not_authenticated';
  end if;
  select * into v_profile from public.profiles where id = p_uid for update;
  if not found or v_profile.onboarded_at is null then
    raise exception using message = 'not_onboarded';
  end if;
  if v_profile.is_banned then
    raise exception using message = 'banned';
  end if;
  return v_profile;
end;
$$;

revoke all on function public._lock_player(uuid) from public, anon, authenticated;

create or replace function public._begin_round(p_uid uuid, p_game text, p_bet bigint) returns uuid
  language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_profile public.profiles%rowtype;
  v_settings public.app_settings%rowtype;
  v_round uuid;
  v_balance bigint;
begin
  -- Lock first so concurrent bets serialize before any balance read.
  v_profile := public._lock_player(p_uid);

  select * into v_settings from public.app_settings where id = 1;
  if p_bet is null or p_bet <= 0 or p_bet < v_settings.min_bet then
    raise exception using message = 'bet_below_min';
  end if;
  if p_bet > v_settings.max_bet then
    raise exception using message = 'bet_above_max';
  end if;
  if v_profile.last_bet_at is not null
     and now() - v_profile.last_bet_at < v_settings.min_bet_interval then
    raise exception using message = 'too_fast';
  end if;
  if v_profile.balance < p_bet then
    raise exception using message = 'insufficient_balance';
  end if;

  v_balance := v_profile.balance - p_bet;
  update public.profiles set balance = v_balance, last_bet_at = now() where id = p_uid;

  insert into public.game_rounds (user_id, game, bet, status)
    values (p_uid, p_game, p_bet, 'active')
    returning id into v_round;
  insert into public.ledger (user_id, kind, amount, balance_after, round_id)
    values (p_uid, 'bet', -p_bet, v_balance, v_round);
  return v_round;
end;
$$;

create or replace function public._settle_round(
  p_round_id uuid, p_payout bigint, p_multiplier numeric, p_detail jsonb
) returns bigint
  language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_round public.game_rounds%rowtype;
  v_uid uuid;
  v_balance bigint;
begin
  if p_payout is null or p_payout < 0 then
    raise exception using message = 'invalid_payout';
  end if;

  -- 1) Read the owner without a lock, 2) lock the profile, 3) lock the round.
  -- No ban/onboarding check: a round already started is always settled.
  select user_id into v_uid from public.game_rounds where id = p_round_id;
  if not found then
    raise exception using message = 'round_not_active';
  end if;

  select balance into v_balance from public.profiles where id = v_uid for update;

  select * into v_round from public.game_rounds where id = p_round_id for update;
  if not found or v_round.status <> 'active' then
    raise exception using message = 'round_not_active';
  end if;

  if p_payout > 0 then
    v_balance := v_balance + p_payout;
    update public.profiles set balance = v_balance where id = v_uid;
    insert into public.ledger (user_id, kind, amount, balance_after, round_id)
      values (v_uid, 'payout', p_payout, v_balance, p_round_id);
  end if;

  update public.game_rounds
     set status = 'settled', payout = p_payout, multiplier = p_multiplier,
         detail = p_detail, settled_at = now()
   where id = p_round_id;
  return v_balance;
end;
$$;

revoke all on function public._begin_round(uuid, text, bigint) from public, anon, authenticated;
revoke all on function public._settle_round(uuid, bigint, numeric, jsonb) from public, anon, authenticated;
