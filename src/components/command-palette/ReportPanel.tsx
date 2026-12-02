import {ArrowLeft,FileChartColumn} from 'lucide-react';
import './report-panel.css';
import {interpretDates,relativeRange,validRange} from '../../lib/report-dates.mjs';
import {leaveStatuses} from '../../lib/report-descriptors.mjs';
import {reportFailure,verifiedAnswer} from '../../lib/verified-report-answer.mjs';
import {reportLabels,reportNotes} from '../../lib/report-arabic';
import {reportCsv} from '../../lib/report-csv';
import {useEffect,useRef,useState} from 'react';
import {apiFetch,apiUrl} from '../../lib/api';
import {reportTitles,type ReportKind,type ReportPreview as Preview,type ReportPreviewResponse} from '../../lib/report-interpretation';
type Result={reportId:ReportKind;dataTimestamp:string;scope:{type:string;employees:number};dateRange:{from:string;to:string;timezone:string};filters:{status:string|null};summary:Record<string,number|null>;metricDefinitions:Record<string,string>;table:{columns:string[];rows:Record<string,unknown>[]};pagination:{page:number;pageSize:number;total:number};warnings:string[];methodology:{sources:string[];grouping:string;window:string;team:string}};
const englishLabel=(s:string)=>s.charAt(0).toUpperCase()+s.slice(1).replaceAll('_',' ');
const print=(v:unknown)=>v==null?'—':Array.isArray(v)?v.join(', '):String(v);
const btn='stanza-interactive-control report-button rounded-lg border px-3 py-2 font-semibold disabled:opacity-45';
const field='stanza-form-control report-field w-full min-w-0 rounded-lg border px-3 py-2';
async function post(url:string,data:unknown,signal:AbortSignal){
 const r=await apiFetch(apiUrl('/api/command-router/'+url),{method:'POST',signal,headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
 const body=await r.json();if(!r.ok)throw Error(r.status===401?'AUTH_SESSION_REQUIRED':body.error?.code||body.code||'REPORT_FAILED');return body;
}
function csvPage(r:Result,full=false){
 const url=URL.createObjectURL(new Blob([reportCsv(r.table.columns,r.table.rows)],{type:'text/csv;charset=utf-8'}));
 const link=document.createElement('a');link.href=url;link.download=r.reportId+(full?'-full':'-page-'+r.pagination.page)+'.csv';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export function ReportPanel({id,query,rtl,preferenceKey,onBack}:{id:string;query:string;rtl:boolean;preferenceKey?:string;onBack:()=>void}){
 const t=(en:string,ar:string)=>rtl?ar:en;
 const label=(s:string)=>rtl?(reportLabels[s]??englishLabel(s)):englishLabel(s);
 const [zone,setZone]=useState(()=>{try{const saved=preferenceKey&&localStorage.getItem(preferenceKey);if(saved)return new Intl.DateTimeFormat('en',{timeZone:saved}).resolvedOptions().timeZone}catch{}return Intl.DateTimeFormat().resolvedOptions().timeZone});
 const [context,setContext]=useState<ReportPreviewResponse['reportContext']|null>(null);
 const [draft,setDraft]=useState<Preview|null>(null),[result,setResult]=useState<Result|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const request=useRef<AbortController|null>(null),lock=useRef(false);
 const heading=useRef<HTMLHeadingElement>(null);
 useEffect(()=>{heading.current?.focus({preventScroll:true})},[]);
 const dateRule=useRef<ReturnType<typeof interpretDates>['rule']>(null);
 const manual=useRef({from:false,to:false});
 useEffect(()=>{
  setResult(null);setDraft(null);setContext(null);setError('');
  const c=new AbortController();post('resolve',{query,timeZone:zone},c.signal).then(b=>{
  if(!c.signal.aborted){manual.current={from:false,to:false};dateRule.current=interpretDates(query,zone,new Date(b.reportContext.now)).rule;setContext(b.reportContext);setDraft(b.reportPreview)}
 }).catch(e=>{if(!c.signal.aborted)setError(e.message)});return ()=>{c.abort();request.current?.abort()}},[query,preferenceKey]);
 const selected=context?.reports.find(x=>x.id===draft?.kind);
 const update=(patch:Partial<Preview>)=>{setResult(null);setError('');setDraft(d=>d&&({...d,...patch}))};
 const run=async(page=1,download:boolean|'full'=false)=>{
 if(!draft?.kind||!selected||lock.current)return;
 lock.current=true;setBusy(true);setError('');const c=new AbortController();request.current=c;
 try{const b=await post('reports/'+draft.kind+(download==='full'?'/export':''),{from:draft.from,to:draft.to,timezone:zone,scope:draft.scope,page,pageSize:10,...(draft.kind==='leave_summary'&&draft.status?{status:draft.status}:{})},c.signal);
 if(!c.signal.aborted){if(download)csvPage(b.report,download==='full');else if(verifiedAnswer(b.report,{reportId:draft.kind,scope:draft.scope,from:draft.from,to:draft.to,timezone:zone,status:draft.status,page,pageSize:10}).state==='unverified')throw Error('RESULT_MISMATCH');else setResult(b.report)}
 }catch(e){if(!c.signal.aborted){setResult(null);setError(e instanceof Error?e.message:'REPORT_FAILED')}}finally{lock.current=false;if(!c.signal.aborted)setBusy(false)}
 };
 const valid=!!(draft?.from&&draft.to&&draft.scope&&selected&&validRange(draft.from,draft.to));
 return <section id={id} className="report-panel stanza-scrollbar min-h-0 overflow-auto overscroll-contain p-4 text-sm sm:p-5" data-report-panel aria-busy={busy}>
 <header className="report-header">
 <button type="button" className={btn+" report-back"} onClick={onBack}><ArrowLeft aria-hidden="true" className="h-4 w-4 rtl:rotate-180"/>{t('Back to search','العودة إلى البحث')}</button>
 <div className="flex items-start gap-3"><span className="report-icon"><FileChartColumn className="h-5 w-5" aria-hidden="true"/></span><div className="min-w-0"><h2 ref={heading} tabIndex={-1} className="text-lg font-bold">{t('Report preview','معاينة التقرير')}</h2><p className="mt-1 text-xs text-[var(--stanza-text-secondary)]">{t('Choose your records and reporting period. Generate when ready.','اختر السجلات والفترة الزمنية، ثم أنشئ التقرير عندما تكون جاهزاً.')}</p></div></div>
 </header>
 {error&&<p className="report-notice" role="alert">{t('Report unavailable','التقرير غير متاح')} · {error==='AUTH_SESSION_REQUIRED'?t('Your session has expired. Sign in again to generate a report.','انتهت جلستك. سجّل الدخول مجدداً لإنشاء تقرير.'):error==='REPORT_FORBIDDEN'?reportFailure(error,rtl?'ar':'en').text:error==='EXPORT_ROW_LIMIT'?t('More than 1,000 matching rows. Narrow the date range or scope.','تجاوز التقرير ١٠٠٠ صف. قلّص الفترة أو النطاق.'):t('Check your access and report parameters.','تحقّق من الصلاحيات ومعايير التقرير.')}</p>}
 {!draft&&!error&&<p role="status">{t('Preparing preview…','جارٍ تجهيز المعاينة…')}</p>}
 {draft&&!result&&<fieldset disabled={busy} className="report-form">
 <legend className="sr-only">{t('Report preview','معاينة التقرير')}</legend>
 <div className="report-fields"><label className="block">{t('Report type','نوع التقرير')}<select required className={field} value={draft.kind??''} onChange={e=>update({kind:e.target.value as ReportKind,status:undefined})}><option value="">{t('Choose a report','اختر تقريراً')}</option>{Object.entries(reportTitles).filter(([id])=>id===draft.kind||context?.reports.some(x=>x.id===id)).map(([id,n])=><option key={id} value={id}>{n[rtl?1:0]}</option>)}</select></label>
 {draft.kind&&!selected&&<p role="alert">{t('This report is unavailable with your permissions.','هذا التقرير غير متاح بصلاحياتك.')}</p>}
 {draft.unsupportedScope&&<p>{t('Department, location and named-person requests require a different scope. Choose a supported scope below.','اختر نطاقاً مدعوماً بدلاً من القسم أو الموقع أو الشخص المذكور.')}</p>}
 <label className="block">{t('Scope','النطاق')}<select required aria-label={t('Scope','النطاق')} className={field} value={draft.scope??''} onChange={e=>update({scope:e.target.value as Preview['scope']})}><option value="">{t('Choose scope','اختر النطاق')}</option>{[['self','My records','سجلاتي'],['team','My current direct reports','مرؤوسي المباشرون الحاليون'],['company','Authorized company records','سجلات الشركة المصرح بها']].map(([v,en,ar])=><option key={v} value={v}>{t(en,ar)}</option>)}</select></label>
 </div>
 {draft.tooLong&&<button className={btn} onClick={()=>{dateRule.current={unit:'days',count:30};manual.current={from:false,to:false};update({from:draft.suggestedFrom,to:draft.suggestedTo,tooLong:false})}}>{t('93-day limit · Use the last 30 days','الحد ٩٣ يوماً · استخدم آخر ٣٠ يوماً')}</button>}
 <div className="report-fields report-dates">{(['from','to'] as const).map((k,i)=><label key={k}>{i?t('Through','إلى'):t('From','من')}<input required aria-describedby={id+'-dates'} className={field} type="date" value={draft[k]} onChange={e=>{manual.current[k]=true;update({[k]:e.target.value})}}/></label>)}</div>
 <label className="block">{t('Reporting timezone','المنطقة الزمنية للتقرير')}<select className={field} value={zone} onChange={e=>{const z=e.target.value;setZone(z);try{if(preferenceKey)localStorage.setItem(preferenceKey,z)}catch{}const now=new Date(context!.now);
 const suggested=relativeRange({unit:'days',count:30},z,now);
 const derived=dateRule.current&&relativeRange(dateRule.current,z,now);
 update({timezone:z,suggestedFrom:suggested.from,suggestedTo:suggested.to,
   ...(derived&&!manual.current.from?{from:derived.from}:{}),
   ...(derived&&!manual.current.to?{to:derived.to}:{})})}}>{[...new Set([zone,'UTC',...Intl.supportedValuesOf('timeZone')])].map(z=><option key={z}>{z}</option>)}</select></label>
 <p id={id+'-dates'} className="report-hint" aria-live="polite">{draft.from&&draft.to&&!validRange(draft.from,draft.to)?t('Correct the date range to generate the report.','صحح الفترة الزمنية لإنشاء التقرير.'):t('Choose both dates (up to 93 days).','اختر التاريخين بحد أقصى ٩٣ يوماً.')}</p>
 <p className="report-hint">{t('Inclusive dates · Monday-start weeks · Timezone saved on this device.','تشمل الفترة التاريخين · يبدأ الأسبوع يوم الاثنين · تُحفظ المنطقة الزمنية على هذا الجهاز.')}</p>
 {draft.kind==='leave_summary'&&<label>{t('Request status','حالة الطلب')}<select className={field} value={draft.status??''} onChange={e=>update({status:e.target.value as Preview['status'],ambiguousStatus:false})}><option value="">{t('All statuses','كل الحالات')}</option>{leaveStatuses.map(s=><option key={s} value={s}>{label(s)}</option>)}</select></label>}
 {draft.ambiguousStatus&&<p>{t('Multiple statuses requested. Confirm the status filter.','تم طلب عدة حالات. راجع مرشح الحالة.')}</p>}
 <details className="report-details"><summary>{t('Report details','تفاصيل التقرير')}</summary>
 {selected&&<p>{t('Metrics subject to permission','المؤشرات بحسب الصلاحية')} · {Object.keys(selected.metrics).map(label).join(' · ')}</p>}

 {selected&&<p>{t('Rows grouped by','تجميع الصفوف حسب')} · {draft.kind==='attendance_summary'?t('employee','الموظف'):draft.kind==='team_roster'?t('scheduled shift','المناوبة المجدولة'):t('leave request','طلب الإجازة')}</p>}
 </details>
 {(draft.unsupportedMetrics||draft.kind==='attendance_summary')&&<p>{t('Policy-based absences and lateness are unavailable.','مؤشرات الغياب والتأخر وفق السياسة غير متاحة.')}</p>}
 {draft.extraMetric.length>0&&<p>{t('Unavailable requested metrics','مؤشرات مطلوبة غير متاحة')} · {draft.extraMetric.map(label).join(' · ')}</p>}

 {draft.unsupportedGrouping&&<p>{t('Custom grouping is unavailable. This report uses its standard grouping.','التجميع المخصص غير متاح. سيُستخدم التجميع القياسي.')}</p>}
 <div className="report-actions"><button className={btn+' report-generate'} disabled={!valid||busy} onClick={()=>run()}>{t('Generate report','إنشاء التقرير')}</button></div></fieldset>}
 {busy&&<p role="status">{t('Generating…','جارٍ الإنشاء…')}</p>}
 {result&&<div className="report-results space-y-3"><h2 className="text-xl font-bold">{reportTitles[result.reportId][rtl?1:0]}</h2>
 <p>{result.scope.type==='team'?t('Current direct reports','المرؤوسون المباشرون الحاليون'):result.scope.type==='self'?t('My records','سجلاتي'):t('Company','الشركة')} · {result.scope.employees} {result.scope.employees===1?t('employee','موظف'):t('employees','موظفين')} · {result.dateRange.from} – {result.dateRange.to} · {result.dateRange.timezone} {result.filters.status&&label(result.filters.status)}</p>
 <p>{t('Generated','تم الإنشاء')} · {new Date(result.dataTimestamp).toLocaleString(rtl?'ar':'en',{timeZone:result.dateRange.timezone})}</p>
 <dl className="grid grid-cols-2 gap-2 md:grid-cols-3">{verifiedAnswer(result,{reportId:draft?.kind,scope:draft?.scope,from:draft?.from,to:draft?.to,timezone:zone,status:draft?.status},rtl?'ar':'en').claims.map(({metric:k,text:v,source})=><div key={k} data-report-evidence={source} className="rounded-lg border border-emerald-500/25 bg-emerald-500/5 p-3"><dt>{label(k)}</dt><dd className="text-lg font-bold tabular-nums">{v??t('Unavailable','غير متاح')}</dd></div>)}</dl>
 {result.reportId==='leave_summary'&&<figure><figcaption>{t('Requests by status','الطلبات حسب الحالة')}</figcaption>{leaveStatuses.map(k=><div key={k}>{label(k)} <meter min={0} max={Math.max(1,result.pagination.total)} value={result.summary[k]??undefined} hidden={result.summary[k]==null}/> {result.summary[k]??t('Unavailable','غير متاح')}</div>)}</figure>}
 {result.reportId!=='leave_summary'&&result.table.rows.length>1&&<details><summary>{t('Hours on this page','الساعات في هذه الصفحة')}</summary><figure className="space-y-1">{result.table.rows.map((row,i)=>{
 const metric=result.reportId==='team_roster'?'shift_hours':'recorded_hours',v=row[metric],max=Math.max(1,...result.table.rows.map(r=>Number(r[metric]??0)));
 return <div className="flex flex-wrap items-center gap-2" key={i}><span>{result.reportId==='team_roster'?new Date(String(row.start_time)).toLocaleString(rtl?'ar':'en',{timeZone:result.dateRange.timezone}):String(row.employee_id)}</span>{typeof v==='number'?<><meter min={0} max={max} value={v}/>{v.toLocaleString(rtl?'ar':'en',{maximumFractionDigits:2})} {t('h','س')}</>:t('Unavailable','غير متاح')}</div>
 })}</figure></details>}
 {result.reportId==='attendance_summary'&&<p>{t('Clock-in days count local start dates. Recorded hours include the part of a closed overnight shift inside the window.','تُحسب أيام تسجيل الحضور بتاريخ البدء المحلي. تشمل الساعات الجزء الواقع ضمن الفترة من المناوبة الليلية المغلقة.')}</p>}
 {result.table.rows.length?<div className="report-table overflow-x-auto" tabIndex={0} role="region" aria-label={t('Report records','سجلات التقرير')}><table className="w-full text-start text-xs"><thead><tr>{result.table.columns.map(k=><th className="p-2 text-start" key={k}>{label(k)}</th>)}</tr></thead><tbody>{result.table.rows.map((row,i)=><tr className="border-t" key={i}>{result.table.columns.map(k=><td className="p-2" key={k}>{(k==='start_time'||k==='end_time')&&typeof row[k]==='string'?new Date(row[k]).toLocaleString(rtl?'ar':'en',{timeZone:result.dateRange.timezone}):k==='status'?label(String(row[k])):print(row[k])}</td>)}</tr>)}</tbody></table></div>:<p>{t('No matching records.','لا توجد سجلات مطابقة.')}</p>}
 <div className="flex flex-wrap items-center gap-2"><button className={btn} disabled={busy||result.pagination.page===1} onClick={()=>run(result.pagination.page-1)}>{t('Previous','السابق')}</button>{result.pagination.page} / {Math.max(1,Math.ceil(result.pagination.total/result.pagination.pageSize))}<button className={btn} disabled={busy||result.pagination.page*result.pagination.pageSize>=result.pagination.total} onClick={()=>run(result.pagination.page+1)}>{t('Next','التالي')}</button></div>
 {result.warnings.map(w=><p className="border-s-2 border-emerald-500/40 ps-2" key={w}>{rtl?reportNotes[w.split(':')[0]]??w:w.replace(/^[A-Z_]+: /,'')}</p>)}<details><summary>{t('Calculation methodology','منهجية الحساب')}</summary><p>{result.methodology.sources.map(label).join('، ')} · {label(result.methodology.grouping)} · {t(result.methodology.window,'تشمل الفترة التاريخين المحليين. تبدأ الفترات الزمنية بالحد الأول وتستبعد الحد الأخير.')}</p>{Object.entries(result.metricDefinitions).map(([k,v])=><p key={k}><b>{label(k)}</b> · {rtl?reportNotes[k]??v:v}</p>)}</details>
 <button className={btn} disabled={busy} onClick={()=>setResult(null)}>{t('Edit parameters','تعديل المعايير')}</button> <button className={btn} disabled={busy} onClick={()=>run(result.pagination.page,true)}>{t('Export this page (CSV)','تصدير الصفحة (CSV)')}</button> <button className={btn} disabled={busy} onClick={()=>run(1,'full')}>{t('Export full report (CSV, up to 1,000 rows)','تصدير التقرير الكامل (CSV، حتى ١٠٠٠ صف)')}</button></div>}
 </section>
}
