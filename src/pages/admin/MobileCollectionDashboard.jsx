import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useOutletContext } from 'react-router-dom';
import axios from 'axios';
import QRCode from 'qrcode';
import Swal from 'sweetalert2';
import {
  Smartphone, QrCode, RefreshCw, CheckCircle2, Clock, AlertTriangle, Users,
  ShieldCheck, ShieldAlert, Search, Maximize2, Minimize2, Pause, Play,
  History, Download, Eye, Undo2, CheckSquare, Square, Lock, Unlock, XCircle,
  Loader2, Sparkles, Copy, Check, Utensils, KeyRound, Terminal
} from 'lucide-react';
import Loader from '../../components/Loader';
import ClusterBadge from '../../components/ClusterBadge';
import { useAuth } from '../../context/AuthContext';
import { buildMobileCycleEntries, formatMobileCyclesSummary } from '../../utils/mobileCollectionTimeline';
import { resolveMediaUrl, handleMediaImgError } from '../../utils/mediaUrl';

const STATUS_META = {
  deposited: {
    label: 'Deposited',
    badgeClass: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
    icon: CheckCircle2
  },
  released_for_break: {
    label: 'Released (Lunch / Break)',
    badgeClass: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30',
    icon: Utensils
  },
  awaiting_deposit: {
    label: 'Awaiting Deposit',
    badgeClass: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
    icon: Clock
  },
  not_brought_pending: {
    label: 'Not Brought (Admin Pending)',
    badgeClass: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30',
    icon: AlertTriangle
  },
  not_brought_approved: {
    label: 'Not Brought (Approved)',
    badgeClass: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30',
    icon: ShieldCheck
  },
  not_brought_rejected: {
    label: 'Not Brought (Rejected)',
    badgeClass: 'bg-rose-500/20 text-rose-800 dark:text-rose-200 border-rose-500/40',
    icon: XCircle
  },
  not_scanned: {
    label: 'Not Scanned',
    badgeClass: 'bg-slate-500/10 text-slate-600 dark:text-slate-300 border-slate-500/20',
    icon: Smartphone
  }
};

const STAFF_ACTION_PIN = '0610';

const confirmStaffActionWithPin = async ({
  title,
  text,
  confirmButtonText,
  confirmButtonColor,
  icon = 'question'
}) => {
  const res = await Swal.fire({
    title,
    text,
    icon,
    input: 'password',
    inputLabel: 'Enter Staff PIN (0610)',
    inputPlaceholder: 'Enter 4-digit PIN',
    inputAttributes: {
      maxlength: '4',
      autocapitalize: 'off',
      autocorrect: 'off',
      inputmode: 'numeric'
    },
    showCancelButton: true,
    confirmButtonText,
    confirmButtonColor,
    inputValidator: (value) => {
      if (!value || String(value).trim() !== STAFF_ACTION_PIN) {
        return 'Invalid PIN! Enter 0610 to proceed.';
      }
      return null;
    }
  });
  return Boolean(res.isConfirmed && String(res.value || '').trim() === STAFF_ACTION_PIN);
};

const formatISTTime = (iso) => {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleTimeString('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
  } catch {
    return '—';
  }
};

const formatISTDateTime = (iso) => {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
  } catch {
    return '—';
  }
};

const formatCountdown = (totalSeconds = 0) => {
  const sec = Math.max(0, Number(totalSeconds) || 0);
  if (sec < 60) return `${sec}s`;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return s > 0 ? `${m}m ${s}s` : `${m}m`;
};

