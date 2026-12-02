import {useId,useLayoutEffect,useRef,useState} from 'react';
import {useLanguage} from '../../lib/LanguageContext';
import {ComposerDialog} from './ComposerDialog';
import {WIDGET_REGISTRY} from './widget-registry';
import {MAX_WIDGETS,type SavedWorkspace,type WidgetInstance} from './workspace-model';

type Confirmation={kind:'item';id:string;name:string}|{kind:'empty';ids:string[]};
type Props={workspace:SavedWorkspace;onClose:()=>void;onRestore:(id:string)=>void;onDelete:(id:string)=>void;onEmpty:(ids:string[])=>void};

export function RecycleBinDialog({workspace,onClose,onRestore,onDelete,onEmpty}:Props){
 const {isRtl}=useLanguage(),text=(en:string,ar:string)=>isRtl?ar:en;
 const entries=workspace.recycle??[];
 const [confirmation,setConfirmation]=useState<Confirmation|null>(null);
 const [announcement,setAnnouncement]=useState('');
 const content=useRef<HTMLDivElement>(null);
 const descriptionId=useId(),restored=useRef(false);
 const name=(item:WidgetInstance)=>{const definition=WIDGET_REGISTRY.find(w=>w.id===item.widgetId);return item.config.title||(isRtl?definition?.titleAr:definition?.title)||text('Layout item','عنصر تخطيط');};
 const canRestore=(parentId?:string)=>{const parent=parentId?workspace.widgets.find(w=>w.instanceId===parentId):undefined;return parentId?!!parent&&(parent.components?.length??0)<12:workspace.widgets.length<MAX_WIDGETS;};
 const fallbackFocus=()=>content.current?.closest('dialog')?.querySelector<HTMLButtonElement>('.stanza-close-action')??null;
 useLayoutEffect(()=>{if(restored.current){restored.current=false;}},[workspace]);
 return <>
 <ComposerDialog trapFocus title={text('Workspace recycle bin','سلة مساحة العمل')} onClose={onClose} descriptionId={descriptionId} footer={<button type="button" className="stanza-destructive-action" disabled={!entries.length} onClick={()=>setConfirmation({kind:'empty',ids:entries.map(entry=>entry.item.instanceId)})}>{text('Empty recycle bin','إفراغ سلة المحذوفات')} ({entries.length})</button>}>
 <div ref={content} className="composer-recycle">
 <p id={descriptionId}>{text('Layout items only. Business records are unaffected. Up to 50 items are retained until explicit deletion. Restore a parent container before its components.','عناصر التخطيط فقط. لا تتأثر سجلات العمل. تبقى حتى ٥٠ عنصراً إلى أن تحذفها صراحةً. استعد الحاوية قبل مكوناتها.')}</p>
 <p className="composer-recycle-count">{text(`Recycle bin (${entries.length})`,`سلة المحذوفات (${entries.length})`)}</p>
 <p role="status" aria-atomic="true">{announcement}</p>
 {!entries.length&&<div className="composer-recycle-empty"><h3>{text('Your recycle bin is empty','سلة المحذوفات فارغة')}</h3><p>{text('Removed containers and components will appear here, ready to restore.','ستظهر هنا الحاويات والمكونات التي تزيلها، لتتمكن من استعادتها.')}</p></div>}
 <ul className="composer-recycle-list">{entries.map(entry=><li key={entry.item.instanceId}>
 <strong>{name(entry.item)}</strong><div className="composer-recycle-actions">
 <button type="button" className="stanza-secondary-action" disabled={!canRestore(entry.parentId)} onClick={()=>{restored.current=true;onRestore(entry.item.instanceId);setAnnouncement(text(`Restored “${name(entry.item)}”.`,`تمت استعادة «${name(entry.item)}».`));}}>{text('Restore','استعادة')}</button>
 <button type="button" className="stanza-destructive-action" onClick={()=>setConfirmation({kind:'item',id:entry.item.instanceId,name:name(entry.item)})}>{text('Delete permanently','حذف نهائي')}</button>
 </div></li>)}</ul>
 </div>
 </ComposerDialog>
 {confirmation&&<RecycleConfirmation key={confirmation.kind==='item'?confirmation.id:'empty'} confirmation={confirmation} onClose={()=>setConfirmation(null)} fallbackFocus={fallbackFocus} onConfirm={()=>{
 if(confirmation.kind==='item'){onDelete(confirmation.id);setAnnouncement(text(`Permanently deleted “${confirmation.name}”.`,`تم حذف «${confirmation.name}» نهائياً.`));}
 else {onEmpty(confirmation.ids);setAnnouncement(text(`Permanently deleted ${confirmation.ids.length} recycled ${confirmation.ids.length===1?'item':'items'}.`,`تم حذف ${confirmation.ids.length} من عناصر السلة نهائياً.`));}
 setConfirmation(null);
 }}/>}
 </>;
}

function RecycleConfirmation({confirmation,onClose,onConfirm,fallbackFocus}:{confirmation:Confirmation;onClose:()=>void;onConfirm:()=>void;fallbackFocus:()=>HTMLElement|null}){
 const {isRtl}=useLanguage(),text=(en:string,ar:string)=>isRtl?ar:en;
 const descriptionId=useId(),submitted=useRef(false);
 const [busy,setBusy]=useState(false);
 const empty=confirmation.kind==='empty';
 return <ComposerDialog trapFocus title={empty?text('Empty recycle bin?','إفراغ سلة المحذوفات؟'):text('Delete permanently?','حذف نهائي؟')} descriptionId={descriptionId} fallbackFocus={fallbackFocus} onClose={onClose} footer={<>
 <button type="button" data-autofocus className="stanza-secondary-action" onClick={onClose}>{text('Cancel','إلغاء')}</button>
 <button type="button" className="stanza-destructive-action" disabled={busy} onClick={()=>{if(submitted.current)return;submitted.current=true;setBusy(true);onConfirm();}}>{empty?text('Empty recycle bin','إفراغ سلة المحذوفات'):text('Delete permanently','حذف نهائي')}</button>
 </>}>
 <p id={descriptionId} className="composer-recycle-warning">{confirmation.kind==='empty'?text(`This will permanently delete ${confirmation.ids.length===1?'the 1 item':`all ${confirmation.ids.length} items`} in this recycle bin. This action cannot be undone.`,`سيتم حذف جميع عناصر هذه السلة وعددها ${confirmation.ids.length} نهائياً. لا يمكن التراجع عن هذا الإجراء.`):text(`This will permanently delete “${confirmation.name}” and its saved layout settings. This action cannot be undone.`,`سيتم حذف «${confirmation.name}» وإعدادات تخطيطه المحفوظة نهائياً. لا يمكن التراجع عن هذا الإجراء.`)}</p>
 </ComposerDialog>;
}
