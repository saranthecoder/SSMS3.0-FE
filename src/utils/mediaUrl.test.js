import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { resetClientHealthRegistry, recordNodeFailure } from './trafficRouter.js';
import { resolveMediaUrl, getMediaFailoverUrls } from './mediaUrl.js';

beforeEach(() => {
  resetClientHealthRegistry();
});

test('resolveMediaUrl routes /uploads paths to healthy server instead of offline primary', () => {
  const now = Date.now();
  const servers = [
    { id: '1', url: 'https://ssms3-0-be.onrender.com', isPrimary: true, status: 'offline', isActive: true, lastHealthCheck: new Date(now) },
    { id: '2', url: 'https://ssms3-0-be-lkvd.onrender.com', status: 'online', isActive: true, lastHealthCheck: new Date(now) },
    { id: '3', url: 'https://ssms3-0-be-hz5c.onrender.com', status: 'online', isActive: true, lastHealthCheck: new Date(now) }
  ];

  // Even when env VITE_API_URL points to offline ssms3-0-be.onrender.com, pick healthy lkvd node
  const url = resolveMediaUrl('/uploads/mentor_photo.jpg', {
    servers,
    defaultBaseURL: 'https://ssms3-0-be.onrender.com/api',
    envApiUrl: 'https://ssms3-0-be.onrender.com'
  });
  assert.strictEqual(url, 'https://ssms3-0-be-lkvd.onrender.com/uploads/mentor_photo.jpg');

  // Static avatars & full HTTPS URLs pass through unchanged
  assert.strictEqual(resolveMediaUrl('/avatars/tom.png', { servers }), '/avatars/tom.png');
  assert.strictEqual(
    resolveMediaUrl('https://res.cloudinary.com/demo/image/upload/sample.jpg', { servers }),
    'https://res.cloudinary.com/demo/image/upload/sample.jpg'
  );
  assert.strictEqual(resolveMediaUrl('default.jpg', { servers }), '/logo.png');
});

test('getMediaFailoverUrls skips cooled-down nodes and includes remaining online backups + fallback', () => {
  const now = Date.now();
  const servers = [
    { id: '2', url: 'https://ssms3-0-be-lkvd.onrender.com', status: 'online', isActive: true, lastHealthCheck: new Date(now) },
    { id: '3', url: 'https://ssms3-0-be-hz5c.onrender.com', status: 'online', isActive: true, lastHealthCheck: new Date(now) }
  ];

  recordNodeFailure('https://ssms3-0-be-lkvd.onrender.com', new Error('503'), now);
  recordNodeFailure('https://ssms3-0-be-lkvd.onrender.com', new Error('503'), now);

  const urls = getMediaFailoverUrls('/uploads/student.jpg', {
    servers,
    defaultBaseURL: 'https://ssms3-0-be-lkvd.onrender.com/api',
    envApiUrl: 'https://ssms3-0-be.onrender.com'
  });

  assert.strictEqual(urls[0], 'https://ssms3-0-be-hz5c.onrender.com/uploads/student.jpg');
  assert.ok(urls.includes('/logo.png'));
});
