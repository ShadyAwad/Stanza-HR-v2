import test from 'node:test';
import assert from 'node:assert/strict';
import {interpretDates,validRange} from '../src/lib/report-dates.mjs';

const instant=new Date('2024-03-01T00:30:00Z');
const la='America/Los_Angeles';
for(const [text,zone,from,to] of [
  ['today',la,'2024-02-29','2024-02-29'],['اليوم','Africa/Cairo','2024-03-01','2024-03-01'],
  ['last week',la,'2024-02-19','2024-02-25'],['الأسبوع الجاي',la,'2024-03-04','2024-03-10'],
  ...['هذا الشهر','الشهر الحالي','الشهر ده','this month'].map(s=>[s,la,'2024-02-01','2024-02-29']),
  ...['الشهر السابق','الشهر اللي فات','الشهر الماضي','previous month'].map(s=>[s,la,'2024-01-01','2024-01-31']),
  ['فبراير ٢٠٢٦',la,'2026-02-01','2026-02-28'],['من ٢٠٢٦-٠٢-٠١ إلى 2026-02-28',la,'2026-02-01','2026-02-28'],
]) test(text,()=>{
  for(const reply of [true,false]){
    const r=interpretDates(text,zone,instant,{reply});
    assert.deepEqual([r.kind,r.from,r.to],['complete',from,to]);
  }
});
for(const [when,from,to] of [
  ['2025-03-09T10:15Z','2025-03-03','2025-03-09'],
  ['2025-11-02T09:15Z','2025-10-27','2025-11-02'],
  ['2025-01-01T01:00Z','2024-12-30','2025-01-05'],
]) test('civil week at '+when,()=>{
  const r=interpretDates('this week',la,new Date(when));assert.deepEqual([r.from,r.to],[from,to]);
});
for(const text of ['that period','today or tomorrow','this month or last month','2025-02-29','2024-01-01 through 2024-12-31','February','before today','first half of last month'])test('no range for '+text,()=>{
  assert.notEqual(interpretDates(text,la,instant).kind,'complete');
});
test('correction, partial and inclusive limit',()=>{
  assert.deepEqual(interpretDates('تصحيح النهاية: ٢٠٢٤-٠٢-٢٩',la,instant),{kind:'boundary',to:'2024-02-29',correction:true});
  assert.deepEqual(interpretDates('since 2024-02-01',la,instant),{kind:'boundary',from:'2024-02-01',correction:false});
  assert(validRange('2024-01-01','2024-04-02'));assert(!validRange('2024-01-01','2024-04-03'));
});
