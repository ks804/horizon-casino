-- Task 2 (plan 3): nickname changes, per-game stats, and a daily streak that
-- reads 0 on screen once a day has been missed.

alter table public.app_settings
  add column nickname_cooldown interval not null default interval '7 days';

alter table public.profiles add column nickname_changed_at timestamptz;

-- Same checks, in the same order, as complete_onboarding.
create function public._validate_nickname(p_nickname text) returns text
  language plpgsql stable security definer set search_path = ''
as $$
declare
  v_nick text := btrim(p_nickname);
begin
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
  return v_nick;
end;
$$;

create function public.change_nickname(p_nickname text) returns jsonb
  language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_profile public.profiles%rowtype;
  v_settings public.app_settings%rowtype;
  v_nick text;
  v_next timestamptz;
begin
  v_profile := public._lock_player(auth.uid());
  v_nick := public._validate_nickname(p_nickname);
  if v_nick = v_profile.nickname then
    raise exception using message = 'nickname_unchanged';
  end if;

  select * into v_settings from public.app_settings where id = 1;
  if v_profile.nickname_changed_at is not null then
    v_next := v_profile.nickname_changed_at + v_settings.nickname_cooldown;
    if v_next > now() then
      raise exception using message = 'nickname_cooldown',
        detail = to_char(v_next at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"');
    end if;
  end if;

  begin
    update public.profiles
       set nickname = v_nick, nickname_changed_at = now()
     where id = v_profile.id;
  exception when unique_violation then
    raise exception using message = 'nickname_taken';
  end;

  v_next := now() + v_settings.nickname_cooldown;
  return jsonb_build_object(
    'nickname', v_nick,
    'changeable_at', to_char(v_next at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')
  );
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
  v_version bigint;
  v_nick_next timestamptz;
begin
  if v_uid is null then
    raise exception using message = 'not_authenticated';
  end if;
  select * into v_profile from public.profiles where id = v_uid;
  if not found then
    -- The account was deleted but the session token is still alive.
    raise exception using message = 'not_authenticated';
  end if;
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

  if v_profile.nickname_changed_at is not null then
    v_nick_next := v_profile.nickname_changed_at + v_settings.nickname_cooldown;
    if v_nick_next <= now() then
      v_nick_next := null;
    end if;
  end if;

  select coalesce(max(l.id), 0) into v_version from public.ledger l where l.user_id = v_uid;

  return jsonb_build_object(
    'balance', coalesce(v_profile.balance, 0),
    'nickname', v_profile.nickname,
    'onboarded', v_profile.onboarded_at is not null,
    'daily_claimed_today', v_claimed,
    'daily_streak',
      case when v_profile.last_daily_date >= v_today - 1
        then coalesce(v_profile.daily_streak, 0) else 0 end,
    'next_daily_amount', v_next_amount,
    'rescue_available',
      v_profile.onboarded_at is not null and not coalesce(v_profile.is_banned, false)
      and coalesce(v_profile.balance, 0) < v_settings.min_bet and not v_cooling,
    'rescue_available_at', case when v_cooling then v_cooldown_end end,
    'min_bet', v_settings.min_bet,
    'max_bet', v_settings.max_bet,
    'rescue_amount', v_settings.rescue_amount,
    'balance_version', v_version,
    'nickname_changeable_at', v_nick_next
  );
end;
$$;

create function public.get_my_game_stats() returns jsonb
  language plpgsql stable security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception using message = 'not_authenticated';
  end if;
  return (
    select jsonb_agg(
      jsonb_build_object(
        'game', g.game,
        'rounds', coalesce(s.rounds, 0),
        'wagered', coalesce(s.wagered, 0),
        'returned', coalesce(s.returned, 0),
        'net', coalesce(s.returned, 0) - coalesce(s.wagered, 0),
        'best_multiplier', s.best
      ) order by g.ord
    )
    from unnest(array['roulette', 'plinko', 'slots', 'mines']) with ordinality as g(game, ord)
    left join (
      select r.game, count(*) as rounds, sum(r.bet) as wagered,
             sum(r.payout) as returned, max(r.multiplier) as best
        from public.game_rounds r
       where r.user_id = v_uid and r.status = 'settled'
       group by r.game
    ) s on s.game = g.game
  );
end;
$$;

revoke all on function public._validate_nickname(text) from public, anon, authenticated;
revoke all on function public.change_nickname(text) from public, anon, authenticated;
revoke all on function public.get_my_status() from public, anon, authenticated;
revoke all on function public.get_my_game_stats() from public, anon, authenticated;
grant execute on function public.change_nickname(text) to authenticated;
grant execute on function public.get_my_status() to authenticated;
grant execute on function public.get_my_game_stats() to authenticated;
