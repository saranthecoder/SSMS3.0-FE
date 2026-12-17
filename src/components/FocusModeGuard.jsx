import { useEffect, useRef, useState, useCallback } from 'react';
import axios from 'axios';
import { Maximize2, ShieldAlert, AlertTriangle, Coins, Clock } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import SaruAiAvatar from './SaruAiAvatar';

const FocusModeGuard = () => {
  const { user, activeFocusBatch, focusModeEnabled, updateUser, refreshUser, socket } = useAuth();
  const [isFullscreen, setIsFullscreen] = useState(() =>
    Boolean(typeof document !== 'undefined' && document.fullscreenElement)
  );
  const [awaitingEntry, setAwaitingEntry] = useState(false);
  const [violationActive, setViolationActive] = useState(false);
  const [secondsToNextStrike, setSecondsToNextStrike] = useState(10);
  const [graceSecondsLeft, setGraceSecondsLeft] = useState(10);
  const [lastPenalty, setLastPenalty] = useState(null);
  const [applyingPenalty, setApplyingPenalty] = useState(false);

  const hasEnteredFullscreenRef = useRef(Boolean(typeof document !== 'undefined' && document.fullscreenElement));
  const penaltyInFlightRef = useRef(false);
  const intervalIdRef = useRef(null);
  const countdownIdRef = useRef(null);
  const graceTimerRef = useRef(null);
  const graceIntervalRef = useRef(null);
  const userRef = useRef(user);
  userRef.current = user;

  const isStudentFocusActive = Boolean(user?.role === 'student' && focusModeEnabled && activeFocusBatch?._id);
  const batchId = activeFocusBatch?._id || '';

  const clearPenaltyTimers = useCallback(() => {
    if (intervalIdRef.current) {
      clearInterval(intervalIdRef.current);
      intervalIdRef.current = null;
    }
    if (countdownIdRef.current) {
      clearInterval(countdownIdRef.current);
      countdownIdRef.current = null;
    }
    if (graceTimerRef.current) {
      clearTimeout(graceTimerRef.current);
      graceTimerRef.current = null;
    }
    if (graceIntervalRef.current) {
      clearInterval(graceIntervalRef.current);
      graceIntervalRef.current = null;
    }
  }, []);

  const triggerServerPenalty = useCallback(
    async (violationType = 'exit') => {
      if (!batchId || !userRef.current || userRef.current.role !== 'student') return null;
      if (penaltyInFlightRef.current) return null;
      try {
        penaltyInFlightRef.current = true;
        setApplyingPenalty(true);
        const { data } = await axios.post(
          `/batches/${batchId}/focus-mode/penalty`,
          { violationType },
          { _skipOutagePopup: true, timeout: 10000 }
        );
        if (data?.applied) {
          setLastPenalty(data);
          if (typeof data.remainingCoins === 'number' && userRef.current) {
            updateUser({
              ...userRef.current,
              coins: data.remainingCoins,
              ...(data.warningCardIssued && typeof data.activeWarningCount === 'number'
                ? { activeWarningCount: data.activeWarningCount }
                : {}),
              ...(data.triggeredBlock ? { isBlocked: true } : {})
            });
          }
          if (data.triggeredBlock) {
            refreshUser?.();
          }
        }
        return data;
      } catch {
        return null;
      } finally {
        penaltyInFlightRef.current = false;
        setApplyingPenalty(false);
      }
    },
    [batchId, updateUser, refreshUser]
  );

  const requestFullScreenNow = useCallback(async () => {
    if (typeof document === 'undefined') return false;
    const el = document.documentElement;
    if (!el) return false;
    if (document.fullscreenElement) {
      hasEnteredFullscreenRef.current = true;
      setIsFullscreen(true);
      setAwaitingEntry(false);
      setViolationActive(false);
      clearPenaltyTimers();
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
      hasEnteredFullscreenRef.current = true;
      setIsFullscreen(true);
      setAwaitingEntry(false);
      setViolationActive(false);
      clearPenaltyTimers();
      return true;
    } catch {
      setIsFullscreen(false);
      return false;
    }
  }, [clearPenaltyTimers]);

  const startRecurring10sPenalties = useCallback(
    (initialType = 'interval_10s') => {
      clearPenaltyTimers();
      setSecondsToNextStrike(10);

      countdownIdRef.current = setInterval(() => {
        setSecondsToNextStrike((prev) => (prev <= 1 ? 10 : prev - 1));
      }, 1000);

      intervalIdRef.current = setInterval(() => {
        if (typeof document !== 'undefined' && !document.fullscreenElement) {
          setSecondsToNextStrike(10);
          triggerServerPenalty(initialType);
        } else {
          clearPenaltyTimers();
        }
      }, 10000);
    },
    [clearPenaltyTimers, triggerServerPenalty]
  );

  useEffect(() => {
    if (!isStudentFocusActive) {
      clearPenaltyTimers();
      setAwaitingEntry(false);
      setViolationActive(false);
      setLastPenalty(null);
      hasEnteredFullscreenRef.current = false;
      return undefined;
    }

    let cancelled = false;

    const initFocusMode = async () => {
      if (typeof document === 'undefined') return;
      if (document.fullscreenElement) {
        hasEnteredFullscreenRef.current = true;
        setIsFullscreen(true);
        setAwaitingEntry(false);
        setViolationActive(false);
        return;
      }

      const entered = await requestFullScreenNow();
      if (cancelled || entered) return;

      // Browsers block requestFullscreen() from non-gesture async events: show gate + 10s grace countdown
      setAwaitingEntry(true);
      setGraceSecondsLeft(10);
      graceIntervalRef.current = setInterval(() => {
        setGraceSecondsLeft((prev) => Math.max(0, prev - 1));
      }, 1000);
      graceTimerRef.current = setTimeout(async () => {
        if (cancelled) return;
        if (typeof document !== 'undefined' && !document.fullscreenElement) {
          setAwaitingEntry(false);
          setViolationActive(true);
          hasEnteredFullscreenRef.current = true;
          await triggerServerPenalty('initial_grace_expired');
          if (!cancelled && typeof document !== 'undefined' && !document.fullscreenElement) {
            startRecurring10sPenalties('interval_10s');
          }
        }
      }, 10000);
    };

    initFocusMode();

    const handleFullscreenChange = async () => {
      const nowFull = Boolean(document.fullscreenElement);
      setIsFullscreen(nowFull);
      if (nowFull) {
        hasEnteredFullscreenRef.current = true;
        setAwaitingEntry(false);
        setViolationActive(false);
        clearPenaltyTimers();
        return;
      }

      if (!hasEnteredFullscreenRef.current) return;
      setAwaitingEntry(false);
      setViolationActive(true);
      // Immediate automatic SaRu AI -10% coin deduction + start every-10s recurring penalties
      await triggerServerPenalty('exit');
      if (!cancelled && typeof document !== 'undefined' && !document.fullscreenElement) {
        startRecurring10sPenalties('interval_10s');
      }
    };

    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => {
      cancelled = true;
      clearPenaltyTimers();
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
    };
  }, [
    isStudentFocusActive,
    batchId,
    requestFullScreenNow,
    clearPenaltyTimers,
    triggerServerPenalty,
    startRecurring10sPenalties
  ]);

  useEffect(() => {
    if (!socket || !isStudentFocusActive) return undefined;
    const onPenaltySync = (payload) => {
      if (payload && typeof payload.remainingCoins === 'number') {
        setLastPenalty(payload);
      }
    };
    socket.on('focus-mode-penalty-applied', onPenaltySync);
    return () => socket.off('focus-mode-penalty-applied', onPenaltySync);
  }, [socket, isStudentFocusActive]);

  if (!isStudentFocusActive || isFullscreen || (!awaitingEntry && !violationActive)) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-[9995] bg-slate-950/92 backdrop-blur-md flex items-center justify-center p-4 sm:p-6 select-none">
      <div className="max-w-lg w-full rounded-3xl bg-slate-900 border border-indigo-500/40 shadow-2xl p-6 sm:p-7 text-center space-y-5 text-white">
        <div className="flex items-center justify-center gap-3">
          <div className="w-14 h-14 rounded-2xl bg-rose-500/15 border border-rose-500/35 flex items-center justify-center text-rose-400">
            {violationActive ? <ShieldAlert size={28} /> : <Maximize2 size={28} className="text-indigo-400" />}
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/15 border border-indigo-500/30 text-[11px] font-black uppercase tracking-wider text-indigo-300">
            <SaruAiAvatar size={16} />
            SaRu AI Focus Mode — {activeFocusBatch?.batchName}
          </div>
          <h2 className="text-xl sm:text-2xl font-black text-white pt-1">
            {violationActive ? 'Full-Screen Exited — Focus Penalty Active' : 'Enter Focus Full-Screen Mode'}
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
            {violationActive
              ? 'Your mentor enabled Focus Mode. Leaving full-screen immediately deducts 10% of your coins and continues deducting 10% every 10 seconds until you re-enter full-screen.'
              : 'Your mentor enabled Focus Mode for your batch. Click below to lock your panel into full-screen mode and stay focused without distractions.'}
          </p>
        </div>

        {lastPenalty && (
          <div className={`p-3.5 rounded-2xl border text-left space-y-1.5 ${
            lastPenalty.warningCardIssued
              ? 'bg-rose-950/75 border-rose-500/60 text-rose-100'
              : 'bg-amber-950/50 border-amber-500/40 text-amber-100'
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
              Daily Full-Screen Exits: <b>{lastPenalty.dailyExitCount || 0} / {lastPenalty.warningThreshold || 5}</b>
              {' '}— 5 exits in one day automatically raises a <b>SaRu AI Warning Card (50% coin penalty)</b>.
            </p>
            {lastPenalty.warningCardIssued && (
              <div className="mt-1.5 p-2 rounded-xl bg-rose-600/30 border border-rose-400/50 text-xs font-bold flex items-center gap-2 text-white">
                <AlertTriangle size={15} className="text-amber-300 shrink-0" />
                <span>
                  SaRu AI Warning Card #{lastPenalty.warningCardNumber} Issued (-50%: -{lastPenalty.warningCoinsDeducted} Coins)!
                  {lastPenalty.triggeredBlock ? ' Warning limit reached — panel blocked.' : ''}
                </span>
              </div>
            )}
          </div>
        )}

        <div className="flex items-center justify-center gap-2 text-xs font-mono font-bold text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-xl py-2 px-3">
          <Clock size={14} className="animate-pulse" />
          {violationActive ? (
            <span>
              Next automatic SaRu AI -10% deduction in {secondsToNextStrike}s{applyingPenalty ? ' (applying...)' : ''}
            </span>
          ) : (
            <span>Enter full-screen within {graceSecondsLeft}s to avoid -10% coin deduction</span>
          )}
        </div>

        <button
          type="button"
          onClick={requestFullScreenNow}
          className="w-full py-3.5 px-5 rounded-2xl bg-gradient-to-r from-indigo-600 to-emerald-600 hover:from-indigo-500 hover:to-emerald-500 text-white font-black text-sm shadow-xl flex items-center justify-center gap-2 cursor-pointer transition-all"
        >
          <Maximize2 size={16} />
          {violationActive ? 'Re-Enter Focus Full-Screen Now' : 'Enter Focus Full-Screen'}
        </button>
      </div>
    </div>
  );
};

export default FocusModeGuard;
