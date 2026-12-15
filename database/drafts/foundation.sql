-- REVIEW DRAFT ONLY. Never apply to shared production before isolated tests.
-- Assumes Supabase auth.users/auth.uid(), existing anon/authenticated roles.
begin;
create schema sbo_private;
revoke all on schema sbo_private from public, anon, authenticated;

create table public.sbo_organizations (
 id uuid primary key default gen_random_uuid(),
 slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
 name text not null check (length(btrim(name)) between 1 and 200),
 active boolean not null default true,
 logo_url text,
 brand_color text not null default '#C51E2D' check (brand_color ~ '^#[0-9A-Fa-f]{6}$'),
 created_at timestamptz not null default now()
);
create table public.sbo_memberships (
 organization_id uuid not null references public.sbo_organizations(id),
 user_id uuid not null references auth.users(id) on delete cascade,
 role text not null check (role in ('owner','admin','staff','agent')),
 active boolean not null default true,
 created_at timestamptz not null default now(),
 primary key (organization_id,user_id)
);
create index sbo_memberships_user_idx on public.sbo_memberships(user_id, organization_id) where active;
create table public.sbo_clients (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.sbo_organizations(id),
 name text not null check (length(btrim(name)) between 1 and 200),
 active boolean not null default true,
 created_at timestamptz not null default now(),
 unique (organization_id,id)
);
create index sbo_clients_org_idx on public.sbo_clients(organization_id);
create table sbo_private.sbo_customer_credentials (
 organization_id uuid not null,
 client_id uuid not null,
 link_digest bytea not null unique check (octet_length(link_digest)=32),
 pin_hash text not null check (length(pin_hash)>30),
 failed_attempts integer not null default 0 check (failed_attempts>=0),
 blocked_until timestamptz,
 updated_at timestamptz not null default now(),
 primary key (organization_id,client_id),
 foreign key (organization_id,client_id) references public.sbo_clients(organization_id,id)
);
create table sbo_private.sbo_customer_sessions (
 token_digest bytea primary key check (octet_length(token_digest)=32),
 organization_id uuid not null,
 client_id uuid not null,
 created_at timestamptz not null default now(),
 expires_at timestamptz not null,
 revoked_at timestamptz,
 check (expires_at>created_at),
 foreign key (organization_id,client_id) references sbo_private.sbo_customer_credentials(organization_id,client_id)
);
create index sbo_customer_sessions_client_idx on sbo_private.sbo_customer_sessions(organization_id,client_id);
create table public.sbo_profiles (
 user_id uuid primary key references auth.users on delete cascade,
 display_name text not null check (btrim(display_name)<>''),
 locale text not null default 'it' check(locale in ('it','en'))
);
create table public.sbo_categories (
 organization_id uuid references public.sbo_organizations,
 id uuid default gen_random_uuid(), parent_id uuid,
 name text not null check(btrim(name)<>''), position integer not null default 0,
 primary key(organization_id,id),
 foreign key(organization_id,parent_id) references public.sbo_categories
);
create index sbo_tree on public.sbo_categories(organization_id,parent_id);
-- Parent is immutable for API users. Also reject cycles in bulk inserts.
create function sbo_private.sbo_tree_check() returns trigger language plpgsql set search_path='' as $$
begin
 if exists(with recursive path(id) as (
 select new.parent_id union select c.parent_id from public.sbo_categories c
 join path p on c.id=p.id where c.organization_id=new.organization_id
 ) select from path where id=new.id) then raise exception 'cycle'; end if;
 return new;
end $$;
create trigger sbo_tree_check after insert or update on public.sbo_categories
 for each row execute function sbo_private.sbo_tree_check();

