import { PGlite } from '@electric-sql/pglite';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
export async function quoteDb(){
 const db=new PGlite();
 const sql=name=>readFileSync(new URL('../supabase/migrations/'+name,import.meta.url),'utf8');
 await db.exec(`
  create role anon; create role authenticated;
  create schema auth;
  create function auth.uid() returns uuid language sql stable as 'select nullif(current_setting(''app.testuid'',true),'''')::uuid';
  grant usage on schema auth to authenticated,anon;
  create table freight_cost_snapshots(id uuid primary key default gen_random_uuid(),route text,inputs jsonb,result jsonb);
  create table freight_fcl_rail_rates(id uuid primary key default gen_random_uuid(),origin text,destination text,status text,quote jsonb,supersedes_id uuid);
  create table freight_rail_plans(id uuid primary key default gen_random_uuid(),origin text,destination text,status text,inputs jsonb,valid_from date,valid_until date,supersedes_id uuid);
  grant select,insert on freight_cost_snapshots to authenticated;
  grant select on freight_fcl_rail_rates,freight_rail_plans to authenticated;
 `);
 await db.exec(sql('20261022194500_public_sales_quotes.sql'));
 await db.exec(`
  alter table freight_public_quotes drop constraint freight_public_quotes_status_check,
   add check(status in ('draft','active','inactive'));
  alter table freight_public_quotes drop constraint freight_public_quotes_service_scope_check,
   add check(service_scope in ('door','station','door_to_station','port_to_port'));
  create function freight_website_indicative_rates() returns text language sql as 'select ''not public''::text';
  create function freight_website_fcl_route_comparisons(text,text) returns text language sql as 'select ''not public''::text';
  set timezone='Asia/Shanghai';
 `);
 await db.exec(sql('20261209030521_unified_approved_sales_quotes.sql'));
 await db.exec(sql('20261209030525_retire_legacy_cost_quote_apis.sql'));
 return db;
}
export const staffId='1520a854-1746-4add-af50-6605967bb72f';
export async function withRole(db,role,fn,uid=''){
 await db.exec(`reset role; set app.testuid='${uid}'; set role ${role};`);
 try{return await fn();}finally{await db.exec('reset role');}
}
export async function seedQuoteDb(db){
 const [dates]=(await db.query("select (current_date-1)::text as starts,(current_date+15)::text as ends,current_date::text today")).rows;
 const fixtures=[];
 for(const [origin,dest,type,equipment,manual] of [['郑州','华沙','fcl','COC',false],['郑州','华沙','fcl','SOC',false],['西安','华沙','lcl',null,false],['武汉','汉堡','lcl',null,true]]){
  const f=type==='fcl';
  const source=f?(await db.query('insert into freight_fcl_rail_rates(origin,destination,status,quote) values($1,$2,\'confirmed\',$3) returning id',[origin,dest,{validFrom:dates.starts,validUntil:dates.ends,scope:'站到站',container:'40HQ',equipment,currency:'USD',price:1000,unit:'柜',manualPricingOnly:manual}])).rows[0]:
   (await db.query('insert into freight_rail_plans(origin,destination,status,inputs,valid_from,valid_until) values($1,$2,\'confirmed\',$3,$4,$5) returning id',[origin,dest,{manualPricingOnly:manual,railUnitCost:{unit:160,complete:true,ratio:500,currency:'USD',fees:100}},dates.starts,dates.ends])).rows[0];
  fixtures.push({origin,dest,type,equipment,sourceId:source.id,amount:f?(equipment==='COC'?9000:8000):176,ratio:f?null:500,minimum:f?0:250,fee:f?150:100,...dates});
 }
 return fixtures;
}
export async function makeTestDraft(db,x,overrides={}){
 const [{id:source}]=(await db.query('insert into freight_cost_snapshots(route,inputs,result) values($1,$2,$3) returning id', ['test',{sourceId:x.sourceId,transport:x.type,origin:x.origin,destination:x.dest},{complete:true,feeTermsChecked:true,cost:1000}])).rows;
 const values={origin:x.origin,station:x.origin,destination:x.dest,transport:x.type,service_scope:'port_to_port',container:x.equipment?'40HQ':null,equipment:x.equipment,unit:x.equipment?'container':'billable_cbm',unit_price_low:x.amount,unit_price_high:x.amount,ratio:x.ratio,minimum_charge:x.minimum,shipment_fee:x.fee,valid_from:x.starts,valid_until:x.ends,source_snapshot_id:source,display_kind:'sale',...overrides};
 const keys=Object.keys(values);
 return (await db.query(`insert into freight_public_quotes(${keys.join(',')}) values(${keys.map((_,i)=>'$'+(i+1)).join(',')}) returning id`,Object.values(values))).rows[0].id;
}
if(process.argv[1]&&new URL(import.meta.url).pathname===process.argv[1]){
 const db=await quoteDb(), x=await seedQuoteDb(db);
 const publish=id=>db.query("update freight_public_quotes set status='active' where id=$1",[id]);
 const visible=()=>withRole(db,'anon',async()=> (await db.query("select * from freight_website_approved_quotes(null)")).rows);
 const ids=await withRole(db,'authenticated',async()=>{const out=[];for(const item of x)out.push(await makeTestDraft(db,item));return out;},staffId);
 assert.equal((await visible()).length,0,'drafts never appear');
 await withRole(db,'authenticated',async()=>{
  for(const id of ids.slice(0,3))await publish(id);
  await assert.rejects(()=>publish(ids[3]),/eligible complete procurement/);
  const invalid=await makeTestDraft(db,x[0],{equipment:'SOC'});
  await assert.rejects(()=>publish(invalid),/eligible matching procurement/);
  const dup=await makeTestDraft(db,x[1]);
  await assert.rejects(()=>publish(dup),/Overlapping public quote/);
  const invalidFee=await makeTestDraft(db,x[1],{shipment_fee:null});
  await assert.rejects(()=>publish(invalidFee),/monetary fields/);
  const future=await makeTestDraft(db,x[1],{valid_from:x[1].ends,display_kind:'reference'});
  await assert.rejects(()=>publish(future),/Overlapping public quote/);
  await assert.rejects(()=>db.query("update freight_public_quotes set unit_price_low=1 where id=$1",[ids[1]]),/immutable/);
 },staffId);
 const pub=await visible();
 assert.deepEqual(pub.map(r=>r.equipment).sort(),['COC','SOC',null].sort());
 assert.equal(pub.every(r=>!('source_snapshot_id' in r)&&!('pricing_meta' in r)&&!('approved_by' in r)),true);
 await withRole(db,'anon',async()=>{
  await assert.rejects(()=>db.query('select freight_website_indicative_rates()'),/permission denied/);
  await assert.rejects(()=>db.query("select freight_website_fcl_route_comparisons('x','y')"),/permission denied/);
  await assert.rejects(()=>db.query('select pricing_meta from freight_public_quotes'),/permission denied/);
 });
 await withRole(db,'authenticated',async()=>{
  await db.query("update freight_public_quotes set status='inactive' where id=$1",[ids[0]]);
  const future=await makeTestDraft(db,x[0],{valid_from:x[0].ends,display_kind:'reference'});
  await publish(future);
 },staffId);
 assert.equal((await visible()).length,2,'archived and future prices stay hidden');
 // Authenticated customers are not staff and cannot activate the past draft.
 await withRole(db,'authenticated',async()=>assert.equal((await publish(ids[3])).affectedRows,0),'10000000-0000-0000-0000-000000000000');
 await db.close();
 console.log('SQL issuance, customer permissions, legacy closure, exact equipment, manual-only exclusion, archive and date checks passed.');
}
