import {verifiedAnswer} from '../src/lib/verified-report-answer.mjs';
import assert from 'node:assert/strict';
import {BusinessFixtures} from './business-scenario-fixtures';
const f=new BusinessFixtures();
const root='/api/command-router/reports';
const p={from:'2025-03-09',to:'2025-03-10',timezone:'America/Los_Angeles'};
type Actor=BusinessFixtures['employee'];
const timings:number[]=[];
async function report(actor:Actor,id:string,params:object=p){
 const t=performance.now();const data=(await f.ok(actor,root+'/'+id,params)).report;timings.push(performance.now()-t);return data;
}
try{
 await f.setup('reporting');const {employee,admin,foreign,limited}=f;
 const manager=await f.person(f.primary,'Reporting manager',['attendance.view','roster.view_all','leave.view.scoped']);
 await f.db.query("UPDATE employee_role_assignments SET scope_type='direct_reports' WHERE tenant_id=$1 AND employee_id=$2",[f.primary,manager.id]);
 await f.db.query('UPDATE employees SET manager_id=$2 WHERE tenant_id=$1 AND id=$3',[f.primary,manager.id,employee.id]);
 const args=[f.primary,employee.id,admin.id];
 const shift=async(start:string,end:string,breaks:unknown[]=[],status='scheduled')=> (await f.db.query('INSERT INTO roster_shifts(tenant_id,employee_id,created_by,start_time,end_time,planned_breaks,status) VALUES($1,$2,$3,$4,$5,$6::jsonb,$7) RETURNING id',[...args,start,end,JSON.stringify(breaks),status])).rows[0].id;
 // This schema does not persist draft rows; only the publication write can create a scheduled shift.
 await assert.rejects(shift('2025-03-10T13:00-07:00','2025-03-10T14:00-07:00',[],'draft'),(e:{code?:string})=>e.code==='23514');
 const overnight=await shift('2025-03-08T23:00-08:00','2025-03-09T03:00-07:00',[{startTime:'2025-03-09T01:00-08:00',endTime:'2025-03-09T01:30-08:00'}]);
 await shift('2025-03-09T16:00-07:00','2025-03-09T20:00-07:00');await shift('2025-03-10T08:00-07:00','2025-03-10T12:00-07:00');await shift('2025-03-10T13:00-07:00','2025-03-10T14:00-07:00',[],'cancelled');
 const log=(await f.db.query("INSERT INTO time_logs(tenant_id,employee_id,clock_in_time,clock_out_time,clock_in_location,is_valid_geofence,roster_shift_id) VALUES($1,$2,'2025-03-08 23:00-08','2025-03-09 03:00-07',ST_SetSRID(ST_MakePoint(31,30),4326),true,$3) RETURNING id",[f.primary,employee.id,overnight])).rows[0].id;
 await f.db.query("INSERT INTO attendance_breaks(tenant_id,employee_id,time_log_id,started_at,ended_at,source) VALUES($1,$2,$3,'2025-03-09 01:00-08','2025-03-09 01:12-08','unfiled')",[f.primary,employee.id,log]);
 for(const [day,end,status] of [['10','11','approved'],['09','09','rejected'],['08','09','pending']]){
 await f.db.query("INSERT INTO leave_requests(tenant_id,employee_id,start_date,end_date,status,reason) VALUES($1,$2,$3,$4,$5,'Reporting fixture')",[f.primary,employee.id,'2025-03-'+day,'2025-03-'+end,status]);}
 const attendance=await report(employee,'attendance_summary');
 assert.deepEqual(attendance.summary,{recorded_hours:2,clocked_in_days:0,break_minutes:12,approved_leave_requests:1,open_logs:0,missing_clock_ins:1});
 const roster=await report(employee,'team_roster');assert.deepEqual(roster.summary,{shifts:3,shift_hours:10,scheduled_breaks:1,scheduled_break_minutes:30,exceptions:0});
 const leave=await report(employee,'leave_summary');assert.deepEqual(leave.summary,{approved:1,rejected:1,pending:1,request_days:3});
 // Check every rendered claim against the already asserted fixture totals and independent units.
 const units:Record<string,string>={recorded_hours:'hours',clocked_in_days:'days',open_logs:'logs',break_minutes:'minutes',approved_leave_requests:'requests',missing_clock_ins:'shifts',shifts:'shifts',shift_hours:'hours',scheduled_breaks:'breaks',scheduled_break_minutes:'minutes',exceptions:'shifts',approved:'requests',pending:'requests',rejected:'requests',request_days:'days'};
 for(const actual of [attendance,roster,leave]){
  for(const language of ['en','ar']){
   const answer=verifiedAnswer(actual,{...p,scope:'self',reportId:actual.reportId},language);
   assert.equal(answer.context?.executionId,actual.executionId);
   assert.equal(answer.context?.scope.employeeId,employee.id);
   assert.deepEqual(answer.claims.map(claim=>claim.metric).sort(),Object.keys(actual.summary).sort());
   for(const claim of answer.claims){
    assert.deepEqual([claim.value,claim.unit,claim.source],[actual.summary[claim.metric],units[claim.metric],'/summary/'+claim.metric]);
   }
  }
 }
 console.log('DEMO',JSON.stringify([attendance,roster,leave].map(r=>({report:r.reportId,summary:r.summary,rows:r.pagination.total}))));
 assert((await f.ok(manager,root)).reports.some((r:{id:string})=>r.id==='attendance_summary'));
 const team=await report(manager,'attendance_summary',{...p,scope:'team'});assert.equal(team.scope.employees,1);assert.equal(team.summary.break_minutes,null);assert.equal(team.summary.recorded_hours,2);
 assert.equal((await report(admin,'attendance_summary',{...p,scope:'company'})).summary.recorded_hours,2);
 for(const [actor,target] of [[employee,limited],[foreign,employee],[manager,limited]] as const)assert.equal((await f.api(actor,root+'/team_roster',{...p,scope:'employee',employeeId:target.id})).status,403);
 assert.equal((await f.api(manager,root+'/team_roster',{...p,scope:'company'})).status,403);
 assert.equal((await f.api(limited,root+'/team_roster',{...p,scope:'team'})).status,403);
 assert.equal((await f.api(employee,root+'/team_roster',{...p,status:'approved'})).status,400);
 const empty=await report(employee,'team_roster',{...p,from:'2025-04-01',to:'2025-04-01'});assert.equal(empty.pagination.total,0);assert.equal(empty.summary.shifts,0);
 assert.equal((await report(employee,'leave_summary',{...p,status:'approved'})).summary.request_days,1);
 for(const bad of [{from:'2025-02-30'},{to:'2024-01-01'},{timezone:'Mars/Olympus'},{tenantId:f.foreignTenant},{pageSize:101}])assert.equal((await f.api(employee,root+'/leave_summary',{...p,...bad})).status,400);
 await f.db.query("INSERT INTO roster_shifts(tenant_id,employee_id,created_by,start_time,end_time) SELECT $1,$2,$3,'2025-05-01'::timestamptz+n*interval '1 hour','2025-05-01'::timestamptz+n*interval '1 hour'+interval '30 minutes' FROM generate_series(0,129)n",args);
 const large={...p,from:'2025-04-30',to:'2025-05-10',pageSize:100};const first=await report(employee,'team_roster',large),second=await report(employee,'team_roster',{...large,page:2});
 assert.equal(first.table.rows.length,100);assert.equal(second.table.rows.length,30);assert.equal(first.summary.shift_hours,65);assert.deepEqual(first.summary,second.summary);assert.equal(new Set([...first.table.rows,...second.table.rows].map(x=>x.id)).size,130);
 const full=(await f.ok(employee,root+'/team_roster/export',large)).report;assert.equal(full.table.rows.length,130);assert(full.table.rows.every(r=>r.employee_id===employee.id));
 assert.equal((await f.api(foreign,root+'/team_roster/export',{...large,scope:'employee',employeeId:employee.id})).status,403);
 assert((await f.ok(employee,root)).reports.some((r:{id:string})=>r.id==='leave_summary'));
 await f.db.query("DELETE FROM tenant_role_permissions WHERE tenant_id=$1 AND role_id=$2 AND permission_key='leave.view.self'",[f.primary,employee.roleId]);
 assert.equal((await f.api(employee,root+'/leave_summary',p)).status,403);
 assert.equal((await f.api(employee,root+'/leave_summary/export',p)).status,403);
 await f.db.query("INSERT INTO roster_shifts(tenant_id,employee_id,created_by,start_time,end_time) SELECT $1,$2,$3,'2025-06-01'::timestamptz+n*interval '1 hour','2025-06-01'::timestamptz+n*interval '1 hour'+interval '30 minutes' FROM generate_series(0,1000)n",args);
 const oversized=await f.api(employee,root+'/team_roster/export',{...p,from:'2025-05-31',to:'2025-07-31'});
 assert.equal(oversized.body.error.code,'EXPORT_ROW_LIMIT');
 const lock=await f.db.connect();try{await lock.query('BEGIN');await lock.query('LOCK TABLE roster_shifts IN ACCESS EXCLUSIVE MODE');const timeout=await f.api(admin,root+'/team_roster',p);assert.equal(timeout.body.error.code,'REPORT_TIMEOUT')}finally{await lock.query('ROLLBACK');lock.release()}
 let limitedAt=0;for(let i=0;i<21;i++){const res=await f.api(limited,root+'/team_roster',p);if(res.status===429){assert.equal(res.body.error.code,'REPORT_RATE_LIMIT');limitedAt=i;break}assert.equal(res.status,200)}assert.equal(limitedAt,20);
 console.log('PASS self, scoped manager, HR company, foreign tenant, revocation, DST, source separation, missing data, large pagination, timeout and rate limit. API round-trip milliseconds:',timings.map(Math.round));
}finally{await f.cleanup()}
