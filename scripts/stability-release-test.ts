import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {WorkflowAction} from '../src/components/ui/WorkflowAction';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {readAuditRoute as filters,auditApiQuery,auditRouteQuery} from '../src/components/audit/audit-query-state';
import {WORKSPACE_REGISTRY} from '../src/navigation/workspace-registry';
import {RELEASE_VERSION,releases,releaseViewedKey} from '../src/lib/releases';
const source=readFileSync('src/components/audit/AuditTrailPanel.tsx','utf8');
for(const {id} of WORKSPACE_REGISTRY){assert.equal(filters('?module='+id).filters.module,'');assert.equal(filters('?module='+id+'&page=3&action=hiring.updated').filters.action,'');}
assert.equal(filters('?module=audit&auditModule=leave&auditPage=2').filters.module,'leave');
assert.equal(filters('?module=audit&auditModule=leave&auditPage=2').page,2);
assert.equal(filters('?module=audit&auditModule=bogus').filters.module,'bogus','explicit invalid filter reaches strict backend validation');
const all=filters('?module=liveEmployees').filters;assert(!auditApiQuery(1,all).has('module'));
const route=auditRouteQuery('?module=audit',2,{...all,module:'leave'});assert.equal(route.get('module'),'audit');assert.equal(route.get('auditModule'),'leave');assert.equal(route.get('auditPage'),'2');
assert(source.includes('window.history.replaceState(window.history.state'));
assert.equal(RELEASE_VERSION,'2.2.0');assert.equal(new Set(releases.map(r=>r.version)).size,releases.length);
for(const r of releases){if(r.status==='released'){assert(r.date);assert.match(r.date,/^\d{4}-\d{2}-\d{2}$/)}else assert.equal(r.date,null);for(const section of r.sections){assert(section.en&&section.ar);for(const item of section.items)assert(item.en&&item.ar)}}
assert.notEqual(releaseViewedKey('tenant-a:employee'),releaseViewedKey('tenant-b:employee'));
const n=readFileSync('deployment/nginx/traffic-controls.api.conf','utf8');assert(n.includes('limit_req_dry_run on;'));assert(n.includes('nodelay;'));assert(!n.includes('proxy_pass'));
const server=readFileSync('server.ts','utf8');assert(server.includes('15 * 60 * 1000, 10'));assert(!readFileSync('src/lib/releases.ts','utf8').includes('Qwen'));
console.log('PASS audit routing/filter separation, bilingual versioned notes, account-local viewed keys, dry-run-only bounded proxy candidate, unchanged auth limits');

const idle=renderToStaticMarkup(createElement(WorkflowAction,{kind:'approve',busy:false},'Approve'));const busy=renderToStaticMarkup(createElement(WorkflowAction,{kind:'approve',busy:true},'Approve'));assert(!idle.includes('animate-spin'));assert(busy.includes('animate-spin motion-reduce:animate-none'));assert(busy.includes('disabled='));assert(busy.includes('aria-busy="true"'));
