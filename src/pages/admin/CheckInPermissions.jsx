import { useState, useEffect, useMemo } from 'react';
import { useOutletContext } from 'react-router-dom';
import axios from 'axios';
import { 
  Loader2, ShieldCheck, Search, CheckCircle2, XCircle, Users, 
  RefreshCw, Clock, Calendar, Building2, Home, Layers, Save,
  Sliders, AlertCircle, Lock, Unlock, ClipboardCheck, UserCheck,
  Copy, LayoutGrid, ChevronUp, ChevronDown, PartyPopper, Sparkles
} from 'lucide-react';
import Swal from 'sweetalert2';
import Loader from '../../components/Loader';
import ClusterBadge from '../../components/ClusterBadge';
import ClusterManagerModal from '../../components/ClusterManagerModal';
import SaruAiAvatar from '../../components/SaruAiAvatar';
import FestivalDatesModal from '../../components/FestivalDatesModal';
import { useAuth } from '../../context/AuthContext';
import { isSundayIST } from '../../utils/taskFormatter';

const hasAssignedAttendanceRecord = (att) => {
  if (!att) return false;
  if (!att.isLeave && att.status !== 'Leave') return true;
  return Boolean(
    att.isActive ||
    (att.onsiteDurationSeconds || 0) > 0 ||
    (att.wfhDurationSeconds || 0) > 0 ||
    (att.sessionDurationSeconds || 0) > 0
  );
};

const isClusterBDef = (cl) => Boolean(cl && (cl.workloadType === 'B' || /cluster\s*b/i.test(cl.name || '')));

