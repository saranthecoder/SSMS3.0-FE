import { useState, useEffect, useCallback, useMemo } from 'react';
import axios from 'axios';
import Swal from 'sweetalert2';
import { Plus, Code, Link as LinkIcon, Loader2, RefreshCw, Search, Clock, Edit, Trash2, CheckCircle, Layers, Coins } from 'lucide-react';
import Loader from '../../components/Loader';
import ClusterBadge from '../../components/ClusterBadge';

import { useAuth } from '../../context/AuthContext';
import { useGlobalBatch } from '../../context/GlobalBatchContext';

const formatLocalISO = (dateStr) => {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return '';
  const offset = d.getTimezoneOffset();
  const localTime = new Date(d.getTime() - (offset * 60 * 1000));
  return localTime.toISOString().slice(0, 16);
};

const TOMORROW_RELEASE_PRESETS = [
  { label: '5:00 AM', hour: 5, minute: 0 },
  { label: '6:00 AM', hour: 6, minute: 0 },
  { label: '9:30 AM', hour: 9, minute: 30 }
];

const getTomorrowSchedulePair = (hour, minute, xpTimeoutHours = 1) => {
  const sched = new Date();
  sched.setDate(sched.getDate() + 1);
  sched.setHours(hour, minute, 0, 0);
  const reward = new Date(sched.getTime() + xpTimeoutHours * 60 * 60 * 1000);
  return {
    scheduledAt: formatLocalISO(sched),
    rewardDeadline: formatLocalISO(reward)
  };
};

