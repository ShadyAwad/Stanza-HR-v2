import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {transformSync} from 'esbuild';
import express from 'express';
import {rateLimit} from 'express-rate-limit';
import {loginRetrySeconds,retryClock} from '../src/auth/auth-retry';
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json'}});
function transport(){
 const requests:Array<{url:string,resolve:(r:Response)=>void,reject:(e:Error)=>void}>=[];const module={exports:{} as any};
 runInNewContext(transformSync(readFileSync('src/lib/api.ts','utf8'),{loader:'ts',format:'cjs',define:{'import.meta.env.VITE_API_BASE_URL':'""'}}).code,{module,exports:module.exports,URL,Request,Response,Headers,AbortController,DOMException,setTimeout,clearTimeout,fetch:(url:string)=>new Promise((resolve,reject)=>requests.push({url,resolve,reject})),window:{location:{href:'https://stanza.example/'}}});
 const api=module.exports;api.setApiRequestIdentity({id:'employee-a',tenantId:'tenant-a'});let invalidations=0;const unsubscribe=api.subscribeSessionInvalidation(()=>invalidations++);
 return {api,requests,get invalidations(){return invalidations;},unsubscribe};
}
const flush=async()=>{for(let i=0;i<12;i++)await Promise.resolve();};
for(const status of [403,429,500,503]){const t=transport();const p=t.api.apiFetch('/api/hr/organisation/overview');t.requests[0].resolve(json({},status));assert.equal((await p).status,status);assert.equal(t.requests.length,1);assert.equal(t.invalidations,0);}
{
 const t=transport();const p=t.api.apiFetch('/api/hr/organisation/overview');t.requests[0].reject(new TypeError('Network unavailable'));await assert.rejects(p);assert.equal(t.invalidations,0);
}
for(const confirmation of ['valid','expired','unavailable','network','malformed']){
 const t=transport();const p=t.api.apiFetch('/api/hr/organisation/overview');t.requests[0].resolve(json({},401));await flush();assert.equal(t.requests[1].url,'/api/auth/session');
 if(confirmation==='network')t.requests[1].reject(new TypeError('Temporary outage'));
 else if(confirmation==='unavailable')t.requests[1].resolve(json({},503));
 else if(confirmation==='malformed')t.requests[1].resolve(new Response('<html>proxy failure</html>'));
 else t.requests[1].resolve(json({success:true,authenticated:confirmation==='valid'}));
 assert.equal((await p).status,401);assert.equal(t.invalidations,confirmation==='expired'?1:0);
}
{
 const t=transport();const a=t.api.apiFetch('/api/a'),b=t.api.apiFetch('/api/b');t.requests[0].resolve(json({},401));t.requests[1].resolve(json({},401));await flush();assert.equal(t.requests.length,3,'parallel401responses share one confirmation');t.requests[2].resolve(json({success:true,authenticated:false}));await Promise.all([a,b]);assert.equal(t.invalidations,1);
}
for(const sameAccount of [false,true]){
 const t=transport();const p=t.api.apiFetch('/api/a');t.requests[0].resolve(json({},401));await flush();t.api.setApiRequestIdentity({id:sameAccount?'employee-a':'employee-b',tenantId:sameAccount?'tenant-a':'tenant-b'});t.requests[1].resolve(json({success:true,authenticated:false}));await p;assert.equal(t.invalidations,0,'stale confirmation cannot expire a new login, even same account');
}
{
 const t=transport();const p=t.api.apiFetch('https://other.example/api/a');t.requests[0].resolve(json({},401));await p;assert.equal(t.requests.length,1,'external401must not trigger session actions');
}
assert.equal(loginRetrySeconds(new Headers({'Retry-After':'900'}),{}),900);
assert.equal(loginRetrySeconds(new Headers(),{retryAfterSeconds:300}),300);
assert.equal(loginRetrySeconds(new Headers({'Retry-After':'900'}),{retryAfterSeconds:300}),900);
assert.equal(loginRetrySeconds(new Headers({'Retry-After':'Thu, 01 Jan 1970 00:00:10 GMT'}),{},0),10);
for(const value of [-1,NaN,Infinity,1000000,'300'])assert.equal(loginRetrySeconds(new Headers(),{retryAfterSeconds:value}),null);
for (const sameAccount of [true,false]) {
 const t=transport();const probe=t.api.confirmApiSession();t.requests[0].resolve(json({success:true,authenticated:true,user:{id:sameAccount?'employee-a':'employee-b',tenantId:'tenant-a'}}));await probe;assert.equal(t.invalidations,sameAccount?0:1,'a different verified cookie identity cannot retain the previous account workspace');
}
assert.equal(retryClock(65),'01:05');
const source=readFileSync('server.ts','utf8');assert(source.includes('createAuthRateLimiter(15 * 60 * 1000, 10)'));
const state=source.slice(source.indexOf('let lastLoginPrune=0;'),source.indexOf('function getAllowedCorsOrigins'));
let now=1000000;const module={exports:{} as any};runInNewContext(transformSync(state+'\nmodule.exports={checkLoginRateLimit,recordFailedLogin,clearFailedLogins}',{loader:'ts',format:'cjs'}).code,{module,exports:module.exports,loginAttemptStore:new Map(),MAX_LOGIN_ATTEMPTS:5,LOGIN_WINDOW_MS:600000,LOGIN_LOCK_MS:300000,Date:{now:()=>now}});
for(let i=0;i<5;i++)module.exports.recordFailedLogin('account:synthetic@example.invalid');assert.equal(module.exports.checkLoginRateLimit('account:synthetic@example.invalid').retryAfterSeconds,300);now+=299000;assert.equal(module.exports.checkLoginRateLimit('account:synthetic@example.invalid').retryAfterSeconds,1);now+=1000;assert.equal(module.exports.checkLoginRateLimit('account:synthetic@example.invalid').locked,false);module.exports.recordFailedLogin('ip:127.0.0.1');module.exports.clearFailedLogins('ip:127.0.0.1');assert.equal(module.exports.checkLoginRateLimit('ip:127.0.0.1').locked,false);
// Real middleware, isolated loopback fixture, production quota/window. No live lockouts.
const app=express();const limiter=rateLimit({windowMs:900000,limit:10,standardHeaders:true,legacyHeaders:false});app.post('/login',limiter,(_q,r)=>r.json({success:true}));const server=app.listen(0,'127.0.0.1');await new Promise<void>(r=>server.once('listening',r));
try{const a=server.address();assert(a&&typeof a!=='string');for(let i=0;i<10;i++)assert.equal((await fetch(`http://127.0.0.1:${a.port}/login`,{method:'POST'})).status,200);const blocked=await fetch(`http://127.0.0.1:${a.port}/login`,{method:'POST'});assert.equal(blocked.status,429);assert(Number(blocked.headers.get('retry-after'))>890);}finally{await new Promise<void>(r=>server.close(()=>r()));}
console.log('PASS production limiter scope/success counting and five-failure cooldown; retry parsing; confirmed expiry; concurrent/stale/foreign/403/network safeguards');
