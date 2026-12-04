import {activeSavedTheme,appearanceStorageKey,libraryAppearance,readThemeLibrary,type ThemeLibrary} from './custom-theme-presets';
import {applyAppearanceOptions,normaliseBackgroundStyle,normaliseBackgroundIntensity,normaliseThemeTransition,type AppearanceOptions} from './appearance-options';
import { applyFontScale, normaliseFontScale, applyFontProfile, normaliseFontProfile, type FontProfileId } from './typography';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  normaliseModuleUsage,
  type ModuleUsage,
} from '../components/navigation/module-usage';
import { readTutorialProgress } from '../components/tutorials/tutorial-state';
import type { TutorialProgress } from '../components/tutorials/tutorial-types';
import { applyBackgroundPreset, normaliseBackgroundPreset, type BackgroundPresetId } from './background-presets';

import { applyCustomAccent, hasCustomCursor, DEFAULT_CUSTOM_ACCENT, DEFAULT_CUSTOM_THEME, normaliseCustomAccent, normaliseCustomTheme, type CustomThemeConfig } from './custom-theme';
import CustomCursorEffect from '../components/CustomCursorEffect';

export const STANZA_PREFERENCES_KEY = 'stanza.preferences.v1';
export const MIN_INTERFACE_SCALE = 0.85;
export const MAX_INTERFACE_SCALE = 1.2;
export const INTERFACE_SCALE_STEP = 0.05;
export const LIGHT_INTENSITY_STOPS = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100] as const;
export const DEFAULT_LIGHT_INTENSITY = 50;

export type LightIntensity = number;
export type RosterPresentationMode = 'auto' | 'fit' | 'detailed';
export type DesktopNavigationMode = 'launcher' | 'rail';

export type StanzaPreferences = AppearanceOptions & {
  lanyardEnabled: boolean;
  interfaceScale: number;
  fontScale: number;
  fontProfile: FontProfileId;
  lightIntensity: LightIntensity;
  mobileShortcuts: string[];
  desktopRailOrder: string[];
  pinnedQuickActionIds: string[];
  pinnedQuickActionsCustomised: boolean;
  recentCommandIds: string[];
  moduleUsage: ModuleUsage;
  rosterPresentationMode: RosterPresentationMode;
  desktopNavigationMode: DesktopNavigationMode;
  backgroundPreset: BackgroundPresetId;
  customAccent: string;
  customTheme: CustomThemeConfig;
  tutorialsEnabled: boolean;
  tutorialsAutoStart: boolean;
  completedTutorials: Record<string, number>;
  dismissedTutorials: Record<string, number>;
};

const DEFAULT_PREFERENCES: StanzaPreferences = {
  backgroundStyle:'topographic', backgroundIntensity:'normal', themeTransition:'subtle',
  lanyardEnabled: true,
  interfaceScale: 1,
  fontScale: 1,
  fontProfile: 'modern',
  lightIntensity: DEFAULT_LIGHT_INTENSITY,
  mobileShortcuts: ['geofence', 'roster', 'feed', 'profile'],
  desktopRailOrder: [],
  pinnedQuickActionIds: [],
  pinnedQuickActionsCustomised: false,
  recentCommandIds: [],
  moduleUsage: {},
  rosterPresentationMode: 'auto',
  desktopNavigationMode: 'launcher',
  backgroundPreset: 'emerald',
  customAccent: DEFAULT_CUSTOM_ACCENT,
  customTheme: { ...DEFAULT_CUSTOM_THEME },
  tutorialsEnabled: true,
  tutorialsAutoStart: true,
  completedTutorials: {},
  dismissedTutorials: {},
};

export function clampLightIntensity(value: unknown): LightIntensity {
  if (typeof value !== 'number' || !Number.isFinite(value)) return DEFAULT_LIGHT_INTENSITY;
  return Math.min(100, Math.max(0, Math.round(value)));
}

