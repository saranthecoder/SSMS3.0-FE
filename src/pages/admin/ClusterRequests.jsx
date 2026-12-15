import { useState, useEffect, useCallback, useMemo } from 'react';
import axios from 'axios';
import Swal from 'sweetalert2';
import {
  Layers,
  ArrowRightLeft,
  CheckCircle2,
  XCircle,
  Clock,
  Search,
  RefreshCw,
  ShieldCheck,
  Loader2,
  UserCheck,
  RotateCcw,
  Eye,
  History,
  Sliders,
  Lock,
  Calendar,
  X
} from 'lucide-react';
import SkeletonLoader from '../../components/SkeletonLoader';
import ClusterBadge from '../../components/ClusterBadge';
import { useGlobalBatch } from '../../context/GlobalBatchContext';
import { useAuth } from '../../context/AuthContext';

const WORKLOAD_PERCENTS = [100, 75, 50, 25];

const DEFAULT_CLUSTER_B_PREFS = {
  workloadPercent: 100,
  excludeSundayWorkload: false,
  excludeFestivalWorkload: false,
  excludeDailyWfhWorkload: false
};

const isClusterBTier = (reqItem) => Boolean(
  reqItem?.targetTier === 'B' ||
  reqItem?.targetClusterId?.workloadType === 'flexible' ||
  /\bcluster\s*[-_ ]*b\b/i.test(reqItem?.targetClusterNameSnapshot || reqItem?.targetClusterId?.name || '')
);

