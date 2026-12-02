import {Client} from '@modelcontextprotocol/client';
import {StdioClientTransport} from '@modelcontextprotocol/client/stdio';
import {McpServer,fromJsonSchema} from '@modelcontextprotocol/server';
import {serveStdio,StdioServerTransport} from '@modelcontextprotocol/server/stdio';
import {readFileSync} from 'node:fs';
import {createHash,randomUUID} from 'node:crypto';
import assert from 'node:assert/strict';
import {ConversationRegistry} from './report-client-conversations.mjs';
import {localInference,proposeReport} from './report-client-planning.mjs';
import {decide} from './report-planner-decisions.mjs';
import {focusedReportAnswer} from '../src/lib/focused-report-answer.mjs';

const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>k.startsWith('STANZA_REPORT_')||k==='STANZA_BUDGET_LOG'));
const modelOrigin=new URL(process.env.STANZA_LOCAL_MODEL_ORIGIN);
assert(/^http:\/\/127\.0\.0\.1:\d+\/$/.test(modelOrigin.href));
const bytes=readFileSync(process.env.STANZA_EVAL_METADATA_FILE);
assert.equal(createHash('sha256').update(bytes).digest('hex'),'eaee19140465532ad03821687750e073bd095431406a7abc6c3500dae2f791b2');
const scope=env.STANZA_REPORT_SCOPE,binding=randomUUID(),states=new ConversationRegistry(),infer=localInference(modelOrigin);
const upstream=new Client({name:'experimental-stanza-chat',version:'1'});
const tr=new StdioClientTransport({command:process.execPath,args:['--import','./scripts/report-budget-telemetry.mjs','scripts/report-mcp.mjs'],env,stderr:'ignore'});
await upstream.connect(tr);
const catalog=(await upstream.listTools()).tools.map(t=>({name:t.name,description:t.description,input:t.inputSchema,output:t.outputSchema}));
catalog.find(t=>t.name==='run_report').description+=' '+JSON.stringify(JSON.parse(bytes));
const output=x=>({content:[{type:'text',text:JSON.stringify(x)}],structuredContent:x});
const str={type:'string',minLength:1,maxLength:64};
const schema=properties=>fromJsonSchema({type:'object',properties,required:Object.keys(properties),additionalProperties:false});
async function tool(name,args,timings){
 const start=performance.now(),r=await upstream.callTool({name,arguments:args});
 timings.push({name,ms:performance.now()-start});return r.isError?{error:r.content[0].text}:r.structuredContent;
}
await serveStdio(()=>{
 const s=new McpServer({name:'experimental-continuation',version:'1'});
 s.registerTool('begin_message',{inputSchema:schema({conversation:str,message:str,text:{type:'string',maxLength:500},locale:{enum:['en','ar']},timezone:str})},async({conversation,message,text,locale,timezone})=>{
  const usage=[],timings=[];
  try{
   new Intl.DateTimeFormat('en',{timeZone:timezone});
   const result=await states.begin(binding,conversation,message,async()=>{
    const authorized=await tool('list_report_types',{},timings);if(authorized.error)throw Error('SESSION_UNAVAILABLE');
    const plan=await proposeReport(scope,text,catalog,infer,usage);
    const decision=await decide({question:text,plan,catalog,infer,usage,locale,scope,timezone});
    if(decision.answer?.code!=='CLARIFY_DATES'||!authorized.reports.includes(plan.reportId))throw Error('REQUEST_UNAVAILABLE');
    const metric=/scheduled hours|planned hours|ساعات.*(?:مجدول|مناوب)/iu.test(text)?'shift_hours':/approved.*leave|إجاز.*معتمد/iu.test(text)?'approved':/attendance hours|hours.*work|ساعات حضوري/iu.test(text)?'recorded_hours':null;
    return {...decision.context,metric,locale,status:metric==='approved'?'approved':'all'};
   });
   return output({...result,usage,timings});
  }catch{return output({kind:'unavailable',text:locale==='ar'?'تعذر بدء التقرير.':'Unable to start this report.',usage,timings});}
 });
 s.registerTool('reply_message',{inputSchema:schema({conversation:str,message:str,id:str,text:{type:'string',maxLength:256}})},async({conversation,message,id,text})=>{
  const begin=performance.now(),r=states.reply(binding,conversation,id,message,text),parseMs=performance.now()-begin;
  if(r.kind!=='execute')return output({...r,text:r.text??'Request unavailable or closed. Start a new request. / ابدأ طلباً جديداً.',parseMs});
  const {reportId,metric,locale,status,scope,timezone,from,to,page,pageSize}=r.request;
  const parameters={scope,timezone,from,to,page,pageSize,...(status==='all'?{}:{status})};
  const timings=[],receipt=await tool('run_report',{reportId,parameters},timings);
  const result=receipt.handle?await tool('get_report_result',{handle:receipt.handle},timings):receipt;
  const answer=focusedReportAnswer(metric,{reportId,...parameters},receipt.handle?result:null,result.error,locale);
  return output({kind:result.error?'denied':'result',code:result.error??null,answer,parseMs,timings,
   rss:process.memoryUsage().rss,source:result.executionId?{executionId:result.executionId,summary:result.summary,scope:result.scope,dateRange:result.dateRange,reportId:result.reportId,filters:result.filters,pagination:result.pagination}:null});
 });
 return s;
},{legacy:'serve',transport:new StdioServerTransport(process.stdin,process.stdout,{maxBufferSize:16384})});
