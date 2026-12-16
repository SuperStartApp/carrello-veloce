-- Read-only preflight for cnwoqciqawlxfaakckfs. No application rows.
with objects as (
 select n.nspname as ns,c.relname as name,c.relrowsecurity as rls
 from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid=c.relnamespace
 where n.nspname in ('public','sbo_private') and left(c.relname,4)='sbo_' and c.relkind='r'
), checks as (
 select 'RLS on SBO tables' as test, count(*)>=17 and bool_and(rls) as ok from objects
 union all select '3.0 objects absent',to_regclass('public.sbo_accounts') is null and to_regclass('public.sbo_audit') is null and to_regprocedure('public.sbo_outbox(uuid,uuid,text,text)') is null
 union all select 'Identity and roles',to_regprocedure('sbo_private.sbo_identity()') is not null and to_regprocedure('sbo_private.sbo_role(uuid)') is not null
 union all select 'Rate limiting',to_regprocedure('public.sbo_attempt(text,boolean)') is not null
 union all select 'UX',to_regprocedure('public.sbo_shop_categories(text)') is not null and to_regprocedure('public.sbo_agent_catalog(uuid,uuid,text,integer)') is not null
 union all select 'Membership policies',count(*)=2 from pg_catalog.pg_policies where schemaname='public' and tablename='sbo_memberships' and policyname in ('sbo_add_team','sbo_manage_team')
 union all select 'Last owner trigger',exists(select from pg_catalog.pg_trigger where tgrelid=to_regclass('public.sbo_memberships') and tgname='sbo_team_guard' and tgenabled<>'D')
 union all select 'Queue primary key',exists(select from pg_catalog.pg_constraint where conrelid=to_regclass('sbo_private.sbo_mail') and conname='sbo_mail_pkey' and contype='p')
 union all select 'Mail prerequisites',to_regprocedure('public.sbo_simulate(uuid)') is not null and count(*)=6 from information_schema.columns where table_schema='sbo_private' and table_name='sbo_mail' and column_name in ('organization_id','order_id','event','recipient','created_at','simulated_at')
 union all select 'Auth dependencies',count(*)=11 from information_schema.columns where table_schema='auth' and ((table_name='identities' and column_name in ('user_id','provider','identity_data')) or (table_name='users' and column_name in ('id','email','email_confirmed_at','banned_until')) or (table_name='sessions' and column_name in ('id','created_at','user_id','not_after')))
)
select test,ok from checks order by test;
