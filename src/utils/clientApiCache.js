const MAX_CACHE_ENTRIES = 250;

const responseCache = new Map();
const inFlightRequests = new Map();
let manualReloadUntilMs = 0;

export const markManualReloadActive = (windowMs = 3000) => {
  const dur = Math.max(0, Number(windowMs) || 0);
  if (dur === 0) {
    manualReloadUntilMs = 0;
    return 0;
  }
  manualReloadUntilMs = Math.max(manualReloadUntilMs, Date.now() + dur);
  return manualReloadUntilMs;
};

export const isManualReloadActive = () => Date.now() < manualReloadUntilMs;

// Endpoints that must remain live on every call and never be served from client session cache
const BYPASS_CACHE_PATTERNS = [
  /^\/auth\/profile(?:$|\?)/,
  /^\/traffic\//,
  /^\/health\//,
  /^\/checkin-access\//,
  /^\/attendance\/my-summary(?:$|\?)/,
  /^\/attendance\/active-count(?:$|\?)/,
  /^\/leaves\/active-status(?:$|\?)/,
  /^\/chat\//,
  /^\/notifications(?:$|\/|\?)/,
  /^\/code\//,
  /\/focus-mode(?:$|\/|\?)/,
  /^\/quizzes\/[^/]+\/(?:attempt|start|submit|live)/,
  /^\/mock-drives\/[^/]+\/(?:attempt|live)/,
  /^\/class-timer\//,
  /^\/demo-reviews\//,
  /^\/class-wheel\//
];

const MUTATION_INVALIDATION_RULES = [
  { match: /\/focus-mode(?:$|\/)/, prefixes: [] },
  { match: /^\/gamification\/bank\/disciplinary-presence(?:$|\/)/, prefixes: [] },
  { match: /^\/(?:submissions|code)(?:$|\/)/, prefixes: ['/tasks', '/submissions', '/grades', '/analytics', '/workload-publications'] },
  { match: /^\/grades(?:$|\/)/, prefixes: ['/grades', '/submissions', '/analytics', '/tasks'] },
  { match: /^\/tasks(?:$|\/)/, prefixes: ['/tasks', '/workload-publications', '/analytics'] },
  { match: /^\/(?:clusters|workload-publications|daily-workload)(?:$|\/)/, prefixes: ['/clusters', '/workload-publications', '/daily-workload', '/tasks', '/enrollments', '/analytics'] },
  { match: /^\/(?:batches|enrollments)(?:$|\/)/, prefixes: ['/batches', '/enrollments', '/tasks', '/students', '/clusters', '/analytics', '/bank'] },
  { match: /^\/leetcode(?:$|\/)/, prefixes: ['/leetcode', '/analytics', '/auth/students'] },
  { match: /^\/quizzes(?:$|\/)/, prefixes: ['/quizzes', '/analytics'] },
  { match: /^\/mock-drives(?:$|\/)/, prefixes: ['/mock-drives', '/grades', '/analytics'] },
  { match: /^\/(?:gamification|bank|shop)(?:$|\/)/, prefixes: ['/gamification', '/bank', '/analytics', '/students'] },
  { match: /^\/notes(?:$|\/)/, prefixes: ['/notes'] },
  { match: /^\/syllabus(?:$|\/)/, prefixes: ['/syllabus'] },
  { match: /^\/leaves(?:$|\/)/, prefixes: ['/leaves', '/attendance'] },
  { match: /^\/(?:disciplinary|warnings)(?:$|\/)/, prefixes: ['/disciplinary', '/warnings', '/students', '/bank', '/analytics'] },
  { match: /^\/rules(?:$|\/)/, prefixes: ['/rules'] },
  { match: /^\/portals(?:$|\/)/, prefixes: ['/portals'] },
  { match: /^\/(?:mentors|students|users)(?:$|\/)/, prefixes: ['/mentors', '/students', '/users', '/auth/students', '/batches'] },
  { match: /^\/attendance(?:$|\/)/, prefixes: ['/attendance', '/analytics'] }
];

