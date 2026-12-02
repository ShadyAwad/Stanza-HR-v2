import {BACKGROUND_PRESET_IDS,type BackgroundPresetId} from './background-presets';
import {DEFAULT_CUSTOM_THEME,deriveCustomTheme,normaliseCustomTheme,type CustomThemeConfig} from './custom-theme';

export type SavedTheme={id:string;name:string;revision:number;config:CustomThemeConfig};
export type ThemeLibrary={version:1;revision:number;selected:string;presets:SavedTheme[]};
export const emptyThemeLibrary=():ThemeLibrary=>({version:1,revision:0,selected:'emerald',presets:[]});
export const appearanceStorageKey=(tenantId:string,employeeId:string)=>'stanza.preferences.v1.appearance.'+encodeURIComponent(tenantId)+':'+encodeURIComponent(employeeId);
export function readThemeLibrary(raw:string|null,legacy?:{backgroundPreset:BackgroundPresetId;customTheme:CustomThemeConfig}):ThemeLibrary{
 try{
  if(raw){
   const data=JSON.parse(raw);if(data.version!==1||!Array.isArray(data.presets))return emptyThemeLibrary();
   const ids=new Set<string>();
   const presets:SavedTheme[]=data.presets.flatMap((p:unknown)=>{
    if(!p||typeof p!=='object')return [];const item=p as SavedTheme;
    if(typeof item.id!=='string'||!/^[a-zA-Z0-9_-]{1,100}$/.test(item.id)||ids.has(item.id))return [];
    ids.add(item.id);return [{id:item.id,name:typeof item.name==='string'&&item.name.trim()?item.name.trim().slice(0,80):'Custom',
     revision:Number.isSafeInteger(item.revision)&&item.revision>0?item.revision:1,config:normaliseCustomTheme(item.config)}];
   });
   const selected=BACKGROUND_PRESET_IDS.includes(data.selected)||presets.some(p=>'custom:'+p.id===data.selected)?data.selected:'emerald';
   return {version:1,revision:Number.isSafeInteger(data.revision)&&data.revision>=0?data.revision:0,selected,presets};
  }
 }catch{return emptyThemeLibrary()}
 if(!legacy)return emptyThemeLibrary();
 return {version:1,revision:0,selected:legacy.backgroundPreset==='custom'?'custom:legacy-custom':legacy.backgroundPreset,
  presets:[{id:'legacy-custom',name:'Custom',revision:1,config:normaliseCustomTheme(legacy.customTheme)}]};
}
export const activeSavedTheme=(library:ThemeLibrary)=>library.presets.find(p=>'custom:'+p.id===library.selected);
export function libraryAppearance(library:ThemeLibrary){
 const active=activeSavedTheme(library);
 return {backgroundPreset:(active?'custom':library.selected) as BackgroundPresetId,customTheme:active?.config??library.presets[0]?.config??normaliseCustomTheme(DEFAULT_CUSTOM_THEME)};
}
/** Capture only the existing palette token allowlist, in both modes, without a painted intermediate frame. */
export function duplicateBuiltinAppearance(source:BackgroundPresetId):CustomThemeConfig{
 const root=document.documentElement,oldPreset=root.dataset.backgroundPreset,oldMode=root.dataset.theme,wasDark=root.classList.contains('dark');
 const fallback=deriveCustomTheme(DEFAULT_CUSTOM_THEME,'dark').tokens;
 const tokens:{light:Record<string,string>;dark:Record<string,string>}={light:{},dark:{}};
 let accent='#10B981';
 try{
  root.dataset.backgroundPreset=source;
  for(const mode of ['light','dark'] as const){
   root.dataset.theme=mode;root.classList.toggle('dark',mode==='dark');
   const css=getComputedStyle(root);
   for(const key of Object.keys(fallback)){const value=css.getPropertyValue('--stanza-'+key).trim();tokens[mode][key]=value;}
   if(mode===(oldMode==='light'?'light':'dark'))accent=css.getPropertyValue('--stanza-accent').trim();
  }
 }finally{
  if(oldPreset===undefined)delete root.dataset.backgroundPreset;else root.dataset.backgroundPreset=oldPreset;
  if(oldMode===undefined)delete root.dataset.theme;else root.dataset.theme=oldMode;
  root.classList.toggle('dark',wasDark);
 }
 const color=accent.match(/^#([a-f\d]{6})$/i)?accent:'#10B981';
 return normaliseCustomTheme({...DEFAULT_CUSTOM_THEME,accent:color,foundation:{source,accent:color,tokens}});
}
