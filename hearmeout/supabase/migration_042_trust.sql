-- HMO-08. Apply to a disposable database first. No direct Data API clients.
begin;
create table if not exists public.user_blocks (
  user_id uuid not null references public.users(id) on delete cascade,
  blocked_id uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(user_id, blocked_id),
  check (user_id <> blocked_id)
);
create index if not exists user_blocks_target on public.user_blocks(blocked_id);
create table if not exists public.trust_tickets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  subject_id uuid references public.users(id) on delete set null,
  kind text not null check (kind in ('content','user','copyright','illegal','access','correct','restrict','object','erase','appeal','withdraw')),
  details text not null check (length(btrim(details)) between 10 and 3000),
  status text not null default 'received' check (status in ('received','reviewing','actioned','declined','closed')),
  created_at timestamptz not null default now(),
  check (subject_id is null or (subject_id <> user_id and kind in ('content','user','copyright','illegal')))
);
create index if not exists trust_tickets_owner on public.trust_tickets(user_id, created_at desc);
create index if not exists trust_tickets_queue on public.trust_tickets(status, created_at);
create index if not exists trust_tickets_subject on public.trust_tickets(subject_id) where subject_id is not null;
create table if not exists public.trust_decisions (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.trust_tickets(id) on delete cascade,
  decided_at timestamptz not null default now(),
  reviewer text not null default current_user,
  outcome text not null,
  reason text not null check (length(btrim(reason)) between 10 and 1000)
);
create index if not exists trust_decisions_ticket on public.trust_decisions(ticket_id);
alter table public.user_blocks enable row level security;
alter table public.trust_tickets enable row level security;
alter table public.trust_decisions enable row level security;
revoke all on public.user_blocks, public.trust_tickets, public.trust_decisions from public, anon, authenticated, service_role;
grant select, insert, delete on public.user_blocks to service_role;
grant select, insert(user_id,subject_id,kind,details) on public.trust_tickets to service_role;

-- A human reviewer using a named, authorised database role records a reason
-- before changing the status. The API role cannot update or forge this log.
create or replace function public.trust_audit_status() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  insert into public.trust_decisions(ticket_id, outcome, reason)
    values(new.id, new.status, current_setting('hmo.review_reason', true));
  return new;
end;
$$;
drop trigger if exists trust_audit on public.trust_tickets;
create trigger trust_audit after update of status on public.trust_tickets
for each row when (old.status is distinct from new.status) execute function public.trust_audit_status();

-- Serialize direct contact in both directions. The block and removal of
-- friendship edges commit together. Unblocking does not restore friendships.
create or replace function public.trust_pair_guard() returns trigger
language plpgsql security invoker set search_path = '' as $$
declare
  a uuid;
  b uuid;
begin
  case tg_table_name
    when 'user_blocks' then a := new.user_id; b := new.blocked_id;
    when 'friendships' then a := new.user_id; b := new.friend_id;
    when 'friend_requests' then a := new.from_user_id; b := new.to_user_id;
    when 'notifications' then a := new.actor_id; b := new.user_id;
    when 'album_swaps' then a := new.user_a; b := new.user_b;
    else
      if split_part(new.target, ':', 1) not in ('play','recap','review') then return new; end if;
      a := new.user_id; b := split_part(new.target, ':', 2)::uuid;
  end case;
  if a = b then return new; end if;
  perform pg_advisory_xact_lock(hashtextextended(least(a,b)::text || greatest(a,b)::text, 42));
  if tg_table_name = 'user_blocks' then
    delete from public.friend_requests where (from_user_id, to_user_id) in ((a,b),(b,a));
    delete from public.friendships where (user_id, friend_id) in ((a,b),(b,a));
    update public.album_swaps set cancelled_at = now()
      where (user_a,user_b) in ((a,b),(b,a)) and completed_at is null and cancelled_at is null;
  elsif exists(select 1 from public.user_blocks where (user_id,blocked_id) in ((a,b),(b,a))) then
    raise exception 'contact_unavailable' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function public.trust_pair_guard(), public.trust_audit_status() from public, anon, authenticated, service_role;
drop trigger if exists trust_pair on public.user_blocks;
create trigger trust_pair after insert on public.user_blocks for each row execute function public.trust_pair_guard();
drop trigger if exists trust_pair on public.friendships;
create trigger trust_pair before insert or update on public.friendships for each row execute function public.trust_pair_guard();
drop trigger if exists trust_pair on public.friend_requests;
create trigger trust_pair before insert or update on public.friend_requests for each row execute function public.trust_pair_guard();
drop trigger if exists trust_pair on public.album_swaps;
create trigger trust_pair before insert on public.album_swaps for each row execute function public.trust_pair_guard();
drop trigger if exists trust_pair on public.notifications;
create trigger trust_pair before insert on public.notifications for each row execute function public.trust_pair_guard();
drop trigger if exists trust_pair on public.social_comments;
create trigger trust_pair before insert or update on public.social_comments for each row execute function public.trust_pair_guard();
drop trigger if exists trust_pair on public.social_reactions;
create trigger trust_pair before insert or update on public.social_reactions for each row execute function public.trust_pair_guard();
-- API sync and historic user imports share a source code. Require manual
-- provenance review instead of silently erasing independent imports.
create or replace function public.hmo_disconnect(uid uuid) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  delete from public.connections where user_id=uid and provider='spotify';
  if found then
    insert into public.trust_tickets(user_id,kind,details)
      values(uid,'erase','Spotify disconnect. Stop processing and purge covered Spotify data within five days.');
  end if;
end;
$$;
revoke execute on function public.hmo_disconnect(uuid) from public,anon,authenticated;
grant execute on function public.hmo_disconnect(uuid) to service_role;
commit;
