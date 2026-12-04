import assert from 'node:assert/strict';
import {join} from 'node:path';import {tmpdir} from 'node:os';
import {BusinessFixtures} from './business-scenario-fixtures';
import {appearanceStorageKey} from '../src/lib/custom-theme-presets';
const f=new BusinessFixtures();
try{
 await f.setup('theme-presets');
 const actor=f.admin,key=appearanceStorageKey(actor.tenantId,actor.id);
 const legacy={backgroundPreset:'custom',customAccent:'#237ADA',customTheme:{accent:'#237ADA',primaryAction:'#255522',cursorAppearance:'ring',lanyardStyle:{appearanceMode:'custom',cardColor:'#112233',accentColor:'#88CCAA',strapColor:'#334455'}}};
 await actor.context.addInitScript(legacy=>{if(!localStorage.getItem('theme-test-seeded')){localStorage.setItem('stanza.preferences.v1',JSON.stringify({...legacy,tutorialsAutoStart:false,lanyardEnabled:false}));localStorage.setItem('theme-test-seeded','true')};localStorage.setItem('horizon-language',localStorage.getItem('theme-test-language')||'en')},legacy);
 const p=await f.page(actor);
 const open=async(p:any)=>{await p.locator('[data-tutorial-target=stanza-launcher]').waitFor();await p.waitForTimeout(400);await p.keyboard.press('Control+k');await p.locator('[role=dialog] input[aria-controls]').fill('Open Appearance');await p.keyboard.press('Enter');await p.locator('[data-theme-presets]').waitFor()};
 await open(p);const manager=p.locator('[data-theme-presets]'),editor=p.locator('.stanza-custom-editor');
 const library=async()=>JSON.parse(await p.evaluate(key=>localStorage.getItem(key),key));
 let lib=await library();assert.equal(lib.presets.length,1);assert.equal(lib.selected,'custom:legacy-custom');assert.equal(lib.presets[0].config.accent,'#237ADA');assert.equal(lib.presets[0].config.lanyardStyle.strapColor,'#334455');
 await p.reload();await open(p);assert.equal((await library()).presets.length,1);console.log('PASS legacy custom migration, active selection, lanyard values, repeated migration');
 const sourceTokens=async()=>p.evaluate(()=>{const s=getComputedStyle(document.documentElement);return Object.fromEntries(['accent','surface','surface-elevated','page-bg','text-primary','text-secondary','text-muted','input-bg','navigation-surface','hover-surface','selected-surface','dark-atmosphere','light-atmosphere','topography-color'].map(k=>[k,s.getPropertyValue('--stanza-'+k).trim()]))});
 const mode=async(mode:string)=>{await p.evaluate(({mode,key})=>dispatchEvent(new StorageEvent('storage',{key:key+'.mode',newValue:mode})),{mode,key});await p.waitForFunction(mode=>document.documentElement.dataset.theme===mode,mode)};
 const ids=['emerald','slate','midnight','graphite','warm_sand','amethyst','ember'];
 const names=['Emerald','Slate','Midnight','Graphite','Warm Sand','Amethyst','Ember'];
 for(let i=0;i<ids.length;i++){
  await manager.getByRole('radio').nth(i).click();
  await p.waitForFunction(id=>document.documentElement.dataset.backgroundPreset===id,ids[i]);
  const before:Record<string,any>={};
  for(const m of ['dark','light']){await mode(m);before[m]=await sourceTokens()}
  await manager.getByRole('button',{name:'Customize this preset',exact:true}).click();await editor.waitFor();
  await p.waitForFunction(()=>document.documentElement.dataset.backgroundPreset==='custom');
  for(const m of ['dark','light']){await mode(m);assert.deepEqual(await sourceTokens(),before[m],ids[i]+' '+m+' source copy must match')}
  console.log('PASS exact source palette in both modes',ids[i]);
 }
 // Rename and save one copy without changing any other preset.
 const firstId=(await library()).selected.slice(7),beforeOther=JSON.stringify((await library()).presets.filter((x:any)=>x.id!==firstId));
 await editor.getByLabel('Preset name',{exact:true}).fill('Daily Emerald');
 const hex=editor.locator('.stanza-studio-fields').first().locator('input[type=text]').first();
 await hex.fill('#7755AA');await hex.press('Tab');await p.waitForTimeout(300);
 assert.notEqual((await library()).presets.find((x:any)=>x.id===firstId).config.accent,'#7755AA');
 await editor.getByRole('button',{name:'Save preset',exact:true}).click();
 assert.equal((await library()).presets.find((x:any)=>x.id===firstId).config.accent,'#7755AA');
 assert.equal(JSON.stringify((await library()).presets.filter((x:any)=>x.id!==firstId)),beforeOther);
 const firstConfig=JSON.stringify((await library()).presets.find((x:any)=>x.id===firstId).config);
 // Draft edits paint the existing local preview and never auto-save.
 const oldPreview=await editor.locator('.stanza-custom-preview').evaluate(el=>getComputedStyle(el).getPropertyValue('--stanza-accent'));
 await hex.fill('#AA4411');await hex.press('Tab');await p.waitForTimeout(300);
 assert.notEqual(await editor.locator('.stanza-custom-preview').evaluate(el=>getComputedStyle(el).getPropertyValue('--stanza-accent')),oldPreview);
 assert.equal(JSON.stringify((await library()).presets.find((x:any)=>x.id===firstId).config),firstConfig);
 await manager.getByRole('radio').first().click();const confirm=p.getByRole('dialog',{name:'Discard unsaved changes?',exact:true});await confirm.waitFor();await confirm.getByRole('button',{name:'Cancel',exact:true}).click();
 assert.equal((await library()).selected,'custom:'+firstId);
 await editor.getByRole('button',{name:'Discard changes',exact:true}).click();assert.equal(await hex.inputValue(),'#7755AA');
 // Closing the editor discards drafts, without an implicit save on teardown.
 await hex.fill('#445566');await hex.press('Tab');await p.waitForTimeout(300);
 await p.locator('.stanza-settings-drawer .stanza-close-action').first().click();await open(p);
 assert.equal(await hex.inputValue(),'#7755AA');assert.equal(JSON.stringify((await library()).presets.find((x:any)=>x.id===firstId).config),firstConfig);
 // All existing color, card/strap, and pointer controls save into this preset only.
 const colors=editor.locator('.stanza-studio-fields').first().locator('input[type=text]');
 for(let i=1;i<7;i++){await colors.nth(i).fill('#335577');await colors.nth(i).press('Tab')}
 const card=editor.locator('details').nth(1);await card.locator('summary').click();
 for(let i=0;i<3;i++){await card.locator('input[type=text]').nth(i).fill(['#112244','#66AACC','#445566'][i]);await card.locator('input[type=text]').nth(i).press('Tab')}
 const pointer=editor.locator('details').nth(2);await pointer.locator('summary').click();
 await pointer.locator('select').first().selectOption('ring');await pointer.locator('select').nth(1).selectOption('comet');
 const pointerColors=pointer.locator('input[type=text]');for(let i=0;i<2;i++){await pointerColors.nth(i).fill('#55AABB');await pointerColors.nth(i).press('Tab')}
 await editor.getByRole('button',{name:'Save preset',exact:true}).click();
 const full=(await library()).presets.find((x:any)=>x.id===firstId).config;
 assert.equal(full.lanyardStyle.strapColor,'#445566');assert.equal(full.pointerColor,'#55AABB');assert.equal(full.cursorColor,'#55AABB');assert.equal(full.primaryAction,'#335577');assert.equal(full.textColor,'#335577');
 await editor.getByRole('button',{name:'Auto: Primary action',exact:true}).click();await editor.getByRole('button',{name:'Save preset',exact:true}).click();assert.equal((await library()).presets.find((x:any)=>x.id===firstId).config.primaryAction,null);
 await pointer.locator('select').first().selectOption('system');await pointer.locator('select').nth(1).selectOption('none');await editor.getByRole('button',{name:'Save preset',exact:true}).click();
 console.log('PASS explicit draft teardown, all twelve color fields, card/strap, pointer controls and Auto reset');
 // Duplicate a saved custom preset, then rename it independently.
 await manager.getByRole('button',{name:'Duplicate Daily Emerald',exact:true}).click();await editor.getByLabel('Preset name',{exact:true}).fill('Night Operations');await editor.getByRole('button',{name:'Save preset',exact:true}).click();
 const secondId=(await library()).selected.slice(7);assert.notEqual(firstId,secondId);
 await manager.locator('[data-saved-theme="'+firstId+'"] .theme-custom-select').click();assert.equal(await hex.inputValue(),'#7755AA');
 await p.reload();await open(p);lib=await library();assert.equal(lib.selected,'custom:'+firstId);assert(lib.presets.some((x:any)=>x.name==='Night Operations'));
 // Cancel and confirm inactive deletion. Active deletion falls back safely.
 const remove=async(id:string)=>manager.locator('[data-saved-theme="'+id+'"] .theme-preset-icon').last().click();
 await remove(secondId);let deletion=p.getByRole('dialog',{name:'Delete custom preset?',exact:true});await deletion.getByRole('button',{name:'Cancel',exact:true}).click();assert((await library()).presets.some((x:any)=>x.id===secondId));
 await remove(secondId);await deletion.waitFor();assert(await deletion.getByRole('button',{name:'Cancel',exact:true}).evaluate(el=>el===document.activeElement));
 await p.keyboard.press('Escape');await deletion.waitFor({state:'hidden'});assert(await manager.isVisible());assert((await library()).presets.some((x:any)=>x.id===secondId));
 await remove(secondId);await deletion.getByRole('button',{name:'Delete preset',exact:true}).click();assert(!(await library()).presets.some((x:any)=>x.id===secondId));
 // Real same-origin tab conflict: no silent overwrite of a newer save.
 const p2=await f.page(actor);await open(p2);await editor.getByLabel('Preset name',{exact:true}).fill('Stale draft');
 const e2=p2.locator('.stanza-custom-editor');await e2.getByLabel('Preset name',{exact:true}).fill('Newer tab name');await e2.getByRole('button',{name:'Save preset',exact:true}).click();
 await p.waitForFunction(({key,id})=>JSON.parse(localStorage.getItem(key)!).presets.find((x:any)=>x.id===id).name==='Newer tab name',{key,id:firstId});
 await editor.getByRole('button',{name:'Save preset',exact:true}).click();await editor.getByRole('alert').waitFor();
 assert.equal((await library()).presets.find((x:any)=>x.id===firstId).name,'Newer tab name');await editor.getByRole('button',{name:'Discard changes',exact:true}).click();await p2.close();
 await remove(firstId);await deletion.getByRole('button',{name:'Delete preset',exact:true}).click();assert.equal((await library()).selected,'emerald');await p.reload();await open(p);assert.equal((await library()).selected,'emerald');
 console.log('PASS rename, explicit save, live preview, discard, custom duplication, switching/reload, deletion/cancellation/fallback, cross-tab stale-save rejection');
 // A separate preset starts from defaults, independently of built-in copies.
 await manager.getByRole('button',{name:'New custom preset',exact:true}).click();await editor.getByLabel('Preset name',{exact:true}).fill('Personal Indigo');await editor.getByRole('button',{name:'Save preset',exact:true}).click();
 // Responsive screenshots and bounds in both languages and modes.
 for(const lang of ['en','ar']){
  await p.evaluate(lang=>{localStorage.setItem('theme-test-language',lang);localStorage.setItem('horizon-language',lang);dispatchEvent(new StorageEvent('storage',{key:'horizon-language',newValue:lang}))},lang);
  // LanguageProvider does not necessarily listen to storage: use its existing settings control.
  await p.getByRole('button',{name:lang==='ar'?'AR-AE':'EN-US',exact:true}).click();
  assert.equal(await manager.getAttribute('dir'),lang==='ar'?'rtl':'ltr');
  for(const m of ['light','dark']){await mode(m);
   for(const width of [320,390,768,1440]){await p.setViewportSize({width,height:1000});await manager.evaluate(el=>el.scrollIntoView({block:'start'}));
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    assert(await manager.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    await p.screenshot({path:join(tmpdir(),'stanza-theme-presets-'+lang+'-'+m+'-'+width+'.png')});
    await manager.locator('.theme-presets-heading').evaluate(el=>el.scrollIntoView({block:'start'}));
    await p.screenshot({path:join(tmpdir(),'stanza-theme-library-'+lang+'-'+m+'-'+width+'.png')});
    await editor.locator('h3').evaluate(el=>el.scrollIntoView({block:'start'}));
    await p.screenshot({path:join(tmpdir(),'stanza-theme-studio-'+lang+'-'+m+'-'+width+'.png')});
   }
  }
 }
 await p.locator('.stanza-settings-drawer .stanza-close-action').first().click();
 await p.setViewportSize({width:390,height:1000});await p.keyboard.press('Control+k');
 await p.locator('[role=dialog] input[aria-controls]').fill('اعمل تقرير حضوري الأسبوع ده');await p.keyboard.press('Enter');
 await p.locator('[data-report-panel] select').first().waitFor();assert(await p.locator('[data-report-panel]').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
 await p.screenshot({path:join(tmpdir(),'stanza-theme-report-ar-mobile.png')});await p.keyboard.press('Escape');
 await p.goto(f.base+'/?module=profile');await p.getByRole('button',{name:'عرض بطاقة الهوية',exact:true}).click();await p.locator('.stanza-id-dialog img').first().waitFor();await p.screenshot({path:join(tmpdir(),'stanza-theme-identity-ar-mobile.png')});await p.keyboard.press('Escape');
 await open(p);
 const shared=await p.evaluate(()=>JSON.parse(localStorage.getItem('stanza.preferences.v1')!));assert.equal(shared.customTheme.accent,await p.evaluate(()=>document.documentElement.style.getPropertyValue('--stanza-custom-base')),'browser record follows the active appearance');
 // Same browser, different verified accounts/tenants.
 const savedA=await p.evaluate(key=>localStorage.getItem(key),key);
 for(const other of [f.employee,f.foreign]){
  const response=await actor.context.request.post(f.base+'/api/auth/login',{headers:{Origin:f.base},data:{email:other.email,password:f.password}});assert.equal(response.status(),200);
  await p.reload();await open(p);assert.equal(await manager.locator('[data-saved-theme]').count(),1);assert.equal(await manager.getByText('Personal Indigo',{exact:true}).count(),0);
  assert.equal(await p.evaluate(key=>localStorage.getItem(key),key),savedA);
  const otherKey=appearanceStorageKey(other.tenantId,other.id);assert.equal(JSON.parse(await p.evaluate(k=>localStorage.getItem(k),otherKey)).selected,'emerald');
 }
 const response=await actor.context.request.post(f.base+'/api/auth/login',{headers:{Origin:f.base},data:{email:actor.email,password:f.password}});assert.equal(response.status(),200);await p.reload();await open(p);assert.equal(await p.evaluate(key=>localStorage.getItem(key),key),savedA);assert(await manager.getByText('Personal Indigo',{exact:true}).count());
 console.log('PASS all viewport/theme/language bounds and same-browser account/tenant isolation without changing legacy values');
 await p.close();
}finally{await f.cleanup()}
