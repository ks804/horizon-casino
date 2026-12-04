-- Plinko: 8 rows, 9 slots, payout table and the play_plinko RPC.
-- Expected return: 253/256 (each path has probability 1/256).

create function public._plinko_multiplier(p_slot int) returns numeric
  language sql immutable security definer set search_path = ''
as $$
  select (array[9, 2, 1.2, 0.9, 0.5, 0.9, 1.2, 2, 9]::numeric[])[p_slot + 1];
$$;

create function public._plinko_payout(p_bet bigint, p_slot int) returns bigint
  language sql immutable security definer set search_path = ''
as $$
  select floor(p_bet * public._plinko_multiplier(p_slot))::bigint;
$$;

create function public.play_plinko(p_amount bigint) returns jsonb
  language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_round uuid;
  v_path int[] := '{}';
  v_slot int := 0;
  v_dir int;
  v_payout bigint;
  v_mult numeric;
  v_balance bigint;
begin
  v_round := public._begin_round(auth.uid(), 'plinko', p_amount);
  for i in 1..8 loop
    v_dir := public._random_int(2);
    v_path := v_path || v_dir;
    v_slot := v_slot + v_dir;
  end loop;
  v_payout := public._plinko_payout(p_amount, v_slot);
  v_mult := round(v_payout::numeric / p_amount, 4);
  v_balance := public._settle_round(
    v_round, v_payout, v_mult,
    jsonb_build_object('path', to_jsonb(v_path), 'slot', v_slot)
  );
  return jsonb_build_object(
    'round_id', v_round,
    'path', to_jsonb(v_path),
    'slot', v_slot,
    'payout', v_payout,
    'multiplier', v_mult,
    'balance', v_balance
  );
end;
$$;

revoke all on function public._plinko_multiplier(int) from public, anon, authenticated;
revoke all on function public._plinko_payout(bigint, int) from public, anon, authenticated;
revoke all on function public.play_plinko(bigint) from public, anon;
grant execute on function public.play_plinko(bigint) to authenticated;
