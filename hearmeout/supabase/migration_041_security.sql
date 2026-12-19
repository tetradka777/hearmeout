-- Staging first. Run in one transaction. Backend only, never expose these records via client roles.
begin;
create table if not exists public.hmo_ack (
 user_id uuid references public.users(id) on delete cascade not null,
 purpose text not null check(purpose in ('terms','community','privacy','age')),
 decision text not null check(decision in ('accepted','acknowledged','attested')),
 revision text not null, edition text not null, digest text not null check(length(digest)=64),
 recorded_at timestamptz not null default now(), source text not null check(source in ('signup','renewal')),
 primary key(user_id,purpose,revision)
);
create table if not exists public.hmo_art_choices (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.users(id) on delete cascade,
 purpose text not null default 'art_cache' check(purpose='art_cache'),
 decision text not null check(decision in ('accept','decline','withdraw')),
 edition text not null, digest text not null check(length(digest)=64),
 recorded_at timestamptz not null default now()
);
create index if not exists hmo_art_choices_user_id_idx on public.hmo_art_choices (user_id,recorded_at desc);
alter table public.hmo_art_choices enable row level security;
revoke all on public.hmo_art_choices from public,anon,authenticated,service_role;
grant select,insert on public.hmo_art_choices to service_role;
create table if not exists public.hmo_sessions (
 token_hash text primary key, user_id uuid not null references public.users(id) on delete cascade,
 version integer not null, issued_at timestamptz not null default now(),
 expires_at timestamptz not null default now()+interval '30 days'
);
create index if not exists hmo_sessions_user_id_idx on public.hmo_sessions (user_id);
create index if not exists hmo_sessions_expires_at_idx on public.hmo_sessions (expires_at);
create table if not exists public.hmo_limits (bucket text primary key, hits int not null, expires timestamptz not null);
create index if not exists hmo_limits_expires_idx on public.hmo_limits(expires);
create table if not exists public.hmo_erasure (auth_id uuid primary key, queued_at timestamptz not null default now());
alter table public.hmo_ack enable row level security;
alter table public.hmo_sessions enable row level security;
alter table public.hmo_limits enable row level security;
alter table public.hmo_erasure enable row level security;
-- All current public relations are server-only. Explicit list prevents touching unrelated future tables.
revoke all on public.album_ratings, public.album_swaps, public.app_errors, public.artist_follows, public.concert_attendance, public.connections, public.diary_entries, public.friend_requests, public.friendships, public.group_members, public.group_votes, public.groups, public.listen_later, public.listening_events, public.loved_items, public.match_snapshots, public.notifications, public.profile_soundtracks, public.push_subscriptions, public.ratings, public.release_reminders, public.social_comments, public.social_reactions, public.spotify_cache, public.track_ratings, public.users, public.wishlist, public.hmo_ack, public.hmo_sessions, public.hmo_limits, public.hmo_erasure from public, anon, authenticated;
revoke all on public.hmo_ack, public.hmo_sessions, public.hmo_erasure, public.hmo_limits from service_role;
grant select,insert on public.hmo_ack to service_role;
grant select,insert,delete on public.hmo_sessions,public.hmo_erasure to service_role;
grant select,insert,update,delete on public.hmo_limits to service_role;

create or replace function public.hmo_hit(k text, cap integer) returns boolean language sql security invoker set search_path='' as $$
 insert into public.hmo_limits as t values(k,1,now()+interval '1 minute')
 on conflict(bucket) do update set hits=case when t.expires<=now() then 1 else t.hits+1 end,
 expires=case when t.expires<=now() then now()+interval '1 minute' else t.expires end
 returning hits<=cap
$$;
create or replace function public.hmo_erase(uid uuid) returns boolean language plpgsql security invoker set search_path='' as $$
declare aid uuid;
begin
 select auth_user_id into strict aid from public.users where id=uid for update;
 if aid is null then return false; end if;
 perform 1 from public.groups where created_by=uid for update;
 if exists(select from public.groups g join public.group_members m on m.group_id=g.id
   where g.created_by=uid and m.user_id<>uid) then return false; end if;
 insert into public.hmo_erasure(auth_id) values(aid);
 delete from public.app_errors where user_id=uid;
 delete from public.users where id=uid;
 return true;
end $$;
revoke execute on function public.hmo_hit(text,integer), public.hmo_erase(uuid) from public,anon,authenticated;
grant execute on function public.hmo_hit(text,integer), public.hmo_erase(uuid) to service_role;
commit;
