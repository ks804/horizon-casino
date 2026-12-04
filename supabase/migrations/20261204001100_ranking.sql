-- Weekly ranking: net chips per KST week, with a stored top ten per finished week.

-- Monday (KST) of the week that contains p_ts.
create function public._kst_week_start(p_ts timestamptz) returns date
  language sql immutable security definer set search_path = ''
as $$ select date_trunc('week', p_ts at time zone 'Asia/Seoul')::date $$;

create table public.ranking_weeks (
  week_start date primary key,
  created_at timestamptz not null default now()
);

create table public.ranking_entries (
  week_start date not null references public.ranking_weeks on delete cascade,
  rank smallint not null check (rank between 1 and 10),
  user_id uuid references public.profiles on delete set null,
  net bigint not null,
  primary key (week_start, rank)
);

alter table public.ranking_weeks enable row level security;
alter table public.ranking_entries enable row level security;
revoke all on public.ranking_weeks from public, anon, authenticated;
revoke all on public.ranking_entries from public, anon, authenticated;

create index game_rounds_settled_at_idx on public.game_rounds (settled_at) where status = 'settled';

-- Net chips per player for rounds settled in the week starting p_week_start.
-- Ties: whoever finished their last round first, then user_id.
create function public._weekly_standings(p_week_start date)
  returns table (rank bigint, user_id uuid, net bigint)
  language sql stable security definer set search_path = ''
as $$
  select row_number() over (order by sum(r.payout - r.bet) desc, max(r.settled_at) asc, r.user_id) as rank,
         r.user_id,
         sum(r.payout - r.bet)::bigint as net
  from public.game_rounds r
  join public.profiles p on p.id = r.user_id
  where r.status = 'settled'
    and r.settled_at >= (p_week_start::timestamp at time zone 'Asia/Seoul')
    and r.settled_at < ((p_week_start + 7)::timestamp at time zone 'Asia/Seoul')
    and not p.is_banned
  group by r.user_id
$$;

-- Stores the top ten of a finished week once. True when this call stored it.
create function public._snapshot_weekly_ranking(p_week_start date) returns boolean
  language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_inserted int;
begin
  if p_week_start >= public._kst_week_start(now()) then
    raise exception using message = 'week_not_over';
  end if;
  insert into public.ranking_weeks (week_start) values (p_week_start) on conflict do nothing;
  get diagnostics v_inserted = row_count;
  if v_inserted = 0 then
    return false;
  end if;
  insert into public.ranking_entries (week_start, rank, user_id, net)
  select p_week_start, s.rank::smallint, s.user_id, s.net
  from public._weekly_standings(p_week_start) s
  where s.rank <= 10;
  return true;
end;
$$;

create function public.get_weekly_ranking(p_limit int default 100) returns jsonb
  language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_limit int := least(greatest(coalesce(p_limit, 100), 1), 100);
  v_week date := public._kst_week_start(now());
  v_top jsonb;
  v_me jsonb;
  v_last jsonb;
begin
  if v_uid is null then
    raise exception using message = 'not_authenticated';
  end if;

  if not exists (
    select 1 from public.profiles p where p.id = v_uid and p.onboarded_at is not null
  ) then
    raise exception using message = 'not_onboarded';
  end if;

  -- Fill in a last week the scheduled job missed.
  perform public._snapshot_weekly_ranking(v_week - 7);

  -- One standings pass feeds both the list and my own row.
  with st as materialized (
    select * from public._weekly_standings(v_week)
  )
  select
    (select coalesce(jsonb_agg(jsonb_build_object(
              'rank', s.rank, 'nickname', p.nickname, 'net', s.net, 'me', s.user_id = v_uid
            ) order by s.rank), '[]'::jsonb)
       from st s join public.profiles p on p.id = s.user_id
      where s.rank <= v_limit),
    (select jsonb_build_object('rank', s.rank, 'net', s.net) from st s where s.user_id = v_uid)
    into v_top, v_me;

  select jsonb_build_object(
           'week_start', v_week - 7,
           'top', coalesce(jsonb_agg(jsonb_build_object(
             'rank', e.rank, 'nickname', p.nickname, 'net', e.net, 'me', e.user_id is not distinct from v_uid and e.user_id is not null
           ) order by e.rank), '[]'::jsonb))
    into v_last
  from public.ranking_entries e
  left join public.profiles p on p.id = e.user_id
  where e.week_start = v_week - 7
    and (e.user_id is null or not p.is_banned);

  return jsonb_build_object('week_start', v_week, 'top', v_top, 'me', v_me, 'last_week', v_last);
end;
$$;

revoke all on function public._kst_week_start(timestamptz) from public, anon, authenticated;
revoke all on function public._weekly_standings(date) from public, anon, authenticated;
revoke all on function public._snapshot_weekly_ranking(date) from public, anon, authenticated;
revoke all on function public.get_weekly_ranking(int) from public, anon;
grant execute on function public.get_weekly_ranking(int) to authenticated;
