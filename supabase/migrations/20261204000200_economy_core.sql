-- Economy primitives: internal (underscore) functions, never callable by clients.
-- Public RPCs added later wrap these and grant EXECUTE explicitly.

-- Safe-by-default privileges for objects created by later migrations.
-- Tables: remove the schema-level default grants (Supabase) to anon/authenticated.
alter default privileges in schema public
  revoke insert, update, delete, truncate, references, trigger on tables from anon, authenticated;
-- Functions: the schema-level form only removes Supabase's schema-level grants to
-- anon/authenticated; it cannot remove the built-in global PUBLIC execute default.
alter default privileges in schema public
  revoke execute on functions from public, anon, authenticated;
-- Global form: removes the built-in PUBLIC execute default for functions created by this role.
alter default privileges revoke execute on functions from public;

-- Reads must not depend on platform defaults.
grant select on public.app_settings, public.profiles, public.ledger, public.game_rounds
  to authenticated;

create function public._kst_date(p_ts timestamptz) returns date
  language sql immutable security definer set search_path = ''
as $$ select (p_ts at time zone 'Asia/Seoul')::date $$;

-- Uniform integer in [0, p_max) via rejection sampling (no modulo bias).
create function public._random_int(p_max int) returns int
  language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_limit bigint;
  x bigint;
begin
  if p_max is null or p_max < 1 then
    raise exception using message = 'invalid_range';
  end if;
  v_limit := 4294967296 - (4294967296 % p_max);
  loop
    x := ('x' || encode(extensions.gen_random_bytes(4), 'hex'))::bit(32)::bigint;
    exit when x < v_limit;
  end loop;
  return (x % p_max)::int;
end;
$$;

create function public._begin_round(p_uid uuid, p_game text, p_bet bigint) returns uuid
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
  if p_bet is null or p_bet < v_settings.min_bet then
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

create function public._settle_round(
  p_round_id uuid, p_payout bigint, p_multiplier numeric, p_detail jsonb
) returns bigint
  language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_round public.game_rounds%rowtype;
  v_balance bigint;
begin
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
     set status = 'settled', payout = greatest(p_payout, 0), multiplier = p_multiplier,
         detail = p_detail, settled_at = now()
   where id = p_round_id;
  return v_balance;
end;
$$;

revoke all on function public._kst_date(timestamptz) from public, anon, authenticated;
revoke all on function public._random_int(int) from public, anon, authenticated;
revoke all on function public._begin_round(uuid, text, bigint) from public, anon, authenticated;
revoke all on function public._settle_round(uuid, bigint, numeric, jsonb) from public, anon, authenticated;
