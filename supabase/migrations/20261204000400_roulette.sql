-- Roulette: bet validation, payout table and the play_roulette RPC.
-- Also hardens the 0200 primitives (R16): non-positive bets and negative/null payouts.

create or replace function public._begin_round(p_uid uuid, p_game text, p_bet bigint) returns uuid
  language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_profile public.profiles%rowtype;
  v_settings public.app_settings%rowtype;
  v_round uuid;
  v_balance bigint;
begin
  if p_uid is null then
    raise exception using message = 'not_authenticated';
  end if;

  -- Lock first so concurrent bets serialize before any balance read.
  select * into v_profile from public.profiles where id = p_uid for update;
  if not found or v_profile.onboarded_at is null then
    raise exception using message = 'not_onboarded';
  end if;
  if v_profile.is_banned then
    raise exception using message = 'banned';
  end if;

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
  v_balance bigint;
begin
  if p_payout is null or p_payout < 0 then
    raise exception using message = 'invalid_payout';
  end if;

  select * into v_round from public.game_rounds where id = p_round_id for update;
  if not found or v_round.status <> 'active' then
    raise exception using message = 'round_not_active';
  end if;

  select balance into v_balance from public.profiles where id = v_round.user_id for update;
  if p_payout > 0 then
    v_balance := v_balance + p_payout;
    update public.profiles set balance = v_balance where id = v_round.user_id;
    insert into public.ledger (user_id, kind, amount, balance_after, round_id)
      values (v_round.user_id, 'payout', p_payout, v_balance, p_round_id);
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

-- Returns the total stake, or raises invalid_bets. Checks JSON types and ranges
-- before any bigint cast so no cast/overflow error can leak out.
create function public._validate_roulette_bets(p_bets jsonb) returns bigint
  language plpgsql immutable security definer set search_path = ''
as $$
declare
  v_bet jsonb;
  v_amount numeric;
  v_number numeric;
  v_total numeric := 0;
begin
  if p_bets is null or jsonb_typeof(p_bets) <> 'array'
     or jsonb_array_length(p_bets) = 0 or jsonb_array_length(p_bets) > 20 then
    raise exception using message = 'invalid_bets';
  end if;

  for v_bet in select value from jsonb_array_elements(p_bets) loop
    if jsonb_typeof(v_bet) <> 'object' then
      raise exception using message = 'invalid_bets';
    end if;
    if jsonb_typeof(v_bet -> 'type') is distinct from 'string'
       or (v_bet ->> 'type') not in ('red', 'black', 'odd', 'even', 'low', 'high', 'number') then
      raise exception using message = 'invalid_bets';
    end if;

    if jsonb_typeof(v_bet -> 'amount') is distinct from 'number' then
      raise exception using message = 'invalid_bets';
    end if;
    v_amount := (v_bet -> 'amount')::numeric;
    if v_amount <> trunc(v_amount) or v_amount < 1 or v_amount > 9007199254740991 then
      raise exception using message = 'invalid_bets';
    end if;

    if v_bet ->> 'type' = 'number' then
      if jsonb_typeof(v_bet -> 'number') is distinct from 'number' then
        raise exception using message = 'invalid_bets';
      end if;
      v_number := (v_bet -> 'number')::numeric;
      if v_number <> trunc(v_number) or v_number < 0 or v_number > 36 then
        raise exception using message = 'invalid_bets';
      end if;
    end if;

    v_total := v_total + v_amount;
  end loop;

  -- 20 bets of at most 2^53-1 always fit in bigint.
  return v_total::bigint;
end;
$$;

-- Payout for already-validated bets. Result 0 only pays a straight-up bet on 0.
create function public._roulette_payout(p_bets jsonb, p_result int) returns bigint
  language plpgsql immutable security definer set search_path = ''
as $$
declare
  c_red constant int[] := array[1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36];
  v_bet jsonb;
  v_amount bigint;
  v_type text;
  v_payout bigint := 0;
begin
  for v_bet in select value from jsonb_array_elements(p_bets) loop
    v_amount := ((v_bet -> 'amount')::numeric)::bigint;
    v_type := v_bet ->> 'type';
    if v_type = 'number' then
      if p_result = ((v_bet -> 'number')::numeric)::int then
        v_payout := v_payout + v_amount * 36;
      end if;
    elsif p_result >= 1 then
      if (v_type = 'red' and p_result = any (c_red))
         or (v_type = 'black' and not p_result = any (c_red))
         or (v_type = 'odd' and p_result % 2 = 1)
         or (v_type = 'even' and p_result % 2 = 0)
         or (v_type = 'low' and p_result <= 18)
         or (v_type = 'high' and p_result >= 19) then
        v_payout := v_payout + v_amount * 2;
      end if;
    end if;
  end loop;
  return v_payout;
end;
$$;

create function public.play_roulette(p_bets jsonb) returns jsonb
  language plpgsql volatile security definer set search_path = ''
as $$
declare
  c_red constant int[] := array[1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36];
  v_total bigint;
  v_round uuid;
  v_result int;
  v_payout bigint;
  v_balance bigint;
begin
  v_total := public._validate_roulette_bets(p_bets);
  v_round := public._begin_round(auth.uid(), 'roulette', v_total);
  v_result := public._random_int(37);
  v_payout := public._roulette_payout(p_bets, v_result);
  v_balance := public._settle_round(
    v_round, v_payout, round(v_payout::numeric / v_total, 4),
    jsonb_build_object('bets', p_bets, 'result', v_result)
  );
  return jsonb_build_object(
    'round_id', v_round,
    'result', v_result,
    'color', case when v_result = 0 then 'green'
                  when v_result = any (c_red) then 'red' else 'black' end,
    'payout', v_payout,
    'multiplier', round(v_payout::numeric / v_total, 4),
    'balance', v_balance
  );
end;
$$;

revoke all on function public._validate_roulette_bets(jsonb) from public, anon, authenticated;
revoke all on function public._roulette_payout(jsonb, int) from public, anon, authenticated;
revoke all on function public.play_roulette(jsonb) from public, anon;
grant execute on function public.play_roulette(jsonb) to authenticated;
