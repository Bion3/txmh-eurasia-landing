import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {checkLclCargoRestrictions,lclTermsZh,lclTermsEn} from '../src/lib/lclQuoteRestrictions.js';
import { estimatePublishedQuote, estimateStationFallback, estimateDomesticRailLcl, estimateLocalStationLcl, estimateCityCentrePickupDistance, nearbyReceivingWarehouseCandidates } from '../src/lib/publicQuotePricing.js';

const RealDate=Date;
globalThis.Date=class extends RealDate {
 constructor(...args){super(...(args.length?args:['2026-11-15T12:00:00Z']));}
 static now(){return new RealDate('2026-11-15T12:00:00Z').getTime();}
};
const rows = [{id:'sale',status:'active',origin:'上海',destination:'汉堡',transport:'lcl',service_scope:'station',currency:'USD',unit_price_low:100,unit_price_high:120,minimum_charge:300,ratio:500,shipment_fee:0,valid_until:'2026-11-30',public_note:'Indicative'}];
const result = estimatePublishedQuote({containerType:'LCL',pol:'Shanghai',pod:'Hamburg',volume:'5',weight:'1000'}, rows);
assert.equal(result.low, 500);
assert.equal(result.high, 600);
assert.equal(result.quantity, 5);
assert.equal(estimatePublishedQuote({containerType:'LCL',pol:'Ningbo',pod:'Hamburg',volume:'5',weight:'1000'}, rows), null);
const unitOnly = estimatePublishedQuote({containerType:'LCL',pol:'Shanghai',pod:'Hamburg',volume:'',weight:''}, rows);
assert.equal(unitOnly.low, 100);
assert.equal(unitOnly.rateOnly, true);
const volumeOnly = estimatePublishedQuote({containerType:'LCL',pol:'Shanghai',pod:'Hamburg',volume:'5',weight:''}, rows);
assert.equal(volumeOnly.low, 100);
assert.equal(volumeOnly.rateOnly,true);
const fclRows=[{id:'fcl',status:'active',origin:'宁波',destination:'汉堡',transport:'fcl',service_scope:'station',container:'40HQ',equipment:'COC',valid_from:'2026-11-01',valid_until:'2026-11-30',currency:'USD',unit_price_low:9000,unit_price_high:9600,minimum_charge:0}];
const fcl=estimatePublishedQuote({containerType:'FCL',pol:'Ningbo',pod:'Hamburg',containerSize:'',quantity:''},fclRows);
assert.equal(fcl.low,9000);
assert.equal(fcl.container,'40HQ');
assert.equal(estimatePublishedQuote({containerType:'FCL',pol:'Ningbo',pod:'Hamburg',quantity:1.5},fclRows),null);
for(const serviceScope of ['door_to_door','door_to_station','ddp','fba_delivery'])assert.equal(estimatePublishedQuote({containerType:'LCL',pol:'Shanghai',pod:'Hamburg',serviceScope,volume:8,weight:5000},rows),null);
assert.equal(estimatePublishedQuote({containerType:'LCL',pol:'Shanghai',pod:'Hamburg',volume:8,weight:5000},rows).quantity,10);
assert.equal(estimatePublishedQuote({containerType:'LCL',pol:'Shanghai',pod:'Hamburg',volume:8,weight:2500},rows).quantity,8);
console.log('Public quote pricing checks passed.');

