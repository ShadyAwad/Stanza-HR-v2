import assert from 'node:assert/strict';
import {validatePortfolioDeployment,publicPortfolioEnabled} from '../src/lib/portfolio-deployment';
import {validateProductionConfig} from '../src/lib/production-config';
import {fullDemoPermissions} from './demo/full-demo-permissions';
for(const value of ['true','false',undefined,''])assert.equal(publicPortfolioEnabled({STANZA_PUBLIC_PORTFOLIO:value}),value==='true');
for(const value of ['TRUE','yes','0','false '])assert.throws(()=>validatePortfolioDeployment({STANZA_PUBLIC_PORTFOLIO:value}));
validatePortfolioDeployment({STANZA_PUBLIC_PORTFOLIO:'true'});
for(const patch of [{STANZA_ROUTER_AI_MODE:'user-authorized'},{STANZA_ROUTER_EMBEDDING_PROVIDER:'openai'},{STANZA_ROUTER_EMBEDDING_PROVIDER:'disabled'},{STANZA_ROUTER_LEARNING:'true'},{STANZA_ROUTER_OPENAI_LOCAL_AUTH:'true'},{DEV_AUTH_HEADERS:'true'},{DATABASE_MIGRATION_URL:'postgres://unused.invalid/db'}])
 assert.throws(()=>validatePortfolioDeployment({STANZA_PUBLIC_PORTFOLIO:'true',...patch}),/Public portfolio configuration invalid/);
validatePortfolioDeployment({STANZA_PUBLIC_PORTFOLIO:'false',STANZA_ROUTER_LEARNING:'true',STANZA_ROUTER_AI_MODE:'tenant-provided'});
assert.throws(()=>validateProductionConfig({NODE_ENV:'test',STANZA_PUBLIC_PORTFOLIO:'true',STANZA_ROUTER_LEARNING:'true'}));
assert((fullDemoPermissions as readonly string[]).includes('semantic.view_analytics'));
for(const key of ['semantic.review_candidates','semantic.manage_examples','semantic.manage_privacy'])assert(!(fullDemoPermissions as readonly string[]).includes(key));
console.log('PASS explicit portfolio flag, fail-closed configuration in every environment, unchanged normal configuration, and read-only published semantic grants');
