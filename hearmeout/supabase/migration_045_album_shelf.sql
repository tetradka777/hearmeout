-- Additive, physical collections; deliberately does not convert bookmarks or
-- diary entries into ownership claims. Existing personal data remains intact.
begin;
create table if not exists public.album_shelf (
  user_id uuid not null references public.users(id) on delete cascade,
  album_id text not null check (char_length(album_id) between 1 and 200),
  album_title text not null check (char_length(album_title) between 1 and 500),
  artist text not null check (char_length(artist) between 1 and 500),
  cover_url text check (cover_url is null or (char_length(cover_url) <= 2048 and cover_url like 'https://%')),
  format text not null check (format in ('vinyl', 'cd', 'cassette', 'other')),
  created_at timestamptz not null default now(),
  primary key (user_id, album_id)
);
create index if not exists album_shelf_user_created_idx on public.album_shelf(user_id, created_at desc, album_id);
alter table public.album_shelf enable row level security;
revoke all on table public.album_shelf from public, anon, authenticated;
grant select, insert, update, delete on table public.album_shelf to service_role;
commit;
