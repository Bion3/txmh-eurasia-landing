-- Additive phase: no rates are migrated or published.
alter table public.freight_public_quotes
  alter column status set default 'draft',
  add column if not exists equipment text check (equipment in ('SOC','COC')),
  add column if not exists shipment_fee numeric(12,2) check (shipment_fee >= 0),
  add column if not exists display_kind text check (display_kind in ('sale','reference')),
  add column if not exists approved_at timestamptz,
  add column if not exists approved_by uuid;

drop policy if exists freight_public_quotes_public_read on public.freight_public_quotes;
revoke select (id,origin,station,destination,transport,service_scope,container,currency,unit,
 unit_price_low,unit_price_high,minimum_charge,ratio,valid_from,valid_until,status,public_note,updated_at)
 on public.freight_public_quotes from anon;

create or replace function public.freight_check_public_sale_activation()
returns trigger language plpgsql set search_path = '' as $$
declare
  snap jsonb;
  source_id text;
  biz_date date := (now() at time zone 'Asia/Shanghai')::date;
begin
  if tg_op = 'UPDATE' and old.status = 'active' then
    if new.status <> 'inactive'
      or (to_jsonb(new) - array['status','updated_at']) <> (to_jsonb(old) - array['status','updated_at']) then
      raise exception 'Published price is immutable; archive it and publish a new version';
    end if;
    new.updated_at := now();
    return new;
  end if;
  if new.status <> 'active' then
    new.approved_at := null;
    new.approved_by := null;
    return new;
  end if;
  if tg_op <> 'UPDATE' or old.status <> 'draft' or auth.uid() is null then
    raise exception 'Explicit staff publication of a draft is required';
  end if;
  if new.display_kind is null or new.shipment_fee is null
    or new.valid_from is null or new.valid_until is null or new.valid_until < biz_date
    or new.source_snapshot_id is null or new.service_scope not in ('station','port_to_port')
    or new.station is distinct from new.origin or btrim(new.origin)='' or btrim(new.destination)=''
    or new.currency<>'USD' or 'NaN' in (new.unit_price_low::text,new.unit_price_high::text,new.minimum_charge::text,new.shipment_fee::text,coalesce(new.ratio::text,'')) or new.unit_price_low<=0 or new.unit_price_high<new.unit_price_low then
    raise exception 'Missing publication scope, valid dates, monetary fields or costing snapshot';
  end if;
  select jsonb_build_object('inputs',s.inputs,'result',s.result) into snap
    from public.freight_cost_snapshots s where s.id=new.source_snapshot_id;
  source_id := snap->'inputs'->>'sourceId';
  if snap->'result'->>'complete' is distinct from 'true' or snap->'result'->>'feeTermsChecked' is distinct from 'true' or source_id is null
    or snap->'inputs'->>'transport' is distinct from new.transport
    or snap->'inputs'->>'origin' is distinct from new.origin
    or snap->'inputs'->>'destination' is distinct from new.destination then
    raise exception 'Approved procurement and a complete linked costing snapshot are required';
  end if;
  if new.transport='fcl' then
    if new.equipment is null or not coalesce(new.container in ('20GP','40HQ','45HQ'),false) or new.unit<>'container'
       or not exists (
        select 1 from public.freight_fcl_rail_rates r
        where r.id::text=source_id and r.status='confirmed'
         and r.origin=new.origin and r.destination=new.destination
         and r.quote->>'scope'='站到站' and r.quote->>'equipment'=new.equipment
         and coalesce(r.quote->>'manualPricingOnly','false')='false'
         and coalesce(r.quote->>'unreleasedOnly','false')='false'
         and nullif(r.quote->>'trainFrom','') is null and nullif(r.quote->>'trainUntil','') is null
         and coalesce(r.quote->'departures','[]'::jsonb) in ('[]'::jsonb,'null'::jsonb)
         and (case r.quote->>'container' when '20尺' then '20GP' when '45尺' then '45HQ' else r.quote->>'container' end)=new.container
         and (r.quote->>'validFrom') ~ '^20[0-9]{2}-[0-9]{2}-[0-9]{2}$'
         and (r.quote->>'validUntil') ~ '^20[0-9]{2}-[0-9]{2}-[0-9]{2}$'
         and new.valid_from::text>=r.quote->>'validFrom' and new.valid_until::text<=r.quote->>'validUntil'
         and not exists(select 1 from public.freight_fcl_rail_rates n where n.supersedes_id=r.id and n.status<>'draft')
       ) then raise exception 'FCL requires an eligible matching procurement version, exact COC/SOC, box and dates'; end if;
  elsif new.transport='lcl' then
    if new.equipment is not null or new.container is not null or new.ratio is null or new.ratio<=0 or new.unit<>'billable_cbm'
       or not exists (
        select 1 from public.freight_rail_plans r where r.id::text=source_id and r.status='confirmed'
         and r.origin=new.origin and r.destination=new.destination
         and coalesce(r.inputs->>'manualPricingOnly','false')='false'
         and r.inputs->'railUnitCost'->>'complete'='true'
         and coalesce(r.inputs->'railUnitCost'->'pending','[]'::jsonb)='[]'::jsonb
         and r.inputs->'railUnitCost'->>'currency'='USD'
         and case when (r.inputs->'railUnitCost'->>'ratio') ~ '^[0-9]+(\.[0-9]+)?$'
                  then (r.inputs->'railUnitCost'->>'ratio')::numeric=new.ratio else false end
         and new.valid_from>=r.valid_from and new.valid_until<=r.valid_until
         and not exists(select 1 from public.freight_rail_plans n where n.supersedes_id=r.id and n.status<>'draft')
       ) then raise exception 'LCL requires an eligible complete procurement version and matching validity'; end if;
  else raise exception 'Unsupported shipment type'; end if;
  -- Serialize overlapping publications for the same lane and equipment.
  perform pg_advisory_xact_lock(hashtextextended(concat_ws('|',public.freight_public_sale_place(new.origin),public.freight_public_sale_place(new.destination),
    new.transport,coalesce(new.container,''),coalesce(new.equipment,'')),0));
  if exists (
   select 1 from public.freight_public_quotes q
   where q.id<>new.id and q.status='active' and q.approved_at is not null
    and public.freight_public_sale_place(q.origin)=public.freight_public_sale_place(new.origin) and public.freight_public_sale_place(q.destination)=public.freight_public_sale_place(new.destination)
    and q.transport=new.transport and q.container is not distinct from new.container
    and q.equipment is not distinct from new.equipment
    and q.valid_from<=new.valid_until and q.valid_until>=new.valid_from
  ) then raise exception 'Overlapping public quote for the same lane, box and equipment'; end if;
  new.approved_at := now();
  new.approved_by := auth.uid();
  new.updated_at := now();
  return new;
