import {publicMetricDefinitions} from '../../lib/report-descriptors.mjs';
export {reportParameterNames} from '../../lib/report-descriptors.mjs';
// All SQL fragments are registered server-side. Bindings are populated only by executeReport.
const start="($3::date::timestamp AT TIME ZONE $5)", end="(($4::date+1)::timestamp AT TIME ZONE $5)";
const overlap=(a:string,b:string)=>a+" < "+end+" AND "+b+" > "+start;
const hours=(a:string,b:string)=>"extract(epoch FROM least("+b+","+end+")-greatest("+a+","+start+"))/3600";
export const definitions={
 attendance_summary:{
  keys:['attendance.view'],sources:['time_logs','attendance_breaks','roster_shifts','leave_requests'],
  metrics:publicMetricDefinitions('attendance_summary'),
  sql:`SELECT e.id AS employee_id,
   (SELECT count(DISTINCT (clock_in_time AT TIME ZONE $5)::date) FROM time_logs WHERE tenant_id=$1 AND employee_id=e.id AND clock_in_time>=${start} AND clock_in_time<${end}) AS clocked_in_days,
   (SELECT coalesce(sum(${hours('clock_in_time','clock_out_time')}),0) FROM time_logs WHERE tenant_id=$1 AND employee_id=e.id AND clock_out_time IS NOT NULL AND ${overlap('clock_in_time','clock_out_time')}) AS recorded_hours,
   (SELECT count(*) FROM time_logs WHERE tenant_id=$1 AND employee_id=e.id AND clock_out_time IS NULL AND clock_in_time<${end} AND now()>${start}) AS open_logs,
   CASE WHEN e.id=ANY($6::uuid[]) THEN (SELECT coalesce(sum(${hours('started_at','ended_at')}*60),0) FROM attendance_breaks WHERE tenant_id=$1 AND employee_id=e.id AND ended_at IS NOT NULL AND ${overlap('started_at','ended_at')}) END AS break_minutes,
   CASE WHEN e.id=ANY($7::uuid[]) THEN (SELECT count(*) FROM leave_requests WHERE tenant_id=$1 AND employee_id=e.id AND status='approved' AND start_date<=$4::date AND end_date>=$3::date) END AS approved_leave_requests,
   CASE WHEN e.id=ANY($7::uuid[]) AND e.id=ANY($8::uuid[]) THEN (SELECT count(*) FROM roster_shifts s WHERE s.tenant_id=$1 AND s.employee_id=e.id AND s.status='scheduled' AND s.start_time>=${start} AND s.start_time<${end} AND s.end_time<=now()
    AND NOT EXISTS(SELECT FROM time_logs t WHERE t.tenant_id=s.tenant_id AND t.employee_id=e.id AND (t.roster_shift_id=s.id OR (t.clock_in_time<s.end_time AND coalesce(t.clock_out_time,now())>s.start_time)))
    AND NOT EXISTS(SELECT FROM leave_requests l WHERE l.tenant_id=s.tenant_id AND l.employee_id=e.id AND l.status='approved' AND l.start_date<=((s.end_time-interval '1 microsecond') AT TIME ZONE $5)::date AND l.end_date>=(s.start_time AT TIME ZONE $5)::date)) END AS missing_clock_ins
   FROM employees e WHERE e.tenant_id=$1 AND e.id=ANY($2::uuid[])`,
  columns:['employee_id','clocked_in_days','recorded_hours','open_logs','break_minutes','approved_leave_requests','missing_clock_ins'],order:'employee_id',warnings:['ABSENCE_UNAVAILABLE: No policy-backed holiday/day-off adjudication. Missing clock-ins do not establish absence.','LATE_ARRIVALS_UNAVAILABLE: No authoritative lateness threshold applied.']
 },
 team_roster:{
  keys:['roster.manage','roster.view_all'],sources:['roster_shifts'],
  metrics:publicMetricDefinitions('team_roster'),
  sql:`SELECT s.id,s.employee_id,s.start_time,s.end_time,1 AS shifts,${hours('s.start_time','s.end_time')} AS shift_hours,b.n AS scheduled_breaks,b.minutes AS scheduled_break_minutes,s.override_codes,(cardinality(s.override_codes)>0)::int AS exceptions
   FROM roster_shifts s CROSS JOIN LATERAL (SELECT count(*) AS n,coalesce(sum(${hours("(j->>'startTime')::timestamptz","(j->>'endTime')::timestamptz")}*60),0) AS minutes FROM jsonb_array_elements(s.planned_breaks) j WHERE ${overlap("(j->>'startTime')::timestamptz","(j->>'endTime')::timestamptz")}) b
   WHERE s.tenant_id=$1 AND s.employee_id=ANY($2::uuid[]) AND s.status='scheduled' AND ${overlap('s.start_time','s.end_time')}`,columns:['id','employee_id','start_time','end_time','shifts','shift_hours','scheduled_breaks','scheduled_break_minutes','override_codes','exceptions'],order:'start_time,id',warnings:['STAFFING_ADEQUACY_UNAVAILABLE: Scheduled hours measure planned coverage; required staffing levels are unavailable.']
 },
 leave_summary:{
  keys:['leave.view.scoped'],sources:['leave_requests'],
  metrics:publicMetricDefinitions('leave_summary'),
  sql:`SELECT id,employee_id,start_date::text,end_date::text,status,(status='approved')::int AS approved,(status='pending')::int AS pending,(status='rejected')::int AS rejected,least(end_date,$4::date)-greatest(start_date,$3::date)+1 AS request_days FROM leave_requests WHERE tenant_id=$1 AND employee_id=ANY($2::uuid[]) AND status IN ('pending','approved','rejected') AND start_date<=$4::date AND end_date>=$3::date AND ($5::text IS NULL OR status=$5)`,
  columns:['id','employee_id','start_date','end_date','status','approved','pending','rejected','request_days'],order:'start_date,id',warnings:[]
 }
} as const;
export type ReportId=keyof typeof definitions;
