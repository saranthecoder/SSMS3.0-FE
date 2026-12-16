import axios from 'axios';
import { getPrimaryEnvServer, isNodeEligible, normalizeUrl } from './trafficRouter.js';

const isPlaceholderAvatar = (val = '') => {
  const s = String(val || '').trim();
  return !s || s === 'default.jpg' || s.includes('dicebear') || s.includes('bottts');
};

const getOrderedMediaOrigins = ({ servers = null, defaultBaseURL = '', envApiUrl = '' } = {}) => {
  const isWeb =
    typeof window !== 'undefined' &&
    window.location.hostname !== 'localhost' &&
    window.location.hostname !== '127.0.0.1';

  let knownServers = Array.isArray(servers) ? servers : [];
  if (knownServers.length === 0 && typeof localStorage !== 'undefined') {
    try {
      const saved = localStorage.getItem('trafficConfig');
      const parsed = saved ? JSON.parse(saved) : null;
      if (Array.isArray(parsed?.servers)) {
        knownServers = parsed.servers;
      }
    } catch {}
  }

  const eligibleOrigins = knownServers
    .filter((s) => isNodeEligible(s, { isOnWebDomain: isWeb }))
    .map((s) => normalizeUrl(s.url))
    .filter(Boolean);

  const axiosOrigin = normalizeUrl(defaultBaseURL || axios.defaults.baseURL || '');
  const envOrigin = normalizeUrl(
    envApiUrl ||
      (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_URL ? import.meta.env.VITE_API_URL : '')
  );
  const primaryFallback = normalizeUrl(getPrimaryEnvServer(envOrigin || undefined)?.url || '');

  const ordered = [];
  const pushUnique = (origin) => {
    if (!origin) return;
    if (isWeb && (origin.includes('localhost') || origin.includes('127.0.0.1'))) return;
    if (!ordered.includes(origin)) ordered.push(origin);
  };

  // Prefer axios active node only if it isn't known-offline/in-cooldown when healthier nodes exist
  if (axiosOrigin && (eligibleOrigins.length === 0 || eligibleOrigins.includes(axiosOrigin))) {
    pushUnique(axiosOrigin);
  }
  eligibleOrigins.forEach(pushUnique);
  pushUnique(envOrigin);
  pushUnique(primaryFallback);

  return ordered;
};

/**
 * Resolves profile photos, uploaded avatars, and `/uploads/...` media paths cleanly
 * against an active, healthy backend server rather than an offline/stale VITE_API_URL.
 */
export const resolveMediaUrl = (rawPath, options = {}) => {
  const { fallback = '/logo.png' } = options || {};
  const trimmed = String(rawPath || '').trim();
  if (isPlaceholderAvatar(trimmed)) return fallback;

  if (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('data:') ||
    trimmed.startsWith('blob:')
  ) {
    return trimmed;
  }

  // Frontend public static assets (/avatars/..., /logo.png) load directly from frontend origin
  if (trimmed.startsWith('/avatars/') || trimmed === '/logo.png') {
    return trimmed;
  }

  const normalizedPath = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  if (normalizedPath.startsWith('/uploads/') || normalizedPath.startsWith('/api/')) {
    const origins = getOrderedMediaOrigins(options);
    return origins[0] ? `${origins[0]}${normalizedPath}` : normalizedPath;
  }

  return trimmed;
};

/**
 * Resolves an array of fallback URLs for `/uploads/...` paths across all healthy servers.
 */
export const getMediaFailoverUrls = (rawPath, options = {}) => {
  const { fallback = '/logo.png' } = options || {};
  const trimmed = String(rawPath || '').trim();
  if (isPlaceholderAvatar(trimmed)) return [fallback];

  const normalizedPath = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  if (!normalizedPath.startsWith('/uploads/') && !normalizedPath.startsWith('/api/')) {
    return [resolveMediaUrl(trimmed, options), fallback].filter(Boolean);
  }

  const origins = getOrderedMediaOrigins(options);
  const candidates = origins.map((origin) => `${origin}${normalizedPath}`);
  if (fallback && !candidates.includes(fallback)) candidates.push(fallback);
  return candidates;
};

/**
 * Reusable `<img onError>` handler that rotates `/uploads/...` images through healthy backend nodes
 * before gracefully falling back to `/logo.png` (or optional custom fallback).
 */
export const handleMediaImgError = (event, rawPath, fallback = '/logo.png') => {
  const img = event?.currentTarget;
  if (!img) return;
  const candidates = getMediaFailoverUrls(rawPath, { fallback });
  const tried = Number(img.dataset.mediaRetryIdx || 0);
  const currentSrc = img.getAttribute('src') || '';

  // Find next candidate that hasn't been tried yet
  let nextIdx = tried;
  while (nextIdx < candidates.length && candidates[nextIdx] === currentSrc) {
    nextIdx += 1;
  }
  if (nextIdx < candidates.length) {
    img.dataset.mediaRetryIdx = String(nextIdx + 1);
    img.src = candidates[nextIdx];
  } else if (fallback && currentSrc !== fallback) {
    img.src = fallback;
  }
};