const SOCKET_EVENT_INVALIDATIONS = {
  'new-task-assigned': ['/tasks', '/workload-publications', '/analytics', '/daily-workload'],
  'daily-workload-updated': ['/tasks', '/workload-publications', '/daily-workload', '/analytics'],
  weekly_workload_published: ['/workload-publications', '/tasks', '/analytics'],
  'task-graded': ['/grades', '/submissions', '/tasks', '/analytics'],
  'submission-created': ['/submissions', '/grades', '/tasks', '/analytics'],
  'submission-updated': ['/submissions', '/grades', '/tasks', '/analytics'],
  clusters_updated: ['/clusters', '/tasks', '/workload-publications', '/enrollments', '/analytics'],
  cluster_request_resolved: ['/clusters', '/tasks', '/workload-publications', '/enrollments'],
  'coins-updated': ['/gamification', '/bank', '/analytics'],
  'gamification-updated': ['/gamification', '/bank'],
  'focus-mode-penalty-applied': ['/bank', '/analytics'],
  'focus-mode-refund-applied': ['/bank', '/analytics'],
  'workload-bonus-auto-claimed': ['/tasks', '/bank', '/analytics'],
  'leaderboard-updated': ['/analytics', '/leaderboard'],
  'leetcode-updated': ['/leetcode', '/analytics'],
  'quiz-updated': ['/quizzes', '/analytics'],
  'leave-updated': ['/leaves', '/attendance'],
  'disciplinary-updated': ['/disciplinary', '/warnings', '/bank', '/analytics'],
  'class-timer:updated': ['/class-timer'],
  'class-timer:stopped': ['/class-timer'],
  'class-timer:completed': ['/class-timer'],
  'demo-review:opened': ['/demo-reviews'],
  'demo-review:updated': ['/demo-reviews'],
  'demo-review:closed': ['/demo-reviews'],
  'class-wheel:open': ['/class-wheel'],
  'class-wheel:spin': ['/class-wheel'],
  'class-wheel:updated': ['/class-wheel'],
  'class-wheel:close': ['/class-wheel']
};

/**
 * Normalizes a request URL and optional Axios params object to a server-independent API path
 * (stripping origin and `/api` prefix so multi-node failover shares the exact same cache key).
 */
export const normalizeApiRequestKey = (rawUrl = '', params = null) => {
  let cleanUrl = String(rawUrl || '').trim();
  if (!cleanUrl) return '';

  // Strip scheme + host when request targets an absolute backend URL
  const apiIdx = cleanUrl.indexOf('/api/');
  if (/^https?:\/\//i.test(cleanUrl)) {
    try {
      const parsed = new URL(cleanUrl);
      cleanUrl = `${parsed.pathname}${parsed.search}`;
    } catch {
      if (apiIdx !== -1) cleanUrl = cleanUrl.slice(apiIdx + 4);
    }
  }
  if (cleanUrl.startsWith('/api/')) {
    cleanUrl = cleanUrl.slice(4);
  }
  if (!cleanUrl.startsWith('/')) {
    cleanUrl = `/${cleanUrl}`;
  }

  const [pathname, rawSearch = ''] = cleanUrl.split('?');
  const merged = new URLSearchParams(rawSearch);

  if (params && typeof params === 'object') {
    for (const [k, v] of Object.entries(params)) {
      if (v === undefined || v === null) continue;
      merged.set(k, String(v));
    }
  }

  // Normalize refresh flags out of canonical cache key so fresh responses populate base cache
  merged.delete('refresh');
  merged.delete('_t');

  const sortedEntries = Array.from(merged.entries()).sort(([a], [b]) => a.localeCompare(b));
  const queryStr = new URLSearchParams(sortedEntries).toString();
  return queryStr ? `${pathname}?${queryStr}` : pathname;
};

