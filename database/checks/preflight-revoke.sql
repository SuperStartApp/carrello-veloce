-- Only cnwoqciqawlxfaakckfs. First commit prevents new logins even if cleanup fails.
begin;
do $guard$
begin
  if current_database()<>'postgres' or shobj_description('sbo_preflight'::regrole,'pg_authid')
    is distinct from 'SBO cnwoqciqawlxfaakckfs preflight v1' then
    raise exception 'Unexpected role or database';
  end if;
  alter role sbo_preflight nologin password null;
end
$guard$;
commit;

select pg_terminate_backend(pid,5000) from pg_stat_activity
 where usesysid='sbo_preflight'::regrole and datname=current_database();

begin;
set local lock_timeout='5s';
set local search_path=pg_catalog;
do $cleanup$
declare t text;
begin
  if current_database()<>'postgres' or shobj_description('sbo_preflight'::regrole,'pg_authid')
    is distinct from 'SBO cnwoqciqawlxfaakckfs preflight v1'
    or exists(select from pg_roles where rolname='sbo_preflight' and rolcanlogin)
    or exists(select from pg_stat_activity where usesysid='sbo_preflight'::regrole)
    then raise exception 'Role mismatch or session still open'; end if;
  foreach t in array array[
    'public.sbo_organizations','public.sbo_memberships','public.sbo_operators',
    'public.sbo_profiles','public.sbo_clients','public.sbo_categories','public.sbo_products',
    'public.sbo_prices','public.sbo_price_lists','public.sbo_discounts','public.sbo_orders',
    'public.sbo_lines','sbo_private.sbo_customer_credentials','sbo_private.sbo_customer_sessions',
    'sbo_private.sbo_attempts','sbo_private.sbo_mail','sbo_private.sbo_order_counters'] loop
    if not exists(select from pg_policy where polrelid=t::regclass
      and polname='sbo_preflight_read' and polcmd='r'
      and polroles=array['sbo_preflight'::regrole::oid]) then
      raise exception 'Unexpected policy on %',t;
    end if;
    execute format('drop policy sbo_preflight_read on %s',t);
    execute format('revoke select on table %s from sbo_preflight',t);
  end loop;
  revoke usage on schema public,sbo_private from sbo_preflight;
  revoke connect on database postgres from sbo_preflight;
  drop role sbo_preflight;
end
$cleanup$;
commit;
select to_regrole('sbo_preflight') is null as removed,
 not exists(select from pg_policy where polname='sbo_preflight_read') as policies_removed;
