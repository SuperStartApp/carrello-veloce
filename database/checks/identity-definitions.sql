-- Structural fingerprints only. No application values, credentials or function bodies.
begin read only;
set local search_path=pg_catalog;
with t as (
 select c.oid,c.relowner,c.relrowsecurity,c.relforcerowsecurity,n.nspname||'.'||c.relname as obj
 from pg_class c join pg_namespace n on n.oid=c.relnamespace
 where n.nspname in ('public','sbo_private') and left(c.relname,4)='sbo_' and c.relkind='r'
), roles as (select rolname from pg_roles where rolname in ('anon','authenticated','service_role','supabase_auth_admin')),
func as (select p.*,n.nspname||'.'||p.proname||'('||oidvectortypes(p.proargtypes)||')' as obj
 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
 where n.nspname in ('public','sbo_private') and left(p.proname,4)='sbo_'),
entries as (
 select 'table '||obj k,concat_ws('|',pg_get_userbyid(relowner),relrowsecurity,relforcerowsecurity) v from t
 union all select 'column '||obj||'.'||a.attname,concat_ws('|',format_type(a.atttypid,a.atttypmod),a.attnotnull,a.attgenerated,pg_get_expr(d.adbin,a.attrelid)) from t join pg_attribute a on a.attrelid=t.oid left join pg_attrdef d on d.adrelid=t.oid and d.adnum=a.attnum where a.attnum>0 and not a.attisdropped
 union all select 'policy '||obj||'.'||p.polname,concat_ws('|',p.polcmd,p.polpermissive,array(select pg_get_userbyid(r) from unnest(p.polroles) r order by 1),pg_get_expr(p.polqual,p.polrelid),pg_get_expr(p.polwithcheck,p.polrelid)) from t join pg_policy p on p.polrelid=t.oid
 union all select 'constraint '||obj||'.'||c.conname,pg_get_constraintdef(c.oid) from t join pg_constraint c on c.conrelid=t.oid
 union all select 'index '||obj||'.'||i.indexrelid::regclass,pg_get_indexdef(i.indexrelid) from t join pg_index i on i.indrelid=t.oid
 union all select 'trigger '||obj||'.'||g.tgname,g.tgenabled::text||pg_get_triggerdef(g.oid) from t join pg_trigger g on g.tgrelid=t.oid where not g.tgisinternal
 union all select 'function '||obj,concat_ws('|',pg_get_userbyid(proowner),prosecdef,proconfig,pg_get_functiondef(oid)) from func
 union all select 'execute '||obj||' '||rolname,has_function_privilege(rolname,oid,'EXECUTE')::text from func cross join roles
 union all select 'table ACL '||obj||' '||rolname,string_agg(priv,',' order by priv) from t cross join roles cross join unnest(array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER']) priv where has_table_privilege(rolname,t.oid,priv) group by obj,rolname
 union all select 'column ACL '||obj||' '||rolname,string_agg(a.attname||':'||priv,',' order by a.attname,priv) from t join pg_attribute a on a.attrelid=t.oid cross join roles cross join unnest(array['SELECT','INSERT','UPDATE','REFERENCES']) priv where a.attnum>0 and not a.attisdropped and has_column_privilege(rolname,t.oid,a.attnum,priv) group by obj,rolname
 union all select 'schema ACL '||n||' '||rolname,concat_ws('|',has_schema_privilege(rolname,n,'USAGE'),has_schema_privilege(rolname,n,'CREATE')) from roles cross join unnest(array['sbo_private','public']) n
)
select k,encode(sha256(convert_to(v,'UTF8')),'hex') as fingerprint from entries order by k collate "C";
commit;
