-- Identity & Access 3.0. Apply after ux.sql, once.
begin;
create table public.sbo_accounts(
 user_id uuid primary key references auth.users on delete cascade,
 first_name text not null default '',last_name text not null default '',
 google_enabled boolean not null default false,suspended boolean not null default false,
 pending boolean not null default false,expires_at timestamptz,temporary_digest text,
 revoked_before timestamptz,version uuid not null default gen_random_uuid(),
 check(temporary_digest is null or (pending and temporary_digest ~ '^[0-9a-f]{64}$')),
 check(pending=(expires_at is not null))
);
create table public.sbo_audit(
 id uuid primary key default gen_random_uuid(), created_at timestamptz not null default now(),
 actor uuid not null, target uuid, organization_id uuid, operation text not null
);
alter table public.sbo_accounts enable row level security;
alter table public.sbo_audit enable row level security;
revoke all on public.sbo_accounts,public.sbo_audit from anon,authenticated,public,service_role;
grant select,insert,update on public.sbo_accounts to service_role;
grant select,insert on public.sbo_audit to service_role;
grant select,insert,update(active) on public.sbo_operators to service_role;
-- Preserve only already entitled Google identities at migration time.
insert into public.sbo_accounts(user_id,google_enabled)
select u.id,exists(select from auth.identities i where i.user_id=u.id and i.provider='google' and lower(i.identity_data->>'email')=lower(u.email) and i.identity_data->>'email_verified'='true')
from auth.users u where exists(select from public.sbo_operators o where o.user_id=u.id and o.active)
 or exists(select from public.sbo_memberships m where m.user_id=u.id and m.active);

create or replace function sbo_private.sbo_identity() returns uuid language sql stable security definer set search_path='' as $$
 select s.user_id from auth.sessions s join auth.users u on u.id=s.user_id
 left join public.sbo_accounts a on a.user_id=u.id
 where s.user_id=auth.uid() and s.id=(auth.jwt()->>'session_id')::uuid
 and u.email_confirmed_at is not null and s.created_at>now()-interval '30 days'
 and (s.not_after is null or s.not_after>now()) and (u.banned_until is null or u.banned_until<=now())
 and not coalesce(a.pending or a.suspended,false)
 and (a.revoked_before is null or s.created_at>a.revoked_before)
 and (auth.jwt()->'amr' @> '[{"method":"password"}]'::jsonb
 or (auth.jwt()->'amr' @> '[{"method":"oauth"}]'::jsonb and a.google_enabled and exists(
 select from auth.identities i where i.user_id=u.id and i.provider='google' and i.identity_data->>'email_verified'='true' and lower(i.identity_data->>'email')=lower(u.email))))
$$;
-- Team writes go through the checked server action, including the audit.
alter policy sbo_add_team on public.sbo_memberships with check(false);
alter policy sbo_manage_team on public.sbo_memberships using(false) with check(false);

create function sbo_private.sbo_guard_access() returns trigger language plpgsql security definer set search_path='' as $$
declare uid uuid; company uuid; platform boolean:=false;
begin
 perform pg_advisory_xact_lock(303001);
 if tg_table_name='sbo_accounts' then
 -- Reissuing an expired activation cannot remove an effective owner.
 if not (new.suspended or new.pending) or exists(select from public.sbo_accounts existing
 where existing.user_id=new.user_id and (existing.pending or existing.suspended)) then return new; end if;
 uid:=new.user_id;
 platform:=exists(select from public.sbo_operators where user_id=uid and active);
 elsif tg_table_name='sbo_operators' then
 if not old.active or (tg_op='UPDATE' and new.active) then return case when tg_op='DELETE' then old else new end; end if;
 uid:=old.user_id; platform:=true;
 else
 if old.role<>'owner' or not old.active or (tg_op='UPDATE' and new.role='owner' and new.active) then return new; end if;
 uid:=old.user_id; company:=old.organization_id;
 end if;
 if platform and not exists(select from public.sbo_operators o join auth.users u on u.id=o.user_id
 left join public.sbo_accounts a on a.user_id=o.user_id where o.active and o.user_id<>uid and u.email_confirmed_at is not null and not coalesce(a.pending or a.suspended,false))
 then raise exception 'last operator'; end if;
 if tg_table_name<>'sbo_operators' and exists(
 select from public.sbo_memberships m where m.user_id=uid and m.role='owner' and m.active and (company is null or m.organization_id=company)
 and not exists(select from public.sbo_memberships x join auth.users u on u.id=x.user_id
 left join public.sbo_accounts a on a.user_id=x.user_id where x.organization_id=m.organization_id and x.active and x.role='owner' and x.user_id<>uid and u.email_confirmed_at is not null and not coalesce(a.pending or a.suspended,false)))
 then raise exception 'last effective owner'; end if;
 return case when tg_op='DELETE' then old else new end;