const AdminLeetcode = () => {
  const { socket } = useAuth();
  const { selectedBatchId, selectedBatchName } = useGlobalBatch();
  const [batches, setBatches] = useState([]);
  const [clusters, setClusters] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [formData, setFormData] = useState(() => {
    const defaults = getTomorrowSchedulePair(5, 0, 1);
    return {
      title: '',
      problemLink: '',
      batchId: '',
      clusterId: '',
      optionalForClusterB: false,
      scheduledAt: defaults.scheduledAt,
      rewardDeadline: defaults.rewardDeadline
    };
  });
  const [pastProblems, setPastProblems] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [clusterFilter, setClusterFilter] = useState('all');

  const fetchBatchData = useCallback(async (bId) => {
    if (!bId) return;
    try {
      const [probRes, clustRes] = await Promise.all([
        axios.get(`/leetcode/batch/${bId}`),
        axios.get(`/clusters?batchId=${bId}`).catch(() => ({ data: { clusters: [] } }))
      ]);
      setPastProblems(Array.isArray(probRes.data) ? probRes.data : []);
      setClusters(Array.isArray(clustRes.data?.clusters) ? clustRes.data.clusters : []);
    } catch (error) {
      console.error('Error fetching problems/clusters:', error);
    }
  }, []);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const { data } = await axios.get('/batches');
        setBatches(data);
        const targetBatchId = (selectedBatchId && selectedBatchId !== 'all')
          ? selectedBatchId
          : (data[0]?._id || '');

        if (targetBatchId) {
          setFormData(f => ({ ...f, batchId: targetBatchId, clusterId: '', optionalForClusterB: false }));
          setClusterFilter('all');
          fetchBatchData(targetBatchId);
        }
      } catch (error) {
        console.error('Error fetching batches:', error);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [selectedBatchId, fetchBatchData]);

  useEffect(() => {
    if (!socket || !formData.batchId) return;
    const handleClusterRefresh = () => fetchBatchData(formData.batchId);
    socket.on('clusters_updated', handleClusterRefresh);
    return () => {
      socket.off('clusters_updated', handleClusterRefresh);
    };
  }, [socket, formData.batchId, fetchBatchData]);


  const applyTomorrowPreset = (hour, minute) => {
    const pair = getTomorrowSchedulePair(hour, minute, 1);
    setFormData(prev => ({ ...prev, ...pair }));
  };

  const setQuickRewardPreset = (hours) => {
    const baseTime = formData.scheduledAt ? new Date(formData.scheduledAt) : new Date();
    if (isNaN(baseTime.getTime())) return;
    const target = new Date(baseTime.getTime() + hours * 60 * 60 * 1000);
    setFormData(prev => ({ ...prev, rewardDeadline: formatLocalISO(target) }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (formData.scheduledAt) {
      const schedDate = new Date(formData.scheduledAt);
      if (isNaN(schedDate.getTime()) || schedDate.getTime() <= Date.now()) {
        Swal.fire(
          'Invalid Schedule Time',
          'Schedule Release time must be in the future (double-check the date and AM/PM, e.g. tomorrow morning instead of earlier today). Leave Schedule Release blank to release immediately.',
          'warning'
        );
        return;
      }
    }
    setSubmitting(true);
    try {
      const selectedCluster = clusters.find(c => c._id === formData.clusterId);
      const isClusterAOnly = Boolean(
        selectedCluster && selectedCluster.workloadType !== 'flexible' && /\bcluster[\s_-]*a\b/i.test(selectedCluster.name || '')
      );
      const payload = {
        ...formData,
        clusterId: formData.clusterId || null,
        optionalForClusterB: isClusterAOnly ? false : Boolean(formData.optionalForClusterB),
        scheduledAt: formData.scheduledAt ? new Date(formData.scheduledAt).toISOString() : null,
        rewardDeadline: formData.rewardDeadline ? new Date(formData.rewardDeadline).toISOString() : null
      };
      await axios.post('/leetcode', payload);
      const isScheduled = !!formData.scheduledAt;
      Swal.fire(
        'Success',
        isScheduled
          ? 'LeetCode problem scheduled successfully.'
          : 'LeetCode problem allocated successfully. 24-hour streak & submission window active.',
        'success'
      );
      setFormData(prev => ({ ...prev, title: '', problemLink: '', optionalForClusterB: false }));
      fetchBatchData(formData.batchId);
    } catch (error) {
      Swal.fire('Error', error.response?.data?.message || 'Could not allocate problem.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAssignNow = async (problem) => {
    const result = await Swal.fire({
      title: 'Assign Challenge Now?',
      text: 'This will publish the challenge immediately and start the 24-hour countdown.',
      icon: 'question',
      showCancelButton: true,
      confirmButtonColor: '#10b981',
      cancelButtonColor: '#64748b',
      confirmButtonText: 'Yes, assign now!'
    });

    if (result.isConfirmed) {
      try {
        await axios.put(`/leetcode/${problem._id}`, { scheduledAt: null });
        fetchBatchData(formData.batchId);
        Swal.fire('Assigned!', 'Challenge is now live.', 'success');
      } catch (error) {
        Swal.fire('Error', error.response?.data?.message || 'Could not assign challenge.', 'error');
      }
    }
  };

  const handleEditSchedule = async (problem) => {
    const currentCId = problem.clusterId?._id || problem.clusterId || '';
    const clusterOptionsHtml = [
      `<option value="" ${!currentCId ? 'selected' : ''}>Entire Batch (All Clusters)</option>`,
      ...clusters.map(c => `<option value="${c._id}" ${currentCId === c._id ? 'selected' : ''}>${c.name}</option>`)
    ].join('');
    const hasCustomRewardDeadline = problem.rewardDeadline && new Date(problem.rewardDeadline).getTime() < new Date(problem.deadline).getTime();

    const { value: formValues } = await Swal.fire({
      title: 'Edit Challenge Target & Deadlines',
      html: `
        <div class="text-left space-y-3">
          <div>
            <label class="block text-xs font-bold text-slate-500 uppercase mb-1">Target Cluster</label>
            <select id="swal-cluster-id" class="swal2-input !m-0 !w-full !text-sm">${clusterOptionsHtml}</select>
          </div>
          <label class="flex items-start gap-2.5 p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 cursor-pointer">
            <input type="checkbox" id="swal-optional-cluster-b" class="mt-0.5 rounded" ${problem.optionalForClusterB ? 'checked' : ''} />
            <span class="text-xs text-slate-700 leading-snug">
              <strong class="block text-emerald-700">Optional for Cluster B (Streak Safe)</strong>
              If missed, Cluster B students&apos; streak will NOT drop (Coins/XP still earned if solved).
            </span>
          </label>
          <div>
            <label class="block text-xs font-bold text-slate-500 uppercase mb-1">Release Schedule (Optional)</label>
            <input type="datetime-local" id="swal-scheduled-at" class="swal2-input !m-0 !w-full" value="${problem.scheduledAt ? formatLocalISO(problem.scheduledAt) : ''}">
          </div>
          <div>
            <label class="block text-xs font-bold text-slate-500 uppercase mb-1">Coins & XP Deadline (Optional)</label>
            <input type="datetime-local" id="swal-reward-deadline" class="swal2-input !m-0 !w-full" value="${hasCustomRewardDeadline ? formatLocalISO(problem.rewardDeadline) : ''}">
            <p class="text-[11px] text-slate-400 mt-1">Leave empty to keep Coins & XP open until the 24h streak/submission close.</p>
          </div>
        </div>
      `,
      focusConfirm: false,
      showCancelButton: true,
      confirmButtonText: 'Save Changes',
      confirmButtonColor: '#4f46e5',
      cancelButtonColor: '#64748b',
      preConfirm: () => ({
        clusterId: document.getElementById('swal-cluster-id').value,
        optionalForClusterB: document.getElementById('swal-optional-cluster-b').checked,
        scheduledAt: document.getElementById('swal-scheduled-at').value,
        rewardDeadline: document.getElementById('swal-reward-deadline').value
      })
    });

    if (formValues) {
      try {
        const prevSchedLocal = problem.scheduledAt ? formatLocalISO(problem.scheduledAt) : '';
        const schedChanged = (formValues.scheduledAt || '') !== prevSchedLocal;
        if (schedChanged && formValues.scheduledAt) {
          const nextSchedDate = new Date(formValues.scheduledAt);
          if (isNaN(nextSchedDate.getTime()) || nextSchedDate.getTime() <= Date.now()) {
            Swal.fire(
              'Invalid Schedule Time',
              'New Release Schedule must be in the future. Clear it to release immediately.',
              'warning'
            );
            return;
          }
        }
        const updatePayload = {
          clusterId: formValues.clusterId || null,
          optionalForClusterB: Boolean(formValues.optionalForClusterB),
          rewardDeadline: formValues.rewardDeadline ? new Date(formValues.rewardDeadline).toISOString() : null
        };
        if (schedChanged) {
          updatePayload.scheduledAt = formValues.scheduledAt
            ? new Date(formValues.scheduledAt).toISOString()
            : null;
        }
        await axios.put(`/leetcode/${problem._id}`, updatePayload);
        fetchBatchData(formData.batchId);
        Swal.fire('Updated!', 'Challenge cluster target and deadlines updated.', 'success');
      } catch (error) {
        Swal.fire('Error', error.response?.data?.message || 'Could not update challenge.', 'error');
      }
    }
  };

  const handleDelete = async (problemId) => {
    const result = await Swal.fire({
      title: 'Delete Challenge?',
      text: "You won't be able to revert this!",
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#ef4444',
      cancelButtonColor: '#64748b',
      confirmButtonText: 'Yes, delete it!'
    });

    if (result.isConfirmed) {
      try {
        await axios.delete(`/leetcode/${problemId}`);
        fetchBatchData(formData.batchId);
        Swal.fire('Deleted!', 'Challenge has been removed.', 'success');
      } catch (error) {
        Swal.fire('Error', error.response?.data?.message || 'Could not delete challenge.', 'error');
      }
    }
  };

  const filteredPastProblems = useMemo(() => {
    return (pastProblems || []).filter(p => {
      const matchSearch = !searchTerm || p.title?.toLowerCase().includes(searchTerm.toLowerCase());
      const pClusterId = (p.clusterId?._id || p.clusterId)?.toString() || '';
      const matchCluster = clusterFilter === 'all'
        ? true
        : clusterFilter === 'batch'
          ? !pClusterId
          : pClusterId === clusterFilter;
      return matchSearch && matchCluster;
    });
  }, [pastProblems, searchTerm, clusterFilter]);

  if (loading) return <Loader />;

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Code className="text-primary-500" />
            LeetCode Challenges
          </h1>
          <p className="text-slate-500 dark:text-slate-400 mt-1">Allocate daily problems and maintain streaks</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Allocation Form */}
        <div className="lg:col-span-1">
          <div className="glass-panel p-6">
            <h2 className="text-lg font-bold text-slate-800 dark:text-slate-100 mb-4">Allocate Problem</h2>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1">Target Batch (Active Scope)</label>
                <div className="px-3 py-2 bg-indigo-50 dark:bg-indigo-900/30 border border-indigo-200 dark:border-indigo-800 rounded-xl font-bold text-sm text-indigo-700 dark:text-indigo-300">
                  {selectedBatchName || batches.find(b => b._id === formData.batchId)?.batchName || 'Selected Batch'}
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1 flex items-center gap-1.5">
                  <Layers size={14} className="text-indigo-500" /> Target Cluster
                </label>
                <select
                  className="input-field py-2 px-3 rounded-xl text-sm font-semibold cursor-pointer"
                  value={formData.clusterId || ''}
                  onChange={e => {
                    const nextVal = e.target.value;
                    const chosen = clusters.find(c => c._id === nextVal);
                    const isAOnly = Boolean(
                      chosen && chosen.workloadType !== 'flexible' && /\bcluster[\s_-]*a\b/i.test(chosen.name || '')
                    );
                    setFormData({
                      ...formData,
                      clusterId: nextVal,
                      optionalForClusterB: isAOnly ? false : formData.optionalForClusterB
                    });
                  }}
                >
                  <option value="">Entire Batch (All Clusters)</option>
                  {clusters.map(c => (
                    <option key={c._id} value={c._id}>{c.name} ({c.studentCount || 0} students)</option>
                  ))}
                </select>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  Assign this daily problem to all students or one cluster.
                </p>
                {(() => {
                  const chosen = clusters.find(c => c._id === formData.clusterId);
                  const isAOnly = Boolean(
                    chosen && chosen.workloadType !== 'flexible' && /\bcluster[\s_-]*a\b/i.test(chosen.name || '')
                  );
                  if (isAOnly) return null;
                  return (
                    <label className="mt-2.5 flex items-start gap-2.5 p-2.5 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(formData.optionalForClusterB)}
                        onChange={(e) => setFormData({ ...formData, optionalForClusterB: e.target.checked })}
                        className="mt-0.5 rounded border-emerald-400 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                      />
                      <span className="text-xs leading-snug text-slate-700 dark:text-slate-200">
                        <span className="block font-bold text-emerald-700 dark:text-emerald-300">
                          Optional for Cluster B (Streak Safe)
                        </span>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          Cluster B students won&apos;t lose their coding streak if skipped (still earns Coins &amp; XP if solved).
                        </span>
                      </span>
                    </label>
                  );
                })()}
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1">Problem Title</label>
                <input type="text" className="input-field" required placeholder="e.g. Two Sum" value={formData.title} onChange={e => setFormData({ ...formData, title: e.target.value })} />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1">LeetCode URL</label>
                <div className="relative">
                  <LinkIcon className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                  <input type="url" className="input-field pl-9" required placeholder="https://leetcode.com/problems/..." value={formData.problemLink} onChange={e => setFormData({ ...formData, problemLink: e.target.value })} />
                </div>
              </div>
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                  <label className="text-sm font-medium text-slate-700 dark:text-slate-200">Schedule Release (Optional)</label>
                  <div className="flex flex-wrap items-center gap-1">
                    {TOMORROW_RELEASE_PRESETS.map(p => {
                      const expected = getTomorrowSchedulePair(p.hour, p.minute, 1);
                      const isActive = formData.scheduledAt === expected.scheduledAt;
                      return (
                        <button
                          key={p.label}
                          type="button"
                          onClick={() => applyTomorrowPreset(p.hour, p.minute)}
                          title={`Tomorrow ${p.label} (+1h Coins & XP cutoff)`}
                          className={`px-2 py-0.5 text-[10px] font-bold rounded-md border cursor-pointer transition-colors ${
                            isActive
                              ? 'bg-amber-500 text-slate-950 border-amber-400'
                              : 'bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800/50 hover:bg-amber-100'
                          }`}
                        >
                          {p.label}
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() => setFormData({ ...formData, scheduledAt: '', rewardDeadline: '' })}
                      title="Release immediately"
                      className={`px-2 py-0.5 text-[10px] font-bold rounded-md border cursor-pointer ${
                        !formData.scheduledAt
                          ? 'bg-emerald-600 text-white border-emerald-500'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      Now
                    </button>
                  </div>
                </div>
                <input 
                  type="datetime-local" 
                  className="input-field" 
                  value={formData.scheduledAt || ''} 
                  onChange={e => setFormData({ ...formData, scheduledAt: e.target.value })} 
                />
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  Quick slots set <b>next day</b> release with an automatic <b>+1h Coins &amp; XP timeout</b>. Click <b>Now</b> to release immediately.
                </p>
              </div>
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="text-sm font-medium text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                    <Coins size={14} className="text-amber-500" /> Coins & XP Deadline (Optional)
                  </label>
                  <div className="flex items-center gap-1">
                    {[1, 2, 6, 12].map(hrs => (
                      <button
                        key={hrs}
                        type="button"
                        onClick={() => setQuickRewardPreset(hrs)}
                        className="px-2 py-0.5 text-[10px] font-bold rounded-md bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/50 hover:bg-amber-100 cursor-pointer"
                      >
                        +{hrs}h
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => setFormData({ ...formData, rewardDeadline: '' })}
                      className="px-2 py-0.5 text-[10px] font-bold rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-200 cursor-pointer"
                    >
                      24h
                    </button>
                  </div>
                </div>
                <input
                  type="datetime-local"
                  className="input-field"
                  value={formData.rewardDeadline || ''}
                  onChange={e => setFormData({ ...formData, rewardDeadline: e.target.value })}
                />
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  Earn +40 coins & +100 XP before this cutoff. After this (up to 24h), submissions still keep streaks without coins/XP. Defaults to 24h if blank.
                </p>
              </div>
              
              <div className="pt-2">
                <button type="submit" disabled={submitting} className="btn-primary w-full flex justify-center items-center gap-2">
                  {submitting ? <Loader2 size={18} className="animate-spin" /> : <Plus size={18} />}
                  {submitting ? 'Allocating...' : 'Allocate Challenge'}
                </button>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 text-center">
                Streak & submission window closes automatically in 24 hours.
              </p>
            </form>
          </div>
        </div>

        {/* History */}
        <div className="lg:col-span-2">
          <div className="glass-panel p-6 h-full flex flex-col">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
              <h2 className="text-lg font-bold text-slate-800 dark:text-slate-100">Problem History for Selected Batch</h2>
              <div className="flex flex-wrap items-center gap-2">
                {clusters.length > 0 && (
                  <select
                    value={clusterFilter}
                    onChange={(e) => setClusterFilter(e.target.value)}
                    className="input-field py-1 px-2.5 text-xs font-bold w-auto cursor-pointer"
                    title="Filter Problems by Cluster"
                  >
                    <option value="all">All Clusters</option>
                    <option value="batch">Entire Batch</option>
                    {clusters.map(c => (
                      <option key={c._id} value={c._id}>{c.name}</option>
                    ))}
                  </select>
                )}
                <div className="relative">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" size={14} />
                  <input
                    type="text"
                    placeholder="Search problem..."
                    className="input-field pl-8 py-1 px-3 text-xs w-40 sm:w-48"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                  />
                </div>
                <button
                  onClick={() => fetchBatchData(formData.batchId)}
                  className="p-1.5 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                  title="Refresh History"
                >
                  <RefreshCw size={16} />
                </button>
              </div>
            </div>
            <div className="overflow-y-auto pr-2 custom-scrollbar flex-1 max-h-[500px]">
              {filteredPastProblems.length > 0 ? (
                <div className="space-y-3">
                  {filteredPastProblems.map(p => {
                      const isScheduled = p.scheduledAt && new Date(p.scheduledAt) > new Date();
                      const isActive = new Date(p.deadline) > new Date() && !isScheduled;
                      const clusterLabel = (p.clusterId && !p.clusterId.isDeleted ? p.clusterId.name : null) || p.clusterNameSnapshot || '';
                      return (
                        <div key={p._id} className={`p-4 rounded-xl border flex flex-col gap-3 transition-all ${isScheduled ? 'border-amber-200/60 bg-amber-50/10 dark:border-amber-900/40 dark:bg-amber-950/5' : 'border-slate-100 bg-slate-50 dark:border-slate-700 dark:bg-slate-800/50'}`}>
                          <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-3">
                            <div className="flex-1 min-w-0">
                              <h3 className="font-bold text-slate-800 dark:text-slate-100 text-sm flex items-center gap-2 flex-wrap">
                                {p.title}
                                {clusterLabel ? (
                                  <ClusterBadge name={clusterLabel} color={p.clusterId?.color || 'indigo'} size="xs" />
                                ) : (
                                  <span className="bg-slate-200/70 dark:bg-slate-700/70 text-slate-600 dark:text-slate-300 text-[10px] px-2 py-0.5 rounded-full font-bold">
                                    Entire Batch
                                  </span>
                                )}
                                {p.optionalForClusterB && (
                                  <span className="bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300 text-[10px] px-2 py-0.5 rounded-full font-bold border border-emerald-200 dark:border-emerald-800/50">
                                    Optional for Cluster B (Streak Safe)
                                  </span>
                                )}
                                {isScheduled && <span className="bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400 text-[10px] px-2 py-0.5 rounded font-black uppercase tracking-wider border border-amber-200 dark:border-amber-800/50">Scheduled</span>}
                                {isActive && <span className="bg-emerald-100 text-emerald-600 dark:bg-emerald-900/30 dark:text-emerald-400 text-[10px] px-2 py-0.5 rounded font-black uppercase tracking-wider">Active</span>}
                              </h3>
                              <a href={p.problemLink} target="_blank" rel="noreferrer" className="text-xs text-primary-500 hover:underline mt-1 truncate max-w-[200px] sm:max-w-xs block">
                                {p.problemLink}
                              </a>
                            </div>
                            <div className="flex items-center gap-4 shrink-0 justify-between sm:justify-end w-full sm:w-auto">
                              <div className="text-left sm:text-right space-y-0.5">
                                {isScheduled ? (
                                  <>
                                    <p className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                                      Release Schedule
                                    </p>
                                    <p className="text-xs font-bold text-slate-700 dark:text-slate-300">
                                      {new Date(p.scheduledAt).toLocaleString()}
                                    </p>
                                    {p.rewardDeadline && new Date(p.rewardDeadline).getTime() < new Date(p.deadline).getTime() && (
                                      <p className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                                        Coins/XP cutoff: {new Date(p.rewardDeadline).toLocaleString()}
                                      </p>
                                    )}
                                  </>
                                ) : (
                                  <>
                                    {p.rewardDeadline && new Date(p.rewardDeadline).getTime() < new Date(p.deadline).getTime() && (
                                      <div>
                                        <p className="text-[10px] font-bold text-amber-500 uppercase tracking-wider">
                                          Coins & XP Cutoff
                                        </p>
                                        <p className="text-xs font-bold text-amber-600 dark:text-amber-400">
                                          {new Date(p.rewardDeadline).toLocaleString()}
                                        </p>
                                      </div>
                                    )}
                                    <div>
                                      <p className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                                        24h Streak / Close
                                      </p>
                                      <p className="text-xs font-bold text-slate-700 dark:text-slate-300">
                                        {new Date(p.deadline).toLocaleString()}
                                      </p>
                                      {p.scheduledAt && (
                                        <p className="text-[10px] font-semibold text-slate-400 dark:text-slate-500">
                                          Released: {new Date(p.scheduledAt).toLocaleString()}
                                        </p>
                                      )}
                                    </div>
                                  </>
                                )}
                              </div>
                              <div className="flex items-center gap-1 ml-auto sm:ml-0">
                                {isScheduled && (
                                  <button
                                    onClick={() => handleAssignNow(p)}
                                    className="p-1 text-emerald-600 hover:text-emerald-700 dark:text-emerald-400 dark:hover:text-emerald-300 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md hover:shadow-sm transition-colors cursor-pointer"
                                    title="Assign Challenge Now"
                                  >
                                    <CheckCircle size={14} />
                                  </button>
                                )}
                                <button
                                  onClick={() => handleEditSchedule(p)}
                                  className="p-1 text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md hover:shadow-sm transition-colors cursor-pointer"
                                  title="Reschedule / Edit Schedule"
                                >
                                  <Edit size={14} />
                                </button>
                                <button
                                  onClick={() => handleDelete(p._id)}
                                  className="p-1 text-rose-500 hover:text-rose-600 dark:text-rose-400 dark:hover:text-rose-300 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md hover:shadow-sm transition-colors cursor-pointer"
                                  title="Delete Challenge"
                                >
                                  <Trash2 size={14} />
                                </button>
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                </div>
              ) : (
                <div className="text-center py-12 text-slate-500 dark:text-slate-400 font-medium">
                  {pastProblems.length > 0 ? 'No matching problems found.' : 'No problems allocated to this batch yet.'}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AdminLeetcode;
