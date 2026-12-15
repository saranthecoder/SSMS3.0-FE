import { useState, useEffect, useCallback, useMemo } from 'react';
import axios from 'axios';
import Swal from 'sweetalert2';
import {
  Layers,
  Lock,
  Sliders,
  Clock,
  CheckCircle2,
  XCircle,
  ArrowRightLeft,
  Send,
  History,
  CalendarOff,
  Sparkles,
  Home,
  Loader2,
  Calendar,
  AlertCircle
} from 'lucide-react';
import ClusterBadge from './ClusterBadge';
import { useAuth } from '../context/AuthContext';

const WORKLOAD_PERCENT_OPTIONS = [
  { value: 100, label: '100% of Cluster A workload', short: '100%' },
  { value: 75, label: '75% of Cluster A workload', short: '75%' },
  { value: 50, label: '50% of Cluster A workload', short: '50%' },
  { value: 25, label: '25% of Cluster A workload', short: '25%' }
];

const DEFAULT_CLUSTER_B_PREFS = {
  workloadPercent: 100,
  excludeSundayWorkload: false,
  excludeFestivalWorkload: false,
  excludeDailyWfhWorkload: false
};

const isClusterBTier = (cl) => Boolean(
  cl && (cl.tier === 'B' || cl.workloadType === 'flexible' || /\bcluster\s*[-_ ]*b\b/i.test(cl.name || ''))
);

const isClusterATier = (cl) => Boolean(
  cl && !isClusterBTier(cl) && (cl.tier === 'A' || cl.workloadType === 'structured' || /\bcluster\s*[-_ ]*a\b/i.test(cl.name || ''))
);

const STATUS_STYLE_MAP = {
  'Not Applied': {
    badgeClass: 'bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-400/30',
    icon: Layers
  },
  'Pending Approval': {
    badgeClass: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
    icon: Clock
  },
  Approved: {
    badgeClass: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
    icon: CheckCircle2
  },
  Rejected: {
    badgeClass: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30',
    icon: XCircle
  },
  'Change Requested': {
    badgeClass: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30',
    icon: ArrowRightLeft
  }
};

const formatDateReadable = (val) => {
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

const PreferenceBadges = ({ prefs }) => {
  if (!prefs) return null;
  const pct = [25, 50, 75, 100].includes(Number(prefs.workloadPercent)) ? Number(prefs.workloadPercent) : 100;
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20">
        {pct}% of Cluster A workload
      </span>
      {prefs.excludeSundayWorkload && (
        <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/20">
          No Sunday workload
        </span>
      )}
      {prefs.excludeFestivalWorkload && (
        <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-purple-500/15 text-purple-700 dark:text-purple-300 border border-purple-500/20">
          No festival/public holiday workload
        </span>
      )}
      {prefs.excludeDailyWfhWorkload && (
        <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/20">
          No daily WFH workload
        </span>
      )}
    </div>
  );
};

