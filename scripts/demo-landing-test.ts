import assert from 'node:assert/strict';
import {demoWorkspace,demoPersona,demoLandingDestination} from '../src/components/workspace-composer/demo-workspace';
import {canUseWidget,widgetDefinition,widgetPath} from '../src/components/workspace-composer/widget-catalog';
import {readPreferences,reduceComposer,overlap} from '../src/components/workspace-composer/workspace-model';
import type {AuthUser} from '../src/auth/auth-contract';
const user:AuthUser={id:'synthetic',tenantId:'isolated',email:'fixture@example.invalid',name:'Synthetic',role:'employee',isDemoTenant:true,permissions:[]};
const examples=[
 {persona:'full',user:{...user,permissions:['organisation.manage','roles.manage','organisation.view','hiring.view','attendance.clock','leave.approve','expenses.approve']}},
 {persona:'hr',user:{...user,role:'hr_admin' as const,permissions:['hiring.view','organisation.view','attendance.clock','leave.approve']}},
 {persona:'manager',user:{...user,role:'manager' as const,permissions:['attendance.clock','leave.approve','roster.goals.view_self']}},
 {persona:'employee',user:{...user,permissions:['attendance.clock','roster.goals.view_self']}}
];
for(const fixture of examples){
 assert.equal(demoPersona(fixture.user),fixture.persona);
 const preset=demoWorkspace(fixture.user)!;const widgets=preset.workspaces[0].widgets;
 assert.equal(preset.activeId,'demo-landing-'+fixture.persona);
 widgets.forEach((widget,i)=>{assert(canUseWidget(fixture.user,widgetDefinition(widget.widgetId)!));widgets.slice(i+1).forEach(other=>assert(!overlap(widget,other)));});
 assert.deepEqual(readPreferences(JSON.stringify(preset)),preset,'saved customization roundtrips');
 const cleared=reduceComposer(preset,{type:'reset',id:preset.activeId});
 assert.equal(readPreferences(JSON.stringify(cleared)).workspaces[0].widgets.length,0,'empty is a saved choice');
}
assert.equal(demoWorkspace({...user,isDemoTenant:false}),null);
assert.equal(demoLandingDestination(true,'',null,null),'composer');
for(const [fresh,search,history,previous] of [[false,'',null,null],[true,'?module=roster',null,null],[true,'?section=roster',null,null],[true,'',{scope:'other'},null],[true,'',null,'roster']] as const)
 assert.equal(demoLandingDestination(fresh,search,history,previous),'geofence');
assert.equal(canUseWidget(user,widgetDefinition('workforce')!),false);
assert.equal(canUseWidget({...user,permissions:['organisation.view']},widgetDefinition('workforce')!),true);
assert.equal(widgetPath('workforce'),'/api/hr/organisation/overview');
console.log('PASS four capability-filtered presets, non-demo exclusion, explicit routes/history/continuity, empty persistence, workforce permission');
