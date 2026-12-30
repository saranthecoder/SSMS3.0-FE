import { useEffect, useState, useCallback, useMemo } from 'react';
import axios from 'axios';
import Swal from 'sweetalert2';
import {
  Maximize2,
  ShieldAlert,
  ShieldCheck,
  RefreshCw,
  Search,
  Coins,
  Clock,
  Users,
  AlertTriangle,
  WifiOff,
  Loader2,
  Power,
  UserPlus,
  UserCheck,
  RotateCcw,
  Calendar
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import SaruAiAvatar from './SaruAiAvatar';

const getTodayISTDateStr = () => {
  try {
    return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
};

const STATUS_BADGE_MAP = {
  in_focus: {
    label: 'In Focus (Locked)',
    cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
    dot: 'bg-emerald-500'
  },
  violated: {
    label: 'Left Focus / Violating',
    cls: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/40',
    dot: 'bg-rose-500 animate-ping'
  },
  awaiting_entry: {
    label: 'Awaiting Entry Gate',
    cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/35',
    dot: 'bg-amber-500'
  },
  offline: {
    label: 'Checked-In (Offline)',
    cls: 'bg-slate-200/80 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-300 dark:border-slate-700',
    dot: 'bg-slate-400'
  },
  released: {
    label: 'Released by Mentor',
    cls: 'bg-teal-500/15 text-teal-700 dark:text-teal-300 border-teal-500/30',
    dot: 'bg-teal-500'
  },
  not_checked_in: {
    label: 'Not Checked In (Exempt)',
    cls: 'bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/25',
    dot: 'bg-sky-400'
  }
};

const VIOLATION_TYPE_LABEL = {
  exit: 'Exited Full-Screen',
  app_switch: 'Switched App / Windows Key',
  tab_switch: 'Tab / Desktop Shift',
  window_blur: 'Left Application Window',
  interval_10s: '>10s Outside Focus',
  initial_grace_expired: 'Grace Period Expired'
};

const FocusModeMonitorPanel = ({ compactModal = false, onCloseModal = null }) => {
  const { activeBatch, socket, updateBatchFocusModeState } = useAuth();
  const batchId = activeBatch?._id || '';

  const [monitorData, setMonitorData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [updatingStudents, setUpdatingStudents] = useState(false);
  const [refundingStudentId, setRefundingStudentId] = useState('');
  const [selectedDateStr, setSelectedDateStr] = useState(() => getTodayISTDateStr());
  const [selectedIds, setSelectedIds] = useState([]);
  const [activeTab, setActiveTab] = useState('students'); // 'students' | 'logs'
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'violated' | 'in_focus' | 'awaiting_entry' | 'offline' | 'released' | 'not_checked_in'
  const [confidenceFilter, setConfidenceFilter] = useState('all'); // 'all' | 'high' | 'low'
  const [searchQuery, setSearchQuery] = useState('');

  const fetchMonitorData = useCallback(async ({ silent = false } = {}) => {
    if (!batchId) return;
    try {
      if (!silent) setLoading(true);
      const { data } = await axios.get(`/batches/${batchId}/focus-mode/logs`, {
        params: { dateStr: selectedDateStr },
        _forceRefresh: true
      });
      setMonitorData(data);
    } catch {
      // Non-blocking error
    } finally {
      setLoading(false);
    }
  }, [batchId, selectedDateStr]);

  useEffect(() => {
    setSelectedIds([]);
    fetchMonitorData();
  }, [fetchMonitorData]);

  useEffect(() => {
    if (!socket || !batchId) return undefined;
    let debounceTimer = null;
    const scheduleRefresh = () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        fetchMonitorData({ silent: true });
      }, 350);
    };
    const onBatchMatch = (payload) => {
      if (!payload?.batchId || String(payload.batchId) === String(batchId)) {
        scheduleRefresh();
      }
    };
    socket.on('focus-mode-log-added', onBatchMatch);
    socket.on('focus-mode-presence-updated', onBatchMatch);
    socket.on('focus-mode-updated', onBatchMatch);
    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      socket.off('focus-mode-log-added', onBatchMatch);
      socket.off('focus-mode-presence-updated', onBatchMatch);
      socket.off('focus-mode-updated', onBatchMatch);
    };
  }, [socket, batchId, fetchMonitorData]);

  const handleToggleFocus = async () => {
    if (!activeBatch?._id || toggling) return;
    const enableTarget = !Boolean(monitorData?.focusModeEnabled ?? activeBatch.focusModeEnabled);

    if (enableTarget) {
      const confirm = await Swal.fire({
        icon: 'warning',
        title: `Turn ON Focus Mode for ${activeBatch.batchName}?`,
        html: `<div class="text-left text-xs space-y-1.5">
          <p>Checked-in students will be prompted to enter <b>Focus Full-Screen Mode</b> cleanly.</p>
          <p>• Accidental exits get a <b>5-second grace warning</b> (0 coins cut if returned in time); staying outside deducts <b>10% coins every 10s</b>.</p>
          <p>• You can also <b>Release individual students</b> anytime or select &amp; add specific students even when batch Focus Mode is OFF.</p>
        </div>`,
        showCancelButton: true,
        confirmButtonText: 'Turn ON Focus Mode',
        confirmButtonColor: '#e11d48'
      });
      if (!confirm.isConfirmed) return;
    }

    try {
      setToggling(true);
      const { data } = await axios.put(`/batches/${activeBatch._id}/focus-mode`, { enabled: enableTarget });
      updateBatchFocusModeState({
        batchId: activeBatch._id,
        focusModeEnabled: Boolean(data.focusModeEnabled),
        focusModeStartedAt: data.focusModeStartedAt || null,
        clearStudentOverrides: true
      });
      setSelectedIds([]);
      await fetchMonitorData({ silent: true });
      if (!data.focusModeEnabled && compactModal && onCloseModal) {
        onCloseModal();
      }
    } catch (err) {
      Swal.fire('Focus Mode Error', err.response?.data?.message || 'Unable to toggle Focus Mode.', 'error');
    } finally {
      setToggling(false);
    }
  };

  const applyStudentFocusOverride = async (studentIds, action) => {
    if (!batchId || !Array.isArray(studentIds) || studentIds.length === 0 || updatingStudents) return;
    try {
      setUpdatingStudents(true);
      await axios.put(`/batches/${batchId}/focus-mode/students`, {
        studentIds,
        action
      });
      setSelectedIds((prev) => prev.filter((id) => !studentIds.includes(id)));
      await fetchMonitorData({ silent: true });
    } catch (err) {
      Swal.fire('Focus Update Error', err.response?.data?.message || 'Unable to update student Focus Mode state.', 'error');
    } finally {
      setUpdatingStudents(false);
    }
  };

  const handleResendCoinsForStudent = async (student) => {
    if (!batchId || !student?.studentId || refundingStudentId) return;
    const unrefundedAmount = Number(student.unrefundedTodayCoins) || 0;
    if (unrefundedAmount <= 0) return;
    const confirm = await Swal.fire({
      title: `Resend +${unrefundedAmount} Coins?`,
      html: `<p style="font-size:13px;line-height:1.5;">Resend Focus Mode penalty coins taken from <b>${student.name}</b>${student.rollNumber ? ` (${student.rollNumber})` : ''} on <b>${selectedDateStr}</b>?</p>`,
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: `Yes, Resend +${unrefundedAmount} Coins`,
      confirmButtonColor: '#10b981'
    });
    if (!confirm.isConfirmed) return;

    const sIdStr = String(student.studentId);
    try {
      setRefundingStudentId(sIdStr);
      const { data } = await axios.post(`/batches/${batchId}/focus-mode/refund`, {
        studentId: sIdStr,
        dateStr: selectedDateStr
      });
      await fetchMonitorData({ silent: true });
      if (data?.refunded) {
        Swal.fire({
          icon: 'success',
          title: `Resent +${data.refundedCoins} Coins`,
          text: `${student.name}'s new balance is ${data.remainingCoins} Coins.`,
          timer: 2600,
          showConfirmButton: false
        });
      } else {
        Swal.fire('Nothing to Resend', 'All Focus Mode penalty coins for that date were already refunded.', 'info');
      }
    } catch (err) {
      Swal.fire('Resend Coins Error', err.response?.data?.message || 'Unable to resend Focus Mode coins.', 'error');
    } finally {
      setRefundingStudentId('');
    }
  };

  const focusEnabled = Boolean(monitorData?.focusModeEnabled ?? activeBatch?.focusModeEnabled);
  const summary = monitorData?.summary || {};
  const students = monitorData?.students || [];
  const logs = monitorData?.logs || [];

  const logConfidenceCounts = useMemo(() => {
    let high = 0;
    let low = 0;
    for (const l of logs) {
      if (l.confidenceLevel === 'high') high += 1;
      else if (l.confidenceLevel === 'low') low += 1;
    }
    return { high, low };
  }, [logs]);

  const filteredLogs = useMemo(() => {
    if (confidenceFilter === 'all') return logs;
    return logs.filter((l) => l.confidenceLevel === confidenceFilter);
  }, [logs, confidenceFilter]);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return students.filter((s) => {
      if (statusFilter !== 'all' && s.liveStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        String(s.name || '').toLowerCase().includes(q) ||
        String(s.rollNumber || '').toLowerCase().includes(q) ||
        String(s.clusterName || '').toLowerCase().includes(q)
      );
    });
  }, [students, statusFilter, searchQuery]);

  const selectableFilteredIds = useMemo(
    () => filteredStudents.filter((s) => s.isCheckedIn).map((s) => String(s.studentId)),
    [filteredStudents]
  );

  const allSelectableSelected =
    selectableFilteredIds.length > 0 &&
    selectableFilteredIds.every((id) => selectedIds.includes(id));

  const toggleSelectStudent = (studentId) => {
    const idStr = String(studentId);
    setSelectedIds((prev) => (prev.includes(idStr) ? prev.filter((x) => x !== idStr) : [...prev, idStr]));
  };

  const toggleSelectAllCheckedIn = () => {
    if (allSelectableSelected) {
      setSelectedIds((prev) => prev.filter((id) => !selectableFilteredIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...selectableFilteredIds])));
    }
  };

  if (!activeBatch?._id) {
    return (
      <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
        Select an active batch to monitor Focus Mode students.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Control Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
        <div className="flex items-center gap-3 min-w-0">
          <div className={`p-2.5 rounded-xl shrink-0 ${focusEnabled ? 'bg-rose-500/15 text-rose-500' : 'bg-indigo-500/15 text-indigo-500'}`}>
            <Maximize2 size={20} />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white truncate">
                {activeBatch.batchName}
              </h2>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase border ${
                focusEnabled
                  ? 'bg-rose-500/15 text-rose-600 dark:text-rose-300 border-rose-500/35'
                  : summary.targetedFocusCount > 0
                    ? 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 border-indigo-500/35'
                    : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-600'
              }`}>
                {focusEnabled
                  ? 'Batch Focus ON'
                  : summary.targetedFocusCount > 0
                    ? `${summary.targetedFocusCount} Selected in Focus`
                    : 'Focus Mode OFF'}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Active for <b>checked-in students only</b> — supports individual release &amp; selective student Focus Mode.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <label className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200">
            <Calendar size={13} className="text-indigo-500 shrink-0" />
            <input
              type="date"
              value={selectedDateStr}
              max={getTodayISTDateStr()}
              onChange={(e) => {
                if (e.target.value) setSelectedDateStr(e.target.value);
              }}
              className="bg-transparent text-xs font-bold outline-none cursor-pointer"
              title="Inspect Focus Mode penalties for this date (IST)"
            />
          </label>
          <button
            type="button"
            onClick={() => fetchMonitorData()}
            disabled={loading}
            className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-60"
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
            Refresh
          </button>
          <button
            type="button"
            onClick={handleToggleFocus}
            disabled={toggling}
            className={`px-4 py-2 rounded-xl text-white text-xs font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-60 shadow-sm ${
              focusEnabled ? 'bg-rose-600 hover:bg-rose-500' : 'bg-emerald-600 hover:bg-emerald-500'
            }`}
          >
            <Power size={13} />
            {toggling ? 'Updating...' : focusEnabled ? 'Exit / Turn OFF Focus Mode' : 'Turn ON Focus Mode (All Checked-In)'}
          </button>
        </div>
      </div>

      {/* Live Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        <div className="p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-800/40">
          <p className="text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
            <ShieldCheck size={11} /> In Focus
          </p>
          <p className="text-xl font-black text-emerald-700 dark:text-emerald-300 mt-0.5">{summary.inFocusCount ?? 0}</p>
        </div>
        <div className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/25 border border-rose-200 dark:border-rose-800/40">
          <p className="text-[10px] font-bold uppercase text-rose-700 dark:text-rose-300 flex items-center gap-1">
            <ShieldAlert size={11} /> Violating Now
          </p>
          <p className="text-xl font-black text-rose-700 dark:text-rose-300 mt-0.5">{summary.violatedCount ?? 0}</p>
        </div>
        <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-800/40">
          <p className="text-[10px] font-bold uppercase text-amber-700 dark:text-amber-300 flex items-center gap-1">
            <Clock size={11} /> Awaiting Entry
          </p>
          <p className="text-xl font-black text-amber-700 dark:text-amber-300 mt-0.5">{summary.awaitingCount ?? 0}</p>
        </div>
        <div className="p-3 rounded-2xl bg-sky-50 dark:bg-sky-950/25 border border-sky-200 dark:border-sky-800/40">
          <p className="text-[10px] font-bold uppercase text-sky-700 dark:text-sky-300 flex items-center gap-1">
            <WifiOff size={11} /> Exempt (No Check-In)
          </p>
          <p className="text-xl font-black text-sky-700 dark:text-sky-300 mt-0.5">{summary.notCheckedInCount ?? 0}</p>
        </div>
        <div className="p-3 rounded-2xl bg-orange-50 dark:bg-orange-950/25 border border-orange-200 dark:border-orange-800/40">
          <p className="text-[10px] font-bold uppercase text-orange-700 dark:text-orange-300 flex items-center gap-1">
            <Coins size={11} /> Coins Cut ({selectedDateStr === getTodayISTDateStr() ? 'Today' : selectedDateStr})
          </p>
          <p className="text-xl font-black text-orange-700 dark:text-orange-300 mt-0.5">{summary.totalCoinsDeducted ?? 0}</p>
          {(summary.totalRefundedCoins ?? 0) > 0 && (
            <p className="text-[10px] font-bold text-emerald-600 dark:text-emerald-300 mt-0.5">
              +{summary.totalRefundedCoins} Resent
            </p>
          )}
        </div>
        <div className="p-3 rounded-2xl bg-purple-50 dark:bg-purple-950/25 border border-purple-200 dark:border-purple-800/40">
          <p className="text-[10px] font-bold uppercase text-purple-700 dark:text-purple-300 flex items-center gap-1">
            <AlertTriangle size={11} /> Exits / Warnings
          </p>
          <p className="text-xl font-black text-purple-700 dark:text-purple-300 mt-0.5">
            {summary.totalExits ?? 0} <span className="text-xs font-bold opacity-75">({summary.warningCardsTriggered ?? 0})</span>
          </p>
        </div>
      </div>

      {/* Tabs + Filters */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800/80 p-1 rounded-xl">
          <button
            type="button"
            onClick={() => setActiveTab('students')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'students'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <Users size={13} /> Students ({students.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('logs')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'logs'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <SaruAiAvatar size={13} /> Penalty Timeline ({logs.length})
          </button>
        </div>

        {activeTab === 'students' && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search name or roll..."
                className="pl-8 pr-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <option value="all">All Statuses</option>
              <option value="violated">Violating / Left Focus</option>
              <option value="in_focus">In Focus (Locked)</option>
              <option value="awaiting_entry">Awaiting Entry Gate</option>
              <option value="offline">Checked-In (Offline)</option>
              <option value="released">Released by Mentor</option>
              <option value="not_checked_in">Not Checked In (Exempt)</option>
            </select>
          </div>
        )}
      </div>

      {/* Multi-Select Bulk Action Bar for Checked-In Students */}
      {activeTab === 'students' && selectableFilteredIds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/25 border border-indigo-200/80 dark:border-indigo-800/40 text-xs">
          <label className="flex items-center gap-2 font-bold text-slate-700 dark:text-slate-200 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={allSelectableSelected}
              onChange={toggleSelectAllCheckedIn}
              className="w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
            />
            <span>
              Select All Checked-In ({selectableFilteredIds.length})
              {selectedIds.length > 0 ? ` — ${selectedIds.length} selected` : ''}
            </span>
          </label>

          {selectedIds.length > 0 && (
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                disabled={updatingStudents}
                onClick={() => applyStudentFocusOverride(selectedIds, 'include')}
                className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-[11px] flex items-center gap-1 cursor-pointer disabled:opacity-60"
              >
                <UserPlus size={12} /> Add Selected to Focus ({selectedIds.length})
              </button>
              <button
                type="button"
                disabled={updatingStudents}
                onClick={() => applyStudentFocusOverride(selectedIds, 'release')}
                className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-bold text-[11px] flex items-center gap-1 cursor-pointer disabled:opacity-60"
              >
                <UserCheck size={12} /> Release Selected from Focus
              </button>
            </div>
          )}
        </div>
      )}

      {loading && !monitorData ? (
        <div className="py-10 flex items-center justify-center">
          <Loader2 size={22} className="animate-spin text-indigo-500" />
        </div>
      ) : activeTab === 'students' ? (
        filteredStudents.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-700 rounded-2xl">
            No students match the selected filter.
          </div>
        ) : (
          <div className="space-y-2 max-h-[55vh] overflow-y-auto pr-1">
            {filteredStudents.map((s) => {
              const idStr = String(s.studentId);
              const isSelected = selectedIds.includes(idStr);
              const badge = STATUS_BADGE_MAP[s.liveStatus] || STATUS_BADGE_MAP.offline;
              return (
                <div
                  key={idStr}
                  className={`flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border text-xs transition-colors ${
                    isSelected
                      ? 'bg-indigo-50/70 dark:bg-indigo-950/30 border-indigo-400 dark:border-indigo-700'
                      : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200/80 dark:border-slate-700/60'
                  }`}
                >
                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                    {s.isCheckedIn ? (
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleSelectStudent(idStr)}
                        className="mt-1 w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer shrink-0"
                        aria-label={`Select ${s.name}`}
                      />
                    ) : (
                      <span className="w-4 shrink-0" />
                    )}

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-slate-900 dark:text-white truncate">{s.name}</span>
                        {s.rollNumber && (
                          <span className="font-mono text-[11px] font-bold text-indigo-600 dark:text-indigo-400">
                            {s.rollNumber}
                          </span>
                        )}
                        {s.clusterName && (
                          <span className="px-1.5 py-0.5 rounded bg-slate-200/80 dark:bg-slate-700 text-[10px] font-bold text-slate-600 dark:text-slate-300">
                            {s.clusterName}
                          </span>
                        )}
                        {s.effectiveFocusReason === 'individually_included' && (
                          <span className="px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 text-[10px] font-bold">
                            Focus Added
                          </span>
                        )}
                        {s.isTestStudent && (
                          <span className="px-1.5 py-0.5 rounded bg-purple-500/15 text-purple-600 dark:text-purple-300 text-[10px] font-bold">
                            Test Account
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                        {s.lastLogReason
                          ? `${s.lastLogReason} • ${s.lastLogAt ? new Date(s.lastLogAt).toLocaleTimeString('en-IN', { timeStyle: 'short' }) : ''}`
                          : `Balance: ${s.coins} Coins • ${s.activeWarningCount} Warning Card(s)`}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 flex-wrap">
                    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-bold ${badge.cls}`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${badge.dot}`} />
                      {badge.label}
                    </span>
                    <span className="px-2 py-1 rounded-lg bg-slate-200/70 dark:bg-slate-700/70 font-mono text-[11px] font-bold text-slate-700 dark:text-slate-200">
                      {s.todayViolations}/5 Exits
                    </span>
                    {s.todayCoinsDeducted > 0 && (
                      <span className="px-2 py-1 rounded-lg bg-rose-500/15 text-rose-700 dark:text-rose-300 font-mono text-[11px] font-bold">
                        -{s.todayCoinsDeducted} Coins
                      </span>
                    )}
                    {s.todayRefundedCoins > 0 && (
                      <span className="px-2 py-1 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-mono text-[11px] font-bold">
                        Resent +{s.todayRefundedCoins}
                      </span>
                    )}
                    {s.unrefundedTodayCoins > 0 && (
                      <button
                        type="button"
                        disabled={refundingStudentId === idStr}
                        onClick={() => handleResendCoinsForStudent(s)}
                        className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] flex items-center gap-1 cursor-pointer disabled:opacity-60"
                        title={`Resend +${s.unrefundedTodayCoins} Focus Mode penalty coins for ${selectedDateStr}`}
                      >
                        <RotateCcw size={12} className={refundingStudentId === idStr ? 'animate-spin' : ''} />
                        {refundingStudentId === idStr ? 'Resending...' : `Resend +${s.unrefundedTodayCoins}`}
                      </button>
                    )}
                    {s.isCheckedIn && (
                      s.effectiveFocusActive ? (
                        <button
                          type="button"
                          disabled={updatingStudents}
                          onClick={() => applyStudentFocusOverride([idStr], 'release')}
                          className="px-2.5 py-1 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-bold text-[11px] flex items-center gap-1 cursor-pointer disabled:opacity-60"
                          title="Release this student from Focus Mode"
                        >
                          <UserCheck size={12} /> Release
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={updatingStudents}
                          onClick={() => applyStudentFocusOverride([idStr], 'include')}
                          className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-[11px] flex items-center gap-1 cursor-pointer disabled:opacity-60"
                          title="Put this student into Focus Mode"
                        >
                          <UserPlus size={12} /> Add to Focus
                        </button>
                      )
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : logs.length === 0 ? (
        <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-700 rounded-2xl">
          No Focus Mode violations recorded for {selectedDateStr}.
        </div>
      ) : (
        <div className="space-y-2.5">
          {/* Confidence filter bar for quick false-positive triage */}
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            {[
              { id: 'all', label: `All Logs (${logs.length})` },
              { id: 'high', label: `High Confidence (${logConfidenceCounts.high})` },
              { id: 'low', label: `Low Confidence / Blur Only (${logConfidenceCounts.low})` }
            ].map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={() => setConfidenceFilter(chip.id)}
                className={`px-2.5 py-1 rounded-full border font-bold cursor-pointer transition-colors ${
                  confidenceFilter === chip.id
                    ? chip.id === 'low'
                      ? 'bg-amber-500 text-slate-950 border-amber-500'
                      : chip.id === 'high'
                        ? 'bg-rose-600 text-white border-rose-600'
                        : 'bg-indigo-600 text-white border-indigo-600'
                    : 'bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {chip.label}
              </button>
            ))}
          </div>

          <div className="space-y-2 max-h-[55vh] overflow-y-auto pr-1">
            {filteredLogs.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-700 rounded-2xl">
                No {confidenceFilter} confidence logs for {selectedDateStr}.
              </div>
            ) : (
              filteredLogs.map((log) => {
                const ev = log.evidence || {};
                const hasEvidence =
                  typeof ev.isFullscreen === 'boolean' ||
                  typeof ev.isHidden === 'boolean' ||
                  Boolean(ev.routePath) ||
                  ev.durationOutsideMs > 0 ||
                  ev.strikeInIncident > 0;
                const outsideSec = ev.durationOutsideMs > 0 ? Math.max(1, Math.round(ev.durationOutsideMs / 1000)) : 0;
                return (
                  <div
                    key={log._id}
                    className="flex flex-wrap items-start justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/60 text-xs"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="font-bold text-slate-900 dark:text-white truncate">
                          {log.studentName || 'Student'}{' '}
                          {log.studentRollNumber ? <span className="font-mono text-[11px] text-indigo-500">({log.studentRollNumber})</span> : ''}
                        </p>
                        {log.confidenceLevel === 'high' && (
                          <span
                            className="px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/35 text-[10px] font-black"
                            title="Student actually switched tab/minimized or exited full-screen"
                          >
                            High Confidence
                          </span>
                        )}
                        {log.confidenceLevel === 'low' && (
                          <span
                            className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/40 text-[10px] font-black"
                            title="Focus lost while staying Full-Screen & Visible — possible OS popup or notification"
                          >
                            Low Confidence • Blur Only
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {VIOLATION_TYPE_LABEL[log.violationType] || log.violationType}
                        {log.dailyExitCount ? ` (#${log.dailyExitCount} on ${log.dateStr || selectedDateStr})` : ''}
                        {' • '}
                        {new Date(log.createdAt).toLocaleTimeString('en-IN', { timeStyle: 'short' })}
                      </p>
                      {hasEvidence && (
                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                          {typeof ev.isFullscreen === 'boolean' && (
                            <span className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold ${ev.isFullscreen ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300' : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'}`}>
                              FS: {ev.isFullscreen ? 'Yes' : 'Exited'}
                            </span>
                          )}
                          {typeof ev.isHidden === 'boolean' && (
                            <span className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold ${ev.isHidden ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300' : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'}`}>
                              Tab: {ev.isHidden ? 'Hidden' : 'Visible'}
                            </span>
                          )}
                          {outsideSec > 0 && (
                            <span className="px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-slate-700/70 text-[10px] font-mono font-bold text-slate-700 dark:text-slate-200">
                              Outside: {outsideSec}s
                            </span>
                          )}
                          {ev.strikeInIncident > 0 && (
                            <span className="px-1.5 py-0.5 rounded bg-indigo-500/15 text-[10px] font-mono font-bold text-indigo-700 dark:text-indigo-300">
                              Strike {ev.strikeInIncident}/3
                            </span>
                          )}
                          {ev.routePath && (
                            <span className="px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-slate-700/70 text-[10px] font-mono text-slate-600 dark:text-slate-300 max-w-[180px] truncate" title={ev.routePath}>
                              {ev.routePath}
                            </span>
                          )}
                          {ev.userAgentShort && (
                            <span className="px-1.5 py-0.5 rounded bg-slate-200/50 dark:bg-slate-800 text-[10px] text-slate-500 dark:text-slate-400">
                              {ev.userAgentShort}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {log.warningCardTriggered && (
                        <span className="px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-600 dark:text-rose-300 border border-rose-500/30 text-[10px] font-black">
                          50% Warning Card
                        </span>
                      )}
                      {log.refunded && (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 text-[10px] font-black">
                          Resent{log.refundedByName ? ` by ${log.refundedByName}` : ''}
                        </span>
                      )}
                      <span className="px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-300 font-mono font-bold text-[11px]">
                        -{log.coinsDeducted} Coins
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default FocusModeMonitorPanel;
