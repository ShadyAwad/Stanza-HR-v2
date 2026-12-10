const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

export function apiUrl(path: string) {
  return `${API_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`;
}

export async function apiFetch(input: RequestInfo | URL, init: RequestInit = {}) {
  if (init.method && !['GET','HEAD'].includes(init.method.toUpperCase())) sharedReads.clear();
  const generation = identityGeneration;
  const response = await fetch(input, { ...init, credentials: 'include' });
  if (response.status === 401 && generation === identityGeneration && identity !== 'anonymous' && isStanzaApiRequest(input))
    await confirmApiSession(generation);
  return response;
}

const sessionInvalidationListeners = new Set<() => void>();
let identityGeneration = 0;
let pendingSessionCheck: {generation:number;promise:Promise<void>} | null = null;
export function subscribeSessionInvalidation(listener: () => void) {
  sessionInvalidationListeners.add(listener);
  return () => { sessionInvalidationListeners.delete(listener); };
}
function isStanzaApiRequest(input:RequestInfo|URL) {
  try {
    const location = typeof window === 'undefined' ? 'http://localhost/' : window.location.href;
    const prefix = new URL(apiUrl('/api/'),location);
    const target = new URL(typeof Request !== 'undefined' && input instanceof Request ? input.url : String(input),location);
    return target.origin === prefix.origin && target.pathname.startsWith(prefix.pathname);
  } catch { return false; }
}
export function confirmApiSession(generation = identityGeneration): Promise<void> {
  if (identity === 'anonymous' || generation !== identityGeneration) return Promise.resolve();
  if (pendingSessionCheck?.generation === generation) return pendingSessionCheck.promise;
  const promise = (async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(),5000);
    try {
      const response = await fetch(apiUrl('/api/auth/session'),{credentials:'include',cache:'no-store',signal:controller.signal});
      if (!response.ok) return;
      const data = await response.json();
      if (data.success === true && (data.authenticated === false || (data.authenticated === true && data.user?.id && `${data.user.tenantId}:${data.user.id}` !== identity)) && generation === identityGeneration && identity !== 'anonymous') {
        setApiRequestIdentity(null);
        for (const listener of sessionInvalidationListeners) listener();
      }
    } catch { /* Network failure or service unavailability does not establish expiry. */ }
    finally { clearTimeout(timer); }
  })();
  pendingSessionCheck = {generation,promise};
  void promise.finally(() => { if (pendingSessionCheck?.promise === promise) pendingSessionCheck = null; });
  return promise;
}

// In-flight sharing only: no response cache, no retries, and no cross-identity reuse.
let identity = 'anonymous';
const sharedReads = new Map<string,{promise:Promise<Response>;controller:AbortController}>();
export function setApiRequestIdentity(user:{id:string;tenantId?:string}|null) {
 identityGeneration++;
 const next=user?user.tenantId+':'+user.id:'anonymous';
 if(next===identity)return;
 for(const read of sharedReads.values())read.controller.abort();
 sharedReads.clear();identity=next;
}
export function apiFetchShared(input:string,init:RequestInit={}) {
 if(init.method && init.method.toUpperCase()!=='GET')return apiFetch(input,init);
 const headers=Array.from(new Headers(init.headers).entries()).sort(([a],[b])=>a.localeCompare(b));
 const key=JSON.stringify([identity,input,headers,init.cache]);
 if(init.signal?.aborted)return Promise.reject(new DOMException('Aborted','AbortError'));
 let entry=sharedReads.get(key);
 if(!entry){
  const controller=new AbortController();
  const promise=apiFetch(input,{...init,signal:controller.signal});
  entry={promise,controller};sharedReads.set(key,entry);
  const remove=()=>{if(sharedReads.get(key)===entry)sharedReads.delete(key);};
  void promise.then(remove,remove);
 }
 const promise=entry.promise;
 return new Promise<Response>((resolve,reject)=>{
  const abort=()=>reject(new DOMException('Aborted','AbortError'));
  init.signal?.addEventListener('abort',abort,{once:true});
  void promise.then(response=>{if(!init.signal?.aborted)resolve(response.clone());},reject).finally(()=>init.signal?.removeEventListener('abort',abort));
 });
}
