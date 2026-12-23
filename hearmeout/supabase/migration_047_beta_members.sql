-- Fixed allowlist for the existing-account beta. No personal data exposed to client roles.
begin;
set local lock_timeout='3s';
create table public.hmo_beta_members (
 user_id uuid primary key references public.users(id) on delete cascade,
 contact_operator boolean not null default false,
 spotify_tester boolean not null default false
);
create unique index hmo_beta_single_operator on public.hmo_beta_members(contact_operator) where contact_operator;
alter table public.hmo_beta_members enable row level security;
revoke all on public.hmo_beta_members from public,anon,authenticated,service_role;
grant select on public.hmo_beta_members to service_role;
commit;
