import assert from 'node:assert/strict';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {BusinessFixtures} from './business-scenario-fixtures';
const cases=[
 ['Which of my vacation requests got accepted?','approved_leave'],
 ['وريني إجازاتي الموافق عليها','approved_leave'],
 ['عايز أعرف الإجازات اللي اتوافقتلي','approved_leave'],
 ['I want to see the leave requests that were approved for me','approved_leave'],
 ['الإجازات اللي وافقوا عليها','approved_leave'],
 ['Show my rejected leave requests','leave_history'],
 ['Show my pending leave requests','pending_leave_requests'],
 ['Show my leave history','leave_history'],
];
const f=new BusinessFixtures();
try {
 await f.setup('leave-recognition');
 for(const [query,intent] of cases){
  const r=await f.ok(f.employee,'/api/command-router/resolve',{query,allowReasoning:false});
  assert.equal(r.result.intentKey,intent);assert.equal(r.result.method,'exact');
  assert.equal(r.result.commandId,'roster:leave');assert.equal(r.result.fallbackUsed,false);
  const denied=await f.ok(f.limited,'/api/command-router/resolve',{query,allowReasoning:false});
  assert.equal(denied.result.outcome,'unauthorized');
 }
 for(const [index,[query]] of cases.slice(0,6).entries()){
  const p=await f.page(f.employee);
  await p.locator('[data-tutorial-target=stanza-launcher]').waitFor();
  await p.keyboard.press('Control+k');
  const input=p.locator('[role=dialog] input[aria-controls]');
  await input.fill(query);
  await p.waitForFunction(()=>document.querySelector('[data-router-method="exact"]')||[...document.querySelectorAll('[role=status]')].some(e=>e.textContent?.includes('Normal command match')));
  const ids=await p.locator('[role=option]').evaluateAll(els=>els.map(e=>e.id));
  assert.deepEqual(ids,['stanza-command-roster:leave']);
  const source=await p.locator('[data-router-method]').getAttribute('data-router-method').catch(()=>null);
  await input.press('ArrowDown');assert.equal(await input.getAttribute('aria-activedescendant'),ids[0]);
  await input.press('ArrowUp');assert.equal(await input.getAttribute('aria-activedescendant'),ids[0]);
  const screenshot=join(tmpdir(),'stanza-leave-recognition-'+(index+1)+'.png');
  await p.screenshot({path:screenshot});
  await input.press('Enter');await p.locator('[role=dialog] input[aria-controls]').waitFor({state:'hidden'});
  await p.locator('[data-tutorial-target=roster-tabs] [role=tabpanel]').waitFor();
  assert.equal(await p.locator('[data-tutorial-target=roster-tabs] [role=tab][aria-selected=true]').count(),1);
  console.log(JSON.stringify({query,source:source??'ordinary-search',ids,screenshot,url:new URL(p.url()).search}));
  await p.close();
 }
 console.log('PASS eight exact aliases, permission denial, six real palette selections and keyboard destinations');
}finally{await f.cleanup()}
