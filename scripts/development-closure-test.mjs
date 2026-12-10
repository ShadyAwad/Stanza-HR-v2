import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('native scrollbar fallback, global rounded Chromium treatment and forced colors',()=>{
 const css=read('src/index.css');assert.match(css,/\*, \.stanza-scrollbar\s*\{\s*scrollbar-color: var\(--stanza-scrollbar-thumb\) transparent;/);
 assert.match(css,/@supports selector\(::-webkit-scrollbar\)/);assert.match(css,/::-webkit-scrollbar \{ width: 8px; height: 8px;/);
 assert.match(css,/::-webkit-scrollbar-thumb \{ background: var\(--stanza-scrollbar-thumb\); border-radius: 99px;/);
 assert.match(css,/@media \(forced-colors: active\)[\s\S]*scrollbar-width: auto;[\s\S]*background: ButtonText/);
 assert.equal((css.match(/scrollbar-width:\s*none/g)||[]).length,1);assert.match(css,/\.stanza-desktop-rail \.stanza-rail-scroll \{[^}]*scrollbar-width: none;/);assert.doesNotMatch(read('src/components/workspace-composer/composer.css'),/scrollbar-width/);
});
test('passive authentication and revocation are excluded from credential route budgets',()=>{
 const s=read('deployment/nginx/traffic-controls.http.conf');const rule=s.split('\n').find(l=>l.startsWith('map "$request_method:$uri" $stanza_auth_key'));
 const pattern=rule.match(/~\*([^ ]+)/)[1],regex=new RegExp(pattern,'i');
 for(const p of ['POST:/api/auth/login','POST:/API/AUTH/LOGIN/','POST:/api/auth/passkeys/login/verify'])assert.ok(regex.test(p),p);
 for(const p of ['GET:/api/auth/session','POST:/api/auth/logout','DELETE:/api/auth/sessions/all','GET:/api/auth/passkeys'])assert.ok(!regex.test(p),p);
 assert.match(read('deployment/nginx/traffic-controls.api.conf'),/limit_req_dry_run on;/);
});
test('resource trial preserves old connection caps and cannot silently dry-run them',()=>{
 const api=read('deployment/nginx/traffic-admission.api.conf');for(const [zone,n] of [['stanza_per_ip',64],['stanza_total',128],['stanza_password_active',4],['stanza_password_peer_active',2],['stanza_passkey_active',4],['stanza_semantic_active',8],['stanza_semantic_peer_active',4],['stanza_report_active',2]])assert.ok(api.includes(`limit_conn ${zone} ${n};`));
 assert.match(api,/limit_conn_dry_run off;/);assert.match(api,/limit_conn_status 529;/);assert.match(api,/error_page 529 = @stanza_resource_busy;/);assert.doesNotMatch(api,/error_page 503/);assert.match(read('deployment/nginx/traffic-admission.server.conf'),/return 503/);assert.match(api,/proxy_intercept_errors off;/);
 assert.doesNotMatch(read('deployment/nginx/traffic-controls.api.conf'),/include.*traffic-admission/);
});
test('sanitized traffic log has an explicit field allowlist and bounded dedicated rotation',()=>{
 const line=read('deployment/nginx/traffic-controls.http.conf').split('\n').find(l=>l.startsWith('log_format'));
 assert.deepEqual([...line.matchAll(/\$(\w+)/g)].map(x=>x[1]),['time_iso8601','remote_addr','stanza_route_class','stanza_scanner','request_method','status','upstream_status','request_time','limit_req_status','limit_conn_status']);
 const rotation=read('deployment/nginx/stanza-traffic.logrotate');assert.match(rotation,/^\/var\/log\/nginx\/stanza\/traffic\.log \{/m);assert.match(rotation,/maxsize 5M/);assert.match(rotation,/rotate 14/);assert.doesNotMatch(rotation,/\*|\/backup/);assert.match(read('deployment/nginx/stanza-traffic-rotation.timer'),/OnCalendar=\*-\*-\* \*:\*:00/);
});
test('admission model releases immediately and preserves separate lanes without claiming distributed fairness',()=>{
 const running=new Map();let id=0;
 function enter(lane,peer){const limits={password:[4,2],semantic:[8,4],passkey:[4,4],report:[2,2]};if(!limits[lane])return()=>{};const [global,perPeer]=limits[lane],all=[...running.values()];if(all.filter(x=>x.lane===lane).length>=global||all.filter(x=>x.lane===lane&&x.peer===peer).length>=perPeer)return null;const key=++id;running.set(key,{lane,peer});return()=>running.delete(key);}
 const a=enter('password','a'),b=enter('password','a');assert.ok(a&&b);assert.equal(enter('password','a'),null);const c=enter('password','b');assert.ok(c);assert.ok(enter('passkey','a'));assert.ok(enter('session','a'));a();assert.ok(enter('password','a'));b();c();
 for(let i=0;i<8;i++)assert.ok(enter('semantic','peer'+i));assert.equal(enter('semantic','legitimate'),null); // documented distributed starvation
 assert.match(read('docs/operations.md'),/cannot identify verified users or guarantee fairness/);
});
