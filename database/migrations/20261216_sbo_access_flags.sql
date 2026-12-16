-- SBO 3.0.1 only, after Identity 3.0. Target cnwoqciqawlxfaakckfs.
-- Never overwrite or overload an existing routine.
begin;
set local lock_timeout='5s';
set local statement_timeout='15s';
set local search_path=pg_catalog;
do $guard$
begin
 if exists(select from pg_proc where pronamespace='public'::regnamespace and proname='sbo_access_flags')
 then raise exception 'Unexpected existing sbo_access_flags. Stop and review.'; end if;
end
$guard$;

-- actor is supplied by the authenticated server, never by the browser.
create function public.sbo_access_flags(org uuid, actor uuid, customers uuid[], expected_digest text default null)
returns jsonb language sql stable security invoker set search_path=''
begin atomic
 select coalesce(jsonb_object_agg(c.id,k.client_id is not null and
   (expected_digest is null or encode(k.link_digest,'hex')=expected_digest)), '{}'::jsonb)
 from public.sbo_clients c
 join public.sbo_organizations o on o.id=c.organization_id and o.active
 join public.sbo_memberships m on m.organization_id=c.organization_id and m.user_id=actor
   and m.active and m.role in ('owner','admin')
 left join public.sbo_accounts a on a.user_id=m.user_id
 left join sbo_private.sbo_customer_credentials k
   on k.organization_id=c.organization_id and k.client_id=c.id
 where c.organization_id=org and c.id=any(customers)
   and not coalesce(a.suspended or a.pending,false)
   and array_ndims(customers)=1 and cardinality(customers) between 1 and 500
   and (expected_digest is null or (cardinality(customers)=1 and expected_digest ~ '^[0-9a-f]{64}$' and c.active));
end;
revoke all on function public.sbo_access_flags(uuid,uuid,uuid[],text) from public,anon,authenticated;
grant execute on function public.sbo_access_flags(uuid,uuid,uuid[],text) to service_role;
do $acl$
declare f regprocedure := 'public.sbo_access_flags(uuid,uuid,uuid[],text)'::regprocedure;
begin
 if has_function_privilege('anon',f,'execute') or has_function_privilege('authenticated',f,'execute')
    or not has_function_privilege('service_role',f,'execute')
    or exists(select from pg_proc p cross join lateral aclexplode(p.proacl) acl
      where p.oid=f and acl.grantee not in (p.proowner,'service_role'::regrole::oid))
 then raise exception 'Unexpected RPC grants'; end if;
end
$acl$;
notify pgrst,'reload schema';
commit;
