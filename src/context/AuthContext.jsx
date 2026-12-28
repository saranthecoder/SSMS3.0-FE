import { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import axios from 'axios';
import { io } from 'socket.io-client';
import Swal from 'sweetalert2';
import {
  getPrimaryEnvServer,
  selectBackendNode,
  selectSocketNode,
  shouldRetryRequest,
  getFallbackServer,
  normalizeUrl,
  recordNodeFailure,
  recordNodeSuccess,
  resetClientHealthRegistry
} from '../utils/trafficRouter';
import {
  clearAllClientApiCache,
  createInFlightDeferred,
  getCachedApiResponse,
  getInFlightRequest,
  invalidateCacheForMutation,
  setCachedApiResponse,
  shouldBypassClientCache,
  shouldForceNetworkRefresh
} from '../utils/clientApiCache';

// Set global axios defaults
const primaryServerConfig = getPrimaryEnvServer();
axios.defaults.baseURL = `${primaryServerConfig.url}/api`;
axios.defaults.withCredentials = true;

const AuthContext = createContext();

export const useAuth = () => useContext(AuthContext);

let rrIndex = Math.floor(Math.random() * 10000); // Random per-tab start prevents initial thundering herd on Server 1
let consecutiveGlobalFailures = 0;
let lastFailureAt = 0;
let lastOutagePopupAt = 0;
let lastResumeAt = Date.now();
let activeOutageSwalOpen = false;
let isProbingConnectivity = false;
const OUTAGE_FAILURE_THRESHOLD = 4;
const FAILURE_WINDOW_MS = 20 * 1000;
const RESUME_GRACE_MS = 10000;
const OUTAGE_POPUP_COOLDOWN_MS = 3 * 60 * 1000;
const MAX_IDEMPOTENT_FAILOVER_RETRIES = 3;

const PRODUCTION_BOOTSTRAP_BACKUPS = [
  'https://ssms3-0-be-lkvd.onrender.com',
  'https://ssms3-0-be-hz5c.onrender.com',
  'https://ssms3-0-be-m5d1.onrender.com',
  'https://ssms3-0-be-b9sc.onrender.com',
  'https://ssms3-0-be-ct30.onrender.com',
  'https://ssms3-0-be-v6gd.onrender.com',
  'https://ssms3-0-be-pve7.onrender.com',
  'https://ssms3-0-be-ys4o.onrender.com',
  'https://ssms3-0-be-soa2.onrender.com',
  'https://ssms3-0-be-49vd.onrender.com',
  'https://ssms3-0-be-8b1e.onrender.com',
  'https://ssms3-0-be-mvcp.onrender.com',
  'https://ssms3-0-be-b3zo.onrender.com',
  'https://ssms3-0-be-vxin.onrender.com',
  'https://ssms3-0-be-2bkw.onrender.com',
  'https://ssms3-0-be-05i4.onrender.com',
  'https://ssms3-0-be-5sct.onrender.com',
  'https://ssms3-0-be-ho88.onrender.com',
  'https://ssms3-0-be-94g3.onrender.com',
  'https://ssms3-0-be-jzjo.onrender.com',
  'https://ssms3-0-be-f96a.onrender.com',
  'https://ssms3-0-be-llcc.onrender.com',
  'https://ssms3-0-be-goyj.onrender.com',
  'https://ssms3-0-be-14np.onrender.com',
  'https://ssms3-0-be-oxs5.onrender.com',
  'https://ssms3-0-be-tuax.onrender.com'
];

const getConfiguredEnvBackupUrls = () => {
  const extraCsv = String(import.meta.env.VITE_API_URLS || '')
    .split(',')
    .map(u => u.trim())
    .filter(Boolean);
  return [
    import.meta.env.VITE_API_URL1,
    import.meta.env.VITE_API_URL2,
    import.meta.env.VITE_API_URL3,
    import.meta.env.VITE_API_URL4,
    import.meta.env.VITE_API_URL5,
    ...extraCsv
  ].filter(Boolean);
};

const isTransientNodeFailure = (err) => {
  if (!err) return false;
  if (!err.response) return true;
  const status = Number(err.response.status || 0);
  return status === 0 || status >= 500 || status === 429;
};

const TAB_USER_STORAGE_KEY = 'ssms_tab_user';
const TAB_TEST_BATCH_STORAGE_KEY = 'ssms_tab_test_batch_name';

const isTabTestSessionActive = () => {
  try {
    return typeof window !== 'undefined' && Boolean(window.sessionStorage.getItem(TAB_USER_STORAGE_KEY));
  } catch {
    return false;
  }
};

const getActiveStoredUserRaw = () => {
  try {
    if (typeof window === 'undefined') return null;
    return window.sessionStorage.getItem(TAB_USER_STORAGE_KEY) || window.localStorage.getItem('user');
  } catch {
    return null;
  }
};

const persistActiveUserToStorage = (userData) => {
  if (!userData) return;
  try {
    const serialized = JSON.stringify(userData);
    if (isTabTestSessionActive()) {
      window.sessionStorage.setItem(TAB_USER_STORAGE_KEY, serialized);
    } else {
      window.localStorage.setItem('user', serialized);
    }
  } catch { /* ignore storage errors */ }
};

const clearActiveUserFromStorage = () => {
  clearAllClientApiCache();
  try {
    if (isTabTestSessionActive()) {
      window.sessionStorage.removeItem(TAB_USER_STORAGE_KEY);
      window.sessionStorage.removeItem(TAB_TEST_BATCH_STORAGE_KEY);
    } else {
      window.localStorage.removeItem('user');
    }
  } catch { /* ignore storage errors */ }
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [socket, setSocket] = useState(null);
  const focusModeUpdaterRef = useRef(null);
  const [isTestStudentTab, setIsTestStudentTab] = useState(() => isTabTestSessionActive());
  const [tabTestBatchName, setTabTestBatchName] = useState(() => {
    try {
      return typeof window !== 'undefined' ? (window.sessionStorage.getItem(TAB_TEST_BATCH_STORAGE_KEY) || '') : '';
    } catch {
      return '';
    }
  });
  const [studentSessionCheckedIn, setStudentSessionCheckedIn] = useState(false);
  const [returnStaffSession, setReturnStaffSession] = useState(() => {
    try {
      const saved = localStorage.getItem('ssms_test_return_session');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const isOnWebDomain = typeof window !== 'undefined' && 
    window.location.hostname !== 'localhost' && 
    window.location.hostname !== '127.0.0.1';

  const isLocalBackendUrl = (url = '') => {
    const lower = String(url).toLowerCase();
    return lower.includes('localhost') || lower.includes('127.0.0.1');
  };
  const isLocalDevTarget = !isOnWebDomain && isLocalBackendUrl(primaryServerConfig.url);

  // State for traffic manager
  const [trafficConfig, setTrafficConfig] = useState(() => {
    const primaryServer = getPrimaryEnvServer();
    if (isLocalDevTarget) {
      return { policy: 'failover', manualSelectedServerId: null, cpuThreshold: 80, servers: [primaryServer] };
    }
    const buildSeedBackupServers = (primaryCleanUrl) => {
      const seeds = [...getConfiguredEnvBackupUrls(), ...PRODUCTION_BOOTSTRAP_BACKUPS];
      const seen = new Set([primaryCleanUrl]);
      const result = [];
      for (const raw of seeds) {
        const clean = normalizeUrl(raw);
        if (!clean || seen.has(clean)) continue;
        seen.add(clean);
        result.push({
          id: `seed_${result.length + 1}`,
          name: `Backup Node ${result.length + 1}`,
          url: clean,
          isPrimary: false,
          status: 'online',
          responseTime: 0,
          isActive: true
        });
      }
      return result;
    };

    try {
      const normalizedPrimaryUrl = normalizeUrl(primaryServer.url);
      const saved = localStorage.getItem('trafficConfig');
      const parsed = saved ? JSON.parse(saved) : null;
      if (parsed && Array.isArray(parsed.servers) && parsed.servers.length > 0) {
        const mappedServers = parsed.servers
          .filter(s => s && s.url)
          .map(s => ({
            ...s,
            url: normalizeUrl(s.url),
            // Clear stale cached timestamps across reloads until fresh health sync resolves
            lastHealthCheck: null,
            isStale: false
          }));
        const seedBackups = buildSeedBackupServers(normalizedPrimaryUrl);
        const existingUrlSet = new Set(mappedServers.map(s => s.url));
        const mergedCached = [
          ...mappedServers,
          ...seedBackups.filter(b => !existingUrlSet.has(b.url))
        ];
        const hasPrimary = mergedCached.some(s => s.url === normalizedPrimaryUrl);
        const initialConfig = {
          policy: parsed.policy || 'round-robin',
          manualSelectedServerId: parsed.manualSelectedServerId || null,
          cpuThreshold: parsed.cpuThreshold || 80,
          servers: hasPrimary ? mergedCached : [...mergedCached, primaryServer]
        };
        const bootPick = selectBackendNode({
          policy: initialConfig.policy,
          servers: initialConfig.servers,
          manualSelectedServerId: initialConfig.manualSelectedServerId,
          cpuThreshold: initialConfig.cpuThreshold,
          rrIndex,
          isOnWebDomain,
          primaryUrl: PRODUCTION_BOOTSTRAP_BACKUPS[0] || primaryServer.url
        });
        rrIndex = bootPick.nextRrIndex;
        if (bootPick.selectedUrl) {
          axios.defaults.baseURL = `${bootPick.selectedUrl}/api`;
        }
        return initialConfig;
      }
      const seededServers = [...buildSeedBackupServers(normalizedPrimaryUrl), primaryServer];
      const bootSeeded = selectBackendNode({
        policy: 'round-robin',
        servers: seededServers,
        rrIndex,
        isOnWebDomain,
        primaryUrl: primaryServer.url
      });
      rrIndex = bootSeeded.nextRrIndex;
      if (bootSeeded.selectedUrl) {
        axios.defaults.baseURL = `${bootSeeded.selectedUrl}/api`;
      }
      return {
        policy: 'round-robin',
        manualSelectedServerId: null,
        cpuThreshold: 80,
        servers: seededServers
      };
    } catch (e) {
      const normalizedPrimaryUrl = normalizeUrl(primaryServer.url);
      const seededServers = [...buildSeedBackupServers(normalizedPrimaryUrl), primaryServer];
      const fallbackUrl = seededServers[Math.abs(rrIndex) % seededServers.length]?.url || normalizedPrimaryUrl;
      axios.defaults.baseURL = `${fallbackUrl}/api`;
      return {
        policy: 'round-robin',
        manualSelectedServerId: null,
        cpuThreshold: 80,
        servers: seededServers
      };
    }
  });

  const trafficConfigRef = useRef(trafficConfig);
  useEffect(() => {
    trafficConfigRef.current = trafficConfig;
  }, [trafficConfig]);

  // Global student portal Under Maintenance state (synced via public-config, /maintenance & sockets)
  const [maintenanceMode, setMaintenanceMode] = useState({
    enabled: false,
    endsAt: null,
    message: '',
    startedAt: null,
    startedByName: ''
  });

  const refreshMaintenanceMode = async () => {
    try {
      const currentConfig = trafficConfigRef.current || trafficConfig;
      const primaryServer = getPrimaryEnvServer();
      const { selectedUrl } = selectBackendNode({
        policy: currentConfig.policy,
        servers: currentConfig.servers,
        manualSelectedServerId: currentConfig.manualSelectedServerId,
        cpuThreshold: currentConfig.cpuThreshold,
        rrIndex,
        isOnWebDomain,
        primaryUrl: primaryServer.url
      });
      const baseUrl = normalizeUrl(selectedUrl || primaryServer.url);
      const res = await axios.get(`${baseUrl}/api/traffic/maintenance`, { timeout: 4000, _skipOutagePopup: true });
      if (res.data?.maintenanceMode) {
        setMaintenanceMode(res.data.maintenanceMode);
      }
    } catch {
      // ignore fallback
    }
  };

  // Fetch public config (active servers list + policy)
  const refreshTrafficConfig = async () => {
    const primaryServer = getPrimaryEnvServer();
    if (isLocalDevTarget) {
      const localConfig = {
        policy: 'failover',
        manualSelectedServerId: null,
        cpuThreshold: 80,
        servers: [primaryServer]
      };
      setTrafficConfig(localConfig);
      await refreshMaintenanceMode();
      return;
    }
    try {
      const knownServers = trafficConfigRef.current.servers || [];
      // Prefer known online non-primary/healthy servers first so dead/suspended nodes don't trigger repeated 503 console errors
      const onlineKnownUrls = knownServers
        .filter(s => s && s.url && s.isActive !== false && s.status === 'online')
        .map(s => normalizeUrl(s.url));
      const offlineKnownSet = new Set(
        knownServers
          .filter(s => s && s.url && (s.status === 'offline' || s.isActive === false))
          .map(s => normalizeUrl(s.url))
      );

      const rotateStart = onlineKnownUrls.length > 1 ? Math.floor(Math.random() * onlineKnownUrls.length) : 0;
      const rotatedOnline = [
        ...onlineKnownUrls.slice(rotateStart),
        ...onlineKnownUrls.slice(0, rotateStart)
      ];

      const candidates = [
        ...rotatedOnline,
        ...(offlineKnownSet.has(normalizeUrl(primaryServer.url)) ? [] : [primaryServer.url]),
        ...getConfiguredEnvBackupUrls(),
        ...PRODUCTION_BOOTSTRAP_BACKUPS,
        ...(knownServers.map(s => s.url) || []),
        primaryServer.url
      ].filter(Boolean);

      const uniqueCandidates = [...new Set(candidates.map(u => normalizeUrl(u)))];

      const probeConfigNode = async (baseUrl) => {
        const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const timerId = controller ? setTimeout(() => controller.abort(), 2500) : null;
        try {
          const resp = await fetch(`${baseUrl}/api/traffic/public-config`, {
            method: 'GET',
            credentials: 'include',
            headers: { Accept: 'application/json' },
            signal: controller ? controller.signal : undefined
          });
          if (!resp.ok) {
            const httpErr = { response: { status: resp.status } };
            recordNodeFailure(baseUrl, httpErr);
            if (resp.status >= 502 && resp.status <= 504) {
              recordNodeFailure(baseUrl, httpErr);
            }
            return null;
          }
          const payload = await resp.json().catch(() => null);
          if (payload && Array.isArray(payload.servers)) {
            recordNodeSuccess(baseUrl);
            return payload;
          }
          return null;
        } catch (e) {
          recordNodeFailure(baseUrl, e);
          recordNodeFailure(baseUrl, e);
          return null;
        } finally {
          if (timerId) clearTimeout(timerId);
        }
      };

      const raceWaveForFirstConfig = (waveUrls = []) =>
        new Promise((resolve) => {
          let pending = waveUrls.length;
          let resolved = false;
          let fallbackPayload = null;
          if (pending === 0) return resolve(null);

          waveUrls.forEach((url) => {
            probeConfigNode(url).then((payload) => {
              if (resolved) return;
              if (payload && (payload.apiVersion || typeof payload.cpuThreshold === 'number')) {
                resolved = true;
                resolve(payload);
                return;
              }
              if (payload && !fallbackPayload) {
                fallbackPayload = payload;
              }
              pending -= 1;
              if (pending === 0 && !resolved) {
                resolve(fallbackPayload);
              }
            });
          });
        });

      let data = null;
      // Race waves of up to 4 candidates: resolves IMMEDIATELY as soon as the first healthy node replies (~150ms instead of waiting 4000ms for dead nodes)
      for (let i = 0; i < uniqueCandidates.length && !data; i += 4) {
        const wave = uniqueCandidates.slice(i, i + 4);
        data = await raceWaveForFirstConfig(wave);
      }

      if (!data) return;

      if (data.maintenanceMode) {
        setMaintenanceMode(data.maintenanceMode);
      }

      setTrafficConfig(prev => {
        const normalizedPrimaryUrl = normalizeUrl(primaryServer.url);
        const dbServers = (data.servers || []).map(dbS => {
          const cleanUrl = normalizeUrl(dbS.url);
          const isPrimary = cleanUrl === normalizedPrimaryUrl || Boolean(dbS.isPrimary);
          return {
            id: dbS.id || dbS._id,
            name: dbS.name || (cleanUrl === normalizedPrimaryUrl ? primaryServer.name : cleanUrl),
            url: cleanUrl,
            isPrimary,
            status: dbS.status || 'unknown',
            isStale: Boolean(dbS.isStale),
            lastHealthCheck: dbS.lastHealthCheck || null,
            responseTime: dbS.responseTime || 0,
            cpuUsage: dbS.cpuUsage ?? null,
            memoryUsage: dbS.memoryUsage ?? null,
            isActive: dbS.isActive !== undefined ? dbS.isActive : true
          };
        });

        // Respect DB status/activation for all nodes including primary; only fall back to env primary if DB list is empty
        const merged = dbServers.length > 0 ? dbServers : [primaryServer];

        // Ensure active policy from DB applies directly to student traffic
        const nextConfig = {
          policy: data.policy || prev.policy || 'round-robin',
          manualSelectedServerId: data.manualSelectedServerId !== undefined ? data.manualSelectedServerId : prev.manualSelectedServerId,
          cpuThreshold: data.cpuThreshold !== undefined ? Number(data.cpuThreshold) : (prev.cpuThreshold || 80),
          servers: merged
        };

        trafficConfigRef.current = nextConfig;
        localStorage.setItem('trafficConfig', JSON.stringify(nextConfig));
        return nextConfig;
      });
    } catch (err) {
      console.error('Failed to fetch public traffic config, using local cache:', err);
    }
  };

  // Background config sync for traffic routing (single effect without duplicate listeners)
  useEffect(() => {
    const syncConfig = async () => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      if (typeof document !== 'undefined' && document.hidden) return;
      await refreshTrafficConfig();
    };

    const triggerWakeRecovery = () => {
      lastResumeAt = Date.now();
      consecutiveGlobalFailures = 0;
      resetClientHealthRegistry();
      if (activeOutageSwalOpen) {
        activeOutageSwalOpen = false;
        Swal.close();
      }
    };

    const handleBackOnline = () => {
      triggerWakeRecovery();
      lastOutagePopupAt = 0;
      setTimeout(() => refreshTrafficConfig(), 800);
    };

    const handleVisibilityResume = () => {
      if (typeof document !== 'undefined' && !document.hidden) {
        triggerWakeRecovery();
      }
    };

    const handleWindowFocus = () => {
      triggerWakeRecovery();
    };

    // Detect OS/tab sleep clock jumps even when the tab remained focused before sleep
    let lastHeartbeatAt = Date.now();
    const sleepDetectorId = setInterval(() => {
      const now = Date.now();
      if (now - lastHeartbeatAt > 10000) {
        triggerWakeRecovery();
      }
      lastHeartbeatAt = now;
    }, 2000);

    syncConfig();
    const jitteredIntervalMs = 60000 + Math.floor(Math.random() * 15000);
    const intervalId = setInterval(syncConfig, jitteredIntervalMs);
    window.addEventListener('online', handleBackOnline);
    window.addEventListener('focus', handleWindowFocus);
    window.addEventListener('pageshow', handleWindowFocus);
    document.addEventListener('visibilitychange', handleVisibilityResume);

    return () => {
      clearInterval(intervalId);
      clearInterval(sleepDetectorId);
      window.removeEventListener('online', handleBackOnline);
      window.removeEventListener('focus', handleWindowFocus);
      window.removeEventListener('pageshow', handleWindowFocus);
      document.removeEventListener('visibilitychange', handleVisibilityResume);
    };
  }, []);

  const userIdStr = user?._id || '';

  // Distribute persistent WebSocket connections deterministically per userId across all healthy low-memory servers
  // instead of piling 100% of sockets onto Primary (Server 1). Cross-instance Mongo bridge handles multi-node events.
  const getSocketUrl = () => {
    const currentConfig = trafficConfig;
    const primaryServer = getPrimaryEnvServer();
    const { selectedUrl } = selectSocketNode({
      userId: userIdStr,
      policy: currentConfig.policy,
      servers: currentConfig.servers,
      manualSelectedServerId: currentConfig.manualSelectedServerId,
      isOnWebDomain,
      primaryUrl: primaryServer.url
    });
    return selectedUrl || primaryServer.url;
  };

  const socketUrl = getSocketUrl();

  // Set up socket connection based on current active backend server
  useEffect(() => {
    if (userIdStr) {
      console.log(`Connecting socket to: ${socketUrl}`);
      const newSocket = io(socketUrl, {
        withCredentials: true,
        transports: ['websocket', 'polling'], // Prioritize WebSocket to prevent session-affinity mismatches across multi-instance URLs
        auth: { userId: userIdStr, role: user?.role },
        query: { userId: userIdStr, role: user?.role },
        reconnection: true,
        reconnectionAttempts: Infinity,
        reconnectionDelay: 2000,
        reconnectionDelayMax: 15000,
        randomizationFactor: 0.5
      });
      let socketErrors = 0;
      newSocket.on('connect', () => {
        socketErrors = 0;
        recordNodeSuccess(socketUrl);
      });
      newSocket.on('maintenance-updated', (nextMaintenance) => {
        if (nextMaintenance && typeof nextMaintenance === 'object') {
          setMaintenanceMode(nextMaintenance);
        } else {
          refreshMaintenanceMode();
        }
      });
      newSocket.on('focus-mode-updated', (payload) => {
        if (payload?.batchId) {
          focusModeUpdaterRef.current?.(payload);
        }
      });
      newSocket.on('connect_error', (err) => {
        socketErrors += 1;
        recordNodeFailure(socketUrl, err);
        if (socketErrors >= 2) {
          socketErrors = 0;
          setTrafficConfig(prev => ({ ...prev })); // Re-evaluate getSocketUrl() to fail over to a healthy node
          refreshTrafficConfig();
        }
      });

      setSocket(newSocket);

      return () => {
        newSocket.disconnect();
      };
    } else {
      setSocket(null);
    }
  }, [userIdStr, socketUrl]);

  // Set up axios interceptors for header and dynamic load-balancing
  useEffect(() => {
    // 1. Request Interceptor
    const requestInterceptor = axios.interceptors.request.use((config) => {
      // Preserve explicit x-user-id when supplied (e.g. launching an isolated test-student tab from staff credentials)
      let parsedStoredUser = null;
      const storedUser = getActiveStoredUserRaw();
      if (storedUser) {
        try {
          parsedStoredUser = JSON.parse(storedUser);
        } catch (e) {}
      }
      if (!config.headers['x-user-id'] && parsedStoredUser?._id) {
        config.headers['x-user-id'] = parsedStoredUser._id;
      }

      const activeCacheUserId = config.headers['x-user-id'] || userIdRefForRefresh.current || '';
      const activeUserRole = String(
        config._clientCacheRole ||
          (config.headers['x-user-id'] && parsedStoredUser?._id && String(config.headers['x-user-id']) === String(parsedStoredUser._id)
            ? parsedStoredUser.role
            : '') ||
          userRoleRef.current ||
          parsedStoredUser?.role ||
          ''
      ).trim().toLowerCase();

      config._clientCacheRole = activeUserRole;
      // Admin and mentor panels always fetch dynamic live data (client cache is reserved for students only)
      if (activeUserRole === 'admin' || activeUserRole === 'mentor') {
        config._bypassCache = true;
      }

      // Serve GET responses from in-memory session cache on sidebar switches unless bypassed or manually reloaded
      if (!config._retryCount && !shouldBypassClientCache(config)) {
        const cached = getCachedApiResponse(activeCacheUserId, config);
        if (cached) {
          config.adapter = () =>
            Promise.resolve({
              data: cached.data,
              status: cached.status || 200,
              statusText: cached.statusText || 'OK',
              headers: cached.headers || {},
              config,
              _fromClientCache: true
            });
          return config;
        }

        if (!shouldForceNetworkRefresh(config)) {
          const inFlight = getInFlightRequest(activeCacheUserId, config);
          if (inFlight) {
            config.adapter = async () => {
              const liveRes = await inFlight.promise;
              return {
                data: liveRes.data,
                status: liveRes.status || 200,
                statusText: liveRes.statusText || 'OK',
                headers: liveRes.headers || {},
                config,
                _fromClientCache: true
              };
            };
            return config;
          }
          const deferred = createInFlightDeferred(activeCacheUserId, config);
          if (deferred) {
            config._clientCacheDeferred = deferred;
          }
        }
        config._clientCacheUserId = activeCacheUserId;
      }

      // Skip dynamic node routing if URL is already absolute OR if this is a failover retry pinned to a fallback node
      if (
        (config.url && (config.url.startsWith('http://') || config.url.startsWith('https://'))) ||
        (config._retryCount > 0 && config.baseURL) ||
        (config._stickyNode && config.baseURL)
      ) {
        return config;
      }

      const currentConfig = trafficConfigRef.current;
      const primaryServer = getPrimaryEnvServer();

      // Deterministically select backend node based on active routing policy
      const { selectedUrl: pickedUrl, nextRrIndex, allNodesUnavailable } = selectBackendNode({
        policy: currentConfig.policy,
        servers: currentConfig.servers,
        manualSelectedServerId: currentConfig.manualSelectedServerId,
        cpuThreshold: currentConfig.cpuThreshold,
        rrIndex,
        isOnWebDomain,
        primaryUrl: primaryServer.url
      });

      let selectedUrl = pickedUrl;
      if (allNodesUnavailable && isOnWebDomain && PRODUCTION_BOOTSTRAP_BACKUPS.length > 0) {
        const primaryEntry = (currentConfig.servers || []).find(s => normalizeUrl(s.url) === normalizeUrl(primaryServer.url));
        if (!primaryEntry || primaryEntry.status === 'offline') {
          selectedUrl = PRODUCTION_BOOTSTRAP_BACKUPS[Math.abs(rrIndex) % PRODUCTION_BOOTSTRAP_BACKUPS.length];
        }
      }

      if (allNodesUnavailable) {
        console.warn('[TrafficRouter] All registered backend nodes are currently unavailable or in cooldown. Defaulting to live bootstrap endpoint.');
      }

      rrIndex = nextRrIndex;
      config.baseURL = `${selectedUrl}/api`;
      return config;
    });

    // 2. Response Interceptor for Automatic Failover & Safe Retry
    const responseInterceptor = axios.interceptors.response.use(
      (response) => {
        if (response._fromClientCache) {
          return response;
        }
        // Record node success to clear cooldown upon recovery
        consecutiveGlobalFailures = 0;
        lastFailureAt = 0;
        if (activeOutageSwalOpen) {
          activeOutageSwalOpen = false;
          Swal.close();
        }
        if (response.config && response.config.baseURL) {
          recordNodeSuccess(response.config.baseURL);
        }

        const reqCfg = response.config || {};
        const reqMethod = String(reqCfg.method || 'get').toLowerCase();
        const cacheUserId = reqCfg._clientCacheUserId || reqCfg.headers?.['x-user-id'] || userIdRefForRefresh.current || '';
        if (reqMethod === 'get') {
          setCachedApiResponse(cacheUserId, reqCfg, response);
          reqCfg._clientCacheDeferred?.resolve(response);
        } else if (['post', 'put', 'patch', 'delete'].includes(reqMethod)) {
          invalidateCacheForMutation(reqCfg.url, cacheUserId);
        }

        return response;
      },
      async (error) => {
        const originalRequest = error.config;
        const status = error.response?.status;
        const now = Date.now();
        const isBrowserOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
        const isTabHidden = typeof document !== 'undefined' && document.hidden;
        const isInWakeGrace = (now - lastResumeAt) < RESUME_GRACE_MS;
        const isNetworkCut = !error.response;
        const isCompilerSandboxOnly = Boolean(error.response?.data?.isNetworkOrCompilerInfra);
        const isNodeOrEdgeFailure =
          !isCompilerSandboxOnly && (
            isNetworkCut ||
            status >= 500 ||
            status === 429 ||
            (status === 403 && !error.response?.data?.isBlocked && !error.response?.data?.isSuspended)
          );

        if (originalRequest && originalRequest.baseURL && isNodeOrEdgeFailure && !isBrowserOffline && !isInWakeGrace) {
          recordNodeFailure(originalRequest.baseURL, error);
        }

        // Idempotency check: retry GET/HEAD/OPTIONS across up to MAX_IDEMPOTENT_FAILOVER_RETRIES distinct healthy nodes
        if (
          !isBrowserOffline &&
          originalRequest &&
          !originalRequest._skipFailoverRetry &&
          shouldRetryRequest(error, originalRequest, { maxRetries: MAX_IDEMPOTENT_FAILOVER_RETRIES })
        ) {
          originalRequest._retryCount = (originalRequest._retryCount || 0) + 1;

          const currentConfig = trafficConfigRef.current;
          const currentBaseURL = originalRequest.baseURL;
          originalRequest._triedUrls = Array.isArray(originalRequest._triedUrls) ? originalRequest._triedUrls : [];
          if (currentBaseURL) {
            originalRequest._triedUrls.push(currentBaseURL);
          }

          let fallbackServer = getFallbackServer(currentConfig.servers, currentBaseURL, {
            isOnWebDomain,
            rrIndex,
            excludeUrls: originalRequest._triedUrls
          });

          // If cached trafficConfig nodes were all stale/offline, fail over across live bootstrap backups
          if (!fallbackServer && !isLocalDevTarget) {
            const triedNorm = new Set(
              [currentBaseURL, ...originalRequest._triedUrls]
                .filter(Boolean)
                .map(u => normalizeUrl(u).replace(/\/api$/, ''))
            );
            const bootstrapCandidates = [...getConfiguredEnvBackupUrls(), ...PRODUCTION_BOOTSTRAP_BACKUPS]
              .map(u => normalizeUrl(u))
              .filter(u => u && !triedNorm.has(u));
            if (bootstrapCandidates.length > 0) {
              const pickUrl = bootstrapCandidates[Math.abs(rrIndex) % bootstrapCandidates.length];
              fallbackServer = { name: 'Bootstrap Backup', url: pickUrl };
            }
          }

          if (fallbackServer) {
            rrIndex = rrIndex + 1;
            originalRequest.baseURL = `${normalizeUrl(fallbackServer.url)}/api`;
            console.warn(`Idempotent request failed on ${currentBaseURL}. Retrying (${originalRequest._retryCount}/${MAX_IDEMPOTENT_FAILOVER_RETRIES}) on fallback node: ${fallbackServer.name} (${fallbackServer.url})`);
            return axios(originalRequest);
          }
        }

        // Ignore transient wake-up / hidden-tab errors and passive background polls
        if (
          isNodeOrEdgeFailure &&
          !originalRequest?._skipOutagePopup &&
          !axios.isCancel?.(error) &&
          !isTabHidden &&
          !isInWakeGrace
        ) {
          if (now - lastFailureAt > FAILURE_WINDOW_MS) {
            consecutiveGlobalFailures = 0;
          }
          lastFailureAt = now;
          consecutiveGlobalFailures += 1;

          const currentConfig = trafficConfigRef.current;
          const primaryServer = getPrimaryEnvServer();
          const { allNodesUnavailable, selectedUrl: probeBase } = selectBackendNode({
            policy: currentConfig.policy,
            servers: currentConfig.servers,
            manualSelectedServerId: currentConfig.manualSelectedServerId,
            cpuThreshold: currentConfig.cpuThreshold,
            rrIndex,
            isOnWebDomain,
            primaryUrl: primaryServer.url
          });

          if (
            (isBrowserOffline || (allNodesUnavailable && consecutiveGlobalFailures >= 2) || consecutiveGlobalFailures >= OUTAGE_FAILURE_THRESHOLD) &&
            !Swal.isVisible() &&
            !isProbingConnectivity &&
            now - lastOutagePopupAt > OUTAGE_POPUP_COOLDOWN_MS
          ) {
            let confirmedOutage = isBrowserOffline;
            if (!confirmedOutage) {
              isProbingConnectivity = true;
              try {
                await axios.get(`${normalizeUrl(probeBase || primaryServer.url)}/api/health/live`, {
                  timeout: 5000,
                  _skipOutagePopup: true,
                  _retryCount: MAX_IDEMPOTENT_FAILOVER_RETRIES
                });
                // Platform IS reachable; failures were from stale sockets or a slow endpoint
                consecutiveGlobalFailures = 0;
                confirmedOutage = false;
              } catch {
                confirmedOutage = true;
              } finally {
                isProbingConnectivity = false;
              }
            }

            if (confirmedOutage) {
              try {
                window.dispatchEvent(
                  new CustomEvent('ssms:network-outage', { detail: { isBrowserOffline, isNetworkCut, timestamp: Date.now() } })
                );
              } catch { /* ignore */ }
            }

            if (confirmedOutage && !Swal.isVisible()) {
              lastOutagePopupAt = Date.now();
              activeOutageSwalOpen = true;
              const popupTitle = isBrowserOffline
                ? 'No Internet Connection'
                : isNetworkCut
                  ? 'Network / Connection Issue'
                  : 'Server Busy — Please Wait';
              const popupHtml = isBrowserOffline
                ? '<p style="font-size:14px;line-height:1.6;">Your device appears to be <strong>offline</strong>.<br/><br/>Please check your <strong>Wi-Fi or mobile internet</strong> and click <strong>Retry Connection</strong>. Your saved progress and attendance remain safe.</p>'
                : isNetworkCut
                  ? '<p style="font-size:14px;line-height:1.6;">Unable to reach the platform from your current internet connection.<br/><br/>Please check your <strong>Wi-Fi, mobile data, VPN, or college firewall</strong> and try <strong>Retry Connection</strong> (or switch networks). Your saved progress remains safe.</p>'
                  : '<p style="font-size:14px;line-height:1.6;">The server is currently experiencing high traffic or restarting.<br/><br/>Please wait <strong>2 to 5 minutes</strong> before refreshing the page. Your saved progress and attendance records remain safe.</p>';

              Swal.fire({
                icon: isNetworkCut ? 'info' : 'warning',
                title: popupTitle,
                html: popupHtml,
                confirmButtonText: isNetworkCut ? 'OK' : 'OK, I Will Wait',
                showDenyButton: true,
                denyButtonText: 'Retry Connection',
                confirmButtonColor: '#10b981',
                denyButtonColor: '#6366f1'
              }).then((result) => {
                activeOutageSwalOpen = false;
                if (result.isDenied) {
                  consecutiveGlobalFailures = 0;
                  lastOutagePopupAt = 0;
                  resetClientHealthRegistry();
                  refreshTrafficConfig();
                }
              });
            }
          }
        }
        originalRequest?._clientCacheDeferred?.reject(error);
        return Promise.reject(error);
      }
    );

    return () => {
      axios.interceptors.request.eject(requestInterceptor);
      axios.interceptors.response.eject(responseInterceptor);
    };
  }, []);

  // Check if user is logged in on mount (supports isolated per-tab ?testBatch=... student sessions)
  useEffect(() => {
    const fetchUser = async () => {
      try {
        const searchParams = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
        const requestedTestBatchId = searchParams ? searchParams.get('testBatch') : null;
        if (requestedTestBatchId) {
          const staffRaw = localStorage.getItem('user');
          const staffUser = staffRaw ? JSON.parse(staffRaw) : null;
          if (staffUser?._id && ['admin', 'mentor'].includes(staffUser.role)) {
            const { data } = await axios.post(
              '/auth/test-student-panel',
              { batchId: requestedTestBatchId },
              { headers: { 'x-user-id': staffUser._id }, timeout: 12000 }
            );
            const batchLabel = data?.testBatch?.batchName || '';
            try {
              window.sessionStorage.setItem(TAB_USER_STORAGE_KEY, JSON.stringify(data));
              window.sessionStorage.setItem(TAB_TEST_BATCH_STORAGE_KEY, batchLabel);
              const nextUrl = window.location.pathname;
              window.history.replaceState({}, '', nextUrl);
            } catch { /* ignore storage/history error */ }
            setIsTestStudentTab(true);
            setTabTestBatchName(batchLabel);
            setUser(data);
            setLoading(false);
            return;
          }
        }
      } catch (err) {
        console.error('Failed to initialize isolated test student tab:', err);
      }

      const storedUser = getActiveStoredUserRaw();
      if (storedUser) {
        try {
          const parsedUser = JSON.parse(storedUser);
          if (!parsedUser || !parsedUser._id || !parsedUser.role) {
            clearActiveUserFromStorage();
            setUser(null);
            setLoading(false);
            return;
          }
          setUser(parsedUser); // Set immediately for fast UI
          setLoading(false); // Unblock UI immediately so app does not get stuck on 'Loading SSMS...'
          
          // Then fetch fresh data in background with timeout
          if (parsedUser && parsedUser._id) {
            try {
              const { data } = await axios.get('/auth/profile', {
                headers: { 'x-user-id': parsedUser._id },
                timeout: 6000
              });
              setUser(data);
              persistActiveUserToStorage(data);
            } catch (err) {
              if (err.response && err.response.status === 401) {
                console.warn('Session expired, clearing stored user');
                setUser(null);
                clearActiveUserFromStorage();
              }
            }
          }
          return;
        } catch (error) {
          console.error('Error parsing stored user:', error);
        }
      }
      setLoading(false);
    };
    fetchUser();
  }, []);

  const login = async (email, password) => {
    const triedUrls = [];
    let lastError = null;
    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        let reqConfig = {};
        if (attempt > 0) {
          const fallback = getFallbackServer(
            trafficConfigRef.current.servers,
            triedUrls[triedUrls.length - 1] || '',
            { isOnWebDomain, rrIndex: rrIndex + attempt, excludeUrls: triedUrls }
          );
          if (!fallback) break;
          reqConfig = {
            baseURL: `${normalizeUrl(fallback.url)}/api`,
            _retryCount: attempt,
            _skipFailoverRetry: true
          };
        }
        const { data } = await axios.post('/auth/login', { email, password }, reqConfig);
        setUser(data);
        localStorage.setItem('user', JSON.stringify(data));
        return data;
      } catch (err) {
        lastError = err;
        const failedBase = normalizeUrl(err?.config?.baseURL || '');
        if (failedBase && !triedUrls.includes(failedBase)) {
          triedUrls.push(failedBase);
        }
        if (!isTransientNodeFailure(err)) {
          throw err;
        }
        if (failedBase) {
          recordNodeFailure(failedBase, err);
          recordNodeFailure(failedBase, err);
        }
        if (attempt === 0) {
          await refreshTrafficConfig();
        }
      }
    }
    throw lastError;
  };

  const register = async (name, email, password, role) => {
    const { data } = await axios.post('/auth/register', { name, email, password, role });
    setUser(data);
    localStorage.setItem('user', JSON.stringify(data));
    return data;
  };

  // Global Active Batch State
  const [batchesList, setBatchesList] = useState([]);
  const [isLoadingBatches, setIsLoadingBatches] = useState(false);
  const [isBatchModalOpen, setIsBatchModalOpen] = useState(false);

  // Initialize selected batch from localStorage
  const [selectedBatchId, setSelectedBatchIdState] = useState(() => {
    const saved = localStorage.getItem('selectedBatchId');
    return (saved && saved !== 'all') ? saved : '';
  });
  const [selectedBatchName, setSelectedBatchNameState] = useState(() => {
    return localStorage.getItem('selectedBatchName') || '';
  });
  const [selectedBatch, setSelectedBatch] = useState(null);

  const clearBatchSelection = useCallback(() => {
    setSelectedBatch(null);
    setSelectedBatchIdState('');
    setSelectedBatchNameState('');
    localStorage.removeItem('selectedBatchId');
    localStorage.removeItem('selectedBatchName');
    if (user?.role === 'admin' || user?.role === 'mentor') {
      setIsBatchModalOpen(true);
    }
  }, [user?.role]);

  const selectBatch = useCallback((batchInput) => {
    if (!batchInput) return;
    let batchObj = null;
    if (typeof batchInput === 'string') {
      batchObj = batchesList.find(b => b._id.toString() === batchInput.toString());
    } else if (batchInput && batchInput._id) {
      batchObj = batchInput;
    }

    if (!batchObj || !batchObj._id) return;

    setSelectedBatch(batchObj);
    setSelectedBatchIdState(batchObj._id);
    setSelectedBatchNameState(batchObj.batchName || '');
    localStorage.setItem('selectedBatchId', batchObj._id);
    localStorage.setItem('selectedBatchName', batchObj.batchName || '');
    setIsBatchModalOpen(false);
  }, [batchesList]);

  const setSelectedBatchId = useCallback((batchId) => {
    if (!batchId || batchId === 'all') {
      clearBatchSelection();
    } else {
      selectBatch(batchId);
    }
  }, [clearBatchSelection, selectBatch]);

  const openBatchModal = useCallback(() => {
    setIsBatchModalOpen(true);
  }, []);

  const closeBatchModal = useCallback(() => {
    // Cannot close modal if no valid batch is selected for admin
    if (selectedBatchId) {
      setIsBatchModalOpen(false);
    }
  }, [selectedBatchId]);

  const userRef = useRef(user);
  userRef.current = user;

  const fetchGlobalBatches = useCallback(async () => {
    const activeUser = userRef.current;
    if (!activeUser) return;
    setIsLoadingBatches(true);
    try {
      let sortedBatches = [];
      if (activeUser?.role === 'student') {
        const { data } = await axios.get('/enrollments/my');
        if (Array.isArray(data)) {
          sortedBatches = data
            .filter(e => e.status === 'approved' && e.batchId)
            .map(e => ({
              ...e.batchId,
              studentFocusOverride: e.focusModeOverride || ''
            }));
        }
      } else {
        const { data } = await axios.get('/batches');
        let rawBatches = Array.isArray(data) ? data : [];
        if (activeUser?.role === 'mentor') {
          const uId = (activeUser?._id || '').toString();
          rawBatches = rawBatches.filter(b => {
            const mId = (b.mentorId?._id || b.mentorId)?.toString();
            const inMentors = Array.isArray(b.mentors) && b.mentors.some(m => (m?._id || m)?.toString() === uId);
            return mId === uId || inMentors;
          });
        }
        sortedBatches = [...rawBatches].sort((a, b) => new Date(b.createdAt || b.startDate) - new Date(a.createdAt || a.startDate));
      }
      setBatchesList(sortedBatches);

      if (activeUser?.role === 'admin' || activeUser?.role === 'mentor') {
        const savedBatchId = localStorage.getItem('selectedBatchId');
        if (savedBatchId && savedBatchId !== 'all') {
          const matchedBatch = sortedBatches.find(b => b._id.toString() === savedBatchId.toString());
          if (matchedBatch) {
            // Valid batch found and confirmed by backend!
            setSelectedBatch(matchedBatch);
            setSelectedBatchIdState(matchedBatch._id);
            setSelectedBatchNameState(matchedBatch.batchName || '');
            localStorage.setItem('selectedBatchId', matchedBatch._id);
            localStorage.setItem('selectedBatchName', matchedBatch.batchName || '');
            setIsBatchModalOpen(false);
          } else {
            // Selected batch was deleted or is invalid
            console.warn(`Saved batch ID ${savedBatchId} no longer exists in available batches.`);
            setSelectedBatch(null);
            setSelectedBatchIdState('');
            setSelectedBatchNameState('');
            localStorage.removeItem('selectedBatchId');
            localStorage.removeItem('selectedBatchName');
            setIsBatchModalOpen(true);
          }
        } else {
          // No batch selected yet! Mandatory selection for admin and mentor
          setSelectedBatch(null);
          setSelectedBatchIdState('');
          setSelectedBatchNameState('');
          localStorage.removeItem('selectedBatchId');
          localStorage.removeItem('selectedBatchName');
          setIsBatchModalOpen(true);
        }
      } else if (sortedBatches.length > 0) {
        const savedBatchId = localStorage.getItem('selectedBatchId');
        const matched = sortedBatches.find(b => b._id.toString() === savedBatchId);
        const active = matched || sortedBatches[0];
        setSelectedBatch(active);
        setSelectedBatchIdState(active._id);
        setSelectedBatchNameState(active.batchName || '');
        localStorage.setItem('selectedBatchId', active._id);
        localStorage.setItem('selectedBatchName', active.batchName || '');
      } else if (activeUser?.role === 'student') {
        setSelectedBatch(null);
        setSelectedBatchIdState('');
        setSelectedBatchNameState('');
        localStorage.removeItem('selectedBatchId');
        localStorage.removeItem('selectedBatchName');
      }
    } catch (err) {
      console.error('Error fetching global batches:', err);
    } finally {
      setIsLoadingBatches(false);
    }
  }, [user?._id, user?.role]);

  useEffect(() => {
    if (!user?._id || user?.role !== 'student') {
      setStudentSessionCheckedIn(false);
    }
  }, [user?._id, user?.role]);

  useEffect(() => {
    if (user?._id) {
      fetchGlobalBatches();
    }
  }, [user?._id, user?.role, fetchGlobalBatches]);

  const activeBatch = selectedBatch || batchesList.find(b => b._id.toString() === selectedBatchId?.toString()) || batchesList[0] || null;
  const isEffectiveStudentFocusBatch = (b) => {
    if (!b) return false;
    const override = String(b.studentFocusOverride || '');
    if (b.focusModeEnabled) {
      return override !== 'released';
    }
    return override === 'included';
  };
  const activeFocusBatch =
    user?.role === 'student'
      ? (batchesList.find(isEffectiveStudentFocusBatch) || null)
      : (activeBatch?.focusModeEnabled ? activeBatch : null);
  const focusModeEnabled = Boolean(
    user?.role === 'student'
      ? activeFocusBatch
      : activeFocusBatch?.focusModeEnabled
  );

  const updateBatchFocusModeState = useCallback(({
    batchId,
    focusModeEnabled: nextEnabled,
    focusModeStartedAt = null,
    studentOverride,
    clearStudentOverrides = false
  } = {}) => {
    if (!batchId) return;
    const bIdStr = String(batchId);
    const applyPatch = (b) => {
      if (!b || String(b._id) !== bIdStr) return b;
      const patched = { ...b };
      if (nextEnabled !== undefined) {
        patched.focusModeEnabled = Boolean(nextEnabled);
      }
      if (focusModeStartedAt !== undefined) {
        patched.focusModeStartedAt = focusModeStartedAt || null;
      }
      if (clearStudentOverrides) {
        patched.studentFocusOverride = '';
      } else if (studentOverride !== undefined) {
        patched.studentFocusOverride = String(studentOverride || '');
      }
      return patched;
    };
    setBatchesList((prev) => prev.map(applyPatch));
    setSelectedBatch((prev) => (prev && String(prev._id) === bIdStr ? applyPatch(prev) : prev));
  }, []);
  focusModeUpdaterRef.current = updateBatchFocusModeState;
  const isBatchClosed = activeBatch 
    ? (activeBatch.status === 'Completed' || (activeBatch.endDate && new Date(activeBatch.endDate) <= new Date()))
    : false;
  const customPanelName = user?.role === 'admin' 
    ? 'SRAC 2.0' 
    : user?.role === 'mentor'
    ? "SRSMS - SaRu Student's Management System"
    : (activeBatch?.panelName?.trim() || 'SRSMS');
  const customPanelSubheading = user?.role === 'admin' 
    ? 'SR Admin Console & Maintenance System' 
    : user?.role === 'mentor'
    ? "SaRu Student's Management System"
    : (activeBatch?.panelSubheading?.trim() || "SaRu Student's Management System");

  const logout = async () => {
    const isolatedTab = isTabTestSessionActive();
    if (!isolatedTab) {
      try {
        await axios.post('/auth/logout');
      } catch (e) {}
    }
    setUser(null);
    clearActiveUserFromStorage();
    localStorage.removeItem('ssms_test_return_session');
    setReturnStaffSession(null);
    setIsTestStudentTab(false);
    setTabTestBatchName('');
    // Retain selectedBatchId and selectedBatchName in localStorage so that
    // upon reopening or logging back in, the administrator's preferred batch is restored.
    setSelectedBatch(null);
    setSelectedBatchIdState('');
    setSelectedBatchNameState('');
  };

  const openTestStudentNewTab = useCallback((batchId) => {
    if (!batchId || !user || !['admin', 'mentor'].includes(user.role)) {
      return false;
    }
    const targetUrl = `/student?testBatch=${encodeURIComponent(batchId)}`;
    const win = window.open(targetUrl, '_blank');
    if (win) {
      try { win.focus(); } catch {}
    }
    return Boolean(win);
  }, [user]);

  const closeTestStudentTab = useCallback(async () => {
    try {
      if (typeof document !== 'undefined' && document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen().catch(() => {});
      }
    } catch {}
    if (isTabTestSessionActive()) {
      clearActiveUserFromStorage();
      setIsTestStudentTab(false);
      setTabTestBatchName('');
      window.close();
      return null;
    }
    return exitTestStudentPanel();
  }, []);

  const enterTestStudentPanel = useCallback(async (batchId, returnRoute = '') => {
    if (!batchId || !user || !['admin', 'mentor'].includes(user.role)) {
      throw new Error('Only Admin or Mentor can launch the SaRu AI test student panel.');
    }
    const { data } = await axios.post('/auth/test-student-panel', { batchId });
    const backup = {
      user,
      batchId,
      batchName: data?.testBatch?.batchName || '',
      returnRoute: returnRoute || (typeof window !== 'undefined' ? window.location.pathname : '/')
    };
    localStorage.setItem('ssms_test_return_session', JSON.stringify(backup));
    setReturnStaffSession(backup);
    setUser(data);
    localStorage.setItem('user', JSON.stringify(data));
    return data;
  }, [user]);

  const exitTestStudentPanel = useCallback(async () => {
    let saved = returnStaffSession;
    if (!saved) {
      try {
        const raw = localStorage.getItem('ssms_test_return_session');
        saved = raw ? JSON.parse(raw) : null;
      } catch {
        saved = null;
      }
    }
    if (!saved?.user?._id) {
      return null;
    }
    const staffUser = saved.user;
    const returnRoute = saved.returnRoute || '/';
    localStorage.removeItem('ssms_test_return_session');
    setReturnStaffSession(null);
    try {
      if (typeof document !== 'undefined' && document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen().catch(() => {});
      }
    } catch {}
    localStorage.setItem('user', JSON.stringify(staffUser));
    setUser(staffUser);
    try {
      const { data } = await axios.get('/auth/profile', {
        headers: { 'x-user-id': staffUser._id },
        timeout: 6000
      });
      setUser(data);
      localStorage.setItem('user', JSON.stringify(data));
    } catch {
      // Keep restored staffUser if profile check is slow
    }
    return returnRoute;
  }, [returnStaffSession]);

  const updateUser = useCallback((userData) => {
    setUser((prev) => {
      const nextUser =
        userData && typeof userData === 'object' && prev && typeof prev === 'object'
          ? { ...prev, ...userData }
          : userData;
      persistActiveUserToStorage(nextUser);
      return nextUser;
    });
  }, []);

  const userIdRefForRefresh = useRef(user?._id || '');
  userIdRefForRefresh.current = user?._id || '';
  const userRoleRef = useRef(user?.role || '');
  userRoleRef.current = user?.role || '';

  useEffect(() => {
    if (user?.role === 'admin' || user?.role === 'mentor') {
      clearAllClientApiCache(user._id);
    }
  }, [user?._id, user?.role]);

  const refreshUser = useCallback(async () => {
    const storedUser = getActiveStoredUserRaw();
    const targetId = userIdRefForRefresh.current || (() => {
      try { return JSON.parse(storedUser || '{}')?._id; } catch { return null; }
    })();
    if (!targetId) return null;
    try {
      const { data } = await axios.get('/auth/profile', {
        headers: { 'x-user-id': targetId },
        timeout: 6000
      });
      setUser(data);
      persistActiveUserToStorage(data);
      return data;
    } catch (err) {
      if (err.response?.status === 401) {
        setUser(null);
        clearActiveUserFromStorage();
      }
      return null;
    }
  }, []);

  return (
    <AuthContext.Provider value={{ 
      user, 
      loading, 
      login, 
      register, 
      logout, 
      updateUser,
      refreshUser,
      returnStaffSession,
      isTestStudentTab,
      tabTestBatchName,
      openTestStudentNewTab,
      closeTestStudentTab,
      enterTestStudentPanel,
      exitTestStudentPanel,
      activeFocusBatch,
      focusModeEnabled,
      studentSessionCheckedIn,
      setStudentSessionCheckedIn,
      updateBatchFocusModeState,
      socket, 
      trafficConfig, 
      refreshTrafficConfig,
      maintenanceMode,
      setMaintenanceMode,
      refreshMaintenanceMode,
      selectedBatchId,
      setSelectedBatchId,
      selectedBatchName,
      selectedBatch,
      batchesList,
      isLoadingBatches,
      activeBatch,
      isBatchClosed,
      isBatchModalOpen,
      openBatchModal,
      closeBatchModal,
      selectBatch,
      clearBatchSelection,
      customPanelName,
      customPanelSubheading,
      fetchGlobalBatches
    }}>
      {children}
    </AuthContext.Provider>
  );
};

