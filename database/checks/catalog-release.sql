-- Metadata only. Use on the intended SBO project before and after the migration.
begin read only;
set local search_path=pg_catalog,public;
with signatures as (
 select jsonb_object_agg(p.proname,md5(replace(p.prosrc,chr(13),''))) as hashes,
 bool_and(not p.prosecdef and not has_function_privilege('anon',p.oid,'execute')
 and has_function_privilege('authenticated',p.oid,'execute')=(p.proname in ('sbo_import','sbo_import_catalog','sbo_assign_brands'))
 and (p.proname not in ('sbo_catalog_page','sbo_catalog') or has_function_privilege('service_role',p.oid,'execute'))) as safe
 from pg_proc p where p.oid in (
 to_regprocedure('sbo_private.sbo_catalog(uuid,uuid)'),
 to_regprocedure('public.sbo_import(uuid,text,jsonb,boolean)'),
 to_regprocedure('public.sbo_import_catalog(uuid,text,jsonb,boolean)'),
 to_regprocedure('public.sbo_assign_brands(uuid,uuid[],uuid)'),
 to_regprocedure('public.sbo_catalog_page(text,text,int,uuid[],uuid[],text,text)'))
), facts as (
 select hashes, safe and (select relrowsecurity from pg_class where oid='public.sbo_products'::regclass)
 and hashes->>'sbo_import'='ceea7b31c58458d0fa05ae96d1993862'
 and exists(select from pg_proc where oid='public.sbo_portal(text,uuid,jsonb)'::regprocedure
 and prosrc like '%join sbo_private.sbo_catalog(org,customer)%') as guards,
 to_regclass('public.sbo_brands') as brands,
 (select count(*) from pg_attribute where attrelid='public.sbo_products'::regclass and not attisdropped and attname in ('brand_id','active','allow_free')) as fields
 from signatures
), result as (
 select case when guards and brands is null and fields=0 and hashes->>'sbo_catalog'='0d549701e2fece78b3b9c160278f8774'
 and not hashes ?| array['sbo_import_catalog','sbo_assign_brands','sbo_catalog_page'] then 'ready'
 when guards and fields=3 and hashes->>'sbo_catalog'='a64ff1fd9b68d774101c83689bb2a0eb'
 and hashes->>'sbo_import_catalog'='ee77fb58cfb9847fe52df17caeb8c039'
 and hashes->>'sbo_assign_brands'='897f35cc9eea0f8c4f89b0972c664218'
 and hashes->>'sbo_catalog_page'='67348daa97620ec00f9ececaf4fe17a7'
 and (select relrowsecurity from pg_class where oid=brands)
 and not has_table_privilege('anon',brands,'select')
 and (select count(*)=3 and bool_and(polroles=array['authenticated'::regrole::oid]) from pg_policy where polrelid=brands)
 and exists(select from pg_constraint where conrelid='public.sbo_products'::regclass and confrelid=brands
 and conname='sbo_product_brand' and convalidated and pg_get_constraintdef(oid) like 'FOREIGN KEY (organization_id, brand_id) REFERENCES %sbo_brands(organization_id, id)%')
 then 'installed' else 'review' end as status,guards,hashes from facts
)
select status<>'review' as ok,status,guards,hashes from result;
rollback;