const formatISTReadable = (val) => {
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

const getISTTomorrowStr = () => {
  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const istTime = new Date(tomorrow.toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));
  const y = istTime.getFullYear();
  const m = String(istTime.getMonth() + 1).padStart(2, '0');
  const d = String(istTime.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const PrefBoolPill = ({ excluded }) => (
  <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
    excluded
      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20'
      : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
  }`}>
    {excluded ? 'Yes (Excluded)' : 'No'}
  </span>
);

const ClusterRequests = () => {
  const { socket } = useAuth();
  const { selectedBatchId } = useGlobalBatch();

  const [requests, setRequests] = useState([]);
  const [batches, setBatches] = useState([]);
  const [defaultEffectiveFromDateStr, setDefaultEffectiveFromDateStr] = useState(getISTTomorrowStr);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Filters
  const [selectedBatch, setSelectedBatch] = useState(selectedBatchId || 'all');
  const [statusFilter, setStatusFilter] = useState('pending'); // 'all' | 'pending' | 'approved' | 'rejected'
  const [clusterTierFilter, setClusterTierFilter] = useState('all'); // 'all' | 'A' | 'B'
  const [searchTerm, setSearchTerm] = useState('');

  // Action states
  const [actionLoading, setActionLoading] = useState({ id: null, action: null });
  const [resettingClusters, setResettingClusters] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);
  const [bulkAction, setBulkAction] = useState(null);

  // Details & Modify-Before-Approval Modal
  const [detailApp, setDetailApp] = useState(null);
  const [editPrefs, setEditPrefs] = useState({ ...DEFAULT_CLUSTER_B_PREFS });
  const [cycleMode, setCycleMode] = useState('next_day'); // 'next_day' | 'next_week' | 'custom_date'
  const [customEffectiveDate, setCustomEffectiveDate] = useState(getISTTomorrowStr);
  const [approvalNote, setApprovalNote] = useState('');
  const [modalSubmitting, setModalSubmitting] = useState(false);

  // Application History & Audit Log Modal
  const [historyModalOpen, setHistoryModalOpen] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyData, setHistoryData] = useState(null);

  useEffect(() => {
    if (selectedBatchId) {
      setSelectedBatch(selectedBatchId);
    }
  }, [selectedBatchId]);

  const fetchData = useCallback(async (isBg = false) => {
    try {
      if (isBg) setRefreshing(true);
      else setLoading(true);

      const params = new URLSearchParams();
      if (selectedBatch && selectedBatch !== 'all') params.set('batchId', selectedBatch);
      if (statusFilter) params.set('status', statusFilter);
      if (clusterTierFilter && clusterTierFilter !== 'all') params.set('clusterTier', clusterTierFilter);

      const [reqRes, batchRes] = await Promise.all([
        axios.get(`/clusters/requests?${params.toString()}`),
        axios.get('/batches')
      ]);
      setRequests(Array.isArray(reqRes.data?.requests) ? reqRes.data.requests : []);
      if (reqRes.data?.defaultEffectiveFromDateStr) {
        setDefaultEffectiveFromDateStr(reqRes.data.defaultEffectiveFromDateStr);
      }
      setBatches(Array.isArray(batchRes.data) ? batchRes.data : []);
    } catch (err) {
      console.error('Failed to fetch cluster applications:', err);
      Swal.fire('Error', err.response?.data?.message || 'Could not load cluster applications.', 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [selectedBatch, statusFilter, clusterTierFilter]);

  useEffect(() => {
    fetchData(false);
  }, [fetchData]);

  useEffect(() => {
    if (!socket) return;
    const sync = () => fetchData(true);
    socket.on('cluster_request_created', sync);
    socket.on('cluster_request_resolved', sync);
    socket.on('clusters_updated', sync);
    return () => {
      socket.off('cluster_request_created', sync);
      socket.off('cluster_request_resolved', sync);
      socket.off('clusters_updated', sync);
    };
  }, [socket, fetchData]);

  const filteredRequests = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return requests;
    return requests.filter(r =>
      (r.studentId?.name || '').toLowerCase().includes(q) ||
      (r.studentId?.rollNumber || '').toLowerCase().includes(q) ||
      (r.studentId?._id || '').toLowerCase().includes(q) ||
      (r.studentId?.email || '').toLowerCase().includes(q) ||
      (r.mentorName || '').toLowerCase().includes(q) ||
      (r.targetClusterNameSnapshot || '').toLowerCase().includes(q) ||
      (r.fromClusterNameSnapshot || '').toLowerCase().includes(q) ||
      (r.batchId?.batchName || '').toLowerCase().includes(q)
    );
  }, [requests, searchTerm]);

  const pendingFilteredRequests = useMemo(
    () => filteredRequests.filter(r => r.status === 'pending'),
    [filteredRequests]
  );

  const pendingFilteredIdSet = useMemo(
    () => new Set(pendingFilteredRequests.map(r => r._id)),
    [pendingFilteredRequests]
  );

  const selectedPendingIds = useMemo(
    () => selectedIds.filter(id => pendingFilteredIdSet.has(id)),
    [selectedIds, pendingFilteredIdSet]
  );

  const allPendingSelected = pendingFilteredRequests.length > 0 && selectedPendingIds.length === pendingFilteredRequests.length;

  const toggleSelectOne = (reqId) => {
    setSelectedIds(prev => (prev.includes(reqId) ? prev.filter(id => id !== reqId) : [...prev, reqId]));
  };

  const toggleSelectAllPending = () => {
    if (allPendingSelected) {
      setSelectedIds(prev => prev.filter(id => !pendingFilteredIdSet.has(id)));
    } else {
      setSelectedIds(Array.from(new Set([...selectedIds, ...pendingFilteredRequests.map(r => r._id)])));
    }
  };

  const openDetailAndModifyModal = (reqItem) => {
    setDetailApp(reqItem);
    const activePrefs = reqItem.status === 'approved' && reqItem.approvedPreferences
      ? reqItem.approvedPreferences
      : (reqItem.requestedPreferences || DEFAULT_CLUSTER_B_PREFS);
    setEditPrefs({
      workloadPercent: activePrefs.workloadPercent || 100,
      excludeSundayWorkload: Boolean(activePrefs.excludeSundayWorkload),
      excludeFestivalWorkload: Boolean(activePrefs.excludeFestivalWorkload),
      excludeDailyWfhWorkload: Boolean(activePrefs.excludeDailyWfhWorkload)
    });
    setCycleMode(reqItem.batchId?.clusterWorkloadCycleMode || 'next_day');
    setCustomEffectiveDate(defaultEffectiveFromDateStr || getISTTomorrowStr());
    setApprovalNote('');
  };

  const openHistoryModal = async (reqItem) => {
    setHistoryModalOpen(true);
    setHistoryLoading(true);
    setHistoryData(null);
    try {
      const { data } = await axios.get(`/clusters/requests/${reqItem._id}/history`);
      setHistoryData(data);
    } catch (err) {
      Swal.fire('Error', err.response?.data?.message || 'Could not load application history.', 'error');
      setHistoryModalOpen(false);
    } finally {
      setHistoryLoading(false);
    }
  };

  const handleApproveFromModal = async () => {
    if (!detailApp || detailApp.status !== 'pending') return;
    const isB = isClusterBTier(detailApp);
    const payload = {
      reviewNote: approvalNote.trim(),
      effectiveCycleMode: cycleMode
    };
    if (isB) {
      payload.modifiedPreferences = editPrefs;
      if (cycleMode === 'custom_date') {
        payload.effectiveFromDateStr = customEffectiveDate;
      }
    }

    setModalSubmitting(true);
    try {
      const { data } = await axios.put(`/clusters/requests/${detailApp._id}/approve`, payload);
      setDetailApp(null);
      await fetchData(true);
      Swal.fire({
        icon: 'success',
        title: 'Application Approved',
        text: data?.message || 'Cluster application approved and recorded.',
        timer: 2400,
        showConfirmButton: false
      });
    } catch (err) {
      Swal.fire('Approval Failed', err.response?.data?.message || 'Could not approve application.', 'error');
    } finally {
      setModalSubmitting(false);
    }
  };

  const handleRejectApplication = async (reqItem) => {
    const promptRes = await Swal.fire({
      title: 'Reject Cluster Application?',
      html: `<p style="font-size:13px;color:#64748b;margin-bottom:8px;">
        <b>${reqItem.studentId?.name || 'Student'}</b> (${reqItem.studentId?.rollNumber || reqItem.studentId?._id || ''})<br/>
        Target: <b>${reqItem.targetClusterNameSnapshot}</b><br/>
        <span style="color:#e11d48;font-size:11px;">Rejected preferences will NOT be activated. A reason is required.</span>
      </p>`,
      input: 'text',
      inputPlaceholder: 'Enter mandatory rejection reason...',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Reject Application',
      confirmButtonColor: '#ef4444',
      inputValidator: (val) => {
        if (!val || !val.trim()) {
          return 'Please provide a rejection reason before rejecting.';
        }
        return null;
      }
    });

    if (!promptRes.isConfirmed) return;

    setActionLoading({ id: reqItem._id, action: 'reject' });
    try {
      const { data } = await axios.put(`/clusters/requests/${reqItem._id}/reject`, {
        reviewNote: promptRes.value.trim()
      });
      if (detailApp?._id === reqItem._id) setDetailApp(null);
      await fetchData(true);
      Swal.fire({
        icon: 'success',
        title: 'Application Rejected',
        text: data?.message || 'Application rejected cleanly.',
        timer: 2000,
        showConfirmButton: false
      });
    } catch (err) {
      Swal.fire('Reject Failed', err.response?.data?.message || 'Could not reject application.', 'error');
    } finally {
      setActionLoading({ id: null, action: null });
    }
  };

  const handleBulkReview = async (action) => {
    if (selectedPendingIds.length === 0 || bulkAction) return;
    const isApprove = action === 'approve';
    const promptRes = await Swal.fire({
      title: `${isApprove ? 'Approve' : 'Reject'} ${selectedPendingIds.length} Selected Application${selectedPendingIds.length === 1 ? '' : 's'}?`,
      text: isApprove
        ? 'Approved Cluster B preferences become effective from the next configured workload cycle. Cluster A rules remain unchanged.'
        : 'All selected applications will be rejected without activating preferences. Reason is mandatory.',
      input: 'text',
      inputPlaceholder: isApprove ? 'Optional mentor approval note...' : 'Enter mandatory rejection reason...',
      icon: isApprove ? 'question' : 'warning',
      showCancelButton: true,
      confirmButtonColor: isApprove ? '#10b981' : '#e11d48',
      cancelButtonColor: '#64748b',
      confirmButtonText: `${isApprove ? 'Approve' : 'Reject'} (${selectedPendingIds.length})`,
      inputValidator: !isApprove
        ? (val) => (!val || !val.trim() ? 'Rejection reason is required.' : null)
        : undefined
    });

    if (!promptRes.isConfirmed) return;

    setBulkAction(action);
    try {
      const { data } = await axios.post('/clusters/requests/bulk-review', {
        requestIds: selectedPendingIds,
        action,
        reviewNote: (promptRes.value || '').trim()
      });
      setSelectedIds([]);
      await fetchData(true);
      Swal.fire({
        icon: 'success',
        title: isApprove ? 'Bulk Approved' : 'Bulk Rejected',
        text: data?.message || `Processed ${data?.processedCount || selectedPendingIds.length} application(s).`,
        timer: 2600,
        showConfirmButton: false
      });
    } catch (err) {
      Swal.fire('Bulk Action Failed', err.response?.data?.message || `Could not ${action} selected applications.`, 'error');
    } finally {
      setBulkAction(null);
    }
  };

  const handleResetBatchClusters = async () => {
    if (batches.length === 0) {
      return Swal.fire('No Batches Found', 'No batches available to reset clusters for.', 'info');
    }

    let targetBatchId = selectedBatch && selectedBatch !== 'all' ? selectedBatch : '';
    if (!targetBatchId) {
      const optionsHtml = batches
        .map(b => `<option value="${b._id}">${String(b.batchName || 'Batch').replace(/</g, '&lt;')}</option>`)
        .join('');
      const pickRes = await Swal.fire({
        title: 'Reset All Student Clusters',
        html: `
          <p style="font-size:13px;color:#64748b;margin-bottom:12px;">
            Choose the batch whose student cluster assignments should be reset.
          </p>
          <select id="swal-reset-batch-select" class="swal2-input" style="margin:0;width:100%;font-size:13px;">
            ${optionsHtml}
          </select>
        `,
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#e11d48',
        cancelButtonColor: '#64748b',
        confirmButtonText: 'Reset Student Clusters',
        preConfirm: () => document.getElementById('swal-reset-batch-select')?.value || ''
      });
      if (!pickRes.isConfirmed || !pickRes.value) return;
      targetBatchId = pickRes.value;
    } else {
      const batchName = batches.find(b => b._id === targetBatchId)?.batchName || 'this batch';
      const confirmRes = await Swal.fire({
        title: `Reset All Student Clusters in "${batchName}"?`,
        text: 'All students will be defaulted back to Cluster A so only students needing customized Cluster B workloads apply to change. Historical records stay preserved.',
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#e11d48',
        cancelButtonColor: '#64748b',
        confirmButtonText: 'Yes, Reset All Clusters'
      });
      if (!confirmRes.isConfirmed) return;
    }

    setResettingClusters(true);
    try {
      const { data } = await axios.post('/clusters/reset', { batchId: targetBatchId });
      await fetchData(true);
      Swal.fire({
        icon: 'success',
        title: 'Student Clusters Reset',
        text: data?.message || 'Students can now apply again.',
        timer: 3000
      });
    } catch (err) {
      Swal.fire('Reset Failed', err.response?.data?.message || 'Could not reset student clusters.', 'error');
    } finally {
      setResettingClusters(false);
    }
  };

  if (loading && !refreshing) return <SkeletonLoader type="table" />;

  return (
    <div className="space-y-4 max-w-7xl mx-auto">
      {/* Header */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 px-4 py-3.5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h1 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
            <Layers className="text-indigo-500" size={22} />
            Cluster Applications
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-1.5">
            <ShieldCheck size={14} className="text-emerald-500 shrink-0" />
            Review, modify Cluster B preferences before approval, reject with mandatory reason, and inspect audit history.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={resettingClusters || batches.length === 0}
            onClick={handleResetBatchClusters}
            className="px-3 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800/60 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {resettingClusters ? <Loader2 size={14} className="animate-spin" /> : <RotateCcw size={14} />}
            <span>Reset Clusters</span>
          </button>

          <span className="px-3 py-1.5 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-300 border border-indigo-500/20 text-xs font-extrabold">
            {filteredRequests.length} Application{filteredRequests.length === 1 ? '' : 's'}
          </span>

          <button
            type="button"
            onClick={() => fetchData(true)}
            disabled={refreshing}
            className="p-2 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-200 rounded-xl hover:bg-slate-200 cursor-pointer"
            title="Refresh"
          >
            <RefreshCw size={15} className={refreshing ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      {/* Dashboard Filters */}
      <div className="bg-white dark:bg-slate-900 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Status Pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { key: 'all', label: 'All Applications' },
              { key: 'pending', label: 'Pending' },
              { key: 'approved', label: 'Approved' },
              { key: 'rejected', label: 'Rejected' }
            ].map(tab => (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  setStatusFilter(tab.key);
                  setSelectedIds([]);
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-black cursor-pointer transition-all ${
                  statusFilter === tab.key
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Cluster Pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { key: 'all', label: 'All Clusters' },
              { key: 'A', label: 'Cluster A' },
              { key: 'B', label: 'Cluster B' }
            ].map(cl => (
              <button
                key={cl.key}
                type="button"
                onClick={() => setClusterTierFilter(cl.key)}
                className={`px-3 py-1.5 rounded-xl text-xs font-black cursor-pointer transition-all ${
                  clusterTierFilter === cl.key
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
                }`}
              >
                {cl.label}
              </button>
            ))}
          </div>
        </div>

        {/* Batch Filter + Search */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={15} />
            <input
              type="text"
              placeholder="Search Student Name, Student ID (Roll No), Mentor..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <select
            value={selectedBatch}
            onChange={(e) => setSelectedBatch(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            <option value="all">All Assigned Batches ({batches.length})</option>
            {batches.map(b => (
              <option key={b._id} value={b._id}>{b.batchName}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Bulk Action Bar */}
      {pendingFilteredRequests.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 bg-indigo-50/80 dark:bg-indigo-950/30 px-4 py-2.5 rounded-2xl border border-indigo-200/80 dark:border-indigo-800/60">
          <label className="inline-flex items-center gap-2 text-xs font-extrabold text-slate-800 dark:text-slate-100 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={allPendingSelected}
              onChange={toggleSelectAllPending}
              className="w-4 h-4 rounded accent-indigo-600 cursor-pointer"
            />
            <span>Select All Pending ({pendingFilteredRequests.length})</span>
          </label>

          {selectedPendingIds.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleBulkReview('reject')}
                disabled={Boolean(bulkAction)}
                className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                <XCircle size={13} /> Reject Selected ({selectedPendingIds.length})
              </button>
              <button
                type="button"
                onClick={() => handleBulkReview('approve')}
                disabled={Boolean(bulkAction)}
                className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                <CheckCircle2 size={13} /> Approve Selected ({selectedPendingIds.length})
              </button>
            </div>
          )}
        </div>
      )}

      {/* Cluster Applications Table */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 text-[10px] font-black uppercase tracking-wider text-slate-500">
              <th className="py-3 px-3 w-8">
                <input
                  type="checkbox"
                  checked={allPendingSelected}
                  onChange={toggleSelectAllPending}
                  className="accent-indigo-600 cursor-pointer"
                />
              </th>
              <th className="py-3 px-3">Student &amp; ID</th>
              <th className="py-3 px-3">Batch &amp; Mentor</th>
              <th className="py-3 px-3">Requested Cluster</th>
              <th className="py-3 px-3">Workload %</th>
              <th className="py-3 px-3">No Sunday</th>
              <th className="py-3 px-3">No Festival</th>
              <th className="py-3 px-3">No Daily WFH</th>
              <th className="py-3 px-3">Application Date</th>
              <th className="py-3 px-3">Status</th>
              <th className="py-3 px-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
            {filteredRequests.length === 0 ? (
              <tr>
                <td colSpan={11} className="py-14 text-center text-slate-400">
                  <UserCheck size={30} className="mx-auto mb-2 opacity-40" />
                  <p className="font-bold text-slate-600 dark:text-slate-300">No matching cluster applications</p>
                </td>
              </tr>
            ) : (
              filteredRequests.map(reqItem => {
                const isPending = reqItem.status === 'pending';
                const isB = isClusterBTier(reqItem);
                const activePrefs = reqItem.status === 'approved' && reqItem.approvedPreferences
                  ? reqItem.approvedPreferences
                  : (reqItem.requestedPreferences || DEFAULT_CLUSTER_B_PREFS);
                const isBusy = actionLoading.id === reqItem._id || Boolean(bulkAction);

                return (
                  <tr key={reqItem._id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors">
                    <td className="py-3 px-3">
                      {isPending && (
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(reqItem._id)}
                          onChange={() => toggleSelectOne(reqItem._id)}
                          className="accent-indigo-600 cursor-pointer"
                        />
                      )}
                    </td>

                    <td className="py-3 px-3 whitespace-nowrap">
                      <div className="font-extrabold text-slate-900 dark:text-white">{reqItem.studentId?.name || 'Student'}</div>
                      <div className="text-[10px] font-mono text-slate-500">
                        {reqItem.studentId?.rollNumber || 'N/A'}
                        {reqItem.studentId?._id ? ` • ${String(reqItem.studentId._id).slice(-6)}` : ''}
                      </div>
                    </td>

                    <td className="py-3 px-3 whitespace-nowrap">
                      <div className="font-bold text-slate-800 dark:text-slate-200">{reqItem.batchId?.batchName || '—'}</div>
                      <div className="text-[10px] text-slate-500">Mentor: {reqItem.mentorName || 'Unassigned'}</div>
                    </td>

                    <td className="py-3 px-3 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <ClusterBadge
                          name={reqItem.targetClusterNameSnapshot || reqItem.targetClusterId?.name || 'Cluster'}
                          color={reqItem.targetClusterId?.color || (isB ? 'emerald' : 'indigo')}
                          size="xs"
                        />
                        {reqItem.modifiedBeforeApproval && (
                          <span className="px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 text-[9px] font-black">
                            Modified
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5 capitalize">
                        {reqItem.requestType === 'preference_update' ? 'Pref Change' : reqItem.requestType}
                      </div>
                    </td>

                    <td className="py-3 px-3 whitespace-nowrap">
                      {isB ? (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                          {activePrefs.workloadPercent || 100}% of Cluster A
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-indigo-500/15 text-indigo-700 dark:text-indigo-300">
                          100% (Fixed)
                        </span>
                      )}
                    </td>

                    <td className="py-3 px-3 whitespace-nowrap">
                      {isB ? <PrefBoolPill excluded={Boolean(activePrefs.excludeSundayWorkload)} /> : <span className="text-slate-400">—</span>}
                    </td>

                    <td className="py-3 px-3 whitespace-nowrap">
                      {isB ? <PrefBoolPill excluded={Boolean(activePrefs.excludeFestivalWorkload)} /> : <span className="text-slate-400">—</span>}
                    </td>

                    <td className="py-3 px-3 whitespace-nowrap">
                      {isB ? <PrefBoolPill excluded={Boolean(activePrefs.excludeDailyWfhWorkload)} /> : <span className="text-slate-400">—</span>}
                    </td>

                    <td className="py-3 px-3 whitespace-nowrap text-[11px] text-slate-600 dark:text-slate-300">
                      {formatISTReadable(reqItem.createdAt)}
                    </td>

                    <td className="py-3 px-3 whitespace-nowrap">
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
                      {reqItem.status === 'approved' && reqItem.effectiveFromDateStr && (
                        <div className="text-[10px] text-emerald-600 dark:text-emerald-400 mt-0.5">
                          Eff: {reqItem.effectiveFromDateStr}
                        </div>
                      )}
                    </td>

                    <td className="py-3 px-3 text-right whitespace-nowrap space-x-1">
                      <button
                        type="button"
                        onClick={() => openDetailAndModifyModal(reqItem)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-200 font-bold cursor-pointer"
                        title={isPending ? 'View Details / Modify Preferences Before Approval' : 'View Details'}
                      >
                        <Eye size={12} /> {isPending && isB ? 'Review / Edit' : 'Details'}
                      </button>

                      <button
                        type="button"
                        onClick={() => openHistoryModal(reqItem)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 hover:bg-indigo-100 text-indigo-700 dark:text-indigo-300 font-bold cursor-pointer"
                        title="View Application & Audit History"
                      >
                        <History size={12} /> History
                      </button>

                      {isPending && (
                        <>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => openDetailAndModifyModal(reqItem)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-black cursor-pointer disabled:opacity-50"
                          >
                            <CheckCircle2 size={12} /> Approve
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleRejectApplication(reqItem)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-black cursor-pointer disabled:opacity-50"
                          >
                            <XCircle size={12} /> Reject
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* VIEW DETAILS & MODIFY-BEFORE-APPROVAL MODAL */}
      {detailApp && (
        <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <Sliders size={18} className="text-indigo-500" />
                  Cluster Application Details
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {detailApp.studentId?.name} ({detailApp.studentId?.rollNumber || detailApp.studentId?._id}) &bull; {detailApp.batchId?.batchName} &bull; Mentor: {detailApp.mentorName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailApp(null)}
                className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1">
                  <span className="text-[10px] font-black uppercase text-slate-400">Requested Cluster</span>
                  <div className="flex items-center gap-2">
                    <ClusterBadge
                      name={detailApp.targetClusterNameSnapshot}
                      color={detailApp.targetClusterId?.color || (isClusterBTier(detailApp) ? 'emerald' : 'indigo')}
                      size="sm"
                    />
                  </div>
                  <p className="text-[11px] text-slate-500">Applied: {formatISTReadable(detailApp.createdAt)}</p>
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1">
                  <span className="text-[10px] font-black uppercase text-slate-400">Application Status</span>
                  <div>
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-indigo-500/15 text-indigo-700 dark:text-indigo-300">
                      {detailApp.status}
                    </span>
                  </div>
                  {detailApp.reviewedAt && (
                    <p className="text-[11px] text-slate-500">
                      Reviewed by {detailApp.reviewedBy?.name || 'Mentor'} on {formatISTReadable(detailApp.reviewedAt)}
                    </p>
                  )}
                </div>
              </div>

              {detailApp.reason && (
                <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
                  <span className="text-[10px] font-black uppercase text-slate-400 block mb-1">Student Application Note</span>
                  <p className="text-slate-700 dark:text-slate-200 italic">&quot;{detailApp.reason}&quot;</p>
                </div>
              )}

              {isClusterBTier(detailApp) ? (
                <div className="p-4 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/50 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black text-emerald-800 dark:text-emerald-300">
                      {detailApp.status === 'pending'
                        ? 'Cluster B Requested Preferences (Editable Before Approval)'
                        : 'Cluster B Preferences'}
                    </span>
                    <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400">
                      Originally Requested: {detailApp.requestedPreferences?.workloadPercent || 100}%
                    </span>
                  </div>

                  <div className="grid grid-cols-4 gap-2">
                    {WORKLOAD_PERCENTS.map(pct => (
                      <button
                        key={pct}
                        type="button"
                        disabled={detailApp.status !== 'pending'}
                        onClick={() => setEditPrefs(prev => ({ ...prev, workloadPercent: pct }))}
                        className={`py-2 rounded-xl border text-xs font-black transition-all ${
                          editPrefs.workloadPercent === pct
                            ? 'bg-emerald-600 border-emerald-600 text-white'
                            : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                        } ${detailApp.status === 'pending' ? 'cursor-pointer' : 'opacity-75 cursor-default'}`}
                      >
                        {pct}%
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <label className="flex items-center justify-between p-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer">
                      <span className="font-bold">No Sunday</span>
                      <input
                        type="checkbox"
                        disabled={detailApp.status !== 'pending'}
                        checked={editPrefs.excludeSundayWorkload}
                        onChange={(e) => setEditPrefs(prev => ({ ...prev, excludeSundayWorkload: e.target.checked }))}
                        className="accent-emerald-600"
                      />
                    </label>
                    <label className="flex items-center justify-between p-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer">
                      <span className="font-bold">No Festival</span>
                      <input
                        type="checkbox"
                        disabled={detailApp.status !== 'pending'}
                        checked={editPrefs.excludeFestivalWorkload}
                        onChange={(e) => setEditPrefs(prev => ({ ...prev, excludeFestivalWorkload: e.target.checked }))}
                        className="accent-emerald-600"
                      />
                    </label>
                    <label className="flex items-center justify-between p-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer">
                      <span className="font-bold">No Daily WFH</span>
                      <input
                        type="checkbox"
                        disabled={detailApp.status !== 'pending'}
                        checked={editPrefs.excludeDailyWfhWorkload}
                        onChange={(e) => setEditPrefs(prev => ({ ...prev, excludeDailyWfhWorkload: e.target.checked }))}
                        className="accent-emerald-600"
                      />
                    </label>
                  </div>

                  {detailApp.status === 'pending' && (
                    <div className="pt-2 border-t border-emerald-200/70 dark:border-emerald-800/50 space-y-2">
                      <label className="text-[10px] font-black uppercase text-emerald-800 dark:text-emerald-300 flex items-center gap-1">
                        <Calendar size={12} /> Configured Future Workload Cycle (Effective Date)
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <select
                          value={cycleMode}
                          onChange={(e) => setCycleMode(e.target.value)}
                          className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold"
                        >
                          <option value="next_day">Next Daily Cycle (Tomorrow IST: {defaultEffectiveFromDateStr})</option>
                          <option value="next_week">Next Weekly Cycle (Next Monday IST)</option>
                          <option value="custom_date">Custom Future Date</option>
                        </select>
                        {cycleMode === 'custom_date' && (
                          <input
                            type="date"
                            min={getISTTomorrowStr()}
                            value={customEffectiveDate}
                            onChange={(e) => setCustomEffectiveDate(e.target.value)}
                            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold"
                          />
                        )}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="p-3.5 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-900/50 flex items-start gap-2 text-indigo-800 dark:text-indigo-200">
                  <Lock size={15} className="shrink-0 mt-0.5" />
                  <span>
                    <strong>Cluster A – Existing Structured Workload:</strong> No custom workload percentage or schedule exclusions apply. Approving preserves existing Cluster A classroom, WFH, Sunday &amp; festival rules untouched.
                  </span>
                </div>
              )}

              {detailApp.status === 'pending' && (
                <div className="space-y-1">
                  <label className="text-[10px] font-black uppercase text-slate-400">Mentor Approval Note (Optional)</label>
                  <input
                    type="text"
                    maxLength={300}
                    value={approvalNote}
                    onChange={(e) => setApprovalNote(e.target.value)}
                    placeholder="Optional note recorded on the audit trail..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
              )}
            </div>

            <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-slate-50 dark:bg-slate-800/50">
              <button
                type="button"
                onClick={() => openHistoryModal(detailApp)}
                className="px-3 py-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <History size={13} /> View Application History
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setDetailApp(null)}
                  className="px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
                >
                  Close
                </button>
                {detailApp.status === 'pending' && (
                  <>
                    <button
                      type="button"
                      disabled={modalSubmitting}
                      onClick={() => handleRejectApplication(detailApp)}
                      className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-black flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      <XCircle size={13} /> Reject
                    </button>
                    <button
                      type="button"
                      disabled={modalSubmitting}
                      onClick={handleApproveFromModal}
                      className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      {modalSubmitting ? <Loader2 size={13} className="animate-spin" /> : <CheckCircle2 size={13} />}
                      <span>Approve{isClusterBTier(detailApp) ? ' & Schedule' : ''}</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* APPLICATION & AUDIT HISTORY MODAL */}
      {historyModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <History size={18} className="text-indigo-500" />
                  Application History &amp; Audit Trail
                </h3>
                {historyData?.request && (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {historyData.request.studentId?.name} ({historyData.request.studentId?.rollNumber}) &bull; {historyData.request.batchId?.batchName}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setHistoryModalOpen(false)}
                className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-5 text-xs">
              {historyLoading ? (
                <div className="py-12 flex items-center justify-center gap-2 text-slate-500">
                  <Loader2 size={18} className="animate-spin text-indigo-500" /> Loading audit history...
                </div>
              ) : historyData ? (
                <>
                  {/* Audit Logs of selected application */}
                  <div className="space-y-2">
                    <h4 className="text-[11px] font-black uppercase tracking-wider text-slate-500">
                      Selected Application Audit Logs ({(historyData.request?.auditLogs || []).length})
                    </h4>
                    {(historyData.request?.auditLogs || []).length === 0 ? (
                      <p className="text-slate-400">Submitted on {formatISTReadable(historyData.request?.createdAt)}</p>
                    ) : (
                      <div className="space-y-2">
                        {historyData.request.auditLogs.map((log, i) => (
                          <div key={i} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2">
                            <div className="space-y-0.5">
                              <span className="px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 text-[10px] font-black uppercase">
                                {log.action}
                              </span>
                              <span className="ml-2 font-bold text-slate-800 dark:text-white">
                                By {log.performedByName} ({log.performedByRole})
                              </span>
                              {log.note && <p className="text-slate-500 italic">Reason / Note: {log.note}</p>}
                              {log.effectiveFromDateStr && (
                                <p className="text-emerald-600 font-bold">Effective Cycle: {log.effectiveFromDateStr}</p>
                              )}
                            </div>
                            <span className="text-[10px] text-slate-400">{formatISTReadable(log.createdAt)}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* All Applications in Batch */}
                  <div className="space-y-2">
                    <h4 className="text-[11px] font-black uppercase tracking-wider text-slate-500">
                      All Student Cluster Applications in Batch ({(historyData.applicationHistory || []).length})
                    </h4>
                    <div className="space-y-2">
                      {(historyData.applicationHistory || []).map(item => (
                        <div key={item._id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2">
                          <div className="space-y-0.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <ClusterBadge name={item.targetClusterNameSnapshot} color={item.targetClusterId?.color || 'indigo'} />
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-slate-200 dark:bg-slate-700">
                                {item.status}
                              </span>
                              {item.effectiveFromDateStr && (
                                <span className="text-[10px] font-bold text-emerald-600">Eff: {item.effectiveFromDateStr}</span>
                              )}
                            </div>
                            {item.reviewNote && <p className="text-[11px] text-slate-500">Note: {item.reviewNote}</p>}
                          </div>
                          <div className="text-[10px] text-slate-400 text-right">
                            <div>Applied: {formatISTReadable(item.createdAt)}</div>
                            {item.reviewedBy?.name && <div>Reviewer: {item.reviewedBy.name}</div>}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Historical Membership Intervals */}
                  <div className="space-y-2">
                    <h4 className="text-[11px] font-black uppercase tracking-wider text-slate-500">
                      Approved Cluster &amp; Preference History ({(historyData.membershipHistory || []).length})
                    </h4>
                    <div className="space-y-2">
                      {(historyData.membershipHistory || []).map(m => (
                        <div key={m._id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2">
                          <div className="space-y-0.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <ClusterBadge name={m.clusterNameSnapshot || m.clusterId?.name || 'Cluster'} color={m.clusterId?.color || 'indigo'} />
                              <span className="text-[10px] font-bold uppercase text-slate-500">{m.shiftReason}</span>
                              {m.preferencesSnapshot && /\bcluster\s*[-_ ]*b\b/i.test(m.clusterNameSnapshot || '') && (
                                <span className="text-[10px] font-black text-emerald-600">
                                  {m.preferencesSnapshot.workloadPercent || 100}%
                                  {m.preferencesSnapshot.excludeSundayWorkload ? ' • No Sun' : ''}
                                  {m.preferencesSnapshot.excludeFestivalWorkload ? ' • No Fest' : ''}
                                  {m.preferencesSnapshot.excludeDailyWfhWorkload ? ' • No WFH' : ''}
                                </span>
                              )}
                            </div>
                          </div>
                          <div className="text-[10px] text-slate-500">
                            Eff: {m.effectiveFromDateStr || m.joinedDateStr} → {m.leftAt ? m.leftDateStr : <span className="text-emerald-600 font-black">Active</span>}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              ) : null}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ClusterRequests;
