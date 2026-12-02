import {reportCsv} from '../src/lib/report-csv';
import assert from 'node:assert/strict';
import path from 'node:path';
import os from 'node:os';
import {BusinessFixtures} from './business-scenario-fixtures';
import {interpretReport,isReportRequest} from '../src/lib/report-interpretation';

const now=new Date('2026-03-01T00:30:00Z'),zone='America/Los_Angeles';
const positives=['Generate my attendance report for this week.',"Show my team’s attendance for the last 14 days.",'Create a roster report for next week.','Generate a leave summary for this month.','Report on my scheduled shifts.','اعمل تقرير حضور لفريقي الأسبوع ده','اعرض تقرير الإجازات الشهر ده'];
const negatives=['Open attendance','Where do I clock in?','Who reports to me?','Report a grievance','Show my next shift','Open the roster','My leave balance','عرض المناوبات'];
assert.deepEqual(positives.map(q=>interpretReport(q,zone,now).kind),['attendance_summary','attendance_summary','team_roster','leave_summary','team_roster','attendance_summary','leave_summary']);
assert.deepEqual(positives.map(q=>interpretReport(q,zone,now).scope),['self','team',undefined,undefined,'self','team',undefined]);
const ts=performance.now();for(let i=0;i<200;i++){for(const q of positives)assert(isReportRequest(q),q);for(const q of negatives)assert(!isReportRequest(q),q)}
console.log('Held examples',positives.length+negatives.length,'correct; mean match ms',(performance.now()-ts)/(200*(positives.length+negatives.length)));
assert.deepEqual([interpretReport('my leave report last month',zone,now).from,interpretReport('my leave report last month',zone,now).to],['2026-01-01','2026-01-31']);
assert.equal(interpretReport('attendance report for my department last 100 days',zone,now).scope,undefined);
assert(interpretReport('attendance report last 100 days',zone,now).tooLong);
assert(interpretReport('my attendance report by week with absence rates',zone,now).unsupportedMetrics);
assert.equal(interpretReport('my attendance report this month last month',zone,now).from,'');
assert.equal(reportCsv(['النص'],[{النص:'إجازة'},{النص:' =1+2'}]), '\ufeff"النص"\r\n"إجازة"\r\n"\' =1+2"');
assert(reportCsv(['x'],[{x:'a,"b"'}]).includes('"a,""b"""'));
const f=new BusinessFixtures(),base='/api/command-router/';
try{
 await f.setup('report-language');const {employee,admin,limited,foreign}=f;
 const manager=await f.person(f.primary,'Report reviewer',['attendance.view','roster.view_all','leave.view.scoped']);
 await f.db.query("UPDATE employee_role_assignments SET scope_type='direct_reports' WHERE tenant_id=$1 AND employee_id=$2",[f.primary,manager.id]);
 await f.db.query('UPDATE employees SET manager_id=$2 WHERE tenant_id=$1 AND id=$3',[f.primary,manager.id,employee.id]);
 await f.db.query("INSERT INTO time_logs(tenant_id,employee_id,clock_in_time,clock_out_time,clock_in_location,is_valid_geofence) VALUES($1,$2,'2025-03-09 07:00Z','2025-03-09 10:00Z',ST_SetSRID(ST_MakePoint(31,30),4326),true)",[f.primary,employee.id]);
 await f.db.query("INSERT INTO roster_shifts(tenant_id,employee_id,created_by,start_time,end_time) SELECT $1,$2,$3,'2025-03-09 08:00Z'::timestamptz + n*interval '1 hour','2025-03-09 08:30Z'::timestamptz + n*interval '1 hour' FROM generate_series(0,11)n",[f.primary,employee.id,admin.id]);
 await f.db.query("INSERT INTO leave_requests(tenant_id,employee_id,start_date,end_date,status,reason) VALUES($1,$2,'2025-03-10','2025-03-10','approved','Fixture')",[f.primary,employee.id]);
 const latencies:number[]=[];
 async function open(actor:typeof employee,query:string,ar=false){
 if(ar)await actor.context.addInitScript(()=>localStorage.setItem('horizon-language','ar'));
 const p=await f.page(actor);await p.locator('[data-tutorial-target=stanza-launcher]').waitFor();await p.waitForTimeout(700);await p.keyboard.press('Control+k');
 const input=p.locator('[role=dialog] input[aria-controls]');await input.fill(query);const response=p.waitForResponse(r=>r.url().endsWith(base+'resolve'));const start=performance.now();await input.press('Enter');await response;
 const panel=p.locator('[data-report-panel]');await panel.locator('select').first().waitFor();latencies.push(performance.now()-start);
 return {p,panel,generate:panel.getByRole('button',{name:ar?'إنشاء التقرير':'Generate report',exact:true})};
 }
 const shot=async(p:Awaited<ReturnType<typeof f.page>>,name:string)=>p.screenshot({path:path.join(os.tmpdir(),'stanza-report-phase2-'+name+'.png')});
 async function prepare(view:Awaited<ReturnType<typeof open>>,scope:string){
 const selects=view.panel.locator('select');await selects.nth(1).selectOption(scope);await selects.nth(2).selectOption(zone);
 const dates=view.panel.locator('input[type=date]');await dates.nth(0).fill('2025-03-09');await dates.nth(1).fill('2025-03-10');
 }
 async function generate(view:Awaited<ReturnType<typeof open>>){
 const response=view.p.waitForResponse(r=>r.url().includes(base+'reports/'));const dates=view.panel.locator('input[type=date]');
 const expected={from:await dates.first().inputValue(),to:await dates.last().inputValue(),timezone:await view.panel.locator('select').nth(2).inputValue()};
 await view.generate.click();const r=await response;
 const sent=r.request().postDataJSON();for(const [field,value] of Object.entries(expected))assert.equal(sent[field],value);assert.equal(r.status(),200);await view.panel.getByRole('table').waitFor();return (await r.json()).report;
 }
 const unclear=await open(employee,'Generate an attendance report for my department for the last 120 days with lateness by week');
 assert(await unclear.generate.isDisabled());await unclear.panel.getByText(/Department, location/).waitFor();await unclear.panel.getByText(/Custom grouping/).waitFor();await unclear.panel.getByText(/Policy-based absences/).waitFor();
 await unclear.panel.getByRole('button',{name:/93-day limit/}).click();assert(await unclear.generate.isDisabled());await unclear.panel.getByLabel('Scope',{exact:true}).selectOption('self');assert(await unclear.generate.isEnabled());
 assert.equal((await f.db.query("SELECT count(*)::int n FROM audit_logs WHERE tenant_id=$1 AND action='report.executed'",[f.primary])).rows[0].n,0);
 await unclear.p.close();
 const own=await open(employee,positives[0]);
 // Hold an earlier real response until the replacement preview has a manual edit.
 const input=own.p.locator('[role=dialog] input[aria-controls]');
 const obsolete='Generate my attendance report last month';
 let entered!:()=>void,release!:()=>void,finished!:()=>void;
 const pending=new Promise<void>(r=>entered=r),gate=new Promise<void>(r=>release=r),done=new Promise<void>(r=>finished=r);
 await own.p.route('**/api/command-router/resolve',async route=>{
   if(route.request().postDataJSON().query!==obsolete)return route.continue();
   const previous=await route.fetch();
   entered();await gate;
   try{await route.fulfill({response:previous})}catch(error){
     if(!/abort|cancel|already handled/i.test(String(error)))throw error;
   }finally{finished()}
 });
 await input.fill(obsolete);await input.press('Enter');await pending;
 const current='Generate my attendance report today';
 const resolved=own.p.waitForResponse(r=>r.url().endsWith(base+'resolve')&&r.request().postDataJSON().query===current);
 await input.fill(current);await input.press('Enter');
 const frozen=new Date((await (await resolved).json()).reportContext.now);
 const endOnly=own.panel.locator('input[type=date]').last();
 await endOnly.fill('2025-03-10');
 release();await done;
 for(const z of ['Pacific/Kiritimati','America/Los_Angeles']){
   await own.panel.locator('select').nth(2).selectOption(z);
   const parts=new Intl.DateTimeFormat('en-US',{timeZone:z,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(frozen);
   const civil=['year','month','day'].map(k=>parts.find(x=>x.type===k)!.value).join('-');
   assert.equal(await own.panel.locator('input[type=date]').first().inputValue(),civil);
   assert.equal(await endOnly.inputValue(),'2025-03-10');
 }
 await own.p.unroute('**/api/command-router/resolve');
 const manualStart=own.panel.locator('input[type=date]').first();
 await manualStart.fill('2025-03-09');
 const zonePicker=own.panel.locator('select').nth(2);
 await zonePicker.selectOption(await zonePicker.inputValue()==='UTC'?'Africa/Cairo':'UTC');
 assert.equal(await manualStart.inputValue(),'2025-03-09');
 const manualEnd=own.panel.locator('input[type=date]').last();
 await manualEnd.fill('2025-03-08');
 assert(await own.generate.isDisabled());
 await manualEnd.fill('2025-03-10');
 for(const selectedZone of ['America/Los_Angeles','Africa/Cairo','UTC']){
  await zonePicker.selectOption(selectedZone);
  assert.equal(await manualStart.inputValue(),'2025-03-09');
  assert.equal(await manualEnd.inputValue(),'2025-03-10');
 }
 console.log('PASS manually edited dates survived repeated timezone changes');
 await prepare(own,'self');await shot(own.p,'preview');const self=await generate(own);
 assert.equal(self.summary.clocked_in_days,0);assert.equal(self.summary.recorded_hours,2);await shot(own.p,'attendance');await own.p.close();
 const team=await open(manager,positives[5],true);await prepare(team,'team');const teamReport=await generate(team);assert.equal(teamReport.scope.employees,1);assert.equal(teamReport.summary.recorded_hours,2);assert.equal(teamReport.summary.break_minutes,null);await shot(team.p,'arabic-team');await team.p.close();
 const roster=await open(admin,positives[2]);await prepare(roster,'company');const shifts=await generate(roster);assert.equal(shifts.summary.shift_hours,6);assert.equal(shifts.pagination.total,12);await roster.panel.getByRole('button',{name:'Next',exact:true}).click();await roster.p.waitForFunction(()=>document.querySelectorAll('[data-report-panel] tbody tr').length===2);
 const download=roster.p.waitForEvent('download');await roster.panel.getByRole('button',{name:'Export this page (CSV)'}).click();const pageDownload=await download;assert.equal(pageDownload.suggestedFilename(),'team_roster-page-2.csv');const fullFile=roster.p.waitForEvent('download');await roster.panel.getByRole('button',{name:/Export full report/}).click();
 const fullDownload=await fullFile;assert.equal(fullDownload.suggestedFilename(),'team_roster-full.csv');
 const {readFile}=await import('node:fs/promises');const csv=await readFile(await fullDownload.path(),'utf8');assert.equal(csv.trimEnd().split('\r\n').length,13);
 const pageCsv=await readFile(await pageDownload.path(),'utf8');
 assert.deepEqual(pageCsv.split('\r\n'),[csv.split('\r\n')[0],...csv.split('\r\n').slice(-2)]);
 assert.equal(await roster.panel.locator('[data-report-evidence="/summary/shift_hours"]').innerText().then(s=>s.includes('6 hours')),true);
 assert.equal(await roster.panel.locator('tbody tr').count(),2);await roster.p.close();
 const leave=await open(employee,positives[6]);assert.equal(await leave.panel.locator('select').nth(2).inputValue(),zone);await prepare(leave,'self');await leave.panel.locator('select').last().selectOption('approved');const leaves=await generate(leave);assert.equal(leaves.filters.status,'approved');assert.equal(leaves.summary.approved,1);await shot(leave.p,'leave');await leave.panel.getByRole('button',{name:'Edit parameters'}).click();await leave.panel.locator('input[type=date]').nth(1).fill('2025-03-09');await leave.generate.click();await leave.panel.getByText('No matching records.').waitFor();
 await leave.panel.getByRole('button',{name:'Edit parameters'}).click();await f.db.query("DELETE FROM tenant_role_permissions WHERE tenant_id=$1 AND role_id=$2 AND permission_key='leave.view.self'",[f.primary,employee.roleId]);
 await leave.generate.click();await leave.panel.getByRole('alert').filter({hasText:'Report unavailable'}).waitFor();await leave.p.close();
 const denied=await open(limited,positives[0]);assert(await denied.generate.isDisabled());await denied.p.close();
 assert.equal((await f.api(foreign,base+'reports/team_roster',{from:'2025-03-09',to:'2025-03-10',timezone:zone,scope:'employee',employeeId:employee.id})).status,403);
 console.log('API summaries',JSON.stringify({self:self.summary,team:teamReport.summary,roster:shifts.summary,leave:leaves.summary}),'browser preview ms',latencies);
}finally{await f.cleanup()}
