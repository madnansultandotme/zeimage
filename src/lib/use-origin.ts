'use client';

import { useSyncExternalStore } from 'react';

const subscribe = () => () => {};

/**
 * The browser's origin. Returns `fallback` during server rendering and hydration, then the real
 * origin, so server and client HTML match.
 */
export function useOrigin(fallback = 'https://your-domain.com'): string {
  return useSyncExternalStore(
    subscribe,
    () => window.location.origin,
    () => fallback,
  );
}
