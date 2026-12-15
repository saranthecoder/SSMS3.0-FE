import { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import Swal from 'sweetalert2';
import {
  CalendarRange,
  Layers,
  CheckCircle2,
  Clock,
  BookOpen,
  Home,
  Sun,
  Sparkles,
  Plus,
  FileSpreadsheet,
  RefreshCw,
  Send,
  History,
  Eye,
  ShieldCheck,
  Loader2,
  X,
  Lock
} from 'lucide-react';
import SkeletonLoader from '../../components/SkeletonLoader';
import ClusterBadge from '../../components/ClusterBadge';
import ClusterBWorkloadPreviewPanel from '../../components/ClusterBWorkloadPreviewPanel';
import { useGlobalBatch } from '../../context/GlobalBatchContext';
import { useAuth } from '../../context/AuthContext';

const CATEGORY_META = [
  {
    key: 'regular_classroom',
    label: 'Regular Classroom Workload',
    short: 'Classroom',
    icon: BookOpen,
    badgeClass: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/20'
  },
  {
    key: 'daily_wfh',
    label: 'Daily WFH Workload',
    short: 'Daily WFH',
    icon: Home,
    badgeClass: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/20'
  },
  {
    key: 'sunday_workload',
    label: 'Sunday Workload',
    short: 'Sunday',
    icon: Sun,
    badgeClass: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/20'
  },
  {
    key: 'festival_holiday',
    label: 'Festival / Public Holiday Workload',
    short: 'Festival / Holiday',
    icon: Sparkles,
    badgeClass: 'bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/20'
  }
];

const CATEGORY_MAP = Object.fromEntries(CATEGORY_META.map(c => [c.key, c]));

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
  const day = istRef.getDay(); // 0=Sun..6=Sat
  const diffToMon = day === 0 ? -6 : (1 - day);
  const monMs = baseMs + diffToMon * 24 * 60 * 60 * 1000;
  const sunMs = monMs + 6 * 24 * 60 * 60 * 1000;
  return {
    weekStartDate: getISTDateStr(new Date(monMs)),
    weekEndDate: getISTDateStr(new Date(sunMs))
  };
};

const formatDateTimeIST = (val) => {
  if (!val) return '—';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return String(val);
  return d.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
};

