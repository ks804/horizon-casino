-- Mines: 5x5 board with 3 mines, kept in mines_boards where clients have no access at all.
-- A round starts in mines_start and settles in a later mines_reveal or mines_cashout.
-- Payout after k safe cells: floor(bet * 13662 / ((25-k)(24-k)(23-k))) = 0.99 * C(25,k)/C(22,k).
-- Lock order in every path: profile -> round -> board.

create table public.mines_boards (
  round_id uuid primary key references public.game_rounds (id) on delete cascade,
  mines smallint[] not null,
  revealed smallint[] not null default '{}'
);

alter table public.mines_boards enable row level security;
revoke all on public.mines_boards from anon, authenticated;

-- Safety net for the one-active-round rule; mines_start checks it first.
create unique index game_rounds_one_active_mines on public.game_rounds (user_id)
  where game = 'mines' and status = 'active';

-- Integer arithmetic only: bigint division is the floor for these positive values.
create function public._mines_payout(p_bet bigint, p_k int) returns bigint
  language sql immutable security definer set search_path = ''
as $$
  select case when p_k = 0 then 0::bigint
              else p_bet * 13662 / ((25 - p_k) * (24 - p_k) * (23 - p_k)) end;
$$;

create function public._mines_multiplier(p_k int) returns numeric
  language sql immutable security definer set search_path = ''
as $$
  select case when p_k = 0 then null
              else round(13662::numeric / ((25 - p_k) * (24 - p_k) * (23 - p_k)), 4) end;
$$;

-- The MinesState every mines RPC returns. Mines and hit stay null while the round is active.
create function public._mines_state(p_round_id uuid) returns jsonb
  language plpgsql stable security definer set search_path = ''
as $$
declare
  v_round public.game_rounds%rowtype;
  v_board public.mines_boards%rowtype;
  v_balance bigint;
  v_k int;
  v_active boolean;
begin
  select * into v_round from public.game_rounds where id = p_round_id;
  select * into v_board from public.mines_boards where round_id = p_round_id;
  select balance into v_balance from public.profiles where id = v_round.user_id;
  v_k := coalesce(array_length(v_board.revealed, 1), 0);
  v_active := v_round.status = 'active';
  return jsonb_build_object(
    'round_id', v_round.id,
    'bet', v_round.bet,
    'status', v_round.status,
    'revealed', to_jsonb(v_board.revealed),
    'multiplier', case when v_active then public._mines_multiplier(v_k) else v_round.multiplier end,
    'cashout', case when v_active then public._mines_payout(v_round.bet, v_k) else v_round.payout end,
    'next_multiplier', case when v_active and v_k < 22 then public._mines_multiplier(v_k + 1) end,
    'outcome', case when v_active then null else v_round.detail ->> 'outcome' end,
    'mines', case when v_active then null else to_jsonb(v_board.mines) end,
    'hit', case when v_active then null else v_round.detail -> 'hit' end,
    'payout', case when v_active then null else v_round.payout end,
    'balance', v_balance
  );
end;
$$;

create function public.mines_start(p_amount bigint) returns jsonb
  language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_round uuid;
  v_mines smallint[] := '{}';
  v_cell smallint;
begin
  perform public._lock_player(v_uid);
  -- Before _begin_round, so a second start charges nothing.
  if exists (select 1 from public.game_rounds
              where user_id = v_uid and game = 'mines' and status = 'active') then
    raise exception using message = 'mines_in_progress';
  end if;
  v_round := public._begin_round(v_uid, 'mines', p_amount);
  update public.game_rounds set detail = '{"revealed": []}'::jsonb where id = v_round;

  while coalesce(array_length(v_mines, 1), 0) < 3 loop
    v_cell := public._random_int(25);
    if not v_cell = any(v_mines) then
      v_mines := v_mines || v_cell;
    end if;
  end loop;
  insert into public.mines_boards (round_id, mines) values (v_round, v_mines);
  return public._mines_state(v_round);
end;
$$;

create function public.mines_reveal(p_round_id uuid, p_cell int) returns jsonb
  language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_round public.game_rounds%rowtype;
  v_board public.mines_boards%rowtype;
  v_revealed smallint[];
