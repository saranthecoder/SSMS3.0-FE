import { useState, useEffect, useCallback, useMemo } from 'react';
import axios from 'axios';
import Swal from 'sweetalert2';
import {
  Layers,
  Users,
  Search,
  RefreshCw,
  CheckCircle2,
  XCircle,
  Clock,
  Sliders,
  History,
  ShieldCheck,
  ArrowRightLeft,
  UserCheck,
  Loader2,
  Plus,
  Edit2,
  Lock,
  CalendarOff,
  Sparkles,
  Home,
  X
} from 'lucide-react';
import SkeletonLoader from '../../components/SkeletonLoader';
import ClusterBadge from '../../components/ClusterBadge';
import ClusterManagerModal from '../../components/ClusterManagerModal';
import { useGlobalBatch } from '../../context/GlobalBatchContext';
import { useAuth } from '../../context/AuthContext';

const WORKLOAD_PERCENTS = [100, 75, 50, 25];

const DEFAULT_CLUSTER_B_PREFS = {
  workloadPercent: 100,
  excludeSundayWorkload: false,
  excludeFestivalWorkload: false,
  excludeDailyWfhWorkload: false
};

const renderPreferencePills = (prefs) => {
  if (!prefs) return null;
  const pct = [25, 50, 75, 100].includes(Number(prefs.workloadPercent)) ? Number(prefs.workloadPercent) : 100;
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20">
        {pct}% of Cluster A
      </span>
      {prefs.excludeSundayWorkload && (
        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/20">
          No Sunday
        </span>
      )}
      {prefs.excludeFestivalWorkload && (
        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-500/15 text-purple-700 dark:text-purple-300 border border-purple-500/20">
          No Festival/Holiday
        </span>
      )}
      {prefs.excludeDailyWfhWorkload && (
        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/20">
          No Daily WFH
        </span>
      )}
    </div>
  );
};

