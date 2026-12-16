import { useState, useEffect, useCallback, useMemo } from 'react';
import axios from 'axios';
import Swal from 'sweetalert2';
import { Loader2, BookOpen, Clock, History, ShieldCheck, Layers, ArrowRightLeft, Send, X, CalendarClock, CheckCircle2, Sliders, Lock } from 'lucide-react';
import Loader from '../../components/Loader';
import ClusterBadge from '../../components/ClusterBadge';
import { useAuth } from '../../context/AuthContext';
import { resolveMediaUrl, handleMediaImgError } from '../../utils/mediaUrl';

const CLUSTER_B_PERCENTS = [100, 75, 50, 25];
const DEFAULT_CLUSTER_B_PREFS = {
  workloadPercent: 100,
  excludeSundayWorkload: false,
  excludeFestivalWorkload: false,
  excludeDailyWfhWorkload: false
};
const isClusterBFlexible = (cl) => Boolean(
  cl && (cl.tier === 'B' || cl.workloadType === 'flexible' || /\bcluster\s*[-_ ]*b\b/i.test(cl.name || ''))
);

const MyBatches = () => {
  const { socket } = useAuth();
  const [enrollments, setEnrollments] = useState([]);
  const [clusterHistory, setClusterHistory] = useState([]);
  const [availableBatches, setAvailableBatches] = useState([]);
  const [clusterRequests, setClusterRequests] = useState([]);
  const [loading, setLoading] = useState(true);

  // Cluster Join / Monthly Shift / Cluster B Preference Modal State
  const [requestModalBatch, setRequestModalBatch] = useState(null);
  const [prefOnlyMode, setPrefOnlyMode] = useState(false);
  const [selectedClusterId, setSelectedClusterId] = useState('');
  const [requestedPrefs, setRequestedPrefs] = useState({ ...DEFAULT_CLUSTER_B_PREFS });
  const [requestReason, setRequestReason] = useState('');
  const [submittingRequest, setSubmittingRequest] = useState(false);

  const fetchEnrollments = useCallback(async () => {
    try {
      const [enrRes, histRes, availRes] = await Promise.all([
        axios.get('/enrollments/my'),
        axios.get('/clusters/history/me').catch(() => ({ data: { history: [] } })),
        axios.get('/clusters/student/available').catch(() => ({ data: { batches: [], requests: [] } }))
      ]);
      setEnrollments(Array.isArray(enrRes.data) ? enrRes.data : []);
      setClusterHistory(Array.isArray(histRes.data?.history) ? histRes.data.history : []);
      setAvailableBatches(Array.isArray(availRes.data?.batches) ? availRes.data.batches : []);
      setClusterRequests(Array.isArray(availRes.data?.requests) ? availRes.data.requests : []);
    } catch (error) {
      console.error('Error fetching enrollments:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchEnrollments(); }, [fetchEnrollments]);

  useEffect(() => {
    if (!socket) return;
    socket.on('clusters_updated', fetchEnrollments);
    socket.on('cluster_request_resolved', fetchEnrollments);
    return () => {
      socket.off('clusters_updated', fetchEnrollments);
      socket.off('cluster_request_resolved', fetchEnrollments);
    };
  }, [socket, fetchEnrollments]);

  const batchClusterMetaMap = useMemo(() => {
    const map = new Map();
    (availableBatches || []).forEach(entry => {
      if (entry?.batchId) {
        map.set(entry.batchId.toString(), entry);
      }
    });
    return map;
  }, [availableBatches]);

  const openClusterRequestModal = (meta, isPrefOnly = false) => {
    if (!meta) return;
    const currentId = meta.currentCluster?._id ? meta.currentCluster._id.toString() : '';
    const candidateClusters = (meta.clusters || []).filter(c => c._id.toString() !== currentId);
    const initialId = isPrefOnly ? currentId : (candidateClusters[0]?._id || '');
    setPrefOnlyMode(Boolean(isPrefOnly));
    setRequestModalBatch(meta);
    setSelectedClusterId(initialId);
    setRequestedPrefs({
      workloadPercent: meta.currentPreferences?.workloadPercent || 100,
      excludeSundayWorkload: Boolean(meta.currentPreferences?.excludeSundayWorkload),
      excludeFestivalWorkload: Boolean(meta.currentPreferences?.excludeFestivalWorkload),
      excludeDailyWfhWorkload: Boolean(meta.currentPreferences?.excludeDailyWfhWorkload)
    });
    setRequestReason('');
  };

  const selectedModalCluster = useMemo(() => {
    if (!requestModalBatch || !selectedClusterId) return null;
    return (requestModalBatch.clusters || []).find(c => String(c._id) === String(selectedClusterId)) || null;
  }, [requestModalBatch, selectedClusterId]);

  const handleSubmitClusterRequest = async (e) => {
    e.preventDefault();
    if (!requestModalBatch || !selectedClusterId) return;
    setSubmittingRequest(true);
    try {
      const payload = {
        batchId: requestModalBatch.batchId,
        targetClusterId: selectedClusterId,
        reason: requestReason.trim()
      };
      if (isClusterBFlexible(selectedModalCluster)) {
        payload.requestedPreferences = requestedPrefs;
      }
      const { data } = await axios.post('/clusters/requests', payload);
      setRequestModalBatch(null);
      setPrefOnlyMode(false);
      setSelectedClusterId('');
      setRequestReason('');
      await fetchEnrollments();
      Swal.fire({
        icon: 'success',
        title: 'Request Sent',
        text: data?.message || 'Your cluster request has been sent to your mentor.',
        timer: 2500,
        showConfirmButton: false
      });
    } catch (err) {
      Swal.fire('Unable to Submit', err.response?.data?.message || 'Could not send cluster request.', 'error');
    } finally {
      setSubmittingRequest(false);
    }
  };

  const handleCancelRequest = async (requestId) => {
    const confirm = await Swal.fire({
      title: 'Cancel Cluster Request?',
      text: 'You can submit a new request after cancelling this pending one.',
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: 'Yes, Cancel',
      confirmButtonColor: '#ef4444'
    });
    if (!confirm.isConfirmed) return;
    try {
      await axios.delete(`/clusters/requests/${requestId}`);
      await fetchEnrollments();
      Swal.fire({ icon: 'success', title: 'Cancelled', timer: 1600, showConfirmButton: false });
    } catch (err) {
      Swal.fire('Error', err.response?.data?.message || 'Failed to cancel request.', 'error');
    }
  };

  if (loading) return <Loader />;

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <h1 className="text-2xl font-bold text-slate-900 dark:text-white">My Batches</h1>
      
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {enrollments.map(enr => (
          <div key={enr._id} className="relative overflow-hidden rounded-3xl bg-white dark:bg-slate-800 p-6 shadow-xl shadow-slate-200/50 dark:shadow-black/50 border border-slate-100 dark:border-slate-700 group hover:-translate-y-1 transition-all duration-300">
            <div className="absolute top-0 right-0 w-32 h-32 bg-indigo-500/5 rounded-full blur-3xl group-hover:bg-indigo-500/10 transition-colors"></div>
            
            <div className="flex justify-between items-start mb-4 relative z-10">
              <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-500/10 text-indigo-500 flex items-center justify-center shrink-0">
                <BookOpen size={24} strokeWidth={2.5} />
              </div>
              <span className={`px-3 py-1 text-[10px] uppercase tracking-wider font-bold rounded-full ${
                enr.status === 'Approved' ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-400' :
                enr.status === 'Rejected' ? 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-400' :
                'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-400'
              }`}>
                {enr.status}
              </span>
            </div>
            
            <div className="relative z-10">
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <h3 className="font-extrabold text-xl text-slate-800 dark:text-white">{enr.batchId?.batchName}</h3>
                {(enr.clusterId?.name || enr.clusterNameSnapshot) && (
                  <ClusterBadge
                    name={enr.clusterId?.name || enr.clusterNameSnapshot}
                    color={enr.clusterId?.color || 'indigo'}
                    size="xs"
                  />
                )}
              </div>
              <p className="text-slate-500 dark:text-slate-400 text-xs mb-4 line-clamp-2 leading-relaxed">{enr.batchId?.description || 'Active student learning batch.'}</p>
              
              {/* Assigned Mentor Card */}
              {enr.batchId?.mentorId && (
                <div className="mb-4 bg-slate-50 dark:bg-slate-900/60 p-3 rounded-2xl border border-slate-100 dark:border-slate-700/60 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-full bg-indigo-600 text-white flex items-center justify-center font-bold shrink-0 overflow-hidden shadow-sm">
                      {(() => {
                        const rawPhoto = enr.batchId.mentorId.equippedAvatar || enr.batchId.mentorId.profileImage;
                        const resolvedPhoto = resolveMediaUrl(rawPhoto, { fallback: '' });
                        return resolvedPhoto ? (
                          <img
                            src={resolvedPhoto}
                            alt={enr.batchId.mentorId.name}
                            className="w-full h-full object-cover object-top"
                            onError={(e) => handleMediaImgError(e, rawPhoto, '/logo.png')}
                          />
                        ) : (
                          enr.batchId.mentorId.name.charAt(0)
                        );
                      })()}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-[10px] font-black uppercase tracking-wider text-indigo-500">Assigned Mentor</p>
                      <p className="text-xs font-bold text-slate-800 dark:text-white truncate">{enr.batchId.mentorId.name}</p>
                      <div className="flex items-center gap-2 text-[10px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {enr.batchId.mentorId.email && <span className="truncate">{enr.batchId.mentorId.email}</span>}
                      </div>
                    </div>
                  </div>
                  <a 
                    href="/student/chat" 
                    className="px-3 py-1.5 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 rounded-xl text-[11px] font-black shrink-0 border border-emerald-500/20 transition-all flex items-center gap-1"
                  >
                    💬 Direct Chat
                  </a>
                </div>
              )}

              {/* Cluster Join / Monthly Shift Controls */}
              {(() => {
                const bIdStr = (enr.batchId?._id || enr.batchId)?.toString();
                const clusterMeta = bIdStr ? batchClusterMetaMap.get(bIdStr) : null;
                if (!clusterMeta || !clusterMeta.clusters || clusterMeta.clusters.length === 0) return null;

                const isInCluster = Boolean(clusterMeta.currentCluster?._id || enr.clusterId);
                const pendingReq = clusterMeta.pendingRequest;
                const elig = clusterMeta.shiftEligibility || {};
                const hasTargetOptions = clusterMeta.clusters.some(
                  c => c._id.toString() !== (clusterMeta.currentCluster?._id?.toString() || '')
                );
                if (!hasTargetOptions && !pendingReq) return null;

                return (
                  <div className="mb-4 p-3 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-100 dark:border-indigo-900/50 space-y-2">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-[10px] font-black uppercase tracking-wider text-indigo-600 dark:text-indigo-300 flex items-center gap-1">
                        <Layers size={12} /> Cluster Sector
                      </span>
                      {isInCluster && (
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          elig.remainingShiftsThisMonth > 0
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                        }`}>
                          {elig.remainingShiftsThisMonth > 0
                            ? `${elig.remainingShiftsThisMonth}/${elig.monthlyShiftLimit || 3} changes left this month`
                            : `0/${elig.monthlyShiftLimit || 3} changes left (resets ${elig.nextEligibleDate})`}
                        </span>
                      )}
                    </div>

                    {pendingReq ? (
                      <div className="flex items-center justify-between gap-2 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800/50 rounded-xl px-3 py-2">
                        <div className="min-w-0">
                          <p className="text-[11px] font-bold text-amber-800 dark:text-amber-200 truncate">
                            Pending: {pendingReq.requestType === 'preference_update'
                              ? `Cluster B Preferences (${pendingReq.requestedPreferences?.workloadPercent || 100}%)`
                              : pendingReq.requestType === 'shift'
                              ? `${pendingReq.fromClusterNameSnapshot || 'Current'} → ${pendingReq.targetClusterNameSnapshot}`
                              : `Join ${pendingReq.targetClusterNameSnapshot}`}
                          </p>
                          <p className="text-[10px] text-amber-600 dark:text-amber-300">Waiting for mentor approval</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCancelRequest(pendingReq._id)}
                          className="px-2.5 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-600 dark:text-rose-300 text-[10px] font-bold shrink-0 cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : isInCluster ? (
                      <div className="space-y-2">
                        {isClusterBFlexible(clusterMeta.currentCluster) && clusterMeta.currentPreferences && (
                          <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 space-y-1.5">
                            <div className="flex flex-wrap items-center gap-1">
                              <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-black">
                                {clusterMeta.currentPreferences.workloadPercent || 100}% Workload
                              </span>
                              {clusterMeta.currentPreferences.excludeSundayWorkload && (
                                <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-700 dark:text-amber-300 text-[10px] font-bold">No Sunday</span>
                              )}
                              {clusterMeta.currentPreferences.excludeFestivalWorkload && (
                                <span className="px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-700 dark:text-purple-300 text-[10px] font-bold">No Festival/Holiday</span>
                              )}
                              {clusterMeta.currentPreferences.excludeDailyWfhWorkload && (
                                <span className="px-2 py-0.5 rounded-full bg-sky-500/20 text-sky-700 dark:text-sky-300 text-[10px] font-bold">No Daily WFH</span>
                              )}
                            </div>
                            <button
                              type="button"
                              disabled={!elig.canSubmitShift}
                              onClick={() => openClusterRequestModal(clusterMeta, true)}
                              className="w-full py-1.5 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              <Sliders size={12} />
                              {elig.canSubmitShift
                                ? `Update Cluster B Preferences (${elig.remainingShiftsThisMonth}/${elig.monthlyShiftLimit || 3} left)`
                                : `Monthly Change Limit Reached (${elig.monthKey})`}
                            </button>
                          </div>
                        )}
                        <button
                          type="button"
                          disabled={!elig.canSubmitShift}
                          onClick={() => openClusterRequestModal(clusterMeta, false)}
                          className={`w-full py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                            elig.canSubmitShift
                              ? 'bg-indigo-600 hover:bg-indigo-500 text-white shadow-sm cursor-pointer'
                              : 'bg-slate-200 dark:bg-slate-800 text-slate-400 cursor-not-allowed'
                          }`}
                        >
                          <ArrowRightLeft size={13} />
                          {elig.canSubmitShift
                            ? `Request Cluster Change (${elig.remainingShiftsThisMonth}/${elig.monthlyShiftLimit || 3} left)`
                            : `Monthly Change Limit Reached (${elig.monthKey})`}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => openClusterRequestModal(clusterMeta, false)}
                        className="w-full py-2 px-3 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                      >
                        <Send size={13} />
                        Request to Join Cluster
                      </button>
                    )}
                  </div>
                );
              })()}

              <div className="pt-4 border-t border-slate-100 dark:border-slate-700/50 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
                  <Clock size={14} className="text-indigo-400"/>
                  Joined {new Date(enr.createdAt).toLocaleDateString()}
                </div>

                <a 
                  href="/student/chat" 
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-indigo-600/20"
                >
                  Chat in Batch
                </a>
              </div>
            </div>
          </div>
        ))}
        {enrollments.length === 0 && (
          <div className="col-span-full p-8 text-center text-slate-500 dark:text-slate-400 flex flex-col items-center">
            <BookOpen className="w-12 h-12 mb-3 text-slate-300" />
            <p>You have not joined any batches yet.</p>
          </div>
        )}
      </div>

      {clusterRequests.length > 0 && (
        <div className="rounded-3xl bg-white dark:bg-slate-800 p-6 shadow-xl shadow-slate-200/50 dark:shadow-black/50 border border-slate-100 dark:border-slate-700 space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-purple-500/10 text-purple-500 flex items-center justify-center">
              <CalendarClock size={18} />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white">My Cluster Join &amp; Shift Requests</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">Track mentor approvals and your 3-per-month cluster / Cluster B workload % change allowance.</p>
            </div>
          </div>
          <div className="space-y-2.5">
            {clusterRequests.map((reqItem) => {
              const statusBadge = reqItem.status === 'approved'
                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                : reqItem.status === 'rejected'
                  ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/20'
                  : reqItem.status === 'cancelled'
                    ? 'bg-slate-500/15 text-slate-500 dark:text-slate-400 border-slate-500/20'
                    : 'bg-amber-500/15 text-amber-600 dark:text-amber-300 border-amber-500/20';

              return (
                <div
                  key={reqItem._id}
                  className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-700/60"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-black uppercase bg-indigo-500/10 text-indigo-600 dark:text-indigo-300">
                        {reqItem.requestType === 'preference_update'
                          ? 'Cluster B Preferences'
                          : reqItem.requestType === 'shift'
                          ? 'Shift Request'
                          : 'Join Request'}
                      </span>
                      {reqItem.fromClusterNameSnapshot && reqItem.requestType !== 'preference_update' && (
                        <>
                          <ClusterBadge name={reqItem.fromClusterNameSnapshot} color={reqItem.fromClusterId?.color || 'indigo'} size="xs" />
                          <span className="text-xs text-slate-400">→</span>
                        </>
                      )}
                      <ClusterBadge
                        name={reqItem.targetClusterNameSnapshot || reqItem.targetClusterId?.name || 'Cluster'}
                        color={reqItem.targetClusterId?.color || 'emerald'}
                        size="xs"
                      />
                      {reqItem.batchId?.batchName && (
                        <span className="text-xs font-bold text-slate-700 dark:text-slate-200">{reqItem.batchId.batchName}</span>
                      )}
                    </div>
                    {isClusterBFlexible({ name: reqItem.targetClusterNameSnapshot, ...(reqItem.targetClusterId || {}) }) && reqItem.requestedPreferences && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                          {reqItem.requestedPreferences.workloadPercent || 100}% Workload
                        </span>
                        {reqItem.requestedPreferences.excludeSundayWorkload && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300">No Sunday</span>
                        )}
                        {reqItem.requestedPreferences.excludeFestivalWorkload && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-500/15 text-purple-700 dark:text-purple-300">No Festival/Holiday</span>
                        )}
                        {reqItem.requestedPreferences.excludeDailyWfhWorkload && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-500/15 text-sky-700 dark:text-sky-300">No Daily WFH</span>
                        )}
                      </div>
                    )}
                    {reqItem.reason && (
                      <p className="text-xs text-slate-500 dark:text-slate-400 italic">Reason: {reqItem.reason}</p>
                    )}
                    {reqItem.reviewNote && (
                      <p className="text-xs text-indigo-600 dark:text-indigo-300 font-medium">
                        Mentor Note{reqItem.reviewedBy?.name ? ` (${reqItem.reviewedBy.name})` : ''}: {reqItem.reviewNote}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0">
                    <span className="text-[11px] text-slate-400">{new Date(reqItem.createdAt).toLocaleDateString()}</span>
                    <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase border ${statusBadge}`}>
                      {reqItem.status}
                    </span>
                    {reqItem.status === 'pending' && (
                      <button
                        type="button"
                        onClick={() => handleCancelRequest(reqItem._id)}
                        className="px-2.5 py-1 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 text-[11px] font-bold cursor-pointer"
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {clusterHistory.length > 0 && (
        <div className="rounded-3xl bg-white dark:bg-slate-800 p-6 shadow-xl shadow-slate-200/50 dark:shadow-black/50 border border-slate-100 dark:border-slate-700 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-indigo-500/10 text-indigo-500 flex items-center justify-center">
                <History size={18} />
              </div>
              <div>
                <h2 className="text-base font-extrabold text-slate-900 dark:text-white">Cluster Assignment &amp; Shift History</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1">
                  <ShieldCheck size={12} className="text-emerald-500" />
                  Historical attendance logs, submitted tasks, and workloads remain preserved across cluster shifts.
                </p>
              </div>
            </div>
          </div>
          <div className="space-y-2.5">
            {clusterHistory.map((item) => (
              <div
                key={item._id}
                className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-700/60"
              >
                <div className="flex items-center gap-3 flex-wrap">
                  <ClusterBadge
                    name={item.clusterNameSnapshot || item.clusterId?.name || 'Cluster'}
                    color={item.clusterId?.color || 'indigo'}
                    size="sm"
                  />
                  {item.batchId?.batchName && (
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                      {item.batchId.batchName}
                    </span>
                  )}
                  {item.shiftReason && (
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 italic">
                      {item.shiftReason}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <span>{item.joinedDateStr || new Date(item.joinedAt).toISOString().split('T')[0]}</span>
                  <span>→</span>
                  {item.leftAt ? (
                    <span>{item.leftDateStr || new Date(item.leftAt).toISOString().split('T')[0]}</span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                      Active
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Cluster Join / Monthly Shift Request Modal */}
      {requestModalBatch && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitClusterRequest}
            className="bg-white dark:bg-slate-800 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-2xl max-w-lg w-full overflow-hidden"
          >
              <div className="flex items-center justify-between p-5 border-b border-slate-100 dark:border-slate-700">
              <div>
                <h3 className="text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  {prefOnlyMode ? <Sliders className="text-emerald-500" size={18} /> : requestModalBatch.currentCluster ? <ArrowRightLeft className="text-indigo-500" size={18} /> : <Layers className="text-emerald-500" size={18} />}
                  {prefOnlyMode ? 'Update Cluster B Preferences' : requestModalBatch.currentCluster ? 'Request Cluster Shift' : 'Request to Join Cluster'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{requestModalBatch.batchName}</p>
              </div>
              <button
                type="button"
                onClick={() => { setRequestModalBatch(null); setPrefOnlyMode(false); }}
                className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-300 hover:bg-rose-500/15 hover:text-rose-500 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
              {requestModalBatch.currentCluster && (
                <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-slate-500 dark:text-slate-400">Current Cluster:</span>
                  <ClusterBadge
                    name={requestModalBatch.currentCluster.name}
                    color={requestModalBatch.currentCluster.color || 'indigo'}
                    size="sm"
                  />
                </div>
              )}

              {!prefOnlyMode && (
                <div className="space-y-2">
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Select Target Cluster
                  </label>
                  <div className="grid grid-cols-1 gap-2 max-h-48 overflow-y-auto pr-1">
                    {(requestModalBatch.clusters || [])
                      .filter(c => c._id.toString() !== (requestModalBatch.currentCluster?._id?.toString() || ''))
                      .map(cl => {
                        const isPicked = selectedClusterId === cl._id;
                        return (
                          <button
                            type="button"
                            key={cl._id}
                            onClick={() => setSelectedClusterId(cl._id)}
                            className={`p-3 rounded-2xl border text-left transition-all flex items-center justify-between gap-3 cursor-pointer ${
                              isPicked
                                ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/40 ring-2 ring-indigo-500/30'
                                : 'border-slate-200 dark:border-slate-700 hover:border-indigo-300 dark:hover:border-indigo-600'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <ClusterBadge name={cl.name} color={cl.color || 'indigo'} size="sm" />
                                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                                  {cl.studentCount || 0} student(s)
                                </span>
                                <span className="text-[10px] font-bold text-slate-400">
                                  {isClusterBFlexible(cl) ? 'Flexible Preferences' : 'Fixed Structured'}
                                </span>
                              </div>
                              {cl.description && (
                                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">{cl.description}</p>
                              )}
                            </div>
                            {isPicked && <CheckCircle2 size={18} className="text-indigo-500 shrink-0" />}
                          </button>
                        );
                      })}
                  </div>
                </div>
              )}

              {selectedModalCluster && (
                isClusterBFlexible(selectedModalCluster) ? (
                  <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 space-y-3">
                    <div>
                      <p className="text-xs font-black text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                        <Sliders size={14} /> Cluster B Flexible Workload Preferences
                      </p>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                        Select your workload percentage (relative to Cluster A) and independent schedule exclusions for mentor approval.
                      </p>
                    </div>
                    <div className="grid grid-cols-4 gap-2">
                      {CLUSTER_B_PERCENTS.map(pct => (
                        <button
                          key={pct}
                          type="button"
                          onClick={() => setRequestedPrefs(prev => ({ ...prev, workloadPercent: pct }))}
                          className={`py-2 rounded-xl border text-xs font-black cursor-pointer transition-all ${
                            requestedPrefs.workloadPercent === pct
                              ? 'bg-emerald-600 border-emerald-600 text-white shadow-sm'
                              : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                          }`}
                        >
                          {pct}%
                        </button>
                      ))}
                    </div>
                    <div className="space-y-1.5">
                      <label className="flex items-center justify-between p-2.5 rounded-xl bg-white/80 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer">
                        <span>No Sunday workload</span>
                        <input
                          type="checkbox"
                          checked={requestedPrefs.excludeSundayWorkload}
                          onChange={(e) => setRequestedPrefs(prev => ({ ...prev, excludeSundayWorkload: e.target.checked }))}
                          className="accent-emerald-600 w-4 h-4"
                        />
                      </label>
                      <label className="flex items-center justify-between p-2.5 rounded-xl bg-white/80 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer">
                        <span>No festival/public holiday workload</span>
                        <input
                          type="checkbox"
                          checked={requestedPrefs.excludeFestivalWorkload}
                          onChange={(e) => setRequestedPrefs(prev => ({ ...prev, excludeFestivalWorkload: e.target.checked }))}
                          className="accent-emerald-600 w-4 h-4"
                        />
                      </label>
                      <label className="flex items-center justify-between p-2.5 rounded-xl bg-white/80 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer">
                        <span>No daily WFH workload</span>
                        <input
                          type="checkbox"
                          checked={requestedPrefs.excludeDailyWfhWorkload}
                          onChange={(e) => setRequestedPrefs(prev => ({ ...prev, excludeDailyWfhWorkload: e.target.checked }))}
                          className="accent-emerald-600 w-4 h-4"
                        />
                      </label>
                    </div>
                  </div>
                ) : (
                  <div className="p-3 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 text-xs text-indigo-700 dark:text-indigo-300 flex items-start gap-2">
                    <Lock size={15} className="shrink-0 mt-0.5" />
                    <span>
                      <strong>{selectedModalCluster.name}</strong> uses the Existing Structured Workload (100% standard classroom, WFH, Sunday &amp; festival rules) with no custom preferences.
                    </span>
                  </div>
                )
              )}

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                  Reason / Note for Mentor {requestModalBatch.currentCluster ? '(Recommended)' : '(Optional)'}
                </label>
                <textarea
                  rows={2}
                  maxLength={300}
                  value={requestReason}
                  onChange={(e) => setRequestReason(e.target.value)}
                  placeholder={requestModalBatch.currentCluster
                    ? 'Explain why you want to shift clusters this month...'
                    : 'Optional note for your mentor...'}
                  className="w-full rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-3 text-sm text-slate-800 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-[11px] text-emerald-700 dark:text-emerald-300 space-y-1">
                <p className="font-bold flex items-center gap-1.5">
                  <ShieldCheck size={14} /> Monthly Policy &amp; History Guarantee
                </p>
                <p>
                  {requestModalBatch.currentCluster
                    ? 'Each student may shift their cluster once per calendar month once approved by a mentor. All previous attendance, submitted tasks, and grades remain preserved.'
                    : 'Once approved by your mentor, you will be added to the selected cluster.'}
                </p>
              </div>
            </div>

            <div className="p-5 pt-0 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setRequestModalBatch(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold hover:bg-slate-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!selectedClusterId || submittingRequest}
                className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5 shadow-md shadow-indigo-600/20 cursor-pointer"
              >
                {submittingRequest ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                Send Request to Mentor
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default MyBatches;
