import { useLayoutEffect, useRef, useState } from 'react';
import { historyTarget, type NavigationHistory } from './navigation-history';

type Entry = {scope: string; chain: string; index: number; destination: string};
export function useNavigationHistory(destination: string, allowed: (value: string) => boolean,
  select: (value: string) => void, scope: string, ready: boolean) {
  const [timeline, setTimeline] = useState<NavigationHistory>({entries: [], index: 0});
  const current = useRef<Entry | null>(null);
  const entries = useRef<string[]>([]);
  const pending = useRef<string | null>(null);
  const callbacks = useRef({allowed, select, destination});
  callbacks.current = {allowed, select, destination};

  useLayoutEffect(() => {
    if (!ready) return;
    function restore() {
      const {allowed, select, destination} = callbacks.current;
      const url = new URL(window.location.href);
      const saved = window.history.state?.stanza as Entry | undefined;
      const valid = saved?.scope === scope && typeof saved.chain === 'string' && Number.isSafeInteger(saved.index) && saved.index >= 0;
      const requested = valid ? saved.destination : !saved && !url.searchParams.has('section') ? url.searchParams.get('module') : null;
      const target = requested && allowed(requested) ? requested : valid || saved || requested ? 'geofence' : destination;
      const entry = valid && target === saved.destination ? saved : {scope, chain: crypto.randomUUID(), index: 0, destination: target};
      if (current.current?.chain !== entry.chain) {
        entries.current = [];
        try {
          const stored = JSON.parse(sessionStorage.getItem('stanza.navigation.' + entry.chain) || 'null');
          if (Array.isArray(stored) && stored.every(id => typeof id === 'string')) entries.current = stored;
        } catch { /* Back still works through the browser without storage. */ }
      }
      entries.current[entry.index] = target;
      current.current = entry;
      if (url.searchParams.has('module')) url.searchParams.set('module', target.split(':')[0]);
      window.history.replaceState({...window.history.state, stanza: entry}, '', url);
      setTimeline({entries: entries.current, index: entry.index});
      pending.current = target !== destination ? target : null;
      if (pending.current) select(target);
    }
    restore();
    window.addEventListener('popstate', restore);
    return () => window.removeEventListener('popstate', restore);
  }, [scope, ready]);

  useLayoutEffect(() => {
    const previous = current.current;
    if (!ready || !previous || previous.scope !== scope) return;
    if (pending.current) {
      if (pending.current === destination || (pending.current === 'composer' && destination.startsWith('composer:'))) pending.current = null;
      return;
    }
    if (previous.destination === destination || !callbacks.current.allowed(destination)) return;
    if (previous.destination === 'composer' && destination.startsWith('composer:')) {
      const entry = {...previous, destination};
      current.current = entry;
      entries.current[entry.index] = destination;
      window.history.replaceState({...window.history.state, stanza: entry}, '');
      return;
    }
    const entry = {...previous, index: previous.index + 1, destination};
    const url = new URL(window.location.href);
    url.search = '';
    url.searchParams.set('module', destination.split(':')[0]);
    window.history.pushState({...window.history.state, stanza: entry}, '', url);
    current.current = entry;
    entries.current = [...entries.current.slice(0,entry.index), destination];
    try {sessionStorage.setItem('stanza.navigation.' + entry.chain, JSON.stringify(entries.current));} catch { /* optional */ }
    setTimeline({entries: entries.current, index: entry.index});
  }, [destination, scope, ready]);
  const back = historyTarget(timeline,-1,allowed), forward = historyTarget(timeline,1,allowed);
  const go = (index: number | null) => {if (index !== null) window.history.go(index - timeline.index);};
  return {ready: ready && timeline.entries.length > 0, canBack: back !== null, canForward: forward !== null, back: () => go(back), forward: () => go(forward)};
}
