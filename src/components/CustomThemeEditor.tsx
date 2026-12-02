import {activeSavedTheme} from '../lib/custom-theme-presets';
import { useEffect, useId, useMemo, useRef, useState, type CSSProperties } from 'react';
import { useStanzaPreferences } from '../lib/StanzaPreferencesContext';
import { useTheme } from '../lib/ThemeContext';
import { useLanguage } from '../lib/LanguageContext';
import { DEFAULT_CUSTOM_THEME, deriveCustomTheme, normaliseCustomAccent, normaliseCustomTheme, type CustomThemeConfig } from '../lib/custom-theme';
import {createThemeColorPreview} from '../lib/theme-color-preview';
import PointerStudio from './PointerStudio';

const COLOR_FIELDS = ['accent', 'primaryAction', 'secondaryAction', 'surfaceTint', 'backgroundTint', 'textColor', 'hoverHighlight'] as const;

function paintEditorPreview(preview: HTMLElement | null, value: CustomThemeConfig, mode: 'light' | 'dark') {
  if(!preview) return;
  const palette=deriveCustomTheme(value,mode);
  for(const [name,color] of Object.entries(palette.tokens)) preview.style.setProperty(`--stanza-${name}`,color);
  preview.style.setProperty('--stanza-surface-hover',palette.tokens['hover-surface']);
}

