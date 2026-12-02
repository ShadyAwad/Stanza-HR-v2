import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {BusinessFixtures} from './business-scenario-fixtures';
import {withTenant} from '../src/lib/hr-background';
const f=new BusinessFixtures(),phase=process.env.REGISTRATION_TEST_PHASE||'normal';
const roleSql=(await readFile('server.ts','utf8')).match(/INSERT INTO employee_role_assignments \(tenant_id, employee_id, role_id\)[\s\S]*?WHERE revoked_at IS NULL DO NOTHING/)?.[0];
assert(roleSql,'registration must use the authoritative scoped partial index');
const tracked=new Set<string>();
function request(suffix:string){return {companyName:'Synthetic registration '+f.tag,tenantSlug:'reg-'+f.tag+'-'+suffix,adminFullName:'Synthetic first administrator',adminEmail:'reg-'+f.tag+'-'+suffix+'@example.invalid',adminPassword:f.password+'Aa1!',adminRole:'hr_admin',currency:'USD',capacity:'100-500',welcomeEmailOptions:{sendWelcomeEmail:false},locations:[{name:'Registration HQ '+f.tag,locationType:'headquarters',latitude:30.0444,longitude:31.2357,radius:100,isPrimary:true,isActive:true}]};}
async function register(body:ReturnType<typeof request>,url='/api/auth/register-tenant'){
 const r=await f.api(null,url,body);
 if(r.status===201){tracked.add(r.body.tenant.id);f.tenants.push(r.body.tenant.id);}
 return r;
}
async function count(sql:string,args:unknown[]=[]){return (await f.db.query(sql,args)).rows[0].n;}
try{
 await f.setup('registration-'+phase);
 const index=(await f.db.query("SELECT indexdef FROM pg_indexes WHERE schemaname='public' AND indexname='employee_role_assignments_active_scope_unique'")).rows[0]?.indexdef;
 assert(index?.includes('(tenant_id, employee_id, role_id, scope_type, scope_target_key)'));assert(index.includes('WHERE (revoked_at IS NULL)'));
 assert.equal(await count("SELECT count(*)::int n FROM pg_constraint WHERE conname='employee_role_assignments_unique_rule'"),0);
 console.log('PASS actual migrated catalog: five-column active-scope unique index; obsolete three-column constraint absent');
 if(phase==='normal'){
  const body=request('valid'),r=await register(body);assert.equal(r.status,201,JSON.stringify(r.body));const t=r.body.tenant.id,e=r.body.user.id;
  assert.equal(r.body.user.tenantId,t);assert.equal(r.body.user.role,'hr_admin');
  assert.equal(await count('SELECT count(*)::int n FROM tenants WHERE slug=$1',[body.tenantSlug]),1);
  assert.equal(await count('SELECT count(*)::int n FROM employees WHERE tenant_id=$1',[t]),1);
  const assignment=(await f.db.query('SELECT a.*,r.system_key FROM employee_role_assignments a JOIN tenant_roles r ON r.id=a.role_id WHERE a.tenant_id=$1 AND a.employee_id=$2',[t,e])).rows;
  assert.equal(assignment.length,1);assert.equal(assignment[0].system_key,'hr_admin');assert.equal(assignment[0].scope_type,'company');assert.equal(assignment[0].scope_id,null);assert.equal(assignment[0].revoked_at,null);
  assert.equal(await count('SELECT count(*)::int n FROM company_locations WHERE tenant_id=$1',[t]),1);
  const login=await f.browser.newContext();try{const lr=await login.request.post(f.base+'/api/auth/login',{headers:{Origin:f.base},data:{email:body.adminEmail,password:body.adminPassword}});assert.equal(lr.status(),200);assert.equal((await lr.json()).user.tenantId,t);
   const roles=await login.request.get(f.base+'/api/hr/organisation/roles');assert.equal(roles.status(),200);
  }finally{await login.close();}
  const before=await count('SELECT count(*)::int n FROM tenants');
  for(const duplicate of [{...request('duplicate-email'),adminEmail:body.adminEmail},{...request('duplicate-slug'),tenantSlug:body.tenantSlug}]){
   const denied=await register(duplicate);assert.equal(denied.status,400);assert.equal(denied.body.code,'REGISTRATION_UNAVAILABLE');
  }
  assert.equal(await count('SELECT count(*)::int n FROM tenants'),before);
  assert.equal(await count('SELECT count(*)::int n FROM employees WHERE email=$1',[body.adminEmail]),1);
  console.log('PASS valid registration 201; one tenant/company-scoped HR administrator/location; login and authorized organisation access 200; duplicate email/slug 400 with no extra tenants');
  await withTenant(f.foreignTenant,async c=>{assert.equal((await c.query('SELECT id FROM employees WHERE tenant_id=$1',[t])).rowCount,0);assert.equal((await c.query('SELECT id FROM employee_role_assignments WHERE tenant_id=$1',[t])).rowCount,0);});
  const hidden=await f.api(f.foreign,'/api/hr/employees/'+e+'/digital-badge');assert([403,404].includes(hidden.status));
  console.log('PASS foreign-tenant runtime RLS hides new account/assignment and foreign employee API denies access');
  const c=await f.db.connect();try{
   await c.query('BEGIN');
   assert.equal((await c.query(roleSql,[t,e,'hr_admin'])).rowCount,0);
   await c.query("INSERT INTO employee_role_assignments(tenant_id,employee_id,role_id,scope_type) VALUES($1,$2,$3,'self')",[t,e,assignment[0].role_id]);
   await c.query('UPDATE employee_role_assignments SET revoked_at=now() WHERE id=$1',[assignment[0].id]);
   assert.equal((await c.query(roleSql,[t,e,'hr_admin'])).rowCount,1);
   await assert.rejects(c.query(roleSql,[t,f.foreign.id,'hr_admin']),(err:any)=>err.code==='23503');
  }finally{await c.query('ROLLBACK');c.release();}
  console.log('PASS precise conflict handling: identical active company assignment skipped; distinct self scope allowed; revoked company assignment replaceable; foreign reference still raises 23503');
 }else if(phase==='concurrent'){
  const a=request('slug-race'),b={...request('slug-race-other'),tenantSlug:a.tenantSlug};
  let rs=await Promise.all([register(a),register(b)]);assert.deepEqual(rs.map(r=>r.status).sort(),[201,400]);assert.equal(await count('SELECT count(*)::int n FROM tenants WHERE slug=$1',[a.tenantSlug]),1);
  assert.equal(await count('SELECT count(*)::int n FROM employees WHERE email=ANY($1::text[])',[[a.adminEmail,b.adminEmail]]),1);
  const x=request('email-race'),y={...request('email-race-other'),adminEmail:x.adminEmail};
  rs=await Promise.all([register(x),register(y)]);assert.deepEqual(rs.map(r=>r.status).sort(),[201,400]);assert.equal(await count('SELECT count(*)::int n FROM employees WHERE email=$1',[x.adminEmail]),1);
  assert.equal(await count('SELECT count(*)::int n FROM tenants WHERE slug=ANY($1::text[])',[[x.tenantSlug,y.tenantSlug]]),1);
  for(const t of tracked)assert.equal(await count('SELECT count(*)::int n FROM employee_role_assignments WHERE tenant_id=$1',[t]),1);
  console.log('PASS concurrent same-slug and same-email races: each 201/400, exactly one tenant/account/assignment per race; no inconsistent duplicate organisations');
 }else if(phase==='rollback'){
  const body=request('rollback');
  const tables=['tenants','employees','tenant_roles','tenant_role_permissions','employee_role_assignments','geofences','company_locations'];
  const counts=async()=>Promise.all(tables.map(t=>count('SELECT count(*)::int n FROM '+t)));
  await f.db.query("CREATE FUNCTION registration_rollback_probe() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.name LIKE 'Registration HQ %' THEN RAISE EXCEPTION 'synthetic registration rollback probe'; END IF; RETURN NEW; END $$");
  await f.db.query('CREATE TRIGGER registration_rollback_probe BEFORE INSERT ON company_locations FOR EACH ROW EXECUTE FUNCTION registration_rollback_probe()');
  try{const before=await counts(),r=await register(body);assert.equal(r.status,500);assert.deepEqual(await counts(),before);assert.equal(await count('SELECT count(*)::int n FROM employees WHERE email=$1',[body.adminEmail]),0);
   console.log('PASS injected failure after tenant/account/assignment/geofence provisioning returns 500 and rolls back all seven tables');
  }finally{await f.db.query('DROP TRIGGER registration_rollback_probe ON company_locations');await f.db.query('DROP FUNCTION registration_rollback_probe()');}
 }else if(phase==='portfolio'){
  assert.equal(process.env.STANZA_PUBLIC_PORTFOLIO,'true');
  await f.db.query('CREATE SEQUENCE registration_entry_probe');
  await f.db.query("CREATE FUNCTION registration_entry_probe_fn() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.slug LIKE 'reg-%' THEN PERFORM nextval('registration_entry_probe'); END IF; RETURN NEW; END $$");
  await f.db.query('CREATE TRIGGER registration_entry_probe BEFORE INSERT ON tenants FOR EACH ROW EXECUTE FUNCTION registration_entry_probe_fn()');
  try{
   const before=await count('SELECT count(*)::int n FROM tenants');
   for(const url of ['/api/auth/register-tenant','/API/AUTH/REGISTER-TENANT/','/api/auth/register%2Dtenant']){
    const r=await register(request('blocked'),url);assert.equal(r.status,403);assert.equal(r.body.code,'PORTFOLIO_REGISTRATION_DISABLED');
   }
   assert.equal((await f.db.query('SELECT is_called FROM registration_entry_probe')).rows[0].is_called,false);
   assert.equal(await count('SELECT count(*)::int n FROM tenants'),before);
   console.log('PASS portfolio canonical/case/encoded registration 403; nontransactional entry probe proves no tenant INSERT reached, hence role-assignment query never reached');
  }finally{await f.db.query('DROP TRIGGER registration_entry_probe ON tenants');await f.db.query('DROP FUNCTION registration_entry_probe_fn()');await f.db.query('DROP SEQUENCE registration_entry_probe');}
 }else throw Error('Unknown registration test phase');
}finally{await f.cleanup();}
