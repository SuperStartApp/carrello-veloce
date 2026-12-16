-- Project cnwoqciqawlxfaakckfs only. Expect ready before, installed after.
-- Compare catalog fingerprints under the same search path. Stop on any mismatch.
begin read only;
set local search_path=pg_catalog,public;
-- Target has exactly three policies. Do not ignore or add local agent access.
-- Compare USING and WITH CHECK separately (concat_ws alone skips NULLs).
with actual as (
 select policyname,permissive,roles,cmd,qual,with_check
 from pg_policies where schemaname='public' and tablename='sbo_products'
), layout as (
 select count(*) as policy_count,
        count(*) filter (where policyname='sbo_agent_products')>0 as agent_policy,
        count(*)=3 and bool_and(permissive='PERMISSIVE' and roles=array['authenticated']::name[]
          and case policyname
            when 'sbo_read' then cmd='SELECT' and qual is not null and with_check is null
            when 'sbo_add' then cmd='INSERT' and qual is null and with_check is not null
            when 'sbo_manage' then cmd='UPDATE' and qual is not null and with_check is not null and qual=with_check
            else false end) as exact_layout
 from actual
), facts as (
 select md5(replace(p.prosrc,chr(13),'')) as rpc,
 (select md5(string_agg(concat_ws('|',policyname,permissive,roles::text,cmd,qual,with_check),';' order by policyname collate "C"))
 from actual) as policies, policy_count,agent_policy,exact_layout,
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
 from pg_proc p cross join layout where p.oid='public.sbo_import(uuid,text,jsonb,boolean)'::regprocedure
), result as (
 select case when guards and exact_layout and rpc='19e3463be372e0b0af9c1938151b290b' and policies='7c96129b1f492137684a67a8bc00c5e8' then 'ready'
             when guards and exact_layout and rpc='ceea7b31c58458d0fa05ae96d1993862' and policies='2704bdf53ff139015be26ab136a4f072' then 'installed'
             else 'review' end as status, guards,rpc,policies,policy_count,agent_policy,exact_layout from facts
)
select status<>'review' as ok,status,guards,rpc,policies,policy_count,agent_policy,exact_layout from result;
rollback;
