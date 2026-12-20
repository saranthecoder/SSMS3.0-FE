import { useState, useEffect, useCallback, useMemo } from 'react';
import axios from 'axios';
import Swal from 'sweetalert2';
import {
  Sparkles,
  BookOpen,
  Home,
  Sun,
  Sliders,
  AlertCircle,
  Loader2,
  X,
  Lock,
  CheckCircle2,
  Coins,
  Clock,
  Trophy
} from 'lucide-react';
import ClusterBadge from './ClusterBadge';
import { useAuth } from '../context/AuthContext';
import { getISTDateStr, resolveActiveSpecialDay, summarizeTodayTasksByCategory } from '../utils/taskFormatter';

const WORKLOAD_PERCENT_OPTIONS = [100, 75, 50, 25];

const CATEGORY_CONFIG = [
  { key: 'regular_classroom', label: 'Classroom', icon: BookOpen, cls: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800/60' },
  { key: 'daily_wfh', label: 'Daily WFH', icon: Home, cls: 'bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300 border-sky-200 dark:border-sky-800/60' },
  { key: 'sunday_workload', label: 'Sunday', icon: Sun, cls: 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300 border-amber-200 dark:border-amber-800/60' },
  { key: 'festival_holiday', label: 'Festival', icon: Sparkles, cls: 'bg-purple-50 text-purple-700 dark:bg-purple-950/50 dark:text-purple-300 border-purple-200 dark:border-purple-800/60' }
];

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

const BONUS_MILESTONE_META = [
  { milestone: 25, coins: 1000 },
  { milestone: 50, coins: 2000 },
  { milestone: 75, coins: 5000 },
  { milestone: 100, coins: 10000 }
];

const formatCountdownHM = (ms) => {
  if (!ms || ms <= 0) return 'Ended at 11:59 PM';
  const totalSec = Math.floor(ms / 1000);
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) return `${hrs}h ${mins}m left`;
  return `${mins}m ${String(secs).padStart(2, '0')}s left`;
};

const ClusterBWeeklyWorkloadSection = ({
  workloadCategoryFilter = 'all',
  onWorkloadCategoryFilterChange,
  taskStatusFilter = 'incomplete',
  onClusterBActiveChange,
  activeTasks = [],
  submissionByTaskId = null,
  nextScheduledFooter = null,
  tasksVersion = 0
}) => {
  const { socket, user, updateUser, refreshUser } = useAuth();
  const initialWeek = useMemo(() => getWeekBoundsIST(0), []);
  const weekStartDate = initialWeek.weekStartDate;
  const weekEndDate = initialWeek.weekEndDate;

  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);
  const [bonusData, setBonusData] = useState(null);
  const [claimingKey, setClaimingKey] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());

  const [showChangeModal, setShowChangeModal] = useState(false);
  const [draftPrefs, setDraftPrefs] = useState({
    workloadPercent: 100,
    excludeSundayWorkload: false,
    excludeFestivalWorkload: false,
    excludeDailyWfhWorkload: false
  });
  const [changeReason, setChangeReason] = useState('');
  const [submittingChange, setSubmittingChange] = useState(false);

  const fetchWeeklyWorkload = useCallback(async ({ forceRefresh = false } = {}) => {
    try {
      const cfg = forceRefresh ? { _forceRefresh: true } : {};
      const [weeklyRes, bonusRes] = await Promise.all([
        axios.get('/workload-publications/my-weekly-workload', {
          params: { weekStartDate, weekEndDate },
          ...cfg
        }),
        axios.get('/tasks/workload-bonus/today', cfg).catch(() => ({ data: null }))
      ]);
      setData(weeklyRes.data || null);
      if (bonusRes?.data?.bonus) {
        setBonusData(bonusRes.data.bonus);
      }
      if (bonusRes?.data?.autoClaimedYesterday?.totalAwarded > 0) {
        refreshUser?.();
        Swal.fire({
          toast: true,
          position: 'top-end',
          icon: 'success',
          title: `Auto-claimed +${bonusRes.data.autoClaimedYesterday.totalAwarded.toLocaleString()} yesterday workload bonus coins!`,
          showConfirmButton: false,
          timer: 4000,
          timerProgressBar: true
        });
      }
      const showsSummaryCard = Boolean(weeklyRes.data?.isClusterB || weeklyRes.data?.clusterTier === 'A');
      onClusterBActiveChange?.(showsSummaryCard);
      if (weeklyRes.data?.myWorkloadPreferences) {
        setDraftPrefs({
          workloadPercent: weeklyRes.data.myWorkloadPreferences.currentApprovedWorkloadPercent || 100,
          excludeSundayWorkload: Boolean(weeklyRes.data.myWorkloadPreferences.excludeSundayWorkload),
          excludeFestivalWorkload: Boolean(weeklyRes.data.myWorkloadPreferences.excludeFestivalWorkload),
          excludeDailyWfhWorkload: Boolean(weeklyRes.data.myWorkloadPreferences.excludeDailyWfhWorkload)
        });
      }
    } catch {
      setData(null);
      onClusterBActiveChange?.(false);
    } finally {
      setLoading(false);
    }
  }, [weekStartDate, weekEndDate, onClusterBActiveChange, refreshUser]);

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    fetchWeeklyWorkload();
  }, [fetchWeeklyWorkload, tasksVersion]);

  useEffect(() => {
    const sync = () => fetchWeeklyWorkload({ forceRefresh: true });
    window.addEventListener('ssms_test_cluster_updated', sync);
    return () => window.removeEventListener('ssms_test_cluster_updated', sync);
  }, [fetchWeeklyWorkload]);

  useEffect(() => {
    if (!socket) return;
    const sync = () => fetchWeeklyWorkload({ forceRefresh: true });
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

  const todayIST = getISTDateStr();
  const todaySummary = useMemo(
    () => summarizeTodayTasksByCategory(activeTasks, submissionByTaskId, todayIST),
    [activeTasks, submissionByTaskId, todayIST]
  );

  const metricKey = taskStatusFilter === 'completed'
    ? 'completed'
    : taskStatusFilter === 'all'
    ? 'allocated'
    : 'pending';

  useEffect(() => {
    if (!workloadCategoryFilter || workloadCategoryFilter === 'all') return;
    const countForSelected = todaySummary.categoryCounts?.[workloadCategoryFilter]?.[metricKey] || 0;
    if (countForSelected === 0) {
      onWorkloadCategoryFilterChange?.('all');
    }
  }, [todaySummary, metricKey, workloadCategoryFilter, onWorkloadCategoryFilterChange]);

  const isClusterB = Boolean(data?.isClusterB);
  const isClusterA = !isClusterB && data?.clusterTier === 'A';

  // Render for Cluster A and Cluster B; keep unassigned batches untouched
  if (loading || (!isClusterB && !isClusterA)) {
    return null;
  }

  const mw = data.myWeeklyWorkload || {};
  const mp = isClusterB ? (data.myWorkloadPreferences || {}) : {};
  const counts = todaySummary.categoryCounts;
  const totals = todaySummary.totals;
  const activeCategories = CATEGORY_CONFIG.filter(cat => (counts[cat.key]?.[metricKey] || 0) > 0);
  const totalForMetric = totals[metricKey] || 0;
  const activeExclusions = isClusterB
    ? [
        mp.excludeSundayWorkload && 'No Sunday',
        mp.excludeFestivalWorkload && 'No Festival',
        mp.excludeDailyWfhWorkload && 'No Daily WFH'
      ].filter(Boolean)
    : [];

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

  const hasPendingChange = isClusterB && (mp.preferenceStatus === 'Change Requested' || mp.preferenceStatus === 'Pending Approval');
  const approvedPct = isClusterB ? (mw.approvedWorkloadPercent || mp.currentApprovedWorkloadPercent || 100) : 100;
  const displayClusterName = isClusterB ? (data.cluster?.name || 'Cluster B') : todaySummary.cluster.name;
  const displayClusterColor = isClusterB ? 'emerald' : todaySummary.cluster.color;

  const activeSpecial = resolveActiveSpecialDay(
    bonusData ? { ...bonusData, specialDateStr: bonusData.dateStr } : null,
    todayIST
  );
  const isFestivalSpecial = activeSpecial.isFestival;
  const isSundaySpecial = activeSpecial.isSpecial;
  const specialMultiplier = activeSpecial.multiplier;

  const fallbackTrack = (trackKey, label, catKey, multiplier = 1) => {
    let total = 0;
    let completed = 0;
    if (trackKey === 'wfh' && isSundaySpecial) {
      for (const k of ['daily_wfh', 'sunday_workload', 'regular_classroom']) {
        total += counts[k]?.allocated || 0;
        completed += counts[k]?.completed || 0;
      }
    } else {
      const c = counts[catKey] || { allocated: 0, completed: 0, pending: 0 };
      total = c.allocated || 0;
      completed = c.completed || 0;
    }
    const percent = total > 0 ? Math.min(100, Math.round((completed / total) * 100)) : 0;
    return {
      track: trackKey,
      label,
      enabled: !(isSundaySpecial && trackKey === 'onsite'),
      multiplier,
      total,
      completed,
      pending: Math.max(0, total - completed),
      percent,
      unlockedCoins: 0,
      claimedCoins: 0,
      milestones: BONUS_MILESTONE_META.map(m => ({
        ...m,
        coins: m.coins * multiplier,
        status: 'locked',
        unlocked: false,
        claimed: false,
        expired: false
      }))
    };
  };

  const resolvedTracks = bonusData?.tracks || {
    onsite: fallbackTrack('onsite', 'Daily Onsite Work', 'regular_classroom', 1),
    wfh: fallbackTrack(
      'wfh',
      isFestivalSpecial
        ? 'Festival Special WFH Work'
        : isSundaySpecial
          ? 'Sunday Special WFH Work'
          : 'Daily WFH Work',
      'daily_wfh',
      isSundaySpecial ? specialMultiplier : 1
    )
  };
  const visibleTrackConfigs = isSundaySpecial
    ? [
        {
          key: 'wfh',
          data: resolvedTracks.wfh,
          icon: Sun,
          iconBoxCls: 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30',
          pctBadgeCls: 'text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/60 border-amber-200/80 dark:border-amber-700/60',
          barGradient: 'from-amber-500 via-orange-500 to-emerald-500'
        }
      ]
    : [
        {
          key: 'onsite',
          data: resolvedTracks.onsite,
          icon: BookOpen,
          iconBoxCls: 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/15',
          pctBadgeCls: 'text-indigo-600 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/60 border-indigo-200/70 dark:border-indigo-800/50',
          barGradient: 'from-indigo-600 to-violet-500'
        },
        {
          key: 'wfh',
          data: resolvedTracks.wfh,
          icon: Home,
          iconBoxCls: 'bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/15',
          pctBadgeCls: 'text-sky-700 dark:text-sky-300 bg-sky-50 dark:bg-sky-950/60 border-sky-200/70 dark:border-sky-800/50',
          barGradient: 'from-sky-500 to-emerald-500'
        }
      ];
  const totalUnlockedCoins = Number(bonusData?.totalUnlockedCoins || 0);
  const expiryMs = bonusData?.expiresAtIso ? new Date(bonusData.expiresAtIso).getTime() : 0;
  const remainingTodayMs = expiryMs ? Math.max(0, expiryMs - nowMs) : Number(bonusData?.msRemainingToday || 0);

  const handleClaimBonus = async (track = 'all', milestone = null) => {
    const key = milestone ? `${track}-${milestone}` : track;
    if (claimingKey) return;
    setClaimingKey(key);
    try {
      const res = await axios.post('/tasks/workload-bonus/claim', {
        track,
        ...(milestone !== null ? { milestone } : {})
      });
      if (res.data?.bonus) {
        setBonusData(res.data.bonus);
      }
      if (res.data?.coins !== undefined && user && updateUser) {
        updateUser({ ...user, coins: res.data.coins });
      }
      const awarded = Number(res.data?.totalAwarded || 0);
      if (awarded > 0) {
        Swal.fire({
          toast: true,
          position: 'top-end',
          icon: 'success',
          title: `+${awarded.toLocaleString()} SaRu Workload Bonus Coins Unlocked!`,
          showConfirmButton: false,
          timer: 3000,
          timerProgressBar: true
        });
      }
    } catch (err) {
      Swal.fire(
        'Cannot Claim Bonus',
        err.response?.data?.message || 'Complete the required % of today’s workload before 11:59 PM IST.',
        'info'
      );
      fetchWeeklyWorkload();
    } finally {
      setClaimingKey('');
    }
  };

  return (
    <div className="space-y-3">
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs overflow-hidden">
        {/* Clean Minimal Card Header */}
        <div className="px-4 sm:px-5 py-3 bg-slate-50/70 dark:bg-slate-950/35 border-b border-slate-200/70 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-600 dark:text-amber-400 shrink-0">
              <Trophy size={15} />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-black text-slate-800 dark:text-white tracking-tight">
                  SaRu Workload Bonus
                </h3>
                <ClusterBadge name={displayClusterName} color={displayClusterColor} size="xs" />
                {isSundaySpecial && (
                  <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider shadow-sm border ${
                    isFestivalSpecial
                      ? 'festival-shine-pill bg-gradient-to-r from-purple-600 via-fuchsia-500 to-amber-400 text-white border-amber-300/80'
                      : 'sunday-shine-pill bg-gradient-to-r from-amber-500 via-yellow-400 to-orange-500 text-slate-950 border-amber-300/80'
                  }`}>
                    <Sparkles size={10} />{' '}
                    {isFestivalSpecial
                      ? `Festival Special (${activeSpecial.festivalName}) • 3x Triple Bonus`
                      : 'Sunday Special • 2x Double Bonus'}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-0.5">
                <span>{approvedPct}% Daily Load</span>
                <span className="text-slate-300 dark:text-slate-600">•</span>
                <span className="inline-flex items-center gap-1">
                  <Clock size={10} className="text-amber-500" />
                  Ends 11:59 PM IST ({bonusData ? formatCountdownHM(remainingTodayMs) : 'Syncing...'} • Auto-claims at EOD)
                </span>
                {activeExclusions.length > 0 && (
                  <>
                    <span className="text-slate-300 dark:text-slate-600">•</span>
                    <span>{activeExclusions.join(', ')}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {activeCategories.length > 0 && (
              <div className="inline-flex items-center p-0.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80">
                {activeCategories.length > 1 && (
                  <button
                    type="button"
                    onClick={() => onWorkloadCategoryFilterChange?.('all')}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                      workloadCategoryFilter === 'all'
                        ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    All ({totalForMetric})
                  </button>
                )}
                {activeCategories.map(cat => {
                  const Icon = cat.icon;
                  const c = counts[cat.key] || {};
                  const selected = workloadCategoryFilter === cat.key;
                  const canToggle = activeCategories.length > 1 || selected;
                  return (
                    <button
                      key={cat.key}
                      type="button"
                      onClick={() => canToggle && onWorkloadCategoryFilterChange?.(selected ? 'all' : cat.key)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 transition-colors ${
                        canToggle ? 'cursor-pointer' : 'cursor-default'
                      } ${
                        selected
                          ? 'bg-indigo-600 text-white'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                      title={`${c.completed || 0} done, ${c.pending || 0} pending today`}
                    >
                      <Icon size={11} />
                      <span>{cat.label}</span>
                      <span className="font-black opacity-85">{c[metricKey] || 0}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {totalUnlockedCoins > 0 && (
              <button
                type="button"
                disabled={Boolean(claimingKey)}
                onClick={() => handleClaimBonus('all', null)}
                className="px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-amber-500 dark:hover:bg-amber-400 text-amber-300 dark:text-slate-950 text-[11px] font-black inline-flex items-center gap-1.5 shadow-sm transition-all cursor-pointer disabled:opacity-60"
              >
                {claimingKey === 'all' ? <Loader2 size={12} className="animate-spin" /> : <Coins size={12} className="text-amber-400 dark:text-slate-950" />}
                Claim +{totalUnlockedCoins.toLocaleString()} Coins
              </button>
            )}

            {isClusterB && (
              <button
                type="button"
                disabled={hasPendingChange}
                onClick={() => setShowChangeModal(true)}
                className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 text-slate-700 dark:text-slate-200 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed"
                title="Request workload percentage or exclusion preference change"
              >
                <Sliders size={12} className="text-indigo-500" />
                {hasPendingChange ? 'Change Pending' : 'Preferences'}
              </button>
            )}
          </div>
        </div>

        {/* Body: Tracker Panels (Sunday Special: Shining 2x WFH Only; Mon-Sat: Onsite + WFH) */}
        <div className="p-4 sm:p-5 space-y-3">
          <div className={`grid grid-cols-1 ${visibleTrackConfigs.length > 1 ? 'md:grid-cols-2' : ''} gap-3.5`}>
            {visibleTrackConfigs.map(({ key, data: tr, icon: TrackIcon, iconBoxCls, pctBadgeCls, barGradient }) => (
              <div
                key={key}
                className={`rounded-2xl border p-3.5 space-y-3 ${
                  isFestivalSpecial
                    ? 'festival-shine-card border-amber-300/85 dark:border-purple-400/55 bg-gradient-to-br from-purple-50/90 via-fuchsia-50/75 to-amber-50/60 dark:from-purple-950/45 dark:via-slate-900/90 dark:to-amber-950/30'
                    : isSundaySpecial
                    ? 'sunday-shine-card border-amber-300/95 dark:border-amber-500/50 bg-gradient-to-br from-amber-50/90 via-yellow-50/75 to-orange-50/60 dark:from-amber-950/35 dark:via-slate-900/90 dark:to-orange-950/25'
                    : 'border-slate-200/80 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950/30'
                }`}
              >
                <div className="flex items-center justify-between gap-2 relative z-10">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className={`w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 ${iconBoxCls}`}>
                      <TrackIcon size={14} />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 text-xs font-extrabold text-slate-800 dark:text-slate-100 leading-tight">
                        <span>{tr.label}</span>
                        {isSundaySpecial && (
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[9px] font-black uppercase shadow-2xs ${
                            isFestivalSpecial
                              ? 'festival-shine-pill bg-gradient-to-r from-purple-600 via-fuchsia-500 to-amber-400 text-white border-amber-300'
                              : 'sunday-shine-pill bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-500 text-slate-950 border-amber-300'
                          }`}>
                            <Sparkles size={9} /> {isFestivalSpecial ? '3x Triple Bonus' : '2x Double Bonus'}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                        {tr.completed} of {tr.total} completed today
                      </div>
                    </div>
                  </div>
                  <span className={`px-2.5 py-0.5 rounded-lg border text-xs font-black tabular-nums ${pctBadgeCls}`}>
                    {tr.percent}%
                  </span>
                </div>

                {/* Progress Bar with 25/50/75 Markers */}
                <div className="relative h-2 w-full rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full bg-gradient-to-r ${barGradient} transition-all duration-500`}
                    style={{ width: `${Math.min(100, Math.max(0, tr.percent))}%` }}
                  />
                  {[25, 50, 75].map(mark => (
                    <span
                      key={mark}
                      className="absolute top-0 bottom-0 w-px bg-white/60 dark:bg-slate-950/50"
                      style={{ left: `${mark}%` }}
                    />
                  ))}
                </div>

                {/* Refined 4-Step Milestone Pills */}
                <div className="grid grid-cols-4 gap-2">
                  {(tr.milestones || []).map(m => {
                    const btnKey = `${key}-${m.milestone}`;
                    if (m.status === 'claimed') {
                      return (
                        <div
                          key={m.milestone}
                          className="px-2 py-1.5 rounded-xl bg-emerald-50/90 dark:bg-emerald-950/35 border border-emerald-200/80 dark:border-emerald-800/50 text-emerald-700 dark:text-emerald-300 text-center"
                          title={`Claimed +${m.coins.toLocaleString()} coins`}
                        >
                          <div className="text-[10px] font-black flex items-center justify-center gap-1 tabular-nums">
                            <CheckCircle2 size={10} />
                            <span>{m.milestone}%</span>
                          </div>
                          <div className="text-[10px] font-bold opacity-85 tabular-nums">+{m.coins.toLocaleString()}</div>
                        </div>
                      );
                    }
                    if (m.status === 'unlocked') {
                      return (
                        <button
                          key={m.milestone}
                          type="button"
                          disabled={Boolean(claimingKey)}
                          onClick={() => handleClaimBonus(key, m.milestone)}
                          className="relative z-10 px-2 py-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 border border-emerald-300/80 text-white shadow-md shadow-emerald-500/30 hover:shadow-lg hover:-translate-y-0.5 text-center cursor-pointer transition-all disabled:opacity-60"
                          title={`Unlocked! Click to claim +${m.coins.toLocaleString()} coins`}
                        >
                          <div className="text-[10px] font-black flex items-center justify-center gap-1 tabular-nums">
                            {claimingKey === btnKey ? <Loader2 size={10} className="animate-spin" /> : <Coins size={10} className="text-yellow-200" />}
                            <span>{m.milestone}%</span>
                          </div>
                          <div className="text-[10px] font-black text-white tabular-nums">
                            Claim +{m.coins.toLocaleString()}
                          </div>
                        </button>
                      );
                    }
                    return (
                      <div
                        key={m.milestone}
                        className={`px-2 py-1.5 rounded-xl border text-center relative z-10 ${
                          isSundaySpecial
                            ? 'bg-gradient-to-b from-amber-50/90 to-yellow-50/70 dark:from-amber-950/35 dark:to-slate-900/75 border-amber-300/80 dark:border-amber-700/50 text-amber-700 dark:text-amber-300'
                            : 'bg-white dark:bg-slate-900/60 border-slate-200/80 dark:border-slate-800 text-slate-400 dark:text-slate-500'
                        }`}
                        title={m.expired ? 'Expired at 11:59 PM IST' : `Complete ${m.milestone}% of today's ${tr.label} to unlock +${m.coins.toLocaleString()} coins`}
                      >
                        <div className="text-[10px] font-bold flex items-center justify-center gap-1 tabular-nums">
                          {isSundaySpecial ? <Sparkles size={9} className="text-amber-500" /> : <Lock size={9} />}
                          <span>{m.milestone}%</span>
                        </div>
                        <div className={`text-[10px] tabular-nums ${isSundaySpecial ? 'font-black text-amber-800 dark:text-amber-200' : 'font-semibold'}`}>
                          {m.expired ? 'Expired' : `+${m.coins.toLocaleString()}`}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          {isClusterB && mp.pendingRequest && (
            <div className="px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 text-[11px] text-amber-800 dark:text-amber-200 flex items-center gap-1.5">
              <AlertCircle size={13} className="shrink-0" />
              <span>
                Preference update ({mp.pendingRequest.requestedPreferences?.workloadPercent || 100}%) awaiting mentor review.
              </span>
            </div>
          )}
        </div>

        {/* Merged Next Scheduled Work Footer (inside the same card) */}
        {nextScheduledFooter && (
          <div className="border-t border-slate-200/70 dark:border-slate-800 px-4 sm:px-5 py-3 bg-indigo-50/30 dark:bg-indigo-950/15">
            {nextScheduledFooter}
          </div>
        )}
      </div>

      {/* Request Preference Change Modal */}
      {isClusterB && showChangeModal && (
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
