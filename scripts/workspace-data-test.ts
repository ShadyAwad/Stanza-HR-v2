import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { transformSync } from 'esbuild';
import { runInNewContext } from 'node:vm';
import { WIDGETS, canUseWidget, widgetPath } from '../src/components/workspace-composer/widget-catalog';

// Execute the real hook with deterministic effects/state and deferred transport.
let state: any;
let effectIndex=0;
const dependencies: unknown[][] = [], cleanups: Array<(()=>void)|undefined> = [];
let pendingEffects: Array<()=>void> = [];
const ref={current:null as any};
const requests: Array<{url:string;signal:AbortSignal;resolve:(value:any)=>void}> = [];
const react = {
 useState(initial:unknown){state??=initial;return [state,(next:any)=>{state=typeof next==='function'?next(state):next;}];},
 useRef(){return ref;},
 useEffect(effect:()=>void|(()=>void),deps:unknown[]){
  const index=effectIndex++,before=dependencies[index];
  if(!before||deps.some((v,i)=>v!==before[i])){
   dependencies[index]=deps;
   pendingEffects.push(()=>{cleanups[index]?.();cleanups[index]=effect()||undefined;});
  }
 }
};
const module = {exports:{} as any};
runInNewContext(transformSync(readFileSync('src/components/workspace-composer/useWidgetData.ts','utf8'), {loader:'ts',format:'cjs'}).code, {
  module, exports:module.exports, AbortController,
  require(name:string) {
    if(name==='react') return react;
    if(name==='../../lib/api') return {
      apiUrl:(path:string)=>path,
      apiFetch:(url:string,options:{signal:AbortSignal})=>new Promise(resolve=>requests.push({url,signal:options.signal,resolve})),
    };
    if(name==='../../lib/api-response') return {readApiJson:async(value:any)=>value};
    throw new Error(`Unexpected dependency ${name}`);
  },
});
function render(paths:string[],identity='tenant:user:allowed',refresh=0){
 effectIndex=0;
 const result=module.exports.useWidgetData(paths,identity,refresh);
 const pending=pendingEffects;pendingEffects=[];pending.forEach(effect=>effect());return result;
}
const flush=async()=>{for(let i=0;i<8;i++)await Promise.resolve();};
const expense=widgetPath('expenses');
render([expense,expense]);
assert.equal(requests.length,1,'duplicate instances share a request');
requests[0].resolve({items:[{id:'private-claim'}]});await flush();
assert.equal(render([expense])[expense].data.items[0].id,'private-claim');
for(let i=0;i<100;i++)render([expense]);
assert.equal(requests.length,1,'rerenders/idle do not fetch again');
const savedWidgets=[WIDGETS.find(w=>w.id==='expenses')!];
const revoked={id:'user',tenantId:'tenant',name:'Test',email:'test@example.invalid',role:'employee' as const,permissions:[]};
const permittedPaths=savedWidgets.filter(w=>canUseWidget(revoked,w)).map(w=>widgetPath(w.id));
assert.equal(permittedPaths.length,0,'saved widget does not grant permission');
assert.equal(Object.keys(render(permittedPaths,'tenant:user:revoked')).length,0,'old data disappears before effects run');
assert(requests[0].signal.aborted,'permission loss aborts old requests');
assert.equal(requests.length,1,'revoked widget makes no request');
render([expense],'other-tenant:user');
assert.equal(requests.length,2);
assert.equal(Object.keys(render([expense],'other-tenant:user')).length,0,'no cross-identity cached data');
render([expense],'other-tenant:user',1);
assert(requests[1].signal.aborted);
requests[1].resolve({items:[{id:'stale'}]});await flush();
assert.equal(Object.keys(render([expense],'other-tenant:user',1)).length,0,'late response cannot repopulate refreshed data');
requests[2].resolve({items:[]});await flush();
assert.equal(render([expense],'other-tenant:user',1)[expense].data.items.length,0);
cleanups.forEach(cleanup=>cleanup?.());assert(requests[2].signal.aborted,'unmount cancels transport');
console.log('PASS real widget hook: deduplication, idle stability, permission-loss clearing/no-fetch, identity isolation, refresh cancellation, stale response rejection and unmount');

// A newly visible endpoint must not replay completed or pending earlier reads.
render([expense],'incremental');requests.at(-1)!.resolve({total:0});await flush();
const count=requests.length;
render([expense,'/api/hr/organisation/overview'],'incremental');
assert.equal(requests.length,count+1);
assert.equal(render([expense,'/api/hr/organisation/overview'],'incremental')[expense].data.total,0);
cleanups.forEach(cleanup=>cleanup?.());
console.log('PASS viewport activation retains earlier endpoint results without duplicate requests');