create table public.sbo_products (
 organization_id uuid references public.sbo_organizations,
 id uuid default gen_random_uuid(), category_id uuid not null,
 name text not null check(btrim(name)<>''), packaging text not null check(btrim(packaging)<>''),
 min_qty integer not null default 1 check(min_qty between 1 and 100000),
 available boolean not null default true,
 base_price numeric(12,2) not null check(base_price between 0 and 9999999999.99),
 primary key(organization_id,id),
 foreign key(organization_id,category_id) references public.sbo_categories
);
create index sbo_products_category on public.sbo_products(organization_id,category_id);
create table public.sbo_price_lists (
 organization_id uuid references public.sbo_organizations,
 id uuid default gen_random_uuid(), name text not null check(btrim(name)<>''),
 primary key(organization_id,id), unique(organization_id,name)
);
alter table public.sbo_clients add column list_id uuid,
 add column discount numeric(5,2) not null default 0 check(discount between 0 and 100),
 add foreign key(organization_id,list_id) references public.sbo_price_lists;
create index sbo_clients_list on public.sbo_clients(organization_id,list_id);
create table public.sbo_discounts (
 organization_id uuid, list_id uuid, category_id uuid,
 discount numeric(5,2) not null check(discount between 0 and 100),
 primary key(organization_id,list_id,category_id),
 foreign key(organization_id,list_id) references public.sbo_price_lists,
 foreign key(organization_id,category_id) references public.sbo_categories
);
create table public.sbo_prices (
 organization_id uuid, client_id uuid, product_id uuid,
 price numeric(12,2) not null check(price between 0 and 9999999999.99),
 primary key(organization_id,client_id,product_id),
 foreign key(organization_id,client_id) references public.sbo_clients(organization_id,id),
 foreign key(organization_id,product_id) references public.sbo_products
);
create table public.sbo_orders (
 organization_id uuid, id uuid default gen_random_uuid(), client_id uuid not null,
 request_id uuid not null, cart jsonb not null, client_name text not null,
 created_at timestamptz not null default now(), total numeric(20,2) not null check(total>=0),
 status text not null default 'submitted' check(status in ('submitted','processed','delivered')),
 primary key(organization_id,id),unique(organization_id,client_id,request_id),
 foreign key(organization_id,client_id) references public.sbo_clients(organization_id,id)
);
create index sbo_history on public.sbo_orders(organization_id,client_id,created_at desc);
create table public.sbo_lines (
 organization_id uuid, order_id uuid, product_id uuid,
 name text not null, packaging text not null,
 quantity integer not null check(quantity between 1 and 100000),
 unit_price numeric(12,2) not null check(unit_price>=0),
 subtotal numeric(18,2) generated always as (quantity*unit_price) stored,
 primary key(organization_id,order_id,product_id),
 foreign key(organization_id,order_id) references public.sbo_orders,
 foreign key(organization_id,product_id) references public.sbo_products
);

create table public.sbo_operators (
 user_id uuid primary key references auth.users on delete cascade,
 active boolean not null default true
);
alter table public.sbo_operators enable row level security;
revoke all on public.sbo_operators from public,anon,authenticated,service_role;
grant select on public.sbo_operators to authenticated;

create function sbo_private.sbo_identity() returns uuid language sql stable security definer set search_path='' as $$
 select s.user_id from auth.sessions s join auth.users u on u.id=s.user_id
 where s.user_id=auth.uid() and s.id=(auth.jwt()->>'session_id')::uuid
 and u.email_confirmed_at is not null and s.created_at>now()-interval '30 days'
 and (s.not_after is null or s.not_after>now()) and (u.banned_until is null or u.banned_until<=now())
$$;
revoke all on function sbo_private.sbo_identity from public,anon;
grant execute on function sbo_private.sbo_identity to authenticated;
create policy sbo_operator_self on public.sbo_operators for select to authenticated
 using(active and user_id=(select sbo_private.sbo_identity()));

create or replace function sbo_private.sbo_role(org uuid) returns text language sql stable security definer set search_path='' as $$
 select m.role from public.sbo_memberships m join public.sbo_organizations o on o.id=m.organization_id
 where m.user_id=sbo_private.sbo_identity() and m.organization_id=org and m.active and o.active
$$;

