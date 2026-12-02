import {randomUUID} from 'node:crypto';
import type {PoolClient} from 'pg';
import {withTenant} from '../../lib/hr-background';
import {recordAuditEvent} from '../audit/audit-events';
import {currentPermissionGrants,resolveScopedPermission} from '../organisation/scoped-permissions';
import {definitions,reportParameterNames,type ReportId} from './report-definitions';

export type ReportActor={tenantId:string;employeeId:string;sessionId?:string};
type Scope='self'|'employee'|'team'|'company';
export interface ReportParameters {from:string;to:string;timezone:string;scope?:Scope;employeeId?:string;status?:'pending'|'approved'|'rejected';page?:number;pageSize?:number}
export class ReportError extends Error {constructor(readonly status:number,readonly code:string){super(code)}}
const fail=(status:number,code:string):never=>{throw new ReportError(status,code)};
export const isReportId=(id:unknown):id is ReportId=>typeof id==='string'&&Object.hasOwn(definitions,id);
function date(v:unknown){
 if(typeof v!=='string'||!/^\d{4}-\d\d-\d\d$/.test(v)||v<'1900-01-01'||v>'2200-12-31')return fail(400,'INVALID_DATE');
 const n=Date.parse(v+'T00:00:00Z');if(!Number.isFinite(n)||new Date(n).toISOString().slice(0,10)!==v)return fail(400,'INVALID_DATE');return n;
}
function validate(id:ReportId,p:ReportParameters){
 if(!p||typeof p!=='object'||Array.isArray(p)||Object.keys(p).some(k=>!['from','to','timezone','scope','employeeId','status','page','pageSize'].includes(k)))fail(400,'INVALID_PARAMETERS');
 const span=date(p.to)-date(p.from);if(span<0||span>=93*86400000)fail(400,'INVALID_RANGE');
 if(typeof p.timezone!=='string'||p.timezone.length>80||!/^([A-Za-z_]+\/)*[A-Za-z_0-9+-]+$/.test(p.timezone))fail(400,'INVALID_TIMEZONE');
 let timezone:string;try{timezone=new Intl.DateTimeFormat('en',{timeZone:p.timezone}).resolvedOptions().timeZone}catch{return fail(400,'INVALID_TIMEZONE')}
 const scope=p.scope??'self',page=p.page??1,pageSize=p.pageSize??25;
 if(!['self','team','company','employee'].includes(scope)||(scope==='employee'?typeof p.employeeId!=='string'||!/^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i.test(p.employeeId):p.employeeId!==undefined))fail(400,'INVALID_SCOPE');
 if(p.status!==undefined&&(id!=='leave_summary'||!['approved','pending','rejected'].includes(p.status)))fail(400,'INVALID_FILTER');
 if(!Number.isInteger(page)||page<1||page>10000||!Number.isInteger(pageSize)||pageSize<1||pageSize>100)fail(400,'INVALID_PAGE');
 return {...p,scope,page,pageSize,timezone};
}
async function identity(c:PoolClient,a:ReportActor){
 if(!a.sessionId||!(await c.query("SELECT 1 FROM auth_sessions s JOIN employees e ON (e.tenant_id,e.id)=(s.tenant_id,s.employee_id) WHERE s.tenant_id=$1 AND s.employee_id=$2 AND s.id=$3 AND s.revoked_at IS NULL AND s.expires_at>now() AND e.is_active AND e.employment_status='active'",[a.tenantId,a.employeeId,a.sessionId])).rowCount)fail(403,'REPORT_FORBIDDEN');
}
async function allowed(c:PoolClient,a:ReportActor,keys:readonly string[],target?:string){
 for(const permissionKey of keys)if((await resolveScopedPermission(c,{tenantId:a.tenantId,actorEmployeeId:a.employeeId,permissionKey,targetEmployeeId:target})).allowed)return true;
 return false;
}
async function access(c:PoolClient,a:ReportActor,id:ReportId,target:string){
 if(a.employeeId===target){
  if(id==='team_roster')return true;
  if(id==='leave_summary')return allowed(c,a,['leave.view.self','leave.view.scoped'],target);
  return allowed(c,a,['attendance.clock','attendance.view'],target);
 }
 return allowed(c,a,definitions[id].keys,target);
}
async function discoverable(c:PoolClient,a:ReportActor,id:ReportId,teamOnly=false){
 if(!teamOnly&&await access(c,a,id,a.employeeId))return true;
 for(const permissionKey of definitions[id].keys){
  const grants=await currentPermissionGrants(c,{tenantId:a.tenantId,actorEmployeeId:a.employeeId,permissionKey});
  if(grants.rows.some(grant=>!teamOnly||grant.scope_type!=='self'))return true;
 }
 return false;
}
export async function discoverReports(a:ReportActor){return withTenant(a.tenantId,async c=>{
 await identity(c,a);const reports=[];
 for(const id of Object.keys(definitions) as ReportId[])if(await discoverable(c,a,id))reports.push({id,version:1,parameters:reportParameterNames(id)});
 return reports;
})}
// All adapters (web, future natural-language and MCP) must supply the server-authenticated
// session separately from the validated parameters and call this same service.
export async function executeReport(a:ReportActor,id:ReportId,parameters:ReportParameters,fullExport=false,signal?:AbortSignal){
 if(!isReportId(id))return fail(404,'UNKNOWN_REPORT');const p=validate(id,parameters),d=definitions[id],executionId=randomUUID();
 try{return await withTenant(a.tenantId,async c=>{
 const deadline=Date.now()+5000;const budget=()=>{if(signal?.aborted)fail(499,'REPORT_CANCELLED');if(Date.now()>deadline)fail(503,'REPORT_TIMEOUT')};
 await c.query("SET LOCAL statement_timeout='2500ms'");await identity(c,a);
 const locked=await c.query('SELECT pg_try_advisory_xact_lock(hashtextextended($1,0)) AS ok',[a.tenantId+':report:'+a.employeeId]);
 if(!locked.rows[0].ok)fail(429,'REPORT_BUSY');
 const count=await c.query("SELECT count(*)::int n FROM (SELECT 1 FROM audit_logs WHERE tenant_id=$1 AND actor_employee_id=$2 AND action='report.executed' AND created_at>now()-interval '1 minute' LIMIT 20) x",[a.tenantId,a.employeeId]);
 if(count.rows[0].n>=20)fail(429,'REPORT_RATE_LIMIT');
 const company=await allowed(c,a,d.keys);if(p.scope==='company'&&!company)fail(403,'REPORT_FORBIDDEN');
 if(p.scope==='team'&&!company&&!await discoverable(c,a,id,true))fail(403,'REPORT_FORBIDDEN');
 const candidates=(await c.query<{id:string}>(`SELECT id FROM employees WHERE tenant_id=$1 AND CASE $2::text WHEN 'self' THEN id=$3 WHEN 'employee' THEN id=$4 WHEN 'team' THEN manager_id=$3 ELSE true END ORDER BY id LIMIT 257`,[a.tenantId,p.scope,a.employeeId,p.employeeId??null])).rows;
 if(candidates.length>256)fail(422,'REPORT_SCOPE_LIMIT');
 const companyBreak=id==='attendance_summary'&&await allowed(c,a,['break_requests.view_all']);
 const companyLeave=id==='attendance_summary'&&await allowed(c,a,definitions.leave_summary.keys);
 const companyRoster=id==='attendance_summary'&&await allowed(c,a,definitions.team_roster.keys);
 const ids:string[]=[],breakIds:string[]=[],leaveIds:string[]=[],rosterIds:string[]=[];
 for(const {id:target} of candidates){
 budget();if(!company&&!await access(c,a,id,target))continue;ids.push(target);
 if(id==='attendance_summary'){
 if(companyBreak||target===a.employeeId||await allowed(c,a,['break_requests.view_all'],target))breakIds.push(target);
 if(companyLeave||await access(c,a,'leave_summary',target))leaveIds.push(target);
 if(companyRoster||await access(c,a,'team_roster',target))rosterIds.push(target);
 }}
 if(!ids.length&&(p.scope==='employee'||p.scope==='self'))fail(403,'REPORT_FORBIDDEN');
 budget();const keys=Object.keys(d.metrics);
 const sums=keys.map(k=>`'${k}',CASE WHEN count(${k})=count(*) THEN coalesce(round(sum(${k})::numeric,2),0) END`).join(',');
 const args:unknown[]=[a.tenantId,ids,p.from,p.to,id==='leave_summary'?p.status??null:p.timezone];
 if(id==='attendance_summary')args.push(breakIds,leaveIds,rosterIds);
 const limit=args.push(fullExport?1000:p.pageSize),offset=args.push(fullExport?0:(p.page-1)*p.pageSize);
 const result=(await c.query<{as_of:Date;total:number;summary:Record<string,number|null>;rows:Record<string,string|number|null|string[]>[]}>( `WITH facts AS MATERIALIZED (${d.sql}),page AS (SELECT * FROM facts ORDER BY ${d.order} LIMIT $${limit} OFFSET $${offset}) SELECT now() AS as_of,count(*)::int AS total,jsonb_build_object(${sums}) AS summary,(SELECT coalesce(jsonb_agg(to_jsonb(page) ORDER BY ${d.order}),'[]') FROM page) AS rows FROM facts`,args)).rows[0];
 if(fullExport&&result.total>1000)fail(422,'EXPORT_ROW_LIMIT');
 budget();await recordAuditEvent(c,{tenantId:a.tenantId,actorId:a.employeeId,action:'report.executed',targetType:'report_execution',targetId:executionId,metadata:{reportId:id,scope:p.scope}});
 const warnings:string[]=[...d.warnings];if(result.summary.open_logs)warnings.push('OPEN_LOGS: Recorded hours exclude unfinished logs.');if(id==='attendance_summary'&&[breakIds,leaveIds,rosterIds].some(list=>list.length<ids.length))warnings.push('PARTIAL_PERMISSION: Unavailable employee metrics and incomplete totals are null.');
 return {reportId:id,version:1,executionId,scope:{type:p.scope,employeeId:p.scope==='self'?a.employeeId:p.employeeId,employees:ids.length},filters:{status:p.status??null},dateRange:{from:p.from,to:p.to,timezone:p.timezone},dataTimestamp:result.as_of,metricDefinitions:d.metrics,summary:result.summary,table:{columns:d.columns,rows:result.rows},series:keys.map(metric=>({metric,value:result.summary[metric]})),pagination:{page:fullExport?1:p.page,pageSize:fullExport?1000:p.pageSize,total:result.total},warnings,unavailable:id==='attendance_summary'?['absence','late_arrivals']:[],methodology:{sources:d.sources,grouping:id==='attendance_summary'?'employee':id==='team_roster'?'shift':'request',team:'Current direct reports intersected with live scoped permissions.',window:'Inclusive civil dates; timed intervals use half-open boundaries.'}};
 })}catch(e){if((e as {code?:string}).code==='57014')return fail(503,'REPORT_TIMEOUT');throw e}
}
