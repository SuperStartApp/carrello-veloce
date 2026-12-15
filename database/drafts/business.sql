-- Local only. Apply once after foundation.sql. All writes scoped to SBO.
begin;
alter table public.sbo_organizations add column demo boolean not null default false,
 add constraint sbo_logo check (logo_url is null or logo_url ~ '^https://[^[:space:]]+$');
grant insert,update(name,slug,brand_color,logo_url,active,demo) on public.sbo_organizations to service_role;
grant insert,update(role,active) on public.sbo_memberships to service_role;

alter table public.sbo_products
 add column sku text not null default gen_random_uuid()::text check(length(btrim(sku)) between 1 and 80),
 add column unit text not null default 'pz' check(btrim(unit)<>''),
 add column image_url text check(image_url ~ '^https://[^[:space:]]+$'),
 add column image_path text,
 add column multiple int not null default 1 check(multiple between 1 and 100000),
 add column vat numeric(5,2) not null default 0 check(vat between 0 and 100),
 add column on_request boolean not null default false,
 add constraint sbo_availability check(available or not on_request),
 add constraint sbo_possible_qty check(((min_qty+multiple-1)/multiple)*multiple<=100000);
update public.sbo_products set multiple=min_qty;
create unique index sbo_sku on public.sbo_products(organization_id,lower(btrim(sku)));
grant update(sku,unit,image_url,multiple,vat,on_request) on public.sbo_products to authenticated;

alter table public.sbo_clients add column email text,add column phone text,add column address text,
 add column contact text,add column agent_id uuid,
 add foreign key(organization_id,agent_id) references public.sbo_memberships;
create index sbo_agents on public.sbo_clients(organization_id,agent_id);
grant update(email,phone,address,contact,agent_id) on public.sbo_clients to authenticated;
create function sbo_private.sbo_assign() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.agent_id is not null and not exists(select from public.sbo_memberships
 where organization_id=new.organization_id and user_id=new.agent_id and active and role='agent')
 then raise exception 'invalid agent'; end if;
 return new;
end $$;
create trigger sbo_assign before insert or update of agent_id on public.sbo_clients
 for each row execute function sbo_private.sbo_assign();
alter policy sbo_read on public.sbo_clients
 using(sbo_private.sbo_role(organization_id) in ('owner','admin','staff')
 or (agent_id=(select auth.uid()) and sbo_private.sbo_role(organization_id)='agent'));

-- Keep at least one active owner after onboarding. Serialize changes per company.
create function sbo_private.sbo_team_guard() returns trigger language plpgsql security definer set search_path='' as $$
begin
 perform pg_advisory_xact_lock(hashtextextended(old.organization_id::text,1));
 if old.role='owner' and old.active and (new.role<>'owner' or not new.active)
 and not exists(select from public.sbo_memberships where organization_id=old.organization_id
 and user_id<>old.user_id and role='owner' and active) then raise exception 'last owner'; end if;
 if old.role='agent' and (not new.active or new.role<>'agent') then
 update public.sbo_clients set agent_id=null where organization_id=old.organization_id and agent_id=old.user_id;
 end if;
 return new;
end $$;
create trigger sbo_team_guard before update on public.sbo_memberships for each row execute function sbo_private.sbo_team_guard();

alter table public.sbo_orders drop constraint sbo_orders_status_check,
 add column tax numeric(20,2) not null default 0,
 add column net numeric(20,2) not null default 0;
update public.sbo_orders set net=total,status=case when status='processed' then 'confirmed' else status end;
alter table public.sbo_orders add constraint sbo_totals check(net>=0 and tax>=0 and total=net+tax),
 add constraint sbo_states check(status in ('submitted','confirmed','preparing','delivered','cancelled'));
alter table public.sbo_lines add column sku text, add column unit text,
 add column vat numeric(5,2) not null default 0 check(vat between 0 and 100),
 add column tax numeric(18,2) generated always as (round(unit_price*quantity*vat/100,2)) stored,
 add column on_request boolean not null default false;
create function sbo_private.sbo_transition() returns trigger language plpgsql set search_path='' as $$
begin
 if not ((old.status='submitted' and new.status in ('confirmed','cancelled'))
 or (old.status='confirmed' and new.status in ('preparing','cancelled'))
 or (old.status='preparing' and new.status in ('delivered','cancelled')))
 then raise exception 'invalid transition'; end if;
 return new;
end $$;
create trigger sbo_transition before update of status on public.sbo_orders
 for each row execute function sbo_private.sbo_transition();

