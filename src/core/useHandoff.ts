import { useEffect, useSyncExternalStore } from 'react';
import type { createGoogleReview } from './googleReview';

export function useHandoff(store: ReturnType<typeof createGoogleReview>['handoffStore']) {
  const state = useSyncExternalStore(store.subscribe, store.get);
  useEffect(() => {
    if (!state.open) return;
    const close = (e: KeyboardEvent) => {
      if (e.key === 'Escape') store.close();
    };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [state.open, store]);
  return state;
}
