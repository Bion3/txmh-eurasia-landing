-- Cutover phase. Run ONLY after the CRM and website are verified against the unified endpoint.
-- Keep old functions for internal service/deployment recovery, not public readers.
do $$
declare legacy record;
begin
 for legacy in select p.oid::regprocedure as signature
  from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and p.proname in (
   'freight_website_sale_rates','freight_website_sale_rates_v2','freight_website_completed_lcl_rates',
   'freight_website_indicative_rates','freight_website_fcl_route_comparisons','freight_website_fcl_route_options',
   'freight_website_fcl_segment_options','freight_website_fcl_trucking_location_options',
   'freight_website_linehaul_estimates','freight_website_pickup_radius_reference','freight_website_pickup_tier_reference',
   'freight_website_quote_destinations'
  )
 loop
  execute format('revoke execute on function %s from public, anon, authenticated',legacy.signature);
 end loop;
end;
$$;