const MyLearningClusterSection = () => {
  const { socket, refreshUser } = useAuth();
  const [loading, setLoading] = useState(true);
  const [batchesData, setBatchesData] = useState([]);
  const [activeBatchId, setActiveBatchId] = useState('');

  // Form / Selection State
  const [selectedTierChoice, setSelectedTierChoice] = useState('A'); // 'A' | 'B' | custom clusterId
  const [selectedClusterId, setSelectedClusterId] = useState('');
  const [workloadPrefs, setWorkloadPrefs] = useState({ ...DEFAULT_CLUSTER_B_PREFS });
  const [applicationNote, setApplicationNote] = useState('');
  const [isEditingApproved, setIsEditingApproved] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  const fetchClusterProfileData = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const { data } = await axios.get('/clusters/student/available');
      const list = Array.isArray(data?.batches) ? data.batches : [];
      setBatchesData(list);
      if (list.length > 0) {
        setActiveBatchId(prev => {
          if (prev && list.some(b => String(b.batchId) === String(prev))) return prev;
          return String(list[0].batchId);
        });
      }
    } catch (err) {
      console.error('Error loading My Learning Cluster:', err);
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchClusterProfileData(false);
  }, [fetchClusterProfileData]);

  useEffect(() => {
    if (!socket) return;
    const handleSync = () => {
      fetchClusterProfileData(true);
      refreshUser?.();
    };
    socket.on('clusters_updated', handleSync);
    socket.on('cluster_request_resolved', handleSync);
    return () => {
      socket.off('clusters_updated', handleSync);
      socket.off('cluster_request_resolved', handleSync);
    };
  }, [socket, fetchClusterProfileData, refreshUser]);

  const activeBatchEntry = useMemo(
    () => batchesData.find(b => String(b.batchId) === String(activeBatchId)) || batchesData[0] || null,
    [batchesData, activeBatchId]
  );

  // Locate canonical Cluster A and Cluster B options in active batch
  const { clusterAOption, clusterBOption, allClusters } = useMemo(() => {
    const list = activeBatchEntry?.clusters || [];
    const clA = list.find(c => isClusterATier(c)) || null;
    const clB = list.find(c => isClusterBTier(c)) || null;
    return { clusterAOption: clA, clusterBOption: clB, allClusters: list };
  }, [activeBatchEntry]);

  // Synchronize draft controls with active batch enrollment / pending status
  useEffect(() => {
    if (!activeBatchEntry) return;
    setIsEditingApproved(false);
    setApplicationNote('');

    const cur = activeBatchEntry.currentCluster;
    if (cur && isClusterBTier(cur) && clusterBOption) {
      setSelectedTierChoice('B');
      setSelectedClusterId(String(clusterBOption._id));
      setWorkloadPrefs({
        workloadPercent: activeBatchEntry.currentPreferences?.workloadPercent || 100,
        excludeSundayWorkload: Boolean(activeBatchEntry.currentPreferences?.excludeSundayWorkload),
        excludeFestivalWorkload: Boolean(activeBatchEntry.currentPreferences?.excludeFestivalWorkload),
        excludeDailyWfhWorkload: Boolean(activeBatchEntry.currentPreferences?.excludeDailyWfhWorkload)
      });
    } else if (cur && isClusterATier(cur) && clusterAOption) {
      setSelectedTierChoice('A');
      setSelectedClusterId(String(clusterAOption._id));
      setWorkloadPrefs({ ...DEFAULT_CLUSTER_B_PREFS });
    } else if (clusterAOption) {
      setSelectedTierChoice('A');
      setSelectedClusterId(String(clusterAOption._id));
      setWorkloadPrefs({ ...DEFAULT_CLUSTER_B_PREFS });
    } else if (clusterBOption) {
      setSelectedTierChoice('B');
      setSelectedClusterId(String(clusterBOption._id));
      setWorkloadPrefs({ ...DEFAULT_CLUSTER_B_PREFS });
    } else if (allClusters[0]) {
      setSelectedTierChoice('custom');
      setSelectedClusterId(String(allClusters[0]._id));
    }
  }, [activeBatchEntry, clusterAOption, clusterBOption, allClusters]);

  const handleSelectClusterA = () => {
    setSelectedTierChoice('A');
    setSelectedClusterId(clusterAOption ? String(clusterAOption._id) : '');
    // Strictly clear customization when selecting Cluster A
    setWorkloadPrefs({ ...DEFAULT_CLUSTER_B_PREFS });
  };

  const handleSelectClusterB = () => {
    setSelectedTierChoice('B');
    setSelectedClusterId(clusterBOption ? String(clusterBOption._id) : '');
  };

  const handleSubmitApplication = async (e) => {
    e.preventDefault();
    if (!activeBatchEntry || !selectedClusterId) {
      Swal.fire('Cluster Unavailable', 'This cluster has not been created by your mentor for this batch yet.', 'info');
      return;
    }

    const isSelectingB = selectedTierChoice === 'B' || isClusterBTier(allClusters.find(c => String(c._id) === String(selectedClusterId)));
    const payload = {
      batchId: activeBatchEntry.batchId,
      targetClusterId: selectedClusterId,
      reason: applicationNote.trim()
    };
    if (isSelectingB) {
      payload.requestedPreferences = workloadPrefs;
    }

    setSubmitting(true);
    try {
      const { data } = await axios.post('/clusters/requests', payload);
      setApplicationNote('');
      setIsEditingApproved(false);
      await fetchClusterProfileData(true);

      Swal.fire({
        icon: 'success',
        title: 'Application Submitted (Pending Approval)',
        text: data?.message || 'Your learning cluster application has been submitted and is pending mentor/admin approval.',
        confirmButtonColor: '#10b981'
      });
    } catch (err) {
      Swal.fire(
        'Submission Failed',
        err.response?.data?.message || 'Could not submit your cluster application.',
        'error'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelPending = async (requestId) => {
    const confirm = await Swal.fire({
      title: 'Withdraw Pending Application?',
      text: 'This will cancel your pending cluster application so you can submit a new one.',
      icon: 'question',
      showCancelButton: true,
      confirmButtonColor: '#ef4444',
      confirmButtonText: 'Yes, Withdraw'
    });
    if (!confirm.isConfirmed) return;

    setCancelling(true);
    try {
      await axios.delete(`/clusters/requests/${requestId}`);
      await fetchClusterProfileData(true);
      Swal.fire({ icon: 'success', title: 'Application Cancelled', timer: 1600, showConfirmButton: false });
    } catch (err) {
      Swal.fire('Error', err.response?.data?.message || 'Failed to cancel application.', 'error');
    } finally {
      setCancelling(false);
    }
  };

  if (loading) {
    return (
      <div className="glass-panel p-6 md:p-8 flex items-center justify-center gap-2 text-xs font-bold text-slate-500">
        <Loader2 size={18} className="animate-spin text-indigo-500" />
        <span>Loading My Learning Cluster...</span>
      </div>
    );
  }

  if (!activeBatchEntry) {
    return (
      <div className="glass-panel p-6 md:p-8 space-y-2">
        <h2 className="text-xl font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
          <Layers className="text-indigo-500" size={22} />
          My Learning Cluster
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          You will be able to select Cluster A or Cluster B once your batch enrollment is approved.
        </p>
      </div>
    );
  }

  const appStatus = activeBatchEntry.applicationStatus || 'Not Applied';
  const statusMeta = STATUS_STYLE_MAP[appStatus] || STATUS_STYLE_MAP['Not Applied'];
  const StatusIcon = statusMeta.icon;
  const currentCluster = activeBatchEntry.currentCluster;
  const pendingRequest = activeBatchEntry.pendingRequest;
  const latestRequest = activeBatchEntry.latestRequest;
  const membershipHistory = activeBatchEntry.membershipHistory || [];
  const shiftElig = activeBatchEntry.shiftEligibility || {};

  const showSelectionForm = !pendingRequest && (!currentCluster || isEditingApproved);
  const canRequestClusterChange = Boolean(currentCluster && !pendingRequest);

  return (
    <div className="glass-panel p-6 md:p-8 space-y-5">
      {/* Header & Application Status */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-white/10 pb-4">
        <div>
          <h2 className="text-xl font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
            <Layers className="text-indigo-500" size={22} />
            My Learning Cluster
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            All students start in Cluster A by default. Apply to switch to Cluster B only if you need customized % workload or exclusions ({shiftElig.remainingShiftsThisMonth ?? 3}/{shiftElig.monthlyShiftLimit ?? 3} changes left this month).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <span
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-black border ${
              (shiftElig.remainingShiftsThisMonth ?? 3) > 0
                ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20'
                : 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/20'
            }`}
            title={`Resets on ${shiftElig.nextEligibleDate || 'next month'}`}
          >
            {shiftElig.remainingShiftsThisMonth ?? 3}/{shiftElig.monthlyShiftLimit ?? 3} changes left ({shiftElig.monthKey || 'this month'})
          </span>
          <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black border ${statusMeta.badgeClass}`}>
            <StatusIcon size={13} />
            {appStatus}
          </span>
        </div>
      </div>

      {/* Multi-batch pills if student belongs to more than 1 approved batch */}
      {batchesData.length > 1 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-black uppercase tracking-wider text-slate-400">Batch:</span>
          {batchesData.map(b => (
            <button
              key={b.batchId}
              type="button"
              onClick={() => setActiveBatchId(String(b.batchId))}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition-all ${
                String(b.batchId) === String(activeBatchEntry.batchId)
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
              }`}
            >
              {b.batchName}
            </button>
          ))}
        </div>
      )}

      {/* Current Active Approved Cluster & Preferences (Always clearly shown when assigned) */}
      {currentCluster && (
        <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700/70 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Active Approved Cluster:
              </span>
              <ClusterBadge
                name={currentCluster.name}
                color={currentCluster.color || (isClusterBTier(currentCluster) ? 'emerald' : 'indigo')}
                size="sm"
              />
              {activeBatchEntry.clusterAssignedAt && (
                <span className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
                  <Calendar size={12} /> Effective since {formatDateReadable(activeBatchEntry.clusterAssignedAt)}
                </span>
              )}
            </div>

            {canRequestClusterChange && (
              <button
                type="button"
                disabled={!isEditingApproved && shiftElig.canSubmitShift === false}
                onClick={() => {
                  if (!isEditingApproved && isClusterATier(currentCluster) && clusterBOption) {
                    handleSelectClusterB();
                  }
                  setIsEditingApproved(prev => !prev);
                }}
                title={
                  !isEditingApproved && shiftElig.canSubmitShift === false
                    ? `Monthly limit of ${shiftElig.monthlyShiftLimit || 3} cluster/workload changes reached (resets ${shiftElig.nextEligibleDate})`
                    : ''
                }
                className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                {isEditingApproved ? (
                  <>Cancel Edit</>
                ) : shiftElig.canSubmitShift === false ? (
                  <>0/{shiftElig.monthlyShiftLimit || 3} Monthly Changes Left</>
                ) : isClusterBTier(currentCluster) ? (
                  <><Sliders size={13} /> Change Cluster / Workload %</>
                ) : (
                  <><ArrowRightLeft size={13} /> Apply to Change to Cluster B</>
                )}
              </button>
            )}
          </div>

          {isClusterBTier(currentCluster) ? (
            <div className="pt-1 space-y-1">
              <p className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                Active Approved Cluster B Settings
                {activeBatchEntry.currentPreferences?.approvedByName
                  ? ` (Approved by ${activeBatchEntry.currentPreferences.approvedByName})`
                  : ''}:
              </p>
              <PreferenceBadges prefs={activeBatchEntry.currentPreferences} />
              {!activeBatchEntry.currentPreferences?.excludeSundayWorkload &&
                !activeBatchEntry.currentPreferences?.excludeFestivalWorkload &&
                !activeBatchEntry.currentPreferences?.excludeDailyWfhWorkload && (
                  <span className="text-[11px] text-slate-400 block">No workload exclusions active.</span>
                )}
            </div>
          ) : (
            <p className="text-xs text-indigo-700 dark:text-indigo-300 font-medium flex items-center gap-1.5">
              <Lock size={13} />
              <strong>Cluster A – Structured Learning:</strong> Standard classroom, WFH, Sunday &amp; festival rules active (unchanged).
            </p>
          )}
        </div>
      )}

      {/* Pending Approval / Change Requested Banner */}
      {pendingRequest && (
        <div className="p-4 rounded-2xl bg-amber-50/90 dark:bg-amber-950/30 border border-amber-300/80 dark:border-amber-800/60 space-y-2.5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-amber-500 text-white">
                  {appStatus}
                </span>
                <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                  {pendingRequest.requestType === 'preference_update'
                    ? 'Cluster B Workload Preference Change'
                    : pendingRequest.requestType === 'shift'
                    ? `Shift: ${pendingRequest.fromClusterNameSnapshot || 'Current'} → ${pendingRequest.targetClusterNameSnapshot}`
                    : `Application for ${pendingRequest.targetClusterNameSnapshot}`}
                </span>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-300">
                Submitted on <strong>{formatDateReadable(pendingRequest.createdAt)}</strong> &bull; Preferences do not take effect until mentor/admin approval.
              </p>
            </div>

            <button
              type="button"
              disabled={cancelling}
              onClick={() => handleCancelPending(pendingRequest._id)}
              className="px-3 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-600 dark:text-rose-300 text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {cancelling ? 'Cancelling...' : 'Withdraw Request'}
            </button>
          </div>

          {isClusterBTier({ name: pendingRequest.targetClusterNameSnapshot, ...(pendingRequest.targetClusterId || {}) }) && pendingRequest.requestedPreferences && (
            <div className="pt-1">
              <p className="text-[10px] font-black uppercase tracking-wider text-amber-700 dark:text-amber-300 mb-1">
                Requested Settings (Awaiting Approval):
              </p>
              <PreferenceBadges prefs={pendingRequest.requestedPreferences} />
            </div>
          )}

          {pendingRequest.reason && (
            <p className="text-xs italic text-slate-600 dark:text-slate-300">
              Note: &quot;{pendingRequest.reason}&quot;
            </p>
          )}
        </div>
      )}

      {/* Rejected Banner */}
      {!pendingRequest && latestRequest?.status === 'rejected' && (
        <div className="p-3.5 rounded-2xl bg-rose-50/90 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/60 flex items-start gap-2.5 text-xs">
          <AlertCircle size={16} className="text-rose-500 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <p className="font-bold text-rose-700 dark:text-rose-300">
              Previous request ({latestRequest.targetClusterNameSnapshot}) was Rejected on {formatDateReadable(latestRequest.reviewedAt || latestRequest.createdAt)}
            </p>
            {latestRequest.reviewNote && (
              <p className="text-rose-600 dark:text-rose-400">Mentor Note: {latestRequest.reviewNote}</p>
            )}
            <p className="text-slate-500 dark:text-slate-400">
              Your previous approved settings remain unchanged. You can update and submit a new application below.
            </p>
          </div>
        </div>
      )}

      {/* Cluster A / Cluster B Application & Preference Customization Form */}
      {showSelectionForm && (
        <form onSubmit={handleSubmitApplication} className="space-y-4 pt-1">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {/* Cluster A Option */}
            <button
              type="button"
              disabled={!clusterAOption || (currentCluster && isClusterATier(currentCluster) && !clusterAOption)}
              onClick={handleSelectClusterA}
              className={`p-4 rounded-2xl border text-left transition-all cursor-pointer space-y-2 ${
                selectedTierChoice === 'A'
                  ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/40 ring-2 ring-indigo-500/25'
                  : 'border-slate-200 dark:border-slate-700 hover:border-indigo-300'
              } ${!clusterAOption ? 'opacity-50 cursor-not-allowed' : ''}`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Lock size={16} className="text-indigo-500" />
                  <span className="font-extrabold text-sm text-slate-900 dark:text-white">
                    Cluster A – Structured Learning
                  </span>
                </div>
                {selectedTierChoice === 'A' && <CheckCircle2 size={18} className="text-indigo-500 shrink-0" />}
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Follows the complete standard daily classroom hours, daily WFH schedule, Sunday rules, and institutional festival calendar with fixed structured workload.
              </p>
              {!clusterAOption && (
                <p className="text-[11px] font-bold text-rose-500">Not configured for this batch yet.</p>
              )}
            </button>

            {/* Cluster B Option */}
            <button
              type="button"
              disabled={!clusterBOption}
              onClick={handleSelectClusterB}
              className={`p-4 rounded-2xl border text-left transition-all cursor-pointer space-y-2 ${
                selectedTierChoice === 'B'
                  ? 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/40 ring-2 ring-emerald-500/25'
                  : 'border-slate-200 dark:border-slate-700 hover:border-emerald-300'
              } ${!clusterBOption ? 'opacity-50 cursor-not-allowed' : ''}`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sliders size={16} className="text-emerald-500" />
                  <span className="font-extrabold text-sm text-slate-900 dark:text-white">
                    Cluster B – Flexible Workload
                  </span>
                </div>
                {selectedTierChoice === 'B' && <CheckCircle2 size={18} className="text-emerald-500 shrink-0" />}
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Select your weekly workload percentage relative to Cluster A (`100%`, `75%`, `50%`, or `25%`) and independent schedule exclusions subject to mentor approval.
              </p>
              {!clusterBOption && (
                <p className="text-[11px] font-bold text-rose-500">Not configured for this batch yet.</p>
              )}
            </button>
          </div>

          {/* Cluster A Information (Zero customization controls) */}
          {selectedTierChoice === 'A' && clusterAOption && (
            <div className="p-4 rounded-2xl bg-indigo-50/60 dark:bg-indigo-950/25 border border-indigo-200/80 dark:border-indigo-900/50 space-y-1 text-xs text-indigo-800 dark:text-indigo-200">
              <p className="font-black flex items-center gap-1.5">
                <Lock size={14} /> Cluster A – Structured Learning (Existing Workload)
              </p>
              <p>
                All daily classroom tasks, daily WFH targets, Sunday sessions, and festival schedules are governed uniformly by the batch&apos;s existing structured policy. No custom workload percentage or exclusion overrides apply.
              </p>
            </div>
          )}

          {/* Cluster B Customization Controls */}
          {selectedTierChoice === 'B' && clusterBOption && (
            <div className="p-4 sm:p-5 rounded-2xl bg-emerald-50/60 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-900/50 space-y-4">
              <div className="space-y-2">
                <label className="block text-xs font-black uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
                  Select Your Weekly Workload
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                  {WORKLOAD_PERCENT_OPTIONS.map(opt => {
                    const active = workloadPrefs.workloadPercent === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setWorkloadPrefs(prev => ({ ...prev, workloadPercent: opt.value }))}
                        className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                          active
                            ? 'bg-emerald-600 border-emerald-600 text-white shadow-sm'
                            : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-emerald-400'
                        }`}
                      >
                        <div className="text-sm font-black">{opt.short}</div>
                        <div className={`text-[10px] font-semibold ${active ? 'text-emerald-50' : 'text-slate-400'}`}>
                          {opt.label}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-black uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
                  Customize Workload Exclusions
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <label className="flex items-center justify-between gap-2 p-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer select-none">
                    <span className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-100">
                      <CalendarOff size={15} className="text-amber-500 shrink-0" />
                      <span>No Sunday workload</span>
                    </span>
                    <input
                      type="checkbox"
                      checked={workloadPrefs.excludeSundayWorkload}
                      onChange={(e) => setWorkloadPrefs(prev => ({ ...prev, excludeSundayWorkload: e.target.checked }))}
                      className="w-4 h-4 accent-emerald-600 cursor-pointer shrink-0"
                    />
                  </label>

                  <label className="flex items-center justify-between gap-2 p-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer select-none">
                    <span className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-100">
                      <Sparkles size={15} className="text-purple-500 shrink-0" />
                      <span>No festival/public holiday workload</span>
                    </span>
                    <input
                      type="checkbox"
                      checked={workloadPrefs.excludeFestivalWorkload}
                      onChange={(e) => setWorkloadPrefs(prev => ({ ...prev, excludeFestivalWorkload: e.target.checked }))}
                      className="w-4 h-4 accent-emerald-600 cursor-pointer shrink-0"
                    />
                  </label>

                  <label className="flex items-center justify-between gap-2 p-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer select-none">
                    <span className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-100">
                      <Home size={15} className="text-sky-500 shrink-0" />
                      <span>No daily WFH workload</span>
                    </span>
                    <input
                      type="checkbox"
                      checked={workloadPrefs.excludeDailyWfhWorkload}
                      onChange={(e) => setWorkloadPrefs(prev => ({ ...prev, excludeDailyWfhWorkload: e.target.checked }))}
                      className="w-4 h-4 accent-emerald-600 cursor-pointer shrink-0"
                    />
                  </label>
                </div>
              </div>
            </div>
          )}

          {/* Optional Reason + Submit */}
          <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
            <div className="flex-1 space-y-1">
              <label className="text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Application Note for Mentor (Optional)
              </label>
              <input
                type="text"
                maxLength={300}
                value={applicationNote}
                onChange={(e) => setApplicationNote(e.target.value)}
                placeholder="Share any context for your cluster or schedule request..."
                className="input-field py-2.5 px-3 text-xs"
              />
            </div>

            {(() => {
              const isSwitchingCluster = Boolean(
                currentCluster && selectedClusterId && String(currentCluster._id) !== String(selectedClusterId)
              );
              const isPrefChangeOnB = Boolean(
                currentCluster && selectedClusterId && String(currentCluster._id) === String(selectedClusterId) && selectedTierChoice === 'B'
              );
              const quotaBlocked = (isSwitchingCluster || isPrefChangeOnB) && shiftElig.canSubmitShift === false;
              const isAlreadyExactClusterA = Boolean(
                currentCluster &&
                isClusterATier(currentCluster) &&
                selectedTierChoice === 'A'
              );
              return (
                <button
                  type="submit"
                  disabled={submitting || !selectedClusterId || quotaBlocked || isAlreadyExactClusterA}
                  title={
                    quotaBlocked
                      ? `Monthly limit of ${shiftElig.monthlyShiftLimit || 3} changes reached (resets ${shiftElig.nextEligibleDate})`
                      : isAlreadyExactClusterA
                      ? 'You are already approved in Cluster A (Default)'
                      : 'Submit application for Mentor approval'
                  }
                  className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-black flex items-center justify-center gap-2 shadow-md shadow-indigo-600/20 cursor-pointer disabled:cursor-not-allowed shrink-0"
                >
                  {submitting ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                  <span>
                    {currentCluster
                      ? (isSwitchingCluster ? 'Request Cluster Change' : 'Submit Workload % Change')
                      : 'Submit Cluster Application'}
                  </span>
                </button>
              );
            })()}
          </div>
        </form>
      )}

      {/* Historical Approved Settings & Effective Dates */}
      {membershipHistory.length > 0 && (
        <div className="pt-3 border-t border-slate-200 dark:border-white/10 space-y-2.5">
          <h3 className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <History size={14} className="text-indigo-500" />
            Approved Cluster &amp; Workload History (Effective Dates)
          </h3>
          <div className="space-y-2">
            {membershipHistory.map(item => {
              const isHistClusterB = isClusterBTier({
                name: item.clusterNameSnapshot,
                ...(item.clusterId && typeof item.clusterId === 'object' ? item.clusterId : {})
              });
              return (
                <div
                  key={item._id}
                  className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200/80 dark:border-slate-700/60 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <ClusterBadge
                        name={item.clusterNameSnapshot || item.clusterId?.name || 'Cluster'}
                        color={item.clusterId?.color || (isHistClusterB ? 'emerald' : 'indigo')}
                        size="xs"
                      />
                      <span className="px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-[10px] font-bold uppercase text-slate-700 dark:text-slate-200">
                        {item.shiftReason === 'preference_update' ? 'Preferences Approved' : item.shiftReason || 'assigned'}
                      </span>
                      {item.changedBy?.name && (
                        <span className="text-[10px] text-slate-400">Approved by {item.changedBy.name}</span>
                      )}
                    </div>
                    {isHistClusterB && item.preferencesSnapshot && (
                      <PreferenceBadges prefs={item.preferencesSnapshot} />
                    )}
                  </div>

                  <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 whitespace-nowrap">
                    <span>Effective: {item.joinedDateStr}</span>
                    <span className="mx-1.5">→</span>
                    {item.leftAt ? (
                      <span>{item.leftDateStr}</span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-black">
                        Active
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

export default MyLearningClusterSection;
