import { useEffect, useSyncExternalStore } from 'react';
import { getCastState, loadCast, subscribeCast } from '../cast/castSdk';

/** The Cast state (`castSdk.js`), the sender being loaded on first use. */
export function useCast() {
  useEffect(() => {
    loadCast();
  }, []);
  return useSyncExternalStore(subscribeCast, getCastState);
}
