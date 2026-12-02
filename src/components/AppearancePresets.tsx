import {useEffect,useState} from 'react';
import {CheckCircle2,Copy,Plus,Trash2} from 'lucide-react';
import {useStanzaPreferences} from '../lib/StanzaPreferencesContext';
import {useLanguage} from '../lib/LanguageContext';
import {backgroundPresets} from '../lib/background-presets';
import {activeSavedTheme,duplicateBuiltinAppearance} from '../lib/custom-theme-presets';
import {DEFAULT_CUSTOM_THEME,normaliseCustomTheme} from '../lib/custom-theme';
import {ComposerDialog} from './workspace-composer/ComposerDialog';
import CustomThemeEditor from './CustomThemeEditor';
import './theme-presets.css';

export default function AppearancePresets(){
 const {customTheme,themeLibrary,appearanceStorageError,selectSavedTheme,createSavedTheme,deleteSavedTheme}=useStanzaPreferences();
 const {t,isRtl}=useLanguage(),text=(en:string,ar:string)=>isRtl?ar:en;
 const [editorEpoch,setEditorEpoch]=useState(0);
 const [dirty,setDirty]=useState(false),[pending,setPending]=useState<{title:string;message:string;confirm:string;action:()=>void}|null>(null);
 const library=themeLibrary,active=library&&activeSavedTheme(library);
 useEffect(()=>{
  if(!pending)return;
  const cancel=(event:KeyboardEvent)=>{if(event.key==='Escape'){event.preventDefault();event.stopImmediatePropagation();setPending(null)}};
  window.addEventListener('keydown',cancel,true);return()=>window.removeEventListener('keydown',cancel,true);
 },[pending]);
 const request=(action:()=>void)=>{
  if(dirty)setPending({title:text('Discard unsaved changes?','تجاهل التغييرات غير المحفوظة؟'),message:text('Your saved preset will remain unchanged.','سيبقى المظهر المحفوظ دون تغيير.'),confirm:text('Discard and continue','تجاهل ومتابعة'),action});
  else action();
 };
 if(!library)return <p role="status">{text('Loading personal themes…','جارٍ تحميل المظاهر الشخصية…')}</p>;
 return <section className="stanza-theme-presets" dir={isRtl?'rtl':'ltr'} data-theme-presets>
 <p className="text-xs text-[var(--stanza-text-secondary)]">{text('Personal presets · saved for this account and workspace on this browser. No device sync.','مظاهر شخصية · تُحفظ لهذا الحساب ومساحة العمل على هذا المتصفح. لا تُزامن بين الأجهزة.')}</p>
 {appearanceStorageError&&<p role="alert">{text('Could not save, or another tab changed these presets. Review the latest values and try again.','تعذّر الحفظ أو تغيّرت المظاهر في تبويب آخر. راجع القيم الحالية وحاول مجدداً.')}</p>}
 <h3>{text('Built-in themes','المظاهر المدمجة')}</h3>
 <div className="theme-preset-grid" role="radiogroup" aria-label={text('Built-in themes','المظاهر المدمجة')}>
 {backgroundPresets.map(p=><button key={p.id} type="button" role="radio" aria-checked={library.selected===p.id} className="stanza-interactive-control theme-preset-card" onClick={()=>request(()=>selectSavedTheme(p.id))}>
 <span className="theme-preset-swatch" aria-hidden="true"><span style={{background:p.lightPreview}}/><span style={{background:p.darkPreview}}/></span>
 <span className="flex items-center justify-between gap-2"><span>{t(p.labelKey as never)}</span>{library.selected===p.id&&<CheckCircle2 className="h-4 w-4" aria-label={t('background.selected')}/>}</span>
 <small>{t(p.descriptionKey as never)}</small></button>)}
 </div>
 {!active&&<button className="stanza-secondary-action theme-preset-action" type="button" onClick={e=>{if(e.detail>1)return;request(()=>{const source=backgroundPresets.find(p=>p.id===library.selected)!;createSavedTheme(t(source.labelKey as never)+' '+text('copy','نسخة'),{...duplicateBuiltinAppearance(source.id),lanyardStyle:{...customTheme.lanyardStyle}})})}}><Copy aria-hidden="true"/>{text('Customize this preset','تخصيص هذا المظهر')}</button>}
 <div className="theme-presets-heading"><h3>{text('My custom themes','مظاهري المخصصة')}</h3><button type="button" className="stanza-secondary-action theme-preset-action" onClick={e=>{if(e.detail>1)return;request(()=>createSavedTheme(text('New custom preset','مظهر مخصص جديد'),normaliseCustomTheme(DEFAULT_CUSTOM_THEME)))}}><Plus aria-hidden="true"/>{text('New custom preset','مظهر مخصص جديد')}</button></div>
 {!library.presets.length&&<p>{text('Customize a built-in theme or create your own.','خصّص مظهراً مدمجاً أو أنشئ مظهرك الخاص.')}</p>}
 <div className="theme-custom-list">{library.presets.map(p=><div key={p.id} className="theme-custom-row" data-saved-theme={p.id}>
 <button type="button" className="stanza-interactive-control theme-custom-select" aria-pressed={active?.id===p.id} onClick={()=>request(()=>selectSavedTheme('custom:'+p.id))}><span className="theme-custom-dot" style={{backgroundColor:p.config.accent}} aria-hidden="true"/><span>{p.name}</span>{active?.id===p.id&&<span className="theme-active-label"><CheckCircle2 aria-hidden="true"/><span className="sr-only">{text('Active','نشط')}</span></span>}</button>
 <button type="button" className="stanza-interactive-control theme-preset-icon" aria-label={text('Duplicate','نسخ')+' '+p.name} onClick={e=>{if(e.detail>1)return;request(()=>createSavedTheme(p.name+' '+text('copy','نسخة'),p.config))}}><Copy aria-hidden="true"/></button>
 <button type="button" className="stanza-interactive-control theme-preset-icon" aria-label={text('Delete','حذف')+' '+p.name} onClick={()=>setPending({title:text('Delete custom preset?','حذف المظهر المخصص؟'),message:text('Delete “'+p.name+'”? Built-in themes are unchanged. Deleting the active preset switches to Emerald. Unsaved edits will be discarded.','حذف «'+p.name+'»؟ لن تتغير المظاهر المدمجة. عند حذف المظهر النشط سيُستخدم Emerald، وستُتجاهل التعديلات غير المحفوظة.'),confirm:text('Delete preset','حذف المظهر'),action:()=>{deleteSavedTheme(p.id)}})}><Trash2 aria-hidden="true"/></button>
 </div>)}</div>
 {active&&<CustomThemeEditor key={active.id+':'+editorEpoch} onDirty={setDirty}/>}
 {pending&&<ComposerDialog trapFocus title={pending.title} descriptionId="theme-preset-confirmation" onClose={()=>setPending(null)} footer={<><button type="button" data-autofocus className="stanza-secondary-action" onClick={()=>setPending(null)}>{text('Cancel','إلغاء')}</button><button type="button" className="stanza-primary-action" onClick={()=>{const action=pending.action;setPending(null);setDirty(false);setEditorEpoch(n=>n+1);action()}}>{pending.confirm}</button></>}>
 <p id="theme-preset-confirmation">{pending.message}</p>
 </ComposerDialog>}
 </section>;
}
