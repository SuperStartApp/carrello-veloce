-- REVIEW ONLY. SQL Editor, project cnwoqciqawlxfaakckfs, database postgres.
-- Password deliberately NULL. Set privately afterwards with psql \password.
begin;
set local lock_timeout='5s';
set local search_path=pg_catalog;
set local timezone='UTC';
do $setup$
declare
  targets constant text[] := array[
    'public.sbo_organizations','public.sbo_memberships','public.sbo_operators',
    'public.sbo_profiles','public.sbo_clients','public.sbo_categories','public.sbo_products',
    'public.sbo_prices','public.sbo_price_lists','public.sbo_discounts','public.sbo_orders',
    'public.sbo_lines','sbo_private.sbo_customer_credentials','sbo_private.sbo_customer_sessions',
    'sbo_private.sbo_attempts','sbo_private.sbo_mail','sbo_private.sbo_order_counters'];
  deadline constant timestamptz := date_trunc('second',clock_timestamp()) + interval '24 hours';
  t text;
  r oid;
begin
  if current_database()<>'postgres' or to_regrole('sbo_preflight') is not null
     or to_regclass('public.sbo_accounts') is not null then
    raise exception 'Wrong database, existing role or already migrated';
  end if;
  execute format('create role sbo_preflight login noinherit nocreatedb nocreaterole
    connection limit 1 password null valid until %L',deadline);
  comment on role sbo_preflight is 'SBO cnwoqciqawlxfaakckfs preflight v1';
  r := 'sbo_preflight'::regrole;
  alter role sbo_preflight set default_transaction_read_only=on;
  alter role sbo_preflight set statement_timeout='120s';
  alter role sbo_preflight set idle_in_transaction_session_timeout='60s';
  alter role sbo_preflight set idle_session_timeout='5min';
  grant connect on database postgres to sbo_preflight;
  grant usage on schema public,sbo_private to sbo_preflight;

  -- PUBLIC privileges are additive. Never change shared defaults to make this pass.
  if has_database_privilege(r,current_database(),'CREATE')
    or exists(select from pg_namespace n where has_schema_privilege(r,n.oid,'CREATE'))
    or exists(select from pg_class c join pg_namespace n on n.oid=c.relnamespace
      where n.nspname not in ('pg_catalog','information_schema') and n.nspname !~ '^pg_'
      and has_schema_privilege(r,n.oid,'USAGE') and c.relkind in ('r','p','v','m','f','S')
      and (has_table_privilege(r,c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN')
        or has_any_column_privilege(r,c.oid,'SELECT,INSERT,UPDATE,REFERENCES')
        or (c.relkind='S' and has_sequence_privilege(r,c.oid,'USAGE'))))
    or exists(select from pg_proc p join pg_namespace n on n.oid=p.pronamespace
      where (n.nspname in ('public','sbo_private') or (p.prosecdef and n.nspname !~ '^pg_'))
      and has_schema_privilege(r,n.oid,'USAGE') and has_function_privilege(r,p.oid,'EXECUTE'))
  then raise exception 'Unexpected effective privileges via PUBLIC. Stop for DBA review'; end if;

  foreach t in array targets loop
    if not exists(select from pg_class where oid=t::regclass and relkind='r'
      and relrowsecurity and not relispartition and not relhassubclass)
      or exists(select from pg_policy where polrelid=t::regclass
        and polcmd in ('*','r') and 0=any(polroles)) then
      raise exception 'Unexpected relation or PUBLIC policy on %',t;
    end if;
    execute format('grant select on table %s to sbo_preflight',t);
    execute format('create policy sbo_preflight_read on %s for select to sbo_preflight
      using (statement_timestamp() < %L::timestamptz)',t,deadline);
  end loop;
end
$setup$;
select rolname,rolvaliduntil,rolconnlimit,rolbypassrls from pg_roles where rolname='sbo_preflight';
commit;
