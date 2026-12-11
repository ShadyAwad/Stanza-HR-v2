import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {releases,RELEASE_VERSION} from '../src/lib/releases';
import {getEligibleHelpArticles,searchHelpArticles} from '../src/components/tutorials/help-registry';
import {WORKSPACE_REGISTRY} from '../src/navigation/workspace-registry';
const current=releases.find(r=>r.version===RELEASE_VERSION)!;
assert.equal(current.status,'released');assert.equal(current.date,'2026-12-11','Owner-authorized official release date');
assert.deepEqual(current.title,{en:'Stability, Interface & User Experience',ar:'الاستقرار والواجهة وتجربة المستخدم'});
assert.equal(new Set(releases.map(r=>r.version)).size,releases.length);
for(const r of releases){if(r.status==='released'){assert.match(r.date||'',/^\d{4}-\d{2}-\d{2}$/)}for(const s of r.sections){assert(s.en&&s.ar);assert(s.items.length>0);for(const i of s.items)assert(i.en&&i.ar)}}
assert.equal(current.sections.length,11);
const changelog=readFileSync('CHANGELOG.md','utf8');for(const s of current.sections)assert(changelog.includes('### '+s.en));assert(current.sections.some(s=>s.en==='Deployment safeguards'));
const help=getEligibleHelpArticles({availableModules:[],permissions:[],isMobile:false});const article=help.find(a=>a.id==='update-history');assert(article);assert.equal(article.moduleId,undefined);assert(searchHelpArticles(help,'Update history','en').some(a=>a.id===article.id));assert(searchHelpArticles(help,'سجل التحديثات','ar').some(a=>a.id===article.id));
const icons=['communications','grievances','semanticIntelligence','performance'].map(id=>WORKSPACE_REGISTRY.find(w=>w.id===id)!.icon);assert.equal(new Set(icons).size,4);assert.equal(WORKSPACE_REGISTRY.find(w=>w.id==='semanticIntelligence')!.icon,'cpu');assert.equal(WORKSPACE_REGISTRY.find(w=>w.id==='semanticPlatform')!.icon,'cpu');
console.log('PASS official release metadata, bilingual categorized release schema, Help discovery without modules, distinct registered icons');
