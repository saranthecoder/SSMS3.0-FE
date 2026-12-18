import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clearAllClientApiCache,
  getCachedApiResponse,
  getClientApiCacheStats,
  invalidateCacheForMutation,
  invalidateCacheForSocketEvent,
  invalidateClientApiCacheByPrefixes,
  markManualReloadActive,
  normalizeApiRequestKey,
  setCachedApiResponse,
  shouldBypassClientCache,
  shouldForceNetworkRefresh
} from './clientApiCache.js';

test('normalizeApiRequestKey strips origin, /api prefix, refresh flags and sorts params cleanly', () => {
  assert.equal(
    normalizeApiRequestKey('https://ssms3-0-be-lkvd.onrender.com/api/tasks/my-tasks?b=2&a=1&refresh=true&_t=123'),
    '/tasks/my-tasks?a=1&b=2'
  );
  assert.equal(
    normalizeApiRequestKey('/analytics/leaderboard/b1', { includeDrives: true, filter: 'all' }),
    '/analytics/leaderboard/b1?filter=all&includeDrives=true'
  );
});

test('caches GET per userId, honors real-time bypass allowlist, and respects _forceRefresh', () => {
  clearAllClientApiCache();

  const tasksConfig = { method: 'get', url: '/tasks/my-tasks' };
  setCachedApiResponse('user-1', tasksConfig, { data: [{ _id: 't1' }], status: 200 });

  assert.equal(getCachedApiResponse('user-1', tasksConfig)?.data?.[0]?._id, 't1');
  assert.equal(getCachedApiResponse('user-2', tasksConfig), null);
  assert.equal(getCachedApiResponse('user-1', { ...tasksConfig, _forceRefresh: true }), null);
  assert.equal(shouldForceNetworkRefresh({ method: 'get', url: '/analytics/leaderboard/b1?refresh=true' }), true);

  // Live security & chat endpoints always bypass session cache
  assert.equal(shouldBypassClientCache({ method: 'get', url: '/checkin-access/my-status' }), true);
  assert.equal(shouldBypassClientCache({ method: 'get', url: '/chat/groups' }), true);
  assert.equal(shouldBypassClientCache({ method: 'get', url: '/auth/profile' }), true);
  assert.equal(shouldBypassClientCache({ method: 'get', url: '/tasks/my-tasks' }), false);

  // Admin and mentor panels always stay dynamic (never cached); student panel uses cache
  assert.equal(shouldBypassClientCache({ method: 'get', url: '/mobile-collection/live', _clientCacheRole: 'admin' }), true);
  assert.equal(shouldBypassClientCache({ method: 'get', url: '/mobile-collection/live', _clientCacheRole: 'mentor' }), true);
  assert.equal(shouldBypassClientCache({ method: 'get', url: '/tasks/my-tasks', _clientCacheRole: 'student' }), false);

  clearAllClientApiCache();
});

test('invalidates related endpoints on mutations, socket events, and clears cleanly per user', () => {
  clearAllClientApiCache();

  setCachedApiResponse('stu-1', { method: 'get', url: '/tasks/my-tasks' }, { data: [1], status: 200 });
  setCachedApiResponse('stu-1', { method: 'get', url: '/grades/student/stu-1' }, { data: [2], status: 200 });
  setCachedApiResponse('stu-1', { method: 'get', url: '/leetcode/history' }, { data: [3], status: 200 });
  setCachedApiResponse('stu-2', { method: 'get', url: '/tasks/my-tasks' }, { data: [9], status: 200 });

  // Submitting a task clears tasks & grades for stu-1, leaving leetcode and stu-2 intact
  invalidateCacheForMutation('/submissions', 'stu-1');
  assert.equal(getCachedApiResponse('stu-1', { method: 'get', url: '/tasks/my-tasks' }), null);
  assert.equal(getCachedApiResponse('stu-1', { method: 'get', url: '/grades/student/stu-1' }), null);
  assert.deepEqual(getCachedApiResponse('stu-1', { method: 'get', url: '/leetcode/history' })?.data, [3]);
  assert.deepEqual(getCachedApiResponse('stu-2', { method: 'get', url: '/tasks/my-tasks' })?.data, [9]);

  // Socket event clears matching cache for everyone
  invalidateCacheForSocketEvent('leetcode-updated');
  assert.equal(getCachedApiResponse('stu-1', { method: 'get', url: '/leetcode/history' }), null);

  invalidateClientApiCacheByPrefixes(['/tasks'], 'stu-2');
  assert.equal(getClientApiCacheStats().size, 0);
});

test('markManualReloadActive bypasses client cache across all panels during reload window', () => {
  clearAllClientApiCache();
  markManualReloadActive(0);

  const cfg = { method: 'get', url: '/batches' };
  setCachedApiResponse('mentor-1', cfg, { data: [{ _id: 'b1' }], status: 200 });
  assert.equal(getCachedApiResponse('mentor-1', cfg)?.data?.[0]?._id, 'b1');

  markManualReloadActive(3000);
  assert.equal(shouldForceNetworkRefresh(cfg), true);
  assert.equal(getCachedApiResponse('mentor-1', cfg), null);

  markManualReloadActive(0);
  assert.equal(getCachedApiResponse('mentor-1', cfg)?.data?.[0]?._id, 'b1');
  clearAllClientApiCache();
});
