create table if not exists public.concert_attendance (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  artist text not null check (char_length(artist) between 1 and 120),
  venue text not null default '' check (char_length(venue) <= 120),
  city text not null default '' check (char_length(city) <= 120),
  show_date date not null,
  status text not null check (status in ('going', 'attended')),
  unique (user_id, show_date, artist, venue, city)
);

alter table public.concert_attendance enable row level security;
revoke all on table public.concert_attendance from anon, authenticated;
grant select, insert, update, delete on table public.concert_attendance to service_role;
