import { useState, useEffect, useCallback, useMemo } from 'react';
import axios from 'axios';
import Swal from 'sweetalert2';
import {
  Layers, ArrowRightLeft, CheckCircle2, XCircle, Clock, Search,
  RefreshCw, ShieldCheck, Loader2, UserCheck
} from 'lucide-react';
import SkeletonLoader from '../../components/SkeletonLoader';
import ClusterBadge from '../../components/ClusterBadge';
import { useGlobalBatch } from '../../context/GlobalBatchContext';
import { useAuth } from '../../context/AuthContext';

const ClusterRequests = () => {
  const { socket } = useAuth();
  const { selectedBatchId } = useGlobalBatch();
  const [requests, setRequests] = useState([]);
  const [batches, setBatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState({ id: null, action: null });

  const [selectedBatch, setSelectedBatch] = useState(selectedBatchId || 'all');
  const [statusFilter, setStatusFilter] = useState('pending');
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    if (selectedBatchId) {
      setSelectedBatch(selectedBatchId);
    }
  }, [selectedBatchId]);

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (selectedBatch && selectedBatch !== 'all') params.set('batchId', selectedBatch);
      if (statusFilter) params.set('status', statusFilter);

      const [reqRes, batchRes] = await Promise.all([
        axios.get(`/clusters/requests?${params.toString()}`),
        axios.get('/batches')
      ]);
      setRequests(Array.isArray(reqRes.data?.requests) ? reqRes.data.requests : []);
      setBatches(Array.isArray(batchRes.data) ? batchRes.data : []);
    } catch (err) {
      console.error('Failed to fetch cluster requests:', err);
      Swal.fire('Error', err.response?.data?.message || 'Could not load cluster requests.', 'error');
    } finally {
      setLoading(false);
    }
  }, [selectedBatch, statusFilter]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  useEffect(() => {
    if (!socket) return;
    socket.on('cluster_request_created', fetchData);
    socket.on('cluster_request_resolved', fetchData);
    socket.on('clusters_updated', fetchData);
    return () => {
      socket.off('cluster_request_created', fetchData);
      socket.off('cluster_request_resolved', fetchData);
      socket.off('clusters_updated', fetchData);
    };
  }, [socket, fetchData]);

  const handleReviewAction = async (reqItem, action) => {
    const isApprove = action === 'approve';
    const promptRes = await Swal.fire({
      title: isApprove
        ? `Approve ${reqItem.requestType === 'shift' ? 'Cluster Shift' : 'Cluster Join'}?`
        : 'Reject Cluster Request?',
      html: `<p style="font-size:13px;color:#64748b;margin-bottom:8px;">
        <b>${reqItem.studentId?.name || 'Student'}</b> (${reqItem.studentId?.rollNumber || ''})<br/>
        ${reqItem.fromClusterNameSnapshot ? `${reqItem.fromClusterNameSnapshot} → ` : 'Join → '}<b>${reqItem.targetClusterNameSnapshot}</b>
      </p>`,
      input: 'text',
      inputPlaceholder: isApprove ? 'Optional mentor note...' : 'Optional reason for rejection...',
      icon: isApprove ? 'question' : 'warning',
      showCancelButton: true,
      confirmButtonText: isApprove ? 'Approve & Preserve History' : 'Reject Request',
      confirmButtonColor: isApprove ? '#10b981' : '#ef4444'
    });

    if (!promptRes.isConfirmed) return;

    setActionLoading({ id: reqItem._id, action });
    try {
      const { data } = await axios.put(`/clusters/requests/${reqItem._id}/${action}`, {
        reviewNote: promptRes.value || ''
      });
      await fetchData();
      Swal.fire({
        icon: 'success',
        title: isApprove ? 'Approved' : 'Rejected',
        text: data?.message || 'Cluster request updated cleanly.',
        timer: 2200,
        showConfirmButton: false
      });
    } catch (err) {
      Swal.fire('Action Failed', err.response?.data?.message || `Could not ${action} request.`, 'error');
    } finally {
      setActionLoading({ id: null, action: null });
    }
  };

  const filteredRequests = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return requests;
    return requests.filter(r =>
      (r.studentId?.name || '').toLowerCase().includes(q) ||
      (r.studentId?.rollNumber || '').toLowerCase().includes(q) ||
      (r.studentId?.email || '').toLowerCase().includes(q) ||
      (r.targetClusterNameSnapshot || '').toLowerCase().includes(q) ||
      (r.fromClusterNameSnapshot || '').toLowerCase().includes(q) ||
      (r.batchId?.batchName || '').toLowerCase().includes(q)
    );
  }, [requests, searchTerm]);

  if (loading) return <SkeletonLoader type="table" />;

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2.5">
            <Layers className="text-indigo-500" size={24} />
            Cluster Join &amp; Shift Requests
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-1.5">
            <ShieldCheck size={14} className="text-emerald-500 shrink-0" />
            Students can shift clusters once per month. Approving preserves all prior attendance, submitted tasks, and grades.
          </p>
        </div>

        <span className="px-3 py-1.5 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-300 border border-indigo-500/20 text-xs font-extrabold self-start sm:self-auto">
          {filteredRequests.length} Request{filteredRequests.length === 1 ? '' : 's'}
        </span>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-3 bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-200 dark:border-slate-700/50 shadow-sm">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
          <input
            type="text"
            placeholder="Search student, roll number, cluster..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="input-field pl-9 py-1.5 text-sm w-full"
          />
        </div>

        <select
          value={selectedBatch}
          onChange={(e) => setSelectedBatch(e.target.value)}
          className="input-field py-1.5 px-3 text-xs font-bold w-auto min-w-[170px]"
        >
          <option value="all">All My Batches</option>
          {batches.map(b => (
            <option key={b._id} value={b._id}>{b.batchName}</option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="input-field py-1.5 px-3 text-xs font-bold w-auto"
        >
          <option value="pending">Pending Review</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
          <option value="cancelled">Cancelled</option>
          <option value="all">All Statuses</option>
        </select>

        <button
          type="button"
          onClick={fetchData}
          disabled={loading}
          className="p-2 bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-200 rounded-xl hover:bg-slate-200 transition-colors cursor-pointer"
          title="Refresh"
        >
          <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
        </button>
      </div>

      {/* Requests List */}
      {filteredRequests.length === 0 ? (
        <div className="glass-panel p-12 text-center text-slate-500 dark:text-slate-400 space-y-2">
          <UserCheck className="w-12 h-12 mx-auto text-emerald-400 opacity-60" />
          <p className="text-lg font-bold text-slate-700 dark:text-slate-200">No {statusFilter === 'all' ? '' : statusFilter} cluster requests</p>
          <p className="text-xs">Student cluster join and monthly shift requests appear here for your approval.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredRequests.map((reqItem) => {
            const isPending = reqItem.status === 'pending';
            const isShift = reqItem.requestType === 'shift';
            const monthlyStatus = reqItem.monthlyShiftStatus || {};
            const isBusy = actionLoading.id === reqItem._id;

            return (
              <div
                key={reqItem._id}
                className="glass-panel p-4 sm:p-5 rounded-2xl border border-slate-200/80 dark:border-slate-700/70 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="space-y-2 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider border ${
                      isShift
                        ? 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 border-indigo-500/25'
                        : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border-emerald-500/25'
                    }`}>
                      {isShift ? 'Cluster Shift' : 'Cluster Join'}
                    </span>

                    <span className="font-extrabold text-sm sm:text-base text-slate-900 dark:text-white">
                      {reqItem.studentId?.name || 'Student'}
                    </span>
                    {reqItem.studentId?.rollNumber && (
                      <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                        ({reqItem.studentId.rollNumber})
                      </span>
                    )}
                    {reqItem.batchId?.batchName && (
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                        {reqItem.batchId.batchName}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    {reqItem.fromClusterNameSnapshot ? (
                      <>
                        <ClusterBadge
                          name={reqItem.fromClusterNameSnapshot}
                          color={reqItem.fromClusterId?.color || 'indigo'}
                          size="sm"
                        />
                        <ArrowRightLeft size={14} className="text-slate-400" />
                      </>
                    ) : (
                      <span className="text-slate-400 font-semibold">Unassigned →</span>
                    )}
                    <ClusterBadge
                      name={reqItem.targetClusterNameSnapshot || reqItem.targetClusterId?.name || 'Cluster'}
                      color={reqItem.targetClusterId?.color || 'emerald'}
                      size="sm"
                    />

                    {isShift && (
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        monthlyStatus.remainingShiftsThisMonth > 0
                          ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                          : 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
                      }`}>
                        Monthly Shifts Used: {monthlyStatus.shiftsUsedThisMonth || 0}/{monthlyStatus.monthlyShiftLimit || 1} ({monthlyStatus.monthKey})
                      </span>
                    )}
                  </div>

                  {reqItem.reason && (
                    <p className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-900/50 px-3 py-2 rounded-xl border border-slate-100 dark:border-slate-800">
                      <span className="font-bold text-slate-500 dark:text-slate-400">Reason:</span> {reqItem.reason}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
                    <span className="flex items-center gap-1">
                      <Clock size={12} /> Requested {new Date(reqItem.createdAt).toLocaleString()}
                    </span>
                    {reqItem.reviewedAt && (
                      <span>
                        • Reviewed by <b>{reqItem.reviewedBy?.name || 'Mentor'}</b> on {new Date(reqItem.reviewedAt).toLocaleDateString()}
                      </span>
                    )}
                    {reqItem.reviewNote && (
                      <span className="text-indigo-500 dark:text-indigo-300 font-medium">
                        • Note: {reqItem.reviewNote}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {isPending ? (
                    <>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleReviewAction(reqItem, 'reject')}
                        className="px-3.5 py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/25 text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        {isBusy && actionLoading.action === 'reject' ? <Loader2 size={14} className="animate-spin" /> : <XCircle size={14} />}
                        Reject
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleReviewAction(reqItem, 'approve')}
                        className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm shadow-emerald-600/20 cursor-pointer disabled:opacity-50"
                      >
                        {isBusy && actionLoading.action === 'approve' ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
                        Approve
                      </button>
                    </>
                  ) : (
                    <span className={`px-3 py-1 rounded-full text-[11px] font-black uppercase border ${
                      reqItem.status === 'approved'
                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/25'
                        : reqItem.status === 'rejected'
                          ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/25'
                          : 'bg-slate-500/15 text-slate-500 border-slate-500/25'
                    }`}>
                      {reqItem.status}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default ClusterRequests;
