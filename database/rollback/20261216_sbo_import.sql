-- Restore SBO 3.0.1 after reverting the application. No catalog data changes.
begin;
set local lock_timeout='5s';
alter policy sbo_read on public.sbo_products using (sbo_private.sbo_role(organization_id) in ('owner','admin','staff'));
alter policy sbo_add on public.sbo_products with check (sbo_private.sbo_role(organization_id) in ('owner','admin'));
alter policy sbo_manage on public.sbo_products using (sbo_private.sbo_role(organization_id) in ('owner','admin'))
 with check (sbo_private.sbo_role(organization_id) in ('owner','admin'));
create or replace function public.sbo_import(org uuid, mode text, batch jsonb, preview boolean)
returns jsonb language plpgsql set search_path='' as $$
declare r record; previous public.sbo_products; result jsonb:='[]'; problem text;
begin
 if sbo_private.sbo_role(org) not in ('owner','admin') or sbo_private.sbo_role(org) is null
 or mode is null or mode not in ('insert','update') or preview is null or batch is null
 or jsonb_typeof(batch)<>'array' or jsonb_array_length(batch) not between 1 and 500 then raise exception 'invalid import'; end if;
 perform pg_advisory_xact_lock(hashtextextended(org::text,3));
 for r in select x.*,count(*) over(partition by lower(btrim(x.sku))) copies from jsonb_to_recordset(batch)
 x(sku text,name text,category_id uuid,packaging text,unit text,min_qty int,multiple int,base_price numeric,vat numeric,available boolean,on_request boolean,image_url text)
 loop
 select * into previous from public.sbo_products p where p.organization_id=org and lower(btrim(p.sku))=lower(btrim(r.sku)) for update;
 problem:=case when r.copies>1 or (mode='insert')=(previous.id is not null) then 'sku'
 when not exists(select from public.sbo_categories c where c.organization_id=org and c.id=r.category_id) then 'category_id' else '' end;
 if preview then
 result:=result||jsonb_build_array(jsonb_build_object('sku',r.sku,'old',previous.base_price,'error',problem));
 elsif problem<>'' then raise exception 'invalid row';
 elsif mode='insert' then
 insert into public.sbo_products(organization_id,sku,name,category_id,packaging,unit,min_qty,multiple,base_price,vat,available,on_request,image_url)
 values(org,r.sku,r.name,r.category_id,r.packaging,r.unit,r.min_qty,r.multiple,r.base_price,r.vat,r.available,r.on_request,r.image_url);
 else
 update public.sbo_products set name=r.name,category_id=r.category_id,packaging=r.packaging,unit=r.unit,min_qty=r.min_qty,
 multiple=r.multiple,base_price=r.base_price,vat=r.vat,available=r.available,on_request=r.on_request,image_url=r.image_url
 where organization_id=org and id=previous.id;
 if not found then raise exception 'missing sku'; end if;
 end if;
 end loop;
 return result;
end $$;
commit;
