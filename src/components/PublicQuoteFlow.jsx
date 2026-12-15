import {useEffect, useRef, useState} from 'react';
import {destinationRegion,destinationRegions} from '../lib/destinationRegions';
import {originAreas,originCitiesByArea} from '../lib/originCities';
import {Link,useLocation} from 'react-router';
import {getPublicQuoteEstimate,getPricedDestinationChoices} from '../api/publicQuotes';
import {checkLclCargoRestrictions,lclTermsZh,lclTermsEn} from '../lib/lclQuoteRestrictions';
import {fclQuoteTerms} from '../lib/fclQuoteTerms';
import {leadsApi} from '../api/leads';
import {usePersistentFormDraft} from '../hooks/usePersistentFormDraft';
import {captureAcquisitionAttribution} from '../lib/acquisitionAttribution';


// Display-only bilingual names. Keep original station/city values for price matching.
const bilingualNames={
'上海':'Shanghai','宁波':'Ningbo','杭州':'Hangzhou','义乌':'Yiwu','温州':'Wenzhou','嘉兴':'Jiaxing','湖州':'Huzhou','绍兴':'Shaoxing','金华':'Jinhua','南京':'Nanjing','苏州':'Suzhou','太仓':'Taicang','昆山':'Kunshan','无锡':'Wuxi','常州':'Changzhou','南通':'Nantong','镇江':'Zhenjiang','扬州':'Yangzhou','徐州':'Xuzhou','合肥':'Hefei','芜湖':'Wuhu','济南':'Jinan','青岛':'Qingdao','烟台':'Yantai','临沂':'Linyi','潍坊':'Weifang','厦门':'Xiamen','福州':'Fuzhou','泉州':'Quanzhou','南昌':'Nanchang','深圳':'Shenzhen','广州':'Guangzhou','东莞':'Dongguan','佛山':'Foshan','中山':'Zhongshan','珠海':'Zhuhai','惠州':'Huizhou','汕头':'Shantou','南宁':'Nanning','柳州':'Liuzhou','桂林':'Guilin','海口':'Haikou','三亚':'Sanya','北京':'Beijing','天津':'Tianjin','石家庄':'Shijiazhuang','唐山':'Tangshan','保定':'Baoding','廊坊':'Langfang','太原':'Taiyuan','大同':'Datong','呼和浩特':'Hohhot','包头':'Baotou','郑州':'Zhengzhou','洛阳':'Luoyang','武汉':'Wuhan','襄阳':'Xiangyang','长沙':'Changsha','株洲':'Zhuzhou','岳阳':'Yueyang','成都':'Chengdu','重庆':'Chongqing','贵阳':'Guiyang','昆明':'Kunming','绵阳':'Mianyang','德阳':'Deyang','宜宾':'Yibin','遵义':'Zunyi','南充':'Nanchong','西安':"Xi'an",'咸阳':'Xianyang','宝鸡':'Baoji','兰州':'Lanzhou','银川':'Yinchuan','西宁':'Xining','乌鲁木齐':'Urumqi','霍尔果斯':'Khorgos','阿拉山口':'Alashankou','沈阳':'Shenyang','大连':'Dalian','长春':'Changchun','哈尔滨':'Harbin','满洲里':'Manzhouli','齐齐哈尔':'Qiqihar',
'伊斯坦布尔':'Istanbul','土耳其':'Turkey','伦敦':'London','俄罗斯':'Russia','克列西哈':'Kleshchikha','莫斯科':'Moscow','圣彼得堡':'Saint Petersburg','叶卡捷琳堡':'Yekaterinburg','新西伯利亚':'Novosibirsk','赤塔':'Chita','伊尔库茨克':'Irkutsk','后贝加尔':'Zabaikalsk','汉堡':'Hamburg','杜伊斯堡':'Duisburg','不来梅':'Bremen','慕尼黑':'Munich','柏林':'Berlin','马拉舍维奇':'Małaszewicze','华沙':'Warsaw','罗兹':'Łódź','罗德兹':'Łódź','格但斯克':'Gdańsk','卡托维兹':'Katowice','布拉格':'Prague','布尔诺':'Brno','布达佩斯':'Budapest','米兰':'Milan','维罗纳':'Verona','巴黎':'Paris','里昂':'Lyon','鹿特丹':'Rotterdam','阿姆斯特丹':'Amsterdam','列日':'Liège','曼海姆':'Mannheim','科隆':'Cologne','维也纳':'Vienna','贝尔格莱德':'Belgrade','阿拉木图':'Almaty','阿斯塔纳':'Astana','阿腾科里':'Altynkol','多斯特克':'Dostyk','塔什干':'Tashkent','比什凯克':'Bishkek','杜尚别':'Dushanbe','阿什哈巴德':'Ashgabat','德黑兰':'Tehran','巴库':'Baku','喀布尔':'Kabul','切斯卡特热博瓦':'Česká Třebová','丝林':'Sławków','伊斯坦布尔（土耳其）':'Istanbul (Turkey)','南线':'Southern route','时刻表':'Timetabled service','德国':'Germany','波兰':'Poland','捷克':'Czechia','匈牙利':'Hungary','意大利':'Italy','法国':'France','荷兰':'Netherlands','比利时':'Belgium','英国':'United Kingdom','奥地利':'Austria','哈萨克斯坦':'Kazakhstan'
};
const englishLabel=(value)=>{const source=String(value||'');let output=source;for(const [cn,en] of Object.entries(bilingualNames).sort((a,b)=>b[0].length-a[0].length)){output=output.split(cn).join(en)}return output===source?source:output+' / '+source};

