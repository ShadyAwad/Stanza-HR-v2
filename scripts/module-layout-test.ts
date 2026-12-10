import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {Surface} from '../src/components/ui/Surface';
import {WORKSPACE_REGISTRY} from '../src/navigation/workspace-registry';
const read=(p:string)=>readFileSync(p,'utf8').replace(/\r\n/g,'\n');
// Primary module panels and independent inner cards have separate contracts.
const panel=renderToStaticMarkup(createElement(Surface,{module:true,id:'panel',dir:'rtl','aria-label':'Module'},'Content'));
assert(panel.includes('stanza-module-panel'));assert(!panel.includes('data-surface='));assert(panel.includes('dir="rtl"'));assert(panel.includes('aria-label="Module"'));
for(const variant of ['auto','solid','glass','transparent'] as const){const card=renderToStaticMarkup(createElement(Surface,{variant},'Inner card'));assert(card.includes(`data-surface="${variant}"`));assert(!card.includes('stanza-module-panel'));}
const dashboard=read('src/pages/Dashboard.tsx'),css=read('src/index.css');
assert(!dashboard.includes('moduleOwnsSurface'));assert(!css.includes('.stanza-module-frame'));assert(!css.includes('.stanza-module-layout'));
assert(dashboard.includes('<div className="stanza-module-viewport'));assert(dashboard.includes('!navigationHistory.ready ?'));assert(dashboard.includes('data-module={navigationHistory.ready ? destination : undefined}'));
assert(!dashboard.includes('animate-pulse rounded-xl border border-emerald-500/15 bg-emerald-500/5" />}><HiringPanel'));
assert(css.includes('.stanza-surface.stanza-module-panel'));assert(css.includes('--module-fill:'));assert(css.includes('@media(pointer:coarse){.stanza-workflow-action{min-height:var(--stanza-control-height-standard)}}'));
// Every registered destination has an explicit owner; adding a module requires this review.
const owners={support:'support/SupportPanel',semanticIntelligence:'semantic-intelligence/SemanticIntelligencePanel',semanticPlatform:'semantic-intelligence/SemanticIntelligencePanel',communications:'communications/CommunicationsPanel',composer:'workspace-composer/WorkspaceComposer',geofence:'Dashboard',roster:'Dashboard',expenses:'expenses/ExpensesPanel',hiring:'hiring/HiringPanel',performance:'performance/PerformancePanel',organisation:'organisation/OrganisationPanel',locations:'locations/LocationsPanel',liveEmployees:'live-employees/LiveEmployeesPanel',assets:'assets/AssetsPanel',feed:'Dashboard',payroll:'Dashboard',grievances:'Dashboard',resignations:'Dashboard',audit:'audit/AuditTrailPanel',sessionCenter:'sessions/SessionCenterPanel',profile:'Dashboard'};
assert.deepEqual([...WORKSPACE_REGISTRY.map(x=>x.id)].sort(),Object.keys(owners).sort());
for(const owner of new Set(Object.values(owners))){if(owner==='Dashboard'||owner==='workspace-composer/WorkspaceComposer')continue;const s=read(`src/components/${owner}.tsx`);assert(s.includes('<Surface module'),owner+' owns its surface');}
const history=read('src/components/navigation/useNavigationHistory.ts');assert(history.includes('ready: ready && timeline.entries.length > 0'));
const comms=read('src/components/communications/CommunicationsPanel.tsx');assert(comms.includes('<RefreshButton loading={busy}'));assert(comms.includes('<Input aria-label='));assert(comms.includes('cap?.capabilities.send'));assert(comms.includes('aria-pressed={tab === id}'));
console.log('PASS shared Surface ownership, 21-module inventory, first-frame readiness, independent inner cards, compact/coarse controls, authorized Communications controls');
