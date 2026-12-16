-- Project cnwoqciqawlxfaakckfs only. Expect ready before, installed after.
-- Compare catalog fingerprints under the same search path. Stop on any mismatch.
begin read only;
set local search_path=public,pg_catalog;
with facts as (
 select md5(replace(p.prosrc,chr(13),'')) as rpc,
 (select md5(string_agg(concat_ws('|',policyname,permissive,roles::text,cmd,qual,with_check),';' order by policyname collate "C"))
 from pg_policies where schemaname='public' and tablename='sbo_products') as policies,
 not p.prosecdef and p.prorettype='jsonb'::regtype
 and p.proargnames=array['org','mode','batch','preview']
 and has_function_privilege('authenticated',p.oid,'execute')
 and not has_function_privilege('anon',p.oid,'execute')
 and (select relrowsecurity from pg_class where oid='public.sbo_products'::regclass)
 and exists(select from pg_index where indexrelid='public.sbo_sku'::regclass and indisunique and indisvalid and indpred is null
 and indrelid='public.sbo_products'::regclass and pg_get_indexdef(indexrelid,1,true)='organization_id'
 and pg_get_indexdef(indexrelid,2,true)='lower(btrim(sku))' and indnkeyatts=2)
 and exists(select from pg_constraint where conrelid='public.sbo_products'::regclass and contype='f' and convalidated
 and confrelid='public.sbo_categories'::regclass and pg_get_constraintdef(oid) like 'FOREIGN KEY (organization_id, category_id) REFERENCES %sbo_categories(organization_id, id)%') as guards
 from pg_proc p where p.oid='public.sbo_import(uuid,text,jsonb,boolean)'::regprocedure
), result as (
 select case when guards and rpc='19e3463be372e0b0af9c1938151b290b' and policies='d1ea72024dffeac04ebf9ca2dc3b3c78' then 'ready'
             when guards and rpc='ceea7b31c58458d0fa05ae96d1993862' and policies='23bf3cc428595431be461589c8f86303' then 'installed'
             else 'review' end as status, guards,rpc,policies from facts
)
select status<>'review' as ok,status,guards,rpc,policies from result;
rollback;
