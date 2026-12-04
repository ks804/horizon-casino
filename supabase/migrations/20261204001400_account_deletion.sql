-- Account deletion. Every linked login identity is remembered (hash only, plus
-- whether the player was banned) so a rejoin gets no signup bonus and cannot
-- shake off a ban.

alter table public.deleted_identities add column was_banned boolean not null default false;

-- Hashes of all of the user's login identities (provider:provider_id).
create function public._identity_hashes(p_uid uuid) returns setof text
  language sql stable security definer set search_path = ''
as $$
  select encode(extensions.digest(i.provider || ':' || i.provider_id, 'sha256'), 'hex')
  from auth.identities i
  where i.user_id = p_uid
$$;

create or replace function public.complete_onboarding(
  p_nickname text, p_age_confirmed boolean, p_terms_agreed boolean
) returns bigint
  language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.profiles%rowtype;
  v_nick text;
  v_bonus int := 0;
  v_balance bigint := 0;
  v_rejoin boolean;
  v_was_banned boolean;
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
  v_nick := public._validate_nickname(p_nickname);

  select count(*) > 0, coalesce(bool_or(d.was_banned), false)
    into v_rejoin, v_was_banned
    from public.deleted_identities d
   where d.identity_hash in (select public._identity_hashes(v_uid));
  if not v_rejoin then
    select signup_bonus into v_bonus from public.app_settings where id = 1;
  end if;
  v_balance := v_profile.balance + v_bonus;

  begin
    update public.profiles
       set nickname = v_nick, onboarded_at = now(), balance = v_balance,
           is_banned = v_profile.is_banned or v_was_banned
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

revoke all on function public.complete_onboarding(text, boolean, boolean) from public, anon;
grant execute on function public.complete_onboarding(text, boolean, boolean) to authenticated;

drop function public._identity_hash(uuid);

-- Removes the caller. profiles, ledger, game_rounds and mines_boards go with
-- auth.users by cascade; ranking_entries.user_id becomes null.
create function public.delete_my_account() returns void
  language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.profiles%rowtype;
begin
  if v_uid is null then
    raise exception using message = 'not_authenticated';
  end if;
  select * into v_profile from public.profiles where id = v_uid for update;
  if not found then
    raise exception using message = 'not_authenticated';
  end if;

  -- Someone who never finished onboarding got no signup bonus, so there is
  -- nothing to remember about them unless they were banned.
  if v_profile.onboarded_at is not null or v_profile.is_banned then
    insert into public.deleted_identities (identity_hash, was_banned)
      select h, v_profile.is_banned from public._identity_hashes(v_uid) h
    on conflict (identity_hash) do update
      set deleted_at = now(),
          was_banned = excluded.was_banned;
  end if;

  delete from auth.users where id = v_uid;
end;
$$;

revoke all on function public._identity_hashes(uuid) from public, anon, authenticated;
revoke all on function public.delete_my_account() from public, anon, authenticated;
grant execute on function public.delete_my_account() to authenticated;