const ClusterManagement = () => {
  const { socket, user } = useAuth();
  const { selectedBatchId } = useGlobalBatch();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Filters
  const [batchFilter, setBatchFilter] = useState(selectedBatchId || 'all');
  const [mentorFilter, setMentorFilter] = useState('all');
  const [clusterFilter, setClusterFilter] = useState('all'); // 'all' | 'A' | 'B' | 'unassigned' | clusterId
  const [appStatusFilter, setAppStatusFilter] = useState('active_and_pending'); // 'active_and_pending' | 'pending' | 'approved' | 'rejected' | 'all'
  const [searchTerm, setSearchTerm] = useState('');
  const [activeTab, setActiveTab] = useState('clusterA'); // 'clusterA' | 'clusterB' | 'assign' | 'applications'

  // Server data
  const [batches, setBatches] = useState([]);
  const [mentors, setMentors] = useState([]);
  const [clusters, setClusters] = useState([]);
  const [students, setStudents] = useState([]);
  const [applications, setApplications] = useState([]);
  const [counts, setCounts] = useState({
    totalStudents: 0,
    clusterACount: 0,
    clusterBCount: 0,
    otherClusterCount: 0,
    unassignedCount: 0,
    pendingApplicationsCount: 0,
    activeApplicationsCount: 0,
    approvedClusterBCount: 0,
    clusterBPercentCounts: { 100: 0, 75: 0, 50: 0, 25: 0 },
    clusterBExclusions: { noSunday: 0, noFestival: 0, noDailyWfh: 0 }
  });

  // Bulk Direct Assignment State
  const [selectedRowKeys, setSelectedRowKeys] = useState([]); // `${batchId}:${studentId}`
  const [assignBatchId, setAssignBatchId] = useState('');
  const [assignClusterId, setAssignClusterId] = useState('');
  const [assignPrefs, setAssignPrefs] = useState({ ...DEFAULT_CLUSTER_B_PREFS });
  const [assignBusy, setAssignBusy] = useState(false);

  // Bulk Application Review
  const [selectedRequestIds, setSelectedRequestIds] = useState([]);
  const [reviewBusyId, setReviewBusyId] = useState(null);
  const [bulkReviewBusy, setBulkReviewBusy] = useState(false);

  // Individual Membership & History Modal
  const [memberModalStudent, setMemberModalStudent] = useState(null);
  const [memberHistory, setMemberHistory] = useState([]);
  const [memberHistoryLoading, setMemberHistoryLoading] = useState(false);

  // Edit Cluster B Preferences Modal
  const [prefModalStudent, setPrefModalStudent] = useState(null);
  const [prefDraft, setPrefDraft] = useState({ ...DEFAULT_CLUSTER_B_PREFS });
  const [prefSaving, setPrefSaving] = useState(false);

  // Batch Cluster Setup Modal (reuse ClusterManagerModal)
  const [setupModalBatch, setSetupModalBatch] = useState(null);

  useEffect(() => {
    if (selectedBatchId && batchFilter === 'all') {
      setBatchFilter(selectedBatchId);
    }
  }, [selectedBatchId]);

  const fetchOverview = useCallback(async (isBg = false) => {
    try {
      if (isBg) setRefreshing(true);
      else setLoading(true);

      const params = new URLSearchParams();
      if (batchFilter && batchFilter !== 'all') params.set('batchId', batchFilter);
      if (mentorFilter && mentorFilter !== 'all') params.set('mentorId', mentorFilter);
      if (clusterFilter && clusterFilter !== 'all') params.set('clusterFilter', clusterFilter);
      if (appStatusFilter) params.set('appStatus', appStatusFilter);

      const { data } = await axios.get(`/clusters/management/overview?${params.toString()}`);
      setBatches(Array.isArray(data?.batches) ? data.batches : []);
      setMentors(Array.isArray(data?.mentors) ? data.mentors : []);
      setClusters(Array.isArray(data?.clusters) ? data.clusters : []);
      setStudents(Array.isArray(data?.students) ? data.students : []);
      setApplications(Array.isArray(data?.applications) ? data.applications : []);
      if (data?.counts) setCounts(data.counts);
    } catch (err) {
      Swal.fire('Error', err.response?.data?.message || 'Failed to load Cluster Management overview.', 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [batchFilter, mentorFilter, clusterFilter, appStatusFilter]);

  useEffect(() => {
    fetchOverview(false);
  }, [fetchOverview]);

  useEffect(() => {
    if (!socket) return;
    const onSync = () => fetchOverview(true);
    socket.on('clusters_updated', onSync);
    socket.on('cluster_request_created', onSync);
    socket.on('cluster_request_resolved', onSync);
    return () => {
      socket.off('clusters_updated', onSync);
      socket.off('cluster_request_created', onSync);
      socket.off('cluster_request_resolved', onSync);
    };
  }, [socket, fetchOverview]);

  // Client-side search across visible rows for instant responsiveness
  const searchedStudents = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return students;
    return students.filter(s =>
      (s.name || '').toLowerCase().includes(q) ||
      (s.rollNumber || '').toLowerCase().includes(q) ||
      (s.email || '').toLowerCase().includes(q) ||
      (s.batchName || '').toLowerCase().includes(q) ||
      (s.mentorName || '').toLowerCase().includes(q) ||
      (s.clusterName || '').toLowerCase().includes(q)
    );
  }, [students, searchTerm]);

  const clusterAStudents = useMemo(
    () => searchedStudents.filter(s => s.clusterTier === 'A'),
    [searchedStudents]
  );

  const clusterBStudents = useMemo(
    () => searchedStudents.filter(s => s.clusterTier === 'B'),
    [searchedStudents]
  );

  const searchedApplications = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return applications;
    return applications.filter(r =>
      (r.studentId?.name || '').toLowerCase().includes(q) ||
      (r.studentId?.rollNumber || '').toLowerCase().includes(q) ||
      (r.studentId?.email || '').toLowerCase().includes(q) ||
      (r.batchId?.batchName || '').toLowerCase().includes(q) ||
      (r.mentorName || '').toLowerCase().includes(q) ||
      (r.targetClusterNameSnapshot || '').toLowerCase().includes(q) ||
      (r.fromClusterNameSnapshot || '').toLowerCase().includes(q)
    );
  }, [applications, searchTerm]);

  const pendingApplications = useMemo(
    () => searchedApplications.filter(r => r.status === 'pending'),
    [searchedApplications]
  );

  // Determine target batch & clusters for direct assignment bar
  useEffect(() => {
    if (batchFilter && batchFilter !== 'all') {
      setAssignBatchId(batchFilter);
    } else if (!assignBatchId && batches.length > 0) {
      setAssignBatchId(batches[0]._id);
    }
  }, [batchFilter, batches, assignBatchId]);

  const assignBatchClusters = useMemo(() => {
    const bId = batchFilter !== 'all' ? batchFilter : assignBatchId;
    return clusters.filter(c => String(c.batchId) === String(bId));
  }, [clusters, batchFilter, assignBatchId]);

  useEffect(() => {
    if (assignBatchClusters.length > 0 && !assignBatchClusters.some(c => c._id === assignClusterId)) {
      setAssignClusterId(assignBatchClusters[0]._id);
    } else if (assignBatchClusters.length === 0) {
      setAssignClusterId('');
    }
  }, [assignBatchClusters, assignClusterId]);

  const selectedAssignCluster = useMemo(
    () => assignBatchClusters.find(c => c._id === assignClusterId) || null,
    [assignBatchClusters, assignClusterId]
  );

  const assignVisibleStudents = useMemo(() => {
    const effectiveBatch = batchFilter !== 'all' ? batchFilter : assignBatchId;
    if (!effectiveBatch) return searchedStudents;
    return searchedStudents.filter(s => String(s.batchId) === String(effectiveBatch));
  }, [searchedStudents, batchFilter, assignBatchId]);

  const rowKey = (st) => `${String(st.batchId)}:${String(st._id)}`;

  const toggleStudentSelect = (st) => {
    const key = rowKey(st);
    setSelectedRowKeys(prev => (prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key]));
  };

  const toggleSelectAllVisibleAssign = () => {
    const visibleKeys = assignVisibleStudents.map(rowKey);
    const allSelected = visibleKeys.length > 0 && visibleKeys.every(k => selectedRowKeys.includes(k));
    if (allSelected) {
      const visSet = new Set(visibleKeys);
      setSelectedRowKeys(prev => prev.filter(k => !visSet.has(k)));
    } else {
      setSelectedRowKeys(prev => Array.from(new Set([...prev, ...visibleKeys])));
    }
  };

  const handleBulkAssign = async () => {
    if (!selectedAssignCluster) {
      return Swal.fire('Select Cluster', 'Please choose a target cluster for assignment.', 'warning');
    }
    const targetBatchStr = String(selectedAssignCluster.batchId);
    const matchingStudentIds = selectedRowKeys
      .filter(k => k.startsWith(`${targetBatchStr}:`))
      .map(k => k.split(':')[1])
      .filter(Boolean);

    if (matchingStudentIds.length === 0) {
      return Swal.fire('No Students Selected', 'Select one or more students from the target batch below.', 'info');
    }

    setAssignBusy(true);
    try {
      const payload = { studentIds: matchingStudentIds };
      if (selectedAssignCluster.tier === 'B') {
        payload.clusterPreferences = assignPrefs;
      }
      const { data } = await axios.post(`/clusters/${selectedAssignCluster._id}/students`, payload);
      setSelectedRowKeys([]);
      await fetchOverview(true);
      Swal.fire({
        icon: 'success',
        title: 'Students Assigned',
        text: data?.message || `Assigned ${matchingStudentIds.length} student(s) to ${selectedAssignCluster.name}.`,
        timer: 2200,
        showConfirmButton: false
      });
    } catch (err) {
      Swal.fire('Assignment Failed', err.response?.data?.message || 'Could not assign students to cluster.', 'error');
    } finally {
      setAssignBusy(false);
    }
  };

  const handleOpenMemberDetail = async (st) => {
    setMemberModalStudent(st);
    setMemberHistory([]);
    setMemberHistoryLoading(true);
    try {
      const { data } = await axios.get(`/clusters/history/${st._id}?batchId=${st.batchId}`);
      setMemberHistory(Array.isArray(data?.history) ? data.history : []);
    } catch {
      setMemberHistory([]);
    } finally {
      setMemberHistoryLoading(false);
    }
  };

  const handleOpenPrefModal = (st) => {
    setPrefModalStudent(st);
    setPrefDraft({
      workloadPercent: st.clusterPreferences?.workloadPercent || 100,
      excludeSundayWorkload: Boolean(st.clusterPreferences?.excludeSundayWorkload),
      excludeFestivalWorkload: Boolean(st.clusterPreferences?.excludeFestivalWorkload),
      excludeDailyWfhWorkload: Boolean(st.clusterPreferences?.excludeDailyWfhWorkload)
    });
  };

  const handleSaveClusterBPrefs = async (e) => {
    e.preventDefault();
    if (!prefModalStudent?.clusterId) return;
    setPrefSaving(true);
    try {
      const { data } = await axios.put(
        `/clusters/${prefModalStudent.clusterId}/students/${prefModalStudent._id}/preferences`,
        prefDraft
      );
      setPrefModalStudent(null);
      await fetchOverview(true);
      Swal.fire({
        icon: 'success',
        title: 'Preferences Updated',
        text: data?.message || 'Saved Cluster B workload preferences.',
        timer: 2000,
        showConfirmButton: false
      });
    } catch (err) {
      Swal.fire('Update Failed', err.response?.data?.message || 'Could not update Cluster B preferences.', 'error');
    } finally {
      setPrefSaving(false);
    }
  };

  const handleQuickShiftStudent = async (st) => {
    const batchClusters = clusters.filter(c => String(c.batchId) === String(st.batchId));
    if (batchClusters.length === 0) {
      return Swal.fire('No Clusters', 'Create Cluster A / Cluster B in this batch first.', 'info');
    }

    const optionsHtml = batchClusters
      .map(c => `<option value="${c._id}" ${c._id === st.clusterId ? 'selected' : ''}>${c.name} (${c.tier === 'B' ? 'Flexible Workload' : 'Structured Workload'})</option>`)
      .join('');

    const res = await Swal.fire({
      title: `Assign / Shift ${st.name}`,
      html: `
        <p style="font-size:12px;color:#64748b;margin-bottom:10px;">Batch: <b>${st.batchName}</b></p>
        <select id="swal-cluster-target" class="swal2-input" style="margin:0;width:100%;font-size:13px;">
          ${optionsHtml}
        </select>
      `,
      showCancelButton: true,
      confirmButtonText: 'Assign Cluster',
      confirmButtonColor: '#4f46e5',
      preConfirm: () => document.getElementById('swal-cluster-target')?.value || ''
    });

    if (!res.isConfirmed || !res.value || res.value === st.clusterId) return;

    try {
      const { data } = await axios.post(`/clusters/${res.value}/students`, { studentIds: [st._id] });
      await fetchOverview(true);
      Swal.fire({
        icon: 'success',
        title: 'Cluster Updated',
        text: data?.message || 'Student cluster updated while preserving all history.',
        timer: 2000,
        showConfirmButton: false
      });
    } catch (err) {
      Swal.fire('Failed', err.response?.data?.message || 'Could not update student cluster.', 'error');
    }
  };

  const handleReviewApplication = async (reqItem, action) => {
    const isApprove = action === 'approve';
    const prompt = await Swal.fire({
      title: isApprove ? 'Approve Cluster Application?' : 'Reject Cluster Application?',
      html: `<p style="font-size:12px;color:#64748b;">
        <b>${reqItem.studentId?.name || 'Student'}</b> (${reqItem.studentId?.rollNumber || ''})<br/>
        Target: <b>${reqItem.targetClusterNameSnapshot}</b>
      </p>`,
      input: 'text',
      inputPlaceholder: isApprove ? 'Optional approval note...' : 'Optional reason...',
      icon: isApprove ? 'question' : 'warning',
      showCancelButton: true,
      confirmButtonColor: isApprove ? '#10b981' : '#e11d48',
      confirmButtonText: isApprove ? 'Approve' : 'Reject'
    });
    if (!prompt.isConfirmed) return;

    setReviewBusyId(reqItem._id);
    try {
      const { data } = await axios.put(`/clusters/requests/${reqItem._id}/${action}`, {
        reviewNote: prompt.value || ''
      });
      await fetchOverview(true);
      Swal.fire({
        icon: 'success',
        title: isApprove ? 'Approved' : 'Rejected',
        text: data?.message || 'Application processed.',
        timer: 2000,
        showConfirmButton: false
      });
    } catch (err) {
      Swal.fire('Error', err.response?.data?.message || `Could not ${action} application.`, 'error');
    } finally {
      setReviewBusyId(null);
    }
  };

  const handleBulkReviewApps = async (action) => {
    const pendingSet = new Set(pendingApplications.map(r => r._id));
    const ids = selectedRequestIds.filter(id => pendingSet.has(id));
    if (ids.length === 0) return;

    const isApprove = action === 'approve';
    const confirm = await Swal.fire({
      title: `${isApprove ? 'Approve' : 'Reject'} ${ids.length} Application(s)?`,
      input: 'text',
      inputPlaceholder: 'Optional note...',
      icon: isApprove ? 'question' : 'warning',
      showCancelButton: true,
      confirmButtonColor: isApprove ? '#10b981' : '#e11d48',
      confirmButtonText: `${isApprove ? 'Approve' : 'Reject'} (${ids.length})`
    });
    if (!confirm.isConfirmed) return;

    setBulkReviewBusy(true);
    try {
      const { data } = await axios.post('/clusters/requests/bulk-review', {
        requestIds: ids,
        action,
        reviewNote: confirm.value || ''
      });
      setSelectedRequestIds([]);
      await fetchOverview(true);
      Swal.fire({
        icon: 'success',
        title: 'Bulk Review Complete',
        text: data?.message || `Processed ${ids.length} application(s).`,
        timer: 2200,
        showConfirmButton: false
      });
    } catch (err) {
      Swal.fire('Error', err.response?.data?.message || 'Bulk review failed.', 'error');
    } finally {
      setBulkReviewBusy(false);
    }
  };

  const openBatchSetupModal = async () => {
    if (batches.length === 0) {
      return Swal.fire('No Batches', 'No authorized batches available.', 'info');
    }
    if (batchFilter && batchFilter !== 'all') {
      const found = batches.find(b => b._id === batchFilter);
      if (found) return setSetupModalBatch(found);
    }
    if (batches.length === 1) {
      return setSetupModalBatch(batches[0]);
    }
    const opts = batches.map(b => `<option value="${b._id}">${b.batchName}</option>`).join('');
    const pick = await Swal.fire({
      title: 'Select Batch for Cluster Setup',
      html: `<select id="swal-setup-batch" class="swal2-input" style="margin:0;width:100%;font-size:13px;">${opts}</select>`,
      showCancelButton: true,
      confirmButtonText: 'Open Cluster Manager',
      preConfirm: () => document.getElementById('swal-setup-batch')?.value || ''
    });
    if (pick.isConfirmed && pick.value) {
      const found = batches.find(b => b._id === pick.value);
      if (found) setSetupModalBatch(found);
    }
  };

  if (loading && !refreshing) {
    return <SkeletonLoader type="table" />;
  }

  return (
    <div className="space-y-4 max-w-7xl mx-auto">
      {/* Compact Header Banner */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 px-4 py-3.5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white flex items-center justify-center shrink-0 shadow-sm">
            <Layers size={20} />
          </div>
          <div className="min-w-0">
            <h1 className="text-base sm:text-lg font-black text-slate-900 dark:text-white truncate">
              Cluster Management Hub
            </h1>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              Cluster A (Structured Workload) &bull; Cluster B (Flexible Preferences) &bull; Role-Scoped Batch Governance ({user?.role})
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={openBatchSetupModal}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm cursor-pointer"
          >
            <Plus size={14} />
            <span>Create / Manage Batch Clusters</span>
          </button>
          <button
            type="button"
            onClick={() => fetchOverview(true)}
            disabled={refreshing}
            className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
            title="Refresh Cluster Data"
          >
            <RefreshCw size={15} className={refreshing ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      {/* Cluster Structure & Cluster-Wise Student Count KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {/* Cluster A KPI */}
        <div
          onClick={() => setActiveTab('clusterA')}
          className="bg-white dark:bg-slate-900 border border-indigo-200/80 dark:border-indigo-900/60 rounded-2xl p-3.5 shadow-xs cursor-pointer hover:border-indigo-400 transition-colors"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-black uppercase tracking-wider text-indigo-600 dark:text-indigo-400 flex items-center gap-1">
              <Lock size={12} /> Cluster A (Structured)
            </span>
            <span className="text-xl font-black text-indigo-600 dark:text-indigo-400">{counts.clusterACount}</span>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1.5">
            Fixed classroom, WFH, Sunday &amp; festival workload. No customization allowed.
          </p>
        </div>

        {/* Cluster B KPI */}
        <div
          onClick={() => setActiveTab('clusterB')}
          className="bg-white dark:bg-slate-900 border border-emerald-200/80 dark:border-emerald-900/60 rounded-2xl p-3.5 shadow-xs cursor-pointer hover:border-emerald-400 transition-colors"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
              <Sliders size={12} /> Cluster B (Flexible)
            </span>
            <span className="text-xl font-black text-emerald-600 dark:text-emerald-400">{counts.clusterBCount}</span>
          </div>
          <div className="flex flex-wrap gap-1 mt-1.5">
            {WORKLOAD_PERCENTS.map(p => (
              <span key={p} className="px-1.5 py-0.5 rounded bg-emerald-500/10 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                {p}%: {counts.clusterBPercentCounts?.[p] || 0}
              </span>
            ))}
          </div>
        </div>

        {/* Unassigned & Total */}
        <div
          onClick={() => setActiveTab('assign')}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 shadow-xs cursor-pointer hover:border-slate-400 transition-colors"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1">
              <Users size={12} /> Unassigned / Total
            </span>
            <span className="text-xl font-black text-slate-800 dark:text-white">
              {counts.unassignedCount} <span className="text-xs font-bold text-slate-400">/ {counts.totalStudents}</span>
            </span>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1.5">
            {clusters.length} active batch cluster(s) across {batches.length} authorized batch(es).
          </p>
        </div>

        {/* Applications KPI */}
        <div
          onClick={() => setActiveTab('applications')}
          className="bg-white dark:bg-slate-900 border border-amber-200/80 dark:border-amber-900/60 rounded-2xl p-3.5 shadow-xs cursor-pointer hover:border-amber-400 transition-colors"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-black uppercase tracking-wider text-amber-600 dark:text-amber-400 flex items-center gap-1">
              <Clock size={12} /> Applications (Pend / Active)
            </span>
            <span className="text-xl font-black text-amber-600 dark:text-amber-400">
              {counts.pendingApplicationsCount} <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">/ {counts.activeApplicationsCount}</span>
            </span>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1.5">
            No Sun: {counts.clusterBExclusions?.noSunday || 0} &bull; No Fest: {counts.clusterBExclusions?.noFestival || 0} &bull; No WFH: {counts.clusterBExclusions?.noDailyWfh || 0}
          </p>
        </div>
      </div>

      {/* Per-Cluster Count Chips across Filtered Scope */}
      {clusters.length > 0 && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 px-3.5 py-2.5 shadow-xs flex flex-wrap items-center gap-2">
          <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 mr-1">Cluster Counts:</span>
          {clusters.map(c => (
            <button
              key={c._id}
              type="button"
              onClick={() => setClusterFilter(prev => (prev === c._id ? 'all' : c._id))}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-[11px] font-bold transition-all cursor-pointer ${
                clusterFilter === c._id
                  ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-200'
                  : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-700 dark:text-slate-200 hover:border-indigo-300'
              }`}
            >
              <ClusterBadge name={c.name} color={c.color} size="xs" />
              {batchFilter === 'all' && c.batchName && (
                <span className="text-[10px] text-slate-400 font-medium">({c.batchName})</span>
              )}
              <span className="px-1.5 py-0.2 rounded-full bg-slate-200 dark:bg-slate-700 text-[10px] font-black">
                {c.studentCount}
              </span>
            </button>
          ))}
        </div>
      )}

      {/* Navigation Tabs + Filters (Batch, Mentor, Cluster, Search) */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-3 shadow-xs space-y-3">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setActiveTab('clusterA')}
            className={`px-3 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer transition-all ${
              activeTab === 'clusterA'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
            }`}
          >
            <Lock size={13} />
            <span>Cluster A Students ({clusterAStudents.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('clusterB')}
            className={`px-3 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer transition-all ${
              activeTab === 'clusterB'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
            }`}
          >
            <Sliders size={13} />
            <span>Cluster B &amp; Preferences ({clusterBStudents.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('assign')}
            className={`px-3 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer transition-all ${
              activeTab === 'assign'
                ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-sm'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
            }`}
          >
            <ArrowRightLeft size={13} />
            <span>Roster &amp; Assign ({searchedStudents.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('applications')}
            className={`px-3 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer transition-all ${
              activeTab === 'applications'
                ? 'bg-amber-500 text-white shadow-sm'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
            }`}
          >
            <Clock size={13} />
            <span>Active &amp; Pending Applications ({searchedApplications.length})</span>
            {counts.pendingApplicationsCount > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-rose-600 text-white text-[10px] font-black">
                {counts.pendingApplicationsCount}
              </span>
            )}
          </button>
        </div>

        {/* Multi-axis Search & Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
          <div className="relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search name, roll, mentor, batch..."
              className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <select
            value={batchFilter}
            onChange={(e) => setBatchFilter(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            <option value="all">All Batches ({batches.length})</option>
            {batches.map(b => (
              <option key={b._id} value={b._id}>{b.batchName}</option>
            ))}
          </select>

          <select
            value={mentorFilter}
            onChange={(e) => setMentorFilter(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            <option value="all">All Mentors ({mentors.length})</option>
            {mentors.map(m => (
              <option key={m._id} value={m._id}>{m.name}</option>
            ))}
          </select>

          <select
            value={clusterFilter}
            onChange={(e) => setClusterFilter(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            <option value="all">All Clusters</option>
            <option value="A">Cluster A (Structured)</option>
            <option value="B">Cluster B (Flexible)</option>
            <option value="unassigned">Unassigned Only</option>
            {clusters.map(c => (
              <option key={c._id} value={c._id}>
                {c.name}{batchFilter === 'all' && c.batchName ? ` — ${c.batchName}` : ''}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* TAB 1: CLUSTER A STUDENTS (Structured Workload — Fixed) */}
      {activeTab === 'clusterA' && (
        <div className="space-y-3">
          <div className="bg-indigo-50/80 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-900/60 rounded-2xl px-4 py-2.5 flex items-center gap-2.5 text-xs text-indigo-800 dark:text-indigo-200">
            <Lock size={15} className="shrink-0 text-indigo-600 dark:text-indigo-400" />
            <span>
              <strong>Cluster A — Existing Structured Workload:</strong> Standard daily classroom, WFH, Sunday &amp; festival rules apply identically to all Cluster A students with zero workload customization.
            </span>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 text-[10px] font-black uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">Student</th>
                  <th className="py-3 px-4">Batch &amp; Mentor</th>
                  <th className="py-3 px-4">Cluster</th>
                  <th className="py-3 px-4">Workload Mode</th>
                  <th className="py-3 px-4">Joined Cluster</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {clusterAStudents.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-14 text-center text-slate-400">
                      <Users size={28} className="mx-auto mb-2 opacity-40" />
                      <p className="font-bold text-slate-600 dark:text-slate-300">No Cluster A students match your filters</p>
                    </td>
                  </tr>
                ) : (
                  clusterAStudents.map(st => (
                    <tr key={rowKey(st)} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                      <td className="py-3 px-4">
                        <div className="font-extrabold text-slate-900 dark:text-white">{st.name}</div>
                        <div className="text-[10px] font-mono text-slate-400">{st.rollNumber || st.email}</div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-800 dark:text-slate-200">{st.batchName}</div>
                        <div className="text-[10px] text-slate-500">{st.mentorName}</div>
                      </td>
                      <td className="py-3 px-4">
                        <ClusterBadge name={st.clusterName || 'Cluster A'} color={st.clusterColor || 'indigo'} />
                      </td>
                      <td className="py-3 px-4">
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black bg-indigo-500/15 text-indigo-700 dark:text-indigo-300">
                          <Lock size={10} /> Structured (Fixed)
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-500">
                        {st.clusterAssignedAt ? new Date(st.clusterAssignedAt).toLocaleDateString() : '—'}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                        <button
                          type="button"
                          onClick={() => handleOpenMemberDetail(st)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold hover:bg-slate-200 cursor-pointer"
                        >
                          <History size={12} /> Membership
                        </button>
                        <button
                          type="button"
                          onClick={() => handleQuickShiftStudent(st)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 font-bold hover:bg-indigo-100 cursor-pointer"
                        >
                          <ArrowRightLeft size={12} /> Shift
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: CLUSTER B STUDENTS & APPROVED FLEXIBLE PREFERENCES */}
      {activeTab === 'clusterB' && (
        <div className="space-y-3">
          <div className="bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/60 rounded-2xl px-4 py-2.5 flex items-center gap-2.5 text-xs text-emerald-800 dark:text-emerald-200">
            <Sliders size={15} className="shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span>
              <strong>Cluster B — Flexible Workload Preferences:</strong> Shows each student&apos;s approved percentage of Cluster A workload (`100% / 75% / 50% / 25%`) and independent Sunday, Festival/Holiday &amp; Daily WFH exclusions.
            </span>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 text-[10px] font-black uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">Student</th>
                  <th className="py-3 px-4">Batch &amp; Mentor</th>
                  <th className="py-3 px-4">Cluster</th>
                  <th className="py-3 px-4">Approved Workload Preferences</th>
                  <th className="py-3 px-4">Approval Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {clusterBStudents.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-14 text-center text-slate-400">
                      <Sliders size={28} className="mx-auto mb-2 opacity-40" />
                      <p className="font-bold text-slate-600 dark:text-slate-300">No Cluster B students match your filters</p>
                    </td>
                  </tr>
                ) : (
                  clusterBStudents.map(st => (
                    <tr key={rowKey(st)} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                      <td className="py-3 px-4">
                        <div className="font-extrabold text-slate-900 dark:text-white">{st.name}</div>
                        <div className="text-[10px] font-mono text-slate-400">{st.rollNumber || st.email}</div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-800 dark:text-slate-200">{st.batchName}</div>
                        <div className="text-[10px] text-slate-500">{st.mentorName}</div>
                      </td>
                      <td className="py-3 px-4">
                        <ClusterBadge name={st.clusterName || 'Cluster B'} color={st.clusterColor || 'emerald'} />
                      </td>
                      <td className="py-3 px-4">
                        {renderPreferencePills(st.clusterPreferences)}
                        {!st.clusterPreferences?.excludeSundayWorkload &&
                          !st.clusterPreferences?.excludeFestivalWorkload &&
                          !st.clusterPreferences?.excludeDailyWfhWorkload && (
                            <span className="text-[10px] text-slate-400 block mt-0.5">No exclusions selected</span>
                          )}
                      </td>
                      <td className="py-3 px-4">
                        {st.pendingRequest ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-500/15 text-amber-700 dark:text-amber-300">
                            <Clock size={10} /> Pending Update
                          </span>
                        ) : (
                          <div>
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                              <CheckCircle2 size={10} /> Approved
                            </span>
                            {st.clusterPreferences?.approvedByName && (
                              <div className="text-[10px] text-slate-400 mt-0.5">By {st.clusterPreferences.approvedByName}</div>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                        <button
                          type="button"
                          onClick={() => handleOpenPrefModal(st)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
                        >
                          <Edit2 size={12} /> Preferences
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenMemberDetail(st)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold hover:bg-slate-200 cursor-pointer"
                        >
                          <History size={12} /> Membership
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: FULL ROSTER & AUTHORIZED CLUSTER ASSIGNMENT */}
      {activeTab === 'assign' && (
        <div className="space-y-3">
          {/* Assignment Control Bar */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-xs space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
              {batchFilter === 'all' && (
                <div className="md:col-span-3 space-y-1">
                  <label className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                    Assignment Batch
                  </label>
                  <select
                    value={assignBatchId}
                    onChange={(e) => {
                      setAssignBatchId(e.target.value);
                      setSelectedRowKeys([]);
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold cursor-pointer"
                  >
                    {batches.map(b => (
                      <option key={b._id} value={b._id}>{b.batchName}</option>
                    ))}
                  </select>
                </div>
              )}

              <div className={batchFilter === 'all' ? 'md:col-span-5 space-y-1' : 'md:col-span-8 space-y-1'}>
                <label className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                  Target Cluster ({assignBatchClusters.length} in batch)
                </label>
                <select
                  value={assignClusterId}
                  onChange={(e) => setAssignClusterId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold cursor-pointer"
                >
                  {assignBatchClusters.length === 0 ? (
                    <option value="">No clusters created in this batch yet</option>
                  ) : (
                    assignBatchClusters.map(c => (
                      <option key={c._id} value={c._id}>
                        {c.name} — {c.tier === 'B' ? 'Cluster B (Flexible Workload)' : 'Cluster A (Fixed Structured)'} ({c.studentCount} students)
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div className="md:col-span-4">
                <button
                  type="button"
                  disabled={assignBusy || !selectedAssignCluster || selectedRowKeys.length === 0}
                  onClick={handleBulkAssign}
                  className="w-full py-2 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {assignBusy ? <Loader2 size={14} className="animate-spin" /> : <UserCheck size={14} />}
                  <span>
                    Assign Selected ({selectedRowKeys.length}) to {selectedAssignCluster?.name || 'Cluster'}
                  </span>
                </button>
              </div>
            </div>

            {selectedAssignCluster?.tier === 'B' ? (
              <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/50 space-y-2">
                <p className="text-[11px] font-black text-emerald-700 dark:text-emerald-300">
                  Cluster B Initial Workload Preferences (Applied on Assignment):
                </p>
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-1">
                    {WORKLOAD_PERCENTS.map(p => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setAssignPrefs(prev => ({ ...prev, workloadPercent: p }))}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-black cursor-pointer ${
                          assignPrefs.workloadPercent === p
                            ? 'bg-emerald-600 text-white'
                            : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {p}%
                      </button>
                    ))}
                  </div>
                  <label className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={assignPrefs.excludeSundayWorkload}
                      onChange={(e) => setAssignPrefs(prev => ({ ...prev, excludeSundayWorkload: e.target.checked }))}
                      className="accent-emerald-600"
                    />
                    <span>No Sunday workload</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={assignPrefs.excludeFestivalWorkload}
                      onChange={(e) => setAssignPrefs(prev => ({ ...prev, excludeFestivalWorkload: e.target.checked }))}
                      className="accent-emerald-600"
                    />
                    <span>No festival/holiday workload</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={assignPrefs.excludeDailyWfhWorkload}
                      onChange={(e) => setAssignPrefs(prev => ({ ...prev, excludeDailyWfhWorkload: e.target.checked }))}
                      className="accent-emerald-600"
                    />
                    <span>No daily WFH workload</span>
                  </label>
                </div>
              </div>
            ) : selectedAssignCluster ? (
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-[11px] text-slate-500 dark:text-slate-300 flex items-center gap-2">
                <Lock size={13} className="text-indigo-500 shrink-0" />
                <span><strong>{selectedAssignCluster.name}</strong> uses Cluster A Fixed Structured Workload — no custom percentage or exclusions allowed.</span>
              </div>
            ) : null}
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 text-[10px] font-black uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-3 w-10">
                    <input
                      type="checkbox"
                      checked={
                        assignVisibleStudents.length > 0 &&
                        assignVisibleStudents.every(s => selectedRowKeys.includes(rowKey(s)))
                      }
                      onChange={toggleSelectAllVisibleAssign}
                      className="accent-indigo-600 cursor-pointer"
                    />
                  </th>
                  <th className="py-3 px-4">Student</th>
                  <th className="py-3 px-4">Batch &amp; Mentor</th>
                  <th className="py-3 px-4">Current Cluster</th>
                  <th className="py-3 px-4">Workload Profile</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {assignVisibleStudents.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-14 text-center text-slate-400">
                      <Users size={28} className="mx-auto mb-2 opacity-40" />
                      <p className="font-bold text-slate-600 dark:text-slate-300">No students found in selected scope</p>
                    </td>
                  </tr>
                ) : (
                  assignVisibleStudents.map(st => {
                    const key = rowKey(st);
                    const checked = selectedRowKeys.includes(key);
                    return (
                      <tr key={key} className={checked ? 'bg-indigo-50/40 dark:bg-indigo-950/20' : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/30'}>
                        <td className="py-3 px-3">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleStudentSelect(st)}
                            className="accent-indigo-600 cursor-pointer"
                          />
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-extrabold text-slate-900 dark:text-white">{st.name}</div>
                          <div className="text-[10px] font-mono text-slate-400">{st.rollNumber || st.email}</div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-bold text-slate-800 dark:text-slate-200">{st.batchName}</div>
                          <div className="text-[10px] text-slate-500">{st.mentorName}</div>
                        </td>
                        <td className="py-3 px-4">
                          {st.clusterName ? (
                            <ClusterBadge name={st.clusterName} color={st.clusterColor} />
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-slate-100 dark:bg-slate-800 text-slate-500">
                              Unassigned
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          {st.clusterTier === 'B' ? (
                            renderPreferencePills(st.clusterPreferences)
                          ) : st.clusterTier === 'A' ? (
                            <span className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400">Structured (Fixed)</span>
                          ) : (
                            <span className="text-[11px] text-slate-400">Batch Default</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                          <button
                            type="button"
                            onClick={() => handleOpenMemberDetail(st)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold hover:bg-slate-200 cursor-pointer"
                          >
                            <History size={12} /> Membership
                          </button>
                          <button
                            type="button"
                            onClick={() => handleQuickShiftStudent(st)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 font-bold hover:bg-indigo-100 cursor-pointer"
                          >
                            <ArrowRightLeft size={12} /> Assign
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
      )}

      {/* TAB 4: ACTIVE & PENDING APPLICATIONS */}
      {activeTab === 'applications' && (
        <div className="space-y-3">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 px-3.5 py-2.5 shadow-xs flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { key: 'active_and_pending', label: 'Active & Pending' },
                { key: 'pending', label: 'Pending Only' },
                { key: 'approved', label: 'Active (Approved)' },
                { key: 'rejected', label: 'Rejected' },
                { key: 'all', label: 'All History' }
              ].map(f => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => {
                    setAppStatusFilter(f.key);
                    setSelectedRequestIds([]);
                  }}
                  className={`px-2.5 py-1 rounded-xl text-[11px] font-black cursor-pointer ${
                    appStatusFilter === f.key
                      ? 'bg-amber-500 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {selectedRequestIds.length > 0 && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={bulkReviewBusy}
                  onClick={() => handleBulkReviewApps('approve')}
                  className="px-3 py-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-black cursor-pointer disabled:opacity-50"
                >
                  Approve Selected ({selectedRequestIds.length})
                </button>
                <button
                  type="button"
                  disabled={bulkReviewBusy}
                  onClick={() => handleBulkReviewApps('reject')}
                  className="px-3 py-1 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-black cursor-pointer disabled:opacity-50"
                >
                  Reject Selected ({selectedRequestIds.length})
                </button>
              </div>
            )}
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 text-[10px] font-black uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-3 w-10">
                    <input
                      type="checkbox"
                      checked={
                        pendingApplications.length > 0 &&
                        pendingApplications.every(r => selectedRequestIds.includes(r._id))
                      }
                      onChange={() => {
                        const pIds = pendingApplications.map(r => r._id);
                        const all = pIds.length > 0 && pIds.every(id => selectedRequestIds.includes(id));
                        setSelectedRequestIds(all ? [] : pIds);
                      }}
                      className="accent-amber-500 cursor-pointer"
                    />
                  </th>
                  <th className="py-3 px-4">Student</th>
                  <th className="py-3 px-4">Batch &amp; Mentor</th>
                  <th className="py-3 px-4">Type &amp; Cluster Transition</th>
                  <th className="py-3 px-4">Requested Preferences</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {searchedApplications.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-14 text-center text-slate-400">
                      <Clock size={28} className="mx-auto mb-2 opacity-40" />
                      <p className="font-bold text-slate-600 dark:text-slate-300">No applications matching current filter</p>
                    </td>
                  </tr>
                ) : (
                  searchedApplications.map(reqItem => {
                    const isPending = reqItem.status === 'pending';
                    const isClusterBTarget = reqItem.targetTier === 'B';
                    return (
                      <tr key={reqItem._id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                        <td className="py-3 px-3">
                          {isPending && (
                            <input
                              type="checkbox"
                              checked={selectedRequestIds.includes(reqItem._id)}
                              onChange={() =>
                                setSelectedRequestIds(prev =>
                                  prev.includes(reqItem._id)
                                    ? prev.filter(id => id !== reqItem._id)
                                    : [...prev, reqItem._id]
                                )
                              }
                              className="accent-amber-500 cursor-pointer"
                            />
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-extrabold text-slate-900 dark:text-white">{reqItem.studentId?.name || 'Student'}</div>
                          <div className="text-[10px] font-mono text-slate-400">{reqItem.studentId?.rollNumber || reqItem.studentId?.email}</div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-bold text-slate-800 dark:text-slate-200">{reqItem.batchId?.batchName || '—'}</div>
                          <div className="text-[10px] text-slate-500">{reqItem.mentorName}</div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="px-2 py-0.5 rounded bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 text-[10px] font-black uppercase">
                              {reqItem.requestType === 'preference_update'
                                ? 'Pref Update'
                                : reqItem.requestType === 'shift'
                                ? 'Shift'
                                : 'Join'}
                            </span>
                            {reqItem.fromClusterNameSnapshot && reqItem.requestType !== 'preference_update' && (
                              <>
                                <ClusterBadge name={reqItem.fromClusterNameSnapshot} color={reqItem.fromClusterId?.color || 'indigo'} />
                                <span className="text-slate-400">→</span>
                              </>
                            )}
                            <ClusterBadge
                              name={reqItem.targetClusterNameSnapshot}
                              color={reqItem.targetClusterId?.color || (isClusterBTarget ? 'emerald' : 'indigo')}
                            />
                          </div>
                          {reqItem.reason && (
                            <p className="text-[10px] text-slate-500 italic mt-1 line-clamp-2">&quot;{reqItem.reason}&quot;</p>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          {isClusterBTarget ? (
                            renderPreferencePills(reqItem.requestedPreferences || DEFAULT_CLUSTER_B_PREFS)
                          ) : (
                            <span className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400">Cluster A Fixed Schedule</span>
                          )}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                            reqItem.status === 'approved'
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : reqItem.status === 'rejected'
                              ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                              : reqItem.status === 'cancelled'
                              ? 'bg-slate-200 dark:bg-slate-700 text-slate-500'
                              : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                          }`}>
                            {reqItem.status}
                          </span>
                          <div className="text-[10px] text-slate-400 mt-0.5">
                            {new Date(reqItem.createdAt).toLocaleDateString()}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          {isPending ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={reviewBusyId === reqItem._id}
                                onClick={() => handleReviewApplication(reqItem, 'approve')}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black cursor-pointer disabled:opacity-50"
                              >
                                <CheckCircle2 size={12} /> Approve
                              </button>
                              <button
                                type="button"
                                disabled={reviewBusyId === reqItem._id}
                                onClick={() => handleReviewApplication(reqItem, 'reject')}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-black cursor-pointer disabled:opacity-50"
                              >
                                <XCircle size={12} /> Reject
                              </button>
                            </div>
                          ) : (
                            <span className="text-[10px] text-slate-400">
                              {reqItem.reviewedBy?.name ? `By ${reqItem.reviewedBy.name}` : 'Closed'}
                            </span>
                          )}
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

      {/* INDIVIDUAL CLUSTER MEMBERSHIP & AUDIT TIMELINE MODAL */}
      {memberModalStudent && (
        <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl max-w-2xl w-full max-h-[88vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <ShieldCheck size={18} className="text-indigo-500" />
                  Individual Cluster Membership — {memberModalStudent.name}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {memberModalStudent.rollNumber || memberModalStudent.email} &bull; {memberModalStudent.batchName} &bull; Mentor: {memberModalStudent.mentorName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMemberModalStudent(null)}
                className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-black uppercase tracking-wider text-slate-500">Current Membership</span>
                  {memberModalStudent.clusterName ? (
                    <ClusterBadge name={memberModalStudent.clusterName} color={memberModalStudent.clusterColor} size="sm" />
                  ) : (
                    <span className="text-xs font-bold text-slate-400">Unassigned</span>
                  )}
                </div>
                {memberModalStudent.clusterTier === 'B' ? (
                  <div className="pt-1 space-y-1">
                    <p className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300">Approved Cluster B Workload Preferences:</p>
                    {renderPreferencePills(memberModalStudent.clusterPreferences)}
                  </div>
                ) : memberModalStudent.clusterTier === 'A' ? (
                  <p className="text-xs text-indigo-600 dark:text-indigo-300 font-semibold">
                    Cluster A Fixed Structured Workload (Classroom, WFH, Sunday &amp; Festival rules active).
                  </p>
                ) : null}
              </div>

              <div className="space-y-2">
                <h4 className="text-xs font-black uppercase tracking-wider text-slate-500">
                  Assignment &amp; Preference Audit History
                </h4>
                {memberHistoryLoading ? (
                  <div className="py-8 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
                    <Loader2 size={16} className="animate-spin text-indigo-500" /> Loading history...
                  </div>
                ) : memberHistory.length === 0 ? (
                  <p className="py-6 text-center text-xs text-slate-400">No historical cluster membership entries recorded yet.</p>
                ) : (
                  <div className="space-y-2">
                    {memberHistory.map(h => (
                      <div key={h._id} className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <ClusterBadge name={h.clusterNameSnapshot || h.clusterId?.name || 'Cluster'} color={h.clusterId?.color || 'indigo'} />
                            <span className="px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-[10px] font-bold uppercase text-slate-700 dark:text-slate-200">
                              {h.shiftReason || 'assigned'}
                            </span>
                          </div>
                          {h.preferencesSnapshot && /\bcluster\s*[-_ ]*b\b/i.test(h.clusterNameSnapshot || '') && (
                            <div className="pt-0.5">{renderPreferencePills(h.preferencesSnapshot)}</div>
                          )}
                        </div>
                        <div className="text-[11px] font-semibold text-slate-500">
                          {h.joinedDateStr} → {h.leftAt ? h.leftDateStr : <span className="text-emerald-600 font-black">Active</span>}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* EDIT APPROVED CLUSTER B WORKLOAD PREFERENCES MODAL */}
      {prefModalStudent && (
        <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveClusterBPrefs}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl max-w-lg w-full overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <Sliders size={18} className="text-emerald-500" />
                  Cluster B Workload Preferences
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {prefModalStudent.name} ({prefModalStudent.rollNumber}) &bull; {prefModalStudent.batchName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPrefModalStudent(null)}
                className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="space-y-2">
                <label className="text-[11px] font-black uppercase tracking-wider text-slate-500">
                  Workload Percentage (of Cluster A Workload)
                </label>
                <div className="grid grid-cols-4 gap-2">
                  {WORKLOAD_PERCENTS.map(pct => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => setPrefDraft(prev => ({ ...prev, workloadPercent: pct }))}
                      className={`py-2.5 rounded-xl border text-xs font-black cursor-pointer transition-all ${
                        prefDraft.workloadPercent === pct
                          ? 'bg-emerald-600 border-emerald-600 text-white shadow-sm'
                          : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {pct}%
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-[11px] font-black uppercase tracking-wider text-slate-500">
                  Independent Exclusion Preferences
                </label>

                <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 cursor-pointer">
                  <span className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-100">
                    <CalendarOff size={15} className="text-amber-500" /> No Sunday workload
                  </span>
                  <input
                    type="checkbox"
                    checked={prefDraft.excludeSundayWorkload}
                    onChange={(e) => setPrefDraft(prev => ({ ...prev, excludeSundayWorkload: e.target.checked }))}
                    className="w-4 h-4 accent-emerald-600 cursor-pointer"
                  />
                </label>

                <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 cursor-pointer">
                  <span className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-100">
                    <Sparkles size={15} className="text-purple-500" /> No festival/public holiday workload
                  </span>
                  <input
                    type="checkbox"
                    checked={prefDraft.excludeFestivalWorkload}
                    onChange={(e) => setPrefDraft(prev => ({ ...prev, excludeFestivalWorkload: e.target.checked }))}
                    className="w-4 h-4 accent-emerald-600 cursor-pointer"
                  />
                </label>

                <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 cursor-pointer">
                  <span className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-100">
                    <Home size={15} className="text-sky-500" /> No daily WFH workload
                  </span>
                  <input
                    type="checkbox"
                    checked={prefDraft.excludeDailyWfhWorkload}
                    onChange={(e) => setPrefDraft(prev => ({ ...prev, excludeDailyWfhWorkload: e.target.checked }))}
                    className="w-4 h-4 accent-emerald-600 cursor-pointer"
                  />
                </label>
              </div>
            </div>

            <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPrefModalStudent(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={prefSaving}
                className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {prefSaving ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
                <span>Save Approved Preferences</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* BATCH CLUSTER CREATE / MANAGER MODAL */}
      {setupModalBatch && (
        <ClusterManagerModal
          isOpen={Boolean(setupModalBatch)}
          onClose={() => setSetupModalBatch(null)}
          batchId={setupModalBatch._id}
          batchName={setupModalBatch.batchName}
          onChanged={() => fetchOverview(true)}
        />
      )}
    </div>
  );
};

export default ClusterManagement;