const CheckInPermissions = () => {
  const { user, selectedBatchId, batchesList, socket } = useAuth();
  const { themeColor, activeTheme } = useOutletContext();
  const [batches, setBatches] = useState([]);
  const [allStudents, setAllStudents] = useState([]);
  const [accessGrants, setAccessGrants] = useState([]);
  const [todayLeaves, setTodayLeaves] = useState([]);
  const [todayAttendances, setTodayAttendances] = useState([]);
  const [selectedStudents, setSelectedStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [hasLoadedBatchData, setHasLoadedBatchData] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [grantingAccess, setGrantingAccess] = useState(false);
  const [savingWorkload, setSavingWorkload] = useState(false);
  const [isWorkloadLocked, setIsWorkloadLocked] = useState(true);
  const [clusters, setClusters] = useState([]);
  const [selectedClusterKey, setSelectedClusterKey] = useState('batch'); // 'batch' | clusterId
  const [workloadsByCluster, setWorkloadsByCluster] = useState({});
  const [previousWorkloadsDateStr, setPreviousWorkloadsDateStr] = useState('');
  const [previousWorkloadsByCluster, setPreviousWorkloadsByCluster] = useState({});
  const [workloadViewMode, setWorkloadViewMode] = useState('matrix'); // 'matrix' | 'single'
  const [isWorkloadCollapsed, setIsWorkloadCollapsed] = useState(false);
  const [matrixDrafts, setMatrixDrafts] = useState({});
  const [copyingPrevious, setCopyingPrevious] = useState(false);
  const [overridingWorkloads, setOverridingWorkloads] = useState(false);
  const [clusterFilter, setClusterFilter] = useState('all'); // 'all' | 'unassigned' | clusterId
  const [clusterModalOpen, setClusterModalOpen] = useState(false);
  const [festivalDates, setFestivalDates] = useState([]);
  const [todayFestival, setTodayFestival] = useState(null);
  const [festivalModalOpen, setFestivalModalOpen] = useState(false);
  const [clusterBTierBreakdown, setClusterBTierBreakdown] = useState({
    totalStudents: 0,
    percentCounts: { 100: 0, 75: 0, 50: 0, 25: 0 },
    exclusionCounts: { noSunday: 0, noFestival: 0, noDailyWfh: 0 }
  });

  // Daily Workload Record State
  const [dailyWorkload, setDailyWorkload] = useState({
    onsiteAllocated: true,
    onsiteMinHours: 4,
    onsiteMaxHours: 10,
    wfhAllocated: true,
    wfhMinHours: 4,
    wfhMaxHours: 10,
    autoWfhEnabled: true,
    autoWfhTime: '19:00',
    autoOnsiteCheckoutEnabled: true,
    autoOnsiteCheckoutTime: '17:00',
    notes: ''
  });

  const format12Hour = (time24 = '19:00') => {
    if (!time24) return '';
    const [h, m] = time24.split(':');
    let hour = parseInt(h, 10);
    const ampm = hour >= 12 ? 'PM' : 'AM';
    hour = hour % 12 || 12;
    return `${String(hour).padStart(2, '0')}:${m || '00'} ${ampm}`;
  };

  // Filters, Sorting & Quick-Select Eligibility Criteria
  const [searchTerm, setSearchTerm] = useState('');
  const [accessFilter, setAccessFilter] = useState('all'); // all, on-site, wfh, leave, none
  const [sortBy, setSortBy] = useState('name-asc'); // name-asc, name-desc, roll-asc, roll-desc
  const [eligibilityByStudent, setEligibilityByStudent] = useState({});
  const [eligibilitySummary, setEligibilitySummary] = useState({
    totalPrevTasks: 0,
    completedAllPrevTasksCount: 0,
    presentYesterdayCount: 0,
    bothSatisfiedCount: 0,
    yesterdayDateStr: ''
  });
  const [selectAllPrevTasksCompleted, setSelectAllPrevTasksCompleted] = useState(false);
  const [selectPresentYesterday, setSelectPresentYesterday] = useState(false);

  const fetchData = async () => {
    try {
      if (!hasLoadedBatchData) setLoading(true);
      else setRefreshing(true);
      const fetchedBatches = batchesList?.length > 0
        ? batchesList
        : (await axios.get('/batches')).data;
      const normalized = Array.isArray(fetchedBatches) ? fetchedBatches : [];
      setBatches(normalized);
      // Keep loading=true until initial batch settings & students finish when batches exist
      if (normalized.length === 0) {
        setLoading(false);
        setHasLoadedBatchData(true);
      }
    } catch (error) {
      console.error('Error fetching batches:', error);
      setLoading(false);
      setHasLoadedBatchData(true);
    } finally {
      setRefreshing(false);
    }
  };

  const effectiveBatchId = (selectedBatchId && selectedBatchId !== 'all')
    ? selectedBatchId
    : (batches.length > 0 ? batches[0]._id : '');

  const DEFAULT_WORKLOAD_STATE = {
    onsiteAllocated: true,
    onsiteMinHours: 4,
    onsiteMaxHours: 10,
    wfhAllocated: true,
    wfhMinHours: 4,
    wfhMaxHours: 10,
    autoWfhEnabled: true,
    autoWfhTime: '19:00',
    autoOnsiteCheckoutEnabled: true,
    autoOnsiteCheckoutTime: '17:00',
    notes: ''
  };

  const toEditableWorkload = (dw, fallback = DEFAULT_WORKLOAD_STATE) => {
    if (!dw) return { ...fallback };
    return {
      onsiteAllocated: dw.onsiteAllocated ?? true,
      onsiteMinHours: dw.onsiteMinHours ?? 4,
      onsiteMaxHours: dw.onsiteMaxHours ?? 10,
      wfhAllocated: dw.wfhAllocated ?? true,
      wfhMinHours: dw.wfhMinHours ?? 4,
      wfhMaxHours: dw.wfhMaxHours ?? 10,
      autoWfhEnabled: dw.autoWfhEnabled ?? true,
      autoWfhTime: dw.autoWfhTime || '19:00',
      autoOnsiteCheckoutEnabled: dw.autoOnsiteCheckoutEnabled ?? true,
      autoOnsiteCheckoutTime: dw.autoOnsiteCheckoutTime || '17:00',
      notes: dw.notes || ''
    };
  };

  const buildMatrixDrafts = (batchClusters, wlMap) => {
    const list = Array.isArray(batchClusters) ? batchClusters : [];
    const keys = ['batch', ...list.map(c => c._id)];
    const drafts = {};
    const batchFallback = toEditableWorkload(wlMap?.['batch']);
    const clusterACand = list.find(cl => !isClusterBDef(cl) && /cluster[\s_-]*a\b/i.test(cl?.name || '')) || list.find(cl => !isClusterBDef(cl)) || null;
    const clusterAFallback = clusterACand ? toEditableWorkload(wlMap?.[clusterACand._id] || wlMap?.['batch'], batchFallback) : batchFallback;
    keys.forEach(k => {
      const clusterObj = list.find(c => c._id === k);
      const fb = isClusterBDef(clusterObj) ? clusterAFallback : batchFallback;
      drafts[k] = toEditableWorkload(wlMap?.[k] || (isClusterBDef(clusterObj) ? (wlMap?.[clusterACand?._id] || wlMap?.['batch']) : wlMap?.['batch']), fb);
    });
    return drafts;
  };

  const applyWorkloadFromMap = (clusterKey, wlMap) => {
    const dw = wlMap?.[clusterKey] || wlMap?.['batch'] || null;
    setDailyWorkload(toEditableWorkload(dw));
  };

  const handleSelectWorkloadCluster = (nextKey, syncFilter = true) => {
    setSelectedClusterKey(nextKey);
    applyWorkloadFromMap(nextKey, workloadsByCluster);
    if (syncFilter) {
      const nextFilter = nextKey === 'batch' ? 'all' : nextKey;
      setClusterFilter(nextFilter);
      setSelectAllPrevTasksCompleted(false);
      setSelectPresentYesterday(false);
      setSelectedStudents([]);
    }
  };

  const editableClusters = useMemo(() => clusters.filter(cl => !isClusterBDef(cl)), [clusters]);
  const autoClusterB = useMemo(() => clusters.find(cl => isClusterBDef(cl)) || null, [clusters]);

  const clusterBAutoSummary = useMemo(() => {
    if (!autoClusterB) return null;
    const scaleHours = (hrs, pct) => {
      const n = Number(hrs);
      if (!Number.isFinite(n) || n <= 0) return 0;
      if (pct === 100) return n;
      const rounded = Math.round(((n * pct) / 100) * 2) / 2;
      return Math.max(0.5, rounded);
    };
    const clusterACand = clusters.find(cl => !isClusterBDef(cl) && /cluster[\s_-]*a\b/i.test(cl?.name || '')) || clusters.find(cl => !isClusterBDef(cl)) || null;
    const sourceKey = clusterACand ? String(clusterACand._id) : 'batch';

    const src = (workloadViewMode === 'single' && (selectedClusterKey === sourceKey || selectedClusterKey === 'batch'))
      ? dailyWorkload
      : (matrixDrafts?.[sourceKey] || workloadsByCluster?.[sourceKey] || matrixDrafts?.batch || workloadsByCluster?.batch || dailyWorkload);

    const osOn = Boolean(src?.onsiteAllocated);
    const osMin = Number(src?.onsiteMinHours) || 0;
    const osMax = Number(src?.onsiteMaxHours) || 10;
    const wfhOn = Boolean(src?.wfhAllocated);
    const wfhMin = Number(src?.wfhMinHours) || 0;
    const wfhMax = Number(src?.wfhMaxHours) || 10;

    const bKey = String(autoClusterB._id);
    const bDraft = workloadViewMode === 'matrix'
      ? (matrixDrafts?.[bKey] || workloadsByCluster?.[bKey] || src)
      : (workloadsByCluster?.[bKey] || src);
    const autoOnsiteCheckoutEnabled = Boolean(bDraft?.autoOnsiteCheckoutEnabled ?? src?.autoOnsiteCheckoutEnabled);
    const autoOnsiteCheckoutTime = bDraft?.autoOnsiteCheckoutTime || src?.autoOnsiteCheckoutTime || '17:00';
    const autoWfhEnabled = Boolean(bDraft?.autoWfhEnabled ?? src?.autoWfhEnabled);
    const autoWfhTime = bDraft?.autoWfhTime || src?.autoWfhTime || '19:00';

    const totalBStudents = clusterBTierBreakdown?.totalStudents > 0
      ? clusterBTierBreakdown.totalStudents
      : (Number(autoClusterB?.studentCount) || 0);
    const pctCounts = clusterBTierBreakdown?.percentCounts || { 100: 0, 75: 0, 50: 0, 25: 0 };
    const ex = clusterBTierBreakdown?.exclusionCounts || { noSunday: 0, noFestival: 0, noDailyWfh: 0 };

    // Keep On-Site hours the same for all students; scale only WFH hours by chosen %
    const tiers = [100, 75, 50, 25].map(pct => ({
      pct,
      students: pctCounts[pct] || 0,
      osAllocated: osOn,
      osMin: osOn ? osMin : 0,
      osMax: osOn ? osMax : 0,
      wfhAllocated: wfhOn,
      wfhMin: wfhOn ? scaleHours(wfhMin, pct) : 0,
      wfhMax: wfhOn ? scaleHours(wfhMax, pct) : 0
    }));

    return {
      sourceLabel: clusterACand?.name || 'Batch Default',
      clusterBKey: bKey,
      totalStudents: totalBStudents,
      exclusions: ex,
      autoOnsiteCheckoutEnabled,
      autoOnsiteCheckoutTime,
      autoWfhEnabled,
      autoWfhTime,
      tiers
    };
  }, [autoClusterB, clusters, workloadViewMode, selectedClusterKey, dailyWorkload, matrixDrafts, workloadsByCluster, clusterBTierBreakdown]);

  const handleClusterFilterChange = (nextFilter) => {
    setClusterFilter(nextFilter);
    setSelectAllPrevTasksCompleted(false);
    setSelectPresentYesterday(false);
    setSelectedStudents([]);
    const pickedCluster = clusters.find(c => c._id === nextFilter);
    const nextWorkloadKey = (nextFilter === 'all' || nextFilter === 'unassigned' || isClusterBDef(pickedCluster))
      ? 'batch'
      : nextFilter;
    setSelectedClusterKey(nextWorkloadKey);
    applyWorkloadFromMap(nextWorkloadKey, workloadsByCluster);
  };

  const applyBatchAccessPayload = (studentsData, accessData, resetSelection = false) => {
    const grants = Array.isArray(accessData) ? accessData : (accessData?.grants || []);
    const leaves = Array.isArray(accessData?.leaves) ? accessData.leaves : [];
    const atts = accessData?.attendances || [];
    const batchClusters = Array.isArray(accessData?.clusters)
      ? accessData.clusters
      : (resetSelection ? [] : clusters);
    const wlMap = accessData?.dailyWorkloadsByCluster || (resetSelection ? {} : workloadsByCluster);
    const prevWlDateStr = resetSelection
      ? (accessData?.previousWorkloadsDateStr || '')
      : (accessData?.previousWorkloadsDateStr ?? previousWorkloadsDateStr);
    const prevWlMap = resetSelection
      ? (accessData?.previousWorkloadsByCluster || {})
      : (accessData?.previousWorkloadsByCluster ?? previousWorkloadsByCluster);
    const eligMap = accessData?.eligibilityByStudent || {};
    const eligSummary = accessData?.eligibilitySummary || {
      totalPrevTasks: 0,
      completedAllPrevTasksCount: 0,
      presentYesterdayCount: 0,
      bothSatisfiedCount: 0,
      yesterdayDateStr: ''
    };

    if (Array.isArray(studentsData)) setAllStudents(studentsData);
    setAccessGrants(grants);
    setTodayLeaves(leaves);
    setTodayAttendances(atts);
    setClusters(batchClusters);
    setWorkloadsByCluster(wlMap);
    setPreviousWorkloadsDateStr(prevWlDateStr);
    setPreviousWorkloadsByCluster(prevWlMap);
    setMatrixDrafts(buildMatrixDrafts(batchClusters, wlMap));
    setEligibilityByStudent(eligMap);
    setEligibilitySummary(eligSummary);
    if (Array.isArray(accessData?.festivalDates) || resetSelection) {
      setFestivalDates(Array.isArray(accessData?.festivalDates) ? accessData.festivalDates : []);
      setTodayFestival(accessData?.todayFestival || null);
    }
    if (accessData?.clusterBTierBreakdown || resetSelection) {
      setClusterBTierBreakdown(accessData?.clusterBTierBreakdown || {
        totalStudents: 0,
        percentCounts: { 100: 0, 75: 0, 50: 0, 25: 0 },
        exclusionCounts: { noSunday: 0, noFestival: 0, noDailyWfh: 0 }
      });
    }

    let activeKey = selectedClusterKey;
    if (resetSelection) {
      setSelectAllPrevTasksCompleted(false);
      setSelectPresentYesterday(false);
      setSelectedStudents([]);
      const validEditable = batchClusters.filter(c => !isClusterBDef(c));
      activeKey = (selectedClusterKey !== 'batch' && !validEditable.some(c => c._id === selectedClusterKey))
        ? 'batch'
        : selectedClusterKey;
      if (activeKey !== selectedClusterKey) setSelectedClusterKey(activeKey);
      if (clusterFilter !== 'all' && clusterFilter !== 'unassigned' && !batchClusters.some(c => c._id === clusterFilter)) {
        setClusterFilter('all');
      }
    }
    applyWorkloadFromMap(activeKey, wlMap);
  };

  const fetchBatchStudentsAndAccess = async (targetBatchId) => {
    const bId = targetBatchId || effectiveBatchId;
    if (!bId) return;
    try {
      if (!hasLoadedBatchData) setLoading(true);
      else setRefreshing(true);
      const [studentsRes, accessRes] = await Promise.all([
        axios.get(`/auth/students?batchId=${bId}`),
        axios.get(`/checkin-access/today?batchId=${bId}&clusterId=${selectedClusterKey}`).catch(() => ({ data: [] }))
      ]);
      applyBatchAccessPayload(studentsRes.data, accessRes.data, true);
    } catch (error) {
      console.error('Error fetching students and access grants:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
      setHasLoadedBatchData(true);
    }
  };

  const refreshAccessGrants = async () => {
    if (!effectiveBatchId) return;
    try {
      setRefreshing(true);
      const [studentsRes, accessRes] = await Promise.all([
        axios.get(`/auth/students?batchId=${effectiveBatchId}`).catch(() => ({ data: allStudents })),
        axios.get(`/checkin-access/today?batchId=${effectiveBatchId}&clusterId=${selectedClusterKey}`).catch(() => ({ data: [] }))
      ]);
      applyBatchAccessPayload(studentsRes.data, accessRes.data, false);
    } catch (err) {
      console.error('Error refreshing access grants:', err);
    } finally {
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  useEffect(() => {
    if (effectiveBatchId) {
      fetchBatchStudentsAndAccess(effectiveBatchId);
    }
  }, [effectiveBatchId]);

  useEffect(() => {
    if (!socket || !effectiveBatchId) return;
    const handleLivePolicySync = (payload) => {
      if (payload?.updatedBy && user?._id && payload.updatedBy === user._id && payload.dailyWorkloadsByCluster) {
        setWorkloadsByCluster(payload.dailyWorkloadsByCluster);
        setMatrixDrafts(buildMatrixDrafts(clusters, payload.dailyWorkloadsByCluster));
        applyWorkloadFromMap(selectedClusterKey, payload.dailyWorkloadsByCluster);
        return;
      }
      refreshAccessGrants();
    };
    socket.on('checkin-access-updated', handleLivePolicySync);
    socket.on('checkin_access_updated', handleLivePolicySync);
    socket.on('daily-workload-updated', handleLivePolicySync);
    socket.on('clusters_updated', handleLivePolicySync);
    return () => {
      socket.off('checkin-access-updated', handleLivePolicySync);
      socket.off('checkin_access_updated', handleLivePolicySync);
      socket.off('daily-workload-updated', handleLivePolicySync);
      socket.off('clusters_updated', handleLivePolicySync);
    };
  }, [socket, effectiveBatchId, selectedClusterKey, clusters, user?._id]);

  const getStudentLeave = (studentId) => {
    return todayLeaves.find(l => {
      const sId = typeof l.studentId === 'object' && l.studentId !== null ? l.studentId._id : l.studentId;
      return sId === studentId;
    });
  };

  const getStudentAccess = (studentId) => {
    return accessGrants.find(g => {
      const sId = typeof g.studentId === 'object' && g.studentId !== null ? g.studentId._id : g.studentId;
      return sId === studentId;
    });
  };

  const getStudentAttendance = (studentId) => {
    return todayAttendances.find(a => {
      const sId = typeof a.studentId === 'object' && a.studentId !== null ? a.studentId._id : a.studentId;
      return sId === studentId;
    });
  };

  const formatDuration = (seconds = 0) => {
    const totalMins = Math.floor(seconds / 60);
    const hrs = Math.floor(totalMins / 60);
    const mins = totalMins % 60;
    return `${hrs}hr ${mins}min`;
  };

  const handleInspectPendingTasks = (e, student, elig) => {
    e.stopPropagation();
    const pendingList = elig?.pendingPrevTasks || [];
    if (pendingList.length === 0) return;

    const listHtml = pendingList
      .map((t, idx) => `
        <div class="flex items-center justify-between gap-2 p-2 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-left">
          <span class="text-xs font-bold text-slate-800 dark:text-slate-100">${idx + 1}. ${t.title}</span>
          <span class="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-300 shrink-0">${t.category || 'Task'}</span>
        </div>
      `)
      .join('');

    Swal.fire({
      title: `Pending Previous Tasks — ${student.name}`,
      html: `
        <div class="space-y-2 max-h-72 overflow-y-auto pr-1 text-left">
          <p class="text-xs text-slate-500 dark:text-slate-400">
            Completed <strong>${elig.completedPrevTasksCount}/${elig.totalPrevTasks}</strong> (${pendingList.length} pending):
          </p>
          ${listHtml}
        </div>
      `,
      confirmButtonText: 'Close',
      confirmButtonColor: '#6366f1',
      background: document.documentElement.classList.contains('dark') ? '#0f172a' : '#ffffff',
      color: document.documentElement.classList.contains('dark') ? '#f1f5f9' : '#0f172a'
    });
  };

  const formatShortDate = (isoDate = '') => {
    if (!isoDate) return '';
    const d = new Date(`${isoDate}T00:00:00Z`);
    if (Number.isNaN(d.getTime())) return isoDate;
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  };

  const toWorkloadRequestItem = (clusterKey, wl) => ({
    clusterId: clusterKey === 'batch' ? null : clusterKey,
    onsiteAllocated: Boolean(wl?.onsiteAllocated),
    onsiteMinHours: wl?.onsiteMinHours !== '' && wl?.onsiteMinHours !== undefined ? Number(wl.onsiteMinHours) : 4,
    onsiteMaxHours: wl?.onsiteMaxHours !== '' && wl?.onsiteMaxHours !== undefined ? Number(wl.onsiteMaxHours) : 10,
    wfhAllocated: Boolean(wl?.wfhAllocated),
    wfhMinHours: wl?.wfhMinHours !== '' && wl?.wfhMinHours !== undefined ? Number(wl.wfhMinHours) : 4,
    wfhMaxHours: wl?.wfhMaxHours !== '' && wl?.wfhMaxHours !== undefined ? Number(wl.wfhMaxHours) : 10,
    autoWfhEnabled: Boolean(wl?.autoWfhEnabled),
    autoWfhTime: wl?.autoWfhTime || '19:00',
    autoOnsiteCheckoutEnabled: Boolean(wl?.autoOnsiteCheckoutEnabled),
    autoOnsiteCheckoutTime: wl?.autoOnsiteCheckoutTime || '17:00',
    notes: wl?.notes || ''
  });

  const handleSaveWorkload = async () => {
    if (isWorkloadLocked) return;
    if (!effectiveBatchId) {
      Swal.fire('No Batch', 'Please select a batch first.', 'warning');
      return;
    }

    setSavingWorkload(true);
    try {
      const payload = toWorkloadRequestItem(selectedClusterKey, dailyWorkload);
      const res = await axios.post('/checkin-access/workload', {
        batchId: effectiveBatchId,
        ...payload,
        saveOnly: true
      });

      const nextMap = res.data?.dailyWorkloadsByCluster || {
        ...workloadsByCluster,
        [selectedClusterKey]: res.data?.workload || payload
      };
      setWorkloadsByCluster(nextMap);
      setMatrixDrafts(buildMatrixDrafts(clusters, nextMap));
      setIsWorkloadLocked(true);

      const summaryText = [
        dailyWorkload.onsiteAllocated ? `OS ${payload.onsiteMinHours}h` : 'No OS',
        dailyWorkload.wfhAllocated ? `WFH ${payload.wfhMinHours}h` : 'No WFH'
      ].join(' • ');

      if (accessGrants.length > 0) {
        refreshAccessGrants();
      }

      Swal.fire({
        toast: true,
        position: 'top-end',
        icon: 'success',
        title: `Saved (${summaryText})`,
        timer: 1800,
        showConfirmButton: false
      });
    } catch (err) {
      console.error('Failed to save daily workload:', err);
      Swal.fire('Error', err.response?.data?.message || 'Failed to save daily workload.', 'error');
    } finally {
      setSavingWorkload(false);
    }
  };

  const handleMatrixFieldChange = (clusterKey, field, value) => {
    setMatrixDrafts(prev => {
      const next = {
        ...prev,
        [clusterKey]: {
          ...(prev[clusterKey] || DEFAULT_WORKLOAD_STATE),
          [field]: value
        }
      };
      // Mirror CO / Auto schedule changes from Cluster A (or Batch Default fallback) to Cluster B unless customized
      const scheduleFields = ['autoOnsiteCheckoutEnabled', 'autoOnsiteCheckoutTime', 'autoWfhEnabled', 'autoWfhTime'];
      if (autoClusterB && clusterKey !== autoClusterB._id && scheduleFields.includes(field)) {
        const clusterACand = clusters.find(cl => !isClusterBDef(cl) && /cluster[\s_-]*a\b/i.test(cl?.name || '')) || clusters.find(cl => !isClusterBDef(cl)) || null;
        const primarySourceKey = clusterACand ? String(clusterACand._id) : 'batch';
        if (clusterKey === primarySourceKey) {
          const prevSrcVal = (prev[clusterKey] || DEFAULT_WORKLOAD_STATE)[field];
          const prevB = prev[autoClusterB._id] || DEFAULT_WORKLOAD_STATE;
          if (prevB[field] === prevSrcVal || prevB[field] === undefined) {
            next[autoClusterB._id] = {
              ...prevB,
              [field]: value
            };
          }
        }
      }
      return next;
    });
  };

  const handleCopyBatchIntoClusterRow = (clusterKey) => {
    if (isWorkloadLocked || clusterKey === 'batch') return;
    setMatrixDrafts(prev => ({
      ...prev,
      [clusterKey]: {
        ...(prev['batch'] || DEFAULT_WORKLOAD_STATE)
      }
    }));
  };

  const handleSaveAllWorkloads = async () => {
    if (isWorkloadLocked) return;
    if (!effectiveBatchId) {
      Swal.fire('No Batch', 'Please select a batch first.', 'warning');
      return;
    }

    const keys = ['batch', ...editableClusters.map(c => c._id), ...(autoClusterB ? [autoClusterB._id] : [])];
    const workloadPayloads = keys.map(k => toWorkloadRequestItem(k, matrixDrafts[k] || workloadsByCluster[k] || DEFAULT_WORKLOAD_STATE));

    setSavingWorkload(true);
    try {
      const res = await axios.post('/checkin-access/workloads/bulk', {
        batchId: effectiveBatchId,
        workloads: workloadPayloads,
        saveOnly: true
      });

      const nextMap = res.data?.dailyWorkloadsByCluster || {};
      setWorkloadsByCluster(nextMap);
      setMatrixDrafts(buildMatrixDrafts(clusters, nextMap));
      applyWorkloadFromMap(selectedClusterKey, nextMap);
      setIsWorkloadLocked(true);
      if (accessGrants.length > 0) {
        refreshAccessGrants();
      }

      Swal.fire({
        toast: true,
        position: 'top-end',
        icon: 'success',
        title: `Saved all ${workloadPayloads.length} workload(s)`,
        timer: 2000,
        showConfirmButton: false
      });
    } catch (err) {
      console.error('Failed to bulk save daily workloads:', err);
      Swal.fire('Error', err.response?.data?.message || 'Failed to save workloads.', 'error');
    } finally {
      setSavingWorkload(false);
    }
  };

  const handleCopyPreviousWorkloads = async () => {
    if (!effectiveBatchId) return;
    const prevEntries = Object.entries(previousWorkloadsByCluster || {});
    if (prevEntries.length === 0) return;

    const validClusterIds = new Set(clusters.map(c => c._id));
    const filteredEntries = prevEntries.filter(([k]) => k === 'batch' || validClusterIds.has(k));
    if (filteredEntries.length === 0) return;

    setCopyingPrevious(true);
    try {
      const workloadsPayload = filteredEntries.map(([k, dw]) => toWorkloadRequestItem(k, dw));
      const res = await axios.post('/checkin-access/workloads/bulk', {
        batchId: effectiveBatchId,
        workloads: workloadsPayload,
        saveOnly: true
      });

      const nextMap = res.data?.dailyWorkloadsByCluster || {};
      setWorkloadsByCluster(nextMap);
      setMatrixDrafts(buildMatrixDrafts(clusters, nextMap));
      applyWorkloadFromMap(selectedClusterKey, nextMap);
      setIsWorkloadLocked(false);
      setIsWorkloadCollapsed(false);
      if (accessGrants.length > 0) {
        refreshAccessGrants();
      }

      Swal.fire({
        toast: true,
        position: 'top-end',
        icon: 'success',
        title: `Copied ${filteredEntries.length} cluster setup(s) from ${formatShortDate(previousWorkloadsDateStr)} — unlocked to edit or save`,
        timer: 2400,
        showConfirmButton: false
      });
    } catch (err) {
      console.error('Failed to copy previous workloads:', err);
      Swal.fire('Error', err.response?.data?.message || 'Failed to copy previous setup.', 'error');
    } finally {
      setCopyingPrevious(false);
    }
  };

  const assignedStudentIdSet = useMemo(() => {
    const ids = new Set();
    for (const grant of accessGrants) {
      const id = typeof grant.studentId === 'object' && grant.studentId !== null
        ? grant.studentId._id
        : grant.studentId;
      if (id) ids.add(String(id));
    }
    for (const att of todayAttendances) {
      if (!hasAssignedAttendanceRecord(att)) continue;
      const id = typeof att.studentId === 'object' && att.studentId !== null
        ? att.studentId._id
        : att.studentId;
      if (id) ids.add(String(id));
    }
    return ids;
  }, [accessGrants, todayAttendances]);

  const hasAssignedWorkloads = assignedStudentIdSet.size > 0;

  const handleOverrideAllWorkloads = async (scopedStudentIds = null) => {
    if (!effectiveBatchId) {
      Swal.fire('No Batch', 'Please select a batch first.', 'warning');
      return;
    }

    const keys = ['batch', ...editableClusters.map(c => c._id), ...(autoClusterB ? [autoClusterB._id] : [])];
    const workloadsPayload = keys.map(k => {
      if (workloadViewMode === 'matrix' && editableClusters.length > 0) {
        return toWorkloadRequestItem(k, matrixDrafts[k] || workloadsByCluster[k] || DEFAULT_WORKLOAD_STATE);
      }
      if (k === selectedClusterKey) {
        return toWorkloadRequestItem(k, dailyWorkload);
      }
      return workloadsByCluster[k]
        ? toWorkloadRequestItem(k, workloadsByCluster[k])
        : toWorkloadRequestItem(k, k === 'batch' ? dailyWorkload : (workloadsByCluster['batch'] || dailyWorkload));
    });

    const summaryKeys = ['batch', ...editableClusters.map(c => c._id)];
    const summaryRowsHtml = summaryKeys.map(k => {
      const label = k === 'batch' ? 'Batch Default' : (editableClusters.find(c => c._id === k)?.name || 'Cluster');
      const item = workloadsPayload.find(w => (w.clusterId || 'batch') === k) || workloadsPayload[0];
      return `
        <div class="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800/80 text-[11px]">
          <span class="font-bold text-slate-800 dark:text-white">${label}</span>
          <span class="font-mono text-slate-600 dark:text-slate-300">
            ${item.onsiteAllocated ? `OS ${item.onsiteMinHours}-${item.onsiteMaxHours}h` : 'No OS'} • ${item.wfhAllocated ? `WFH ${item.wfhMinHours}-${item.wfhMaxHours}h` : 'No WFH'}
          </span>
        </div>
      `;
    }).join('');

    const assignedIds = Array.isArray(scopedStudentIds)
      ? scopedStudentIds.filter(id => assignedStudentIdSet.has(String(id)))
      : allStudents.filter(s => assignedStudentIdSet.has(String(s._id))).map(s => s._id);

    if (assignedIds.length === 0) {
      Swal.fire(
        'No Assigned Workloads',
        'Assign check-in workload to students first. Override only updates already-assigned workloads.',
        'info'
      );
      return;
    }

    const targetCount = assignedIds.length;

    const { value: form } = await Swal.fire({
      icon: 'warning',
      title: `Override Workload for ${targetCount} Assigned Student(s)?`,
      html: `
        <div class="text-left text-xs space-y-2.5 pt-1">
          <p class="text-slate-600 dark:text-slate-300">
            This saves today's rules and <strong>overrides assigned Check-In &amp; Attendance targets</strong> cluster-wise for <strong>${targetCount}</strong> already-assigned student(s). Worked On-Site/WFH hours remain untouched and qualifying records are marked <strong>Present</strong>:
          </p>
          <div class="space-y-1 max-h-36 overflow-y-auto">${summaryRowsHtml}</div>
          <label class="flex items-center gap-2 font-bold text-slate-700 dark:text-slate-200 cursor-pointer pt-1">
            <input id="swal-override-reeval" type="checkbox" checked class="w-4 h-4 accent-indigo-600 rounded" />
            <span>Re-evaluate Present / Absent attendance status immediately</span>
          </label>
        </div>
      `,
      showCancelButton: true,
      confirmButtonText: `Override Assigned (${targetCount})`,
      confirmButtonColor: '#4f46e5',
      background: document.documentElement.classList.contains('dark') ? '#0f172a' : '#ffffff',
      color: document.documentElement.classList.contains('dark') ? '#f1f5f9' : '#0f172a',
      preConfirm: () => ({
        reevaluateAttendance: document.getElementById('swal-override-reeval')?.checked ?? true
      })
    });

    if (!form) return;

    setOverridingWorkloads(true);
    try {
      const { data } = await axios.post('/checkin-access/workloads/override-all', {
        batchId: effectiveBatchId,
        workloads: workloadsPayload,
        reevaluateAttendance: form.reevaluateAttendance,
        ...(Array.isArray(scopedStudentIds) ? { studentIds: assignedIds } : {})
      });

      const nextMap = data?.dailyWorkloadsByCluster || {};
      setWorkloadsByCluster(nextMap);
      setMatrixDrafts(buildMatrixDrafts(clusters, nextMap));
      applyWorkloadFromMap(selectedClusterKey, nextMap);
      setIsWorkloadLocked(true);
      await refreshAccessGrants();

      Swal.fire({
        icon: 'success',
        title: 'Workloads Overridden',
        text: data?.message || `Updated workload targets across ${targetCount} student(s).`,
        timer: 2200,
        showConfirmButton: false
      });
    } catch (err) {
      console.error('Failed to override student workloads:', err);
      Swal.fire('Override Failed', err.response?.data?.message || 'Could not override workloads.', 'error');
    } finally {
      setOverridingWorkloads(false);
    }
  };

  const handleActivateDailyWorkloadForSelected = async () => {
    if (selectedStudents.length === 0) {
      Swal.fire('No Selection', 'Please select at least one student first.', 'warning');
      return;
    }
    if (!dailyWorkload.onsiteAllocated && !dailyWorkload.wfhAllocated) {
      Swal.fire('No Workload Enabled', 'Enable On-Site Workload or WFH Workload in the Daily Workload Record panel first.', 'warning');
      return;
    }

    const confirmResult = await Swal.fire({
      title: `Activate Daily Workload for ${selectedStudents.length} Student(s)?`,
      html: `
        <div class="text-left text-xs space-y-1.5 mt-2">
          <p><b>Selected Students Only:</b> ${selectedStudents.length} student(s) (unselected students will not receive access)</p>
          <p><b>On-Site:</b> ${dailyWorkload.onsiteAllocated ? `Min ${dailyWorkload.onsiteMinHours}h / Max ${dailyWorkload.onsiteMaxHours}h` : 'Not Allocated'}${dailyWorkload.autoOnsiteCheckoutEnabled ? ` (Auto-Checkout @ ${format12Hour(dailyWorkload.autoOnsiteCheckoutTime || '17:00')})` : ''}</p>
          <p><b>WFH:</b> ${dailyWorkload.wfhAllocated ? `Min ${dailyWorkload.wfhMinHours}h / Max ${dailyWorkload.wfhMaxHours}h` : 'Not Allocated'}${dailyWorkload.autoWfhEnabled ? ` (Auto-Unlock @ ${format12Hour(dailyWorkload.autoWfhTime || '19:00')})` : ''}</p>
        </div>
      `,
      icon: 'question',
      showCancelButton: true,
      confirmButtonColor: '#6366f1',
      cancelButtonColor: '#64748b',
      confirmButtonText: `Activate for ${selectedStudents.length} Student(s)`,
      cancelButtonText: 'Cancel'
    });

    if (!confirmResult.isConfirmed) return;

    setGrantingAccess(true);
    try {
      const { data } = await axios.post('/checkin-access/activate-workload', {
        batchId: effectiveBatchId,
        clusterId: selectedClusterKey === 'batch' ? null : selectedClusterKey,
        respectClusterWorkloads: selectedClusterKey === 'batch',
        studentIds: selectedStudents,
        onsiteAllocated: dailyWorkload.onsiteAllocated,
        onsiteMinHours: Number(dailyWorkload.onsiteMinHours) || 4,
        onsiteMaxHours: Number(dailyWorkload.onsiteMaxHours) || 10,
        wfhAllocated: dailyWorkload.wfhAllocated,
        wfhMinHours: Number(dailyWorkload.wfhMinHours) || 4,
        wfhMaxHours: Number(dailyWorkload.wfhMaxHours) || 10,
        autoWfhEnabled: Boolean(dailyWorkload.autoWfhEnabled),
        autoWfhTime: dailyWorkload.autoWfhTime || '19:00',
        autoOnsiteCheckoutEnabled: Boolean(dailyWorkload.autoOnsiteCheckoutEnabled),
        autoOnsiteCheckoutTime: dailyWorkload.autoOnsiteCheckoutTime || '17:00',
        notes: dailyWorkload.notes
      });

      Swal.fire({
        title: 'Daily Workload Activated',
        text: data?.message || `Daily Workload activated for ${selectedStudents.length} selected student(s).`,
        icon: 'success',
        timer: 1800,
        showConfirmButton: false
      });
      setSelectedStudents([]);
      setSelectAllPrevTasksCompleted(false);
      setSelectPresentYesterday(false);
      refreshAccessGrants();
    } catch (error) {
      console.error('Failed to activate daily workload for selected students:', error);
      Swal.fire('Error', error.response?.data?.message || 'Failed to activate Daily Workload.', 'error');
    } finally {
      setGrantingAccess(false);
    }
  };

  const handleGrantAccess = async (accessType) => {
    if (selectedStudents.length === 0) {
      Swal.fire('No Selection', 'Please select at least one student first.', 'warning');
      return;
    }

    const leaveStudents = selectedStudents.filter(id => Boolean(getStudentLeave(id)));
    if (accessType === 'on-site' && leaveStudents.length > 0) {
      Swal.fire({
        title: 'On-Site Restricted',
        text: `${leaveStudents.length} selected student(s) are on approved leave today. On-site access is not permitted for students on leave; please allocate WFH access instead.`,
        icon: 'warning'
      });
      return;
    }

    setGrantingAccess(true);
    const effMin = accessType === 'wfh' ? Number(dailyWorkload.wfhMinHours) : Number(dailyWorkload.onsiteMinHours);
    const effMax = accessType === 'wfh' ? Number(dailyWorkload.wfhMaxHours) : Number(dailyWorkload.onsiteMaxHours);
    try {
      await axios.post('/checkin-access/grant', {
        studentIds: selectedStudents,
        accessType,
        batchId: effectiveBatchId,
        clusterId: selectedClusterKey === 'batch' ? null : selectedClusterKey,
        respectClusterWorkloads: selectedClusterKey === 'batch',
        workHours: effMin,
        minHours: effMin,
        maxHours: effMax,
        onsiteMinHours: dailyWorkload.onsiteMinHours,
        onsiteMaxHours: dailyWorkload.onsiteMaxHours,
        wfhMinHours: dailyWorkload.wfhMinHours,
        wfhMaxHours: dailyWorkload.wfhMaxHours,
        onsiteAllocated: dailyWorkload.onsiteAllocated,
        wfhAllocated: dailyWorkload.wfhAllocated
      });
      Swal.fire({
        title: 'Access Granted',
        text: `Granted ${accessType === 'wfh' ? 'Work From Home' : 'On-Site'} access (${effMin}h min - ${effMax}h max) for selected students.`,
        icon: 'success',
        timer: 1500,
        showConfirmButton: false
      });
      setSelectedStudents([]);
      setSelectAllPrevTasksCompleted(false);
      setSelectPresentYesterday(false);
      refreshAccessGrants();
    } catch (error) {
      console.error('Failed to grant access:', error);
      Swal.fire('Error', error.response?.data?.message || 'Failed to grant check-in access.', 'error');
    } finally {
      setGrantingAccess(false);
    }
  };

  const handleAllocateLeaveWFH = async (studentId, studentName) => {
    const effMin = Number(dailyWorkload.wfhMinHours) || 3;
    const effMax = Number(dailyWorkload.wfhMaxHours) || 10;
    setGrantingAccess(true);
    try {
      await axios.post('/checkin-access/grant', {
        studentIds: [studentId],
        accessType: 'wfh',
        batchId: effectiveBatchId,
        workHours: effMin,
        minHours: effMin,
        maxHours: effMax,
        onsiteMinHours: dailyWorkload.onsiteMinHours,
        onsiteMaxHours: dailyWorkload.onsiteMaxHours,
        wfhMinHours: dailyWorkload.wfhMinHours,
        wfhMaxHours: dailyWorkload.wfhMaxHours,
        onsiteAllocated: false,
        wfhAllocated: true
      });
      Swal.fire({
        title: 'WFH Access Allocated',
        text: `Allocated ${effMin}h - ${effMax}h WFH workload for ${studentName} (On Leave). They will be marked Present upon fulfilling this workload.`,
        icon: 'success',
        timer: 2000,
        showConfirmButton: false
      });
      refreshAccessGrants();
    } catch (error) {
      console.error('Failed to allocate leave WFH:', error);
      Swal.fire('Error', error.response?.data?.message || 'Failed to allocate WFH access.', 'error');
    } finally {
      setGrantingAccess(false);
    }
  };

  const handleRevokeAccess = async () => {
    if (selectedStudents.length === 0) {
      Swal.fire('No Selection', 'Please select at least one student first.', 'warning');
      return;
    }
    setGrantingAccess(true);
    try {
      await axios.post('/checkin-access/revoke', {
        studentIds: selectedStudents,
        batchId: effectiveBatchId
      });
      Swal.fire({
        title: 'Access Revoked',
        text: 'Revoked check-in access for selected students.',
        icon: 'success',
        timer: 1500,
        showConfirmButton: false
      });
      setSelectedStudents([]);
      setSelectAllPrevTasksCompleted(false);
      setSelectPresentYesterday(false);
      refreshAccessGrants();
    } catch (error) {
      console.error('Failed to revoke access:', error);
      Swal.fire('Error', error.response?.data?.message || 'Failed to revoke check-in access.', 'error');
    } finally {
      setGrantingAccess(false);
    }
  };

  const handleGrantAll = async (accessType) => {
    let targetList = filteredStudents;
    if (accessType === 'on-site') {
      targetList = targetList.filter(s => !getStudentLeave(s._id));
      if (targetList.length === 0) {
        Swal.fire('On-Site Restricted', 'All filtered students are on approved leave today. Allocate WFH access for students on leave.', 'warning');
        return;
      }
    }

    const targetStudents = targetList.map(s => s._id);
    if (targetStudents.length === 0) {
      Swal.fire('No Students', 'No students match the current filters.', 'warning');
      return;
    }
    
    setGrantingAccess(true);
    const effMin = accessType === 'wfh' ? Number(dailyWorkload.wfhMinHours) : Number(dailyWorkload.onsiteMinHours);
    const effMax = accessType === 'wfh' ? Number(dailyWorkload.wfhMaxHours) : Number(dailyWorkload.onsiteMaxHours);
    try {
      await axios.post('/checkin-access/grant', {
        studentIds: targetStudents,
        accessType,
        batchId: effectiveBatchId,
        clusterId: selectedClusterKey === 'batch' ? null : selectedClusterKey,
        respectClusterWorkloads: selectedClusterKey === 'batch',
        workHours: effMin,
        minHours: effMin,
        maxHours: effMax,
        onsiteMinHours: dailyWorkload.onsiteMinHours,
        onsiteMaxHours: dailyWorkload.onsiteMaxHours,
        wfhMinHours: dailyWorkload.wfhMinHours,
        wfhMaxHours: dailyWorkload.wfhMaxHours,
        onsiteAllocated: dailyWorkload.onsiteAllocated,
        wfhAllocated: dailyWorkload.wfhAllocated
      });
      Swal.fire({
        title: 'Bulk Access Granted',
        text: `Granted ${accessType === 'wfh' ? 'WFH' : 'On-Site'} access (${effMin}h min - ${effMax}h max) to all ${targetStudents.length} eligible students.`,
        icon: 'success',
        timer: 1500,
        showConfirmButton: false
      });
      setSelectedStudents([]);
      setSelectAllPrevTasksCompleted(false);
      setSelectPresentYesterday(false);
      refreshAccessGrants();
    } catch (error) {
      console.error('Failed to grant bulk access:', error);
      Swal.fire('Error', error.response?.data?.message || 'Failed to grant check-in access.', 'error');
    } finally {
      setGrantingAccess(false);
    }
  };

  const handleToggleSelectStudent = (studentId) => {
    if (selectedStudents.includes(studentId)) {
      setSelectedStudents(selectedStudents.filter(id => id !== studentId));
    } else {
      setSelectedStudents([...selectedStudents, studentId]);
    }
  };

  const handleSelectAllFiltered = () => {
    const filteredIds = filteredStudents.map(s => s._id);
    const allSelected = filteredIds.every(id => selectedStudents.includes(id));
    if (allSelected) {
      setSelectedStudents(selectedStudents.filter(id => !filteredIds.includes(id)));
    } else {
      setSelectedStudents([...new Set([...selectedStudents, ...filteredIds])]);
    }
  };

  const getEligibleStudentIds = (
    requireAllTasks,
    requirePresentYesterday,
    studentList = filteredStudents,
    eligMap = eligibilityByStudent
  ) => {
    if (!requireAllTasks && !requirePresentYesterday) return [];
    return studentList
      .filter(student => {
        const info = eligMap[student._id];
        if (!info) return false;
        if (requireAllTasks && !info.completedAllPrevTasks) return false;
        if (requirePresentYesterday && !info.presentYesterday) return false;
        return true;
      })
      .map(student => student._id);
  };

  const handleToggleAllPrevTasksCheckbox = (checked) => {
    setSelectAllPrevTasksCompleted(checked);
    const nextIds = getEligibleStudentIds(checked, selectPresentYesterday);
    setSelectedStudents(nextIds);
  };

  const handleTogglePresentYesterdayCheckbox = (checked) => {
    setSelectPresentYesterday(checked);
    const nextIds = getEligibleStudentIds(selectAllPrevTasksCompleted, checked);
    setSelectedStudents(nextIds);
  };

  const isStudentAbsent = (studentId) => {
    const att = getStudentAttendance(studentId);
    const leave = getStudentLeave(studentId);
    if (leave) return false;
    if (att) {
      return !att.isActive && att.status !== 'Present';
    }
    return true;
  };

  const clusterScopedStudents = useMemo(() => {
    if (clusterFilter === 'unassigned') {
      return allStudents.filter(s => !s.clusterId);
    }
    if (clusterFilter !== 'all') {
      return allStudents.filter(s => (s.clusterId || '') === clusterFilter);
    }
    return allStudents;
  }, [allStudents, clusterFilter]);

  const statusCounts = useMemo(() => {
    let present = 0;
    let absent = 0;
    let inProgress = 0;
    let onSite = 0;
    let wfh = 0;
    let none = 0;
    let leaveCount = 0;

    clusterScopedStudents.forEach(student => {
      const att = getStudentAttendance(student._id);
      const leave = getStudentLeave(student._id);
      const access = getStudentAccess(student._id);
      const type = access ? access.accessType : 'none';

      if (type === 'on-site') onSite++;
      else if (type === 'wfh') wfh++;
      else none++;

      if (leave) {
        leaveCount++;
      } else if (att) {
        if (att.status === 'Present') present++;
        else if (att.isActive || att.status === 'In Progress') inProgress++;
        else absent++;
      } else {
        absent++;
      }
    });

    return { total: clusterScopedStudents.length, present, absent, inProgress, onSite, wfh, none, leave: leaveCount };
  }, [clusterScopedStudents, accessGrants, todayLeaves, todayAttendances]);

  const scopedEligibilitySummary = useMemo(() => {
    let completedAllPrevTasksCount = 0;
    let presentYesterdayCount = 0;
    let minPrevTasks = Infinity;
    let maxPrevTasks = 0;

    for (const student of clusterScopedStudents) {
      const info = eligibilityByStudent[student._id];
      if (!info) continue;
      if (info.completedAllPrevTasks) completedAllPrevTasksCount += 1;
      if (info.presentYesterday) presentYesterdayCount += 1;
      const tot = Number(info.totalPrevTasks || 0);
      if (tot < minPrevTasks) minPrevTasks = tot;
      if (tot > maxPrevTasks) maxPrevTasks = tot;
    }

    if (minPrevTasks === Infinity) minPrevTasks = Number(eligibilitySummary.totalPrevTasks || 0);
    if (clusterScopedStudents.length === 0) maxPrevTasks = 0;

    let prevTasksSubtitle = 'No previous tasks assigned';
    if (maxPrevTasks > 0) {
      prevTasksSubtitle = minPrevTasks === maxPrevTasks
        ? `Students who submitted all ${minPrevTasks} cluster previous task(s)`
        : `Students who submitted all cluster previous tasks (${minPrevTasks}–${maxPrevTasks} by cluster)`;
    }

    return {
      completedAllPrevTasksCount,
      presentYesterdayCount,
      prevTasksSubtitle,
      yesterdayDateStr: eligibilitySummary.yesterdayDateStr
    };
  }, [clusterScopedStudents, eligibilityByStudent, eligibilitySummary]);

  const { clusterCountFallbackMap, unassignedCount } = useMemo(() => {
    const map = new Map();
    let unassigned = 0;
    for (const st of allStudents) {
      if (st.clusterId) {
        map.set(st.clusterId, (map.get(st.clusterId) || 0) + 1);
      } else {
        unassigned += 1;
      }
    }
    return { clusterCountFallbackMap: map, unassignedCount: unassigned };
  }, [allStudents]);

  const getClusterStudentCount = (cluster) => {
    if (!cluster) return 0;
    if (typeof cluster.studentCount === 'number' && cluster.studentCount > 0) {
      return cluster.studentCount;
    }
    return clusterCountFallbackMap.get(cluster._id) ?? cluster.studentCount ?? 0;
  };

  // Filter students based on search and access filter
  const selectedIdSet = new Set(selectedStudents);
  const sortSelectedToTop = selectAllPrevTasksCompleted || selectPresentYesterday;

  const filteredStudents = allStudents.filter(student => {
    const matchesSearch = student.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
                          (student.rollNumber && student.rollNumber.toLowerCase().includes(searchTerm.toLowerCase()));
    
    if (clusterFilter === 'unassigned') {
      if (student.clusterId) return false;
    } else if (clusterFilter !== 'all') {
      if ((student.clusterId || '') !== clusterFilter) return false;
    }

    const access = getStudentAccess(student._id);
    const leave = getStudentLeave(student._id);
    const att = getStudentAttendance(student._id);
    const type = access ? access.accessType : 'none';

    let matchesAccess = true;
    const elig = eligibilityByStudent[student._id];
    if (accessFilter === 'absent') matchesAccess = isStudentAbsent(student._id);
    else if (accessFilter === 'present') matchesAccess = att?.status === 'Present';
    else if (accessFilter === 'in-progress') matchesAccess = Boolean(att?.isActive || att?.status === 'In Progress');
    else if (accessFilter === 'on-site') matchesAccess = type === 'on-site';
    else if (accessFilter === 'wfh') matchesAccess = type === 'wfh';
    else if (accessFilter === 'leave') matchesAccess = Boolean(leave);
    else if (accessFilter === 'none') matchesAccess = type === 'none';
    else if (accessFilter === 'yest-present') matchesAccess = Boolean(elig?.presentYesterday);
    else if (accessFilter === 'yest-absent') matchesAccess = Boolean(elig && !elig.presentYesterday && elig.yesterdayStatus !== 'Leave');
    else if (accessFilter === 'tasks-pending') matchesAccess = Boolean(elig && !elig.completedAllPrevTasks);

    return matchesSearch && matchesAccess;
  }).sort((a, b) => {
    if (sortSelectedToTop) {
      const isSelA = selectedIdSet.has(a._id) ? 1 : 0;
      const isSelB = selectedIdSet.has(b._id) ? 1 : 0;
      if (isSelA !== isSelB) return isSelB - isSelA;
    }

    if (sortBy === 'absent-first') {
      const isAbsentA = isStudentAbsent(a._id) ? 1 : 0;
      const isAbsentB = isStudentAbsent(b._id) ? 1 : 0;
      if (isAbsentA !== isAbsentB) return isAbsentB - isAbsentA;
      return a.name.localeCompare(b.name);
    } else if (sortBy === 'present-first') {
      const isPresentA = getStudentAttendance(a._id)?.status === 'Present' ? 1 : 0;
      const isPresentB = getStudentAttendance(b._id)?.status === 'Present' ? 1 : 0;
      if (isPresentA !== isPresentB) return isPresentB - isPresentA;
      return a.name.localeCompare(b.name);
    } else if (sortBy === 'time-asc') {
      const attA = getStudentAttendance(a._id);
      const attB = getStudentAttendance(b._id);
      const timeA = (attA?.onsiteDurationSeconds || 0) + (attA?.wfhDurationSeconds || 0);
      const timeB = (attB?.onsiteDurationSeconds || 0) + (attB?.wfhDurationSeconds || 0);
      return timeA - timeB;
    } else if (sortBy === 'time-desc') {
      const attA = getStudentAttendance(a._id);
      const attB = getStudentAttendance(b._id);
      const timeA = (attA?.onsiteDurationSeconds || 0) + (attA?.wfhDurationSeconds || 0);
      const timeB = (attB?.onsiteDurationSeconds || 0) + (attB?.wfhDurationSeconds || 0);
      return timeB - timeA;
    } else if (sortBy === 'name-asc') {
      return a.name.localeCompare(b.name);
    } else if (sortBy === 'name-desc') {
      return b.name.localeCompare(a.name);
    } else if (sortBy === 'roll-asc') {
      const rA = a.rollNumber || '';
      const rB = b.rollNumber || '';
      return rA.localeCompare(rB);
    } else if (sortBy === 'roll-desc') {
      const rA = a.rollNumber || '';
      const rB = b.rollNumber || '';
      return rB.localeCompare(rA);
    }
    return 0;
  });

  const scopedAssignedStudentIds = filteredStudents
    .filter(s => assignedStudentIdSet.has(String(s._id)))
    .map(s => s._id);

  if (!hasLoadedBatchData || (loading && batches.length === 0)) {
    return <Loader text="Loading settings..." />;
  }

  return (
    <div className="space-y-3 max-w-7xl mx-auto pb-10">
      {/* Compact Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <ShieldCheck className="text-emerald-500 shrink-0" size={22} />
          <h1 className="text-lg sm:text-xl font-extrabold text-slate-800 dark:text-white truncate">
            Check-In Permissions & Daily Workload
          </h1>
          <span className="hidden lg:inline text-xs text-slate-400 font-medium truncate">
            • Target hours & attendance cross-verification
          </span>
        </div>
        <button
          onClick={refreshAccessGrants}
          disabled={refreshing || loading}
          className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold transition-all self-start sm:self-auto cursor-pointer disabled:opacity-60 shrink-0"
        >
          <RefreshCw size={13} className={refreshing || loading ? 'animate-spin' : ''} />
          {refreshing || loading ? 'Loading...' : 'Refresh'}
        </button>
      </div>

      {/* DAILY WORKLOAD RECORD CONTROL PANEL */}
      <div className="p-3.5 sm:p-4 rounded-2xl bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 border border-slate-700/70 shadow-lg text-white space-y-2.5">
        <div className={`flex flex-wrap items-center justify-between gap-2 ${isWorkloadCollapsed ? '' : 'border-b border-white/10 pb-2.5'}`}>
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
              <Layers size={17} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-sm sm:text-base font-black tracking-tight text-white">Daily Workload Record</h2>
                <span className="text-[9px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  Today
                </span>
                {todayFestival && (
                  <span
                    className="inline-flex items-center gap-1 text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-purple-500/25 text-purple-200 border border-purple-400/40"
                    title="Today is marked as a Festival Holiday for Cluster B holiday-exempt students"
                  >
                    <PartyPopper size={10} /> Festival: {todayFestival.name || 'Holiday'}
                  </span>
                )}
                {(loading || refreshing) && (
                  <span className="inline-flex items-center gap-1 text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-400/30">
                    <Loader2 size={10} className="animate-spin" /> Syncing
                  </span>
                )}
              </div>
              {isWorkloadCollapsed && (
                <div className="flex flex-wrap items-center gap-1.5 mt-1 text-[10px] text-slate-300">
                  {[
                    { key: 'batch', label: 'Default' },
                    ...editableClusters.map(cl => ({ key: cl._id, label: cl.name }))
                  ].map(item => {
                    const wl = workloadsByCluster[item.key] || workloadsByCluster['batch'];
                    return (
                      <span key={item.key} className="px-2 py-0.5 rounded-md bg-white/10 font-bold">
                        {item.label}: {wl ? `${wl.onsiteAllocated ? `OS ${wl.onsiteMinHours}h` : 'No OS'} • ${wl.wfhAllocated ? `WFH ${wl.wfhMinHours}h` : 'No WFH'}` : 'Not Set'}
                      </span>
                    );
                  })}
                  {autoClusterB && (
                    <span className="px-2 py-0.5 rounded-md bg-purple-500/20 text-purple-200 font-bold inline-flex items-center gap-1">
                      <Sparkles size={10} /> {autoClusterB.name}: Auto from Cluster A (%)
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {Object.keys(previousWorkloadsByCluster || {}).length > 0 && (
              <button
                type="button"
                onClick={handleCopyPreviousWorkloads}
                disabled={copyingPrevious || savingWorkload || grantingAccess || loading}
                className="px-2.5 py-1.5 text-[11px] font-black bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 border border-sky-400/30 rounded-lg transition-all cursor-pointer flex items-center gap-1 whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed"
                title={`Copy & save all cluster workloads from ${formatShortDate(previousWorkloadsDateStr)}`}
              >
                {copyingPrevious ? <Loader2 size={12} className="animate-spin" /> : <Copy size={12} />}
                <span>Copy Last{previousWorkloadsDateStr ? ` (${formatShortDate(previousWorkloadsDateStr)})` : ''}</span>
              </button>
            )}

            {editableClusters.length > 0 && (
              <div className="inline-flex items-center p-0.5 rounded-lg bg-black/30 border border-white/10">
                <button
                  type="button"
                  onClick={() => {
                    setWorkloadViewMode('matrix');
                    setIsWorkloadCollapsed(false);
                  }}
                  className={`px-2 py-1 rounded-md text-[10px] font-black flex items-center gap-1 transition-all cursor-pointer whitespace-nowrap ${
                    workloadViewMode === 'matrix'
                      ? 'bg-indigo-500 text-white shadow-xs'
                      : 'text-slate-300 hover:text-white'
                  }`}
                  title="Edit all clusters together side-by-side"
                >
                  <LayoutGrid size={11} />
                  <span>All</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setWorkloadViewMode('single');
                    setIsWorkloadCollapsed(false);
                  }}
                  className={`px-2 py-1 rounded-md text-[10px] font-black flex items-center gap-1 transition-all cursor-pointer whitespace-nowrap ${
                    workloadViewMode === 'single'
                      ? 'bg-indigo-500 text-white shadow-xs'
                      : 'text-slate-300 hover:text-white'
                  }`}
                  title="Detailed single-cluster card editor"
                >
                  <Sliders size={11} />
                  <span>Detailed</span>
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => setFestivalModalOpen(true)}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition-all cursor-pointer flex items-center gap-1 whitespace-nowrap ${
                todayFestival
                  ? 'bg-purple-500/30 hover:bg-purple-500/40 text-purple-200 border-purple-400/50'
                  : 'bg-purple-500/15 hover:bg-purple-500/25 text-purple-300 border-purple-400/30'
              }`}
              title="Mark Festival / Public Holiday dates (students with No Festival get 0 hours & 0 tasks)"
            >
              <PartyPopper size={12} />
              <span>Festivals{festivalDates.length > 0 ? ` (${festivalDates.length})` : ''}</span>
            </button>

            <button
              type="button"
              onClick={() => setClusterModalOpen(true)}
              className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-300 border border-indigo-400/30 transition-all cursor-pointer flex items-center gap-1 whitespace-nowrap"
              title="Manage Clusters"
            >
              <Layers size={12} />
              <span>Clusters</span>
            </button>

            <button
              type="button"
              onClick={() => setIsWorkloadLocked(prev => !prev)}
              className={`px-2.5 py-1.5 text-[11px] font-black rounded-lg border transition-all cursor-pointer flex items-center gap-1 whitespace-nowrap ${
                isWorkloadLocked
                  ? 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border-amber-500/30'
                  : 'bg-white/10 hover:bg-white/20 text-white border-white/20'
              }`}
              title={isWorkloadLocked ? 'Click to unlock and edit workload settings' : 'Click to lock workload settings'}
            >
              {isWorkloadLocked ? <Lock size={12} /> : <Unlock size={12} />}
              <span>{isWorkloadLocked ? 'Locked' : 'Unlocked'}</span>
            </button>

            <button
              onClick={workloadViewMode === 'matrix' && editableClusters.length > 0 ? handleSaveAllWorkloads : handleSaveWorkload}
              disabled={isWorkloadLocked || savingWorkload || overridingWorkloads || copyingPrevious || grantingAccess || loading}
              className={`px-3.5 py-1.5 text-[11px] font-black text-white rounded-lg transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed ${
                !isWorkloadLocked
                  ? 'bg-emerald-500 hover:bg-emerald-600 ring-2 ring-emerald-400/50 shadow-md shadow-emerald-500/30'
                  : 'bg-emerald-500 hover:bg-emerald-600 shadow-sm shadow-emerald-500/25'
              }`}
              title={isWorkloadLocked ? 'Unlock workload settings first to save changes' : (workloadViewMode === 'matrix' && editableClusters.length > 0 ? 'Save Batch Default & Cluster A workloads and auto-assign Cluster B' : 'Save Daily Workload Record')}
            >
              {savingWorkload ? <Loader2 size={12} className="animate-spin" /> : <Save size={13} />}
              <span>{workloadViewMode === 'matrix' && editableClusters.length > 0 ? 'Save All' : 'Save'}</span>
            </button>

            {hasAssignedWorkloads && (
              <button
                type="button"
                onClick={() => handleOverrideAllWorkloads()}
                disabled={overridingWorkloads || savingWorkload || copyingPrevious || grantingAccess || loading}
                className={`px-3 py-1.5 text-[11px] font-black text-white rounded-lg shadow-sm transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed ${
                  !isWorkloadLocked
                    ? 'bg-indigo-500 hover:bg-indigo-600 ring-2 ring-indigo-400/50 shadow-indigo-500/30'
                    : 'bg-indigo-500 hover:bg-indigo-600 shadow-indigo-500/25'
                }`}
                title="Save updated workload rules and override targets for already-assigned students without losing their logged hours"
              >
                {overridingWorkloads ? <Loader2 size={12} className="animate-spin" /> : <RefreshCw size={12} />}
                <span>Override Assigned ({assignedStudentIdSet.size})</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setIsWorkloadCollapsed(prev => !prev)}
              className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-slate-300 border border-white/10 transition-colors cursor-pointer"
              title={isWorkloadCollapsed ? 'Expand Daily Workload Editor' : 'Collapse Daily Workload Editor'}
            >
              {isWorkloadCollapsed ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
            </button>
          </div>
        </div>

        {!isWorkloadCollapsed && (
          <>
            {/* Cluster Workload Selector Bar (Detailed single-cluster mode only) */}
            {(workloadViewMode === 'single' || editableClusters.length === 0) && (
              <div className="flex flex-wrap items-center gap-1.5 bg-black/25 px-3 py-2 rounded-xl border border-white/10">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 mr-1">
                  Target:
                </span>
                <button
                  type="button"
                  onClick={() => handleSelectWorkloadCluster('batch')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer flex items-center gap-1.5 border ${
                    selectedClusterKey === 'batch'
                      ? 'bg-emerald-500 text-white border-emerald-400 shadow-xs'
                      : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
                  }`}
                >
                  <span>Batch Default</span>
                  {workloadsByCluster['batch'] && (
                    <span className="text-[9px] font-black px-1 rounded bg-black/25">
                      {workloadsByCluster['batch'].onsiteAllocated ? `OS ${workloadsByCluster['batch'].onsiteMinHours}h` : 'No OS'} • {workloadsByCluster['batch'].wfhAllocated ? `WFH ${workloadsByCluster['batch'].wfhMinHours}h` : 'No WFH'}
                    </span>
                  )}
                </button>

                {editableClusters.map(cl => {
                  const isSelected = selectedClusterKey === cl._id;
                  const clWl = workloadsByCluster[cl._id];
                  return (
                    <button
                      key={cl._id}
                      type="button"
                      onClick={() => handleSelectWorkloadCluster(cl._id)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer flex items-center gap-1.5 border ${
                        isSelected
                          ? 'bg-indigo-500 text-white border-indigo-400 shadow-xs'
                          : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
                      }`}
                    >
                      <span>{cl.name}</span>
                      <span className="text-[10px] opacity-80">({getClusterStudentCount(cl)})</span>
                      {clWl ? (
                        <span className="text-[9px] font-black px-1 rounded bg-black/30 text-emerald-300">
                          {clWl.onsiteAllocated ? `OS ${clWl.onsiteMinHours}h` : 'No OS'} • {clWl.wfhAllocated ? `WFH ${clWl.wfhMinHours}h` : 'No WFH'}
                        </span>
                      ) : (
                        <span className="text-[9px] px-1 rounded bg-white/10 text-slate-400">Default</span>
                      )}
                    </button>
                  );
                })}

                {autoClusterB && (
                  <span className="ml-auto inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-1 rounded-lg bg-purple-500/15 text-purple-200 border border-purple-400/30">
                    <Sparkles size={11} />
                    {autoClusterB.name} ({getClusterStudentCount(autoClusterB)}): Auto from Cluster A (%)
                  </span>
                )}
              </div>
            )}

            {/* Workload Inputs: Compact Single-Row-per-Cluster Matrix OR Single-Cluster Detailed Cards */}
            {workloadViewMode === 'matrix' && editableClusters.length > 0 ? (
              <fieldset disabled={isWorkloadLocked} className={`space-y-2 transition-opacity ${isWorkloadLocked ? 'opacity-85' : ''}`}>
                {[
                  { key: 'batch', name: 'Batch Default', count: null, isBatch: true, workloadType: '' },
                  ...editableClusters.map(cl => ({ key: cl._id, name: cl.name, count: getClusterStudentCount(cl), isBatch: false, workloadType: cl.workloadType || '' }))
                ].map(row => {
                  const draft = matrixDrafts[row.key] || toEditableWorkload(workloadsByCluster[row.key] || workloadsByCluster['batch']);
                  const isConfiguredToday = Boolean(workloadsByCluster[row.key]);
                  return (
                    <div
                      key={row.key}
                      className={`px-2.5 py-2 rounded-xl border transition-all flex flex-col lg:flex-row lg:items-center gap-2 ${
                        row.isBatch
                          ? 'bg-emerald-500/5 border-emerald-500/25'
                          : 'bg-white/[0.04] border-white/10 hover:border-indigo-400/30'
                      }`}
                    >
                      {/* Cluster Name & Inline Actions */}
                      <div className="lg:w-48 shrink-0 flex items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className={`text-xs font-black truncate ${row.isBatch ? 'text-emerald-300' : 'text-white'}`}>
                            {row.name}
                          </span>
                          {row.count !== null && (
                            <span className="text-[10px] font-bold text-slate-400 shrink-0">({row.count})</span>
                          )}
                          <span className={`w-2 h-2 rounded-full shrink-0 ${
                            isConfiguredToday ? 'bg-emerald-400' : 'bg-slate-500'
                          }`} title={isConfiguredToday ? 'Configured today' : 'Inherits Batch Default'} />
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          {!row.isBatch && (
                            <button
                              type="button"
                              onClick={() => handleCopyBatchIntoClusterRow(row.key)}
                              className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-white/10 hover:bg-white/20 text-slate-200 cursor-pointer transition-colors disabled:opacity-40"
                              title="Copy Batch Default hours & timers into this row"
                            >
                              Batch
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              handleSelectWorkloadCluster(row.key, false);
                              setWorkloadViewMode('single');
                            }}
                            className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-300 cursor-pointer transition-colors"
                            title="Open preset view for this cluster"
                          >
                            Edit
                          </button>
                        </div>
                      </div>

                      {/* On-Site & WFH Compact Single-Line Strips */}
                      <div className="flex-1 grid grid-cols-1 xl:grid-cols-2 gap-2">
                        {/* On-Site Compact Strip */}
                        <div className={`px-2.5 py-1.5 rounded-lg border flex items-center justify-between gap-2 overflow-x-auto ${
                          draft.onsiteAllocated
                            ? 'bg-emerald-500/10 border-emerald-500/30'
                            : 'bg-black/20 border-white/10 opacity-70'
                        }`}>
                          <label className="flex items-center gap-1.5 cursor-pointer text-[11px] font-extrabold text-emerald-300 shrink-0">
                            <input
                              type="checkbox"
                              checked={Boolean(draft.onsiteAllocated)}
                              onChange={(e) => handleMatrixFieldChange(row.key, 'onsiteAllocated', e.target.checked)}
                              className="w-3.5 h-3.5 accent-emerald-500 rounded cursor-pointer"
                            />
                            <span>OS</span>
                          </label>

                          {draft.onsiteAllocated ? (
                            <div className="flex items-center gap-2 shrink-0">
                              <div className="flex items-center gap-1 text-[10px] text-slate-300 font-bold">
                                <span>Min</span>
                                <input
                                  type="number"
                                  min="0"
                                  max="24"
                                  step="0.5"
                                  value={draft.onsiteMinHours}
                                  onChange={(e) => handleMatrixFieldChange(row.key, 'onsiteMinHours', e.target.value)}
                                  className="w-11 px-1 py-0.5 bg-black/30 border border-white/15 rounded text-[11px] font-black text-emerald-300 text-center outline-none focus:border-emerald-400"
                                />
                                <span>Max</span>
                                <input
                                  type="number"
                                  min="1"
                                  max="24"
                                  step="0.5"
                                  value={draft.onsiteMaxHours}
                                  onChange={(e) => handleMatrixFieldChange(row.key, 'onsiteMaxHours', e.target.value)}
                                  className="w-11 px-1 py-0.5 bg-black/30 border border-white/15 rounded text-[11px] font-black text-emerald-300 text-center outline-none focus:border-emerald-400"
                                />
                              </div>

                              <div className="flex items-center gap-1 border-l border-white/10 pl-2">
                                <label className="flex items-center gap-1 cursor-pointer text-[10px] font-bold text-slate-300 whitespace-nowrap">
                                  <input
                                    type="checkbox"
                                    checked={Boolean(draft.autoOnsiteCheckoutEnabled)}
                                    onChange={(e) => handleMatrixFieldChange(row.key, 'autoOnsiteCheckoutEnabled', e.target.checked)}
                                    className="w-3 h-3 accent-emerald-500 rounded cursor-pointer"
                                  />
                                  <span>CO</span>
                                </label>
                                {draft.autoOnsiteCheckoutEnabled && (
                                  <input
                                    type="time"
                                    value={draft.autoOnsiteCheckoutTime || '17:00'}
                                    onChange={(e) => handleMatrixFieldChange(row.key, 'autoOnsiteCheckoutTime', e.target.value)}
                                    className="px-1 py-0.5 text-[10px] font-bold bg-black/30 border border-white/15 rounded text-emerald-200 outline-none focus:border-emerald-400 cursor-pointer"
                                  />
                                )}
                              </div>
                            </div>
                          ) : (
                            <span className="text-[10px] text-slate-400 italic">Off today</span>
                          )}
                        </div>

                        {/* WFH Compact Strip */}
                        <div className={`px-2.5 py-1.5 rounded-lg border flex items-center justify-between gap-2 overflow-x-auto ${
                          draft.wfhAllocated
                            ? 'bg-sky-500/10 border-sky-500/30'
                            : 'bg-black/20 border-white/10 opacity-70'
                        }`}>
                          <label className="flex items-center gap-1.5 cursor-pointer text-[11px] font-extrabold text-sky-300 shrink-0">
                            <input
                              type="checkbox"
                              checked={Boolean(draft.wfhAllocated)}
                              onChange={(e) => handleMatrixFieldChange(row.key, 'wfhAllocated', e.target.checked)}
                              className="w-3.5 h-3.5 accent-sky-500 rounded cursor-pointer"
                            />
                            <span>WFH</span>
                          </label>

                          {draft.wfhAllocated ? (
                            <div className="flex items-center gap-2 shrink-0">
                              <div className="flex items-center gap-1 text-[10px] text-slate-300 font-bold">
                                <span>Min</span>
                                <input
                                  type="number"
                                  min="0"
                                  max="24"
                                  step="0.5"
                                  value={draft.wfhMinHours}
                                  onChange={(e) => handleMatrixFieldChange(row.key, 'wfhMinHours', e.target.value)}
                                  className="w-11 px-1 py-0.5 bg-black/30 border border-white/15 rounded text-[11px] font-black text-sky-300 text-center outline-none focus:border-sky-400"
                                />
                                <span>Max</span>
                                <input
                                  type="number"
                                  min="1"
                                  max="24"
                                  step="0.5"
                                  value={draft.wfhMaxHours}
                                  onChange={(e) => handleMatrixFieldChange(row.key, 'wfhMaxHours', e.target.value)}
                                  className="w-11 px-1 py-0.5 bg-black/30 border border-white/15 rounded text-[11px] font-black text-sky-300 text-center outline-none focus:border-sky-400"
                                />
                              </div>

                              <div className="flex items-center gap-1 border-l border-white/10 pl-2">
                                <label className="flex items-center gap-1 cursor-pointer text-[10px] font-bold text-slate-300 whitespace-nowrap">
                                  <input
                                    type="checkbox"
                                    checked={Boolean(draft.autoWfhEnabled)}
                                    onChange={(e) => handleMatrixFieldChange(row.key, 'autoWfhEnabled', e.target.checked)}
                                    className="w-3 h-3 accent-sky-500 rounded cursor-pointer"
                                  />
                                  <span>Auto</span>
                                </label>
                                {draft.autoWfhEnabled && (
                                  <input
                                    type="time"
                                    value={draft.autoWfhTime || '19:00'}
                                    onChange={(e) => handleMatrixFieldChange(row.key, 'autoWfhTime', e.target.value)}
                                    className="px-1 py-0.5 text-[10px] font-bold bg-black/30 border border-white/15 rounded text-sky-200 outline-none focus:border-sky-400 cursor-pointer"
                                  />
                                )}
                              </div>
                            </div>
                          ) : (
                            <span className="text-[10px] text-slate-400 italic">Off today</span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </fieldset>
            ) : (
            <fieldset disabled={isWorkloadLocked} className={`grid grid-cols-1 md:grid-cols-2 gap-4 transition-opacity ${isWorkloadLocked ? 'opacity-80' : ''}`}>
          {/* On-Site Workload Card */}
          <div className={`p-4 rounded-2xl border transition-all ${
            dailyWorkload.onsiteAllocated
              ? 'bg-emerald-500/10 border-emerald-500/30 shadow-inner'
              : 'bg-white/5 border-white/10 opacity-70'
          }`}>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Building2 size={18} className="text-emerald-400" />
                <h3 className="font-extrabold text-sm text-white">On-Site Workload</h3>
              </div>
              <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-emerald-300">
                <input
                  type="checkbox"
                  checked={dailyWorkload.onsiteAllocated}
                  onChange={(e) => setDailyWorkload({ ...dailyWorkload, onsiteAllocated: e.target.checked })}
                  className="rounded border-slate-700 text-emerald-500 focus:ring-emerald-500 cursor-pointer h-4 w-4"
                />
                Allocated Today
              </label>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="bg-black/30 rounded-xl p-3 border border-white/10 flex flex-col justify-between gap-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] uppercase font-bold text-slate-400">Minimum Required</span>
                  <span className="text-[9px] font-bold uppercase text-emerald-400/80 bg-emerald-500/10 px-1.5 py-0.5 rounded">Min Target</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <input
                    type="number"
                    min="1"
                    max="24"
                    value={dailyWorkload.onsiteMinHours}
                    onChange={(e) => setDailyWorkload({ ...dailyWorkload, onsiteMinHours: Number(e.target.value) })}
                    className="w-full px-2.5 py-1.5 text-sm font-black text-center bg-white/10 border border-white/15 rounded-lg text-emerald-400 outline-none focus:border-emerald-500"
                  />
                  <span className="font-bold text-white/80 shrink-0">Hours</span>
                </div>
              </div>
              <div className="bg-black/30 rounded-xl p-3 border border-white/10 flex flex-col justify-between gap-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] uppercase font-bold text-slate-400">Maximum Allowed</span>
                  <span className="text-[9px] font-bold uppercase text-emerald-400/80 bg-emerald-500/10 px-1.5 py-0.5 rounded">Daily Cap</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <input
                    type="number"
                    min="1"
                    max="24"
                    value={dailyWorkload.onsiteMaxHours}
                    onChange={(e) => setDailyWorkload({ ...dailyWorkload, onsiteMaxHours: Number(e.target.value) })}
                    className="w-full px-2.5 py-1.5 text-sm font-black text-center bg-white/10 border border-white/15 rounded-lg text-emerald-400 outline-none focus:border-emerald-500"
                  />
                  <span className="font-bold text-white/80 shrink-0">Hours</span>
                </div>
              </div>
            </div>

            {/* Automatic On-Site Checkout & Access Removal Schedule */}
            <div className="mt-3 pt-3 border-t border-white/10">
              <div className="flex items-center justify-between mb-2">
                <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-emerald-200">
                  <input
                    type="checkbox"
                    checked={dailyWorkload.autoOnsiteCheckoutEnabled}
                    onChange={(e) => setDailyWorkload({ ...dailyWorkload, autoOnsiteCheckoutEnabled: e.target.checked })}
                    className="rounded border-slate-700 text-emerald-500 focus:ring-emerald-500 cursor-pointer h-4 w-4"
                  />
                  <Clock size={13} className="text-emerald-400" /> Auto-Checkout & Remove On-Site Access
                </label>
                {dailyWorkload.autoOnsiteCheckoutEnabled && (
                  <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                    Ends @ {format12Hour(dailyWorkload.autoOnsiteCheckoutTime || '17:00')}
                  </span>
                )}
              </div>

              {dailyWorkload.autoOnsiteCheckoutEnabled && (
                <div className="bg-black/30 rounded-xl p-3 border border-white/10 flex flex-col gap-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2 w-full">
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-bold text-slate-300">End Time:</span>
                      <input
                        type="time"
                        value={dailyWorkload.autoOnsiteCheckoutTime || '17:00'}
                        onChange={(e) => setDailyWorkload({ ...dailyWorkload, autoOnsiteCheckoutTime: e.target.value })}
                        className="px-2.5 py-1 text-xs font-bold bg-white/10 border border-white/15 rounded-lg text-white outline-none focus:border-emerald-500 cursor-pointer"
                      />
                    </div>
                    <span className="font-mono text-emerald-300 font-bold text-xs bg-emerald-500/10 px-2.5 py-1 rounded-lg border border-emerald-500/20">
                      {format12Hour(dailyWorkload.autoOnsiteCheckoutTime || '17:00')} IST
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5 w-full">
                    {['13:00', '13:30', '14:00', '16:00', '16:30', '17:00', '17:30', '18:00'].map((timePreset) => (
                      <button
                        key={timePreset}
                        type="button"
                        onClick={() => setDailyWorkload({ ...dailyWorkload, autoOnsiteCheckoutTime: timePreset })}
                        className={`w-full py-1 text-[10px] font-bold rounded-md transition-all cursor-pointer text-center ${
                          (dailyWorkload.autoOnsiteCheckoutTime || '17:00') === timePreset
                            ? 'bg-emerald-500 text-white shadow-xs'
                            : 'bg-white/10 text-slate-300 hover:bg-white/20'
                        }`}
                      >
                        {format12Hour(timePreset)}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* WFH Workload Card */}
          <div className={`p-4 rounded-2xl border transition-all flex flex-col justify-between ${
            dailyWorkload.wfhAllocated
              ? 'bg-sky-500/10 border-sky-500/30 shadow-inner'
              : 'bg-white/5 border-white/10 opacity-70'
          }`}>
            <div>
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <Home size={18} className="text-sky-400" />
                  <h3 className="font-extrabold text-sm text-white">Work From Home (WFH) Workload</h3>
                </div>
                <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-sky-300">
                  <input
                    type="checkbox"
                    checked={dailyWorkload.wfhAllocated}
                    onChange={(e) => setDailyWorkload({ ...dailyWorkload, wfhAllocated: e.target.checked })}
                    className="rounded border-slate-700 text-sky-500 focus:ring-sky-500 cursor-pointer h-4 w-4"
                  />
                  Allocated Today
                </label>
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="bg-black/30 rounded-xl p-3 border border-white/10 flex flex-col justify-between gap-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] uppercase font-bold text-slate-400">Minimum Required</span>
                    <span className="text-[9px] font-bold uppercase text-sky-400/80 bg-sky-500/10 px-1.5 py-0.5 rounded">Min Target</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <input
                      type="number"
                      min="1"
                      max="24"
                      value={dailyWorkload.wfhMinHours}
                      onChange={(e) => setDailyWorkload({ ...dailyWorkload, wfhMinHours: Number(e.target.value) })}
                      className="w-full px-2.5 py-1.5 text-sm font-black text-center bg-white/10 border border-white/15 rounded-lg text-sky-400 outline-none focus:border-sky-500"
                    />
                    <span className="font-bold text-white/80 shrink-0">Hours</span>
                  </div>
                </div>
                <div className="bg-black/30 rounded-xl p-3 border border-white/10 flex flex-col justify-between gap-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] uppercase font-bold text-slate-400">Maximum Allowed</span>
                    <span className="text-[9px] font-bold uppercase text-sky-400/80 bg-sky-500/10 px-1.5 py-0.5 rounded">Daily Cap</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <input
                      type="number"
                      min="1"
                      max="24"
                      value={dailyWorkload.wfhMaxHours}
                      onChange={(e) => setDailyWorkload({ ...dailyWorkload, wfhMaxHours: Number(e.target.value) })}
                      className="w-full px-2.5 py-1.5 text-sm font-black text-center bg-white/10 border border-white/15 rounded-lg text-sky-400 outline-none focus:border-sky-500"
                    />
                    <span className="font-bold text-white/80 shrink-0">Hours</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Automatic WFH Access Scheduled Time Option */}
            <div className="mt-3 pt-3 border-t border-white/10">
              <div className="flex items-center justify-between mb-2">
                <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-sky-200">
                  <input
                    type="checkbox"
                    checked={dailyWorkload.autoWfhEnabled}
                    onChange={(e) => setDailyWorkload({ ...dailyWorkload, autoWfhEnabled: e.target.checked })}
                    className="rounded border-slate-700 text-sky-500 focus:ring-sky-500 cursor-pointer h-4 w-4"
                  />
                  <Clock size={13} className="text-sky-400" /> Auto-Schedule WFH Access
                </label>
                {dailyWorkload.autoWfhEnabled && (
                  <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-sky-500/20 text-sky-300 border border-sky-400/30">
                    Unlocks @ {format12Hour(dailyWorkload.autoWfhTime || '19:00')}
                  </span>
                )}
              </div>

              {dailyWorkload.autoWfhEnabled && (
                <div className="bg-black/30 rounded-xl p-3 border border-white/10 flex flex-col gap-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2 w-full">
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-bold text-slate-300">Unlock Time:</span>
                      <input
                        type="time"
                        value={dailyWorkload.autoWfhTime || '19:00'}
                        onChange={(e) => setDailyWorkload({ ...dailyWorkload, autoWfhTime: e.target.value })}
                        className="px-2.5 py-1 text-xs font-bold bg-white/10 border border-white/15 rounded-lg text-white outline-none focus:border-sky-500 cursor-pointer"
                      />
                    </div>
                    <span className="font-mono text-sky-300 font-bold text-xs bg-sky-500/10 px-2.5 py-1 rounded-lg border border-sky-500/20">
                      {format12Hour(dailyWorkload.autoWfhTime || '19:00')} IST
                    </span>
                  </div>
                  <div className="grid grid-cols-5 gap-1.5 w-full">
                    {['18:00', '18:30', '19:00', '19:30', '20:00'].map((timePreset) => (
                      <button
                        key={timePreset}
                        type="button"
                        onClick={() => setDailyWorkload({ ...dailyWorkload, autoWfhTime: timePreset })}
                        className={`w-full py-1 text-[10px] font-bold rounded-md transition-all cursor-pointer text-center ${
                          (dailyWorkload.autoWfhTime || '19:00') === timePreset
                            ? 'bg-sky-500 text-white shadow-xs'
                            : 'bg-white/10 text-slate-300 hover:bg-white/20'
                        }`}
                      >
                        {format12Hour(timePreset)}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </fieldset>
        )}
        {autoClusterB && clusterBAutoSummary && (
          <div className="p-2.5 rounded-xl bg-purple-500/10 border border-purple-400/25 space-y-2 text-[11px]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 font-bold text-purple-200">
                  <SaruAiAvatar size={16} />
                  <span>
                    {autoClusterB.name} ({clusterBAutoSummary.totalStudents} students)
                  </span>
                  <span className="text-[10px] font-semibold text-purple-300/80">
                    &bull; On-Site same for all &bull; WFH % from {clusterBAutoSummary.sourceLabel}
                  </span>
                </span>
                <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
                  {todayFestival && clusterBAutoSummary.exclusions.noFestival > 0 && (
                    <span className="px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-200 border border-amber-400/30">
                      {clusterBAutoSummary.exclusions.noFestival} Holiday Exempt (0h)
                    </span>
                  )}
                  {clusterBAutoSummary.exclusions.noDailyWfh > 0 && (
                    <span className="px-2 py-0.5 rounded-md bg-sky-500/20 text-sky-200 border border-sky-400/30">
                      {clusterBAutoSummary.exclusions.noDailyWfh} No WFH (WFH 0h)
                    </span>
                  )}
                </div>
              </div>

              {/* Cluster B CO & Auto Schedule Controls / Indicators */}
              <fieldset
                disabled={isWorkloadLocked || workloadViewMode !== 'matrix'}
                className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold disabled:opacity-90"
              >
                <div className={`px-2 py-1 rounded-lg border flex items-center gap-1.5 ${
                  clusterBAutoSummary.autoOnsiteCheckoutEnabled
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                    : 'bg-black/25 border-white/10 text-slate-400'
                }`}>
                  <label className={`flex items-center gap-1 whitespace-nowrap ${workloadViewMode === 'matrix' && !isWorkloadLocked ? 'cursor-pointer' : ''}`}>
                    <input
                      type="checkbox"
                      checked={clusterBAutoSummary.autoOnsiteCheckoutEnabled}
                      onChange={(e) => handleMatrixFieldChange(clusterBAutoSummary.clusterBKey, 'autoOnsiteCheckoutEnabled', e.target.checked)}
                      className="w-3 h-3 accent-emerald-500 rounded cursor-pointer"
                    />
                    <span>CO</span>
                  </label>
                  {clusterBAutoSummary.autoOnsiteCheckoutEnabled ? (
                    workloadViewMode === 'matrix' && !isWorkloadLocked ? (
                      <input
                        type="time"
                        value={clusterBAutoSummary.autoOnsiteCheckoutTime || '17:00'}
                        onChange={(e) => handleMatrixFieldChange(clusterBAutoSummary.clusterBKey, 'autoOnsiteCheckoutTime', e.target.value)}
                        className="px-1 py-0.2 text-[10px] font-bold bg-black/30 border border-white/15 rounded text-emerald-200 outline-none focus:border-emerald-400 cursor-pointer"
                      />
                    ) : (
                      <span className="text-emerald-300 font-black">{format12Hour(clusterBAutoSummary.autoOnsiteCheckoutTime)}</span>
                    )
                  ) : (
                    <span className="text-slate-400">Off</span>
                  )}
                </div>

                <div className={`px-2 py-1 rounded-lg border flex items-center gap-1.5 ${
                  clusterBAutoSummary.autoWfhEnabled
                    ? 'bg-sky-500/10 border-sky-500/30 text-sky-200'
                    : 'bg-black/25 border-white/10 text-slate-400'
                }`}>
                  <label className={`flex items-center gap-1 whitespace-nowrap ${workloadViewMode === 'matrix' && !isWorkloadLocked ? 'cursor-pointer' : ''}`}>
                    <input
                      type="checkbox"
                      checked={clusterBAutoSummary.autoWfhEnabled}
                      onChange={(e) => handleMatrixFieldChange(clusterBAutoSummary.clusterBKey, 'autoWfhEnabled', e.target.checked)}
                      className="w-3 h-3 accent-sky-500 rounded cursor-pointer"
                    />
                    <span>Auto</span>
                  </label>
                  {clusterBAutoSummary.autoWfhEnabled ? (
                    workloadViewMode === 'matrix' && !isWorkloadLocked ? (
                      <input
                        type="time"
                        value={clusterBAutoSummary.autoWfhTime || '19:00'}
                        onChange={(e) => handleMatrixFieldChange(clusterBAutoSummary.clusterBKey, 'autoWfhTime', e.target.value)}
                        className="px-1 py-0.2 text-[10px] font-bold bg-black/30 border border-white/15 rounded text-sky-200 outline-none focus:border-sky-400 cursor-pointer"
                      />
                    ) : (
                      <span className="text-sky-300 font-black">{format12Hour(clusterBAutoSummary.autoWfhTime)}</span>
                    )
                  ) : (
                    <span className="text-slate-400">Off</span>
                  )}
                </div>
              </fieldset>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {clusterBAutoSummary.tiers.map(t => (
                <div
                  key={t.pct}
                  className="px-2.5 py-1.5 rounded-lg bg-black/25 border border-purple-400/20 flex flex-col gap-0.5"
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-black text-purple-200 text-[11px]">{t.pct}% WFH</span>
                    <span className="text-[10px] font-bold text-purple-300/90 bg-purple-500/20 px-1.5 py-0.2 rounded">
                      {t.students} stu
                    </span>
                  </div>
                  <div className="flex flex-col gap-0.5 text-[10px] font-bold">
                    <div className="flex flex-wrap items-center justify-between gap-1">
                      <span className={t.osAllocated ? 'text-emerald-300' : 'text-slate-400'}>
                        OS: {t.osAllocated ? `${t.osMin}–${t.osMax}h` : 'Off'}
                      </span>
                      <span className={clusterBAutoSummary.autoOnsiteCheckoutEnabled ? 'text-emerald-200/80' : 'text-slate-500'}>
                        CO {clusterBAutoSummary.autoOnsiteCheckoutEnabled ? format12Hour(clusterBAutoSummary.autoOnsiteCheckoutTime) : 'Off'}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-1">
                      <span className={t.wfhAllocated ? 'text-sky-300' : 'text-slate-400'}>
                        WFH: {t.wfhAllocated ? `${t.wfhMin}–${t.wfhMax}h` : 'Off'}
                      </span>
                      <span className={clusterBAutoSummary.autoWfhEnabled ? 'text-sky-200/80' : 'text-slate-500'}>
                        Auto {clusterBAutoSummary.autoWfhEnabled ? format12Hour(clusterBAutoSummary.autoWfhTime) : 'Off'}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
          </>
        )}
      </div>

      {/* Permission Grid Panel */}
      <div className="glass-panel p-4 sm:p-5 border border-slate-100 dark:border-slate-700/50 shadow-sm space-y-4">
        
        {/* Search & Filter Toolbar */}
        <div className="space-y-4">
          {/* Row 1: Search Box & Sort Dropdown */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative w-full sm:max-w-md">
              <Search className="absolute left-3.5 top-3 text-slate-400" size={17} />
              <input
                type="text"
                placeholder="Search by student name or roll number..."
                className="w-full bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700/60 rounded-xl pl-10 pr-4 py-2.5 text-xs sm:text-sm text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all font-medium"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0 self-end sm:self-auto">
              {clusters.length > 0 && (
                <select
                  className="bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2.5 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer"
                  value={clusterFilter}
                  onChange={(e) => handleClusterFilterChange(e.target.value)}
                  title="Filter students by Cluster"
                >
                  <option value="all">All Clusters ({allStudents.length})</option>
                  {clusters.map(c => (
                    <option key={c._id} value={c._id}>{c.name} ({getClusterStudentCount(c)})</option>
                  ))}
                  <option value="unassigned">Unassigned ({unassignedCount})</option>
                </select>
              )}
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider hidden sm:inline">Sort:</span>
              <select
                className="bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
              >
                <option value="absent-first">Sort: Absent First</option>
                <option value="present-first">Sort: Present First</option>
                <option value="name-asc">Name (A-Z)</option>
                <option value="name-desc">Name (Z-A)</option>
                <option value="roll-asc">Roll Number (Asc)</option>
                <option value="roll-desc">Roll Number (Desc)</option>
                <option value="time-asc">Logged Hours (Low to High)</option>
                <option value="time-desc">Logged Hours (High to Low)</option>
              </select>
            </div>
          </div>

          {/* Row 2: Filter Tabs Segmented Groups */}
          <div className="flex items-center gap-3 overflow-x-auto pb-1 custom-scrollbar text-xs">
            {/* Attendance Status Group */}
            <div className="flex items-center gap-1.5 p-1 bg-slate-100/80 dark:bg-slate-800/80 rounded-xl border border-slate-200/60 dark:border-slate-700/80 shrink-0">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 px-2 select-none">Status:</span>
              {[
                { id: 'all', label: `All (${statusCounts.total})` },
                { id: 'absent', label: `Absent (${statusCounts.absent})`, isAbsent: true },
                { id: 'present', label: `Present (${statusCounts.present})`, isPresent: true },
                { id: 'in-progress', label: `In Progress (${statusCounts.inProgress})`, isInProgress: true },
              ].map(tab => {
                const isActive = accessFilter === tab.id;
                let activeClass = 'bg-slate-800 text-white dark:bg-emerald-500 dark:text-white shadow-xs font-extrabold';
                let inactiveClass = 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-white/60 dark:hover:bg-slate-800 font-bold';

                if (tab.isAbsent) {
                  activeClass = 'bg-rose-500 text-white shadow-sm shadow-rose-500/25 font-black';
                  inactiveClass = 'text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 font-bold';
                } else if (tab.isPresent) {
                  activeClass = 'bg-emerald-500 text-white shadow-sm shadow-emerald-500/25 font-black';
                  inactiveClass = 'text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 font-bold';
                } else if (tab.isInProgress) {
                  activeClass = 'bg-amber-500 text-white shadow-sm shadow-amber-500/25 font-black';
                  inactiveClass = 'text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/40 font-bold';
                }

                return (
                  <button
                    key={tab.id}
                    onClick={() => setAccessFilter(tab.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs transition-all whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
                      isActive ? activeClass : inactiveClass
                    }`}
                  >
                    {tab.isAbsent && <XCircle size={13} className="shrink-0" />}
                    {tab.isPresent && <CheckCircle2 size={13} className="shrink-0" />}
                    {tab.isInProgress && <Clock size={13} className="shrink-0" />}
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className="w-px h-6 bg-slate-200 dark:bg-slate-700 shrink-0 hidden md:block"></div>

            {/* Access / Permission Group */}
            <div className="flex items-center gap-1.5 p-1 bg-slate-100/80 dark:bg-slate-800/80 rounded-xl border border-slate-200/60 dark:border-slate-700/80 shrink-0">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 px-2 select-none">Access:</span>
              {[
                { id: 'on-site', label: `On-Site (${statusCounts.onSite})`, icon: Building2 },
                { id: 'wfh', label: `WFH (${statusCounts.wfh})`, icon: Home },
                { id: 'leave', label: `On Leave (${statusCounts.leave})`, icon: Calendar },
                { id: 'none', label: `No Access (${statusCounts.none})`, icon: ShieldCheck },
                { id: 'yest-present', label: `Yest Present (${scopedEligibilitySummary.presentYesterdayCount})`, icon: UserCheck },
                { id: 'yest-absent', label: 'Yest Absent', icon: XCircle },
                { id: 'tasks-pending', label: 'Tasks Pending', icon: ClipboardCheck }
              ].map(tab => {
                const isActive = accessFilter === tab.id;
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setAccessFilter(tab.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
                      isActive 
                        ? 'bg-slate-800 text-white dark:bg-slate-700 dark:text-white shadow-xs font-extrabold' 
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-white/60 dark:hover:bg-slate-700/60'
                    }`}
                  >
                    <Icon size={13} className="shrink-0 opacity-80" />
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Eligibility Quick-Select Checkboxes for the Day */}
        <div className="bg-slate-50/90 dark:bg-slate-900/40 p-4 rounded-2xl border border-slate-200/70 dark:border-slate-700/60 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ClipboardCheck size={16} className="text-emerald-500 shrink-0" />
              <span className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-200">
                Auto-Select Eligible Students for Today
              </span>
            </div>
            {(selectAllPrevTasksCompleted && selectPresentYesterday) && (
              <span className="text-[11px] font-black px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                Both Conditions Active: {selectedStudents.length} matching student{selectedStudents.length === 1 ? '' : 's'} selected
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <label
              htmlFor="chk_all_prev_tasks"
              className={`flex items-center justify-between gap-3 p-3 rounded-xl border transition-all cursor-pointer select-none ${
                selectAllPrevTasksCompleted
                  ? 'bg-emerald-500/10 border-emerald-500/50 text-emerald-900 dark:text-emerald-100 shadow-xs'
                  : 'bg-white dark:bg-slate-800/60 border-slate-200 dark:border-slate-700/60 text-slate-700 dark:text-slate-300 hover:border-emerald-400/50'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <input
                  id="chk_all_prev_tasks"
                  type="checkbox"
                  checked={selectAllPrevTasksCompleted}
                  onChange={(e) => handleToggleAllPrevTasksCheckbox(e.target.checked)}
                  className="rounded border-slate-300 dark:border-slate-600 text-emerald-500 focus:ring-emerald-500 cursor-pointer h-4 w-4 shrink-0"
                />
                <div className="min-w-0">
                  <p className="text-xs font-extrabold flex items-center gap-1.5">
                    <ClipboardCheck size={13} className="text-emerald-500 shrink-0" />
                    <span className="truncate">Completed All Previous Class Tasks</span>
                  </p>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400">
                    {scopedEligibilitySummary.prevTasksSubtitle}
                  </p>
                </div>
              </div>
              <span className="text-xs font-black px-2 py-0.5 rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 shrink-0">
                {scopedEligibilitySummary.completedAllPrevTasksCount}
              </span>
            </label>

            <label
              htmlFor="chk_present_yesterday"
              className={`flex items-center justify-between gap-3 p-3 rounded-xl border transition-all cursor-pointer select-none ${
                selectPresentYesterday
                  ? 'bg-sky-500/10 border-sky-500/50 text-sky-900 dark:text-sky-100 shadow-xs'
                  : 'bg-white dark:bg-slate-800/60 border-slate-200 dark:border-slate-700/60 text-slate-700 dark:text-slate-300 hover:border-sky-400/50'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <input
                  id="chk_present_yesterday"
                  type="checkbox"
                  checked={selectPresentYesterday}
                  onChange={(e) => handleTogglePresentYesterdayCheckbox(e.target.checked)}
                  className="rounded border-slate-300 dark:border-slate-600 text-sky-500 focus:ring-sky-500 cursor-pointer h-4 w-4 shrink-0"
                />
                <div className="min-w-0">
                  <p className="text-xs font-extrabold flex items-center gap-1.5">
                    <UserCheck size={13} className="text-sky-500 shrink-0" />
                    <span className="truncate">Present Students Yesterday</span>
                  </p>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400">
                    Marked Present on {scopedEligibilitySummary.yesterdayDateStr || 'yesterday'}
                  </p>
                </div>
              </div>
              <span className="text-xs font-black px-2 py-0.5 rounded-lg bg-sky-500/15 text-sky-600 dark:text-sky-400 shrink-0">
                {scopedEligibilitySummary.presentYesterdayCount}
              </span>
            </label>
          </div>
        </div>

        {/* Selection Status & Bulk Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 bg-slate-50 dark:bg-slate-900/30 p-4 rounded-2xl border border-slate-100 dark:border-slate-800/50">
          <div className="flex items-center gap-2">
            <span className="text-sm font-extrabold text-slate-700 dark:text-slate-300">
              {selectedStudents.length} of {filteredStudents.length} selected
            </span>
            {selectedStudents.length > 0 && (
              <button 
                onClick={() => {
                  setSelectedStudents([]);
                  setSelectAllPrevTasksCompleted(false);
                  setSelectPresentYesterday(false);
                }}
                className="text-xs text-slate-400 hover:text-rose-500 hover:underline font-bold cursor-pointer"
              >
                Clear Selection
              </button>
            )}
          </div>
          
          <div className="flex flex-wrap items-center gap-2">
            {(() => {
              const isSundaySpecialMode = isSundayIST();
              if (selectedStudents.length === 0) {
                return (
                  <>
                    {!isSundaySpecialMode && (
                      <button
                        onClick={() => handleGrantAll('on-site')}
                        disabled={grantingAccess || filteredStudents.length === 0}
                        className="px-4 py-2 text-xs font-black bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 rounded-xl transition-all cursor-pointer flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {grantingAccess && <Loader2 size={12} className="animate-spin" />}
                        <Building2 size={13} /> Grant All On-Site ({dailyWorkload.onsiteMinHours}h)
                      </button>
                    )}
                    <button
                      onClick={() => handleGrantAll('wfh')}
                      disabled={grantingAccess || overridingWorkloads || filteredStudents.length === 0}
                      className={`px-4 py-2 text-xs font-black rounded-xl transition-all cursor-pointer flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed ${
                        isSundaySpecialMode
                          ? 'sunday-shine-pill bg-gradient-to-r from-amber-400 via-yellow-300 to-orange-400 hover:brightness-105 text-slate-950 border border-amber-300 shadow-sm'
                          : 'bg-sky-500/10 hover:bg-sky-500/20 text-sky-600 dark:text-sky-400 border border-sky-500/20'
                      }`}
                    >
                      {grantingAccess && <Loader2 size={12} className="animate-spin" />}
                      {isSundaySpecialMode ? <Sparkles size={13} /> : <Home size={13} />}
                      {isSundaySpecialMode
                        ? `Grant All Sunday WFH (${dailyWorkload.wfhMinHours}h • 2×)`
                        : `Grant All WFH (${dailyWorkload.wfhMinHours}h)`}
                    </button>
                    {hasAssignedWorkloads && scopedAssignedStudentIds.length > 0 && (
                      <button
                        type="button"
                        onClick={() => handleOverrideAllWorkloads(
                          clusterFilter === 'all' && !searchTerm && accessFilter === 'all'
                            ? null
                            : scopedAssignedStudentIds
                        )}
                        disabled={overridingWorkloads || grantingAccess}
                        className="px-4 py-2 text-xs font-black bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl shadow-sm shadow-indigo-500/20 transition-all cursor-pointer flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
                        title="Override already-assigned Check-In & Attendance workloads cluster-wise without changing worked student hours"
                      >
                        {overridingWorkloads ? <Loader2 size={12} className="animate-spin" /> : <RefreshCw size={13} />}
                        Override Workload ({scopedAssignedStudentIds.length})
                      </button>
                    )}
                  </>
                );
              }
              return (
                <>
                  {!isSundaySpecialMode && (
                    <button
                      onClick={() => handleGrantAccess('on-site')}
                      disabled={grantingAccess}
                      className="px-4 py-2 text-xs font-black bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl shadow-md shadow-emerald-500/10 transition-all cursor-pointer flex items-center gap-1.5"
                    >
                      {grantingAccess && <Loader2 size={12} className="animate-spin" />}
                      <Building2 size={13} /> Grant On-Site ({selectedStudents.length})
                    </button>
                  )}
                  <button
                    onClick={() => handleGrantAccess('wfh')}
                    disabled={grantingAccess}
                    className={`px-4 py-2 text-xs font-black rounded-xl shadow-md transition-all cursor-pointer flex items-center gap-1.5 ${
                      isSundaySpecialMode
                        ? 'sunday-shine-pill bg-gradient-to-r from-amber-400 via-yellow-300 to-orange-400 hover:brightness-105 text-slate-950 border border-amber-300 shadow-amber-500/25'
                        : 'bg-sky-500 hover:bg-sky-600 text-white shadow-sky-500/10'
                    }`}
                  >
                    {grantingAccess && <Loader2 size={12} className="animate-spin" />}
                    {isSundaySpecialMode ? <Sparkles size={13} /> : <Home size={13} />}
                    {isSundaySpecialMode
                      ? `Grant Sunday WFH (${selectedStudents.length})`
                      : `Grant WFH (${selectedStudents.length})`}
                  </button>
                  <button
                    onClick={handleActivateDailyWorkloadForSelected}
                    disabled={grantingAccess}
                    className="px-4 py-2 text-xs font-black bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl shadow-md shadow-indigo-500/20 transition-all cursor-pointer flex items-center gap-1.5"
                    title="Activate the saved Daily Workload Record features exclusively for selected students"
                  >
                    {grantingAccess && <Loader2 size={12} className="animate-spin" />}
                    <Layers size={13} /> Activate Daily Workload ({selectedStudents.length})
                  </button>
                  <button
                    onClick={handleRevokeAccess}
                    disabled={grantingAccess}
                    className="px-4 py-2 text-xs font-black bg-rose-500 hover:bg-rose-600 text-white rounded-xl shadow-md shadow-rose-500/10 transition-all cursor-pointer flex items-center gap-1.5"
                  >
                    {grantingAccess && <Loader2 size={12} className="animate-spin" />}
                    <XCircle size={13} /> Revoke Access ({selectedStudents.length})
                  </button>
                </>
              );
            })()}
          </div>
        </div>

        {/* Student Grid list with Workload Verification */}
        {loading ? (
          <div className="py-12 bg-slate-50 dark:bg-slate-900/10 rounded-3xl border border-dashed border-slate-200 dark:border-slate-800">
            <Loader text="Loading settings & students..." />
          </div>
        ) : filteredStudents.length === 0 ? (
          <div className="text-center py-12 bg-slate-50 dark:bg-slate-900/10 rounded-3xl border border-dashed border-slate-200 dark:border-slate-800">
            <Users className="w-10 h-10 text-slate-400 mx-auto mb-3" />
            <p className="font-bold text-slate-800 dark:text-slate-200">No Students Found</p>
            <p className="text-xs text-slate-500 mt-1">Select a different filter or check your query</p>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Select All Checkbox bar */}
            <div className="flex items-center justify-between text-xs font-bold text-slate-400 uppercase tracking-wider px-3 select-none">
              <div className="flex items-center gap-3">
                <input
                  type="checkbox"
                  checked={filteredStudents.length > 0 && filteredStudents.every(s => selectedStudents.includes(s._id))}
                  onChange={handleSelectAllFiltered}
                  className="rounded border-slate-300 dark:border-slate-700 text-emerald-500 focus:ring-emerald-500 cursor-pointer h-4 w-4"
                  id="select_all_list"
                />
                <label htmlFor="select_all_list" className="cursor-pointer">
                  Select All Filtered ({filteredStudents.length})
                </label>
                {sortSelectedToTop && (
                  <span className="text-[10px] font-bold normal-case px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                    Selected Top ({filteredStudents.filter(s => selectedIdSet.has(s._id)).length}) • Others Bottom ({filteredStudents.filter(s => !selectedIdSet.has(s._id)).length})
                  </span>
                )}
              </div>
              <span>Assigned Workload & Logged Time</span>
            </div>

            {/* Grid list of individual students */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredStudents.map(student => {
                const access = getStudentAccess(student._id);
                const leave = getStudentLeave(student._id);
                const att = getStudentAttendance(student._id);
                const isSelected = selectedStudents.includes(student._id);

                const onsiteSec = att?.onsiteDurationSeconds || 0;
                const wfhSec = att?.wfhDurationSeconds || 0;
                const totalSec = att?.sessionDurationSeconds || (onsiteSec + wfhSec);
                const rawStudentWl = (student.clusterId && workloadsByCluster[student.clusterId])
                  || workloadsByCluster['batch']
                  || dailyWorkload;
                const studentWl = access
                  ? {
                      ...rawStudentWl,
                      onsiteAllocated: access.onsiteAllocated ?? rawStudentWl.onsiteAllocated,
                      onsiteMinHours: access.onsiteMinHours ?? rawStudentWl.onsiteMinHours,
                      onsiteMaxHours: access.onsiteMaxHours ?? rawStudentWl.onsiteMaxHours,
                      wfhAllocated: access.wfhAllocated ?? rawStudentWl.wfhAllocated,
                      wfhMinHours: access.wfhMinHours ?? rawStudentWl.wfhMinHours,
                      wfhMaxHours: access.wfhMaxHours ?? rawStudentWl.wfhMaxHours
                    }
                  : rawStudentWl;

                return (
                  <div
                    key={student._id}
                    onClick={() => handleToggleSelectStudent(student._id)}
                    className={`p-4 rounded-2xl border transition-all cursor-pointer flex flex-col justify-between gap-3 group select-none ${
                      isSelected
                        ? 'bg-emerald-500/10 border-emerald-500 shadow-sm shadow-emerald-500/5'
                        : leave
                        ? 'bg-amber-500/5 dark:bg-amber-500/10 border-amber-300 dark:border-amber-700/50 hover:bg-amber-50 dark:hover:bg-amber-900/20 shadow-sm'
                        : 'bg-white dark:bg-slate-800/40 border-slate-100 dark:border-slate-700/50 hover:bg-slate-50 dark:hover:bg-slate-800/80 shadow-sm'
                    }`}
                  >
                    {/* Top Row: Checkbox, Name, Roll, and Status Badge */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2.5">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => {}}
                          className="mt-1 rounded border-slate-300 dark:border-slate-700 text-emerald-500 focus:ring-emerald-500 cursor-pointer h-4 w-4"
                        />
                        <div>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <h4 className="font-bold text-slate-800 dark:text-slate-100 text-sm leading-tight">{student.name}</h4>
                            {student.clusterName && (
                              <ClusterBadge name={student.clusterName} color={student.clusterColor} />
                            )}
                            {leave && (
                              <span 
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider rounded-md bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30"
                                title={leave.reason || 'On approved leave today'}
                              >
                                <Calendar size={10} className="shrink-0" /> Leave
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono mt-0.5">{student.rollNumber || 'N/A'}</p>
                        </div>
                      </div>

                      {/* Attendance Status Badge */}
                      {att ? (
                        <div className="flex flex-col items-end gap-1 shrink-0">
                          {att.status === 'Present' ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                              <CheckCircle2 size={11} /> Present
                            </span>
                          ) : att.isActive ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30">
                              <Clock size={11} className="animate-spin" /> In Progress
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30">
                              <XCircle size={11} /> {att.status || 'Absent'}
                            </span>
                          )}
                        </div>
                      ) : access ? (
                        <span className="text-[10px] uppercase font-extrabold tracking-wider px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-400 border border-slate-200 dark:border-slate-700">
                          Pending
                        </span>
                      ) : (
                        <span className="text-[10px] uppercase font-extrabold tracking-wider px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-400 border border-slate-200 dark:border-slate-700">
                          No Access
                        </span>
                      )}
                    </div>

                    {/* Middle Section: Assigned Workload vs Logged Time Cross-Verification */}
                    <div className="bg-slate-50 dark:bg-slate-900/50 p-2.5 rounded-xl border border-slate-100 dark:border-slate-800 text-[11px] space-y-1.5">
                      {/* Mentor Assigned Workload Row */}
                      <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                        <span className="font-semibold flex items-center gap-1">
                          <Sliders size={11} /> Assigned:
                        </span>
                        <div className="flex items-center gap-2 font-mono font-bold text-slate-700 dark:text-slate-300">
                          {studentWl.onsiteAllocated && (
                            <span className="text-emerald-600 dark:text-emerald-400">On-Site: {studentWl.onsiteMinHours}h</span>
                          )}
                          {studentWl.onsiteAllocated && studentWl.wfhAllocated && <span>•</span>}
                          {studentWl.wfhAllocated && (
                            <span className="text-sky-600 dark:text-sky-400">WFH: {studentWl.wfhMinHours}h</span>
                          )}
                        </div>
                      </div>

                      {/* Actual Logged Time Row */}
                      <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                        <span className="font-semibold flex items-center gap-1">
                          <Clock size={11} /> Logged:
                        </span>
                        <div className="flex items-center gap-2 font-mono font-bold">
                          <span className={onsiteSec >= (studentWl.onsiteMinHours * 3600) ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-700 dark:text-slate-300'}>
                            On-Site: {formatDuration(onsiteSec)}
                          </span>
                          <span>•</span>
                          <span className={wfhSec >= (studentWl.wfhMinHours * 3600) ? 'text-sky-600 dark:text-sky-400' : 'text-slate-700 dark:text-slate-300'}>
                            WFH: {formatDuration(wfhSec)}
                          </span>
                        </div>
                      </div>

                      {/* Total Time & Evaluation Badge */}
                      <div className="flex items-center justify-between pt-1 border-t border-slate-200/50 dark:border-slate-800 text-[10px]">
                        <span className="text-slate-400 font-medium">Total: {formatDuration(totalSec)}</span>
                        {studentWl.onsiteAllocated && studentWl.wfhAllocated && (
                          <span className="font-bold text-slate-500">
                            Dual Mode Target: {studentWl.onsiteMinHours + studentWl.wfhMinHours}h total
                          </span>
                        )}
                      </div>

                      {/* Previous-Day Cross-Check Data & Previous Tasks Eligibility */}
                      {eligibilityByStudent[student._id] && (() => {
                        const elig = eligibilityByStudent[student._id];
                        const yd = elig.yesterdayDetails || {};
                        const yDate = yd.dateStr || eligibilitySummary.yesterdayDateStr || 'Yesterday';
                        const yOnsiteSec = yd.onsiteSeconds || 0;
                        const yWfhSec = yd.wfhSeconds || 0;
                        const yTotalSec = yd.totalSeconds || (yOnsiteSec + yWfhSec);
                        const pendingCount = Math.max(0, (elig.totalPrevTasks || 0) - (elig.completedPrevTasksCount || 0));
                        const yIsLeave = elig.yesterdayStatus === 'Leave';
                        const yIsHoliday = elig.yesterdayStatus === 'Holiday';

                        return (
                          <div className="mt-1.5 pt-2 border-t border-slate-200/70 dark:border-slate-700/70 space-y-1.5 text-[10px]">
                            <div className="flex items-center justify-between gap-1.5">
                              <span className="font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                Prev Day ({yDate}):
                              </span>
                              <span
                                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded font-black ${
                                  yIsHoliday
                                    ? 'bg-purple-500/15 text-purple-600 dark:text-purple-300'
                                    : elig.presentYesterday
                                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                    : yIsLeave
                                    ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                                    : 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                                }`}
                              >
                                <UserCheck size={10} />
                                {yIsLeave ? 'Approved Leave' : yIsHoliday ? 'Holiday Exempt' : elig.yesterdayStatus}
                              </span>
                            </div>

                            {yIsLeave ? (
                              <p className="text-[10px] text-amber-700 dark:text-amber-300 font-medium truncate" title={yd.leaveReason || 'Approved leave'}>
                                Leave: {yd.leaveReason || 'Approved leave application'}
                              </p>
                            ) : (
                              <div className="flex flex-wrap items-center justify-between gap-1 font-mono text-[10px] text-slate-600 dark:text-slate-300 bg-white/70 dark:bg-slate-800/70 px-2 py-1 rounded-lg border border-slate-200/60 dark:border-slate-700/60">
                                <span>
                                  On-Site: <strong>{formatDuration(yOnsiteSec)}</strong>
                                  {yd.onsiteMinHours > 0 ? `/${yd.onsiteMinHours}h` : ''}
                                </span>
                                <span>•</span>
                                <span>
                                  WFH: <strong>{formatDuration(yWfhSec)}</strong>
                                  {yd.wfhMinHours > 0 ? `/${yd.wfhMinHours}h` : ''}
                                </span>
                                <span className="text-slate-400">({formatDuration(yTotalSec)})</span>
                              </div>
                            )}

                            <div className="flex items-center justify-between gap-1.5 pt-0.5">
                              {pendingCount > 0 ? (
                                <button
                                  type="button"
                                  onClick={(e) => handleInspectPendingTasks(e, student, elig)}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300 hover:bg-amber-500/25 transition-colors cursor-pointer"
                                  title="Click to inspect missing previous task titles"
                                >
                                  <ClipboardCheck size={10} />
                                  Prev Tasks: {elig.completedPrevTasksCount}/{elig.totalPrevTasks} ({pendingCount} Pending • View)
                                </button>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                                  <ClipboardCheck size={10} />
                                  Prev Tasks: {elig.completedPrevTasksCount}/{elig.totalPrevTasks} (All Done)
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })()}
                    </div>

                    {/* Bottom Action Row (for Leave student or quick actions) */}
                    {leave && (!access || access.accessType !== 'wfh') && (
                      <div className="flex justify-end pt-1">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleAllocateLeaveWFH(student._id, student.name);
                          }}
                          disabled={grantingAccess}
                          className="px-2.5 py-1 text-[10px] font-bold bg-amber-500 text-white hover:bg-amber-600 rounded-lg shadow-xs transition-all cursor-pointer whitespace-nowrap flex items-center gap-1"
                        >
                          <Home size={11} /> Allocate WFH for Leave
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Batch Cluster Division Modal */}
      <ClusterManagerModal
        isOpen={clusterModalOpen}
        onClose={() => setClusterModalOpen(false)}
        batchId={effectiveBatchId}
        batchName={batches.find(b => b._id === effectiveBatchId)?.batchName || ''}
        onChanged={refreshAccessGrants}
      />

      {/* Festival / Public Holiday Dates Modal */}
      <FestivalDatesModal
        isOpen={festivalModalOpen}
        onClose={() => setFestivalModalOpen(false)}
        batchId={effectiveBatchId}
        batchName={batches.find(b => b._id === effectiveBatchId)?.batchName || ''}
        initialFestivals={festivalDates}
        onChanged={(nextFestivals, nextTodayFest) => {
          setFestivalDates(nextFestivals);
          setTodayFestival(nextTodayFest);
          refreshAccessGrants();
        }}
      />
    </div>
  );
};

export default CheckInPermissions;