-- Production verification only on cnwoqciqawlxfaakckfs after installed.
-- No credential values, IDs, login attempts or session writes.
begin read only;
set local search_path=pg_catalog;
set local statement_timeout='5s';
with candidates as materialized (
 select c.organization_id,c.id,c.active and o.active as enabled
 from public.sbo_clients c join public.sbo_organizations o on o.id=c.organization_id
 where lower(btrim(c.name))='bar aurora' and not o.demo
), checked as (
 select c.*, k.client_id is not null as issued,
   octet_length(k.link_digest)=32 and length(k.pin_hash)>30 as structurally_valid,
   k.blocked_until is null or k.blocked_until<=now() as unblocked,
   exists(select from public.sbo_memberships m
     where m.organization_id=c.organization_id and m.active and m.role in ('owner','admin')
       and public.sbo_access_flags(c.organization_id,m.user_id,array[c.id])
         @> jsonb_build_object(c.id,true)) as recognized
 from candidates c left join sbo_private.sbo_customer_credentials k
   on k.organization_id=c.organization_id and k.client_id=c.id
 where (select count(*) from candidates)=1
)
select (select count(*) from candidates)=1 as unique_customer,
 exists(select from checked where enabled) as active,
 exists(select from checked where issued and structurally_valid) as credentials_present,
 exists(select from checked where issued and unblocked) as not_blocked,
 exists(select from checked where recognized) as recognized_by_studio;
commit;
