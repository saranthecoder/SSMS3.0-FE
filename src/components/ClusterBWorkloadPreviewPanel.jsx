import { useState, useMemo } from 'react';
import {
  Sparkles,
  RefreshCw,
  CheckCircle2,
  Eye,
  BookOpen,
  Home,
  Sun,
  ShieldCheck,
  Search,
  Loader2,
  X,
  Link2,
  GitBranch,
  SlidersHorizontal,
  Send,
  AlertTriangle,
  History,
  Wrench,
  RotateCcw
} from 'lucide-react';
import ClusterBadge from './ClusterBadge';

const CATEGORY_LABELS = {
  regular_classroom: { label: 'Classroom', icon: BookOpen, cls: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/20' },
  daily_wfh: { label: 'Daily WFH', icon: Home, cls: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/20' },
  sunday_workload: { label: 'Sunday', icon: Sun, cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/20' },
  festival_holiday: { label: 'Festival / Holiday', icon: Sparkles, cls: 'bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/20' }
};

const DIFFICULTY_BADGE = {
  Foundation: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  Core: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300',
  Advanced: 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
};

const DEFAULT_ROUNDING_OPTIONS = [
  { key: 'ceil', label: 'Round Up (Ceiling)', formulaHint: 'Math.ceil(sourceCount × percent / 100)' },
  { key: 'round', label: 'Nearest Integer (Half-Up)', formulaHint: 'Math.round(sourceCount × percent / 100)' },
  { key: 'floor', label: 'Round Down (Floor)', formulaHint: 'Math.floor(sourceCount × percent / 100)' }
];

const ClusterBWorkloadPreviewPanel = ({
  publication,
  plan,
  diffPreview = null,
  latestRun = null,
  runHistory = [],
  roundingRules = DEFAULT_ROUNDING_OPTIONS,
  loadingPlan = false,
  recalculating = false,
  markingReviewed = false,
  allocating = false,
  retryingFailed = false,
  overriding = false,
  onRecalculate,
  onMarkReviewed,
  onApproveAndAllocate,
  onRetryFailed,
  onManualOverride
}) => {
  const [selectedRule, setSelectedRule] = useState(plan?.roundingRule || 'ceil');
  const [searchQuery, setSearchQuery] = useState('');
  const [percentFilter, setPercentFilter] = useState('all');
  const [inspectStudent, setInspectStudent] = useState(null);
  const [modalCategoryFilter, setModalCategoryFilter] = useState('all');

  const [applyFutureRemovals, setApplyFutureRemovals] = useState(false);
  const [showRunHistoryModal, setShowRunHistoryModal] = useState(false);
  const [overrideStudent, setOverrideStudent] = useState(null);
  const [overrideAction, setOverrideAction] = useState('add');
  const [overrideTaskId, setOverrideTaskId] = useState('');
  const [overrideReason, setOverrideReason] = useState('');

  const activeRule = selectedRule || plan?.roundingRule || 'ceil';
  const rulesList = roundingRules.length > 0 ? roundingRules : DEFAULT_ROUNDING_OPTIONS;
  const activeRuleMeta = rulesList.find(r => r.key === (plan?.roundingRule || activeRule)) || rulesList[0];

  const studentPlans = useMemo(() => (Array.isArray(plan?.studentPlans) ? plan.studentPlans : []), [plan]);

  const diffByStudentMap = useMemo(() => {
    const map = new Map();
    (diffPreview?.studentPreviews || []).forEach(dp => {
      map.set(String(dp.studentId), dp);
    });
    return map;
  }, [diffPreview]);

  const latestResultByStudentMap = useMemo(() => {
    const map = new Map();
    (latestRun?.studentResults || []).forEach(sr => {
      map.set(String(sr.studentId), sr);
    });
    return map;
  }, [latestRun]);

  const failedCount = useMemo(() => {
    if (!latestRun) return 0;
    return (latestRun.studentResults || []).filter(sr => sr.status === 'failed' || sr.status === 'partial').length;
  }, [latestRun]);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return studentPlans.filter(sp => {
      if (percentFilter !== 'all' && Number(sp.approvedPreferences?.workloadPercent) !== Number(percentFilter)) {
        return false;
      }
      if (!q) return true;
      return (
        String(sp.studentName || '').toLowerCase().includes(q) ||
        String(sp.rollNumber || '').toLowerCase().includes(q) ||
        String(sp.email || '').toLowerCase().includes(q)
      );
    });
  }, [studentPlans, searchQuery, percentFilter]);

  if (!publication) {
    return null;
  }

  const pubAllocStatus = publication.allocationStatus?.status || 'not_allocated';
  const pubSourceTasks = Array.isArray(publication.tasks) ? publication.tasks : [];

  const handleOpenOverrideModal = (sp) => {
    setOverrideStudent(sp);
    setOverrideAction('add');
    setOverrideTaskId(pubSourceTasks[0]?.taskId || '');
    setOverrideReason('');
  };

  const submitManualOverride = async (e) => {
    e.preventDefault();
    if (!overrideStudent || !overrideTaskId || !overrideReason.trim()) return;
    const ok = await onManualOverride?.({
      studentId: overrideStudent.studentId,
      action: overrideAction,
      taskId: overrideTaskId,
      reason: overrideReason.trim()
    });
    if (ok) {
      setOverrideStudent(null);
      setOverrideReason('');
    }
  };

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-indigo-200/80 dark:border-indigo-900/50 shadow-xs overflow-hidden">
      {/* Header */}
      <div className="px-4 py-3.5 bg-gradient-to-r from-indigo-600/10 via-purple-600/10 to-emerald-600/10 border-b border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-indigo-600 text-white text-[10px] font-black uppercase tracking-wider">
              <Sparkles size={11} /> SaRu AI Cluster B Engine
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-slate-900/5 dark:bg-white/10 text-slate-700 dark:text-slate-200 text-[10px] font-black">
              Source: Cluster A v{publication.version} ({publication.weekStartDate} → {publication.weekEndDate})
            </span>
            {pubAllocStatus === 'allocated' ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20 text-[10px] font-black">
                <CheckCircle2 size={11} /> Allocated to Students
              </span>
            ) : pubAllocStatus === 'partial_failure' ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/20 text-[10px] font-black">
                <AlertTriangle size={11} /> Partial Failure ({failedCount} Failed)
              </span>
            ) : pubAllocStatus === 'failed' ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/20 text-[10px] font-black">
                <AlertTriangle size={11} /> Allocation Failed
              </span>
            ) : plan && (
              <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black ${
                plan.reviewStatus === 'reviewed'
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20'
                  : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/20'
              }`}>
                <CheckCircle2 size={11} />
                {plan.reviewStatus === 'reviewed'
                  ? `Reviewed by ${plan.reviewedByName || 'Mentor'}`
                  : 'Pending Mentor Review (Pre-Allocation)'}
              </span>
            )}
          </div>
          <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
            Personalized Cluster B Workload Preview &amp; Allocation ({studentPlans.length} Approved Student{studentPlans.length === 1 ? '' : 's'})
          </h2>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Rounding Rule: <strong className="text-slate-700 dark:text-slate-200">{plan?.roundingRuleLabel || activeRuleMeta.label}</strong> ({activeRuleMeta.formulaHint}) &bull; Classroom tasks never excluded &bull; Preserves original Task IDs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="flex items-center gap-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5">
            <SlidersHorizontal size={13} className="text-indigo-500 shrink-0" />
            <select
              value={activeRule}
              onChange={(e) => setSelectedRule(e.target.value)}
              className="bg-transparent text-xs font-bold text-slate-800 dark:text-slate-100 outline-none cursor-pointer"
              title="Configurable Rounding Rule"
            >
              {rulesList.map(r => (
                <option key={r.key} value={r.key} className="dark:bg-slate-900">
                  {r.label}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            disabled={recalculating || loadingPlan}
            onClick={() => onRecalculate?.(activeRule)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
          >
            {recalculating ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />}
            Recalculate
          </button>

          {plan && plan.reviewStatus !== 'reviewed' && (
            <button
              type="button"
              disabled={markingReviewed || recalculating}
              onClick={() => onMarkReviewed?.()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 dark:bg-slate-700 hover:bg-slate-900 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
            >
              {markingReviewed ? <Loader2 size={13} className="animate-spin" /> : <ShieldCheck size={13} />}
              Mark Reviewed
            </button>
          )}

          {plan && studentPlans.length > 0 && (
            <button
              type="button"
              disabled={allocating || recalculating || loadingPlan}
              onClick={() => onApproveAndAllocate?.({
                confirmDiff: Boolean(diffPreview?.requiresDiffApproval),
                applyFutureRemovals: Boolean(applyFutureRemovals && diffPreview?.hasFutureRemovals),
                diffPreview
              })}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-black shadow-md shadow-emerald-600/20 cursor-pointer"
            >
              {allocating ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
              {diffPreview?.isRepublishDiff
                ? 'Approve Diff & Allocate'
                : 'Approve & Allocate Tasks'}
            </button>
          )}

          {failedCount > 0 && (
            <button
              type="button"
              disabled={retryingFailed || allocating}
              onClick={() => onRetryFailed?.({ applyFutureRemovals })}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-xs font-black cursor-pointer"
            >
              {retryingFailed ? <Loader2 size={13} className="animate-spin" /> : <RotateCcw size={13} />}
              Retry Failed ({failedCount})
            </button>
          )}

          {runHistory.length > 0 && (
            <button
              type="button"
              onClick={() => setShowRunHistoryModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
            >
              <History size={13} /> History ({runHistory.length})
            </button>
          )}
        </div>
      </div>

      {loadingPlan ? (
        <div className="p-10 flex items-center justify-center gap-2 text-xs font-bold text-slate-500">
          <Loader2 size={18} className="animate-spin text-indigo-500" />
          Calculating personalized Cluster B workloads &amp; allocation preview...
        </div>
      ) : !plan ? (
        <div className="p-8 text-center text-xs text-slate-500 space-y-2">
          <p className="font-bold text-slate-700 dark:text-slate-300">No Cluster B calculation generated for v{publication.version} yet.</p>
          <button
            type="button"
            onClick={() => onRecalculate?.(activeRule)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 text-white font-bold cursor-pointer"
          >
            <Sparkles size={14} /> Run SaRu AI Workload Calculation
          </button>
        </div>
      ) : (
        <div className="p-4 space-y-4">
          {/* Phase 7 Difference Preview Banner when republishing/updating a week that already has active allocations */}
          {diffPreview?.isRepublishDiff && (
            <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300/70 dark:border-amber-800/60 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-black text-amber-900 dark:text-amber-200">
                  <AlertTriangle size={15} className="text-amber-600 shrink-0" />
                  Difference Preview Active — Prior Published Tasks Preserved
                </div>
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                  <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                    +{diffPreview.totals?.toAdd || 0} New Additions
                  </span>
                  <span className="px-2 py-0.5 rounded bg-slate-900/5 dark:bg-white/10 text-slate-700 dark:text-slate-200">
                    {diffPreview.totals?.alreadyAllocatedUnchanged || 0} Already Active
                  </span>
                  <span className="px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-700 dark:text-indigo-300">
                    {diffPreview.totals?.protectedExisting || 0} Protected (Submitted/Released)
                  </span>
                  <span className="px-2 py-0.5 rounded bg-rose-500/15 text-rose-700 dark:text-rose-300">
                    {diffPreview.totals?.futureRemovable || 0} Future Removable
                  </span>
                </div>
              </div>
              {diffPreview.hasFutureRemovals && (
                <label className="flex items-center gap-2 text-[11px] font-semibold text-amber-800 dark:text-amber-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={applyFutureRemovals}
                    onChange={(e) => setApplyFutureRemovals(e.target.checked)}
                    className="w-3.5 h-3.5 accent-amber-600 cursor-pointer"
                  />
                  Approve removal of {diffPreview.totals?.futureRemovable} unstarted future allocation(s) omitted from v{publication.version} (already submitted &amp; released tasks are never overwritten).
                </label>
              )}
            </div>
          )}

          {/* Last Allocation Run Status Strip */}
          {latestRun && (
            <div className={`p-3 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2 ${
              latestRun.overallStatus === 'completed'
                ? 'bg-emerald-50/70 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-900/50 text-emerald-900 dark:text-emerald-200'
                : 'bg-amber-50/80 dark:bg-amber-950/25 border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200'
            }`}>
              <div className="font-bold flex items-center gap-2">
                {latestRun.overallStatus === 'completed' ? <CheckCircle2 size={14} className="text-emerald-600" /> : <AlertTriangle size={14} className="text-amber-600" />}
                <span>
                  Last Run ({latestRun.runType.replace('_', ' ')}): <strong>{latestRun.succeededStudents}/{latestRun.totalTargetedStudents}</strong> student(s) allocated &bull; {latestRun.totalTasksAllocated} task link(s) written &bull; {latestRun.notificationsSent} notification(s) sent
                </span>
              </div>
              <span className="text-[11px] font-semibold opacity-80">
                By {latestRun.approvedByName}
              </span>
            </div>
          )}

          {/* Source vs Aggregate Stats */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
            <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
              <div className="text-[10px] font-black uppercase text-slate-400">Cluster A Pool</div>
              <div className="text-base font-black text-slate-900 dark:text-white">{plan.sourceSummary?.total || 0}</div>
              <div className="text-[10px] text-slate-500">
                C:{plan.sourceSummary?.regular_classroom || 0} W:{plan.sourceSummary?.daily_wfh || 0} S:{plan.sourceSummary?.sunday_workload || 0} F:{plan.sourceSummary?.festival_holiday || 0}
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
              <div className="text-[10px] font-black uppercase text-slate-400">Cluster B Students</div>
              <div className="text-base font-black text-indigo-600 dark:text-indigo-400">{plan.summaryStats?.totalClusterBStudents || 0}</div>
              <div className="text-[10px] text-slate-500">{plan.summaryStats?.totalTasksAssignedAcrossStudents || 0} task refs</div>
            </div>
            {[100, 75, 50, 25].map(pct => (
              <div key={pct} className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <div className="text-[10px] font-black uppercase text-slate-400">{pct}% Tier</div>
                <div className="text-base font-black text-slate-900 dark:text-white">
                  {plan.summaryStats?.percentBreakdown?.[pct] || 0}
                </div>
                <div className="text-[10px] text-slate-500">students</div>
              </div>
            ))}
            <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
              <div className="text-[10px] font-black uppercase text-slate-400">Exclusions</div>
              <div className="text-[10px] font-bold text-slate-700 dark:text-slate-200 mt-0.5 space-y-0.5">
                <div>No Sun: {plan.summaryStats?.exclusionCounts?.noSunday || 0}</div>
                <div>No Fest: {plan.summaryStats?.exclusionCounts?.noFestival || 0}</div>
                <div>No WFH: {plan.summaryStats?.exclusionCounts?.noDailyWfh || 0}</div>
              </div>
            </div>
          </div>

          {/* Search & Percentage Filter */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="relative flex-1 max-w-sm">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search student name or roll number..."
                className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {['all', 100, 75, 50, 25].map(val => (
                <button
                  key={String(val)}
                  type="button"
                  onClick={() => setPercentFilter(String(val))}
                  className={`px-2.5 py-1 rounded-xl text-[11px] font-bold cursor-pointer ${
                    percentFilter === String(val)
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {val === 'all' ? 'All Tiers' : `${val}%`}
                </button>
              ))}
            </div>
          </div>

          {/* Student Workload Preview & Allocation Table */}
          <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-[10px] font-black uppercase tracking-wider text-slate-500">
                  <th className="py-2.5 px-3">Student</th>
                  <th className="py-2.5 px-3">Approved Tier &amp; Exclusions</th>
                  <th className="py-2.5 px-3 text-center">Class</th>
                  <th className="py-2.5 px-3 text-center">WFH</th>
                  <th className="py-2.5 px-3 text-center">Sun</th>
                  <th className="py-2.5 px-3 text-center">Fest</th>
                  <th className="py-2.5 px-3 text-center">Total</th>
                  <th className="py-2.5 px-3 text-center">Allocation State</th>
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {filteredStudents.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-10 text-center text-slate-400">
                      {studentPlans.length === 0
                        ? 'No approved Cluster B students found in this batch yet.'
                        : 'No Cluster B students match your current search/filter.'}
                    </td>
                  </tr>
                ) : (
                  filteredStudents.map(sp => {
                    const sIdStr = String(sp.studentId);
                    const prefs = sp.approvedPreferences || {};
                    const counts = sp.counts || {};
                    const dp = diffByStudentMap.get(sIdStr);
                    const sr = latestResultByStudentMap.get(sIdStr);

                    return (
                      <tr key={sIdStr} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/30">
                        <td className="py-2.5 px-3">
                          <div className="font-extrabold text-slate-900 dark:text-white">{sp.studentName}</div>
                          <div className="text-[10px] text-slate-400 flex items-center gap-1.5 mt-0.5">
                            <span>{sp.rollNumber || sp.email || '—'}</span>
                            <ClusterBadge name={sp.clusterName || 'Cluster B'} color="emerald" />
                          </div>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="flex flex-wrap items-center gap-1">
                            <span className="px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 font-black text-[10px]">
                              {prefs.workloadPercent}%
                            </span>
                            {prefs.excludeDailyWfhWorkload && (
                              <span className="px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-700 dark:text-rose-300 font-bold text-[10px]">
                                No WFH
                              </span>
                            )}
                            {prefs.excludeSundayWorkload && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 font-bold text-[10px]">
                                No Sun
                              </span>
                            )}
                            {prefs.excludeFestivalWorkload && (
                              <span className="px-1.5 py-0.5 rounded bg-purple-500/15 text-purple-700 dark:text-purple-300 font-bold text-[10px]">
                                No Fest
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-center font-black text-indigo-700 dark:text-indigo-300">
                          {counts.classroomCount ?? 0}
                        </td>
                        <td className="py-2.5 px-3 text-center font-black">
                          {prefs.excludeDailyWfhWorkload ? (
                            <span className="text-[10px] font-bold text-rose-500">0</span>
                          ) : (
                            <span className="text-sky-700 dark:text-sky-300">{counts.wfhCount ?? 0}</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-center font-black">
                          {prefs.excludeSundayWorkload ? (
                            <span className="text-[10px] font-bold text-amber-600">0</span>
                          ) : (
                            <span className="text-amber-700 dark:text-amber-300">{counts.sundayCount ?? 0}</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-center font-black">
                          {prefs.excludeFestivalWorkload ? (
                            <span className="text-[10px] font-bold text-purple-600">0</span>
                          ) : (
                            <span className="text-purple-700 dark:text-purple-300">{counts.festivalCount ?? 0}</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <span className="px-2 py-0.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-black">
                            {counts.totalCount ?? 0}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          {sr?.status === 'failed' ? (
                            <span className="px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-700 dark:text-rose-300 font-black text-[10px]" title={sr.errorMessage}>
                              Failed ({sr.errorMessage || 'Error'})
                            </span>
                          ) : dp ? (
                            <div className="text-[10px] font-bold space-y-0.5">
                              {dp.toAddCount > 0 && <div className="text-emerald-600 dark:text-emerald-400">+{dp.toAddCount} pending</div>}
                              {dp.unchangedCount > 0 && <div className="text-slate-500">{dp.unchangedCount} active</div>}
                              {dp.protectedCount > 0 && <div className="text-indigo-500">{dp.protectedCount} protected</div>}
                            </div>
                          ) : (
                            <span className="text-[10px] text-slate-400">Ready</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <div className="inline-flex items-center gap-1.5 justify-end">
                            <button
                              type="button"
                              onClick={() => {
                                setModalCategoryFilter('all');
                                setInspectStudent(sp);
                              }}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 hover:bg-indigo-100 text-indigo-700 dark:text-indigo-300 font-bold cursor-pointer"
                            >
                              <Eye size={12} /> Tasks
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenOverrideModal(sp)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-200 font-bold cursor-pointer"
                              title="Manual Mentor Override with Reason"
                            >
                              <Wrench size={12} /> Override
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Inspect Student Selected Task References Modal */}
      {inspectStudent && (
        <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <Sparkles size={17} className="text-indigo-500" />
                  {inspectStudent.studentName} ({inspectStudent.rollNumber || 'Cluster B'}) — Selected Workload Preview
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {inspectStudent.saruAiInsights?.schedulingSuggestion || ''} &bull; Rounding: {plan?.roundingRuleLabel}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectStudent(null)}
                className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="px-6 py-3 bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { key: 'all', label: `All (${inspectStudent.selectedTasks?.length || 0})` },
                  { key: 'regular_classroom', label: `Classroom (${inspectStudent.counts?.classroomCount || 0})` },
                  { key: 'daily_wfh', label: `Daily WFH (${inspectStudent.counts?.wfhCount || 0})` },
                  { key: 'sunday_workload', label: `Sunday (${inspectStudent.counts?.sundayCount || 0})` },
                  { key: 'festival_holiday', label: `Festival (${inspectStudent.counts?.festivalCount || 0})` }
                ].map(tab => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setModalCategoryFilter(tab.key)}
                    className={`px-2.5 py-1 rounded-xl font-bold cursor-pointer ${
                      modalCategoryFilter === tab.key
                        ? 'bg-indigo-600 text-white'
                        : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                Original task IDs, due dates &amp; criteria preserved 100%
              </span>
            </div>

            <div className="p-5 overflow-y-auto space-y-2.5 text-xs">
              {(inspectStudent.selectedTasks || [])
                .filter(t => modalCategoryFilter === 'all' || t.workloadCategory === modalCategoryFilter)
                .map((task, idx) => {
                  const catMeta = CATEGORY_LABELS[task.workloadCategory] || CATEGORY_LABELS.regular_classroom;
                  const diffCls = DIFFICULTY_BADGE[task.difficultyTier] || DIFFICULTY_BADGE.Core;
                  return (
                    <div
                      key={`${task.taskId}_${idx}`}
                      className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="font-extrabold text-slate-900 dark:text-white flex flex-wrap items-center gap-2">
                          <span>{idx + 1}. {task.allocatedTitle || task.title}</span>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${catMeta.cls}`}>
                            {catMeta.label}
                          </span>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${diffCls}`}>
                            {task.difficultyTier}
                          </span>
                        </div>
                        <div className="text-[11px] font-bold text-slate-500 text-right">
                          <div>{task.taskCategory} &bull; {task.maxMarks} Marks &bull; {task.effectiveDateStr || 'Scheduled'}</div>
                          {task.scheduleSlotLabel && (
                            <div className="text-[10px] font-black text-indigo-600 dark:text-indigo-400 mt-0.5">
                              {task.scheduleSlotLabel}
                            </div>
                          )}
                        </div>
                      </div>

                      {task.description && (
                        <p className="text-[11px] text-slate-600 dark:text-slate-300 whitespace-pre-line">
                          {task.description}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center gap-3 text-[10px] text-slate-500">
                        <span className="font-bold text-indigo-600 dark:text-indigo-400">
                          Objective: {task.learningObjective}
                        </span>
                        {task.prerequisiteTitle && (
                          <span className="inline-flex items-center gap-1 font-bold text-amber-600 dark:text-amber-400">
                            <GitBranch size={11} /> Follows: {task.prerequisiteTitle}
                          </span>
                        )}
                        {Array.isArray(task.requiredLinks) && task.requiredLinks.length > 0 && (
                          <span className="inline-flex items-center gap-1 font-bold text-emerald-600 dark:text-emerald-400">
                            <Link2 size={11} /> Criteria Links: {task.requiredLinks.map(l => l.label).join(', ')}
                          </span>
                        )}
                      </div>

                      {task.selectionReason && (
                        <div className="text-[10px] font-semibold text-slate-400 italic">
                          {task.selectionReason}
                        </div>
                      )}
                    </div>
                  );
                })}
            </div>
          </div>
        </div>
      )}

      {/* Manual Mentor Override Modal */}
      {overrideStudent && (
        <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={submitManualOverride}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl max-w-lg w-full p-6 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                <Wrench size={17} className="text-indigo-500" />
                Manual Mentor Override — {overrideStudent.studentName}
              </h3>
              <button
                type="button"
                onClick={() => setOverrideStudent(null)}
                className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {['add', 'remove'].map(act => (
                <button
                  key={act}
                  type="button"
                  onClick={() => setOverrideAction(act)}
                  className={`py-2 rounded-xl font-black uppercase tracking-wider cursor-pointer ${
                    overrideAction === act
                      ? (act === 'add' ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white')
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {act === 'add' ? 'Add Original Task' : 'Remove Unsubmitted Task'}
                </button>
              ))}
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                Select Published Task (Preserves Original Task ID &amp; Schedule)
              </label>
              <select
                required
                value={overrideTaskId}
                onChange={(e) => setOverrideTaskId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-bold"
              >
                {pubSourceTasks.map((pt, i) => (
                  <option key={`${pt.taskId}_${i}`} value={pt.taskId}>
                    {pt.title} ({pt.workloadCategory})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                Mandatory Override Reason
              </label>
              <textarea
                required
                rows={3}
                maxLength={300}
                value={overrideReason}
                onChange={(e) => setOverrideReason(e.target.value)}
                placeholder="Explain why this manual assignment / removal is needed..."
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setOverrideStudent(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={overriding || !overrideReason.trim() || !overrideTaskId}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-black flex items-center gap-1.5 cursor-pointer"
              >
                {overriding && <Loader2 size={13} className="animate-spin" />}
                Apply Manual Override
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Allocation Run History & Errors Modal */}
      {showRunHistoryModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl max-w-3xl w-full max-h-[88vh] flex flex-col overflow-hidden text-xs">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                <History size={17} className="text-indigo-500" />
                Cluster B Allocation Run History ({runHistory.length})
              </h3>
              <button
                type="button"
                onClick={() => setShowRunHistoryModal(false)}
                className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-3">
              {runHistory.map(run => (
                <div key={run._id} className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-black text-slate-900 dark:text-white">
                      {run.runType.replace('_', ' ').toUpperCase()} &bull; Pub v{run.publicationVersion}
                    </div>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                      run.overallStatus === 'completed'
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : run.overallStatus === 'partial_failure'
                        ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                        : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                    }`}>
                      {run.overallStatus}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Succeeded: <strong>{run.succeededStudents}</strong> &bull; Failed: <strong>{run.failedStudents}</strong> &bull; Tasks Allocated: <strong>{run.totalTasksAllocated}</strong> &bull; Notified: <strong>{run.notificationsSent}</strong> &bull; Approved By: {run.approvedByName}
                  </div>
                  {run.approvalNote && (
                    <div className="text-[11px] italic text-slate-600 dark:text-slate-300">Note: {run.approvalNote}</div>
                  )}
                  {Array.isArray(run.errors) && run.errors.length > 0 && (
                    <div className="p-2 rounded-xl bg-rose-500/10 text-rose-700 dark:text-rose-300 text-[10px] space-y-0.5">
                      {run.errors.map((err, i) => (
                        <div key={i}>&bull; {err.studentName || 'Student'}: {err.message}</div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ClusterBWorkloadPreviewPanel;
