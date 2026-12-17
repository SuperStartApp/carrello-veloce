begin;
set local lock_timeout='5s';
create table public.sbo_brands(
 organization_id uuid references public.sbo_organizations(id), id uuid default gen_random_uuid(),
 name text not null check(name=btrim(name) and length(name) between 1 and 120),
 producer text check(length(producer) between 1 and 160),
 primary key(organization_id,id)
);
create unique index sbo_brand_names on public.sbo_brands(organization_id,lower(name));
alter table public.sbo_brands enable row level security;
revoke all on public.sbo_brands from public,anon,authenticated,service_role;
grant select on public.sbo_brands to authenticated,service_role;
grant insert(organization_id,name,producer),update(name,producer) on public.sbo_brands to authenticated;
create policy sbo_read on public.sbo_brands for select to authenticated using(sbo_private.sbo_role(organization_id) in ('owner','admin','staff'));
create policy sbo_add on public.sbo_brands for insert to authenticated with check(sbo_private.sbo_role(organization_id) in ('owner','admin'));
create policy sbo_manage on public.sbo_brands for update to authenticated using(sbo_private.sbo_role(organization_id) in ('owner','admin')) with check(sbo_private.sbo_role(organization_id) in ('owner','admin'));
alter table public.sbo_products add column brand_id uuid,
 add column active boolean not null default true,
 add column allow_free boolean not null default false,
 add constraint sbo_product_brand foreign key(organization_id,brand_id) references public.sbo_brands(organization_id,id);
create index sbo_product_brands on public.sbo_products(organization_id,brand_id);
grant update(brand_id,active,allow_free) on public.sbo_products to authenticated;

create or replace function sbo_private.sbo_catalog(org uuid,customer uuid)
returns table(id uuid,name text,packaging text,min_qty int,category text,price numeric,sku text,unit text,multiple int,vat numeric,on_request boolean,image_url text,quote text)
language sql stable set search_path='' as $$
 with recursive tree as (
 select a.id,a.name as path,d.discount,a.position from public.sbo_categories a
 join public.sbo_clients c on c.organization_id=org and c.id=customer
 left join public.sbo_discounts d on d.organization_id=org and d.list_id=c.list_id and d.category_id=a.id
 where a.organization_id=org and a.parent_id is null
 union all
 select a.id,t.path||' / '||a.name,coalesce(d.discount,t.discount),a.position
 from tree t join public.sbo_categories a on a.organization_id=org and a.parent_id=t.id
 join public.sbo_clients c on c.organization_id=org and c.id=customer
 left join public.sbo_discounts d on d.organization_id=org and d.list_id=c.list_id and d.category_id=a.id
 )
 select priced.id,priced.name,priced.packaging,priced.min_qty,priced.path,priced.price,priced.sku,priced.unit,priced.multiple,priced.vat,priced.on_request,priced.image_url,md5(jsonb_build_array(org,customer,priced.id,priced.price,priced.vat,priced.packaging,priced.unit,priced.on_request,priced.sku)::text) from (
 select p.id,p.name,p.packaging,p.min_qty,t.path,
 coalesce(x.price,round(p.base_price*(1-coalesce(t.discount,0)/100)*(1-c.discount/100),2)) as price,p.sku,p.unit,p.multiple,p.vat,p.on_request,p.image_url,p.allow_free
 from public.sbo_products p join tree t on t.id=p.category_id
 join public.sbo_clients c on c.organization_id=org and c.id=customer
 left join public.sbo_prices x on x.organization_id=org and x.client_id=customer and x.product_id=p.id
 where p.organization_id=org and p.active and p.available order by t.position,t.path,p.name) priced where priced.price>0 or (priced.price=0 and priced.allow_free)
$$;

create function public.sbo_assign_brands(org uuid,ids uuid[],brand uuid)
returns int language plpgsql security invoker set search_path='' as $$
declare n int;
begin
 if not coalesce(sbo_private.sbo_role(org) in ('owner','admin'),false) then raise insufficient_privilege; end if;
 if coalesce(cardinality(ids),0) not between 1 and 500 then raise exception 'invalid selection'; end if;
 update public.sbo_products set brand_id=brand where organization_id=org and id=any(ids);
 get diagnostics n=row_count;
 if n<>cardinality(ids) then raise exception 'invalid selection'; end if;
 return n;