export const shouldForceNetworkRefresh = (config = {}) => {
  if (isManualReloadActive()) return true;
  if (!config) return false;
  if (config._forceRefresh || config.headers?.['x-force-refresh'] === '1') return true;
  if (config.params?.refresh === true || config.params?.refresh === 'true') return true;
  const rawUrl = String(config.url || '');
  return /[?&]refresh=(?:true|1)\b/i.test(rawUrl);
};

export const shouldEnableClientCacheForRole = (role = '') => {
  const clean = String(role || '').trim().toLowerCase();
  return !clean || clean === 'student';
};

export const shouldBypassClientCache = (config = {}) => {
  const method = String(config?.method || 'get').toLowerCase();
  if (method !== 'get') return true;
  if (config?._bypassCache || config?.headers?.['x-no-cache'] === '1') return true;
  if (config?._clientCacheRole && !shouldEnableClientCacheForRole(config._clientCacheRole)) {
    return true;
  }
  if (config?.responseType && config.responseType !== 'json') return true;

  const normalized = normalizeApiRequestKey(config?.url, config?.params);
  if (!normalized) return true;
  return BYPASS_CACHE_PATTERNS.some(pattern => pattern.test(normalized));
};

export const buildScopedCacheKey = (userId, normalizedPath) => {
  const scope = userId ? String(userId) : 'anon';
  return `${scope}::${normalizedPath}`;
};

export const getCachedApiResponse = (userId, config) => {
  if (shouldBypassClientCache(config) || shouldForceNetworkRefresh(config)) {
    return null;
  }
  const normalized = normalizeApiRequestKey(config?.url, config?.params);
  if (!normalized) return null;
  const scopedKey = buildScopedCacheKey(userId, normalized);
  const entry = responseCache.get(scopedKey);
  if (!entry) return null;

  // Refresh LRU ordering
  responseCache.delete(scopedKey);
  responseCache.set(scopedKey, entry);
  return entry;
};

export const setCachedApiResponse = (userId, config, responsePayload) => {
  if (shouldBypassClientCache(config)) return;
  const normalized = normalizeApiRequestKey(config?.url, config?.params);
  if (!normalized) return;

  const scopedKey = buildScopedCacheKey(userId, normalized);
  if (responseCache.has(scopedKey)) {
    responseCache.delete(scopedKey);
  } else if (responseCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = responseCache.keys().next().value;
    if (oldestKey) responseCache.delete(oldestKey);
  }

  responseCache.set(scopedKey, {
    data: responsePayload.data,
    status: responsePayload.status || 200,
    statusText: responsePayload.statusText || 'OK',
    headers: responsePayload.headers || {},
    cachedAt: Date.now(),
    path: normalized,
    userId: userId ? String(userId) : 'anon'
  });
};

export const invalidateClientApiCacheByPrefixes = (prefixes = [], userId = null) => {
  const list = Array.isArray(prefixes) ? prefixes.filter(Boolean) : [prefixes].filter(Boolean);
  if (list.length === 0) return 0;

  let removed = 0;
  const uidStr = userId ? String(userId) : null;
  for (const [key, entry] of responseCache.entries()) {
    if (uidStr && entry.userId !== uidStr) continue;
    if (list.some(prefix => entry.path === prefix || entry.path.startsWith(`${prefix}/`) || entry.path.startsWith(`${prefix}?`))) {
      responseCache.delete(key);
      removed += 1;
    }
  }
  return removed;
};

export const invalidateCacheForMutation = (rawUrl = '', userId = null) => {
  const normalized = normalizeApiRequestKey(rawUrl);
  const pathOnly = normalized.split('?')[0];
  if (!pathOnly) return 0;

  const rule = MUTATION_INVALIDATION_RULES.find(r => r.match.test(pathOnly));
  if (rule) {
    return invalidateClientApiCacheByPrefixes(rule.prefixes, userId);
  }

  const firstSeg = pathOnly.split('/').filter(Boolean)[0];
  return firstSeg ? invalidateClientApiCacheByPrefixes([`/${firstSeg}`], userId) : 0;
};

