-- REVIEW DRAFT ONLY. Never apply to shared production before isolated tests.
-- Assumes Supabase auth.users/auth.uid(), existing anon/authenticated roles.
begin;
create schema sbo_private;
revoke all on schema sbo_private from public, anon, authenticated;

create table public.sbo_organizations (
 id uuid primary key default gen_random_uuid(),
 slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
 name text not null check (length(btrim(name)) between 1 and 200),
 active boolean not null default true,
 logo_url text,
 brand_color text not null default '#C51E2D' check (brand_color ~ '^#[0-9A-Fa-f]{6}$'),
 created_at timestamptz not null default now()
);
create table public.sbo_memberships (
 organization_id uuid not null references public.sbo_organizations(id),
 user_id uuid not null references auth.users(id) on delete cascade,
 role text not null check (role in ('owner','admin','staff','agent')),
 active boolean not null default true,
 created_at timestamptz not null default now(),
 primary key (organization_id,user_id)
);
create index sbo_memberships_user_idx on public.sbo_memberships(user_id, organization_id) where active;
create table public.sbo_clients (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.sbo_organizations(id),
 name text not null check (length(btrim(name)) between 1 and 200),
 active boolean not null default true,
 created_at timestamptz not null default now(),
 unique (organization_id,id)
);
create index sbo_clients_org_idx on public.sbo_clients(organization_id);
create table sbo_private.sbo_customer_credentials (
 organization_id uuid not null,
 client_id uuid not null,
 link_digest bytea not null unique check (octet_length(link_digest)=32),
 pin_hash text not null check (length(pin_hash)>30),
 failed_attempts integer not null default 0 check (failed_attempts>=0),
 blocked_until timestamptz,
 updated_at timestamptz not null default now(),
 primary key (organization_id,client_id),
 foreign key (organization_id,client_id) references public.sbo_clients(organization_id,id)
);
create table sbo_private.sbo_customer_sessions (
 token_digest bytea primary key check (octet_length(token_digest)=32),
 organization_id uuid not null,
 client_id uuid not null,
 created_at timestamptz not null default now(),
 expires_at timestamptz not null,
 revoked_at timestamptz,
 check (expires_at>created_at),
 foreign key (organization_id,client_id) references sbo_private.sbo_customer_credentials(organization_id,client_id)
);
create index sbo_customer_sessions_client_idx on sbo_private.sbo_customer_sessions(organization_id,client_id);
alter table public.sbo_organizations enable row level security;
alter table public.sbo_memberships enable row level security;
alter table public.sbo_clients enable row level security;
alter table sbo_private.sbo_customer_credentials enable row level security;
alter table sbo_private.sbo_customer_sessions enable row level security;
revoke all on public.sbo_organizations,public.sbo_memberships,public.sbo_clients from public,anon,authenticated;
revoke all on all tables in schema sbo_private from public,anon,authenticated;
-- Initial read-only policies: provisioning and writes deliberately not exposed.
grant select on public.sbo_organizations,public.sbo_memberships,public.sbo_clients to authenticated;
create policy sbo_membership_self_read on public.sbo_memberships for select to authenticated
 using (user_id=(select auth.uid()) and active);
create policy sbo_org_member_read on public.sbo_organizations for select to authenticated
 using (active and exists (select 1 from public.sbo_memberships m where m.organization_id=sbo_organizations.id and m.user_id=(select auth.uid()) and m.active));
create policy sbo_clients_staff_read on public.sbo_clients for select to authenticated
 using (exists (select 1 from public.sbo_memberships m join public.sbo_organizations o on o.id=m.organization_id
 where m.organization_id=sbo_clients.organization_id and m.user_id=(select auth.uid()) and m.active and o.active and m.role in ('owner','admin','staff')));
-- Agents deliberately have no client access until assignment model exists.
-- No customer API, privileged functions, auth settings, or legacy objects modified.
commit;
