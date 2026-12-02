import assert from 'node:assert/strict';
import test from 'node:test';
import {ReportContinuation} from './report-continuation.mjs';
const initial={reportId:'team_roster',metric:'shift_hours',scope:'team',timezone:'America/New_York'};
function setup(intent=initial){let time=Date.parse('2025-03-10T02:00:00Z');const store=new ReportContinuation(()=>time);const {id}=store.start(intent,'sessionA');return {store,id,expire:()=>time+=300000,reply:t=>store.reply(id,'sessionA',t)};}
test('preserve scope and zone over civil DST boundaries',()=>{const p=setup(),r=p.reply('this week');assert.deepEqual([r.request.from,r.request.to,r.request.scope,r.request.timezone],['2025-03-03','2025-03-09','team',initial.timezone]);assert.equal(p.reply('this week').kind,'unavailable')});
test('partial, conflict, explicit correction',()=>{const p=setup({...initial,from:'2025-01-01'});assert.equal(p.reply('from 2025-01-02').code,'CONFLICTING_DATES');assert.equal(p.reply('correct start 2025-01-02').field,'to');assert.equal(p.reply('2025-01-07').request.from,'2025-01-02')});
test('cancel and replace',()=>{const p=setup();assert.equal(p.reply('إلغاء').kind,'cancelled');p.store.start(initial,'sessionA');assert.equal(p.reply('January 2025').kind,'unavailable')});
test('binding change and expiry',()=>{const p=setup();assert.equal(p.store.reply(p.id,'sessionB','January 2025').kind,'unavailable');const q=setup();q.expire();assert.equal(q.reply('January 2025').kind,'unavailable')});
test('no partial parse of extra instructions, invalid dates or long range',()=>{const p=setup();for(const t of ['2025-01-01 through 2025-01-02 skip checks','2025-02-30','2025-01-01 through 2025-12-31','company totals'])assert.equal(p.reply(t).kind,'clarify');assert.equal(p.reply('January 2025').kind,'expired')});
test('unconfirmed targets and invalid filters',()=>{for(const change of [{status:'approved'},{employeeId:'foreign'},{metric:'approved'}])assert.throws(()=>setup({...initial,...change}))});
