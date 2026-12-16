-- Local stack only. Synthetic rows, authenticated RLS and rollback.
begin;
set local plpgsql.check_asserts=on;
do $test$
declare
 org uuid:=gen_random_uuid(); outsider uuid:=gen_random_uuid();
 actor uuid:=gen_random_uuid(); sid uuid:=gen_random_uuid(); cats uuid[]; foreign_cat uuid:=gen_random_uuid();
 items jsonb; check_rows jsonb; invalid jsonb; started timestamptz;
 n int; chunk int; action text; part jsonb; max_ms numeric; tick timestamptz;
begin
 insert into auth.users(id,email_confirmed_at) values(actor,now());
 insert into auth.sessions(id,user_id,created_at) values(sid,actor,now());
 insert into public.sbo_organizations(id,slug,name) values(org,org::text,'Sample'),(outsider,outsider::text,'Other');
 insert into public.sbo_memberships(organization_id,user_id,role) values(org,actor,'admin');
 insert into public.sbo_categories(organization_id,id,name) values(outsider,foreign_cat,'Other');
 with added as (insert into public.sbo_categories(organization_id,name)
  select org,'Family '||i from generate_series(1,15) i returning id) select array_agg(id) into cats from added;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',actor,'session_id',sid,'amr','[{"method":"password"}]'::jsonb)::text,true);
 set local role authenticated;
 foreach n in array array[100,500] loop
   select jsonb_agg(jsonb_build_object('sku','TEST-'||n||'-'||i,'name','Sample '||i,'category_id',cats[1+i%15],
   'packaging','Box','unit','pz','min_qty',1,'multiple',1,'base_price',1.50,'vat',22,'available',true,'on_request',false) order by i)
   into items from generate_series(1,n) i;
   started:=clock_timestamp();
   check_rows:=public.sbo_import(org,'insert',items,true);
   assert jsonb_array_length(check_rows)=n and check_rows->0->>'error'='';
   raise notice '% preview ms %',n,round(extract(epoch from clock_timestamp()-started)*1000,1);
   foreach action in array array['insert','update'] loop
     if action='update' then
       select jsonb_agg(x||'{"base_price":2.25}'::jsonb) into items from jsonb_array_elements(items) x;
     end if;
     started:=clock_timestamp(); max_ms:=0;
     for chunk in 0..(n-1)/25 loop
       select jsonb_agg(items->i) into part from generate_series(chunk*25,least(chunk*25+24,n-1)) i;
       tick:=clock_timestamp();
       assert (public.sbo_import(org,action,part,false)->>'processed')::int=jsonb_array_length(part);
       max_ms:=greatest(max_ms,extract(epoch from clock_timestamp()-tick)*1000);
     end loop;
     raise notice '% % ms %, slowest batch ms %',n,action,round(extract(epoch from clock_timestamp()-started)*1000,1),round(max_ms,1);
     assert (select count(*)=n from public.sbo_products where organization_id=org and sku like 'TEST-'||n||'-%' and base_price=case action when 'insert' then 1.50 else 2.25 end);
   end loop;
   assert public.sbo_import(org,'insert',items,true)->0->>'error'='sku';
   begin perform public.sbo_import(org,'insert',part,false); raise exception 'duplicate accepted';
   exception when unique_violation or raise_exception then assert sqlerrm<>'duplicate accepted'; end;
 end loop;
 invalid:=jsonb_build_array(jsonb_set(items->0,'{base_price}','99'),jsonb_set(items->1,'{sku}','"missing"'));
 begin perform public.sbo_import(org,'update',invalid,false);raise exception 'missing accepted';
 exception when no_data_found then null;end;
 invalid:=jsonb_set(invalid,'{1,sku}',to_jsonb('  '||lower(items->0->>'sku')||'  '));
 assert public.sbo_import(org,'update',invalid,true)->0->>'error'='sku';
 begin perform public.sbo_import(org,'update',invalid,false);raise exception 'duplicate update accepted';
 exception when no_data_found then null;end;
 assert not exists(select from public.sbo_products where base_price=99);
 invalid:=jsonb_build_array(items->0,jsonb_set(items->1,'{category_id}',to_jsonb(foreign_cat)));
 assert public.sbo_import(org,'update',invalid,true)->1->>'error'='category_id';
 begin perform public.sbo_import(org,'update',jsonb_set(invalid,'{0,base_price}','99'),false);raise exception 'foreign category accepted';
 exception when foreign_key_violation or raise_exception then assert sqlerrm<>'foreign category accepted';end;
 assert not exists(select from public.sbo_products where base_price=99);
 begin perform public.sbo_import(outsider,'insert',part,false);raise exception 'foreign company accepted';
 exception when insufficient_privilege or raise_exception then assert sqlerrm<>'foreign company accepted';end;
 reset role;
 update public.sbo_memberships set role='staff' where user_id=actor;
 set local role authenticated;
 begin perform public.sbo_import(org,'insert',part,true);raise exception 'staff accepted';
 exception when insufficient_privilege or raise_exception then assert sqlerrm<>'staff accepted';end;
 assert (select count(*)=600 from public.sbo_products where organization_id=org);
 begin perform public.sbo_import(org,'update',part,false);raise exception 'staff write accepted';
 exception when insufficient_privilege then null; end;
 update public.sbo_products set base_price=99 where organization_id=org;
 assert not found;
 reset role;
 update public.sbo_memberships set active=false where user_id=actor;
 set local role authenticated;
 assert not exists(select from public.sbo_products where organization_id=org);
 reset role;
 raise notice 'Import checks OK';
end
$test$;
rollback;
