import { isSupabaseConfigured, publicSupabase as supabase } from '../lib/supabaseClient';
import { estimatePublishedQuote, normalizePublishedPlace } from '../lib/publicQuotePricing';
import { withRequestDeadline } from '../lib/requestDeadline';

async function loadPublishedRoutes(transport,origin,destination) {
 if (!isSupabaseConfigured || !supabase) throw new Error('Quote service is unavailable.');
 return withRequestDeadline(async signal => {
  const {data,error}=await supabase.rpc('freight_website_approved_quotes',{p_transport:transport,p_origin:origin,p_destination:destination}).abortSignal(signal);
  if(error)throw error;
  return Array.isArray(data)?data:[];
 });
}

export async function getPublicQuoteEstimate(form) {
 const rows=await loadPublishedRoutes(form.containerType==='FCL'?'fcl':'lcl',normalizePublishedPlace(form.pol),normalizePublishedPlace(form.pod));
 return estimatePublishedQuote(form,rows);
}

export async function getPricedDestinationChoices() {
 if (!isSupabaseConfigured || !supabase) return [];
 return withRequestDeadline(async signal=>{
  const {data,error}=await supabase.rpc('freight_website_approved_destinations').abortSignal(signal);
  if(error)throw error;
  return Array.isArray(data)?data:[];
 });
}