end $$;
revoke all on function sbo_private.sbo_guard_access from public,anon,authenticated;
create trigger sbo_guard_access before insert or update of suspended,pending on public.sbo_accounts for each row execute function sbo_private.sbo_guard_access();
create trigger sbo_guard_operator before update or delete on public.sbo_operators for each row execute function sbo_private.sbo_guard_access();
create trigger sbo_guard_membership before update on public.sbo_memberships for each row execute function sbo_private.sbo_guard_access();
alter table sbo_private.sbo_mail drop constraint sbo_mail_pkey,
 add column id uuid default gen_random_uuid() primary key,
 add unique(organization_id,order_id,event),alter column order_id drop not null,
 add column account_id uuid references auth.users on delete cascade,
 add column delivery text not null default 'queued' check(delivery in ('queued','sending','sent','failed')),
 add column attempted_at timestamptz,add column sent_at timestamptz,add column provider_id text,
 add column error_code text,add unique(organization_id,account_id,event),
 add check((order_id is null)<>(account_id is null));
create function sbo_private.sbo_welcome() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.active then
 insert into sbo_private.sbo_mail(organization_id,account_id,event,recipient)
 select new.organization_id,new.user_id,'welcome',u.email from auth.users u where u.id=new.user_id on conflict do nothing;
 end if;
 return new;
end $$;
revoke all on function sbo_private.sbo_welcome from public,anon,authenticated;
create trigger sbo_welcome after insert on public.sbo_memberships for each row execute function sbo_private.sbo_welcome();
-- Simulation and real delivery have independent receipts.
create function public.sbo_outbox(org uuid, item uuid default null, command text default 'list', receipt text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare m sbo_private.sbo_mail;
begin
 if command='list' then return (select coalesce(jsonb_agg(x),'[]') from (
 select * from sbo_private.sbo_mail where organization_id=org order by created_at desc,id limit 100) x); end if;
 select * into strict m from sbo_private.sbo_mail where organization_id=org and id=item for update;
 if command='simulate' then
 update sbo_private.sbo_mail set simulated_at=coalesce(simulated_at,now()) where id=item;
 elsif command='claim' and m.delivery='queued' and m.recipient is not null then
 update sbo_private.sbo_mail set delivery='sending',attempted_at=now() where id=item;
 elsif command='sent' and m.delivery='sending' and receipt is not null then
 update sbo_private.sbo_mail set delivery='sent',sent_at=now(),provider_id=receipt where id=item;
 elsif command='failed' and m.delivery='sending' then
 update sbo_private.sbo_mail set delivery='failed',error_code=left(receipt,64) where id=item;
 elsif command<>'preview' then raise exception 'invalid delivery'; end if;
 return to_jsonb(m);
end $$;
revoke all on function public.sbo_outbox from public,anon,authenticated;
grant execute on function public.sbo_outbox to service_role;
create or replace function public.sbo_simulate(org uuid) returns jsonb language sql set search_path='' as $$
 with batch as (select id from sbo_private.sbo_mail where organization_id=org and simulated_at is null order by created_at limit 50 for update skip locked),
 done as (update sbo_private.sbo_mail m set simulated_at=now() from batch b where m.id=b.id returning m.order_id,m.event,m.recipient)
 select coalesce(jsonb_agg(done),'[]') from done
$$;
notify pgrst,'reload schema';
commit;
