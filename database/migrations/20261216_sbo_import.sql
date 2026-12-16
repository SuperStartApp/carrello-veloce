-- SBO Excel import. Same signature and invoker privileges. Same access rules, evaluated per membership.
begin;
set local lock_timeout='5s';
-- Uncorrelated membership sets avoid rechecking Auth and sessions for each
-- scanned product. Keep the existing identity gate and membership RLS.
alter policy sbo_read on public.sbo_products using (
  organization_id in (
    select m.organization_id from public.sbo_memberships m
    where m.user_id=(select auth.uid()) and m.active
      and sbo_private.sbo_role(m.organization_id) in ('owner','admin','staff')
  )
);
alter policy sbo_add on public.sbo_products with check (
  organization_id in (
    select m.organization_id from public.sbo_memberships m
    where m.user_id=(select auth.uid()) and m.active
      and sbo_private.sbo_role(m.organization_id) in ('owner','admin')
  )
);
alter policy sbo_manage on public.sbo_products using (
  organization_id in (
    select m.organization_id from public.sbo_memberships m
    where m.user_id=(select auth.uid()) and m.active
      and sbo_private.sbo_role(m.organization_id) in ('owner','admin')
  )
) with check (
  organization_id in (
    select m.organization_id from public.sbo_memberships m
    where m.user_id=(select auth.uid()) and m.active
      and sbo_private.sbo_role(m.organization_id) in ('owner','admin')
  )
);
create or replace function public.sbo_import(org uuid, mode text, batch jsonb, preview boolean)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 expected int;
 written int;
 result jsonb;
begin
 if not coalesce(sbo_private.sbo_role(org) in ('owner','admin'),false) then
   raise insufficient_privilege using message='import denied';
 end if;
 if mode is null or mode not in ('insert','update') or preview is null
    or jsonb_typeof(batch) is distinct from 'array' then
   raise exception 'invalid import' using errcode='22023';
 end if;
 expected:=jsonb_array_length(batch);
 if expected not between 1 and 500 then raise exception 'invalid batch size' using errcode='22023'; end if;

 -- A preview is advisory and never takes write locks. The unique SKU index
 -- and composite category FK enforce the same checks at commit time.
 if preview then
   with incoming as materialized (
     select x.sku,x.category_id,x.ord,lower(btrim(x.sku)) as normalized,
       count(*) over (partition by lower(btrim(x.sku))) as copies
     from rows from (jsonb_to_recordset(batch) as (sku text,category_id uuid))
       with ordinality as x(sku,category_id,ord)
   )
   select jsonb_agg(jsonb_build_object('sku',i.sku,'old',p.base_price,'error',
     case when i.copies>1 or i.normalized is null or i.normalized='' or (mode='insert')=(p.id is not null) then 'sku'
          when c.id is null then 'category_id' else '' end) order by i.ord)
   into result from incoming i
   left join public.sbo_products p on p.organization_id=org and lower(btrim(p.sku))=i.normalized
   left join public.sbo_categories c on c.organization_id=org and c.id=i.category_id;
   return result;
 end if;

 if not pg_try_advisory_xact_lock(hashtextextended(org::text,3)) then
   raise lock_not_available using message='another import is running';
 end if;
 if mode='insert' then
   insert into public.sbo_products(organization_id,sku,name,category_id,packaging,unit,min_qty,multiple,base_price,vat,available,on_request,image_url)
   select org,btrim(x.sku),x.name,x.category_id,x.packaging,x.unit,x.min_qty,x.multiple,x.base_price,x.vat,x.available,x.on_request,x.image_url
   from jsonb_to_recordset(batch) x(sku text,name text,category_id uuid,packaging text,unit text,min_qty int,multiple int,base_price numeric,vat numeric,available boolean,on_request boolean,image_url text);
 else
   update public.sbo_products p set name=x.name,category_id=x.category_id,packaging=x.packaging,unit=x.unit,
     min_qty=x.min_qty,multiple=x.multiple,base_price=x.base_price,vat=x.vat,available=x.available,on_request=x.on_request,image_url=x.image_url
   from jsonb_to_recordset(batch) x(sku text,name text,category_id uuid,packaging text,unit text,min_qty int,multiple int,base_price numeric,vat numeric,available boolean,on_request boolean,image_url text)
   where p.organization_id=org and lower(btrim(p.sku))=lower(btrim(x.sku));
 end if;
 get diagnostics written = row_count;
 -- A missing or repeated normalized update SKU must roll back the whole chunk.
 if written<>expected then raise exception 'missing or repeated sku' using errcode='P0002'; end if;
 return jsonb_build_object('processed',written);
end $$;
revoke all on function public.sbo_import(uuid,text,jsonb,boolean) from public,anon;
grant execute on function public.sbo_import(uuid,text,jsonb,boolean) to authenticated;
commit;
