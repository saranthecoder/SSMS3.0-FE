import { useEffect, useRef, useState, useCallback } from 'react';
import { useLocation } from 'react-router-dom';
import axios from 'axios';
import Swal from 'sweetalert2';
import {
  Maximize2,
  ShieldAlert,
  AlertTriangle,
  Coins,
  Clock,
  ShieldCheck,
  X,
  Lock
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import SaruAiAvatar from './SaruAiAvatar';
import {
  shouldSuppressFocusViolation,
  isInternalSafeDomState,
  isTransientNetworkPenaltyError
} from '../utils/focusModeSafety';

const EXIT_GRACE_SECONDS = 5;
const BLUR_GRACE_SECONDS = 10;
const RECURRING_PENALTY_SECONDS = 10;
const MAX_STRIKES_PER_INCIDENT = 3;

const getTodayISTKey = () => {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
};

const getShortUserAgent = () => {
  try {
    const ua = navigator.userAgent || '';
    const os = /Windows/i.test(ua)
      ? 'Windows'
      : /Mac OS X|Macintosh/i.test(ua)
        ? 'macOS'
        : /CrOS/i.test(ua)
          ? 'ChromeOS'
          : /Android/i.test(ua)
            ? 'Android'
            : /Linux/i.test(ua)
              ? 'Linux'
              : 'OS';
    const browser = /Edg\//i.test(ua)
      ? 'Edge'
      : /OPR\/|Opera/i.test(ua)
        ? 'Opera'
        : /Chrome\//i.test(ua)
          ? 'Chrome'
          : /Firefox\//i.test(ua)
            ? 'Firefox'
            : /Safari\//i.test(ua)
              ? 'Safari'
              : 'Browser';
    return `${os} • ${browser}`;
  } catch {
    return '';
  }
};

let focusAudioCtx = null;
const playFocusWarningChime = (urgent = false) => {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    if (!focusAudioCtx) focusAudioCtx = new Ctx();
    if (focusAudioCtx.state === 'suspended') {
      focusAudioCtx.resume().catch(() => {});
    }
    const tone = (freq, start, dur, vol = 0.16) => {
      const osc = focusAudioCtx.createOscillator();
      const gain = focusAudioCtx.createGain();
      osc.type = urgent ? 'triangle' : 'sine';
      const t0 = focusAudioCtx.currentTime + start;
      osc.frequency.setValueAtTime(freq, t0);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(vol, t0 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(gain);
      gain.connect(focusAudioCtx.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    };
    if (urgent) {
      tone(880, 0, 0.12, 0.18);
      tone(660, 0.14, 0.14, 0.18);
      tone(880, 0.30, 0.22, 0.2);
    } else {
      tone(740, 0, 0.14, 0.14);
      tone(520, 0.16, 0.22, 0.15);
    }
  } catch {}
};

const VIOLATION_TITLES = {
  exit: 'Full-Screen Exited — Return Within 5s',
  app_switch: 'App / Windows Key Switch Detected',
  tab_switch: 'Tab / Desktop Shift Detected',
  window_blur: 'Application Focus Lost',
  interval_10s: 'Stayed Outside Focus Mode (>10s)'
};

const PENALTY_ACTIVE_TITLES = {
  exit: 'Full-Screen Exited — Coins Deducted',
  app_switch: 'App / Windows Key Switch — Coins Deducted',
  tab_switch: 'Tab / Desktop Shift — Coins Deducted',
  window_blur: 'Application Focus Lost — Coins Deducted',
  interval_10s: 'Stayed Outside Focus Mode (>10s) — Coins Deducted'
};

const isInternalFilePickerActive = (filePickerOpenedAt) =>
  Boolean(filePickerOpenedAt && Date.now() - filePickerOpenedAt < 20000);

const isFocusInsideIframe = () =>
  typeof document !== 'undefined' && document.activeElement?.tagName === 'IFRAME';

const FocusModeGuard = () => {
  const {
    user,
    activeFocusBatch,
    focusModeEnabled,
    studentSessionCheckedIn,
    setStudentSessionCheckedIn,
    updateUser,
    refreshUser,
    socket
  } = useAuth();

  const [verifiedCheckInActive, setVerifiedCheckInActive] = useState(false);

  useEffect(() => {
    if (user?.role !== 'student' || !focusModeEnabled) {
      setVerifiedCheckInActive(false);
      return undefined;
    }
    if (studentSessionCheckedIn) {
      setVerifiedCheckInActive(true);
      return undefined;
    }
    let cancelled = false;
    const verifyCheckIn = async () => {
      try {
        const { data } = await axios.get(`/attendance/my-summary?_t=${Date.now()}`, {
          _skipOutagePopup: true,
          timeout: 6000
        });
        if (cancelled) return;
        const todayKey = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
        const hasActiveToday = (Array.isArray(data) ? data : []).some((r) => {
          const rDate = r.date || (r.firstCheckIn ? new Date(r.firstCheckIn).toISOString().split('T')[0] : '');
          return rDate === todayKey && Boolean(r.isActive);
        });
        setVerifiedCheckInActive(hasActiveToday);
        if (hasActiveToday) {
          setStudentSessionCheckedIn?.(true);
        }
      } catch {
        // Keep current check-in state on transient error
      }
    };
    verifyCheckIn();
    return () => {
      cancelled = true;
    };
  }, [user?.role, user?._id, focusModeEnabled, studentSessionCheckedIn, setStudentSessionCheckedIn]);

  const [isFullscreen, setIsFullscreen] = useState(() =>
    Boolean(typeof document !== 'undefined' && document.fullscreenElement)
  );
  const [penaltyMachineArmed, setPenaltyMachineArmed] = useState(false);
  const [awaitingEntry, setAwaitingEntry] = useState(false);
  const [graceWarningActive, setGraceWarningActive] = useState(false);
  const [graceSecondsLeft, setGraceSecondsLeft] = useState(EXIT_GRACE_SECONDS);
  const [activeGraceDuration, setActiveGraceDuration] = useState(EXIT_GRACE_SECONDS);
  const [violationActive, setViolationActive] = useState(false);
  const [violationReasonKey, setViolationReasonKey] = useState('exit');
  const [secondsToNextStrike, setSecondsToNextStrike] = useState(RECURRING_PENALTY_SECONDS);
  const [incidentStrikes, setIncidentStrikes] = useState(0);
  const [incidentCapReached, setIncidentCapReached] = useState(false);
  const [blurWarningToast, setBlurWarningToast] = useState(null);
  const [lastPenalty, setLastPenalty] = useState(null);
  const [deductionPopup, setDeductionPopup] = useState(null);
  const [applyingPenalty, setApplyingPenalty] = useState(false);

  const penaltyMachineArmedRef = useRef(false);
  const graceWarningActiveRef = useRef(false);
  const violationActiveRef = useRef(false);
  const incidentStrikesRef = useRef(0);
  const incidentStartedAtRef = useRef(0);
  const incidentEvidenceRef = useRef(null);
  const blurToastTimerRef = useRef(null);
  const location = useLocation();
  const penaltyInFlightRef = useRef(false);
  const isUnloadingRef = useRef(false);
  const filePickerOpenedAtRef = useRef(0);
  const lastRouteChangeAtRef = useRef(Date.now());
  const lastInternalReloadAtRef = useRef(0);
  const lastFocusSafePulseAtRef = useRef(0);
  const lastOnlineAtRef = useRef(0);
  const lastNetworkOutageAtRef = useRef(0);
  const graceTimeoutRef = useRef(null);
  const graceTickRef = useRef(null);
  const intervalIdRef = useRef(null);
  const countdownIdRef = useRef(null);
  const blurCheckTimerRef = useRef(null);
  const watchdogIdRef = useRef(null);
  const heartbeatIntervalRef = useRef(null);
  const popupTimerRef = useRef(null);
  const refundTimerRef = useRef(null);
  const [refundPopup, setRefundPopup] = useState(null);

  const userRef = useRef(user);
  userRef.current = user;
  const updateUserRef = useRef(updateUser);
  updateUserRef.current = updateUser;
  const refreshUserRef = useRef(refreshUser);
  refreshUserRef.current = refreshUser;

  const isStudentFocusActive = Boolean(
    user?.role === 'student' &&
    focusModeEnabled &&
    activeFocusBatch?._id &&
    (studentSessionCheckedIn || verifiedCheckInActive)
  );
  const batchId = activeFocusBatch?._id || '';
  const batchIdRef = useRef(batchId);
  batchIdRef.current = batchId;

  const checkViolationSuppressed = useCallback((violationType = 'exit') => {
    const isOnline = typeof navigator !== 'undefined' ? navigator.onLine !== false : true;
    const isSwalOpen = Boolean(typeof Swal?.isVisible === 'function' && Swal.isVisible());
    const doc = typeof document !== 'undefined' ? document : null;
    return shouldSuppressFocusViolation({
      isUnloading: isUnloadingRef.current,
      isOnline,
      lastOnlineAt: lastOnlineAtRef.current,
      lastNetworkOutageAt: lastNetworkOutageAtRef.current,
      lastRouteChangeAt: lastRouteChangeAtRef.current,
      lastInternalReloadAt: lastInternalReloadAtRef.current,
      lastFocusSafePulseAt: lastFocusSafePulseAtRef.current,
      filePickerOpenedAt: filePickerOpenedAtRef.current,
      isSwalOpen,
      isFocusInsideIframe: isFocusInsideIframe(),
      isFocusInsideModalOrLoader: isInternalSafeDomState(doc),
      isDocumentHidden: Boolean(doc?.hidden),
      violationType,
      now: Date.now()
    });
  }, []);

  const clearPenaltyTimers = useCallback(() => {
    if (graceTimeoutRef.current) {
      clearTimeout(graceTimeoutRef.current);
      graceTimeoutRef.current = null;
    }
    if (graceTickRef.current) {
      clearInterval(graceTickRef.current);
      graceTickRef.current = null;
    }
    if (intervalIdRef.current) {
      clearInterval(intervalIdRef.current);
      intervalIdRef.current = null;
    }
    if (countdownIdRef.current) {
      clearInterval(countdownIdRef.current);
      countdownIdRef.current = null;
    }
    if (blurCheckTimerRef.current) {
      clearTimeout(blurCheckTimerRef.current);
      blurCheckTimerRef.current = null;
    }
  }, []);

  const showDeductionPopup = useCallback((payload) => {
    if (!payload) return;
    setDeductionPopup({ ...payload, shownAt: Date.now() });
    if (popupTimerRef.current) clearTimeout(popupTimerRef.current);
    popupTimerRef.current = setTimeout(() => {
      setDeductionPopup(null);
    }, 11000);
  }, []);

  const showRefundPopup = useCallback((payload) => {
    if (!payload) return;
    setRefundPopup({ ...payload, shownAt: Date.now() });
    if (refundTimerRef.current) clearTimeout(refundTimerRef.current);
    refundTimerRef.current = setTimeout(() => {
      setRefundPopup(null);
    }, 11000);
  }, []);

  const sendPresenceHeartbeat = useCallback(async (state, { violationType = '', notifyStaff = false } = {}) => {
    const targetBatchId = batchIdRef.current;
    if (isUnloadingRef.current || !targetBatchId || !userRef.current || userRef.current.role !== 'student') return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    try {
      await axios.post(
        `/batches/${targetBatchId}/focus-mode/heartbeat`,
        { state, violationType, notifyStaff },
        { _skipOutagePopup: true, timeout: 6000 }
      );
    } catch {
      // Non-fatal telemetry heartbeat
    }
  }, []);

  const buildEvidencePayload = useCallback((violationType, strikeNum = 0, triggerSourceOverride = '') => {
    const base = incidentEvidenceRef.current || {};
    const doc = typeof document !== 'undefined' ? document : null;
    const isHidden = typeof base.isHidden === 'boolean' ? base.isHidden : Boolean(doc?.hidden);
    const isFullscreen = typeof base.isFullscreen === 'boolean' ? base.isFullscreen : Boolean(doc?.fullscreenElement);
    const hasFocus = typeof base.hasFocus === 'boolean' ? base.hasFocus : Boolean(doc?.hasFocus?.());
    const startedMs = incidentStartedAtRef.current || Date.now();
    return {
      isHidden,
      isFullscreen,
      hasFocus,
      routePath: base.routePath || (typeof window !== 'undefined' ? window.location.pathname : ''),
      triggerSource: triggerSourceOverride || base.triggerSource || violationType,
      durationOutsideMs: Math.max(0, Date.now() - startedMs),
      strikeInIncident: strikeNum,
      userAgentShort: getShortUserAgent()
    };
  }, []);

  const triggerServerPenalty = useCallback(async (violationType = 'exit', strikeNum = 1) => {
    const targetBatchId = batchIdRef.current;
    if (isUnloadingRef.current || !targetBatchId || !userRef.current || userRef.current.role !== 'student') return null;
    if (checkViolationSuppressed(violationType).suppress) return null;
    if (penaltyInFlightRef.current) return null;
    try {
      penaltyInFlightRef.current = true;
      setApplyingPenalty(true);
      const evidence = buildEvidencePayload(violationType, strikeNum);
      const { data } = await axios.post(
        `/batches/${targetBatchId}/focus-mode/penalty`,
        { violationType, evidence },
        { _skipOutagePopup: true, timeout: 10000 }
      );
      if (data?.applied) {
        setLastPenalty(data);
        showDeductionPopup(data);
        if (typeof data.remainingCoins === 'number' && userRef.current) {
          updateUserRef.current?.({
            ...userRef.current,
            coins: data.remainingCoins,
            ...(data.warningCardIssued && typeof data.activeWarningCount === 'number'
              ? { activeWarningCount: data.activeWarningCount }
              : {}),
            ...(data.triggeredBlock ? { isBlocked: true } : {})
          });
        }
        if (data.triggeredBlock) {
          refreshUserRef.current?.();
        }
      }
      return data;
    } catch (err) {
      if (isTransientNetworkPenaltyError(err, typeof navigator !== 'undefined' ? navigator.onLine !== false : true)) {
        lastNetworkOutageAtRef.current = Date.now();
      }
      return null;
    } finally {
      penaltyInFlightRef.current = false;
      setApplyingPenalty(false);
    }
  }, [buildEvidencePayload, checkViolationSuppressed, showDeductionPopup]);

  const startRecurring10sPenalties = useCallback(() => {
    if (intervalIdRef.current) clearInterval(intervalIdRef.current);
    if (countdownIdRef.current) clearInterval(countdownIdRef.current);
    if (incidentStrikesRef.current >= MAX_STRIKES_PER_INCIDENT) {
      setIncidentCapReached(true);
      return;
    }
    setSecondsToNextStrike(RECURRING_PENALTY_SECONDS);

    countdownIdRef.current = setInterval(() => {
      setSecondsToNextStrike((prev) => (prev <= 1 ? RECURRING_PENALTY_SECONDS : prev - 1));
    }, 1000);

    intervalIdRef.current = setInterval(() => {
      if (typeof document === 'undefined' || isUnloadingRef.current) return;
      if (checkViolationSuppressed('interval_10s').suppress) {
        return;
      }
      if (incidentStrikesRef.current >= MAX_STRIKES_PER_INCIDENT) {
        clearPenaltyTimers();
        setIncidentCapReached(true);
        return;
      }
      const stillOutsideFocus =
        Boolean(document.hidden) ||
        (!document.hasFocus() && !isFocusInsideIframe()) ||
        !document.fullscreenElement;

      if (violationActiveRef.current && (stillOutsideFocus || !document.fullscreenElement)) {
        const nextStrike = incidentStrikesRef.current + 1;
        incidentStrikesRef.current = nextStrike;
        setIncidentStrikes(nextStrike);
        setSecondsToNextStrike(RECURRING_PENALTY_SECONDS);
        playFocusWarningChime(true);
        triggerServerPenalty('interval_10s', nextStrike);

        // 3-strike cap: halt silent auto-drains & alert Mentor
        if (nextStrike >= MAX_STRIKES_PER_INCIDENT) {
          if (intervalIdRef.current) {
            clearInterval(intervalIdRef.current);
            intervalIdRef.current = null;
          }
          if (countdownIdRef.current) {
            clearInterval(countdownIdRef.current);
            countdownIdRef.current = null;
          }
          setIncidentCapReached(true);
          sendPresenceHeartbeat('violated', { violationType: 'interval_10s', notifyStaff: true });
        }
      } else if (!violationActiveRef.current) {
        clearPenaltyTimers();
      }
    }, RECURRING_PENALTY_SECONDS * 1000);
  }, [checkViolationSuppressed, clearPenaltyTimers, sendPresenceHeartbeat, triggerServerPenalty]);

  const handleViolationDetected = useCallback(
    (violationType = 'exit', triggerSource = '') => {
      if (isUnloadingRef.current || !penaltyMachineArmedRef.current) return;
      if (!batchIdRef.current || userRef.current?.role !== 'student') return;
      if (graceWarningActiveRef.current || violationActiveRef.current) return;
      if (checkViolationSuppressed(violationType).suppress) return;

      const doc = typeof document !== 'undefined' ? document : null;
      const isHiddenNow = Boolean(doc?.hidden);
      const isFullscreenNow = Boolean(doc?.fullscreenElement);
      const hasFocusNow = Boolean(doc?.hasFocus?.());
      const isBlurOnly = !isHiddenNow && isFullscreenNow && (violationType === 'app_switch' || violationType === 'window_blur');

      // Warn-first protection: 1st blur-only event per day (still Fullscreen & Visible) = FREE warning + chime (0 coins)
      if (isBlurOnly && userRef.current?._id) {
        const warnKey = `ssms_focus_blur_warn_v1_${userRef.current._id}_${getTodayISTKey()}`;
        let alreadyWarned = false;
        try {
          alreadyWarned = localStorage.getItem(warnKey) === '1';
        } catch {}
        if (!alreadyWarned) {
          try {
            localStorage.setItem(warnKey, '1');
          } catch {}
          playFocusWarningChime(false);
          setBlurWarningToast({
            message: 'Focus left window briefly (possible OS popup/notification). Free Warning 1/1 today — 0 coins deducted. Next blur starts a 10s grace warning.',
            at: Date.now()
          });
          if (blurToastTimerRef.current) clearTimeout(blurToastTimerRef.current);
          blurToastTimerRef.current = setTimeout(() => setBlurWarningToast(null), 7000);
          return;
        }
      }

      // Snapshot diagnostic evidence at exact trigger instant for Mentor verification
      incidentStartedAtRef.current = Date.now();
      incidentEvidenceRef.current = {
        isHidden: isHiddenNow,
        isFullscreen: isFullscreenNow,
        hasFocus: hasFocusNow,
        routePath: typeof window !== 'undefined' ? window.location.pathname : '',
        triggerSource: triggerSource || violationType
      };

      const graceSecs = isBlurOnly ? BLUR_GRACE_SECONDS : EXIT_GRACE_SECONDS;

      // Step 1: Start recovery grace countdown (5s strict for tab/exit, 10s for blur-only) + audio alert
      playFocusWarningChime(false);
      graceWarningActiveRef.current = true;
      setAwaitingEntry(false);
      setGraceWarningActive(true);
      setActiveGraceDuration(graceSecs);
      setGraceSecondsLeft(graceSecs);
      setViolationReasonKey(violationType);

      if (graceTickRef.current) clearInterval(graceTickRef.current);
      if (graceTimeoutRef.current) clearTimeout(graceTimeoutRef.current);

      graceTickRef.current = setInterval(() => {
        setGraceSecondsLeft((prev) => Math.max(0, prev - 1));
      }, 1000);

      graceTimeoutRef.current = setTimeout(async () => {
        if (graceTickRef.current) {
          clearInterval(graceTickRef.current);
          graceTickRef.current = null;
        }
        graceTimeoutRef.current = null;

        if (isUnloadingRef.current || !penaltyMachineArmedRef.current || checkViolationSuppressed(violationType).suppress) {
          graceWarningActiveRef.current = false;
          setGraceWarningActive(false);
          return;
        }

        // Check if student successfully returned to full-screen + focused inside this window during grace
        const backInsideFocus = Boolean(
          typeof document !== 'undefined' &&
          document.fullscreenElement &&
          !document.hidden &&
          (document.hasFocus() || isFocusInsideIframe() || isInternalSafeDomState(document))
        );

        graceWarningActiveRef.current = false;
        setGraceWarningActive(false);

        if (backInsideFocus) {
          sendPresenceHeartbeat('in_focus');
          return;
        }

        // Step 2: Grace expired outside Focus Mode -> Strike 1/3 (-10% penalty), then up to 2 more strikes (every 10s)
        incidentStrikesRef.current = 1;
        setIncidentStrikes(1);
        setIncidentCapReached(false);
        violationActiveRef.current = true;
        setViolationActive(true);
        playFocusWarningChime(true);
        sendPresenceHeartbeat('violated', { violationType, notifyStaff: true });
        await triggerServerPenalty(violationType, 1);

        if (violationActiveRef.current && !isUnloadingRef.current) {
          startRecurring10sPenalties();
        }
      }, graceSecs * 1000);
    },
    [checkViolationSuppressed, sendPresenceHeartbeat, startRecurring10sPenalties, triggerServerPenalty]
  );

  const armPenaltyMachine = useCallback(() => {
    penaltyMachineArmedRef.current = true;
    graceWarningActiveRef.current = false;
    violationActiveRef.current = false;
    incidentStrikesRef.current = 0;
    incidentStartedAtRef.current = 0;
    incidentEvidenceRef.current = null;
    setPenaltyMachineArmed(true);
    setAwaitingEntry(false);
    setGraceWarningActive(false);
    setGraceSecondsLeft(EXIT_GRACE_SECONDS);
    setActiveGraceDuration(EXIT_GRACE_SECONDS);
    setIncidentStrikes(0);
    setIncidentCapReached(false);
    setViolationActive(false);
    clearPenaltyTimers();
    sendPresenceHeartbeat('in_focus', { notifyStaff: true });
  }, [clearPenaltyTimers, sendPresenceHeartbeat]);

  const requestFullScreenNow = useCallback(async () => {
    if (typeof document === 'undefined') return false;
    const el = document.documentElement;
    if (!el) return false;
    if (document.fullscreenElement) {
      setIsFullscreen(true);
      armPenaltyMachine();
      return true;
    }
    const reqFn =
      el.requestFullscreen ||
      el.webkitRequestFullscreen ||
      el.mozRequestFullScreen ||
      el.msRequestFullscreen;
    if (typeof reqFn !== 'function') return false;
    try {
      await reqFn.call(el);
      setIsFullscreen(true);
      armPenaltyMachine();
      return true;
    } catch {
      setIsFullscreen(false);
      return false;
    }
  }, [armPenaltyMachine]);

  const triggerViolationRef = useRef(handleViolationDetected);
  triggerViolationRef.current = handleViolationDetected;
  const armMachineRef = useRef(armPenaltyMachine);
  armMachineRef.current = armPenaltyMachine;
  const heartbeatRef = useRef(sendPresenceHeartbeat);
  heartbeatRef.current = sendPresenceHeartbeat;
  const requestFsRef = useRef(requestFullScreenNow);
  requestFsRef.current = requestFullScreenNow;

  // Main Focus Mode Lifecycle — strictly keyed on effective Focus Mode + batchId
  useEffect(() => {
    isUnloadingRef.current = false;

    if (!isStudentFocusActive) {
      clearPenaltyTimers();
      if (watchdogIdRef.current) clearInterval(watchdogIdRef.current);
      if (heartbeatIntervalRef.current) clearInterval(heartbeatIntervalRef.current);
      watchdogIdRef.current = null;
      heartbeatIntervalRef.current = null;
      penaltyMachineArmedRef.current = false;
      graceWarningActiveRef.current = false;
      violationActiveRef.current = false;
      setPenaltyMachineArmed(false);
      setAwaitingEntry(false);
      setGraceWarningActive(false);
      setViolationActive(false);
      setLastPenalty(null);

      // If student was just released by mentor while in fullscreen outside IDE/Quiz, exit fullscreen cleanly
      if (typeof document !== 'undefined' && document.fullscreenElement && document.exitFullscreen) {
        const p = typeof window !== 'undefined' ? window.location.pathname : '';
        if (!p.includes('/coding-ide') && !p.includes('/quizzes/')) {
          document.exitFullscreen().catch(() => {});
        }
      }
      return undefined;
    }

    let cancelled = false;

    const initFocusEntry = async () => {
      if (typeof document === 'undefined') return;
      if (document.fullscreenElement) {
        setIsFullscreen(true);
        armMachineRef.current();
        return;
      }

      // On fresh reload / activation without fullscreen: show clean Entry Gate without any coin penalty
      penaltyMachineArmedRef.current = false;
      graceWarningActiveRef.current = false;
      violationActiveRef.current = false;
      setPenaltyMachineArmed(false);
      setGraceWarningActive(false);
      setViolationActive(false);
      setAwaitingEntry(true);
      heartbeatRef.current('awaiting_entry', { notifyStaff: true });
    };

    initFocusEntry();

    // Prevent page reloads / closing tab from ever firing a Focus penalty during browser teardown
    const handleUnloadTeardown = () => {
      isUnloadingRef.current = true;
      penaltyMachineArmedRef.current = false;
      graceWarningActiveRef.current = false;
      violationActiveRef.current = false;
      clearPenaltyTimers();
    };

    const onFullscreenChange = () => {
      if (cancelled || isUnloadingRef.current) return;
      const nowFull = Boolean(document.fullscreenElement);
      setIsFullscreen(nowFull);
      if (nowFull) {
        if (!penaltyMachineArmedRef.current || graceWarningActiveRef.current) {
          // Returned inside 5s grace window or freshly entered -> cancel any pending penalty cleanly!
          armMachineRef.current();
        } else if (!violationActiveRef.current) {
          setAwaitingEntry(false);
        }
        return;
      }

      if (!penaltyMachineArmedRef.current) return;
      if (checkViolationSuppressed('exit').suppress) return;
      triggerViolationRef.current('exit', 'fullscreen');
    };

    const onVisibilityChange = () => {
      if (cancelled || isUnloadingRef.current || !penaltyMachineArmedRef.current) return;
      if (document.hidden) {
        if (checkViolationSuppressed('tab_switch').suppress) return;
        triggerViolationRef.current('tab_switch', 'visibility');
      } else if (
        graceWarningActiveRef.current &&
        document.fullscreenElement &&
        (document.hasFocus() || isFocusInsideIframe() || isInternalSafeDomState(document))
      ) {
        armMachineRef.current();
      }
    };

    const onWindowBlur = () => {
      if (cancelled || isUnloadingRef.current || !penaltyMachineArmedRef.current) return;
      if (blurCheckTimerRef.current) clearTimeout(blurCheckTimerRef.current);
      blurCheckTimerRef.current = setTimeout(() => {
        if (cancelled || isUnloadingRef.current || !penaltyMachineArmedRef.current) return;
        if (isInternalFilePickerActive(filePickerOpenedAtRef.current)) {
          filePickerOpenedAtRef.current = 0;
          return;
        }
        if (checkViolationSuppressed('app_switch').suppress) return;
        const lostFocus = Boolean(document.hidden || !document.hasFocus() || !document.fullscreenElement);
        if (lostFocus) {
          triggerViolationRef.current(document.hidden ? 'tab_switch' : 'app_switch', 'blur');
        }
      }, 220);
    };

    const onFileInputInteraction = (ev) => {
      const target = ev?.target;
      if (target && (target.type === 'file' || target.closest?.('input[type="file"]'))) {
        filePickerOpenedAtRef.current = Date.now();
      }
    };

    const onInternalReloadSignal = () => {
      lastInternalReloadAtRef.current = Date.now();
      if (graceWarningActiveRef.current && typeof document !== 'undefined' && document.fullscreenElement && !document.hidden) {
        armMachineRef.current();
      }
    };

    const onNetworkOutageSignal = () => {
      lastNetworkOutageAtRef.current = Date.now();
      if (graceWarningActiveRef.current) {
        clearPenaltyTimers();
        graceWarningActiveRef.current = false;
        setGraceWarningActive(false);
      }
    };

    const onBrowserOffline = () => {
      lastNetworkOutageAtRef.current = Date.now();
      if (graceWarningActiveRef.current) {
        clearPenaltyTimers();
        graceWarningActiveRef.current = false;
        setGraceWarningActive(false);
      }
    };

    const onBrowserOnline = () => {
      lastOnlineAtRef.current = Date.now();
    };

    const onWindowFocus = () => {
      if (blurCheckTimerRef.current) {
        clearTimeout(blurCheckTimerRef.current);
        blurCheckTimerRef.current = null;
      }
      filePickerOpenedAtRef.current = 0;
      if (
        !cancelled &&
        !isUnloadingRef.current &&
        graceWarningActiveRef.current &&
        typeof document !== 'undefined' &&
        document.fullscreenElement &&
        !document.hidden
      ) {
        // Returned within 5s grace window -> cancel pending penalty cleanly
        armMachineRef.current();
      }
    };

    watchdogIdRef.current = setInterval(() => {
      if (
        cancelled ||
        isUnloadingRef.current ||
        !penaltyMachineArmedRef.current ||
        graceWarningActiveRef.current ||
        violationActiveRef.current
      ) {
        return;
      }
      const nextViolation = document.hidden
        ? 'tab_switch'
        : (!document.hasFocus() ? 'app_switch' : (!document.fullscreenElement ? 'exit' : ''));
      if (!nextViolation) return;
      if (checkViolationSuppressed(nextViolation).suppress) return;
      triggerViolationRef.current(nextViolation, 'watchdog');
    }, 800);

    heartbeatIntervalRef.current = setInterval(() => {
      if (cancelled || isUnloadingRef.current) return;
      if (violationActiveRef.current) {
        heartbeatRef.current('violated');
      } else if (penaltyMachineArmedRef.current && document.fullscreenElement) {
        heartbeatRef.current('in_focus');
      } else {
        heartbeatRef.current('awaiting_entry');
      }
    }, 45000);

    window.addEventListener('beforeunload', handleUnloadTeardown);
    window.addEventListener('pagehide', handleUnloadTeardown);
    window.addEventListener('ssms:internal-reload', onInternalReloadSignal);
    window.addEventListener('ssms:network-outage', onNetworkOutageSignal);
    window.addEventListener('offline', onBrowserOffline);
    window.addEventListener('online', onBrowserOnline);
    const onFocusSafePulse = () => {
      lastFocusSafePulseAtRef.current = Date.now();
    };
    const onFocusSafeInteract = (ev) => {
      const target = ev?.target;
      if (target?.closest?.('[data-focus-safe="true"], .monaco-editor, .suggest-widget')) {
        lastFocusSafePulseAtRef.current = Date.now();
      }
    };

    window.addEventListener('ssms-focus-safe-pulse', onFocusSafePulse);
    document.addEventListener('pointerdown', onFocusSafeInteract, true);
    document.addEventListener('keydown', onFocusSafeInteract, true);
    document.addEventListener('fullscreenchange', onFullscreenChange);
    document.addEventListener('visibilitychange', onVisibilityChange);
    document.addEventListener('click', onFileInputInteraction, true);
    window.addEventListener('blur', onWindowBlur);
    window.addEventListener('focus', onWindowFocus);

    return () => {
      cancelled = true;
      clearPenaltyTimers();
      if (watchdogIdRef.current) clearInterval(watchdogIdRef.current);
      if (heartbeatIntervalRef.current) clearInterval(heartbeatIntervalRef.current);
      watchdogIdRef.current = null;
      heartbeatIntervalRef.current = null;
      window.removeEventListener('beforeunload', handleUnloadTeardown);
      window.removeEventListener('pagehide', handleUnloadTeardown);
      window.removeEventListener('ssms:internal-reload', onInternalReloadSignal);
      window.removeEventListener('ssms:network-outage', onNetworkOutageSignal);
      window.removeEventListener('offline', onBrowserOffline);
      window.removeEventListener('online', onBrowserOnline);
      window.removeEventListener('ssms-focus-safe-pulse', onFocusSafePulse);
      document.removeEventListener('pointerdown', onFocusSafeInteract, true);
      document.removeEventListener('keydown', onFocusSafeInteract, true);
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      document.removeEventListener('click', onFileInputInteraction, true);
      window.removeEventListener('blur', onWindowBlur);
      window.removeEventListener('focus', onWindowFocus);
    };
  }, [isStudentFocusActive, batchId, clearPenaltyTimers, checkViolationSuppressed]);

  useEffect(() => {
    lastRouteChangeAtRef.current = Date.now();
    if (graceWarningActiveRef.current && typeof document !== 'undefined' && document.fullscreenElement && !document.hidden) {
      armPenaltyMachine();
    }
  }, [location.pathname, armPenaltyMachine]);

  useEffect(() => {
    return () => {
      if (popupTimerRef.current) clearTimeout(popupTimerRef.current);
      if (refundTimerRef.current) clearTimeout(refundTimerRef.current);
      if (blurToastTimerRef.current) clearTimeout(blurToastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!socket || user?.role !== 'student') return undefined;
    const onPenaltySync = (payload) => {
      if (payload && typeof payload.remainingCoins === 'number') {
        setLastPenalty(payload);
        showDeductionPopup(payload);
      }
    };
    const onRefundSync = (payload) => {
      if (!payload) return;
      if (typeof payload.remainingCoins === 'number' && userRef.current) {
        updateUserRef.current?.({
          ...userRef.current,
          coins: payload.remainingCoins
        });
      }
      if (Number(payload.refundedCoins) > 0) {
        showRefundPopup(payload);
      }
    };
    socket.on('focus-mode-penalty-applied', onPenaltySync);
    socket.on('focus-mode-refund-applied', onRefundSync);
    return () => {
      socket.off('focus-mode-penalty-applied', onPenaltySync);
      socket.off('focus-mode-refund-applied', onRefundSync);
    };
  }, [socket, user?.role, showDeductionPopup, showRefundPopup]);

  const showGateOverlay =
    isStudentFocusActive &&
    (violationActive || graceWarningActive || awaitingEntry || !isFullscreen || !penaltyMachineArmed);

  if (!isStudentFocusActive && !deductionPopup && !refundPopup && !blurWarningToast) {
    return null;
  }

  return (
    <>
      {/* Free Daily Blur-Only Warning Toast (0 coins deducted) */}
      {blurWarningToast && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[10002] w-[calc(100%-2rem)] max-w-md pointer-events-auto animate-in fade-in slide-in-from-top-3 duration-200">
          <div className="rounded-2xl bg-gradient-to-r from-amber-950 via-yellow-950 to-slate-950 border-2 border-amber-400/80 shadow-2xl p-4 text-white backdrop-blur-md">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-amber-500/25 border border-amber-400/50 flex items-center justify-center shrink-0">
                  <AlertTriangle size={20} className="text-amber-300" />
                </div>
                <div>
                  <p className="text-xs font-black uppercase tracking-wider text-amber-300">
                    Focus Lost — Free Warning (0 Coins)
                  </p>
                  <p className="text-[11px] text-amber-100/95 leading-snug mt-0.5">
                    {blurWarningToast.message}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setBlurWarningToast(null)}
                className="p-1 rounded-lg text-amber-200/70 hover:text-white cursor-pointer"
                title="Dismiss warning"
              >
                <X size={16} />
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Live Floating Coin-Refund Confirmation Popup when Mentor/Admin resends Focus penalty coins */}
      {refundPopup && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[10001] w-[calc(100%-2rem)] max-w-md pointer-events-auto animate-in fade-in slide-in-from-top-3 duration-200">
          <div className="rounded-2xl bg-gradient-to-r from-emerald-950 via-teal-950 to-slate-950 border-2 border-emerald-400/80 shadow-2xl p-4 text-white backdrop-blur-md">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/25 border border-emerald-400/50 flex items-center justify-center shrink-0">
                  <Coins size={20} className="text-emerald-300" />
                </div>
                <div>
                  <p className="text-xs font-black uppercase tracking-wider text-emerald-300">
                    Focus Mode Coins Resent
                  </p>
                  <p className="text-base font-black text-emerald-200">
                    +{refundPopup.refundedCoins ?? 0} Coins Returned
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setRefundPopup(null)}
                className="p-1 rounded-lg text-emerald-200/70 hover:text-white cursor-pointer"
                title="Dismiss popup"
              >
                <X size={16} />
              </button>
            </div>
            <p className="mt-2 text-xs text-emerald-100/95 leading-snug">
              Penalty coins for {refundPopup.dateStr || 'today'} were resent by {refundPopup.refundedByName || 'Mentor/Admin'}.
            </p>
            <div className="mt-2.5 flex items-center justify-between text-[11px] font-bold bg-black/35 rounded-xl px-3 py-1.5 border border-emerald-500/30">
              <span>New Balance: <b className="text-emerald-300 font-mono">{refundPopup.remainingCoins ?? user?.coins ?? 0} Coins</b></span>
              <span>Refunded Events: <b className="text-emerald-200">{refundPopup.refundedCount || 0}</b></span>
            </div>
          </div>
        </div>
      )}

      {/* Live Floating Coin-Deduction Warning Popup (only after 5s grace expires and real deduction happens) */}
      {deductionPopup && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[10000] w-[calc(100%-2rem)] max-w-md pointer-events-auto animate-in fade-in slide-in-from-top-3 duration-200">
          <div className="rounded-2xl bg-gradient-to-r from-rose-950 via-red-950 to-slate-950 border-2 border-rose-500/80 shadow-2xl p-4 text-white backdrop-blur-md">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-rose-500/25 border border-rose-400/50 flex items-center justify-center shrink-0">
                  <Coins size={20} className="text-amber-300" />
                </div>
                <div>
                  <p className="text-xs font-black uppercase tracking-wider text-rose-300">
                    SaRu AI Coin Penalty Applied
                  </p>
                  <p className="text-base font-black text-amber-300">
                    -{deductionPopup.totalDeductedCoins ?? deductionPopup.deductedCoins ?? 0} Coins Deducted
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDeductionPopup(null)}
                className="p-1 rounded-lg text-rose-200/70 hover:text-white cursor-pointer"
                title="Dismiss popup"
              >
                <X size={16} />
              </button>
            </div>
            <p className="mt-2 text-xs text-rose-100/95 leading-snug">
              {deductionPopup.reason || 'Focus Mode violation detected after 5s grace window.'}
            </p>
            <div className="mt-2.5 flex items-center justify-between text-[11px] font-bold bg-black/35 rounded-xl px-3 py-1.5 border border-rose-500/30">
              <span>New Balance: <b className="text-amber-300 font-mono">{deductionPopup.remainingCoins ?? user?.coins ?? 0} Coins</b></span>
              <span>Violations Today: <b className="text-rose-300">{deductionPopup.dailyExitCount || 0} / {deductionPopup.warningThreshold || 5}</b></span>
            </div>
          </div>
        </div>
      )}

      {/* Subtle Active Penalty-Armed Status Indicator inside Focus Mode */}
      {isStudentFocusActive && !showGateOverlay && penaltyMachineArmed && (
        <div className="fixed bottom-3 left-1/2 -translate-x-1/2 z-[9990] pointer-events-none hidden sm:flex items-center gap-2 px-3 py-1 rounded-full bg-slate-950/75 border border-emerald-500/40 text-[10px] font-bold text-emerald-300 shadow-lg backdrop-blur-sm">
          <Lock size={11} className="text-emerald-400" />
          <span>Focus Lock Active — Stay inside app (5s grace on accidental exit, then -10% every 10s)</span>
        </div>
      )}

      {/* Blocking Entry Gate / 5s Mistake Grace Warning / Focus Violation Overlay */}
      {showGateOverlay && (
        <div className="fixed inset-0 z-[9995] bg-slate-950/94 backdrop-blur-md flex items-center justify-center p-4 sm:p-6 select-none">
          <div className="max-w-lg w-full rounded-3xl bg-slate-900 border border-indigo-500/40 shadow-2xl p-6 sm:p-7 text-center space-y-5 text-white">
            <div className="flex items-center justify-center gap-3">
              <div className={`w-14 h-14 rounded-2xl flex items-center justify-center border ${
                violationActive
                  ? 'bg-rose-500/20 border-rose-500/45 text-rose-400'
                  : graceWarningActive
                    ? 'bg-amber-500/20 border-amber-500/45 text-amber-400'
                    : 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400'
              }`}>
                {violationActive ? <ShieldAlert size={28} /> : graceWarningActive ? <AlertTriangle size={28} /> : <ShieldCheck size={28} />}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/15 border border-indigo-500/30 text-[11px] font-black uppercase tracking-wider text-indigo-300">
                <SaruAiAvatar size={16} />
                SaRu AI Focus Mode — {activeFocusBatch?.batchName}
              </div>
              <h2 className="text-xl sm:text-2xl font-black text-white pt-1">
                {violationActive
                  ? (PENALTY_ACTIVE_TITLES[violationReasonKey] || PENALTY_ACTIVE_TITLES.exit)
                  : graceWarningActive
                    ? `${(VIOLATION_TITLES[violationReasonKey] || VIOLATION_TITLES.exit).replace('Within 5s', `Within ${activeGraceDuration}s`)}`
                    : 'Focus Mode Active — Enter Focus to Start'}
              </h2>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                {violationActive
                  ? (incidentCapReached
                      ? `Auto-deductions paused at ${MAX_STRIKES_PER_INCIDENT}/${MAX_STRIKES_PER_INCIDENT} strikes for this incident and your mentor was notified. Click below to resume full-screen.`
                      : `You stayed outside Focus Mode past the ${activeGraceDuration}s grace window. Click below to resume full-screen immediately and stop recurring 10% penalties (capped at ${MAX_STRIKES_PER_INCIDENT} strikes/incident).`)
                  : graceWarningActive
                    ? `Left full-screen or switched window by mistake? Re-enter Focus Full-Screen within ${activeGraceDuration} seconds to cancel the penalty (0 coins lost).`
                    : 'Your mentor placed you in Focus Mode. Click below to enter full-screen and arm the Focus Lock. Page reloads will not charge penalties.'}
              </p>
            </div>

            {lastPenalty && violationActive && (
              <div className={`p-3.5 rounded-2xl border text-left space-y-1.5 ${
                lastPenalty.warningCardIssued
                  ? 'bg-rose-950/80 border-rose-500/60 text-rose-100'
                  : 'bg-amber-950/60 border-amber-500/50 text-amber-100'
              }`}>
                <div className="flex items-center justify-between gap-2 text-xs font-extrabold">
                  <span className="flex items-center gap-1.5">
                    <Coins size={14} className="text-amber-400" />
                    SaRu AI Automatic Deduction: -{lastPenalty.totalDeductedCoins ?? lastPenalty.deductedCoins ?? 0} Coins
                  </span>
                  <span className="font-mono text-[11px] opacity-90">
                    Balance: {lastPenalty.remainingCoins ?? user?.coins ?? 0}
                  </span>
                </div>
                <p className="text-[11px] opacity-90">
                  Daily Focus Violations: <b>{lastPenalty.dailyExitCount || 0} / {lastPenalty.warningThreshold || 5}</b>
                  {' '}— 5 violations in one day automatically raises a <b>SaRu AI Warning Card (50% coin penalty)</b>.
                </p>
                {lastPenalty.warningCardIssued && (
                  <div className="mt-1.5 p-2 rounded-xl bg-rose-600/35 border border-rose-400/50 text-xs font-bold flex items-center gap-2 text-white">
                    <AlertTriangle size={15} className="text-amber-300 shrink-0" />
                    <span>
                      SaRu AI Warning Card #{lastPenalty.warningCardNumber} Issued (-50%: -{lastPenalty.warningCoinsDeducted} Coins)!
                      {lastPenalty.triggeredBlock ? ' Warning limit reached — panel blocked.' : ''}
                    </span>
                  </div>
                )}
              </div>
            )}

            {graceWarningActive ? (
              <div className="flex items-center justify-center gap-2 text-xs sm:text-sm font-mono font-black text-amber-300 bg-amber-500/15 border border-amber-500/45 rounded-xl py-3 px-4 animate-pulse">
                <Clock size={16} />
                <span>
                  Return to Full-Screen within {graceSecondsLeft}s — No penalty if you return now!
                </span>
              </div>
            ) : violationActive ? (
              incidentCapReached ? (
                <div className="flex items-center justify-center gap-2 text-xs font-mono font-bold text-amber-200 bg-amber-500/15 border border-amber-400/45 rounded-xl py-2.5 px-3">
                  <ShieldAlert size={14} />
                  <span>
                    Strike cap reached ({MAX_STRIKES_PER_INCIDENT}/{MAX_STRIKES_PER_INCIDENT}) — auto-deductions paused &amp; Mentor notified
                  </span>
                </div>
              ) : (
                <div className="flex items-center justify-center gap-2 text-xs font-mono font-bold text-rose-300 bg-rose-500/15 border border-rose-500/35 rounded-xl py-2.5 px-3">
                  <Clock size={14} className="animate-pulse" />
                  <span>
                    Strike {Math.max(1, incidentStrikes)}/{MAX_STRIKES_PER_INCIDENT} • Next -10% deduction in {secondsToNextStrike}s{applyingPenalty ? ' (applying...)' : ''}
                  </span>
                </div>
              )
            ) : (
              <div className="p-3 rounded-2xl bg-indigo-500/10 border border-indigo-500/30 text-left text-xs text-indigo-100 space-y-1">
                <p className="font-bold text-indigo-300">Focus Mode Rules:</p>
                <p>• Clicking <b>Enter Focus Full-Screen Mode</b> locks your screen and arms the monitor.</p>
                <p>• Accidental exits give a <b>5-second grace warning</b>; staying outside deducts <b>10% coins every 10s</b>.</p>
                <p>• Only your mentor can release you or turn Focus Mode OFF.</p>
              </div>
            )}

            <button
              type="button"
              onClick={requestFullScreenNow}
              className={`w-full py-3.5 px-5 rounded-2xl text-white font-black text-sm shadow-xl flex items-center justify-center gap-2 cursor-pointer transition-all ${
                violationActive
                  ? 'bg-gradient-to-r from-rose-600 to-amber-600 hover:from-rose-500 hover:to-amber-500'
                  : graceWarningActive
                    ? 'bg-gradient-to-r from-amber-500 to-emerald-600 hover:from-amber-400 hover:to-emerald-500'
                    : 'bg-gradient-to-r from-indigo-600 to-emerald-600 hover:from-indigo-500 hover:to-emerald-500'
              }`}
            >
              <Maximize2 size={16} />
              {graceWarningActive
                ? 'Re-Enter Full-Screen Now (0 Penalty)'
                : violationActive
                  ? 'Acknowledge Warning & Resume Focus Full-Screen'
                  : 'Enter Focus Full-Screen Mode'}
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export default FocusModeGuard;
