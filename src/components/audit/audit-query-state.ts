export type AuditFilters = {action:string;module:string;actorId:string;dateFrom:string;dateTo:string;search:string};
export const EMPTY_AUDIT_FILTERS:AuditFilters={action:'',module:'',actorId:'',dateFrom:'',dateTo:'',search:''};
const routeKeys={action:'auditAction',module:'auditModule',actorId:'auditActorId',dateFrom:'auditDateFrom',dateTo:'auditDateTo',search:'auditSearch'} as const;
/** Browser routing and backend filters have distinct namespaces. Never infer a filter from module. */
export function readAuditRoute(search:string){
 const params=new URLSearchParams(search);
 if(params.get('module')!=='audit')return{page:1,filters:{...EMPTY_AUDIT_FILTERS}};
 const page=Number(params.get('auditPage'));
 const filters={...EMPTY_AUDIT_FILTERS};for(const key of Object.keys(routeKeys) as Array<keyof AuditFilters>)filters[key]=params.get(routeKeys[key])||'';
 return{page:Number.isSafeInteger(page)&&page>0?page:1,filters};
}
export function auditApiQuery(page:number,filters:AuditFilters){
 const params=new URLSearchParams({page:String(page),pageSize:'25'});
 for(const key of Object.keys(routeKeys) as Array<keyof AuditFilters>)if(filters[key])params.set(key,filters[key]);
 return params;
}
export function auditRouteQuery(search:string,page:number,filters:AuditFilters){
 const params=new URLSearchParams(search);params.set('module','audit');params.delete('auditPage');
 for(const key of Object.values(routeKeys))params.delete(key);
 // Retire only the old audit-owned aliases; workspace routing remains module=audit.
 for(const key of ['page','action','actorId','dateFrom','dateTo','search'])params.delete(key);
 if(page>1)params.set('auditPage',String(page));
 for(const key of Object.keys(routeKeys) as Array<keyof AuditFilters>)if(filters[key])params.set(routeKeys[key],filters[key]);
 return params;
}
