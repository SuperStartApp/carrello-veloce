-- Run independently as authorized DBA with full visibility, during the freeze.
begin read only;
set local row_security=off;
select json_build_array(
  (select count(*) from public.sbo_organizations),
  (select count(*) from public.sbo_memberships),
  (select count(*) from public.sbo_operators),
  (select count(*) from public.sbo_profiles),
  (select count(*) from public.sbo_clients),
  (select count(*) from public.sbo_categories),
  (select count(*) from public.sbo_products),
  (select count(*) from public.sbo_prices),
  (select count(*) from public.sbo_price_lists),
  (select count(*) from public.sbo_discounts),
  (select count(*) from public.sbo_orders),
  (select count(*) from public.sbo_lines),
  (select count(*) from sbo_private.sbo_customer_credentials),
  (select count(*) from sbo_private.sbo_customer_sessions),
  (select count(*) from sbo_private.sbo_attempts),
  (select count(*) from sbo_private.sbo_mail),
  (select count(*) from sbo_private.sbo_order_counters)
) as expected_counts;
select count(*)=2 and count(distinct o.user_id)=2 and
 count(*) filter(where u.email_confirmed_at is not null and u.deleted_at is null
 and (u.banned_until is null or u.banned_until<=now()))=2 as two_confirmed_active_operators
from public.sbo_operators o left join auth.users u on u.id=o.user_id where o.active;
commit;
