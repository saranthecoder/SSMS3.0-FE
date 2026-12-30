import { useState, useEffect, useCallback, useRef } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import {
  Star,
  ShieldCheck,
  Send,
  Clock,
  CheckCircle2,
  Loader2,
  Radio,
  MessageSquareText,
  ChevronDown,
  ChevronUp,
  ArrowRight,
  Users
} from 'lucide-react';

const RATING_LABELS = {
  1: 'Needs Work',
  2: 'Fair',
  3: 'Good',
  4: 'Great',
  5: 'Excellent'
};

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

const withLocalDeadline = (session) => {
  const now = Date.now();
  const baseRemaining =
    typeof session.remainingMs === 'number'
      ? Math.max(0, session.remainingMs)
      : session.expiresAt
        ? Math.max(0, new Date(session.expiresAt).getTime() - now)
        : 10 * 60 * 1000;
  return { ...session, _localDeadlineMs: now + baseRemaining };
};

const StarInputRow = ({ label, sublabel, value, onChange }) => {
  const [hover, setHover] = useState(0);
  const display = hover || value;
  return (
    <div className="rounded-xl bg-slate-950/75 border border-slate-800 px-3 py-2 flex items-center justify-between gap-2">
      <div className="min-w-0">
        <p className="text-xs font-extrabold text-white">{label}</p>
        <p className="text-[10px] text-amber-300/90 min-h-[13px] font-semibold">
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
            className="p-0.5 transition-transform hover:scale-115 active:scale-95 cursor-pointer"
            aria-label={`${label}: ${star} out of 5`}
          >
            <Star
              size={20}
              className={
                star <= display
                  ? 'fill-amber-400 text-amber-400 drop-shadow-[0_0_6px_rgba(251,191,36,0.5)]'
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
 * Student Panel component for checking & rating live 10-minute demo reviews.
 * Stays visible for the full 10-minute window even if the popup was dismissed,
 * showing live MM:SS countdown, inline anonymous rating form, and submitted status.
 */
const LiveDemoReviewWidget = ({ user, socket, showHistoryLink = false }) => {
  const [sessions, setSessions] = useState([]);
  const [expandedId, setExpandedId] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());

  const [communication, setCommunication] = useState(0);
  const [understanding, setUnderstanding] = useState(0);
  const [rating, setRating] = useState(0);
  const [suggestion, setSuggestion] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [flashId, setFlashId] = useState('');
  const refreshTimerRef = useRef(null);

  const isStudent = user?.role === 'student';

  const loadActive = useCallback(async () => {
    if (!isStudent) return;
    try {
      const { data } = await axios.get('/demo-reviews/active', { _skipOutagePopup: true });
      const raw = Array.isArray(data?.sessions) ? data.sessions : [];
      const mapped = raw.map(withLocalDeadline).filter((s) => getRemainingMs(s, Date.now()) > 0);
      setSessions(mapped);
    } catch {}
  }, [isStudent]);

  useEffect(() => {
    if (!isStudent) return undefined;
    loadActive();
    const interval = setInterval(loadActive, 30000);
    return () => clearInterval(interval);
  }, [isStudent, loadActive]);

  // 1-second smooth countdown tick (only while active sessions exist)
  useEffect(() => {
    if (sessions.length === 0) return undefined;
    const timer = setInterval(() => {
      const now = Date.now();
      setNowMs(now);
      setSessions((prev) => {
        const alive = prev.filter((s) => getRemainingMs(s, now) > 0);
        if (alive.length !== prev.length) {
          clearTimeout(refreshTimerRef.current);
          refreshTimerRef.current = setTimeout(loadActive, 400);
        }
        return alive;
      });
    }, 1000);
    return () => {
      clearInterval(timer);
      clearTimeout(refreshTimerRef.current);
    };
  }, [sessions.length, loadActive]);

  // Socket.IO live sync + cross-component sync with DemoReviewPopupModal
  useEffect(() => {
    if (!isStudent) return undefined;

    const onSubmittedElsewhere = (e) => {
      const sid = e?.detail?.sessionId;
      if (!sid) return;
      setSessions((prev) =>
        prev.map((s) => (s._id === sid ? { ...s, alreadySubmitted: true } : s))
      );
      if (expandedId === sid) setExpandedId('');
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
      const item = withLocalDeadline(payload);
      setSessions((prev) => (prev.some((s) => s._id === item._id) ? prev : [item, ...prev]));
    };
    const onUpdated = (payload) => {
      if (!payload?._id) return;
      setSessions((prev) =>
        prev.map((s) =>
          s._id === payload._id
            ? {
                ...s,
                totalReviews: payload.totalReviews ?? s.totalReviews,
                avgRating: payload.avgRating ?? s.avgRating,
                avgCommunication: payload.avgCommunication ?? s.avgCommunication,
                avgUnderstanding: payload.avgUnderstanding ?? s.avgUnderstanding
              }
            : s
        )
      );
    };
    const onClosed = (payload) => {
      if (!payload?._id) return;
      setSessions((prev) => prev.filter((s) => s._id !== payload._id));
      if (expandedId === payload._id) setExpandedId('');
    };

    socket.on('demo-review:opened', onOpened);
    socket.on('demo-review:updated', onUpdated);
    socket.on('demo-review:closed', onClosed);

    return () => {
      window.removeEventListener('ssms-demo-review-submitted', onSubmittedElsewhere);
      socket.off('demo-review:opened', onOpened);
      socket.off('demo-review:updated', onUpdated);
      socket.off('demo-review:closed', onClosed);
    };
  }, [isStudent, socket, user?._id, expandedId]);

  const resetForm = () => {
    setCommunication(0);
    setUnderstanding(0);
    setRating(0);
    setSuggestion('');
    setErrorMsg('');
  };

  const toggleExpand = (id) => {
    if (expandedId === id) {
      setExpandedId('');
      resetForm();
    } else {
      setExpandedId(id);
      resetForm();
    }
  };

  const handleSubmit = async (e, session) => {
    e.preventDefault();
    if (getRemainingMs(session, Date.now()) <= 0) {
      setErrorMsg('This 10-minute demo review window has expired.');
      loadActive();
      return;
    }
    if (communication < 1 || understanding < 1 || rating < 1) {
      setErrorMsg('Please rate Communication, Understanding, and Overall Rating (1–5 stars each).');
      return;
    }
    setSubmitting(true);
    setErrorMsg('');
    try {
      await axios.post(`/demo-reviews/${session._id}/submit`, {
        communication,
        understanding,
        rating,
        suggestion: suggestion.trim()
      });
      setSessions((prev) =>
        prev.map((s) =>
          s._id === session._id
            ? { ...s, alreadySubmitted: true, totalReviews: (s.totalReviews || 0) + 1 }
            : s
        )
      );
      setFlashId(session._id);
      setExpandedId('');
      resetForm();
      window.dispatchEvent(
        new CustomEvent('ssms-demo-review-submitted', { detail: { sessionId: session._id } })
      );
      setTimeout(() => setFlashId(''), 3000);
    } catch (err) {
      const msg = err?.response?.data?.message || 'Unable to submit review. Please try again.';
      setErrorMsg(msg);
      if (err?.response?.status === 410) {
        loadActive();
      } else if (err?.response?.status === 409) {
        setSessions((prev) =>
          prev.map((s) => (s._id === session._id ? { ...s, alreadySubmitted: true } : s))
        );
        setExpandedId('');
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (!isStudent || sessions.length === 0) return null;

  return (
    <div
      data-focus-safe="true"
      className="rounded-3xl bg-gradient-to-br from-slate-900 via-indigo-950/90 to-slate-950 border border-amber-400/45 shadow-[0_12px_40px_rgba(245,158,11,0.18)] overflow-hidden text-white"
    >
      {/* Header */}
      <div className="px-5 py-3 bg-amber-500/12 border-b border-amber-400/25 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-500/20 border border-rose-400/45 text-rose-300 text-[10px] font-black uppercase animate-pulse shrink-0">
            <Radio size={10} /> Live
          </span>
          <div className="min-w-0">
            <h3 className="text-sm font-black tracking-tight flex items-center gap-1.5 truncate">
              <MessageSquareText size={15} className="text-amber-300 shrink-0" />
              Live Demo Review ({sessions.length})
            </h3>
            <p className="text-[11px] text-amber-200/80 flex items-center gap-1">
              <ShieldCheck size={11} className="text-emerald-400 shrink-0" />
              Open for 10 minutes only • 100% Anonymous rating &amp; suggestions
            </p>
          </div>
        </div>

        {showHistoryLink && (
          <Link
            to="/student/demo-reviews"
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-[11px] font-bold text-amber-200 transition-colors shrink-0"
          >
            My Feedback <ArrowRight size={12} />
          </Link>
        )}
      </div>

      {/* Active Sessions List */}
      <div className="p-4 space-y-3">
        {sessions.map((s) => {
          const remainingMs = getRemainingMs(s, nowMs);
          const isUrgent = remainingMs > 0 && remainingMs <= 2 * 60 * 1000;
          const isExpanded = expandedId === s._id && !s.alreadySubmitted;
          const canSubmit = communication >= 1 && understanding >= 1 && rating >= 1;

          return (
            <div
              key={s._id}
              className={`rounded-2xl border transition-all overflow-hidden ${
                s.alreadySubmitted
                  ? 'bg-emerald-950/25 border-emerald-500/35'
                  : 'bg-slate-950/60 border-amber-400/35'
              }`}
            >
              <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-black text-white truncate">{s.presenterName}</span>
                    {s.presenterRollNumber && (
                      <span className="text-[11px] font-mono text-amber-300/90">{s.presenterRollNumber}</span>
                    )}
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-800/90 border border-slate-700 text-[10px] font-bold text-slate-300">
                      <Users size={10} className="text-sky-400" />
                      {s.totalReviews || 0} rated
                    </span>
                  </div>
                  <p className="text-xs text-slate-300 mt-0.5 truncate">
                    Topic: <span className="font-semibold text-white">{s.topic}</span>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {/* Live 10-minute countdown pill */}
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl border text-xs font-mono font-black ${
                      isUrgent
                        ? 'bg-rose-500/20 border-rose-400/55 text-rose-300 animate-pulse'
                        : 'bg-amber-500/15 border-amber-400/40 text-amber-300'
                    }`}
                    title="Time remaining to submit anonymous review"
                  >
                    <Clock size={12} />
                    {formatCountdown(remainingMs)} left
                  </span>

                  {s.alreadySubmitted ? (
                    <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-xs font-black">
                      <CheckCircle2 size={13} />
                      {flashId === s._id ? 'Submitted!' : 'Rated Anonymously'}
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => toggleExpand(s._id)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:brightness-110 text-slate-950 text-xs font-black shadow cursor-pointer"
                    >
                      <Star size={13} className="fill-slate-950" />
                      {isExpanded ? 'Hide Form' : 'Rate Demo'}
                      {isExpanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                    </button>
                  )}
                </div>
              </div>

              {isExpanded && (
                <form
                  onSubmit={(e) => handleSubmit(e, s)}
                  className="px-4 pb-4 pt-3 border-t border-slate-800/90 bg-slate-900/60 space-y-2.5"
                >
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                    <StarInputRow
                      label="Communication"
                      sublabel="Clarity & confidence"
                      value={communication}
                      onChange={setCommunication}
                    />
                    <StarInputRow
                      label="Understanding"
                      sublabel="Topic knowledge"
                      value={understanding}
                      onChange={setUnderstanding}
                    />
                    <StarInputRow
                      label="Overall Rating"
                      sublabel="Complete demo"
                      value={rating}
                      onChange={setRating}
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-300 mb-1">
                      Suggestions / Feedback <span className="text-slate-500 font-normal">(optional • strictly anonymous)</span>
                    </label>
                    <textarea
                      value={suggestion}
                      onChange={(e) => setSuggestion(e.target.value)}
                      rows={2}
                      maxLength={600}
                      placeholder="Write honest, helpful suggestions for the presenter…"
                      className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-700 focus:border-amber-400 focus:outline-none text-xs text-white placeholder-slate-500 resize-none"
                    />
                    <p className="text-[10px] text-slate-500 text-right mt-0.5">{suggestion.length}/600</p>
                  </div>

                  {errorMsg && (
                    <p className="text-xs font-semibold text-rose-300 bg-rose-500/15 border border-rose-500/35 rounded-xl px-3 py-1.5">
                      {errorMsg}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <span className="text-[10px] text-emerald-300/90 flex items-center gap-1 font-semibold">
                      <ShieldCheck size={12} className="text-emerald-400" />
                      Your identity is never stored or shown to anyone.
                    </span>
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
          );
        })}
      </div>
    </div>
  );
};

export default LiveDemoReviewWidget;