end;
$$;
revoke all on function public.freight_check_public_sale_activation() from public, anon, authenticated;
drop trigger if exists freight_public_sale_activation on public.freight_public_quotes;
create trigger freight_public_sale_activation before insert or update on public.freight_public_quotes
for each row execute function public.freight_check_public_sale_activation();

-- Same station tokens as the public UI; preserve other qualifiers.
create or replace function public.freight_public_sale_place(value text)
returns text language sql immutable set search_path='' as $$
 select regexp_replace(regexp_replace(regexp_replace(lower(btrim(value)),
  '[（(](铁路站|铁路货站|铁路场站|rail terminal|rail station|货运站)[）)]$',''),
  '市$',''),'[[:space:]’'']','','g');
$$;
revoke all on function public.freight_public_sale_place(text) from public, anon, authenticated;
grant execute on function public.freight_public_sale_place(text) to authenticated;

-- Only the already-authorized selling-price projection is public, not its source or audit metadata.
create or replace function public.freight_website_approved_quotes(p_transport text,p_origin text default null,p_destination text default null)
returns table(id uuid,origin text,station text,destination text,transport text,service_scope text,
  container text,equipment text,currency text,unit text,unit_price_low numeric,unit_price_high numeric,
  minimum_charge numeric,ratio numeric,shipment_fee numeric,valid_from date,valid_until date,status text,
  public_note text,rate_only boolean)
language sql stable security definer set search_path='' as $$
 select q.id,q.origin,q.station,q.destination,q.transport,q.service_scope,q.container,q.equipment,q.currency,
  q.unit,q.unit_price_low,q.unit_price_high,q.minimum_charge,q.ratio,q.shipment_fee,q.valid_from,q.valid_until,
  case q.display_kind when 'reference' then 'indicative' else 'active' end,
  '仅含已确认的铁路站到站费用，不含门点提货、报关、境外配送及未列明服务。 Rail station-to-station only; pickup, customs, delivery and unlisted services excluded.'::text,
  false
 from public.freight_public_quotes q
 where q.status='active' and q.approved_at is not null and q.approved_by is not null
   and q.display_kind in ('sale','reference') and q.shipment_fee is not null
   and q.valid_from<=(now() at time zone 'Asia/Shanghai')::date
   and q.valid_until>=(now() at time zone 'Asia/Shanghai')::date
   and (p_transport is null or q.transport=p_transport)
   and (p_origin is null or public.freight_public_sale_place(q.origin)=p_origin)
   and (p_destination is null or public.freight_public_sale_place(q.destination)=p_destination);
$$;
revoke all on function public.freight_website_approved_quotes(text,text,text) from public, anon, authenticated;
grant execute on function public.freight_website_approved_quotes(text,text,text) to anon, authenticated;


create or replace function public.freight_website_approved_destinations()
returns table(transport text,origin text,destination text)
language sql stable security definer set search_path='' as $$
 select distinct q.transport,q.origin,q.destination
 from public.freight_website_approved_quotes(null) q
 order by q.destination,q.origin,q.transport;
$$;
revoke all on function public.freight_website_approved_destinations() from public, anon, authenticated;
grant execute on function public.freight_website_approved_destinations() to anon, authenticated;
