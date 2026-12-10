import assert from 'node:assert/strict';
import express from 'express';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {transformSync} from 'esbuild';
const tenant='00000000-0000-4000-8000-000000000001',shared='00000000-0000-4000-8000-000000000002',ordinary='00000000-0000-4000-8000-000000000003';
let isDemo=true,identity=shared,target=shared;
const code=readFileSync('src/server/auth/public-demo-boundary.ts','utf8'),module={exports:{} as any};
const client={query:async(sql:string,args:unknown[])=>{
 assert.equal(args[0],tenant,'tenant must come from verified actor');
 if(sql.includes('JOIN tenants'))return {rowCount:args[1]===shared?1:0,rows:[]};
 if(sql.includes('FROM tenants'))return {rowCount:isDemo?1:0,rows:[]};
 if(sql.includes('SELECT employee_id'))return {rowCount:1,rows:[{employee_id:target}]};
 throw Error('Unexpected fixture SQL');
}};
runInNewContext(transformSync(code,{loader:'ts',format:'cjs'}).code,{module,exports:module.exports,require:()=>({withTenant:async(t:string,fn:(c:unknown)=>unknown)=>{assert.equal(t,tenant);return fn(client)}}),decodeURIComponent,process:{env:{STANZA_ROUTER_EMBEDDING_PROVIDER:'local'}}});
const middleware=module.exports.enforcePublicDemoBoundary;
const app=express();app.use(express.json());app.use((req,_res,next)=>{req.authUser={tenantId:tenant,employeeId:identity} as any;next()});app.use(middleware);
// Match the production Express defaults, rather than a case-sensitive test router.
app.post('/api/auth/passkeys/register/options',(_req,res)=>res.json({allowed:true}));
app.post('/api/auth/passkeys/register/verify',(_req,res)=>res.json({allowed:true}));
app.delete('/api/auth/passkeys/:credentialId',(_req,res)=>res.json({allowed:true}));
app.get('/api/auth/passkeys',(_req,res)=>res.json({allowed:true}));
app.patch('/api/hr/organisation/employees/:employeeId/placement',(_req,res)=>res.json({allowed:true}));
app.post('/api/hr/organisation/employees/:employeeId/roles',(_req,res)=>res.json({allowed:true}));
app.post('/api/hr/organisation/role-assignments/:assignmentId/revoke',(_req,res)=>res.json({allowed:true}));
app.patch('/api/resignations/:requestId/process',(_req,res)=>res.json({allowed:true}));
const server=app.listen(0,'127.0.0.1');await new Promise<void>(r=>server.once('listening',r));const port=(server.address() as any).port;
let count=0;
async function call(url:string,method='POST',status=403){const r=await fetch(`http://127.0.0.1:${port}${url}`,{method,headers:{'Content-Type':'application/json'},body:['GET','HEAD'].includes(method)?undefined:'{}'});assert.equal(r.status,status,method+' '+url);if(status===403)assert.equal((await r.json()).code,'DEMO_IDENTITY_PROTECTED');count++}
try{
 for(const route of ['/api/auth/passkeys/register/options','/api/auth/passkeys/register/verify'])for(const form of [route,route.toUpperCase(),route+'/',route.replace('passkeys','Passkeys')])await call(form);
 for(const form of ['/api/auth/passkeys/'+ordinary,('/api/auth/passkeys/'+ordinary).toUpperCase()])await call(form,'DELETE');
 for(const [route,method] of [[`/api/hr/organisation/employees/${shared}/placement`,'PATCH'],[`/api/hr/organisation/employees/${shared}/roles`,'POST'],[`/api/hr/organisation/role-assignments/${ordinary}/revoke`,'POST'],[`/api/resignations/${ordinary}/process`,'PATCH']])for(const form of [route,route.toUpperCase(),route+'/'])await call(form,method);
 await call('/api/auth/passkeys','GET',200);await call('/api/auth/passkeys','HEAD',200);
 identity=ordinary;await call('/api/auth/Passkeys/Register/options','POST',200);
 target=ordinary;await call(`/api/hr/organisation/role-assignments/${ordinary}/revoke`,'POST',200);await call(`/api/resignations/${ordinary}/process`,'PATCH',200);
 isDemo=false;identity=shared;await call('/api/auth/Passkeys/Register/options','POST',200);
 // Proxy-normalized/encoded representations are tested directly at the guard:
 // Express may reject an encoded literal before dispatch; it must never weaken the policy.
 isDemo=true;for(const path of ['/api/auth/%70asskeys/register/options','/api/auth//passkeys/register/options/','/api/%ZZ']){
  let status=200,next=false;const req={path,method:'POST',authUser:{tenantId:tenant,employeeId:shared},body:{}};const res={status:(n:number)=>{status=n;return res},json:()=>res};await middleware(req,res,(e?:unknown)=>{if(e)throw e;next=true});assert.equal(status,path.includes('%ZZ')?400:403);assert.equal(next,false);count++;
 }
 console.log('PASS '+count+' demo-boundary cases: case/trailing slash/encoding, registration/deletion, employee and role targets, resignation processing, malformed paths, ordinary and non-demo controls; verified tenant identity retained');
}finally{await new Promise<void>(resolve=>server.close(()=>resolve()))}
