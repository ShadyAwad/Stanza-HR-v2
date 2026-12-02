import assert from 'node:assert/strict';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {BusinessFixtures} from './business-scenario-fixtures';

const f=new BusinessFixtures();
try{
 await f.setup('report-palette');
 const employee=f.employee;
 for(const lang of ['en','ar']){
  const actor=lang==='en'?employee:await f.person(f.primary,'Arabic preview reviewer',f.permissions);
  await actor.context.addInitScript(lang=>localStorage.setItem('horizon-language',lang),lang);
  const p=await f.page(actor);
  await p.locator('[data-tutorial-target=stanza-launcher]').waitFor();
  await p.waitForTimeout(700);await p.keyboard.press('Control+k');
  const dialog=p.getByRole('dialog'),input=dialog.locator('input[aria-controls]');
  const q=lang==='en'?'Generate my attendance report this week':'اعمل تقرير حضوري الأسبوع ده';
  const back=lang==='en'?'Back to search':'العودة إلى البحث';
  const reopen=lang==='en'?'Return to report preview':'العودة إلى معاينة التقرير';
  let executions=0;p.on('request',r=>{if(/\/reports\/[^/]+$/.test(r.url())&&r.method()==='POST')executions++});
  await input.fill(q);await input.press('Enter');
  const panel=p.locator('[data-report-panel]');await panel.locator('select').first().waitFor();
  for(const theme of ['dark','light']){
   await p.evaluate(theme=>{document.documentElement.classList.toggle('dark',theme==='dark');document.documentElement.setAttribute('data-theme',theme)},theme);
   for(const width of [320,390,768,1440]){
    await p.setViewportSize({width,height:900});
    await panel.evaluate(el=>el.scrollTop=0);
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    const size=await panel.evaluate(el=>({width:el.clientWidth,scroll:el.scrollWidth,height:el.clientHeight,content:el.scrollHeight}));
    assert(size.scroll<=size.width+1,JSON.stringify(size));
    for(const control of await panel.locator('select,input,button').all()){
     const metrics=await control.evaluate(el=>{const b=el.getBoundingClientRect(),parent=el.closest('[data-report-panel]')!.getBoundingClientRect();return {left:b.left,right:b.right,parentLeft:parent.left,parentRight:parent.right}});
     assert(metrics.left>=metrics.parentLeft&&metrics.right<=metrics.parentRight,JSON.stringify(metrics));
     if(await control.isEnabled())assert(await control.getAttribute('aria-label')||await control.evaluate(el=>(el as HTMLInputElement).labels?.length)||await control.innerText(),'accessible name');
    }
    await p.screenshot({path:join(tmpdir(),'stanza-palette-after-'+lang+'-'+theme+'-'+width+'.png')});
    const generate=panel.getByRole('button',{name:lang==='en'?'Generate report':'إنشاء التقرير',exact:true});
    await generate.scrollIntoViewIfNeeded();assert(await generate.isVisible());
    console.log('PASS preview layout',lang,theme,width,size);
   }
  }
  await p.setViewportSize({width:1440,height:900});
  const dates=panel.locator('input[type=date]');
  await dates.first().fill('2025-03-09');await dates.last().fill('2025-03-10');
  await panel.locator('select').nth(2).selectOption('UTC');
  assert.equal(await dates.first().inputValue(),'2025-03-09');assert.equal(await dates.last().inputValue(),'2025-03-10');
  await panel.getByRole('button',{name:back,exact:true}).click();
  assert.equal(await panel.count(),0);assert.equal(await input.inputValue(),q);assert(await input.evaluate(el=>el===document.activeElement));
  await p.screenshot({path:join(tmpdir(),'stanza-palette-back-to-search-'+lang+'.png')});
  await input.press('Enter');await p.waitForTimeout(200);assert.equal(await panel.count(),0);assert.equal(executions,0);
  await dialog.getByRole('button',{name:reopen,exact:true}).click();await panel.locator('select').first().waitFor();
  assert.notEqual(await panel.locator('input[type=date]').first().inputValue(),'2025-03-09','fresh draft');
  assert.equal(await panel.locator('[data-report-evidence]').count(),0);
  // Escape works from form controls, not only from the search input.
  await panel.locator('select').first().focus();await p.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});
  await p.keyboard.press('Control+k');await dialog.waitFor();assert.equal(await panel.count(),0);
  // Ordinary command keyboard navigation remains available.
  await input.fill(lang==='en'?'attendance':'الحضور');await dialog.getByRole('option').first().waitFor();
  await input.press('ArrowDown');assert(await input.getAttribute('aria-activedescendant'));
  await input.press('Escape');await dialog.waitFor({state:'hidden'});await p.keyboard.press('Control+k');
  // A held real response must not reopen a preview dismissed with Back.
  let entered!:()=>void,release!:()=>void,finished!:()=>void;
  const pending=new Promise<void>(r=>entered=r),gate=new Promise<void>(r=>release=r),done=new Promise<void>(r=>finished=r);
  let held=false;
  await p.route('**/api/command-router/resolve',async route=>{
   if(held||route.request().postDataJSON().query!==q)return route.continue();
   held=true;const response=await route.fetch();entered();await gate;
   try{await route.fulfill({response})}catch(error){if(!/abort|cancel|already handled/i.test(String(error)))throw error}finally{finished()}
  });
  await input.fill(q);await input.press('Enter');await pending;
  await panel.getByRole('button',{name:back,exact:true}).click();
  release();await done;await p.waitForTimeout(300);assert.equal(await panel.count(),0);
  assert.equal(await input.inputValue(),q);assert.equal(executions,0);
  await p.unroute('**/api/command-router/resolve');
  await dialog.getByRole('button',{name:reopen,exact:true}).click();await panel.locator('select').first().waitFor();
  // Cancel an explicitly started execution and reject a second synchronous click.
  let running!:()=>void,finish!:()=>void,delivered!:()=>void;
  const started=new Promise<void>(r=>running=r),completion=new Promise<void>(r=>finish=r),deliveredResponse=new Promise<void>(r=>delivered=r);
  await p.route('**/api/command-router/reports/*',async route=>{
   const response=await route.fetch();running();await completion;
   try{await route.fulfill({response})}catch(error){if(!/abort|cancel|already handled/i.test(String(error)))throw error}finally{delivered()}
  });
  const generate=panel.getByRole('button',{name:lang==='en'?'Generate report':'إنشاء التقرير',exact:true});
  await generate.evaluate((el:HTMLButtonElement)=>{el.click();el.click()});await started;
  assert.equal(executions,1,'duplicate submission prevented');
  await panel.getByRole('button',{name:back,exact:true}).click();finish();await deliveredResponse;
  await p.unroute('**/api/command-router/reports/*');assert.equal(await panel.count(),0);
  await dialog.getByRole('button',{name:reopen,exact:true}).click();await panel.locator('select').first().waitFor();
  assert.equal(await panel.locator('[data-report-evidence]').count(),0);assert.equal(executions,1);
  // Trap cycles both ways and skips content inside closed details.
  const visible=dialog.locator('button:visible:not([disabled]),input:visible,select:visible,summary:visible');
  await visible.last().focus();await p.keyboard.press('Tab');assert(await visible.first().evaluate(el=>el===document.activeElement));
  await visible.first().focus();await p.keyboard.press('Shift+Tab');assert(await visible.last().evaluate(el=>el===document.activeElement));
  await panel.getByRole('button',{name:lang==='en'?'Generate report':'إنشاء التقرير',exact:true}).click();
  await panel.locator('[data-report-evidence]').first().waitFor();
  for(const width of [320,390,768,1440]){
   await p.setViewportSize({width,height:900});await panel.evaluate(el=>el.scrollTop=0);
   assert(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'results stay within scroll panel');
   await p.screenshot({path:join(tmpdir(),'stanza-palette-results-'+lang+'-'+width+'.png')});
  }
  console.log('PASS query/focus preservation, explicit reentry, Enter safety, Escape, ordinary search, stale resolution/execution, double-submit guard, keyboard trap',lang);
  await p.close();
 }
 // Real permission denial and expired session, not substituted zero-value answers.
 const p=await f.page(employee);await p.locator('[data-tutorial-target=stanza-launcher]').waitFor();await p.waitForTimeout(700);await p.keyboard.press('Control+k');
 const input=p.locator('[role=dialog] input[aria-controls]');await input.fill('Generate company attendance report this week');await input.press('Enter');
 const panel=p.locator('[data-report-panel]');await panel.locator('select').first().waitFor();
 const denied=p.waitForResponse(r=>r.url().includes('/reports/')&&r.request().method()==='POST');
 await panel.getByRole('button',{name:'Generate report',exact:true}).click();assert.equal((await denied).status(),403);await panel.getByRole('alert').waitFor();assert.equal(await panel.locator('[data-report-evidence]').count(),0);
 await f.db.query("UPDATE auth_sessions SET expires_at=now()-interval '1 minute' WHERE tenant_id=$1 AND employee_id=$2",[f.primary,employee.id]);
 const expired=p.waitForResponse(r=>r.url().includes('/reports/')&&r.request().method()==='POST');
 await panel.getByRole('button',{name:'Generate report',exact:true}).click();assert.equal((await expired).status(),401);await panel.getByRole('alert').waitFor();
 assert.equal(await panel.locator('[data-report-evidence]').count(),0);
 console.log('PASS ordinary employee company denial and expired session without numerical results');await p.close();
}finally{await f.cleanup()}
