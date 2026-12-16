-- Pre-traffic rollback only. After onboarding, freeze traffic and roll forward.
begin;
lock table public.sbo_accounts, public.sbo_audit, sbo_private.sbo_mail in access exclusive mode;
do $guard$
begin
 if exists(select from public.sbo_audit) or exists(select from public.sbo_accounts where pending or suspended or revoked_before is not null)
 or exists(select from sbo_private.sbo_mail where account_id is not null or delivery<>'queued')
 then raise exception 'Live identity or mail changes. Roll forward.'; end if;
end $guard$;
drop trigger sbo_guard_operator on public.sbo_operators;
drop trigger sbo_guard_access on public.sbo_accounts;
drop trigger sbo_guard_membership on public.sbo_memberships;
drop trigger sbo_welcome on public.sbo_memberships;
drop function sbo_private.sbo_welcome(),sbo_private.sbo_guard_access(),public.sbo_outbox(uuid,uuid,text,text);
create or replace function public.sbo_simulate(org uuid) returns jsonb language sql set search_path='' as $$
 with batch as (
 select * from sbo_private.sbo_mail where organization_id=org and simulated_at is null
 order by created_at limit 50 for update skip locked
 ), done as (
 update sbo_private.sbo_mail m set simulated_at=now() from batch b
 where (m.organization_id,m.order_id,m.event)=(b.organization_id,b.order_id,b.event)
 returning m.order_id,m.event,m.recipient
 ) select coalesce(jsonb_agg(done),'[]') from done
$$;
alter table sbo_private.sbo_mail drop column id,drop column account_id,drop column delivery,drop column attempted_at,
 drop column sent_at,drop column provider_id,drop column error_code,
 drop constraint sbo_mail_organization_id_order_id_event_key,add primary key(organization_id,order_id,event);
alter policy sbo_add_team on public.sbo_memberships with check(sbo_private.sbo_role(organization_id)='owner' and user_id<>(select auth.uid()));
alter policy sbo_manage_team on public.sbo_memberships
 using(sbo_private.sbo_role(organization_id)='owner' and user_id<>(select auth.uid()))
 with check(sbo_private.sbo_role(organization_id)='owner' and user_id<>(select auth.uid()));
create or replace function sbo_private.sbo_identity() returns uuid language sql stable security definer set search_path='' as $$
 select s.user_id from auth.sessions s join auth.users u on u.id=s.user_id
 where s.user_id=auth.uid() and s.id=(auth.jwt()->>'session_id')::uuid
 and u.email_confirmed_at is not null and s.created_at>now()-interval '30 days'
 and (s.not_after is null or s.not_after>now()) and (u.banned_until is null or u.banned_until<=now())
$$;
revoke select,insert,update(active) on public.sbo_operators from service_role;
drop table public.sbo_audit,public.sbo_accounts;
notify pgrst,'reload schema';
commit;
