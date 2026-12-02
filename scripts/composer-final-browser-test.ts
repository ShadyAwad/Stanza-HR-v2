import {recordCanvasProbe} from './canvas-render-probe';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';
import {storageKey} from '../src/components/workspace-composer/workspace-model';
import {BusinessFixtures} from './business-scenario-fixtures';
const f=new BusinessFixtures();
let chrome:any;
try{
 await f.setup('composer-final');
 const {chromium}=createRequire(import.meta.url)(process.env.BROWSER_PLAYWRIGHT_MODULE||'playwright');
 chrome=await chromium.launch({channel:'chrome',headless:false,args:['--window-size=1440,1000']});
 const context=await chrome.newContext({viewport:null,serviceWorkers:'block',storageState:await f.admin.context.storageState()});
 await context.addInitScript(()=>{localStorage.setItem('stanza-demo-notice-seen','true');localStorage.setItem('stanza.preferences.v1',JSON.stringify({tutorialsAutoStart:false,lanyardEnabled:false}));});
 f.admin.context=context;
 let p=await f.page(f.admin);await f.navigate(p,'Workspace Composer');
 let c=p.locator('.composer');
 const before=process.env.COMPOSER_BEFORE==='true';
 await c.getByRole('button',{name:'New container',exact:true}).click();
 const dialog=p.getByRole('dialog',{name:'Configure container',exact:true});
 await dialog.getByLabel('Name',{exact:true}).fill('Scroll verification');
 if(!before)await dialog.getByRole('button',{name:'Save changes',exact:true}).click();
 else {await dialog.getByLabel('Name',{exact:true}).blur();await dialog.getByRole('button',{name:'Close',exact:true}).click();}
 let card=c.locator('[data-widget-kind=container]').first();
 const metrics=()=>p.evaluate(()=>({scrolls:Array.from(document.querySelectorAll('*')).filter(el=>el.scrollHeight>el.clientHeight+20&&['auto','scroll'].includes(getComputedStyle(el).overflowY)).map(el=>({name:el.className,top:el.scrollTop})),window:scrollY,focus:(document.activeElement as HTMLElement)?.outerHTML.slice(0,180)}));
 await card.locator('.composer-widget-menu summary').click();
 await card.getByRole('button',{name:'Configure',exact:true}).click();
 await dialog.waitFor();
 await p.evaluate(()=>{document.querySelectorAll('*').forEach(el=>{if(el.scrollHeight>el.clientHeight+20&&['auto','scroll'].includes(getComputedStyle(el).overflowY)&&!el.closest('dialog'))el.scrollTop=800;});});
 const first=await metrics();
 await dialog.evaluate(el=>Promise.all(el.getAnimations().map(animation=>animation.finished.catch(()=>{}))));
 await p.screenshot({path:path.join(os.tmpdir(),'stanza-final-'+(before?'before':'after')+'-dialog.png')});
 await dialog.getByRole('button',{name:'Close',exact:true}).click();
 const second=await metrics();
 console.log('DIALOG SCROLL',JSON.stringify({first,second}));
 if(!before){
  assert.deepEqual(second.scrolls.map((v:any)=>v.top),first.scrolls.map((v:any)=>v.top),'X preserves page scroll');
  const key=storageKey(f.primary,f.admin.id);
  const saved=()=>p.evaluate(key=>localStorage.getItem(key),key);
  const open=async()=>{
   if(!await c.getAttribute('data-editing'))await c.getByRole('button',{name:'Customize',exact:true}).click();
   const menu=card.locator('.composer-widget-menu');
   if(!await menu.evaluate((el:HTMLDetailsElement)=>el.open))await menu.locator('summary').click();
   await card.getByRole('button',{name:'Configure',exact:true}).click();
   await dialog.waitFor();
  };
  for(const position of [0,300,800])for(const action of ['Close','Cancel','Escape','Save changes']){
   await open();
   const original=await saved();
   await dialog.getByLabel('Name',{exact:true}).fill(action==='Save changes'?'Scroll verification':'Unsaved setting');
   await dialog.getByLabel('Accent',{exact:true}).selectOption(action==='Save changes'?'default':'blue');
   assert.equal(await saved(),original,'configuration remains staged');
   await p.evaluate(position=>document.querySelectorAll('*').forEach(el=>{if(!el.closest('dialog')&&['auto','scroll'].includes(getComputedStyle(el).overflowY))el.scrollTop=position;}),position);
   const old=await metrics();
   if(action==='Escape')await p.keyboard.press('Escape');
   else await dialog.getByRole('button',{name:action,exact:true}).click();
   const next=await metrics();
   assert.deepEqual(next.scrolls.map((v:any)=>v.top),old.scrolls.map((v:any)=>v.top),action+' preserves scroll');
   if(action!=='Save changes')assert.equal(await saved(),original,'canceled settings are discarded');
   console.log('PASS CLOSE',action,position,old.scrolls.map((v:any)=>v.top),next.scrolls.map((v:any)=>v.top));
  }
  const count=await c.getByRole('tab').count();
  for(const action of ['Cancel','Close','Escape']){
   await c.getByRole('button',{name:'New workspace',exact:true}).click();
   const create=p.getByRole('dialog',{name:'New workspace',exact:true});
   await p.waitForTimeout(180);
   assert(await create.getByLabel('Name',{exact:true}).evaluate(el=>document.activeElement===el),'New workspace keeps focus on its name field');
   await create.getByLabel('Name',{exact:true}).fill('Canceled workspace');
   if(action==='Escape')await p.keyboard.press('Escape');
   else await create.getByRole('button',{name:action,exact:true}).click();
   assert.equal(await c.getByRole('tab').count(),count);
   assert(await c.getByRole('button',{name:'New workspace',exact:true}).evaluate(el=>document.activeElement===el),'Cancel restores focus to the creation trigger');
  }
  await c.getByRole('button',{name:'New workspace',exact:true}).click();
  const create=p.getByRole('dialog',{name:'New workspace',exact:true});
  await create.getByLabel('Name',{exact:true}).fill('Confirmed workspace');
  await create.evaluate(el=>Promise.all(el.getAnimations().map(animation=>animation.finished.catch(()=>{}))));
  await p.screenshot({path:path.join(os.tmpdir(),'stanza-final-create-confirmation.png')});
  await create.getByRole('button',{name:'Create workspace',exact:true}).click();
  assert.equal(await c.getByRole('tab',{name:'Confirmed workspace',exact:true}).getAttribute('aria-selected'),'true');
  await p.reload();await f.navigate(p,'Workspace Composer');
  assert.equal(await c.getByRole('tab',{name:'Confirmed workspace',exact:true}).getAttribute('aria-selected'),'true');
  await c.getByRole('tab').first().click();
  await p.setViewportSize({width:320,height:480});
  await open();
  const footer=dialog.locator('.composer-dialog-footer');
  const bounds=await footer.boundingBox();assert(bounds&&bounds.y>=0&&bounds.y+bounds.height<=480);
  await dialog.evaluate(el=>Promise.all(el.getAnimations().map(animation=>animation.finished.catch(()=>{}))));
  assert(await dialog.locator('.composer-dialog-body').evaluate(el=>el.scrollWidth<=el.clientWidth+1),'Small settings form has no horizontal overflow');
  await p.screenshot({path:path.join(os.tmpdir(),'stanza-final-after-mobile-dialog.png')});
  await dialog.getByRole('button',{name:'Cancel',exact:true}).click();
  await p.evaluate(()=>{localStorage.setItem('horizon-language','ar');localStorage.setItem('horizon-theme','light');});
  await p.reload();await f.navigate(p,'منشئ مساحات العمل');
  await c.getByRole('button',{name:'تخصيص المساحة',exact:true}).click();
  await card.locator('.composer-widget-menu summary').click();
  await card.getByRole('button',{name:'إعداد',exact:true}).click();
  await p.getByRole('dialog',{name:'إعداد الحاوية',exact:true}).waitFor();
  await p.getByRole('dialog').evaluate(el=>Promise.all(el.getAnimations().map(animation=>animation.finished.catch(()=>{}))));
  assert(await p.getByRole('dialog').locator('.composer-dialog-body').evaluate(el=>el.scrollWidth<=el.clientWidth+1),'RTL settings form has no horizontal overflow');
  await p.screenshot({path:path.join(os.tmpdir(),'stanza-final-after-rtl-dialog.png')});
  await p.keyboard.press('Escape');
  await p.evaluate(()=>localStorage.setItem('horizon-language','en'));
  await p.reload();await f.navigate(p,'Workspace Composer');
  await c.getByRole('button',{name:'Customize',exact:true}).click();
  const fresh=await context.newPage();await fresh.goto(f.base);await p.close();p=fresh;
  await f.navigate(p,'Workspace Composer');c=p.locator('.composer');card=c.locator('[data-widget-kind=container]').first();
  await c.getByRole('button',{name:'Customize',exact:true}).click();
  const session=await context.newCDPSession(p);const {windowId}=await session.send('Browser.getWindowForTarget');await session.send('Browser.setWindowBounds',{windowId,bounds:{windowState:'normal'}});await session.send('Browser.setWindowBounds',{windowId,bounds:{width:1440,height:1000}});await session.send('Emulation.clearDeviceMetricsOverride');await session.detach();await p.waitForFunction(()=>innerWidth>1300);
 }
 if(before){
  const cd=await context.newCDPSession(p);await cd.send('Performance.enable');
  for(const candidate of ['original','no-guides','no-dots','no-blur']){
   const style=await p.addStyleTag({content:candidate==='no-guides'?'.composer-grid[data-editing]{background-image:none!important}':candidate==='no-dots'?'.composer .composer-panel{background-image:none!important}':candidate==='no-blur'?'.composer-widget{backdrop-filter:none!important}':'/* baseline */'});
   await p.evaluate(()=>{document.querySelectorAll('*').forEach(el=>{if(el.scrollHeight>el.clientHeight+20&&['auto','scroll'].includes(getComputedStyle(el).overflowY)&&!el.closest('dialog'))el.scrollTop=300;});});
   const beforeMetrics=(await cd.send('Performance.getMetrics')).metrics;
   await p.screenshot({path:path.join(os.tmpdir(),'stanza-canvas-before-'+candidate+'.png')});
   await p.evaluate(()=>{document.querySelectorAll('*').forEach(el=>{if(el.scrollHeight>el.clientHeight+20&&['auto','scroll'].includes(getComputedStyle(el).overflowY)&&!el.closest('dialog'))el.scrollTop=620;});});
   await p.screenshot({path:path.join(os.tmpdir(),'stanza-canvas-before-'+candidate+'-scroll.png')});
   console.log('CANVAS AB',candidate,(await cd.send('Performance.getMetrics')).metrics.filter((m:any)=>['LayoutCount','RecalcStyleCount','ScriptDuration'].includes(m.name)));
   await style.evaluate((el:HTMLElement)=>el.remove());
  }
  await cd.detach();
 }
 // Native zoom is controlled through the isolated Chrome window, never CSS zoom.
 if(process.env.COMPOSER_NATIVE_ZOOM==='true')for(const zoom of [100,90,125]){
  await p.evaluate(zoom=>document.title='Stanza canvas acceptance '+zoom,zoom);
  const marker=path.join(os.tmpdir(),'stanza-native-zoom-'+zoom);
  if(fs.existsSync(marker))fs.unlinkSync(marker);
  console.log('NATIVE ZOOM READY',zoom);
  for(let wait=0;wait<600&&!fs.existsSync(marker);wait++)await new Promise(resolve=>setTimeout(resolve,500));
  assert(fs.existsSync(marker),'Native zoom confirmation required');
  assert(Math.abs(await p.evaluate(()=>devicePixelRatio)-zoom/100)<0.01,'Actual native zoom must match capture label');
  console.log('CHROME ZOOM',zoom,await p.evaluate(()=>({dpr:devicePixelRatio,width:innerWidth})));
  for(const theme of ['dark','light']){
   await p.evaluate(theme=>{localStorage.setItem('horizon-theme',theme);dispatchEvent(new StorageEvent('storage',{key:'horizon-theme',newValue:theme}));},theme);
   if(!before){
    for(const variant of ['original','stable'] as const)await recordCanvasProbe(p,variant,zoom,theme);
   }
   const capture=await context.newCDPSession(p);
   const shot=await capture.send('Page.captureScreenshot',{format:'png'});
   fs.writeFileSync(path.join(os.tmpdir(),'stanza-final-'+(before?'before':'after')+'-'+theme+'-'+zoom+'.png'),Buffer.from(shot.data,'base64'));
   await capture.detach();
  }
 }
 if(before){await c.getByRole('button',{name:'New workspace',exact:true}).click();console.log('WORKSPACE CREATION',await c.getByRole('tab').count());}

}finally{await chrome?.close();await f.cleanup();}
