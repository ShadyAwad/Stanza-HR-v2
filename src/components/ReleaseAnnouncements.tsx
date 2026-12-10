import {useState,type RefObject} from 'react';
import {Sparkles,X} from 'lucide-react';
import {useLanguage} from '../lib/LanguageContext';
import {RELEASE_VERSION,releases,releaseViewedKey} from '../lib/releases';
import {ComposerDialog} from './workspace-composer/ComposerDialog';
function initial(owner:string){let notice=false;try{notice=localStorage.getItem(releaseViewedKey(owner))!==RELEASE_VERSION}catch{/* Storage is optional. */}return{owner,notice,open:false}}
export function useReleaseAnnouncements(owner:string){
 const [saved,setSaved]=useState(()=>initial(owner));
 const state=saved.owner===owner?saved:initial(owner);
 if(saved.owner!==owner)setSaved(state);
 const seen=()=>{setSaved({...state,notice:false});try{localStorage.setItem(releaseViewedKey(owner),RELEASE_VERSION)}catch{/* Acknowledged in memory. */}};
 return{...state,seen,show:()=>{seen();setSaved({...state,notice:false,open:true})},close:()=>setSaved({...state,open:false})};
}
export function ReleaseInvitation({onShow,onDismiss}:{onShow:()=>void;onDismiss:()=>void}) {
 const {isRtl}=useLanguage();
 return <aside id="stanza-release-invitation" className="stanza-release-notice" aria-labelledby="stanza-release-heading" dir={isRtl?'rtl':'ltr'}>
 <div className="stanza-release-notice-heading"><Sparkles aria-hidden="true"/><h2 id="stanza-release-heading">{isRtl?`وصل Stanza ${RELEASE_VERSION}`:`Stanza ${RELEASE_VERSION} is here`}</h2><button type="button" className="stanza-close-action" aria-label={isRtl?'إخفاء إشعار الإصدار':'Dismiss release announcement'} onClick={onDismiss}><X aria-hidden="true"/></button></div>
 <p>{isRtl?'تحسينات في الاستقرار والتنقل وتجربة مساحة العمل.':'A smoother workspace, clearer navigation and improved reliability.'}</p>
 <div className="stanza-release-notice-actions"><button type="button" className="stanza-primary-action stanza-control-compact" onClick={onShow}>{isRtl?'تعرّف على الجديد':"See what's new"}</button><button type="button" className="stanza-quiet-action stanza-control-compact" onClick={onDismiss}>{isRtl?'تجاهل':'Dismiss'}</button></div>
 </aside>;
}
/** Shared presentation for notification details and the existing Help article. */
export function ReleaseHistory() {
 const {isRtl}=useLanguage(),language=isRtl?'ar':'en';
 return <div className="stanza-release-content" role="region" tabIndex={0} aria-label={isRtl?'سجل التحديثات':'Update history'} dir={isRtl?'rtl':'ltr'}>{releases.map(entry=><article key={entry.version} className="stanza-release-version">
 <header><h3>Stanza {entry.version} — {entry.title[language]}</h3><p className="stanza-release-status">{entry.status==='candidate'?(isRtl?'نسخة مرشحة — لم تُنشر بعد':'Release candidate — not deployed'):entry.date?(isRtl?'صدر في ':'Released '):null}{entry.status==='released'&&entry.date&&<time dateTime={entry.date}>{new Date(entry.date+'T00:00:00Z').toLocaleDateString(isRtl?'ar-EG':'en-GB',{year:'numeric',month:'long',day:'numeric',timeZone:'UTC'})}</time>}</p></header>
 {entry.sections.map(section=><section key={section.en}><h4>{section[language]}</h4><ul>{section.items.map(item=><li key={item.en}>{item[language]}</li>)}</ul></section>)}
 </article>)}</div>;
}
export function ReleaseAnnouncements({release,launcherRef}:{release:ReturnType<typeof useReleaseAnnouncements>;launcherRef:RefObject<HTMLButtonElement|null>}) {
 const {isRtl}=useLanguage();
 const close=()=>{release.close();requestAnimationFrame(()=>launcherRef.current?.focus({preventScroll:true}))};
 return release.open?<ComposerDialog trapFocus fallbackFocus={()=>launcherRef.current} title={isRtl?'ما الجديد':'What’s new'} onClose={close}><ReleaseHistory/></ComposerDialog>:null;
}
