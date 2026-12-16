-- READ ONLY. Run before and after the single 3.0.1 migration on cnwoqciqawlxfaakckfs.
-- Expected: prerequisites=true, phase=ready before, installed after.
begin read only;
set local search_path=pg_catalog;
with required(name) as (
 values ('public.sbo_organizations'),('public.sbo_memberships'),('public.sbo_accounts'),
 ('public.sbo_clients'),('sbo_private.sbo_customer_credentials')
), checks as (
 select count(*)=5 and bool_and(c.relrowsecurity and c.relkind='r'
   and has_table_privilege('service_role',c.oid,'SELECT')
   and has_schema_privilege('service_role',c.relnamespace,'USAGE')) as prerequisites
 from required r join pg_class c on c.oid=to_regclass(r.name)
), routines as (
 select * from pg_proc where pronamespace='public'::regnamespace and proname='sbo_access_flags'
)
select prerequisites,case
 when not prerequisites then 'stop'
 when not exists(select from routines) then 'ready'
 when (select count(*) from routines)=1 and exists(
   select from routines p where p.oid=to_regprocedure('public.sbo_access_flags(uuid,uuid,uuid[],text)')
   and p.prorettype='jsonb'::regtype and p.provolatile='s' and not p.prosecdef
   and p.pronargdefaults=1 and p.proconfig @> array['search_path=""']
   and has_function_privilege('service_role',p.oid,'EXECUTE')
   and not has_function_privilege('anon',p.oid,'EXECUTE')
   and not has_function_privilege('authenticated',p.oid,'EXECUTE')
   and not exists(select from aclexplode(p.proacl) acl
     where acl.grantee not in (p.proowner,'service_role'::regrole::oid))
 ) then 'installed' else 'stop' end as phase
from checks;
commit;
