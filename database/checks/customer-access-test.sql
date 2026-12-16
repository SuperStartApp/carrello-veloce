-- Local synthetic fixtures only. Run after the 3.0.1 function is installed.
begin;
set local plpgsql.check_asserts=on;
do $test$
declare
 org_a uuid:=gen_random_uuid(); org_b uuid:=gen_random_uuid();
 manager uuid:=gen_random_uuid(); other_user uuid:=gen_random_uuid();
 buyer uuid:=gen_random_uuid(); fresh uuid:=gen_random_uuid(); foreign_id uuid:=gen_random_uuid();
 link text:=encode(extensions.gen_random_bytes(32),'hex');
 session_key text:=encode(extensions.gen_random_bytes(32),'hex');
 before_credentials jsonb; before_sessions jsonb; answer jsonb;
begin
 insert into auth.users(id,email_confirmed_at) values(manager,now()),(other_user,now());
 insert into public.sbo_organizations(id,slug,name) values(org_a,org_a::text,'Example A'),(org_b,org_b::text,'Example B');
 insert into public.sbo_memberships(organization_id,user_id,role) values
 (org_a,manager,'admin'),(org_b,other_user,'owner'),(org_a,other_user,'agent');
 insert into public.sbo_clients(organization_id,id,name) values(org_a,buyer,'Historical'),(org_a,fresh,'New'),(org_b,foreign_id,'Other');
 perform public.sbo_reset(org_a,buyer,link,'123456');
 assert public.sbo_login(link,'123456',session_key,true);
 select to_jsonb(k) into strict before_credentials from sbo_private.sbo_customer_credentials k where client_id=buyer;
 select to_jsonb(s) into strict before_sessions from sbo_private.sbo_customer_sessions s where client_id=buyer;
 set local role anon;
 begin perform public.sbo_access_flags(org_a,manager,array[buyer]); raise exception 'anon allowed';
 exception when insufficient_privilege then null; end;
 set local role authenticated;
 begin perform public.sbo_access_flags(org_a,manager,array[buyer]); raise exception 'authenticated allowed';
 exception when insufficient_privilege then null; end;
 set local role service_role;
 answer:=public.sbo_access_flags(org_a,manager,array[buyer,buyer,fresh,foreign_id]);
 assert answer=jsonb_build_object(buyer,true,fresh,false);
 assert public.sbo_access_flags(org_b,manager,array[foreign_id])='{}';
 assert public.sbo_access_flags(org_a,other_user,array[buyer])='{}';
 assert public.sbo_access_flags(org_b,other_user,array[foreign_id])=jsonb_build_object(foreign_id,false);
 assert public.sbo_access_flags(org_a,manager,array[buyer],link)=jsonb_build_object(buyer,true);
 assert public.sbo_access_flags(org_a,manager,array[buyer],repeat('0',64))=jsonb_build_object(buyer,false);
 assert public.sbo_access_flags(org_a,manager,array[buyer,fresh],link)='{}';
 assert public.sbo_access_flags(org_a,manager,array[buyer],'bad')='{}';
 assert public.sbo_access_flags(org_a,manager,array_fill(buyer,array[501]))='{}';
 assert public.sbo_access_flags(org_a,manager,array_fill(buyer,array[500]))=jsonb_build_object(buyer,true);
 assert public.sbo_access_flags(org_a,manager,null)='{}';
 reset role;
 update public.sbo_memberships set role='staff' where user_id=manager;
 assert public.sbo_access_flags(org_a,manager,array[buyer])='{}';
 update public.sbo_memberships set role='admin',active=false where user_id=manager;
 assert public.sbo_access_flags(org_a,manager,array[buyer])='{}';
 update public.sbo_memberships set active=true where user_id=manager;
 insert into public.sbo_accounts(user_id,suspended) values(manager,true);
 assert public.sbo_access_flags(org_a,manager,array[buyer])='{}';
 assert before_credentials=(select to_jsonb(k) from sbo_private.sbo_customer_credentials k where client_id=buyer);
 assert before_sessions=(select to_jsonb(s) from sbo_private.sbo_customer_sessions s where client_id=buyer);
 assert public.sbo_portal(session_key)->>'buyer'='Historical';
 raise notice 'Access isolation, limits, credentials and session continuity OK';
end
$test$;
rollback;
