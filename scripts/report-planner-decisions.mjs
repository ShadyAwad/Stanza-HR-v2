import {interpretDates} from '../src/lib/report-dates.mjs';
import {definitions,reportParameterNames} from '../src/server/intelligent-router/report-definitions.ts';

const measures={
 payroll_tax:['payroll tax','ضريبة الرواتب',/tax|ضريب/iu],
 sales_forecast:['sales forecast','توقعات المبيعات',/sales|revenue|مبيعات|إيرادات/iu],
 insurance_premium:['insurance premiums','أقساط التأمين',/insurance|premium|تأمين/iu],
 equity_compensation:['stock options','خيارات الأسهم',/stock|equity|أسهم/iu],
 performance_rating:['performance rating','تقييم الأداء',/performance|appraisal|أداء/iu],
 travel_expense:['travel expenses','مصاريف السفر',/expense|reimburs|مصاريف|نفقات/iu],
 overtime_pay:['overtime compensation','أجر العمل الإضافي',/overtime|إضافي/iu],
 commission:['commission','العمولة',/commission|عمول/iu],
};
const choice=values=>({type:'string',enum:values});
const measurementSchema={type:'object',additionalProperties:false,required:['measurement'],properties:{
 measurement:choice(['report_data','unclear',...Object.keys(measures)])}};
const registryKeys=new Set(Object.values(definitions).flatMap(d=>[...Object.keys(d.metrics),...d.columns]));
function message(code,text){return {code,text,claims:[],state:code==='UNSUPPORTED_METRIC'?'unsupported':'clarify'};}
function explicitStatus(q){return /\b(approved|pending|rejected)\b|معتمد|موافق|معلق|مرفوض/iu.test(q);}
function requestedWindow(question,timezone,now){
 const dates=interpretDates(question,timezone,now);
 return dates.kind==='complete'?[dates.from,dates.to]:null;
}
export async function decide({question,plan,catalog,usage,infer,locale,scope,timezone='UTC',now=new Date()}){
 const ar=locale==='ar',context={reportId:plan.reportId,scope,timezone,page:plan.page,pageSize:plan.pageSize};
 const clarification=(code,en,arabic,field)=>({kind:'clarify',field,context,plan:{...plan,action:'clarify'},answer:message(code,ar?arabic:en)});
 if(plan.action==='get_report_result')return {kind:'retrieve',plan};
 const hints=Object.entries(measures).filter(([,m])=>m[2].test(question));
 if(hints.length||plan.action==='list_report_types'){
  let measurement='unclear';
  if(hints.length===1){
   const [candidate,labels]=hints[0];
   const schema={type:'object',additionalProperties:false,required:['requested'],properties:{requested:{type:'boolean'}}};
   const response=await infer('Read the question in its own language. Is the user asking for the actual measurement "'+labels[0]+' / '+labels[1]+'"? True if that quantity is requested. False if it only names a period or is background to another quantity. User question: '+question,schema,usage);
   measurement=response.requested===true?candidate:'report_data';
  }else{
   const response=await infer('Identify the quantity requested. Use report_data for ordinary recorded attendance, scheduled roster or leave data. Use unclear if unknown. Question: '+question,measurementSchema,usage);
   measurement=response.measurement;
  }
  const m=Object.hasOwn(measures,measurement)?measures[measurement]:null;
  if(m&&m[2].test(question)&&!registryKeys.has(measurement)){
   const name=m[ar?1:0];
   return {kind:'unsupported',measurement,context,plan:{...plan,action:'list_report_types',reportId:'none'},
    answer:message('UNSUPPORTED_METRIC',ar?'لا توفر تعريفات التقارير مقياس «'+name+'» أو طريقة حسابه.':'The report definitions provide no measure or calculation for '+name+'.')};
  }
  if(plan.action==='list_report_types'&&!hints.length)return {kind:'discover',plan};
  if(measurement!=='report_data')return clarification('CLARIFY_MEASUREMENT','Which measurement do you need?','ما المقياس الذي تحتاجه؟','measurement');
 }
 const window=requestedWindow(question,timezone,now);
 if(!window)return clarification('CLARIFY_DATES','What start and end dates should I use for this reporting period?','ما تاريخ بداية فترة التقرير وما تاريخ نهايتها؟','dateRange');
 if(plan.action!=='run_report'||!Object.hasOwn(definitions,plan.reportId))return clarification('CLARIFY_REPORT','Which report should I use?','أي تقرير تريد استخدامه؟','reportId');
 const parameters=reportParameterNames(plan.reportId);
 if(!parameters.includes('status')&&explicitStatus(question))
  return clarification('UNSUPPORTED_PARAMETER','This report does not accept a status filter. Would you like to change the request?','لا يقبل هذا التقرير مرشح الحالة. هل تريد تعديل الطلب؟','status');
 let corrected=plan,retries=0;
 if(!parameters.includes('status')&&plan.status!=='all'){
  const schema={type:'object',additionalProperties:false,required:['decision'],properties:{decision:choice(['withdraw_unrequested_filter','clarify'])}};
  const repair=await infer('The proposed status filter is invalid for this report. If the user did not request status, explicitly withdraw the proposed filter. Otherwise clarify. Question: '+question,schema,usage);
  retries=1;
  if(repair.decision!=='withdraw_unrequested_filter')return {...clarification('CLARIFY_FILTER','Which filter do you need?','ما المرشح المطلوب؟','status'),retries};
  corrected={...plan,status:'all'};
 }
 if(plan.scope!==scope)return clarification('CLARIFY_SCOPE','Which reporting scope do you intend?','ما نطاق التقرير الذي تريده؟','scope');
 return {kind:'execute',plan:{...corrected,from:window[0],to:window[1],timezone},retries,context};
}
