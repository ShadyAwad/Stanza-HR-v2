import type { AuthUser } from '../../auth/auth-contract';
import { canUseWidget, widgetDefinition, type WidgetId } from './widget-catalog';
import { normalizePreferences, type ComposerPreferences, type WidgetInstance } from './workspace-model';

/** Layout hints only; every component is independently permission checked. */
export function demoPersona(user: AuthUser) {
 const has=(permission:string)=>user.permissions?.includes(permission)===true;
 if(has('organisation.manage')&&has('roles.manage')&&has('hiring.view'))return 'full';
 if(user.role==='hr_admin'||has('hiring.view'))return 'hr';
 if(user.role==='manager'||has('leave.approve')||has('leave.manage'))return 'manager';
 return 'employee';
}
export function isDemoLanding(id:string){return id.startsWith('demo-landing-');}
/** Demo-only first-use layouts; even an intentionally empty saved workspace wins. */
export function demoWorkspace(user: AuthUser): ComposerPreferences | null {
 if(!user.isDemoTenant)return null;
 const persona=demoPersona(user);
 const names={full:'Demo Overview',hr:'Hiring Desk',manager:'Team Overview',employee:'My Day'};
 const widgets:WidgetInstance[]=[];
 const add=(widgetId:WidgetId,x:number,y:number,width:number,height:number,target?:string)=>{
  if(!canUseWidget(user,widgetDefinition(widgetId)!))return;
  widgets.push({instanceId:`demo-${widgetId}-${widgets.length}`,widgetId,x,y,width,height,config:{limit:2,compact:true,...(target?{target}:{})},surfaceOverride:'auto'});
 };
 if(persona==='full'||persona==='hr'){
  add('attendance',0,0,4,6);add('workforce',4,0,8,3);
  if(persona==='full'){
   add('leave',4,3,4,3);add('expenses',8,3,4,3);
   add('hiring',0,6,6,5);add('roster',6,6,6,5);
  }else{
   add('openRoles',4,3,4,3);add('hiringInterviews',8,3,4,3);
   add('hiring',0,6,6,5);add('leave',6,6,6,5);
  }
 }else{
  add('attendance',0,0,6,6);add('roster',6,0,6,6);
  if(persona==='manager'){add('leave',0,6,6,4);add('goals',6,6,6,4);}
  else {add('goals',0,6,6,4);add('equipment',6,6,6,4);}
 }
 // Shortcuts use the existing component and navigation allowlist; no data requests.
 const targets=persona==='full'?['organisation','roster','hiring','performance']:persona==='hr'?['hiring','organisation','roster','communications']:persona==='manager'?['roster','geofence','performance','communications']:['roster','geofence','profile','support'];
 targets.forEach((target,i)=>add('shortcut',i*3,11,3,3,target));
 return normalizePreferences({version:3,activeId:`demo-landing-${persona}`,surface:'auto',workspaces:[{id:`demo-landing-${persona}`,name:names[persona],widgets}]});
}
/** Explicit routes, existing history and returning-user continuity take precedence. */
export function demoLandingDestination(firstUse:boolean,search:string,historyState:unknown,previousModule:string|null){
 return firstUse&&!new URLSearchParams(search).size&&!historyState&&!previousModule?'composer':'geofence';
}
