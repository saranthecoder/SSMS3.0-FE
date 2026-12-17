import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  shouldSuppressFocusViolation,
  isTransientNetworkPenaltyError,
  isInternalSafeDomState
} from './focusModeSafety.js';

test('shouldSuppressFocusViolation suppresses internet drops, outage events, and reconnect recovery', () => {
  const now = 1_000_000;
  assert.deepEqual(
    shouldSuppressFocusViolation({ isOnline: false, violationType: 'exit', now }),
    { suppress: true, reason: 'offline' }
  );
  assert.deepEqual(
    shouldSuppressFocusViolation({ isOnline: true, lastOnlineAt: now - 2500, violationType: 'window_blur', now }),
    { suppress: true, reason: 'online_recovery' }
  );
  assert.deepEqual(
    shouldSuppressFocusViolation({ isOnline: true, lastNetworkOutageAt: now - 4000, violationType: 'exit', now }),
    { suppress: true, reason: 'network_outage' }
  );
});

test('shouldSuppressFocusViolation suppresses internal loading, IDE route transitions, popups, and file pickers', () => {
  const now = 2_000_000;
  assert.deepEqual(
    shouldSuppressFocusViolation({ isSwalOpen: true, violationType: 'app_switch', now }),
    { suppress: true, reason: 'swal_popup' }
  );
  assert.deepEqual(
    shouldSuppressFocusViolation({ isFocusInsideModalOrLoader: true, violationType: 'window_blur', now }),
    { suppress: true, reason: 'modal_or_loader' }
  );
  assert.deepEqual(
    shouldSuppressFocusViolation({ lastInternalReloadAt: now - 1200, isDocumentHidden: false, violationType: 'app_switch', now }),
    { suppress: true, reason: 'internal_reload' }
  );
  assert.deepEqual(
    shouldSuppressFocusViolation({ lastRouteChangeAt: now - 2000, isDocumentHidden: false, violationType: 'exit', now }),
    { suppress: true, reason: 'route_transition' }
  );
  assert.deepEqual(
    shouldSuppressFocusViolation({ filePickerOpenedAt: now - 5000, violationType: 'window_blur', now }),
    { suppress: true, reason: 'file_picker' }
  );
  assert.deepEqual(
    shouldSuppressFocusViolation({ isFocusInsideIframe: true, violationType: 'window_blur', now }),
    { suppress: true, reason: 'iframe_focus' }
  );
});

test('shouldSuppressFocusViolation allows genuine violations when online, no internal load/popup, or tab hidden during route load', () => {
  const now = 3_000_000;
  assert.deepEqual(
    shouldSuppressFocusViolation({
      isOnline: true,
      lastOnlineAt: now - 15000,
      lastNetworkOutageAt: now - 30000,
      lastRouteChangeAt: now - 8000,
      lastInternalReloadAt: now - 8000,
      violationType: 'exit',
      now
    }),
    { suppress: false, reason: 'active_violation' }
  );
  // Genuine tab switch even shortly after route transition should trigger
  assert.deepEqual(
    shouldSuppressFocusViolation({
      isOnline: true,
      lastRouteChangeAt: now - 1000,
      isDocumentHidden: true,
      violationType: 'tab_switch',
      now
    }),
    { suppress: false, reason: 'active_violation' }
  );
});

test('isInternalSafeDomState & isTransientNetworkPenaltyError detect safe overlays and network failures', () => {
  assert.equal(isInternalSafeDomState({ activeElement: { tagName: 'IFRAME' }, querySelector: () => null }), true);
  assert.equal(
    isInternalSafeDomState({ activeElement: null, querySelector: (sel) => (sel.includes('swal2') ? {} : null) }),
    true
  );
  assert.equal(isInternalSafeDomState({ activeElement: { tagName: 'DIV', closest: () => null }, querySelector: () => null }), false);

  assert.equal(isTransientNetworkPenaltyError(new Error('Network Error'), true), true);
  assert.equal(isTransientNetworkPenaltyError({ response: { status: 503 } }, true), true);
  assert.equal(isTransientNetworkPenaltyError({ response: { status: 400 } }, true), false);
});
