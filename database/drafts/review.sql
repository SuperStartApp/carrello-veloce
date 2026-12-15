-- Local SBO 2.1, once after business.sql.
begin;
alter table public.sbo_orders add column cancellation_reason text;
grant update(cancellation_reason) on public.sbo_orders to authenticated;
create function sbo_private.sbo_cancel_check() returns trigger language plpgsql set search_path='' as $$
begin
 if tg_op='UPDATE' and old.status='cancelled' then raise exception 'final cancellation'; end if;
 if new.status='cancelled' then
 new.cancellation_reason:=btrim(new.cancellation_reason);
 if new.cancellation_reason is null or new.cancellation_reason !~ '[^[:space:]]'
 or length(new.cancellation_reason)>500 then raise exception 'reason required'; end if;
 elsif new.cancellation_reason is not null then raise exception 'unexpected reason';
 end if;
 return new;
end $$;
revoke all on function sbo_private.sbo_cancel_check from public,anon,authenticated;
create trigger sbo_z_cancel before insert or update of status,cancellation_reason on public.sbo_orders
 for each row execute function sbo_private.sbo_cancel_check();

create index sbo_catalog_order on public.sbo_products(organization_id,name,id);
create function public.sbo_search(org uuid,term text,cat uuid,stock text,pg int,lim int)
returns jsonb language sql stable set search_path='' as $$
 with matches as (
 select p.* from public.sbo_products p
 where p.organization_id=org and (cat is null or category_id=cat)
 and (stock='' or stock=case when on_request then 'request' when available then 'available' else 'unavailable' end)
 and (term='' or strpos(lower(p.name||' '||p.sku||' '||p.packaging),lower(term))>0)
 ), page as (select * from matches order by name,id limit least(500,greatest(1,lim)) offset greatest(pg,0)*least(500,greatest(1,lim)))
 select jsonb_build_object('count',(select count(*) from matches),'rows',coalesce((select jsonb_agg(page) from page),'[]'))
$$;
create function public.sbo_import(org uuid, mode text, batch jsonb, preview boolean)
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
revoke all on function public.sbo_search,public.sbo_import from public,anon;
grant execute on function public.sbo_search,public.sbo_import to authenticated;

create function public.sbo_shop_page(token text,term text,pg int,subset uuid[],basket uuid[])
returns jsonb language plpgsql stable set search_path='' as $$
declare org uuid; customer uuid;
begin
 select s.organization_id,s.client_id into strict org,customer
 from sbo_private.sbo_customer_sessions s
 join public.sbo_clients c on c.organization_id=s.organization_id and c.id=s.client_id
 join public.sbo_organizations o on o.id=s.organization_id
 where s.token_digest=decode(token,'hex') and s.revoked_at is null and s.expires_at>now() and c.active and o.active;
 if cardinality(basket)>200 or cardinality(subset)>5000 then raise exception 'too many items'; end if;
 return (with catalog as materialized (select * from sbo_private.sbo_catalog(org,customer)),
 matches as (select * from catalog p where (subset is null or p.id=any(subset))
 and (term='' or strpos(lower(p.name||' '||p.sku||' '||p.category),lower(term))>0)),
 page as (select * from matches order by array_position(subset,id),category,name,id limit 12 offset greatest(0,pg)*12)
 select jsonb_build_object('scope',md5(org::text||customer::text),'count',(select count(*) from matches),
 'rows',coalesce((select jsonb_agg(page) from page),'[]'),
 'basket',coalesce((select jsonb_agg(p) from catalog p where p.id=any(basket)),'[]')));
