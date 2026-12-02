import type {PoolClient} from 'pg';
import {attendanceState} from './attendance-state';
import type {PlannedBreak} from '../../lib/roster-breaks';

/** Own-account display only. Starting a break still uses attendanceState and the existing mutation route. */
export async function ownScheduledBreaks(c:PoolClient,tenantId:string,employeeId:string){
 const log=(await c.query('SELECT * FROM time_logs WHERE tenant_id=$1 AND employee_id=$2 AND clock_out_time IS NULL ORDER BY clock_in_time DESC LIMIT 1',[tenantId,employeeId])).rows[0];
 const attendance=log?await attendanceState(c,tenantId,employeeId,log):null;
 const now:Date=attendance?.serverNow??(await c.query('SELECT clock_timestamp() AS now')).rows[0].now;
 if(log?.roster_shift_id){
  return {scheduledBreaks:attendance!.plannedBreaks.map(b=>({...b,attendanceLinked:true})),scheduledServerNow:now,scheduledNextChangeAt:null};
 }
 // Timestamp overlap retains overnight shifts. A rolling horizon avoids assuming a tenant/browser calendar day.
 const shift=(await c.query(`SELECT id,start_time,end_time,planned_breaks FROM roster_shifts
  WHERE tenant_id=$1 AND employee_id=$2 AND status='scheduled' AND end_time>$3 AND start_time<$3::timestamptz+INTERVAL '24 hours'
  ORDER BY CASE WHEN start_time<=$3 THEN 0 ELSE 1 END,start_time LIMIT 1`,[tenantId,employeeId,now])).rows[0];
 const recorded=shift?(await c.query(`SELECT b.planned_start_time,b.ended_at FROM attendance_breaks b
  JOIN time_logs l ON l.tenant_id=b.tenant_id AND l.id=b.time_log_id
  WHERE b.tenant_id=$1 AND b.employee_id=$2 AND l.roster_shift_id=$3 AND b.planned_start_time IS NOT NULL
  ORDER BY b.started_at DESC`,[tenantId,employeeId,shift.id])).rows:[];
 const scheduledBreaks=(shift?.planned_breaks??[]).map((b:PlannedBreak)=>{
  const actual=recorded.find(r=>new Date(r.planned_start_time).getTime()===Date.parse(b.startTime));
  return {...b,attendanceLinked:false,state:actual?(actual.ended_at?'completed':'active'):now.getTime()<Date.parse(b.startTime)?'upcoming':now.getTime()>=Date.parse(b.endTime)?'missed':'due'};
 });
 const boundary=[shift?.start_time,shift?.end_time,...scheduledBreaks.flatMap(b=>[b.startTime,b.endTime])].filter(Boolean).map(v=>new Date(v).getTime()).filter(t=>t>now.getTime()).sort((a,b)=>a-b)[0];
 return {scheduledBreaks,scheduledServerNow:now,scheduledNextChangeAt:boundary?new Date(boundary):null};
}