-- Per-account fixed windows stored across app restarts. Only digests are retained.
create table sbo_private.sbo_attempts (
 bucket text primary key check(bucket ~ '^[0-9a-f]{64}$'),
 started timestamptz not null default now(), attempts int not null default 1
);
alter table sbo_private.sbo_attempts enable row level security;
revoke all on sbo_private.sbo_attempts from public,anon,authenticated;
grant select,insert,update,delete on sbo_private.sbo_attempts to service_role;
create index sbo_attempts_time on sbo_private.sbo_attempts(started);
create function public.sbo_attempt(key_hash text, clear_bucket boolean default false)
returns boolean language plpgsql set search_path='' as $$
declare n int;
begin
 if clear_bucket then
 delete from sbo_private.sbo_attempts where bucket=key_hash;
 return true;
 end if;
 delete from sbo_private.sbo_attempts where started<now()-interval '15 minutes';
 insert into sbo_private.sbo_attempts as a(bucket) values(key_hash)
 on conflict(bucket) do update set attempts=least(a.attempts+1,6)
 returning attempts into n;
 return n<=5;
end $$;
revoke all on function public.sbo_attempt from public,anon,authenticated;
grant execute on function public.sbo_attempt to service_role;

grant usage on schema sbo_private to authenticated,service_role;
do $$
declare t text;
begin
 foreach t in array array['sbo_profiles','sbo_memberships','sbo_organizations','sbo_clients','sbo_categories',
 'sbo_products','sbo_price_lists','sbo_discounts','sbo_prices','sbo_orders','sbo_lines'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from public,anon,authenticated,service_role',t);
 execute format('grant select on public.%I to authenticated,service_role',t);
 if t not in ('sbo_profiles','sbo_memberships','sbo_organizations') then
 execute format('create policy sbo_read on public.%I for select to authenticated using
 (sbo_private.sbo_role(organization_id) in (''owner'',''admin'',''staff''))',t);
 if t not in ('sbo_orders','sbo_lines') then
 execute format('grant insert on public.%I to authenticated',t);
 execute format('create policy sbo_add on public.%I for insert to authenticated
 with check (sbo_private.sbo_role(organization_id) in (''owner'',''admin''))',t);
 if t in ('sbo_prices','sbo_discounts') then
 execute format('create policy sbo_remove on public.%I for delete to authenticated
 using (sbo_private.sbo_role(organization_id) in (''owner'',''admin''))',t);
 end if;
 execute format('create policy sbo_manage on public.%I for update to authenticated
 using (sbo_private.sbo_role(organization_id) in (''owner'',''admin''))
 with check (sbo_private.sbo_role(organization_id) in (''owner'',''admin''))',t);
 end if;
 end if;
 end loop;
end $$;
create policy sbo_self on public.sbo_profiles for all to authenticated
 using(user_id=(select sbo_private.sbo_identity())) with check(user_id=(select sbo_private.sbo_identity()));
grant insert,update(display_name,locale) on public.sbo_profiles to authenticated;
create policy sbo_org on public.sbo_organizations for select to authenticated using(sbo_private.sbo_role(id) is not null);
create policy sbo_brand on public.sbo_organizations for update to authenticated
 using(sbo_private.sbo_role(id)='owner') with check(sbo_private.sbo_role(id)='owner');
grant update(name,brand_color,logo_url) on public.sbo_organizations to authenticated;
create policy sbo_team on public.sbo_memberships for select to authenticated
 using(sbo_private.sbo_role(organization_id)='owner' or (user_id=(select auth.uid()) and sbo_private.sbo_role(organization_id) is not null));
create policy sbo_add_team on public.sbo_memberships for insert to authenticated
 with check(sbo_private.sbo_role(organization_id)='owner' and user_id<>(select auth.uid()));
create policy sbo_manage_team on public.sbo_memberships for update to authenticated
 using(sbo_private.sbo_role(organization_id)='owner' and user_id<>(select auth.uid()))
 with check(sbo_private.sbo_role(organization_id)='owner' and user_id<>(select auth.uid()));
grant insert,update(role,active) on public.sbo_memberships to authenticated;
grant update(name,position) on public.sbo_categories to authenticated;
grant update(name,packaging,category_id,min_qty,base_price,available) on public.sbo_products to authenticated;
grant update(name,list_id,discount,active) on public.sbo_clients to authenticated;
grant update(name) on public.sbo_price_lists to authenticated;
grant update(discount),delete on public.sbo_discounts to authenticated;
grant update(price),delete on public.sbo_prices to authenticated;
grant update(status) on public.sbo_orders to authenticated;
create policy sbo_status on public.sbo_orders for update to authenticated
 using(sbo_private.sbo_role(organization_id) in ('owner','admin','staff'))
 with check(sbo_private.sbo_role(organization_id) in ('owner','admin','staff'));
grant insert on public.sbo_orders,public.sbo_lines to service_role;
alter table sbo_private.sbo_customer_credentials enable row level security;
alter table sbo_private.sbo_customer_sessions enable row level security;
revoke all on all tables in schema sbo_private from public,anon,authenticated;
grant select,insert,update on all tables in schema sbo_private to service_role;

create function sbo_private.sbo_suspend() returns trigger language plpgsql security definer set search_path='' as $$
begin
 perform 1 from sbo_private.sbo_customer_credentials
 where organization_id=new.organization_id and client_id=new.id for update;
 update sbo_private.sbo_customer_sessions set revoked_at=now()
 where organization_id=new.organization_id and client_id=new.id and revoked_at is null;
 return new;
end $$;
create trigger sbo_suspend after update of active on public.sbo_clients
 for each row when (not new.active) execute function sbo_private.sbo_suspend();

-- Only the local backend can submit credential digests or access a portal.
create function public.sbo_reset(org uuid, customer uuid, link text, pin text) returns void
language plpgsql set search_path='' as $$
begin
 if pin is null or pin !~ '^[0-9]{6}$' then raise exception 'invalid'; end if;
 if link is null then
 update sbo_private.sbo_customer_credentials
 set pin_hash=extensions.crypt(pin,extensions.gen_salt('bf',11)),
 failed_attempts=0,blocked_until=null,updated_at=now()
 where organization_id=org and client_id=customer
 and extensions.crypt(pin,pin_hash)<>pin_hash;
 if not found then raise exception 'new credentials required'; end if;
 else
 insert into sbo_private.sbo_customer_credentials(organization_id,client_id,link_digest,pin_hash)
 values(org,customer,decode(link,'hex'),extensions.crypt(pin,extensions.gen_salt('bf',11)))
 on conflict(organization_id,client_id) do update set link_digest=excluded.link_digest,
 pin_hash=excluded.pin_hash,failed_attempts=0,blocked_until=null,updated_at=now();
 end if;
 update sbo_private.sbo_customer_sessions set revoked_at=now()
 where organization_id=org and client_id=customer and revoked_at is null;
end $$;

create function public.sbo_login(link text,pin text,token text,remember boolean default false) returns boolean language plpgsql set search_path='' as $$
declare r sbo_private.sbo_customer_credentials;
begin
 select k.* into r from sbo_private.sbo_customer_credentials k
 join public.sbo_clients c on c.organization_id=k.organization_id and c.id=k.client_id
 join public.sbo_organizations o on o.id=k.organization_id
 where k.link_digest=decode(link,'hex') and c.active and o.active for update of k;
 if not found or r.blocked_until>now() then return false; end if;
 -- Recheck after waiting for a concurrent suspension on the credential lock.
 if not exists(select from public.sbo_clients where id=r.client_id and active) then return false; end if;
 if pin is null or pin !~ '^[0-9]{6}$' or extensions.crypt(pin,r.pin_hash) is distinct from r.pin_hash then
 update sbo_private.sbo_customer_credentials set failed_attempts=(failed_attempts+1)%5,
 blocked_until=case when failed_attempts>=4 then now()+interval '15 minutes' end
 where link_digest=r.link_digest;
 return false;
 end if;
 update sbo_private.sbo_customer_credentials set failed_attempts=0,blocked_until=null where link_digest=r.link_digest;
 insert into sbo_private.sbo_customer_sessions(token_digest,organization_id,client_id,expires_at)
 values(decode(token,'hex'),r.organization_id,r.client_id,now()+case when remember then interval '30 days' else interval '8 hours' end);
 return true;
end $$;
create function public.sbo_logout(token text) returns void language sql set search_path='' as $$
 update sbo_private.sbo_customer_sessions set revoked_at=now() where token_digest=decode(token,'hex')
$$;

create function sbo_private.sbo_catalog(org uuid,customer uuid)
returns table(id uuid,name text,packaging text,min_qty int,category text,price numeric)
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
 select p.id,p.name,p.packaging,p.min_qty,t.path,
 coalesce(x.price,round(p.base_price*(1-coalesce(t.discount,0)/100)*(1-c.discount/100),2))
 from public.sbo_products p join tree t on t.id=p.category_id
 join public.sbo_clients c on c.organization_id=org and c.id=customer
 left join public.sbo_prices x on x.organization_id=org and x.client_id=customer and x.product_id=p.id
 where p.organization_id=org and p.available order by t.position,t.path,p.name
$$;

create function public.sbo_portal(token text, request_key uuid default null, items jsonb default null)
returns jsonb language plpgsql set search_path='' as $$
declare org uuid; customer uuid; oid uuid; old_cart jsonb; snapshots jsonb; amount numeric; buyer text;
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
 or not (i ?& array['id','quantity']) or i-'id'-'quantity'<>'{}'::jsonb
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
 select jsonb_agg(to_jsonb(p)||jsonb_build_object('quantity',q.quantity)),sum(p.price*q.quantity)
 into snapshots,amount from jsonb_to_recordset(items) q(id uuid,quantity int)
 join sbo_private.sbo_catalog(org,customer) p on p.id=q.id
 where q.quantity between p.min_qty and 100000 and q.quantity%p.min_qty=0
 having count(distinct p.id)=jsonb_array_length(items);
 if snapshots is null then raise exception 'invalid items'; end if;
 insert into public.sbo_orders(organization_id,client_id,request_id,cart,client_name,total)
 values(org,customer,request_key,items,buyer,amount) returning id into oid;
 insert into public.sbo_lines(organization_id,order_id,product_id,name,packaging,quantity,unit_price)
 select org,oid,p.id,p.name,p.packaging,p.quantity,p.price
 from jsonb_to_recordset(snapshots) p(id uuid,name text,packaging text,quantity int,price numeric);
 return to_jsonb(oid);
 end if;
 return (select jsonb_build_object('name',o.name,'color',o.brand_color,'buyer',buyer,
 'products',coalesce((select jsonb_agg(p) from sbo_private.sbo_catalog(org,customer) p),'[]'),
 'orders',coalesce((select jsonb_agg(jsonb_build_object('id',h.id,'created_at',h.created_at,'status',h.status,
 'total',h.total,'lines',(select jsonb_agg(l) from public.sbo_lines l where l.organization_id=org and l.order_id=h.id))
 order by h.created_at desc) from public.sbo_orders h where h.organization_id=org and h.client_id=customer),'[]'))
 from public.sbo_organizations o where o.id=org);
end $$;
revoke all on all functions in schema sbo_private from public,anon,authenticated;
grant execute on function sbo_private.sbo_role,sbo_private.sbo_identity to authenticated;
grant execute on function sbo_private.sbo_catalog to service_role;
revoke all on function public.sbo_reset,public.sbo_login,public.sbo_logout,public.sbo_portal from public,anon,authenticated;
grant execute on function public.sbo_reset,public.sbo_login,public.sbo_logout,public.sbo_portal to service_role;
notify pgrst,'reload schema';
commit;
