import { useEffect, useRef, useState } from 'react';
import { apiFetch, apiUrl } from '../../lib/api';
import { readApiJson } from '../../lib/api-response';
export type WidgetResult={data?:any;error?:string};
/** One request per endpoint/identity/refresh; new visible cards retain completed reads. */
export function useWidgetData(paths:string[],identity:string,refresh:number){
 const signature=JSON.stringify([...new Set(paths)].sort()),key=JSON.stringify([identity,refresh]);
 const [snapshot,setSnapshot]=useState<{key:string;values:Record<string,WidgetResult>}>({key:'',values:{}});
 const owner=useRef<{key:string;controller:AbortController;requested:Set<string>}|null>(null);
 useEffect(()=>{
  const current={key,controller:new AbortController(),requested:new Set<string>()};owner.current=current;
  setSnapshot({key,values:{}});
  return()=>{current.controller.abort();if(owner.current===current)owner.current=null;};
 },[key]);
 useEffect(()=>{
  const current=owner.current;if(!current||current.key!==key)return;
  for(const path of JSON.parse(signature) as string[]){
   if(current.requested.has(path))continue;current.requested.add(path);
   void apiFetch(apiUrl(path),{signal:current.controller.signal,cache:'no-store'}).then(r=>readApiJson(r,'Workspace service')).then(data=>{
    if(!current.controller.signal.aborted)setSnapshot(s=>s.key===key?{key,values:{...s.values,[path]:{data}}}:s);
   }).catch(error=>{if(!current.controller.signal.aborted)setSnapshot(s=>s.key===key?{key,values:{...s.values,[path]:{error:error instanceof Error?error.message:'Unable to load widget.'}}}:s);});
  }
 },[key,signature]);
 const values=snapshot.key===key?snapshot.values:{};
 return Object.fromEntries((JSON.parse(signature) as string[]).filter(path=>values[path]).map(path=>[path,values[path]]));
}
