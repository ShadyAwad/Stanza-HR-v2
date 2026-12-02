import {reportIds,leaveStatuses} from '../src/lib/report-descriptors.mjs';
import {verifiedAnswer,reportFailure} from '../src/lib/verified-report-answer.mjs';
import {request} from 'node:https';
import {checkServerIdentity} from 'node:tls';
import {readFileSync} from 'node:fs';
import {randomUUID,createHash,X509Certificate} from 'node:crypto';
import {McpServer,fromJsonSchema} from '@modelcontextprotocol/server';
import {serveStdio,StdioServerTransport} from '@modelcontextprotocol/server/stdio';

const configuredOrigin=process.env.STANZA_REPORT_ORIGIN??'';
if(!/^https:\/\/127\.0\.0\.1:[0-9]{1,5}\/?$/.test(configuredOrigin)||Number(configuredOrigin.split(':')[2].replace('/',''))>65535)throw Error('Expected a loopback TLS service');
const origin=new URL(configuredOrigin);
if(origin.protocol!=='https:' || origin.hostname!=='127.0.0.1' || origin.href!==origin.origin+'/')throw Error('Expected an IPv4 loopback HTTPS origin');
const session=process.env.STANZA_REPORT_SESSION;
if(!session || !/^[\w.%-]{1,4096}$/.test(session))throw Error('Expected a local Stanza session');
delete process.env.STANZA_REPORT_SESSION;

const ca=readFileSync(process.env.STANZA_REPORT_CA);
const leafFingerprint=new X509Certificate(ca).fingerprint256;
const verifyPeer=(host,cert)=>checkServerIdentity(host,cert)??(cert.fingerprint256===leafFingerprint?undefined:Error('Unexpected Stanza certificate'));
const employee=process.env.STANZA_REPORT_EMPLOYEE,tenant=process.env.STANZA_REPORT_TENANT;
if(![employee,tenant].every(id=>/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id??'')))throw Error('Expected a selected employee and tenant');