end $$;
revoke all on function public.sbo_shop_page from public,anon,authenticated;
grant execute on function public.sbo_shop_page to service_role;
create or replace function public.sbo_portal(token text, request_key uuid default null, items jsonb default null)
returns jsonb language plpgsql set search_path='' as $$
declare org uuid; customer uuid; oid uuid; old_cart jsonb; snapshots jsonb; amount numeric; taxes numeric; changed boolean; buyer text;
begin
 select s.organization_id,s.client_id,c.name into strict org,customer,buyer
 from sbo_private.sbo_customer_sessions s
 join public.sbo_clients c on c.organization_id=s.organization_id and c.id=s.client_id
 join public.sbo_organizations o on o.id=s.organization_id
 where s.token_digest=decode(token,'hex') and s.revoked_at is null and s.expires_at>now() and c.active and o.active
 for share of s;
 if request_key is not null or items is not null then
 if request_key is null or items is null or jsonb_typeof(items)<>'array' or jsonb_array_length(items) not between 1 and 200
 or exists(select from jsonb_array_elements(items) i where jsonb_typeof(i)<>'object'
 or not (i ?& array['id','quantity','quote']) or i-'id'-'quantity'-'quote'<>'{}'::jsonb
 or jsonb_typeof(i->'quantity')<>'number' or i->>'quantity' !~ '^[1-9][0-9]{0,5}$')
 then raise exception 'invalid cart'; end if;
 perform pg_advisory_xact_lock(hashtextextended(org::text||customer::text||request_key::text,0));
 select id,cart into oid,old_cart from public.sbo_orders
 where organization_id=org and client_id=customer and request_id=request_key;
 if found then
 if old_cart<>items then raise exception 'key conflict'; end if;
 return to_jsonb(oid);
 end if;
 -- All rows priced under one statement snapshot. Reject any unmatched item.
 select jsonb_agg(to_jsonb(p)||jsonb_build_object('quantity',q.quantity)),sum(p.price*q.quantity),
 sum(round(p.price*q.quantity*p.vat/100,2)),bool_or(p.quote is distinct from q.quote)
 into snapshots,amount,taxes,changed from jsonb_to_recordset(items) q(id uuid,quantity int,quote text)
 join sbo_private.sbo_catalog(org,customer) p on p.id=q.id
 where q.quantity between p.min_qty and 100000 and q.quantity%p.multiple=0
 having count(distinct p.id)=jsonb_array_length(items);
 if snapshots is null then raise exception 'invalid items'; end if;
 if changed then return jsonb_build_object('changed',true); end if;
 insert into public.sbo_orders(organization_id,client_id,request_id,cart,client_name,net,tax,total)
 values(org,customer,request_key,items,buyer,amount,taxes,amount+taxes) returning id into oid;
 insert into public.sbo_lines(organization_id,order_id,product_id,name,packaging,quantity,unit_price,sku,unit,vat,on_request)
 select org,oid,p.id,p.name,p.packaging,p.quantity,p.price,p.sku,p.unit,p.vat,p.on_request
 from jsonb_to_recordset(snapshots) p(id uuid,name text,packaging text,quantity int,price numeric,sku text,unit text,vat numeric,on_request boolean);
 return to_jsonb(oid);
 end if;
 return (select jsonb_build_object('name',o.name,'color',o.brand_color,'buyer',buyer,'logo_url',o.logo_url,'scope',md5(org::text||customer::text),
 'products',coalesce((select jsonb_agg(p) from (select * from sbo_private.sbo_catalog(org,customer) order by category,name,id limit 12) p),'[]'),
 'orders',coalesce((select jsonb_agg(jsonb_build_object('id',h.id,'created_at',h.created_at,'status',h.status,
 'cancellation_reason',h.cancellation_reason,'net',h.net,'tax',h.tax,'client_name',h.client_name,'request_id',h.request_id,'total',h.total,'lines',(select jsonb_agg(l) from public.sbo_lines l where l.organization_id=org and l.order_id=h.id))
 order by h.created_at desc) from public.sbo_orders h where h.organization_id=org and h.client_id=customer),'[]'))
 from public.sbo_organizations o where o.id=org);
end $$;
notify pgrst,'reload schema';
commit;
