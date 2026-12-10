import {useId,useState} from 'react';
import {ComposerDialog} from './ComposerDialog';
import {WidgetIcon} from './WidgetArtwork';
import {SurfaceSelector} from '../ui/SurfaceSelector';
import {useLanguage} from '../../lib/LanguageContext';
import {WIDGET_REGISTRY} from './widget-registry';
import {widgetDescription,widgetSizes} from './widget-catalog';
import {WIDGET_ACCENTS,type WidgetInstance} from './workspace-model';

export function WidgetSettingsDialog({widget,onSave,onClose}:{widget:WidgetInstance;onSave:(patch:Partial<WidgetInstance>)=>void;onClose:()=>void}){
 const {isRtl}=useLanguage(),text=(en:string,ar:string)=>isRtl?ar:en;
 const [draft,setDraft]=useState(()=>structuredClone(widget));
 const formId=useId();
 const stageConfiguration=({patch}:{patch:Partial<WidgetInstance>})=>setDraft(current=>({...current,...patch}));
 const save=()=>{
  if(widget.widgetId==='container'&&!draft.config.title?.trim())return;
  onSave({width:draft.width,height:draft.height,surfaceOverride:draft.surfaceOverride,accent:draft.accent,
   config:{...widget.config,title:draft.config.title?.trim(),compact:draft.config.compact,limit:draft.config.limit}});
 };
 return <ComposerDialog title={widget.widgetId==='container'?text('Configure container','إعداد الحاوية'):text('Configure component','إعداد المكون')} onClose={onClose} footer={<>
  <button type="button" className="stanza-secondary-action" onClick={onClose}>{text('Cancel','إلغاء')}</button>
  <button type="submit" form={formId} className="stanza-primary-action" disabled={widget.widgetId==='container'&&!draft.config.title?.trim()}>{text('Save changes','حفظ التغييرات')}</button>
 </>}>
 <form id={formId} className="composer-settings-form" onSubmit={event=>{event.preventDefault();save();}}>
 <div className="composer-config-identity"><span className="composer-widget-icon"><WidgetIcon id={draft.widgetId}/></span><div><h3>{isRtl?WIDGET_REGISTRY.find(w=>w.id===draft.widgetId)!.titleAr:WIDGET_REGISTRY.find(w=>w.id===draft.widgetId)!.title}</h3><p>{widgetDescription(WIDGET_REGISTRY.find(w=>w.id===draft.widgetId)!,isRtl)}</p></div></div><label>{text('Name','الاسم')}<input key={draft.instanceId} maxLength={60} value={draft.config.title??''} onChange={e=>stageConfiguration({patch:{config:{...draft.config,title:e.target.value}}})}/></label><label>{text('Size','الحجم')}<select aria-label={text('Size','الحجم')} value={widgetSizes(WIDGET_REGISTRY.find(w=>w.id===draft.widgetId)!).findIndex(s=>s.width===draft.width&&s.height===draft.height)} onChange={e=>{const size=widgetSizes(WIDGET_REGISTRY.find(w=>w.id===draft.widgetId)!)[Number(e.target.value)];if(size)stageConfiguration({patch:{width:size.width,height:size.height}});}}><option value={-1} disabled>{text('Custom size','حجم مخصص')}</option>{widgetSizes(WIDGET_REGISTRY.find(w=>w.id===draft.widgetId)!).map((size,i)=><option value={i} key={i}>{isRtl?size.nameAr:size.name}</option>)}</select></label><p>{text('Auto inherits the workspace default.','تلقائي يستخدم سطح المساحة الافتراضي.')}</p><SurfaceSelector value={draft.surfaceOverride} onChange={surfaceOverride=>stageConfiguration({patch:{surfaceOverride}})} /><label>{text('Accent','لون التمييز')}<select aria-label={text('Accent','لون التمييز')} value={draft.accent??'default'} onChange={e=>stageConfiguration({patch:{accent:e.target.value as typeof draft.accent}})}>{WIDGET_ACCENTS.map((v,i)=><option key={v} value={v}>{isRtl?['افتراضي','أخضر','أزرق','بنفسجي','كهرماني','أحمر','محايد'][i]:v}</option>)}</select></label>{['leave','expenses'].includes(draft.widgetId)&&<label><input type="checkbox" checked={!!draft.config.compact} onChange={e=>stageConfiguration({patch:{config:{...draft.config,compact:e.target.checked}}})}/>{text('Compact summary','ملخص مختصر')}</label>}{draft.widgetId==='attendance'?<label><input type="checkbox" checked={!!draft.config.compact} onChange={e=>stageConfiguration({patch:{config:{...draft.config,compact:e.target.checked}}})}/>{text('Compact status','حالة مختصرة')}</label>:['note','chart','sketch','shortcut','container','roster','communications'].includes(draft.widgetId)?null:<label>{text('Maximum visible items','أقصى عدد للعناصر')}<select value={draft.config.limit||5} onChange={e=>stageConfiguration({patch:{config:{...draft.config,limit:Number(e.target.value)}}})}>{[2,5,10].map(n=><option key={n}>{n}</option>)}</select></label>}<p>{text('The service may return fewer items. Scope is always enforced by the server.','قد تعيد الخدمة عدداً أقل. يفرض الخادم نطاق الصلاحيات دائماً.')}</p>
 </form>
 </ComposerDialog>;
}
