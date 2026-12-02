import {reportDescriptors} from './report-descriptors.mjs';
const arabicUnits = {hours:'ساعة',days:'يوم',logs:'سجل',minutes:'دقيقة',requests:'طلب',shifts:'مناوبة',breaks:'استراحة'};
const failures = {
  HTTP_429:['unavailable','The report request was rate limited. Try again later.','تجاوز الطلب حد الاستخدام. حاول مرة أخرى لاحقاً.'],
  REPORT_FORBIDDEN:['forbidden','You do not have permission to view this report.','ليس لديك صلاحية عرض هذا التقرير.'],
  RESULT_UNAVAILABLE:['unavailable','This report result is unavailable or expired.','نتيجة هذا التقرير غير متاحة أو انتهت صلاحيتها.'],
  INVALID_RANGE:['unavailable','The requested date range exceeds the report limit.','تتجاوز الفترة المطلوبة الحد المسموح به للتقرير.'],
  RESULT_CHANGED:['unverified','The report changed. Run it again.','تغير التقرير. أعد تشغيله.']
};

export function reportFailure(code, locale='en') {
  const entry=Object.hasOwn(failures,code)?failures[code]:
    ['unverified','No verified result is available.','لا تتوفر نتيجة موثقة.'];
  return {state:entry[0],code:Object.hasOwn(failures,code)?code:'UNVERIFIED',text:entry[locale==='ar'?2:1],claims:[]};
}
export function verifiedAnswer(report, request, locale='en') {
  const unavailable = locale==='ar'?'غير متاح':'Unavailable';
  const none = reportFailure('UNVERIFIED',locale);
  if (!report || !request || !Object.hasOwn(reportDescriptors,request.reportId) || report.reportId!==request.reportId ||
      !report.executionId || !report.dataTimestamp || !report.summary || !Array.isArray(report.table?.rows) ||
      report.scope?.type!==request.scope || !['self','team','company','employee'].includes(request.scope) ||
      (request.scope==='employee' && report.scope.employeeId!==request.employeeId) ||
      !report.dateRange || report.dateRange.from!==request.from || report.dateRange.to!==request.to ||
      !request.timezone || !report.pagination || !Array.isArray(report.warnings) ||
      (request.page!==undefined && request.page!==report.pagination.page) ||
      (request.pageSize!==undefined && request.pageSize!==report.pagination.pageSize) ||
      (report.filters?.status??null)!==(request.status??null)) return none;
  try {if(new Intl.DateTimeFormat('en',{timeZone:request.timezone}).resolvedOptions().timeZone!==report.dateRange.timezone)return none;} catch{return none;}
  const context={executionId:report.executionId,reportId:report.reportId,scope:report.scope,dateRange:report.dateRange,filters:report.filters};
  // Attendance cards historically lead with recorded hours; discovery retains its column order.
  const descriptors=reportDescriptors[report.reportId].metrics;
  const ordered=report.reportId==='attendance_summary'
    ? [...descriptors].sort((a,b)=>Number(b.id==='recorded_hours')-Number(a.id==='recorded_hours'))
    : descriptors;
  const claims=ordered.map(({id:metric,unit,source})=>{
    const value=report.summary[metric];
    if(!Object.hasOwn(report.metricDefinitions??{},metric)||typeof value!=='number'||!Number.isFinite(value)||value<0)
      return {metric,state:'unavailable',text:unavailable,source:undefined};
    const formatted=new Intl.NumberFormat(locale,{maximumFractionDigits:20}).format(value);
    return {metric,state:'available',value,unit,text:formatted+' '+(locale==='ar'?arabicUnits[unit]:unit),source};
  });
  return {state:report.warnings.some(w=>w.startsWith('PARTIAL_PERMISSION:')||w.startsWith('OPEN_LOGS:'))?'incomplete':'available',context,claims,pagination:report.pagination,unavailable:report.unavailable??[]};
}
