import {useEffect,useState,type RefObject} from 'react';
/** Mount once near the viewport; scrolling away never loses an editor or its data. */
export function useVisibleWidgets(root:RefObject<HTMLElement|null>,ids:string[],identity:string){
 const [snapshot,setSnapshot]=useState<{identity:string;ids:Set<string>}>({identity,ids:new Set()});
 const signature=JSON.stringify(ids);
 useEffect(()=>{
  const reveal=(id:string)=>setSnapshot(current=>{
   const next=current.identity===identity?current.ids:new Set<string>();
   return next.has(id)?current:{identity,ids:new Set([...next,id])};
  });
  const elements=Array.from(root.current?.querySelectorAll<HTMLElement>('[data-instance-id]')??[]).filter(e=>ids.includes(e.dataset.instanceId!));
  if(!('IntersectionObserver' in window)){ids.forEach(reveal);return;}
  const observer=new IntersectionObserver(entries=>{for(const entry of entries)if(entry.isIntersecting){reveal((entry.target as HTMLElement).dataset.instanceId!);observer.unobserve(entry.target);}},{rootMargin:'80px'});
  elements.forEach(e=>observer.observe(e));return()=>observer.disconnect();
 },[identity,signature,root]);
 return snapshot.identity===identity?snapshot.ids:new Set<string>();
}
