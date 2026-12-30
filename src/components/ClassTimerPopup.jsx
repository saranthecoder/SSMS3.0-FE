import { useState, useEffect, useCallback, useRef } from 'react';
import axios from 'axios';
import {
  Timer,
  Volume2,
  VolumeX,
  GripHorizontal,
  Minimize2,
  Maximize2,
  X,
  Pause,
  AlertTriangle
} from 'lucide-react';
import {
  TIMER_MILESTONES,
  TIMER_START_EVENT,
  announceTimerMilestone,
  unlockTimerAudio,
  formatTimerClock
} from '../utils/timerVoiceAnnouncer';

const POS_STORAGE_KEY = 'ssms_class_timer_pos_v1';
const WIDTH_STORAGE_KEY = 'ssms_class_timer_width_v1';

const MIN_WIDTH = 210;
const MAX_WIDTH = 620;
const DEFAULT_WIDTH = 310;

const SIZE_PRESETS = [
  { label: 'S', width: 230, title: 'Small size' },
  { label: 'M', width: 320, title: 'Medium size' },
  { label: 'L', width: 450, title: 'Large size' }
];

const clamp = (val, min, max) => Math.max(min, Math.min(max, val));

const loadSavedPos = () => {
  try {
    const raw = localStorage.getItem(POS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (Number.isFinite(parsed?.x) && Number.isFinite(parsed?.y)) {
      return { x: parsed.x, y: parsed.y };
    }
  } catch {}
  return null;
};

const loadSavedWidth = () => {
  try {
    const n = Number(localStorage.getItem(WIDTH_STORAGE_KEY));
    if (Number.isFinite(n)) return clamp(n, MIN_WIDTH, MAX_WIDTH);
  } catch {}
  return DEFAULT_WIDTH;
};

// Server-clock-synced deadline calculator (immune to client clock skew & poll jitter!)
const syncTimerFromServer = (t, serverOffsetMs = 0) => {
  if (!t) return null;
  const endsAtMs = t.endsAt ? new Date(t.endsAt).getTime() : 0;
  const nowLocal = Date.now();

  if (t.status === 'running') {
    let deadlineLocalMs;
    if (endsAtMs > 0) {
      deadlineLocalMs = endsAtMs - serverOffsetMs;
    } else if (typeof t.remainingMs === 'number') {
      deadlineLocalMs = nowLocal + Math.max(0, t.remainingMs);
    } else {
      deadlineLocalMs = nowLocal;
    }
    const remMs = Math.max(0, deadlineLocalMs - nowLocal);
    return {
      ...t,
      status: remMs <= 0 ? 'completed' : 'running',
      _endsAtMs: endsAtMs,
      _localDeadlineMs: deadlineLocalMs,
      _frozenRemainingMs: remMs
    };
  }

  if (t.status === 'paused') {
    const remMs = Math.max(0, Number(t.remainingMsWhenPaused ?? t.remainingMs) || 0);
    return {
      ...t,
      _endsAtMs: endsAtMs,
      _localDeadlineMs: null,
      _frozenRemainingMs: remMs
    };
  }

  return {
    ...t,
    _endsAtMs: endsAtMs,
    _localDeadlineMs: null,
    _frozenRemainingMs: 0
  };
};

const getRemainingMs = (timer, nowMs) => {
  if (!timer) return 0;
  if (timer.status === 'running' && typeof timer._localDeadlineMs === 'number') {
    return Math.max(0, timer._localDeadlineMs - nowMs);
  }
  if (timer.status === 'paused') {
    return Math.max(0, Number(timer._frozenRemainingMs) || 0);
  }
  return 0;
};

/**
 * Floating draggable & resizable on-screen Classroom Timer Popup.
 * Controlled live by Admin/Mentor via Socket.IO + non-cached REST sync.
 * Announces: "SaRu Timer Started", 5m, 4m, 3m, 2m, 1m, 30s, 10s, 9..1, "Time up!" (auto-disappears).
 */
const ClassTimerPopup = ({ user, socket }) => {
  const [timer, setTimer] = useState(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [muted, setMuted] = useState(false);
  const [audioUnlocked, setAudioUnlocked] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [stoppedOverlay, setStoppedOverlay] = useState(false);
  const [lastAnnouncement, setLastAnnouncement] = useState('');
  const [width, setWidth] = useState(loadSavedWidth);
  const [pos, setPos] = useState(() => {
    const saved = loadSavedPos();
    if (saved) return saved;
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
    return { x: Math.max(16, vw - DEFAULT_WIDTH - 24), y: 84 };
  });

  const announcedRef = useRef({ timerId: '', secs: new Set(), startedIds: new Set() });
  const completedMapRef = useRef(new Map()); // timerId -> endsAtMs when completed (blocks stale resurrection!)
  const stoppedIdsRef = useRef(new Set());
  const serverOffsetRef = useRef(0);
  const bestRttRef = useRef(Infinity);

  const dragRef = useRef(null);
  const resizeRef = useRef(null);
  const cardRef = useRef(null);
  const announcementClearRef = useRef(null);
  const stoppedDismissRef = useRef(null);
  const timerRef = useRef(null);
  const mutedRef = useRef(false);
  const lastRenderedSecRef = useRef(-1);

  timerRef.current = timer;
  mutedRef.current = muted;

  const isStudent = user?.role === 'student';

  // Cleanup timers on unmount
  useEffect(() => {
    return () => {
      clearTimeout(announcementClearRef.current);
      clearTimeout(stoppedDismissRef.current);
    };
  }, []);

  const clampPosToViewport = useCallback((nextPos, curWidth) => {
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 720;
    const cardH = cardRef.current?.offsetHeight || 190;
    return {
      x: clamp(nextPos.x, 8, Math.max(8, vw - Math.min(curWidth, vw - 16) - 8)),
      y: clamp(nextPos.y, 8, Math.max(8, vh - Math.min(cardH, vh - 16) - 8))
    };
  }, []);

  useEffect(() => {
    const unlock = () => {
      if (unlockTimerAudio()) {
        setAudioUnlocked(true);
      }
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  useEffect(() => {
    const onResize = () => {
      setPos((p) => clampPosToViewport(p, width));
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [clampPosToViewport, width]);

  const finishAndAutoHide = useCallback((targetTimer) => {
    if (!targetTimer?._id) return;
    const tid = targetTimer._id;

    // Guard: never trigger Time Up twice for the same timer deadline!
    if (completedMapRef.current.has(tid)) {
      const doneEnds = completedMapRef.current.get(tid) || 0;
      if (Math.abs((targetTimer._endsAtMs || 0) - doneEnds) <= 2000) return;
    }
    completedMapRef.current.set(tid, targetTimer._endsAtMs || 0);

    if (!announcedRef.current.secs.has(0)) {
      announcedRef.current.secs.add(0);
      const endM = TIMER_MILESTONES.find((m) => m.sec === 0);
      setLastAnnouncement(endM.label);
      if (!mutedRef.current) {
        try { window.dispatchEvent(new Event('ssms-focus-safe-pulse')); } catch {}
        announceTimerMilestone(endM, {
          voiceEnabled: targetTimer.voiceEnabled !== false,
          soundEnabled: targetTimer.soundEnabled !== false
        });
      }
    }

    setTimer({
      ...targetTimer,
      status: 'completed',
      _frozenRemainingMs: 0,
      _localDeadlineMs: null
    });
    setStoppedOverlay(true);
    setMinimized(false);

    clearTimeout(stoppedDismissRef.current);
    stoppedDismissRef.current = setTimeout(() => {
      setStoppedOverlay(false);
      setTimer((prev) => (prev?._id === tid ? null : prev));
    }, 2800);
  }, []);

  const applyIncomingTimer = useCallback((raw, { isLiveLaunch = false, offsetMs = null } = {}) => {
    if (!raw || !raw._id) return;
    if (stoppedIdsRef.current.has(raw._id) || raw.status === 'stopped') {
      stoppedIdsRef.current.add(raw._id);
      clearTimeout(stoppedDismissRef.current);
      setStoppedOverlay(false);
      setTimer((prev) => (prev?._id === raw._id ? null : prev));
      return;
    }

    const useOffset = typeof offsetMs === 'number' ? offsetMs : serverOffsetRef.current;
    const next = syncTimerFromServer(raw, useOffset);
    const now = Date.now();
    const remMs = getRemainingMs(next, now);
    const remSec = Math.ceil(remMs / 1000);

    // Block zombie resurrection of an already-completed timer from a stale poll or out-of-order socket
    if (completedMapRef.current.has(next._id)) {
      const doneEnds = completedMapRef.current.get(next._id) || 0;
      const extendedLater =
        next.status === 'running' &&
        next._endsAtMs > doneEnds + 3000 &&
        remMs > 1500;
      const resumedPaused = next.status === 'paused' && next._frozenRemainingMs > 1000;
      if (!extendedLater && !resumedPaused) {
        return;
      }
      // Admin genuinely extended this timer → allow it to run again
      completedMapRef.current.delete(next._id);
    }

    // If server says running but remainingMs is already 0, finish cleanly without restarting!
    if (next.status === 'completed' || (next.status === 'running' && remMs <= 0)) {
      const cur = timerRef.current;
      if (cur && cur._id === next._id) {
        finishAndAutoHide(cur);
      } else {
        completedMapRef.current.set(next._id, next._endsAtMs || 0);
      }
      return;
    }

    const cur = timerRef.current;
    const isSameTimer = Boolean(cur && cur._id === next._id);

    // Prevent micro-jitter when deadline matches within 180ms,
    // BUT DO re-sync _localDeadlineMs when server-clock offset correction shifts the displayed second!
    const deadlineDriftMs =
      isSameTimer &&
      typeof cur._localDeadlineMs === 'number' &&
      typeof next._localDeadlineMs === 'number'
        ? Math.abs(cur._localDeadlineMs - next._localDeadlineMs)
        : Infinity;

    if (
      isSameTimer &&
      cur.status === next.status &&
      next.status === 'running' &&
      deadlineDriftMs <= 180
    ) {
      return;
    }

    // Manage milestone announcer state
    const prevAnn = announcedRef.current;
    const isBrandNewTimer = prevAnn.timerId !== next._id;
    if (isBrandNewTimer) {
      const prePassed = new Set();
      for (const m of TIMER_MILESTONES) {
        if (m.sec > remSec + 1 && next.status === 'running') {
          prePassed.add(m.sec);
        }
      }
      announcedRef.current = {
        timerId: next._id,
        secs: prePassed,
        startedIds: prevAnn.startedIds || new Set()
      };
      setMuted(false);
      setMinimized(false);

      // Announce "SaRu Timer Started" once for freshly launched timers (25s grace for socket reconnect/poll)
      const startedAtMs = next.startedAt ? new Date(next.startedAt).getTime() : 0;
      const elapsedSinceStart = startedAtMs > 0 ? Math.max(0, (now + useOffset) - startedAtMs) : 99999;
      if (
        next.status === 'running' &&
        (isLiveLaunch || elapsedSinceStart <= 25000) &&
        !announcedRef.current.startedIds.has(next._id)
      ) {
        announcedRef.current.startedIds.add(next._id);
        setLastAnnouncement(TIMER_START_EVENT.label);
        clearTimeout(announcementClearRef.current);
        announcementClearRef.current = setTimeout(() => setLastAnnouncement(''), 3200);
        announceTimerMilestone(TIMER_START_EVENT, {
          voiceEnabled: next.voiceEnabled !== false,
          soundEnabled: next.soundEnabled !== false
        });
      }
    } else {
      // Only clear milestones that are NOW back in the future (e.g., Admin added +1m / +5m)
      for (const firedSec of Array.from(prevAnn.secs)) {
        if (firedSec < remSec - 1) {
          prevAnn.secs.delete(firedSec);
        }
      }
    }

    clearTimeout(stoppedDismissRef.current);
    setStoppedOverlay(false);
    setTimer(next);
    setNowMs(now);
  }, [finishAndAutoHide]);

  const loadActiveTimer = useCallback(async () => {
    if (!isStudent) return;
    try {
      const tStart = Date.now();
      const { data } = await axios.get('/class-timer/active', {
        _skipOutagePopup: true,
        _forceRefresh: true,
        params: { _ts: tStart }
      });
      const tEnd = Date.now();
      if (typeof data?.serverNow === 'number') {
        const rtt = Math.max(0, tEnd - tStart);
        const sampleOffset = data.serverNow - Math.round((tStart + tEnd) / 2);
        // NTP-style minimum-RTT filter so slow responses never skew the clock across student panels
        if (
          bestRttRef.current === Infinity ||
          rtt <= bestRttRef.current * 1.35 ||
          Math.abs(sampleOffset - serverOffsetRef.current) > 2500
        ) {
          serverOffsetRef.current = sampleOffset;
          bestRttRef.current = Math.min(bestRttRef.current, rtt);
        }
      }

      const list = Array.isArray(data?.timers) ? data.timers : [];
      if (list.length > 0) {
        applyIncomingTimer(list[0], { offsetMs: serverOffsetRef.current });
      } else {
        setTimer((prev) => (prev && prev.status === 'completed' ? prev : null));
      }
    } catch {}
  }, [isStudent, applyIncomingTimer]);

  useEffect(() => {
    if (!isStudent) return undefined;
    loadActiveTimer();
    const poll = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      loadActiveTimer();
    }, 5000);
    const onVisible = () => {
      if (typeof document !== 'undefined' && !document.hidden) {
        setNowMs(Date.now());
        loadActiveTimer();
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(poll);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [isStudent, loadActiveTimer]);

  // Socket.IO live timer sync
  useEffect(() => {
    if (!isStudent || !socket) return undefined;

    const onUpdated = (payload) => {
      if (!payload?._id) return;
      // NEVER trust socket payload.serverNow for clock offset — MongoDB change-stream propagation
      // across 27 Render nodes adds 0.5–4s latency and permanently desyncs student panels!
      if (payload.status === 'stopped') {
        stoppedIdsRef.current.add(payload._id);
        clearTimeout(stoppedDismissRef.current);
        setStoppedOverlay(false);
        setTimer((prev) => (prev?._id === payload._id ? null : prev));
        return;
      }
      const isNew = announcedRef.current.timerId !== payload._id;
      applyIncomingTimer(payload, {
        isLiveLaunch: isNew && payload.status === 'running',
        offsetMs: serverOffsetRef.current
      });
      // Immediately perform an RTT-measured clock calibration if we haven't locked a clean sample yet
      if (bestRttRef.current === Infinity) {
        loadActiveTimer();
      }
    };

    const onStopped = (payload) => {
      if (!payload?._id) return;
      stoppedIdsRef.current.add(payload._id);
      clearTimeout(stoppedDismissRef.current);
      setStoppedOverlay(false);
      setTimer((prev) => (prev?._id === payload._id ? null : prev));
    };

    const onCompleted = (payload) => {
      if (!payload?._id) return;
      const cur = timerRef.current;
      if (cur && cur._id === payload._id) {
        finishAndAutoHide(cur);
      } else {
        completedMapRef.current.set(payload._id, payload.endsAt ? new Date(payload.endsAt).getTime() : 0);
      }
    };

    const onReconnect = () => {
      loadActiveTimer();
    };

    socket.on('connect', onReconnect);
    socket.on('class-timer:updated', onUpdated);
    socket.on('class-timer:stopped', onStopped);
    socket.on('class-timer:completed', onCompleted);
    return () => {
      socket.off('connect', onReconnect);
      socket.off('class-timer:updated', onUpdated);
      socket.off('class-timer:stopped', onStopped);
      socket.off('class-timer:completed', onCompleted);
    };
  }, [isStudent, socket, applyIncomingTimer, finishAndAutoHide, loadActiveTimer]);

  // Optimized adaptive tick: 250ms only inside final 12s (for crisp 10..1 + Time Up voice),
  // 1000ms otherwise; only triggers React re-render when the displayed integer second changes!
  useEffect(() => {
    if (!timer || timer.status !== 'running') return undefined;

    let cancelled = false;
    let timeoutId = null;

    const runStep = () => {
      if (cancelled) return;
      const now = Date.now();
      const cur = timerRef.current;
      if (!cur || cur.status !== 'running') return;

      const remMs = getRemainingMs(cur, now);
      const remSec = Math.max(0, Math.ceil(remMs / 1000));

      if (remSec !== lastRenderedSecRef.current) {
        lastRenderedSecRef.current = remSec;
        if (typeof document === 'undefined' || !document.hidden) {
          setNowMs(now);
        }
      }

      if (announcedRef.current.timerId === cur._id) {
        const firedSet = announcedRef.current.secs;
        for (const m of TIMER_MILESTONES) {
          if (m.sec === 0) continue;
          if (remSec <= m.sec && remSec >= Math.max(1, m.sec - 1) && !firedSet.has(m.sec)) {
            firedSet.add(m.sec);
            if (!m.fast || remSec === m.sec) {
              setLastAnnouncement(m.label);
              clearTimeout(announcementClearRef.current);
              announcementClearRef.current = setTimeout(() => setLastAnnouncement(''), m.fast ? 950 : 2800);
              if (!mutedRef.current) {
                announceTimerMilestone(m, {
                  voiceEnabled: cur.voiceEnabled !== false,
                  soundEnabled: cur.soundEnabled !== false
                });
              }
            }
          }
        }
      }

      if (remMs <= 0) {
        finishAndAutoHide(cur);
        return;
      }

      // Align strictly to the real server integer-second boundary (+20ms safety)
      // so EVERY student laptop flips 59→58→57 and triggers voice announcements simultaneously!
      const deadlineMs = typeof cur._localDeadlineMs === 'number' ? cur._localDeadlineMs : now + remMs;
      const nextBoundaryMs = deadlineMs - Math.max(0, remSec - 1) * 1000;
      const msToBoundary = Math.max(25, nextBoundaryMs - Date.now() + 20);
      const nextDelay = remSec <= 12 ? Math.min(msToBoundary, 200) : Math.min(msToBoundary, 1020);
      timeoutId = setTimeout(runStep, nextDelay);
    };

    lastRenderedSecRef.current = -1;
    runStep();

    return () => {
      cancelled = true;
      clearTimeout(timeoutId);
    };
  }, [timer?._id, timer?.status, finishAndAutoHide]);

  // Drag handlers (mouse + touch via Pointer Events)
  const onDragStart = (e) => {
    if (e.button && e.button !== 0) return;
    if (e.target.closest('button')) return;
    e.preventDefault();
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      originX: pos.x,
      originY: pos.y
    };
    const onMove = (ev) => {
      if (!dragRef.current) return;
      const dx = ev.clientX - dragRef.current.startX;
      const dy = ev.clientY - dragRef.current.startY;
      setPos(clampPosToViewport({ x: dragRef.current.originX + dx, y: dragRef.current.originY + dy }, width));
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      if (dragRef.current) {
        dragRef.current = null;
        setPos((latest) => {
          try { localStorage.setItem(POS_STORAGE_KEY, JSON.stringify(latest)); } catch {}
          return latest;
        });
      }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  // Resize handle (bottom-right corner)
  const onResizeStart = (e) => {
    e.preventDefault();
    e.stopPropagation();
    resizeRef.current = {
      startX: e.clientX,
      startWidth: width
    };
    const onMove = (ev) => {
      if (!resizeRef.current) return;
      const nextW = clamp(resizeRef.current.startWidth + (ev.clientX - resizeRef.current.startX), MIN_WIDTH, MAX_WIDTH);
      setWidth(nextW);
      setPos((p) => clampPosToViewport(p, nextW));
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      if (resizeRef.current) {
        resizeRef.current = null;
        setWidth((latestW) => {
          try { localStorage.setItem(WIDTH_STORAGE_KEY, String(Math.round(latestW))); } catch {}
          return latestW;
        });
      }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const applySizePreset = (nextW) => {
    const clamped = clamp(nextW, MIN_WIDTH, MAX_WIDTH);
    setWidth(clamped);
    setPos((p) => {
      const nextP = clampPosToViewport(p, clamped);
      try {
        localStorage.setItem(WIDTH_STORAGE_KEY, String(clamped));
        localStorage.setItem(POS_STORAGE_KEY, JSON.stringify(nextP));
      } catch {}
      return nextP;
    });
  };

  if (!isStudent || !timer) return null;

  const remainingMs = getRemainingMs(timer, nowMs);
  const remainingSec = Math.max(0, Math.ceil(remainingMs / 1000));
  const totalMs = Math.max(1000, (Number(timer.durationSeconds) || 1) * 1000);
  const progressPct = clamp(remainingMs / totalMs, 0, 1);

  const isCompleted = timer.status === 'completed' || stoppedOverlay;
  const isPaused = timer.status === 'paused';
  const isFinalTen = !isCompleted && !isPaused && remainingSec > 0 && remainingSec <= 10;
  const isFinalMin = !isCompleted && !isPaused && remainingSec > 10 && remainingSec <= 60;
  const isFiveMin = !isCompleted && !isPaused && remainingSec > 60 && remainingSec <= 300;

  const theme = isCompleted
    ? {
        border: 'border-rose-400 shadow-[0_0_45px_rgba(244,63,94,0.65)]',
        ring: '#fb7185',
        clock: 'text-rose-300',
        pill: 'bg-rose-500/25 border-rose-400 text-rose-200'
      }
    : isFinalTen
      ? {
          border: 'border-rose-500/90 shadow-[0_0_38px_rgba(244,63,94,0.5)]',
          ring: '#f43f5e',
          clock: 'text-rose-300',
          pill: 'bg-rose-500/25 border-rose-400/60 text-rose-200'
        }
      : isFinalMin
        ? {
            border: 'border-orange-400/80 shadow-[0_0_30px_rgba(251,146,60,0.4)]',
            ring: '#fb923c',
            clock: 'text-orange-300',
            pill: 'bg-orange-500/20 border-orange-400/50 text-orange-200'
          }
        : isFiveMin
          ? {
              border: 'border-amber-400/70 shadow-[0_0_26px_rgba(251,191,36,0.3)]',
              ring: '#fbbf24',
              clock: 'text-amber-300',
              pill: 'bg-amber-500/20 border-amber-400/45 text-amber-200'
            }
          : isPaused
            ? {
                border: 'border-indigo-400/65 shadow-[0_0_24px_rgba(129,140,248,0.3)]',
                ring: '#818cf8',
                clock: 'text-indigo-200',
                pill: 'bg-indigo-500/20 border-indigo-400/45 text-indigo-200'
              }
            : {
                border: 'border-emerald-400/60 shadow-[0_18px_45px_rgba(0,0,0,0.65)]',
                ring: '#34d399',
                clock: 'text-emerald-200',
                pill: 'bg-emerald-500/20 border-emerald-400/45 text-emerald-200'
              };

  const scale = width / DEFAULT_WIDTH;
  const clockFontPx = Math.round(clamp(44 * scale, 28, 92));
  const titleFontPx = Math.round(clamp(12 * scale, 10, 18));
  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  const strokeOffset = circumference * (1 - progressPct);

  if (minimized && !isCompleted) {
    return (
      <div
        ref={cardRef}
        data-focus-safe="true"
        onPointerDown={onDragStart}
        style={{ left: `${pos.x}px`, top: `${pos.y}px` }}
        className={`fixed z-[10020] select-none touch-none cursor-grab active:cursor-grabbing rounded-full bg-slate-950/95 backdrop-blur-xl border-2 px-3.5 py-2 flex items-center gap-2.5 text-white ${theme.border}`}
      >
        <Timer size={15} className={theme.clock} />
        <span className={`font-mono font-black text-base tabular-nums ${theme.clock}`}>
          {formatTimerClock(remainingMs)}
        </span>
        {isPaused && <span className="text-[10px] font-black uppercase text-indigo-300">Paused</span>}
        <button
          type="button"
          onClick={() => setMinimized(false)}
          className="p-1 rounded-full bg-white/10 hover:bg-white/20 text-white cursor-pointer"
          title="Expand timer"
        >
          <Maximize2 size={12} />
        </button>
      </div>
    );
  }

  return (
    <div
      ref={cardRef}
      data-focus-safe="true"
      style={{ left: `${pos.x}px`, top: `${pos.y}px`, width: `${width}px` }}
      className={`fixed z-[10020] select-none rounded-3xl bg-slate-950/92 backdrop-blur-2xl border-2 overflow-hidden text-white transition-shadow ${theme.border} ${
        isFinalTen || isCompleted ? 'animate-pulse' : ''
      }`}
    >
      {/* Draggable Header Bar */}
      <div
        onPointerDown={onDragStart}
        className="px-3 py-2 bg-white/6 border-b border-white/10 flex items-center justify-between gap-1.5 cursor-grab active:cursor-grabbing touch-none"
        title="Drag to move timer anywhere on screen"
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <GripHorizontal size={14} className="text-slate-400 shrink-0" />
          <span
            style={{ fontSize: `${titleFontPx}px` }}
            className="font-black tracking-tight truncate text-white"
          >
            {timer.title || 'Class Timer'}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <div className="hidden sm:flex items-center bg-black/40 rounded-lg p-0.5 border border-white/10">
            {SIZE_PRESETS.map((p) => {
              const active = Math.abs(width - p.width) < 35;
              return (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => applySizePreset(p.width)}
                  title={p.title}
                  className={`px-1.5 py-0.5 rounded text-[9px] font-black cursor-pointer transition-colors ${
                    active ? 'bg-amber-400 text-slate-950' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => {
              unlockTimerAudio();
              setAudioUnlocked(true);
              setMuted((m) => !m);
            }}
            className="p-1 rounded-lg bg-white/8 hover:bg-white/15 text-slate-200 cursor-pointer"
            title={muted ? 'Unmute voice & sound' : 'Mute voice & sound'}
          >
            {muted ? <VolumeX size={13} className="text-rose-400" /> : <Volume2 size={13} className="text-emerald-400" />}
          </button>

          {!isCompleted ? (
            <button
              type="button"
              onClick={() => setMinimized(true)}
              className="p-1 rounded-lg bg-white/8 hover:bg-white/15 text-slate-300 cursor-pointer"
              title="Minimize to pill"
            >
              <Minimize2 size={13} />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                clearTimeout(stoppedDismissRef.current);
                setStoppedOverlay(false);
                setTimer(null);
              }}
              className="p-1 rounded-lg bg-rose-500/25 hover:bg-rose-500/40 text-rose-200 cursor-pointer"
              title="Dismiss"
            >
              <X size={13} />
            </button>
          )}
        </div>
      </div>

      {/* Main Countdown Body */}
      <div className="p-4 flex flex-col items-center justify-center relative">
        {(lastAnnouncement || isPaused || isCompleted) && (
          <div
            className={`mb-2 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[10px] font-black uppercase tracking-wider ${theme.pill}`}
          >
            {isPaused && <Pause size={10} />}
            {isCompleted && <AlertTriangle size={10} />}
            {isCompleted ? 'TIME UP!' : isPaused ? 'PAUSED BY ADMIN' : lastAnnouncement}
          </div>
        )}

        <div
          className="relative flex items-center justify-center"
          style={{
            width: `${Math.round(clamp(width * 0.62, 130, 320))}px`,
            height: `${Math.round(clamp(width * 0.62, 130, 320))}px`
          }}
        >
          <svg className="w-full h-full -rotate-90" viewBox="0 0 128 128">
            <circle cx="64" cy="64" r={radius} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="8" />
            <circle
              cx="64"
              cy="64"
              r={radius}
              fill="none"
              stroke={theme.ring}
              strokeWidth="8"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={strokeOffset}
              style={{ transition: 'stroke-dashoffset 0.2s linear, stroke 0.25s ease' }}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span
              style={{ fontSize: `${clockFontPx}px`, lineHeight: 1 }}
              className={`font-mono font-black tabular-nums tracking-tight ${theme.clock}`}
            >
              {isCompleted ? '00:00' : formatTimerClock(remainingMs)}
            </span>
            {isCompleted && (
              <span className="mt-1 text-[11px] font-black uppercase tracking-widest text-rose-300">
                TIME UP!
              </span>
            )}
          </div>
        </div>

        {!audioUnlocked && !muted && (timer.voiceEnabled || timer.soundEnabled) && !isCompleted && (
          <button
            type="button"
            onClick={() => {
              unlockTimerAudio();
              setAudioUnlocked(true);
            }}
            className="mt-2 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-amber-200 text-[10px] font-bold cursor-pointer"
          >
            <Volume2 size={11} /> Tap to enable voice &amp; sound
          </button>
        )}

        <div
          onPointerDown={onResizeStart}
          title="Drag corner to resize timer"
          className="absolute bottom-1 right-1 w-5 h-5 flex items-end justify-end p-1 cursor-nwse-resize touch-none text-slate-500 hover:text-amber-300"
        >
          <svg width="11" height="11" viewBox="0 0 11 11" fill="none">
            <path d="M10 1L1 10M10 5L5 10M10 9L9 10" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
        </div>
      </div>
    </div>
  );
};

export default ClassTimerPopup;
