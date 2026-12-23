-- Anonymous no-email support channel; secret receipt hash, no raw IP, no email.
-- Test on staging with synthetic data before production. No existing records modified.
begin;
set local lock_timeout='3s';
create table public.hmo_public_contact (
 id uuid primary key default gen_random_uuid(),
 receipt_hash text not null unique check(receipt_hash ~ '^[0-9a-f]{64}$'),
 kind text not null check(kind in ('privacy','copyright','accessibility','help')),
 message text not null check(length(btrim(message)) between 10 and 2000),
 status text not null default 'received' check(status in ('received','answered','closed')),
 reply text check(reply is null or length(btrim(reply)) between 1 and 2000),
 created_at timestamptz not null default now(),replied_at timestamptz,
 check((status='received' and reply is null and replied_at is null) or (status in ('answered','closed') and reply is not null and replied_at is not null))
);
create index hmo_public_contact_created on public.hmo_public_contact(created_at desc);
alter table public.hmo_public_contact enable row level security;
revoke all on public.hmo_public_contact from public,anon,authenticated,service_role;
grant select,insert,update on public.hmo_public_contact to service_role;
commit;
