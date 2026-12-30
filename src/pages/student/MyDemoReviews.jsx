import { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { Star, ShieldCheck, MessageSquareText, RefreshCw, Loader2, Award, Heart, Flag } from 'lucide-react';
import Swal from 'sweetalert2';
import { useAuth } from '../../context/AuthContext';
import LiveDemoReviewWidget from '../../components/LiveDemoReviewWidget';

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
  <div className={`rounded-xl bg-slate-950/90 border ${borderClass} p-3 space-y-1.5`}>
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

const MyDemoReviews = () => {
  const { user, socket } = useAuth();
  const [summary, setSummary] = useState({
    totalDemos: 0,
    totalReviews: 0,
    overallAvgRating: 0,
    avgCommunication: 0,
    avgUnderstanding: 0,
    totalLikesGiven: 0,
    likesEarned: 0
  });
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [likingKey, setLikingKey] = useState('');
  const [reportingKey, setReportingKey] = useState('');
  const [likeToast, setLikeToast] = useState('');

  const loadReceived = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const { data } = await axios.get('/demo-reviews/my-received', {
        _forceRefresh: true,
        params: { _ts: Date.now() }
      });
      setSummary({
        totalDemos: 0,
        totalReviews: 0,
        overallAvgRating: 0,
        avgCommunication: 0,
        avgUnderstanding: 0,
        totalLikesGiven: 0,
        likesEarned: Number(data?.likesEarned ?? data?.summary?.likesEarned ?? 0),
        ...(data?.summary || {})
      });
      setSessions(Array.isArray(data?.sessions) ? data.sessions : []);
    } catch {
      if (!silent) setSessions([]);
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadReceived(false);
  }, [loadReceived]);

  useEffect(() => {
    if (!socket) return undefined;
    const onReceived = () => loadReceived(true);
    const onLikeReceived = (payload) => {
      if (typeof payload?.totalLikes === 'number') {
        setSummary((prev) => ({ ...prev, likesEarned: Math.max(0, payload.totalLikes) }));
      } else {
        loadReceived(true);
      }
      if (payload?.liked) {
        setLikeToast('A presenter liked your anonymous review! ❤️');
        setTimeout(() => setLikeToast(''), 4000);
      }
    };
    socket.on('demo-review:received', onReceived);
    socket.on('demo-review:closed', onReceived);
    socket.on('demo-review:like-received', onLikeReceived);
    return () => {
      socket.off('demo-review:received', onReceived);
      socket.off('demo-review:closed', onReceived);
      socket.off('demo-review:like-received', onLikeReceived);
    };
  }, [socket, loadReceived]);

  const handleToggleLike = async (sessionId, reviewId) => {
    const key = `${sessionId}:${reviewId}`;
    if (likingKey) return;
    setLikingKey(key);
    try {
      const { data } = await axios.post(`/demo-reviews/${sessionId}/reviews/${reviewId}/toggle-like`);
      const nextLiked = Boolean(data?.likedByPresenter);
      setSessions((prev) =>
        prev.map((s) =>
          s._id !== sessionId
            ? s
            : {
                ...s,
                reviews: (s.reviews || []).map((r) =>
                  r._id !== reviewId
                    ? r
                    : { ...r, likedByPresenter: nextLiked, likedAt: data?.likedAt || null }
                )
              }
        )
      );
      if (nextLiked && data?.credited === false) {
        setLikeToast('Liked! (Note: older reviews submitted before likes launched cannot credit past reviewers.)');
        setTimeout(() => setLikeToast(''), 4500);
      }
    } catch {
      // Reload clean state on conflict or transient error
      loadReceived(true);
    } finally {
      setLikingKey('');
    }
  };

  const handleReportReview = async (sessionId, reviewId) => {
    const key = `${sessionId}:${reviewId}`;
    if (reportingKey) return;

    const { value: formValues } = await Swal.fire({
      title: 'Report This Review',
      html: `
        <div class="text-left space-y-2.5 text-xs">
          <p class="text-slate-300">Only your <b>Mentor / Admin</b> will see who submitted this review so they can take appropriate action. Your privacy remains protected.</p>
          <div>
            <label class="block font-bold mb-1 text-slate-200">Reason</label>
            <select id="swal-report-preset" class="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs">
              <option value="Inappropriate or offensive language">Inappropriate or offensive language</option>
              <option value="Personal attack / harassment">Personal attack / harassment</option>
              <option value="Disrespectful or teasing comment">Disrespectful or teasing comment</option>
              <option value="Spam / irrelevant comment">Spam / irrelevant comment</option>
              <option value="Other">Other (write below)</option>
            </select>
          </div>
          <div>
            <label class="block font-bold mb-1 text-slate-200">Extra details (optional)</label>
            <textarea id="swal-report-note" rows="2" maxlength="200" placeholder="Add a short note for your mentor..." class="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs resize-none"></textarea>
          </div>
        </div>
      `,
      showCancelButton: true,
      confirmButtonColor: '#e11d48',
      confirmButtonText: 'Submit Report',
      cancelButtonText: 'Cancel',
      background: '#0f172a',
      color: '#f8fafc',
      preConfirm: () => {
        const preset = document.getElementById('swal-report-preset')?.value || 'Inappropriate or offensive language';
        const note = String(document.getElementById('swal-report-note')?.value || '').trim();
        if (preset === 'Other' && !note) {
          Swal.showValidationMessage('Please enter a short note describing the issue.');
          return false;
        }
        return preset === 'Other' ? note : (note ? `${preset} — ${note}` : preset);
      }
    });

    if (!formValues) return;

    setReportingKey(key);
    try {
      const { data } = await axios.post(`/demo-reviews/${sessionId}/reviews/${reviewId}/report`, {
        reason: formValues
      });
      setSessions((prev) =>
        prev.map((s) =>
          s._id !== sessionId
            ? s
            : {
                ...s,
                reviews: (s.reviews || []).map((r) =>
                  r._id !== reviewId
                    ? r
                    : {
                        ...r,
                        reportedByPresenter: true,
                        reportedAt: data?.reportedAt || new Date().toISOString(),
                        reportReason: data?.reportReason || formValues
                      }
                )
              }
        )
      );
      setLikeToast('Review reported to your Mentor/Admin for review.');
      setTimeout(() => setLikeToast(''), 4000);
    } catch (err) {
      Swal.fire({
        icon: 'error',
        title: 'Report Failed',
        text: err?.response?.data?.message || 'Unable to report this review right now.',
        background: '#0f172a',
        color: '#f8fafc'
      });
    } finally {
      setReportingKey('');
    }
  };

  return (
    <div className="max-w-5xl mx-auto p-4 md:p-6 space-y-6 text-slate-100">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl md:text-2xl font-black tracking-tight flex items-center gap-2.5">
            <MessageSquareText className="w-6 h-6 text-amber-400" />
            My Demo Feedback
          </h1>
          <p className="text-xs text-slate-400 mt-0.5 flex items-center gap-1.5">
            <ShieldCheck size={13} className="text-emerald-400" />
            All ratings and suggestions from classmates are stored strictly anonymously.
          </p>
        </div>

        <button
          type="button"
          onClick={() => loadReceived(false)}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold cursor-pointer"
        >
          <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
          Refresh
        </button>
      </div>

      {/* Live Toast when presenter likes one of your reviews or info notice */}
      {likeToast && (
        <div className="rounded-xl bg-rose-500/15 border border-rose-400/40 px-4 py-2.5 text-xs font-bold text-rose-200 flex items-center gap-2">
          <Heart size={14} className="fill-rose-400 text-rose-400 shrink-0" />
          <span>{likeToast}</span>
        </div>
      )}

      {/* Live 10-Min Demo Review Component (check & rate active demos) */}
      <LiveDemoReviewWidget user={user} socket={socket} />

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3.5">
        <div className="rounded-2xl bg-slate-900 border border-amber-500/30 p-4">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Overall Avg</p>
          <div className="flex items-center gap-2 mt-1.5">
            <span className="text-2xl sm:text-3xl font-black text-amber-300">
              {summary.totalReviews > 0 ? summary.overallAvgRating.toFixed(1) : '—'}
            </span>
            <span className="text-xs font-bold text-slate-400">/ 5</span>
          </div>
          <div className="mt-1"><StarRow rating={summary.overallAvgRating} size={13} /></div>
        </div>
        <div className="rounded-2xl bg-slate-900 border border-sky-500/25 p-4">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Communication</p>
          <div className="flex items-center gap-2 mt-1.5">
            <span className="text-2xl sm:text-3xl font-black text-sky-300">
              {summary.avgCommunication > 0 ? summary.avgCommunication.toFixed(1) : '—'}
            </span>
            <span className="text-xs font-bold text-slate-400">/ 5</span>
          </div>
          <div className="mt-1"><StarRow rating={summary.avgCommunication} size={13} /></div>
        </div>
        <div className="rounded-2xl bg-slate-900 border border-violet-500/25 p-4">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Understanding</p>
          <div className="flex items-center gap-2 mt-1.5">
            <span className="text-2xl sm:text-3xl font-black text-violet-300">
              {summary.avgUnderstanding > 0 ? summary.avgUnderstanding.toFixed(1) : '—'}
            </span>
            <span className="text-xs font-bold text-slate-400">/ 5</span>
          </div>
          <div className="mt-1"><StarRow rating={summary.avgUnderstanding} size={13} /></div>
        </div>
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Total Reviews</p>
          <div className="flex items-center gap-2 mt-1.5">
            <ShieldCheck size={20} className="text-emerald-400" />
            <span className="text-2xl sm:text-3xl font-black text-emerald-300">{summary.totalReviews}</span>
          </div>
          <p className="text-[10px] text-slate-400 mt-1 flex items-center gap-1">
            <Award size={11} className="text-indigo-400" /> {summary.totalDemos} demo{summary.totalDemos === 1 ? '' : 's'}
          </p>
        </div>
        <div className="rounded-2xl bg-gradient-to-br from-rose-950/60 to-slate-900 border border-rose-500/35 p-4 col-span-2 md:col-span-1">
          <p className="text-[10px] font-bold uppercase tracking-wider text-rose-300/90">Review Likes Earned</p>
          <div className="flex items-center gap-2 mt-1.5">
            <Heart size={20} className="fill-rose-400 text-rose-400" />
            <span className="text-2xl sm:text-3xl font-black text-rose-300 tabular-nums">
              {Number(summary.likesEarned || 0).toLocaleString()}
            </span>
          </div>
          <p className="text-[10px] text-slate-400 mt-1">
            Likes from presenters for your reviews
          </p>
        </div>
      </div>

      {/* Demo Cards */}
      {loading ? (
        <div className="flex items-center justify-center gap-2 py-16 text-slate-400 text-xs">
          <Loader2 size={18} className="animate-spin text-amber-400" /> Loading your anonymous demo reviews…
        </div>
      ) : sessions.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-800 p-10 text-center space-y-2">
          <MessageSquareText size={32} className="text-slate-600 mx-auto" />
          <p className="text-sm font-bold text-slate-300">No demo reviews yet</p>
          <p className="text-xs text-slate-500">
            After your demo presentation, anonymous ratings and suggestions from classmates will appear here permanently.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {sessions.map((s) => {
            const reviews = Array.isArray(s.reviews) ? s.reviews : [];
            const commBuilt = buildDistribution(reviews, 'communication');
            const undBuilt = buildDistribution(reviews, 'understanding');
            const overallBuilt = buildDistribution(reviews, 'rating');

            const commDist = s.communicationDistribution || commBuilt.dist;
            const commCount = Object.values(commDist).reduce((a, b) => a + b, 0);
            const undDist = s.understandingDistribution || undBuilt.dist;
            const undCount = Object.values(undDist).reduce((a, b) => a + b, 0);
            const overallDist = s.distribution || overallBuilt.dist;
            const overallCount = Object.values(overallDist).reduce((a, b) => a + b, 0) || s.totalReviews || 0;

            return (
              <div key={s._id} className="rounded-2xl bg-slate-900 border border-slate-800 overflow-hidden shadow-lg">
                <div className="px-5 py-4 bg-slate-950/60 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base font-extrabold text-white">{s.topic}</h3>
                    <p className="text-xs text-slate-400 mt-0.5">
                      {s.batchName} • {new Date(s.createdAt).toLocaleDateString()} • Hosted by {s.createdByName}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-amber-500/15 border border-amber-400/35 text-amber-300 font-black text-sm">
                      <Star size={14} className="fill-amber-400 text-amber-400" />
                      {s.totalReviews > 0 ? s.avgRating.toFixed(1) : '—'}
                    </span>
                    <span className="text-xs font-bold text-slate-300 px-2.5 py-1 rounded-xl bg-slate-800">
                      {s.totalReviews} review{s.totalReviews === 1 ? '' : 's'}
                    </span>
                  </div>
                </div>

                <div className="p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                  {/* Individual Rating Distributions: Communication, Understanding & Overall */}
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
                      dist={overallDist}
                      count={overallCount}
                      barClass="bg-gradient-to-r from-amber-500 to-yellow-300"
                      textClass="text-amber-300"
                      borderClass="border-amber-500/35"
                    />
                  </div>

                  {/* Anonymous Suggestions with Internal Scroller */}
                  <div className="lg:col-span-8 flex flex-col">
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <p className="text-[10px] font-black uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                        <ShieldCheck size={12} className="text-emerald-400" />
                        Anonymous Suggestions ({reviews.length})
                      </p>
                      {reviews.length > 4 && (
                        <span className="text-[10px] font-semibold text-slate-500">Scroll to view all</span>
                      )}
                    </div>
                    {reviews.length === 0 ? (
                      <p className="text-xs text-slate-500 py-3">Waiting for classmates to submit feedback…</p>
                    ) : (
                      <div className="space-y-2 max-h-[395px] overflow-y-auto pr-1.5">
                        {reviews.map((r, idx) => (
                          <div key={r._id || idx} className="rounded-xl bg-slate-950 border border-slate-800 px-3.5 py-2.5 space-y-1.5">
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
                              <div className="flex items-center gap-2 shrink-0">
                                <span className="text-[10px] font-bold text-emerald-400/80">Anonymous Classmate</span>
                                <button
                                  type="button"
                                  disabled={!r._id || likingKey === `${s._id}:${r._id}`}
                                  onClick={() => handleToggleLike(s._id, r._id)}
                                  title={r.likedByPresenter ? 'Liked! Click to unlike' : 'Like this helpful review (reviewer gets +1 like anonymously)'}
                                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[10px] font-black transition-all cursor-pointer disabled:opacity-60 ${
                                    r.likedByPresenter
                                      ? 'bg-rose-500/20 border-rose-400/55 text-rose-300 hover:bg-rose-500/30'
                                      : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-rose-400/50 hover:text-rose-300'
                                  }`}
                                >
                                  <Heart
                                    size={11}
                                    className={r.likedByPresenter ? 'fill-rose-400 text-rose-400' : ''}
                                  />
                                  {likingKey === `${s._id}:${r._id}`
                                    ? '…'
                                    : r.likedByPresenter
                                      ? 'Liked'
                                      : 'Like'}
                                </button>
                                <button
                                  type="button"
                                  disabled={!r._id || r.reportedByPresenter || reportingKey === `${s._id}:${r._id}`}
                                  onClick={() => handleReportReview(s._id, r._id)}
                                  title={
                                    r.reportedByPresenter
                                      ? `Reported to Mentor/Admin${r.reportReason ? `: ${r.reportReason}` : ''}`
                                      : 'Report inappropriate or abusive review to Mentor/Admin'
                                  }
                                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[10px] font-black transition-all ${
                                    r.reportedByPresenter
                                      ? 'bg-amber-500/20 border-amber-400/55 text-amber-300 cursor-default'
                                      : 'bg-slate-900 border-slate-700 text-slate-400 hover:border-amber-400/50 hover:text-amber-300 cursor-pointer disabled:opacity-60'
                                  }`}
                                >
                                  <Flag size={10} className={r.reportedByPresenter ? 'fill-amber-400 text-amber-400' : ''} />
                                  {reportingKey === `${s._id}:${r._id}`
                                    ? '…'
                                    : r.reportedByPresenter
                                      ? 'Reported'
                                      : 'Report'}
                                </button>
                              </div>
                            </div>
                            {r.suggestion ? (
                              <p className="text-xs text-slate-200 leading-relaxed">{r.suggestion}</p>
                            ) : (
                              <p className="text-[11px] italic text-slate-500">Ratings submitted without comment.</p>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default MyDemoReviews;
