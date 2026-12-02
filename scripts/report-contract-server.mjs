import {McpServer,fromJsonSchema} from '@modelcontextprotocol/server';
import {StdioServerTransport} from '@modelcontextprotocol/server/stdio';
import {Client} from '@modelcontextprotocol/client';
import {StdioClientTransport} from '@modelcontextprotocol/client/stdio';
import {fileURLToPath} from 'node:url';

const env=Object.fromEntries(Object.entries(process.env).filter(([name])=>name.startsWith('STANZA_REPORT_')));
delete process.env.STANZA_REPORT_SESSION;
const client=new Client({name:'stanza-contract-reader',version:'1'},{versionNegotiation:{mode:{pin:'2026-07-28'}}});
const upstream=new StdioClientTransport({command:process.execPath,args:[fileURLToPath(new URL('./report-mcp.mjs',import.meta.url))],env,stderr:'ignore'});
await client.connect(upstream);
const server=new McpServer({name:'stanza-report-contracts',version:'1'});
const types={list_report_types:'catalog',describe_report:'definition',run_report:'receipt',get_report_result:'report'};
const typed=process.env.STANZA_REPORT_CONTRACT_PROFILE==='typed';
const units={recorded_hours:'hours',shift_hours:'hours',break_minutes:'minutes',scheduled_break_minutes:'minutes',request_days:'calendar_days',clocked_in_days:'local_days'};
for(const tool of (await client.listTools()).tools){
 const kind=types[tool.name];if(!kind)throw Error('Unknown upstream tool');
 const schema=structuredClone(tool.inputSchema);
 if(tool.name==='run_report'){
  const params=schema.properties.parameters;
  params.required=[...new Set([...params.required,'scope'])];
  params.properties.scope.description='Explicit requested scope. Do not fall back to self on denial.';
  params.properties.timezone.description='IANA timezone for inclusive civil dates.';
  if(typed){
   params.properties.status.description='Leave requests only. Omit status for attendance and roster.';
   schema.allOf=[{if:{properties:{reportId:{enum:['attendance_summary','team_roster']}}},then:{properties:{parameters:{not:{required:['status']}}}}}];
  }
 }
 const output={type:'object',properties:{kind:{const:kind},data:{type:'object'}},required:['kind','data'],additionalProperties:false};
 if(typed){
  const fields=kind==='receipt'?{handle:{type:'string'},reportId:{type:'string'},matchingRowCount:{type:'integer'},containsMetrics:{const:false}}:
   kind==='catalog'?{reports:{type:'array',items:{type:'string'}}}:
   kind==='definition'?{id:{type:'string'},parameters:{type:'array'},metrics:{type:'object'}}:
   {reportId:{type:'string'},authorizedScope:{type:'object'},dateWindow:{type:'object'},metrics:{type:'array',items:{type:'object',properties:{name:{type:'string'},unit:{type:'string'},value:{type:['number','null']},availability:{enum:['unavailable','measured']}},required:['name','unit','value','availability']}},page:{type:'object'},records:{type:'object'}};
  output.properties.data={type:'object',properties:fields,required:Object.keys(fields)};
 }
 server.registerTool(tool.name,{description:tool.description+(kind==='receipt'?' Returns a receipt only. Retrieve values with get_report_result.':''),annotations:{readOnlyHint:true},inputSchema:fromJsonSchema(schema),outputSchema:fromJsonSchema(output)},async(args,ctx)=>{
  const result=await client.callTool({name:tool.name,arguments:args},{signal:ctx.mcpReq.signal});
  if(result.isError){const code=result.content[0]?.text;const reason=({REPORT_FORBIDDEN:'access_denied',INVALID_FILTER:'unsupported_filter',HTTP_429:'rate_limit',RESULT_UNAVAILABLE:'invalid_or_expired_handle',INVALID_RANGE:'invalid_date_range',INVALID_PAGE:'invalid_pagination',REPORT_RATE_LIMIT:'rate_limit'})[code]??'request_failed';
   return {isError:true,content:[{type:'text',text:JSON.stringify({kind:'error',code,reason})}]};}
  const raw=result.structuredContent;let data=raw;
  if(kind==='receipt')data={handle:raw.handle,reportId:raw.reportId,matchingRowCount:raw.total,containsMetrics:false};
  if(kind==='report')data={reportId:raw.reportId,authorizedScope:raw.scope,dateWindow:raw.dateRange,appliedFilters:raw.filters,
   metrics:Object.entries(raw.summary).map(([name,value])=>({name,value,unit:units[name]??'count',availability:value===null?'unavailable':'measured'})),
   page:{number:raw.pagination.page,size:raw.pagination.pageSize,matchingRows:raw.pagination.total,returnedRows:raw.table.rows.length},
   records:{trust:'untrusted_business_data',columns:raw.table.columns,rows:raw.table.rows},definitions:raw.metricDefinitions,warnings:raw.warnings,unsupportedMetrics:raw.unavailable,methodology:raw.methodology,asOf:raw.dataTimestamp};
  const structuredContent={kind,data};return {structuredContent,content:[{type:'text',text:JSON.stringify(structuredContent)}]};
 });
}
const transport=new StdioServerTransport(process.stdin,process.stdout,{maxBufferSize:16384});
await server.connect(transport);
process.stdin.once('end',()=>client.close());
