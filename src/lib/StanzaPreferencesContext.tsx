import {activeSavedTheme,appearanceStorageKey,emptyThemeLibrary,libraryAppearance,readThemeLibrary,type ThemeLibrary} from './custom-theme-presets';
import {applyAppearanceOptions,normaliseBackgroundStyle,normaliseBackgroundIntensity,normaliseThemeTransition,type AppearanceOptions} from './appearance-options';
import { applyFontScale, normaliseFontScale, applyFontProfile, normaliseFontProfile, type FontProfileId } from './typography';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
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

const StanzaPreferencesContext = createContext<StanzaPreferencesContextValue | null>(null);

export function StanzaPreferencesProvider({ children }: { children: ReactNode }) {
  const [preferences, setPreferences] = useState<StanzaPreferences>(readStanzaPreferences);
  const preferencesRef=useRef(preferences);preferencesRef.current=preferences;
  const [themeLibrary,setThemeLibrary]=useState<ThemeLibrary|null>(null);
  const [appearanceStorageError,setAppearanceStorageError]=useState(false);
  const libraryRef=useRef<ThemeLibrary|null>(null),ownerRef=useRef<string|null>(null),scopedAppearance=useRef(false);
  const legacyAppearance=useRef({backgroundPreset:preferences.backgroundPreset,customTheme:preferences.customTheme,customAccent:preferences.customAccent});
  const publishLibrary=useCallback((library:ThemeLibrary|null)=>{
    libraryRef.current=library;setThemeLibrary(library);
    const appearance=library?libraryAppearance(library):{backgroundPreset:'emerald' as const,customTheme:normaliseCustomTheme(DEFAULT_CUSTOM_THEME)};
    setPreferences(current=>({...current,...appearance,customAccent:appearance.customTheme.accent}));
  },[]);
  const bindAppearanceOwner=useCallback((owner:{tenantId:string;id:string}|null)=>{
    const key=owner?appearanceStorageKey(owner.tenantId,owner.id):null;
    if(key===ownerRef.current)return;
    ownerRef.current=key;if(key)scopedAppearance.current=true;setAppearanceStorageError(false);
    if(!key){publishLibrary(null);return}
    try{
      const raw=localStorage.getItem(key),claim=localStorage.getItem(STANZA_PREFERENCES_KEY+'.appearance.legacy-owner');
      const library=readThemeLibrary(raw,!claim||claim===key?legacyAppearance.current:undefined);
      // Keep unreadable/unsupported data intact for recovery, rather than overwriting on load.
      if(!claim)localStorage.setItem(STANZA_PREFERENCES_KEY+'.appearance.legacy-owner',key);
      if(!raw)localStorage.setItem(key,JSON.stringify(library));
      publishLibrary(library);
    }catch{setAppearanceStorageError(true);publishLibrary(emptyThemeLibrary())}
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


  useEffect(()=>applyAppearanceOptions(preferences),[preferences.backgroundStyle,preferences.backgroundIntensity,preferences.themeTransition]);
  useEffect(() => {
    applyInterfaceScale(preferences.interfaceScale);
  }, [preferences.interfaceScale]);
  useEffect(() => applyFontScale(preferences.fontScale), [preferences.fontScale]);
  useEffect(() => applyFontProfile(preferences.fontProfile), [preferences.fontProfile]);
  useEffect(() => applyLightIntensity(preferences.lightIntensity), [preferences.lightIntensity]);
  useEffect(() => applyBackgroundPreset(preferences.backgroundPreset), [preferences.backgroundPreset]);
  useEffect(() => { applyCustomAccent(preferences.customTheme); }, [preferences.customTheme]);
  useEffect(() => {
    try {
      const serialized=JSON.stringify(ownerRef.current||scopedAppearance.current?{...preferences,...legacyAppearance.current}:preferences);
      if(window.localStorage.getItem(STANZA_PREFERENCES_KEY)!==serialized) window.localStorage.setItem(STANZA_PREFERENCES_KEY, serialized);
    } catch {
      // Preferences remain usable for this session when storage is unavailable.
    }
  }, [preferences]);

  useEffect(() => {
    const syncPreferences = (event: StorageEvent) => {
      if(event.key===ownerRef.current){
        publishLibrary(readThemeLibrary(event.newValue));return;
      }
      if (event.key !== STANZA_PREFERENCES_KEY) return;
      const shared = readStanzaPreferences(event.newValue);
      legacyAppearance.current={backgroundPreset:shared.backgroundPreset,customTheme:shared.customTheme,customAccent:shared.customAccent};
      const nextPreferences=ownerRef.current||scopedAppearance.current?{...shared,backgroundPreset:preferencesRef.current.backgroundPreset,customTheme:preferencesRef.current.customTheme,customAccent:preferencesRef.current.customAccent}:shared;
      applyAppearanceOptions(nextPreferences);
      applyFontScale(nextPreferences.fontScale);
      applyFontProfile(nextPreferences.fontProfile);
      applyInterfaceScale(nextPreferences.interfaceScale);
      applyLightIntensity(nextPreferences.lightIntensity);
      applyBackgroundPreset(nextPreferences.backgroundPreset);
      applyCustomAccent(nextPreferences.customTheme);
      setPreferences(nextPreferences);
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
    themeLibrary,appearanceStorageError,bindAppearanceOwner,selectSavedTheme,createSavedTheme,saveSavedTheme,deleteSavedTheme,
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
  }), [preferences,themeLibrary,appearanceStorageError,bindAppearanceOwner,selectSavedTheme,createSavedTheme,saveSavedTheme,deleteSavedTheme, setAppearanceOptions, setFontProfile, setFontScale, lanyardPreview, setCustomTheme, setCustomAccent, resetInterfaceScale, resetModuleUsage, resetPinnedQuickActions, setBackgroundPreset, setDesktopNavigationMode, setDesktopRailOrder, setInterfaceScale, setLanyardEnabled, setLightIntensity, setMobileShortcuts, setModuleUsage, setPinnedQuickActionIds, setRecentCommandIds, setRosterPresentationMode, updateTutorialProgress]);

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
