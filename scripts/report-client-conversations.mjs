import {ReportContinuation} from './report-continuation.mjs';

// The caller supplies the connection binding. It is never accepted from message arguments.
export class ConversationRegistry{
 #entries=new Map(); #clock;
 constructor(clock=Date.now){this.#clock=clock;}
 #key(binding,conversation){return JSON.stringify([binding,conversation]);}
 async begin(binding,conversation,message,prepare){
  const key=this.#key(binding,conversation),now=this.#clock();
  for(const [k,v] of this.#entries)if(now-v.at>=300000)this.#entries.delete(k);
  const starts=this.#entries.get(key)?.starts??new Map();
  for(const [m,at] of starts)if(now-at>=300000)starts.delete(m);
  if(starts.has(message))return {kind:'duplicate'};
  if(starts.size>=32)return {kind:'busy'};
  if(!this.#entries.has(key)&&this.#entries.size>=32)return {kind:'busy'};
  starts.set(message,now);
  const entry={starts,at:now,store:new ReportContinuation(this.#clock),seen:new Set()};
  this.#entries.set(key,entry);
  try{
   const intent=await prepare();
   if(this.#entries.get(key)!==entry||this.#clock()-now>=300000)return {kind:'unavailable'};
   return entry.store.start(intent,binding);
  }catch(e){throw e;}
 }
 reply(binding,conversation,id,message,text){
  const key=this.#key(binding,conversation),entry=this.#entries.get(key);
  if(!entry||this.#clock()-entry.at>=300000){this.#entries.delete(key);return {kind:'unavailable'};}
  if(entry.seen.has(message))return {kind:'duplicate'};
  const result=entry.store.reply(id,binding,text);
  if(result.kind!=='unavailable'&&entry.seen.size<6)entry.seen.add(message);
  return result;
 }
}
