-- psql input variables primary_id and candidate_id. No grants, no emails.
begin read only;
with requested as (select :'primary_id'::uuid as principal, :'candidate_id'::uuid as candidate)
select principal<>candidate as distinct_accounts,
 exists(select from public.sbo_operators where user_id=principal and active) as primary_active,
 exists(select from auth.users u where u.id=candidate and u.email_confirmed_at is not null
 and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now())) as candidate_verified,
 exists(select from public.sbo_memberships where user_id=candidate and active) as professional,
 exists(select from public.sbo_operators where user_id=candidate and active) as already_operator
from requested;
commit;
