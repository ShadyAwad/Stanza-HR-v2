import {createRequire} from 'node:module';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
if(process.env.STANZA_READONLY_BROWSER_ACCEPTANCE!=='true')throw Error('Explicit read-only browser acceptance opt-in required');
const base=process.env.BROWSER_BASE_URL;if(!base||new URL(base).protocol!=='https:')throw Error('Explicit HTTPS test origin required');
const {chromium}=createRequire(import.meta.url)(process.env.BROWSER_PLAYWRIGHT_MODULE||'playwright');
const artifacts=path.resolve(process.env.BROWSER_ARTIFACT_DIR||'test-results/manual-production');await mkdir(artifacts,{recursive:true});
const dist=process.env.BROWSER_FRONTEND_DIST?path.resolve(process.env.BROWSER_FRONTEND_DIST):null;
const checks=[],rateLimits=[];let uiState;const record=(name,details={})=>{checks.push({name,...details});console.log('PASS '+name);};
const browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE,channel:process.env.BROWSER_EXECUTABLE?undefined:'chrome',headless:true,args:['--disable-gpu','--renderer-process-limit=2']});
async function context(width,rtl=false,storageState){
 const ctx=await browser.newContext({storageState,viewport:{width,height:844},isMobile:width<768,hasTouch:width<768,serviceWorkers:'block'});
 await ctx.addInitScript(ar=>{localStorage.setItem('horizon-language',ar?'ar':'en');localStorage.setItem('stanza-demo-notice-seen','true');localStorage.setItem('stanza.preferences.v1',JSON.stringify({tutorialsAutoStart:false,lanyardEnabled:false}));},rtl);
 if(dist)await ctx.route(base+'/**',async route=>{
  const url=new URL(route.request().url());if(route.request().method()!=='GET'||url.pathname.startsWith('/api/'))return route.continue();
  const relative=url.pathname==='/'?'index.html':decodeURIComponent(url.pathname).slice(1);const file=path.resolve(dist,relative);
  if(!file.startsWith(dist+path.sep))return route.abort();
  try{const body=await readFile(file),ext=path.extname(file);return route.fulfill({status:200,body,contentType:({'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.glb':'model/gltf-binary'})[ext]||'application/octet-stream'});}catch{return route.continue();}
 });
 return ctx;
}
async function shortcut(ctx,index){
 const p=await ctx.newPage();await p.goto(base);await p.locator('[aria-controls="demo-account-panel"]').click();
 for(let attempt=0;attempt<3;attempt++){
  const pending=p.waitForResponse(r=>r.url()===base+'/api/auth/login'&&r.request().method()==='POST');await p.locator('#demo-account-panel button').nth(index).click();const response=await pending;
  if(response.status()!==429){assert.equal(response.status(),200,'visible shortcut login');await p.locator('[data-tutorial-target=stanza-launcher]').waitFor({timeout:30000});return p;}
  const seconds=Number(response.headers()['retry-after']);assert(Number.isFinite(seconds)&&seconds>0&&seconds<=1800,'server retry budget required');rateLimits.push({index,retryAfterSeconds:seconds});
  for(let left=seconds+3;left>0;left-=30){console.log('WAIT production auth limit: '+left+' seconds remaining');await new Promise(r=>setTimeout(r,Math.min(30,left)*1000));}
 }throw Error('Authentication remained limited after conservative scheduling');
}
async function logout(ctx){const r=await ctx.request.post(base+'/api/auth/logout',{headers:{Origin:base},data:{}});assert.equal(r.status(),200);await ctx.close();}
try{
 // Always test the genuinely deployed visible buttons, even when candidate assets are overlaid below.
 if(process.env.BROWSER_UI_ONLY==='true'){const ctx=await context(1440);await shortcut(ctx,0);uiState=await ctx.storageState();await ctx.close();}
 else for(const width of [1440,390])for(let index=0;index<4;index++){
  const ctx=await context(width);if(dist)await ctx.unrouteAll();const page=await shortcut(ctx,index);
  const session=await(await ctx.request.get(base+'/api/auth/session')).json();assert(session.user?.tenantId);
  const platform=await ctx.request.get(base+'/api/semantic-intelligence/platform/overview');assert.equal(platform.status(),403);
  if(index!==0){const roles=await ctx.request.get(base+'/api/hr/organisation/roles');assert.equal(roles.status(),403,'non-full-demo role administration forbidden');}
  record('Visible deployed demo shortcut '+index+' at '+width,{email:session.user.email,platformDenied:true});
  if(index===0&&width===1440){uiState=await ctx.storageState();await ctx.close();}else await logout(ctx);
 }
 for(const [width,rtl,light] of [[390,false,false],[320,true,true],[1440,false,true],[768,true,false]]){
  const ctx=await context(width,rtl,uiState),page=await ctx.newPage();const mobile=width<768;
  await page.goto(base+'/?module=roster');await page.locator('[data-tutorial-target=stanza-launcher]').waitFor();
  await page.evaluate(isLight=>{document.documentElement.classList.toggle('dark',!isLight);document.documentElement.dataset.theme=isLight?'light':'dark';},light);
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const launch=page.locator('[data-tutorial-target=stanza-launcher]');await launch.click();
  if(mobile){
   const search=page.locator('#stanza-navigation-panel input');await search.fill('Complaint');
   const result=page.locator('[data-launcher-section=search-results] .stanza-navigation-item').first();await result.waitFor();
   assert.equal(await page.locator('[data-launcher-section=quick-actions]').count(),0);assert.equal(await page.locator('[data-launcher-section=recent]').count(),0);assert.equal(await page.locator('[data-launcher-section=frequent]').count(),0);
   const inputBounds=await search.boundingBox(),bounds=await result.boundingBox();assert(bounds.y>=inputBounds.y+inputBounds.height&&bounds.y<inputBounds.y+inputBounds.height+90);
   await page.screenshot({path:path.join(artifacts,'after-search-'+width+'.png')});
   await page.evaluate(()=>{Object.defineProperty(window.visualViewport,'height',{configurable:true,get:()=>360});window.visualViewport.dispatchEvent(new Event('resize'));});
   await page.waitForFunction(()=>document.querySelector('#stanza-navigation-panel').getBoundingClientRect().bottom<=360);
   const keyboardResult=await result.boundingBox();assert(keyboardResult.y+keyboardResult.height<=360);
   await page.screenshot({path:path.join(artifacts,'after-search-keyboard-'+width+'.png')});
   await page.evaluate(()=>{delete window.visualViewport.height;window.visualViewport.dispatchEvent(new Event('resize'));});
   await search.fill('zzzzunmatchedmodule');await page.locator('[data-launcher-section=search-results] [role=status]').waitFor();
   await search.fill('');await page.locator('[data-launcher-section=quick-actions]').waitFor();
   record('Search results first, empty state, clear restores defaults '+width,{rtl,theme:light?'light':'dark'});
  }else{assert.equal(await page.locator('#stanza-navigation-panel input').count(),0);await page.locator('[data-launcher-section=quick-actions]').waitFor();record('Desktop/tablet navigation defaults preserved '+width,{rtl});}
  await page.locator('#stanza-navigation-panel button[aria-label]').filter({has:page.locator('svg')}).first().click();
  // Use the actual roster action, never submit a leave application.
  const apply=page.getByRole('button',{name:rtl?'طلب إجازة':'Apply leave',exact:true}).first();await apply.click();
  const dialog=page.locator('[role=dialog][aria-labelledby=leave-dialog-title]');await dialog.waitFor();
  assert(await dialog.evaluate(e=>e.parentElement.parentElement===document.body),'leave overlay is portalled outside workspace stacking contexts');
  assert(await page.evaluate(()=>document.getElementById('root').inert),'blocking dialog makes the application background inert');
  const tray=page.locator('aside.stanza-navigation-shell');if(mobile){await tray.waitFor({state:'hidden'});assert(await tray.evaluate(e=>e.inert));}
  const review=dialog.locator('button[type=submit]');await review.scrollIntoViewIfNeeded();
  assert(await review.evaluate(e=>{const r=e.getBoundingClientRect();const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return hit===e||e.contains(hit);}),'modal action receives touch hit');
  await page.screenshot({path:path.join(artifacts,'after-leave-'+width+'.png')});
  if(mobile){
   await page.evaluate(()=>{const v=window.visualViewport;Object.defineProperty(v,'height',{configurable:true,get:()=>360});Object.defineProperty(v,'offsetTop',{configurable:true,get:()=>0});v.dispatchEvent(new Event('resize'));});
   const reason=dialog.locator('textarea');await reason.fill('Read-only browser regression; never submitted.');await page.waitForTimeout(100);assert(await reason.evaluate(e=>e===document.activeElement),'typing must not reset dialog focus');await review.scrollIntoViewIfNeeded();
   const b=await review.boundingBox();assert(b.y>=0&&b.y+b.height<=360);
   await page.screenshot({path:path.join(artifacts,'after-keyboard-'+width+'.png')});
   await page.evaluate(()=>{delete window.visualViewport.height;delete window.visualViewport.offsetTop;window.visualViewport.dispatchEvent(new Event('resize'));});
  }
  await review.focus();await page.keyboard.press('Tab');assert(await dialog.evaluate(e=>e.contains(document.activeElement)));
  await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});if(mobile)await tray.waitFor({state:'visible'});
  assert.equal(await page.evaluate(()=>document.getElementById('root').inert),false);assert(await apply.evaluate(e=>e===document.activeElement),'closing restores focus to Apply leave');
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));assert.equal(errors.length,0);
  record('Leave modal actions, focus, restoration and viewport '+width,{rtl,keyboard:'simulated visualViewport, not physical Android keyboard'});
  if(mobile){
   await page.getByRole('button',{name:rtl?'تخصيص الاختصارات':'Customise shortcuts',exact:true}).click();await page.locator('[data-mobile-shortcut-sheet]').waitFor();await tray.waitFor({state:'hidden'});await page.locator('[data-mobile-shortcut-sheet] > button').last().click();await tray.waitFor({state:'visible'});record('Other blocking mobile dialog suppresses/restores tray '+width);
  }
  await ctx.close();
 }
 await writeFile(path.join(artifacts,'results.json'),JSON.stringify({passed:checks.length,checks,rateLimits,candidateAssetsFromLocalBuild:!!dist,origin:base,physicalAndroidTest:false},null,2));
}catch(e){await writeFile(path.join(artifacts,'failure-'+Date.now()+'.json'),JSON.stringify({checks,rateLimits,error:String(e)},null,2));throw e;}finally{if(uiState){const ctx=await browser.newContext({storageState:uiState});await ctx.request.post(base+'/api/auth/logout',{headers:{Origin:base},data:{}});await ctx.close();}await browser.close();}
