import {interpretDates,validDate as valid,validRange} from '../src/lib/report-dates.mjs';
import {randomUUID} from 'node:crypto';
import {definitions,reportParameterNames} from '../src/server/intelligent-router/report-definitions.ts';

export class ReportContinuation{
 #pending; #clock;
 constructor(clock=Date.now){this.#clock=clock;}
 start(intent,binding){
  this.#pending=undefined;
  const {reportId,metric,scope,timezone,status='all',page=1,pageSize=25,from,to,locale='en'}=intent;
  if(!binding||binding.length>160||!Object.hasOwn(definitions,reportId)||!Object.hasOwn(definitions[reportId].metrics,metric)||
     !['self','team','company'].includes(scope)||!['en','ar'].includes(locale)||typeof timezone!=='string'||timezone.length>80||
     !Number.isInteger(page)||page<1||page>10000||!Number.isInteger(pageSize)||pageSize<1||pageSize>100||
     (status!=='all'&&(!reportParameterNames(reportId).includes('status')||!['approved','pending','rejected'].includes(status)))||
     (from&&!valid(from))||(to&&!valid(to))||(from&&to)||intent.employeeId||intent.tenantId)throw Error('INVALID_CONTINUATION_INTENT');
  new Intl.DateTimeFormat('en',{timeZone:timezone});
  const at=this.#clock();
  this.#pending={id:randomUUID(),binding,at,attempts:0,intent:{reportId,metric,scope,timezone,status,page,pageSize,locale,from,to}};
  return this.#ask('CLARIFY_DATES');
 }
 #ask(code){
  const p=this.#pending,{from,to,locale}=p.intent;
  const field=from?'to':to?'from':'dateRange';
  const names={from:['What is the start date?','ما تاريخ البداية؟'],to:['What is the end date?','ما تاريخ النهاية؟'],dateRange:['What start and end dates should I use?','ما تاريخ بداية الفترة وما تاريخ نهايتها؟']};
  p.question=names[field][locale==='ar'?1:0];return {kind:'clarify',code,field,text:p.question,id:p.id};
 }
 reply(id,binding,text){
  const p=this.#pending;
  if(!p||p.id!==id)return {kind:'unavailable'};
  if(p.binding!==binding)return {kind:'unavailable'};
  if(this.#clock()-p.at>=300000){this.#pending=undefined;return {kind:'unavailable'};}
  if(typeof text!=='string'||text.length>256||++p.attempts>4){this.#pending=undefined;return {kind:'expired'};}
  if(/^(cancel|إلغاء|الغاء)$/iu.test(text.trim())){this.#pending=undefined;return {kind:'cancelled'};}
  const dates=interpretDates(text,p.intent.timezone,p.at,{reply:true});
  if(!['boundary','single','complete'].includes(dates.kind))return this.#ask('RESTATE_DATES_OR_START_NEW');
  if(dates.single){
   if(p.intent.from||p.intent.to)dates[p.intent.from?'to':'from']=dates.single;
   else return this.#ask('SPECIFY_BOUNDARY');
  }
  for(const k of ['from','to'])if(p.intent[k]&&dates[k]&&dates[k]!==p.intent[k]&&!dates.correction)return this.#ask('CONFLICTING_DATES');
  const from=dates.from??p.intent.from,to=dates.to??p.intent.to;
  if(from&&to&&!validRange(from,to))return this.#ask('INVALID_RANGE');
  Object.assign(p.intent,{from,to});
  if(!from||!to)return this.#ask('CLARIFY_DATES');
  this.#pending=undefined; // Consume synchronously before any asynchronous authorization or execution.
  return {kind:'execute',request:{...p.intent}};
 }
}
