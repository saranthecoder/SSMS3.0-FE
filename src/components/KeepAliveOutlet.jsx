import { cloneElement, Suspense, useEffect, useRef, useState } from 'react';
import { useLocation, useOutlet } from 'react-router-dom';
import Loader from './Loader';

const MAX_KEPT_TABS = 14;

// Routes that hold hardware/presence leases or dynamic editing state unmount cleanly when navigated away.
const NON_KEEP_ALIVE_PATTERNS = [
  /^\/access-logs(?:$|\/)/,
  /^\/tasks\/(?:create|edit)(?:$|\/)/,
  /^\/student\/coding-ide(?:$|\/)/,
  /^\/student\/quizzes\/[^/]+\/exam(?:$|\/)/
];

const shouldKeepAliveRoute = (pathname = '') =>
  !NON_KEEP_ALIVE_PATTERNS.some((re) => re.test(String(pathname || '')));

/**
 * Preserves visited sidebar route instances mounted (hidden via display:none when inactive)
 * so switching sidebar tabs is instantaneous with zero loader flash or redundant backend fetches
 * until the user clicks the top-bar Reload button (which increments routeNonces[pathname] and remounts).
 */
const KeepAliveOutlet = ({ userId = '', enabled = true, routeNonces = {}, context }) => {
  const location = useLocation();
  const outlet = useOutlet(context);
  const pathname = location.pathname || '/';
  const keepAlive = Boolean(enabled) && shouldKeepAliveRoute(pathname);
  const routeNonce = Number(routeNonces[pathname] || 0);
  const scopeUser = userId ? String(userId) : 'anon';
  const cacheKey = `${scopeUser}::${pathname}::${routeNonce}`;

  const [tabs, setTabs] = useState([]);
  const [trackedScope, setTrackedScope] = useState(scopeUser);
  const frozenContextByKeyRef = useRef(new Map());

  let renderTabs = enabled ? tabs : [];

  // Clear kept-alive tabs when disabled (admin/mentor panels stay dynamic) or user switches
  if (!enabled && tabs.length > 0) {
    frozenContextByKeyRef.current.clear();
    setTabs([]);
  } else if (trackedScope !== scopeUser) {
    renderTabs = [];
    frozenContextByKeyRef.current.clear();
    setTrackedScope(scopeUser);
    setTabs([]);
  }

  // Register newly visited or manually reloaded route synchronously before commit
  if (keepAlive && outlet && !renderTabs.some((t) => t.key === cacheKey)) {
    frozenContextByKeyRef.current.set(cacheKey, context);
    const filtered = renderTabs.filter((t) => !(t.scopeUser === scopeUser && t.pathname === pathname));
    const next = [...filtered, { key: cacheKey, scopeUser, pathname, element: outlet }];
    renderTabs = next.length > MAX_KEPT_TABS ? next.slice(next.length - MAX_KEPT_TABS) : next;
    setTabs(renderTabs);
  }

  // Keep active tab's frozen context snapshot current & trigger layout recalculation on reveal
  useEffect(() => {
    if (!keepAlive) return;
    frozenContextByKeyRef.current.set(cacheKey, context);
    const raf = window.requestAnimationFrame(() => {
      window.dispatchEvent(new Event('resize'));
    });
    return () => window.cancelAnimationFrame(raf);
  }, [keepAlive, cacheKey, pathname, context]);

  return (
    <>
      {renderTabs.map((tab) => {
        const isVisible = Boolean(keepAlive && tab.key === cacheKey);
        const targetCtx = isVisible
          ? context
          : (frozenContextByKeyRef.current.get(tab.key) || context);
        if (isVisible) {
          frozenContextByKeyRef.current.set(tab.key, context);
        }
        const rendered =
          tab.element?.props && 'value' in tab.element.props
            ? cloneElement(tab.element, { value: targetCtx })
            : tab.element;

        return (
          <div
            key={tab.key}
            style={{ display: isVisible ? 'block' : 'none' }}
            aria-hidden={!isVisible}
          >
            <Suspense fallback={<div className="min-h-[55vh] flex items-center justify-center"><Loader text="Loading view..." /></div>}>
              {rendered}
            </Suspense>
          </div>
        );
      })}
      {!keepAlive && (
        <div key={cacheKey}>
          <Suspense fallback={<div className="min-h-[55vh] flex items-center justify-center"><Loader text="Loading view..." /></div>}>
            {outlet}
          </Suspense>
        </div>
      )}
    </>
  );
};

export default KeepAliveOutlet;
