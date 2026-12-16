-- Post 3.0. Read only. Returns no user or commercial details.
begin read only;
with checks as (
 select 'RLS on new tables' test, count(*)=2 and bool_and(relrowsecurity) ok
 from pg_class where oid in ('public.sbo_accounts'::regclass,'public.sbo_audit'::regclass)
 union all select 'Account and audit privileges',not exists(
 select from unnest(array['anon','authenticated']) r cross join unnest(array['public.sbo_accounts','public.sbo_audit']) t
 where has_any_column_privilege(r,t,'SELECT,INSERT,UPDATE') or has_table_privilege(r,t,'DELETE,TRUNCATE'))
 union all select 'Service audit append only',has_table_privilege('service_role','public.sbo_audit','INSERT') and not has_table_privilege('service_role','public.sbo_audit','UPDATE,DELETE,TRUNCATE')
 union all select 'Operator controls',count(*)=4 and bool_and(tgenabled='O') from pg_trigger where tgname in ('sbo_guard_access','sbo_guard_operator','sbo_guard_membership','sbo_welcome') and tgrelid in ('public.sbo_operators'::regclass,'public.sbo_accounts'::regclass,'public.sbo_memberships'::regclass)
 union all select 'RPC service only',bool_and(has_function_privilege('service_role',f,'EXECUTE') and not has_function_privilege('anon',f,'EXECUTE') and not has_function_privilege('authenticated',f,'EXECUTE')) from unnest(array['public.sbo_outbox(uuid,uuid,text,text)','public.sbo_simulate(uuid)','public.sbo_portal(text,uuid,jsonb)']) f
 union all select 'Membership writes closed',count(*)=2 and bool_and(with_check='false' and (cmd='INSERT' or qual='false')) from pg_policies where schemaname='public' and tablename='sbo_memberships' and policyname in ('sbo_add_team','sbo_manage_team')
 union all select 'No untracked active users',not exists(select from (select user_id from public.sbo_memberships where active union select user_id from public.sbo_operators where active) m left join public.sbo_accounts a using(user_id) where a.user_id is null)
 union all select 'No duplicate notifications',not exists(select from sbo_private.sbo_mail group by organization_id,order_id,account_id,event having count(*)>1)
 union all select 'No unexpected delivery',not exists(select from sbo_private.sbo_mail where delivery<>'queued')
) select * from checks order by test;
commit;