create table sbo_private.sbo_mail (
 organization_id uuid,order_id uuid,event text,recipient text,created_at timestamptz not null default now(),
 simulated_at timestamptz,primary key(organization_id,order_id,event),
 foreign key(organization_id,order_id) references public.sbo_orders on delete cascade
);
alter table sbo_private.sbo_mail enable row level security;
revoke all on sbo_private.sbo_mail from public,anon,authenticated;
grant select,update(simulated_at) on sbo_private.sbo_mail to service_role;
create function sbo_private.sbo_enqueue() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into sbo_private.sbo_mail(organization_id,order_id,event,recipient)
 select new.organization_id,new.id,new.status,c.email from public.sbo_clients c
 where c.organization_id=new.organization_id and c.id=new.client_id on conflict do nothing;
 return new;
end $$;
create trigger sbo_enqueue after insert or update of status on public.sbo_orders
 for each row execute function sbo_private.sbo_enqueue();
create function public.sbo_simulate(org uuid) returns jsonb language sql set search_path='' as $$
 with batch as (
 select * from sbo_private.sbo_mail where organization_id=org and simulated_at is null
 order by created_at limit 50 for update skip locked
 ), done as (
 update sbo_private.sbo_mail m set simulated_at=now() from batch b
 where (m.organization_id,m.order_id,m.event)=(b.organization_id,b.order_id,b.event)
 returning m.order_id,m.event,m.recipient
 ) select coalesce(jsonb_agg(done),'[]') from done
$$;
revoke all on function public.sbo_simulate from public,anon,authenticated;
grant execute on function public.sbo_simulate to service_role;

create function sbo_private.sbo_pause() returns trigger language plpgsql security definer set search_path='' as $$
begin
 update sbo_private.sbo_customer_sessions set revoked_at=now() where organization_id=new.id and revoked_at is null;
 return new;
end $$;
create trigger sbo_pause after update of active on public.sbo_organizations
 for each row when(not new.active) execute function sbo_private.sbo_pause();
revoke all on function sbo_private.sbo_pause,sbo_private.sbo_enqueue,sbo_private.sbo_transition,
 sbo_private.sbo_assign,sbo_private.sbo_team_guard from public,anon,authenticated;

drop function sbo_private.sbo_catalog(uuid,uuid);
create function sbo_private.sbo_catalog(org uuid,customer uuid)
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
 select priced.*,md5(jsonb_build_array(org,customer,priced.id,priced.price,priced.vat,priced.packaging,priced.unit,priced.on_request,priced.sku)::text) from (
 select p.id,p.name,p.packaging,p.min_qty,t.path,
 coalesce(x.price,round(p.base_price*(1-coalesce(t.discount,0)/100)*(1-c.discount/100),2)) as price,p.sku,p.unit,p.multiple,p.vat,p.on_request,p.image_url
 from public.sbo_products p join tree t on t.id=p.category_id
 join public.sbo_clients c on c.organization_id=org and c.id=customer
 left join public.sbo_prices x on x.organization_id=org and x.client_id=customer and x.product_id=p.id
 where p.organization_id=org and p.available order by t.position,t.path,p.name) priced
$$;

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
 'products',coalesce((select jsonb_agg(p) from sbo_private.sbo_catalog(org,customer) p),'[]'),
 'orders',coalesce((select jsonb_agg(jsonb_build_object('id',h.id,'created_at',h.created_at,'status',h.status,
 'net',h.net,'tax',h.tax,'client_name',h.client_name,'request_id',h.request_id,'total',h.total,'lines',(select jsonb_agg(l) from public.sbo_lines l where l.organization_id=org and l.order_id=h.id))
 order by h.created_at desc) from public.sbo_orders h where h.organization_id=org and h.client_id=customer),'[]'))
 from public.sbo_organizations o where o.id=org);
end $$;
revoke all on function sbo_private.sbo_catalog from public,anon,authenticated;
grant execute on function sbo_private.sbo_catalog to service_role;
-- Supabase Auth calls this hook only on the dedicated local stack.
create or replace function sbo_private.sbo_password_check(event jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 bucket_id text:=encode(extensions.digest('password:'||(event->>'user_id')::uuid::text,'sha256'),'hex');
begin
 perform pg_advisory_xact_lock(hashtextextended(bucket_id,2));
 if exists(select from sbo_private.sbo_attempts where bucket=bucket_id
 and started>now()-interval '15 minutes' and attempts>=5) then
 return jsonb_build_object('decision','reject','message','Sign-in temporarily unavailable','should_logout_user',false);
 end if;
 perform public.sbo_attempt(bucket_id,(event->>'valid')::boolean);
 return jsonb_build_object('decision','continue');
end $$;
revoke all on function sbo_private.sbo_password_check from public,anon,authenticated,service_role;
grant usage on schema sbo_private to supabase_auth_admin;
grant execute on function sbo_private.sbo_password_check to supabase_auth_admin;
notify pgrst,'reload schema';
commit;
