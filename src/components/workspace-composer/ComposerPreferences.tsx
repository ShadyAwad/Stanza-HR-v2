import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { AuthUser } from '../../auth/auth-contract';
import { readPreferences, reduceComposer, storageKey, legacyStorageKey, type ComposerAction, type ComposerPreferences } from './workspace-model';
import { demoWorkspace } from './demo-workspace';
const Context=createContext<{state:ComposerPreferences;dispatch:(action:ComposerAction)=>void;saveError:boolean;firstUseDemo:boolean;editingId:string|null;setEditingId:(id:string|null)=>void}|null>(null);
export function ComposerPreferencesProvider({user,children}:{user:AuthUser;children:ReactNode}) {
 const key=storageKey(user.tenantId,user.id);
 return <ScopedProvider key={key} storage={key} user={user}>{children}</ScopedProvider>;
}
function ScopedProvider({storage,user,children}:{storage:string;user:AuthUser;children:ReactNode}){
 const [initial]=useState(()=>{
  try{
   const saved=localStorage.getItem(storage);
   if(saved!==null)return {state:readPreferences(saved),firstUseDemo:false,needsSave:false};
   const legacy=localStorage.getItem(legacyStorageKey(user.tenantId,user.id));
   if(legacy!==null){
    const migrated=readPreferences(legacy);
    return {state:migrated,firstUseDemo:false,needsSave:true};
   }
   const preset=demoWorkspace(user);
   if(preset)return {state:preset,firstUseDemo:true,needsSave:true};
   return {state:readPreferences(null),firstUseDemo:false,needsSave:false};
  }catch{return {state:readPreferences(null),firstUseDemo:false,needsSave:false,storageUnavailable:true};}
 });

 const [state,setState]=useState(initial.state);
 const firstUseDemo=initial.firstUseDemo;
 const current=useRef(state);const [saveError,setSaveError]=useState('storageUnavailable' in initial);
 // Keep initialization pure: development StrictMode evaluates it twice.
 useEffect(()=>{
  if(!initial.needsSave)return;
  try{if(localStorage.getItem(storage)===null)localStorage.setItem(storage,JSON.stringify(initial.state));}
  catch{setSaveError(true);}
 },[initial,storage]);
 // Ephemeral editing intent survives module unmounts, but never crosses account/logout.
 const [editingId,setEditingId]=useState<string|null>(null);
 const dispatch=useCallback((action:ComposerAction)=>{
  const next=reduceComposer(current.current,action);const serialized=JSON.stringify(next);
  if(serialized.length>200_000){setSaveError(true);return;}
  current.current=next;setState(next);
  try{localStorage.setItem(storage,serialized);setSaveError(false);}catch{setSaveError(true);}
 },[storage]);
 useEffect(()=>{const sync=(event:StorageEvent)=>{if(event.storageArea===localStorage&&(event.key===storage||event.key===null)){const next=readPreferences(event.newValue);current.current=next;setState(next);}};window.addEventListener('storage',sync);return()=>window.removeEventListener('storage',sync);},[storage]);
 const value=useMemo(()=>({state,dispatch,saveError,firstUseDemo,editingId,setEditingId}),[state,dispatch,saveError,firstUseDemo,editingId]);
 return <Context.Provider value={value}>{children}</Context.Provider>;
}
export function useComposerPreferences(){const value=useContext(Context);if(!value)throw new Error('Composer preferences provider missing');return value;}
