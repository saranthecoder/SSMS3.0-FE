import { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { Star, ShieldCheck, MessageSquareText, RefreshCw, Loader2, Award } from 'lucide-react';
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

const MyDemoReviews = () => {
  const { user, socket } = useAuth();
  const [summary, setSummary] = useState({
    totalDemos: 0,
    totalReviews: 0,
    overallAvgRating: 0,
    avgCommunication: 0,
    avgUnderstanding: 0
  });
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadReceived = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const { data } = await axios.get('/demo-reviews/my-received');
      setSummary(data?.summary || { totalDemos: 0, totalReviews: 0, overallAvgRating: 0 });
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
    socket.on('demo-review:received', onReceived);
    socket.on('demo-review:closed', onReceived);
    return () => {
      socket.off('demo-review:received', onReceived);
      socket.off('demo-review:closed', onReceived);
    };
  }, [socket, loadReceived]);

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

      {/* Live 10-Min Demo Review Component (check & rate active demos) */}
      <LiveDemoReviewWidget user={user} socket={socket} />

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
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
            const dist = s.distribution || { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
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

                <div className="p-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
                  <div className="lg:col-span-4 space-y-3">
                    <div className="grid grid-cols-3 gap-1.5">
                      <div className="rounded-xl bg-slate-950 border border-slate-800 px-2 py-2 text-center">
                        <div className="text-[9px] font-bold uppercase text-slate-400">Comm</div>
                        <div className="text-sm font-black text-sky-300">
                          {s.avgCommunication > 0 ? `${s.avgCommunication.toFixed(1)}/5` : '—'}
                        </div>
                      </div>
                      <div className="rounded-xl bg-slate-950 border border-slate-800 px-2 py-2 text-center">
                        <div className="text-[9px] font-bold uppercase text-slate-400">Underst.</div>
                        <div className="text-sm font-black text-violet-300">
                          {s.avgUnderstanding > 0 ? `${s.avgUnderstanding.toFixed(1)}/5` : '—'}
                        </div>
                      </div>
                      <div className="rounded-xl bg-slate-950 border border-amber-500/30 px-2 py-2 text-center">
                        <div className="text-[9px] font-bold uppercase text-amber-300/80">Overall</div>
                        <div className="text-sm font-black text-amber-300">
                          {s.totalReviews > 0 ? `${s.avgRating.toFixed(1)}/5` : '—'}
                        </div>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <p className="text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1">Overall Distribution</p>
                      {[5, 4, 3, 2, 1].map((star) => {
                        const count = dist[star] || 0;
                        const pct = s.totalReviews > 0 ? Math.round((count / s.totalReviews) * 100) : 0;
                        return (
                          <div key={star} className="flex items-center gap-2 text-xs">
                            <span className="w-7 font-bold text-amber-300">{star}★</span>
                            <div className="flex-1 h-2 rounded-full bg-slate-800 overflow-hidden">
                              <div className="h-full bg-gradient-to-r from-amber-500 to-yellow-300 rounded-full" style={{ width: `${pct}%` }} />
                            </div>
                            <span className="w-7 text-right font-mono text-[11px] text-slate-400">{count}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="lg:col-span-8 space-y-2">
                    <p className="text-[10px] font-black uppercase tracking-wider text-slate-400 mb-2 flex items-center gap-1.5">
                      <ShieldCheck size={12} className="text-emerald-400" />
                      Anonymous Suggestions
                    </p>
                    {s.reviews.length === 0 ? (
                      <p className="text-xs text-slate-500 py-3">Waiting for classmates to submit feedback…</p>
                    ) : s.reviews.map((r, idx) => (
                      <div key={r._id || idx} className="rounded-xl bg-slate-950 border border-slate-800 px-3.5 py-2.5 space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2 text-[10px] font-extrabold">
                            {r.communication >= 1 && (
                              <span className="px-2 py-0.5 rounded bg-sky-500/15 border border-sky-400/30 text-sky-300">
                                Comm: {r.communication}/5
                              </span>
                            )}
                            {r.understanding >= 1 && (
                              <span className="px-2 py-0.5 rounded bg-violet-500/15 border border-violet-400/30 text-violet-300">
                                Underst.: {r.understanding}/5
                              </span>
                            )}
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/15 border border-amber-400/35 text-amber-300">
                              Overall: {r.rating}/5 <StarRow rating={r.rating} size={11} />
                            </span>
                          </div>
                          <span className="text-[10px] font-bold text-emerald-400/80">Anonymous Classmate</span>
                        </div>
                        {r.suggestion ? (
                          <p className="text-xs text-slate-200 leading-relaxed">{r.suggestion}</p>
                        ) : (
                          <p className="text-[11px] italic text-slate-500">Ratings submitted without comment.</p>
                        )}
                      </div>
                    ))}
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
