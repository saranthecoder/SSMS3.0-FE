import { useState, useEffect, useCallback, useRef } from 'react';
import axios from 'axios';
import { Star, ShieldCheck, Send, X, CheckCircle2, Loader2, MessageSquareText, Clock } from 'lucide-react';

const formatCountdown = (ms) => {
  const totalSec = Math.max(0, Math.floor(Number(ms || 0) / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
};

const getRemainingMs = (session, nowMs) => {
  if (!session) return 0;
  if (typeof session._localDeadlineMs === 'number') {
    return Math.max(0, session._localDeadlineMs - nowMs);
  }
  if (session.expiresAt) {
    return Math.max(0, new Date(session.expiresAt).getTime() - nowMs);
  }
  return 0;
};

const withLocalDeadline = (session, serverOffsetMs = 0) => {
  const now = Date.now();
  const expiresAtMs = session.expiresAt ? new Date(session.expiresAt).getTime() : 0;
  let localDeadlineMs;
  if (expiresAtMs > 0) {
    localDeadlineMs = expiresAtMs - serverOffsetMs;
  } else if (typeof session.remainingMs === 'number') {
    localDeadlineMs = now + Math.max(0, session.remainingMs);
  } else {
    localDeadlineMs = now + 10 * 60 * 1000;
  }
  return { ...session, _localDeadlineMs: localDeadlineMs };
};

const RATING_LABELS = {
  1: 'Needs Work',
  2: 'Fair',
  3: 'Good',
  4: 'Great',
  5: 'Excellent'
};

const StarRatingInput = ({ label, sublabel, value, onChange }) => {
  const [hover, setHover] = useState(0);
  const display = hover || value;
  return (
    <div className="rounded-2xl bg-slate-950/65 border border-slate-800 px-3.5 py-2.5 flex items-center justify-between gap-2">
      <div className="min-w-0">
        <p className="text-xs font-extrabold text-white">{label}</p>
        <p className="text-[10px] text-amber-300/90 min-h-[14px] font-semibold">
          {display > 0 ? `${display}/5 • ${RATING_LABELS[display]}` : sublabel}
        </p>
      </div>
      <div className="flex items-center gap-0.5 shrink-0">
        {[1, 2, 3, 4, 5].map((star) => (
          <button
            key={star}
            type="button"
            onMouseEnter={() => setHover(star)}
            onMouseLeave={() => setHover(0)}
            onClick={() => onChange(star)}
            className="p-0.5 transition-transform hover:scale-120 active:scale-95 cursor-pointer"
            aria-label={`${label}: ${star} out of 5`}
          >
            <Star
              size={24}
              className={
                star <= display
                  ? 'fill-amber-400 text-amber-400 drop-shadow-[0_0_8px_rgba(251,191,36,0.55)]'
                  : 'text-slate-600'
              }
            />
          </button>
        ))}
      </div>
    </div>
  );
};

/**
 * Global Student Classroom Popup for Anonymous Demo Peer Reviews.
 * Captures Communication (/5), Understanding (/5), Overall Rating (/5), and Suggestions.
 * Reviewer identity is NEVER stored or sent in the review record.
 */
const DemoReviewPopupModal = ({ user, socket }) => {
  const [sessions, setSessions] = useState([]);
  const [dismissedIds, setDismissedIds] = useState(() => new Set());
  const [activeId, setActiveId] = useState('');
  const [communication, setCommunication] = useState(0);
  const [understanding, setUnderstanding] = useState(0);
  const [rating, setRating] = useState(0);
  const [suggestion, setSuggestion] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [doneMsg, setDoneMsg] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const serverOffsetRef = useRef(0);
  const bestRttRef = useRef(Infinity);

  const isStudent = user?.role === 'student';

  const loadActive = useCallback(async () => {
    if (!isStudent) return;
    try {
      const tStart = Date.now();
      const { data } = await axios.get('/demo-reviews/active', {
        _skipOutagePopup: true,
        _forceRefresh: true,
        params: { _ts: tStart }
      });
      const tEnd = Date.now();
      if (typeof data?.serverNow === 'number') {
        const rtt = Math.max(0, tEnd - tStart);
        const sampleOffset = data.serverNow - Math.round((tStart + tEnd) / 2);
        if (
          bestRttRef.current === Infinity ||
          rtt <= bestRttRef.current * 1.35 ||
          Math.abs(sampleOffset - serverOffsetRef.current) > 2500
        ) {
          serverOffsetRef.current = sampleOffset;
          bestRttRef.current = Math.min(bestRttRef.current, rtt);
        }
      }
      const list = Array.isArray(data?.sessions) ? data.sessions : [];
      const now = Date.now();
      const nextList = list
        .filter((s) => !s.alreadySubmitted)
        .map((s) => withLocalDeadline(s, serverOffsetRef.current))
        .filter((s) => getRemainingMs(s, now) > 0);
      setSessions(nextList);
    } catch {}
  }, [isStudent]);

  useEffect(() => {
    if (!isStudent) return undefined;
    loadActive();
    // Resilient fallback poll so popups appear automatically without reloading even if a socket event drops
    const poll = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      loadActive();
    }, 6000);
    const onVisible = () => {
      if (typeof document !== 'undefined' && !document.hidden) {
        setNowMs(Date.now());
        loadActive();
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(poll);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [isStudent, loadActive]);

  // 1-second countdown tick while any session is in queue; auto-drop expired ones
  useEffect(() => {
    if (!isStudent || sessions.length === 0) return undefined;
    const timer = setInterval(() => {
      const now = Date.now();
      setNowMs(now);
      setSessions((prev) => prev.filter((s) => getRemainingMs(s, now) > 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [isStudent, sessions.length]);

  useEffect(() => {
    if (!isStudent) return undefined;
    const onSubmittedElsewhere = (e) => {
      const sid = e?.detail?.sessionId;
      if (!sid) return;
      setSessions((prev) => prev.filter((s) => s._id !== sid));
    };
    window.addEventListener('ssms-demo-review-submitted', onSubmittedElsewhere);

    if (!socket) {
      return () => {
        window.removeEventListener('ssms-demo-review-submitted', onSubmittedElsewhere);
      };
    }
    const onOpened = (payload) => {
      if (!payload?._id) return;
      if (String(payload.presenterId) === String(user?._id)) return;
      const item = withLocalDeadline(payload, serverOffsetRef.current);
      setDismissedIds((prev) => {
        const next = new Set(prev);
        next.delete(item._id);
        return next;
      });
      setSessions((prev) => (prev.some((s) => s._id === item._id) ? prev : [item, ...prev]));
      setDoneMsg('');
      setErrorMsg('');
    };
    const onClosed = (payload) => {
      if (!payload?._id) return;
      setSessions((prev) => prev.filter((s) => s._id !== payload._id));
    };
    const onReconnect = () => {
      loadActive();
    };
    socket.on('connect', onReconnect);
    socket.on('demo-review:opened', onOpened);
    socket.on('demo-review:closed', onClosed);
    return () => {
      window.removeEventListener('ssms-demo-review-submitted', onSubmittedElsewhere);
      socket.off('connect', onReconnect);
      socket.off('demo-review:opened', onOpened);
      socket.off('demo-review:closed', onClosed);
    };
  }, [isStudent, socket, user?._id, loadActive]);

  const visibleSessions = sessions.filter((s) => !dismissedIds.has(s._id));
  const current = visibleSessions.find((s) => s._id === activeId) || visibleSessions[0] || null;

  useEffect(() => {
    if (current && current._id !== activeId) {
      setActiveId(current._id);
      setCommunication(0);
      setUnderstanding(0);
      setRating(0);
      setSuggestion('');
      setErrorMsg('');
      setDoneMsg('');
    }
  }, [current, activeId]);

  if (!isStudent || !current) return null;

  const canSubmit = communication >= 1 && understanding >= 1 && rating >= 1;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (communication < 1 || understanding < 1 || rating < 1) {
      setErrorMsg('Please rate Communication, Understanding, and Overall Rating (1–5 stars each).');
      return;
    }
    setSubmitting(true);
    setErrorMsg('');
    try {
      await axios.post(`/demo-reviews/${current._id}/submit`, {
        communication,
        understanding,
        rating,
        suggestion: suggestion.trim()
      });
      window.dispatchEvent(
        new CustomEvent('ssms-demo-review-submitted', { detail: { sessionId: current._id } })
      );
      setDoneMsg('Thank you! Your anonymous review was sent directly to the presenter.');
      setTimeout(() => {
        setSessions((prev) => prev.filter((s) => s._id !== current._id));
        setDoneMsg('');
        setCommunication(0);
        setUnderstanding(0);
        setRating(0);
        setSuggestion('');
      }, 1400);
    } catch (err) {
      setErrorMsg(err?.response?.data?.message || 'Unable to submit review. Please try again.');
      if (err?.response?.status === 410) {
        setTimeout(() => {
          setSessions((prev) => prev.filter((s) => s._id !== current._id));
        }, 1200);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleDismiss = () => {
    setDismissedIds((prev) => new Set(prev).add(current._id));
  };

  const remainingMs = getRemainingMs(current, nowMs);
  const isUrgent = remainingMs > 0 && remainingMs <= 2 * 60 * 1000;

  return (
    <div
      data-focus-safe="true"
      data-focus-safe-modal="true"
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[10010] bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto"
    >
      <div className="w-full max-w-md my-auto rounded-3xl bg-gradient-to-br from-slate-900 via-indigo-950/90 to-slate-950 border border-amber-400/45 shadow-[0_25px_70px_rgba(0,0,0,0.85)] overflow-hidden text-white">
        {/* Top bar */}
        <div className="px-5 py-3.5 bg-amber-500/12 border-b border-amber-400/25 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center text-amber-300 shrink-0">
              <MessageSquareText size={18} />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-black tracking-tight truncate">Rate This Demo</h3>
              <p className="text-[11px] text-amber-200/80 truncate">{current.topic}</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <span
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-mono font-black ${
                isUrgent
                  ? 'bg-rose-500/20 border-rose-400/55 text-rose-300 animate-pulse'
                  : 'bg-amber-500/15 border-amber-400/40 text-amber-300'
              }`}
              title="10-minute review window remaining"
            >
              <Clock size={11} />
              {formatCountdown(remainingMs)}
            </span>
            <button
              type="button"
              onClick={handleDismiss}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
              title="Review later from your dashboard (within 10 min)"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="p-5 space-y-3.5">
          {/* Presenter info */}
          <div className="rounded-2xl bg-slate-950/70 border border-slate-800 px-4 py-2.5 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Presenter</p>
              <p className="text-sm font-extrabold text-white truncate">{current.presenterName}</p>
              {current.presenterRollNumber && (
                <p className="text-[11px] font-mono text-amber-300/90">{current.presenterRollNumber}</p>
              )}
            </div>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 text-[10px] font-black uppercase shrink-0">
              <ShieldCheck size={12} /> Anonymous
            </span>
          </div>

          <p className="text-[11px] text-emerald-200/85 bg-emerald-500/10 border border-emerald-500/25 rounded-xl px-3 py-1.5 flex items-center gap-2">
            <ShieldCheck size={13} className="text-emerald-400 shrink-0" />
            100% Anonymous — Your identity is never stored or revealed.
          </p>

          {doneMsg ? (
            <div className="py-6 text-center space-y-2">
              <CheckCircle2 size={42} className="text-emerald-400 mx-auto" />
              <p className="text-sm font-bold text-emerald-200">{doneMsg}</p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-2.5">
              <StarRatingInput
                label="Communication"
                sublabel="Clarity, voice & confidence (out of 5)"
                value={communication}
                onChange={setCommunication}
              />
              <StarRatingInput
                label="Understanding"
                sublabel="Topic knowledge & explanation (out of 5)"
                value={understanding}
                onChange={setUnderstanding}
              />
              <StarRatingInput
                label="Overall Rating"
                sublabel="Complete demo experience (out of 5)"
                value={rating}
                onChange={setRating}
              />

              <div>
                <label className="block text-[11px] font-bold text-slate-300 mb-1">
                  Suggestions / Feedback
                </label>
                <textarea
                  value={suggestion}
                  onChange={(e) => setSuggestion(e.target.value)}
                  rows={3}
                  maxLength={600}
                  placeholder="Write honest, helpful suggestions for the presenter…"
                  className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-700 focus:border-amber-400 focus:outline-none text-xs text-white placeholder-slate-500 resize-none"
                />
                <p className="text-[10px] text-slate-500 text-right mt-0.5">{suggestion.length}/600</p>
              </div>

              {errorMsg && (
                <p className="text-xs font-semibold text-rose-300 bg-rose-500/15 border border-rose-500/35 rounded-xl px-3 py-2">
                  {errorMsg}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleDismiss}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold cursor-pointer"
                >
                  Later
                </button>
                <button
                  type="submit"
                  disabled={submitting || !canSubmit}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:brightness-110 disabled:opacity-45 text-slate-950 text-xs font-black shadow-lg cursor-pointer"
                >
                  {submitting ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                  Submit Anonymously
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

export default DemoReviewPopupModal;
