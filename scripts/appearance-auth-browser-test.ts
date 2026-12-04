import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir,mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.BROWSER_PLAYWRIGHT_MODULE||'C:/Users/10/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const base=process.env.APPEARANCE_TEST_BASE_URL||'http://localhost:3000';
assert(['localhost','127.0.0.1'].includes(new URL(base).hostname));
const output=process.env.APPEARANCE_TEST_OUTPUT;
if(output)await mkdir(output,{recursive:true});
const owner=(tenant:string,id:string)=>'stanza.preferences.v1.appearance.'+encodeURIComponent(tenant)+':'+encodeURIComponent(id);
const accounts=[
 {id:'11111111-1111-4111-8111-111111111111',tenantId:'22222222-2222-4222-8222-222222222222',email:'a@example.invalid',name:'Synthetic A',role:'employee',preset:'slate',mode:'light',settings:{backgroundStyle:'dynamic',backgroundIntensity:'quiet',themeTransition:'none',fontProfile:'technical',fontScale:1.1,interfaceScale:1.05,lightIntensity:30,lanyardEnabled:false}},
 {id:'33333333-3333-4333-8333-333333333333',tenantId:'22222222-2222-4222-8222-222222222222',email:'b@example.invalid',name:'Synthetic B',role:'employee',preset:'ember',mode:'dark',settings:{backgroundStyle:'grid',backgroundIntensity:'expressive',themeTransition:'circle',fontProfile:'comfortable',fontScale:0.95,interfaceScale:0.95,lightIntensity:70,lanyardEnabled:false}},
 {id:'11111111-1111-4111-8111-111111111111',tenantId:'44444444-4444-4444-8444-444444444444',email:'c@example.invalid',name:'Synthetic C',role:'employee',preset:'amethyst',mode:'light',settings:{backgroundStyle:'dots',backgroundIntensity:'normal',themeTransition:'sweep',fontProfile:'system',fontScale:1.2,interfaceScale:1,lightIntensity:20,lanyardEnabled:false}},
];
const profile=await mkdtemp(path.join(tmpdir(),'stanza-appearance-continuity-'));
const launch=()=>chromium.launchPersistentContext(profile,{channel:'msedge',headless:true,viewport:{width:1440,height:1000},serviceWorkers:'block',args:['--disable-gpu','--renderer-process-limit=2']});
let context:any,p:any,authenticated:typeof accounts[number]|null=null,sessionDelay=450;
const phases:any[]=[];
// Read every Stanza CSS variable, all appearance root attributes and the complete saved
// palette/settings. The sampler executes as raw JS to avoid transpiler helper leakage.
const sampler=`(()=>{window.__appearanceFrames=[];window.__appearanceSnapshot=()=>{const root=document.documentElement,css=getComputedStyle(root);return {attributes:Object.fromEntries(['theme','backgroundPreset','backgroundStyle','backgroundIntensity','themeTransition','fontProfile','lightIntensity'].map(k=>[k,root.dataset[k]])),variables:Object.fromEntries(Array.from(css).filter(k=>k.startsWith('--stanza-')).sort().map(k=>[k,css.getPropertyValue(k).trim()]))}};function sample(){const root=document.documentElement;if(root.dataset.backgroundPreset&&root.dataset.theme&&document.getElementById('root')?.hasChildNodes()){const login=document.querySelector('input[type=email]'),dashboard=document.querySelector('[data-tutorial-target=stanza-launcher]');window.__appearanceFrames.push({at:performance.now(),view:login?.getClientRects().length?'login':dashboard?.getClientRects().length?'workspace':'loading',appearance:window.__appearanceSnapshot()})}requestAnimationFrame(sample)}requestAnimationFrame(sample)})();`;
async function install(){
 await context.route('**/api/**',async(route:any)=>{
  const pathname=new URL(route.request().url()).pathname;let body:unknown,status=200;
  if(pathname==='/api/auth/session'){if(sessionDelay)await new Promise(r=>setTimeout(r,sessionDelay));body={authenticated:!!authenticated,user:authenticated}}
  else if(pathname==='/api/auth/login'){authenticated=accounts.find(a=>a.email===route.request().postDataJSON().email)||null;assert(authenticated);body={success:true,user:authenticated}}
  else if(pathname==='/api/auth/logout'){authenticated=null;body={success:true}}
  else {status=403;body={success:false,error:'Business records unavailable in appearance fixture'}}
  await route.fulfill({status,contentType:'application/json',body:JSON.stringify(body)});
 });
 await context.addInitScript(({accounts}:any)=>{
  if(localStorage.getItem('appearance-auth-fixture'))return;
  localStorage.setItem('appearance-auth-fixture','true');localStorage.setItem('horizon-theme','dark');localStorage.setItem('horizon-language','en');localStorage.setItem('stanza-demo-notice-seen','true');
  localStorage.setItem('stanza.preferences.v1',JSON.stringify({backgroundPreset:'custom',customTheme:{accent:'#BBEE22',surfaceTint:'#334455',backgroundTint:'#162738'},tutorialsAutoStart:false,lanyardEnabled:false}));
  for(const a of accounts){const key='stanza.preferences.v1.appearance.'+a.tenantId+':'+a.id;
   localStorage.setItem(key,JSON.stringify({version:1,revision:3,selected:a.preset,presets:a.email==='a@example.invalid'?[{id:'blue',name:'Private blue',revision:1,config:{accent:'#3388FF',surfaceTint:'#112244',backgroundTint:'#112244',cursorAppearance:'ring',pointerColor:'#55AABB',lanyardStyle:{appearanceMode:'custom',cardColor:'#112244',strapColor:'#445566',accentColor:'#66AACC'}}}]:[]}));
   localStorage.setItem(key+'.mode',a.mode);localStorage.setItem(key+'.settings',JSON.stringify(a.settings));
  }
 },{accounts});
 await context.addInitScript(sampler);p=await context.newPage();
}
const read=()=>p.evaluate(()=>({appearance:(window as any).__appearanceSnapshot(),preferences:JSON.parse(localStorage.getItem('stanza.preferences.v1')!)}));
const resetFrames=()=>p.evaluate(()=>{(window as any).__appearanceFrames=[]});
async function checkFrames(name:string,allowed:any[]){
 await p.evaluate(()=>new Promise<void>(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
 const frames=await p.evaluate(()=>(window as any).__appearanceFrames);assert(frames.length>0,name+' sampled frames');
 const signatures=allowed.map(a=>JSON.stringify(a.appearance));
 const wrong=frames.filter((f:any)=>{const signature=JSON.stringify(f.appearance);return !signatures.includes(signature)||(f.view==='workspace'&&signature!==signatures[signatures.length-1])});
 phases.push({name,count:frames.length,wrong:wrong.length,frames});
 assert.equal(wrong.length,0,name+' must never paint a default, mixed or unrelated appearance: '+JSON.stringify(wrong[0]));
}
async function screenshot(name:string){
 if(!output)return;
 await p.waitForFunction(()=>{let n:Element|null=document.querySelector('input[type=email]')||document.querySelector('[data-tutorial-target=stanza-launcher]');while(n){if(Number(getComputedStyle(n).opacity)<0.99)return false;n=n.parentElement}return true});
 await p.evaluate(async()=>{await Promise.all(document.getAnimations().filter(a=>Number.isFinite(Number(a.effect?.getComputedTiming().endTime))).map(a=>a.finished.catch(()=>{})))});
 await p.screenshot({path:path.join(output,name+'.png'),fullPage:true});
}
async function login(a:typeof accounts[number]){
 await p.locator('input[type=email]').first().fill(a.email);await p.locator('input[type=password]').first().fill('Synthetic-only-password!');await p.locator('button[type=submit]').first().click();
 await p.locator('[data-tutorial-target=stanza-launcher]').waitFor();
}
async function logout(){
 const close=p.locator('.stanza-settings-drawer .stanza-close-action').first();if(await close.isVisible())await close.click();
 await p.locator('[data-tutorial-target=stanza-launcher]').click();await p.getByRole('button',{name:/^(Logout|تسجيل الخروج)$/}).click();await p.locator('input[type=email]').first().waitFor();
}
const settingsKeys=['backgroundStyle','backgroundIntensity','themeTransition','fontProfile','fontScale','interfaceScale','lightIntensity','lanyardEnabled','backgroundPreset','customTheme','customAccent'];
function same(a:any,b:any,message:string){assert.deepEqual(a.appearance,b.appearance,message+' CSS');for(const key of settingsKeys)assert.deepEqual(a.preferences[key],b.preferences[key],message+' '+key)}
async function roundTrip(expected:any,label:string){
 await resetFrames();await logout();same(await read(),expected,label+' logout');await checkFrames(label+' logout',[expected]);await screenshot(label+'-logout');
 await p.reload();await p.locator('input[type=email]').first().waitFor();same(await read(),expected,label+' refresh');await checkFrames(label+' refresh',[expected]);
 await context.close();context=await launch();await install();await p.goto(base);await p.locator('input[type=email]').first().waitFor();same(await read(),expected,label+' reopened browser');await checkFrames(label+' reopened browser',[expected]);
}
try{
 context=await launch();await install();await p.goto(base);await p.locator('input[type=email]').first().waitFor();const initial=await read();await screenshot('initial-login');
 await resetFrames();await login(accounts[0]);const initialAccount=await read();await checkFrames('first account applies saved appearance',[initial,initialAccount]);
 // Select a saved custom theme and change settings through the actual authenticated UI.
 await p.keyboard.press('Control+k');await p.locator('[role=dialog] input[aria-controls]').fill('Open Appearance');await p.keyboard.press('Enter');await p.locator('[data-theme-presets]').waitFor();
 await p.locator('[data-theme-presets]').getByRole('button',{name:'Private blue',exact:true}).click();await p.waitForFunction(()=>document.documentElement.dataset.backgroundPreset==='custom');
 await p.getByLabel('Font family',{exact:true}).selectOption('comfortable');await p.getByLabel('Font Size',{exact:true}).selectOption('1.2');
 await p.getByRole('button',{name:'Contour waves',exact:true}).click();await p.getByRole('button',{name:'Expressive',exact:true}).click();await p.getByRole('button',{name:'Sweep',exact:true}).click();
 await p.locator('#stanza-light-intensity').focus();await p.keyboard.press('End');await p.keyboard.press('ArrowLeft');
 // A mode-only change must update the entire browser snapshot before refresh too.
 await p.getByRole('button',{name:'Switch to Dark Mode',exact:true}).click();await p.waitForFunction(()=>document.documentElement.dataset.theme==='dark');
 const dark=await read();await p.reload();await p.locator('[data-tutorial-target=stanza-launcher]').waitFor();same(await read(),dark,'mode-only authenticated refresh');await checkFrames('mode-only authenticated refresh',[dark]);
 await p.keyboard.press('Control+k');await p.locator('[role=dialog] input[aria-controls]').fill('Open Appearance');await p.keyboard.press('Enter');await p.locator('[data-theme-presets]').waitFor();
 await p.getByRole('button',{name:'Switch to Light Mode',exact:true}).click();await p.waitForFunction(()=>document.documentElement.dataset.theme==='light');
 const selected=await read();assert.equal(selected.preferences.fontProfile,'comfortable');assert.equal(selected.preferences.fontScale,1.2);assert.equal(selected.preferences.backgroundStyle,'contours');
 await screenshot('custom-selected-authenticated');await roundTrip(selected,'custom-a');
 // Inspect the actual parser-blocking bootstrap with React deliberately blocked.
 const probe=await context.newPage();await probe.route(/\/src\/main\.tsx(?:\?|$)/,async(route:any)=>route.abort());await probe.goto(base);
 const boot=await probe.evaluate(()=>({attributes:{...document.documentElement.dataset},variables:Object.fromEntries(Array.from(document.documentElement.style).map(k=>[k,document.documentElement.style.getPropertyValue(k)])),background:getComputedStyle(document.body).backgroundColor,hasApp:document.getElementById('root')?.hasChildNodes()}));
 assert.equal(boot.hasApp,false,'bootstrap probe must run without React');
 for(const [key,value] of Object.entries(selected.appearance.attributes))assert.equal(boot.attributes[key],value,'pre-React '+key);
 for(const [key,value] of Object.entries(selected.appearance.variables))if(key.startsWith('--stanza-custom-')||key.startsWith('--stanza-startup-')||['--stanza-font-scale','--stanza-ui-scale'].includes(key))assert.equal(boot.variables[key],value,'pre-React '+key);
 if(output)await writeFile(path.join(output,'bootstrap-evidence.json'),JSON.stringify(boot,null,2));await probe.close();
 await resetFrames();await login(accounts[0]);same(await read(),selected,'same account re-login');await checkFrames('same account no visual changes',[selected]);await screenshot('same-account-relogin');
 const savedA=await p.evaluate(k=>({library:localStorage.getItem(k),settings:localStorage.getItem(k+'.settings'),mode:localStorage.getItem(k+'.mode')}),owner(accounts[0].tenantId,accounts[0].id));
 await logout();let previous=selected;
 for(const a of accounts.slice(1)){
  await resetFrames();await login(a);const current=await read();assert.equal(current.appearance.attributes.backgroundPreset,a.preset);assert.equal(current.appearance.attributes.theme,a.mode);
  for(const [key,value] of Object.entries(a.settings))assert.deepEqual(current.preferences[key],value,a.email+' scoped '+key);
  await checkFrames(a.email+' complete account transition',[previous,current]);await screenshot('account-'+a.email[0]);await roundTrip(current,'account-'+a.email[0]);previous=current;
 }
 await resetFrames();await login(accounts[0]);same(await read(),selected,'A remains isolated after other accounts');await checkFrames('return A',[previous,selected]);
 assert.deepEqual(await p.evaluate(k=>({library:localStorage.getItem(k),settings:localStorage.getItem(k+'.settings'),mode:localStorage.getItem(k+'.mode')}),owner(accounts[0].tenantId,accounts[0].id)),savedA);
 // Browser-only mode events cannot overwrite a signed-in account's mode.
 await p.evaluate(()=>dispatchEvent(new StorageEvent('storage',{key:'horizon-theme',newValue:'dark'})));same(await read(),selected,'unrelated mode event');
 await logout();await p.setViewportSize({width:390,height:844});await p.evaluate(()=>localStorage.setItem('horizon-language','ar'));await p.reload();await p.locator('input[type=email]').first().waitFor();assert.equal(await p.evaluate(()=>document.documentElement.dir),'rtl');same(await read(),selected,'mobile RTL retains appearance');assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await screenshot('mobile-arabic-continuity');
 await p.evaluate(()=>localStorage.setItem('horizon-language','en'));await p.reload();await p.locator('input[type=email]').first().waitFor();await login(accounts[0]);authenticated=null;await p.reload();await p.locator('input[type=email]').first().waitFor();same(await read(),selected,'expired session retains last appearance');await checkFrames('expired session',[selected]);
 // Keep readable account data and current appearance when storage is unavailable.
 const keyB=owner(accounts[1].tenantId,accounts[1].id);const savedB=await p.evaluate(k=>localStorage.getItem(k),keyB);
 await p.evaluate(`window.__nativeGet=Storage.prototype.getItem;Storage.prototype.getItem=function(k){if(k===${JSON.stringify(keyB)})throw new DOMException('Fixture unavailable','SecurityError');return window.__nativeGet.call(this,k)}`);
 await login(accounts[1]);const blocked=await read();assert.equal(blocked.appearance.attributes.backgroundPreset,'custom');assert.equal(blocked.appearance.attributes.theme,'dark');await logout();same(await read(),blocked,'unavailable library keeps active appearance');await p.evaluate('Storage.prototype.getItem=window.__nativeGet');assert.equal(await p.evaluate(k=>localStorage.getItem(k),keyB),savedB);
 const modeKey=keyB+'.mode',savedMode=await p.evaluate(k=>localStorage.getItem(k),modeKey);
 await p.evaluate(`window.__nativeGet=Storage.prototype.getItem;Storage.prototype.getItem=function(k){if(k===${JSON.stringify(modeKey)})throw new DOMException('Fixture mode unavailable','SecurityError');return window.__nativeGet.call(this,k)}`);
 await login(accounts[1]);await logout();await p.evaluate('Storage.prototype.getItem=window.__nativeGet');assert.equal(await p.evaluate(k=>localStorage.getItem(k),modeKey),savedMode,'unreadable account mode is never overwritten with a fallback');
 await p.evaluate(()=>localStorage.removeItem('stanza.preferences.v1.appearance.legacy-owner'));
 await p.evaluate(`window.__nativeSet=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='stanza.preferences.v1.appearance.legacy-owner')throw new DOMException('Fixture quota','QuotaExceededError');return window.__nativeSet.call(this,k,v)}`);
 await login(accounts[0]);same(await read(),selected,'readable library survives metadata-write failure');await logout();same(await read(),selected,'write failure logout');await p.evaluate('Storage.prototype.setItem=window.__nativeSet');
 // Built-in copies contain foundation gradients/RGB values as well as hex colors.
 await login(accounts[0]);await p.keyboard.press('Control+k');await p.locator('[role=dialog] input[aria-controls]').fill('Open Appearance');await p.keyboard.press('Enter');await p.locator('[data-theme-presets]').waitFor();
 await p.locator('[data-theme-presets]').getByRole('radio').nth(2).click();await p.getByRole('button',{name:'Customize this preset',exact:true}).click();await p.waitForFunction(()=>document.documentElement.dataset.backgroundPreset==='custom');
 const copy=await read();assert(copy.preferences.customTheme.foundation);await roundTrip(copy,'builtin-copy');
 const copyProbe=await context.newPage();await copyProbe.route(/\/src\/main\.tsx(?:\?|$)/,async(route:any)=>route.abort());await copyProbe.goto(base);
 const copyBoot=await copyProbe.evaluate(()=>Object.fromEntries(Array.from(document.documentElement.style).map(k=>[k,document.documentElement.style.getPropertyValue(k)])));
 for(const [key,value] of Object.entries(copy.appearance.variables))if(key.startsWith('--stanza-custom-'))assert.equal(copyBoot[key],value,'copied foundation bootstrap '+key);await copyProbe.close();
 if(output){await writeFile(path.join(output,'frame-evidence.json'),JSON.stringify({phases},null,2));await writeFile(path.join(output,'regression-results.json'),JSON.stringify({passed:true,accounts:accounts.length,phases:phases.map(({name,count,wrong})=>({name,count,wrong})),properties:settingsKeys,selected,authentication:'Synthetic intercepted transport; real application UI/providers/CSS. No live business API or database writes.',reopening:'Actual Edge process closed and relaunched using the same disposable on-disk profile'},null,2))}
 console.log('PASS complete appearance continuity: authenticated custom selection/editing, logout, refresh, actual browser reopen, same-account login, account/tenant isolation, built-ins, Arabic mobile, expired sessions, storage failures and frame sampling');
}catch(error){if(output){await writeFile(path.join(output,'failure.json'),JSON.stringify({error:String(error),phases,frames:await p?.evaluate(()=>(window as any).__appearanceFrames).catch(()=>[])},null,2));await p?.screenshot({path:path.join(output,'failure.png'),fullPage:true}).catch(()=>{})}throw error}finally{
 await context?.close();assert(profile.startsWith(path.join(tmpdir(),'stanza-appearance-continuity-')));await rm(profile,{recursive:true,force:true});
}