export default function CustomThemeEditor({onDirty}:{onDirty?:(dirty:boolean)=>void}={}) {
  const { customTheme, setCustomTheme, setLanyardPreview,themeLibrary,saveSavedTheme } = useStanzaPreferences();
  const { theme } = useTheme();
  const { t, isRtl } = useLanguage();
  const id = useId();
  const active=themeLibrary&&activeSavedTheme(themeLibrary);
  const [name,setName]=useState(active?.name??'Custom');
  const [baseline,setBaseline]=useState({config:customTheme,name:active?.name??'Custom',revision:active?.revision??0});
  const [saveError,setSaveError]=useState(false);
  const [draft, setDraft] = useState(customTheme);
  const editor=useRef<HTMLElement>(null);
  const draftRef=useRef(draft);draftRef.current=draft;
  const current=useRef({customTheme,theme,setCustomTheme});
  current.current={customTheme,theme,setCustomTheme};
  const session=useMemo(()=>createThemeColorPreview({
    read:()=>draftRef.current,
    preview:value=>{
      // Preserve the existing live preview boundary. Updating the whole page's
      // inherited tokens on every frame was measured to dominate style work.
      paintEditorPreview(editor.current?.querySelector<HTMLElement>('.stanza-custom-preview') ?? null,value,current.current.theme);
      setDraft(value);

    },
    commit:value=>{
      draftRef.current=value;setDraft(value);
      // Settle updates the draft only. Saving remains an explicit action.
    },
    adjusting:active=>{if(active)document.documentElement.dataset.themeAdjusting='true';else delete document.documentElement.dataset.themeAdjusting;},
    frame:fn=>requestAnimationFrame(fn),cancelFrame:id=>cancelAnimationFrame(id),
    timeout:(fn,delay)=>window.setTimeout(fn,delay),cancelTimeout:id=>window.clearTimeout(id),
  }),[]);

  useEffect(()=>{
    const flush=()=>session.cancel();window.addEventListener('pagehide',flush);
    return()=>{window.removeEventListener('pagehide',flush);session.cancel();};
  },[session]);
  const colorInput=<K extends keyof CustomThemeConfig>(field:K,value:CustomThemeConfig[K])=>session.queue(config=>({...config,[field]:value}));
  const valid = [...COLOR_FIELDS, 'cursorColor', 'pointerColor'].every((field) => draft[field] === null || normaliseCustomAccent(draft[field]) !== null)
    && (['cardColor','accentColor','strapColor'] as const).every(field => draft.lanyardStyle[field] === null || normaliseCustomAccent(draft.lanyardStyle[field]) !== null);
  const normalized = useMemo(() => normaliseCustomTheme(draft, customTheme.accent), [draft, customTheme.accent]);
  const lanyard=normalized.lanyardStyle;
  const lanyardPreview=useMemo(()=>({...lanyard}),[lanyard.appearanceMode,lanyard.cardColor,lanyard.accentColor,lanyard.strapColor]);
  useEffect(() => { setLanyardPreview(lanyardPreview); return () => setLanyardPreview(null); }, [lanyardPreview, setLanyardPreview]);
  const palette = useMemo(() => deriveCustomTheme(normalized, theme), [normalized, theme]);
  const previewStyle = useMemo(() => ({ ...Object.fromEntries(Object.entries(palette.tokens).map(([key, value]) => [`--stanza-${key}`, value])), '--stanza-surface-hover': palette.tokens['hover-surface'] }) as CSSProperties, [palette]);
  const changed = JSON.stringify(normalized) !== JSON.stringify(baseline.config)||name!==baseline.name;
  useEffect(()=>{onDirty?.(changed);return()=>onDirty?.(false)},[changed,onDirty]);
  const discard=()=>{session.cancel();setDraft(customTheme);setName(active?.name??'Custom');setBaseline({config:customTheme,name:active?.name??'Custom',revision:active?.revision??0});setSaveError(false)};
  const update = <K extends keyof CustomThemeConfig>(field: K, value: CustomThemeConfig[K]) => setDraft((current) => ({ ...current, [field]: value }));
  const commit = () => {
    session.flush();const value=normaliseCustomTheme(draftRef.current);
    if(!valid||!name.trim())return;
    if(active){if(!saveSavedTheme(name,value,baseline.revision)){setSaveError(true);return}}
    else setCustomTheme(value);
    setDraft(value);setBaseline({config:value,name:name.trim(),revision:baseline.revision+1});setName(name.trim());setSaveError(false);
  };
  const colorControl = (field: typeof COLOR_FIELDS[number]) => {
    const value = draft[field];
    const derived = field === 'textColor' ? palette.tokens['text-primary'] : field === 'hoverHighlight' ? palette.tokens['hover-surface'] : normalized.accent;
    const swatch = normaliseCustomAccent(value) ?? derived;
    const invalid = value !== null && normaliseCustomAccent(value) === null;
    return <div className="stanza-studio-color" key={field}>
      <label htmlFor={`${id}-${field}`}>{t(`studio.${field}`)}<small>{normalized.foundation&&(value===null||field==='accent'&&value===normalized.foundation.accent)?(isRtl?'من المظهر الأصلي':'From source preset'):value === null ? t(field === 'textColor' ? 'studio.auto' : 'studio.derived') : t('studio.custom')}</small></label>
      <input type="color" aria-label={`${t(`studio.${field}`)} — ${t('background.colorPicker')}`} value={swatch} onInput={(event) => colorInput(field, event.currentTarget.value)}
        onChange={event=>{if(event.nativeEvent.type==='change')session.flush();}} onBlur={()=>session.flush()} onKeyUp={()=>session.flush()} />
      <input id={`${id}-${field}`} type="text" dir="ltr" value={value ?? ''} placeholder={derived} spellCheck={false} maxLength={7}
        aria-invalid={invalid} aria-describedby={invalid ? `${id}-error` : undefined}
        onChange={(event) => update(field, event.target.value === '' && field !== 'accent' ? null : event.target.value)}
        onBlur={() => { const color = normaliseCustomAccent(value); if (color) {colorInput(field,color);session.flush();} }} />
      {field !== 'accent' && <button type="button" className="stanza-studio-derived" disabled={value === null} aria-label={`${t('studio.auto')}: ${t(`studio.${field}`)}`} onClick={() => update(field, null)}>{t('studio.auto')}</button>}
    </div>;
  };

  return <section ref={editor} className="stanza-custom-editor" dir={isRtl ? 'rtl' : 'ltr'} aria-labelledby={`${id}-title`}>
    <h3 id={`${id}-title`}>{t('studio.title')}</h3>
    <p>{isRtl?'معاينة مباشرة هنا. لا تتغير القيم المحفوظة حتى تضغط حفظ.':'Live preview here. Saved values change only when you choose Save.'}</p>
    {active&&<label className="theme-preset-name">{isRtl?'اسم المظهر':'Preset name'}<input className="stanza-form-control" maxLength={80} value={name} onChange={e=>setName(e.target.value)}/></label>}
    <p role="status" aria-live="polite">{changed?(isRtl?'تغييرات غير محفوظة':'Unsaved changes'):(isRtl?'محفوظ':'Saved')}</p>
    {saveError&&<p role="alert">{isRtl?'تعذّر الحفظ أو تغيّر المظهر في تبويب آخر. تجاهل التعديلات لتحميل أحدث القيم.':'Could not save, or this preset changed in another tab. Discard to load its latest values.'}</p>}
    <details className="stanza-studio-section" open>
      <summary>{t('studio.colors')}</summary>
      <div className="stanza-studio-fields">{COLOR_FIELDS.map(colorControl)}</div>
    </details>
    <details className="stanza-studio-section">
      <summary>{t('studio.lanyard')}</summary>
      <p>{isRtl?'تتبع البطاقة سمة Stanza ما لم تحفظ تخصيصاً.':'The card follows Stanza until you save a custom appearance.'}</p>
      <button type="button" className="stanza-interactive-control" aria-pressed={draft.lanyardStyle.appearanceMode==='theme'} onClick={()=>update('lanyardStyle',{...draft.lanyardStyle,appearanceMode:'theme'})}>{isRtl?'اتباع سمة Stanza':'Follow Stanza theme'}</button>
      <p role="status">{draft.lanyardStyle.appearanceMode==='custom'?(isRtl?'مظهر مخصص':'Custom appearance'):(isRtl?'يتبع السمة':'Following theme')}</p>
      <div className="stanza-studio-fields">{(['cardColor', 'accentColor', 'strapColor'] as const).map((field) => <div className="stanza-studio-color" key={field}>
        <label htmlFor={`${id}-lanyard-hex-${field}`}>{t(`studio.${field}`)}</label>
        <input id={`${id}-lanyard-${field}`} type="color" aria-label={`${t(`studio.${field}`)} — ${t('background.colorPicker')}`} value={normaliseCustomAccent(draft.lanyardStyle[field]) ?? (draft.lanyardStyle.appearanceMode === 'theme' ? (field === 'cardColor' ? palette.tokens.surface : palette.tokens.accent) : (field === 'cardColor' ? '#061b13' : field === 'strapColor' ? '#d7f5e9' : '#18c98b'))}
          onInput={event=>{const value=event.currentTarget.value;session.queue(config=>({...config,lanyardStyle:{...config.lanyardStyle,appearanceMode:'custom',[field]:value}}));}} onChange={event=>{if(event.nativeEvent.type==='change')session.flush();}} onBlur={()=>session.flush()} onKeyUp={()=>session.flush()} />
        <input id={`${id}-lanyard-hex-${field}`} type="text" dir="ltr" maxLength={7} spellCheck={false} value={draft.lanyardStyle[field] ?? ''} placeholder={t('studio.auto')}
          aria-invalid={draft.lanyardStyle[field] !== null && !normaliseCustomAccent(draft.lanyardStyle[field])}
          onChange={(event) => update('lanyardStyle', { ...draft.lanyardStyle, appearanceMode: 'custom', [field]: event.target.value || null })} onBlur={event=>{const color=normaliseCustomAccent(event.currentTarget.value);if(color){session.queue(config=>({...config,lanyardStyle:{...config.lanyardStyle,appearanceMode:'custom',[field]:color}}));session.flush();}}} />
        <button type="button" className="stanza-studio-derived" disabled={draft.lanyardStyle[field] === null}
          aria-label={`${t('studio.auto')}: ${t(`studio.${field}`)}`} onClick={() => update('lanyardStyle', { ...draft.lanyardStyle, appearanceMode: 'custom', [field]: null })}>{t('studio.auto')}</button>
      </div>)}</div>
    </details>
    <PointerStudio draft={draft} onChange={setDraft} onColorInput={colorInput} flushColors={()=>session.flush()} />
    {!valid && <p id={`${id}-error`} role="alert">{t('background.invalidColor')}</p>}
    {valid && palette.hoverAdjusted && <p role="status">{isRtl ? 'عُدّل تظليل المرور لضمان ظهوره ووضوح النص. يُحفظ اللون الأصلي.' : 'Hover highlight adjusted for visibility and readable text. Your original color is saved.'}</p>}
    {valid && palette.adjusted && <p role="status">{t('background.contrastAdjusted')}</p>}
    <h4>{t('background.preview')}</h4>
    <div className="stanza-custom-preview" style={previewStyle} aria-label={t('background.preview')}>
      <button type="button" className="stanza-interactive-control rounded-lg px-3 py-2">{isRtl ? 'معاينة التظليل عند المرور' : 'Hover highlight preview'}</button>
      <div className="stanza-custom-preview-nav">{t('background.previewSelected')}</div>
      <div className="stanza-custom-preview-content"><strong>{t('background.previewText')}</strong><p>{t('background.previewBody')}</p><p style={{color:'var(--stanza-text-secondary)'}}>{isRtl ? 'نص ثانوي' : 'Secondary text'}</p><small style={{color:'var(--stanza-text-muted)'}}>{isRtl ? 'تسمية توضيحية' : 'Caption'}</small>
        <div className="stanza-studio-preview-actions"><button type="button" className="stanza-custom-preview-primary">{t('background.previewButton')}</button>
          <button type="button" className="stanza-custom-preview-secondary">{t('studio.secondaryAction')}</button></div>
        <label className="stanza-studio-preview-input">{t('studio.focusPreview')}<input readOnly value={t('studio.sampleInput')} /></label>
      </div>
    </div>
    <p>{t('studio.previewHelp')}</p>
    <div className="stanza-studio-actions">
      <button type="button" className="stanza-primary-action stanza-theme-primary" disabled={!valid || !changed || !name.trim()} onClick={commit}>{isRtl?'حفظ المظهر':'Save preset'}</button>
      <button type="button" className="stanza-secondary-action" disabled={!changed && valid} onClick={discard}>{t('studio.discard')}</button>
      <button type="button" className="stanza-secondary-action" onClick={() => { session.cancel();setDraft({ ...DEFAULT_CUSTOM_THEME }); }}>{t('studio.reset')}</button>
    </div>
  </section>;
}
