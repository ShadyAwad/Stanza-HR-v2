import {focusedReportAnswer} from '../src/lib/focused-report-answer.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {verifiedAnswer,reportFailure} from '../src/lib/verified-report-answer.mjs';

const request={reportId:'attendance_summary',scope:'company',from:'2025-01-06',to:'2025-01-06',timezone:'UTC'};
const result={reportId:request.reportId,executionId:'fixture',dataTimestamp:'2025-01-07T00:00:00Z',scope:{type:'company'},dateRange:{from:request.from,to:request.to,timezone:'UTC'},summary:{recorded_hours:0,break_minutes:null},metricDefinitions:{recorded_hours:'Closed logs',break_minutes:'Recorded breaks'},table:{rows:[{note:'9999 shifts'}]},pagination:{page:1,pageSize:25,total:20},warnings:['PARTIAL_PERMISSION: Limited data']};
for(const language of ['en','ar'])test(language+' grounded result',()=>{
 const answer=verifiedAnswer(result,request,language);
 assert.equal(answer.state,'incomplete');
 const hours=answer.claims.find(c=>c.metric==='recorded_hours');
 assert.equal(hours.value,0);assert.equal(hours.unit,'hours');assert.equal(hours.source,'/summary/recorded_hours');
 const missing=answer.claims.find(c=>c.metric==='break_minutes');
 assert.equal(missing.state,'unavailable');assert.equal(missing.value,undefined);
 assert.equal(missing.text,language==='ar'?'غير متاح':'Unavailable');
 assert.ok(!JSON.stringify(answer).includes('9999'));
});
for(const [name,input,expected] of [
 ['receipt',{handle:'id',total:100},request],
 ['denial',{error:'REPORT_FORBIDDEN'},request],
 ['different scope',result,{...request,scope:'self'}],
 ['different dates',result,{...request,to:'2025-01-08'}],
 ['different timezone',result,{...request,timezone:'Africa/Cairo'}],
 ['different report',result,{...request,reportId:'leave_summary'}],
 ['different status',result,{...request,status:'approved'}]
])test(name,()=>assert.deepEqual(verifiedAnswer(input,expected).claims,[]));

for(const locale of ['en','ar'])test(locale+' denied',()=>{
 const failure=reportFailure('REPORT_FORBIDDEN',locale);
 assert.equal(failure.state,'forbidden');
 assert.deepEqual(failure.claims,[]);
 assert.match(failure.text,locale==='ar'?/صلاحية/:/permission/);
});
test('different requested page',()=>assert.equal(verifiedAnswer(result,{...request,page:2}).state,'unverified'));

test('focused measurement is sourced, does not count rows, and ignores unsupported prose',()=>{
 const answer=focusedReportAnswer('recorded_hours',request,result,null,'en');
 assert.equal(answer.claims.length,1);assert.equal(answer.claims[0].value,0);
 assert.equal(focusedReportAnswer('absence',request,result,null).state,'unverified');
 assert.equal(focusedReportAnswer('recorded_hours',request,result,'REPORT_FORBIDDEN','ar').claims.length,0);
});
test('timezone aliases are equivalent and different civil zones are rejected',()=>{
 assert.equal(verifiedAnswer(result,{...request,timezone:'Etc/UTC'}).state,'incomplete');
 assert.equal(verifiedAnswer(result,{...request,timezone:'Asia/Tokyo'}).claims.length,0);
});

test('rate limiting preserves the reason without presenting a metric',()=>{
 const answer=reportFailure('HTTP_429','ar');
 assert.equal(answer.code,'HTTP_429');assert.deepEqual(answer.claims,[]);assert.match(answer.text,/حد الاستخدام/);
});