export const invalidateCacheForSocketEvent = (eventName, userId = null) => {
  const prefixes = SOCKET_EVENT_INVALIDATIONS[eventName];
  if (!prefixes) return 0;
  return invalidateClientApiCacheByPrefixes(prefixes, userId);
};

const ROUTE_INVALIDATION_RULES = [
  { match: /^\/student\/tasks(?:$|\/)/, prefixes: ['/tasks', '/submissions', '/workload-publications', '/analytics', '/clusters'] },
  { match: /^\/student\/leetcode(?:$|\/)/, prefixes: ['/leetcode', '/enrollments'] },
  { match: /^\/student\/quizzes(?:$|\/)/, prefixes: ['/quizzes'] },
  { match: /^\/student\/grades(?:$|\/)/, prefixes: ['/grades', '/mock-drives'] },
  { match: /^\/student\/(?:cluster-)?leaderboard(?:$|\/)/, prefixes: ['/analytics', '/batches', '/clusters'] },
  { match: /^\/student\/notes(?:$|\/)/, prefixes: ['/notes'] },
  { match: /^\/student\/syllabus(?:$|\/)/, prefixes: ['/syllabus'] },
  { match: /^\/student\/reports(?:$|\/)/, prefixes: ['/analytics', '/reports'] },
  { match: /^\/student\/wardrobe(?:$|\/)/, prefixes: ['/gamification'] },
  { match: /^\/student\/bank(?:$|\/)/, prefixes: ['/bank', '/gamification'] },
  { match: /^\/student\/disciplinary(?:$|\/)/, prefixes: ['/disciplinary', '/warnings', '/auth'] },
  { match: /^\/student\/my-batches(?:$|\/)/, prefixes: ['/enrollments', '/clusters', '/batches'] },
  { match: /^\/student\/connections(?:$|\/)/, prefixes: ['/gamification', '/connections', '/friends'] },
  { match: /^\/student\/leaves(?:$|\/)/, prefixes: ['/leaves'] },
  { match: /^\/student\/attendance(?:$|\/)/, prefixes: ['/attendance'] },
  { match: /^\/student\/mobile-collection(?:$|\/)/, prefixes: ['/mobile-collection', '/mobile-deposit'] },
  { match: /^\/student\/profile(?:$|\/)/, prefixes: ['/gamification', '/enrollments'] },
  { match: /^\/student(?:$|\/)/, prefixes: ['/analytics', '/gamification', '/attendance', '/tasks', '/leetcode'] },
  { match: /^\/reviews(?:$|\/)/, prefixes: ['/submissions', '/grades', '/tasks', '/batches'] },
  { match: /^\/tasks(?:$|\/)/, prefixes: ['/tasks', '/batches', '/clusters', '/workload-publications'] },
  { match: /^\/workload-dashboard(?:$|\/)/, prefixes: ['/workload-publications', '/clusters', '/batches', '/daily-workload', '/tasks'] },
  { match: /^\/leetcode(?:$|\/)/, prefixes: ['/leetcode', '/batches'] },
  { match: /^\/quizzes(?:$|\/)/, prefixes: ['/quizzes', '/batches'] },
  { match: /^\/mock-drives(?:$|\/)/, prefixes: ['/mock-drives', '/batches'] },
  { match: /^\/batches(?:$|\/)|^\/enrollments(?:$|\/)/, prefixes: ['/batches', '/clusters', '/enrollments'] },
  { match: /^\/clusters(?:$|\/)|^\/cluster-applications(?:$|\/)|^\/cluster-requests(?:$|\/)/, prefixes: ['/clusters', '/batches', '/enrollments'] },
  { match: /^\/students(?:$|\/)/, prefixes: ['/students', '/auth/students', '/batches'] },
  { match: /^\/batch-tracker(?:$|\/)/, prefixes: ['/tasks', '/submissions', '/batches'] },
  { match: /^\/attendance-(?:tracker|logs)(?:$|\/)|^\/classroom-attendance(?:$|\/)/, prefixes: ['/attendance', '/batches', '/students'] },
  { match: /^\/mobile-collection(?:$|\/)/, prefixes: ['/mobile-collection', '/mobile-deposit', '/batches'] },
  { match: /^\/focus-mode(?:$|\/)/, prefixes: ['/batches', '/students', '/attendance'] },
  { match: /^\/checkin-permissions(?:$|\/)/, prefixes: ['/checkin-access', '/batches', '/students'] },
  { match: /^\/performance-reports(?:$|\/)/, prefixes: ['/analytics', '/reports', '/batches'] },
  { match: /^\/access-logs(?:$|\/)/, prefixes: ['/disciplinary', '/warnings', '/auth'] },
  { match: /^\/activity-logs(?:$|\/)/, prefixes: ['/auth', '/analytics', '/batches'] },
  { match: /^\/mentor-treasury(?:$|\/)/, prefixes: ['/bank', '/gamification', '/batches'] },
  { match: /^\/admin\/gamification(?:$|\/)/, prefixes: ['/gamification', '/batches'] },
  { match: /^\/admin\/notes(?:$|\/)/, prefixes: ['/notes', '/batches'] },
  { match: /^\/syllabus-tracker(?:$|\/)/, prefixes: ['/syllabus', '/batches'] },
  { match: /^\/leaves(?:$|\/)/, prefixes: ['/leaves', '/batches'] },
  { match: /^\/rules-regulations(?:$|\/)/, prefixes: ['/rules'] }
];