const MobileCollectionDashboard = () => {
  const { user, selectedBatchId, setSelectedBatchId, batchesList, fetchGlobalBatches, socket } = useAuth();
  const { activeTheme } = useOutletContext() || {};
  const isAdmin = user?.role === 'admin';

  const [batches, setBatches] = useState(() => (Array.isArray(batchesList) ? batchesList : []));
  const [batchId, setBatchId] = useState(selectedBatchId || '');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [generatingQr, setGeneratingQr] = useState(false);
  const [renderingQr, setRenderingQr] = useState(false);
  const [togglingSession, setTogglingSession] = useState(false);
  const [togglingBatchPolicy, setTogglingBatchPolicy] = useState(false);

  const [liveData, setLiveData] = useState(null);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [fullscreenQr, setFullscreenQr] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [rotationInterval, setRotationInterval] = useState(300);
  const [copiedToken, setCopiedToken] = useState(false);

  const [activeTab, setActiveTab] = useState('live'); // 'live' | 'history'
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStudentIds, setSelectedStudentIds] = useState([]);
  const [confirmingBulk, setConfirmingBulk] = useState(false);
  const [releasingLunch, setReleasingLunch] = useState(false);
  const [lockingBulk, setLockingBulk] = useState(false);
  const [confirmingRowId, setConfirmingRowId] = useState('');
  const [releasingRowId, setReleasingRowId] = useState('');
  const [returningRowId, setReturningRowId] = useState('');
  const [reviewingId, setReviewingId] = useState('');
  const [auditModalRecord, setAuditModalRecord] = useState(null);
  const [kioskData, setKioskData] = useState(null);
  const [kioskActionRowId, setKioskActionRowId] = useState('');
  const [kioskActionType, setKioskActionType] = useState(''); // 'lock' | 'unlock'
  const [kioskBulkReleasing, setKioskBulkReleasing] = useState(false);
  const [bulkProgress, setBulkProgress] = useState(null); // { action, total, completed, failed, currentStudentId, currentStudentName, currentRollNumber, statusesById }
  const bulkCancelRef = useRef(false);
  const bulkActiveRef = useRef(false);

  // History tab state
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyRecords, setHistoryRecords] = useState([]);
  const [historySessions, setHistorySessions] = useState([]);
  const [historyStatus, setHistoryStatus] = useState('all');
  const [historySearch, setHistorySearch] = useState('');
  const [historyStartDate, setHistoryStartDate] = useState('');
  const [historyEndDate, setHistoryEndDate] = useState('');

  // Load Mentor/Admin accessible batches (with retry fallback if backend restarts transiently)
  const loadBatchesList = useCallback(async () => {
    try {
      const { data } = await axios.get('/batches');
      const list = Array.isArray(data) ? data : [];
      setBatches(list);
      const preferred = list.find(b => b._id === selectedBatchId)
        || list.find(b => b.status === 'Active')
        || list[0];
      if (preferred) {
        setBatchId(prev => prev || preferred._id);
        if (!selectedBatchId && setSelectedBatchId) {
          setSelectedBatchId(preferred._id);
        }
      }
      return list;
    } catch (err) {
      console.error('Failed to load batches:', err);
      if (Array.isArray(batchesList) && batchesList.length > 0) {
        setBatches(batchesList);
        const preferred = batchesList.find(b => b._id === selectedBatchId)
          || batchesList.find(b => b.status === 'Active')
          || batchesList[0];
        if (preferred) setBatchId(prev => prev || preferred._id);
      }
      return null;
    } finally {
      setLoading(false);
    }
  }, [selectedBatchId, setSelectedBatchId, batchesList]);

  useEffect(() => {
    let retryTimer = null;
    loadBatchesList().then((list) => {
      if (!list) {
        retryTimer = setTimeout(() => {
          loadBatchesList();
          if (fetchGlobalBatches) fetchGlobalBatches();
        }, 4000);
      }
    });
    return () => {
      if (retryTimer) clearTimeout(retryTimer);
    };
  }, [loadBatchesList, fetchGlobalBatches]);

  useEffect(() => {
    if (Array.isArray(batchesList) && batchesList.length > 0 && batches.length === 0) {
      setBatches(batchesList);
      const preferred = batchesList.find(b => b._id === selectedBatchId)
        || batchesList.find(b => b.status === 'Active')
        || batchesList[0];
      if (preferred) setBatchId(prev => prev || preferred._id);
    }
  }, [batchesList, batches.length, selectedBatchId]);

  useEffect(() => {
    if (selectedBatchId && selectedBatchId !== batchId) {
      setBatchId(selectedBatchId);
    }
  }, [selectedBatchId, batchId]);

  const fetchLiveDashboard = useCallback(async (silent = false) => {
    if (!batchId) return;
    try {
      if (!silent) setRefreshing(true);
      const [liveRes, kioskRes] = await Promise.all([
        axios.get('/mobile-collection/session/live', { params: { batchId } }),
        axios.get('/mobile-deposit/all', { params: { batchId } }).catch(() => ({ data: null }))
      ]);
      const data = liveRes.data;
      setLiveData(data);
      if (kioskRes?.data) {
        setKioskData(kioskRes.data);
      }
      if (data?.session?.rotationIntervalSeconds) {
        setRotationInterval(data.session.rotationIntervalSeconds);
      }
    } catch (err) {
      console.error('Live mobile collection fetch failed:', err);
    } finally {
      setRefreshing(false);
      setLoading(false);
    }
  }, [batchId]);

  const fetchHistory = useCallback(async () => {
    if (!batchId) return;
    try {
      setHistoryLoading(true);
      const { data } = await axios.get('/mobile-collection/history', {
        params: {
          batchId,
          status: historyStatus,
          search: historySearch,
          startDate: historyStartDate || undefined,
          endDate: historyEndDate || undefined
        }
      });
      setHistoryRecords(data?.records || []);
      setHistorySessions(data?.sessions || []);
    } catch (err) {
      console.error('History fetch failed:', err);
    } finally {
      setHistoryLoading(false);
    }
  }, [batchId, historyStatus, historySearch, historyStartDate, historyEndDate]);

  useEffect(() => {
    if (batchId) {
      fetchLiveDashboard(false);
      setSelectedStudentIds([]);
    }
  }, [batchId, fetchLiveDashboard]);

  useEffect(() => {
    if (activeTab === 'history' && batchId) {
      fetchHistory();
    }
  }, [activeTab, batchId, fetchHistory]);

  const resolvedScanUrl = useMemo(() => {
    const token = liveData?.qr?.token;
    if (token && typeof window !== 'undefined' && window.location?.origin) {
      return `${window.location.origin}/student/mobile-scan?t=${encodeURIComponent(token)}`;
    }
    return liveData?.qr?.scanUrl || '';
  }, [liveData?.qr?.token, liveData?.qr?.scanUrl]);

  // Render QR Code Data URL whenever resolvedScanUrl changes
  useEffect(() => {
    if (!resolvedScanUrl) {
      setQrDataUrl('');
      setRenderingQr(false);
      return;
    }
    let cancelled = false;
    setRenderingQr(true);
    QRCode.toDataURL(resolvedScanUrl, {
      width: 360,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#0f172a',
        light: '#ffffff'
      }
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      })
      .finally(() => {
        if (!cancelled) setRenderingQr(false);
      });
    return () => {
      cancelled = true;
    };
  }, [resolvedScanUrl]);

  // Dynamic QR countdown & auto-refresh when due
  useEffect(() => {
    const nextRotateIso = liveData?.qr?.nextRotateAt;
    const isActiveSession = Boolean(liveData?.session?.isActive);
    if (!nextRotateIso || !isActiveSession) {
      setSecondsLeft(0);
      return;
    }

    let triggeredRefresh = false;
    const tick = () => {
      const rem = Math.max(0, Math.ceil((new Date(nextRotateIso).getTime() - Date.now()) / 1000));
      setSecondsLeft(rem);
      if (rem === 0 && !triggeredRefresh) {
        triggeredRefresh = true;
        fetchLiveDashboard(true);
      }
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [liveData?.qr?.nextRotateAt, liveData?.session?.isActive, fetchLiveDashboard]);

  // Real-time Socket.io sync
  useEffect(() => {
    if (!socket || !batchId) return;
    const handleUpdate = (payload) => {
      if (bulkActiveRef.current) return;
      if (!payload?.batchId || String(payload.batchId) === String(batchId)) {
        fetchLiveDashboard(true);
        if (activeTab === 'history') fetchHistory();
      }
    };
    const handleKioskUpdate = () => {
      if (bulkActiveRef.current) return;
      fetchLiveDashboard(true);
    };
    socket.on('mobile-collection-updated', handleUpdate);
    socket.on('mobile-deposit-updated', handleKioskUpdate);
    return () => {
      socket.off('mobile-collection-updated', handleUpdate);
      socket.off('mobile-deposit-updated', handleKioskUpdate);
    };
  }, [socket, batchId, activeTab, fetchLiveDashboard, fetchHistory]);

  const kioskByStudentMap = useMemo(() => {
    const map = new Map();
    for (const row of kioskData?.students || []) {
      if (row?.studentId) map.set(String(row.studentId), row);
    }
    return map;
  }, [kioskData?.students]);

  const kioskLockedCount = useMemo(() => {
    const releasedStudentSet = new Set(
      (liveData?.students || [])
        .filter((s) => s?.status === 'released_for_break')
        .map((s) => String(s.studentId))
    );
    return (kioskData?.students || []).filter((r) => {
      if (!r?.studentId || releasedStudentSet.has(String(r.studentId))) return false;
      const st = String(r.depositStatus || '');
      if (st === 'RELEASED' || st === 'PENDING_RELEASE' || st === 'EMERGENCY_UNLOCKED') return false;
      return Boolean(r.isKioskLocked || st === 'DEPOSITED' || st === 'PENDING_LOCK');
    }).length;
  }, [kioskData?.students, liveData?.students]);

  const handleToggleLockUnlock = async (student, targetAction, hasKioskEnrollment) => {
    if (!student?.studentId || kioskActionRowId) return;
    const rec = student.record;
    const isUnlock = targetAction === 'unlock';
    const ok = await confirmStaffActionWithPin({
      title: isUnlock
        ? `Unlock & Release ${student.name || 'Student'}?`
        : `Confirm Deposit & Lock ${student.name || 'Student'}?`,
      text: isUnlock
        ? 'Unlocks the mobile, releases for break, and puts On-Site Check-In on Hold until re-deposit & Lock.'
        : 'Confirms mobile deposit, activates/resumes On-Site Check-In access, and locks the mobile.',
      confirmButtonText: isUnlock ? 'Unlock & Hold Check-In' : 'Confirm & Lock Mobile',
      confirmButtonColor: isUnlock ? '#0d9488' : '#e11d48',
      icon: isUnlock ? 'warning' : 'question'
    });
    if (!ok) return;

    try {
      setKioskActionRowId(String(student.studentId));
      setKioskActionType(isUnlock ? 'unlock' : 'lock');

      if (isUnlock) {
        if (hasKioskEnrollment) {
          const { data } = await axios.post(`/mobile-deposit/release/${student.studentId}`, {
            pin: STAFF_ACTION_PIN
          });
          await fetchLiveDashboard(true);
          Swal.fire({
            toast: true,
            position: 'top-end',
            icon: 'success',
            title: data?.message || 'Mobile Unlocked & Released — Check-In on Hold',
            showConfirmButton: false,
            timer: 2600
          });
        } else if (rec?._id) {
          const { data } = await axios.post('/mobile-collection/release', {
            batchId,
            mode: 'lunch_break',
            recordIds: [rec._id],
            holdCheckIn: true,
            note: 'Mobile unlocked & released — On-Site Check-In placed on Hold',
            pin: STAFF_ACTION_PIN
          });
          await fetchLiveDashboard(true);
          Swal.fire({
            toast: true,
            position: 'top-end',
            icon: 'success',
            title: data?.message || 'Mobile Unlocked & Released — Check-In on Hold',
            showConfirmButton: false,
            timer: 2600
          });
        }
      } else {
        if (hasKioskEnrollment) {
          const { data } = await axios.post(`/mobile-deposit/lock/${student.studentId}`, {
            pin: STAFF_ACTION_PIN
          });
          await fetchLiveDashboard(true);
          Swal.fire({
            toast: true,
            position: 'top-end',
            icon: 'success',
            title: data?.message || 'Deposit Confirmed, Phone Locked & Check-In Active',
            showConfirmButton: false,
            timer: 2600
          });
        } else if (rec?._id) {
          const { data } = await axios.post('/mobile-collection/confirm-deposit', {
            recordId: rec._id,
            pin: STAFF_ACTION_PIN
          });
          await fetchLiveDashboard(true);
          Swal.fire({
            toast: true,
            position: 'top-end',
            icon: 'success',
            title: data?.resumedTimerCount > 0 ? 'Phone Locked & Check-In Timer Resumed' : 'Deposit Confirmed & Check-In Unlocked',
            showConfirmButton: false,
            timer: 2600
          });
        }
      }
    } catch (err) {
      Swal.fire(
        isUnlock ? 'Unlock Failed' : 'Lock Failed',
        err.response?.data?.message || `Unable to ${isUnlock ? 'unlock' : 'lock'} device.`,
        'error'
      );
    } finally {
      setKioskActionRowId('');
      setKioskActionType('');
    }
  };

  const runSequentialLockOrUnlock = async ({ action, targets }) => {
    const isLock = action === 'lock';
    const initialStatuses = {};
    targets.forEach((s) => { initialStatuses[String(s.studentId)] = 'pending'; });

    bulkCancelRef.current = false;
    bulkActiveRef.current = true;
    if (isLock) setLockingBulk(true);
    else setReleasingLunch(true);

    setBulkProgress({
      action,
      total: targets.length,
      completed: 0,
      failed: 0,
      currentStudentId: '',
      currentStudentName: '',
      currentRollNumber: '',
      statusesById: initialStatuses
    });

    const stats = { completed: 0, failed: 0 };

    try {
      for (const student of targets) {
        if (bulkCancelRef.current) break;
        const sid = String(student.studentId);
        const kiosk = kioskByStudentMap.get(sid) || null;
        const hasKioskEnrollment =
          kiosk?.deviceEnrollmentStatus === 'DEVICE_OWNER_ENROLLED' ||
          kiosk?.deviceEnrollmentStatus === 'HYBRID_OVERLAY_ENROLLED';

        setKioskActionRowId(sid);
        setKioskActionType(action);
        setBulkProgress((prev) => prev ? {
          ...prev,
          currentStudentId: sid,
          currentStudentName: student.name || 'Student',
          currentRollNumber: student.rollNumber || '',
          statusesById: { ...prev.statusesById, [sid]: 'processing' }
        } : prev);

        let rowOk = false;
        try {
          if (isLock) {
            if (hasKioskEnrollment) {
              await axios.post(`/mobile-deposit/lock/${sid}`, { pin: STAFF_ACTION_PIN });
            } else if (student.record?._id) {
              await axios.post('/mobile-collection/confirm-deposit', { recordId: student.record._id, pin: STAFF_ACTION_PIN });
            } else {
              await axios.post('/mobile-deposit/lock-bulk', { batchId, studentIds: [sid], pin: STAFF_ACTION_PIN });
            }
          } else {
            if (hasKioskEnrollment) {
              await axios.post(`/mobile-deposit/release/${sid}`, { pin: STAFF_ACTION_PIN });
            } else if (student.record?._id) {
              await axios.post('/mobile-collection/release', {
                batchId,
                mode: 'lunch_break',
                recordIds: [student.record._id],
                holdCheckIn: true,
                note: 'Mobile unlocked & released — On-Site Check-In placed on Hold',
                pin: STAFF_ACTION_PIN
              });
            } else {
              await axios.post('/mobile-deposit/release-bulk', { batchId, studentIds: [sid], pin: STAFF_ACTION_PIN });
            }
          }
          rowOk = true;
          stats.completed += 1;

          const nextRecStatus = isLock ? 'deposited' : 'released_for_break';
          const nextHoldState = !isLock;
          const nextDepositStatus = isLock ? 'PENDING_LOCK' : 'PENDING_RELEASE';

          setLiveData((prev) => {
            if (!prev || !Array.isArray(prev.students)) return prev;
            return {
              ...prev,
              students: prev.students.map((row) =>
                String(row.studentId) === sid
                  ? {
                      ...row,
                      status: nextRecStatus,
                      record: row.record ? { ...row.record, status: nextRecStatus, checkInOnHold: nextHoldState } : row.record
                    }
                  : row
              )
            };
          });
          setKioskData((prev) => {
            if (!prev || !Array.isArray(prev.students)) return prev;
            return {
              ...prev,
              students: prev.students.map((row) =>
                String(row.studentId) === sid
                  ? { ...row, depositStatus: nextDepositStatus, isKioskLocked: isLock }
                  : row
              )
            };
          });
        } catch {
          stats.failed += 1;
        }

        const snapCompleted = stats.completed;
        const snapFailed = stats.failed;
        const snapStatus = rowOk ? 'done' : 'failed';
        setBulkProgress((prev) => prev ? {
          ...prev,
          completed: snapCompleted,
          failed: snapFailed,
          statusesById: { ...prev.statusesById, [sid]: snapStatus }
        } : prev);
      }

      setSelectedStudentIds([]);
      bulkActiveRef.current = false;
      await fetchLiveDashboard(true);
      const verbPast = isLock ? 'Locked' : 'Unlocked';
      const verbIng = isLock ? 'locking' : 'unlocking';
      Swal.fire({
        toast: true,
        position: 'top-end',
        icon: stats.failed > 0 && stats.completed === 0 ? 'error' : 'success',
        title: bulkCancelRef.current
          ? `Stopped after ${verbIng} ${stats.completed} of ${targets.length} mobile(s)`
          : stats.failed > 0
          ? `${verbPast} ${stats.completed} mobile(s) (${stats.failed} skipped/failed)`
          : isLock
          ? `Locked ${stats.completed} mobile(s) & resumed Check-In`
          : `Unlocked & released ${stats.completed} mobile(s) — Check-In on Hold`,
        showConfirmButton: false,
        timer: 2800
      });
    } catch (err) {
      Swal.fire(isLock ? 'Lock Failed' : 'Unlock Failed', err.response?.data?.message || `Unable to ${action} devices.`, 'error');
    } finally {
      bulkActiveRef.current = false;
      setKioskActionRowId('');
      setKioskActionType('');
      if (isLock) setLockingBulk(false);
      else setReleasingLunch(false);
      setTimeout(() => setBulkProgress(null), 1200);
    }
  };

  const handleBulkLockAndResume = async (explicitStudentIds = null) => {
    const targetIds = Array.isArray(explicitStudentIds) && explicitStudentIds.length > 0
      ? explicitStudentIds
      : allUnlockedStudentIds;
    const isSelected = Array.isArray(explicitStudentIds) && explicitStudentIds.length > 0;
    if (targetIds.length === 0 || lockingBulk || releasingLunch || kioskBulkReleasing) return;

    const ok = await confirmStaffActionWithPin({
      title: isSelected
        ? `Confirm & Lock ${targetIds.length} Selected Mobile(s)?`
        : `Confirm & Lock All ${targetIds.length} Submitted Mobile(s)?`,
      text: 'Confirms physical deposit, locks each mobile one by one, enables initial On-Site Check-In access, and resumes any Check-In timer currently on Hold.',
      confirmButtonText: isSelected ? `Lock Selected (${targetIds.length})` : `Lock All (${targetIds.length})`,
      confirmButtonColor: '#e11d48',
      icon: 'question'
    });
    if (!ok) return;

    const studentMap = new Map(studentsList.map((s) => [String(s.studentId), s]));
    const targets = targetIds.map((id) => studentMap.get(String(id)) || { studentId: id, name: 'Student', rollNumber: '' });
    await runSequentialLockOrUnlock({ action: 'lock', targets });
  };

  const handleBulkUnlockAndHold = async (explicitStudentIds = null) => {
    const isSelected = Array.isArray(explicitStudentIds) && explicitStudentIds.length > 0;
    const targetIds = isSelected ? explicitStudentIds : allLockedStudentIds;
    if (targetIds.length === 0 || releasingLunch || kioskBulkReleasing || lockingBulk) return;

    const ok = await confirmStaffActionWithPin({
      title: isSelected
        ? `Unlock & Release ${targetIds.length} Selected Mobile(s)?`
        : `Unlock & Release All ${targetIds.length} Locked Mobile(s)?`,
      text: 'Unlocks & releases the phones one by one and automatically places On-Site Check-In on Hold until students submit re-deposit and you Lock again.',
      confirmButtonText: isSelected ? `Unlock Selected (${targetIds.length})` : `Unlock All (${targetIds.length})`,
      confirmButtonColor: '#0d9488',
      icon: 'warning'
    });
    if (!ok) return;

    const studentMap = new Map(studentsList.map((s) => [String(s.studentId), s]));
    const targets = targetIds.map((id) => studentMap.get(String(id)) || { studentId: id, name: 'Student', rollNumber: '' });
    await runSequentialLockOrUnlock({ action: 'unlock', targets });
  };

  const handleShowAdbSetupGuide = () => {
    Swal.fire({
      title: 'Android Full Kiosk Lock Modes',
      width: 640,
      html: `<div class="text-left text-xs space-y-3 leading-relaxed">
        <div class="p-3 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-950">
          <b>Option B — Personal Student Phones (Regular APK, No Usage Access Needed):</b>
          <br/>Students open <b>SRSMS Mobile</b> → grant <b>Display Over Other Apps</b> once. Clicking <b>Unlock</b> unlocks the mobile and automatically holds On-Site Check-In; clicking <b>Lock</b> locks the mobile and resumes Check-In. Default 1-hour Offline Emergency PIN: <code style="font-weight:900;background:#1e293b;color:#fbbf24;padding:2px 6px;border-radius:4px;">06102003</code> (auto re-locks after 1 hour).
        </div>
        <div class="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-950">
          <b>True OS Device Owner (Unbreakable Hardware Lock):</b>
          <br/>For college-managed or ADB-enrolled Android phones (after temporarily removing existing accounts), plug in USB and run once:
          <pre style="margin-top:6px;padding:8px;border-radius:8px;background:#0f172a;color:#e2e8f0;overflow-x:auto;">adb shell dpm set-device-owner com.srsms.mobiledeposit/com.srsms.kioskguard.SaruDeviceAdminReceiver</pre>
        </div>
      </div>`,
      confirmButtonText: 'Got It',
      confirmButtonColor: '#4f46e5'
    });
  };

  const handleGenerateQr = async (regenerate = true) => {
    if (!batchId) {
      await loadBatchesList();
      Swal.fire({
        icon: 'warning',
        title: 'Select Batch First',
        text: 'Please wait for batches to finish loading and try again.'
      });
      return;
    }
    try {
      setGeneratingQr(true);
      const { data } = await axios.post('/mobile-collection/session/generate', {
        batchId,
        rotationIntervalSeconds: rotationInterval,
        regenerate
      });
      await fetchLiveDashboard(true);
      Swal.fire({
        toast: true,
        position: 'top-end',
        icon: 'success',
        title: regenerate ? 'Dynamic QR generated & active!' : 'QR session refreshed',
        text: `Session Code: ${data?.session?.sessionCode || ''}`,
        showConfirmButton: false,
        timer: 2600
      });
    } catch (err) {
      const isNetworkDown = !err.response;
      Swal.fire({
        icon: 'error',
        title: 'QR Generation Failed',
        text: isNetworkDown
          ? 'Backend server is currently restarting or unreachable. Please wait 3–5 seconds and click Refresh.'
          : (err.response?.data?.message || 'Unable to generate daily QR session.')
      });
    } finally {
      setGeneratingQr(false);
    }
  };

  const handleToggleBatchEnforcement = async (nextRequired) => {
    if (!batchId || togglingBatchPolicy) return;
    try {
      setTogglingBatchPolicy(true);
      const { data } = await axios.patch(`/mobile-collection/batch/${batchId}/enforce`, {
        requireMobileCollection: nextRequired
      });
      setLiveData(prev => prev ? {
        ...prev,
        batch: prev.batch ? { ...prev.batch, requireMobileCollection: Boolean(data?.requireMobileCollection) } : prev.batch,
        session: data?.session || prev.session
      } : prev);
      await fetchLiveDashboard(true);
    } catch (err) {
      Swal.fire({
        icon: 'error',
        title: 'Policy Update Failed',
        text: err.response?.data?.message || 'Failed to update daily morning lock setting.'
      });
    } finally {
      setTogglingBatchPolicy(false);
    }
  };

  const handleToggleSessionField = async (patch) => {
    if (!liveData?.session?._id || togglingSession) return;
    try {
      setTogglingSession(true);
      const { data } = await axios.patch(`/mobile-collection/session/${liveData.session._id}/toggle`, patch);
      if (data?.session) {
        setLiveData(prev => prev ? {
          ...prev,
          session: data.session,
          qr: data.qr || prev.qr
        } : prev);
        if (data.session.rotationIntervalSeconds) {
          setRotationInterval(data.session.rotationIntervalSeconds);
        }
      }
      await fetchLiveDashboard(true);
    } catch (err) {
      Swal.fire({
        icon: 'error',
        title: 'Update Failed',
        text: err.response?.data?.message || 'Failed to update session settings.'
      });
    } finally {
      setTogglingSession(false);
    }
  };

  const handleConfirmSingle = async (student) => {
    try {
      const isRedeposit = Boolean(student.record?.initialCheckInGranted || (student.record?.depositCount || 0) >= 1);
      const nextRound = (student.record?.depositCount || 0) + 1;
      const result = await Swal.fire({
        title: isRedeposit ? `Confirm Round #${nextRound} Re-Deposit` : 'Confirm Physical Mobile Submission',
        html: `<p class="text-sm text-slate-600 mb-2">Confirm that <strong>${student.name}</strong> (${student.rollNumber || 'No Roll'}) handed over their mobile phone at the front bench.${isRedeposit ? '<br/><span class="text-xs font-semibold text-indigo-600">Post-lunch re-deposit: morning On-Site workload continues without issuing a second check-in.</span>' : '<br/><span class="text-xs font-semibold text-emerald-600">Morning On-Site deposit: initial Check-In access will be enabled automatically.</span>'}</p>`,
        input: 'text',
        inputLabel: 'Bench Slot / Device Tag (Optional)',
        inputPlaceholder: 'e.g., Tray A - Slot 14',
        inputValue: student.record?.deviceTag || '',
        icon: 'question',
        showCancelButton: true,
        confirmButtonText: isRedeposit ? `Confirm Re-Deposit #${nextRound}` : 'Confirm Deposit & Enable Check-In',
        confirmButtonColor: '#10b981'
      });
      if (!result.isConfirmed) return;

      setConfirmingRowId(student.studentId);
      const payload = student.record?._id
        ? { recordId: student.record._id, deviceTag: result.value }
        : { batchId, studentId: student.studentId, deviceTag: result.value };

      const { data } = await axios.post('/mobile-collection/confirm-deposit', payload);
      await fetchLiveDashboard(true);
      Swal.fire({
        toast: true,
        position: 'top-end',
        icon: 'success',
        title: `${student.name} marked Deposited`,
        text: data?.redepositCount > 0 ? 'Post-lunch re-deposit confirmed (workload continues).' : 'Daily On-Site check-in enabled.',
        showConfirmButton: false,
        timer: 2500
      });
    } catch (err) {
      Swal.fire({
        icon: 'error',
        title: 'Confirmation Failed',
        text: err.response?.data?.message || 'Could not confirm physical deposit.'
      });
    } finally {
      setConfirmingRowId('');
    }
  };

  const handleBulkConfirm = async () => {
    const confirmTargetIds = selectedUnlockedStudentIds;
    if (confirmTargetIds.length === 0) return;
    try {
      const confirm = await Swal.fire({
        title: `Confirm ${confirmTargetIds.length} Mobile Submission(s)?`,
        text: 'Morning Round #1 deposits enable initial On-Site check-in automatically. Post-lunch Round #2+ re-deposits continue the existing workload without setting check-in again.',
        icon: 'warning',
        showCancelButton: true,
        confirmButtonText: 'Confirm All Selected',
        confirmButtonColor: '#10b981'
      });
      if (!confirm.isConfirmed) return;

      setConfirmingBulk(true);
      const { data } = await axios.post('/mobile-collection/confirm-deposit', {
        batchId,
        studentIds: confirmTargetIds
      });
      setSelectedStudentIds([]);
      await fetchLiveDashboard(true);
      Swal.fire({
        icon: 'success',
        title: 'Deposits Confirmed',
        text: data?.message || 'Physical mobile submissions confirmed.',
        timer: 2600,
        showConfirmButton: false
      });
    } catch (err) {
      Swal.fire({
        icon: 'error',
        title: 'Bulk Confirmation Failed',
        text: err.response?.data?.message || 'Error confirming selected deposits.'
      });
    } finally {
      setConfirmingBulk(false);
    }
  };

  const handleReleaseForLunch = async (explicitRecordIds = null, defaultHoldCheckIn = false) => {
    const targetRecordIds = Array.isArray(explicitRecordIds) && explicitRecordIds.length > 0
      ? explicitRecordIds
      : studentsList
          .filter((s) => selectedLockedStudentIds.includes(s.studentId) && s.record?._id)
          .map((s) => s.record._id);
    const isAllHeld = targetRecordIds.length === 0;
    const countLabel = isAllHeld ? counts.deposited : targetRecordIds.length;
    if (!countLabel) return;

    try {
      const prompt = await Swal.fire({
        title: defaultHoldCheckIn
          ? (isAllHeld ? `Hold Check-In & Release All ${countLabel} Mobile(s)?` : `Hold Check-In & Release ${countLabel} Mobile(s)?`)
          : (isAllHeld ? `Release All ${countLabel} Mobile(s) for Lunch?` : `Release ${countLabel} Selected Mobile(s) for Lunch?`),
        html: `<div class="text-left text-xs space-y-3">
          <p class="text-slate-600">Students take their mobiles for lunch/break and submit/scan again upon return.</p>
          <div class="p-3 rounded-xl border border-amber-200 bg-amber-50/70">
            <label class="flex items-start gap-2.5 cursor-pointer select-none">
              <input id="holdCheckInCheckbox" type="checkbox" ${defaultHoldCheckIn ? 'checked' : ''} class="mt-0.5 w-4 h-4 accent-amber-600" />
              <span>
                <strong class="block text-slate-900 text-xs">Check-In Hold (Stop On-Site Timer)</strong>
                <span class="text-[11px] text-slate-600">Pauses student's On-Site check-in &amp; timer immediately. Once they submit &amp; confirm their mobile again, timer continues from the saved point.</span>
              </span>
            </label>
          </div>
          <div>
            <label class="block text-[11px] font-bold text-slate-700 mb-1">Break / Release Note (Optional)</label>
            <input id="releaseNoteInput" type="text" value="Lunch Break" class="swal2-input !m-0 !w-full !text-sm !h-9" />
          </div>
        </div>`,
        icon: defaultHoldCheckIn ? 'warning' : 'question',
        showCancelButton: true,
        confirmButtonText: defaultHoldCheckIn ? 'Hold Timer & Release Mobiles' : 'Release Mobiles',
        confirmButtonColor: defaultHoldCheckIn ? '#d97706' : '#4f46e5',
        preConfirm: () => ({
          holdCheckIn: Boolean(document.getElementById('holdCheckInCheckbox')?.checked),
          note: String(document.getElementById('releaseNoteInput')?.value || '').trim() || 'Lunch Break'
        })
      });
      if (!prompt.isConfirmed) return;

      const { holdCheckIn, note } = prompt.value || { holdCheckIn: defaultHoldCheckIn, note: 'Lunch Break' };

      if (Array.isArray(explicitRecordIds) && explicitRecordIds.length === 1) {
        setReleasingRowId(explicitRecordIds[0]);
      } else {
        setReleasingLunch(true);
      }
      const { data } = await axios.post('/mobile-collection/release', {
        batchId,
        mode: 'lunch_break',
        releaseAllDeposited: isAllHeld,
        ...(isAllHeld ? {} : { recordIds: targetRecordIds }),
        holdCheckIn: Boolean(holdCheckIn),
        note
      });
      setSelectedStudentIds([]);
      await fetchLiveDashboard(true);
      Swal.fire({
        icon: 'success',
        title: holdCheckIn ? 'Released & Check-In Placed on Hold' : 'Mobiles Released for Lunch',
        text: data?.message || 'Students can re-submit when returning from break.',
        timer: 2800,
        showConfirmButton: false
      });
    } catch (err) {
      Swal.fire({
        icon: 'error',
        title: 'Lunch Release Failed',
        text: err.response?.data?.message || 'Unable to release deposited mobiles.'
      });
    } finally {
      setReleasingLunch(false);
      setReleasingRowId('');
    }
  };

  const handleReviewNotBrought = async (student, decision) => {
    if (!isAdmin) return;
    if (!student.record?._id) return;
    try {
      const res = await Swal.fire({
        title: decision === 'approve' ? 'Approve Mobile Not Brought?' : 'Reject Mobile Not Brought?',
        html: `<p class="text-sm text-slate-600 mb-2">Student: <strong>${student.name}</strong><br/>Reason: <em>"${student.record.notBroughtReason || '—'}"</em></p>`,
        input: 'text',
        inputLabel: decision === 'approve' ? 'Approval Note (Optional)' : 'Rejection Reason (Required)',
        inputPlaceholder: decision === 'approve' ? 'Verified at desk' : 'Why is this exception rejected?',
        inputValidator: (val) => {
          if (decision === 'reject' && (!val || val.trim().length < 3)) {
            return 'Please provide a rejection reason.';
          }
          return null;
        },
        icon: decision === 'approve' ? 'question' : 'warning',
        showCancelButton: true,
        confirmButtonText: decision === 'approve' ? 'Approve & Unlock Check-In' : 'Reject Request',
        confirmButtonColor: decision === 'approve' ? '#0284c7' : '#e11d48'
      });
      if (!res.isConfirmed) return;

      setReviewingId(student.record._id);
      await axios.put(`/mobile-collection/not-brought/${student.record._id}/review`, {
        decision,
        note: res.value || ''
      });
      await fetchLiveDashboard(true);
      Swal.fire({
        toast: true,
        position: 'top-end',
        icon: 'success',
        title: decision === 'approve' ? 'Exception Approved' : 'Exception Rejected',
        showConfirmButton: false,
        timer: 2500
      });
    } catch (err) {
      Swal.fire({
        icon: 'error',
        title: 'Review Failed',
        text: err.response?.data?.message || 'Could not process Admin review.'
      });
    } finally {
      setReviewingId('');
    }
  };

  const handleMarkReturned = async (recordIds) => {
    if (!recordIds || recordIds.length === 0) return;
    try {
      if (recordIds.length === 1) {
        setReturningRowId(recordIds[0]);
      }
      await axios.post('/mobile-collection/mark-returned', {
        batchId,
        recordIds,
        mode: 'final_return'
      });
      await fetchLiveDashboard(true);
      Swal.fire({
        toast: true,
        position: 'top-end',
        icon: 'success',
        title: 'Marked as Returned',
        showConfirmButton: false,
        timer: 2200
      });
    } catch (err) {
      Swal.fire({
        icon: 'error',
        title: 'Return Update Failed',
        text: err.response?.data?.message || 'Unable to mark mobile as returned.'
      });
    } finally {
      setReturningRowId('');
    }
  };

  const handleCopyToken = () => {
    if (!liveData?.qr?.token && !resolvedScanUrl) return;
    navigator.clipboard?.writeText(resolvedScanUrl || liveData?.qr?.scanUrl || liveData?.qr?.token);
    setCopiedToken(true);
    setTimeout(() => setCopiedToken(false), 2000);
  };

  const handleExportCsv = () => {
    const rows = activeTab === 'history' ? historyRecords : (liveData?.students || []);
    const headers = ['Date', 'Name', 'Roll Number', 'Status', 'Deposit Rounds', 'Scanned At', 'Confirmed At', 'Released / Taken At', 'Date-Wise Deposit & Taking Cycles', 'Device Tag', 'Not Brought Reason', 'Admin Review'];
    const csvRows = [headers.join(',')];

    for (const item of rows) {
      const rec = activeTab === 'history' ? item : item.record;
      const name = activeTab === 'history' ? (item.studentId?.name || '') : item.name;
      const roll = activeTab === 'history' ? (item.studentId?.rollNumber || '') : item.rollNumber;
      const dateVal = activeTab === 'history' ? (item.dateStr || '') : (liveData?.dateStr || '');
      const st = activeTab === 'history' ? item.status : item.status;
      const cycleSummary = formatMobileCyclesSummary(rec, formatISTDateTime);
      const fields = [
        dateVal,
        `"${String(name).replace(/"/g, '""')}"`,
        `"${String(roll).replace(/"/g, '""')}"`,
        st,
        Number(rec?.depositCount || 0),
        rec?.scannedAt ? formatISTDateTime(rec.scannedAt) : '',
        rec?.confirmedAt ? formatISTDateTime(rec.confirmedAt) : '',
        rec?.returnedAt ? formatISTDateTime(rec.returnedAt) : '',
        `"${String(cycleSummary).replace(/"/g, '""')}"`,
        `"${String(rec?.deviceTag || '').replace(/"/g, '""')}"`,
        `"${String(rec?.notBroughtReason || '').replace(/"/g, '""')}"`,
        `"${String(rec?.adminReviewNote || '').replace(/"/g, '""')}"`
      ];
      csvRows.push(fields.join(','));
    }

    const blob = new Blob([csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mobile-collection-${liveData?.dateStr || 'report'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const activeOperationLabel = useMemo(() => {
    if (bulkProgress) {
      const verb = bulkProgress.action === 'lock' ? 'Locking' : 'Unlocking';
      const stepNum = Math.min(bulkProgress.total, bulkProgress.completed + bulkProgress.failed + 1);
      return bulkProgress.currentStudentName
        ? `${verb} ${stepNum}/${bulkProgress.total}: ${bulkProgress.currentStudentName}`
        : `${verb} ${bulkProgress.completed}/${bulkProgress.total}...`;
    }
    if (confirmingBulk) return 'Confirming selected deposits...';
    if (lockingBulk) return 'Locking phones & resuming check-in...';
    if (releasingLunch) return 'Unlocking phones & holding check-in...';
    if (kioskBulkReleasing) return 'Unlocking batch devices...';
    if (generatingQr) return 'Generating dynamic QR...';
    if (togglingSession || togglingBatchPolicy) return 'Saving QR & check-in rule...';
    if (confirmingRowId) return 'Confirming student deposit...';
    if (releasingRowId) return 'Releasing student mobile...';
    if (reviewingId) return 'Updating Admin review...';
    if (kioskActionRowId) {
      return kioskActionType === 'lock' ? 'Locking mobile & resuming check-in...' : 'Unlocking mobile & holding check-in...';
    }
    if (refreshing || (loading && !liveData)) return 'Syncing live statuses...';
    return '';
  }, [
    bulkProgress,
    confirmingBulk,
    confirmingRowId,
    generatingQr,
    kioskActionRowId,
    kioskActionType,
    kioskBulkReleasing,
    liveData,
    loading,
    lockingBulk,
    refreshing,
    releasingLunch,
    releasingRowId,
    reviewingId,
    togglingBatchPolicy,
    togglingSession
  ]);

  const studentsList = useMemo(() => liveData?.students || [], [liveData]);
  const counts = (() => {
    const base = liveData?.counts || {
      totalStudents: 0,
      deposited: 0,
      releasedForBreak: 0,
      awaitingDeposit: 0,
      notBrought: 0,
      notBroughtPending: 0,
      notBroughtApproved: 0,
      notBroughtRejected: 0,
      notScanned: 0,
      returned: 0
    };
    const list = studentsList;
    if (list.length === 0) {
      return { ...base, pendingBench: (base.notScanned || 0) + (base.releasedForBreak || 0) };
    }
    let deposited = 0;
    let releasedForBreak = 0;
    let awaitingDeposit = 0;
    let notBrought = 0;
    let notScanned = 0;
    for (let i = 0; i < list.length; i += 1) {
      const st = String(list[i]?.status || 'not_scanned');
      if (st === 'deposited') deposited += 1;
      else if (st === 'released_for_break') releasedForBreak += 1;
      else if (st === 'awaiting_deposit') awaitingDeposit += 1;
      else if (st.startsWith('not_brought')) notBrought += 1;
      else notScanned += 1;
    }
    return {
      ...base,
      totalStudents: list.length,
      deposited,
      releasedForBreak,
      awaitingDeposit,
      notBrought,
      notScanned,
      pendingBench: notScanned + releasedForBreak
    };
  })();

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return studentsList.filter(s => {
      if (statusFilter === 'awaiting_deposit' && s.status !== 'awaiting_deposit') return false;
      if (statusFilter === 'deposited' && s.status !== 'deposited') return false;
      if (statusFilter === 'released_for_break' && s.status !== 'released_for_break') return false;
      if (statusFilter === 'pending_bench' && s.status !== 'not_scanned' && s.status !== 'released_for_break') return false;
      if (statusFilter === 'not_brought' && !s.status.startsWith('not_brought')) return false;
      if (statusFilter === 'not_scanned' && s.status !== 'not_scanned') return false;
      if (!q) return true;
      return (
        (s.name || '').toLowerCase().includes(q) ||
        (s.rollNumber || '').toLowerCase().includes(q) ||
        (s.email || '').toLowerCase().includes(q) ||
        (s.record?.deviceTag || '').toLowerCase().includes(q)
      );
    });
  }, [studentsList, statusFilter, searchQuery]);

  const selectableRows = useMemo(
    () => filteredStudents.filter(s => s.status !== 'not_brought_approved'),
    [filteredStudents]
  );

  const isStudentLockedState = useCallback((s) => {
    const kiosk = kioskByStudentMap.get(String(s.studentId)) || null;
    const isEmergencyUnlockedNow = Boolean(
      kiosk?.depositStatus === 'EMERGENCY_UNLOCKED' &&
      kiosk?.emergencyUnlockUntil &&
      new Date(kiosk.emergencyUnlockUntil).getTime() > Date.now()
    );
    if (s.status === 'deposited') {
      return !isEmergencyUnlockedNow;
    }
    if (s.status === 'released_for_break' || s.status === 'awaiting_deposit') {
      return false;
    }
    const isPendingReleaseNow = kiosk?.depositStatus === 'PENDING_RELEASE';
    const isReleasedOrUnlocking = Boolean(
      kiosk?.depositStatus === 'RELEASED' ||
      isPendingReleaseNow ||
      isEmergencyUnlockedNow
    );
    const isKioskLockedNow = Boolean(
      !isReleasedOrUnlocking &&
      (kiosk?.isKioskLocked || kiosk?.depositStatus === 'DEPOSITED' || kiosk?.depositStatus === 'PENDING_LOCK')
    );
    return isKioskLockedNow;
  }, [kioskByStudentMap]);

  const isStudentLockableState = useCallback((s) => {
    const kiosk = kioskByStudentMap.get(String(s.studentId)) || null;
    const isEmergencyUnlockedNow = Boolean(
      kiosk?.depositStatus === 'EMERGENCY_UNLOCKED' &&
      kiosk?.emergencyUnlockUntil &&
      new Date(kiosk.emergencyUnlockUntil).getTime() > Date.now()
    );
    // Lock option appears ONLY after student clicks Deposit or Re-Deposit (awaiting_deposit),
    // or if an already-deposited phone was temporarily unlocked via 1h Emergency PIN.
    return Boolean(
      s.status === 'awaiting_deposit' ||
      (s.status === 'deposited' && isEmergencyUnlockedNow)
    );
  }, [kioskByStudentMap]);

  const {
    selectedLockedStudentIds,
    selectedUnlockedStudentIds,
    allLockedStudentIds,
    allUnlockedStudentIds
  } = useMemo(() => {
    const set = new Set(selectedStudentIds.map(String));
    const selLocked = [];
    const selUnlocked = [];
    const allLocked = [];
    const allUnlocked = [];

    for (const s of studentsList) {
      if (s.status === 'not_brought_approved') continue;
      const sid = String(s.studentId);
      const lockedNow = isStudentLockedState(s);
      const lockableNow = isStudentLockableState(s);
      if (lockedNow) allLocked.push(s.studentId);
      if (lockableNow) allUnlocked.push(s.studentId);

      if (!set.has(sid)) continue;
      if (lockedNow) {
        selLocked.push(s.studentId);
      }
      if (lockableNow) {
        selUnlocked.push(s.studentId);
      }
    }
    return {
      selectedLockedStudentIds: selLocked,
      selectedUnlockedStudentIds: selUnlocked,
      allLockedStudentIds: allLocked,
      allUnlockedStudentIds: allUnlocked
    };
  }, [studentsList, selectedStudentIds, isStudentLockedState, isStudentLockableState]);

  const toggleSelectAll = () => {
    if (selectedStudentIds.length === selectableRows.length && selectableRows.length > 0) {
      setSelectedStudentIds([]);
    } else {
      setSelectedStudentIds(selectableRows.map(s => s.studentId));
    }
  };

  const toggleSelectOne = (sId) => {
    setSelectedStudentIds(prev =>
      prev.includes(sId) ? prev.filter(id => id !== sId) : [...prev, sId]
    );
  };

  if (loading && batches.length === 0) {
    return <Loader />;
  }

  const session = liveData?.session;
  const qr = liveData?.qr;

  return (
    <div className="space-y-3.5 animate-fadeIn">
      {/* Compact Header Bar */}
      <div className="glass-panel rounded-2xl p-3 sm:p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 border border-slate-200/70 dark:border-white/10">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className="w-9 h-9 rounded-xl flex items-center justify-center text-white shadow-md shrink-0"
            style={{ background: `linear-gradient(135deg, ${activeTheme?.primary || '#10b981'}, ${activeTheme?.accent || '#0d9488'})` }}
          >
            <Smartphone size={18} />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <h1 className="text-base sm:text-lg font-black text-slate-900 dark:text-white tracking-tight">
                Daily Mobile Collection
              </h1>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                {liveData?.dateStr || 'Today'} IST
              </span>
              {session?.isActive && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30 flex items-center gap-1">
                  <Sparkles size={10} /> Live QR Active
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              Classroom QR, deposit confirmation &amp; mobile lock release controls.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <select
            value={batchId}
            disabled={refreshing || loading}
            onChange={(e) => {
              setBatchId(e.target.value);
              if (setSelectedBatchId) setSelectedBatchId(e.target.value);
            }}
            className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500 max-w-[230px] disabled:opacity-60"
          >
            {batches.map(b => (
              <option key={b._id} value={b._id}>
                {b.batchName} ({b.status})
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setActiveTab(activeTab === 'live' ? 'history' : 'live')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 border cursor-pointer transition-all ${
              activeTab === 'history'
                ? 'bg-indigo-600 text-white border-indigo-500 shadow-sm'
                : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-50'
            }`}
          >
            <History size={13} />
            {activeTab === 'history' ? 'Live View' : 'History & Logs'}
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1 hover:bg-slate-50 cursor-pointer"
          >
            <Download size={13} /> CSV
          </button>

          <button
            type="button"
            onClick={async () => {
              await loadBatchesList();
              if (activeTab === 'live') await fetchLiveDashboard(false);
              else await fetchHistory();
            }}
            disabled={refreshing || historyLoading}
            className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 cursor-pointer flex items-center gap-1.5 text-xs font-bold disabled:opacity-60"
            title="Refresh"
          >
            <RefreshCw size={13} className={(refreshing || historyLoading) ? 'animate-spin text-emerald-500' : ''} />
            {(refreshing || historyLoading) && <span className="hidden sm:inline">Syncing...</span>}
          </button>
        </div>
      </div>

      {/* Compact Live Dashboard Count Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        <div
          onClick={() => { setActiveTab('live'); setStatusFilter('all'); }}
          className={`glass-panel rounded-xl px-3.5 py-2.5 border cursor-pointer transition-all hover:-translate-y-0.5 ${
            statusFilter === 'all' && activeTab === 'live' ? 'ring-2 ring-indigo-500 border-indigo-400/40' : 'border-slate-200/70 dark:border-white/10'
          }`}
        >
          <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
            <span>Total Students</span>
            <Users size={14} className="text-indigo-500" />
          </div>
          <div className="flex items-baseline justify-between gap-2 mt-1">
            <p className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white leading-none">{counts.totalStudents}</p>
            <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">Enrolled</p>
          </div>
        </div>

        <div
          onClick={() => { setActiveTab('live'); setStatusFilter('deposited'); }}
          className={`glass-panel rounded-xl px-3.5 py-2.5 border cursor-pointer transition-all hover:-translate-y-0.5 ${
            statusFilter === 'deposited' && activeTab === 'live' ? 'ring-2 ring-emerald-500 border-emerald-400/40' : 'border-slate-200/70 dark:border-white/10'
          }`}
        >
          <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
            <span>Deposited</span>
            <CheckCircle2 size={14} />
          </div>
          <div className="flex items-baseline justify-between gap-2 mt-1">
            <p className="text-xl sm:text-2xl font-black text-emerald-600 dark:text-emerald-300 leading-none">{counts.deposited}</p>
            <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
              {counts.releasedForBreak > 0
                ? `${counts.releasedForBreak} on lunch`
                : counts.returned > 0
                  ? `${counts.returned} returned`
                  : 'Held at bench'}
            </p>
          </div>
        </div>

        <div
          onClick={() => { setActiveTab('live'); setStatusFilter('awaiting_deposit'); }}
          className={`glass-panel rounded-xl px-3.5 py-2.5 border cursor-pointer transition-all hover:-translate-y-0.5 ${
            statusFilter === 'awaiting_deposit' && activeTab === 'live' ? 'ring-2 ring-amber-500 border-amber-400/40' : 'border-slate-200/70 dark:border-white/10'
          }`}
        >
          <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-amber-600 dark:text-amber-400">
            <span>Awaiting Deposit</span>
            <Clock size={14} />
          </div>
          <div className="flex items-baseline justify-between gap-2 mt-1">
            <p className="text-xl sm:text-2xl font-black text-amber-600 dark:text-amber-300 leading-none">{counts.awaitingDeposit}</p>
            <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">At bench</p>
          </div>
        </div>

        <div
          onClick={() => { setActiveTab('live'); setStatusFilter('not_brought'); }}
          className={`glass-panel rounded-xl px-3.5 py-2.5 border cursor-pointer transition-all hover:-translate-y-0.5 ${
            statusFilter === 'not_brought' && activeTab === 'live' ? 'ring-2 ring-rose-500 border-rose-400/40' : 'border-slate-200/70 dark:border-white/10'
          }`}
        >
          <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-rose-600 dark:text-rose-400">
            <span>Not Brought</span>
            <AlertTriangle size={14} />
          </div>
          <div className="flex items-baseline justify-between gap-2 mt-1">
            <p className="text-xl sm:text-2xl font-black text-rose-600 dark:text-rose-300 leading-none">{counts.notBrought}</p>
            <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
              {counts.notBroughtPending > 0 ? `${counts.notBroughtPending} pending` : 'Exceptions'}
            </p>
          </div>
        </div>

        <div
          onClick={() => { setActiveTab('live'); setStatusFilter('not_scanned'); }}
          className={`glass-panel rounded-xl px-3.5 py-2.5 border cursor-pointer transition-all hover:-translate-y-0.5 col-span-2 sm:col-span-1 ${
            statusFilter === 'not_scanned' && activeTab === 'live' ? 'ring-2 ring-slate-500 border-slate-400/40' : 'border-slate-200/70 dark:border-white/10'
          }`}
        >
          <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
            <span>Not Scanned</span>
            <Smartphone size={14} />
          </div>
          <div className="flex items-baseline justify-between gap-2 mt-1">
            <p className="text-xl sm:text-2xl font-black text-slate-700 dark:text-slate-200 leading-none">{counts.notScanned}</p>
            <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
              {counts.releasedForBreak > 0 ? `${counts.releasedForBreak} on break` : 'Pending'}
            </p>
          </div>
        </div>
      </div>

      {activeTab === 'live' ? (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
          {/* Left Panel: Dynamic QR Code & Controls */}
          <div className="xl:col-span-4 glass-panel rounded-2xl p-4 border border-slate-200/70 dark:border-white/10 space-y-3 relative overflow-hidden">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <QrCode size={16} className="text-emerald-600 dark:text-emerald-400" />
                <h2 className="font-black text-sm text-slate-900 dark:text-white">
                  Dynamic Collection QR
                </h2>
                {(togglingSession || togglingBatchPolicy) && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 text-[10px] font-bold">
                    <Loader2 size={10} className="animate-spin" /> Updating...
                  </span>
                )}
              </div>
              {session?.isActive && (
                <button
                  type="button"
                  onClick={() => setFullscreenQr(true)}
                  className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-200 flex items-center gap-1 cursor-pointer"
                >
                  <Maximize2 size={12} /> Projector
                </button>
              )}
            </div>

            {!session && !generatingQr ? (
              <div className="relative rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 p-5 text-center space-y-2.5 bg-slate-50/60 dark:bg-slate-900/40 overflow-hidden">
                {(refreshing || (loading && !liveData) || togglingBatchPolicy) && (
                  <div className="absolute inset-0 z-10 bg-white/80 dark:bg-slate-950/80 backdrop-blur-[2px] flex flex-col items-center justify-center gap-2 text-xs font-bold text-slate-600 dark:text-slate-300">
                    <Loader2 size={22} className="animate-spin text-emerald-500" />
                    <span>{togglingBatchPolicy ? 'Updating check-in lock policy...' : 'Checking daily QR session...'}</span>
                  </div>
                )}
                <div className="w-12 h-12 mx-auto rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                  <QrCode size={24} />
                </div>
                <div>
                  <p className="font-black text-slate-800 dark:text-white text-sm">
                    No Daily QR Generated Yet
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                    Generate today&apos;s dynamic QR code for Google Lens / Student Portal scanning.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleGenerateQr(true)}
                  disabled={generatingQr || !batchId}
                  className="w-full py-2 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs flex items-center justify-center gap-2 shadow-md shadow-emerald-600/25 cursor-pointer disabled:opacity-60"
                >
                  {generatingQr ? <Loader2 size={14} className="animate-spin" /> : <QrCode size={14} />}
                  {generatingQr ? 'Generating Dynamic QR...' : "Generate Today's QR Code"}
                </button>
                <label className="mt-2 pt-2.5 border-t border-slate-200/80 dark:border-slate-700/70 flex items-center justify-between text-left text-[11px] cursor-pointer">
                  <span className="font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                    {togglingBatchPolicy
                      ? <Loader2 size={12} className="animate-spin text-emerald-500 shrink-0" />
                      : liveData?.batch?.requireMobileCollection
                        ? <Lock size={12} className="text-rose-500 shrink-0" />
                        : <Unlock size={12} className="text-slate-400 shrink-0" />}
                    <span>Lock Morning On-Site Check-In Until Deposit</span>
                  </span>
                  <input
                    type="checkbox"
                    disabled={togglingBatchPolicy}
                    checked={Boolean(liveData?.batch?.requireMobileCollection)}
                    onChange={(e) => handleToggleBatchEnforcement(e.target.checked)}
                    className="w-4 h-4 accent-emerald-600 shrink-0 disabled:opacity-50"
                  />
                </label>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="relative bg-white rounded-2xl p-3 border border-slate-200 shadow-inner flex flex-col items-center min-h-[216px] justify-center overflow-hidden">
                  {qrDataUrl ? (
                    <img
                      src={qrDataUrl}
                      alt="Daily Mobile Collection QR Code"
                      className="w-44 h-44 sm:w-48 sm:h-48 object-contain select-none"
                    />
                  ) : (
                    <div className="w-44 h-44 sm:w-48 sm:h-48 rounded-xl bg-slate-100 flex flex-col items-center justify-center gap-2 text-slate-500">
                      <Loader2 size={28} className="animate-spin text-emerald-600" />
                      <span className="text-[11px] font-bold">Generating QR Code...</span>
                    </div>
                  )}

                  {(generatingQr || renderingQr || togglingSession) && qrDataUrl && (
                    <div className="absolute inset-0 z-10 bg-white/85 backdrop-blur-[2px] flex flex-col items-center justify-center gap-2 text-slate-700">
                      <Loader2 size={26} className="animate-spin text-emerald-600" />
                      <span className="text-xs font-black">
                        {generatingQr
                          ? 'Generating Dynamic QR...'
                          : togglingSession
                            ? (session?.isActive ? 'Pausing QR Session...' : 'Resuming QR Session...')
                            : 'Rendering QR Code...'}
                      </span>
                    </div>
                  )}

                  {session && (
                    <div className="mt-1.5 flex items-center gap-2 text-[11px] font-mono font-bold text-slate-700">
                      <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200">
                        {session.sessionCode}
                      </span>
                      <span className={`px-2 py-0.5 rounded border ${
                        session.isActive
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-amber-50 text-amber-700 border-amber-200'
                      }`}>
                        {session.isActive ? `Rotates in ${formatCountdown(secondsLeft)}` : 'Paused'}
                      </span>
                    </div>
                  )}
                </div>

                {/* Quick QR Action Row */}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => handleGenerateQr(true)}
                    disabled={generatingQr || togglingSession}
                    className="py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    {generatingQr ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />}
                    {generatingQr ? 'Generating...' : 'Rotate QR Now'}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleToggleSessionField({ isActive: !session?.isActive })}
                    disabled={!session || togglingSession || generatingQr}
                    className={`py-2 px-3 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer border disabled:opacity-60 ${
                      session?.isActive
                        ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-300/60'
                        : 'bg-indigo-600 text-white border-indigo-500'
                    }`}
                  >
                    {togglingSession ? (
                      <>
                        <Loader2 size={13} className="animate-spin" />
                        {session?.isActive ? 'Pausing...' : 'Resuming...'}
                      </>
                    ) : session?.isActive ? (
                      <><Pause size={13} /> Pause QR</>
                    ) : (
                      <><Play size={13} /> Resume QR</>
                    )}
                  </button>
                </div>

                {/* Minimal Session Controls */}
                <div className="rounded-2xl bg-slate-50/80 dark:bg-slate-900/50 border border-slate-200/80 dark:border-slate-800 p-3 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                      QR Rotation
                      {togglingSession && <Loader2 size={11} className="animate-spin text-indigo-500" />}
                    </span>
                    <select
                      disabled={!session || togglingSession}
                      value={session?.rotationIntervalSeconds || rotationInterval || 300}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setRotationInterval(val);
                        handleToggleSessionField({ rotationIntervalSeconds: val });
                      }}
                      className="px-2 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold text-xs disabled:opacity-60"
                    >
                      {![60, 120, 180, 300, 600, 900, 1800].includes(Number(session?.rotationIntervalSeconds)) && session?.rotationIntervalSeconds && (
                        <option value={session.rotationIntervalSeconds}>Every {session.rotationIntervalSeconds}s</option>
                      )}
                      <option value={60}>Every 1 min</option>
                      <option value={120}>Every 2 min</option>
                      <option value={180}>Every 3 min</option>
                      <option value={300}>Every 5 min</option>
                      <option value={600}>Every 10 min</option>
                      <option value={900}>Every 15 min</option>
                      <option value={1800}>Every 30 min</option>
                    </select>
                  </div>

                  <label className="flex items-center justify-between cursor-pointer pt-1">
                    <span className="font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                      {(togglingBatchPolicy || togglingSession)
                        ? <Loader2 size={13} className="animate-spin text-emerald-500" />
                        : session?.isEnforced !== false
                          ? <Lock size={13} className="text-rose-500" />
                          : <Unlock size={13} className="text-slate-400" />}
                      Require Deposit Before Check-In
                    </span>
                    <input
                      type="checkbox"
                      disabled={!session || togglingSession || togglingBatchPolicy}
                      checked={session?.isEnforced !== false}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        handleToggleSessionField({ isEnforced: checked });
                        handleToggleBatchEnforcement(checked);
                      }}
                      className="w-4 h-4 accent-emerald-600 disabled:opacity-50"
                    />
                  </label>
                </div>
              </div>
            )}
          </div>

          {/* Right Panel: Live Verification & Approval Queue */}
          <div className="xl:col-span-8 glass-panel rounded-2xl p-4 border border-slate-200/70 dark:border-white/10 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-black text-sm sm:text-base text-slate-900 dark:text-white flex items-center gap-1.5">
                  <ShieldCheck size={16} className="text-emerald-600 dark:text-emerald-400" />
                  Student Deposits &amp; Lock Controls
                </h2>
                <button
                  type="button"
                  onClick={handleShowAdbSetupGuide}
                  className="p-1 rounded-lg text-slate-400 hover:text-indigo-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  title="Android Kiosk Setup Guide"
                >
                  <Terminal size={13} />
                </button>
                {activeOperationLabel && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 border border-indigo-500/30 text-[10px] font-bold">
                    <Loader2 size={10} className="animate-spin" />
                    {activeOperationLabel}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {selectedUnlockedStudentIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => handleBulkLockAndResume(selectedUnlockedStudentIds)}
                    disabled={lockingBulk || releasingLunch || confirmingBulk}
                    className="px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-black flex items-center gap-1.5 shadow-md cursor-pointer disabled:opacity-60 shrink-0"
                    title="Confirm deposit, grant/resume Check-In & lock selected mobiles (PIN 0610)"
                  >
                    {lockingBulk ? <Loader2 size={13} className="animate-spin" /> : <Lock size={13} />}
                    Lock Selected ({selectedUnlockedStudentIds.length})
                  </button>
                )}

                {selectedLockedStudentIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => handleBulkUnlockAndHold(selectedLockedStudentIds)}
                    disabled={releasingLunch || lockingBulk || confirmingBulk}
                    className="px-3.5 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-black flex items-center gap-1.5 shadow-md cursor-pointer disabled:opacity-60 shrink-0"
                    title="Unlock & release selected mobiles and hold Check-In (PIN 0610)"
                  >
                    {releasingLunch ? <Loader2 size={13} className="animate-spin" /> : <Unlock size={13} />}
                    Unlock / Release Selected ({selectedLockedStudentIds.length})
                  </button>
                )}

                {selectedStudentIds.length === 0 && allUnlockedStudentIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => handleBulkLockAndResume(allUnlockedStudentIds)}
                    disabled={lockingBulk || releasingLunch || confirmingBulk}
                    className="px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-black flex items-center gap-1.5 shadow-md cursor-pointer disabled:opacity-60 shrink-0"
                    title="Confirm deposit, activate/resume Check-In & lock all submitted mobiles (PIN 0610)"
                  >
                    {lockingBulk ? <Loader2 size={13} className="animate-spin" /> : <Lock size={13} />}
                    Lock All ({allUnlockedStudentIds.length})
                  </button>
                )}

                {selectedStudentIds.length === 0 && allLockedStudentIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => handleBulkUnlockAndHold(allLockedStudentIds)}
                    disabled={releasingLunch || kioskBulkReleasing || lockingBulk}
                    className="px-3.5 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-black flex items-center gap-1.5 shadow-md cursor-pointer disabled:opacity-60 shrink-0"
                    title="Unlock & release all locked mobiles and put Check-In on Hold (PIN 0610)"
                  >
                    {(releasingLunch || kioskBulkReleasing) ? <Loader2 size={13} className="animate-spin" /> : <Unlock size={13} />}
                    Unlock / Release All ({allLockedStudentIds.length})
                  </button>
                )}
              </div>
            </div>

            {/* Filter & Search Bar */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1">
                {[
                  { id: 'all', label: `All (${counts.totalStudents})` },
                  { id: 'deposited', label: `Deposited (${counts.deposited})` },
                  { id: 'awaiting_deposit', label: `Awaiting (${counts.awaitingDeposit})` },
                  { id: 'released_for_break', label: `Released (${counts.releasedForBreak || 0})`, highlight: (counts.releasedForBreak || 0) > 0 },
                  { id: 'not_brought', label: `Not Brought (${counts.notBrought})` },
                  { id: 'not_scanned', label: `Not Scanned (${counts.notScanned})` }
                ].map(tab => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setStatusFilter(tab.id);
                      setSelectedStudentIds([]);
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-all ${
                      statusFilter === tab.id
                        ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-sm'
                        : tab.highlight
                          ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-400/40 hover:bg-amber-500/25'
                          : 'bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:bg-slate-200/70'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="relative min-w-[200px]">
                <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search student, roll no, slot..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </div>

            {/* Live One-by-One Locking / Unlocking Progress Banner */}
            {bulkProgress && (
              <div className={`rounded-xl px-3.5 py-2.5 border text-xs flex flex-col gap-2 ${
                bulkProgress.action === 'lock'
                  ? 'bg-rose-50/90 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800/60'
                  : 'bg-teal-50/90 dark:bg-teal-950/30 border-teal-200 dark:border-teal-800/60'
              }`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Loader2 size={14} className={`animate-spin shrink-0 ${
                      bulkProgress.action === 'lock' ? 'text-rose-600 dark:text-rose-400' : 'text-teal-600 dark:text-teal-400'
                    }`} />
                    <span className="font-black text-slate-900 dark:text-white truncate">
                      {bulkProgress.action === 'lock' ? 'Locking' : 'Unlocking'}{' '}
                      {Math.min(bulkProgress.total, bulkProgress.completed + bulkProgress.failed + 1)} of {bulkProgress.total}:{' '}
                      <span className={bulkProgress.action === 'lock' ? 'text-rose-600 dark:text-rose-300' : 'text-teal-700 dark:text-teal-300'}>
                        {bulkProgress.currentStudentName || 'Starting...'}
                      </span>
                      {bulkProgress.currentRollNumber ? (
                        <span className="ml-1 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                          ({bulkProgress.currentRollNumber})
                        </span>
                      ) : null}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono text-[11px] font-bold text-slate-600 dark:text-slate-300">
                      {bulkProgress.completed}/{bulkProgress.total} done
                      {bulkProgress.failed > 0 ? ` • ${bulkProgress.failed} skipped` : ''}
                    </span>
                    <button
                      type="button"
                      onClick={() => { bulkCancelRef.current = true; }}
                      className="px-2 py-0.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[10px] font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 cursor-pointer"
                    >
                      Stop
                    </button>
                  </div>
                </div>
                <div className="w-full h-1.5 rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full transition-all duration-200 rounded-full ${
                      bulkProgress.action === 'lock' ? 'bg-rose-600' : 'bg-teal-600'
                    }`}
                    style={{
                      width: `${Math.min(100, Math.round(((bulkProgress.completed + bulkProgress.failed) / Math.max(1, bulkProgress.total)) * 100))}%`
                    }}
                  />
                </div>
              </div>
            )}

            {/* Internal Scroller Roster Table with Internal Loader */}
            <div className="relative rounded-2xl border border-slate-200/80 dark:border-slate-800 overflow-hidden">
              {(refreshing || (loading && !liveData) || confirmingBulk || kioskBulkReleasing) && !bulkProgress && (
                <div className="absolute inset-0 z-20 bg-white/75 dark:bg-slate-900/80 backdrop-blur-[2px] flex flex-col items-center justify-center gap-2 text-xs font-bold text-slate-600 dark:text-slate-300">
                  <Loader2 size={24} className="animate-spin text-emerald-500" />
                  <span>
                    {confirmingBulk
                      ? 'Confirming selected deposits...'
                      : kioskBulkReleasing
                      ? 'Sending remote unlock to all locked phones...'
                      : 'Loading student statuses...'}
                  </span>
                </div>
              )}
              <div className="overflow-auto max-h-[440px]">
                <table className="w-full text-left border-collapse">
                <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-slate-900 shadow-[0_1px_0_0_rgba(148,163,184,0.2)]">
                  <tr className="text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    <th className="py-3 px-3 w-9">
                      <button
                        type="button"
                        onClick={toggleSelectAll}
                        className="text-slate-500 hover:text-emerald-600 cursor-pointer"
                        title="Select visible students"
                      >
                        {selectedStudentIds.length > 0 && selectedStudentIds.length === selectableRows.length
                          ? <CheckSquare size={16} className="text-emerald-600" />
                          : <Square size={16} />}
                      </button>
                    </th>
                    <th className="py-3 px-3">Student</th>
                    <th className="py-3 px-3">Mobile Status</th>
                    <th className="py-3 px-3">Timestamps / Details</th>
                    <th className="py-3 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                  {filteredStudents.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-10 text-center text-slate-500 dark:text-slate-400 font-medium">
                        No students match the current filter.
                      </td>
                    </tr>
                  ) : filteredStudents.map((s) => {
                    const meta = STATUS_META[s.status] || STATUS_META.not_scanned;
                    const StatusIcon = meta.icon;
                    const rec = s.record;
                    const kiosk = kioskByStudentMap.get(String(s.studentId)) || null;
                    const isEmergencyUnlockedNow = Boolean(
                      kiosk?.depositStatus === 'EMERGENCY_UNLOCKED' &&
                      kiosk?.emergencyUnlockUntil &&
                      new Date(kiosk.emergencyUnlockUntil).getTime() > Date.now()
                    );
                    const emergencyRemainingMins = isEmergencyUnlockedNow
                      ? Math.max(1, Math.ceil((new Date(kiosk.emergencyUnlockUntil).getTime() - Date.now()) / 60000))
                      : 0;
                    const isPendingReleaseNow = kiosk?.depositStatus === 'PENDING_RELEASE';
                    const isReleasedOrUnlocking = Boolean(
                      s.status === 'released_for_break' ||
                      (s.status !== 'deposited' && (
                        kiosk?.depositStatus === 'RELEASED' ||
                        isPendingReleaseNow ||
                        isEmergencyUnlockedNow
                      ))
                    );
                    const isKioskLockedNow = Boolean(
                      !isReleasedOrUnlocking &&
                      kiosk?.depositStatus !== 'RELEASED' &&
                      !isPendingReleaseNow &&
                      !isEmergencyUnlockedNow &&
                      (kiosk?.isKioskLocked || kiosk?.depositStatus === 'DEPOSITED' || kiosk?.depositStatus === 'PENDING_LOCK')
                    );
                    const hasKioskEnrollment =
                      kiosk?.deviceEnrollmentStatus === 'DEVICE_OWNER_ENROLLED' ||
                      kiosk?.deviceEnrollmentStatus === 'HYBRID_OVERLAY_ENROLLED';
                    const canSelect = s.status !== 'not_brought_approved';
                    const isSelected = selectedStudentIds.includes(s.studentId);
                    const depositRounds = Number(rec?.depositCount || 0);
                    const nextRoundNum = depositRounds + 1;
                    const isRedepositAwaiting = s.status === 'awaiting_deposit' && depositRounds >= 1;
                    const cycleEntries = rec ? buildMobileCycleEntries(rec) : [];
                    const latestCycle = cycleEntries.length > 0 ? cycleEntries[cycleEntries.length - 1] : null;
                    const deviceLabel = rec?.deviceTag || kiosk?.deviceModel || '';
                    const rowProgressState = bulkProgress?.statusesById?.[String(s.studentId)] || '';

                    return (
                      <tr
                        key={s.studentId}
                        className={`transition-colors ${
                          rowProgressState === 'processing'
                            ? bulkProgress?.action === 'lock'
                              ? 'bg-rose-50/90 dark:bg-rose-950/30 ring-1 ring-inset ring-rose-300 dark:ring-rose-800/70'
                              : 'bg-teal-50/90 dark:bg-teal-950/30 ring-1 ring-inset ring-teal-300 dark:ring-teal-800/70'
                            : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                        }`}
                      >
                        <td className="py-2.5 px-3 align-middle">
                          {canSelect && (
                            <button
                              type="button"
                              onClick={() => toggleSelectOne(s.studentId)}
                              className="text-slate-400 hover:text-emerald-600 cursor-pointer flex items-center justify-center"
                            >
                              {isSelected ? <CheckSquare size={16} className="text-emerald-600" /> : <Square size={16} />}
                            </button>
                          )}
                        </td>
                        <td className="py-2.5 px-3 align-middle">
                          <div className="flex items-center gap-2.5">
                            <img
                              src={resolveMediaUrl(s.equippedAvatar || s.profileImage, { fallback: '/logo.png' })}
                              alt={s.name}
                              onError={(e) => handleMediaImgError(e, s.equippedAvatar || s.profileImage, '/logo.png')}
                              className="w-8 h-8 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="font-bold text-slate-900 dark:text-white truncate max-w-[170px]">{s.name}</span>
                                {s.clusterName && <ClusterBadge name={s.clusterName} color={s.clusterColor} />}
                                {rowProgressState === 'processing' && (
                                  <span className={`px-1.5 py-0.5 rounded text-[10px] font-black flex items-center gap-1 ${
                                    bulkProgress?.action === 'lock'
                                      ? 'bg-rose-600 text-white'
                                      : 'bg-teal-600 text-white'
                                  }`}>
                                    <Loader2 size={9} className="animate-spin" />
                                    {bulkProgress?.action === 'lock' ? 'Locking...' : 'Unlocking...'}
                                  </span>
                                )}
                                {rowProgressState === 'pending' && (
                                  <span className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 text-[10px] font-bold">
                                    Queued
                                  </span>
                                )}
                                {rowProgressState === 'done' && (
                                  <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-black">
                                    {bulkProgress?.action === 'lock' ? 'Locked ✓' : 'Unlocked ✓'}
                                  </span>
                                )}
                                {rowProgressState === 'failed' && (
                                  <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-800 dark:text-amber-300 text-[10px] font-bold">
                                    Skipped
                                  </span>
                                )}
                                {s.onApprovedLeave && (
                                  <span className="px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-600 dark:text-sky-300 text-[10px] font-bold">
                                    Leave
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                                {s.rollNumber || s.email}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-2.5 px-3 align-middle">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-black border ${meta.badgeClass}`}>
                              <StatusIcon size={11} />
                              {meta.label}
                            </span>
                            {rec?.checkInOnHold && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-800 dark:text-amber-300 text-[10px] font-bold border border-amber-500/35">
                                <Pause size={9} /> Hold
                              </span>
                            )}
                            {kiosk && hasKioskEnrollment && (isKioskLockedNow || isPendingReleaseNow || isEmergencyUnlockedNow) && (
                              <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                isKioskLockedNow
                                  ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30'
                                  : 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/35'
                              }`}>
                                {isKioskLockedNow ? <Lock size={9} /> : <Unlock size={9} />}
                                {isKioskLockedNow
                                  ? 'Locked'
                                  : isPendingReleaseNow
                                  ? 'Syncing Unlock'
                                  : `1h Pin (${emergencyRemainingMins}m)`}
                              </span>
                            )}
                          </div>
                          {(deviceLabel || depositRounds > 1 || isRedepositAwaiting || (kiosk && Number(kiosk.tamperCount || 0) > 0) || (!s.isCheckedInActive && !(s.status === 'deposited' || s.status === 'not_brought_approved' || rec?.initialCheckInGranted) && session?.isEnforced !== false)) && (
                            <div className="flex flex-wrap items-center gap-1.5 mt-1 text-[10px] text-slate-500 dark:text-slate-400">
                              {deviceLabel && (
                                <span className="font-mono truncate max-w-[130px]" title={deviceLabel}>{deviceLabel}</span>
                              )}
                              {(depositRounds > 1 || isRedepositAwaiting) && (
                                <span className="px-1.5 py-0.5 rounded bg-indigo-500/10 text-indigo-600 dark:text-indigo-300 font-bold">
                                  Round #{isRedepositAwaiting ? nextRoundNum : depositRounds}
                                </span>
                              )}
                              {kiosk && Number(kiosk.tamperCount || 0) > 0 && (
                                <span
                                  className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 font-bold"
                                  title={kiosk.lastTamperReason || 'Tamper detected'}
                                >
                                  <AlertTriangle size={9} /> {kiosk.tamperCount}
                                </span>
                              )}
                              {!s.isCheckedInActive &&
                                !(s.status === 'deposited' || s.status === 'not_brought_approved' || rec?.initialCheckInGranted) &&
                                session?.isEnforced !== false && (
                                <span className="px-1.5 py-0.5 rounded bg-slate-500/10 text-slate-500 dark:text-slate-400 font-semibold">
                                  Check-In Blocked
                                </span>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 align-middle text-[11px] text-slate-600 dark:text-slate-300">
                          {rec ? (
                            <div className="space-y-0.5">
                              {rec.confirmedAt ? (
                                <p className="whitespace-nowrap">
                                  In: <strong className="font-mono text-slate-800 dark:text-slate-100">{formatISTTime(rec.confirmedAt)}</strong>
                                  {rec.confirmedBy?.name ? (
                                    <span className="text-[10px] text-slate-400 ml-1">• {rec.confirmedBy.name.split(' ')[0]}</span>
                                  ) : null}
                                </p>
                              ) : rec.scannedAt ? (
                                <p className="whitespace-nowrap">
                                  Scanned: <strong className="font-mono text-slate-800 dark:text-slate-100">{formatISTTime(rec.scannedAt)}</strong>
                                </p>
                              ) : null}
                              {latestCycle?.releasedAt && (
                                <p className="whitespace-nowrap text-[10px] text-indigo-600 dark:text-indigo-300 font-medium">
                                  Out: <span className="font-mono font-bold">{formatISTTime(latestCycle.releasedAt)}</span>
                                </p>
                              )}
                              {cycleEntries.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => setAuditModalRecord({ ...rec, studentName: s.name, studentRoll: s.rollNumber })}
                                  className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                                >
                                  +{cycleEntries.length - 1} earlier round{cycleEntries.length - 1 > 1 ? 's' : ''} →
                                </button>
                              )}
                              {rec.notBroughtReason && (
                                <p className="text-[10px] text-rose-600 dark:text-rose-300 truncate max-w-[180px]" title={rec.notBroughtReason}>
                                  Reason: &ldquo;{rec.notBroughtReason}&rdquo;
                                </p>
                              )}
                              {rec.adminReviewNote && (
                                <p className="text-[10px] text-sky-600 dark:text-sky-300 truncate max-w-[180px]" title={rec.adminReviewNote}>
                                  Note: {rec.adminReviewNote}
                                </p>
                              )}
                            </div>
                          ) : (
                            <span className="text-slate-400 text-[11px]">Waiting for scan</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 align-middle text-right">
                          <div className="flex flex-wrap items-center justify-end gap-1.5">
                            {/* Admin-only Mobile Not Brought Review */}
                            {s.status === 'not_brought_pending' && (
                              isAdmin ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleReviewNotBrought(s, 'approve')}
                                    disabled={reviewingId === rec?._id}
                                    className="px-2.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-black text-[11px] flex items-center gap-1 cursor-pointer disabled:opacity-60"
                                  >
                                    {reviewingId === rec?._id && <Loader2 size={12} className="animate-spin" />}
                                    {reviewingId === rec?._id ? 'Processing...' : 'Approve Check-In'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleReviewNotBrought(s, 'reject')}
                                    disabled={reviewingId === rec?._id}
                                    className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-black text-[11px] flex items-center gap-1 cursor-pointer disabled:opacity-60"
                                  >
                                    {reviewingId === rec?._id && <Loader2 size={12} className="animate-spin" />}
                                    {reviewingId === rec?._id ? 'Processing...' : 'Reject'}
                                  </button>
                                </>
                              ) : (
                                <span className="px-2 py-1 rounded-lg bg-rose-500/10 border border-rose-500/25 text-rose-600 dark:text-rose-300 text-[10px] font-bold flex items-center gap-1">
                                  <ShieldAlert size={11} /> Admin Only
                                </span>
                              )
                            )}

                            {/* Lock appears ONLY after student clicks Deposit or Re-Deposit (awaiting_deposit); Unlock & Release are unified */}
                            {(() => {
                              const isLockedState = s.status === 'deposited'
                                ? !isEmergencyUnlockedNow
                                : (s.status === 'released_for_break' || s.status === 'awaiting_deposit')
                                ? false
                                : Boolean(!isReleasedOrUnlocking && isKioskLockedNow);
                              const isLockableState = Boolean(
                                s.status === 'awaiting_deposit' ||
                                (s.status === 'deposited' && isEmergencyUnlockedNow)
                              );
                              const isBusy = kioskActionRowId === String(s.studentId);

                              if (isLockableState) {
                                return (
                                  <button
                                    type="button"
                                    onClick={() => handleToggleLockUnlock(s, 'lock', hasKioskEnrollment)}
                                    disabled={isBusy}
                                    className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-black text-[11px] flex items-center gap-1 cursor-pointer disabled:opacity-60 transition-colors"
                                    title="Confirm deposit, grant/resume Check-In & lock mobile (PIN 0610)"
                                  >
                                    {isBusy && kioskActionType === 'lock'
                                      ? <Loader2 size={12} className="animate-spin" />
                                      : <Lock size={12} />}
                                    {isBusy && kioskActionType === 'lock'
                                      ? 'Locking...'
                                      : isRedepositAwaiting
                                      ? `Lock #${nextRoundNum}`
                                      : 'Lock'}
                                  </button>
                                );
                              }

                              if (isLockedState) {
                                return (
                                  <button
                                    type="button"
                                    onClick={() => handleToggleLockUnlock(s, 'unlock', hasKioskEnrollment)}
                                    disabled={isBusy}
                                    className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-black text-[11px] flex items-center gap-1 cursor-pointer disabled:opacity-60 transition-colors"
                                    title="Unlock & release mobile for break and put Check-In on Hold (PIN 0610)"
                                  >
                                    {isBusy && kioskActionType === 'unlock'
                                      ? <Loader2 size={12} className="animate-spin" />
                                      : <Unlock size={12} />}
                                    {isBusy && kioskActionType === 'unlock' ? 'Releasing...' : 'Unlock / Release'}
                                  </button>
                                );
                              }

                              if (s.status === 'released_for_break' || s.status === 'not_scanned') {
                                return (
                                  <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 px-1.5">
                                    {s.status === 'released_for_break' ? 'Awaiting Re-Deposit' : 'Awaiting Submit'}
                                  </span>
                                );
                              }
                              return null;
                            })()}

                            {rec && (
                              <button
                                type="button"
                                onClick={() => setAuditModalRecord({ ...rec, studentName: s.name, studentRoll: s.rollNumber })}
                                className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-600 dark:text-slate-300 cursor-pointer"
                                title="View Audit Log"
                              >
                                <Eye size={13} />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* History & Audit Logs View */
        <div className="glass-panel rounded-3xl p-5 sm:p-6 border border-slate-200/70 dark:border-white/10 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h2 className="font-black text-base sm:text-lg text-slate-900 dark:text-white flex items-center gap-2">
                <History size={18} className="text-indigo-500" />
                Daily Mobile Collection History & Audit Trail
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Complete record of daily QR sessions, scan timestamps, front-bench confirmations, and Admin exception approvals.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                type="date"
                value={historyStartDate}
                onChange={(e) => setHistoryStartDate(e.target.value)}
                className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold"
              />
              <span className="text-xs text-slate-400">to</span>
              <input
                type="date"
                value={historyEndDate}
                onChange={(e) => setHistoryEndDate(e.target.value)}
                className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold"
              />
              <select
                value={historyStatus}
                onChange={(e) => setHistoryStatus(e.target.value)}
                className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold"
              >
                <option value="all">All Statuses</option>
                <option value="deposited">Deposited</option>
                <option value="released_for_break">Released for Break (Taken)</option>
                <option value="awaiting_deposit">Awaiting Deposit</option>
                <option value="not_brought_pending">Not Brought (Pending)</option>
                <option value="not_brought_approved">Not Brought (Approved)</option>
                <option value="not_brought_rejected">Not Brought (Rejected)</option>
              </select>
              <input
                type="text"
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                placeholder="Search student/roll..."
                className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-medium"
              />
            </div>
          </div>

          {historySessions.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {historySessions.slice(0, 7).map(hs => (
                <div key={hs._id} className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 text-[11px]">
                  <span className="font-black text-slate-800 dark:text-white">{hs.dateStr}</span>
                  <span className="mx-1.5 text-slate-400">•</span>
                  <span className="font-mono text-indigo-600 dark:text-indigo-300">{hs.sessionCode}</span>
                  <span className="mx-1.5 text-slate-400">•</span>
                  <span className="text-slate-500">By {hs.createdBy?.name || 'Staff'}</span>
                </div>
              ))}
            </div>
          )}

          <div className="relative overflow-x-auto rounded-2xl border border-slate-200/80 dark:border-slate-800">
            {historyLoading && (
              <div className="absolute inset-0 z-20 bg-white/75 dark:bg-slate-900/80 backdrop-blur-[2px] flex flex-col items-center justify-center gap-2 text-xs font-bold text-slate-600 dark:text-slate-300">
                <Loader2 size={24} className="animate-spin text-emerald-500" />
                <span>Loading mobile collection history...</span>
              </div>
            )}
            <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-900/70 border-b border-slate-200 dark:border-slate-800 text-[11px] font-black uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-3">Date</th>
                    <th className="py-3 px-3">Student</th>
                    <th className="py-3 px-3">Status &amp; Rounds</th>
                    <th className="py-3 px-3">Deposits &amp; Taking Timeline</th>
                    <th className="py-3 px-3">Audit Trail</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {historyRecords.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-10 text-center text-slate-500">
                        No historical mobile collection records found for this filter.
                      </td>
                    </tr>
                  ) : historyRecords.map(rec => {
                    const meta = STATUS_META[rec.status] || STATUS_META.not_scanned;
                    const cycles = buildMobileCycleEntries(rec);
                    return (
                      <tr key={rec._id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 align-top">
                        <td className="py-3 px-3 font-mono font-bold text-slate-700 dark:text-slate-200 whitespace-nowrap">{rec.dateStr}</td>
                        <td className="py-3 px-3">
                          <div className="font-bold text-slate-900 dark:text-white">{rec.studentId?.name || 'Student'}</div>
                          <div className="text-[11px] font-mono text-slate-500">{rec.studentId?.rollNumber || rec.studentId?.email}</div>
                        </td>
                        <td className="py-3 px-3 space-y-1">
                          <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-black border ${meta.badgeClass}`}>
                            {meta.label}
                          </span>
                          <div className="flex flex-wrap gap-1 text-[10px]">
                            {rec.depositCount > 0 && (
                              <span className="px-2 py-0.5 rounded bg-indigo-500/10 text-indigo-600 dark:text-indigo-300 font-bold">
                                {rec.depositCount} Round{rec.depositCount > 1 ? 's' : ''}
                              </span>
                            )}
                            {rec.initialCheckInGranted && (
                              <span className="px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-bold">
                                Check-In Unlocked
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-[11px] space-y-1.5">
                          {cycles.length > 0 ? cycles.map((c) => (
                            <div key={c.cycleNumber} className="px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-700/60 space-y-0.5">
                              <div className="font-black text-slate-700 dark:text-slate-200">
                                Round #{c.cycleNumber}
                                {c.confirmedByName ? <span className="font-normal text-slate-500"> • Confirmed by {c.confirmedByName}</span> : ''}
                              </div>
                              <div className="font-mono text-[10px] text-slate-600 dark:text-slate-300 flex flex-wrap gap-x-3 gap-y-0.5">
                                {c.scannedAt && <span>Scan: {formatISTTime(c.scannedAt)}</span>}
                                {c.confirmedAt && <span>Deposited: {formatISTTime(c.confirmedAt)}</span>}
                                {c.releasedAt && (
                                  <span className="text-indigo-600 dark:text-indigo-300 font-bold">
                                    Taken: {formatISTTime(c.releasedAt)}{c.releaseReason ? ` (${c.releaseReason})` : ''}
                                  </span>
                                )}
                              </div>
                            </div>
                          )) : (
                            <div className="text-[11px] space-y-0.5">
                              {rec.scannedAt && <p>Scanned: <span className="font-mono">{formatISTDateTime(rec.scannedAt)}</span></p>}
                              {rec.adminReviewedAt && (
                                <p>
                                  Admin Review: <span className="font-mono font-bold">{formatISTDateTime(rec.adminReviewedAt)}</span>
                                  {rec.adminReviewedBy?.name ? ` by ${rec.adminReviewedBy.name}` : ''}
                                </p>
                              )}
                              {!rec.scannedAt && !rec.adminReviewedAt && <span className="text-slate-400">—</span>}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3">
                          <button
                            type="button"
                            onClick={() => setAuditModalRecord({ ...rec, studentName: rec.studentId?.name, studentRoll: rec.studentId?.rollNumber })}
                            className="px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-300 font-bold text-[11px] flex items-center gap-1 cursor-pointer"
                          >
                            <Eye size={12} /> View ({rec.auditLogs?.length || 0})
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
          </div>
        </div>
      )}

      {/* Fullscreen Projector QR Modal */}
      {fullscreenQr && session && (
        <div className="fixed inset-0 z-[900] bg-slate-950/95 backdrop-blur-xl flex flex-col items-center justify-center p-6 text-white">
          <button
            type="button"
            onClick={() => setFullscreenQr(false)}
            className="absolute top-6 right-6 px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer"
          >
            <Minimize2 size={15} /> Exit Projector View
          </button>
          <div className="max-w-lg w-full text-center space-y-5">
            <span className="px-4 py-1.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-xs font-black uppercase tracking-widest">
              {liveData?.batch?.batchName} • {liveData?.dateStr}
            </span>
            <h2 className="text-3xl font-black tracking-tight">Scan Daily Mobile Collection QR</h2>
            <p className="text-sm text-slate-300">
              Scan using <strong>Google Lens</strong> / Phone Camera or your SRSMS Student Portal, enter your Roll Number and click <strong>Submit</strong> — then drop your mobile at the front bench for Mentor/Admin confirmation.
            </p>
            <div className="relative bg-white rounded-3xl p-6 inline-block shadow-2xl">
              {qrDataUrl ? (
                <img src={qrDataUrl} alt="Projector QR" className="w-80 h-80 object-contain" />
              ) : (
                <div className="w-80 h-80 flex flex-col items-center justify-center gap-2 text-slate-500">
                  <Loader2 size={32} className="animate-spin text-emerald-500" />
                  <span className="text-xs font-bold">Generating Projector QR...</span>
                </div>
              )}
              {(generatingQr || renderingQr || togglingSession) && qrDataUrl && (
                <div className="absolute inset-0 rounded-3xl bg-white/80 backdrop-blur-[2px] flex flex-col items-center justify-center gap-2 text-slate-700">
                  <Loader2 size={30} className="animate-spin text-emerald-600" />
                  <span className="text-xs font-black uppercase tracking-wider">
                    {generatingQr ? 'Rotating QR...' : togglingSession ? 'Updating QR...' : 'Rendering QR...'}
                  </span>
                </div>
              )}
            </div>
            <div className="flex items-center justify-center gap-4 text-sm font-mono font-bold">
              <span className="px-3 py-1 rounded-xl bg-white/10">Code: {session?.sessionCode}</span>
              <span className="px-3 py-1 rounded-xl bg-emerald-500/20 text-emerald-300">
                {session?.isActive ? `Auto-refreshes in ${formatCountdown(secondsLeft)}` : 'Paused'}
              </span>
              <span className="px-3 py-1 rounded-xl bg-amber-500/20 text-amber-300">
                Awaiting Deposit: {counts.awaitingDeposit}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Audit Log Inspection Modal */}
      {auditModalRecord && (
        <div className="fixed inset-0 z-[850] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setAuditModalRecord(null)}>
          <div className="w-full max-w-xl bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-700 p-6 shadow-2xl space-y-4 max-h-[85vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-black text-lg text-slate-900 dark:text-white">
                  Audit Trail — {auditModalRecord.studentName || 'Student'}
                </h3>
                <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
                  {auditModalRecord.studentRoll} • Date: {auditModalRecord.dateStr}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAuditModalRecord(null)}
                className="px-3 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-bold cursor-pointer"
              >
                Close
              </button>
            </div>

            {buildMobileCycleEntries(auditModalRecord).length > 0 && (
              <div className="p-3 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200/80 dark:border-indigo-800/60 space-y-1.5">
                <p className="text-[11px] font-black uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                  Today&apos;s Deposit &amp; Release Rounds ({buildMobileCycleEntries(auditModalRecord).length})
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {buildMobileCycleEntries(auditModalRecord).map((c) => (
                    <div key={c.cycleNumber} className="px-2.5 py-1.5 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-indigo-100 dark:border-indigo-900/50 text-[11px] font-mono text-slate-700 dark:text-slate-200">
                      <span className="font-bold text-indigo-600 dark:text-indigo-300 mr-1.5">R{c.cycleNumber}:</span>
                      {c.confirmedAt ? `${formatISTTime(c.confirmedAt)} In` : 'Pending'}
                      {c.releasedAt ? ` → ${formatISTTime(c.releasedAt)} Out` : ''}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-2.5">
              {(auditModalRecord.auditLogs || []).slice().reverse().map((log, idx) => (
                <div key={idx} className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/70 text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-black text-indigo-600 dark:text-indigo-300">{log.action}</span>
                    <span className="font-mono text-[11px] text-slate-500">{formatISTDateTime(log.timestamp)}</span>
                  </div>
                  {(log.fromStatus || log.toStatus) && (
                    <p className="text-[11px] text-slate-600 dark:text-slate-300">
                      Status: <span className="font-mono">{log.fromStatus || 'none'}</span> → <span className="font-mono font-bold">{log.toStatus}</span>
                    </p>
                  )}
                  <p className="text-[11px] text-slate-600 dark:text-slate-300">
                    Actor: <strong>{log.actorName || 'System'}</strong> ({log.actorRole || 'system'})
                  </p>
                  {log.note && <p className="text-[11px] text-slate-500 dark:text-slate-400 italic">{log.note}</p>}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default MobileCollectionDashboard;
