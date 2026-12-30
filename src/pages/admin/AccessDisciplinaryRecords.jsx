import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import Swal from 'sweetalert2';
import {
  ShieldAlert, ShieldCheck, Clock, Ban, CheckCircle2, Search, RefreshCw,
  Download, AlertTriangle, Eye, FileText, FileWarning, Coins,
  CalendarX, Scale, Send, XCircle, Plus, Users, KeyRound,
  Copy, Check, MessageSquare, Loader2, Snowflake, Unlock
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useGlobalBatch } from '../../context/GlobalBatchContext';
import SkeletonLoader from '../../components/SkeletonLoader';
import AccessHistoryModal from '../../components/AccessHistoryModal';
import LeaveLetterModal from '../../components/LeaveLetterModal';
import IssueWarningModal from '../../components/IssueWarningModal';
import ClusterBadge from '../../components/ClusterBadge';
import {
  getISTDateStrFromDate,
  formatISTReportDate,
  filterWarningsByISTDate,
  buildDailyWarningWhatsAppText
} from '../../utils/dailyWarningReport';

const BLOCK_TYPE_LABELS = {
  warning_limit: 'Warning Limit Reached',
  unapproved_absence: 'Unapproved Absence',
  manual: 'Manual Hold'
};

const AccessDisciplinaryRecords = () => {
  const { user, refreshUser } = useAuth();
  const { batchesList, selectedBatchId, setSelectedBatchId } = useGlobalBatch();

  const isStudent = user?.role === 'student';
  const isMentor = user?.role === 'mentor';

  const [logs, setLogs] = useState([]);
  const [overview, setOverview] = useState({
    appeals: [],
    warnings: [],
    fines: [],
    blockedStudents: [],
    stats: {}
  });
  const [studentStatus, setStudentStatus] = useState(null);
  const [batchStudents, setBatchStudents] = useState([]);
  const [activePolicy, setActivePolicy] = useState({ maxWarningsBeforeBlock: 5, coinPenaltyPercent: 50 });

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  // UI tabs & filters
  const [activeTab, setActiveTab] = useState(() => (user?.role === 'student' ? 'warnings' : 'appeals'));
  const [searchTerm, setSearchTerm] = useState('');
  const [batchFilter, setBatchFilter] = useState(() => selectedBatchId || '');
  const [clusterFilter, setClusterFilter] = useState('all');
  const [actionFilter, setActionFilter] = useState('all');

  // Modals
  const [historyModalOpen, setHistoryModalOpen] = useState(false);
  const [historyStudent, setHistoryStudent] = useState(null);
  const [previewPdfUrl, setPreviewPdfUrl] = useState(null);
  const [warningModalOpen, setWarningModalOpen] = useState(false);
  const [warningModalMode, setWarningModalMode] = useState('warning');
  const [warningPreselectId, setWarningPreselectId] = useState('');
  const [selectedBlockedIds, setSelectedBlockedIds] = useState([]);
  const [bulkUnblocking, setBulkUnblocking] = useState(false);
  const [bulkBankBusy, setBulkBankBusy] = useState(false);

  // Interactive Audit Absences modal state
  const [auditModalOpen, setAuditModalOpen] = useState(false);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditBlocking, setAuditBlocking] = useState(false);
  const [auditDateStr, setAuditDateStr] = useState('');
  const [auditCandidates, setAuditCandidates] = useState([]);
  const [selectedAuditIds, setSelectedAuditIds] = useState([]);
  const [auditSearch, setAuditSearch] = useState('');

  // Daily WhatsApp Warning Cards Report modal state
  const [dailyReportModalOpen, setDailyReportModalOpen] = useState(false);
  const [dailyReportDateStr, setDailyReportDateStr] = useState(() => getISTDateStrFromDate());
  const [dailyReportClusterFilter, setDailyReportClusterFilter] = useState('all');
  const [dailyReportFormatMode, setDailyReportFormatMode] = useState('compact');
  const [dailyReportCopied, setDailyReportCopied] = useState(false);

  // Sync global batch change
  useEffect(() => {
    if (selectedBatchId && selectedBatchId !== 'all') {
      setBatchFilter(selectedBatchId);
    }
  }, [selectedBatchId]);

  const activeBatchQuery = useMemo(() => {
    const effective = batchFilter || (selectedBatchId !== 'all' ? selectedBatchId : '');
    return effective && effective !== 'all' ? `?batchId=${effective}` : '';
  }, [batchFilter, selectedBatchId]);

  const fetchAllData = useCallback(async (isManual = false) => {
    if (isManual) setRefreshing(true);
    else setLoading(true);
    setError('');

    try {
      if (isStudent) {
        const [logsRes, statusRes] = await Promise.all([
          axios.get('/auth/student-access-logs'),
          axios.get('/disciplinary/my-status')
        ]);
        setLogs(Array.isArray(logsRes.data) ? logsRes.data : []);
        setStudentStatus(statusRes.data || null);
      } else {
        const [logsRes, overviewRes, studentsRes, rulesRes] = await Promise.all([
          axios.get(`/auth/student-access-logs${activeBatchQuery}`),
          axios.get(`/disciplinary/overview${activeBatchQuery}`),
          axios.get(`/auth/students${activeBatchQuery}`),
          axios.get(`/disciplinary/rules${activeBatchQuery}`).catch(() => ({ data: {} }))
        ]);
        setLogs(Array.isArray(logsRes.data) ? logsRes.data : []);
        setOverview({
          appeals: overviewRes.data?.appeals || [],
          warnings: overviewRes.data?.warnings || [],
          blockedStudents: overviewRes.data?.blockedStudents || [],
          stats: overviewRes.data?.stats || {}
        });
        setBatchStudents(Array.isArray(studentsRes.data) ? studentsRes.data : []);
        if (rulesRes.data?.policy) {
          setActivePolicy(rulesRes.data.policy);
        }
      }
    } catch (err) {
      console.error('Error fetching disciplinary records:', err);
      setError('Failed to load disciplinary records.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [isStudent, activeBatchQuery]);

  useEffect(() => {
    fetchAllData();
  }, [fetchAllData]);

  // Automatically freeze student SR Bank accounts ONLY while Admin/Mentor has Disciplinary Panel open; unfreeze on exit/close
  useEffect(() => {
    if (!user?._id || !['admin', 'mentor'].includes(user.role)) return;

    let cancelled = false;
    let leftSent = false;
    const sessionId = `disc_${user._id}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const autoReason = 'Auto-frozen on Disciplinary Panel entry';

    const sendLeaveBeacon = () => {
      if (leftSent) return;
      leftSent = true;
      const base = axios.defaults.baseURL || '';
      const url = base ? `${base}/gamification/bank/disciplinary-presence` : '/api/gamification/bank/disciplinary-presence';
      const payload = JSON.stringify({ action: 'leave', sessionId });
      try {
        fetch(url, {
          method: 'POST',
          keepalive: true,
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            'x-user-id': user._id
          },
          body: payload
        }).catch(() => {});
      } catch {
        axios.post('/gamification/bank/disciplinary-presence', { action: 'leave', sessionId }).catch(() => {});
      }
    };

    axios
      .post('/gamification/bank/disciplinary-presence', {
        action: 'enter',
        sessionId
      })
      .then(async ({ data }) => {
        if (cancelled) return;
        const count = Number(data?.updatedCount) || 0;
        if (count > 0) {
          const nowIso = new Date().toISOString();
          setBatchStudents(prev =>
            prev.map(s => (s.isBankFrozen ? s : { ...s, isBankFrozen: true, bankFrozenReason: autoReason, bankFrozenAt: nowIso }))
          );
          try {
            const studentsRes = await axios.get(`/auth/students${activeBatchQuery}`);
            if (!cancelled && Array.isArray(studentsRes.data)) {
              setBatchStudents(studentsRes.data);
            }
          } catch {}
          Swal.fire({
            toast: true,
            position: 'top-end',
            icon: 'info',
            title: `Auto-froze ${count} student SR Bank account(s) while Disciplinary Panel is open`,
            timer: 2600,
            showConfirmButton: false
          });
        }
      })
      .catch((err) => {
        if (!cancelled) {
          console.error('Disciplinary panel bank freeze failed:', err);
        }
      });

    const heartbeatId = setInterval(() => {
      if (!cancelled && !leftSent) {
        axios.post('/gamification/bank/disciplinary-presence', { action: 'heartbeat', sessionId }).catch(() => {});
      }
    }, 18000);

    window.addEventListener('pagehide', sendLeaveBeacon);

    return () => {
      cancelled = true;
      clearInterval(heartbeatId);
      window.removeEventListener('pagehide', sendLeaveBeacon);
      sendLeaveBeacon();
    };
  }, [user?._id, user?.role]);

  // Filtered audit logs
  const filteredLogs = useMemo(() => {
    const effectiveBatch = batchFilter || (selectedBatchId !== 'all' ? selectedBatchId : '');
    const activeBatchObj = batchesList.find(b => b._id === effectiveBatch);
    const activeBatchName = activeBatchObj?.batchName?.toLowerCase() || '';
    const query = searchTerm.trim().toLowerCase();

    return logs.filter(log => {
      const matchesAction = actionFilter === 'all' || log.action === actionFilter;
      const logBatchId = (log.batchId?._id || log.batchId)?.toString();
      const matchesBatch = !effectiveBatch || effectiveBatch === 'all' ||
        (logBatchId && logBatchId === effectiveBatch) ||
        (activeBatchName && (log.batchName || '').toLowerCase() === activeBatchName);

      const matchesSearch = !query ||
        (log.studentName || '').toLowerCase().includes(query) ||
        (log.studentRollNumber || '').toLowerCase().includes(query) ||
        (log.reason || '').toLowerCase().includes(query) ||
        (log.performedByName || '').toLowerCase().includes(query) ||
        (log.batchName || '').toLowerCase().includes(query);

      return matchesAction && matchesBatch && matchesSearch;
    });
  }, [logs, actionFilter, batchFilter, selectedBatchId, batchesList, searchTerm]);

  const filteredAppeals = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    return (overview.appeals || []).filter(a => {
      if (!query) return true;
      return (
        (a.studentName || '').toLowerCase().includes(query) ||
        (a.studentRollNumber || '').toLowerCase().includes(query) ||
        (a.studentExplanation || '').toLowerCase().includes(query) ||
        (a.blockReasonSnapshot || '').toLowerCase().includes(query)
      );
    });
  }, [overview.appeals, searchTerm]);

  const filteredWarnings = useMemo(() => {
    const list = isStudent ? (studentStatus?.warningCards || []) : (overview.warnings || []);
    const query = searchTerm.trim().toLowerCase();
    return list.filter(w => {
      if (!query) return true;
      return (
        (w.studentName || '').toLowerCase().includes(query) ||
        (w.studentRollNumber || '').toLowerCase().includes(query) ||
        (w.category || '').toLowerCase().includes(query) ||
        (w.reason || '').toLowerCase().includes(query) ||
        (w.issuedByName || '').toLowerCase().includes(query)
      );
    });
  }, [isStudent, studentStatus?.warningCards, overview.warnings, searchTerm]);

  const filteredFines = useMemo(() => {
    const list = isStudent ? (studentStatus?.fines || []) : (overview.fines || []);
    const query = searchTerm.trim().toLowerCase();
    return list.filter(f => {
      if (!query) return true;
      return (
        (f.studentName || '').toLowerCase().includes(query) ||
        (f.studentRollNumber || '').toLowerCase().includes(query) ||
        (f.category || '').toLowerCase().includes(query) ||
        (f.reason || '').toLowerCase().includes(query) ||
        (f.issuedByName || '').toLowerCase().includes(query)
      );
    });
  }, [isStudent, studentStatus?.fines, overview.fines, searchTerm]);

  const clusterOptions = useMemo(() => {
    const map = new Map();
    batchStudents.forEach(s => {
      if (s.clusterId && s.clusterName) {
        map.set(s.clusterId, s.clusterName);
      }
    });
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [batchStudents]);

  const studentClusterMap = useMemo(() => {
    const map = {};
    batchStudents.forEach(s => {
      if (s._id) {
        map[String(s._id)] = {
          clusterId: s.clusterId || '',
          clusterName: s.clusterName || ''
        };
      }
    });
    return map;
  }, [batchStudents]);

  const todaysWarningCards = useMemo(
    () => filterWarningsByISTDate(overview.warnings || [], getISTDateStrFromDate(), {
      clusterId: 'all',
      studentClusterMap
    }),
    [overview.warnings, studentClusterMap]
  );

  const selectedDailyReportWarnings = useMemo(
    () => filterWarningsByISTDate(overview.warnings || [], dailyReportDateStr, {
      clusterId: dailyReportClusterFilter,
      studentClusterMap
    }),
    [overview.warnings, dailyReportDateStr, dailyReportClusterFilter, studentClusterMap]
  );

  const effectiveReportBatchId = batchFilter || (selectedBatchId !== 'all' ? selectedBatchId : '');
  const activeReportBatchObj = batchesList.find(b => b._id === effectiveReportBatchId);
  const activeReportBatchLabel = activeReportBatchObj?.batchName || (isMentor ? 'All Assigned Batches' : 'All Batches');
  const activeReportClusterLabel = dailyReportClusterFilter !== 'all'
    ? (clusterOptions.find(c => c.id === dailyReportClusterFilter)?.name || '')
    : '';

  const dailyWarningWhatsAppText = useMemo(
    () => buildDailyWarningWhatsAppText({
      warnings: selectedDailyReportWarnings,
      targetDateStr: dailyReportDateStr,
      batchLabel: activeReportBatchLabel,
      clusterLabel: activeReportClusterLabel,
      maxWarningsLimit: activePolicy?.maxWarningsBeforeBlock || 5,
      studentClusterMap,
      includeBatchPerRow: !effectiveReportBatchId,
      formatMode: dailyReportFormatMode
    }),
    [
      selectedDailyReportWarnings,
      dailyReportDateStr,
      activeReportBatchLabel,
      activeReportClusterLabel,
      activePolicy?.maxWarningsBeforeBlock,
      studentClusterMap,
      effectiveReportBatchId,
      dailyReportFormatMode
    ]
  );

  const filteredBatchStudents = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    return [...batchStudents]
      .sort((a, b) => (b.activeWarningCount || 0) - (a.activeWarningCount || 0) || (a.name || '').localeCompare(b.name || ''))
      .filter(s => {
        if (clusterFilter !== 'all' && s.clusterId !== clusterFilter) return false;
        if (!query) return true;
        return (
          (s.name || '').toLowerCase().includes(query) ||
          (s.rollNumber || '').toLowerCase().includes(query) ||
          (s.email || '').toLowerCase().includes(query) ||
          (s.clusterName || '').toLowerCase().includes(query)
        );
      });
  }, [batchStudents, searchTerm, clusterFilter]);

  const filteredBlockedStudents = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    return (overview.blockedStudents || []).filter(s => {
      if (!query) return true;
      return (
        (s.name || '').toLowerCase().includes(query) ||
        (s.rollNumber || '').toLowerCase().includes(query) ||
        (s.blockReason || '').toLowerCase().includes(query)
      );
    });
  }, [overview.blockedStudents, searchTerm]);

  // Open searchable Issue Warning or Money-Only Fine modal (for Mentor/Admin)
  const handleIssueWarningModal = (preselectedStudentId = '', mode = 'warning') => {
    if (!batchStudents.length) {
      Swal.fire('No Students', 'No approved students found in the active batch filter.', 'info');
      return;
    }
    setWarningModalMode(mode === 'fine' ? 'fine' : mode === 'block' ? 'block' : 'warning');
    setWarningPreselectId(preselectedStudentId || '');
    setWarningModalOpen(true);
  };

  const frozenBankStudentsCount = useMemo(
    () => (batchStudents || []).filter(s => Boolean(s.isBankFrozen)).length,
    [batchStudents]
  );

  const handleToggleStudentBankFreeze = async (student) => {
    if (!student?._id) return;
    const currentlyFrozen = Boolean(student.isBankFrozen);
    const nextAction = currentlyFrozen ? 'unfreeze' : 'freeze';

    let reason = '';
    if (!currentlyFrozen) {
      const promptRes = await Swal.fire({
        icon: 'warning',
        title: `Freeze ${student.name}'s SR Bank Account?`,
        html: `
          <div class="text-left text-xs space-y-2">
            <p class="text-slate-600 dark:text-slate-300">
              While frozen, <strong>${student.name}</strong> cannot spend or transfer their <strong>${(student.coins || 0).toLocaleString()} coins</strong> until you unfreeze the account.
            </p>
            <input id="swal-disc-freeze-reason" type="text" placeholder="Reason (optional, e.g., Disciplinary hold)" class="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-white" />
          </div>
        `,
        showCancelButton: true,
        confirmButtonText: 'Freeze Bank Account',
        confirmButtonColor: '#0284c7',
        background: document.documentElement.classList.contains('dark') ? '#0f172a' : '#ffffff',
        color: document.documentElement.classList.contains('dark') ? '#f1f5f9' : '#0f172a',
        preConfirm: () => document.getElementById('swal-disc-freeze-reason')?.value || ''
      });
      if (!promptRes.isConfirmed) return;
      reason = promptRes.value || '';
    } else {
      const promptRes = await Swal.fire({
        icon: 'question',
        title: `Unfreeze ${student.name}'s SR Bank Account?`,
        text: `Student will immediately be able to spend/transfer their ${(student.coins || 0).toLocaleString()} coins again.`,
        showCancelButton: true,
        confirmButtonText: 'Unfreeze Bank Account',
        confirmButtonColor: '#10b981',
        background: document.documentElement.classList.contains('dark') ? '#0f172a' : '#ffffff',
        color: document.documentElement.classList.contains('dark') ? '#f1f5f9' : '#0f172a'
      });
      if (!promptRes.isConfirmed) return;
    }

    try {
      const { data } = await axios.post('/gamification/bank/freeze', {
        studentIds: [student._id],
        action: nextAction,
        reason
      });
      Swal.fire({
        toast: true,
        position: 'top-end',
        icon: 'success',
        title: data?.message || (currentlyFrozen ? 'SR Bank Account Unfrozen' : 'SR Bank Account Frozen'),
        timer: 2200,
        showConfirmButton: false
      });
      await fetchAllData(true);
    } catch (err) {
      Swal.fire('Action Failed', err.response?.data?.message || 'Could not update bank freeze status.', 'error');
    }
  };

  const handleBulkBankFreeze = async (action) => {
    const isFreeze = action === 'freeze';
    const matchingTargets = (filteredBatchStudents || []).filter(s =>
      isFreeze ? !s.isBankFrozen : Boolean(s.isBankFrozen)
    );
    if (matchingTargets.length === 0) return;

    let reason = '';
    if (isFreeze) {
      const promptRes = await Swal.fire({
        icon: 'warning',
        title: `Freeze ${matchingTargets.length} Student Bank Account(s)?`,
        html: `
          <div class="text-left text-xs space-y-2">
            <p class="text-slate-600 dark:text-slate-300">
              All selected unfrozen students in the current view will be blocked from spending or transferring SR Bank coins until unfrozen.
            </p>
            <input id="swal-disc-bulk-freeze-reason" type="text" placeholder="Reason (optional, e.g., Disciplinary review)" class="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-white" />
          </div>
        `,
        showCancelButton: true,
        confirmButtonText: `Freeze (${matchingTargets.length})`,
        confirmButtonColor: '#0284c7',
        background: document.documentElement.classList.contains('dark') ? '#0f172a' : '#ffffff',
        color: document.documentElement.classList.contains('dark') ? '#f1f5f9' : '#0f172a',
        preConfirm: () => document.getElementById('swal-disc-bulk-freeze-reason')?.value || ''
      });
      if (!promptRes.isConfirmed) return;
      reason = promptRes.value || '';
    } else {
      const promptRes = await Swal.fire({
        icon: 'question',
        title: `Unfreeze ${matchingTargets.length} Student Bank Account(s)?`,
        text: 'Students will immediately regain permission to spend and transfer their SR Bank coins.',
        showCancelButton: true,
        confirmButtonText: `Unfreeze All (${matchingTargets.length})`,
        confirmButtonColor: '#10b981',
        background: document.documentElement.classList.contains('dark') ? '#0f172a' : '#ffffff',
        color: document.documentElement.classList.contains('dark') ? '#f1f5f9' : '#0f172a'
      });
      if (!promptRes.isConfirmed) return;
    }

    try {
      setBulkBankBusy(true);
      const { data } = await axios.post('/gamification/bank/freeze', {
        studentIds: matchingTargets.map(s => s._id),
        action,
        reason
      });
      Swal.fire({
        toast: true,
        position: 'top-end',
        icon: 'success',
        title: data?.message || (isFreeze ? 'Accounts Frozen' : 'Accounts Unfrozen'),
        timer: 2400,
        showConfirmButton: false
      });
      await fetchAllData(true);
    } catch (err) {
      Swal.fire('Action Failed', err.response?.data?.message || 'Could not update bank freeze status.', 'error');
    } finally {
      setBulkBankBusy(false);
    }
  };

  // Review Appeal Letter (Approve -> Reopen Panel, Reject -> Keep Blocked)
  const handleReviewAppeal = async (appeal, status) => {
    const isApprove = status === 'approved';
    const { value: mentorRemarks } = await Swal.fire({
      icon: isApprove ? 'question' : 'warning',
      title: isApprove ? `Approve Letter & Reopen ${appeal.studentName}'s Panel?` : `Reject ${appeal.studentName}'s Letter?`,
      html: `
        <div class="text-left text-xs space-y-2">
          <p class="text-slate-600 dark:text-slate-300">
            ${isApprove
              ? 'Approving this explanation letter will immediately <strong>unblock</strong> the student panel and reset their active cycle warnings to 0.'
              : 'Rejecting this letter keeps the student panel <strong>blocked</strong> until they submit a revised explanation letter.'}
          </p>
          <label class="block font-bold text-slate-700 dark:text-slate-300 pt-1">Mentor Remarks ${isApprove ? '(Optional)' : '(Recommended)'}</label>
          <textarea id="swal-appeal-remarks" rows="2" placeholder="${isApprove ? 'e.g., Approved after reviewing medical letter. Maintain attendance strictly.' : 'e.g., Please upload signed parent/hod letter.'}" class="w-full bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl p-2 text-xs text-slate-800 dark:text-white"></textarea>
        </div>
      `,
      showCancelButton: true,
      confirmButtonText: isApprove ? 'Approve & Open Panel' : 'Reject Letter',
      confirmButtonColor: isApprove ? '#10b981' : '#e11d48',
      background: document.documentElement.classList.contains('dark') ? '#0f172a' : '#ffffff',
      color: document.documentElement.classList.contains('dark') ? '#f1f5f9' : '#0f172a',
      preConfirm: () => document.getElementById('swal-appeal-remarks')?.value || ''
    });

    if (mentorRemarks !== undefined) {
      try {
        const { data } = await axios.put(`/disciplinary/appeals/${appeal._id}/review`, {
          status,
          mentorRemarks
        });
        Swal.fire(isApprove ? 'Panel Reopened!' : 'Letter Rejected', data.message, isApprove ? 'success' : 'info');
        await fetchAllData(true);
      } catch (err) {
        Swal.fire('Review Failed', err.response?.data?.message || 'Could not update appeal status.', 'error');
      }
    }
  };

  const fetchAuditPreview = async (overrideDateStr = '') => {
    setAuditLoading(true);
    try {
      const activeBatchId = batchFilter || (selectedBatchId !== 'all' ? selectedBatchId : null);
      const { data } = await axios.post('/disciplinary/audit-absences/preview', {
        batchId: activeBatchId,
        dateStr: overrideDateStr || undefined
      });
      const list = Array.isArray(data?.candidates) ? data.candidates : [];
      setAuditDateStr(data?.targetDateStr || overrideDateStr || '');
      setAuditCandidates(list);
      // Pre-select candidates who are not already blocked for that date so mentor can review/deselect cleanly
      setSelectedAuditIds(
        list
          .filter(c => !(c.isBlocked && c.blockedForDateStr === (data?.targetDateStr || overrideDateStr)))
          .map(c => c.studentId)
      );
    } catch (err) {
      Swal.fire('Audit Preview Failed', err.response?.data?.message || 'Could not load unapproved absence list.', 'error');
    } finally {
      setAuditLoading(false);
    }
  };

  // Manual previous-day unapproved absence audit modal trigger (review + select/deselect before blocking)
  const handleRunAbsenceAudit = () => {
    setAuditSearch('');
    setAuditModalOpen(true);
    fetchAuditPreview('');
  };

  const handleConfirmBlockAuditSelected = async () => {
    if (selectedAuditIds.length === 0) {
      Swal.fire('No Students Selected', 'Please select at least one absent student to block their panel.', 'warning');
      return;
    }

    setAuditBlocking(true);
    try {
      const activeBatchId = batchFilter || (selectedBatchId !== 'all' ? selectedBatchId : null);
      const { data } = await axios.post('/disciplinary/run-absence-check', {
        batchId: activeBatchId,
        dateStr: auditDateStr || undefined,
        studentIds: selectedAuditIds
      });
      setAuditModalOpen(false);
      Swal.fire('Panels Blocked', data.message, 'success');
      await fetchAllData(true);
    } catch (err) {
      Swal.fire('Block Failed', err.response?.data?.message || 'Could not block selected panels.', 'error');
    } finally {
      setAuditBlocking(false);
    }
  };

  const handleBlockStudentPanel = (presetStudent = null) => {
    handleIssueWarningModal(presetStudent?._id || '', 'block');
  };

  const handleBulkUnblock = async ({ studentIds = null, blockType = null, confirmTitle, confirmText }) => {
    const confirm = await Swal.fire({
      icon: 'question',
      title: confirmTitle,
      text: confirmText,
      showCancelButton: true,
      confirmButtonColor: '#10b981',
      confirmButtonText: 'Yes, Reopen Panels'
    });
    if (!confirm.isConfirmed) return;

    setBulkUnblocking(true);
    try {
      const activeBatchId = batchFilter || (selectedBatchId !== 'all' ? selectedBatchId : null);
      const { data } = await axios.post('/disciplinary/unblock-students', {
        batchId: activeBatchId,
        ...(Array.isArray(studentIds) && studentIds.length > 0 ? { studentIds } : {}),
        ...(blockType ? { blockType } : {}),
        reason: blockType === 'unapproved_absence'
          ? 'Unapproved-absence holds cleared by mentor/admin'
          : 'Selected panels reopened by mentor/admin'
      });
      setSelectedBlockedIds([]);
      Swal.fire('Panels Reopened', data.message, 'success');
      await fetchAllData(true);
    } catch (err) {
      Swal.fire('Unblock Failed', err.response?.data?.message || 'Could not unblock student panels.', 'error');
    } finally {
      setBulkUnblocking(false);
    }
  };

  const handleQuickRestore = async (student) => {
    const confirm = await Swal.fire({
      icon: 'question',
      title: `Restore Access for ${student.name}?`,
      text: 'This directly reopens their panel and clears active warning holds.',
      showCancelButton: true,
      confirmButtonColor: '#10b981',
      confirmButtonText: 'Reopen Panel'
    });
    if (!confirm.isConfirmed) return;

    try {
      const { data } = await axios.put(`/auth/students/${student._id}/access-status`, {
        action: 'restore',
        reason: 'Direct panel restoration by mentor/admin'
      });
      Swal.fire('Restored', data.message, 'success');
      await fetchAllData(true);
    } catch (err) {
      Swal.fire('Error', err.response?.data?.message || 'Failed to restore panel.', 'error');
    }
  };

  const todayISTStr = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

  // Grant temporary single-day panel access without check-in (e.g., blocked student on emergency leave doing home tasks)
  const handleGrantTempAccess = async (student) => {
    const { value: form } = await Swal.fire({
      icon: 'info',
      title: `Temporary 1-Day Access — ${student.name}`,
      html: `
        <div class="text-left text-xs space-y-3 pt-1">
          <p class="text-slate-600 dark:text-slate-300">
            Allows a blocked student to sign in and complete tasks from home for a <strong>specific day without Check-In</strong>. Their disciplinary hold automatically resumes after that date.
          </p>
          <div>
            <label class="block font-bold text-slate-700 dark:text-slate-300 mb-1">Access Date (IST)</label>
            <input id="swal-temp-date" type="date" value="${todayISTStr}" min="${todayISTStr}" class="w-full bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl p-2 text-xs text-slate-800 dark:text-white" />
          </div>
          <label class="flex items-center gap-2 font-bold text-slate-700 dark:text-slate-200 cursor-pointer">
            <input id="swal-temp-nocheckin" type="checkbox" checked class="w-4 h-4 accent-sky-600 rounded" />
            <span>Allow panel & task submission without Check-In</span>
          </label>
          <div>
            <label class="block font-bold text-slate-700 dark:text-slate-300 mb-1">Reason / Leave Note</label>
            <input id="swal-temp-reason" type="text" value="${student.tempAccessReason || 'Emergency leave — 1-day home task access without check-in'}" class="w-full bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl p-2 text-xs text-slate-800 dark:text-white" />
          </div>
        </div>
      `,
      showCancelButton: true,
      confirmButtonText: 'Grant 1-Day Access',
      confirmButtonColor: '#0284c7',
      background: document.documentElement.classList.contains('dark') ? '#0f172a' : '#ffffff',
      color: document.documentElement.classList.contains('dark') ? '#f1f5f9' : '#0f172a',
      preConfirm: () => {
        const dateStr = document.getElementById('swal-temp-date')?.value;
        const withoutCheckIn = document.getElementById('swal-temp-nocheckin')?.checked ?? true;
        const reason = document.getElementById('swal-temp-reason')?.value?.trim();
        if (!dateStr) {
          Swal.showValidationMessage('Please pick a date.');
          return false;
        }
        return { dateStr, withoutCheckIn, reason };
      }
    });

    if (form) {
      try {
        const { data } = await axios.put(`/auth/students/${student._id}/access-status`, {
          action: 'temp_access',
          dateStr: form.dateStr,
          withoutCheckIn: form.withoutCheckIn,
          reason: form.reason
        });
        Swal.fire('Temporary Access Granted', data.message, 'success');
        await fetchAllData(true);
      } catch (err) {
        Swal.fire('Failed', err.response?.data?.message || 'Could not grant temporary access.', 'error');
      }
    }
  };

  const handleRevokeTempAccess = async (student) => {
    try {
      const { data } = await axios.put(`/auth/students/${student._id}/access-status`, {
        action: 'revoke_temp_access',
        reason: 'Temporary day access revoked by mentor/admin'
      });
      Swal.fire('Revoked', data.message, 'info');
      await fetchAllData(true);
    } catch (err) {
      Swal.fire('Failed', err.response?.data?.message || 'Could not revoke temporary access.', 'error');
    }
  };

  const exportToExcel = async () => {
    if (!filteredLogs.length) return;
    const XLSX = await import('xlsx');
    const exportData = filteredLogs.map(log => ({
      'Date & Time': new Date(log.createdAt).toLocaleString(),
      'Student Name': log.studentName || 'N/A',
      'Roll Number': log.studentRollNumber || 'N/A',
      'Batch': log.batchName || 'N/A',
      'Action': (log.action || '').toUpperCase(),
      'Coins Deducted': log.coinsDeducted || 0,
      'Reason / Note': log.reason || 'N/A',
      'Duration (Hours)': log.durationHours || (log.action === 'block' ? 'Until Letter Approved' : 'N/A'),
      'Issued By': log.performedByName || 'System',
      'Issuer Role': (log.performedByRole || '').toUpperCase()
    }));

    const worksheet = XLSX.utils.json_to_sheet(exportData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Disciplinary_Records');
    XLSX.writeFile(workbook, `SRSMS_Disciplinary_Records_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  const copyTextToClipboard = async (text, markModalCopied = true) => {
    if (!text) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const el = document.createElement('textarea');
        el.value = text;
        el.setAttribute('readonly', '');
        el.style.position = 'absolute';
        el.style.left = '-9999px';
        document.body.appendChild(el);
        el.select();
        document.execCommand('copy');
        document.body.removeChild(el);
      }
      if (markModalCopied) {
        setDailyReportCopied(true);
        setTimeout(() => setDailyReportCopied(false), 2000);
      }
      Swal.fire({
        toast: true,
        position: 'top-end',
        icon: 'success',
        title: 'Copied WhatsApp warning report to clipboard',
        timer: 2000,
        showConfirmButton: false
      });
    } catch {
      Swal.fire('Copy Failed', 'Please select and copy the report text manually.', 'error');
    }
  };

  const handleQuickCopyTodayReport = () => {
    const text = buildDailyWarningWhatsAppText({
      warnings: todaysWarningCards,
      targetDateStr: getISTDateStrFromDate(),
      batchLabel: activeReportBatchLabel,
      maxWarningsLimit: activePolicy?.maxWarningsBeforeBlock || 5,
      studentClusterMap,
      includeBatchPerRow: !effectiveReportBatchId
    });
    copyTextToClipboard(text, false);
  };

  if (loading && !refreshing) {
    return <SkeletonLoader type="logs" />;
  }

  const pendingAppealsCount = overview.stats?.pendingAppeals || 0;
  const blockedCount = overview.stats?.blockedCount || 0;
  const totalWarningsIssued = isStudent
    ? (studentStatus?.warningCards?.length || 0)
    : (overview.stats?.totalWarningsIssued || 0);
  const totalCoinsPenalized = isStudent
    ? (studentStatus?.warningCards || []).reduce((sum, w) => sum + (w.coinsDeducted || 0), 0) +
      (studentStatus?.fines || []).reduce((sum, f) => sum + (f.coinsDeducted || 0), 0)
    : (overview.stats?.totalCoinsPenalized || 0);

  const studentObj = studentStatus?.student || user || {};
  const studentPolicy = studentStatus?.policy || {};
  const maxWarningsLimit = studentPolicy.maxWarningsBeforeBlock || 3;

  return (
    <div className="max-w-7xl mx-auto space-y-3 pb-10 animate-in fade-in duration-300">
      {/* Compact Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-amber-500/10 text-amber-500 flex items-center justify-center border border-amber-500/20 shrink-0">
            <ShieldAlert size={18} />
          </div>
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-black text-slate-800 dark:text-white leading-tight truncate">
              {isStudent ? 'My Disciplinary Standing & Warning Cards' : 'Disciplinary Policies, Warnings & Appeals'}
            </h1>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium truncate">
              {isStudent
                ? 'Active warning cards, 50% coin penalties, letter submissions, and standing.'
                : 'Issue warning cards (-50% coins), review unlock letters, and audit unapproved absences.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link
            to="/rules-regulations"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/60 rounded-xl text-[11px] font-bold hover:bg-indigo-100 transition-colors"
          >
            <Scale size={14} />
            <span>Rules & Regulations</span>
          </Link>

          {!isStudent && (
            <>
              <button
                type="button"
                onClick={() => {
                  setDailyReportDateStr(getISTDateStrFromDate());
                  setDailyReportClusterFilter('all');
                  setDailyReportCopied(false);
                  setDailyReportModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800/60 rounded-xl text-[11px] font-bold hover:bg-teal-100 transition-colors cursor-pointer"
                title="Generate and copy today's single-text warning cards report for WhatsApp"
              >
                <MessageSquare size={14} />
                <span>Daily Report ({todaysWarningCards.length})</span>
              </button>

              <button
                type="button"
                onClick={handleRunAbsenceAudit}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/60 rounded-xl text-[11px] font-bold hover:bg-rose-100 transition-colors cursor-pointer"
                title="Check previous day absences without approved leave and block"
              >
                <CalendarX size={14} />
                <span>Audit Absences</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('students')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800/60 rounded-xl text-[11px] font-bold hover:bg-sky-100 transition-colors cursor-pointer"
                title="Freeze or unfreeze student SR Bank accounts"
              >
                <Snowflake size={14} />
                <span>Freeze Banks ({frozenBankStudentsCount})</span>
              </button>

              <button
                type="button"
                onClick={() => handleBlockStudentPanel(null)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white rounded-xl text-[11px] font-black transition-all shadow-sm shadow-red-600/20 cursor-pointer"
                title="Manually block a student panel until they submit an explanation letter and you approve it"
              >
                <Ban size={14} />
                <span>Block Panel</span>
              </button>

              <button
                type="button"
                onClick={() => handleIssueWarningModal('', 'fine')}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-[11px] font-black transition-all shadow-sm shadow-rose-600/20 cursor-pointer"
                title="Deduct coins only to SR Bank Treasury without issuing a Warning Card or blocking panel"
              >
                <Coins size={14} />
                <span>Money Fine (No Warning)</span>
              </button>

              <button
                type="button"
                onClick={() => handleIssueWarningModal('', 'warning')}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-amber-500 hover:bg-amber-600 text-white rounded-xl text-[11px] font-black transition-all shadow-sm shadow-amber-500/20 cursor-pointer"
              >
                <Plus size={14} />
                <span>Issue Warning Card</span>
              </button>
            </>
          )}

          <button
            onClick={() => {
              fetchAllData(true);
              if (isStudent) refreshUser?.();
            }}
            disabled={refreshing}
            className="p-1.5 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors shadow-xs cursor-pointer"
            title="Refresh Records"
          >
            <RefreshCw size={15} className={refreshing ? 'animate-spin' : ''} />
          </button>

          {!isStudent && filteredLogs.length > 0 && (
            <button
              onClick={exportToExcel}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-[11px] font-bold transition-all shadow-sm shadow-emerald-600/20 cursor-pointer"
            >
              <Download size={14} />
              <span>Export</span>
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-xs font-bold text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {/* Student Active Standing & Warning Card Meter */}
      {isStudent && (
        <div className={`p-3.5 rounded-2xl border shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3 ${
          studentObj?.isBlocked
            ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900/50 text-rose-900 dark:text-rose-200'
            : (studentObj?.activeWarningCount || 0) > 0
            ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800/50 text-amber-900 dark:text-amber-200'
            : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900/50 text-emerald-900 dark:text-emerald-200'
        }`}>
          <div className="flex items-start sm:items-center gap-3">
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
              studentObj?.isBlocked
                ? 'bg-rose-500/20 text-rose-600 dark:text-rose-400'
                : (studentObj?.activeWarningCount || 0) > 0
                ? 'bg-amber-500/20 text-amber-600 dark:text-amber-400'
                : 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400'
            }`}>
              {studentObj?.isBlocked ? <Ban size={20} /> : (studentObj?.activeWarningCount || 0) > 0 ? <AlertTriangle size={20} /> : <ShieldCheck size={20} />}
            </div>
            <div>
              <h3 className="text-sm font-extrabold flex flex-wrap items-center gap-2">
                <span>
                  {studentObj?.isBlocked
                    ? 'Panel Access Blocked'
                    : (studentObj?.activeWarningCount || 0) > 0
                    ? `${studentObj.activeWarningCount} Active Warning Card(s) Issued`
                    : 'Clear Academic Standing'}
                </span>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                  studentObj?.isBlocked
                    ? 'bg-rose-500/20 text-rose-600 dark:text-rose-400'
                    : (studentObj?.activeWarningCount || 0) > 0
                    ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                    : 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400'
                }`}>
                  {studentObj?.activeWarningCount || 0} / {maxWarningsLimit} Warnings
                </span>
              </h3>
              <p className="text-[11px] opacity-90 mt-0.5">
                Current Coins: <strong>{studentObj?.coins ?? 0}</strong> • Each warning card deducts {studentPolicy.coinPenaltyPercent ?? 50}% coins; reaching {maxWarningsLimit} warnings blocks panel access until a letter is approved.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {Array.from({ length: maxWarningsLimit }).map((_, idx) => {
              const cardNo = idx + 1;
              const isBlockSlot = cardNo >= maxWarningsLimit;
              const filled = idx < (studentObj?.activeWarningCount || 0);
              return (
                <div
                  key={cardNo}
                  className={`px-2 py-1 rounded-lg text-[10px] font-black border ${
                    filled
                      ? isBlockSlot
                        ? 'bg-rose-600 text-white border-rose-700'
                        : 'bg-amber-500 text-white border-amber-600'
                      : 'bg-white/70 dark:bg-slate-900/50 text-slate-500 border-slate-300/70 dark:border-slate-700'
                  }`}
                >
                  {isBlockSlot ? `W${cardNo} Block` : `W${cardNo}`}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Compact 4-Metric Stat Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl px-3.5 py-2.5 shadow-xs flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-indigo-500">
              <FileText size={13} />
              <span className="text-[10px] font-extrabold uppercase tracking-wider truncate">
                {isStudent ? 'My Letters' : 'Pending Letters'}
              </span>
            </div>
            <p className="text-[10px] text-slate-400 font-medium truncate mt-0.5">
              {isStudent ? 'Unblock requests' : 'Awaiting review'}
            </p>
          </div>
          <span className="text-xl font-black text-slate-800 dark:text-white shrink-0">
            {isStudent ? (studentStatus?.appeals?.length || 0) : pendingAppealsCount}
          </span>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl px-3.5 py-2.5 shadow-xs flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-rose-500">
              <Ban size={13} />
              <span className="text-[10px] font-extrabold uppercase tracking-wider truncate">
                {isStudent ? 'Total Warnings' : 'Blocked Panels'}
              </span>
            </div>
            <p className="text-[10px] text-slate-400 font-medium truncate mt-0.5">
              {isStudent ? 'All-time cards' : `${overview.stats?.absenceBlockCount || 0} absence • ${overview.stats?.warningBlockCount || 0} warn`}
            </p>
          </div>
          <span className="text-xl font-black text-rose-600 dark:text-rose-400 shrink-0">
            {isStudent ? (studentObj?.totalWarningCount || totalWarningsIssued) : blockedCount}
          </span>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl px-3.5 py-2.5 shadow-xs flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-amber-500">
              <FileWarning size={13} />
              <span className="text-[10px] font-extrabold uppercase tracking-wider truncate">Warning Cards</span>
            </div>
            <p className="text-[10px] text-slate-400 font-medium truncate mt-0.5">
              {isStudent ? `${studentObj?.activeWarningCount || 0} active cycle` : `${overview.stats?.activeWarningsCount || 0} active cycle`}
            </p>
          </div>
          <span className="text-xl font-black text-amber-600 dark:text-amber-400 shrink-0">{totalWarningsIssued}</span>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl px-3.5 py-2.5 shadow-xs flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-rose-500">
              <Coins size={13} />
              <span className="text-[10px] font-extrabold uppercase tracking-wider truncate">Coins Penalized</span>
            </div>
            <p className="text-[10px] text-slate-400 font-medium truncate mt-0.5">
              {isStudent
                ? '50% per warning + fines'
                : `${overview.stats?.totalFinesIssued || 0} money fine(s) • Deposited to SR Bank`}
            </p>
          </div>
          <span className="text-xl font-black text-slate-800 dark:text-white shrink-0">-{totalCoinsPenalized}</span>
        </div>
      </div>

      {/* Compact Tabs & Filter Toolbar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-2.5 sm:p-3 shadow-xs space-y-2.5">
        <div className="flex flex-wrap gap-1.5">
          {!isStudent && (
            <button
              type="button"
              onClick={() => setActiveTab('appeals')}
              className={`px-3 py-1.5 rounded-xl text-[11px] font-black transition-all flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'appeals'
                  ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-600/20'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              <FileText size={13} />
              <span>Unlock Letters</span>
              {pendingAppealsCount > 0 && (
                <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-black ${
                  activeTab === 'appeals' ? 'bg-white text-indigo-600' : 'bg-rose-500 text-white'
                }`}>
                  {pendingAppealsCount}
                </span>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => setActiveTab('warnings')}
            className={`px-3 py-1.5 rounded-xl text-[11px] font-black transition-all flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'warnings'
                ? 'bg-amber-500 text-white shadow-sm shadow-amber-500/20'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            <FileWarning size={13} />
            <span>Warning Cards ({filteredWarnings.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('fines')}
            className={`px-3 py-1.5 rounded-xl text-[11px] font-black transition-all flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'fines'
                ? 'bg-rose-600 text-white shadow-sm shadow-rose-600/20'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            <Coins size={13} />
            <span>Monetary Fines ({filteredFines.length})</span>
          </button>

          {!isStudent ? (
            <button
              type="button"
              onClick={() => setActiveTab('blocked')}
              className={`px-3 py-1.5 rounded-xl text-[11px] font-black transition-all flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'blocked'
                  ? 'bg-rose-600 text-white shadow-sm shadow-rose-600/20'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              <Ban size={13} />
              <span>Blocked Students ({filteredBlockedStudents.length})</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setActiveTab('appeals')}
              className={`px-3 py-1.5 rounded-xl text-[11px] font-black transition-all flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'appeals'
                  ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-600/20'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              <Send size={13} />
              <span>Submitted Letters ({studentStatus?.appeals?.length || 0})</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setActiveTab('logs')}
            className={`px-3 py-1.5 rounded-xl text-[11px] font-black transition-all flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'logs'
                ? 'bg-slate-900 dark:bg-slate-700 text-white shadow-sm'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            <ShieldAlert size={13} />
            <span>Audit Logs ({filteredLogs.length})</span>
          </button>

          {!isStudent && (
            <button
              type="button"
              onClick={() => setActiveTab('students')}
              className={`px-3 py-1.5 rounded-xl text-[11px] font-black transition-all flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'students'
                  ? 'bg-emerald-600 text-white shadow-sm shadow-emerald-600/20'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              <Users size={13} />
              <span>Quick Issue by Student ({filteredBatchStudents.length})</span>
            </button>
          )}
        </div>

        <div className="flex flex-col md:flex-row gap-2 items-stretch md:items-center justify-between">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={14} />
            <input
              type="text"
              placeholder="Search student name, roll number, reason, category..."
              className="w-full bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/80 rounded-xl py-1.5 pl-9 pr-3 text-xs font-medium text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500 transition-colors"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>

          {!isStudent && (
            <div className="flex flex-wrap items-center gap-2">
              {activeTab === 'students' && clusterOptions.length > 0 && (
                <select
                  value={clusterFilter}
                  onChange={(e) => setClusterFilter(e.target.value)}
                  className="bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/80 rounded-xl py-1.5 px-3 text-xs font-bold text-slate-700 dark:text-slate-200 focus:outline-none focus:border-indigo-500 cursor-pointer"
                >
                  <option value="all">All Clusters</option>
                  {clusterOptions.map(c => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              )}

              <select
                value={batchFilter}
                onChange={(e) => {
                  const val = e.target.value;
                  setBatchFilter(val);
                  setClusterFilter('all');
                  if (setSelectedBatchId) setSelectedBatchId(val);
                }}
                className="bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/80 rounded-xl py-1.5 px-3 text-xs font-bold text-slate-700 dark:text-slate-200 focus:outline-none focus:border-indigo-500 cursor-pointer"
              >
                <option value="">{isMentor ? 'All Assigned Batches' : 'All Batches'}</option>
                {batchesList.map(b => (
                  <option key={b._id} value={b._id}>{b.batchName}</option>
                ))}
              </select>

              {activeTab === 'logs' && (
                <select
                  value={actionFilter}
                  onChange={(e) => setActionFilter(e.target.value)}
                  className="bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/80 rounded-xl py-1.5 px-3 text-xs font-bold text-slate-700 dark:text-slate-200 focus:outline-none focus:border-indigo-500 cursor-pointer"
                >
                  <option value="all">All Actions</option>
                  <option value="warning">⚠️ Warning Cards</option>
                  <option value="block">⛔ Panel Blocks</option>
                  <option value="temp_access">🔓 Temp 1-Day Access</option>
                  <option value="temp_access_revoke">🚫 Temp Revoked</option>
                  <option value="suspend">⏳ Suspensions</option>
                  <option value="restore">✅ Restored</option>
                </select>
              )}
            </div>
          )}
        </div>
      </div>

      {/* TAB 1: UNLOCK LETTERS / APPEALS */}
      {activeTab === 'appeals' && (
        <div className="space-y-4">
          {((isStudent ? studentStatus?.appeals : filteredAppeals) || []).length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl py-16 text-center text-slate-400">
              <FileText size={32} className="mx-auto mb-3 opacity-50" />
              <p className="text-sm font-bold text-slate-700 dark:text-slate-200">No explanation letters found</p>
              <p className="text-xs mt-1">
                {isStudent
                  ? 'You have not needed to submit any panel-unlock explanation letters.'
                  : 'Blocked student letters awaiting approval will appear here.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {(isStudent ? studentStatus?.appeals || [] : filteredAppeals).map(appeal => {
                const isPending = appeal.status === 'pending';
                const isApproved = appeal.status === 'approved';
                return (
                  <div
                    key={appeal._id}
                    className={`bg-white dark:bg-slate-900 border rounded-3xl p-5 shadow-sm flex flex-col justify-between gap-4 ${
                      isPending
                        ? 'border-amber-300 dark:border-amber-700/70'
                        : isApproved
                        ? 'border-emerald-200 dark:border-emerald-800/60'
                        : 'border-rose-200 dark:border-rose-800/60'
                    }`}
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-base font-black text-slate-900 dark:text-white">
                              {appeal.studentName || user?.name}
                            </h3>
                            <span className="px-2 py-0.5 rounded-lg text-[10px] font-mono font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                              {appeal.studentRollNumber || '—'}
                            </span>
                            {appeal.batchName && (
                              <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-300">
                                {appeal.batchName}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-400 mt-0.5">
                            Submitted {new Date(appeal.createdAt).toLocaleString()}
                          </p>
                        </div>

                        <span className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider border shrink-0 ${
                          isPending
                            ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30'
                            : isApproved
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                            : 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30'
                        }`}>
                          {appeal.status}
                        </span>
                      </div>

                      <div className="p-3 rounded-2xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200/70 dark:border-rose-800/40 text-xs space-y-1">
                        <p className="font-black text-rose-700 dark:text-rose-300 text-[11px] uppercase tracking-wider">
                          Block Reason: {BLOCK_TYPE_LABELS[appeal.blockType] || 'Disciplinary Hold'}
                          {appeal.absentDateStr ? ` (${appeal.absentDateStr})` : ''}
                        </p>
                        <p className="text-slate-700 dark:text-slate-300">{appeal.blockReasonSnapshot || 'Panel block'}</p>
                      </div>

                      <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60 text-xs text-slate-700 dark:text-slate-300">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">Student Explanation</p>
                        <p>{appeal.studentExplanation}</p>
                      </div>

                      {appeal.mentorRemarks && (
                        <div className="p-3 rounded-2xl bg-indigo-50/60 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800/40 text-xs text-slate-700 dark:text-slate-300">
                          <span className="font-bold">Mentor Remarks ({appeal.reviewedByName}):</span> {appeal.mentorRemarks}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                      {appeal.letterUrl && (
                        <button
                          type="button"
                          onClick={() => setPreviewPdfUrl(appeal.letterUrl)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                        >
                          <Eye size={14} />
                          <span>View PDF Letter</span>
                        </button>
                      )}

                      {!isStudent && isPending && (
                        <div className="flex items-center gap-2 ml-auto">
                          <button
                            type="button"
                            onClick={() => handleReviewAppeal(appeal, 'rejected')}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800 hover:bg-rose-100 cursor-pointer"
                          >
                            <XCircle size={14} /> Reject
                          </button>
                          <button
                            type="button"
                            onClick={() => handleReviewAppeal(appeal, 'approved')}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-black bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm cursor-pointer"
                          >
                            <CheckCircle2 size={14} /> Approve & Open Panel
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: WARNING CARDS */}
      {activeTab === 'warnings' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-xl overflow-hidden">
          {!isStudent && (
            <div className="px-4 py-2.5 bg-amber-50/70 dark:bg-amber-950/20 border-b border-amber-200/70 dark:border-amber-800/40 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200">
                <MessageSquare size={14} className="text-teal-600 dark:text-teal-400" />
                <span>
                  Today&apos;s Warnings ({formatISTReportDate(todayISTStr)}): <strong>{todaysWarningCards.length}</strong>
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleQuickCopyTodayReport}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-[11px] font-black shadow-xs transition-colors cursor-pointer"
                >
                  <Copy size={12} />
                  <span>Copy Today&apos;s WhatsApp Text</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDailyReportDateStr(getISTDateStrFromDate());
                    setDailyReportClusterFilter('all');
                    setDailyReportCopied(false);
                    setDailyReportModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 text-[11px] font-bold transition-colors cursor-pointer"
                >
                  <Eye size={12} />
                  <span>Preview</span>
                </button>
              </div>
            </div>
          )}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 font-bold uppercase text-[10px] tracking-wider">
                <tr>
                  <th className="py-3.5 px-4">Date & Time</th>
                  {!isStudent && <th className="py-3.5 px-4">Student</th>}
                  <th className="py-3.5 px-4">Card # & Category</th>
                  <th className="py-3.5 px-4">Reason</th>
                  <th className="py-3.5 px-4">Coin Penalty (-50%)</th>
                  <th className="py-3.5 px-4">Issued By</th>
                  <th className="py-3.5 px-4">Cycle Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {filteredWarnings.length === 0 ? (
                  <tr>
                    <td colSpan={isStudent ? 6 : 7} className="py-16 text-center text-slate-400">
                      <FileWarning size={30} className="mx-auto mb-3 opacity-40" />
                      <p className="text-sm font-bold text-slate-700 dark:text-slate-200">No warning cards found</p>
                    </td>
                  </tr>
                ) : (
                  filteredWarnings.map(w => (
                    <tr key={w._id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors">
                      <td className="py-3.5 px-4 font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {new Date(w.createdAt).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}
                      </td>
                      {!isStudent && (
                        <td className="py-3.5 px-4">
                          <div className="font-bold text-slate-800 dark:text-white">{w.studentName}</div>
                          <div className="text-[10px] font-mono text-slate-400">{w.studentRollNumber || '—'}</div>
                        </td>
                      )}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                            w.triggeredBlock
                              ? 'bg-rose-600 text-white'
                              : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30'
                          }`}>
                            Warning #{w.cardNumber}
                          </span>
                          {w.triggeredBlock && (
                            <span className="px-2 py-0.5 rounded-full text-[9px] font-black bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300">
                              Triggered Block
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-slate-400 mt-0.5">{w.category}</div>
                      </td>
                      <td className="py-3.5 px-4 max-w-xs text-slate-700 dark:text-slate-300">{w.reason}</td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className="font-black text-rose-600 dark:text-rose-400">-{w.coinsDeducted} Coins</span>
                        <div className="text-[10px] text-slate-400">{w.coinsBefore} → {w.coinsAfter}</div>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="font-bold text-slate-800 dark:text-white">{w.issuedByName}</div>
                        <span className="text-[9px] uppercase font-black text-slate-400">{w.issuedByRole}</span>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase ${
                          w.status === 'resolved'
                            ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                            : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                        }`}>
                          {w.status === 'resolved' ? 'Resolved' : 'Active'}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB: MONETARY FINES (Coins only — NO Warning Card / NO Panel Block) */}
      {activeTab === 'fines' && (
        <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 text-slate-500 font-black uppercase text-[10px] tracking-wider">
                  <th className="py-3.5 px-4">Date</th>
                  {!isStudent && <th className="py-3.5 px-4">Student</th>}
                  <th className="py-3.5 px-4">Category</th>
                  <th className="py-3.5 px-4">Reason</th>
                  <th className="py-3.5 px-4">Coin Fine</th>
                  <th className="py-3.5 px-4">Issued By</th>
                  <th className="py-3.5 px-4">Warning Impact</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {filteredFines.length === 0 ? (
                  <tr>
                    <td colSpan={isStudent ? 6 : 7} className="py-16 text-center text-slate-400">
                      <Coins size={32} className="mx-auto mb-3 opacity-40" />
                      <p className="text-sm font-bold text-slate-700 dark:text-slate-200">No Monetary Fines Recorded</p>
                      <p className="text-xs mt-1">Use Money Fine (No Warning) to deduct coins without issuing a warning card or blocking access.</p>
                    </td>
                  </tr>
                ) : (
                  filteredFines.map(f => (
                    <tr key={f._id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors">
                      <td className="py-3.5 px-4 whitespace-nowrap font-bold text-slate-700 dark:text-slate-200">
                        {new Date(f.createdAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
                      </td>
                      {!isStudent && (
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="font-extrabold text-slate-800 dark:text-white">{f.studentName}</div>
                          <div className="text-[10px] font-mono text-slate-400">{f.studentRollNumber}</div>
                        </td>
                      )}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded-md bg-rose-500/10 text-rose-700 dark:text-rose-300 font-bold text-[10px]">
                          {f.category}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 max-w-xs text-slate-700 dark:text-slate-300">{f.reason}</td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className="font-black text-rose-600 dark:text-rose-400">-{f.coinsDeducted} Coins</span>
                        <div className="text-[10px] text-slate-400">
                          {f.fineMode === 'percent' ? `${f.fineValue}% wallet • ` : ''}
                          {f.coinsBefore} → {f.coinsAfter}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="font-bold text-slate-800 dark:text-white">{f.issuedByName}</div>
                        <span className="text-[9px] uppercase font-black text-slate-400">{f.issuedByRole}</span>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                          No Warning Card
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: BLOCKED STUDENTS ROSTER (Mentor / Admin) */}
      {activeTab === 'blocked' && !isStudent && (() => {
        const absenceBlockedList = filteredBlockedStudents.filter(s => s.blockType === 'unapproved_absence');
        const allFilteredSelected =
          filteredBlockedStudents.length > 0 &&
          filteredBlockedStudents.every(s => selectedBlockedIds.includes(s._id));
        return (
        <div className="space-y-3">
          {filteredBlockedStudents.length > 0 && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 shadow-xs">
              <label className="inline-flex items-center gap-2 text-xs font-extrabold text-slate-700 dark:text-slate-200 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={allFilteredSelected}
                  onChange={(e) => {
                    if (e.target.checked) {
                      setSelectedBlockedIds(filteredBlockedStudents.map(s => s._id));
                    } else {
                      setSelectedBlockedIds([]);
                    }
                  }}
                  className="w-4 h-4 accent-emerald-600 rounded cursor-pointer"
                />
                <span>Select All ({filteredBlockedStudents.length})</span>
                {selectedBlockedIds.length > 0 && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                    {selectedBlockedIds.length} selected
                  </span>
                )}
              </label>

              <div className="flex flex-wrap items-center gap-2">
                {selectedBlockedIds.length > 0 && (
                  <button
                    type="button"
                    disabled={bulkUnblocking}
                    onClick={() => handleBulkUnblock({
                      studentIds: selectedBlockedIds,
                      confirmTitle: `Reopen ${selectedBlockedIds.length} Selected Panel(s)?`,
                      confirmText: 'Selected students will immediately regain full access to their panel.'
                    })}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-black bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer disabled:opacity-50"
                  >
                    <CheckCircle2 size={13} />
                    <span>Reopen Selected ({selectedBlockedIds.length})</span>
                  </button>
                )}

                {absenceBlockedList.length > 0 && (
                  <button
                    type="button"
                    disabled={bulkUnblocking}
                    onClick={() => handleBulkUnblock({
                      blockType: 'unapproved_absence',
                      confirmTitle: `Remove All Absence Blockage (${absenceBlockedList.length})?`,
                      confirmText: 'This clears all Unapproved Absence panel blocks so students can access their panels again.'
                    })}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-black bg-rose-600 hover:bg-rose-700 text-white cursor-pointer disabled:opacity-50"
                  >
                    <ShieldCheck size={13} />
                    <span>Remove Absence Blockage ({absenceBlockedList.length})</span>
                  </button>
                )}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredBlockedStudents.length === 0 ? (
            <div className="col-span-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl py-16 text-center text-slate-400">
              <ShieldCheck size={32} className="mx-auto mb-3 text-emerald-500 opacity-70" />
              <p className="text-sm font-bold text-slate-700 dark:text-slate-200">No blocked students in this scope</p>
            </div>
          ) : (
            filteredBlockedStudents.map(s => {
              const hasActiveTemp = Boolean(s.tempAccessDateStr && s.tempAccessDateStr >= todayISTStr);
              const isSelected = selectedBlockedIds.includes(s._id);
              return (
              <div key={s._id} className={`bg-white dark:bg-slate-900 border rounded-3xl p-5 shadow-xs space-y-3 transition-colors ${
                isSelected ? 'border-emerald-500 ring-2 ring-emerald-500/20' : 'border-rose-200 dark:border-rose-800/60'
              }`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5">
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => setSelectedBlockedIds(prev => (
                        prev.includes(s._id) ? prev.filter(id => id !== s._id) : [...prev, s._id]
                      ))}
                      className="mt-1 w-4 h-4 accent-emerald-600 rounded cursor-pointer shrink-0"
                    />
                    <div>
                      <h3 className="font-black text-slate-900 dark:text-white">{s.name}</h3>
                      <p className="text-xs font-mono text-slate-500">{s.rollNumber || s.email}</p>
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30">
                    {BLOCK_TYPE_LABELS[s.blockType] || 'Blocked'}
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 bg-rose-50/70 dark:bg-rose-950/30 p-3 rounded-2xl border border-rose-200/60 dark:border-rose-900/50">
                  {s.blockReason || 'Disciplinary block'}
                </p>
                {hasActiveTemp && (
                  <div className="p-2.5 rounded-2xl bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800/60 flex items-center justify-between gap-2 text-[11px]">
                    <div className="min-w-0">
                      <span className="font-black text-sky-700 dark:text-sky-300 block">
                        Temp Access: {s.tempAccessDateStr} {s.tempAccessWithoutCheckIn ? '(No Check-In)' : ''}
                      </span>
                      {s.tempAccessReason && (
                        <span className="text-[10px] text-slate-500 dark:text-slate-400 truncate block">{s.tempAccessReason}</span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRevokeTempAccess(s)}
                      className="px-2 py-1 rounded-lg bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 font-bold text-[10px] cursor-pointer shrink-0"
                    >
                      Revoke
                    </button>
                  </div>
                )}
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span>Active Warnings: <strong>{s.activeWarningCount || 0}</strong></span>
                  <span>Coins: <strong>{s.coins || 0}</strong></span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => handleIssueWarningModal(s._id)}
                    className="px-2.5 py-1.5 rounded-xl text-[11px] font-bold bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 cursor-pointer"
                  >
                    + Warning
                  </button>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleGrantTempAccess(s)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-black bg-sky-600 hover:bg-sky-700 text-white cursor-pointer"
                      title="Grant temporary 1-day access to use panel without Check-In (e.g. emergency leave)"
                    >
                      <KeyRound size={12} /> {hasActiveTemp ? 'Edit Temp' : 'Temp 1-Day'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleQuickRestore(s)}
                      className="px-2.5 py-1.5 rounded-xl text-[11px] font-black bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
                    >
                      Reopen Panel
                    </button>
                  </div>
                </div>
              </div>
              );
            })
          )}
          </div>
        </div>
        );
      })()}

      {/* TAB 4: FULL ACCESS & DISCIPLINARY AUDIT LOGS */}
      {activeTab === 'logs' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 font-bold uppercase text-[10px] tracking-wider">
                <tr>
                  <th className="py-3.5 px-4">Date & Time</th>
                  {!isStudent && <th className="py-3.5 px-4">Student</th>}
                  <th className="py-3.5 px-4">Batch</th>
                  <th className="py-3.5 px-4">Action</th>
                  <th className="py-3.5 px-4">Reason / Notes</th>
                  <th className="py-3.5 px-4">Impact / Letter</th>
                  <th className="py-3.5 px-4">Issued By</th>
                  {!isStudent && <th className="py-3.5 px-4 text-center">History</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {filteredLogs.length === 0 ? (
                  <tr>
                    <td colSpan={isStudent ? 6 : 8} className="py-16 text-center text-slate-400">
                      <div className="w-12 h-12 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-400 flex items-center justify-center mx-auto mb-3">
                        <ShieldCheck size={26} />
                      </div>
                      <p className="text-sm font-bold text-slate-700 dark:text-slate-200">No disciplinary audit logs found</p>
                    </td>
                  </tr>
                ) : (
                  filteredLogs.map(log => {
                    const isBlock = log.action === 'block';
                    const isSuspend = log.action === 'suspend';
                    const isRestore = log.action === 'restore';
                    const isWarning = log.action === 'warning';
                    const isTempAccess = log.action === 'temp_access';
                    const isTempRevoke = log.action === 'temp_access_revoke';

                    return (
                      <tr key={log._id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors">
                        <td className="py-3.5 px-4 font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          {new Date(log.createdAt).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}
                        </td>

                        {!isStudent && (
                          <td className="py-3.5 px-4">
                            <div className="font-bold text-slate-800 dark:text-white">{log.studentName || 'Student'}</div>
                            <div className="text-[10px] font-mono text-slate-400">{log.studentRollNumber || '—'}</div>
                          </td>
                        )}

                        <td className="py-3.5 px-4">
                          <span className="px-2 py-0.5 rounded-lg text-[10px] font-black uppercase tracking-wider bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                            {log.batchName || 'General'}
                          </span>
                        </td>

                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {isWarning && (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                              <FileWarning size={12} /> Warning
                            </span>
                          )}
                          {isBlock && (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-red-500/15 text-red-600 dark:text-red-400 border border-red-500/30">
                              <Ban size={12} /> Blocked
                            </span>
                          )}
                          {isSuspend && (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30">
                              <Clock size={12} /> Suspended
                            </span>
                          )}
                          {isRestore && (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                              <CheckCircle2 size={12} /> Restored
                            </span>
                          )}
                          {isTempAccess && (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-sky-500/15 text-sky-600 dark:text-sky-400 border border-sky-500/30">
                              <KeyRound size={12} /> Temp Access
                            </span>
                          )}
                          {isTempRevoke && (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-slate-500/15 text-slate-600 dark:text-slate-300 border border-slate-400/30">
                              <XCircle size={12} /> Temp Revoked
                            </span>
                          )}
                        </td>

                        <td className="py-3.5 px-4 max-w-xs text-slate-700 dark:text-slate-300">
                          <p className="line-clamp-2">{log.reason || 'No specific reason stated'}</p>
                        </td>

                        <td className="py-3.5 px-4 whitespace-nowrap text-slate-600 dark:text-slate-400">
                          {isWarning ? (
                            <span className="font-black text-rose-500">-{log.coinsDeducted || 0} Coins (-50%)</span>
                          ) : isTempAccess ? (
                            <span className="font-bold text-sky-600 dark:text-sky-400">
                              1 Day ({log.tempAccessDateStr || 'Today'}) • No Check-In
                            </span>
                          ) : isTempRevoke ? (
                            <span className="font-bold text-slate-500">Temp Exemption Cleared</span>
                          ) : isSuspend ? (
                            log.suspendedUntil ? (
                              <span className="font-bold text-amber-600 dark:text-amber-400">
                                Until {new Date(log.suspendedUntil).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}
                              </span>
                            ) : 'Temporary'
                          ) : isBlock ? (
                            <span className="font-bold text-red-500">Until Letter Approved</span>
                          ) : (
                            <div className="flex items-center gap-2">
                              <span className="text-emerald-500 font-bold">Panel Open</span>
                              {log.attachmentUrl && (
                                <button
                                  type="button"
                                  onClick={() => setPreviewPdfUrl(log.attachmentUrl)}
                                  className="text-[11px] font-bold text-indigo-600 hover:underline cursor-pointer"
                                >
                                  (Letter PDF)
                                </button>
                              )}
                            </div>
                          )}
                        </td>

                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="font-bold text-slate-800 dark:text-white">{log.performedByName || 'System'}</div>
                          <span className="text-[9px] font-black uppercase tracking-wider text-slate-400">
                            {log.performedByRole || 'system'}
                          </span>
                        </td>

                        {!isStudent && (
                          <td className="py-3.5 px-4 text-center whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => {
                                setHistoryStudent({
                                  _id: log.studentId,
                                  name: log.studentName,
                                  rollNumber: log.studentRollNumber
                                });
                                setHistoryModalOpen(true);
                              }}
                              className="p-1.5 text-slate-400 hover:text-indigo-500 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 rounded-xl transition-colors cursor-pointer"
                              title="View Student Full Access History"
                            >
                              <Eye size={15} />
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 5: QUICK ISSUE BY STUDENT ROSTER */}
      {activeTab === 'students' && !isStudent && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-xl overflow-hidden">
          {filteredBatchStudents.length > 0 && (() => {
            const frozenVisible = filteredBatchStudents.filter(s => Boolean(s.isBankFrozen)).length;
            const unfrozenVisible = filteredBatchStudents.length - frozenVisible;
            return (
              <div className="px-4 py-2.5 bg-sky-50/70 dark:bg-sky-950/20 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200">
                  <Snowflake size={14} className="text-sky-600 dark:text-sky-400" />
                  <span>
                    SR Bank Status: <strong className="text-sky-700 dark:text-sky-300">{frozenVisible}</strong> / {filteredBatchStudents.length} accounts frozen
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {unfrozenVisible > 0 && (
                    <button
                      type="button"
                      disabled={bulkBankBusy}
                      onClick={() => handleBulkBankFreeze('freeze')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-[11px] font-black bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white shadow-xs cursor-pointer"
                    >
                      <Snowflake size={12} /> Freeze All ({unfrozenVisible})
                    </button>
                  )}
                  {frozenVisible > 0 && (
                    <button
                      type="button"
                      disabled={bulkBankBusy}
                      onClick={() => handleBulkBankFreeze('unfreeze')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-[11px] font-black bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white shadow-xs cursor-pointer"
                    >
                      <Unlock size={12} /> Unfreeze All ({frozenVisible})
                    </button>
                  )}
                </div>
              </div>
            );
          })()}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 font-bold uppercase text-[10px] tracking-wider">
                <tr>
                  <th className="py-3.5 px-4">Student</th>
                  <th className="py-3.5 px-4">Cluster</th>
                  <th className="py-3.5 px-4">Standing</th>
                  <th className="py-3.5 px-4">Active Warnings</th>
                  <th className="py-3.5 px-4">Wallet Coins</th>
                  <th className="py-3.5 px-4 text-right">Quick Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {filteredBatchStudents.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-16 text-center text-slate-400">
                      <Users size={30} className="mx-auto mb-3 opacity-40" />
                      <p className="text-sm font-bold text-slate-700 dark:text-slate-200">No matching students</p>
                    </td>
                  </tr>
                ) : (
                  filteredBatchStudents.map(s => {
                    const warns = s.activeWarningCount || 0;
                    const maxW = activePolicy?.maxWarningsBeforeBlock || 5;
                    return (
                      <tr key={s._id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors">
                        <td className="py-3 px-4">
                          <div className="font-extrabold text-slate-800 dark:text-white">{s.name}</div>
                          <div className="text-[10px] font-mono text-slate-400">{s.rollNumber || s.email}</div>
                        </td>
                        <td className="py-3 px-4">
                          {s.clusterName ? <ClusterBadge name={s.clusterName} color={s.clusterColor} /> : <span className="text-slate-400">—</span>}
                        </td>
                        <td className="py-3 px-4">
                          {s.isBlocked ? (
                            <div className="flex flex-wrap items-center gap-1">
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-500/15 text-rose-600 dark:text-rose-400">Blocked</span>
                              {s.tempAccessDateStr && s.tempAccessDateStr >= todayISTStr && (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-sky-500/15 text-sky-600 dark:text-sky-400">
                                  Temp: {s.tempAccessDateStr}
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">Open</span>
                          )}
                        </td>
                        <td className="py-3 px-4 font-black text-slate-700 dark:text-slate-200">
                          {warns} / {maxW}
                        </td>
                        <td className="py-3 px-4 font-bold text-amber-600 dark:text-amber-400">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span>{(s.coins || 0).toLocaleString()} Coins</span>
                            {s.isBankFrozen && (
                              <span
                                className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[9px] font-black uppercase bg-sky-500/15 text-sky-600 dark:text-sky-300 border border-sky-400/30"
                                title={s.bankFrozenReason || 'SR Bank account frozen'}
                              >
                                <Snowflake size={9} /> Bank Frozen
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                          <button
                            type="button"
                            onClick={() => handleToggleStudentBankFreeze(s)}
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-black text-white shadow-xs cursor-pointer ${
                              s.isBankFrozen
                                ? 'bg-emerald-600 hover:bg-emerald-700'
                                : 'bg-sky-600 hover:bg-sky-700'
                            }`}
                            title={s.isBankFrozen ? 'Unfreeze student SR Bank account' : 'Freeze student SR Bank account so they cannot spend coins'}
                          >
                            {s.isBankFrozen ? <Unlock size={12} /> : <Snowflake size={12} />}
                            {s.isBankFrozen ? 'Unfreeze' : 'Freeze Bank'}
                          </button>
                          {s.isBlocked && (
                            <button
                              type="button"
                              onClick={() => handleGrantTempAccess(s)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-black bg-sky-600 hover:bg-sky-700 text-white shadow-xs cursor-pointer"
                              title="Grant temporary 1-day panel access without Check-In"
                            >
                              <KeyRound size={12} /> Temp 1-Day
                            </button>
                          )}
                          {!s.isBlocked && (
                            <button
                              type="button"
                              onClick={() => handleBlockStudentPanel(s)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-black bg-red-600 hover:bg-red-700 text-white shadow-xs cursor-pointer"
                              title="Block student panel until they submit an explanation letter and you approve it"
                            >
                              <Ban size={12} /> Block Panel
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleIssueWarningModal(s._id, 'fine')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-black bg-rose-600 hover:bg-rose-700 text-white shadow-xs cursor-pointer"
                            title="Deduct coin fine without issuing a warning card or blocking"
                          >
                            <Coins size={12} /> Fine
                          </button>
                          <button
                            type="button"
                            onClick={() => handleIssueWarningModal(s._id, 'warning')}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-[11px] font-black bg-amber-500 hover:bg-amber-600 text-white shadow-xs cursor-pointer"
                          >
                            <FileWarning size={12} /> Issue Warning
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

      <AccessHistoryModal
        isOpen={historyModalOpen}
        onClose={() => {
          setHistoryModalOpen(false);
          setHistoryStudent(null);
        }}
        targetStudent={historyStudent}
      />

      {previewPdfUrl && (
        <LeaveLetterModal
          attachmentUrl={previewPdfUrl}
          title="Student Explanation / Apology Letter"
          onClose={() => setPreviewPdfUrl(null)}
        />
      )}

      {!isStudent && (
        <IssueWarningModal
          isOpen={warningModalOpen}
          modalMode={warningModalMode}
          onClose={() => {
            setWarningModalOpen(false);
            setWarningPreselectId('');
            setWarningModalMode('warning');
          }}
          students={batchStudents}
          batchId={batchFilter || (selectedBatchId !== 'all' ? selectedBatchId : null)}
          preselectedStudentId={warningPreselectId}
          maxWarningsBeforeBlock={activePolicy?.maxWarningsBeforeBlock || 5}
          coinPenaltyPercent={activePolicy?.coinPenaltyPercent ?? 50}
          onSuccess={() => fetchAllData(true)}
        />
      )}

      {/* Interactive Audit Unapproved Absences Review & Block Modal */}
      {!isStudent && auditModalOpen && (() => {
        const q = auditSearch.trim().toLowerCase();
        const visibleCandidates = auditCandidates.filter(c => {
          if (!q) return true;
          return (
            (c.studentName || '').toLowerCase().includes(q) ||
            (c.rollNumber || '').toLowerCase().includes(q) ||
            (c.batchName || '').toLowerCase().includes(q) ||
            (c.clusterName || '').toLowerCase().includes(q)
          );
        });
        const allVisibleSelected =
          visibleCandidates.length > 0 &&
          visibleCandidates.every(c => selectedAuditIds.includes(c.studentId));

        return (
          <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden">
              {/* Modal Header */}
              <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-rose-50/50 dark:bg-rose-950/20">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center">
                    <CalendarX size={18} />
                  </div>
                  <div>
                    <h3 className="text-base font-black text-slate-900 dark:text-white">
                      Audit Unapproved Absences
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Review absent students, select or deselect anyone to exempt, then block selected panels.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="date"
                    value={auditDateStr}
                    max={todayISTStr}
                    onChange={(e) => {
                      setAuditDateStr(e.target.value);
                      if (e.target.value) fetchAuditPreview(e.target.value);
                    }}
                    className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                  />
                  <button
                    type="button"
                    onClick={() => setAuditModalOpen(false)}
                    className="p-1.5 rounded-xl hover:bg-slate-200/70 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"
                  >
                    <XCircle size={18} />
                  </button>
                </div>
              </div>

              {/* Search & Select Controls */}
              <div className="px-5 py-3 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={14} />
                  <input
                    type="text"
                    placeholder="Filter absent students by name, roll number, cluster..."
                    value={auditSearch}
                    onChange={(e) => setAuditSearch(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl py-1.5 pl-9 pr-3 text-xs text-slate-800 dark:text-white focus:outline-none focus:border-rose-500"
                  />
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      if (allVisibleSelected) {
                        const visSet = new Set(visibleCandidates.map(c => c.studentId));
                        setSelectedAuditIds(prev => prev.filter(id => !visSet.has(id)));
                      } else {
                        const next = new Set(selectedAuditIds);
                        visibleCandidates.forEach(c => next.add(c.studentId));
                        setSelectedAuditIds(Array.from(next));
                      }
                    }}
                    className="px-3 py-1.5 rounded-xl text-[11px] font-black bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    {allVisibleSelected ? 'Deselect All' : 'Select All'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedAuditIds([])}
                    className="px-3 py-1.5 rounded-xl text-[11px] font-bold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-300 cursor-pointer"
                  >
                    Clear ({selectedAuditIds.length})
                  </button>
                </div>
              </div>

              {/* Candidate List */}
              <div className="flex-1 overflow-y-auto px-5 py-3 space-y-2">
                {auditLoading ? (
                  <div className="py-14 text-center text-xs text-slate-500 flex flex-col items-center gap-2">
                    <RefreshCw size={22} className="animate-spin text-rose-500" />
                    <span>Checking attendance and approved leaves for {auditDateStr || 'yesterday'}...</span>
                  </div>
                ) : visibleCandidates.length === 0 ? (
                  <div className="py-14 text-center text-slate-400">
                    <ShieldCheck size={34} className="mx-auto mb-2 text-emerald-500 opacity-80" />
                    <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                      {auditCandidates.length === 0
                        ? `No unapproved absences found for ${auditDateStr || 'selected date'}.`
                        : 'No matching absent students.'}
                    </p>
                  </div>
                ) : (
                  visibleCandidates.map(c => {
                    const checked = selectedAuditIds.includes(c.studentId);
                    const alreadySameDay = c.isBlocked && c.blockedForDateStr === auditDateStr;
                    const fmtSecs = (sec) => {
                      const s = Number(sec) || 0;
                      const hh = Math.floor(s / 3600);
                      const mm = Math.floor((s % 3600) / 60);
                      return `${hh}h ${mm}m`;
                    };
                    return (
                      <label
                        key={`${c.studentId}-${c.batchId}`}
                        className={`flex items-center justify-between gap-3 p-3 rounded-2xl border transition-all cursor-pointer select-none ${
                          checked
                            ? 'bg-rose-50/70 dark:bg-rose-950/30 border-rose-300 dark:border-rose-800'
                            : 'bg-slate-50/70 dark:bg-slate-800/40 border-slate-200 dark:border-slate-700/70 opacity-80'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => setSelectedAuditIds(prev => (
                              prev.includes(c.studentId)
                                ? prev.filter(id => id !== c.studentId)
                                : [...prev, c.studentId]
                            ))}
                            className="w-4 h-4 accent-rose-600 rounded cursor-pointer shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                                {c.studentName}
                              </span>
                              <span className="text-[10px] font-mono text-slate-500">{c.rollNumber || c.email}</span>
                              {c.clusterName && (
                                <span className="px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 text-[9px] font-black">
                                  {c.clusterName}
                                </span>
                              )}
                            </div>
                            <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                              {c.batchName} • {c.attendanceStatus}
                              {c.loggedSeconds > 0
                                ? ` (OS ${fmtSecs(c.onsiteSeconds)} • WFH ${fmtSecs(c.wfhSeconds)})`
                                : ''}
                            </p>
                          </div>
                        </div>

                        <div className="shrink-0">
                          {alreadySameDay ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-500/20 text-rose-700 dark:text-rose-300">
                              Already Blocked
                            </span>
                          ) : c.isBlocked ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-500/20 text-amber-700 dark:text-amber-300">
                              Blocked ({c.blockType || 'hold'})
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-200/70 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                              Active Panel
                            </span>
                          )}
                        </div>
                      </label>
                    );
                  })
                )}
              </div>

              {/* Footer */}
              <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 flex flex-wrap items-center justify-between gap-3">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Selected students must submit an explanation letter for your approval to reopen their panel.
                </p>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setAuditModalOpen(false)}
                    className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={auditLoading || auditBlocking || selectedAuditIds.length === 0}
                    onClick={handleConfirmBlockAuditSelected}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-black bg-rose-600 hover:bg-rose-700 text-white shadow-sm shadow-rose-600/20 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <Ban size={13} />
                    <span>{auditBlocking ? 'Blocking...' : `Block Selected Panels (${selectedAuditIds.length})`}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Daily Warning Cards WhatsApp Report Modal */}
      {!isStudent && dailyReportModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150"
          onClick={() => setDailyReportModalOpen(false)}
        >
          <div
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl w-full max-w-2xl max-h-[88vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-teal-50/60 dark:bg-teal-950/20 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-teal-500/15 text-teal-600 dark:text-teal-400 flex items-center justify-center">
                  <MessageSquare size={18} />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900 dark:text-white">
                    Daily Warning Cards — WhatsApp Report
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Single-text summary ready to copy and send to higher authorities on WhatsApp.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {clusterOptions.length > 0 && (
                  <select
                    value={dailyReportClusterFilter}
                    onChange={(e) => {
                      setDailyReportClusterFilter(e.target.value);
                      setDailyReportCopied(false);
                    }}
                    className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    <option value="all">All Clusters</option>
                    {clusterOptions.map(c => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                )}
                <input
                  type="date"
                  value={dailyReportDateStr}
                  max={todayISTStr}
                  onChange={(e) => {
                    setDailyReportDateStr(e.target.value || getISTDateStrFromDate());
                    setDailyReportCopied(false);
                  }}
                  className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                />
                <button
                  type="button"
                  onClick={() => setDailyReportModalOpen(false)}
                  className="p-1.5 rounded-xl hover:bg-slate-200/70 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"
                >
                  <XCircle size={18} />
                </button>
              </div>
            </div>

            <div className="p-5 space-y-3 overflow-y-auto flex-1">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold text-slate-600 dark:text-slate-300">
                <div className="flex flex-wrap items-center gap-2">
                  <span>
                    Batch: <strong className="text-slate-900 dark:text-white">{activeReportBatchLabel}</strong>
                    {activeReportClusterLabel ? ` • ${activeReportClusterLabel}` : ''}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 font-black">
                    {selectedDailyReportWarnings.length} Warning(s)
                  </span>
                </div>

                <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                  <button
                    type="button"
                    onClick={() => {
                      setDailyReportFormatMode('compact');
                      setDailyReportCopied(false);
                    }}
                    className={`px-2.5 py-1 rounded-md text-[10px] font-black transition-all cursor-pointer ${
                      dailyReportFormatMode === 'compact'
                        ? 'bg-teal-600 text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                    }`}
                  >
                    Clean Summary
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDailyReportFormatMode('detailed');
                      setDailyReportCopied(false);
                    }}
                    className={`px-2.5 py-1 rounded-md text-[10px] font-black transition-all cursor-pointer ${
                      dailyReportFormatMode === 'detailed'
                        ? 'bg-teal-600 text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                    }`}
                  >
                    With Coins & Time
                  </button>
                </div>
              </div>

              <textarea
                readOnly
                value={dailyWarningWhatsAppText}
                rows={Math.min(18, Math.max(8, dailyWarningWhatsAppText.split('\n').length + 1))}
                onFocus={(e) => e.target.select()}
                className="w-full rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4 font-sans text-xs leading-relaxed text-slate-800 dark:text-slate-100 focus:outline-none focus:border-teal-500 resize-y"
              />
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 flex flex-wrap items-center justify-between gap-3">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Grouped by student and warning level for fast reading in WhatsApp.
              </p>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setDailyReportModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => copyTextToClipboard(dailyWarningWhatsAppText, true)}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-black text-white shadow-sm transition-all cursor-pointer ${
                    dailyReportCopied
                      ? 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-600/20'
                      : 'bg-teal-600 hover:bg-teal-700 shadow-teal-600/20'
                  }`}
                >
                  {dailyReportCopied ? <Check size={14} /> : <Copy size={14} />}
                  <span>{dailyReportCopied ? 'Copied!' : 'Copy for WhatsApp'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AccessDisciplinaryRecords;
