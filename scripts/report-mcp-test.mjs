import {readFile,writeFile,mkdtemp,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {rootCertificates} from 'node:tls';
import assert from 'node:assert/strict';
import {Client} from '@modelcontextprotocol/client';
import {StdioClientTransport} from '@modelcontextprotocol/client/stdio';
import {BusinessFixtures} from './business-scenario-fixtures.ts';
const f=new BusinessFixtures(),clients=[],errors=[];
async function connect(actor,invalid=false,expected=actor,legacy=false,ca=process.env.STANZA_REPORT_CA,selection={}){
 const cookies=await actor.context.cookies();
 const token=invalid?'invalid':cookies.find(c=>c.name==='stanza_session').value;
 const transport=new StdioClientTransport({command:process.execPath,args:['scripts/report-mcp.mjs'],stderr:'pipe',env:{STANZA_REPORT_ORIGIN:f.base,STANZA_REPORT_SESSION:token,STANZA_REPORT_CA:ca,STANZA_REPORT_EMPLOYEE:expected.id,STANZA_REPORT_TENANT:expected.tenantId,...selection}});
 transport.stderr.on('data',chunk=>errors.push(chunk.toString()));
 const client=new Client({name:'stanza-acceptance',version:'1.0.0'},legacy?{}:{versionNegotiation:{mode:{pin:'2026-07-28'}}});
 clients.push(client);await client.connect(transport);return client;
}
const call=(c,name,args={})=>c.callTool({name,arguments:args});
const data=async(c,name,args)=>{const response=await call(c,name,args);assert(!response.isError,JSON.stringify(response.content));return response.structuredContent};
const reject=async(c,name,args,expected)=>{const response=await call(c,name,args);assert(response.isError);assert.match(response.content[0].text,expected);return response.content[0].text};
const params={from:'2025-01-01',to:'2025-01-02',timezone:'UTC'};
try{
 await f.setup('mcp');const employee=await connect(f.employee);
 assert.deepEqual((await employee.listTools()).tools.map(t=>t.name).sort(),['describe_report','get_report_result','list_report_types','run_report']);
 const advertised=(await employee.listTools()).tools.map(({name,inputSchema,outputSchema})=>outputSchema===undefined?{name,inputSchema}:{name,inputSchema,outputSchema}).sort((a,b)=>a.name.localeCompare(b.name));
 const expectedSchemas=JSON.parse(await readFile(new URL('./report-mcp-default-schemas.json',import.meta.url),'utf8'));
 assert.deepEqual(advertised,expectedSchemas);
 console.log('MCP list',JSON.stringify(await data(employee,'list_report_types')));
 const trustDir=await mkdtemp(path.join(os.tmpdir(),'stanza-test-trust-'));
 try{const unrelated=path.join(trustDir,'other.pem');await writeFile(unrelated,rootCertificates[0]);
  await reject(await connect(f.employee,false,f.employee,false,unrelated),'list_report_types',{},/REPORT_UNAVAILABLE/);
 }finally{await rm(trustDir,{recursive:true,force:true})}
 const companyOnly=await connect(f.employee,false,f.employee,false,process.env.STANZA_REPORT_CA,{STANZA_REPORT_SCOPE:'company',STANZA_REPORT_TIMEZONE:'UTC'});
 for(const bad of [params,{...params,scope:'self'},{...params,scope:'company',timezone:'Africa/Cairo'}]){
  await assert.rejects(async()=>{const r=await call(companyOnly,'run_report',{reportId:'attendance_summary',parameters:bad});if(r.isError)throw Error('invalid parameters')},/invalid|parameter/i);
 }
 await reject(companyOnly,'run_report',{reportId:'attendance_summary',parameters:{...params,scope:'company'}},/REPORT_FORBIDDEN/);
 const previousEra=await connect(f.employee,false,f.employee,true);assert.deepEqual(await data(previousEra,'list_report_types'),await data(employee,'list_report_types'));
 const definition=await data(employee,'describe_report',{reportId:'attendance_summary'});
 console.log('MCP describe',JSON.stringify({id:definition.id,parameters:definition.parameters,metrics:Object.keys(definition.metrics)}));
 const run=(client,reportId,scope='self')=>data(client,'run_report',{reportId,parameters:{...params,scope}});
 await f.db.query("INSERT INTO time_logs(tenant_id,employee_id,clock_in_time,clock_out_time,clock_in_location,is_valid_geofence) VALUES($1,$2,'2025-01-01 08:00Z','2025-01-01 10:00Z',ST_SetSRID(ST_MakePoint(31,30),4326),true)",[f.primary,f.employee.id]);
 const start=await run(employee,'attendance_summary');console.log('MCP run',JSON.stringify(start));
 const result=await data(employee,'get_report_result',{handle:start.handle});
 assert.equal(result.summary.recorded_hours,2);assert.equal(result.scope.employeeId,f.employee.id);console.log('MCP result',JSON.stringify({reportId:result.reportId,summary:result.summary,pagination:result.pagination}));
 assert.equal((await f.db.query("SELECT count(*)::int n FROM audit_logs WHERE tenant_id=$1 AND actor_employee_id=$2 AND action='report.executed'",[f.primary,f.employee.id])).rows[0].n,2);
 await f.db.query("UPDATE time_logs SET clock_out_time='2025-01-01 11:00Z' WHERE tenant_id=$1 AND employee_id=$2 AND clock_in_time='2025-01-01 08:00Z'",[f.primary,f.employee.id]);
 await reject(employee,'get_report_result',{handle:start.handle},/RESULT_CHANGED/);
 const manager=await f.person(f.primary,'Roster manager',['attendance.view']);
 await f.db.query("UPDATE employee_role_assignments SET scope_type='direct_reports' WHERE tenant_id=$1 AND employee_id=$2",[f.primary,manager.id]);
 await f.db.query('UPDATE employees SET manager_id=$1 WHERE id=$2',[manager.id,f.employee.id]);
 const mgr=await connect(manager),admin=await connect(f.admin),foreign=await connect(f.foreign);
 assert.equal((await run(mgr,'attendance_summary','team')).total,1);
 assert((await run(admin,'attendance_summary','company')).total>=3);
 await reject(foreign,'get_report_result',{handle:start.handle},/RESULT_UNAVAILABLE/);
 console.log('MCP scope rejection',await reject(employee,'run_report',{reportId:'attendance_summary',parameters:{...params,scope:'company'}},/REPORT_FORBIDDEN/));
 const lock=await f.db.connect();
 try{
  await lock.query('BEGIN');await lock.query('LOCK TABLE roster_shifts IN ACCESS EXCLUSIVE MODE');
  const request={name:'run_report',arguments:{reportId:'team_roster',parameters:params}};
  const controller=new AbortController(),pending=admin.callTool(request,{signal:controller.signal});
  const timer=setTimeout(()=>controller.abort(),150);
  try{await assert.rejects(pending)}finally{clearTimeout(timer)}
  await reject(mgr,'run_report',{reportId:'attendance_summary',parameters:{...params,scope:'team'}},/REPORT_TIMEOUT/);
 }finally{await lock.query('ROLLBACK');lock.release()}
 const expiry=await run(admin,'team_roster');
 const expiresAfter=Date.now()+300100;
 await f.db.query("INSERT INTO roster_shifts(tenant_id,employee_id,created_by,start_time,end_time,override_codes,override_reason) VALUES($1,$2,$3,'2025-01-01 08:00Z','2025-01-01 10:00Z',ARRAY[repeat('x',131072)],'Synthetic output bound')",[f.primary,f.employee.id,f.admin.id]);
 await reject(employee,'run_report',{reportId:'team_roster',parameters:params},/OUTPUT_LIMIT/);
 const beforeLimit=await connect(f.limited);
 for(let i=0;i<20;i++)await run(beforeLimit,'team_roster');
 await reject(beforeLimit,'run_report',{reportId:'team_roster',parameters:params},/REPORT_RATE_LIMIT/);
 const leave=await run(employee,'leave_summary');
 await f.db.query("DELETE FROM tenant_role_permissions WHERE tenant_id=$1 AND role_id=$2 AND permission_key='leave.view.self'",[f.primary,f.employee.roleId]);
 for(const [name,args] of [['run_report',{reportId:'leave_summary',parameters:params}],['get_report_result',{handle:leave.handle}]]){
  console.log('MCP revoked',name,await reject(employee,name,args,/REPORT_FORBIDDEN/));
 }
 for(const args of [{reportId:'unsupported',parameters:params},{reportId:'team_roster',parameters:{...params,tenantId:f.foreignTenant}},{reportId:'team_roster',parameters:{...params,pageSize:101}}]){
  await assert.rejects(async()=>{const response=await call(employee,'run_report',args);if(response.isError)throw Error('validation');},/validation|invalid|parameter/i);
 }
 await reject(await connect(f.employee,false,f.foreign),'list_report_types',{},/IDENTITY_MISMATCH/);
 await f.db.query('UPDATE auth_sessions SET revoked_at=now() WHERE tenant_id=$1 AND employee_id=$2',[f.primary,f.limited.id]);
 await reject(beforeLimit,'list_report_types',{},/HTTP_401/);
 await reject(await connect(f.employee,true),'list_report_types',{},/HTTP_401|UNAUTHORIZED/);
 await f.db.query("UPDATE auth_sessions SET expires_at=now()-interval '1 second' WHERE tenant_id=$1 AND employee_id=$2",[f.primary,f.employee.id]);
 await reject(employee,'list_report_types',{},/HTTP_401|UNAUTHORIZED|FORBIDDEN/);
 await new Promise(resolve=>setTimeout(resolve,Math.max(0,expiresAfter-Date.now())));
 await reject(admin,'get_report_result',{handle:expiry.handle},/RESULT_UNAVAILABLE/);
 assert.equal(errors.join(''),'');console.log('PASS MCP scoped execution, revocation, input limits, session expiry, audit and empty adapter stderr');
}finally{for(const client of clients)await client.close();await f.cleanup()}
