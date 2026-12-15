import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {publishedOptions,beijingQuoteDate,estimatePublishedQuote as estimate} from '../src/lib/publicQuotePricing.js';
import {checkLclCargoRestrictions} from '../src/lib/lclQuoteRestrictions.js';
const today='2026-12-10', date={valid_from:'2026-12-01',valid_until:'2026-12-31'};
const fcl={id:'test-coc',origin:'郑州',destination:'华沙',transport:'fcl',service_scope:'port_to_port',container:'40HQ',equipment:'COC',currency:'USD',unit_price_low:9000,unit_price_high:9000,minimum_charge:0,shipment_fee:150,status:'active',...date};
const soc={...fcl,id:'test-soc',equipment:'SOC',unit_price_low:8000,unit_price_high:8000};
const f={containerType:'FCL',pol:'郑州',pod:'华沙',serviceScope:'port_to_port',containerSize:'40HQ',equipment:'COC',quantity:2};
const lcl={id:'test-lcl',origin:'西安',destination:'华沙',transport:'lcl',service_scope:'port_to_port',currency:'USD',ratio:500,unit_price_low:176,unit_price_high:176,minimum_charge:250,shipment_fee:100,status:'active',...date};
const l={containerType:'LCL',pol:'西安',pod:'华沙',serviceScope:'port_to_port',volume:2,weight:800};
const fCases=[
 ['40HQ COC two boxes, one shipment fee',f,[fcl,soc],18150],
 ['40HQ SOC distinct amount',{...f,equipment:'SOC'},[fcl,soc],16150],
 ['no 20GP substitution',{...f,containerSize:'20GP'},[fcl,soc],null],
 ['no unspecified equipment',{...f,equipment:''},[fcl,soc],null],
 ['no missing equipment fallback',f,[{...fcl,equipment:null},soc],null],
 ['no door scope substitution',{...f,serviceScope:'door_to_station'},[fcl,soc],null],
 ['expired',f,[{...fcl,valid_until:'2026-12-09'}],null],
 ['future',f,[{...fcl,status:'indicative',valid_from:'2026-12-11'}],null],
 ['overlap not cheapest',f,[fcl,{...fcl,id:'duplicate',unit_price_low:1}],null],
 ['not published',f,[{...fcl,status:'draft'}],null],
];
const lCases=[
 ['Warsaw rail pilot',l,[lcl],452],
 ['heavy 8×5t bills 10',{...l,volume:8,weight:5000},[lcl],1860],
 ['minimum before ticket fee',{...l,volume:.5,weight:100},[lcl],350],
 ['missing weight returns rate only',{...l,weight:''},[lcl],176],
 ['bad weight',{...l,weight:-1},[lcl],null],
 ['door no station substitution',{...l,serviceScope:'door_to_station'},[lcl],null],
 ['expired',l,[{...lcl,valid_until:'2026-12-09'}],null],
 ['future reference hidden',l,[{...lcl,status:'indicative',valid_from:'2026-12-11'}],null],
 ['qualified station input',{...l,pol:'西安（铁路站）'},[lcl],452],
 ['no cheapest overlap',l,[lcl,{...lcl,id:'other',unit_price_low:2}],null],
];
for(const [label,form,rows,amount] of [...fCases,...lCases]){
 const got=estimate(form,rows,today);assert.equal(got?.low??null,amount,label);
}
assert.equal(estimate({...l,weight:''},[lcl],today).rateOnly,true);
assert.equal(beijingQuoteDate(new Date('2026-12-09T16:01:00Z')),today);
assert.equal(checkLclCargoRestrictions({...l,volume:26}).manualRequired,true);
assert.equal(checkLclCargoRestrictions({...l,cargoRisk:'special'}).manualRequired,true);
const api=readFileSync(new URL('../src/api/publicQuotes.js',import.meta.url),'utf8');
assert.match(api,/\.rpc\('freight_website_approved_quotes'/);
assert.doesNotMatch(api,/freight_website_(indicative|completed|sale_rates|fcl_|linehaul|pickup)/);
const ui=readFileSync(new URL('../src/components/PublicQuoteFlow.jsx',import.meta.url),'utf8');
assert.match(ui,/restrictions.manualRequired/);
assert.match(ui,/to="\/account\/inquiries"/);
assert.match(ui,/createPublic\(pendingPayload.current,\{notify:false\}\)/);
console.log('20 FCL/LCL match cases and publication, scope, restrictions and inquiry boundaries passed.');

const options=publishedOptions(f,[fcl,soc,{...fcl,id:'other',status:'indicative',unit_price_low:8000,unit_price_high:8000}],today).options;
assert.deepEqual(options.map(o=>[o.quoteId,o.low,o.indicative]),[['other',16150,true],['test-coc',18150,false]]);
assert.equal(publishedOptions(f,[soc],today),null);

const lclReference={...lcl,id:'lcl-reference',unit_price_low:135,unit_price_high:135,status:'indicative',rate_only:true};
const lclOptions=publishedOptions(l,[lclReference,lcl],today).options;
assert.deepEqual(lclOptions.map(x=>[x.quoteId,x.low,x.rateOnly]),[['test-lcl',452,false],['lcl-reference',135,true]]);
assert.equal(lclOptions[1].bookingReview,true);
assert.equal(lclOptions[1].quantity,null);
assert.equal(publishedOptions({...l,volume:-1},[lclReference,lcl],today),null);
assert.match(ui,/estimate.bookingReview/);
console.log('Verified mixed LCL options with reference-only rates and no automatic shipment total.');
