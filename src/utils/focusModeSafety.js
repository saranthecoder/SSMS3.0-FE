export const FILE_PICKER_SUPPRESSION_MS = 20000;
export const ROUTE_TRANSITION_SUPPRESSION_MS = 4500;
export const INTERNAL_RELOAD_SUPPRESSION_MS = 3500;
export const ONLINE_RECOVERY_SUPPRESSION_MS = 6000;
export const NETWORK_OUTAGE_SUPPRESSION_MS = 12000;
export const FOCUS_SAFE_PULSE_SUPPRESSION_MS = 3500;

/**
 * Checks whether the current DOM focus/overlay state belongs to an internal app popup,
 * modal, IDE drawer, timer, spin wheel, demo review, Monaco widget, iframe, file input,
 * or internal loading overlay (safe — not an app exit).
 */
export const isInternalSafeDomState = (doc = typeof document !== 'undefined' ? document : null) => {
  if (!doc) return false;
  try {
    const active = doc.activeElement;
    if (active) {
      if (active.tagName === 'IFRAME') return true;
      if (active.tagName === 'INPUT' && String(active.type || '').toLowerCase() === 'file') return true;
      if (typeof active.closest === 'function') {
        if (
          active.closest(
            '.swal2-container, [role="dialog"], [aria-modal="true"], [data-focus-safe="true"], [data-internal-loading="true"], .monaco-editor, .suggest-widget'
          )
        ) {
          return true;
        }
      }
    }
    if (typeof doc.querySelector === 'function') {
      if (
        doc.querySelector(
          '.swal2-container.swal2-shown, [data-internal-loading="true"], [data-focus-safe-modal="true"]'
        )
      ) {
        return true;
      }
    }
  } catch {
    return false;
  }
  return false;
};

/**
 * Determines whether a detected Focus Mode trigger must be suppressed because it is caused by
 * internet connectivity loss/recovery, internal panel loading, IDE route transition/return,
 * SweetAlert/in-app popups, iframes, or file pickers — NOT a genuine student exit/switch.
 */
export const shouldSuppressFocusViolation = ({
  isUnloading = false,
  isOnline = true,
  lastOnlineAt = 0,
  lastNetworkOutageAt = 0,
  lastRouteChangeAt = 0,
  lastInternalReloadAt = 0,
  filePickerOpenedAt = 0,
  isSwalOpen = false,
  isFocusInsideIframe = false,
  isFocusInsideModalOrLoader = false,
  isDocumentHidden = false,
  lastFocusSafePulseAt = 0,
  violationType = 'exit',
  now = Date.now()
} = {}) => {
  if (isUnloading) {
    return { suppress: true, reason: 'unloading' };
  }
  if (isOnline === false) {
    return { suppress: true, reason: 'offline' };
  }
  if (lastOnlineAt > 0 && now - lastOnlineAt >= 0 && now - lastOnlineAt < ONLINE_RECOVERY_SUPPRESSION_MS) {
    return { suppress: true, reason: 'online_recovery' };
  }
  if (
    lastNetworkOutageAt > 0 &&
    now - lastNetworkOutageAt >= 0 &&
    now - lastNetworkOutageAt < NETWORK_OUTAGE_SUPPRESSION_MS
  ) {
    return { suppress: true, reason: 'network_outage' };
  }
  if (isSwalOpen) {
    return { suppress: true, reason: 'swal_popup' };
  }
  if (isFocusInsideModalOrLoader && !isDocumentHidden) {
    return { suppress: true, reason: 'modal_or_loader' };
  }
  if (
    !isDocumentHidden &&
    lastFocusSafePulseAt > 0 &&
    now - lastFocusSafePulseAt >= 0 &&
    now - lastFocusSafePulseAt < FOCUS_SAFE_PULSE_SUPPRESSION_MS
  ) {
    return { suppress: true, reason: 'focus_safe_widget' };
  }
  if (
    isFocusInsideIframe &&
    (violationType === 'window_blur' || violationType === 'app_switch')
  ) {
    return { suppress: true, reason: 'iframe_focus' };
  }
  if (filePickerOpenedAt > 0 && now - filePickerOpenedAt >= 0 && now - filePickerOpenedAt < FILE_PICKER_SUPPRESSION_MS) {
    return { suppress: true, reason: 'file_picker' };
  }
  if (
    !isDocumentHidden &&
    lastInternalReloadAt > 0 &&
    now - lastInternalReloadAt >= 0 &&
    now - lastInternalReloadAt < INTERNAL_RELOAD_SUPPRESSION_MS
  ) {
    return { suppress: true, reason: 'internal_reload' };
  }
  if (
    !isDocumentHidden &&
    lastRouteChangeAt > 0 &&
    now - lastRouteChangeAt >= 0 &&
    now - lastRouteChangeAt < ROUTE_TRANSITION_SUPPRESSION_MS
  ) {
    return { suppress: true, reason: 'route_transition' };
  }
  return { suppress: false, reason: 'active_violation' };
};

/**
 * Returns true when a failed penalty request is caused by an offline/network/5xx issue
 * rather than an intentional violation rejection.
 */
export const isTransientNetworkPenaltyError = (error, isOnline = true) => {
  if (isOnline === false) return true;
  if (!error) return false;
  if (!error.response) return true;
  const status = Number(error.response.status) || 0;
  return status >= 500 || status === 0;
};
