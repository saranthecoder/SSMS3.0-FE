import { useState, useEffect, useCallback, useMemo } from 'react';
import axios from 'axios';
import Swal from 'sweetalert2';
import {
  Sparkles,
  BookOpen,
  Home,
  Sun,
  CheckCircle2,
  Clock,
  Sliders,
  ArrowRightLeft,
  Calendar,
  AlertCircle,
  Loader2,
  X,
  CalendarOff
} from 'lucide-react';
import ClusterBadge from './ClusterBadge';
import { useAuth } from '../context/AuthContext';

const WORKLOAD_PERCENT_OPTIONS = [100, 75, 50, 25];

const CATEGORY_PILL_STYLE = {
  regular_classroom: { label: 'Classroom', cls: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/20' },
  daily_wfh: { label: 'Daily WFH', cls: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/20' },
  sunday_workload: { label: 'Sunday', cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/20' },
  festival_holiday: { label: 'Festival', cls: 'bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/20' }
};

const getISTDateStr = (date = new Date()) => {
  const istTime = new Date(date.toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));
  const y = istTime.getFullYear();
  const m = String(istTime.getMonth() + 1).padStart(2, '0');
  const d = String(istTime.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const getWeekBoundsIST = (weekOffset = 0) => {
  const todayStr = getISTDateStr();
  const baseMs = new Date(`${todayStr}T00:00:00+05:30`).getTime() + weekOffset * 7 * 24 * 60 * 60 * 1000;
  const istRef = new Date(new Date(baseMs).toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));
  const day = istRef.getDay();
  const diffToMon = day === 0 ? -6 : (1 - day);
  const monMs = baseMs + diffToMon * 24 * 60 * 60 * 1000;
  const sunMs = monMs + 6 * 24 * 60 * 60 * 1000;
  return {
    weekStartDate: getISTDateStr(new Date(monMs)),
    weekEndDate: getISTDateStr(new Date(sunMs))
  };
};

const formatDueShortIST = (val) => {
  if (!val) return '—';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return String(val);
  return d.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit'
  });
};

const ClusterBWeeklyWorkloadSection = ({
  workloadCategoryFilter = 'all',
  onWorkloadCategoryFilterChange,
  onSelectTaskForModal,
  tasksVersion = 0
}) => {
  const { socket } = useAuth();
  const initialWeek = useMemo(() => getWeekBoundsIST(0), []);
  const [weekStartDate, setWeekStartDate] = useState(initialWeek.weekStartDate);
  const [weekEndDate, setWeekEndDate] = useState(initialWeek.weekEndDate);

  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);

  const [showChangeModal, setShowChangeModal] = useState(false);
  const [draftPrefs, setDraftPrefs] = useState({
    workloadPercent: 100,
    excludeSundayWorkload: false,
    excludeFestivalWorkload: false,
    excludeDailyWfhWorkload: false
  });
  const [changeReason, setChangeReason] = useState('');
  const [submittingChange, setSubmittingChange] = useState(false);

  const fetchWeeklyWorkload = useCallback(async () => {
    try {
      const res = await axios.get('/workload-publications/my-weekly-workload', {
        params: { weekStartDate, weekEndDate }
      });
      setData(res.data || null);
      if (res.data?.myWorkloadPreferences) {
        setDraftPrefs({
          workloadPercent: res.data.myWorkloadPreferences.currentApprovedWorkloadPercent || 100,
          excludeSundayWorkload: Boolean(res.data.myWorkloadPreferences.excludeSundayWorkload),
          excludeFestivalWorkload: Boolean(res.data.myWorkloadPreferences.excludeFestivalWorkload),
          excludeDailyWfhWorkload: Boolean(res.data.myWorkloadPreferences.excludeDailyWfhWorkload)
        });
      }
    } catch {
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [weekStartDate, weekEndDate]);

  useEffect(() => {
    fetchWeeklyWorkload();
  }, [fetchWeeklyWorkload, tasksVersion]);

  useEffect(() => {
    const sync = () => fetchWeeklyWorkload();
    window.addEventListener('ssms_test_cluster_updated', sync);
    return () => window.removeEventListener('ssms_test_cluster_updated', sync);
  }, [fetchWeeklyWorkload]);

  useEffect(() => {
    if (!socket) return;
    const sync = () => fetchWeeklyWorkload();
    socket.on('weekly_workload_published', sync);
    socket.on('new-task-assigned', sync);
    socket.on('cluster_request_resolved', sync);
    socket.on('clusters_updated', sync);
    return () => {
      socket.off('weekly_workload_published', sync);
      socket.off('new-task-assigned', sync);
      socket.off('cluster_request_resolved', sync);
      socket.off('clusters_updated', sync);
    };
  }, [socket, fetchWeeklyWorkload]);

  // Rule: Do NOT render anything extra for Cluster A or unassigned students
  if (loading || !data?.isClusterB) {
    return null;
  }

  const mw = data.myWeeklyWorkload || {};
  const mp = data.myWorkloadPreferences || {};
  const counts = mw.categoryCounts || {};
  const totals = mw.totals || { allocated: 0, completed: 0, pending: 0, completionPercentage: 0 };
  const upcomingDeadlines = Array.isArray(mw.upcomingDeadlines) ? mw.upcomingDeadlines : [];

  const applyWeekPreset = (offset) => {
    const b = getWeekBoundsIST(offset);
    setWeekStartDate(b.weekStartDate);
    setWeekEndDate(b.weekEndDate);
  };

  const handleRequestPreferenceChange = async (e) => {
    e.preventDefault();
    if (!data?.batch?._id || !data?.cluster?._id) return;
    setSubmittingChange(true);
    try {
      const res = await axios.post('/clusters/requests', {
        batchId: data.batch._id,
        targetClusterId: data.cluster._id,
        requestType: 'preference_update',
        requestedPreferences: draftPrefs,
        reason: changeReason.trim()
      });
      setShowChangeModal(false);
      setChangeReason('');
      await fetchWeeklyWorkload();
      Swal.fire({
        icon: 'success',
        title: 'Preference Change Requested',
        text: res.data?.message || 'Sent to your mentor for approval.',
        confirmButtonColor: '#10b981'
      });
    } catch (err) {
      Swal.fire('Request Failed', err.response?.data?.message || 'Could not submit preference change request.', 'error');
    } finally {
      setSubmittingChange(false);
    }
  };

  const hasPendingChange = mp.preferenceStatus === 'Change Requested' || mp.preferenceStatus === 'Pending Approval';

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Section 1: My Weekly Workload */}
        <div className="lg:col-span-8 bg-white dark:bg-slate-900 rounded-3xl border border-indigo-200/70 dark:border-indigo-900/50 shadow-xs overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 bg-gradient-to-r from-indigo-600/10 via-purple-600/10 to-emerald-600/10 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-indigo-600 text-white text-[10px] font-black uppercase tracking-wider">
                  <Sparkles size={11} /> My Weekly Workload
                </span>
                <ClusterBadge name={data.cluster?.name || 'Cluster B'} color="emerald" size="xs" />
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20 text-[10px] font-black">
                  Approved: {mw.approvedWorkloadPercent}% of Cluster A
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Week: <strong className="text-slate-700 dark:text-slate-200">{weekStartDate} → {weekEndDate}</strong> &bull; Completion: <strong className="text-indigo-600 dark:text-indigo-400">{totals.completionPercentage}%</strong> ({totals.completed}/{totals.allocated} tasks)
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => applyWeekPreset(-1)}
                className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-bold cursor-pointer"
              >
                Prev
              </button>
              <button
                type="button"
                onClick={() => applyWeekPreset(0)}
                className="px-2.5 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 text-[11px] font-black cursor-pointer"
              >
                Current Week
              </button>
              <button
                type="button"
                onClick={() => applyWeekPreset(1)}
                className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-bold cursor-pointer"
              >
                Next
              </button>
            </div>
          </div>

          <div className="p-4 sm:p-5 space-y-4">
            {/* Completion Progress Bar */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="text-slate-600 dark:text-slate-300">Weekly Completion Progress</span>
                <span className="text-indigo-600 dark:text-indigo-400 font-black">{totals.completionPercentage}% ({totals.completed} Done / {totals.pending} Pending)</span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-indigo-600 to-emerald-500 transition-all duration-500"
                  style={{ width: `${Math.min(100, Math.max(0, totals.completionPercentage))}%` }}
                />
              </div>
            </div>

            {/* Category Cards (applicable buckets + Completed / Pending / %) */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
              <div className="p-3 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/25 border border-indigo-200/70 dark:border-indigo-900/40">
                <div className="text-[10px] font-black uppercase text-indigo-600 dark:text-indigo-400 flex items-center gap-1">
                  <BookOpen size={11} /> Classroom
                </div>
                <div className="text-lg font-black text-slate-900 dark:text-white mt-0.5">{counts.regular_classroom?.allocated || 0}</div>
                <div className="text-[10px] text-slate-500">{counts.regular_classroom?.completed || 0} done • {counts.regular_classroom?.pending || 0} left</div>
              </div>

              <div className="p-3 rounded-2xl bg-sky-50/70 dark:bg-sky-950/25 border border-sky-200/70 dark:border-sky-900/40">
                <div className="text-[10px] font-black uppercase text-sky-600 dark:text-sky-400 flex items-center gap-1">
                  <Home size={11} /> Daily WFH
                </div>
                {counts.daily_wfh?.excluded ? (
                  <div className="mt-1 inline-flex items-center gap-1 text-[10px] font-black text-slate-500">
                    <CalendarOff size={11} /> Excluded
                  </div>
                ) : (
                  <>
                    <div className="text-lg font-black text-slate-900 dark:text-white mt-0.5">{counts.daily_wfh?.allocated || 0}</div>
                    <div className="text-[10px] text-slate-500">{counts.daily_wfh?.completed || 0} done • {counts.daily_wfh?.pending || 0} left</div>
                  </>
                )}
              </div>

              {(!counts.sunday_workload?.excluded || (counts.sunday_workload?.allocated || 0) > 0) && (
                <div className="p-3 rounded-2xl bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200/70 dark:border-amber-900/40">
                  <div className="text-[10px] font-black uppercase text-amber-600 dark:text-amber-400 flex items-center gap-1">
                    <Sun size={11} /> Sunday
                  </div>
                  <div className="text-lg font-black text-slate-900 dark:text-white mt-0.5">{counts.sunday_workload?.allocated || 0}</div>
                  <div className="text-[10px] text-slate-500">{counts.sunday_workload?.completed || 0} done • {counts.sunday_workload?.pending || 0} left</div>
                </div>
              )}

              {(!counts.festival_holiday?.excluded || (counts.festival_holiday?.allocated || 0) > 0) && (
                <div className="p-3 rounded-2xl bg-purple-50/70 dark:bg-purple-950/25 border border-purple-200/70 dark:border-purple-900/40">
                  <div className="text-[10px] font-black uppercase text-purple-600 dark:text-purple-400 flex items-center gap-1">
                    <Sparkles size={11} /> Festival
                  </div>
                  <div className="text-lg font-black text-slate-900 dark:text-white mt-0.5">{counts.festival_holiday?.allocated || 0}</div>
                  <div className="text-[10px] text-slate-500">{counts.festival_holiday?.completed || 0} done • {counts.festival_holiday?.pending || 0} left</div>
                </div>
              )}

              <div className="p-3 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200/70 dark:border-emerald-900/40">
                <div className="text-[10px] font-black uppercase text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                  <CheckCircle2 size={11} /> Completed
                </div>
                <div className="text-lg font-black text-emerald-600 dark:text-emerald-400 mt-0.5">{totals.completed}</div>
                <div className="text-[10px] text-slate-500">Submitted this week</div>
              </div>

              <div className="p-3 rounded-2xl bg-rose-50/70 dark:bg-rose-950/25 border border-rose-200/70 dark:border-rose-900/40">
                <div className="text-[10px] font-black uppercase text-rose-600 dark:text-rose-400 flex items-center gap-1">
                  <Clock size={11} /> Pending
                </div>
                <div className="text-lg font-black text-rose-600 dark:text-rose-400 mt-0.5">{totals.pending}</div>
                <div className="text-[10px] text-slate-500">Remaining in week</div>
              </div>
            </div>

            {/* Category Quick Filter Pills */}
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { key: 'all', label: 'All Weekly Categories' },
                { key: 'regular_classroom', label: 'Classroom' },
                ...(!counts.daily_wfh?.excluded ? [{ key: 'daily_wfh', label: 'Daily WFH' }] : []),
                ...(!counts.sunday_workload?.excluded ? [{ key: 'sunday_workload', label: 'Sunday' }] : []),
                ...(!counts.festival_holiday?.excluded ? [{ key: 'festival_holiday', label: 'Festival' }] : [])
              ].map(tab => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => onWorkloadCategoryFilterChange?.(tab.key)}
                  className={`px-2.5 py-1 rounded-xl text-[11px] font-bold cursor-pointer transition-colors ${
                    workloadCategoryFilter === tab.key
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Upcoming Deadlines */}
            <div className="space-y-2">
              <div className="text-[11px] font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <Calendar size={13} className="text-amber-500" />
                Upcoming Deadlines ({upcomingDeadlines.length})
              </div>
              {upcomingDeadlines.length === 0 ? (
                <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 text-xs text-slate-500 font-medium">
                  {totals.allocated > 0
                    ? 'All allocated tasks for this week are completed!'
                    : 'No weekly personalized tasks have been allocated for this week yet.'}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {upcomingDeadlines.slice(0, 4).map(t => {
                    const catMeta = CATEGORY_PILL_STYLE[t.workloadCategory] || CATEGORY_PILL_STYLE.regular_classroom;
                    return (
                      <div
                        key={String(t.taskId)}
                        className="p-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-extrabold text-slate-900 dark:text-white truncate">{t.title}</div>
                          <div className="flex flex-wrap items-center gap-1.5 mt-0.5 text-[10px]">
                            <span className={`px-1.5 py-0.2 rounded font-bold border ${catMeta.cls}`}>{catMeta.label}</span>
                            <span className={t.isOverdue ? 'text-rose-600 font-black' : 'text-slate-500 font-semibold'}>
                              Due: {formatDueShortIST(t.dueDate)}
                            </span>
                          </div>
                        </div>
                        {!t.isLocked && (
                          <button
                            type="button"
                            onClick={() => onSelectTaskForModal?.(t.taskId)}
                            className="px-2.5 py-1 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold shrink-0 cursor-pointer"
                          >
                            Submit
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Section 2: My Workload Preferences */}
        <div className="lg:col-span-4 bg-white dark:bg-slate-900 rounded-3xl border border-emerald-200/70 dark:border-emerald-900/50 shadow-xs flex flex-col overflow-hidden">
          <div className="px-4 py-3.5 bg-gradient-to-r from-emerald-600/10 to-teal-600/10 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
            <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-1.5">
              <Sliders size={15} className="text-emerald-600" />
              My Workload Preferences
            </h3>
            <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black border ${
              mp.preferenceStatus === 'Approved'
                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/20'
                : mp.preferenceStatus === 'Change Requested' || mp.preferenceStatus === 'Pending Approval'
                ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/20'
                : 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/20'
            }`}>
              {mp.preferenceStatus || 'Approved'}
            </span>
          </div>

          <div className="p-4 space-y-3 text-xs flex-1 flex flex-col justify-between">
            <div className="space-y-2.5">
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-center justify-between">
                <span className="font-bold text-slate-600 dark:text-slate-300">Approved Workload %</span>
                <span className="px-3 py-1 rounded-full bg-indigo-600 text-white font-black text-xs">
                  {mp.currentApprovedWorkloadPercent || 100}%
                </span>
              </div>

              <div className="space-y-1.5">
                {[
                  { label: 'Sunday Workload', excluded: mp.excludeSundayWorkload },
                  { label: 'Festival / Holiday Workload', excluded: mp.excludeFestivalWorkload },
                  { label: 'Daily WFH Workload', excluded: mp.excludeDailyWfhWorkload }
                ].map(item => (
                  <div key={item.label} className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between">
                    <span className="font-semibold text-slate-700 dark:text-slate-200">{item.label}</span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                      item.excluded
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                    }`}>
                      {item.excluded ? 'Excluded' : 'Included'}
                    </span>
                  </div>
                ))}
              </div>

              {mp.effectiveFromDateStr && (
                <div className="text-[11px] text-slate-500 font-medium">
                  Effective Cycle Start: <strong>{mp.effectiveFromDateStr}</strong>
                </div>
              )}

              {mp.pendingRequest && (
                <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 text-[11px] text-amber-800 dark:text-amber-200 flex items-start gap-1.5">
                  <AlertCircle size={14} className="shrink-0 mt-0.5" />
                  <span>
                    Change request ({mp.pendingRequest.requestedPreferences?.workloadPercent || 100}%) awaiting mentor review.
                  </span>
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={hasPendingChange}
              onClick={() => setShowChangeModal(true)}
              className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-black flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed"
            >
              <ArrowRightLeft size={14} />
              {hasPendingChange ? 'Change Request Pending Approval' : 'Request Preference Change'}
            </button>
          </div>
        </div>
      </div>

      {/* Request Preference Change Modal */}
      {showChangeModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleRequestPreferenceChange}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl max-w-md w-full p-6 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                <Sliders size={17} className="text-indigo-500" />
                Request Workload Preference Change
              </h3>
              <button
                type="button"
                onClick={() => setShowChangeModal(false)}
                className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] font-black uppercase tracking-wider text-slate-400">Select Weekly Workload %</label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {WORKLOAD_PERCENT_OPTIONS.map(pct => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => setDraftPrefs(prev => ({ ...prev, workloadPercent: pct }))}
                    className={`py-2 rounded-xl font-black border cursor-pointer ${
                      draftPrefs.workloadPercent === pct
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {pct}%
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-[10px] font-black uppercase tracking-wider text-slate-400">Workload Exclusions</label>
              {[
                { key: 'excludeSundayWorkload', label: 'No Sunday workload' },
                { key: 'excludeFestivalWorkload', label: 'No festival / public holiday workload' },
                { key: 'excludeDailyWfhWorkload', label: 'No daily WFH workload' }
              ].map(item => (
                <label key={item.key} className="flex items-center gap-2.5 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(draftPrefs[item.key])}
                    onChange={(e) => setDraftPrefs(prev => ({ ...prev, [item.key]: e.target.checked }))}
                    className="w-4 h-4 accent-indigo-600 cursor-pointer"
                  />
                  <span className="font-bold text-slate-700 dark:text-slate-200">{item.label}</span>
                </label>
              ))}
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-black uppercase tracking-wider text-slate-400">Reason (Optional)</label>
              <textarea
                rows={2}
                maxLength={300}
                value={changeReason}
                onChange={(e) => setChangeReason(e.target.value)}
                placeholder="Explain your preference update request..."
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowChangeModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingChange}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-black flex items-center gap-1.5 cursor-pointer"
              >
                {submittingChange && <Loader2 size={13} className="animate-spin" />}
                Submit for Approval
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default ClusterBWeeklyWorkloadSection;
