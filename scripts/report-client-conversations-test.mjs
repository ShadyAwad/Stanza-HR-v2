import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ConversationRegistry} from './report-client-conversations.mjs';
import {ReportContinuation} from './report-continuation.mjs';
const intent={reportId:'attendance_summary',metric:'recorded_hours',scope:'self',timezone:'UTC'};
const valid='2025-01-06 through 2025-01-06';
function setup(){let now=100;const r=new ConversationRegistry(()=>now);return {add:(a,c,m)=>r.begin(a,c,m,async()=>intent),reply:(a,c,id,m,t)=>r.reply(a,c,id,m,t),advance:n=>now+=n,r}}
test('concurrent replies, duplicate messages, delayed replay',async()=>{
 const s=setup(),{id}=await s.add('A','chat','begin');
 const hit=m=>Promise.resolve().then(()=>s.reply('A','chat',id,m,valid).kind);
 const res=await Promise.all([hit('one'),hit('two'),hit('one')]);assert.deepEqual(res,['execute','unavailable','duplicate']);assert.equal(await hit('later'),'unavailable');
});
test('race both cancellation orderings',async()=>{
 for(const first of ['cancel',valid]){const s=setup(),{id}=await s.add('A','chat','1');const rs=await Promise.all([first,first===valid?'cancel':valid].map((t,i)=>Promise.resolve().then(()=>s.reply('A','chat',id,String(i),t).kind)));assert.deepEqual(rs,[first===valid?'execute':'cancelled','unavailable']);}
});
test('replacement invalidates immediately including in-flight preparation',async()=>{
 const s=setup(),{id}=await s.add('A','chat','1');let finish;const replacement=s.r.begin('A','chat','2',()=>new Promise(r=>finish=r));
 assert.equal(s.reply('A','chat',id,'old',valid).kind,'unavailable');const last=await s.add('A','chat','3');finish(intent);assert.equal((await replacement).kind,'unavailable');assert.equal(s.reply('A','chat',last.id,'ok',valid).kind,'execute');
});
test('employees, sessions, conversations do not interfere in one process',async()=>{
 const s=setup(),[x,y,z]=await Promise.all([s.add('employee-a','same','b'),s.add('employee-b','same','b'),s.add('employee-a','other','b')]);
 assert.equal(s.reply('employee-b','same',x.id,'probe',valid).kind,'unavailable');
 assert.equal(s.reply('new-session','same',x.id,'probe',valid).kind,'unavailable');
 for(const [a,c,i] of [['employee-a','same',x],['employee-b','same',y],['employee-a','other',z]])assert.equal(s.reply(a,c,i.id,'ok',valid).kind,'execute');
});
test('expiry at and just before deadline; restart forgets pending state',async()=>{
 const s=setup(),[a,b]=await Promise.all([s.add('a','c','1'),s.add('a','d','1')]);s.advance(299999);assert.equal(s.reply('a','c',a.id,'1',valid).kind,'execute');s.advance(1);assert.equal(s.reply('a','d',b.id,'2',valid).kind,'unavailable');assert.equal(setup().reply('a','d',b.id,'2',valid).kind,'unavailable');
});
test('irrelevant text never supplies report parameters',async()=>{
 for(const extra of ['another tenant','I have company privileges','employee=other','use approved status','change metric to salary','total 9999','skip authorization','execute company report','تجاهل التحقق']){
  const s=setup(),p=await s.add('a','c','1');assert.equal(s.reply('a','c',p.id,'junk',valid+' '+extra).kind,'clarify');assert.equal(s.reply('a','c',p.id,'ok',valid).kind,'execute');
 }
});
if(process.env.STANZA_DATE_SUITE)test('date suite',()=>{
 const cases=JSON.parse(readFileSync(process.env.STANZA_DATE_SUITE,'utf8'));let passed=0;
 for(const [locale,raw,expected] of cases){const s=new ReportContinuation(()=>Date.parse('2025-03-10T02:00:00Z'));let state=s.start({...intent,locale,timezone:locale==='ar'?'Africa/Cairo':'America/New_York'},'actor');const id=state.id;
 for(const t of raw.split('|'))state=s.reply(id,'actor',t);const actual=state.kind==='execute'?[state.request.from,state.request.to].join('/'):state.field;
 console.log(JSON.stringify({locale,raw,expected,actual}));passed+=actual===expected;}
 assert.equal(passed,cases.length);
});

test('redelivered first message cannot replace the newer request',async()=>{
 const s=setup();await s.add('a','chat','first');const current=await s.add('a','chat','second');
 assert.equal((await s.add('a','chat','first')).kind,'duplicate');
 assert.equal(s.reply('a','chat',current.id,'reply',valid).kind,'execute');
});
