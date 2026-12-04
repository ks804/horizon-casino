-- Slots: 3 reels over a shared 21-cell strip, paytable and the play_slots RPC.
-- Strip counts: star 7, planet 5, moon 4, comet 3, galaxy 1, blackhole 1.
-- Expected return: 889400/926100 at a bet of 100 (about 96.04%).

create function public._slots_strip() returns text[]
  language sql immutable security definer set search_path = ''
as $$
  select array[
    'star', 'planet', 'star', 'moon', 'star', 'comet', 'planet',
    'star', 'moon', 'galaxy', 'star', 'planet', 'comet', 'star',
    'moon', 'planet', 'blackhole', 'star', 'comet', 'moon', 'planet'
  ]::text[];
$$;

-- Three the same pays that symbol's multiplier (takes precedence over the star rule);
-- otherwise exactly two stars pay 1.5x; otherwise 0.
create function public._slots_payout(p_bet bigint, p_reels text[]) returns bigint
  language sql immutable security definer set search_path = ''
as $$
  select floor(p_bet * case
    when p_reels[1] = p_reels[2] and p_reels[2] = p_reels[3] then
      case p_reels[1]
        when 'star' then 4
        when 'planet' then 11
        when 'moon' then 20
        when 'comet' then 40
        when 'galaxy' then 200
        when 'blackhole' then 500
        else 0
      end
    when (select count(*) from unnest(p_reels) as r where r = 'star') = 2 then 1.5
    else 0
  end::numeric)::bigint;
$$;

create function public.play_slots(p_amount bigint) returns jsonb
  language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_round uuid;
  v_strip text[] := public._slots_strip();
  v_stops int[] := '{}';
  v_reels text[] := '{}';
  v_stop int;
  v_payout bigint;
  v_mult numeric;
  v_balance bigint;
begin
  v_round := public._begin_round(auth.uid(), 'slots', p_amount);
  for i in 1..3 loop
    v_stop := public._random_int(21);
    v_stops := v_stops || v_stop;
    v_reels := v_reels || v_strip[v_stop + 1];
  end loop;
  v_payout := public._slots_payout(p_amount, v_reels);
  v_mult := round(v_payout::numeric / p_amount, 4);
  v_balance := public._settle_round(
    v_round, v_payout, v_mult,
    jsonb_build_object('stops', to_jsonb(v_stops), 'reels', to_jsonb(v_reels))
  );
  return jsonb_build_object(
    'round_id', v_round,
    'stops', to_jsonb(v_stops),
    'reels', to_jsonb(v_reels),
    'payout', v_payout,
    'multiplier', v_mult,
    'balance', v_balance
  );
end;
$$;

revoke all on function public._slots_strip() from public, anon, authenticated;
revoke all on function public._slots_payout(bigint, text[]) from public, anon, authenticated;
revoke all on function public.play_slots(bigint) from public, anon;
grant execute on function public.play_slots(bigint) to authenticated;