export function resolveLightIntensityStop(value: LightIntensity) {
  const normalized = clampLightIntensity(value);
  return LIGHT_INTENSITY_STOPS.reduce((nearest, stop) => (
    Math.abs(stop - normalized) < Math.abs(nearest - normalized) ? stop : nearest
  ), LIGHT_INTENSITY_STOPS[0]);
}

function readLightIntensity(value: unknown): LightIntensity {
  if (value === 'bright') return 15;
  if (value === 'balanced') return 50;
  if (value === 'deep') return 85;
  return clampLightIntensity(value);
}

const clampScale = (value: number) => Math.min(
  MAX_INTERFACE_SCALE,
  Math.max(MIN_INTERFACE_SCALE, Math.round(value * 100) / 100),
);

export function readStanzaPreferences(rawValue?: string | null): StanzaPreferences {
  try {
    const stored = rawValue === undefined
      ? (typeof window === 'undefined' ? null : window.localStorage.getItem(STANZA_PREFERENCES_KEY))
      : rawValue;
    if (!stored) return DEFAULT_PREFERENCES;

    const parsed = JSON.parse(stored) as Partial<StanzaPreferences>;
    const customTheme = normaliseCustomTheme(parsed.customTheme, parsed.customAccent);
    const tutorials = readTutorialProgress(parsed);
    return {
      backgroundStyle:normaliseBackgroundStyle(parsed.backgroundStyle),
      backgroundIntensity:normaliseBackgroundIntensity(parsed.backgroundIntensity),
      themeTransition:normaliseThemeTransition(parsed.themeTransition),
      lanyardEnabled: typeof parsed.lanyardEnabled === 'boolean'
        ? parsed.lanyardEnabled
        : DEFAULT_PREFERENCES.lanyardEnabled,
      interfaceScale: typeof parsed.interfaceScale === 'number' && Number.isFinite(parsed.interfaceScale)
        ? clampScale(parsed.interfaceScale)
        : DEFAULT_PREFERENCES.interfaceScale,
      fontScale: normaliseFontScale(parsed.fontScale),
      fontProfile: normaliseFontProfile(parsed.fontProfile),
      lightIntensity: readLightIntensity(parsed.lightIntensity),
      mobileShortcuts: Array.isArray(parsed.mobileShortcuts)
        ? [...new Set(parsed.mobileShortcuts.filter((value): value is string => typeof value === 'string'))].slice(0, 20)
        : DEFAULT_PREFERENCES.mobileShortcuts,
      desktopRailOrder: Array.isArray(parsed.desktopRailOrder)
        ? [...new Set(parsed.desktopRailOrder.filter((value): value is string => typeof value === 'string'))].slice(0, 30)
        : DEFAULT_PREFERENCES.desktopRailOrder,
      pinnedQuickActionIds: Array.isArray(parsed.pinnedQuickActionIds)
        ? [...new Set(parsed.pinnedQuickActionIds.filter((value): value is string => typeof value === 'string' && value.length <= 120))].slice(0, 6)
        : DEFAULT_PREFERENCES.pinnedQuickActionIds,
      pinnedQuickActionsCustomised: parsed.pinnedQuickActionsCustomised === true,
      recentCommandIds: Array.isArray(parsed.recentCommandIds)
        ? [...new Set(parsed.recentCommandIds.filter((value): value is string => typeof value === 'string' && value.length <= 120))].slice(0, 6)
        : DEFAULT_PREFERENCES.recentCommandIds,
      moduleUsage: normaliseModuleUsage(parsed.moduleUsage),
      rosterPresentationMode: parsed.rosterPresentationMode === 'fit' || parsed.rosterPresentationMode === 'detailed'
        ? parsed.rosterPresentationMode
        : 'auto',
      desktopNavigationMode: parsed.desktopNavigationMode === 'rail'
        ? 'rail'
        : 'launcher',
      backgroundPreset: normaliseBackgroundPreset(parsed.backgroundPreset),
      customAccent: customTheme.accent,
      customTheme,
      ...tutorials,
    };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

export function applyInterfaceScale(interfaceScale: number) {
  if (typeof document === 'undefined') return;
  document.documentElement.style.setProperty('--stanza-ui-scale', String(clampScale(interfaceScale)));
}

export function applyLightIntensity(lightIntensity: LightIntensity) {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.lightIntensity = String(resolveLightIntensityStop(lightIntensity));
}

export function initializeStanzaPreferences() {
  const preferences = readStanzaPreferences();
  applyAppearanceOptions(preferences);
  applyFontScale(preferences.fontScale);
  applyFontProfile(preferences.fontProfile);
  applyInterfaceScale(preferences.interfaceScale);
  applyLightIntensity(preferences.lightIntensity);
  applyCustomAccent(preferences.customTheme);
  applyBackgroundPreset(preferences.backgroundPreset);
  return preferences;
}

type StanzaPreferencesContextValue = StanzaPreferences & {
  themeLibrary: ThemeLibrary|null;
  appearanceStorageError: boolean;
  appearanceOwner: string|null;
  refreshAppliedAppearance: ()=>void;
  bindAppearanceOwner: (owner:{tenantId:string;id:string}|null)=>void;
  selectSavedTheme: (id:string)=>boolean;
  createSavedTheme: (name:string,config:CustomThemeConfig)=>boolean;
  saveSavedTheme: (name:string,config:CustomThemeConfig,revision:number)=>boolean;
  deleteSavedTheme: (id:string)=>boolean;

  setAppearanceOptions: (next:Partial<AppearanceOptions>)=>void;
  setLanyardEnabled: (enabled: boolean) => void;
  setInterfaceScale: (scale: number) => void;
  setFontScale: (scale: number) => void;
  setFontProfile: (profile: FontProfileId) => void;
  resetInterfaceScale: () => void;
  setLightIntensity: (intensity: number) => void;
  setMobileShortcuts: (shortcuts: string[]) => void;
  setDesktopRailOrder: (order: string[]) => void;
  setPinnedQuickActionIds: (commandIds: string[]) => void;
  resetPinnedQuickActions: () => void;
  setRecentCommandIds: (commandIds: string[]) => void;
  setModuleUsage: (moduleUsage: ModuleUsage) => void;
  resetModuleUsage: () => void;
  setRosterPresentationMode: (mode: RosterPresentationMode) => void;
  setDesktopNavigationMode: (mode: DesktopNavigationMode) => void;
  setBackgroundPreset: (preset: BackgroundPresetId) => void;
  setCustomAccent: (accent: string) => void;
  setCustomTheme: (config: CustomThemeConfig) => void;
  lanyardPreview: CustomThemeConfig["lanyardStyle"] | null;
  setLanyardPreview: (style: CustomThemeConfig["lanyardStyle"] | null) => void;
  updateTutorialProgress: (next: Partial<TutorialProgress>) => void;
};

// Palette libraries retain their existing format. These additional appearance controls
// use the same verified tenant/account scope, independently of navigation/business state.
const ACCOUNT_APPEARANCE_FIELDS = ['backgroundStyle','backgroundIntensity','themeTransition','fontScale','fontProfile','interfaceScale','lightIntensity','lanyardEnabled'] as const;
function appearanceSettings(value: Partial<StanzaPreferences>) {
  return Object.fromEntries(ACCOUNT_APPEARANCE_FIELDS.filter(key=>value[key]!==undefined).map(key=>[key,value[key]]));
}
const StanzaPreferencesContext = createContext<StanzaPreferencesContextValue | null>(null);

export function StanzaPreferencesProvider({ children }: { children: ReactNode }) {
  const [preferences, setPreferences] = useState<StanzaPreferences>(readStanzaPreferences);
  const preferencesRef=useRef(preferences);preferencesRef.current=preferences;
  const [themeLibrary,setThemeLibrary]=useState<ThemeLibrary|null>(null);
  const [appearanceStorageError,setAppearanceStorageError]=useState(false);
  const libraryRef=useRef<ThemeLibrary|null>(null),ownerRef=useRef<string|null>(null);
  const [appearanceOwner,setAppearanceOwner]=useState<string|null>(null);
  const settingsReadable=useRef(true);
  // Mode lives in the existing ThemeProvider; refresh the same browser snapshot after it paints.
  const refreshAppliedAppearance=useCallback(()=>setPreferences(current=>({...current})),[]);
  const publishLibrary=useCallback((library:ThemeLibrary|null,settings:Partial<StanzaPreferences>={})=>{
    libraryRef.current=library;setThemeLibrary(library);
    // Releasing an account on logout leaves every active appearance property intact.
    if(library)setPreferences(current=>({...current,...settings,...libraryAppearance(library),customAccent:libraryAppearance(library).customTheme.accent}));
  },[]);
  const bindAppearanceOwner=useCallback((owner:{tenantId:string;id:string}|null)=>{
    const key=owner?appearanceStorageKey(owner.tenantId,owner.id):null;
    if(key===ownerRef.current)return;
    ownerRef.current=key;setAppearanceOwner(key);settingsReadable.current=true;setAppearanceStorageError(false);
    if(!key){publishLibrary(null);return}
    let settings:Partial<StanzaPreferences>={};
    try {
      const raw=localStorage.getItem(key+'.settings');
      if(raw)settings=appearanceSettings(readStanzaPreferences(JSON.stringify({...preferencesRef.current,...appearanceSettings(JSON.parse(raw))})));
    } catch {settingsReadable.current=false;setAppearanceStorageError(true)}
    try{
      const raw=localStorage.getItem(key),claim=localStorage.getItem(STANZA_PREFERENCES_KEY+'.appearance.legacy-owner');
      // Accounts without a library adopt the current valid appearance, without a reset.
      const library=readThemeLibrary(raw,preferencesRef.current);
      try {
        if(!claim)localStorage.setItem(STANZA_PREFERENCES_KEY+'.appearance.legacy-owner',key);
        if(!raw)localStorage.setItem(key,JSON.stringify(library));
      } catch {setAppearanceStorageError(true)}
      publishLibrary(library,settings);
    }catch{
      // Unreadable saved data remains untouched; keep the successfully applied palette.
      setAppearanceStorageError(true);publishLibrary(null);
    }
  },[publishLibrary]);
  const changeThemeLibrary=useCallback((change:(library:ThemeLibrary)=>ThemeLibrary|null)=>{
    const key=ownerRef.current,library=libraryRef.current;if(!key||!library)return false;
    try{
      const raw=localStorage.getItem(key);
      if(raw){
        const persisted=JSON.parse(raw);
        if(persisted.version!==1||persisted.revision!==library.revision){publishLibrary(readThemeLibrary(raw));setAppearanceStorageError(true);return false}
      }
      const next=change(library);if(!next)return false;
      next.revision=library.revision+1;
      localStorage.setItem(key,JSON.stringify(next));
      setAppearanceStorageError(false);publishLibrary(next);return true;
    }catch{setAppearanceStorageError(true);return false}
  },[publishLibrary]);
  const selectSavedTheme=useCallback((id:string)=>changeThemeLibrary(library=>{
    if(!library.presets.some(p=>'custom:'+p.id===id)&&(id==='custom'||normaliseBackgroundPreset(id)!==id))return null;
    return {...library,selected:id};
  }),[changeThemeLibrary]);
  const createSavedTheme=useCallback((name:string,config:CustomThemeConfig)=>changeThemeLibrary(library=>{
    const id=crypto.randomUUID();
    return {...library,selected:'custom:'+id,presets:[...library.presets,{id,name:name.trim().slice(0,80)||'Custom',revision:1,config:normaliseCustomTheme(config)}]};
  }),[changeThemeLibrary]);
  const saveSavedTheme=useCallback((name:string,config:CustomThemeConfig,revision:number)=>changeThemeLibrary(library=>{
    const active=activeSavedTheme(library);
    if(!active||active.revision!==revision||!name.trim())return null;
    return {...library,presets:library.presets.map(p=>p.id===active.id?{...p,name:name.trim().slice(0,80),config:normaliseCustomTheme(config),revision:p.revision+1}:p)};
  }),[changeThemeLibrary]);
  const deleteSavedTheme=useCallback((id:string)=>changeThemeLibrary(library=>({...library,
    selected:library.selected==='custom:'+id?'emerald':library.selected,presets:library.presets.filter(p=>p.id!==id),
  })),[changeThemeLibrary]);


  useLayoutEffect(() => {
    // Owner binding can occur in a parent's layout effect; never publish a stale render.
    if(appearanceOwner!==ownerRef.current)return;
    applyAppearanceOptions(preferences);
    applyInterfaceScale(preferences.interfaceScale);
    applyFontScale(preferences.fontScale);
    applyFontProfile(preferences.fontProfile);
    applyLightIntensity(preferences.lightIntensity);
    applyCustomAccent(preferences.customTheme);
    applyBackgroundPreset(preferences.backgroundPreset);
    // The established browser record is the last applied appearance, not an anonymous snapshot.
    try {
      const variables=Object.fromEntries(Array.from(document.documentElement.style).filter(name=>name.startsWith('--stanza-custom-')).map(name=>[name,document.documentElement.style.getPropertyValue(name)]));
      const css=getComputedStyle(document.documentElement),background=css.getPropertyValue('--stanza-page-bg').trim(),text=css.getPropertyValue('--stanza-text-primary').trim();
      document.documentElement.style.setProperty('--stanza-startup-background',background);
      document.documentElement.style.setProperty('--stanza-startup-text',text);
      const serialized=JSON.stringify({...preferences,appearanceBootstrap:{source:JSON.stringify(preferences.customTheme),variables,background,text}});
      if(localStorage.getItem(STANZA_PREFERENCES_KEY)!==serialized)localStorage.setItem(STANZA_PREFERENCES_KEY,serialized);
    } catch { /* The active appearance remains usable when storage is unavailable. */ }
    if(appearanceOwner&&settingsReadable.current){
      try {
        const serialized=JSON.stringify(appearanceSettings(preferences));
        if(localStorage.getItem(appearanceOwner+'.settings')!==serialized)localStorage.setItem(appearanceOwner+'.settings',serialized);
      } catch {setAppearanceStorageError(true)}
    }
  }, [preferences,appearanceOwner]);

  useEffect(() => {
    const syncPreferences = (event: StorageEvent) => {
      if(event.key===ownerRef.current){
        publishLibrary(readThemeLibrary(event.newValue));return;
      }
      if(ownerRef.current&&event.key===ownerRef.current+'.settings'){
        try{const next=readStanzaPreferences(JSON.stringify({...preferencesRef.current,...appearanceSettings(JSON.parse(event.newValue||'{}'))}));setPreferences(next)}catch{setAppearanceStorageError(true)}
        return;
      }
      if (event.key !== STANZA_PREFERENCES_KEY) return;
      const shared = readStanzaPreferences(event.newValue);
      const nextPreferences=ownerRef.current?{...shared,...appearanceSettings(preferencesRef.current),backgroundPreset:preferencesRef.current.backgroundPreset,customTheme:preferencesRef.current.customTheme,customAccent:preferencesRef.current.customAccent}:shared;
      // Other signed-in accounts can update the browser's last-used record without
      // repainting this account or causing a cross-tab persistence loop.
      if(JSON.stringify(nextPreferences)!==JSON.stringify(preferencesRef.current))setPreferences(nextPreferences);
    };

    window.addEventListener('storage', syncPreferences);
    return () => window.removeEventListener('storage', syncPreferences);
  }, [publishLibrary]);

  const setAppearanceOptions = useCallback((next:Partial<AppearanceOptions>)=>setPreferences(current=>({...current,
   backgroundStyle:next.backgroundStyle===undefined?current.backgroundStyle:normaliseBackgroundStyle(next.backgroundStyle),
   backgroundIntensity:next.backgroundIntensity===undefined?current.backgroundIntensity:normaliseBackgroundIntensity(next.backgroundIntensity),
   themeTransition:next.themeTransition===undefined?current.themeTransition:normaliseThemeTransition(next.themeTransition),
  })),[]);
  const setLanyardEnabled = useCallback((enabled: boolean) => {
    setPreferences((current) => ({ ...current, lanyardEnabled: enabled }));
  }, []);

  const setInterfaceScale = useCallback((scale: number) => {
    setPreferences((current) => ({ ...current, interfaceScale: clampScale(scale) }));
  }, []);

  const setFontScale = useCallback((scale: number) => {
    setPreferences(current => ({ ...current, fontScale: normaliseFontScale(scale) }));
  }, []);

  const setFontProfile = useCallback((profile: FontProfileId) => {
    setPreferences(current => ({ ...current, fontProfile: normaliseFontProfile(profile) }));
  }, []);

  const resetInterfaceScale = useCallback(() => setInterfaceScale(1), [setInterfaceScale]);

  const setLightIntensity = useCallback((lightIntensity: number) => {
    setPreferences((current) => ({ ...current, lightIntensity: clampLightIntensity(lightIntensity) }));
  }, []);
  const setMobileShortcuts = useCallback((mobileShortcuts: string[]) => {
    const next = [...new Set(mobileShortcuts)].slice(0, 20);
    setPreferences((current) => current.mobileShortcuts.length === next.length
      && current.mobileShortcuts.every((value, index) => value === next[index])
      ? current
      : { ...current, mobileShortcuts: next });
  }, []);
  const setDesktopRailOrder = useCallback((desktopRailOrder: string[]) => {
    setPreferences((current) => ({ ...current, desktopRailOrder: [...new Set(desktopRailOrder)].slice(0, 30) }));
  }, []);
  const setPinnedQuickActionIds = useCallback((pinnedQuickActionIds: string[]) => {
    const next = [...new Set(pinnedQuickActionIds.filter((value) => typeof value === 'string' && value.length <= 120))].slice(0, 6);
    setPreferences((current) => current.pinnedQuickActionsCustomised
      && current.pinnedQuickActionIds.length === next.length
      && current.pinnedQuickActionIds.every((value, index) => value === next[index])
      ? current
      : { ...current, pinnedQuickActionIds: next, pinnedQuickActionsCustomised: true });
  }, []);
  const resetPinnedQuickActions = useCallback(() => {
    setPreferences((current) => ({
      ...current,
      pinnedQuickActionIds: [],
      pinnedQuickActionsCustomised: false,
    }));
  }, []);
  const setRecentCommandIds = useCallback((recentCommandIds: string[]) => {
    setPreferences((current) => ({
      ...current,
      recentCommandIds: [...new Set(recentCommandIds.filter((value) => typeof value === 'string' && value.length <= 120))].slice(0, 6),
    }));
  }, []);
  const setModuleUsage = useCallback((moduleUsage: ModuleUsage) => {
    setPreferences((current) => ({
      ...current,
      moduleUsage: normaliseModuleUsage(moduleUsage),
    }));
  }, []);
  const resetModuleUsage = useCallback(() => {
    setPreferences((current) => ({ ...current, moduleUsage: {} }));
  }, []);
  const setRosterPresentationMode = useCallback((rosterPresentationMode: RosterPresentationMode) => {
    setPreferences((current) => ({ ...current, rosterPresentationMode }));
  }, []);
  const setDesktopNavigationMode = useCallback((desktopNavigationMode: DesktopNavigationMode) => {
    setPreferences((current) => ({ ...current, desktopNavigationMode }));
  }, []);
  const setBackgroundPreset = useCallback((backgroundPreset: BackgroundPresetId) => {
    if(ownerRef.current){
      if(backgroundPreset==='custom'){
        const saved=libraryRef.current?.presets[0];
        if(saved)selectSavedTheme('custom:'+saved.id);else createSavedTheme('Custom',normaliseCustomTheme(DEFAULT_CUSTOM_THEME));
      }else selectSavedTheme(backgroundPreset);
      return;
    }
    setPreferences((current) => ({ ...current, backgroundPreset: normaliseBackgroundPreset(backgroundPreset) }));
  }, [selectSavedTheme,createSavedTheme]);
  const setCustomAccent = useCallback((value: string) => {
    const customAccent = normaliseCustomAccent(value);
    if (customAccent) setPreferences((current) => current.customAccent === customAccent ? current : {
      ...current, customAccent, customTheme: { ...current.customTheme, accent: customAccent },
    });
  }, []);
  const setCustomTheme = useCallback((value: CustomThemeConfig) => {
    const customTheme = normaliseCustomTheme(value);
    if(ownerRef.current){const active=libraryRef.current&&activeSavedTheme(libraryRef.current);if(active)saveSavedTheme(active.name,customTheme,active.revision);return}
    // Also flush synchronously for pagehide/editor teardown, before React effects.
    try {
      const stored=preferencesRef.current;
      window.localStorage.setItem(STANZA_PREFERENCES_KEY,JSON.stringify({...stored,customTheme,customAccent:customTheme.accent}));
    } catch { /* Preview remains usable if storage is unavailable. */ }
    setPreferences((current) => ({ ...current, customTheme, customAccent: customTheme.accent }));
  }, [saveSavedTheme]);
  const updateTutorialProgress = useCallback((next: Partial<TutorialProgress>) => {
    setPreferences((current) => ({
      ...current,
      ...readTutorialProgress({ ...current, ...next }),
    }));
  }, []);

  const [lanyardPreview, setLanyardPreview] = useState<CustomThemeConfig["lanyardStyle"] | null>(null);
  const value = useMemo<StanzaPreferencesContextValue>(() => ({
    ...preferences,
    themeLibrary,appearanceStorageError,appearanceOwner,refreshAppliedAppearance,bindAppearanceOwner,selectSavedTheme,createSavedTheme,saveSavedTheme,deleteSavedTheme,
    setAppearanceOptions,
    lanyardPreview, setLanyardPreview,
    setLanyardEnabled,
    setFontScale,
    setFontProfile,
    setInterfaceScale,
    resetInterfaceScale,
    setLightIntensity,
    setMobileShortcuts,
    setDesktopRailOrder,
    setPinnedQuickActionIds,
    resetPinnedQuickActions,
    setRecentCommandIds,
    setModuleUsage,
    resetModuleUsage,
    setRosterPresentationMode,
    setDesktopNavigationMode,
    setBackgroundPreset,
    setCustomAccent,
    setCustomTheme,
    updateTutorialProgress,
  }), [preferences,appearanceOwner,themeLibrary,appearanceStorageError,refreshAppliedAppearance,bindAppearanceOwner,selectSavedTheme,createSavedTheme,saveSavedTheme,deleteSavedTheme, setAppearanceOptions, setFontProfile, setFontScale, lanyardPreview, setCustomTheme, setCustomAccent, resetInterfaceScale, resetModuleUsage, resetPinnedQuickActions, setBackgroundPreset, setDesktopNavigationMode, setDesktopRailOrder, setInterfaceScale, setLanyardEnabled, setLightIntensity, setMobileShortcuts, setModuleUsage, setPinnedQuickActionIds, setRecentCommandIds, setRosterPresentationMode, updateTutorialProgress]);

  return <StanzaPreferencesContext.Provider value={value}>{children}
    {preferences.backgroundPreset === 'custom' && hasCustomCursor(preferences.customTheme)
      && <CustomCursorEffect config={preferences.customTheme} />}
  </StanzaPreferencesContext.Provider>;
}

export function useStanzaPreferences() {
  const context = useContext(StanzaPreferencesContext);
  if (!context) throw new Error('useStanzaPreferences must be used within StanzaPreferencesProvider.');
  return context;
}
