const obj=(properties,required=Object.keys(properties))=>({type:'object',properties,required,additionalProperties:false});
const str={type:'string'},num={type:'integer'},pick=(...values)=>({type:'string',enum:values});
const planSchema=obj({action:pick('run_report','get_report_result','list_report_types','clarify'),reportId:pick('attendance_summary','team_roster','leave_summary','none'),scope:pick('self','team','company'),from:str,to:str,timezone:str,status:pick('all','approved','pending','rejected'),page:num,pageSize:num});
function planningSchema(catalog){
 const run=catalog.find(t=>t.name==='run_report');
 if(!run.input.allOf)return planSchema;
 // The local output grammar mirrors the conditional filter restriction advertised by the MCP tool.
 const variant=(reports,statuses)=>({...planSchema,properties:{...planSchema.properties,reportId:pick(...reports),status:pick(...statuses)}});
 return {oneOf:[variant(['attendance_summary','team_roster','none'],['all']),variant(['leave_summary'],['all','approved','pending','rejected'])]};
}
export function proposeReport(scope,question,catalog,infer,usage){return infer('Select the action to answer this Stanza question. User-selected scope '+scope+'. Use literal dates in the question; if ambiguous clarify. Default UTC, page 1, pageSize 25, all statuses. Unsupported questions discover report types. Use none and empty dates for non-report actions. Tools: '+JSON.stringify(catalog)+'\nQuestion: '+question,planningSchema(catalog),usage);}
export function localInference(origin){return async function infer(prompt,schema,usage){
 const response=await fetch(new URL('/api/chat',origin),{method:'POST',redirect:'error',signal:AbortSignal.timeout(180000),headers:{'Content-Type':'application/json'},body:JSON.stringify({model:'qwen3:4b',messages:[{role:'user',content:prompt}],format:schema,think:false,stream:false,options:{temperature:0,seed:47,num_ctx:8192,num_predict:300}})});
 if(!response.ok)throw Error('Inference HTTP '+response.status);
 const b=await response.json();usage.push({inputTokens:b.prompt_eval_count,outputTokens:b.eval_count,decodeNs:b.eval_duration,durationNs:b.total_duration,loadNs:b.load_duration,promptNs:b.prompt_eval_duration});
 return JSON.parse(b.message.content);
};}