begin
  perform public._lock_player(v_uid);
  -- Someone else's round answers exactly like a finished or missing one.
  select * into v_round from public.game_rounds
   where id = p_round_id and user_id = v_uid and game = 'mines' and status = 'active'
   for update;
  if not found then
    raise exception using message = 'round_not_active';
  end if;
  if p_cell is null or p_cell < 0 or p_cell > 24 then
    raise exception using message = 'mines_invalid_cell';
  end if;
  select * into v_board from public.mines_boards where round_id = p_round_id for update;
  if p_cell = any(v_board.revealed) then
    raise exception using message = 'mines_already_revealed';
  end if;

  v_revealed := v_board.revealed || p_cell::smallint;
  update public.mines_boards set revealed = v_revealed where round_id = p_round_id;

  if p_cell = any(v_board.mines) then
    perform public._settle_round(p_round_id, 0, 0, jsonb_build_object(
      'mines', to_jsonb(v_board.mines), 'revealed', to_jsonb(v_revealed),
      'hit', p_cell, 'outcome', 'mine'));
  elsif array_length(v_revealed, 1) = 22 then
    perform public._settle_round(
      p_round_id, public._mines_payout(v_round.bet, 22), public._mines_multiplier(22),
      jsonb_build_object(
        'mines', to_jsonb(v_board.mines), 'revealed', to_jsonb(v_revealed),
        'hit', null, 'outcome', 'cleared'));
  else
    update public.game_rounds set detail = jsonb_build_object('revealed', to_jsonb(v_revealed))
     where id = p_round_id;
  end if;
  return public._mines_state(p_round_id);
end;
$$;

create function public.mines_cashout(p_round_id uuid) returns jsonb
  language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_round public.game_rounds%rowtype;
  v_board public.mines_boards%rowtype;
  v_k int;
begin
  perform public._lock_player(v_uid);
  select * into v_round from public.game_rounds
   where id = p_round_id and user_id = v_uid and game = 'mines' and status = 'active'
   for update;
  if not found then
    raise exception using message = 'round_not_active';
  end if;
  select * into v_board from public.mines_boards where round_id = p_round_id for update;
  v_k := coalesce(array_length(v_board.revealed, 1), 0);
  if v_k = 0 then
    raise exception using message = 'mines_nothing_revealed';
  end if;

  perform public._settle_round(
    p_round_id, public._mines_payout(v_round.bet, v_k), public._mines_multiplier(v_k),
    jsonb_build_object(
      'mines', to_jsonb(v_board.mines), 'revealed', to_jsonb(v_board.revealed),
      'hit', null, 'outcome', 'cashout'));
  return public._mines_state(p_round_id);
end;
$$;

create function public.mines_current() returns jsonb
  language plpgsql stable security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_round uuid;
begin
  if v_uid is null then
    raise exception using message = 'not_authenticated';
  end if;
  select id into v_round from public.game_rounds
   where user_id = v_uid and game = 'mines' and status = 'active';
  if not found then
    return null;
  end if;
  return public._mines_state(v_round);
end;
$$;

-- Same as 0300, plus: no rescue while a mines round is open (that bet is still in play).
-- The profile is locked first; the round is only read.
create or replace function public.claim_rescue() returns jsonb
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
  if exists (select 1 from public.game_rounds
              where user_id = v_uid and game = 'mines' and status = 'active') then
    raise exception using message = 'mines_in_progress';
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

revoke all on function public._mines_payout(bigint, int) from public, anon, authenticated;
revoke all on function public._mines_multiplier(int) from public, anon, authenticated;
revoke all on function public._mines_state(uuid) from public, anon, authenticated;
revoke all on function public.mines_start(bigint) from public, anon;
revoke all on function public.mines_reveal(uuid, int) from public, anon;
revoke all on function public.mines_cashout(uuid) from public, anon;
revoke all on function public.mines_current() from public, anon;
grant execute on function public.mines_start(bigint) to authenticated;
grant execute on function public.mines_reveal(uuid, int) to authenticated;
grant execute on function public.mines_cashout(uuid) to authenticated;
grant execute on function public.mines_current() to authenticated;
-- create or replace keeps claim_rescue's existing grants; restated here for the record.
revoke all on function public.claim_rescue() from public, anon;
grant execute on function public.claim_rescue() to authenticated;
