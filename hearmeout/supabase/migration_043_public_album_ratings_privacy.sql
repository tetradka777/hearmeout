-- Independently tested, backwards-compatible production hotfix.
-- Supabase migration version 20261223161030: hmo20_public_album_ratings_privacy.
-- Preserve the existing view signature, grants and security_invoker.
-- This does not depend on 041/042 and does not mutate rating rows.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '10s';
create or replace view public.album_ratings with (security_invoker=true) as
select album_id, avg(stars)::numeric(3,2) as avg_stars, count(*) as ratings_count
from public.ratings
where is_private is false and stars is not null
group by album_id;
commit;
