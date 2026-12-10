if(!process.env.BROWSER_PLAYWRIGHT_MODULE||!process.env.BROWSER_EXECUTABLE||!process.env.BROWSER_ARTIFACT_DIR)throw Error('Installed browser and external evidence directory required');
import{createRequire}from'node:module';import{writeFile}from'node:fs/promises';import assert from'node:assert/strict';
const{chromium}=createRequire(process.cwd()+'/package.json')(process.env.BROWSER_PLAYWRIGHT_MODULE);
const out=process.env.BROWSER_ARTIFACT_DIR,base='http://localhost:3000';
const browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE,headless:true,ignoreDefaultArgs:['--hide-scrollbars'],args:['--disable-gpu']});
const errors=[],results=[],measurements=[],contexts=[];let page;
async function init(c,ar=false){await c.addInitScript(ar=>{localStorage.setItem('stanza-demo-notice-seen','true');localStorage.setItem('horizon-language',ar?'ar':'en');localStorage.setItem('horizon-theme',ar?'light':'dark');localStorage.setItem('stanza.preferences.v1',JSON.stringify({tutorialsAutoStart:false,lanyardEnabled:false,desktopNavigationMode:'rail'}));},ar);await c.route('**/*',r=>r.request().url().startsWith(base)||r.request().url().startsWith('data:')?r.continue():r.abort());}
async function ready(p,id){await p.locator(`.stanza-module-viewport[aria-busy=false]${id?`[data-module=${id}]`:''}`).waitFor({timeout:30000});}
async function shot(p,name){await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(300);await p.screenshot({path:out+'/'+name+'.png',fullPage:false});}
async function terminalFits(p){const bounds=await p.locator('.embedded-attendance .attendance-terminal').evaluate(el=>{const face=el.querySelector('.attendance-terminal-face').getBoundingClientRect(),core=el.querySelector('.attendance-terminal-core').getBoundingClientRect();return{face:{top:face.top,bottom:face.bottom,left:face.left,right:face.right},core:{top:core.top,bottom:core.bottom,left:core.left,right:core.right}}});assert(bounds.core.top>=bounds.face.top&&bounds.core.bottom<=bounds.face.bottom&&bounds.core.left>=bounds.face.left&&bounds.core.right<=bounds.face.right,'clock label remains inside its face');}
async function login(p,index){await p.goto(base);await p.locator('[aria-controls=demo-account-panel]').click();const promise=p.waitForResponse(r=>r.url().endsWith('/api/auth/login')&&r.request().method()==='POST');await p.locator('#demo-account-panel button').nth(index).click();const response=await promise;assert.equal(response.status(),200,'visible demo shortcut');const {user}=await response.json();await ready(p,'composer');return user;}
async function ensureReadBudget(p){
 for(let attempt=0;attempt<2;attempt++){
  const response=await p.request.get(base+'/api/semantic-intelligence/capabilities');const headers=response.headers();
  if(response.status()===200&&Number(headers['ratelimit-remaining'])>=45)return;
  const retry=Number(headers['retry-after']||headers['ratelimit-reset']);assert((response.status()===429||response.status()===200)&&Number.isFinite(retry)&&retry>0&&retry<=900,'bounded rate-limit feedback');
  await writeFile(out+'/browser-budget-wait.json',JSON.stringify({status:response.status(),retryAfterSeconds:retry,scope:'shared capabilities reads',action:'wait without resetting counters'}));
  console.log('Waiting for server read budget: '+(retry+2)+' seconds');await new Promise(resolve=>setTimeout(resolve,(retry+2)*1000));
 }
 throw Error('Shared request budget remained unavailable');
}
async function measure(p,module){
 const cdp=await p.context().newCDPSession(p);await cdp.send('Performance.enable');
 const initiatedRequests=[],requestFailures=[];
 const onRequest=r=>{if(r.url().includes('/api/'))initiatedRequests.push({path:new URL(r.url()).pathname+new URL(r.url()).search,method:r.method()});};
 const onFailure=r=>{if(r.url().includes('/api/'))requestFailures.push({path:new URL(r.url()).pathname+new URL(r.url()).search,error:r.failure()?.errorText});};
 p.on('request',onRequest);p.on('requestfailed',onFailure);
 const requests=[];let last=Date.now();const start=Date.now();let clockReadyMs=null;
 const onResponse=async r=>{if(!r.url().includes('/api/'))return;try{const body=await r.body();const path=new URL(r.url()).pathname+new URL(r.url()).search;requests.push({path,status:r.status(),bytes:body.length,finishedMs:Date.now()-start});if(path==='/api/clock-status')clockReadyMs=Date.now()-start;last=Date.now();}catch{}};
 p.on('response',onResponse);await p.goto(base+'/?module='+module);await ready(p,module);await p.locator(module==='composer'?'.embedded-attendance .attendance-terminal':'[data-tutorial-target=geo-clock]').waitFor().catch(()=>{});
 await p.waitForTimeout(1100);while(Date.now()-last<800&&Date.now()-start<20000)await p.waitForTimeout(200);
 const settledMs=Date.now()-start;const data=await p.evaluate(()=>({heap:performance.memory?.usedJSHeapSize,resources:performance.getEntriesByType('resource').filter(r=>r.name.includes('/api/')).map(r=>({path:new URL(r.name).pathname,transfer:r.transferSize,encoded:r.encodedBodySize})),overflow:document.documentElement.scrollWidth>innerWidth}));
 const metrics=(await cdp.send('Performance.getMetrics')).metrics.filter(m=>['TaskDuration','ScriptDuration','LayoutDuration','RecalcStyleDuration','JSHeapUsedSize'].includes(m.name));await cdp.detach();
 p.off('response',onResponse);p.off('request',onRequest);p.off('requestfailed',onFailure);measurements.push({module,clockReadyMs,settledMs,requests,initiatedRequests,requestFailures,responseBytes:requests.reduce((n,r)=>n+r.bytes,0),rendererMetrics:metrics,...data});
}
try{
 for(let i=0;i<4;i++){
  const c=await browser.newContext({viewport:{width:1440,height:1000},serviceWorkers:'block'});contexts.push(c);await init(c);page=await c.newPage();page.on('pageerror',e=>errors.push(e.message));const requests=[];page.on('request',r=>{if(r.url().includes('/api/'))requests.push(new URL(r.url()).pathname+new URL(r.url()).search);});
  const user=await login(page,i);if(i===0)await ensureReadBudget(page);await page.locator('.embedded-attendance .attendance-terminal').waitFor();await page.waitForLoadState('networkidle');await page.waitForTimeout(500);
  const preset=await page.evaluate(()=>JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k=>k.startsWith('stanza.composer.v3:')))));
  assert.equal(preset.activeId,['demo-landing-full','demo-landing-hr','demo-landing-manager','demo-landing-employee'][i]);
  assert.equal(requests.filter(p=>p==='/api/clock-status').length,1,'one shared initial clock read');assert(!requests.some(p=>/assistant|semantic\/route|router\/resolve/.test(p)),'no automatic inference');
  await terminalFits(page);await shot(page,'preset-'+i+'-desktop');assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  const pre=JSON.stringify(preset);await page.reload();await ready(page,'composer');assert.equal(await page.evaluate(()=>localStorage.getItem(Object.keys(localStorage).find(k=>k.startsWith('stanza.composer.v3:')))),pre,'refresh preserves saved preset');
  await page.locator('.composer-discovery').focus();await page.keyboard.press('Enter');await page.locator('.stanza-command-palette').waitFor();await page.keyboard.press('Escape');
  await page.goto(base+'/?module=roster');await ready(page,'roster');await page.reload();await ready(page,'roster');assert.equal(await page.evaluate(()=>localStorage.getItem(Object.keys(localStorage).find(k=>k.startsWith('stanza.composer.v3:')))),pre,'explicit route does not overwrite workspace');
  await page.goto(base+'/?module=composer');await ready(page,'composer');
  for(const width of [768,390,320]){await page.setViewportSize({width,height:1000});await shot(page,'preset-'+i+'-'+width);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'page overflow '+i+'/'+width);}
  await page.setViewportSize({width:1440,height:1000});
  if(i===3){const overview=await page.request.get(base+'/api/hr/organisation/overview');assert.equal(overview.status(),user.permissions.includes('organisation.view')?200:403,'authorization follows actual grants, not a role name');}
  results.push({persona:i,role:user.role,permissions:user.permissions,preset:preset.activeId,widgets:preset.workspaces[0].widgets.map(w=>w.widgetId),initialRequests:requests.slice(0,40)});
 }
 page=contexts[0].pages()[0];
 for(let i=0;i<3;i++){await measure(page,'geofence');await measure(page,'composer');}
 for(const measurement of measurements){assert.equal(measurement.requests.filter(r=>r.path==='/api/clock-status').length,1);assert.equal(measurement.initiatedRequests.length,new Set(measurement.initiatedRequests.map(r=>r.path)).size,'no duplicate initiated endpoint reads');assert.equal(measurement.requestFailures.length,0);assert(measurement.requests.every(r=>r.status===200),'HTTP failures invalidate clean performance qualification');}
 // The bottom cards must fetch on approach, without replaying completed top-card endpoints.
 const reads=[];page.on('request',r=>{if(r.url().includes('/api/'))reads.push(new URL(r.url()).pathname+new URL(r.url()).search);});
 await page.locator('[data-widget-kind=roster]').scrollIntoViewIfNeeded();await page.waitForTimeout(1200);assert(reads.some(p=>p.startsWith('/api/roster/shifts'))||measurements.at(-1).requests.some(r=>r.path.startsWith('/api/roster/shifts')));assert(!reads.includes('/api/hr/organisation/overview'));
 // Reuse session cookies in memory only in a fresh Arabic/light/reduced-motion context.
 const ar=await browser.newContext({viewport:{width:390,height:1000},reducedMotion:'reduce',serviceWorkers:'block'});await ar.addCookies(await contexts[0].cookies());await init(ar,true);const q=await ar.newPage();await q.goto(base);await ready(q,'composer');await q.locator('.embedded-attendance .attendance-terminal').waitFor();await terminalFits(q);await shot(q,'full-arabic-light-mobile');assert.equal(await q.locator('.composer').getAttribute('dir'),'rtl');assert.equal(await q.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await ar.close();
 // Existing layouts, including intentionally empty and legacy layouts, must win.
 const cookies=await contexts[0].cookies();
 for(const mode of ['empty','custom','legacy','explicit','continuity']){
  const cx=await browser.newContext({viewport:{width:1440,height:850},serviceWorkers:'block'});await cx.addCookies(cookies);await init(cx);
  await cx.addInitScript(({user,mode})=>{
   const current=`stanza.composer.v3:${encodeURIComponent(user.tenantId)}:${encodeURIComponent(user.id)}`;
   const legacy=`stanza.composer.v1:${encodeURIComponent(user.tenantId)}:${encodeURIComponent(user.id)}`;
   const saved={version:3,activeId:'owner-layout',surface:'solid',workspaces:[{id:'owner-layout',name:'Owner saved workspace',widgets:mode==='empty'?[]:[{instanceId:'my-note',widgetId:'note',x:0,y:0,width:6,height:4,config:{note:'Preserve this private layout fixture'},surfaceOverride:'auto'}]}]};
   if(['empty','custom','legacy'].includes(mode)&&!localStorage.getItem(current))localStorage.setItem(mode==='legacy'?legacy:current,JSON.stringify(saved));
   if(mode==='continuity')localStorage.setItem(`stanza.last-module.v1:${user.tenantId}:${user.id}`,'roster');
  },{user:(await cx.request.get(base+'/api/auth/session').then(r=>r.json())).user,mode});
  const test=await cx.newPage();await test.goto(base+(mode==='explicit'?'/?module=roster':''));await ready(test,mode==='explicit'||mode==='continuity'?'roster':'geofence');
  if(['empty','custom','legacy'].includes(mode)){
   await test.goto(base+'/?module=composer');await ready(test,'composer');await test.getByRole('heading',{name:'Owner saved workspace',exact:true}).waitFor();
   if(mode==='empty')await test.getByText('Build your workspace',{exact:true}).waitFor();else {await test.locator('textarea.desk-note').waitFor();assert.equal(await test.locator('textarea.desk-note').inputValue(),'Preserve this private layout fixture');}
  }
  results.push({lifecycle:mode,passed:true});await cx.close();
 }
 assert.equal(errors.length,0,errors.join('\n'));
 await writeFile(out+'/candidate-results.json',JSON.stringify({results,measurements,errors,sessionCredentialsRecorded:false},null,2));console.log('PASS actual four shortcuts, presets, persistence, explicit URLs, responsive viewports, discovery, shared clock and deferred reads');
}catch(error){if(page)await page.screenshot({path:out+'/candidate-failure.png'});await writeFile(out+'/candidate-failure.json',JSON.stringify({error:String(error),results,measurements,errors},null,2));throw error;}finally{await browser.close();}
