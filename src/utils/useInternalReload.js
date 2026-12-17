import { useEffect, useRef } from 'react';

/**
 * Listens for universal top-bar Internal Reload events (`ssms:internal-reload`)
 * so any mounted page refreshes its data internally without reloading the browser tab.
 */
export const useInternalReload = (onReload) => {
  const callbackRef = useRef(onReload);
  callbackRef.current = onReload;

  useEffect(() => {
    const handler = (event) => {
      if (typeof callbackRef.current === 'function') {
        callbackRef.current(event?.detail || { forceRefresh: true });
      }
    };
    window.addEventListener('ssms:internal-reload', handler);
    return () => window.removeEventListener('ssms:internal-reload', handler);
  }, []);
};

export const triggerInternalPageReload = (pathname = '') => {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent('ssms:internal-reload', {
    detail: { pathname, forceRefresh: true, triggeredAt: Date.now() }
  }));
};