const ids={type:'string',enum:reportIds};
const string={type:'string',maxLength:80};
const page={type:'integer',minimum:1,maximum:10000};
const object=(properties,required=Object.keys(properties))=>({type:'object',properties,required,additionalProperties:false});
const selectedZone=process.env.STANZA_REPORT_TIMEZONE;
if(selectedZone)new Intl.DateTimeFormat('en',{timeZone:selectedZone});
const timezone=selectedZone?{type:'string',enum:[selectedZone],description:'Reporting timezone selected by the user.'}:string;
const requestedScope=process.env.STANZA_REPORT_SCOPE;
if(requestedScope&&!['self','team','company'].includes(requestedScope))throw Error('Invalid selected report scope');
const scope={type:'string',enum:requestedScope?[requestedScope]:['self','team','company']};
const parameters=object({from:string,to:string,timezone,scope,status:{enum:leaveStatuses},page,pageSize:{...page,maximum:100}},requestedScope?['from','to','timezone','scope']:['from','to','timezone']);
class ToolFailure extends Error {}
async function api(path,signal,params){
 const read=async(route,body)=>new Promise((resolve,reject)=>{
  const req=request(new URL(route,origin),{ca,checkServerIdentity:verifyPeer,rejectUnauthorized:true,agent:false,signal,method:body?'POST':'GET',
   headers:{Cookie:'stanza_session='+session,Origin:origin.origin,'Content-Type':'application/json'}},async res=>{
   try{let bytes=0;const chunks=[];
    for await(const chunk of res){bytes+=chunk.length;if(bytes>131072)throw new ToolFailure('OUTPUT_LIMIT');chunks.push(chunk)}
    const json=JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if(res.statusCode!==200){const code=json.error?.code;throw new ToolFailure(typeof code==='string'&&/^[A-Z_]{1,48}$/.test(code)?code:'HTTP_'+res.statusCode)}
    resolve(json);
   }catch(error){reject(error)}
  });
  req.on('error',reject);req.end(body?JSON.stringify(body):undefined);
 });
 const identity=await read('/api/auth/session');
 if(!identity.authenticated)throw new ToolFailure('HTTP_401');
 if(identity.user.id!==employee||identity.user.tenantId!==tenant)throw new ToolFailure('IDENTITY_MISMATCH');
 return read('/api/command-router/reports'+path,params);
}
function digest(report){
 const {executionId,dataTimestamp,...data}=report;
 return createHash('sha256').update(JSON.stringify(data)).digest('hex');
}
serveStdio(()=>{
 const server=new McpServer({name:'stanza-reporting',version:'0.1.0'});
 const handles=new Map();
 function tool(name,description,schema,handler){
  server.registerTool(name,{description,inputSchema:fromJsonSchema(schema),annotations:{readOnlyHint:true}},async(args,ctx)=>{
   const signal=AbortSignal.any([ctx.mcpReq.signal,AbortSignal.timeout(8000)]);
   try{
    const data=await handler(args,signal);
    signal.throwIfAborted();
    return {structuredContent:data,content:[{type:'text',text:JSON.stringify(data)}]};
   }catch(e){
    const code=e instanceof ToolFailure?e.message:signal.aborted?'REQUEST_STOPPED':'REPORT_UNAVAILABLE';
    return {isError:true,content:[{type:'text',text:code}],structuredContent:{code,
      verifiedAnswer:reportFailure(code),verifiedAnswerAr:reportFailure(code,'ar')}};
   }
  });
 }
 tool('list_report_types','List reports available to the signed-in user.',object({}),async(_,s)=>({reports:(await api('',s)).reports.map(r=>r.id)}));
 tool('describe_report','Describe an authorized report and its calculation rules.',object({reportId:ids}),async({reportId},s)=>{
  const report=(await api('',s)).reports.find(r=>r.id===reportId);
  if(!report)throw new ToolFailure('REPORT_FORBIDDEN');
  return {...report,parameters:report.parameters.filter(k=>k!=='employeeId')};
 });
 tool('run_report','Execute one authorized report page and issue a five-minute result handle.',object({reportId:ids,parameters}),async({reportId,parameters},s)=>{
  const {report}=await api('/'+reportId,s,parameters);
  const handle=randomUUID();
  if(handles.size>=32)handles.delete(handles.keys().next().value);
  handles.set(handle,{reportId,parameters,hash:digest(report),expires:Date.now()+300000,executionId:report.executionId,dataTimestamp:report.dataTimestamp});
  return {handle,reportId,total:report.pagination.total,totalUnit:'table rows',nextAction:'Call get_report_result with this handle to read the report metrics. This receipt contains no metric values.'};
 });
 tool('get_report_result','Recheck permissions and return the original page if its contents still match.',object({handle:{type:'string',maxLength:36}}),async({handle},s)=>{
  const saved=handles.get(handle);
  if(!saved||saved.expires<Date.now()){handles.delete(handle);throw new ToolFailure('RESULT_UNAVAILABLE')}
  const {report}=await api('/'+saved.reportId,s,saved.parameters);
  if(digest(report)!==saved.hash)throw new ToolFailure('RESULT_CHANGED');
  // PostgreSQL JSON can carry the database timezone offset even for UTC report windows.
  if(report.reportId==='team_roster'&&report.dateRange.timezone==='UTC'){
   for(const row of report.table.rows){
    row.start_time=new Date(row.start_time).toISOString();
    row.end_time=new Date(row.end_time).toISOString();
   }
  }
  const evidence={...report,executionId:saved.executionId,dataTimestamp:saved.dataTimestamp};
  const request={scope:'self',...saved.parameters,reportId:saved.reportId};
  return {...evidence,verifiedAnswer:verifiedAnswer(evidence,request)};
 });
 return server;
},{legacy:'serve',transport:new StdioServerTransport(process.stdin,process.stdout,{maxBufferSize:16384})});