const WeeklyWorkloadPublication = () => {
  const navigate = useNavigate();
  const { socket } = useAuth();
  const { selectedBatchId } = useGlobalBatch();

  const initialBounds = useMemo(() => getWeekBoundsIST(0), []);
  const [batches, setBatches] = useState([]);
  const [batchId, setBatchId] = useState(selectedBatchId && selectedBatchId !== 'all' ? selectedBatchId : '');
  const [weekStartDate, setWeekStartDate] = useState(initialBounds.weekStartDate);
  const [weekEndDate, setWeekEndDate] = useState(initialBounds.weekEndDate);
  const [weekLabel, setWeekLabel] = useState('');
  const [changeSummary, setChangeSummary] = useState('');

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [publishing, setPublishing] = useState(false);

  const [previewData, setPreviewData] = useState(null);
  const [taskSelections, setTaskSelections] = useState({}); // { [taskId]: { included: boolean, workloadCategory: string } }
  const [allBatchPublications, setAllBatchPublications] = useState([]);
  const [inspectPublication, setInspectPublication] = useState(null);

  const [roundingRule, setRoundingRule] = useState('ceil');
  const [activePreviewPublication, setActivePreviewPublication] = useState(null);
  const [clusterBPlan, setClusterBPlan] = useState(null);
  const [diffPreview, setDiffPreview] = useState(null);
  const [latestRun, setLatestRun] = useState(null);
  const [runHistory, setRunHistory] = useState([]);
  const [loadingClusterBPlan, setLoadingClusterBPlan] = useState(false);
  const [recalculatingClusterB, setRecalculatingClusterB] = useState(false);
  const [markingReviewedClusterB, setMarkingReviewedClusterB] = useState(false);
  const [allocatingClusterB, setAllocatingClusterB] = useState(false);
  const [retryingFailedClusterB, setRetryingFailedClusterB] = useState(false);
  const [overridingClusterB, setOverridingClusterB] = useState(false);

  useEffect(() => {
    axios.get('/batches')
      .then(res => {
        const list = Array.isArray(res.data) ? res.data : [];
        setBatches(list);
        if (!batchId) {
          const preferred = selectedBatchId && selectedBatchId !== 'all' && list.some(b => b._id === selectedBatchId)
            ? selectedBatchId
            : (list[0]?._id || '');
          if (preferred) setBatchId(preferred);
        }
      })
      .catch(() => setBatches([]));
  }, [selectedBatchId]);

  const fetchPreviewAndHistory = useCallback(async (isBg = false) => {
    if (!batchId || !weekStartDate || !weekEndDate) {
      setLoading(false);
      return;
    }
    try {
      if (isBg) setRefreshing(true);
      else setLoading(true);

      const [prevRes, histRes] = await Promise.all([
        axios.get('/workload-publications/preview', {
          params: { batchId, weekStartDate, weekEndDate }
        }),
        axios.get('/workload-publications', {
          params: { batchId }
        })
      ]);

      const data = prevRes.data;
      setPreviewData(data);
      setActivePreviewPublication(data?.latestPublication || null);
      setClusterBPlan(data?.latestClusterBPlan || null);
      if (data?.latestClusterBPlan?.roundingRule) {
        setRoundingRule(data.latestClusterBPlan.roundingRule);
      }
      if (data?.latestPublication?._id) {
        axios.get(`/workload-publications/${data.latestPublication._id}/allocation-preview`)
          .then(allocRes => {
            setDiffPreview(allocRes.data?.diffPreview || null);
            setLatestRun(allocRes.data?.latestRun || null);
            setRunHistory(Array.isArray(allocRes.data?.runHistory) ? allocRes.data.runHistory : []);
          })
          .catch(() => {});
      } else {
        setDiffPreview(null);
        setLatestRun(null);
        setRunHistory([]);
      }
      const nextSelections = {};
      (data?.tasks || []).forEach(t => {
        nextSelections[t._id] = {
          included: true,
          workloadCategory: t.workloadCategory || 'regular_classroom'
        };
      });
      setTaskSelections(nextSelections);
      setAllBatchPublications(Array.isArray(histRes.data?.publications) ? histRes.data.publications : []);
    } catch (err) {
      Swal.fire('Preview Error', err.response?.data?.message || 'Could not load weekly Cluster A workload.', 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [batchId, weekStartDate, weekEndDate]);

  useEffect(() => {
    fetchPreviewAndHistory(false);
  }, [fetchPreviewAndHistory]);

  useEffect(() => {
    if (!socket) return;
    const sync = () => fetchPreviewAndHistory(true);
    socket.on('weekly_workload_published', sync);
    return () => socket.off('weekly_workload_published', sync);
  }, [socket, fetchPreviewAndHistory]);

  const applyWeekPreset = (offset) => {
    const b = getWeekBoundsIST(offset);
    setWeekStartDate(b.weekStartDate);
    setWeekEndDate(b.weekEndDate);
  };

  const toggleIncludeTask = (taskId) => {
    setTaskSelections(prev => ({
      ...prev,
      [taskId]: {
        ...(prev[taskId] || { workloadCategory: 'regular_classroom' }),
        included: !prev[taskId]?.included
      }
    }));
  };

  const updateTaskWorkloadCategory = (taskId, workloadCategory) => {
    setTaskSelections(prev => ({
      ...prev,
      [taskId]: {
        ...(prev[taskId] || { included: true }),
        included: true,
        workloadCategory
      }
    }));
  };

  const reviewSummary = useMemo(() => {
    const counts = {
      regular_classroom: 0,
      daily_wfh: 0,
      sunday_workload: 0,
      festival_holiday: 0
    };
    const includedEntries = [];
    (previewData?.tasks || []).forEach(t => {
      const sel = taskSelections[t._id];
      if (sel?.included) {
        const cat = sel.workloadCategory || 'regular_classroom';
        counts[cat] = (counts[cat] || 0) + 1;
        includedEntries.push({ taskId: t._id, workloadCategory: cat });
      }
    });
    return { counts, includedEntries, totalTaskCount: includedEntries.length };
  }, [previewData, taskSelections]);

  const latestPubForWeek = previewData?.latestPublication || null;
  const nextVersionNumber = latestPubForWeek ? Number(latestPubForWeek.version || 1) + 1 : 1;

  const handlePublishWorkload = async () => {
    if (!batchId || reviewSummary.totalTaskCount === 0) {
      return Swal.fire('No Tasks Selected', 'Include at least one Cluster A / common batch task for this week before publishing.', 'info');
    }
    if (latestPubForWeek && !changeSummary.trim()) {
      const ask = await Swal.fire({
        title: `Publish New Controlled Version (v${nextVersionNumber})?`,
        text: `v${latestPubForWeek.version} is already published for this week. Publishing v${nextVersionNumber} will preserve v${latestPubForWeek.version} in history and queue Cluster B workload calculation.`,
        input: 'text',
        inputPlaceholder: 'Enter brief change note (optional)...',
        icon: 'question',
        showCancelButton: true,
        confirmButtonColor: '#4f46e5',
        confirmButtonText: `Publish v${nextVersionNumber}`
      });
      if (!ask.isConfirmed) return;
      await executePublish(ask.value || '');
      return;
    }

    const confirm = await Swal.fire({
      title: `Publish Cluster A Weekly Workload (v${nextVersionNumber})?`,
      html: `<p style="font-size:12px;color:#64748b;">
        Week: <b>${weekStartDate} → ${weekEndDate}</b><br/>
        Total Tasks: <b>${reviewSummary.totalTaskCount}</b> (Classroom: ${reviewSummary.counts.regular_classroom}, WFH: ${reviewSummary.counts.daily_wfh}, Sunday: ${reviewSummary.counts.sunday_workload}, Festival: ${reviewSummary.counts.festival_holiday})<br/><br/>
        Existing Cluster A tasks will NOT be duplicated or modified. After successful publication, Cluster B workload generation workflow will be queued.
      </p>`,
      icon: 'question',
      showCancelButton: true,
      confirmButtonColor: '#10b981',
      confirmButtonText: `Confirm & Publish v${nextVersionNumber}`
    });
    if (!confirm.isConfirmed) return;
    await executePublish(changeSummary);
  };

  const executePublish = async (noteText) => {
    setPublishing(true);
    try {
      const { data } = await axios.post('/workload-publications/publish', {
        batchId,
        weekStartDate,
        weekEndDate,
        weekLabel: weekLabel.trim(),
        taskEntries: reviewSummary.includedEntries,
        changeSummary: String(noteText || '').trim(),
        roundingRule
      });
      setChangeSummary('');
      if (data?.publication) setActivePreviewPublication(data.publication);
      if (data?.clusterBPlan) setClusterBPlan(data.clusterBPlan);
      await fetchPreviewAndHistory(true);
      Swal.fire({
        icon: 'success',
        title: `Published v${data?.publication?.version || nextVersionNumber}!`,
        text: data?.message || 'Cluster A weekly workload published and Cluster B preview calculated.',
        confirmButtonColor: '#10b981'
      });
    } catch (err) {
      Swal.fire('Publication Failed', err.response?.data?.message || 'Could not publish weekly workload.', 'error');
    } finally {
      setPublishing(false);
    }
  };

  const handleLoadClusterBPreview = async (pubDoc) => {
    if (!pubDoc?._id) return;
    setActivePreviewPublication(pubDoc);
    setLoadingClusterBPlan(true);
    try {
      const [{ data }, allocRes] = await Promise.all([
        axios.get(`/workload-publications/${pubDoc._id}/cluster-b-preview`),
        axios.get(`/workload-publications/${pubDoc._id}/allocation-preview`)
      ]);
      setClusterBPlan(data?.plan || null);
      if (data?.plan?.roundingRule) setRoundingRule(data.plan.roundingRule);
      setDiffPreview(allocRes.data?.diffPreview || null);
      setLatestRun(allocRes.data?.latestRun || null);
      setRunHistory(Array.isArray(allocRes.data?.runHistory) ? allocRes.data.runHistory : []);
    } catch (err) {
      Swal.fire('Preview Error', err.response?.data?.message || 'Could not load Cluster B calculation preview.', 'error');
    } finally {
      setLoadingClusterBPlan(false);
    }
  };

  const handleRecalculateClusterB = async (ruleOverride) => {
    const targetPub = activePreviewPublication || latestPubForWeek;
    if (!targetPub?._id) return;
    setRecalculatingClusterB(true);
    try {
      const chosenRule = ruleOverride || roundingRule || 'ceil';
      const { data } = await axios.post(`/workload-publications/${targetPub._id}/cluster-b-calculate`, {
        roundingRule: chosenRule
      });
      setRoundingRule(chosenRule);
      setClusterBPlan(data?.plan || null);
      if (data?.publication) setActivePreviewPublication(data.publication);
      await fetchPreviewAndHistory(true);
      Swal.fire({
        icon: 'success',
        title: 'Cluster B Preview Updated',
        text: data?.message || 'SaRu AI recalculated personalized Cluster B workloads.',
        timer: 2200,
        showConfirmButton: false
      });
    } catch (err) {
      Swal.fire('Calculation Failed', err.response?.data?.message || 'Could not recalculate Cluster B workload.', 'error');
    } finally {
      setRecalculatingClusterB(false);
    }
  };

  const handleMarkClusterBReviewed = async () => {
    const targetPub = activePreviewPublication || latestPubForWeek;
    if (!targetPub?._id) return;
    const { isConfirmed, value } = await Swal.fire({
      title: `Confirm Mentor Review for v${targetPub.version}?`,
      text: 'This confirms you have verified all personalized Cluster B counts, exclusions, and selected task references prior to allocation.',
      input: 'text',
      inputPlaceholder: 'Optional review note...',
      icon: 'question',
      showCancelButton: true,
      confirmButtonColor: '#10b981',
      confirmButtonText: 'Approve & Mark Reviewed'
    });
    if (!isConfirmed) return;
    setMarkingReviewedClusterB(true);
    try {
      const { data } = await axios.patch(`/workload-publications/${targetPub._id}/cluster-b-review`, {
        reviewNote: value || ''
      });
      setClusterBPlan(data?.plan || null);
      Swal.fire({
        icon: 'success',
        title: 'Preview Marked Reviewed',
        text: data?.message || 'Cluster B workload preview marked as reviewed.',
        timer: 2000,
        showConfirmButton: false
      });
    } catch (err) {
      Swal.fire('Review Error', err.response?.data?.message || 'Failed to save mentor review.', 'error');
    } finally {
      setMarkingReviewedClusterB(false);
    }
  };

  const handleApproveAndAllocateClusterB = async ({ confirmDiff = false, applyFutureRemovals = false, diffPreview: dpArg = null } = {}) => {
    const targetPub = activePreviewPublication || latestPubForWeek;
    if (!targetPub?._id) return;

    const dp = dpArg || diffPreview;
    const ask = await Swal.fire({
      title: dp?.isRepublishDiff
        ? `Approve Difference & Allocate v${targetPub.version}?`
        : `Allocate Personalized Tasks to Cluster B (v${targetPub.version})?`,
      html: `<p style="font-size:12px;color:#64748b;">
        Students Targeted: <b>${dp?.totals?.studentsCount ?? (clusterBPlan?.studentPlans?.length || 0)}</b><br/>
        New Task Assignments: <b>+${dp?.totals?.toAdd ?? 0}</b><br/>
        Protected Existing Tasks: <b>${dp?.totals?.protectedExisting ?? 0}</b> (never overwritten)<br/>
        ${applyFutureRemovals ? `Future Tasks Removed: <b>${dp?.totals?.futureRemovable ?? 0}</b><br/>` : ''}
        Students will receive notifications for newly allocated tasks.
      </p>`,
      input: 'text',
      inputPlaceholder: 'Optional allocation approval note...',
      icon: 'question',
      showCancelButton: true,
      confirmButtonColor: '#10b981',
      confirmButtonText: 'Approve & Allocate Now'
    });
    if (!ask.isConfirmed) return;

    setAllocatingClusterB(true);
    try {
      const { data } = await axios.post(`/workload-publications/${targetPub._id}/allocate`, {
        approvalNote: ask.value || '',
        confirmDiff: Boolean(confirmDiff || dp?.isRepublishDiff),
        applyFutureRemovals: Boolean(applyFutureRemovals)
      });
      if (data?.publication) setActivePreviewPublication(data.publication);
      if (data?.run) setLatestRun(data.run);
      await handleLoadClusterBPreview(data?.publication || targetPub);
      await fetchPreviewAndHistory(true);
      Swal.fire({
        icon: data?.partialFailure ? 'warning' : 'success',
        title: data?.partialFailure ? 'Allocation Completed with Partial Failures' : 'Cluster B Tasks Allocated!',
        text: data?.message || 'Tasks allocated and students notified.'
      });
    } catch (err) {
      Swal.fire('Allocation Failed', err.response?.data?.message || 'Could not allocate Cluster B tasks.', 'error');
    } finally {
      setAllocatingClusterB(false);
    }
  };

  const handleRetryFailedClusterB = async ({ applyFutureRemovals = false } = {}) => {
    const targetPub = activePreviewPublication || latestPubForWeek;
    if (!targetPub?._id) return;
    setRetryingFailedClusterB(true);
    try {
      const { data } = await axios.post(`/workload-publications/${targetPub._id}/retry-failed-allocations`, {
        applyFutureRemovals: Boolean(applyFutureRemovals)
      });
      await handleLoadClusterBPreview(data?.publication || targetPub);
      await fetchPreviewAndHistory(true);
      Swal.fire({
        icon: data?.partialFailure ? 'warning' : 'success',
        title: data?.partialFailure ? 'Retry Partial' : 'Failed Allocations Recovered!',
        text: data?.message || 'Retry complete.'
      });
    } catch (err) {
      Swal.fire('Retry Failed', err.response?.data?.message || 'Retry failed.', 'error');
    } finally {
      setRetryingFailedClusterB(false);
    }
  };

  const handleManualOverrideClusterB = async ({ studentId, action, taskId, reason }) => {
    const targetPub = activePreviewPublication || latestPubForWeek;
    if (!targetPub?._id) return false;
    setOverridingClusterB(true);
    try {
      const { data } = await axios.post(`/workload-publications/${targetPub._id}/manual-override`, {
        studentId,
        action,
        taskId,
        reason
      });
      await handleLoadClusterBPreview(targetPub);
      await fetchPreviewAndHistory(true);
      Swal.fire({
        icon: 'success',
        title: 'Manual Override Applied',
        text: data?.message || 'Allocation updated.',
        timer: 2200,
        showConfirmButton: false
      });
      return true;
    } catch (err) {
      Swal.fire('Override Failed', err.response?.data?.message || 'Could not apply manual override.', 'error');
      return false;
    } finally {
      setOverridingClusterB(false);
    }
  };

  if (loading && !refreshing) {
    return <SkeletonLoader type="table" />;
  }

  const tasksList = previewData?.tasks || [];

  return (
    <div className="space-y-4 max-w-7xl mx-auto">
      {/* Header Banner */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 px-4 py-3.5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-600 to-emerald-600 text-white flex items-center justify-center shrink-0 shadow-sm">
            <CalendarRange size={20} />
          </div>
          <div className="min-w-0">
            <h1 className="text-base sm:text-lg font-black text-slate-900 dark:text-white truncate">
              Weekly Workload Publication (Cluster A Source)
            </h1>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              Review &amp; publish weekly Cluster A tasks as versioned snapshots for SaRu AI Cluster B workload generation without duplicating tasks.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => navigate('/workload-dashboard')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold cursor-pointer"
          >
            <Sparkles size={14} /> SaRu AI Dashboard
          </button>
          <button
            type="button"
            onClick={() => navigate('/tasks/create')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
          >
            <Plus size={14} /> Assign Cluster A Task
          </button>
          <button
            type="button"
            onClick={() => navigate('/tasks/bulk')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
          >
            <FileSpreadsheet size={14} /> Bulk Allocator
          </button>
          <button
            type="button"
            onClick={() => fetchPreviewAndHistory(true)}
            disabled={refreshing}
            className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 cursor-pointer"
            title="Refresh Week Tasks"
          >
            <RefreshCw size={15} className={refreshing ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      {/* Step 1 & 2: Batch & Applicable Week Selector */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-xs space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-4 space-y-1">
            <label className="text-[10px] font-black uppercase tracking-wider text-slate-400">
              1. Select Batch
            </label>
            <select
              value={batchId}
              onChange={(e) => setBatchId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold cursor-pointer"
            >
              {batches.map(b => (
                <option key={b._id} value={b._id}>{b.batchName}</option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2 space-y-1">
            <label className="text-[10px] font-black uppercase tracking-wider text-slate-400">
              Week Start (IST)
            </label>
            <input
              type="date"
              value={weekStartDate}
              onChange={(e) => setWeekStartDate(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold"
            />
          </div>

          <div className="md:col-span-2 space-y-1">
            <label className="text-[10px] font-black uppercase tracking-wider text-slate-400">
              Week End (IST)
            </label>
            <input
              type="date"
              value={weekEndDate}
              onChange={(e) => setWeekEndDate(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold"
            />
          </div>

          <div className="md:col-span-4 space-y-1">
            <label className="text-[10px] font-black uppercase tracking-wider text-slate-400">
              Quick Week Presets
            </label>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => applyWeekPreset(-1)}
                className="px-2.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-[11px] font-bold cursor-pointer"
              >
                Prev Week
              </button>
              <button
                type="button"
                onClick={() => applyWeekPreset(0)}
                className="px-2.5 py-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/60 text-[11px] font-black cursor-pointer"
              >
                Current Week
              </button>
              <button
                type="button"
                onClick={() => applyWeekPreset(1)}
                className="px-2.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-[11px] font-bold cursor-pointer"
              >
                Next Week
              </button>
            </div>
          </div>
        </div>

        {/* Non-duplication + Non-mutation Guarantee Notice */}
        <div className="p-2.5 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200/80 dark:border-indigo-900/50 flex items-center gap-2 text-[11px] text-indigo-800 dark:text-indigo-200">
          <Lock size={14} className="shrink-0 text-indigo-600 dark:text-indigo-400" />
          <span>
            <strong>Cluster A Protection Active:</strong> Publishing snapshots task references for this week without duplicating tasks or silently altering already-allocated student tasks.
          </span>
        </div>
      </div>

      {/* Category Count Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {CATEGORY_META.map(cat => {
          const Icon = cat.icon;
          const cnt = reviewSummary.counts[cat.key] || 0;
          return (
            <div key={cat.key} className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-3.5 shadow-xs flex items-center justify-between gap-2">
              <div className="min-w-0">
                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black border ${cat.badgeClass}`}>
                  <Icon size={11} /> {cat.short}
                </span>
                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mt-1 truncate">{cat.label}</p>
              </div>
              <span className="text-xl font-black text-slate-900 dark:text-white shrink-0">{cnt}</span>
            </div>
          );
        })}
      </div>

      {/* Step 3 & 4: Weekly Cluster A Source Tasks Categorization Table */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
              <Layers size={16} className="text-indigo-500" />
              Cluster A / Batch Tasks for {weekStartDate} → {weekEndDate} ({tasksList.length})
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Select tasks for publication and confirm their workload category (`Regular Classroom`, `Daily WFH`, `Sunday`, `Festival / Holiday`).
            </p>
          </div>
          {latestPubForWeek && (
            <span className="px-3 py-1 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20 text-[11px] font-black">
              Active Published: v{latestPubForWeek.version} ({latestPubForWeek.totalTaskCount} tasks)
            </span>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 text-[10px] font-black uppercase tracking-wider text-slate-500">
                <th className="py-3 px-3 w-10">Include</th>
                <th className="py-3 px-3">Task Title</th>
                <th className="py-3 px-3">Existing Task Cat</th>
                <th className="py-3 px-3">Cluster Scope</th>
                <th className="py-3 px-3">Effective Date / Due</th>
                <th className="py-3 px-3">Marks</th>
                <th className="py-3 px-3">Workload Classification</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
              {tasksList.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-14 text-center text-slate-400">
                    <CalendarRange size={30} className="mx-auto mb-2 opacity-40" />
                    <p className="font-bold text-slate-600 dark:text-slate-300">No Cluster A or Common Batch tasks found in {weekStartDate} → {weekEndDate}</p>
                    <p className="text-[11px] mt-1">Create tasks for this week using Assign Cluster A Task or Bulk Allocator, then refresh.</p>
                  </td>
                </tr>
              ) : (
                tasksList.map(t => {
                  const sel = taskSelections[t._id] || { included: true, workloadCategory: t.workloadCategory };
                  return (
                    <tr key={t._id} className={sel.included ? 'bg-white dark:bg-slate-900' : 'opacity-50 bg-slate-50 dark:bg-slate-800/30'}>
                      <td className="py-3 px-3">
                        <input
                          type="checkbox"
                          checked={Boolean(sel.included)}
                          onChange={() => toggleIncludeTask(t._id)}
                          className="w-4 h-4 accent-indigo-600 cursor-pointer"
                        />
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-extrabold text-slate-900 dark:text-white">{t.title}</div>
                        {t.isOptional && (
                          <span className="text-[10px] font-bold text-slate-400">Optional</span>
                        )}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold text-[10px]">
                          {t.taskCategory}
                        </span>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        {t.clusterId ? (
                          <ClusterBadge name={t.clusterNameSnapshot || 'Cluster A'} color="indigo" />
                        ) : (
                          <span className="text-[11px] font-bold text-slate-500">Common (All Clusters)</span>
                        )}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap text-[11px] text-slate-600 dark:text-slate-300">
                        <div className="font-bold">{t.effectiveDateStr}</div>
                        <div className="text-[10px] text-slate-400">Due: {formatDateTimeIST(t.dueDate)}</div>
                      </td>
                      <td className="py-3 px-3 font-black text-slate-700 dark:text-slate-200">
                        {t.maxMarks}
                      </td>
                      <td className="py-3 px-3">
                        <select
                          value={sel.workloadCategory || 'regular_classroom'}
                          disabled={!sel.included}
                          onChange={(e) => updateTaskWorkloadCategory(t._id, e.target.value)}
                          className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold cursor-pointer disabled:opacity-50"
                        >
                          {CATEGORY_META.map(cat => (
                            <option key={cat.key} value={cat.key}>{cat.label}</option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Step 5 & 6: Review & Publish Cluster A Weekly Workload */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-xs space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-3 space-y-1">
            <label className="text-[10px] font-black uppercase tracking-wider text-slate-400">
              Week Label (Optional)
            </label>
            <input
              type="text"
              value={weekLabel}
              onChange={(e) => setWeekLabel(e.target.value)}
              placeholder={`e.g., Week ${weekStartDate} – ${weekEndDate}`}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
            />
          </div>

          <div className="md:col-span-3 space-y-1">
            <label className="text-[10px] font-black uppercase tracking-wider text-slate-400">
              Cluster B Rounding Rule
            </label>
            <select
              value={roundingRule}
              onChange={(e) => setRoundingRule(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold cursor-pointer"
            >
              {(previewData?.roundingRules || [
                { key: 'ceil', label: 'Round Up (Ceiling)' },
                { key: 'round', label: 'Nearest Integer (Half-Up)' },
                { key: 'floor', label: 'Round Down (Floor)' }
              ]).map(r => (
                <option key={r.key} value={r.key}>{r.label}</option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3 space-y-1">
            <label className="text-[10px] font-black uppercase tracking-wider text-slate-400">
              {latestPubForWeek ? `Version v${nextVersionNumber} Change Summary` : 'Publication Notes (Optional)'}
            </label>
            <input
              type="text"
              maxLength={300}
              value={changeSummary}
              onChange={(e) => setChangeSummary(e.target.value)}
              placeholder={latestPubForWeek ? `Describe updates since v${latestPubForWeek.version}...` : 'Initial weekly Cluster A publication notes...'}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
            />
          </div>

          <div className="md:col-span-3">
            <button
              type="button"
              disabled={publishing || reviewSummary.totalTaskCount === 0}
              onClick={handlePublishWorkload}
              className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-black flex items-center justify-center gap-2 shadow-md shadow-emerald-600/20 cursor-pointer disabled:cursor-not-allowed"
            >
              {publishing ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
              <span>
                {publishing
                  ? 'Publishing & Calculating...'
                  : latestPubForWeek
                  ? `Publish New Version (v${nextVersionNumber})`
                  : `Publish & Calculate Cluster B`}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Phase 6 & 7: SaRu AI Personalized Cluster B Workload Preview & Allocation */}
      {(activePreviewPublication || latestPubForWeek) && (
        <ClusterBWorkloadPreviewPanel
          key={(activePreviewPublication || latestPubForWeek)?._id}
          publication={activePreviewPublication || latestPubForWeek}
          plan={clusterBPlan}
          diffPreview={diffPreview}
          latestRun={latestRun}
          runHistory={runHistory}
          roundingRules={previewData?.roundingRules || []}
          loadingPlan={loadingClusterBPlan}
          recalculating={recalculatingClusterB}
          markingReviewed={markingReviewedClusterB}
          allocating={allocatingClusterB}
          retryingFailed={retryingFailedClusterB}
          overriding={overridingClusterB}
          onRecalculate={handleRecalculateClusterB}
          onMarkReviewed={handleMarkClusterBReviewed}
          onApproveAndAllocate={handleApproveAndAllocateClusterB}
          onRetryFailed={handleRetryFailedClusterB}
          onManualOverride={handleManualOverrideClusterB}
        />
      )}

      {/* Publication Snapshot Versions & History */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
          <h2 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
            <History size={16} className="text-indigo-500" />
            Published Weekly Workload Versions ({allBatchPublications.length})
          </h2>
          <span className="text-[11px] text-slate-500 flex items-center gap-1">
            <ShieldCheck size={13} className="text-emerald-500" />
            All prior versions stay preserved for SaRu AI &amp; audit history.
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 text-[10px] font-black uppercase tracking-wider text-slate-500">
                <th className="py-3 px-3">Week</th>
                <th className="py-3 px-3">Version</th>
                <th className="py-3 px-3">Mentor</th>
                <th className="py-3 px-3">Tasks &amp; Breakdown</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-3">Cluster B Trigger</th>
                <th className="py-3 px-3">Published At</th>
                <th className="py-3 px-3 text-right">Snapshot</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
              {allBatchPublications.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    No weekly workload publications recorded for this batch yet.
                  </td>
                </tr>
              ) : (
                allBatchPublications.map(pub => (
                  <tr key={pub._id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                    <td className="py-3 px-3 whitespace-nowrap">
                      <div className="font-extrabold text-slate-900 dark:text-white">{pub.weekStartDate} → {pub.weekEndDate}</div>
                      {pub.weekLabel && <div className="text-[10px] text-slate-400">{pub.weekLabel}</div>}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap font-black text-indigo-600 dark:text-indigo-400">
                      v{pub.version}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <div className="font-bold text-slate-800 dark:text-slate-200">{pub.mentorId?.name || pub.mentorName}</div>
                      <div className="text-[10px] text-slate-400">By {pub.publishedByName}</div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-black text-slate-800 dark:text-white">{pub.totalTaskCount} task(s)</div>
                      <div className="text-[10px] text-slate-500">
                        Class: {pub.categorySummary?.regular_classroom?.taskCount || 0} &bull;
                        WFH: {pub.categorySummary?.daily_wfh?.taskCount || 0} &bull;
                        Sun: {pub.categorySummary?.sunday_workload?.taskCount || 0} &bull;
                        Fest: {pub.categorySummary?.festival_holiday?.taskCount || 0}
                      </div>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                        pub.status === 'published' && pub.isLatestVersion
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                      }`}>
                        {pub.isLatestVersion ? 'Active Published' : 'Superseded'}
                      </span>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <div className="flex flex-col items-start gap-1">
                        {pub.clusterBGeneration?.status === 'generated' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-indigo-500/15 text-indigo-700 dark:text-indigo-300">
                            <Sparkles size={10} /> Calculated (SaRu AI)
                          </span>
                        ) : pub.clusterBGeneration?.status === 'failed' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-500/15 text-rose-700 dark:text-rose-300">
                            Calc Failed
                          </span>
                        ) : pub.clusterBGeneration?.triggered ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-sky-500/15 text-sky-700 dark:text-sky-300">
                            <Clock size={10} /> Queued (SaRu AI)
                          </span>
                        ) : (
                          <span className="text-[10px] text-slate-400">Pending</span>
                        )}
                        {pub.allocationStatus?.status === 'allocated' && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                            <CheckCircle2 size={10} /> Allocated ({pub.allocationStatus.succeededStudents})
                          </span>
                        )}
                        {pub.allocationStatus?.status === 'partial_failure' && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-500/15 text-amber-700 dark:text-amber-300">
                            Partial ({pub.allocationStatus.failedStudents} Failed)
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap text-[11px] text-slate-500">
                      {formatDateTimeIST(pub.publishedAt)}
                    </td>
                    <td className="py-3 px-3 text-right">
                      <div className="inline-flex items-center gap-1.5 justify-end">
                        <button
                          type="button"
                          onClick={() => handleLoadClusterBPreview(pub)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 hover:bg-indigo-100 text-indigo-700 dark:text-indigo-300 font-bold cursor-pointer"
                        >
                          <Sparkles size={12} /> Cluster B Plan
                        </button>
                        <button
                          type="button"
                          onClick={() => setInspectPublication(pub)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-200 font-bold cursor-pointer"
                        >
                          <Eye size={12} /> v{pub.version}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Inspect Frozen Snapshot Modal */}
      {inspectPublication && (
        <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl max-w-3xl w-full max-h-[88vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <CalendarRange size={18} className="text-indigo-500" />
                  Weekly Workload Snapshot v{inspectPublication.version} — {inspectPublication.batchName}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {inspectPublication.weekStartDate} → {inspectPublication.weekEndDate} &bull; Published {formatDateTimeIST(inspectPublication.publishedAt)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectPublication(null)}
                className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-3 text-xs">
              {inspectPublication.changeSummary && (
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                  <span className="text-[10px] font-black uppercase text-slate-400 block">Version Change Note</span>
                  <p className="font-semibold text-slate-700 dark:text-slate-200">{inspectPublication.changeSummary}</p>
                </div>
              )}

              {inspectPublication.clusterBGeneration?.note && (
                <div className="p-3 rounded-xl bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800/60 text-sky-800 dark:text-sky-200 font-semibold">
                  {inspectPublication.clusterBGeneration.note}
                </div>
              )}

              <div className="space-y-2">
                {(inspectPublication.tasks || []).map((item, idx) => {
                  const meta = CATEGORY_MAP[item.workloadCategory] || CATEGORY_META[0];
                  return (
                    <div key={`${item.taskId}_${idx}`} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="font-extrabold text-slate-900 dark:text-white">{item.title}</div>
                        <div className="text-[10px] text-slate-400">
                          Task Category: {item.taskCategory} &bull; Marks: {item.maxMarks} &bull; {item.clusterNameSnapshot || 'Common'}
                        </div>
                      </div>
                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black border ${meta.badgeClass}`}>
                        {meta.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default WeeklyWorkloadPublication;
