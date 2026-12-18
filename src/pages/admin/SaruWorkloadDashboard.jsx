import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import Swal from 'sweetalert2';
import {
  Sparkles,
  Users,
  Layers,
  RefreshCw,
  Eye,
  History,
  RotateCcw,
  Search,
  Loader2,
  X,
  UserCheck,
  Sun,
  Home,
  Wrench,
  TrendingUp,
  ListChecks,
  Clock,
  Send,
  ChevronDown,
  ChevronUp,
  CheckSquare,
  Square,
  CalendarClock,
  Trash2,
  CheckCircle2
} from 'lucide-react';
import SkeletonLoader from '../../components/SkeletonLoader';
import ClusterBadge from '../../components/ClusterBadge';
import SaruAiAvatar from '../../components/SaruAiAvatar';
import { useGlobalBatch } from '../../context/GlobalBatchContext';
import { useAuth } from '../../context/AuthContext';

const getISTDateStr = (date = new Date()) => {
  const istTime = new Date(date.toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));
  const y = istTime.getFullYear();
  const m = String(istTime.getMonth() + 1).padStart(2, '0');
  const d = String(istTime.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const shiftISTDateStr = (baseDateStr, deltaDays = 0) => {
  const ref = /^\d{4}-\d{2}-\d{2}$/.test(String(baseDateStr || '')) ? baseDateStr : getISTDateStr();
  const baseMs = new Date(`${ref}T00:00:00+05:30`).getTime() + deltaDays * 24 * 60 * 60 * 1000;
  return getISTDateStr(new Date(baseMs));
};

const formatDateShortIST = (val) => {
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

const ALLOC_STATE_BADGE = {
  allocated: { label: 'Allocated', cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' },
  pending_approval: { label: 'Pending Approval', cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300' },
  failed: { label: 'Failed', cls: 'bg-rose-500/15 text-rose-700 dark:text-rose-300' },
  structured_published: { label: 'Cluster A Scheduled', cls: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300' },
  structured_idle: { label: 'Structured Cluster', cls: 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300' },
  no_weekly_plan: { label: 'Awaiting Daily Tasks', cls: 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300' },
  unassigned: { label: 'Unassigned', cls: 'bg-slate-200 dark:bg-slate-700 text-slate-500' }
};

const SaruWorkloadDashboard = () => {
  const navigate = useNavigate();
  const { socket } = useAuth();
  const { selectedBatchId } = useGlobalBatch();

  const [batchId, setBatchId] = useState(selectedBatchId || 'all');
  const [mentorId, setMentorId] = useState('all');
  const [clusterFilter, setClusterFilter] = useState('all');
  const [dateStr, setDateStr] = useState(() => getISTDateStr());
  const [searchTerm, setSearchTerm] = useState('');
  const [quickFilter, setQuickFilter] = useState('all'); // 'all' | 'needs_review' | 'failed'

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [dashboard, setDashboard] = useState(null);

  const [retryingFailed, setRetryingFailed] = useState(false);

  // Modals / Drawers
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [studentModalLoading, setStudentModalLoading] = useState(false);
  const [studentDetails, setStudentDetails] = useState(null);
  const [studentTaskTab, setStudentTaskTab] = useState('allocated'); // 'allocated' | 'completed' | 'pending'

  // SaRu AI Interactive Daily Split & Assign Planner State
  const [plannerExpanded, setPlannerExpanded] = useState(true);
  const [plannerDateScope, setPlannerDateScope] = useState('date'); // 'date' | 'all'
  const [plannerUsageTab, setPlannerUsageTab] = useState('unused'); // 'unused' | 'used'
  const [plannerTaskSearch, setPlannerTaskSearch] = useState('');
  const [selectedSourceTaskIds, setSelectedSourceTaskIds] = useState([]);
  const [scheduleMode, setScheduleMode] = useState('custom_window'); // 'custom_window' | 'workload_hours'
  const [customStartTime, setCustomStartTime] = useState('09:00');
  const [customEndTime, setCustomEndTime] = useState('17:00');
  const [splitPreviewData, setSplitPreviewData] = useState(null);
  const [previewingSplit, setPreviewingSplit] = useState(false);
  const [assigningSplit, setAssigningSplit] = useState(false);
  const [assignProgress, setAssignProgress] = useState(null);
  const [deletingClusterBLoads, setDeletingClusterBLoads] = useState(false);
  const assignOpIdRef = useRef('');

  const fetchDashboard = useCallback(async (isBg = false) => {
    try {
      if (isBg || dashboard) setRefreshing(true);
      else setLoading(true);
      const { data } = await axios.get('/workload-publications/dashboard', {
        params: {
          batchId,
          mentorId,
          clusterFilter,
          dateStr,
          weekStartDate: dateStr,
          weekEndDate: dateStr
        }
      });
      setDashboard(data);
    } catch (err) {
      Swal.fire('Dashboard Error', err.response?.data?.message || 'Failed to load workload dashboard.', 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [batchId, mentorId, clusterFilter, dateStr]);

  useEffect(() => {
    fetchDashboard(false);
  }, [fetchDashboard]);

  useEffect(() => {
    if (!socket) return;
    const sync = () => fetchDashboard(true);
    const onAssignProgress = (ev) => {
      if (!ev) return;
      if (assignOpIdRef.current && ev.operationId && ev.operationId !== assignOpIdRef.current) return;
      setAssignProgress((prev) => {
        const nextPct = Math.max(prev?.percent || 0, Number(ev.percent || 0));
        return {
          ...(prev || {}),
          ...ev,
          percent: nextPct
        };
      });
    };
    socket.on('weekly_workload_published', sync);
    socket.on('clusters_updated', sync);
    socket.on('workload-split-assign-progress', onAssignProgress);
    return () => {
      socket.off('weekly_workload_published', sync);
      socket.off('clusters_updated', sync);
      socket.off('workload-split-assign-progress', onAssignProgress);
    };
  }, [socket, fetchDashboard]);

  const applyDateOffset = (offsetDays) => {
    if (offsetDays === 0) {
      setDateStr(getISTDateStr());
    } else {
      setDateStr(prev => shiftISTDateStr(prev, offsetDays));
    }
  };

  const activePub = dashboard?.activePublication || null;
  const activeHistory = useMemo(() => (Array.isArray(dashboard?.activeRunHistory) ? dashboard.activeRunHistory : []), [dashboard]);
  const plannerBatchId = useMemo(() => {
    if (batchId && batchId !== 'all') return String(batchId);
    if (activePub?.batchId) return String(activePub.batchId);
    const firstB = dashboard?.filters?.batches?.[0]?._id;
    return firstB ? String(firstB) : '';
  }, [batchId, activePub, dashboard]);

  const plannerBatchName = useMemo(() => {
    const found = (dashboard?.filters?.batches || []).find(b => String(b._id) === plannerBatchId);
    return found?.batchName || activePub?.batchName || 'Selected Batch';
  }, [dashboard, plannerBatchId, activePub]);

  const plannerTasks = useMemo(
    () => (Array.isArray(dashboard?.plannerSourceTasks) ? dashboard.plannerSourceTasks : []),
    [dashboard]
  );
  const plannerTasksLoading = loading && plannerTasks.length === 0;

  const allocatedSourceTaskIdSet = useMemo(
    () => new Set((dashboard?.allocatedSourceTaskIds || []).map(String)),
    [dashboard]
  );

  // Strip already-assigned tasks from selection whenever allocated set updates
  useEffect(() => {
    if (allocatedSourceTaskIdSet.size === 0) return;
    setSelectedSourceTaskIds(prev => prev.filter(id => !allocatedSourceTaskIdSet.has(String(id))));
  }, [allocatedSourceTaskIdSet]);

  // Sync default Unused date selection cleanly when batch or date changes (avoid wiping preview on background refresh)
  const lastInitScopeRef = useRef('');
  useEffect(() => {
    if (!plannerBatchId || !dashboard) return;
    const scopeKey = `${plannerBatchId}:${dateStr}`;
    if (lastInitScopeRef.current === scopeKey) return;
    lastInitScopeRef.current = scopeKey;

    if (plannerTasks.length === 0) {
      setSelectedSourceTaskIds([]);
      setSplitPreviewData(null);
      return;
    }
    const matchingDateIds = plannerTasks
      .filter(t => {
        const dt = t.scheduledAt || t.dueDate || t.createdAt;
        return dt && getISTDateStr(new Date(dt)) === dateStr;
      })
      .map(t => String(t._id));
    const matchingUnusedIds = matchingDateIds.filter(id => !allocatedSourceTaskIdSet.has(id));
    if (matchingDateIds.length > 0) {
      setPlannerDateScope('date');
      setSelectedSourceTaskIds(matchingUnusedIds);
    } else {
      setPlannerDateScope('all');
      setSelectedSourceTaskIds([]);
    }
    setSplitPreviewData(null);
  }, [plannerBatchId, dateStr, dashboard, plannerTasks, allocatedSourceTaskIdSet]);

  const { unusedPlannerTasks, usedPlannerTasks } = useMemo(() => {
    const q = plannerTaskSearch.trim().toLowerCase();
    const unused = [];
    const used = [];
    for (const t of plannerTasks) {
      if (plannerDateScope === 'date') {
        const dt = t.scheduledAt || t.dueDate || t.createdAt;
        if (!dt || getISTDateStr(new Date(dt)) !== dateStr) continue;
      }
      if (q) {
        const hay = `${t.title || ''} ${t.category || ''}`.toLowerCase();
        if (!hay.includes(q)) continue;
      }
      if (allocatedSourceTaskIdSet.has(String(t._id))) {
        used.push(t);
      } else {
        unused.push(t);
      }
    }
    return { unusedPlannerTasks: unused, usedPlannerTasks: used };
  }, [plannerTasks, plannerDateScope, plannerTaskSearch, dateStr, allocatedSourceTaskIdSet]);

  const plannerVisibleTasks = plannerUsageTab === 'used' ? usedPlannerTasks : unusedPlannerTasks;

  const toggleSourceTaskId = (tid) => {
    const idStr = String(tid);
    setSelectedSourceTaskIds(prev => (
      prev.includes(idStr) ? prev.filter(x => x !== idStr) : [...prev, idStr]
    ));
    setSplitPreviewData(null);
  };

  const selectAllVisiblePlannerTasks = () => {
    const visibleIds = plannerVisibleTasks.map(t => String(t._id));
    setSelectedSourceTaskIds(prev => Array.from(new Set([...prev, ...visibleIds])));
    setSplitPreviewData(null);
  };

  const clearSelectedPlannerTasks = () => {
    setSelectedSourceTaskIds([]);
    setSplitPreviewData(null);
  };

  const customWindowSpanLabel = useMemo(() => {
    const [sh, sm] = String(customStartTime || '09:00').split(':').map(Number);
    const [eh, em] = String(customEndTime || '17:00').split(':').map(Number);
    if (!Number.isFinite(sh) || !Number.isFinite(eh)) return '';
    const diffMins = (eh * 60 + em) - (sh * 60 + sm);
    if (diffMins <= 0) return 'End Time must be after Start Time';
    const taskCount = selectedSourceTaskIds.length;
    const fmtTier = (p) => {
      const tierHours = Number((((diffMins * p) / 100) / 60).toFixed(2));
      const hLabel = tierHours >= 1 ? `${Number(tierHours.toFixed(1))}h` : `${Math.round(tierHours * 60)}m`;
      if (taskCount > 0) {
        let count = p === 100 ? taskCount : Math.min(taskCount, Math.round((taskCount * p) / 100));
        if (p < 100 && taskCount >= 2 && count >= taskCount) count = Math.max(1, taskCount - 1);
        return `${hLabel} (${count} tasks)`;
      }
      return hLabel;
    };
    return `Split Window & Tasks: 100%: ${fmtTier(100)} • 75%: ${fmtTier(75)} • 50%: ${fmtTier(50)} • 25%: ${fmtTier(25)} (original deadlines kept)`;
  }, [customStartTime, customEndTime, selectedSourceTaskIds.length]);

  const handlePreviewSplitLoad = async () => {
    if (!plannerBatchId) {
      return Swal.fire('Select Batch', 'Choose a batch first.', 'info');
    }
    if (selectedSourceTaskIds.length === 0) {
      return Swal.fire('Select Tasks', 'Select at least one Cluster A task to split across Cluster B.', 'info');
    }
    setPreviewingSplit(true);
    try {
      const { data } = await axios.post('/workload-publications/daily-split-preview', {
        batchId: plannerBatchId,
        dateStr,
        taskIds: selectedSourceTaskIds,
        scheduleMode,
        startTime: customStartTime,
        endTime: scheduleMode === 'custom_window' ? customEndTime : '',
        roundingRule: 'round'
      });
      setSplitPreviewData(data);
    } catch (err) {
      Swal.fire('Split Preview Error', err.response?.data?.message || 'Could not compute Cluster B % split.', 'error');
    } finally {
      setPreviewingSplit(false);
    }
  };

  const handleAssignSplitLoad = async () => {
    if (!plannerBatchId || selectedSourceTaskIds.length === 0) return;
    const totalStudentsTargeted = (splitPreviewData?.tierSummaries || []).reduce((acc, t) => acc + (t.studentCount || 0), 0);
    const ask = await Swal.fire({
      title: 'Assign Split Loads to Cluster B?',
      html: `<p style="font-size:12px;color:#64748b;">
        Batch: <b>${plannerBatchName}</b><br/>
        Date (IST): <b>${dateStr}</b> &bull; Selected Cluster A Tasks: <b>${selectedSourceTaskIds.length}</b><br/>
        Mode: <b>${scheduleMode === 'custom_window' ? `${customStartTime} → ${customEndTime} (Scaled by %)` : `Workload Hours by % (Start ${customStartTime})`}</b><br/>
        Target Students: <b>${totalStudentsTargeted}</b> across 100% / 75% / 50% / 25% tiers<br/>
        <span style="color:#059669;font-weight:600;">Existing tasks already assigned to Cluster B students will be preserved.</span>
      </p>`,
      icon: 'question',
      showCancelButton: true,
      confirmButtonColor: '#4f46e5',
      confirmButtonText: 'Yes, Assign & Schedule Loads'
    });
    if (!ask.isConfirmed) return;

    const opId = `split_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    assignOpIdRef.current = opId;

    const previewFlatTasks = [];
    for (const t of (splitPreviewData?.tierSummaries || [])) {
      for (const taskItem of (t.tasks || [])) {
        previewFlatTasks.push({
          tierPercent: Number(t.percent),
          title: taskItem.allocatedTitle || taskItem.title || 'Scheduled Task'
        });
      }
    }

    setAssigningSplit(true);
    setAssignProgress({
      operationId: opId,
      phase: 'validating',
      percent: 8,
      tierPercent: previewFlatTasks[0]?.tierPercent || null,
      currentTaskTitle: previewFlatTasks[0]?.title || 'Preparing Cluster B workload split...',
      completedTasksCount: 0,
      totalTasksCount: previewFlatTasks.length,
      completedStudents: 0,
      totalStudents: totalStudentsTargeted,
      message: 'Starting task allocation across Cluster B % tiers...'
    });

    let visualStepIdx = 0;
    const visualTimer = previewFlatTasks.length > 0
      ? setInterval(() => {
          visualStepIdx = Math.min(previewFlatTasks.length - 1, visualStepIdx + 1);
          const curItem = previewFlatTasks[visualStepIdx];
          setAssignProgress((prev) => {
            if (!prev) return prev;
            const visualPct = Math.min(92, Math.max(prev.percent || 0, Math.round(((visualStepIdx + 1) / previewFlatTasks.length) * 85)));
            return {
              ...prev,
              phase: prev.phase === 'completed' ? 'completed' : 'allocating',
              percent: visualPct,
              tierPercent: prev.tierPercent && prev.phase === 'allocating' && prev.studentName ? prev.tierPercent : curItem.tierPercent,
              currentTaskTitle: prev.currentTaskTitle && prev.phase === 'allocating' && prev.studentName ? prev.currentTaskTitle : curItem.title,
              completedTasksCount: Math.max(prev.completedTasksCount || 0, visualStepIdx),
              totalTasksCount: previewFlatTasks.length
            };
          });
        }, 260)
      : null;

    try {
      const { data } = await axios.post('/workload-publications/daily-split-assign', {
        batchId: plannerBatchId,
        dateStr,
        taskIds: selectedSourceTaskIds,
        scheduleMode,
        startTime: customStartTime,
        endTime: scheduleMode === 'custom_window' ? customEndTime : '',
        roundingRule: 'round',
        operationId: opId
      });
      if (visualTimer) clearInterval(visualTimer);
      setAssignProgress({
        operationId: opId,
        phase: 'completed',
        percent: 100,
        tierPercent: null,
        currentTaskTitle: 'All Cluster B tasks allocated successfully!',
        completedTasksCount: previewFlatTasks.length,
        totalTasksCount: previewFlatTasks.length,
        completedStudents: totalStudentsTargeted,
        totalStudents: totalStudentsTargeted,
        message: data?.message || 'All Cluster B workloads assigned!'
      });
      const assignedIds = [...selectedSourceTaskIds];
      setSelectedSourceTaskIds([]);
      setSplitPreviewData(null);
      setDashboard(prev => {
        if (!prev) return prev;
        const mergedAllocated = Array.from(new Set([...(prev.allocatedSourceTaskIds || []), ...assignedIds]));
        return { ...prev, allocatedSourceTaskIds: mergedAllocated };
      });
      await fetchDashboard(true);
      const res = await Swal.fire({
        icon: data?.partialFailure ? 'warning' : 'success',
        title: 'Cluster B Loads Assigned!',
        text: data?.message || 'Tasks split and scheduled for all Cluster B % tiers.',
        showCancelButton: true,
        confirmButtonText: 'Open Task Schedule (% Loads)',
        cancelButtonText: 'Stay Here',
        confirmButtonColor: '#4f46e5'
      });
      if (res.isConfirmed) {
        navigate('/tasks?tab=scheduled');
      }
    } catch (err) {
      if (visualTimer) clearInterval(visualTimer);
      Swal.fire('Assign Error', err.response?.data?.message || 'Could not assign Cluster B workloads.', 'error');
    } finally {
      if (visualTimer) clearInterval(visualTimer);
      assignOpIdRef.current = '';
      setAssigningSplit(false);
      setAssignProgress(null);
    }
  };

  const handleRetryFailed = async () => {
    if (!activePub?._id) return;
    setRetryingFailed(true);
    try {
      const { data } = await axios.post(`/workload-publications/${activePub._id}/retry-failed-allocations`, {});
      await fetchDashboard(true);
      Swal.fire({
        icon: data?.partialFailure ? 'warning' : 'success',
        title: data?.partialFailure ? 'Retry Partial' : 'Failed Allocations Retried!',
        text: data?.message || 'Retry complete.'
      });
    } catch (err) {
      Swal.fire('Retry Error', err.response?.data?.message || 'Retry failed.', 'error');
    } finally {
      setRetryingFailed(false);
    }
  };

  const handleDeleteAllClusterBLoads = async () => {
    const targetBatch = plannerBatchId || batchId || 'all';
    const confirm = await Swal.fire({
      icon: 'warning',
      title: `Delete All Cluster B Loads (${dateStr})?`,
      text: `This will remove all loads assigned to Cluster B students by SaRu AI for ${plannerBatchName} on ${dateStr}. Cluster A tasks will remain intact.`,
      showCancelButton: true,
      confirmButtonColor: '#ef4444',
      cancelButtonColor: '#64748b',
      confirmButtonText: 'Yes, Delete Cluster B Loads'
    });
    if (!confirm.isConfirmed) return;

    setDeletingClusterBLoads(true);
    try {
      const { data } = await axios.post('/workload-publications/clear-cluster-b-loads', {
        batchId: targetBatch,
        dateStr,
        scope: 'date'
      });
      setSplitPreviewData(prev => (prev ? { ...prev, assignedAt: null } : null));
      await fetchDashboard(true);
      localStorage.setItem('task_management_refresh', Date.now().toString());
      Swal.fire({
        icon: 'success',
        title: 'Cluster B Loads Deleted',
        text: data?.message || 'All Cluster B loads assigned by SaRu AI were deleted.',
        timer: 2000,
        showConfirmButton: false
      });
    } catch (err) {
      Swal.fire('Delete Error', err.response?.data?.message || 'Could not delete Cluster B loads.', 'error');
    } finally {
      setDeletingClusterBLoads(false);
    }
  };

  const openStudentDetails = async (studentRow) => {
    if (!studentRow?.student?._id || !studentRow?.batch?._id) return;
    setStudentTaskTab('allocated');
    setStudentDetails({ summaryOnly: studentRow });
    setStudentModalLoading(true);
    try {
      const { data } = await axios.get(`/workload-publications/student/${studentRow.student._id}`, {
        params: {
          batchId: studentRow.batch._id,
          dateStr,
          weekStartDate: dateStr,
          weekEndDate: dateStr
        }
      });
      setStudentDetails(data?.studentDetails || null);
    } catch (err) {
      setStudentDetails(null);
      Swal.fire('Student Workload Error', err.response?.data?.message || 'Could not load student workload details.', 'error');
    } finally {
      setStudentModalLoading(false);
    }
  };

  const filteredStudents = useMemo(() => {
    const list = Array.isArray(dashboard?.students) ? dashboard.students : [];
    const q = searchTerm.trim().toLowerCase();
    return list.filter(row => {
      if (quickFilter === 'failed' && row.allocationState !== 'failed') return false;
      if (quickFilter === 'needs_review' && !['failed', 'pending_approval', 'unassigned'].includes(row.allocationState)) return false;
      if (!q) return true;
      return (
        String(row.student?.name || '').toLowerCase().includes(q) ||
        String(row.student?.rollNumber || '').toLowerCase().includes(q) ||
        String(row.student?.email || '').toLowerCase().includes(q)
      );
    });
  }, [dashboard, searchTerm, quickFilter]);

  if (loading && !dashboard) {
    return <SkeletonLoader type="table" />;
  }

  const ov = dashboard?.overview || {};
  const ws = dashboard?.weeklyStatus || {};
  const batchesList = dashboard?.filters?.batches || [];
  const mentorsList = dashboard?.filters?.mentors || [];

  return (
    <div className="space-y-5 max-w-7xl mx-auto">
      {/* Top Banner */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <SaruAiAvatar size={42} />
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-black text-slate-900 dark:text-white truncate">
                SaRu AI Daily Workload Schedule
              </h1>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                Select Cluster A tasks, pick a Start/End window or Workload Hours %, preview each Cluster B % load, and click Assign ({dateStr}).
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {refreshing && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 text-indigo-600 dark:text-indigo-300 text-xs font-bold">
                <Loader2 size={12} className="animate-spin" />
                Updating...
              </span>
            )}
            {(ws.successfullyAllocatedStudents > 0 || splitPreviewData?.assignedAt || activePub) && (
              <button
                type="button"
                disabled={deletingClusterBLoads}
                onClick={handleDeleteAllClusterBLoads}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                title="Delete all Cluster B loads assigned by SaRu AI for this date"
              >
                {deletingClusterBLoads ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
                Delete Cluster B Loads
              </button>
            )}

            <button
              type="button"
              onClick={() => navigate('/tasks?tab=scheduled')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
            >
              <CalendarClock size={13} /> Scheduled Loads (% View)
            </button>

            {activeHistory.length > 0 && (
              <button
                type="button"
                onClick={() => setShowHistoryModal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
              >
                <History size={13} /> History ({activeHistory.length})
              </button>
            )}

            {ws.failedAllocations > 0 && (
              <button
                type="button"
                disabled={retryingFailed || !activePub}
                onClick={handleRetryFailed}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-xs font-black cursor-pointer"
              >
                {retryingFailed ? <Loader2 size={13} className="animate-spin" /> : <RotateCcw size={13} />}
                Retry Failed ({ws.failedAllocations})
              </button>
            )}

            <button
              type="button"
              onClick={() => fetchDashboard(true)}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <RefreshCw size={13} className={refreshing ? 'animate-spin' : ''} />
              Refresh
            </button>
          </div>
        </div>
      </div>

      {/* Filters Bar: Batch, Mentor, Cluster, Week */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-3.5 shadow-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 items-end">
          <div className="lg:col-span-3 space-y-1">
            <label className="text-[10px] font-black uppercase tracking-wider text-slate-400">Batch Filter</label>
            <select
              value={batchId}
              onChange={(e) => setBatchId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold cursor-pointer"
            >
              <option value="all">All Accessible Batches ({batchesList.length})</option>
              {batchesList.map(b => (
                <option key={b._id} value={b._id}>{b.batchName}</option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2 space-y-1">
            <label className="text-[10px] font-black uppercase tracking-wider text-slate-400">Mentor Filter</label>
            <select
              value={mentorId}
              onChange={(e) => setMentorId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold cursor-pointer"
            >
              <option value="all">All Mentors</option>
              {mentorsList.map(m => (
                <option key={m._id} value={m._id}>{m.name}</option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2 space-y-1">
            <label className="text-[10px] font-black uppercase tracking-wider text-slate-400">Cluster Filter</label>
            <select
              value={clusterFilter}
              onChange={(e) => setClusterFilter(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold cursor-pointer"
            >
              <option value="all">All Clusters</option>
              <option value="A">Cluster A (Structured)</option>
              <option value="B">Cluster B (Flexible)</option>
              <option value="unassigned">Unassigned</option>
            </select>
          </div>

          <div className="lg:col-span-5 space-y-1">
            <label className="text-[10px] font-black uppercase tracking-wider text-slate-400">Daily Date (IST)</label>
            <div className="flex flex-wrap sm:flex-nowrap items-center gap-1.5">
              <input
                type="date"
                value={dateStr}
                onChange={(e) => setDateStr(e.target.value)}
                className="flex-1 min-w-[140px] px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold"
              />
              <button
                type="button"
                onClick={() => applyDateOffset(-1)}
                className="px-2.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-[11px] font-bold cursor-pointer shrink-0"
              >
                Prev Day
              </button>
              <button
                type="button"
                onClick={() => applyDateOffset(0)}
                className="px-2.5 py-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 text-[11px] font-black cursor-pointer shrink-0"
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => applyDateOffset(1)}
                className="px-2.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-[11px] font-bold cursor-pointer shrink-0"
              >
                Next Day
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Interactive SaRu AI Cluster A -> Cluster B Split & Assign Planner */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-indigo-200/80 dark:border-indigo-900/50 shadow-xs overflow-hidden">
        <div className="px-4 py-3 bg-gradient-to-r from-indigo-600/10 via-purple-600/10 to-emerald-600/10 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <SaruAiAvatar size={28} />
            <div className="min-w-0">
              <h2 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white truncate">
                SaRu AI Task Split &amp; Load Assigner &mdash; {plannerBatchName} ({dateStr})
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                Select Cluster A tasks, pick Start/End Time or Workload Hours by %, preview each Cluster B % tier, then click Assign.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setPlannerExpanded(prev => !prev)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-600 dark:text-slate-300 cursor-pointer"
          >
            {plannerExpanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
            {plannerExpanded ? 'Collapse Planner' : 'Expand Planner'}
          </button>
        </div>

        {plannerExpanded && (
          <div className="p-4 space-y-4">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              {/* Left: Step 1 Select Cluster A Tasks */}
              <div className="lg:col-span-7 flex flex-col bg-slate-50/70 dark:bg-slate-800/40 rounded-xl border border-slate-200/80 dark:border-slate-700/60 p-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-black uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                    1. Select Cluster A Tasks ({selectedSourceTaskIds.length} selected)
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setPlannerDateScope('date')}
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold border cursor-pointer ${
                        plannerDateScope === 'date'
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      Date ({dateStr})
                    </button>
                    <button
                      type="button"
                      onClick={() => setPlannerDateScope('all')}
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold border cursor-pointer ${
                        plannerDateScope === 'all'
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      All Cluster A ({plannerTasks.length})
                    </button>
                    <button
                      type="button"
                      onClick={selectAllVisiblePlannerTasks}
                      className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20 cursor-pointer"
                    >
                      Select All
                    </button>
                    <button
                      type="button"
                      onClick={clearSelectedPlannerTasks}
                      className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/20 cursor-pointer"
                    >
                      Clear
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setPlannerUsageTab('unused')}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-black border flex items-center gap-1.5 cursor-pointer transition-colors ${
                      plannerUsageTab === 'unused'
                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                        : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <span>Unused Tasks</span>
                    <span className={`px-1.5 py-0.2 rounded text-[10px] font-bold ${
                      plannerUsageTab === 'unused' ? 'bg-white/20 text-white' : 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-300'
                    }`}>
                      {unusedPlannerTasks.length}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPlannerUsageTab('used')}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-black border flex items-center gap-1.5 cursor-pointer transition-colors ${
                      plannerUsageTab === 'used'
                        ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                        : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <span>Used / Assigned</span>
                    <span className={`px-1.5 py-0.2 rounded text-[10px] font-bold ${
                      plannerUsageTab === 'used' ? 'bg-white/20 text-white' : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                    }`}>
                      {usedPlannerTasks.length}
                    </span>
                  </button>
                  <span className="text-[10px] text-slate-400 ml-auto hidden sm:inline">
                    {plannerUsageTab === 'unused'
                      ? 'Ready to split & assign to Cluster B'
                      : 'Already assigned to Cluster B'}
                  </span>
                </div>

                <div className="relative">
                  <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={plannerTaskSearch}
                    onChange={(e) => setPlannerTaskSearch(e.target.value)}
                    placeholder={`Filter ${plannerUsageTab === 'unused' ? 'unused' : 'used'} Cluster A tasks by name or category...`}
                    className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  />
                </div>

                <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1">
                  {plannerTasksLoading ? (
                    <div className="py-6 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
                      <Loader2 size={14} className="animate-spin" /> Loading Cluster A tasks...
                    </div>
                  ) : plannerVisibleTasks.length === 0 ? (
                    <div className="py-6 text-center text-xs text-slate-400 space-y-1.5">
                      <p>
                        {plannerUsageTab === 'unused'
                          ? (usedPlannerTasks.length > 0
                              ? `All Cluster A tasks (${usedPlannerTasks.length}) for ${plannerDateScope === 'date' ? dateStr : 'this batch'} have already been assigned to Cluster B.`
                              : `No unused Cluster A tasks found for ${plannerDateScope === 'date' ? dateStr : 'this batch'}.`)
                          : `No used/assigned Cluster A tasks for ${plannerDateScope === 'date' ? dateStr : 'this batch'} yet.`}
                      </p>
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        {plannerUsageTab === 'unused' && usedPlannerTasks.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setPlannerUsageTab('used')}
                            className="text-emerald-600 dark:text-emerald-400 font-bold underline cursor-pointer"
                          >
                            View Used Tasks ({usedPlannerTasks.length})
                          </button>
                        )}
                        {plannerDateScope === 'date' && plannerTasks.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setPlannerDateScope('all')}
                            className="text-indigo-600 dark:text-indigo-400 font-bold underline cursor-pointer"
                          >
                            Show all {plannerTasks.length} Cluster A tasks
                          </button>
                        )}
                      </div>
                    </div>
                  ) : (
                    plannerVisibleTasks.map(task => {
                      const checked = selectedSourceTaskIds.includes(String(task._id));
                      const isUsedTask = allocatedSourceTaskIdSet.has(String(task._id));
                      return (
                        <button
                          key={task._id}
                          type="button"
                          onClick={() => toggleSourceTaskId(task._id)}
                          className={`w-full text-left px-3 py-2 rounded-lg border transition-all flex items-center justify-between gap-2 cursor-pointer ${
                            checked
                              ? 'bg-indigo-50/90 dark:bg-indigo-950/40 border-indigo-300 dark:border-indigo-700'
                              : isUsedTask
                                ? 'bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-200/80 dark:border-emerald-800/60 hover:border-emerald-300'
                                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700/70 hover:border-indigo-200'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            {checked
                              ? <CheckSquare size={15} className="text-indigo-600 dark:text-indigo-400 shrink-0" />
                              : <Square size={15} className="text-slate-400 shrink-0" />}
                            <div className="min-w-0">
                              <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">{task.title}</div>
                              <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                                {task.category || 'General'} &bull; {task.maxMarks || 10} Marks
                                {task.scheduledAt ? ` • Start: ${formatDateShortIST(task.scheduledAt)}` : ''}
                                {task.dueDate ? ` • Due: ${formatDateShortIST(task.dueDate)}` : ''}
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {isUsedTask && (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 text-[9px] font-black uppercase">
                                Assigned
                              </span>
                            )}
                            {task.workloadCategory && task.workloadCategory !== 'regular_classroom' && (
                              <span className="px-1.5 py-0.5 rounded bg-sky-500/10 text-sky-700 dark:text-sky-300 text-[9px] font-black uppercase">
                                {task.workloadCategory.replace('_', ' ')}
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Right: Step 2 Choose Schedule Mode & Split Preview Trigger */}
              <div className="lg:col-span-5 flex flex-col justify-between bg-slate-50/70 dark:bg-slate-800/40 rounded-xl border border-slate-200/80 dark:border-slate-700/60 p-3 space-y-3">
                <div className="space-y-3">
                  <span className="text-[11px] font-black uppercase tracking-wider text-indigo-700 dark:text-indigo-300 block">
                    2. Schedule Timing &amp; % Split Mode
                  </span>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setScheduleMode('custom_window');
                        setSplitPreviewData(null);
                      }}
                      className={`px-3 py-2 rounded-xl border text-left transition-all cursor-pointer ${
                        scheduleMode === 'custom_window'
                          ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                          : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <div className="text-xs font-black flex items-center gap-1.5">
                        <Clock size={13} /> Start &amp; End Time
                      </div>
                      <div className={`text-[10px] mt-0.5 ${scheduleMode === 'custom_window' ? 'text-indigo-100' : 'text-slate-400'}`}>
                        Scale tasks &amp; end time by %; keep full deadlines
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setScheduleMode('workload_hours');
                        setSplitPreviewData(null);
                      }}
                      className={`px-3 py-2 rounded-xl border text-left transition-all cursor-pointer ${
                        scheduleMode === 'workload_hours'
                          ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                          : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <div className="text-xs font-black flex items-center gap-1.5">
                        <TrendingUp size={13} /> Workload Hours %
                      </div>
                      <div className={`text-[10px] mt-0.5 ${scheduleMode === 'workload_hours' ? 'text-indigo-100' : 'text-slate-400'}`}>
                        Scale batch hours &amp; tasks by student %
                      </div>
                    </button>
                  </div>

                  <div className={`grid ${scheduleMode === 'custom_window' ? 'grid-cols-2' : 'grid-cols-1'} gap-2.5`}>
                    <div className="space-y-1">
                      <label className="text-[10px] font-black uppercase text-slate-500">Start Time (IST)</label>
                      <input
                        type="time"
                        value={customStartTime}
                        onChange={(e) => {
                          setCustomStartTime(e.target.value);
                          setSplitPreviewData(null);
                        }}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold"
                      />
                    </div>
                    {scheduleMode === 'custom_window' && (
                      <div className="space-y-1">
                        <label className="text-[10px] font-black uppercase text-slate-500">End Time (IST • 100%)</label>
                        <input
                          type="time"
                          value={customEndTime}
                          onChange={(e) => {
                            setCustomEndTime(e.target.value);
                            setSplitPreviewData(null);
                          }}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold"
                        />
                      </div>
                    )}
                  </div>

                  <div className="px-2.5 py-1.5 rounded-lg bg-indigo-500/10 border border-indigo-500/20 text-[10px] font-bold text-indigo-700 dark:text-indigo-300">
                    {scheduleMode === 'custom_window'
                      ? customWindowSpanLabel
                      : `Starts at ${customStartTime} IST — scales task count & working window by % while preserving each task's full deadline.`}
                  </div>
                </div>

                <div className="pt-1 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={previewingSplit || selectedSourceTaskIds.length === 0 || !plannerBatchId}
                    onClick={handlePreviewSplitLoad}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-black cursor-pointer shadow-xs"
                  >
                    {previewingSplit ? <Loader2 size={14} className="animate-spin" /> : <SaruAiAvatar size={16} />}
                    {previewingSplit ? 'Splitting...' : 'Generate % Load Split'}
                  </button>
                </div>
              </div>
            </div>

            {/* Step 3: Split Load Preview by % Tier + Assign Button */}
            {Array.isArray(splitPreviewData?.tierSummaries) && (
              <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-white flex items-center gap-1.5">
                      <Layers size={14} className="text-emerald-500" />
                      3. Cluster B % Load Split Preview ({dateStr})
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Unique task names &amp; schedules generated per Cluster B % tier. Review &amp; click Assign below.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {(ws.successfullyAllocatedStudents > 0 || splitPreviewData?.assignedAt || activePub) && (
                      <button
                        type="button"
                        disabled={deletingClusterBLoads}
                        onClick={handleDeleteAllClusterBLoads}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-black cursor-pointer shadow-sm"
                      >
                        {deletingClusterBLoads ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
                        {deletingClusterBLoads ? 'Deleting...' : 'Delete Cluster B Loads'}
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={assigningSplit || selectedSourceTaskIds.length === 0}
                      onClick={handleAssignSplitLoad}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-black cursor-pointer shadow-sm"
                    >
                      {assigningSplit ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                      {assigningSplit ? 'Assigning Load...' : 'Assign Load to Cluster B'}
                    </button>
                  </div>
                </div>

                {/* Live Allocation Progress Banner inside Preview Section */}
                {assigningSplit && assignProgress && (
                  <div className="rounded-2xl border border-indigo-400/50 dark:border-indigo-500/40 bg-indigo-50/90 dark:bg-indigo-950/55 p-3.5 shadow-sm space-y-2.5 animate-fadeIn">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                          {assignProgress.phase === 'completed'
                            ? <CheckCircle2 size={16} />
                            : <Loader2 size={16} className="animate-spin" />}
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-black text-indigo-950 dark:text-white">
                              {assignProgress.phase === 'completed'
                                ? 'Allocation Complete'
                                : 'Allocating Cluster B Tasks — Please Wait...'}
                            </span>
                            {assignProgress.tierPercent && (
                              <span className="px-2 py-0.5 rounded-full bg-indigo-600 text-white text-[10px] font-black">
                                {assignProgress.tierPercent}% Tier
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] font-bold text-indigo-700 dark:text-indigo-200 truncate">
                            {assignProgress.currentTaskTitle
                              ? `Currently Allocating: ${assignProgress.currentTaskTitle}`
                              : assignProgress.message}
                          </p>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="text-sm font-black text-indigo-700 dark:text-indigo-300 tabular-nums">
                          {assignProgress.percent || 0}%
                        </span>
                        {assignProgress.totalStudents > 0 && (
                          <p className="text-[10px] font-bold text-slate-500 dark:text-slate-400 tabular-nums">
                            {assignProgress.completedStudents || 0}/{assignProgress.totalStudents} students
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="w-full h-2 rounded-full bg-indigo-200/70 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-indigo-600 via-violet-500 to-emerald-500 transition-all duration-300"
                        style={{ width: `${Math.min(100, Math.max(5, assignProgress.percent || 0))}%` }}
                      />
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
                  {splitPreviewData.tierSummaries.map(tier => {
                    const activeTierPct = Number(assignProgress?.tierPercent || 0);
                    const tierListOrder = [100, 75, 50, 25];
                    const activeTierIdx = tierListOrder.indexOf(activeTierPct);
                    const thisTierIdx = tierListOrder.indexOf(Number(tier.percent));
                    const isTierAllocating = Boolean(assigningSplit && tier.tasks.length > 0 && activeTierPct === Number(tier.percent));
                    const isTierDone = Boolean(
                      assigningSplit && tier.tasks.length > 0 && (
                        assignProgress?.phase === 'completed' ||
                        (activeTierIdx > -1 && thisTierIdx < activeTierIdx)
                      )
                    );

                    return (
                      <div
                        key={tier.percent}
                        className={`rounded-xl border p-3 flex flex-col justify-between space-y-2.5 transition-all ${
                          isTierAllocating
                            ? 'border-indigo-500 ring-2 ring-indigo-500/35 bg-indigo-50/60 dark:bg-indigo-950/35'
                            : isTierDone
                            ? 'border-emerald-500/60 bg-emerald-50/40 dark:bg-emerald-950/20'
                            : 'border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40'
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2 mb-1.5">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-black bg-indigo-600 text-white">
                              {tier.percent}% Load
                            </span>
                            {isTierAllocating ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-700 dark:text-indigo-200 text-[10px] font-black">
                                <Loader2 size={10} className="animate-spin" /> Allocating...
                              </span>
                            ) : isTierDone ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-[10px] font-black">
                                <CheckCircle2 size={10} /> Allocated
                              </span>
                            ) : assigningSplit && tier.tasks.length > 0 ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 text-[10px] font-bold">
                                Queued
                              </span>
                            ) : (
                              <span className="text-[11px] font-extrabold text-slate-600 dark:text-slate-300">
                                {tier.studentCount} Student{tier.studentCount === 1 ? '' : 's'}
                              </span>
                            )}
                          </div>

                          <div className="text-[11px] font-bold text-indigo-700 dark:text-indigo-300 bg-indigo-500/10 border border-indigo-500/20 rounded-lg px-2 py-1 mb-2 flex items-center justify-between gap-2">
                            <span>{tier.windowLabel ? `${tier.windowLabel} (${tier.allocatedWorkingHours || 0}h)` : 'No scheduled slots'}</span>
                            <span className="shrink-0 font-black">{tier.tasksPerStudent ?? tier.tasks.length} task{(tier.tasksPerStudent ?? tier.tasks.length) === 1 ? '' : 's'}</span>
                          </div>

                          {tier.tasks.length === 0 ? (
                            <div className="text-[11px] text-slate-400 italic py-3 text-center">
                              {tier.studentCount === 0 ? 'No students in this % tier' : '0 tasks (excluded or 0 quota)'}
                            </div>
                          ) : (
                            <div className="space-y-1.5 max-h-44 overflow-y-auto pr-0.5">
                              {tier.tasks.map((t, idx) => {
                                const taskTitle = t.allocatedTitle || t.title || '';
                                const isTaskActive = Boolean(
                                  isTierAllocating &&
                                  (assignProgress?.currentTaskTitle === taskTitle || (!assignProgress?.studentName && idx === 0))
                                );
                                const completedCountInTier = assignProgress?.completedTasksCount || 0;
                                const tierPriorTasks = (splitPreviewData.tierSummaries || [])
                                  .filter(x => Number(x.percent) > Number(tier.percent))
                                  .reduce((acc, x) => acc + (x.tasks?.length || 0), 0);
                                const globalTaskIdx = tierPriorTasks + idx;
                                const isTaskDone = Boolean(
                                  assigningSplit && (isTierDone || assignProgress?.phase === 'completed' || globalTaskIdx < completedCountInTier)
                                );
                                const isTaskSteppingNow = Boolean(
                                  assigningSplit && !isTaskDone && (isTaskActive || globalTaskIdx === completedCountInTier)
                                );

                                return (
                                  <div
                                    key={`${tier.percent}_${t.taskId}_${idx}`}
                                    className={`p-2 rounded-lg border text-[11px] transition-all ${
                                      isTaskSteppingNow
                                        ? 'bg-indigo-600/15 border-indigo-500 shadow-xs'
                                        : isTaskDone
                                        ? 'bg-emerald-500/10 border-emerald-500/40'
                                        : 'bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-700/70'
                                    }`}
                                  >
                                    <div className="flex items-center justify-between gap-1.5">
                                      <div className="font-black text-slate-900 dark:text-white truncate flex-1" title={taskTitle}>
                                        {taskTitle}
                                      </div>
                                      {isTaskSteppingNow && (
                                        <span className="inline-flex items-center gap-1 text-[10px] font-black text-indigo-600 dark:text-indigo-300 shrink-0">
                                          <Loader2 size={11} className="animate-spin" />
                                          Allocating
                                        </span>
                                      )}
                                      {isTaskDone && !isTaskSteppingNow && (
                                        <span className="inline-flex items-center gap-1 text-[10px] font-black text-emerald-600 dark:text-emerald-400 shrink-0">
                                          <CheckCircle2 size={11} />
                                          Done
                                        </span>
                                      )}
                                    </div>
                                    <div className="text-[10px] text-slate-500 dark:text-slate-400">
                                      {t.scheduleSlotLabel || 'Scheduled'}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Section 1: Dashboard Overview */}
      <div className="space-y-2">
        <h2 className="text-xs font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5 px-1">
          <Users size={14} className="text-indigo-500" />
          Cluster Membership &amp; Preference Overview
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-5 lg:grid-cols-10 gap-2.5">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-3 shadow-xs">
            <div className="text-[10px] font-black uppercase text-slate-400">Total Students</div>
            <div className="text-xl font-black text-slate-900 dark:text-white mt-0.5">{ov.totalStudents || 0}</div>
          </div>
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-indigo-200/70 dark:border-indigo-900/40 p-3 shadow-xs">
            <div className="text-[10px] font-black uppercase text-indigo-500">Cluster A</div>
            <div className="text-xl font-black text-indigo-600 dark:text-indigo-400 mt-0.5">{ov.clusterACount || 0}</div>
          </div>
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-emerald-200/70 dark:border-emerald-900/40 p-3 shadow-xs">
            <div className="text-[10px] font-black uppercase text-emerald-500">Cluster B</div>
            <div className="text-xl font-black text-emerald-600 dark:text-emerald-400 mt-0.5">{ov.clusterBCount || 0}</div>
          </div>
          {[100, 75, 50, 25].map(pct => (
            <div key={pct} className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-3 shadow-xs">
              <div className="text-[10px] font-black uppercase text-slate-400">{pct}% Tier</div>
              <div className="text-xl font-black text-slate-900 dark:text-white mt-0.5">{ov.percentCounts?.[pct] || 0}</div>
            </div>
          ))}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-amber-200/70 dark:border-amber-900/40 p-3 shadow-xs">
            <div className="text-[10px] font-black uppercase text-amber-600 flex items-center gap-1"><Sun size={10} /> No Sun</div>
            <div className="text-xl font-black text-amber-600 dark:text-amber-400 mt-0.5">{ov.exclusionCounts?.noSunday || 0}</div>
          </div>
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-purple-200/70 dark:border-purple-900/40 p-3 shadow-xs">
            <div className="text-[10px] font-black uppercase text-purple-600">No Fest</div>
            <div className="text-xl font-black text-purple-600 dark:text-purple-400 mt-0.5">{ov.exclusionCounts?.noFestival || 0}</div>
          </div>
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-sky-200/70 dark:border-sky-900/40 p-3 shadow-xs">
            <div className="text-[10px] font-black uppercase text-sky-600 flex items-center gap-1"><Home size={10} /> No WFH</div>
            <div className="text-xl font-black text-sky-600 dark:text-sky-400 mt-0.5">{ov.exclusionCounts?.noDailyWfh || 0}</div>
          </div>
        </div>
      </div>

      {/* Section 2: Student Workloads & Individual Inspection */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div>
            <h2 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
              <UserCheck size={16} className="text-indigo-500" />
              Student Workload Directory ({filteredStudents.length})
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Select any student to inspect approved percentage, allocated time window, completed vs pending tasks, and daily performance.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search student or roll..."
                className="pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs w-48 sm:w-56"
              />
            </div>

            {['all', 'needs_review', 'failed'].map(mode => (
              <button
                key={mode}
                type="button"
                onClick={() => setQuickFilter(mode)}
                className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold cursor-pointer ${
                  quickFilter === mode
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {mode === 'all' ? 'All' : mode === 'needs_review' ? 'Needs Review' : 'Failed'}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-[10px] font-black uppercase tracking-wider text-slate-500">
                <th className="py-3 px-3">Student</th>
                <th className="py-3 px-3">Batch &amp; Mentor</th>
                <th className="py-3 px-3">Approved Cluster</th>
                <th className="py-3 px-3">Percentage &amp; Schedule Window</th>
                <th className="py-3 px-3 text-center">Status</th>
                <th className="py-3 px-3 text-center">Allocated / Done / Pending</th>
                <th className="py-3 px-3 text-center">Daily Performance</th>
                <th className="py-3 px-3 text-right">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
              {filteredStudents.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    No students match the current Batch / Mentor / Cluster / Search filters.
                  </td>
                </tr>
              ) : (
                filteredStudents.map(row => {
                  const s = row.student || {};
                  const wp = row.weeklyPerformance || {};
                  const ex = row.exclusionPreferences || {};
                  const stMeta = ALLOC_STATE_BADGE[row.allocationState] || ALLOC_STATE_BADGE.unassigned;

                  return (
                    <tr key={`${row.batch?._id}_${s._id}`} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                      <td className="py-3 px-3">
                        <div className="font-extrabold text-slate-900 dark:text-white">{s.name}</div>
                        <div className="text-[10px] text-slate-400">{s.rollNumber || s.email || '—'}</div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-bold text-slate-700 dark:text-slate-200">{row.batch?.batchName}</div>
                        <div className="text-[10px] text-slate-400">Mentor: {row.mentorName}</div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <ClusterBadge
                          name={row.approvedCluster?.name || 'Unassigned'}
                          color={row.approvedCluster?.tier === 'B' ? 'emerald' : 'indigo'}
                        />
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex flex-wrap items-center gap-1">
                          <span className="px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 font-black text-[10px]">
                            {row.approvedWorkloadPercent}%
                          </span>
                          {ex.excludeDailyWfhWorkload && <span className="px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-700 dark:text-sky-300 text-[10px] font-bold">No WFH</span>}
                          {ex.excludeSundayWorkload && <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10px] font-bold">No Sun</span>}
                          {ex.excludeFestivalWorkload && <span className="px-1.5 py-0.5 rounded bg-purple-500/15 text-purple-700 dark:text-purple-300 text-[10px] font-bold">No Fest</span>}
                        </div>
                        {row.scheduleWindowLabel && (
                          <div className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 mt-1">
                            Window: {row.scheduleWindowLabel}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 text-center whitespace-nowrap">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${stMeta.cls}`} title={row.allocationError || ''}>
                          {stMeta.label}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-center font-black">
                        <span className="text-slate-800 dark:text-white">{wp.totalAllocated || 0}</span> /{' '}
                        <span className="text-emerald-600">{wp.completedCount || 0}</span> /{' '}
                        <span className="text-amber-600">{wp.pendingCount || 0}</span>
                      </td>
                      <td className="py-3 px-3 text-center">
                        <div className="font-black text-indigo-600 dark:text-indigo-400">{wp.completionRatePct ?? 0}% done</div>
                        <div className="text-[10px] text-slate-400">
                          {wp.performancePct !== null && wp.performancePct !== undefined ? `${wp.performancePct}% score` : 'Not graded'}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => openStudentDetails(row)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 hover:bg-indigo-100 text-indigo-700 dark:text-indigo-300 font-bold cursor-pointer"
                        >
                          <Eye size={12} /> View Student
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Allocation History Modal */}
      {showHistoryModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl max-w-3xl w-full max-h-[88vh] flex flex-col overflow-hidden text-xs">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                <History size={17} className="text-indigo-500" />
                Daily Allocation History ({dateStr})
              </h3>
              <button
                type="button"
                onClick={() => setShowHistoryModal(false)}
                className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-3">
              {activeHistory.length === 0 ? (
                <div className="py-10 text-center text-slate-400">No allocation runs recorded for this batch on {dateStr} yet.</div>
              ) : (
                activeHistory.map(run => (
                  <div key={run._id} className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-black text-slate-900 dark:text-white">
                        {run.runType.replace('_', ' ').toUpperCase()} &bull; Pub v{run.publicationVersion}
                      </span>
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
                      Succeeded: <strong>{run.succeededStudents}</strong> &bull; Failed: <strong>{run.failedStudents}</strong> &bull; Tasks: <strong>{run.totalTasksAllocated}</strong> &bull; Notified: <strong>{run.notificationsSent}</strong> &bull; By {run.approvedByName}
                    </div>
                    {run.approvalNote && <div className="italic text-slate-600 dark:text-slate-300">Note: {run.approvalNote}</div>}
                    {Array.isArray(run.errors) && run.errors.length > 0 && (
                      <div className="p-2 rounded-xl bg-rose-500/10 text-rose-700 dark:text-rose-300 text-[10px]">
                        {run.errors.map((e, i) => <div key={i}>&bull; {e.studentName}: {e.message}</div>)}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Individual Student Details Modal */}
      {(studentDetails || studentModalLoading) && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden text-xs">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <TrendingUp size={18} className="text-indigo-500" />
                  {(studentDetails?.student?.name || studentDetails?.summaryOnly?.student?.name || 'Student')} — Daily Workload Details
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {studentDetails?.batch?.batchName || studentDetails?.summaryOnly?.batch?.batchName} &bull; {dateStr}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setStudentDetails(null)}
                className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {studentModalLoading || studentDetails?.summaryOnly ? (
              <div className="p-14 flex items-center justify-center gap-2 text-slate-500 font-bold">
                <Loader2 size={20} className="animate-spin text-indigo-500" /> Loading real student workload, submissions &amp; grades...
              </div>
            ) : (
              <div className="p-5 overflow-y-auto space-y-4">
                {/* Student Preference & Weekly Performance Cards */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
                    <div className="text-[10px] font-black uppercase text-slate-400">Approved Cluster &amp; Preferences</div>
                    <div className="flex flex-wrap items-center gap-2">
                      <ClusterBadge
                        name={studentDetails.approvedCluster?.name || 'Unassigned'}
                        color={studentDetails.approvedCluster?.tier === 'B' ? 'emerald' : 'indigo'}
                      />
                      <span className="px-2.5 py-0.5 rounded-full bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 font-black text-[11px]">
                        {studentDetails.approvedWorkloadPercent}% Workload
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span className={`px-2 py-0.5 rounded font-bold ${studentDetails.exclusionPreferences?.excludeSundayWorkload ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300' : 'bg-slate-200/70 dark:bg-slate-700 text-slate-500'}`}>
                        Sunday: {studentDetails.exclusionPreferences?.excludeSundayWorkload ? 'Excluded' : 'Included'}
                      </span>
                      <span className={`px-2 py-0.5 rounded font-bold ${studentDetails.exclusionPreferences?.excludeFestivalWorkload ? 'bg-purple-500/15 text-purple-700 dark:text-purple-300' : 'bg-slate-200/70 dark:bg-slate-700 text-slate-500'}`}>
                        Festival: {studentDetails.exclusionPreferences?.excludeFestivalWorkload ? 'Excluded' : 'Included'}
                      </span>
                      <span className={`px-2 py-0.5 rounded font-bold ${studentDetails.exclusionPreferences?.excludeDailyWfhWorkload ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300' : 'bg-slate-200/70 dark:bg-slate-700 text-slate-500'}`}>
                        Daily WFH: {studentDetails.exclusionPreferences?.excludeDailyWfhWorkload ? 'Excluded' : 'Included'}
                      </span>
                    </div>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
                    <div className="text-[10px] font-black uppercase text-slate-400">Daily Performance Summary</div>
                    <div className="grid grid-cols-4 gap-2 text-center">
                      <div>
                        <div className="text-base font-black text-slate-900 dark:text-white">{studentDetails.weeklyPerformance?.totalAllocated || 0}</div>
                        <div className="text-[10px] text-slate-400">Allocated</div>
                      </div>
                      <div>
                        <div className="text-base font-black text-emerald-600">{studentDetails.weeklyPerformance?.completedCount || 0}</div>
                        <div className="text-[10px] text-slate-400">Completed</div>
                      </div>
                      <div>
                        <div className="text-base font-black text-amber-600">{studentDetails.weeklyPerformance?.pendingCount || 0}</div>
                        <div className="text-[10px] text-slate-400">Pending</div>
                      </div>
                      <div>
                        <div className="text-base font-black text-indigo-600">{studentDetails.weeklyPerformance?.completionRatePct || 0}%</div>
                        <div className="text-[10px] text-slate-400">Completion</div>
                      </div>
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Graded Score: <strong>{studentDetails.weeklyPerformance?.totalMarksObtained || 0} / {studentDetails.weeklyPerformance?.gradedMaxMarks || 0}</strong>{' '}
                      {studentDetails.weeklyPerformance?.performancePct !== null && studentDetails.weeklyPerformance?.performancePct !== undefined
                        ? `(${studentDetails.weeklyPerformance.performancePct}%)`
                        : '(No graded submissions yet)'}
                    </div>
                  </div>
                </div>

                {/* Task Filter Tabs: Allocated / Completed / Pending */}
                <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
                  {[
                    { key: 'allocated', label: `Allocated Tasks (${studentDetails.allocatedTasks?.length || 0})` },
                    { key: 'completed', label: `Completed Tasks (${studentDetails.completedTasks?.length || 0})` },
                    { key: 'pending', label: `Pending Tasks (${studentDetails.pendingTasks?.length || 0})` }
                  ].map(tab => (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setStudentTaskTab(tab.key)}
                      className={`px-3 py-1.5 rounded-xl font-bold cursor-pointer flex items-center gap-1.5 ${
                        studentTaskTab === tab.key
                          ? 'bg-indigo-600 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <ListChecks size={13} /> {tab.label}
                    </button>
                  ))}
                </div>

                {/* Task List */}
                <div className="space-y-2">
                  {(() => {
                    const list = studentTaskTab === 'completed'
                      ? (studentDetails.completedTasks || [])
                      : studentTaskTab === 'pending'
                      ? (studentDetails.pendingTasks || [])
                      : (studentDetails.allocatedTasks || []);
                    if (list.length === 0) {
                      return <div className="py-8 text-center text-slate-400 font-bold">No tasks in this view for {dateStr}.</div>;
                    }
                    return list.map((t, idx) => (
                      <div key={`${t.taskId}_${idx}`} className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2">
                        <div className="space-y-0.5 min-w-0">
                          <div className="font-extrabold text-slate-900 dark:text-white flex flex-wrap items-center gap-2">
                            <span>{t.title}</span>
                            <span className="px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-[10px] font-bold">
                              {t.workloadCategory?.replace('_', ' ')}
                            </span>
                            {t.isManualOverride && (
                              <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10px] font-bold inline-flex items-center gap-1">
                                <Wrench size={10} /> Manual Override
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            Category: {t.taskCategory}
                            {t.scheduledAt ? ` • Start: ${formatDateShortIST(t.scheduledAt)}` : ''}
                            {` • Due: ${formatDateShortIST(t.dueDate)}`}
                            {` • Max Marks: ${t.maxMarks}`}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          {t.isCompleted ? (
                            <div>
                              <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-black text-[10px]">
                                Completed
                              </span>
                              <div className="text-[10px] text-slate-500 mt-0.5">
                                {t.marksObtained !== null && t.marksObtained !== undefined
                                  ? `Score: ${t.marksObtained}/${t.maxMarks}`
                                  : `Submitted ${formatDateShortIST(t.submittedAt)}`}
                              </div>
                            </div>
                          ) : (
                            <span className={`px-2.5 py-0.5 rounded-full font-black text-[10px] ${
                              t.isOverdue
                                ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                                : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                            }`}>
                              {t.isOverdue ? 'Overdue / Pending' : 'Pending'}
                            </span>
                          )}
                        </div>
                      </div>
                    ));
                  })()}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default SaruWorkloadDashboard;