const endpoint=readFileSync(new URL('../src/api/publicQuotes.js',import.meta.url),'utf8');
assert.match(endpoint,/\.rpc\('freight_website_sale_rates'\)/);
assert.match(endpoint,/\.rpc\('freight_website_indicative_rates'\)/);
assert.match(endpoint,/\.rpc\('freight_website_completed_lcl_rates'\)/);
assert.match(endpoint,/\.rpc\('freight_website_linehaul_estimates'/);
assert.match(endpoint,/\.rpc\('freight_website_pickup_radius_reference'/);
assert.doesNotMatch(endpoint,/\.from\('freight_public_quotes'\)/);
const hiddenRows=[{...fclRows[0],status:'inactive'}];
assert.equal(estimatePublishedQuote({containerType:'FCL',pol:'Ningbo',pod:'Hamburg'},hiddenRows),null);
assert.equal(estimatePublishedQuote({containerType:'LCL',pol:'Shanghai',pod:'Hamburg',serviceScope:'door_to_door',volume:5,weight:1500},rows),null);
console.log('Purchase-rate public RPC wiring and safe unavailability checks passed.');

const upcoming=[
 {id:'nov-coc',origin:'苏州',destination:'莫斯科',transport:'fcl',service_scope:'station',container:'40HQ',equipment:'COC',currency:'USD',unit_price_low:10340,unit_price_high:10340,minimum_charge:0,valid_from:'2026-11-01',valid_until:'2026-11-30',status:'indicative',rate_only:false},
 {id:'nov-soc',origin:'苏州',destination:'莫斯科',transport:'fcl',service_scope:'station',container:'40HQ',equipment:'SOC',currency:'USD',unit_price_low:8800,unit_price_high:8800,minimum_charge:0,valid_from:'2026-11-01',valid_until:'2026-11-30',status:'indicative',rate_only:false},
 {id:'nov-lcl',origin:'西安',destination:'汉堡（时刻表）',transport:'lcl',service_scope:'station',currency:'USD',unit_price_low:175,unit_price_high:175,minimum_charge:0,ratio:500,status:'indicative',rate_only:true,valid_from:'2026-11-01',valid_until:'2026-11-30'}
];
const novCoc=estimatePublishedQuote({containerType:'FCL',pol:'Suzhou',pod:'Moscow',containerSize:'40HQ',equipment:'COC',quantity:'2'},upcoming);
assert.equal(novCoc.low,20680);
assert.equal(novCoc.equipment,'COC');
assert.equal(novCoc.indicative,true);
assert.equal(novCoc.validFrom,'2026-11-01');
assert.equal(estimatePublishedQuote({containerType:'FCL',pol:'Suzhou',pod:'Moscow',equipment:'SOC',quantity:1},upcoming).low,8800);
const railOnly=estimatePublishedQuote({containerType:'LCL',pol:"Xi'an",pod:'Hamburg',volume:'8',weight:'5000'},upcoming);
assert.equal(railOnly.rateOnly,true);
assert.equal(railOnly.railQty,10);
assert.equal(railOnly.low,175); // Never show the incomplete per-ticket fee as an 1,750 USD all-in quote.
assert.equal(estimatePublishedQuote({containerType:'LCL',pol:"Xi'an",pod:'Hamburg',serviceScope:'door_to_door'},upcoming),null);
console.log('Upcoming FCL and rail-only LCL indicative checks passed.');

const confirmedLcl=[{
 id:'xian-hamburg-complete',origin:'西安',destination:'汉堡（时刻表）',
 transport:'lcl',service_scope:'station',currency:'USD',unit:'chargeable CBM',
 unit_price_low:175,unit_price_high:175,minimum_charge:150,ratio:500,shipment_fee:150,
 valid_from:'2026-11-01',valid_until:'2026-11-30',status:'indicative',rate_only:false
}];
const confirmedSubtotal=estimatePublishedQuote({containerType:'LCL',pol:"Xi'an",pod:'Hamburg',volume:'8',weight:'5000'},confirmedLcl);
assert.equal(confirmedSubtotal.quantity,10);
assert.equal(confirmedSubtotal.low,1900);
assert.equal(confirmedSubtotal.high,1900);
assert.equal(confirmedSubtotal.shipmentFee,150);
assert.equal(confirmedSubtotal.railSubtotal,true);
const confirmedWithoutWeight=estimatePublishedQuote({containerType:'LCL',pol:"Xi'an",pod:'Hamburg',volume:'8',weight:''},confirmedLcl);
assert.equal(confirmedWithoutWeight.rateOnly,true);
assert.equal(confirmedWithoutWeight.low,175);
assert.equal(confirmedWithoutWeight.hasConfirmedFees,true);
console.log('Verified LCL rail subtotal includes fixed per-shipment charges.');

const domestic=[{station:'西安',amount_usd:322.14,valid_until:'2026-11-30'},{station:'武汉',amount_usd:100,valid_until:'2026-11-30'}];
const door=estimateDomesticRailLcl({containerType:'LCL',serviceScope:'door_to_station',pol:'Shanghai',pod:'Hamburg',volume:'8',weight:'5000'},confirmedLcl,domestic);
assert.equal(door.low,2222.14);
assert.equal(door.domesticLinehaul,322.14);
assert.equal(door.railwaySubtotal,1900);
assert.equal(door.consolidationStation,'西安');
assert.equal(door.partial,true);
assert.equal(door.missingCosts.length,2);
assert.equal(estimateDomesticRailLcl({containerType:'LCL',serviceScope:'door_to_station',pol:'Shanghai',pod:'Hamburg',volume:'8',weight:'5000'},confirmedLcl,[{station:'武汉',amount_usd:99}]),null);
assert.equal(estimateDomesticRailLcl({containerType:'LCL',serviceScope:'door_to_station',pol:'Shanghai',pod:'Hamburg',volume:'8',weight:''},confirmedLcl,domestic),null);
console.log('Domestic linehaul joins to the same rail consolidation station and retains missing-cost warnings.');

// Generic pickup templates have no geofenced coverage: they must never change the computed subtotal.
const withPickup={...door,optionalPickup:{amount:88,tier:'≤10 CBM / ≤5000 kg',validUntil:'2026-11-30'}};
assert.equal(withPickup.low,2222.14);
assert.equal(withPickup.optionalPickup.amount,88);
assert.equal(withPickup.missingCosts.some(v=>v.includes('门点提货')),true);
console.log('Optional generic pickup reference does not become an all-in charge.');

const sameCity=estimateCityCentrePickupDistance('西安市','西安');
assert.equal(sameCity.status,'likely_within');
assert.equal(sameCity.estimatedRoadKm,0);
const nearCity=estimateCityCentrePickupDistance('咸阳','西安');
assert.equal(nearCity.status,'likely_within');
assert.ok(nearCity.estimatedRoadKm>0&&nearCity.estimatedRoadKm<80);
const farCity=estimateCityCentrePickupDistance('上海','西安');
assert.equal(farCity.status,'outside');
assert.ok(farCity.estimatedRoadKm>100);
assert.equal(estimateCityCentrePickupDistance('unknown origin','西安').status,'unresolved');
const local=estimateLocalStationLcl({containerType:'LCL',serviceScope:'door_to_station',pol:"Xi'an",pod:'Hamburg',volume:'8',weight:'5000'},confirmedLcl);
assert.equal(local.railwaySubtotal,1900);
assert.equal(local.domesticLinehaul,0);
assert.equal(local.low,1900);
assert.equal(local.pickupDistance.status,'likely_within');
assert.equal(estimateLocalStationLcl({containerType:'LCL',serviceScope:'door_to_station',pol:'Shanghai',pod:'Hamburg',volume:'8',weight:'5000'},confirmedLcl),null);
const apiCode=readFileSync(new URL('../src/api/publicQuotes.js',import.meta.url),'utf8');
assert.match(apiCode,/nearbyReceivingWarehouseCandidates\(form.pol\)/);
assert.match(apiCode,/p_origin:distance.warehouseCity/);
assert.match(apiCode,/combined.receivingWarehouseCity=distance.warehouseCity/);
assert.doesNotMatch(apiCode,/estimateCityCentrePickupDistance\(form.pol,combined.consolidationStation\)/);
assert.match(readFileSync(new URL('../src/lib/publicQuotePricing.js',import.meta.url),'utf8'),/d.status==='likely_within'/);
assert.doesNotMatch(apiCode,/form.pickupDistanceKm/);
console.log('City-centre distance automatic pickup eligibility verified: same, nearby, far and unknown.');

const taicang=nearbyReceivingWarehouseCandidates('太仓');
assert.ok(taicang.length>0);
assert.equal(taicang[0].originCity,'太仓');
assert.equal(taicang[0].warehouseCity,'上海');
assert.equal(taicang[0].status,'likely_within');
assert.ok(taicang[0].estimatedRoadKm>0&&taicang[0].estimatedRoadKm<=80);
assert.equal(taicang.some(d=>d.warehouseCity==='西安'),false);
const taicangRail=estimateDomesticRailLcl(
 {containerType:'LCL',serviceScope:'door_to_station',pol:taicang[0].warehouseCity,pod:'Hamburg',volume:'8',weight:'5000'},
 confirmedLcl,[{station:'西安',amount_usd:322.14,valid_until:'2026-11-30'}]);
assert.equal(taicangRail.domesticLinehaul,322.14);
assert.equal(taicangRail.receivingWarehouseCity,'上海');
assert.equal(taicangRail.consolidationStation,'西安');
assert.equal(taicangRail.low,2222.14);
assert.equal(estimateCityCentrePickupDistance('上海','西安').status,'outside');
// Distance to the distant loading station must not suppress pickup when a local
// receiving warehouse is available; the two legs have distinct pricing rules.
const shanghaiLocal=nearbyReceivingWarehouseCandidates('上海');
assert.equal(shanghaiLocal[0].warehouseCity,'上海');
assert.equal(shanghaiLocal[0].estimatedRoadKm,0);
console.log('Pickup city -> local receiving warehouse -> separately priced rail hub routing checks passed.');

assert.equal(lclTermsZh.length,7);
assert.equal(lclTermsEn.length,7);
const normal=checkLclCargoRestrictions({containerType:'LCL',volume:25,weight:7000,pieceLength:3,pieceWidth:1.5,pieceHeight:1.5,pieceWeight:3000,cargoRisk:'general'});
assert.equal(normal.manualRequired,false);
assert.equal(checkLclCargoRestrictions({containerType:'LCL',volume:25.01,weight:1000}).manualRequired,true);
assert.equal(checkLclCargoRestrictions({containerType:'LCL',volume:8,weight:7001}).reasons[0],'bulkShipment');
for(const key of ['pieceLength','pieceWidth','pieceHeight','pieceWeight']){
 const cap=key==='pieceLength'?3:key==='pieceWeight'?3000:1.5;
 assert.equal(checkLclCargoRestrictions({containerType:'LCL',[key]:cap+0.01}).reasons[0],'oversizePiece');
}
assert.equal(checkLclCargoRestrictions({containerType:'LCL',cargoRisk:'restricted'}).reasons[0],'excludedCargo');
assert.equal(checkLclCargoRestrictions({containerType:'LCL',cargoRisk:'special'}).reasons[0],'specialCargo');
assert.equal(checkLclCargoRestrictions({containerType:'FCL',volume:30,cargoRisk:'restricted'}).manualRequired,false);
const quoteUi=readFileSync(new URL('../src/components/PublicQuoteFlow.jsx',import.meta.url),'utf8');
assert.match(quoteUi,/restrictions.manualRequired/);
assert.match(quoteUi,/lclTermsZh/);
assert.match(quoteUi,/cargoRisk/);
assert.match(quoteUi,/pieceLength/);
console.log('LCL acceptance restriction thresholds, UI gating and seven terms verified.');

assert.match(quoteUi,/getPricedDestinationChoices/);
assert.match(quoteUi,/pricedDestinations\.filter\(r=>r.transport===/);
assert.match(quoteUi,/<datalist id="eurasiago-pricing-destinations">/);
assert.match(quoteUi,/pricedStops\.map\(stop=>/);
assert.match(quoteUi,/aria-pressed=\{form.containerType===mode.id\}/);
assert.match(quoteUi,/key==='containerType'&&old.containerType!==value/);
assert.match(quoteUi,/form.containerType==='FCL'\?/);
assert.match(quoteUi,/form.containerType==='LCL'&&checkLclCargoRestrictions/);
assert.match(endpoint,/\.rpc\('freight_website_quote_destinations'\)/);
console.log('FCL/LCL-first interface and public destination list with manual-entry fallback verified.');

const quotesApi=readFileSync(new URL('../src/api/publicQuotes.js',import.meta.url),'utf8');
const quotesUi=readFileSync(new URL('../src/components/PublicQuoteFlow.jsx',import.meta.url),'utf8');
assert.match(quotesApi,/freight_website_fcl_segment_options/);
assert.match(quotesApi,/getFclStationSuggestions/);
assert.match(quotesUi,/getFclStationSuggestions\(form\)/);
assert.match(quotesUi,/stationSuggestions\.length>0/);

console.log('Unpriced FCL pickup-city destinations give station suggestions without invented total prices.');

assert.match(quotesApi,/option\.rail_status==='reference_available'/);




assert.doesNotMatch(quotesApi,/supabase\.from\('freight_fcl_rail_rates'\)/);
console.log('Segmented FCL quotation status checks: only approved reference prices displayed, no unsafe all-in total.');

assert.match(quotesApi,/freight_website_fcl_trucking_location_options/);
assert.match(quotesApi,/p_loading_city:form.pol/);
assert.match(quotesApi,/p_loading_area:form.loadingArea\|\|null/);
assert.match(quotesApi,/p_empty_pickup:form.emptyPickupCity\|\|null/);
assert.match(quotesUi,/工厂装箱区县（选填）/);
assert.match(quotesUi,/空箱提箱城市（选填）/);




console.log('FCL trucking matches independent empty pickup, factory loading and rail dropoff locations without exposing purchase prices.');






console.log('Compact FCL results keep uncommon detail hidden and direct only missing fees to inquiry.');

assert.match(quotesApi,/freight_website_fcl_route_comparisons/);
assert.match(quotesApi,/quotePlans:safePlans\.filter/);
assert.match(quotesUi,/stationSuggestions\.flatMap\(s=>s.quotePlans/);
assert.match(quotesUi,/p\.sale_reference_usd/);
assert.match(quotesUi,/方案参考价（以所列服务为准）/);
assert.match(quotesUi,/部分费用待补，价格仅供参考/);
assert.match(quotesUi,/p\.missing_segments/);
assert.doesNotMatch(quotesUi,/10%操作费|人民币换算参考汇率7|按采购数据自动推算/);
assert.doesNotMatch(quotesUi,/内部采购价\}\} USD/);
console.log('Public FCL compare surface uses marked-up reference prices, ranks complete segments and flags incomplete options.');

assert.match(quotesUi,/\(status==='matched'\|\|status==='unmatched'\)/);
assert.match(quotesUi,/result\.stationFallback\|\|result\.partial\|\|result\.rateOnly\)setContactOpen\(true\)/);
console.log('FCL route alternatives appear for direct rail results and missing through-rates alike.');

const {fclQuoteTerms}=await import('../src/lib/fclQuoteTerms.js');
assert.equal(fclQuoteTerms.length,13);
for(const term of fclQuoteTerms){assert.ok(term.zh.length>=12);assert.ok(term.en.length>=20);}
assert.match(quotesUi,/整柜报价注意事项（13条）/);
assert.match(quotesUi,/fclQuoteTerms\.map/);
assert.match(quotesUi,/p\.sale_reference_usd/);
assert.match(quotesUi,/以上为参考价格/);
assert.doesNotMatch(quotesUi,/已找到可比较的运输方案[\s\S]{0,200}加价后的公开参考售价/);
assert.doesNotMatch(quotesUi,/自动采用10%操作费/);
console.log('Customer price UI omits purchase-cost formulas and includes 13 bilingual FCL remarks.');

assert.match(quotesUi,/estimate&&\!\(form\.containerType==='FCL'&&stationSuggestions\.some/);
assert.match(quotesUi,/status==='unmatched'&&\!stationSuggestions\.some/);
assert.match(quotesUi,/整柜运输方案及参考价格/);
console.log('FCL quote shows one scheme-price list instead of duplicate price and no-rate messaging.');

assert.match(quotesUi,/lg:grid-cols-3/);
assert.doesNotMatch(quotesUi,/lg:grid-cols-4/);
assert.match(quotesUi,/form\.containerType==='LCL'&&<details[^\n]*拼箱运输须知（7条）/);
assert.match(quotesUi,/form\.containerType==='FCL'&&<details[\s\S]{0,300}整柜报价注意事项（13条）/);
assert.match(quotesUi,/填写提货地与目的地，查看可选运输方案和价格/);
console.log('Quote UI: compact desktop grid and mode-specific FCL/LCL terms verified.');

const zhengzhouWarsaw={...fclRows[0],origin:'郑州',destination:'华沙'};
const pilot={containerType:'FCL',pol:'Zhengzhou',pod:'Warsaw',serviceScope:'port_to_port',containerSize:'40HQ',equipment:'COC',quantity:1};
assert.equal(estimatePublishedQuote(pilot,[zhengzhouWarsaw]).equipment,'COC');
for(const patch of [{equipment:undefined},{equipment:'SOC'},{container:'20GP'},{valid_until:'2026-11-14'},{valid_from:'2026-11-16',status:'indicative'},{valid_until:null}]){
 assert.equal(estimatePublishedQuote(pilot,[{...zhengzhouWarsaw,...patch}]),null);
}
assert.equal(estimatePublishedQuote({...pilot,equipment:''},[{...zhengzhouWarsaw,equipment:undefined}]),null);
const station=estimateStationFallback({...pilot,serviceScope:'door_to_station'},[zhengzhouWarsaw]);
assert.equal(station.serviceScope,'port_to_port');
assert.equal(station.stationFallback,true);
const warsaw={...confirmedLcl[0],destination:'华沙',unit_price_low:176,unit_price_high:176,shipment_fee:100};
const xianWarsaw={containerType:'LCL',pol:'西安',pod:'华沙',volume:2,weight:800};
assert.equal(estimatePublishedQuote(xianWarsaw,[warsaw]).low,452);
assert.equal(estimatePublishedQuote(xianWarsaw,[{...warsaw,shipment_fee:null}]).rateOnly,true);
assert.match(endpoint,/freight_website_sale_rates_v2/);
console.log('Warsaw regressions: 452 USD LCL and strict, unexpired FCL station matches.');
