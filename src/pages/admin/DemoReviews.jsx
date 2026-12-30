import { useState, useEffect, useCallback, useMemo } from 'react';
import axios from 'axios';
import {
  Star,
  Send,
  ShieldCheck,
  Radio,
  Lock,
  Trash2,
  Search,
  RefreshCw,
  MessageSquareText,
  ChevronDown,
  ChevronUp,
  Loader2,
  Users,
  Clock,
  Download,
  Calendar,
  Heart,
  Flag,
  AlertTriangle
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { exportDailyDemoReviewsPdf } from '../../utils/demoReviewPdfExporter';

const getIstDateStr = (value = Date.now()) => {
  try {
    return new Date(value).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
};

const formatCountdown = (ms) => {
  const totalSec = Math.max(0, Math.floor(Number(ms || 0) / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
};

const withLocalDeadline = (s) => {
  if (s.status !== 'open') return s;
  const now = Date.now();
  const baseRemaining =
    typeof s.remainingMs === 'number'
      ? Math.max(0, s.remainingMs)
      : s.expiresAt
        ? Math.max(0, new Date(s.expiresAt).getTime() - now)
        : Math.max(0, new Date(s.createdAt).getTime() + 10 * 60 * 1000 - now);
  return { ...s, _localDeadlineMs: now + baseRemaining };
};

const buildDistribution = (reviews = [], field = 'rating') => {
  const dist = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  let count = 0;
  for (const r of reviews) {
    const val = Math.round(Number(r?.[field]) || 0);
    if (val >= 1 && val <= 5) {
      dist[val] += 1;
      count += 1;
    }
  }
  return { dist, count };
};

const DistributionCard = ({ title, avg, dist, count, barClass, textClass, borderClass }) => (
  <div className={`rounded-xl bg-slate-900/90 border ${borderClass} p-3 space-y-1.5`}>
    <div className="flex items-center justify-between gap-2">
      <p className="text-[10px] font-black uppercase tracking-wider text-slate-300">{title}</p>
      <span className={`text-xs font-black ${textClass}`}>
        {count > 0 && avg > 0 ? `${avg.toFixed(1)}/5` : '—'}
      </span>
    </div>
    {[5, 4, 3, 2, 1].map((star) => {
      const c = dist?.[star] || 0;
      const pct = count > 0 ? Math.round((c / count) * 100) : 0;
      return (
        <div key={star} className="flex items-center gap-2 text-[11px]">
          <span className={`w-6 font-bold ${textClass}`}>{star}★</span>
          <div className="flex-1 h-1.5 rounded-full bg-slate-800 overflow-hidden">
            <div className={`h-full rounded-full transition-all ${barClass}`} style={{ width: `${pct}%` }} />
          </div>
          <span className="w-6 text-right font-mono text-[10px] text-slate-400">{c}</span>
        </div>
      );
    })}
  </div>
);

const StarRow = ({ rating = 0, size = 14 }) => (
  <span className="inline-flex items-center gap-0.5">
    {[1, 2, 3, 4, 5].map((n) => (
      <Star
        key={n}
        size={size}
        className={n <= Math.round(rating) ? 'fill-amber-400 text-amber-400' : 'text-slate-600'}
      />
    ))}
  </span>
);

const DemoReviews = () => {
  const { selectedBatchId, batchesList, socket } = useAuth();
  const [batchId, setBatchId] = useState(
    selectedBatchId && selectedBatchId !== 'all' ? selectedBatchId : (batchesList?.[0]?._id || '')
  );
  const [students, setStudents] = useState([]);
  const [studentQuery, setStudentQuery] = useState('');
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [topic, setTopic] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [closingId, setClosingId] = useState('');
  const [deletingId, setDeletingId] = useState('');
  const [expandedId, setExpandedId] = useState('');
  const [toast, setToast] = useState(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [reportDate, setReportDate] = useState(() => getIstDateStr());
  const [exportingPdf, setExportingPdf] = useState(false);

  const notify = (text, ok = true) => {
    setToast({ text, ok, id: Date.now() });
    setTimeout(() => setToast(null), 3200);
  };

  useEffect(() => {
    if (!batchId && batchesList?.length > 0) {
      setBatchId(selectedBatchId && selectedBatchId !== 'all' ? selectedBatchId : batchesList[0]._id);
    }
  }, [batchId, batchesList, selectedBatchId]);

  const loadStudents = useCallback(async () => {
    if (!batchId || batchId === 'all') {
      setStudents([]);
      return;
    }
    try {
      const { data } = await axios.get('/mobile-deposit/barcode-students', { params: { batchId } });
      setStudents(Array.isArray(data?.students) ? data.students : []);
    } catch {
      setStudents([]);
    }
  }, [batchId]);

  const loadSessions = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const params = batchId && batchId !== 'all' ? { batchId } : {};
      const { data } = await axios.get('/demo-reviews/mentor', { params });
      const list = Array.isArray(data?.sessions) ? data.sessions : [];
      setSessions(list.map(withLocalDeadline));
    } catch {
      if (!silent) setSessions([]);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [batchId]);

  useEffect(() => {
    loadStudents();
    loadSessions(false);
  }, [loadStudents, loadSessions]);

  // Real-time live updates as classmates submit anonymous ratings
  useEffect(() => {
    if (!socket) return undefined;
    const onRefresh = () => loadSessions(true);
    socket.on('demo-review:updated', onRefresh);
    socket.on('demo-review:opened', onRefresh);
    socket.on('demo-review:closed', onRefresh);
    return () => {
      socket.off('demo-review:updated', onRefresh);
      socket.off('demo-review:opened', onRefresh);
      socket.off('demo-review:closed', onRefresh);
    };
  }, [socket, loadSessions]);

  const filteredStudents = useMemo(() => {
    const q = studentQuery.trim().toLowerCase();
    if (!q) return students;
    return students.filter(
      (s) =>
        String(s.name || '').toLowerCase().includes(q) ||
        String(s.rollNumber || '').toLowerCase().includes(q) ||
        String(s.email || '').toLowerCase().includes(q)
    );
  }, [students, studentQuery]);

  const selectedStudent = useMemo(
    () => students.find((s) => String(s._id) === String(selectedStudentId)) || null,
    [students, selectedStudentId]
  );

  const openSessions = useMemo(() => sessions.filter((s) => s.status === 'open'), [sessions]);
  const closedSessions = useMemo(() => sessions.filter((s) => s.status !== 'open'), [sessions]);

  const sessionsForReportDate = useMemo(
    () => sessions.filter((s) => s.createdAt && getIstDateStr(s.createdAt) === reportDate),
    [sessions, reportDate]
  );

  const selectedBatchLabel = useMemo(() => {
    if (!batchId || batchId === 'all') return 'All Batches';
    const found = (batchesList || []).find((b) => String(b._id) === String(batchId));
    return found?.batchName || 'Batch';
  }, [batchId, batchesList]);

  const handleDownloadDailyPdf = async () => {
    if (sessionsForReportDate.length === 0) {
      notify(`No demo reviews found for ${reportDate}.`, false);
      return;
    }
    setExportingPdf(true);
    try {
      const res = await exportDailyDemoReviewsPdf({
        sessions: sessionsForReportDate,
        dateStr: reportDate,
        batchLabel: selectedBatchLabel
      });
      notify(`Downloaded PDF: ${res.demoCount} demo(s), ${res.reviewCount} anonymous review(s).`, true);
    } catch (err) {
      notify(err?.message || 'Failed to generate PDF report.', false);
    } finally {
      setExportingPdf(false);
    }
  };

  // 1-second tick for live 10-min countdown; auto-refreshes when an open session expires
  useEffect(() => {
    if (openSessions.length === 0) return undefined;
    let triggered = false;
    const timer = setInterval(() => {
      const now = Date.now();
      setNowMs(now);
      const anyExpired = openSessions.some((s) => {
        const deadline =
          typeof s._localDeadlineMs === 'number'
            ? s._localDeadlineMs
            : s.expiresAt
              ? new Date(s.expiresAt).getTime()
              : new Date(s.createdAt).getTime() + 10 * 60 * 1000;
        return deadline <= now;
      });
      if (anyExpired && !triggered) {
        triggered = true;
        loadSessions(true);
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [openSessions, loadSessions]);

  const handleLaunchReview = async (e) => {
    e.preventDefault();
    if (!batchId || !selectedStudentId) {
      notify('Select a batch and a presenter student first.', false);
      return;
    }
    setSubmitting(true);
    try {
      const { data } = await axios.post('/demo-reviews', {
        batchId,
        presenterId: selectedStudentId,
        topic: topic.trim() || 'Student Demo Presentation'
      });
      notify(data?.message || 'Anonymous demo review sent live to class!', true);
      setTopic('');
      setSelectedStudentId('');
      setStudentQuery('');
      if (data?.session?._id) {
        setExpandedId(data.session._id);
      }
      loadSessions(true);
    } catch (err) {
      notify(err?.response?.data?.message || 'Could not launch demo review.', false);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCloseSession = async (id) => {
    setClosingId(id);
    try {
      await axios.put(`/demo-reviews/${id}/close`);
      notify('Demo review closed — all anonymous feedback saved in student panel.', true);
      loadSessions(true);
    } catch (err) {
      notify(err?.response?.data?.message || 'Failed to close review.', false);
    } finally {
      setClosingId('');
    }
  };

  const handleDeleteSession = async (id) => {
    if (!window.confirm('Delete this demo review session and its anonymous feedback?')) return;
    setDeletingId(id);
    try {
      await axios.delete(`/demo-reviews/${id}`);
      notify('Demo review session deleted.', true);
      setSessions((prev) => prev.filter((s) => s._id !== id));
    } catch (err) {
      notify(err?.response?.data?.message || 'Failed to delete session.', false);
    } finally {
      setDeletingId('');
    }
  };

  const renderSessionCard = (s) => {
    const isOpen = s.status === 'open';
    const isExpanded = expandedId === s._id || isOpen;
    const dist = s.distribution || { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    const deadlineMs =
      typeof s._localDeadlineMs === 'number'
        ? s._localDeadlineMs
        : s.expiresAt
          ? new Date(s.expiresAt).getTime()
          : new Date(s.createdAt).getTime() + 10 * 60 * 1000;
    const remainingMs = isOpen ? Math.max(0, deadlineMs - nowMs) : 0;
    const isUrgent = isOpen && remainingMs > 0 && remainingMs <= 2 * 60 * 1000;
    return (
      <div
        key={s._id}
        className={`rounded-2xl border overflow-hidden transition-all ${
          isOpen
            ? 'bg-slate-900/90 border-amber-400/45 shadow-lg shadow-amber-500/10'
            : 'bg-slate-900/70 border-slate-800'
        }`}
      >
        <div className="px-5 py-4 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              {isOpen ? (
                <>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-500/20 border border-rose-400/40 text-rose-300 text-[10px] font-black uppercase animate-pulse">
                    <Radio size={10} /> Live
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-mono font-black ${
                      isUrgent
                        ? 'bg-rose-500/20 border-rose-400/55 text-rose-300 animate-pulse'
                        : 'bg-amber-500/15 border-amber-400/40 text-amber-300'
                    }`}
                  >
                    <Clock size={10} /> {formatCountdown(remainingMs)} left
                  </span>
                </>
              ) : (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-slate-300 text-[10px] font-bold uppercase">
                  <Lock size={10} /> Closed
                </span>
              )}
              <span className="text-base font-extrabold text-white truncate">{s.presenterName}</span>
              {s.presenterRollNumber && (
                <span className="text-xs font-mono text-amber-300/90">{s.presenterRollNumber}</span>
              )}
            </div>
            <p className="text-xs text-slate-300 mt-1 truncate">
              Topic: <span className="font-semibold text-white">{s.topic}</span>
              {s.batchName ? <span className="text-slate-400"> • {s.batchName}</span> : null}
              <span className="text-slate-500"> • {new Date(s.createdAt).toLocaleString()}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <div className="px-3 py-1.5 rounded-xl bg-amber-500/12 border border-amber-400/30 flex items-center gap-1.5">
              <Star size={14} className="fill-amber-400 text-amber-400" />
              <span className="text-sm font-black text-amber-300">{s.totalReviews > 0 ? s.avgRating.toFixed(1) : '—'}</span>
            </div>
            <div className="px-3 py-1.5 rounded-xl bg-slate-800/80 border border-slate-700 text-xs font-bold text-slate-200 inline-flex items-center gap-1.5">
              <Users size={13} className="text-sky-400" />
              {s.totalReviews} review{s.totalReviews === 1 ? '' : 's'}
            </div>
            {(() => {
              const likedCount = (Array.isArray(s.reviews) ? s.reviews : []).filter((r) => r.likedByPresenter).length;
              const reportedCount = (Array.isArray(s.reviews) ? s.reviews : []).filter((r) => r.reportedByPresenter).length;
              return (
                <>
                  {likedCount > 0 && (
                    <div className="px-3 py-1.5 rounded-xl bg-rose-500/15 border border-rose-400/35 text-xs font-black text-rose-300 inline-flex items-center gap-1.5">
                      <Heart size={13} className="fill-rose-400 text-rose-400" />
                      {likedCount} liked
                    </div>
                  )}
                  {reportedCount > 0 && (
                    <div className="px-3 py-1.5 rounded-xl bg-amber-500/20 border border-amber-400/50 text-xs font-black text-amber-300 inline-flex items-center gap-1.5">
                      <Flag size={12} className="fill-amber-400 text-amber-400" />
                      {reportedCount} reported
                    </div>
                  )}
                </>
              );
            })()}
            {isOpen && (
              <button
                type="button"
                disabled={closingId === s._id}
                onClick={() => handleCloseSession(s._id)}
                className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white text-xs font-extrabold cursor-pointer"
              >
                {closingId === s._id ? 'Closing…' : 'Close Review'}
              </button>
            )}
            <button
              type="button"
              disabled={deletingId === s._id}
              onClick={() => handleDeleteSession(s._id)}
              title="Delete session"
              className="p-2 rounded-xl bg-slate-800 hover:bg-rose-500/20 border border-slate-700 hover:border-rose-500/40 text-slate-400 hover:text-rose-300 cursor-pointer"
            >
              <Trash2 size={14} />
            </button>
            {!isOpen && (
              <button
                type="button"
                onClick={() => setExpandedId(isExpanded ? '' : s._id)}
                className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 cursor-pointer"
              >
                {isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              </button>
            )}
          </div>
        </div>

        {isExpanded && (
          <div className="px-5 py-4 bg-slate-950/60 border-t border-slate-800/80 grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* Separate Distributions: Communication, Understanding, Overall */}
            {(() => {
              const reviews = Array.isArray(s.reviews) ? s.reviews : [];
              const commBuilt = buildDistribution(reviews, 'communication');
              const undBuilt = buildDistribution(reviews, 'understanding');
              const commDist = s.communicationDistribution || commBuilt.dist;
              const commCount = Object.values(commDist).reduce((a, b) => a + b, 0);
              const undDist = s.understandingDistribution || undBuilt.dist;
              const undCount = Object.values(undDist).reduce((a, b) => a + b, 0);
              const overallCount = Object.values(dist).reduce((a, b) => a + b, 0) || s.totalReviews || 0;
              return (
                <div className="lg:col-span-4 space-y-2.5">
                  <DistributionCard
                    title="Communication"
                    avg={Number(s.avgCommunication) || 0}
                    dist={commDist}
                    count={commCount}
                    barClass="bg-gradient-to-r from-sky-500 to-cyan-300"
                    textClass="text-sky-300"
                    borderClass="border-sky-500/25"
                  />
                  <DistributionCard
                    title="Understanding"
                    avg={Number(s.avgUnderstanding) || 0}
                    dist={undDist}
                    count={undCount}
                    barClass="bg-gradient-to-r from-violet-500 to-fuchsia-300"
                    textClass="text-violet-300"
                    borderClass="border-violet-500/25"
                  />
                  <DistributionCard
                    title="Overall Rating"
                    avg={Number(s.avgRating) || 0}
                    dist={dist}
                    count={overallCount}
                    barClass="bg-gradient-to-r from-amber-500 to-yellow-300"
                    textClass="text-amber-300"
                    borderClass="border-amber-500/35"
                  />
                </div>
              );
            })()}

            {/* Strictly Anonymous Suggestions with Internal Scroller */}
            <div className="lg:col-span-8">
              <div className="flex items-center justify-between gap-2 mb-2">
                <p className="text-[10px] font-black uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                  <ShieldCheck size={12} className="text-emerald-400" />
                  Anonymous Class Feedback ({s.reviews.length})
                </p>
                {s.reviews.length > 4 && (
                  <span className="text-[10px] font-semibold text-slate-500">Scroll to view all</span>
                )}
              </div>
              {s.reviews.length === 0 ? (
                <p className="text-xs text-slate-500 py-4">Waiting for classmates to submit anonymous ratings &amp; suggestions…</p>
              ) : (
                <div className="space-y-2 max-h-[395px] overflow-y-auto pr-1.5">
                  {s.reviews.map((r, idx) => (
                    <div
                      key={r._id || idx}
                      className={`rounded-xl px-3.5 py-2.5 space-y-1.5 border ${
                        r.reportedByPresenter
                          ? 'bg-rose-950/25 border-rose-500/55'
                          : 'bg-slate-900 border-slate-800'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-extrabold">
                          {r.communication >= 1 && (
                            <span className="px-2 py-0.5 rounded bg-sky-500/15 border border-sky-400/30 text-sky-300">
                              Communication: {r.communication}/5
                            </span>
                          )}
                          {r.understanding >= 1 && (
                            <span className="px-2 py-0.5 rounded bg-violet-500/15 border border-violet-400/30 text-violet-300">
                              Understanding: {r.understanding}/5
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/15 border border-amber-400/35 text-amber-300">
                            Overall: {r.rating}/5 <StarRow rating={r.rating} size={11} />
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0 flex-wrap">
                          {r.likedByPresenter && (
                            <span
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-500/15 border border-rose-400/45 text-rose-300 text-[10px] font-black"
                              title="Liked by the presenter student"
                            >
                              <Heart size={10} className="fill-rose-400 text-rose-400" />
                              Liked by Student
                            </span>
                          )}
                          {r.reportedByPresenter ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/55 text-amber-300 text-[10px] font-black">
                              <Flag size={10} className="fill-amber-400 text-amber-400" />
                              Reported by Student
                            </span>
                          ) : (
                            <span className="text-[10px] font-bold text-slate-500">Anonymous Reviewer</span>
                          )}
                        </div>
                      </div>
                      {r.suggestion ? (
                        <p className="text-xs text-slate-200 leading-relaxed">{r.suggestion}</p>
                      ) : (
                        <p className="text-[11px] italic text-slate-500">Ratings only (no suggestion written).</p>
                      )}
                      {r.reportedByPresenter && (
                        <div className="mt-1.5 rounded-lg bg-rose-950/60 border border-rose-500/40 px-3 py-2 text-[11px] space-y-1">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-rose-200 font-bold">
                            <span className="inline-flex items-center gap-1.5">
                              <AlertTriangle size={12} className="text-amber-300 shrink-0" />
                              {r.reportedReviewer ? (
                                <span>
                                  Reviewer:{' '}
                                  <strong className="text-white">{r.reportedReviewer.name}</strong>
                                  {r.reportedReviewer.rollNumber ? (
                                    <span className="ml-1 font-mono text-amber-300">({r.reportedReviewer.rollNumber})</span>
                                  ) : null}
                                  {r.reportedReviewer.email ? (
                                    <span className="ml-1.5 font-normal text-slate-300">• {r.reportedReviewer.email}</span>
                                  ) : null}
                                </span>
                              ) : (
                                <span className="text-amber-200">
                                  Reviewer identity unavailable (submitted before tracking was enabled)
                                </span>
                              )}
                            </span>
                            {r.reportedAt && (
                              <span className="text-[10px] font-normal text-rose-200/70">
                                {new Date(r.reportedAt).toLocaleString('en-IN', { timeStyle: 'short', dateStyle: 'short' })}
                              </span>
                            )}
                          </div>
                          {r.reportReason && (
                            <p className="text-[10px] text-rose-100/85">
                              Reason: <span className="font-semibold">{r.reportReason}</span>
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="max-w-6xl mx-auto p-4 md:p-6 space-y-6 text-slate-100">
      {toast && (
        <div
          className={`fixed top-20 right-5 z-50 px-4 py-3 rounded-xl border text-xs font-bold shadow-xl backdrop-blur-md ${
            toast.ok
              ? 'bg-emerald-950/95 border-emerald-400/60 text-emerald-200'
              : 'bg-rose-950/95 border-rose-400/60 text-rose-200'
          }`}
        >
          {toast.text}
        </div>
      )}

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl md:text-2xl font-black tracking-tight flex items-center gap-2.5">
            <MessageSquareText className="w-6 h-6 text-amber-400" />
            Anonymous Demo Peer Reviews
          </h1>
          <p className="text-xs text-slate-400 mt-0.5 flex items-center gap-1.5">
            <ShieldCheck size={13} className="text-emerald-400" />
            Reviewer identity is NEVER stored or revealed — feedback goes straight to the presenter&apos;s panel.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-900 border border-slate-700 text-xs">
            <Calendar size={13} className="text-amber-400 shrink-0" />
            <input
              type="date"
              value={reportDate}
              max={getIstDateStr()}
              onChange={(e) => setReportDate(e.target.value || getIstDateStr())}
              className="bg-transparent text-xs font-bold text-slate-100 focus:outline-none cursor-pointer"
              title="Select date for daily PDF report"
            />
          </div>

          <button
            type="button"
            disabled={exportingPdf || sessionsForReportDate.length === 0}
            onClick={handleDownloadDailyPdf}
            title={
              sessionsForReportDate.length === 0
                ? `No demo reviews on ${reportDate}`
                : `Download anonymous PDF report for ${reportDate}`
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-extrabold shadow-lg cursor-pointer"
          >
            {exportingPdf ? <Loader2 size={13} className="animate-spin" /> : <Download size={13} />}
            Daily PDF ({sessionsForReportDate.length})
          </button>

          <button
            type="button"
            onClick={() => loadSessions(false)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold cursor-pointer"
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
            Refresh
          </button>
        </div>
      </div>

      {/* Create & Launch Demo Review Form */}
      <form
        onSubmit={handleLaunchReview}
        className="rounded-2xl bg-slate-900 border border-amber-500/30 p-5 space-y-4 shadow-xl"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-extrabold text-amber-300 uppercase tracking-wider">
            Send Student Demo for Class Review
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/35 text-amber-300 text-[10px] font-black uppercase">
              <Clock size={11} /> 10-Min Live Window
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 text-[10px] font-black uppercase">
              <ShieldCheck size={11} /> 100% Anonymous
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="block text-[11px] font-bold text-slate-400 mb-1">Batch</label>
            <select
              value={batchId}
              onChange={(e) => { setBatchId(e.target.value); setSelectedStudentId(''); }}
              className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs font-semibold text-white focus:border-amber-400 focus:outline-none"
            >
              {(batchesList || []).map((b) => (
                <option key={b._id} value={b._id}>{b.batchName}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-400 mb-1">Demo Topic</label>
            <input
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="e.g. Binary Trees & Traversal Demo"
              maxLength={140}
              className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-400 mb-1">Presenter Student</label>
            <div className="relative">
              <Search size={13} className="text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                autoComplete="off"
                value={studentQuery}
                onChange={(e) => setStudentQuery(e.target.value)}
                placeholder="Search Name or Roll No…"
                className="w-full pl-8 pr-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Clickable student selector pills */}
        <div className="max-h-36 overflow-y-auto flex flex-wrap gap-1.5 pt-1">
          {filteredStudents.length === 0 ? (
            <span className="text-xs text-slate-500">No students found in this batch.</span>
          ) : filteredStudents.map((st) => {
            const active = String(st._id) === String(selectedStudentId);
            return (
              <button
                key={st._id}
                type="button"
                onClick={() => setSelectedStudentId(String(st._id))}
                className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-bold transition-all cursor-pointer ${
                  active
                    ? 'bg-amber-500 border-amber-300 text-slate-950 shadow'
                    : 'bg-slate-950 border-slate-800 text-slate-200 hover:border-amber-400/50'
                }`}
              >
                {st.name} <span className={`font-mono ${active ? 'text-slate-900/80' : 'text-slate-400'}`}>({st.rollNumber || st.email})</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800">
          <span className="text-xs text-slate-400">
            {selectedStudent
              ? <>Selected: <b className="text-white">{selectedStudent.name}</b> <span className="font-mono text-amber-300">({selectedStudent.rollNumber || ''})</span></>
              : 'Select a student who finished their demo.'}
          </span>
          <button
            type="submit"
            disabled={submitting || !selectedStudentId || !batchId}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:brightness-110 disabled:opacity-40 text-slate-950 text-xs font-black shadow-lg cursor-pointer"
          >
            {submitting ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
            Send for Anonymous Review
          </button>
        </div>
      </form>

      {/* Live Open Sessions */}
      <div className="space-y-3">
        <h2 className="text-xs font-black uppercase tracking-wider text-rose-300 flex items-center gap-1.5">
          <Radio size={13} /> Live Open Sessions ({openSessions.length})
        </h2>
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-10 text-slate-400 text-xs">
            <Loader2 size={16} className="animate-spin text-amber-400" /> Loading demo reviews…
          </div>
        ) : openSessions.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-800 p-6 text-center text-xs text-slate-500">
            No live demo review session right now. Select a student above and click &ldquo;Send for Anonymous Review&rdquo;.
          </div>
        ) : openSessions.map(renderSessionCard)}
      </div>

      {/* Past / Closed Demo Sessions */}
      {closedSessions.length > 0 && (
        <div className="space-y-3">
          <h2 className="text-xs font-black uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
            <Lock size={13} /> Closed Demo History ({closedSessions.length})
          </h2>
          {closedSessions.map(renderSessionCard)}
        </div>
      )}
    </div>
  );
};

export default DemoReviews;
