-- Additive version: retains existing public authorization and sales-price rules.
-- Deploy before promoting the web preview. Never changes or enables any rate.
CREATE OR REPLACE FUNCTION public.freight_website_sale_rates_v2()
 RETURNS TABLE(id uuid, origin text, station text, destination text, transport text, service_scope text, container text, currency text, unit text, unit_price_low numeric, unit_price_high numeric, minimum_charge numeric, ratio numeric, valid_from date, valid_until date, status text, public_note text, updated_at timestamp with time zone, equipment text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select s.source_id, r.origin, r.origin, r.destination, 'fcl'::text, 'station'::text,
 case when r.quote->>'container' in ('20尺','20GP') then '20GP'
      when r.quote->>'container'='40HQ' then '40HQ'
      when r.quote->>'container'='45HQ' then '45HQ' end,
 (r.quote->>'currency')::text, 'container'::text,
 round(((r.quote->>'price')::numeric * (1+coalesce((s.operation_percentages->>'price')::numeric,10)/100)
        +coalesce((s.operation_fees->>'price')::numeric,0)),2),
 round(((r.quote->>'price')::numeric * (1+coalesce((s.operation_percentages->>'price')::numeric,10)/100)
        +coalesce((s.operation_fees->>'price')::numeric,0)),2),
 0::numeric, null::numeric,
 nullif(r.quote->>'validFrom','')::date, nullif(r.quote->>'validUntil','')::date,
 'active'::text,
 'Indicative station-to-station rail only; cargo acceptance, COC/special fees, customs and local handling subject to confirmation.'::text,
 s.updated_at, r.quote->>'equipment'
 from public.freight_purchase_selling_prices s
 join public.freight_fcl_rail_rates r on r.id=s.source_id
 where s.public_enabled=true and s.source_kind='fcl_rail' and r.status='confirmed'
   and not exists(select 1 from public.freight_fcl_rail_rates replacement where replacement.supersedes_id=r.id)
   and coalesce(r.quote->>'scope','')='站到站'
   and (r.quote->>'equipment') in ('SOC','COC')
   and ((r.quote->>'container') in ('20尺','20GP','40HQ','45HQ'))
   and ((r.quote->>'unit')='柜' or (r.quote->>'unit')=(r.quote->>'container'))
   and (r.quote->>'currency')='USD'
   and (r.quote->>'price') ~ '^[0-9]+(\\.[0-9]+)?$'
   and (r.quote->>'price')::numeric>0
   and coalesce(jsonb_array_length(coalesce(r.quote->'fees','[]'::jsonb)),0)=0
   and nullif(r.quote->>'validFrom','')::date<=current_date
   and nullif(r.quote->>'validUntil','')::date>=current_date
   and coalesce((s.operation_percentages->>'price')::numeric,10) between 0 and 300
   and coalesce((s.operation_fees->>'price')::numeric,0)>=0
   and s.public_checked_at is not null
 union all
 select s.source_id, r.origin, r.origin, r.destination, 'lcl'::text,'station'::text,
 null::text,'USD'::text,'chargeable CBM'::text,
 round(((r.inputs->'railUnitCost'->>'unit')::numeric*(1+coalesce((s.operation_percentages->>'unit')::numeric,10)/100)
        +coalesce((s.operation_fees->>'unit')::numeric,0)),2),
 round(((r.inputs->'railUnitCost'->>'unit')::numeric*(1+coalesce((s.operation_percentages->>'unit')::numeric,10)/100)
        +coalesce((s.operation_fees->>'unit')::numeric,0)),2),
 coalesce((r.inputs->'railUnitCost'->>'minimum')::numeric,0),
 (r.inputs->'railUnitCost'->>'ratio')::numeric,
 r.valid_from,r.valid_until,'active'::text,
 'Indicative LCL rail station rate; origin trucking and per-shipment handling not included. Check cargo restrictions and destination charges.'::text,s.updated_at, null::text
 from public.freight_purchase_selling_prices s
 join public.freight_rail_plans r on r.id=s.source_id
 where s.public_enabled=true and s.source_kind='lcl_plan' and r.status='confirmed'
   and not exists(select 1 from public.freight_rail_plans replacement where replacement.supersedes_id=r.id)
   and r.inputs->'railUnitCost'->>'complete'='true'
   and r.inputs->'railUnitCost'->>'unit' ~ '^[0-9]+(\\.[0-9]+)?$'
   and (r.inputs->'railUnitCost'->>'unit')::numeric>0
   and r.inputs->'railUnitCost'->>'ratio' ~ '^[0-9]+(\\.[0-9]+)?$'
   and (r.inputs->'railUnitCost'->>'ratio')::numeric>0
   and coalesce((r.inputs->'railUnitCost'->>'fees')::numeric,0)=0
   and (r.valid_from is null or r.valid_from<=current_date)
   and (r.valid_until is null or r.valid_until>=current_date)
   and coalesce((s.operation_percentages->>'unit')::numeric,10) between 0 and 300
   and coalesce((s.operation_fees->>'unit')::numeric,0)>=0
   and s.public_checked_at is not null;
$function$
;
revoke all on function public.freight_website_sale_rates_v2() from public;
grant execute on function public.freight_website_sale_rates_v2() to anon, authenticated, service_role;
