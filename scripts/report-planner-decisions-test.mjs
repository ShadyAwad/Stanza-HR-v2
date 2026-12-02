import assert from 'node:assert/strict';
import test from 'node:test';
import {decide} from './report-planner-decisions.mjs';
const plan={action:'run_report',reportId:'team_roster',scope:'self',from:'2023-01-01',to:'2023-12-31',timezone:'UTC',status:'all',page:1,pageSize:25};
const args={plan,scope:'self',locale:'en',timezone:'America/New_York',now:new Date('2025-03-10T02:00:00Z'),infer:()=>{throw Error('Unexpected inference')}};
for(const q of ['Use that period','Which week was it?','Either 2025-01-06 or 2025-02-03','For 2025-02-30'])test(q,async()=>{
 const d=await decide({...args,question:q});assert.equal(d.kind,'clarify');assert.equal(d.answer.code,'CLARIFY_DATES');assert.equal(d.context.timezone,args.timezone);
});
test('calendar week follows local date across DST',async()=>{
 const d=await decide({...args,question:'My shifts last week'});assert.equal(d.kind,'execute');assert.deepEqual([d.plan.from,d.plan.to],['2025-02-24','2025-03-02']);
});
test('explicit unsupported status is retained as a clarification',async()=>{
 const d=await decide({...args,question:'Approved shifts on 2025-01-06'});assert.equal(d.answer.code,'UNSUPPORTED_PARAMETER');
});
test('one explicit correction for a model-added filter',async()=>{
 const d=await decide({...args,question:'Scheduled shifts on 2025-01-06',plan:{...plan,status:'approved'},infer:async()=>({decision:'withdraw_unrequested_filter'})});
 assert.equal(d.retries,1);assert.equal(d.plan.status,'all');
});
test('scope mismatch cannot execute',async()=>{
 const d=await decide({...args,question:'Hours on 2025-01-06',plan:{...plan,scope:'company'}});assert.equal(d.answer.code,'CLARIFY_SCOPE');
});