export const invalidateCacheForRoute = (pathname = '', userId = null) => {
  const clean = String(pathname || '').trim();
  const rule = ROUTE_INVALIDATION_RULES.find(r => r.match.test(clean));
  if (rule) {
    return invalidateClientApiCacheByPrefixes(rule.prefixes, userId);
  }
  // Safe fallback for unmapped routes: clear only this user's session cache
  clearAllClientApiCache(userId);
  return 1;
};

export const clearAllClientApiCache = (userId = null) => {
  if (!userId) {
    responseCache.clear();
    inFlightRequests.clear();
    return;
  }
  const uidPrefix = `${String(userId)}::`;
  for (const key of responseCache.keys()) {
    if (key.startsWith(uidPrefix)) responseCache.delete(key);
  }
  for (const key of inFlightRequests.keys()) {
    if (key.startsWith(uidPrefix)) inFlightRequests.delete(key);
  }
};

export const getInFlightRequest = (userId, config) => {
  if (shouldBypassClientCache(config) || shouldForceNetworkRefresh(config)) return null;
  const normalized = normalizeApiRequestKey(config?.url, config?.params);
  if (!normalized) return null;
  return inFlightRequests.get(buildScopedCacheKey(userId, normalized)) || null;
};

export const createInFlightDeferred = (userId, config) => {
  if (shouldBypassClientCache(config)) return null;
  const normalized = normalizeApiRequestKey(config?.url, config?.params);
  if (!normalized) return null;
  const scopedKey = buildScopedCacheKey(userId, normalized);
  if (inFlightRequests.has(scopedKey)) return null;

  let resolveFn;
  let rejectFn;
  const promise = new Promise((res, rej) => {
    resolveFn = res;
    rejectFn = rej;
  });
  // Attach noop catch so callers that inspect later do not emit unhandledRejection
  promise.catch(() => {});

  const handle = {
    scopedKey,
    promise,
    resolve: (val) => {
      inFlightRequests.delete(scopedKey);
      resolveFn(val);
    },
    reject: (err) => {
      inFlightRequests.delete(scopedKey);
      rejectFn(err);
    }
  };
  inFlightRequests.set(scopedKey, handle);
  return handle;
};

export const getClientApiCacheStats = () => ({
  size: responseCache.size,
  inFlight: inFlightRequests.size
});