const empty = {pol:'',loadingArea:'',emptyPickupCity:'',pod:'',containerType:'FCL',containerSize:'',equipment:'',quantity:'',volume:'',weight:'',pieceLength:'',pieceWidth:'',pieceHeight:'',pieceWeight:'',cargoRisk:'unspecified',serviceScope:'',cargo:'',notes:'',name:'',contact:''};
const quoteScope=scope=>['port_to_port','door_to_station'].includes(scope)?scope:'';
const inputClass='w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100';
export default function PublicQuoteFlow({locale='en'}) {
 const zh=locale==='zh', t=(a,b)=>zh?a:b;
 const location=useLocation();
 const [form,setForm,draft]=usePersistentFormDraft('eurasiago:unified-quote',empty);
 const [status,setStatus]=useState('idle'),[estimate,setEstimate]=useState(null),[contactOpen,setContactOpen]=useState(false),[sending,setSending]=useState(false),[message,setMessage]=useState('');
 const [saved,setSaved]=useState(null);
 const submitting=useRef(false);
 const pendingPayload=useRef(null);
 const [loadingSeconds,setLoadingSeconds]=useState(0);
 useEffect(()=>{if(status!=='loading'){setLoadingSeconds(0);return undefined;}const started=Date.now();const timer=window.setInterval(()=>setLoadingSeconds(Math.floor((Date.now()-started)/1000)),1000);return ()=>window.clearInterval(timer);},[status]);
 const [resolvedScope,setResolvedScope]=useState(null);
 const [originArea,setOriginArea]=useState('all');
 const [originFocused,setOriginFocused]=useState(false);
 const [destinationArea,setDestinationArea]=useState('all');
 const [destinationFocused,setDestinationFocused]=useState(false);
 const [pricedDestinations,setPricedDestinations]=useState([]),[destinationsLoading,setDestinationsLoading]=useState(true),[destinationsError,setDestinationsError]=useState(false);
 const revision=useRef(0);
 useEffect(()=>{
  let alive=true;
  getPricedDestinationChoices().then(rows=>{
    if(!alive)return;
    setPricedDestinations(rows);setDestinationsError(false);
  }).catch(()=>{if(alive)setDestinationsError(true);})
    .finally(()=>{if(alive)setDestinationsLoading(false);});
  return ()=>{alive=false;};
 },[]);
 const originMatches=originCitiesByArea(originArea).filter(city=>!form.pol.trim()||(city.includes(form.pol.trim())||englishLabel(city).toLowerCase().includes(form.pol.trim().toLowerCase()))).slice(0,30);
 const pricedRoutes=pricedDestinations.filter(r=>r.transport===(form.containerType==='FCL'?'fcl':'lcl'));
 const manualOnly=!destinationsLoading&&!destinationsError&&pricedRoutes.length===0;
 // Station choices are navigational, not a promise that a rate is available.
 const pricedStops=[...new Set(pricedDestinations.map(r=>String(r.destination||'').trim()).filter(Boolean))]
  .sort((a,b)=>a.localeCompare(b,zh?'zh-CN':'en'));
 const areaStops=pricedStops.filter(stop=>destinationArea==='all'||destinationRegion(stop)===destinationArea);
 const destinationMatches=areaStops.filter(stop=>!form.pod.trim()||(stop.toLowerCase().includes(form.pod.trim().toLowerCase())||englishLabel(stop).toLowerCase().includes(form.pod.trim().toLowerCase()))).slice(0,35);

 useEffect(()=>{
  const params=new URLSearchParams(location.search), values={};
  for(const key of Object.keys(empty))if(params.has(key))values[key]=params.get(key);
  if(params.has('origin'))values.pol=params.get('origin');
  if(params.has('destination'))values.pod=params.get('destination');
  if(['FBA','DDP'].includes(values.containerType))values.containerType='LCL';
  // Legacy links and saved drafts must not silently activate unsupported services.
  if ('serviceScope' in values) values.serviceScope=quoteScope(values.serviceScope);
  if(Object.keys(values).length)setForm(old=>({...old,...values}));
  pendingPayload.current=null;setSaved(null);revision.current++;setStatus('idle');setEstimate(null);setResolvedScope(null);setContactOpen(false);
 },[location.search]);
 function change(key,value){pendingPayload.current=null;setSaved(null);setForm(old=>key==='containerType'&&old.containerType!==value?{...old,containerType:value,pod:'',loadingArea:'',emptyPickupCity:''}:key==='pol'&&old.pol!==value?{...old,pol:value,loadingArea:'',emptyPickupCity:''}:{...old,[key]:value});setMessage('');if(!['name','contact','notes'].includes(key)){revision.current++;setEstimate(null);setResolvedScope(null);setStatus('idle');setContactOpen(false);}}
 async function calculate(event){
  event.preventDefault();pendingPayload.current=null;setSaved(null);const current=++revision.current;setMessage('');setEstimate(null);setResolvedScope(null);setContactOpen(false);
  if(!quoteScope(form.serviceScope))return setMessage(t('请先选择站到站或门到站。','Choose station-to-station or door-to-station.'));
  if(!form.pol.trim()||!form.pod.trim())return setMessage(t('请填写起始地和目的地。','Enter origin and destination.'));
  if(form.containerType==='FCL'&&form.quantity!==''&&(!Number.isInteger(Number(form.quantity))||Number(form.quantity)<1))return setMessage(t('箱量须为正整数。','Container quantity must be a positive integer.'));
  if(form.containerType==='FCL'&&(!['20GP','40HQ','45HQ'].includes(form.containerSize)||!['COC','SOC'].includes(form.equipment))){setStatus('unmatched');setContactOpen(true);setMessage(t('请明确箱型和 SOC/COC 后查看价格，也可先保存询价。','Choose a container size and SOC/COC for pricing, or save an inquiry.'));return;}
  const restrictions=checkLclCargoRestrictions(form);
  if(restrictions.manualRequired){setStatus('restricted');setMessage(t('这票货物触发特殊装载或加价条件，需要人工确认，暂不显示可能漏费的自动报价。','This cargo requires special handling or rate confirmation. Automatic pricing is withheld to avoid omitted fees.'));setContactOpen(true);return;}
  setStatus('loading');
  try{
   const scope=quoteScope(form.serviceScope);
   const quoteForm={...form,serviceScope:scope};
   const result=await getPublicQuoteEstimate(quoteForm);
   if(current!==revision.current)return;
   setResolvedScope(scope);setEstimate(result);if(!result)setContactOpen(true);if(current===revision.current)setStatus(result?'matched':'unmatched');
  }
  catch{if(current!==revision.current)return;setStatus('error');setContactOpen(true);}
 }
 async function submit(event){
  event.preventDefault();if(submitting.current)return;
  const notify=event.nativeEvent.submitter?.value==='notify';
  const current=revision.current;
  const contact=form.contact.trim(), email=contact.includes('@');
  if(!form.name.trim()||!(email?/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact):contact.replace(/\D/g,'').length>=5))return setMessage(t('请填写姓名和有效邮箱或电话。','Enter your name and a valid email or phone number.'));
  if(form.containerType==='LCL'&&(!(Number(form.volume)>0)||!(Number(form.weight)>0))){setContactOpen(true);return setMessage(t('拼箱询价必须填写货物体积（CBM）和毛重（KG），请补全后提交。','LCL inquiries require cargo volume (CBM) and gross weight (KG). Please complete both fields.'));}
  if(form.containerType==='FCL'&&(!Number.isInteger(Number(form.quantity||1))||!(Number(form.quantity||1)>0))){setContactOpen(true);return setMessage(t('整箱询价请填写箱量。','Please enter the number of containers.'));}
  if(!form.pol.trim()||!form.pod.trim()){setContactOpen(true);return setMessage(t('请填写起运地和目的站。','Please enter origin and destination.'));}
  submitting.current=true;setSending(true);setMessage('');
  try{
   pendingPayload.current ??= {...captureAcquisitionAttribution({defaultSourceType:'website_form',touchpoint:'unified_quote'}).leadFields,contact_name:form.name.trim(),company_name:form.name.trim(),email:email?contact:null,phone:email?null:contact,origin:form.pol,destination:form.pod,cargo_desc:form.cargo||null,volume_cbm:Number(form.volume)||0,weight_kg:Number(form.weight)||0,source_type:'website_form',transport_mode_interest:'rail',shipment_type_interest:form.containerType==='FCL'?'FCL':'LCL',status:'new',message:JSON.stringify({inquiryIntent:notify?'consult':'save_only',source:location.pathname,service:form.containerType,scope:resolvedScope||quoteScope(form.serviceScope),container:form.containerSize||'auto',equipment:form.equipment||'auto',quantity:form.quantity||1,loadingArea:form.loadingArea||null,emptyPickupCity:form.emptyPickupCity||null,notes:form.notes,cargoRisk:form.cargoRisk,pieceDimensions:{lengthM:form.pieceLength,widthM:form.pieceWidth,heightM:form.pieceHeight,weightKg:form.pieceWeight},reviewFlags:checkLclCargoRestrictions(form).reasons,quoteOptions:estimate?.options?.map(o=>({id:o.quoteId,amount:o.low,currency:o.currency})),estimate:estimate&&!((estimate.options?.length||0)>1)?{quoteId:estimate.quoteId,currency:estimate.currency,low:estimate.low,high:estimate.high,rateOnly:estimate.rateOnly,railSubtotal:estimate.railSubtotal,partial:estimate.partial,shipmentFee:estimate.shipmentFee,optionalPickup:estimate.optionalPickup,pickupDistance:estimate.pickupDistance,missingCosts:estimate.missingCosts,indicative:estimate.indicative,validFrom:estimate.validFrom,validUntil:estimate.validUntil,quantity:estimate.quantity,unit:estimate.unit,unitPrice:estimate.unitPrice,railQty:estimate.railQty,railwaySubtotal:estimate.railwaySubtotal,domesticLinehaul:estimate.domesticLinehaul,domesticLinehaulIncluded:estimate.domesticLinehaulIncluded,consolidationStation:estimate.consolidationStation,receivingWarehouseCity:estimate.receivingWarehouseCity,note:estimate.note}:null})};
   const inquiry=saved || (await leadsApi.createPublic(pendingPayload.current,{notify:false})).data;
   if(current!==revision.current)return;
   setSaved(inquiry);
   if(!notify){setMessage(t('询价已保存，编号：','Inquiry saved. Reference: ')+inquiry.lead_no);return;}
   const notificationStatus=await leadsApi.notifyPublicInquiry(inquiry.id);
   if(current!==revision.current)return;
   setMessage(t('询价编号：','Inquiry reference: ')+inquiry.lead_no+' · '+(notificationStatus==='sent'?t(email?'询盘已保存，已向客户邮箱和业务邮箱发送同一封邮件，请使用“回复全部”沟通。':'询盘已保存，已邮件通知业务人员；如需客户邮件副本，请提供邮箱。',email?'Inquiry saved. Customer and sales share one email conversation; use Reply All.':'Inquiry saved. Sales was notified; enter an email to receive a customer copy.'):t('询盘已保存，邮件通知待确认，无需重复提交。','Inquiry saved. Email notification is unconfirmed; please do not resubmit.')));
   if(notificationStatus!=='sent')return;
   setStatus('submitted');setContactOpen(false);draft.clearDraft({...form,name:'',contact:''});
  }catch{setMessage(t('提交结果未确认，信息已保留。请稍后重试或联系销售。','Submission is unconfirmed. Your details are preserved; retry later or contact sales.'));}
  finally{submitting.current=false;setSending(false);}
 }
 const fields=(key,label,props={})=><label className="grid gap-1.5 text-sm font-medium text-slate-700"><span>{label}</span><input className={inputClass} value={form[key]} onChange={e=>change(key,e.target.value)} {...props}/></label>;
 return <section id="public-quote" className="mx-auto max-w-6xl rounded-2xl border border-slate-200 bg-white p-4 shadow-lg shadow-slate-900/10 sm:p-6 lg:p-7">
  <h1 className="text-2xl font-bold text-slate-950">{t('获取运费报价','Get a freight quote')}</h1>
  <p className="mt-2 text-sm text-slate-500">{t('选择服务范围，查看已发布运费。','Choose a service scope to check published rates.')}</p>
  <form onSubmit={calculate} className="mt-4"><fieldset disabled={sending} className="space-y-3">
   <fieldset disabled={sending} className="grid grid-cols-2 gap-2" aria-label={t('选择运输方式','Choose shipment type')}>
    {[
      {id:'FCL',cn:'整柜 FCL',en:'Full Container · FCL',hintCn:'按箱型 / 箱量报价',hintEn:'Container & quantity'},
      {id:'LCL',cn:'拼箱 LCL',en:'Less than Container · LCL',hintCn:'按体积 / 毛重报价',hintEn:'Volume & weight'}
    ].map(mode=><button key={mode.id} type="button" onClick={()=>change('containerType',mode.id)}
      aria-pressed={form.containerType===mode.id}
      className={`rounded-xl border px-3 py-2.5 text-left transition-colors ${form.containerType===mode.id?'border-blue-600 bg-blue-50 text-blue-950 ring-1 ring-blue-600':'border-slate-200 bg-white text-slate-600 hover:border-blue-300'}`}>
      <span className="block text-sm font-bold">{zh?mode.cn:mode.en}</span>
      <span className="mt-0.5 block text-xs opacity-70">{zh?mode.hintCn:mode.hintEn}</span>
     </button>)}
   </fieldset>
   <fieldset disabled={sending} className="grid gap-x-3 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
    
    <div className="grid gap-1.5 text-sm font-medium text-slate-700">
      <span>{t('起运地 / 提货地点','Origin / Pickup Location')}</span>
      <div className="grid grid-cols-[minmax(0,0.38fr)_minmax(0,0.62fr)] gap-2">
        <select className={inputClass} value={originArea} aria-label={t('国内起运地区域','Origin region')} onChange={e=>{setOriginArea(e.target.value);setOriginFocused(true)}}>
          {originAreas.map(([id,cn,en])=><option key={id} value={id}>{zh?cn:en}</option>)}
        </select>
        <div className="relative min-w-0">
          <input className={inputClass} value={form.pol} required autoComplete="off"
            aria-label={t('起运城市','Origin city')} aria-expanded={originFocused}
            onFocus={()=>setOriginFocused(true)} onBlur={()=>setOriginFocused(false)}
            onChange={e=>{change('pol',e.target.value);setOriginFocused(true)}}
            placeholder={t('选择或输入城市','Search city (English / 中文)')}/>
          {originFocused&&<div role="listbox" aria-label={t('国内起运城市建议','Origin city suggestions')} className="absolute left-0 right-0 top-full z-30 mt-1 max-h-60 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-xl">
            {originMatches.length?originMatches.map(city=><button key={city} type="button" role="option" aria-selected={form.pol===city}
              onMouseDown={e=>e.preventDefault()} onClick={()=>{change('pol',city);setOriginFocused(false)}}
              className="block w-full rounded-lg px-3 py-2 text-left text-sm font-normal hover:bg-blue-50 focus:bg-blue-50" >{zh?city:englishLabel(city)}</button>):<div className="px-3 py-2 text-xs font-normal text-slate-500">{t('未找到匹配城市，可直接输入','No match; enter any city')}</div>}
          </div>}
        </div>
      </div>
    </div>
    <div className="grid gap-1.5 text-sm font-medium text-slate-700">
      <span>{t('目的地 / 铁路目的站','Destination / Rail Terminal')}</span>
      <datalist id="eurasiago-pricing-destinations">{pricedStops.map(stop=><option key={stop} value={stop}/>)}</datalist>
      <div className="grid grid-cols-[minmax(0,0.38fr)_minmax(0,0.62fr)] gap-2">
        <select className={inputClass} aria-label={t('目的地区域','Destination region')} value={destinationArea} onChange={e=>{setDestinationArea(e.target.value);setDestinationFocused(true);}}>
          {destinationRegions.map(([id,cn,en])=><option key={id} value={id}>{zh?cn:en}</option>)}
        </select>
        <div className="relative min-w-0">
          <input className={inputClass} required value={form.pod} autoComplete="off"
            onFocus={()=>setDestinationFocused(true)} onBlur={()=>setDestinationFocused(false)}
            onChange={e=>{change('pod',e.target.value);setDestinationFocused(true)}}
            placeholder={t('搜索或输入目的站','Search terminal (English / 中文)')}
            aria-label={t('目的站','Destination station')} aria-expanded={destinationFocused}/>
          {destinationFocused&&areaStops.length>0&&<div className="absolute left-0 right-0 top-full z-30 mt-1 max-h-60 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-xl" role="listbox" aria-label={t('目的站建议','Destination suggestions')}>
            {destinationMatches.length?destinationMatches.map(stop=><button key={stop} type="button" role="option" aria-selected={form.pod===stop}
              onMouseDown={e=>e.preventDefault()} onClick={()=>{change('pod',stop);setDestinationFocused(false)}}
              className="block w-full rounded-lg px-3 py-2 text-left text-sm font-normal hover:bg-blue-50 focus:bg-blue-50" >{zh?stop:englishLabel(stop)}</button>):<div className="px-3 py-2 text-xs font-normal text-slate-500">{t('没有匹配站点，可直接输入','No matches; you can type a destination')}</div>}
          </div>}
        </div>
      </div>
      <span className="text-xs font-normal text-slate-500" aria-live="polite">
        {destinationsLoading?t('正在读取目的站…','Loading destinations…'):destinationsError?t('站点列表暂不可用，可手动填写','Station list unavailable; type a destination'):manualOnly?t('该运输方式暂无在线价格，请填写目的站申请人工报价。','No online rates for this mode. Enter a destination to request a quote.'):zh?'当前区域 '+areaStops.length+' 个目的站，也可手动输入其他站点':areaStops.length+' destinations in this region; other destinations may be typed'}
      </span>
    </div>
    {form.containerType==='FCL'?
      <><label className="grid gap-1.5 text-sm font-medium text-slate-700"><span>{t('箱型','Container size')}</span><select className={inputClass} value={form.containerSize} onChange={e=>change('containerSize',e.target.value)}><option value="">{t('自动匹配箱型','Auto match size')}</option>{['40HQ','40GP','20GP','45HQ'].map(value=><option key={value} value={value}>{value}</option>)}</select></label>
      <label className="grid gap-1.5 text-sm font-medium text-slate-700"><span>{t('用箱方式','SOC / COC')}</span><select className={inputClass} value={form.equipment} onChange={e=>change('equipment',e.target.value)}><option value="">{t('请选择','Select')}</option><option value="SOC">SOC</option><option value="COC">COC</option></select></label>
      {fields('quantity',t('箱量（默认1箱）','Quantity (default 1)'),{type:'number',min:1,step:1})}
      </>:
      <>{fields('volume',t('货物体积 CBM','Volume · CBM'),{type:'number',min:'0.001',step:'any'})}{fields('weight',t('毛重 KG','Gross weight · KG'),{type:'number',min:'0.001',step:'any'})}</>}
   </fieldset>

   <label className="grid gap-1.5 text-sm font-medium text-slate-700"><span>{t('服务范围','Service scope')}</span><select className={inputClass} value={quoteScope(form.serviceScope)} onChange={e=>change('serviceScope',e.target.value)}><option value="">{t('选择范围','Choose scope')}</option><option value="port_to_port">{t('站到站','Station to station')}</option><option value="door_to_station">{t('门到站','Door to station')}</option></select></label>
   <p className="text-xs text-slate-500">{t('门到站仅在有独立已发布门点价时出价；站到站不含提货。','Door-to-station pricing requires an approved door rate; station pricing excludes pickup.')}</p>
   <details className="rounded-xl bg-slate-50 px-4 py-3"><summary className="cursor-pointer text-sm text-slate-600">{t('更多信息（选填）','More details (optional)')}</summary><div className="mt-4 grid gap-4 sm:grid-cols-2">
    {form.containerType==='FCL'&&<>
      <label className="grid gap-1.5 text-sm font-medium text-slate-700"><span>{t('工厂装箱区县（选填）','Factory loading area (optional)')}</span>
       <input className={inputClass}  value={form.loadingArea} onChange={e=>change('loadingArea',e.target.value)}
        placeholder={t('如：上海市,浦东新区','e.g. Shanghai, Pudong')}/>
      </label>
      {fields('emptyPickupCity',t('空箱提箱城市（选填）','Empty-container pickup city (optional)'),{placeholder:t('如：上海；留空自动筛选','e.g. Shanghai; leave blank for options')})}

    </>}
    
    {fields('cargo',t('货物名称','Cargo'))}{fields('notes',t('补充要求','Additional requirements'))}
    {form.containerType==='LCL'&&<><label className="grid gap-1.5 text-sm"><span>{t('货物类型 / 特殊要求','Cargo classification')}</span><select className={inputClass} value={form.cargoRisk} onChange={e=>change('cargoRisk',e.target.value)}>
      <option value="unspecified">{t('未确认（按普通货参考）','Unspecified (general cargo reference)')}</option>
      <option value="general">{t('确认普通货，无危险或特殊属性','Confirmed ordinary cargo')}</option>
      <option value="special">{t('机械 / 模具 / 车辆 / 玻璃 / 化工品 / 金属等','Machinery / molds / vehicles / glass / chemicals / metal')}</option>
      <option value="restricted">{t('危险品 / 电池 / 含油 / 制冷剂 / 磁性 / 气液压装置 / 易腐','Restricted: DG / battery / oil / refrigerant / magnetic / pneumatic / perishable')}</option>
     </select></label>
    <div className="col-span-full grid grid-cols-2 gap-3 sm:grid-cols-4">
     {fields('pieceLength',t('最长单件长（米）','Longest piece (m)'),{type:'number',min:0,step:'any'})}
     {fields('pieceWidth',t('最宽单件宽（米）','Widest piece (m)'),{type:'number',min:0,step:'any'})}
     {fields('pieceHeight',t('最高单件高（米）','Tallest piece (m)'),{type:'number',min:0,step:'any'})}
     {fields('pieceWeight',t('最重单件重量（KG）','Heaviest piece (kg)'),{type:'number',min:0,step:'any'})}
    </div></>}
   </div></details>
   {form.containerType==='LCL'&&checkLclCargoRestrictions(form).manualRequired&&<div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900"><strong>{t('特殊货物：需要人工确认','Special cargo: manual review required')}</strong><ul className="mt-2 list-disc space-y-1 pl-5">{checkLclCargoRestrictions(form).notices.map((line,i)=><li key={i}>{zh?line:({bulkShipment:lclTermsEn[0],oversizePiece:lclTermsEn[2],excludedCargo:lclTermsEn[6],specialCargo:lclTermsEn[5]})[checkLclCargoRestrictions(form).reasons[i]]}</li>)}</ul></div>}
   {form.containerType==='LCL'&&<details className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3"><summary className="cursor-pointer text-sm font-medium text-slate-700">{t('拼箱运输须知（7条）','LCL shipping notes (7 points)')}</summary><ol className="mt-3 list-decimal space-y-2 pl-5 text-xs leading-6 text-slate-600">{(zh?lclTermsZh:lclTermsEn).map((term,i)=><li key={i}>{term}</li>)}</ol><p className="mt-2 text-xs text-slate-500">{t('超限与特殊货物需人工确认；商检、查验及额外作业费不包含在自动参考价中。','Oversize and special cargo require approval; inspections and extra handling are not included in automated reference rates.')}</p></details>}
   <button disabled={status==='loading'||sending} className="w-full rounded-xl bg-blue-600 px-5 py-3 font-semibold text-white transition hover:bg-blue-700 disabled:opacity-50">{status==='loading'?t('正在匹配报价…','Matching rates…'):manualOnly?t('申请人工报价','Request a quote'):t('查看价格','Check price')}</button>
   {status==='loading'&&<div role="status" aria-live="polite" className="mt-3 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900"><span className="inline-block h-3 w-3 animate-spin rounded-full border-2 border-blue-600 border-t-transparent align-middle"/> <span className="ml-2">{loadingSeconds<4?t('正在查询已发布运费…','Checking published rates…'):loadingSeconds<10?t('正在核对费用组合，请稍候…','Verifying cost components, please wait…'):t('查询耗时较长，仍在处理，请勿重复点击。','This is taking longer than expected. Still working; please do not resubmit.')}</span><span className="ml-2 text-xs">{loadingSeconds}s</span></div>}
  </fieldset></form>
  <div aria-live="polite" className="mt-4">
   {estimate?.options?.length>1&&<h3 className="font-semibold">{t('可选班列方案','Rail options')} · {estimate.options.length}</h3>}
   {estimate&&(estimate.options||[estimate]).map((estimate,index)=><div key={estimate.quoteId} className="rounded-xl bg-blue-50 p-5">
    {(form.containerType==='FCL'||estimate.rateOnly||index>0)&&<div className="mb-2 font-bold text-blue-950">{t('方案','Option')} {index+1} · {({快线:t('快线','Express'),时刻表:t('时刻表','Scheduled'),普线:t('普线','Standard')})[estimate.note?.split(' · ')[0]]||(form.containerType==='FCL'?t('铁路整箱','Rail FCL'):t('铁路拼箱','Rail LCL'))}</div>}
    {estimate.indicative&&form.containerType==='FCL'&&<p className="mb-2 text-sm text-amber-800">{t('参考价，附加费、配对和订舱条件需另行确认。','Indicative only. Confirm surcharges, pairing and booking conditions.')}</p>}
    <div className="text-sm font-semibold text-blue-800">{estimate.rateOnly?t('每计费方单价（非总价）','Price per chargeable CBM (not a total)'):estimate.indicative?t('已授权参考价','Approved indicative price'):t('已发布运费','Published freight')}</div>
    <div className="mt-1 text-3xl font-bold text-blue-950">{estimate.currency} {estimate.low.toLocaleString(undefined,{maximumFractionDigits:2})}{estimate.high!==estimate.low?'–'+estimate.high.toLocaleString(undefined,{maximumFractionDigits:2}):''}</div>
    <p className="mt-2 text-sm text-blue-800">{estimate.bookingReview?t('仅供参考，不提供自动整票价。附加费及订舱条件由销售确认。','Reference only. No automated total; confirm surcharges and booking with sales.'):estimate.rateOnly?t('填写体积和重量后才可算整票。','Enter volume and weight to calculate the shipment total.'):form.containerType==='FCL'?t(`按 ${estimate.quantity} × ${estimate.container} ${estimate.equipment} 计费`,`For ${estimate.quantity} × ${estimate.container} ${estimate.equipment}`):t(`按 ${estimate.quantity.toLocaleString()} 计费方`,`For ${estimate.quantity.toLocaleString()} chargeable CBM`)}</p>
    {!estimate.rateOnly&&<p className="text-xs text-blue-800">{t('每票费已计入：','Shipment fee included: ')}{estimate.currency} {estimate.shipmentFee.toLocaleString()} · {t('最低运费（不含票费）：','Minimum freight before shipment fee: ')}{estimate.currency} {estimate.minimumCharge.toLocaleString()}</p>}
    <p className="mt-2 text-xs text-blue-800">{resolvedScope==='door_to_station'?t('门到站','Door to station'):t('站到站：不含门点提货、报关、境外配送和未列明服务。','Station to station: pickup, customs, destination delivery and unlisted services excluded.')}</p>
    <p className="text-xs text-blue-800">{t('有效期','Validity')}: {estimate.validFrom} {t('至','to')} {estimate.validUntil}</p>
   </div>)}
   {(status==='error'||status==='restricted'||status==='unmatched')&&<p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-700">{status==='error'?t('暂时无法连接报价服务，可留下联系方式由人工报价。','The rate service is unavailable. Leave your contact for a manual quote.'):status==='restricted'?t('特殊货物或超过25方/7吨，暂不提供自动总价；请提交人工询盘。','Special cargo or over 25 CBM / 7 tonnes: automatic total withheld; request a quotation.'):t('暂无符合这些条件的报价，可保存询价或请销售人工确认。','No rate matches these details. Save an inquiry or ask sales to confirm.')}</p>}
   {message&&<p role="status" className="mt-3 rounded-xl bg-slate-50 p-4 text-sm">{message}</p>}
  </div>
  {(contactOpen||status==='matched'||status==='unmatched')&&status!=='submitted'&&<form onSubmit={submit} className="mt-4 space-y-4 border-t border-slate-100 pt-4">
   <Link to="/account/inquiries" className="text-sm font-semibold text-blue-700 underline">{t('已有授权账号？在客户中心查看和跟进已有询价','Have an authorized account? View and follow existing inquiries in the customer centre')}</Link>
   <div className="grid gap-4 sm:grid-cols-2">{fields('name',t('联系人','Name'),{required:true,disabled:sending})}{fields('contact',t('邮箱或电话 / WhatsApp','Email or phone / WhatsApp'),{required:true,disabled:sending})}</div>
   <div className="grid gap-3 sm:grid-cols-2">
    <button type="submit" value="save" disabled={sending||Boolean(saved)} className="rounded-xl border border-blue-600 px-4 py-3 font-semibold text-blue-700 disabled:opacity-50">{saved?t('已保存','Saved'):t('保存询价','Save inquiry')}</button>
    <button type="submit" value="notify" disabled={sending} className="rounded-xl bg-slate-950 px-4 py-3 font-semibold text-white disabled:opacity-50">{t('邮件咨询此方案','Request a confirmed rate by email')}</button>
   </div>
  </form>}
  {form.containerType==='FCL'&&<details className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
   <summary className="cursor-pointer font-semibold text-slate-800">{t('整柜报价注意事项（13条）','FCL quotation remarks (13 points)')}</summary>
   <p className="mt-2 text-xs text-slate-500">{t('实际有效期、费用包含范围、免费用箱期及附加费以具体方案和订舱确认为准。','Validity, included services, free container use and surcharges depend on the selected rate and booking confirmation.')}</p>
   <ol className="mt-3 list-decimal space-y-2 pl-5 text-xs leading-6">
    {fclQuoteTerms.map((item,i)=><li key={i}>{zh?item.zh:item.en}</li>)}
   </ol>
  </details>}
  <p className="mt-4 text-xs text-slate-400">{t('预估价仅供参考，最终以确认的服务范围和正式报价为准。','Indicative pricing; final scope and quotation require confirmation.')}</p>
 </section>;
}
