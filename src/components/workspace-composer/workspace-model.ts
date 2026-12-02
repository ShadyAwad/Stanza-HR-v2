import {validateSketch} from '../../lib/stanza-document';
import type { SurfaceVariant } from '../ui/Surface';
import { widgetDefinition, type WidgetId, type WidgetConfig } from './widget-catalog';
export const COLUMNS=12, MAX_WIDGETS=20, MAX_WORKSPACES=10;
export type Surface=SurfaceVariant;
export const WIDGET_ACCENTS=['default','green','blue','purple','amber','red','neutral'] as const;
export type WidgetAccent=typeof WIDGET_ACCENTS[number];
export const layoutHeight=(w:WidgetInstance)=>w.collapsed?2:w.height;
export type WidgetInstance={instanceId:string;widgetId:WidgetId;x:number;y:number;width:number;height:number;config:WidgetConfig;surfaceOverride:Surface;collapsed?:boolean;accent?:WidgetAccent;components?:WidgetInstance[]};
export type RecycleItem={item:WidgetInstance;parentId?:string;removedAt:number};
export type SavedWorkspace={id:string;name:string;widgets:WidgetInstance[];recycle?:RecycleItem[]};
export type ComposerPreferences={version:3;activeId:string;surface:Surface;workspaces:SavedWorkspace[]};
export const newId=()=>crypto.randomUUID();
const validId=(value:unknown):value is string=>typeof value==='string'&&Boolean(value.trim())&&value.length<=80;
/** Limit Unicode code points without cutting a surrogate pair in stored names. */
export const workspaceName=(value:string)=>Array.from(value.trim()).slice(0,60).join('');
function copyName(original:string,workspaces:SavedWorkspace[]){
 const names=new Set(workspaces.map(w=>w.name));let n=1,name:string;
 do{const suffix=n===1?' copy':` copy ${n}`;name=Array.from(original).slice(0,60-suffix.length).join('')+suffix;n++;}while(names.has(name));
 return name;
}
export const defaultPreferences=():ComposerPreferences=>({version:3,activeId:'my-workspace',surface:'auto',workspaces:[{id:'my-workspace',name:'My Workspace',widgets:[]}]});
const integer=(v:unknown,fallback:number,min:number,max:number)=>typeof v==='number'&&Number.isFinite(v)?Math.max(min,Math.min(max,Math.round(v))):fallback;
export const surface=(v:unknown):Surface=>v==='solid'||v==='glass'||v==='transparent'?v:'auto';
export const overlap=(a:WidgetInstance,b:WidgetInstance)=>a.x<b.x+b.width&&a.x+a.width>b.x&&a.y<b.y+layoutHeight(b)&&a.y+layoutHeight(a)>b.y;
export function boundGeometry(w:WidgetInstance):WidgetInstance {
 const def=widgetDefinition(w.widgetId)!;const width=integer(w.width,def.defaultWidth,def.minWidth,COLUMNS);
 return {...w,width,height:integer(w.height,def.defaultHeight,def.minHeight,12),x:integer(w.x,0,0,COLUMNS-width),y:integer(w.y,0,0,240)};
}
/** Moved widget wins its slot; conflicting widgets move down, retaining their column. */
export function settle(widgets:WidgetInstance[],priority?:string):WidgetInstance[] {
 const placed:WidgetInstance[]=[];
 const order=priority?[...widgets.filter(w=>w.instanceId===priority),...widgets.filter(w=>w.instanceId!==priority)]:widgets;
 for(const value of order){let w=boundGeometry(value);let hits:WidgetInstance[];while((hits=placed.filter(p=>overlap(w,p))).length)w={...w,y:Math.max(...hits.map(p=>p.y+layoutHeight(p)))};placed.push(w);}
 return widgets.map(w=>placed.find(p=>p.instanceId===w.instanceId)!);
}
export function normalizePreferences(raw:unknown):ComposerPreferences {
 const fallback=defaultPreferences();if(!raw||typeof raw!=='object')return fallback;
 const obj=raw as Omit<Partial<ComposerPreferences>,'version'>&{version?:number};if((obj.version!==1&&obj.version!==3)||!Array.isArray(obj.workspaces))return fallback;
 const seen=new Set<string>();const workspaces:SavedWorkspace[]=[];
 for(const value of obj.workspaces.slice(0,MAX_WORKSPACES)){
  if(!value||!validId(value.id)||seen.has(value.id))continue;seen.add(value.id);
  const ids=new Set<string>();const widgets:WidgetInstance[]=[];
  for(const v of (Array.isArray(value.widgets)?value.widgets:[]).slice(0,MAX_WIDGETS)){
   if(!v||!widgetDefinition(v.widgetId)||!validId(v.instanceId)||ids.has(v.instanceId))continue;ids.add(v.instanceId);
   widgets.push(boundGeometry({instanceId:v.instanceId,widgetId:v.widgetId,x:v.x,y:v.y,width:v.width,height:v.height,components:v.widgetId==='container'?normalizeComponents(v.components):undefined,config:{
    ...(typeof v.config?.title==='string'?{title:v.config.title.slice(0,60)}:{}),
    ...(v.widgetId==='communications'?{draftSubject:typeof v.config?.draftSubject==='string'?v.config.draftSubject.slice(0,200):'',draftBody:typeof v.config?.draftBody==='string'?v.config.draftBody.slice(0,10000):''}:{}),
    ...(v.widgetId==='note'?{note:typeof v.config?.note==='string'?v.config.note.slice(0,4000):''}:{}),
    ...(v.widgetId==='shortcut'&&typeof v.config?.target==='string'?{target:v.config.target.slice(0,80)}:{}),
    ...(v.widgetId==='chart'?{source:v.config?.source==='equipment'?'equipment':'support',days:v.config?.days===7?7:v.config?.days===30?30:0,metric:v.config?.source==='equipment'?(v.config?.metric==='condition'?'condition':'status'):(v.config?.metric==='priority'?'priority':'status'),chartStyle:v.config?.chartStyle==='donut'?'donut':'bars'}:{}),
    ...(v.widgetId==='sketch'&&validateSketch(v.config?.drawing)?{drawing:{description:v.config.drawing.description,shapes:v.config.drawing.shapes.map(({tool,points,color,text})=>({tool,points:points.map(([x,y])=>[Math.round(x),Math.round(y)]),color,...(tool==='text'?{text}:{})}))}}:{}),
    compact:v.config?.compact===true,limit:[2,5,10].includes(v.config?.limit)?v.config.limit:5},surfaceOverride:surface(v.surfaceOverride),collapsed:v.collapsed===true,accent:WIDGET_ACCENTS.includes(v.accent!)?v.accent:'default'}));
  }
  workspaces.push({id:value.id,name:typeof value.name==='string'&&value.name.trim()?workspaceName(value.name):'My Workspace',widgets:settle(widgets),recycle:normalizeRecycle(value.recycle)});
 }
 if(!workspaces.length)return fallback;
 return {version:3,surface:surface(obj.surface),activeId:workspaces.some(w=>w.id===obj.activeId)?obj.activeId!:workspaces[0].id,workspaces};
}
// Additive migration: legacy v1 layouts retain their geometry and settings.
function normalizeComponents(value:unknown):WidgetInstance[] {
 if(!Array.isArray(value))return [];
 const children=value.filter(v=>v&&v.widgetId!=='container').slice(0,12);
 return normalizePreferences({version:1,activeId:'children',workspaces:[{id:'children',name:'Components',widgets:children}]}).workspaces[0].widgets;
}
function normalizeRecycle(value:unknown):RecycleItem[] {
 if(!Array.isArray(value))return [];
 return value.slice(0,50).flatMap(v=>{
  if(!v?.item||!validId(v.item.instanceId)||!widgetDefinition(v.item.widgetId))return [];
  const item=normalizePreferences({version:1,workspaces:[{id:'recycle',name:'Recycle',widgets:[v.item]}]}).workspaces[0].widgets[0];
  return item?[{item,removedAt:typeof v.removedAt==='number'?v.removedAt:0,...(validId(v.parentId)?{parentId:v.parentId}:{})}]:[];
 });
}
export function readPreferences(raw:string|null){if(raw&&raw.length>200_000)return defaultPreferences();try{return normalizePreferences(JSON.parse(raw||'null'));}catch{return defaultPreferences();}}
export const legacyStorageKey=(tenant:string,user:string)=>`stanza.composer.v1:${encodeURIComponent(tenant)}:${encodeURIComponent(user)}`;
export const storageKey=(tenant:string,user:string)=>`stanza.composer.v3:${encodeURIComponent(tenant)}:${encodeURIComponent(user)}`;
export function nextWorkspaceName(workspaces:SavedWorkspace[],prefix='Workspace'):string {
 let n=2;const names=new Set(workspaces.map(w=>w.name));while(names.has(`${prefix} ${n}`))n++;return `${prefix} ${n}`;
}
export type ComposerAction = {type:'empty-recycle';id:string;instanceIds:string[]}|  {type:'restore'|'purge';id:string;instanceId:string}|{type:'remove-component';id:string;parentId:string;instanceId:string}|{type:'reorder';id:string;direction:-1|1}| {type:'create';id:string;name:string}|{type:'rename';id:string;name:string}|{type:'duplicate';id:string;newId:string}|{type:'delete';id:string}|{type:'select';id:string}|{type:'reset';id:string}|{type:'surface';value:Surface}|{type:'add';id:string;widget:WidgetInstance}|{type:'remove';id:string;instanceId:string}|{type:'update';id:string;instanceId:string;patch:Partial<WidgetInstance>};
export function reduceComposer(state:ComposerPreferences,action:ComposerAction):ComposerPreferences {
 let result=state;
 const edit=(id:string,fn:(w:SavedWorkspace)=>SavedWorkspace)=>({...state,workspaces:state.workspaces.map(w=>w.id===id?fn(w):w)});
 switch(action.type){
 case 'create':if(state.workspaces.length<MAX_WORKSPACES&&!state.workspaces.some(w=>w.id===action.id)&&validId(action.id)&&action.name.trim())result={...state,activeId:action.id,workspaces:[...state.workspaces,{id:action.id,name:action.name,widgets:[]}]};break;
 case 'rename':if(action.name.trim())result=edit(action.id,w=>({...w,name:action.name}));break;
 case 'reorder':{const index=state.workspaces.findIndex(w=>w.id===action.id),next=index+action.direction;if(index>=0&&next>=0&&next<state.workspaces.length){const workspaces=[...state.workspaces];[workspaces[index],workspaces[next]]=[workspaces[next],workspaces[index]];result={...state,workspaces};}break;}
 case 'duplicate':{const original=state.workspaces.find(w=>w.id===action.id);if(original&&validId(action.newId)&&!state.workspaces.some(w=>w.id===action.newId)&&state.workspaces.length<MAX_WORKSPACES)result={...state,activeId:action.newId,workspaces:[...state.workspaces,{...original,id:action.newId,name:copyName(original.name,state.workspaces),widgets:original.widgets.map(w=>({...w,instanceId:newId(),components:w.components?.map(c=>({...c,instanceId:newId()}))})),recycle:[]}]};break;}
 case 'delete':result={...state,workspaces:state.workspaces.filter(w=>w.id!==action.id)};break;
 case 'select':if(state.workspaces.some(w=>w.id===action.id))result={...state,activeId:action.id};break;
 case 'reset':result=edit(action.id,w=>({...w,widgets:[]}));break;
 case 'surface':result={...state,surface:action.value};break;
 case 'add':result=edit(action.id,w=>w.widgets.length>=MAX_WIDGETS?w:({...w,widgets:settle([...w.widgets,placeNew(w.widgets,action.widget)])}));break;
 case 'remove':result=edit(action.id,w=>{
 const item=w.widgets.find(v=>v.instanceId===action.instanceId);
 return !item||(w.recycle?.length??0)>=50?w:{...w,widgets:w.widgets.filter(v=>v!==item),recycle:[...(w.recycle??[]),{item,removedAt:Date.now()}]};
 });break;
 case 'remove-component':result=edit(action.id,w=>{
 const parent=w.widgets.find(v=>v.instanceId===action.parentId),item=parent?.components?.find(v=>v.instanceId===action.instanceId);
 return !parent||!item||(w.recycle?.length??0)>=50?w:{...w,widgets:w.widgets.map(v=>v===parent?{...v,components:v.components!.filter(c=>c!==item)}:v),recycle:[...(w.recycle??[]),{item,parentId:parent.instanceId,removedAt:Date.now()}]};
 });break;
 case 'empty-recycle':{const ids=new Set(action.instanceIds);result=edit(action.id,w=>({...w,recycle:(w.recycle??[]).filter(v=>!ids.has(v.item.instanceId)).map(v=>v.parentId&&ids.has(v.parentId)?{...v,parentId:undefined}:v)}));break;}
 case 'purge':result=edit(action.id,w=>({...w,recycle:w.recycle?.filter(v=>v.item.instanceId!==action.instanceId).map(v=>v.parentId===action.instanceId?{...v,parentId:undefined}:v)}));break;
 case 'restore':result=edit(action.id,w=>{
 const entry=w.recycle?.find(v=>v.item.instanceId===action.instanceId);
 if(!entry)return w;
 const parent=entry.parentId?w.widgets.find(v=>v.instanceId===entry.parentId):undefined;
 if(entry.parentId&&!parent||parent&&(parent.components?.length??0)>=12||!parent&&w.widgets.length>=MAX_WIDGETS)return w;
 return {...w,widgets:parent?w.widgets.map(v=>v===parent?{...v,components:settle([...(v.components??[]),entry.item],entry.item.instanceId)}:v):settle([...w.widgets,entry.item],entry.item.instanceId),recycle:w.recycle!.filter(v=>v!==entry)};
 });break;
 case 'update':result=edit(action.id,w=>({...w,widgets:settle(w.widgets.map(v=>v.instanceId===action.instanceId?{...v,...action.patch,instanceId:v.instanceId,widgetId:v.widgetId}:v),action.instanceId)}));break;
 }
 return normalizePreferences(result);
}
/** Fill the first free grid slot for newly added cards; edits retain explicit positions. */
export function placeNew(widgets:WidgetInstance[],value:WidgetInstance):WidgetInstance {
 const candidate=boundGeometry(value);
 for(let y=0;y<=240;y++)for(let x=0;x<=COLUMNS-candidate.width;x++){
  const next={...candidate,x,y};if(!widgets.some(w=>overlap(w,next)))return next;
 }
 return candidate;
}
export function createWidget(widgetId:WidgetId):WidgetInstance{const d=widgetDefinition(widgetId)!;return {instanceId:newId(),widgetId,x:0,y:0,width:d.defaultWidth,height:d.defaultHeight,config:{limit:5},surfaceOverride:'auto',collapsed:false,accent:'default'};}
export const stackedOrder=(widgets:WidgetInstance[])=>[...widgets].sort((a,b)=>a.y-b.y||a.x-b.x||a.instanceId.localeCompare(b.instanceId));