end $$;

-- Existing import handles validation, SKU locks, writes and count. Optional brand
-- assignments run in the same transaction. Missing/blank names preserve assignments.
create function public.sbo_import_catalog(org uuid,mode text,batch jsonb,preview boolean)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare result jsonb; n int; expected int;
begin
 result:=public.sbo_import(org,mode,batch,preview);
 if preview then
   return (select jsonb_agg(case when r.value->>'error'='' and b.id is null and nullif(btrim(i.value->>'brand'),'') is not null
     then r.value||'{"error":"brand"}'::jsonb else r.value end order by i.ord)
    from jsonb_array_elements(batch) with ordinality i(value,ord)
    join jsonb_array_elements(result) with ordinality r(value,ord) using(ord)
    left join public.sbo_brands b on b.organization_id=org and lower(b.name)=lower(btrim(i.value->>'brand')));
 end if;
 select count(*) into expected from jsonb_array_elements(batch) i where nullif(btrim(i->>'brand'),'') is not null;
 if expected>0 then
   update public.sbo_products p set brand_id=b.id from jsonb_to_recordset(batch) i(sku text,brand text)
   join public.sbo_brands b on b.organization_id=org and lower(b.name)=lower(btrim(i.brand))
   where p.organization_id=org and lower(btrim(p.sku))=lower(btrim(i.sku));
   get diagnostics n=row_count;
   if n<>expected then raise exception 'unknown brand' using errcode='22023'; end if;
 end if;
 return result;
end $$;
revoke all on function public.sbo_assign_brands(uuid,uuid[],uuid), public.sbo_import_catalog(uuid,text,jsonb,boolean) from public,anon,service_role;
grant execute on function public.sbo_assign_brands(uuid,uuid[],uuid), public.sbo_import_catalog(uuid,text,jsonb,boolean) to authenticated;
create function public.sbo_catalog_page(token text,term text,pg int,subset uuid[],basket uuid[],category_path text,brand_filter text)
returns jsonb language plpgsql stable set search_path='' as $$
declare org uuid; customer uuid;
begin
 select s.organization_id,s.client_id into strict org,customer
 from sbo_private.sbo_customer_sessions s
 join public.sbo_clients c on c.organization_id=s.organization_id and c.id=s.client_id
 join public.sbo_organizations o on o.id=s.organization_id
 where s.token_digest=decode(token,'hex') and s.revoked_at is null and s.expires_at>now() and c.active and o.active;
 if cardinality(basket)>200 or cardinality(subset)>5000 then raise exception 'too many items'; end if;
 return (with catalog as materialized (
 select c.*,b.id brand_id,b.name brand,b.producer,coalesce(b.id::text,'other') group_key
 from sbo_private.sbo_catalog(org,customer) c
 join public.sbo_products p on p.organization_id=org and p.id=c.id
 left join public.sbo_brands b on b.organization_id=org and b.id=p.brand_id),
 filtered as materialized (select * from catalog p where (subset is null or p.id=any(subset))
 and (coalesce(category_path,'')='' or p.category=category_path or starts_with(p.category,category_path||' / '))
 and (term='' or strpos(lower(concat_ws(' ',p.name,p.sku,p.category,p.brand,p.producer)),lower(term))>0)),
 groups as (select group_key as key,brand as name,producer,count(*) as count from filtered group by group_key,brand,producer),
 matches as (select * from filtered where brand_filter='' or group_key=brand_filter),
 page as (select * from matches order by array_position(subset,id),category,name,id limit 12 offset greatest(0,least(pg,100000))*12)
 select jsonb_build_object('scope',md5(org::text||customer::text),'count',(select count(*) from matches),
 'groups',coalesce((select jsonb_agg(g order by name nulls last,key) from groups g),'[]'),
 'rows',coalesce((select jsonb_agg(page order by array_position(subset,id),category,name,id) from page),'[]'),
 'basket',coalesce((select jsonb_agg(p) from catalog p where p.id=any(basket)),'[]')));
end $$;
revoke all on function public.sbo_catalog_page(text,text,int,uuid[],uuid[],text,text) from public,anon,authenticated;
grant execute on function public.sbo_catalog_page(text,text,int,uuid[],uuid[],text,text) to service_role;
notify pgrst,'reload schema';
commit;
