-- SBO 2.2 review draft. Apply only on isolated local stack after review.sql.
begin;
-- Agents may read only orders belonging to currently assigned customers.
alter policy sbo_read on public.sbo_orders using (
 sbo_private.sbo_role(organization_id) in ('owner','admin','staff')
 or (sbo_private.sbo_role(organization_id)='agent' and exists(
 select 1 from public.sbo_clients c where c.organization_id=sbo_orders.organization_id
 and c.id=sbo_orders.client_id and c.agent_id=(select auth.uid())
 )));
alter policy sbo_read on public.sbo_lines using (
 sbo_private.sbo_role(organization_id) in ('owner','admin','staff')
 or (sbo_private.sbo_role(organization_id)='agent' and exists(
 select 1 from public.sbo_orders h where h.organization_id=sbo_lines.organization_id and h.id=sbo_lines.order_id
 )));
-- Use the established private price engine; explicitly authorize the current session and assignment.
create function public.sbo_agent_catalog(org uuid, customer uuid, term text, pg int)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if sbo_private.sbo_role(org) is distinct from 'agent' or not exists(
 select 1 from public.sbo_clients c where c.organization_id=org and c.id=customer
 and c.agent_id=sbo_private.sbo_identity() and c.active
 ) then raise exception 'not authorized'; end if;
 return (with matches as (select p.* from sbo_private.sbo_catalog(org,customer) p
 where strpos(lower(p.name||' '||p.sku||' '||p.category),lower(left(coalesce(term,''),120)))>0),
 page as (select * from matches order by category,name,id limit 12 offset greatest(0,least(coalesce(pg,0),100000))*12)
 select jsonb_build_object('count',(select count(*) from matches),'rows',coalesce((select jsonb_agg(page) from page),'[]')));
end $$;
revoke all on function public.sbo_agent_catalog(uuid,uuid,text,int) from public,anon,authenticated,service_role;
grant execute on function public.sbo_agent_catalog(uuid,uuid,text,int) to authenticated;
-- Allocate numbers under a per-company row lock, with a unique database constraint.
alter table public.sbo_orders add column order_number bigint;
with numbered as (select organization_id,id,row_number() over(partition by organization_id order by created_at,id) as n from public.sbo_orders)
update public.sbo_orders h set order_number=n.n from numbered n where h.organization_id=n.organization_id and h.id=n.id;
alter table public.sbo_orders alter column order_number set not null, add constraint sbo_order_number_unique unique(organization_id,order_number);
create table sbo_private.sbo_order_counters (
 organization_id uuid primary key references public.sbo_organizations(id) on delete cascade, last_number bigint not null check(last_number>=0)
);
alter table sbo_private.sbo_order_counters enable row level security;
revoke all on sbo_private.sbo_order_counters from public,anon,authenticated,service_role;
insert into sbo_private.sbo_order_counters select organization_id,max(order_number) from public.sbo_orders group by organization_id;
create function sbo_private.sbo_number_order() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into sbo_private.sbo_order_counters as c(organization_id,last_number) values(new.organization_id,1)
 on conflict(organization_id) do update set last_number=c.last_number+1 returning last_number into new.order_number;
 return new;
end $$;
revoke all on function sbo_private.sbo_number_order() from public,anon,authenticated,service_role;
create trigger sbo_number_order before insert on public.sbo_orders for each row execute function sbo_private.sbo_number_order();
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
 'orders',coalesce((select jsonb_agg(jsonb_build_object('id',h.id,'order_number',h.order_number,'created_at',h.created_at,'status',h.status,
 'cancellation_reason',h.cancellation_reason,'net',h.net,'tax',h.tax,'client_name',h.client_name,'request_id',h.request_id,'total',h.total,'lines',(select jsonb_agg(l) from public.sbo_lines l where l.organization_id=org and l.order_id=h.id))
 order by h.created_at desc) from public.sbo_orders h where h.organization_id=org and h.client_id=customer),'[]'))
 from public.sbo_organizations o where o.id=org);
end $$;

-- Return category paths scoped to the current customer, independent of pagination.
create function public.sbo_shop_categories(token text) returns jsonb language plpgsql stable set search_path='' as $$
declare org uuid; customer uuid;
begin
 select s.organization_id,s.client_id into strict org,customer
 from sbo_private.sbo_customer_sessions s
 join public.sbo_clients c on c.organization_id=s.organization_id and c.id=s.client_id
 join public.sbo_organizations o on o.id=s.organization_id
 where s.token_digest=decode(token,'hex') and s.revoked_at is null and s.expires_at>now() and c.active and o.active;
 return (select coalesce(jsonb_agg(category order by category),'[]') from (select distinct p.category from sbo_private.sbo_catalog(org,customer) p) paths);
end $$;
revoke all on function public.sbo_shop_categories(text) from public,anon,authenticated;
grant execute on function public.sbo_shop_categories(text) to service_role;
-- Exact subtree filtering, preserving basket and subset behaviour.
create or replace function public.sbo_shop_page(token text,term text,pg int,subset uuid[],basket uuid[],category_path text)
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
 and (coalesce(category_path,'')='' or p.category=category_path or starts_with(p.category,category_path||' / '))
 and (term='' or strpos(lower(p.name||' '||p.sku||' '||p.category),lower(term))>0)),
 page as (select * from matches order by array_position(subset,id),category,name,id limit 12 offset greatest(0,least(pg,100000))*12)
 select jsonb_build_object('scope',md5(org::text||customer::text),'count',(select count(*) from matches),
 'rows',coalesce((select jsonb_agg(page) from page),'[]'),
 'basket',coalesce((select jsonb_agg(p) from catalog p where p.id=any(basket)),'[]')));
end $$;
revoke all on function public.sbo_shop_page(text,text,int,uuid[],uuid[],text) from public,anon,authenticated;
grant execute on function public.sbo_shop_page(text,text,int,uuid[],uuid[],text) to service_role;
-- The existing customer portal remains server-only; CREATE OR REPLACE preserves its grants.
notify pgrst,'reload schema';
commit;
