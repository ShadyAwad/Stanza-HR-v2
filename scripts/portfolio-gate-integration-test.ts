import assert from 'node:assert/strict';import {createHash} from 'node:crypto';
import {BusinessFixtures,type ScenarioActor} from './business-scenario-fixtures';
import {PUBLIC_DEMO_PASSWORD,DEMO_ADMIN_EMAIL} from '../src/lib/demo-personas';
const restricted=process.env.STANZA_PUBLIC_PORTFOLIO==='true',f=new BusinessFixtures();
const writes=['semantic.review_candidates','semantic.manage_examples','semantic.manage_privacy'];
const outcomes:Array<{actor:string;path:string;status:number}>=[];
try{
 await f.setup('portfolio-gate');
 const candidate=(await f.db.query("INSERT INTO router_candidates(tenant_id,employee_id,normalized_query,proposed_intent,confirmation_state) VALUES($1,$2,'fictional pending leave navigation','leave_history','confirmed') RETURNING id",[f.primary,f.employee.id])).rows[0].id;
 const example=(await f.db.query("INSERT INTO router_semantic_examples(tenant_id,scope,intent_key,example_text,normalized_text,embedding,embedding_model,embedding_dimensions,embedding_version,source,approval_state) VALUES($1,'TENANT_PRIVATE','leave_history','Fictional leave fixture','fictional leave fixture','[1,0,0]','portfolio-contract-fixture',3,'1','tenant','approved') RETURNING id",[f.primary])).rows[0].id;
 async function fingerprint(){
  const result=[];
  for(const table of ['router_candidates','router_semantic_examples','router_privacy_settings','router_shared_candidates','router_review_history'])
   result.push((await f.db.query("SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY to_jsonb(t)::text),'[]'::jsonb) AS data FROM "+table+" t")).rows[0].data);
  return createHash('sha256').update(JSON.stringify(result)).digest('hex');
 }
 const read=await f.api(f.admin,'/api/semantic-intelligence/capabilities');assert.equal(read.status,200);
 const mutationRoutes=[
  ['/api/semantic-intelligence/privacy',{mode:'SHARED',confirm:true}],
  ['/api/semantic-intelligence/candidates/'+candidate+'/review',{decision:'approve'}],
  ['/api/semantic-intelligence/candidates/'+candidate+'/review',{decision:'reject'}],
  ['/api/semantic-intelligence/candidates/'+candidate+'/analyze',{}],
  ['/api/semantic-intelligence/examples',{phrase:'Do not insert',intent:'leave_history'}],
  ...['deactivate','reactivate','delete'].map(action=>['/api/semantic-intelligence/examples/'+example+'/action',{action,confirm:true}] as const),
  ['/api/semantic-intelligence/examples/'+example+'/contribute',{confirm:true}],
  ['/api/command-router/candidates/'+candidate+'/review',{decision:'approve'}],
  ['/api/command-router/candidates/'+candidate+'/review',{decision:'reject'}],
  ['/api/command-router/candidates/'+candidate+'/confirm',{}],
  ['/API/Semantic-Intelligence/privacy/',{mode:'SHARED',confirm:true}],
  ['/api/semantic-intelligence%2Fprivacy',{mode:'SHARED',confirm:true}],
 ] as const;
 const published:ScenarioActor[]=[];
 for(const email of [DEMO_ADMIN_EMAIL,'employee@stanza-demo.com','admin@stanza-demo.com']){
  const context=await f.browser.newContext();
  const response=await context.request.post(f.base+'/api/auth/login',{headers:{Origin:f.base},data:{email,password:email===DEMO_ADMIN_EMAIL?PUBLIC_DEMO_PASSWORD:process.env.DEMO_PASSWORD}});
  assert.equal(response.status(),200);const user=(await response.json()).user;
  published.push({context,id:user.id,tenantId:user.tenantId,email,roleId:''});
 }
 if(restricted){
  const caps=await f.ok(published[0],'/api/semantic-intelligence/capabilities');for(const key of ['review_candidates','manage_examples','manage_privacy'])assert(!caps.tenant.includes(key));
  for(const [label,actor] of [['anonymous',null],['published-admin',published[0]],['published-employee',published[1]],['published-reviewer',published[2]],['non-demo-privileged-tenant',f.admin],['foreign-tenant-admin',f.foreign]] as const){
   for(const [url,body] of mutationRoutes){
    const before=await fingerprint(),response=await f.api(actor,url,body);
    assert.equal(response.status,403,label+' '+url);assert.equal(response.body.code,'PORTFOLIO_SEMANTIC_READ_ONLY');
    assert.equal(await fingerprint(),before,'denial modified semantic records');outcomes.push({actor:label,path:url,status:response.status});
   }
  }
  const bypass=await f.person(f.primary,'Regained semantic administrator',['feed.read']);
  const regrant=await f.api(f.admin,'/api/hr/organisation/roles/'+bypass.roleId+'/permissions',{permissionKeys:['semantic.view_analytics',...writes]},'PUT');
  assert.equal(regrant.status,200,'ordinary tenant role editing remains available');
  const caps2=await f.ok(bypass,'/api/semantic-intelligence/capabilities');assert(caps2.tenant.includes('manage_privacy'));
  const before=await fingerprint(),denied=await f.api(bypass,'/api/semantic-intelligence/privacy',{mode:'SHARED',confirm:true});assert.equal(denied.status,403);assert.equal(await fingerprint(),before);
  console.log('PASS regained semantic role grants HTTP 200; direct semantic mutation HTTP 403; unchanged records');
 }else{
  const privacy=await f.api(f.admin,'/api/semantic-intelligence/privacy',{mode:'PRIVATE',confirm:true});assert.equal(privacy.status,200);
  for(const action of ['deactivate','reactivate'])assert.equal((await f.api(f.admin,'/api/semantic-intelligence/examples/'+example+'/action',{action,confirm:true})).status,200);
  assert.equal((await f.api(f.admin,'/api/command-router/candidates/'+candidate+'/review',{decision:'reject'})).status,200);
  assert.equal((await f.api(f.foreign,'/api/semantic-intelligence/examples/'+example+'/action',{action:'delete',confirm:true})).status,404);
  assert.equal((await f.api(null,'/api/semantic-intelligence/privacy',{mode:'PRIVATE',confirm:true})).status,401);
  console.log('PASS normal non-demo admin privacy, example toggles and legacy candidate review HTTP 200; foreign 404 and anonymous 401');
 }
 // Read-only search is POST but must not be accidentally denied with administration.
 const search=await f.api(f.employee,'/api/command-router/resolve',{query:'Show my rejected leave requests',allowReasoning:false,learn:false});
 assert.equal(search.status,200);assert.equal(search.body.result.commandId,'roster:leave');
 assert.equal((await f.api(f.admin,'/api/semantic-intelligence/overview')).status,200);
 const request={companyName:'Disposable portfolio registration',tenantSlug:'gate-'+f.tag,adminFullName:'Synthetic registration reviewer',adminEmail:'gate-'+f.tag+'@example.invalid',adminPassword:f.password,adminRole:'hr_admin',currency:'USD',capacity:'100-500',locations:[{name:'Fictional HQ',locationType:'headquarters',latitude:30.0444,longitude:31.2357,radius:100,isPrimary:true,isActive:true}]};
 const before=(await f.db.query('SELECT (SELECT count(*) FROM tenants)::int tenants,(SELECT count(*) FROM employees)::int employees')).rows[0];
 const registered=await f.api(null,'/api/auth/register-tenant',request);
 if(restricted){
  assert.equal(registered.status,403);assert.equal(registered.body.code,'PORTFOLIO_REGISTRATION_DISABLED');
  assert.deepEqual((await f.db.query('SELECT (SELECT count(*) FROM tenants)::int tenants,(SELECT count(*) FROM employees)::int employees')).rows[0],before);
  for(const url of ['/API/AUTH/REGISTER-TENANT/','/api/auth/register%2Dtenant']){
   assert.equal((await f.api(f.admin,url,request)).status,403);
  }
  console.log('PASS anonymous/authenticated/alternate registration HTTP 403; tenant and employee counts unchanged');
 }else{
  assert.equal(registered.status,201,'normal registration retains successful creation');
  f.tenants.push(registered.body.tenant.id);
  assert.equal((await f.db.query('SELECT count(*)::int n FROM employees WHERE tenant_id=$1',[registered.body.tenant.id])).rows[0].n,1);
  console.log('PASS normal deployment valid registration HTTP 201 with one synthetic administrator');
 }
 console.log('PASS portfolio gate mode',restricted?'restricted':'normal','denied direct requests',outcomes.length,'all denied semantic requests had zero record changes; read-only operations HTTP 200');
 for(const actor of published)await actor.context.close();
}finally{await f.cleanup()}
