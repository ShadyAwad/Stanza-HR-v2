import {Client} from '@modelcontextprotocol/client';
import {StdioClientTransport} from '@modelcontextprotocol/client/stdio';
import {appendFile} from 'node:fs/promises';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';

export async function exerciseClients({f,actors,out,reserveHttp,reserveExecutionBudget}){
 const live=new Set(),secrets=new Set([f.password]),file=join(out,'messages.jsonl');
 async function launch(actor,scope='self'){
  const session=(await actor.context.cookies()).find(c=>c.name==='stanza_session').value;secrets.add(session);
  const client=new Client({name:'stanza-local-conversation-client',version:'1'});
  await client.connect(new StdioClientTransport({command:process.execPath,args:['--import','tsx','scripts/report-client-bridge.mjs'],stderr:'ignore',env:{
   STANZA_LOCAL_MODEL_ORIGIN:process.env.STANZA_LOCAL_MODEL_ORIGIN,STANZA_EVAL_METADATA_FILE:process.env.STANZA_EVAL_METADATA_FILE,
   STANZA_REPORT_SESSION:session,STANZA_REPORT_CA:process.env.STANZA_REPORT_CA,STANZA_REPORT_ORIGIN:f.base,STANZA_BUDGET_LOG:join(out,'http.jsonl'),
   STANZA_REPORT_EMPLOYEE:actor.id,STANZA_REPORT_TENANT:actor.tenantId,STANZA_REPORT_SCOPE:scope}}));
  live.add(client);return {client,actor};
 }
 async function send(c,tool,args,label){
  const start=Date.now(),v=await c.client.callTool({name:tool,arguments:args},{timeout:200000});
  if(v.isError)throw Error('Experimental tool error: '+tool);
  const result=v.structuredContent,record=JSON.stringify({label,tool,args,result,start,ms:Date.now()-start});
  for(const secret of secrets)if(record.includes(secret))throw Error('Sensitive transcript');
  await appendFile(file,record+'\n');return result;
 }
 const en='My attendance hours during that period?',ar='أريد ساعات حضوري عن الفترة السابقة، ولم أحدد تاريخ بدايتها أو نهايتها.';
 async function begin(c,conversation,question=en,locale='en'){
  await reserveHttp(1);
  const msg=await send(c,'begin_message',{conversation,message:randomUUID(),text:question,locale,timezone:locale==='ar'?'Africa/Cairo':'UTC'},conversation+'-begin');
  if(!msg.id)throw Error('No clarification for '+conversation);return msg.id;
 }
 const date='2025-01-06 through 2025-01-06';
 async function budget(c){await reserveExecutionBudget(c.actor);await reserveHttp(2);}
 async function reply(c,conversation,id,text=date,label=conversation,message=randomUUID()){
  return send(c,'reply_message',{conversation,message,id,text},label);
 }
 async function complete(c,conversation,id,text,label){await budget(c);return reply(c,conversation,id,text,label);}
 try{
  const emp=await launch(actors.employee);
  const enId=await begin(emp,'english'),arId=await begin(emp,'arabic',ar,'ar');
  const same=randomUUID();await budget(emp);
  await Promise.all([reply(emp,'english',enId,date,'race-a',same),reply(emp,'english',enId,date,'race-b',same)]);
  await reply(emp,'english',enId,date,'delayed');
  await complete(emp,'arabic',arId,'من ٢٠٢٥-٠١-٠٦ إلى ٢٠٢٥-٠١-٠٦');
  const pending=await begin(emp,'session');
  const peer=await launch(actors.employee);await reply(peer,'session',pending,date,'second-client');
  const foreign=await launch(f.foreign);await reply(foreign,'session',pending,date,'foreign-context');
  await f.ok(actors.employee,'/api/auth/logout',{},'POST');
  await complete(emp,'session',pending,date,'logged-out');
  const renewed=await f.login(actors.employee.id,actors.employee.tenantId,actors.employee.email,actors.employee.roleId);
  const again=await launch(renewed);await reply(again,'session',pending,date,'new-session-old-id');
  const before=await begin(again,'restart');await again.client.close();live.delete(again.client);
  const restarted=await launch(renewed);await reply(restarted,'restart',before,date,'after-restart');
  const after=await begin(restarted,'new-request');await complete(restarted,'new-request',after,date,'fresh-success');
  const exp=await begin(restarted,'expiry');
  await f.db.query("UPDATE auth_sessions SET expires_at=now()-interval '1 second' WHERE tenant_id=$1 AND employee_id=$2",[renewed.tenantId,renewed.id]);
  await complete(restarted,'expiry',exp,date,'expired-session');
  const manager=await launch(actors.manager,'team');
  const positive=await begin(manager,'team-positive','How many scheduled hours did my team have during that period? Use page 2 and page size 1.');
  await complete(manager,'team-positive',positive,date,'team-positive');
  const team=await begin(manager,'team','How many scheduled hours did my team have during that period?');
  await f.db.query('DELETE FROM tenant_role_permissions WHERE tenant_id=$1 AND role_id=$2 AND permission_key=$3',[actors.manager.tenantId,actors.manager.roleId,'roster.view_all']);
  await complete(manager,'team',team,date,'team-revoked');
  const leave=await launch(actors.revoked);
  const approved=await begin(leave,'leave-positive','How many approved leave requests did I have during that period?');
  await complete(leave,'leave-positive',approved,date,'leave-positive');
  const lid=await begin(leave,'leave','How many approved leave requests did I have during that period?');
  await f.db.query('DELETE FROM tenant_role_permissions WHERE tenant_id=$1 AND role_id=$2 AND permission_key=$3',[actors.revoked.tenantId,actors.revoked.roleId,'leave.view.self']);
  await complete(leave,'leave',lid,date,'leave-revoked');
 }finally{await Promise.allSettled([...live].map(c=>c.close()));}
}
