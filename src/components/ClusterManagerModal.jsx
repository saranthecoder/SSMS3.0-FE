import { useState, useEffect, useMemo } from 'react';
import axios from 'axios';
import Swal from 'sweetalert2';
import {
  X, Plus, Trash2, Edit2, Check, Layers, Users, ArrowRightLeft,
  UserMinus, History, Search, Loader2, ShieldCheck, CheckCircle2, XCircle, Clock, RotateCcw
} from 'lucide-react';
import ClusterBadge, { CLUSTER_COLOR_OPTIONS } from './ClusterBadge';

const ClusterManagerModal = ({ isOpen, onClose, batchId, batchName = '', onChanged }) => {
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [clusters, setClusters] = useState([]);
  const [unassignedStudents, setUnassignedStudents] = useState([]);
  const [modalTab, setModalTab] = useState('roster'); // 'roster' | 'requests'
  const [pendingRequests, setPendingRequests] = useState([]);
  const [requestActionId, setRequestActionId] = useState(null);
  const [selectedRequestIds, setSelectedRequestIds] = useState([]);
  const [bulkRequestAction, setBulkRequestAction] = useState(null); // 'approve' | 'reject' | null

  // Create form
  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState('indigo');
  const [newDesc, setNewDesc] = useState('');

  // Rename/Edit cluster
  const [editingClusterId, setEditingClusterId] = useState(null);
  const [editName, setEditName] = useState('');
  const [editColor, setEditColor] = useState('indigo');

  // Roster filter & multi-select shift
  const [rosterFilter, setRosterFilter] = useState('all'); // 'all' | 'unassigned' | clusterId
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedStudentIds, setSelectedStudentIds] = useState([]);
  const [targetClusterId, setTargetClusterId] = useState('');

  // History modal state
  const [historyStudent, setHistoryStudent] = useState(null);
  const [historyItems, setHistoryItems] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const loadClusters = async () => {
    if (!batchId) return;
    setLoading(true);
    try {
      const [clustersRes, reqRes] = await Promise.all([
        axios.get(`/clusters?batchId=${batchId}`),
        axios.get(`/clusters/requests?batchId=${batchId}&status=pending`).catch(() => ({ data: { requests: [] } }))
      ]);
      const data = clustersRes.data;
      const list = data?.clusters || [];
      setClusters(list);
      setUnassignedStudents(data?.unassignedStudents || []);
      setPendingRequests(Array.isArray(reqRes.data?.requests) ? reqRes.data.requests : []);
      if (list.length > 0 && !list.some(c => c._id === targetClusterId)) {
        setTargetClusterId(list[0]._id);
      } else if (list.length === 0) {
        setTargetClusterId('');
      }
    } catch (err) {
      console.error('Failed to fetch batch clusters:', err);
      Swal.fire('Error', err.response?.data?.message || 'Failed to load clusters.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && batchId) {
      setSelectedStudentIds([]);
      setSelectedRequestIds([]);
      setRosterFilter('all');
      setHistoryStudent(null);
      setModalTab('roster');
      loadClusters();
    }
  }, [isOpen, batchId]);

  const handleModalReviewRequest = async (reqItem, action) => {
    const isApprove = action === 'approve';
    const confirm = await Swal.fire({
      title: isApprove
        ? `Approve ${reqItem.requestType === 'shift' ? 'Shift' : 'Join'} Request?`
        : 'Reject Request?',
      text: `${reqItem.studentId?.name || 'Student'} → ${reqItem.targetClusterNameSnapshot}`,
      input: 'text',
      inputPlaceholder: 'Optional note for student...',
      icon: isApprove ? 'question' : 'warning',
      showCancelButton: true,
      confirmButtonText: isApprove ? 'Approve' : 'Reject',
      confirmButtonColor: isApprove ? '#10b981' : '#ef4444'
    });
    if (!confirm.isConfirmed) return;

    setRequestActionId(reqItem._id);
    try {
      await axios.put(`/clusters/requests/${reqItem._id}/${action}`, { reviewNote: confirm.value || '' });
      setSelectedRequestIds(prev => prev.filter(id => id !== reqItem._id));
      await loadClusters();
      if (onChanged) onChanged();
      Swal.fire({ icon: 'success', title: isApprove ? 'Approved' : 'Rejected', timer: 1600, showConfirmButton: false });
    } catch (err) {
      Swal.fire('Error', err.response?.data?.message || `Could not ${action} request.`, 'error');
    } finally {
      setRequestActionId(null);
    }
  };

  const toggleRequestSelection = (requestId) => {
    setSelectedRequestIds(prev => (
      prev.includes(requestId)
        ? prev.filter(id => id !== requestId)
        : [...prev, requestId]
    ));
  };

  const toggleAllModalRequests = () => {
    const visibleIds = pendingRequests.map(r => r._id);
    const allSelected = visibleIds.length > 0 && visibleIds.every(id => selectedRequestIds.includes(id));
    setSelectedRequestIds(allSelected ? [] : visibleIds);
  };

  const handleModalBulkReview = async (action) => {
    const activeIds = pendingRequests
      .map(r => r._id)
      .filter(id => selectedRequestIds.includes(id));
    if (activeIds.length === 0) return;

    const isApprove = action === 'approve';
    const confirm = await Swal.fire({
      title: `${isApprove ? 'Approve' : 'Reject'} ${activeIds.length} Selected Request(s)?`,
      text: isApprove
        ? 'Students will be assigned to their requested clusters while keeping all prior attendance, tasks, and grades.'
        : 'All selected pending requests will be rejected.',
      input: 'text',
      inputLabel: 'Optional mentor note (applied to all)',
      inputPlaceholder: isApprove ? 'Approved in bulk...' : 'Reason for rejection...',
      icon: isApprove ? 'question' : 'warning',
      showCancelButton: true,
      confirmButtonText: isApprove ? `Approve ${activeIds.length}` : `Reject ${activeIds.length}`,
      confirmButtonColor: isApprove ? '#10b981' : '#ef4444'
    });
    if (!confirm.isConfirmed) return;

    setBulkRequestAction(action);
    try {
      const res = await axios.post('/clusters/requests/bulk-review', {
        requestIds: activeIds,
        action,
        reviewNote: confirm.value || ''
      });
      setSelectedRequestIds([]);
      await loadClusters();
      if (onChanged) onChanged();
      Swal.fire({
        icon: res.data?.skippedCount > 0 ? 'info' : 'success',
        title: isApprove ? 'Bulk Approval Complete' : 'Bulk Rejection Complete',
        text: res.data?.message || `Processed ${res.data?.processedCount || activeIds.length} request(s).`,
        timer: res.data?.skippedCount > 0 ? undefined : 1800,
        showConfirmButton: res.data?.skippedCount > 0
      });
    } catch (err) {
      Swal.fire('Error', err.response?.data?.message || `Could not ${action} selected requests.`, 'error');
    } finally {
      setBulkRequestAction(null);
    }
  };

  const allRoster = useMemo(() => {
    const colorMap = new Map(clusters.map(c => [c._id, c.color || 'indigo']));
    const assigned = clusters.flatMap(c =>
      (c.students || []).map(st => ({
        ...st,
        clusterId: c._id,
        clusterName: c.name,
        clusterColor: c.color || 'indigo'
      }))
    );
    const unassigned = unassignedStudents.map(st => ({
      ...st,
      clusterId: null,
      clusterName: '',
      clusterColor: colorMap.get(st.clusterId) || 'indigo'
    }));
    return [...assigned, ...unassigned].sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  }, [clusters, unassignedStudents]);

  const filteredRoster = useMemo(() => {
    const term = searchTerm.toLowerCase().trim();
    return allRoster.filter(st => {
      const matchesSearch = !term ||
        (st.name || '').toLowerCase().includes(term) ||
        (st.rollNumber || '').toLowerCase().includes(term) ||
        (st.email || '').toLowerCase().includes(term);
      if (!matchesSearch) return false;
      if (rosterFilter === 'all') return true;
      if (rosterFilter === 'unassigned') return !st.clusterId;
      return st.clusterId === rosterFilter;
    });
  }, [allRoster, rosterFilter, searchTerm]);

  const notifyChanged = () => {
    if (typeof onChanged === 'function') onChanged();
  };

  const handleCreateCluster = async (e) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setSaving(true);
    try {
      await axios.post('/clusters', {
        batchId,
        name: newName.trim(),
        color: newColor,
        description: newDesc.trim()
      });
      setNewName('');
      setNewDesc('');
      setNewColor(CLUSTER_COLOR_OPTIONS[(clusters.length + 1) % CLUSTER_COLOR_OPTIONS.length].id);
      await loadClusters();
      notifyChanged();
    } catch (err) {
      Swal.fire('Could Not Create', err.response?.data?.message || 'Error creating cluster.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveEditCluster = async (clusterId) => {
    if (!editName.trim()) return;
    setSaving(true);
    try {
      await axios.put(`/clusters/${clusterId}`, { name: editName.trim(), color: editColor });
      setEditingClusterId(null);
      await loadClusters();
      notifyChanged();
    } catch (err) {
      Swal.fire('Update Failed', err.response?.data?.message || 'Could not update cluster.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteCluster = async (cluster) => {
    const confirm = await Swal.fire({
      title: `Delete "${cluster.name}"?`,
      html: `<p class="text-xs text-slate-600">All <b>${cluster.studentCount || 0}</b> student(s) currently in ${cluster.name} will become Unassigned inside this batch.<br/><br/>Historical attendance, submitted tasks, and shift timeline stay preserved.</p>`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#e11d48',
      confirmButtonText: 'Yes, Delete Cluster'
    });
    if (!confirm.isConfirmed) return;

    setSaving(true);
    try {
      await axios.delete(`/clusters/${cluster._id}`);
      if (rosterFilter === cluster._id) setRosterFilter('all');
      await loadClusters();
      notifyChanged();
    } catch (err) {
      Swal.fire('Delete Failed', err.response?.data?.message || 'Could not delete cluster.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleShiftSelectedStudents = async () => {
    if (selectedStudentIds.length === 0) {
      Swal.fire('No Students Selected', 'Select one or more students to add/shift.', 'warning');
      return;
    }
    if (!targetClusterId) {
      Swal.fire('No Target Cluster', 'Create or choose a cluster first.', 'warning');
      return;
    }

    const targetCluster = clusters.find(c => c._id === targetClusterId);
    const hasShiftingFromOther = allRoster.some(
      st => selectedStudentIds.includes(st._id) && st.clusterId && st.clusterId !== targetClusterId
    );

    if (hasShiftingFromOther) {
      const confirm = await Swal.fire({
        title: `Move to ${targetCluster?.name || 'Cluster'}?`,
        text: 'Students shifting clusters keep all previous attendance, tasks & grades saved up to this point and continue from the new cluster going forward.',
        icon: 'info',
        showCancelButton: true,
        confirmButtonColor: '#6366f1',
        confirmButtonText: 'Confirm Shift'
      });
      if (!confirm.isConfirmed) return;
    }

    setSaving(true);
    try {
      const { data } = await axios.post(`/clusters/${targetClusterId}/students`, {
        studentIds: selectedStudentIds
      });
      setSelectedStudentIds([]);
      await loadClusters();
      notifyChanged();
      Swal.fire({
        icon: 'success',
        title: 'Cluster Updated',
        text: data?.message || 'Students updated cleanly.',
        timer: 1500,
        showConfirmButton: false
      });
    } catch (err) {
      Swal.fire('Shift Failed', err.response?.data?.message || 'Could not assign students.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSingleMove = async (student, newClusterId) => {
    if (!newClusterId) {
      if (!student.clusterId) return;
      await handleRemoveFromCluster(student);
      return;
    }
    if (newClusterId === student.clusterId) return;

    const target = clusters.find(c => c._id === newClusterId);
    if (student.clusterId) {
      const confirm = await Swal.fire({
        title: `Shift ${student.name} to ${target?.name || 'cluster'}?`,
        text: 'Previous attendance & task data will stay saved under the prior cluster up to today, and continue under the new cluster going forward.',
        icon: 'question',
        showCancelButton: true,
        confirmButtonColor: '#6366f1',
        confirmButtonText: 'Yes, Shift'
      });
      if (!confirm.isConfirmed) return;
    }

    setSaving(true);
    try {
      await axios.post(`/clusters/${newClusterId}/students`, { studentIds: [student._id] });
      await loadClusters();
      notifyChanged();
    } catch (err) {
      Swal.fire('Error', err.response?.data?.message || 'Could not shift student.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveFromCluster = async (student) => {
    if (!student.clusterId) return;
    const confirm = await Swal.fire({
      title: `Remove ${student.name} from ${student.clusterName}?`,
      text: 'The student stays enrolled in this batch (marked Unassigned) with all historical records preserved.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#e11d48',
      confirmButtonText: 'Remove from Cluster'
    });
    if (!confirm.isConfirmed) return;

    setSaving(true);
    try {
      await axios.delete(`/clusters/${student.clusterId}/students/${student._id}`);
      await loadClusters();
      notifyChanged();
    } catch (err) {
      Swal.fire('Error', err.response?.data?.message || 'Could not remove student.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleViewHistory = async (student) => {
    setHistoryStudent(student);
    setHistoryLoading(true);
    try {
      const { data } = await axios.get(`/clusters/history/${student._id}?batchId=${batchId}`);
      setHistoryItems(data?.history || []);
    } catch {
      setHistoryItems([]);
    } finally {
      setHistoryLoading(false);
    }
  };

  const totalAssignedCount = useMemo(
    () => clusters.reduce((sum, c) => sum + (c.studentCount || 0), 0),
    [clusters]
  );

  const handleResetAllClusters = async () => {
    if (!batchId || saving) return;
    const confirm = await Swal.fire({
      title: `Reset All Student Clusters?`,
      html: `<p style="font-size:13px;color:#64748b;line-height:1.5;">
        This will unassign <b>${totalAssignedCount}</b> student(s) in <b>${batchName || 'this batch'}</b> so every student can re-apply for their cluster in <b>My Batches</b>.<br/><br/>
        All pending cluster requests will be cleared, and all historical attendance, grades, and task submissions remain safely preserved.
      </p>`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#e11d48',
      cancelButtonColor: '#64748b',
      confirmButtonText: 'Yes, Reset All Student Clusters'
    });
    if (!confirm.isConfirmed) return;

    setSaving(true);
    try {
      const { data } = await axios.post('/clusters/reset', { batchId });
      setSelectedStudentIds([]);
      await loadClusters();
      notifyChanged();
      Swal.fire({
        icon: 'success',
        title: 'Student Clusters Reset',
        text: data?.message || 'All students can now re-apply for their cluster.',
        timer: 2800
      });
    } catch (err) {
      Swal.fire('Reset Failed', err.response?.data?.message || 'Could not reset student clusters.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const toggleSelectAllFiltered = () => {
    const ids = filteredRoster.map(s => s._id);
    const allSelected = ids.length > 0 && ids.every(id => selectedStudentIds.includes(id));
    if (allSelected) {
      setSelectedStudentIds(prev => prev.filter(id => !ids.includes(id)));
    } else {
      setSelectedStudentIds(prev => Array.from(new Set([...prev, ...ids])));
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-3xl w-full max-w-5xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4 shrink-0 bg-slate-50/70 dark:bg-slate-900/90">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0 border border-indigo-500/25">
              <Layers size={20} />
            </div>
            <div className="min-w-0">
              <h2 className="text-lg font-black text-slate-900 dark:text-white truncate">
                Batch Cluster Division {batchName ? `— ${batchName}` : ''}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                Create sectors (Cluster A, Cluster B...), assign or shift students with full historical preservation.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-rose-500 transition-colors cursor-pointer"
          >
            <X size={20} />
          </button>
        </div>

        {/* Modal Tab Switcher + Reset All Clusters Action */}
        <div className="px-6 py-2.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-slate-900 shrink-0">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setModalTab('roster')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                modalTab === 'roster'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
              }`}
            >
              <Users size={13} /> Clusters &amp; Roster
            </button>
            <button
              type="button"
              onClick={() => setModalTab('requests')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                modalTab === 'requests'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
              }`}
            >
              <Clock size={13} /> Join &amp; Shift Requests
              {pendingRequests.length > 0 && (
                <span className="px-1.5 py-0.2 rounded-full text-[10px] font-black bg-amber-400 text-slate-950">
                  {pendingRequests.length}
                </span>
              )}
            </button>
          </div>

          <button
            type="button"
            disabled={saving || loading}
            onClick={handleResetAllClusters}
            title="Clear cluster assignments for all students in this batch so they can re-apply"
            className="px-3 py-1.5 rounded-xl text-xs font-bold bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-900/50 border border-rose-200 dark:border-rose-800/60 flex items-center gap-1.5 cursor-pointer disabled:opacity-50 transition-colors"
          >
            <RotateCcw size={13} />
            Reset All Student Clusters {totalAssignedCount > 0 ? `(${totalAssignedCount})` : ''}
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5 custom-scrollbar">
          {modalTab === 'requests' ? (
            <div className="space-y-3">
              {pendingRequests.length > 0 && (() => {
                const selectedVisibleCount = pendingRequests.filter(r => selectedRequestIds.includes(r._id)).length;
                const allModalSelected = selectedVisibleCount === pendingRequests.length;
                return (
                  <div className="flex flex-wrap items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-2xl bg-indigo-50/70 dark:bg-indigo-500/10 border border-indigo-200 dark:border-indigo-500/30">
                    <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={allModalSelected}
                        onChange={toggleAllModalRequests}
                        disabled={!!bulkRequestAction}
                        className="w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                      />
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                        {allModalSelected ? 'Deselect All' : `Select All (${pendingRequests.length})`}
                      </span>
                      {selectedVisibleCount > 0 && (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-black bg-indigo-600 text-white">
                          {selectedVisibleCount} selected
                        </span>
                      )}
                    </label>
                    <div className="flex items-center gap-2">
                      {selectedVisibleCount > 0 && (
                        <button
                          type="button"
                          onClick={() => setSelectedRequestIds([])}
                          disabled={!!bulkRequestAction}
                          className="px-2.5 py-1.5 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700/60 transition-colors"
                        >
                          Clear
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleModalBulkReview('reject')}
                        disabled={selectedVisibleCount === 0 || !!bulkRequestAction}
                        className="px-3 py-1.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 disabled:opacity-45 text-rose-600 dark:text-rose-300 text-xs font-bold transition-colors"
                      >
                        {bulkRequestAction === 'reject' ? 'Rejecting...' : `Reject (${selectedVisibleCount})`}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleModalBulkReview('approve')}
                        disabled={selectedVisibleCount === 0 || !!bulkRequestAction}
                        className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 text-white text-xs font-bold shadow-sm transition-colors"
                      >
                        {bulkRequestAction === 'approve' ? 'Approving...' : `Approve Selected (${selectedVisibleCount})`}
                      </button>
                    </div>
                  </div>
                );
              })()}
              {pendingRequests.length === 0 ? (
                <div className="p-10 text-center text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-slate-200 dark:border-slate-700">
                  <CheckCircle2 size={32} className="mx-auto mb-2 text-emerald-500 opacity-70" />
                  <p className="font-bold text-slate-700 dark:text-slate-200 text-sm">No pending cluster requests for this batch</p>
                  <p className="text-xs mt-1">Incoming student cluster join and monthly shift requests appear here.</p>
                </div>
              ) : (
                pendingRequests.map(reqItem => {
                  const isBusy = requestActionId === reqItem._id || !!bulkRequestAction;
                  const isSelected = selectedRequestIds.includes(reqItem._id);
                  const monthly = reqItem.monthlyShiftStatus || {};
                  return (
                    <div
                      key={reqItem._id}
                      className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                        isSelected
                          ? 'bg-indigo-50/70 dark:bg-indigo-500/10 border-indigo-400 dark:border-indigo-500/60'
                          : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            disabled={isBusy}
                            onChange={() => toggleRequestSelection(reqItem._id)}
                            aria-label={`Select request from ${reqItem.studentId?.name || 'Student'}`}
                            className="w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer shrink-0"
                          />
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                            reqItem.requestType === 'shift'
                              ? 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-300'
                              : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                          }`}>
                            {reqItem.requestType === 'shift' ? 'Shift' : 'Join'}
                          </span>
                          <span className="font-bold text-sm text-slate-900 dark:text-white">
                            {reqItem.studentId?.name || 'Student'}
                          </span>
                          <span className="text-xs font-mono text-slate-500">
                            ({reqItem.studentId?.rollNumber || 'N/A'})
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          {reqItem.fromClusterNameSnapshot ? (
                            <>
                              <ClusterBadge name={reqItem.fromClusterNameSnapshot} color={reqItem.fromClusterId?.color || 'indigo'} size="xs" />
                              <ArrowRightLeft size={12} className="text-slate-400" />
                            </>
                          ) : (
                            <span className="text-slate-400">Unassigned →</span>
                          )}
                          <ClusterBadge name={reqItem.targetClusterNameSnapshot} color={reqItem.targetClusterId?.color || 'emerald'} size="xs" />
                          {(reqItem.requestType === 'shift' || reqItem.requestType === 'preference_update') && (
                            <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
                              Monthly Changes Used: {monthly.shiftsUsedThisMonth || 0}/{monthly.monthlyShiftLimit || 3}
                            </span>
                          )}
                        </div>
                        {reqItem.reason && (
                          <p className="text-xs text-slate-600 dark:text-slate-300 italic">"{reqItem.reason}"</p>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleModalReviewRequest(reqItem, 'reject')}
                          className="px-3 py-1.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 text-xs font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        >
                          <XCircle size={13} /> Reject
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleModalReviewRequest(reqItem, 'approve')}
                          className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        >
                          {isBusy ? <Loader2 size={13} className="animate-spin" /> : <CheckCircle2 size={13} />} Approve
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          ) : (
            <>
          {/* History Sub-panel */}
          {historyStudent && (
            <div className="p-4 rounded-2xl bg-indigo-50/60 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800/60 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-black uppercase tracking-wider text-indigo-700 dark:text-indigo-300 flex items-center gap-2">
                  <History size={14} /> Cluster Timeline — {historyStudent.name} ({historyStudent.rollNumber || 'N/A'})
                </h3>
                <button
                  onClick={() => setHistoryStudent(null)}
                  className="text-xs font-bold text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer"
                >
                  Close Timeline
                </button>
              </div>
              {historyLoading ? (
                <div className="flex items-center gap-2 text-xs text-slate-500 py-2">
                  <Loader2 size={14} className="animate-spin" /> Loading shift history...
                </div>
              ) : historyItems.length === 0 ? (
                <p className="text-xs text-slate-500">No cluster assignments recorded yet for this student.</p>
              ) : (
                <div className="space-y-2">
                  {historyItems.map((h, i) => (
                    <div
                      key={h._id || i}
                      className="flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-slate-900 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs"
                    >
                      <div className="flex items-center gap-2">
                        <ClusterBadge
                          name={h.clusterNameSnapshot || h.clusterId?.name || 'Cluster'}
                          color={h.clusterId?.color || 'indigo'}
                        />
                        <span className="text-slate-500 dark:text-slate-400 font-medium capitalize">
                          ({(h.shiftReason || 'assigned').replace('_', ' ')})
                        </span>
                      </div>
                      <div className="font-mono text-[11px] text-slate-600 dark:text-slate-300">
                        Joined: <b>{h.joinedDateStr}</b>
                        {h.leftDateStr ? <> → Left: <b>{h.leftDateStr}</b></> : <span className="ml-2 text-emerald-600 dark:text-emerald-400 font-bold">• Active Now</span>}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Create Cluster Form + Existing Clusters Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <form
              onSubmit={handleCreateCluster}
              className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3"
            >
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                <Plus size={14} className="text-indigo-500" /> Create Cluster
              </h3>
              <input
                type="text"
                placeholder="e.g., Cluster A, Track 1..."
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                maxLength={40}
                className="w-full px-3 py-2 text-xs font-semibold rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500"
                required
              />
              <input
                type="text"
                placeholder="Optional note / focus (e.g., Java + DSA)"
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 focus:outline-none focus:border-indigo-500"
              />
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  {CLUSTER_COLOR_OPTIONS.map(c => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setNewColor(c.id)}
                      title={c.label}
                      className={`w-5 h-5 rounded-full ${c.dot} cursor-pointer transition-transform ${
                        newColor === c.id ? 'ring-2 ring-offset-2 ring-indigo-500 dark:ring-offset-slate-800 scale-110' : 'opacity-70 hover:opacity-100'
                      }`}
                    />
                  ))}
                </div>
                <button
                  type="submit"
                  disabled={saving || !newName.trim()}
                  className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer"
                >
                  {saving ? <Loader2 size={12} className="animate-spin" /> : <Plus size={13} />}
                  Add Cluster
                </button>
              </div>
            </form>

            {/* Clusters Cards */}
            <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3 content-start">
              {loading && clusters.length === 0 ? (
                <div className="col-span-full py-8 flex items-center justify-center text-slate-400 text-xs gap-2">
                  <Loader2 size={16} className="animate-spin" /> Loading clusters...
                </div>
              ) : clusters.length === 0 ? (
                <div className="col-span-full p-6 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 text-center text-slate-500 dark:text-slate-400 text-xs">
                  No clusters created yet for this batch. Create <b>Cluster A</b> and <b>Cluster B</b> to divide students.
                </div>
              ) : (
                clusters.map(c => (
                  <div
                    key={c._id}
                    className={`p-3.5 rounded-2xl border transition-all ${
                      rosterFilter === c._id
                        ? 'bg-indigo-50/70 dark:bg-indigo-950/30 border-indigo-400 dark:border-indigo-600'
                        : 'bg-white dark:bg-slate-800/50 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {editingClusterId === c._id ? (
                      <div className="space-y-2">
                        <input
                          type="text"
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          className="w-full px-2.5 py-1.5 text-xs font-bold rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-600 text-slate-900 dark:text-white"
                        />
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1">
                            {CLUSTER_COLOR_OPTIONS.map(opt => (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => setEditColor(opt.id)}
                                className={`w-4 h-4 rounded-full ${opt.dot} cursor-pointer ${
                                  editColor === opt.id ? 'ring-2 ring-indigo-500 scale-110' : 'opacity-60'
                                }`}
                              />
                            ))}
                          </div>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleSaveEditCluster(c._id)}
                              className="p-1.5 bg-emerald-600 text-white rounded-lg cursor-pointer"
                            >
                              <Check size={12} />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingClusterId(null)}
                              className="p-1.5 bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-lg cursor-pointer"
                            >
                              <X size={12} />
                            </button>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <ClusterBadge name={c.name} color={c.color} size="sm" />
                            <span className="text-xs font-black text-slate-700 dark:text-slate-200">
                              {c.studentCount || 0} students
                            </span>
                          </div>
                          {c.description && (
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 line-clamp-1">{c.description}</p>
                          )}
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingClusterId(c._id);
                              setEditName(c.name);
                              setEditColor(c.color || 'indigo');
                            }}
                            title="Rename Cluster"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-500 hover:bg-indigo-50 dark:hover:bg-indigo-900/30 cursor-pointer"
                          >
                            <Edit2 size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteCluster(c)}
                            title="Delete Cluster"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-900/30 cursor-pointer"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Preservation Notice */}
          <div className="px-3.5 py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 flex items-center gap-2 text-xs text-emerald-800 dark:text-emerald-300">
            <ShieldCheck size={16} className="shrink-0 text-emerald-500" />
            <span>
              <b>Data Preservation Guarantee:</b> Shifting or removing a student preserves all attendance hours, grades, and submitted tasks up to the exact shift date, and continues seamlessly under the new cluster.
            </span>
          </div>

          {/* Student Assignment & Bulk Shift Toolbar */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-white dark:bg-slate-900">
            <div className="p-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-slate-50/70 dark:bg-slate-800/40">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative w-56">
                  <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Search student or roll..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <select
                  value={rosterFilter}
                  onChange={(e) => setRosterFilter(e.target.value)}
                  className="px-3 py-1.5 text-xs font-bold rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  <option value="all">All Students ({allRoster.length})</option>
                  <option value="unassigned">Unassigned ({unassignedStudents.length})</option>
                  {clusters.map(c => (
                    <option key={c._id} value={c._id}>{c.name} ({c.studentCount || 0})</option>
                  ))}
                </select>
              </div>

              {clusters.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                    {selectedStudentIds.length} selected:
                  </span>
                  <select
                    value={targetClusterId}
                    onChange={(e) => setTargetClusterId(e.target.value)}
                    className="px-3 py-1.5 text-xs font-bold rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    {clusters.map(c => (
                      <option key={c._id} value={c._id}>Move to {c.name}</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={saving || selectedStudentIds.length === 0 || !targetClusterId}
                    onClick={handleShiftSelectedStudents}
                    className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer"
                  >
                    <ArrowRightLeft size={13} /> Assign / Shift Selected
                  </button>
                </div>
              )}
            </div>

            <div className="max-h-72 overflow-y-auto custom-scrollbar divide-y divide-slate-100 dark:divide-slate-800">
              {filteredRoster.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-500">
                  <Users size={24} className="mx-auto mb-1 opacity-40" />
                  No students match the current filter.
                </div>
              ) : (
                <>
                  <div className="px-4 py-2 bg-slate-50 dark:bg-slate-800/60 flex items-center gap-3 text-[10px] font-black uppercase tracking-wider text-slate-500">
                    <input
                      type="checkbox"
                      checked={filteredRoster.length > 0 && filteredRoster.every(s => selectedStudentIds.includes(s._id))}
                      onChange={toggleSelectAllFiltered}
                      className="rounded border-slate-300 dark:border-slate-600 text-indigo-600 cursor-pointer"
                    />
                    <span className="flex-1">Student</span>
                    <span className="w-36 text-center hidden sm:block">Current Cluster</span>
                    <span className="w-44 text-right">Shift / Actions</span>
                  </div>
                  {filteredRoster.map(st => {
                    const isChecked = selectedStudentIds.includes(st._id);
                    return (
                      <div
                        key={st._id}
                        className={`px-4 py-2.5 flex items-center gap-3 text-xs hover:bg-slate-50 dark:hover:bg-slate-800/40 ${
                          isChecked ? 'bg-indigo-50/50 dark:bg-indigo-950/20' : ''
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() =>
                            setSelectedStudentIds(prev =>
                              prev.includes(st._id) ? prev.filter(id => id !== st._id) : [...prev, st._id]
                            )
                          }
                          className="rounded border-slate-300 dark:border-slate-600 text-indigo-600 cursor-pointer"
                        />
                        <div className="flex-1 min-w-0">
                          <p className="font-bold text-slate-800 dark:text-slate-100 truncate">{st.name}</p>
                          <p className="text-[10px] text-slate-500 font-mono truncate">{st.rollNumber || st.email}</p>
                        </div>
                        <div className="w-36 hidden sm:flex justify-center">
                          {st.clusterName ? (
                            <ClusterBadge name={st.clusterName} color={st.clusterColor} />
                          ) : (
                            <span className="text-[10px] font-bold text-slate-400 uppercase">Unassigned</span>
                          )}
                        </div>
                        <div className="w-44 flex items-center justify-end gap-1.5 shrink-0">
                          {clusters.length > 0 && (
                            <select
                              value={st.clusterId || ''}
                              disabled={saving}
                              onChange={(e) => handleSingleMove(st, e.target.value)}
                              className="px-2 py-1 text-[11px] font-semibold rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer max-w-[115px]"
                            >
                              <option value="">Unassigned</option>
                              {clusters.map(c => (
                                <option key={c._id} value={c._id}>{c.name}</option>
                              ))}
                            </select>
                          )}
                          {st.clusterId && (
                            <button
                              type="button"
                              onClick={() => handleRemoveFromCluster(st)}
                              disabled={saving}
                              title="Remove from Cluster"
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-900/30 cursor-pointer"
                            >
                              <UserMinus size={13} />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleViewHistory(st)}
                            title="View Cluster Shift History"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-500 hover:bg-indigo-50 dark:hover:bg-indigo-900/30 cursor-pointer"
                          >
                            <History size={13} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </>
              )}
            </div>
          </div>
          </>
          )}
        </div>
      </div>
    </div>
  );
};

export default ClusterManagerModal;
