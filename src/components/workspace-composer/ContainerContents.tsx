import {WidgetSettingsDialog} from './WidgetSettingsDialog';
import {lazy,Suspense,useState} from 'react';
import type {AuthUser} from '../../auth/auth-contract';
import type {DashboardNavigationItem} from '../../navigation/navigation-contracts';
import {useLanguage} from '../../lib/LanguageContext';
import {WidgetFrame} from './WidgetFrame';
import {WidgetGallery} from './WidgetGallery';
import {WIDGET_REGISTRY} from './widget-registry';
import {canUseWidget,widgetPath} from './widget-catalog';
import {createWidget,layoutHeight,placeNew,settle,stackedOrder,type WidgetInstance,type Surface} from './workspace-model';
import {useWidgetData} from './useWidgetData';
import {EmbeddedAttendance,EmbeddedRoster,EmbeddedCommunications,type AttendanceSource} from './EmbeddedComponents';
const DeskItem=lazy(()=>import('./DeskItem'));
export function ContainerContents({widget,user,modules,editing,surface,onUpdate,onRemove,onOpen,attendanceSource}:{attendanceSource?:AttendanceSource;surface:Surface;widget:WidgetInstance;user:AuthUser;modules:DashboardNavigationItem[];editing:boolean;onUpdate:(patch:Partial<WidgetInstance>)=>void;onRemove:(id:string)=>void;onOpen:(id:any)=>void}){
 const {isRtl}=useLanguage(),text=(en:string,ar:string)=>isRtl?ar:en,[library,setLibrary]=useState(false),[expanded,setExpanded]=useState<string|null>(null),[refresh,setRefresh]=useState(0),[configId,setConfigId]=useState<string|null>(null);
 const children=widget.components??[],configured=children.find(child=>child.instanceId===configId);
 const allowed=children.filter(child=>canUseWidget(user,WIDGET_REGISTRY.find(w=>w.id===child.widgetId)!));
 const path=(child:WidgetInstance)=>widgetPath(child.widgetId==='chart'&&child.config.source==='equipment'?'equipment':child.widgetId);
 const results=useWidgetData(allowed.filter(child=>!['attendance','roster','communications'].includes(child.widgetId)).map(path).filter(Boolean),JSON.stringify([user.id,user.tenantId,user.permissions]),refresh);
 const update=(id:string,patch:Partial<WidgetInstance>)=>onUpdate({components:settle(children.map(child=>child.instanceId===id?{...child,...patch}:child),id)});
 return <div className="container-contents">
 <div className="embedded-toolbar"><button type="button" onClick={()=>setLibrary(true)} disabled={children.length>=12}>{text('Add component','إضافة مكون')}</button><span>{children.length} / 12</span></div>
 {!children.length&&<p>{text('Add components to start working here.','أضف مكونات لبدء العمل هنا.')}</p>}
 <div className="composer-grid container-grid" dir="ltr" data-maximized={!!expanded||undefined} style={{minHeight:Math.max(6,...children.map(child=>child.y+layoutHeight(child)))*64+'px'}}>
 {stackedOrder(children).filter(child=>!expanded||expanded===child.instanceId).map(child=>{
  const definition=WIDGET_REGISTRY.find(w=>w.id===child.widgetId)!,authorized=canUseWidget(user,definition),Summary=definition.component;
  const personal=['note','sketch','shortcut','chart'].includes(child.widgetId);
  return <WidgetFrame key={child.instanceId} widget={child} definition={definition} editing={editing} maximized={expanded===child.instanceId} surface={child.surfaceOverride==='auto'?surface:child.surfaceOverride} allowed={authorized} onUpdate={patch=>update(child.instanceId,patch)} onRemove={()=>{if(expanded===child.instanceId)setExpanded(null);setConfigId(null);onRemove(child.instanceId);}} onConfigure={()=>setConfigId(child.instanceId)} onMaximize={()=>setExpanded(expanded?null:child.instanceId)} onOpen={()=>onOpen(definition.module)}>
   {authorized&&(child.widgetId==='attendance'?<EmbeddedAttendance compact={child.config.compact} source={attendanceSource}/>:child.widgetId==='roster'?<EmbeddedRoster user={user}/>:child.widgetId==='communications'?<EmbeddedCommunications user={user} widget={child} onSave={config=>update(child.instanceId,{config})}/>:personal?<DeskItem widget={child} module={modules.find(m=>m.id===child.config.target)} onLaunch={()=>onOpen(child.config.target)} result={results[path(child)]} onSave={config=>update(child.instanceId,{config})}/>:<Summary widget={child} result={results[path(child)]} onRefresh={()=>setRefresh(n=>n+1)}/>)}
  </WidgetFrame>;
 })}
 </div>
 {configured&&<WidgetSettingsDialog key={configured.instanceId} widget={configured} onClose={()=>setConfigId(null)} onSave={patch=>{update(configured.instanceId,patch);setConfigId(null);}}/>}
 {library&&<WidgetGallery excludeContainers initialSearch="" modules={modules} user={user} full={children.length>=12} onClose={()=>setLibrary(false)} onAdd={(id,width,height,target)=>{
 const child={...createWidget(id),width,height};if(target)child.config.target=target;
 onUpdate({components:[...children,placeNew(children,child)]});setLibrary(false);
 }}/>}
 </div>;
}
