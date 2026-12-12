create table if not exists public.profile_soundtracks (
  user_id uuid primary key references public.users(id) on delete cascade,
  deezer_track_id bigint not null check (deezer_track_id > 0),
  title text not null,
  artist text not null
);

alter table public.profile_soundtracks enable row level security;
revoke all on table public.profile_soundtracks from anon, authenticated;
grant select, insert, update, delete on table public.profile_soundtracks to service_role;
