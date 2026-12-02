import {interpretDates,relativeRange} from './report-dates.mjs';
import {normalizeQuery} from './router-normalization';
import {reportDescriptors} from './report-descriptors.mjs';
export type ReportKind=keyof typeof reportDescriptors;
export const reportTitles=Object.fromEntries(Object.entries(reportDescriptors).map(([id,report])=>[id,report.title]));
type Scope='self'|'team'|'company';
const topics:Record<ReportKind,RegExp>={
 attendance_summary:/\b(attendance|clocked hours|absence|lateness)\b|حضور|غياب|تاخر/,
 team_roster:/\b(roster|scheduled shifts|shift schedule)\b|مناوبات|ورديات/,
 leave_summary:/\b(leave|time off)\b|اجاز/
};
const clean=(q:string)=>normalizeQuery(q.replace(/[٠-٩]/g,c=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(c))));
export function isReportRequest(raw:string){
 const q=clean(raw);
 if(!q||raw.length>500||/^(open|navigate to|go to|افتح) |\b(report (a|an) (problem|incident|issue|grievance)|reports to)\b/.test(q))return false;
 return /\b(report|summary)\b|تقرير|ملخص/.test(q) && (Object.values(topics).some(r=>r.test(q))||/^(generate|create|make|اعمل|انشئ) |^(report|تقرير)$/.test(q)) ||
 /(?:my team|فريقي)/.test(q)&&Object.values(topics).some(r=>r.test(q))&&/(last \d+ days|this week|this month|الاسبوع|الشهر)/.test(q);
}
export function interpretReport(raw:string,timezone:string,now:Date){
 const q=clean(raw),kinds=(Object.keys(topics) as ReportKind[]).filter(k=>topics[k].test(q));
 const kind=kinds.length===1?kinds[0]:undefined;
 const team=/\b(my team|direct reports)\b|فريقي/.test(q),company=/\b(company|companywide|organisation|organization)\b|الشركه/.test(q);
 const named=/department|location|employee named|\bfor (?!my\b|this\b|last\b|next\b|the\b|\d)(?:[a-z]+)\b|قسم|اداره/.test(q);
 const scope:Scope|undefined=named||team&&company?undefined:team?'team':company?'company':/\bmy\b|حضوري|اجازاتي|مناوباتي/.test(q)?'self':undefined;
 const requested=/absen|lateness|late arrival|غياب|تاخر/.test(q);
 const extraMetric=q.match(/overtime|productivity|payroll|salary|utilization|absence rate|coverage ratio|ساعات اضافيه|انتاجيه|راتب/g)??[];
 const grouping=/group(?:ed)? by|breakdown by|حسب|per department|by department|by week|by month/.test(q);
 const dates=interpretDates(raw,timezone,now);
 const suggested=relativeRange({unit:'days',count:30},timezone,now);
 const statuses=['approved','pending','rejected'] as const;
 const matched=statuses.filter((s,i)=>new RegExp(s+'|'+['موافق','معلق','مرفوض'][i]).test(q));
 return {kind,scope,from:dates.from??'',to:dates.to??'',timezone,unsupportedScope:named,unsupportedMetrics:requested,extraMetric,unsupportedGrouping:grouping,tooLong:!!dates.tooLong,suggestedFrom:suggested.from,suggestedTo:suggested.to,status:kind==='leave_summary'&&matched.length===1?matched[0]:undefined,ambiguousStatus:matched.length>1};
}


// The preview contains no report rows. Every transport must submit confirmed parameters
// to executeReport with its own independently authenticated actor.
export type ReportPreview=ReturnType<typeof interpretReport>;
export type ReportOption={id:ReportKind;metrics:Record<string,string>;warnings:readonly string[]};
export type ReportPreviewResponse={
 reportPreview:ReportPreview;
 reportContext:{now:string;reports:ReportOption[]};
};
