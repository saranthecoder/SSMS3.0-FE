import { useState, useEffect, useMemo, useRef } from 'react';
import axios from 'axios';
import { Lock, Loader2, Users, Activity, CheckCircle, Clock, ShieldCheck, ShieldAlert, Ban, Search, Code, GitBranch, Globe, Terminal, XCircle, Layout, ArrowRight, BookOpen, TrendingUp, Cpu, BarChart3, FileText, FileBarChart2, FileSpreadsheet, Download, ClipboardList, Award, Eye, Timer, UserCheck, UserX, Hash, Calendar, ChevronDown, ChevronRight, RefreshCw, GraduationCap, Briefcase, Building2, Flame, LogOut, Sun, Moon, Home, AlertTriangle, Check, X, ArrowUpDown, ArrowUp, ArrowDown, Coins, Scale, FileWarning } from 'lucide-react';
import * as XLSX from 'xlsx';
import SkeletonLoader from '../components/SkeletonLoader';
import ClusterBadge from '../components/ClusterBadge';
import LeaveLetterModal from '../components/LeaveLetterModal';
import PerformanceReportViewer from '../components/PerformanceReportViewer';
import {
  exportStudentReportPDF,
  exportBatchSummaryPDF,
  exportBatchReportsExcel
} from '../utils/reportExporter';
import { sortStudentReports, getNextSortConfig } from '../utils/reportSorting';
import { buildCombinedStudentMockRows } from '../utils/mockDriveGrouping';
import { resolveMediaUrl, handleMediaImgError } from '../utils/mediaUrl';

const PASSCODES = ['SA123', 'ETH123'];

const VERIFY_ORANGE_CSS = `
  .verify-panel-orange {
    background-color: #0b0f17 !important;
    background-image: radial-gradient(at 0% 0%, rgba(249, 115, 22, 0.08) 0px, transparent 50%), radial-gradient(at 100% 100%, rgba(234, 88, 12, 0.05) 0px, transparent 50%) !important;
    color: #e2e8f0 !important;
  }
  .verify-panel-orange .bg-slate-900 {
    background-color: #0d121d !important;
    border-color: rgba(249, 115, 22, 0.22) !important;
  }
  .verify-panel-orange .bg-slate-800 {
    background-color: #111827 !important;
    border-color: rgba(249, 115, 22, 0.18) !important;
  }
  .verify-panel-orange .border-slate-700 {
    border-color: rgba(249, 115, 22, 0.2) !important;
  }
  .verify-panel-orange .text-indigo-400 {
    color: #f97316 !important;
  }
  .verify-panel-orange .bg-indigo-600 {
    background-color: #ea580c !important;
    color: #ffffff !important;
    box-shadow: 0 4px 14px 0 rgba(234, 88, 12, 0.35) !important;
  }
  .verify-panel-orange .hover\\:bg-indigo-700:hover {
    background-color: #c2410c !important;
  }
  .verify-panel-orange .bg-indigo-500\\/20,
  .verify-panel-orange .bg-indigo-600\\/20 {
    background-color: rgba(249, 115, 22, 0.15) !important;
    color: #fb923c !important;
    border-color: rgba(249, 115, 22, 0.35) !important;
  }
  .verify-panel-orange .bg-indigo-500\\/10 {
    background-color: rgba(249, 115, 22, 0.1) !important;
    color: #f97316 !important;
    border-color: rgba(249, 115, 22, 0.25) !important;
  }
  .verify-panel-orange .border-indigo-500\\/30 {
    border-color: rgba(249, 115, 22, 0.35) !important;
  }
  .verify-panel-orange input:focus, .verify-panel-orange select:focus {
    border-color: #ea580c !important;
    outline: none !important;
    box-shadow: 0 0 0 2px rgba(234, 88, 12, 0.25) !important;
  }
  .verify-panel-orange aside {
    background-color: #0d121d !important;
    border-color: rgba(249, 115, 22, 0.2) !important;
  }
  .verify-panel-orange header {
    background-color: #0d121d !important;
    border-color: rgba(249, 115, 22, 0.2) !important;
  }
  .verify-panel-orange tbody tr:hover {
    background-color: rgba(249, 115, 22, 0.08) !important;
  }
  .verify-panel-orange .mock-student-row:hover {
    background-color: rgba(249, 115, 22, 0.1) !important;
    box-shadow: 0 4px 16px -2px rgba(249, 115, 22, 0.16) !important;
  }
`;

const VERIFY_LIGHT_CSS = `
  .verify-panel {
    background-color: #fffaf5 !important;
    background-image: linear-gradient(135deg, #fff7ed 0%, #fffaf5 40%, #ffffff 100%) !important;
    color: #334155 !important;
  }
  .verify-panel .bg-slate-900 {
    background-color: #fff7ed !important;
    border-color: #fed7aa !important;
  }
  .verify-panel .bg-slate-800 {
    background-color: #ffffff !important;
    border-color: #fed7aa !important;
    box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05), 0 2px 4px -1px rgba(0, 0, 0, 0.02) !important;
  }
  .verify-panel .border-slate-700 {
    border-color: #ffedd5 !important;
  }
  .verify-panel .text-white {
    color: #431407 !important;
  }
  .verify-panel .text-slate-200 {
    color: #334155 !important;
  }
  .verify-panel .text-slate-300 {
    color: #334155 !important;
  }
  .verify-panel .text-slate-400 {
    color: #475569 !important;
  }
  .verify-panel .text-slate-500 {
    color: #64748b !important;
  }
  .verify-panel .text-indigo-400 {
    color: #ea580c !important;
  }
  .verify-panel .bg-indigo-600 {
    background-color: #ea580c !important;
    color: #ffffff !important;
    box-shadow: 0 4px 12px rgba(234, 88, 12, 0.25) !important;
  }
  .verify-panel .hover\\:bg-indigo-700\\:hover {
    background-color: #c2410c !important;
  }
  .verify-panel .bg-indigo-500\\/20 {
    background-color: #fff7ed !important;
    color: #ea580c !important;
    border-color: #fed7aa !important;
  }
  .verify-panel .bg-indigo-600\\/20 {
    background-color: #fff7ed !important;
    color: #ea580c !important;
    border-color: #fed7aa !important;
  }
  .verify-panel .bg-slate-900\\/60 {
    background-color: #fff7ed !important;
    border-color: #fed7aa !important;
  }
  .verify-panel .bg-slate-900\\/40 {
    background-color: #f8fafc !important;
    border-color: #e2e8f0 !important;
  }
  .verify-panel .bg-slate-800\\/50,
  .verify-panel .bg-slate-800\\/60,
  .verify-panel .bg-slate-800\\/70,
  .verify-panel .bg-slate-800\\/80 {
    background-color: #fff7ed !important;
    border-color: #fed7aa !important;
  }
  .verify-panel .border-slate-700\\/30,
  .verify-panel .border-slate-700\\/50,
  .verify-panel .border-slate-800,
  .verify-panel .border-slate-800\\/80 {
    border-color: #fed7aa !important;
  }
  .verify-panel .bg-slate-700 {
    background-color: #ffedd5 !important;
    border-color: #fed7aa !important;
    color: #431407 !important;
  }
  .verify-panel .text-emerald-400 {
    color: #059669 !important;
  }
  .verify-panel .text-amber-400 {
    color: #d97706 !important;
  }
  .verify-panel .text-purple-400 {
    color: #7c3aed !important;
  }
  .verify-panel .text-cyan-400 {
    color: #0891b2 !important;
  }
  .verify-panel .bg-purple-500\\/20 {
    background-color: #f3e8ff !important;
    color: #7c3aed !important;
    border-color: #e9d5ff !important;
  }
  .verify-panel .bg-emerald-500\\/20 {
    background-color: #dcfce7 !important;
    color: #059669 !important;
    border-color: #a7f3d0 !important;
  }
  .verify-panel .bg-rose-500\\/20 {
    background-color: #ffe4e6 !important;
    color: #e11d48 !important;
    border-color: #fecdd3 !important;
  }
  .verify-panel .bg-emerald-500\\/10 {
    background-color: #dcfce7 !important;
    color: #059669 !important;
    border-color: #a7f3d0 !important;
  }
  .verify-panel .bg-rose-500\\/10 {
    background-color: #ffe4e6 !important;
    color: #e11d48 !important;
    border-color: #fecdd3 !important;
  }
  .verify-panel .bg-amber-500\\/10 {
    background-color: #fef3c7 !important;
    color: #d97706 !important;
    border-color: #fde68a !important;
  }
  .verify-panel .bg-indigo-500\\/10 {
    background-color: #fff7ed !important;
    color: #ea580c !important;
    border-color: #fed7aa !important;
  }
  .verify-panel input {
    background-color: #ffffff !important;
    color: #0f172a !important;
    border-color: #cbd5e1 !important;
  }
  .verify-panel select {
    background-color: #ffffff !important;
    color: #0f172a !important;
    border-color: #cbd5e1 !important;
  }
  .verify-panel table {
    background-color: #ffffff !important;
  }
  .verify-panel th {
    background-color: #f8fafc !important;
    color: #475569 !important;
  }
  .verify-panel tbody tr:hover {
    background-color: #fff7ed !important;
  }
  .verify-panel .mock-student-row:hover {
    background-color: #ffedd5 !important;
    box-shadow: 0 4px 14px -2px rgba(234, 88, 12, 0.16) !important;
  }
  .verify-panel aside {
    background-color: #ffffff !important;
    border-color: #ffedd5 !important;
  }
  .verify-panel aside button:not(.bg-indigo-600) {
    color: #475569 !important;
  }
  .verify-panel aside button:not(.bg-indigo-600):hover {
    background-color: #fff7ed !important;
    color: #ea580c !important;
  }
  .verify-panel header {
    background-color: rgba(255, 255, 255, 0.95) !important;
    border-color: #ffedd5 !important;
    color: #431407 !important;
  }
  .verify-panel header button {
    background-color: #fff7ed !important;
    border-color: #fed7aa !important;
    color: #ea580c !important;
  }
`;

// ─── Helpers ──────────────────────────────────────────────
const formatTime = (totalSeconds) => {
  if (!totalSeconds) return '0min';
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  if (h > 0) return `${h}hr ${m}min`;
  return `${m}min`;
};

const formatScore = (val) => {
  if (val === undefined || val === null || isNaN(val)) return '0';
  return String(Math.round((Number(val) + Number.EPSILON) * 100) / 100);
};

const timeAgo = (date) => {
  if (!date) return '';
  const diff = (Date.now() - new Date(date).getTime()) / 1000;
  if (diff < 60) return 'Just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
};

const statusColor = (status) => {
  const map = { graded: 'emerald', submitted: 'amber', resubmit: 'rose' };
  const c = map[status] || 'slate';
  return `bg-${c}-500/20 text-${c}-400 border-${c}-500/30`;
};

// ─── Logged time helper ───────────────────────────────────
const calculateLoggedTime = (log) => {
  if (!log.lastCheckInTime) return '0h 0m';
  const now = Date.now();
  const lastCheckIn = new Date(log.lastCheckInTime).getTime();
  const additional = now > lastCheckIn ? Math.floor((now - lastCheckIn) / 1000) : 0;
  const totalSeconds = (log.sessionDurationSeconds || 0) + additional;
  
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  return `${h}h ${m}m`;
};

// ─── Sidebar Items ────────────────────────────────────────
const SIDEBAR_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: Layout },
  { id: 'students', label: 'Students', icon: Users },
  { id: 'live', label: 'Live Activity', icon: Activity },
  { id: 'attendance', label: 'Attendance', icon: UserCheck },
  { id: 'syllabus', label: 'Syllabus Tracker', icon: BookOpen },
  { id: 'tasks', label: 'Tasks', icon: ClipboardList },
  { id: 'leetcode', label: 'LeetCode', icon: Code },
  { id: 'submissions', label: 'Submissions', icon: FileText },
  { id: 'grades', label: 'Grades', icon: Award },
  { id: 'reports', label: 'Student Reports', icon: FileBarChart2 },
  { id: 'mockDrives', label: 'Mock Tests', icon: Briefcase },
  { id: 'leaves', label: 'Leave Requests', icon: Calendar },
  { id: 'disciplinary', label: 'Disciplinary Act', icon: ShieldAlert },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'logs', label: 'Activity Logs', icon: Clock },
];

// ═══════════════════════════════════════════════════════════
//   MAIN COMPONENT
// ═══════════════════════════════════════════════════════════
const Verification = () => {
  const [passcode, setPasscode] = useState('');
  const [isAuthenticated, setIsAuthenticated] = useState(() => {
    try {
      const savedAuth = localStorage.getItem('ssms_monitor_auth');
      const savedCode = localStorage.getItem('ssms_monitor_passcode');
      return savedAuth === 'true' && !!savedCode;
    } catch {
      return false;
    }
  });
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState(null);
  const [liveTick, setLiveTick] = useState(Date.now());
  const [verifyingPin, setVerifyingPin] = useState(false);
  const [error, setError] = useState('');
  const [data, setData] = useState(null);
  const studentProfileCacheRef = useRef(new Map());
  const activeProfileRollRef = useRef('');
  const [activeModule, setActiveModule] = useState('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Monitor Theme: Default to 'light' theme
  const [theme, setTheme] = useState(() => {
    try {
      const saved = localStorage.getItem('ssms_monitor_theme');
      if (saved === 'orange' || saved === 'dark' || saved === 'light') return saved;
      return 'light';
    } catch {
      return 'light';
    }
  });

  const cycleTheme = () => {
    const sequence = ['light', 'orange', 'dark'];
    const next = sequence[(sequence.indexOf(theme) + 1) % sequence.length];
    setTheme(next);
    try {
      localStorage.setItem('ssms_monitor_theme', next);
    } catch {}
  };

  // Search / Filter states - synchronized with global active batch
  const [searchTerm, setSearchTerm] = useState('');
  const [batchFilter, setBatchFilter] = useState(() => {
    try {
      const saved = localStorage.getItem('selectedBatchId');
      return (saved && saved !== 'all') ? saved : '';
    } catch {
      return '';
    }
  });
  const [statusFilter, setStatusFilter] = useState('');
  const [clusterFilter, setClusterFilter] = useState('all');

  // Student detail modal
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [studentDetails, setStudentDetails] = useState(null);
  const [detailsLoading, setDetailsLoading] = useState(false);

  // Mock Drive filter states
  const [mockBatchFilter, setMockBatchFilter] = useState('');
  const [mockDriveFilter, setMockDriveFilter] = useState('');
  const [mockStatusFilter, setMockStatusFilter] = useState('');

  // Syllabus Tracker filter states
  const [syllabusBatchFilter, setSyllabusBatchFilter] = useState('');
  const [syllabusStatusFilter, setSyllabusStatusFilter] = useState('');

  // Student Reports module state
  const [reportTypeFilter, setReportTypeFilter] = useState('all'); // all | weekly | monthly | cumulative
  const [reportStatusFilter, setReportStatusFilter] = useState('all'); // all | generated | in_review | released
  const [reportSortConfig, setReportSortConfig] = useState({ key: '', direction: 'asc' });
  const [activeMonitorReport, setActiveMonitorReport] = useState(null);
  const [previewLeaveLetter, setPreviewLeaveLetter] = useState(null);
  const [disciplinarySubTab, setDisciplinarySubTab] = useState('warnings'); // warnings | appeals | logs | rules

  // Attendance Monitoring detailed date/mode state
  const [attendanceDate, setAttendanceDate] = useState(
    () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().split('T')[0]
  );
  const [attendanceSummaryLogs, setAttendanceSummaryLogs] = useState([]);
  const [attendanceLoading, setAttendanceLoading] = useState(false);
  const [attendanceStatusFilter, setAttendanceStatusFilter] = useState('all'); // all, present, absent, invalid, permission, wfh, onsite
  const [attendanceSearch, setAttendanceSearch] = useState('');

  const {
    stats = {},
    students = [],
    activeStudents = [],
    submissions = [],
    tasks = [],
    batches = [],
    clusters = [],
    activityTimeline = [],
    leetcodeProblems = [],
    leetcodeSubmissions = [],
    mockDriveScores = [],
    enrollments = [],
    leaves = [],
    accessLogs = [],
    warningCards = [],
    disciplinaryAppeals = [],
    disciplinaryPolicy = null,
    syllabusTracks = [],
    reports = []
  } = data || {};

  // When only one batch is allocated for monitoring, lock active scope to that batch automatically
  const isSingleBatch = batches.length === 1;
  const singleBatchId = isSingleBatch ? (batches[0]._id?._id || batches[0]._id)?.toString() : null;
  const effectiveBatchFilter = (isSingleBatch && singleBatchId) ? singleBatchId : batchFilter;
  const effectiveMockBatchFilter = (isSingleBatch && singleBatchId) ? singleBatchId : mockBatchFilter;
  const effectiveSyllabusBatchFilter = (isSingleBatch && singleBatchId) ? singleBatchId : syllabusBatchFilter;

  useEffect(() => {
    if (batches && batches.length === 1) {
      const singleId = (batches[0]._id?._id || batches[0]._id)?.toString();
      if (singleId) {
        if (batchFilter !== singleId) {
          setBatchFilter(singleId);
          try {
            localStorage.setItem('selectedBatchId', singleId);
            localStorage.setItem('selectedBatchName', batches[0].batchName);
          } catch (e) {}
        }
        if (mockBatchFilter !== singleId) {
          setMockBatchFilter(singleId);
        }
        if (syllabusBatchFilter !== singleId) {
          setSyllabusBatchFilter(singleId);
        }
      }
    }
  }, [batches]);

  const fetchMonitorAttendance = async () => {
    if (!isAuthenticated) return;
    setAttendanceLoading(true);
    try {
      const params = new URLSearchParams();
      if (effectiveBatchFilter) params.set('batchId', effectiveBatchFilter);
      if (attendanceDate) params.set('date', attendanceDate);
      const { data: resData } = await axios.get(`/public/attendance/summary?${params.toString()}`);
      setAttendanceSummaryLogs(Array.isArray(resData?.logs) ? resData.logs : []);
    } catch (err) {
      console.error('Error fetching monitor attendance summary:', err);
    } finally {
      setAttendanceLoading(false);
    }
  };

  useEffect(() => {
    if (isAuthenticated && activeModule === 'attendance') {
      fetchMonitorAttendance();
    }
  }, [isAuthenticated, activeModule, effectiveBatchFilter, attendanceDate]);

  const uniqueMockDrives = useMemo(() => {
    if (!mockDriveScores) return [];
    const map = new Map();
    mockDriveScores.forEach(score => {
      if (effectiveMockBatchFilter) {
        const bId = score.studentId?.batchId;
        const bIdStr = bId && bId._id ? bId._id.toString() : bId?.toString();
        if (bIdStr && bIdStr !== effectiveMockBatchFilter) return;
      }
      if (score.mockDriveId && score.mockDriveId._id) {
        map.set(score.mockDriveId._id.toString(), score.mockDriveId);
      }
    });
    return Array.from(map.values()).sort((a, b) => new Date(b.date || b.createdAt) - new Date(a.date || a.createdAt));
  }, [mockDriveScores, effectiveMockBatchFilter]);

  const isCombinedAllDrivesView = !mockDriveFilter && uniqueMockDrives.length > 1;

  const filteredMockScores = useMemo(() => {
    if (!mockDriveScores) return [];
    let list = [...mockDriveScores];

    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      list = list.filter(score => 
        (score.studentId?.name || '').toLowerCase().includes(term) ||
        (score.studentId?.rollNumber || '').toLowerCase().includes(term)
      );
    }

    if (effectiveMockBatchFilter) {
      list = list.filter(score => {
        const bId = score.studentId?.batchId;
        const bIdStr = bId && bId._id ? bId._id.toString() : bId?.toString();
        return bIdStr === effectiveMockBatchFilter;
      });
    }

    if (mockDriveFilter) {
      list = list.filter(score => 
        score.mockDriveId?._id?.toString() === mockDriveFilter
      );
    }

    if (mockStatusFilter && !isCombinedAllDrivesView) {
      const isAttended = mockStatusFilter === 'attended';
      list = list.filter(score => score.attended === isAttended);
    }

    list.sort((a, b) => (b.percentage || 0) - (a.percentage || 0));
    return list;
  }, [mockDriveScores, searchTerm, effectiveMockBatchFilter, mockDriveFilter, mockStatusFilter, isCombinedAllDrivesView]);

  const combinedMockSummary = useMemo(() => {
    if (!isCombinedAllDrivesView) {
      return { rows: [], totalStudents: 0, totalAttended: 0, avgPercentage: 0 };
    }
    return buildCombinedStudentMockRows({
      scores: filteredMockScores,
      statusFilter: mockStatusFilter
    });
  }, [isCombinedAllDrivesView, filteredMockScores, mockStatusFilter]);

  const rankedScores = useMemo(() => {
    let currentRank = 1;
    let prevPercentage = null;
    return filteredMockScores.map((score, index) => {
      if (prevPercentage !== null && score.percentage !== prevPercentage) {
        currentRank = index + 1;
      }
      prevPercentage = score.percentage;
      return { ...score, rank: score.attended ? currentRank : '-' };
    });
  }, [filteredMockScores]);

  const dynamicMockRoundHeaders = useMemo(() => {
    return Array.from(
      new Set([
        ...rankedScores.flatMap(s => (s.mockDriveId?.roundHeaders || []).map(h => h.name)),
        ...rankedScores.flatMap(s => (s.roundScores || []).map(r => r.name))
      ])
    ).filter(Boolean);
  }, [rankedScores]);

  // Batch Scoped Data & Dynamic Dashboard Calculations (Hooks must run unconditionally)
  const currentBatchObj = useMemo(() => {
    if (!effectiveBatchFilter) return null;
    return batches.find(b => (b._id?._id || b._id)?.toString() === effectiveBatchFilter.toString()) || null;
  }, [batches, effectiveBatchFilter]);

  const scopedStudents = useMemo(() => {
    if (!effectiveBatchFilter) return students;
    return students.filter(s => (s.batchId?._id || s.batchId)?.toString() === effectiveBatchFilter.toString());
  }, [students, effectiveBatchFilter]);

  const scopedTasks = useMemo(() => {
    if (!effectiveBatchFilter) return tasks;
    return tasks.filter(t => (t.batchId?._id || t.batchId)?.toString() === effectiveBatchFilter.toString());
  }, [tasks, effectiveBatchFilter]);

  const scopedSubmissions = useMemo(() => {
    if (!effectiveBatchFilter) return submissions;
    const sIdSet = new Set(scopedStudents.map(s => s._id?.toString()).filter(Boolean));
    const tIdSet = new Set(scopedTasks.map(t => t._id?.toString()).filter(Boolean));
    return submissions.filter(s => {
      const sId = (s.studentId?._id || s.studentId)?.toString();
      const tId = (s.taskId?._id || s.taskId)?.toString();
      return (sId && sIdSet.has(sId)) || (tId && tIdSet.has(tId));
    });
  }, [submissions, effectiveBatchFilter, scopedStudents, scopedTasks]);

  const scopedActiveStudents = useMemo(() => {
    if (!effectiveBatchFilter) return activeStudents;
    const sIdSet = new Set(scopedStudents.map(s => s._id?.toString()).filter(Boolean));
    return activeStudents.filter(a => {
      const sId = (a.studentId?._id || a.studentId)?.toString();
      return sId && sIdSet.has(sId);
    });
  }, [activeStudents, effectiveBatchFilter, scopedStudents]);

  const scopedMockScores = useMemo(() => {
    if (!effectiveBatchFilter) return mockDriveScores;
    const sIdSet = new Set(scopedStudents.map(s => s._id?.toString()).filter(Boolean));
    return mockDriveScores.filter(m => {
      const sId = (m.studentId?._id || m.studentId)?.toString();
      return sId && sIdSet.has(sId);
    });
  }, [mockDriveScores, effectiveBatchFilter, scopedStudents]);

  const scopedTimeline = useMemo(() => {
    if (!effectiveBatchFilter) return activityTimeline;
    const sRollSet = new Set(scopedStudents.map(s => s.rollNumber).filter(Boolean));
    return activityTimeline.filter(e => !e.rollNumber || sRollSet.has(e.rollNumber));
  }, [activityTimeline, effectiveBatchFilter, scopedStudents]);

  const dashboardStats = useMemo(() => {
    if (!effectiveBatchFilter) {
      return {
        totalStudents: stats.totalStudents || students.length,
        activeStudents: activeStudents.length,
        offlineStudents: Math.max(0, (stats.totalStudents || students.length) - activeStudents.length),
        totalTasks: stats.totalTasks || tasks.length,
        pendingReviews: stats.pendingReviews ?? submissions.filter(s => s.status === 'pending' || s.status === 'submitted').length,
        completedReviews: stats.completedReviews ?? submissions.filter(s => s.status === 'graded').length,
        resubmitReviews: stats.resubmitReviews ?? submissions.filter(s => s.status === 'resubmit').length,
        totalSubmissions: stats.totalSubmissions ?? submissions.length,
        avgAttendanceDays: stats.avgAttendanceDays || 0,
        avgPerformance: stats.avgPerformance || 0,
        avgMockDriveScore: stats.avgMockDriveScore || 0,
        topLeetcodeStreak: stats.topLeetcodeStreak || 0,
        totalLeetcodeSolved: stats.totalLeetcodeSolved || 0,
      };
    }

    const totalStudents = scopedStudents.length;
    const activeCount = scopedActiveStudents.length;
    const offlineCount = Math.max(0, totalStudents - activeCount);
    const totalTasksCount = scopedTasks.length;

    const hasTaskAgg = scopedTasks.some(t => t.submissionCount !== undefined);
    const totalSubmissionsCount = hasTaskAgg
      ? scopedTasks.reduce((sum, t) => sum + (t.submissionCount || 0), 0)
      : scopedSubmissions.length;
    const completedReviews = hasTaskAgg
      ? scopedTasks.reduce((sum, t) => sum + (t.gradedCount || 0), 0)
      : scopedSubmissions.filter(s => s.status === 'graded').length;
    const pendingReviews = scopedTasks.some(t => t.pendingCount !== undefined)
      ? scopedTasks.reduce((sum, t) => sum + (t.pendingCount || 0), 0)
      : Math.max(0, totalSubmissionsCount - completedReviews);
    const resubmitReviews = scopedTasks.some(t => t.resubmitCount !== undefined)
      ? scopedTasks.reduce((sum, t) => sum + (t.resubmitCount || 0), 0)
      : scopedSubmissions.filter(s => s.status === 'resubmit').length;
    
    const avgAttendance = totalStudents > 0
      ? Math.round(scopedStudents.reduce((sum, s) => sum + (s.daysPresent || 0), 0) / totalStudents)
      : (currentBatchObj?.avgAttendanceDays || 0);
    
    const gradedStudents = scopedStudents.filter(s => (s.gradedCount || 0) > 0 || (s.avgGrade || 0) > 0);
    const avgPerf = gradedStudents.length > 0
      ? Math.round(gradedStudents.reduce((sum, s) => sum + (s.avgGrade || 0), 0) / gradedStudents.length)
      : (currentBatchObj?.avgGrade || 0);

    const attendedMockScores = scopedMockScores.filter(m => m.attended && m.percentage !== undefined);
    const avgMock = attendedMockScores.length > 0
      ? Math.round(attendedMockScores.reduce((sum, m) => sum + (m.percentage || 0), 0) / attendedMockScores.length)
      : 0;

    const topStreak = totalStudents > 0
      ? Math.max(...scopedStudents.map(s => s.leetcodeStreak || 0), 0)
      : 0;

    const totalLc = totalStudents > 0
      ? scopedStudents.reduce((sum, s) => sum + (s.totalLeetcodeSubmissions || s.leetcodeProblemsSolved || 0), 0)
      : 0;

    return {
      totalStudents,
      activeStudents: activeCount,
      offlineStudents: offlineCount,
      totalTasks: totalTasksCount,
      pendingReviews,
      completedReviews,
      resubmitReviews,
      totalSubmissions: totalSubmissionsCount,
      avgAttendanceDays: avgAttendance,
      avgPerformance: avgPerf,
      avgMockDriveScore: avgMock,
      topLeetcodeStreak: topStreak,
      totalLeetcodeSolved: totalLc,
    };
  }, [effectiveBatchFilter, stats, students, activeStudents, tasks, submissions, scopedStudents, scopedActiveStudents, scopedTasks, scopedSubmissions, scopedMockScores, currentBatchObj]);

  const studentClusterLookup = useMemo(() => {
    const map = new Map();
    (students || []).forEach(s => {
      if (s?._id && (s.clusterId || s.clusterName)) {
        map.set(s._id.toString(), {
          clusterId: s.clusterId || null,
          clusterName: s.clusterName || '',
          clusterColor: s.clusterColor || 'indigo'
        });
      }
    });
    return map;
  }, [students]);

  const scopedClusters = useMemo(() => {
    const list = clusters || [];
    if (!effectiveBatchFilter) return list;
    return list.filter(c => (c.batchId?._id || c.batchId)?.toString() === effectiveBatchFilter.toString());
  }, [clusters, effectiveBatchFilter]);

  // Filtered data helpers
  const filteredStudents = useMemo(() => {
    return students.filter(s => {
      const matchSearch = !searchTerm || (s.name || '').toLowerCase().includes(searchTerm.toLowerCase()) || (s.rollNumber || '').toLowerCase().includes(searchTerm.toLowerCase());
      const sBatchId = (s.batchId?._id || s.batchId)?.toString();
      const matchBatch = !effectiveBatchFilter || sBatchId === effectiveBatchFilter;
      const matchStatus = !statusFilter || (statusFilter === 'active' ? s.isActive : !s.isActive);
      const sClusterId = s.clusterId ? s.clusterId.toString() : null;
      const matchCluster = clusterFilter === 'all'
        ? true
        : clusterFilter === 'unassigned'
          ? (!sClusterId && !s.clusterName)
          : sClusterId === clusterFilter;
      return matchSearch && matchBatch && matchStatus && matchCluster;
    });
  }, [students, searchTerm, effectiveBatchFilter, statusFilter, clusterFilter]);

  const filteredSubmissions = useMemo(() => {
    return scopedSubmissions.filter(s => {
      const matchSearch = !searchTerm || (s.studentId?.name || '').toLowerCase().includes(searchTerm.toLowerCase()) || (s.taskId?.title || '').toLowerCase().includes(searchTerm.toLowerCase());
      const matchStatus = !statusFilter || s.status === statusFilter;
      return matchSearch && matchStatus;
    });
  }, [scopedSubmissions, searchTerm, statusFilter]);

  const handleLogin = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    const cleanCode = (passcode || '').trim().toUpperCase();
    if (!cleanCode) {
      setError('Please enter a passcode or PIN.');
      return;
    }
    setError('');
    setVerifyingPin(true);

    try {
      // 1. Check with backend PIN verification API
      const { data: verifyRes } = await axios.post('/public/monitor/verify-pin', { pin: cleanCode });
      if (verifyRes && verifyRes.valid) {
        setError('');
        setLoading(true);
        setPasscode(cleanCode);
        setIsAuthenticated(true);
        try {
          localStorage.setItem('ssms_monitor_auth', 'true');
          localStorage.setItem('ssms_monitor_passcode', cleanCode);
          if (verifyRes.panelName) {
            localStorage.setItem('ssms_monitor_panel_name', verifyRes.panelName);
          }
        } catch (err) {}
        return;
      }
      setError('Invalid passcode.');
    } catch (err) {
      // Fallback for hardcoded keys if offline or legacy
      if (PASSCODES.includes(cleanCode)) {
        setError('');
        setLoading(true);
        setPasscode(cleanCode);
        setIsAuthenticated(true);
        try {
          localStorage.setItem('ssms_monitor_auth', 'true');
          localStorage.setItem('ssms_monitor_passcode', cleanCode);
        } catch (e) {}
        return;
      }
      const msg = err.response?.data?.message || 'Invalid passcode.';
      setError(msg);
    } finally {
      setVerifyingPin(false);
    }
  };

  const handleLogout = () => {
    setIsAuthenticated(false);
    setPasscode('');
    setData(null);
    try {
      localStorage.removeItem('ssms_monitor_auth');
      localStorage.removeItem('ssms_monitor_passcode');
      localStorage.removeItem('ssms_monitor_panel_name');
    } catch (err) {
      console.error('Failed to clear monitor session:', err);
    }
  };

  const fetchData = async ({ forceFresh = false, silent = false } = {}) => {
    if (!data && !silent) {
      setLoading(true);
    }
    setSyncing(true);
    if (!silent) {
      setError('');
    }
    try {
      const activePin = (passcode || '').trim() || localStorage.getItem('ssms_monitor_passcode') || '';
      const params = new URLSearchParams();
      if (activePin) params.set('pin', activePin.toUpperCase());
      if (forceFresh) params.set('fresh', 'true');
      const queryStr = params.toString();
      const { data: d } = await axios.get(`/public/monitor${queryStr ? `?${queryStr}` : ''}`, {
        timeout: 25000,
        _skipOutagePopup: true
      });
      setData(d);
      setLastSyncedAt(d?.serverTimestamp ? new Date(d.serverTimestamp) : new Date());
      setError('');
    } catch (err) {
      if (!silent) {
        setError(err.response?.data?.message || 'Failed to sync monitoring data. Please try again.');
      }
    } finally {
      setLoading(false);
      setSyncing(false);
    }
  };

  // Check URL query param ?pin= on initial load
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const urlPin = params.get('pin');
    if (urlPin) {
      const cleanUrlPin = urlPin.trim().toUpperCase();
      setPasscode(cleanUrlPin);
      axios.post('/public/monitor/verify-pin', { pin: cleanUrlPin })
        .then((res) => {
          if (res.data?.valid) {
            setLoading(true);
            setIsAuthenticated(true);
            try {
              localStorage.setItem('ssms_monitor_auth', 'true');
              localStorage.setItem('ssms_monitor_passcode', cleanUrlPin);
              if (res.data.panelName) localStorage.setItem('ssms_monitor_panel_name', res.data.panelName);
            } catch (e) {}
          }
        })
        .catch(() => {});
    }
  }, []);

  useEffect(() => {
    if (!isAuthenticated) return;
    fetchData({ forceFresh: false, silent: false });

    // Real-time background sync every 20 seconds when tab is visible
    const pollId = setInterval(() => {
      if (typeof document === 'undefined' || !document.hidden) {
        fetchData({ forceFresh: false, silent: true });
      }
    }, 20000);

    // Tick live logged timers every 15 seconds for accurate Live Tracking display
    const tickId = setInterval(() => {
      setLiveTick(Date.now());
    }, 15000);

    const handleVisibilityRefresh = () => {
      if (typeof document !== 'undefined' && !document.hidden) {
        setTimeout(() => {
          fetchData({ forceFresh: true, silent: true });
        }, 800);
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityRefresh);

    return () => {
      clearInterval(pollId);
      clearInterval(tickId);
      document.removeEventListener('visibilitychange', handleVisibilityRefresh);
    };
  }, [isAuthenticated]);

  const openStudentProfile = async (rollNumber) => {
    if (!rollNumber) return;
    const normalizedRoll = String(rollNumber).trim().toUpperCase();
    activeProfileRollRef.current = normalizedRoll;
    setSelectedStudent(rollNumber);

    // 1. Instant hit from client cache (< 45s fresh)
    const cached = studentProfileCacheRef.current.get(normalizedRoll);
    if (cached && (Date.now() - cached.cachedAt) < 45000) {
      setStudentDetails(cached.data);
      setDetailsLoading(false);
      return;
    }

    // 2. Instant optimistic preview from already-loaded Monitoring Center data (avoids blank loading screen)
    const existingStudent = (students || []).find(
      s => (s.rollNumber || '').trim().toUpperCase() === normalizedRoll
    );
    if (existingStudent) {
      const studentMockDrives = (mockDriveScores || []).filter(sc => {
        const sid = sc.studentId?._id ? sc.studentId._id.toString() : sc.studentId?.toString();
        return sid && existingStudent._id && sid === existingStudent._id.toString();
      });

      setStudentDetails({
        profile: {
          name: existingStudent.name,
          email: existingStudent.email,
          phone: existingStudent.phone,
          profileImage: existingStudent.profileImage,
          github: existingStudent.github,
          linkedin: existingStudent.linkedin,
          portfolio: existingStudent.portfolio,
          leetcode: existingStudent.leetcode,
          hackerrank: existingStudent.hackerrank,
          leetcodeStreak: existingStudent.leetcodeStreak || 0,
          totalLeetcodeSubmissions: existingStudent.totalLeetcodeSubmissions || 0,
          clusterId: existingStudent.clusterId || null,
          clusterName: existingStudent.clusterName || '',
          clusterColor: existingStudent.clusterColor || 'indigo'
        },
        tasks: cached?.data?.tasks || [],
        quizzes: [],
        mockDrives: studentMockDrives,
        attendance: {
          daysPresent: existingStudent.daysPresent || 0,
          daysAbsent: existingStudent.daysAbsent || 0,
          totalSecondsLogged: existingStudent.totalSecondsLogged || 0
        },
        _tasksLoading: true
      });
      setDetailsLoading(false);
    } else {
      setStudentDetails(null);
      setDetailsLoading(true);
    }

    try {
      const { data: d } = await axios.get(`/public/verify/${encodeURIComponent(rollNumber)}`);
      studentProfileCacheRef.current.set(normalizedRoll, { data: d, cachedAt: Date.now() });
      if (activeProfileRollRef.current === normalizedRoll) {
        setStudentDetails(d);
      }
    } catch { /* silent */ }
    finally {
      if (activeProfileRollRef.current === normalizedRoll) {
        setDetailsLoading(false);
      }
    }
  };

  const exportToExcel = () => {
    if (!filteredStudents || filteredStudents.length === 0) return;
    
    const dataToExport = filteredStudents.map(student => {
      const batch = batches.find(b => student.batchId && b._id === student.batchId.toString());
      return {
        'Roll Number': student.rollNumber || 'N/A',
        'Student Name': student.name,
        'Email Address': student.email || 'N/A',
        'Phone Number': student.phone || 'N/A',
        'Batch': batch ? batch.batchName : 'N/A',
        'Cluster': student.clusterName || 'Unassigned',
        'Status': student.isActive ? 'Active' : 'Offline',
        'Attendance (Days Present)': student.daysPresent || 0,
        'Total Logged Time': formatTime(student.totalSeconds),
        'Avg Assignment Grade (%)': `${student.avgGrade || 0}%`,
        'LeetCode Streak (Days)': student.leetcodeStreak || 0,
        'LeetCode Solved': student.totalLeetcodeSubmissions || 0,
        'LeetCode Score': (student.leetcodeStreak || 0) * 10,
        'Mock Drive Total Marks': student.totalMockDriveScore || 0,
        'Overall Score': student.overallScore || 0
      };
    });
    
    const worksheet = XLSX.utils.json_to_sheet(dataToExport);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Student_Monitoring_Report");
    XLSX.writeFile(workbook, `Student_Monitoring_Report_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  // ─── LOGIN SCREEN ────────────────────────────────────────
  if (!isAuthenticated) {
    return (
      <div className={`min-h-screen bg-slate-900 flex items-center justify-center p-4 font-sans relative ${theme === 'light' ? 'verify-panel' : theme === 'orange' ? 'verify-panel-orange' : ''}`}>
        {theme === 'light' && <style>{VERIFY_LIGHT_CSS}</style>}
        {theme === 'orange' && <style>{VERIFY_ORANGE_CSS}</style>}
        <div className="absolute top-5 right-5 flex items-center gap-2">
          <button
            onClick={cycleTheme}
            className="px-3 py-2 rounded-2xl bg-slate-800 text-slate-300 hover:text-white border border-slate-700 shadow-md text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5"
            title={`Current theme: ${theme.toUpperCase()} (Click to toggle Light / Orange / Dark)`}
          >
            {theme === 'light' ? <span className="flex items-center gap-1 text-amber-500"><Sun size={14} /> Light</span> : theme === 'orange' ? <span className="text-orange-400">🍊 Orange</span> : <span className="flex items-center gap-1 text-indigo-400"><Moon size={14} /> Dark</span>}
          </button>
        </div>
        <div className="max-w-md w-full bg-slate-800 rounded-3xl p-8 border border-slate-700 shadow-2xl">
          <div className="w-16 h-16 bg-indigo-500/20 text-indigo-400 rounded-2xl flex items-center justify-center mx-auto mb-6"><ShieldCheck size={32} /></div>
          <h1 className="text-2xl font-bold text-white text-center mb-1">Monitoring Center</h1>
          <p className="text-slate-400 text-center text-sm mb-8">Read-only command center for training managers, HR, and program coordinators.</p>
          <form onSubmit={handleLogin} className="space-y-4">
            <div className="relative">
              <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500" size={20} />
              <input type="text" value={passcode} onChange={(e) => setPasscode(e.target.value)} placeholder="Enter Passcode or PIN..." className="w-full bg-slate-900 border border-slate-700 text-white rounded-xl py-3 pl-12 pr-4 focus:outline-none focus:border-indigo-500 transition-colors uppercase font-mono tracking-wider" required />
            </div>
            {error && <p className="text-rose-500 text-sm font-medium">{error}</p>}
            <button 
              type="submit" 
              disabled={verifyingPin} 
              className="w-full bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-bold py-3 px-4 rounded-xl transition-colors cursor-pointer flex items-center justify-center gap-2"
            >
              {verifyingPin && <Loader2 size={16} className="animate-spin" />}
              <span>{verifyingPin ? 'Verifying PIN...' : 'Access Monitoring Center'}</span>
            </button>
          </form>
        </div>
      </div>
    );
  }

  if (error && !data && !loading) {
    return (
      <div className={`min-h-screen bg-slate-900 flex flex-col items-center justify-center p-6 ${theme === 'light' ? 'verify-panel' : theme === 'orange' ? 'verify-panel-orange' : ''}`}>
        {theme === 'light' && <style>{VERIFY_LIGHT_CSS}</style>}
        {theme === 'orange' && <style>{VERIFY_ORANGE_CSS}</style>}
        <div className="max-w-md w-full bg-slate-800 border border-slate-700 rounded-2xl p-6 text-center space-y-4 shadow-xl">
          <AlertTriangle size={36} className="mx-auto text-rose-500" />
          <h2 className="text-lg font-bold text-white">Unable to Load Monitoring Data</h2>
          <p className="text-sm text-slate-400">{error}</p>
          <div className="flex items-center justify-center gap-3 pt-2">
            <button onClick={() => fetchData({ forceFresh: true })} className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold flex items-center gap-2 cursor-pointer">
              <RefreshCw size={14} /> Retry
            </button>
            <button onClick={handleLogout} className="px-4 py-2 rounded-xl bg-slate-700 text-slate-300 text-sm font-bold cursor-pointer">
              Back to PIN
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (loading || !data) {
    return (
      <div className={`min-h-screen bg-slate-900 flex flex-col items-center justify-center p-8 relative ${theme === 'light' ? 'verify-panel' : theme === 'orange' ? 'verify-panel-orange' : ''}`}>
        {theme === 'light' && <style>{VERIFY_LIGHT_CSS}</style>}
        {theme === 'orange' && <style>{VERIFY_ORANGE_CSS}</style>}
        <div className="absolute top-8 z-10 flex items-center gap-2 bg-indigo-600/20 text-indigo-400 px-4 py-2 rounded-full border border-indigo-500/30 animate-pulse">
          <Loader2 size={16} className="animate-spin" /><span className="text-sm font-bold">Connecting to Live Systems & Syncing Data...</span>
        </div>
        <div className="w-full max-w-7xl mt-12 opacity-50"><SkeletonLoader type="admin-dashboard" /></div>
      </div>
    );
  }


  const renderLeavesModule = () => {
    return (
      <div className="space-y-6">
        <div className="flex flex-col xl:flex-row gap-4 items-start xl:items-center justify-between">
          <div>
            <h2 className="text-xl font-bold text-white">Leave Requests</h2>
            <p className="text-sm text-slate-400">View and track student leave applications and letters.</p>
          </div>
          <div className="flex flex-wrap gap-2 w-full xl:w-auto">
            <div className="relative flex-1 sm:flex-none sm:w-48">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" size={14} />
              <input type="text" placeholder="Search student or reason..." className="w-full bg-slate-800 border border-slate-700 text-sm text-white rounded-lg py-2 pl-9 pr-3 focus:outline-none focus:border-indigo-500" value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} />
            </div>
            <select className="bg-slate-800 border border-slate-700 text-sm text-white rounded-lg py-2 px-3 focus:outline-none focus:border-indigo-500" value={effectiveBatchFilter} onChange={(e) => setBatchFilter(e.target.value)}>
              {batches.length > 1 && <option value="">All Batches</option>}
              {batches.map(b => <option key={b._id} value={b._id}>{b.batchName}</option>)}
            </select>
            <select className="bg-slate-800 border border-slate-700 text-sm text-white rounded-lg py-2 px-3 focus:outline-none focus:border-indigo-500" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">All Statuses</option>
              <option value="pending">Pending</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          {leaves && leaves
            .filter(leave => {
              const studentName = leave.studentId?.name || '';
              const studentRoll = leave.studentId?.rollNumber || '';
              const reasonText = leave.reason || '';
              const matchesSearch = studentName.toLowerCase().includes(searchTerm.toLowerCase()) || studentRoll.toLowerCase().includes(searchTerm.toLowerCase()) || reasonText.toLowerCase().includes(searchTerm.toLowerCase());
              
              const student = students.find(s => s._id === (leave.studentId?._id || leave.studentId)?.toString());
              const bId = student?.batchId || leave.studentId?.batch;
              const bIdStr = bId?._id || bId;
              const matchesBatch = !batchFilter || (bIdStr && bIdStr.toString() === batchFilter);
              const matchesStatus = !statusFilter || leave.status === statusFilter;
              return matchesSearch && matchesBatch && matchesStatus;
            })
            .map(leave => {
              const student = students.find(s => s._id === (leave.studentId?._id || leave.studentId)?.toString());
              const studentBatch = batches.find(b => {
                const bId = student?.batchId || leave.studentId?.batch;
                const bIdStr = bId?._id || bId;
                return bIdStr && b._id === bIdStr.toString();
              });
              
              return (
                <div key={leave._id} className="bg-slate-800 border border-slate-700 rounded-2xl p-6 relative overflow-hidden flex flex-col group hover:border-slate-600 transition-colors">
                  <div className={`absolute top-0 left-0 w-full h-1 ${leave.status === 'pending' ? 'bg-amber-500' : leave.status === 'approved' ? 'bg-emerald-500' : 'bg-rose-500'}`} />
                  <div className="flex flex-col h-full gap-4">
                    <div className="flex items-center gap-4">
                      <div className="w-10 h-10 rounded-full bg-slate-700 text-indigo-400 flex items-center justify-center font-bold text-sm shrink-0 border border-slate-600">
                        {leave.studentId?.name?.charAt(0) || '?'}
                      </div>
                      <div className="min-w-0 flex-1">
                        <h3 className="font-extrabold text-[15px] text-white leading-tight truncate">{leave.studentId?.name || 'Unknown Student'}</h3>
                        <p className="text-xs text-slate-400 font-mono mt-0.5 truncate">{leave.studentId?.rollNumber} • {studentBatch ? studentBatch.batchName : 'N/A'}</p>
                      </div>
                      <div className={`px-2.5 py-1 rounded-full font-bold flex items-center gap-1.5 text-[10px] border tracking-wider uppercase ${
                        leave.status === 'approved' ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' :
                        leave.status === 'rejected' ? 'bg-rose-500/10 text-rose-400 border-rose-500/20' :
                        'bg-amber-500/10 text-amber-400 border-amber-500/20'
                      }`}>
                        {leave.status === 'approved' ? <CheckCircle size={12} /> : leave.status === 'rejected' ? <XCircle size={12} /> : <Clock size={12} />}
                        {leave.status}
                      </div>
                    </div>

                    <div className="flex flex-col flex-1">
                      <div className="mb-3">
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 text-[10px] font-bold uppercase tracking-wider">
                          <Calendar size={12} />
                          {leave.leaveType === 'multiple_days' ? `${leave.startDate} to ${leave.endDate}` :
                           leave.leaveType === 'hours' ? `${leave.startDate} (${leave.startTime} - ${leave.endTime})` :
                           leave.startDate}
                        </span>
                      </div>
                      
                      <div className="bg-slate-900/60 p-4 rounded-xl border border-slate-700/50 flex-1">
                        <span className="block text-[9px] font-bold text-slate-500 uppercase tracking-wider mb-1">Reason for leave</span>
                        <p className="text-slate-300 text-sm leading-relaxed mb-3">{leave.reason}</p>
                        
                        {leave.attachmentUrl && (
                          <button
                            type="button"
                            onClick={() => setPreviewLeaveLetter({
                              url: leave.attachmentUrl,
                              title: `Leave Letter — ${leave.studentId?.name || 'Student'}`
                            })}
                            className="inline-flex items-center gap-1.5 text-[11px] font-bold text-indigo-400 bg-indigo-500/10 border border-indigo-500/20 px-3 py-1.5 rounded-lg hover:bg-indigo-500/20 transition-all cursor-pointer"
                          >
                            <FileText size={12} /> View Attached Letter (PDF)
                          </button>
                        )}
                      </div>

                      {leave.adminResponse && (
                        <div className="mt-3 bg-slate-900/40 p-4 rounded-xl border border-slate-700/30">
                          <span className="block text-[9px] font-bold text-slate-500 uppercase tracking-wider mb-1">Response</span>
                          <p className="text-slate-300 text-sm leading-relaxed font-semibold">{leave.adminResponse}</p>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center justify-between text-[10px] text-slate-500 border-t border-slate-700/50 pt-3 mt-1">
                      <span className="flex items-center gap-1"><Clock size={11} /> Applied: {new Date(leave.createdAt).toLocaleDateString()}</span>
                    </div>
                  </div>
                </div>
              );
            })}
        </div>
      </div>
    );
  };

  const fetchMonitorFullReport = async (rep) => {
    if (!rep?._id || Array.isArray(rep?.dataSnapshot?.tasks?.details)) return rep;
    try {
      const activePin = (passcode || '').trim() || localStorage.getItem('ssms_monitor_passcode') || '';
      const q = activePin ? `?pin=${encodeURIComponent(activePin.toUpperCase())}` : '';
      const { data: fullRep } = await axios.get(`/public/reports/${rep._id}${q}`);
      return fullRep?._id ? fullRep : rep;
    } catch {
      return rep;
    }
  };

  const handleOpenMonitorReport = async (rep) => {
    setActiveMonitorReport(rep);
    const fullRep = await fetchMonitorFullReport(rep);
    if (fullRep?._id) {
      setActiveMonitorReport(curr => (curr?._id === fullRep._id ? fullRep : curr));
    }
  };

  const handleExportMonitorSinglePDF = async (rep) => {
    const fullRep = await fetchMonitorFullReport(rep);
    exportStudentReportPDF(fullRep);
  };

  const renderReportsModule = () => {
    const filteredReports = (reports || []).filter(r => {
      const bId = (r.batchId?._id || r.batchId)?.toString();
      if (effectiveBatchFilter && bId !== effectiveBatchFilter) return false;
      if (reportTypeFilter !== 'all' && r.reportType !== reportTypeFilter) return false;
      if (reportStatusFilter !== 'all' && r.status !== reportStatusFilter) return false;
      if (searchTerm.trim()) {
        const q = searchTerm.trim().toLowerCase();
        const name = (r.studentId?.name || r.dataSnapshot?.student?.name || '').toLowerCase();
        const roll = (r.studentId?.rollNumber || r.dataSnapshot?.student?.rollNumber || '').toLowerCase();
        if (!name.includes(q) && !roll.includes(q)) return false;
      }
      return true;
    });

    const scopedReports = sortStudentReports(filteredReports, reportSortConfig);

    const totalCount = scopedReports.length;
    const releasedCount = scopedReports.filter(r => r.status === 'released').length;
    const generatedPendingCount = scopedReports.filter(r => r.status !== 'released').length;
    const avgScore = totalCount > 0
      ? Number((scopedReports.reduce((sum, r) => sum + (r.dataSnapshot?.consistency?.overallScore || 0), 0) / totalCount).toFixed(1))
      : 0;
    const avgAttendance = totalCount > 0
      ? Number((scopedReports.reduce((sum, r) => sum + (r.dataSnapshot?.attendance?.attendancePercentage || 0), 0) / totalCount).toFixed(1))
      : 0;

    const currentScopeName = batches.find(b => (b._id?._id || b._id)?.toString() === effectiveBatchFilter)?.batchName || 'All Batches';

    return (
      <div className="space-y-6">
        <div className="flex flex-col xl:flex-row gap-4 items-start xl:items-center justify-between">
          <div>
            <h2 className="text-xl font-bold text-white flex items-center gap-2">
              <FileBarChart2 className="text-indigo-400" size={20} /> Student Performance Reports
            </h2>
            <p className="text-sm text-slate-400">Live view of generated and released student reports (Weekly, Monthly &amp; Cumulative).</p>
          </div>
          <div className="flex flex-wrap gap-2 w-full xl:w-auto">
            <div className="relative flex-1 sm:flex-none sm:w-52">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" size={14} />
              <input
                type="text"
                placeholder="Search name or roll..."
                className="w-full bg-slate-800 border border-slate-700 text-sm text-white rounded-lg py-2 pl-9 pr-3 focus:outline-none focus:border-indigo-500"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
            <select
              className="bg-slate-800 border border-slate-700 text-sm text-white rounded-lg py-2 px-3 focus:outline-none focus:border-indigo-500"
              value={reportTypeFilter}
              onChange={(e) => setReportTypeFilter(e.target.value)}
            >
              <option value="all">All Types</option>
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
              <option value="cumulative">Overall Cumulative</option>
            </select>
            <select
              className="bg-slate-800 border border-slate-700 text-sm text-white rounded-lg py-2 px-3 focus:outline-none focus:border-indigo-500"
              value={reportStatusFilter}
              onChange={(e) => setReportStatusFilter(e.target.value)}
            >
              <option value="all">All Statuses</option>
              <option value="generated">Generated (Pending Release)</option>
              <option value="in_review">In Review</option>
              <option value="released">Released</option>
            </select>
            {reportSortConfig.key && (
              <button
                onClick={() => setReportSortConfig({ key: '', direction: 'asc' })}
                className="px-3 py-2 bg-indigo-500/20 border border-indigo-500/30 text-xs font-bold text-indigo-300 rounded-lg cursor-pointer"
              >
                Reset Sort ({reportSortConfig.key} {reportSortConfig.direction === 'asc' ? '↑' : '↓'})
              </button>
            )}
            {scopedReports.length > 0 && (
              <>
                <button
                  onClick={() => exportBatchSummaryPDF(currentScopeName, reportTypeFilter === 'all' ? 'performance' : reportTypeFilter, scopedReports, { totalReports: totalCount, releasedCount, avgAttendancePct: avgAttendance, avgConsistencyScore: avgScore })}
                  className="px-3 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-slate-200 rounded-lg flex items-center gap-1.5 cursor-pointer"
                >
                  <FileText size={14} /> Batch PDF
                </button>
                <button
                  onClick={() => exportBatchReportsExcel(currentScopeName, reportTypeFilter === 'all' ? 'performance' : reportTypeFilter, scopedReports, 'xlsx')}
                  className="px-3 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-slate-200 rounded-lg flex items-center gap-1.5 cursor-pointer"
                >
                  <FileSpreadsheet size={14} /> Excel
                </button>
              </>
            )}
          </div>
        </div>

        {/* Summary KPI Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {[
            { label: 'Total Reports', val: totalCount, color: 'text-white' },
            { label: 'Generated (Pending)', val: generatedPendingCount, color: 'text-amber-400' },
            { label: 'Released', val: releasedCount, color: 'text-emerald-400' },
            { label: 'Avg Attendance', val: `${avgAttendance}%`, color: 'text-cyan-400' },
            { label: 'Avg Consistency', val: `${avgScore}%`, color: 'text-indigo-400' }
          ].map((k, idx) => (
            <div key={idx} className="bg-slate-800 border border-slate-700 rounded-2xl p-4">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{k.label}</p>
              <p className={`text-2xl font-black mt-1 ${k.color}`}>{k.val}</p>
            </div>
          ))}
        </div>

        {/* Reports Table */}
        <div className="bg-slate-800 border border-slate-700 rounded-2xl overflow-hidden shadow-lg">
          {scopedReports.length === 0 ? (
            <div className="p-12 text-center text-slate-400 text-sm">
              No student reports generated yet matching the active scope and filters.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left whitespace-nowrap text-xs">
                <thead>
                  <tr className="bg-slate-900 text-[10px] uppercase tracking-wider text-slate-500 font-bold border-b border-slate-700">
                    <th className="py-3 px-3 text-center w-12">S.No.</th>
                    {[
                      { key: 'student', label: 'Student', align: 'text-left' },
                      { key: 'batchType', label: 'Batch / Type', align: 'text-left' },
                      { key: 'period', label: 'Period', align: 'text-left' },
                      { key: 'attendance', label: 'Attendance', align: 'text-center' },
                      { key: 'tasks', label: 'Tasks', align: 'text-center' },
                      { key: 'grade', label: 'Grade', align: 'text-center' },
                      { key: 'hours', label: 'OS / WFH', align: 'text-center' },
                      { key: 'leetcode', label: 'LeetCode', align: 'text-center' },
                      { key: 'score', label: 'Score', align: 'text-center' },
                      { key: 'status', label: 'Status', align: 'text-center' }
                    ].map(col => {
                      const isActive = reportSortConfig.key === col.key;
                      return (
                        <th
                          key={col.key}
                          onClick={() => setReportSortConfig(prev => getNextSortConfig(prev, col.key))}
                          className={`py-3 px-4 cursor-pointer select-none hover:text-indigo-400 transition-colors ${col.align}`}
                          title={`Sort by ${col.label}`}
                        >
                          <span className={`inline-flex items-center gap-1 ${col.align === 'text-center' ? 'justify-center' : ''}`}>
                            {col.label}
                            {isActive ? (
                              reportSortConfig.direction === 'asc'
                                ? <ArrowUp size={11} className="text-indigo-400 shrink-0" />
                                : <ArrowDown size={11} className="text-indigo-400 shrink-0" />
                            ) : (
                              <ArrowUpDown size={11} className="opacity-45 shrink-0" />
                            )}
                          </span>
                        </th>
                      );
                    })}
                    <th className="py-3 px-4 text-right">View / Export</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-700/50">
                  {scopedReports.map((r, idx) => {
                    const s = r.dataSnapshot || {};
                    const stName = r.studentId?.name || s.student?.name || 'Student';
                    const stRoll = r.studentId?.rollNumber || s.student?.rollNumber || '';
                    const bName = r.batchId?.batchName || s.batch?.batchName || 'Batch';
                    return (
                      <tr key={r._id} className="hover:bg-slate-700/20 transition-colors">
                        <td className="py-3 px-3 text-center font-mono font-bold text-slate-400">
                          {idx + 1}
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <p className="font-bold text-white text-sm">{stName}</p>
                            {(() => {
                              const rSid = (r.studentId?._id || r.studentId)?.toString();
                              const cMeta = rSid ? studentClusterLookup.get(rSid) : null;
                              const cName = r.clusterNameSnapshot || s.student?.clusterName || cMeta?.clusterName;
                              return cName ? <ClusterBadge name={cName} color={cMeta?.clusterColor || 'indigo'} size="xs" /> : null;
                            })()}
                          </div>
                          <p className="text-[10px] text-slate-400 font-mono">{stRoll}</p>
                        </td>
                        <td className="py-3 px-4">
                          <p className="text-slate-300 font-medium">{bName}</p>
                          <span className="inline-block mt-0.5 px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-400 text-[10px] font-bold uppercase">
                            {r.reportType} • v{r.version || 1}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-slate-300">
                          {r.startDate} → {r.endDate}
                        </td>
                        <td className="py-3 px-4 text-center font-bold text-white">
                          {s.attendance?.attendancePercentage ?? 0}%
                        </td>
                        <td className="py-3 px-4 text-center text-slate-300">
                          {s.tasks?.completed ?? 0}/{s.tasks?.assigned ?? 0}
                        </td>
                        <td className="py-3 px-4 text-center font-bold text-slate-200">
                          {s.grades?.evaluatedAvailable ? `${s.grades.averagePercentage}%` : 'Not Eval'}
                        </td>
                        <td className="py-3 px-4 text-center text-slate-300">
                          {s.workingHours?.onsite?.totalHours ?? 0}h / {s.workingHours?.wfh?.totalHours ?? 0}h
                        </td>
                        <td className="py-3 px-4 text-center text-slate-300">
                          {s.leetcode?.totalSolved ?? 0}/{s.leetcode?.totalAssigned ?? 0}
                        </td>
                        <td className="py-3 px-4 text-center font-black text-indigo-400 text-sm">
                          {s.consistency?.overallScore ?? 0}%
                        </td>
                        <td className="py-3 px-4 text-center">
                          <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase border ${
                            r.status === 'released'
                              ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                              : 'bg-amber-500/15 text-amber-400 border-amber-500/30'
                          }`}>
                            {r.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              onClick={() => handleOpenMonitorReport(r)}
                              className="px-2.5 py-1 rounded-lg bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-300 font-bold border border-indigo-500/30 cursor-pointer inline-flex items-center gap-1"
                            >
                              <Eye size={12} /> View
                            </button>
                            <button
                              onClick={() => handleExportMonitorSinglePDF(r)}
                              className="p-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-200 cursor-pointer"
                              title="Download PDF"
                            >
                              <Download size={12} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    );
  };

  const renderEnrollmentsModule = () => {
    return (
      <div className="space-y-6">
        <div className="flex flex-col xl:flex-row gap-4 items-start xl:items-center justify-between">
          <div>
            <h2 className="text-xl font-bold text-white">Join Requests</h2>
            <p className="text-sm text-slate-400">View and track student batch enrollment join requests.</p>
          </div>
          <div className="flex flex-wrap gap-2 w-full xl:w-auto">
            <div className="relative flex-1 sm:flex-none sm:w-48">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" size={14} />
              <input type="text" placeholder="Search student name..." className="w-full bg-slate-800 border border-slate-700 text-sm text-white rounded-lg py-2 pl-9 pr-3 focus:outline-none focus:border-indigo-500" value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} />
            </div>
            <select className="bg-slate-800 border border-slate-700 text-sm text-white rounded-lg py-2 px-3 focus:outline-none focus:border-indigo-500" value={effectiveBatchFilter} onChange={(e) => setBatchFilter(e.target.value)}>
              {batches.length > 1 && <option value="">All Batches</option>}
              {batches.map(b => <option key={b._id} value={b._id}>{b.batchName}</option>)}
            </select>
            <select className="bg-slate-800 border border-slate-700 text-sm text-white rounded-lg py-2 px-3 focus:outline-none focus:border-indigo-500" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">All Statuses</option>
              <option value="pending">Pending</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
            </select>
          </div>
        </div>

        <div className="bg-slate-800 border border-slate-700 rounded-2xl overflow-hidden shadow-lg">
          <div className="overflow-x-auto">
            <table className="w-full text-left whitespace-nowrap text-sm">
              <thead>
                <tr className="bg-slate-900 text-xs uppercase tracking-wider text-slate-500 font-bold border-b border-slate-700">
                  <th className="py-3.5 px-4">Student</th>
                  <th className="py-3.5 px-4">Requested Batch</th>
                  <th className="py-3.5 px-4 text-center">Request Date</th>
                  <th className="py-3.5 px-4 text-center">Status</th>
                </tr>
              </thead>
              <tbody>
                {enrollments && enrollments
                  .filter(req => {
                    const studentName = req.studentId?.name || '';
                    const studentEmail = req.studentId?.email || '';
                    const batchName = req.batchId?.batchName || '';
                    const matchesSearch = studentName.toLowerCase().includes(searchTerm.toLowerCase()) || studentEmail.toLowerCase().includes(searchTerm.toLowerCase()) || batchName.toLowerCase().includes(searchTerm.toLowerCase());
                    const matchesBatch = !batchFilter || (req.batchId?._id || req.batchId)?.toString() === batchFilter;
                    const matchesStatus = !statusFilter || req.status === statusFilter;
                    return matchesSearch && matchesBatch && matchesStatus;
                  })
                  .length === 0 ? (
                    <tr>
                      <td colSpan="4" className="text-center text-slate-500 py-12">No join requests match the selected filters.</td>
                    </tr>
                  ) : (
                    enrollments
                      .filter(req => {
                        const studentName = req.studentId?.name || '';
                        const studentEmail = req.studentId?.email || '';
                        const batchName = req.batchId?.batchName || '';
                        const matchesSearch = studentName.toLowerCase().includes(searchTerm.toLowerCase()) || studentEmail.toLowerCase().includes(searchTerm.toLowerCase()) || batchName.toLowerCase().includes(searchTerm.toLowerCase());
                        const matchesBatch = !batchFilter || (req.batchId?._id || req.batchId)?.toString() === batchFilter;
                        const matchesStatus = !statusFilter || req.status === statusFilter;
                        return matchesSearch && matchesBatch && matchesStatus;
                      })
                      .map((req, idx) => (
                        <tr key={req._id || idx} className="border-t border-slate-700/50 hover:bg-slate-700/20 transition-colors">
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-3">
                              <div className="w-8 h-8 rounded-full bg-slate-700 text-indigo-400 flex items-center justify-center font-bold text-sm shrink-0 border border-slate-600">
                                {req.studentId?.name?.charAt(0) || '?'}
                              </div>
                              <div>
                                <p className="text-sm font-bold text-white leading-tight">{req.studentId?.name || 'Unknown student'}</p>
                                <p className="text-[10px] text-slate-400 font-mono">{req.studentId?.email || 'N/A'}</p>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <span className="px-3 py-1 bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 rounded-full text-xs font-bold">
                              {req.batchId?.batchName || 'Unknown Batch'}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-center text-xs text-slate-400 font-medium">
                            {new Date(req.createdAt).toLocaleString()}
                          </td>
                          <td className="py-3 px-4 text-center">
                            <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider border ${
                              req.status === 'approved' ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' :
                              req.status === 'rejected' ? 'bg-rose-500/10 text-rose-400 border-rose-500/20' :
                              'bg-amber-500/10 text-amber-400 border-amber-500/20'
                            }`}>
                              {req.status}
                            </span>
                          </td>
                        </tr>
                      ))
                  )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  };

  const exportMockResultsToExcel = () => {
    if (isCombinedAllDrivesView) {
      if (!combinedMockSummary.rows || combinedMockSummary.rows.length === 0) return;
      const dataToExport = combinedMockSummary.rows.map(entry => {
        const batch = batches.find(b => {
          const studentBatch = entry.studentId?.batchId;
          const bIdStr = studentBatch && studentBatch._id ? studentBatch._id.toString() : studentBatch?.toString();
          return bIdStr && b._id === bIdStr;
        });
        const row = {
          'Rank': entry.rank,
          'Roll Number': entry.studentId?.rollNumber || 'N/A',
          'Student Name': entry.studentId?.name || 'N/A',
          'Batch': batch ? batch.batchName : 'N/A',
          'Tests Attended': `${entry.attendedCount}/${entry.drivesCount}`
        };
        uniqueMockDrives.forEach(d => {
          const sc = entry.scoresByDriveId[d._id.toString()];
          row[`${d.title} (${d.maxMarks || 0})`] = sc
            ? (sc.attended ? `${formatScore(sc.totalMarks)}/${d.maxMarks || 0} (${formatScore(sc.percentage)}%)` : 'Absent')
            : 'N/A';
        });
        row['Combined Total'] = `${formatScore(entry.combinedTotalMarks)}/${entry.combinedMaxMarks}`;
        row['Overall %'] = `${formatScore(entry.overallPercentage)}%`;
        row['Status'] = entry.attended ? 'Attended' : 'Absent';
        return row;
      });
      const worksheet = XLSX.utils.json_to_sheet(dataToExport);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Combined_Mock_Results');
      XLSX.writeFile(workbook, `Combined_Mock_Test_Results_${new Date().toISOString().split('T')[0]}.xlsx`);
      return;
    }

    if (!rankedScores || rankedScores.length === 0) return;
    const hasDynamic = dynamicMockRoundHeaders.length > 0;

    const dataToExport = rankedScores.map(score => {
      const batch = batches.find(b => {
        const studentBatch = score.studentId?.batchId;
        const bIdStr = studentBatch && studentBatch._id ? studentBatch._id.toString() : studentBatch?.toString();
        return bIdStr && b._id === bIdStr;
      });

      const row = {
        'Rank': score.attended ? score.rank : '-',
        'Roll Number': score.studentId?.rollNumber || 'N/A',
        'Student Name': score.studentId?.name || 'N/A',
        'Batch': batch ? batch.batchName : 'N/A',
        'Mock Test Title': score.mockDriveId?.title || 'N/A',
        'Test Category': score.mockDriveId?.testType || 'Mock Drive',
        'Attendance': score.attended ? 'Attended' : 'Absent'
      };

      if (hasDynamic) {
        dynamicMockRoundHeaders.forEach(h => {
          const item = (score.roundScores || []).find(r => r.name === h);
          row[h] = score.attended ? (item !== undefined && item.score !== undefined ? item.score : '-') : 0;
        });
      } else {
        row['MCQ Score'] = score.attended ? (score.mcq ?? 0) : 0;
        row['Coding Score'] = score.attended ? (score.coding ?? 0) : 0;
        row['Tech HR Score'] = score.attended ? (score.techHr ?? 0) : 0;
        row['HR Score'] = score.attended ? (score.hr ?? 0) : 0;
      }

      row['Total Marks'] = score.attended ? score.totalMarks : 0;
      row['Max Marks'] = score.mockDriveId?.maxMarks || 749;
      row['Percentage'] = score.attended ? `${score.percentage}%` : '0%';
      row['Grade'] = score.attended ? score.grade : 'Fail';
      row['Date'] = score.mockDriveId?.date ? new Date(score.mockDriveId.date).toLocaleDateString() : 'N/A';
      return row;
    });

    const worksheet = XLSX.utils.json_to_sheet(dataToExport);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Mock_Test_Wise_Results");
    XLSX.writeFile(workbook, `Mock_Test_Wise_Results_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  const renderMockDrivesModule = () => {
    const totalDrives = uniqueMockDrives.length;
    const totalRegistered = isCombinedAllDrivesView ? combinedMockSummary.totalStudents : rankedScores.length;
    const totalAttended = isCombinedAllDrivesView
      ? combinedMockSummary.totalAttended
      : rankedScores.filter(s => s.attended).length;
    const attendedScores = rankedScores.filter(s => s.attended && s.percentage !== undefined);
    const avgPercentage = isCombinedAllDrivesView
      ? combinedMockSummary.avgPercentage
      : (attendedScores.length > 0
          ? Math.round(attendedScores.reduce((sum, s) => sum + s.percentage, 0) / attendedScores.length)
          : 0);
    const hasDynamicRounds = dynamicMockRoundHeaders.length > 0;

    return (
      <div className="space-y-3">
        <div className="flex flex-col lg:flex-row gap-2 items-start lg:items-center justify-between">
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-white leading-tight truncate">Mock Test Wise Results</h2>
            <p className="text-[11px] text-slate-400 truncate">Weekly placement mock drive performances.</p>
          </div>
          <div className="flex flex-wrap xl:flex-nowrap items-center gap-1.5 w-full lg:w-auto shrink-0">
            <button onClick={exportMockResultsToExcel} className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg py-1.5 px-2.5 transition-colors flex items-center gap-1.5 shadow-sm shrink-0">
              <FileText size={14} /> Export
            </button>
            <div className="relative flex-1 sm:flex-none sm:w-36">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500" size={13} />
              <input type="text" placeholder="Search student..." className="w-full bg-slate-800 border border-slate-700 text-xs text-white rounded-lg py-1.5 pl-8 pr-2.5 focus:outline-none focus:border-indigo-500" value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} />
            </div>
            <select className="bg-slate-800 border border-slate-700 text-xs text-white rounded-lg py-1.5 px-2.5 focus:outline-none focus:border-indigo-500 max-w-[155px] truncate" value={effectiveMockBatchFilter} onChange={(e) => setMockBatchFilter(e.target.value)}>
              {batches.length > 1 && <option value="">All Batches</option>}
              {batches.map(b => <option key={b._id} value={b._id}>{b.batchName}</option>)}
            </select>
            <select className="bg-slate-800 border border-slate-700 text-xs text-white rounded-lg py-1.5 px-2.5 focus:outline-none focus:border-indigo-500 max-w-[140px] truncate" value={mockDriveFilter} onChange={(e) => setMockDriveFilter(e.target.value)}>
              <option value="">All Mock Drives</option>
              {uniqueMockDrives.map(d => <option key={d._id} value={d._id}>{d.title}</option>)}
            </select>
            <select className="bg-slate-800 border border-slate-700 text-xs text-white rounded-lg py-1.5 px-2.5 focus:outline-none focus:border-indigo-500 shrink-0" value={mockStatusFilter} onChange={(e) => setMockStatusFilter(e.target.value)}>
              <option value="">All Statuses</option>
              <option value="attended">Attended</option>
              <option value="absent">Absent</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
          {[
            { label: 'Mock Test Drives', value: totalDrives, color: 'purple' },
            { label: 'Total Registered', value: totalRegistered, color: 'indigo' },
            { label: 'Total Attended', value: totalAttended, color: 'emerald' },
            { label: 'Average Score', value: `${avgPercentage}%`, color: 'amber' },
          ].map((stat, i) => (
            <div key={i} className="bg-slate-800 border border-slate-700 rounded-xl px-3.5 py-2 flex items-center justify-between hover:border-slate-600 transition-colors">
              <p className="text-slate-400 font-bold text-[10px] uppercase tracking-wider">{stat.label}</p>
              <p className={`text-lg font-black text-${stat.color}-400 leading-none`}>{stat.value}</p>
            </div>
          ))}
        </div>

        <div className="bg-slate-800 border border-slate-700 rounded-2xl overflow-hidden shadow-lg">
          <div className="overflow-x-auto">
            {isCombinedAllDrivesView ? (
              <table className="w-full text-left whitespace-nowrap text-sm">
                <thead>
                  <tr className="bg-slate-900 text-[11px] uppercase tracking-wider text-slate-500 font-bold border-b border-slate-700">
                    <th className="py-3 px-2.5 text-center">Rank</th>
                    <th className="py-3 px-2.5">Student</th>
                    <th className="py-3 px-2.5">Batch</th>
                    <th className="py-3 px-2.5 text-center">Tests</th>
                    {uniqueMockDrives.map(d => (
                      <th
                        key={d._id}
                        onClick={() => setMockDriveFilter(d._id)}
                        className="py-3 px-2.5 text-center cursor-pointer hover:text-indigo-400 transition-colors"
                        title={`Click to view dynamic round headings for ${d.title}`}
                      >
                        <div className="truncate max-w-[145px] mx-auto">{d.title}</div>
                        <div className="text-[10px] font-normal text-slate-400 normal-case">
                          {d.testType ? `${d.testType} • ` : ''}Max {d.maxMarks || 0}
                        </div>
                      </th>
                    ))}
                    <th className="py-3 px-2.5 text-center">Combined Total</th>
                    <th className="py-3 px-2.5 text-center">Overall %</th>
                    <th className="py-3 px-2.5 text-center">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {combinedMockSummary.rows.length === 0 ? (
                    <tr>
                      <td colSpan={uniqueMockDrives.length + 7} className="text-center text-slate-500 py-12">
                        No mock test scores match the selected filters.
                      </td>
                    </tr>
                  ) : (
                    combinedMockSummary.rows.map((entry, idx) => {
                      const studentBatch = batches.find(b => {
                        const bId = entry.studentId?.batchId;
                        const bIdStr = bId && bId._id ? bId._id.toString() : bId?.toString();
                        return bIdStr && b._id === bIdStr;
                      });

                      return (
                        <tr
                          key={entry.studentId?._id || idx}
                          onClick={() => entry.studentId?.rollNumber && openStudentProfile(entry.studentId.rollNumber)}
                          title="Click to view student profile"
                          className="mock-student-row group border-t border-slate-700/50 cursor-pointer transition-all duration-150 ease-out transform-gpu origin-center hover:scale-[1.007] hover:relative hover:z-10 hover:bg-slate-700/35 hover:shadow-md"
                        >
                          <td className="py-2.5 px-2.5 text-center font-bold text-slate-400">
                            {entry.attended ? `#${entry.rank}` : '-'}
                          </td>
                          <td className="py-2.5 px-2.5">
                            <div className="flex items-center gap-2.5 text-left">
                              <div className="w-8 h-8 rounded-full bg-slate-700 text-indigo-400 flex items-center justify-center font-bold text-sm shrink-0 border border-slate-600 transition-transform duration-150 group-hover:scale-105">
                                {entry.studentId?.name?.charAt(0) || '?'}
                              </div>
                              <div>
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <p className="text-sm font-bold text-white leading-tight group-hover:text-indigo-400 transition-colors">{entry.studentId?.name || 'Unknown student'}</p>
                                  {(() => {
                                    const sIdStr = (entry.studentId?._id || entry.studentId)?.toString();
                                    const cMeta = sIdStr ? studentClusterLookup.get(sIdStr) : null;
                                    return cMeta?.clusterName ? <ClusterBadge name={cMeta.clusterName} color={cMeta.clusterColor} size="xs" /> : null;
                                  })()}
                                </div>
                                <p className="text-[10px] text-slate-400 font-mono">{entry.studentId?.rollNumber || 'N/A'}</p>
                              </div>
                            </div>
                          </td>
                          <td className="py-2.5 px-2.5">
                            <p className="text-xs text-slate-300 max-w-[115px] truncate">{studentBatch ? studentBatch.batchName : 'N/A'}</p>
                          </td>
                          <td className="py-2.5 px-2.5 text-center font-bold text-indigo-400">
                            {entry.attendedCount}/{entry.drivesCount}
                          </td>
                          {uniqueMockDrives.map(d => {
                            const sc = entry.scoresByDriveId[d._id.toString()];
                            return (
                              <td key={d._id} className="py-2.5 px-2.5 text-center">
                                {!sc ? (
                                  <span className="text-slate-500">-</span>
                                ) : sc.attended ? (
                                  <div>
                                    <span className="font-bold text-white">{formatScore(sc.totalMarks)}/{d.maxMarks || 0}</span>
                                    <span className="block text-[10px] font-bold text-emerald-400">{formatScore(sc.percentage)}%</span>
                                  </div>
                                ) : (
                                  <span className="text-xs font-semibold text-rose-400">Absent</span>
                                )}
                              </td>
                            );
                          })}
                          <td className="py-2.5 px-2.5 text-center font-bold text-white">
                            {entry.attended ? `${formatScore(entry.combinedTotalMarks)} / ${entry.combinedMaxMarks}` : '-'}
                          </td>
                          <td className="py-2.5 px-2.5 text-center font-black text-emerald-400">
                            {entry.attended ? `${formatScore(entry.overallPercentage)}%` : '0%'}
                          </td>
                          <td className="py-2.5 px-2.5 text-center">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                              entry.attended
                                ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                                : 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                            }`}>
                              {entry.attended ? 'Attended' : 'Absent'}
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            ) : (
            <table className="w-full text-left whitespace-nowrap text-sm">
              <thead>
                <tr className="bg-slate-900 text-xs uppercase tracking-wider text-slate-500 font-bold border-b border-slate-700">
                  <th className="py-3.5 px-4 text-center">Rank</th>
                  <th className="py-3.5 px-4">Student</th>
                  <th className="py-3.5 px-4">Batch</th>
                  <th className="py-3.5 px-4">Mock Test</th>
                  {hasDynamicRounds ? (
                    dynamicMockRoundHeaders.map(h => (
                      <th key={h} className="py-3.5 px-4 text-center">{h}</th>
                    ))
                  ) : (
                    <>
                      <th className="py-3.5 px-4 text-center">MCQ</th>
                      <th className="py-3.5 px-4 text-center">Coding</th>
                      <th className="py-3.5 px-4 text-center">Tech HR</th>
                      <th className="py-3.5 px-4 text-center">HR</th>
                    </>
                  )}
                  <th className="py-3.5 px-4 text-center">Total Marks</th>
                  <th className="py-3.5 px-4 text-center">Percentage</th>
                  <th className="py-3.5 px-4 text-center">Grade</th>
                  <th className="py-3.5 px-4 text-center">Status</th>
                </tr>
              </thead>
              <tbody>
                {rankedScores.length === 0 ? (
                  <tr>
                    <td colSpan={hasDynamicRounds ? dynamicMockRoundHeaders.length + 8 : 12} className="text-center text-slate-500 py-12">No mock test scores match the selected filters.</td>
                  </tr>
                ) : (
                  rankedScores.map((score, idx) => {
                    const studentBatch = batches.find(b => {
                      const bId = score.studentId?.batchId;
                      const bIdStr = bId && bId._id ? bId._id.toString() : bId?.toString();
                      return bIdStr && b._id === bIdStr;
                    });

                    return (
                      <tr
                        key={score._id || idx}
                        onClick={() => score.studentId?.rollNumber && openStudentProfile(score.studentId.rollNumber)}
                        title="Click to view student profile"
                        className="mock-student-row group border-t border-slate-700/50 cursor-pointer transition-all duration-150 ease-out transform-gpu origin-center hover:scale-[1.007] hover:relative hover:z-10 hover:bg-slate-700/35 hover:shadow-md"
                      >
                        <td className="py-2.5 px-3 text-center font-bold text-slate-400">
                          {score.attended ? `#${score.rank}` : '-'}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="flex items-center gap-2.5 text-left">
                            <div className="w-8 h-8 rounded-full bg-slate-700 text-indigo-400 flex items-center justify-center font-bold text-sm shrink-0 border border-slate-600 transition-transform duration-150 group-hover:scale-105">
                              {score.studentId?.name?.charAt(0) || '?'}
                            </div>
                            <div>
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <p className="text-sm font-bold text-white leading-tight group-hover:text-indigo-400 transition-colors">{score.studentId?.name || 'Unknown student'}</p>
                                {(() => {
                                  const sIdStr = (score.studentId?._id || score.studentId)?.toString();
                                  const cMeta = sIdStr ? studentClusterLookup.get(sIdStr) : null;
                                  return cMeta?.clusterName ? <ClusterBadge name={cMeta.clusterName} color={cMeta.clusterColor} size="xs" /> : null;
                                })()}
                              </div>
                              <p className="text-[10px] text-slate-400 font-mono">{score.studentId?.rollNumber || 'N/A'}</p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <p className="text-sm text-slate-300 max-w-[120px] truncate">{studentBatch ? studentBatch.batchName : 'N/A'}</p>
                        </td>
                        <td className="py-3 px-4">
                          <div>
                            <p className="text-sm text-indigo-400 font-semibold max-w-[180px] truncate">{score.mockDriveId?.title || 'Mock Drive'}</p>
                            <p className="text-[10px] text-slate-500">
                              {score.mockDriveId?.testType ? `${score.mockDriveId.testType} • ` : ''}
                              {score.mockDriveId?.date ? new Date(score.mockDriveId.date).toLocaleDateString() : 'N/A'}
                            </p>
                          </div>
                        </td>
                        {hasDynamicRounds ? (
                          dynamicMockRoundHeaders.map(h => {
                            const r = (score.roundScores || []).find(item => item.name === h);
                            return (
                              <td key={h} className="py-3 px-4 text-center font-semibold text-slate-300">
                                {score.attended
                                  ? (r !== undefined && r.score !== undefined ? `${formatScore(r.score)}${r.maxMarks ? `/${r.maxMarks}` : ''}` : '-')
                                  : '-'}
                              </td>
                            );
                          })
                        ) : (
                          <>
                            <td className="py-3 px-4 text-center font-semibold text-slate-300">
                              {score.attended ? formatScore(score.mcq) : '-'}
                            </td>
                            <td className="py-3 px-4 text-center font-semibold text-slate-300">
                              {score.attended ? formatScore(score.coding) : '-'}
                            </td>
                            <td className="py-3 px-4 text-center font-semibold text-slate-300">
                              {score.attended ? formatScore(score.techHr) : '-'}
                            </td>
                            <td className="py-3 px-4 text-center font-semibold text-slate-300">
                              {score.attended ? formatScore(score.hr) : '-'}
                            </td>
                          </>
                        )}
                        <td className="py-3 px-4 text-center font-bold text-white">
                          {score.attended ? `${formatScore(score.totalMarks)} / ${score.mockDriveId?.maxMarks || 749}` : '-'}
                        </td>
                        <td className="py-3 px-4 text-center font-black text-emerald-400">
                          {score.attended ? `${formatScore(score.percentage)}%` : '0%'}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            !score.attended ? 'bg-slate-700/50 text-slate-400' :
                            score.grade === 'Pass' ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' :
                            'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                          }`}>
                            {score.attended ? score.grade : 'Fail'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-center">
                          <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                            score.attended 
                              ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' 
                              : 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                          }`}>
                            {score.attended ? 'Attended' : 'Absent'}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
            )}
          </div>
        </div>
      </div>
    );
  };

  const renderDisciplinaryModule = () => {
    const q = searchTerm.trim().toLowerCase();
    const matchedBatchObj = batches.find(b => b._id === effectiveBatchFilter);
    const matchesBatchScope = (itemBatchId, itemBatchName) => {
      if (!effectiveBatchFilter) return true;
      const normalizedItemBatchId = (itemBatchId?._id || itemBatchId)?.toString();
      return (
        (normalizedItemBatchId && normalizedItemBatchId === effectiveBatchFilter) ||
        itemBatchName === effectiveBatchFilter ||
        (matchedBatchObj && itemBatchName === matchedBatchObj.batchName)
      );
    };

    const filteredLogs = (accessLogs || []).filter(log => {
      const matchesSearch = !q ||
        (log.studentName || '').toLowerCase().includes(q) ||
        (log.studentRollNumber || '').toLowerCase().includes(q) ||
        (log.reason || '').toLowerCase().includes(q) ||
        (log.performedByName || '').toLowerCase().includes(q);
      const matchesStatus = !statusFilter || log.action === statusFilter;
      return matchesSearch && matchesBatchScope(log.batchId, log.batchName) && matchesStatus;
    });

    const filteredWarnings = (warningCards || []).filter(w => {
      const matchesSearch = !q ||
        (w.studentName || '').toLowerCase().includes(q) ||
        (w.studentRollNumber || '').toLowerCase().includes(q) ||
        (w.category || '').toLowerCase().includes(q) ||
        (w.reason || '').toLowerCase().includes(q) ||
        (w.issuedByName || '').toLowerCase().includes(q);
      return matchesSearch && matchesBatchScope(w.batchId, w.batchName);
    });

    const filteredAppeals = (disciplinaryAppeals || []).filter(a => {
      const matchesSearch = !q ||
        (a.studentName || '').toLowerCase().includes(q) ||
        (a.studentRollNumber || '').toLowerCase().includes(q) ||
        (a.studentExplanation || '').toLowerCase().includes(q) ||
        (a.blockReasonSnapshot || '').toLowerCase().includes(q);
      return matchesSearch && matchesBatchScope(a.batchId, a.batchName);
    });

    const filteredBlockedStudents = (students || []).filter(s => {
      if (!s.isBlocked) return false;
      const matchesSearch = !q ||
        (s.name || '').toLowerCase().includes(q) ||
        (s.rollNumber || '').toLowerCase().includes(q) ||
        (s.blockReason || '').toLowerCase().includes(q);
      return matchesSearch && matchesBatchScope(s.batchId, s.batchName);
    });

    const totalCoinsPenalized = filteredWarnings.reduce((sum, w) => sum + (w.coinsDeducted || 0), 0);
    const pendingAppealsCount = filteredAppeals.filter(a => a.status === 'pending').length;
    const blockTypeLabel = (bt) =>
      bt === 'warning_limit'
        ? 'Exceeded Warning Limit'
        : bt === 'unapproved_absence'
        ? 'Unapproved Absence'
        : 'Manual Hold';

    return (
      <div className="space-y-6">
        {/* Header & Read-Only Controls */}
        <div className="flex flex-col xl:flex-row gap-4 items-start xl:items-center justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-bold text-white">Disciplinary Act Monitor</h2>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                View-Only
              </span>
            </div>
            <p className="text-sm text-slate-400">
              Read-only audit of issued warning cards (-50% coins), blocked student panels, submitted letters, and institutional rules.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 w-full xl:w-auto">
            <div className="relative flex-1 sm:flex-none sm:w-60">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={14} />
              <input
                type="text"
                placeholder="Search student, roll, reason..."
                className="w-full bg-slate-900 border border-slate-700 text-sm text-white rounded-xl py-2 pl-9 pr-3 focus:outline-none focus:border-indigo-500 shadow-xs"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
            <select
              className="bg-slate-900 border border-slate-700 text-sm text-white rounded-xl py-2 px-3 focus:outline-none focus:border-indigo-500 shadow-xs cursor-pointer"
              value={effectiveBatchFilter}
              onChange={(e) => {
                const val = e.target.value;
                setBatchFilter(val);
                try {
                  if (val) {
                    localStorage.setItem('selectedBatchId', val);
                    const bObj = batches.find(b => b._id === val);
                    if (bObj) localStorage.setItem('selectedBatchName', bObj.batchName);
                  } else {
                    localStorage.removeItem('selectedBatchId');
                    localStorage.removeItem('selectedBatchName');
                  }
                } catch (err) {
                  console.warn('Monitor storage update skipped:', err);
                }
              }}
            >
              {batches.length > 1 && <option value="">All Batches</option>}
              {batches.map(b => <option key={b._id} value={b._id}>{b.batchName}</option>)}
            </select>
            {disciplinarySubTab === 'logs' && (
              <select
                className="bg-slate-900 border border-slate-700 text-sm text-white rounded-xl py-2 px-3 focus:outline-none focus:border-indigo-500 shadow-xs cursor-pointer"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="">All Actions</option>
                <option value="warning">Warning Card</option>
                <option value="block">Panel Block</option>
                <option value="suspend">Suspension</option>
                <option value="restore">Restored</option>
              </select>
            )}
          </div>
        </div>

        {/* Disciplinary Act Summary Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-4 shadow-xs">
            <p className="text-xs font-bold text-amber-400 uppercase tracking-wider flex items-center gap-1.5">
              <FileWarning size={14} /> Warning Cards
            </p>
            <p className="text-2xl font-black text-white mt-1">{filteredWarnings.length}</p>
            <p className="text-[11px] text-slate-400 mt-0.5">
              {filteredWarnings.filter(w => w.status === 'active').length} active cycle warnings
            </p>
          </div>
          <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-4 shadow-xs">
            <p className="text-xs font-bold text-rose-400 uppercase tracking-wider flex items-center gap-1.5">
              <Coins size={14} /> Coins Penalized
            </p>
            <p className="text-2xl font-black text-rose-400 mt-1">-{totalCoinsPenalized.toLocaleString()}</p>
            <p className="text-[11px] text-slate-400 mt-0.5">50% deducted per warning</p>
          </div>
          <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-4 shadow-xs">
            <p className="text-xs font-bold text-rose-400 uppercase tracking-wider flex items-center gap-1.5">
              <Ban size={14} /> Blocked Panels
            </p>
            <p className="text-2xl font-black text-white mt-1">{filteredBlockedStudents.length}</p>
            <p className="text-[11px] text-slate-400 mt-0.5">
              {filteredBlockedStudents.filter(s => s.blockType === 'unapproved_absence').length} absence • {filteredBlockedStudents.filter(s => s.blockType === 'warning_limit').length} warning limit
            </p>
          </div>
          <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-4 shadow-xs">
            <p className="text-xs font-bold text-indigo-400 uppercase tracking-wider flex items-center gap-1.5">
              <FileText size={14} /> Submitted Letters
            </p>
            <p className="text-2xl font-black text-white mt-1">{filteredAppeals.length}</p>
            <p className="text-[11px] text-slate-400 mt-0.5">{pendingAppealsCount} pending mentor review</p>
          </div>
        </div>

        {/* Sub-Tabs */}
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'warnings', label: `Warning Cards (${filteredWarnings.length})`, icon: FileWarning },
            { id: 'appeals', label: `Blocked & Letters (${filteredBlockedStudents.length} / ${filteredAppeals.length})`, icon: FileText },
            { id: 'logs', label: `Audit Logs (${filteredLogs.length})`, icon: ShieldAlert },
            { id: 'rules', label: 'Rules & Regulations', icon: Scale }
          ].map(tab => {
            const Icon = tab.icon;
            const active = disciplinarySubTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setDisciplinarySubTab(tab.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                  active
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'bg-slate-900/70 border border-slate-800 text-slate-300 hover:bg-slate-800'
                }`}
              >
                <Icon size={14} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* SUBTAB 1: WARNING CARDS */}
        {disciplinarySubTab === 'warnings' && (
          <div className="bg-slate-900/60 border border-slate-800 rounded-2xl overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-800/70 border-b border-slate-800 text-slate-300 uppercase font-bold text-[10px] tracking-wider">
                  <tr>
                    <th className="py-3 px-4">Timestamp</th>
                    <th className="py-3 px-4">Student</th>
                    <th className="py-3 px-4">Card # & Category</th>
                    <th className="py-3 px-4">Reason</th>
                    <th className="py-3 px-4">Coin Deduction</th>
                    <th className="py-3 px-4">Issued By</th>
                    <th className="py-3 px-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/50">
                  {filteredWarnings.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-slate-400">
                        <p className="text-sm font-semibold">No warning cards issued for the selected filter.</p>
                      </td>
                    </tr>
                  ) : (
                    filteredWarnings.map(w => (
                      <tr key={w._id} className="hover:bg-slate-800/30 transition-colors">
                        <td className="py-3 px-4 font-mono text-slate-400 whitespace-nowrap">
                          {new Date(w.createdAt).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}
                        </td>
                        <td className="py-3 px-4">
                          <button
                            type="button"
                            onClick={() => w.studentRollNumber && openStudentProfile(w.studentRollNumber)}
                            className="text-left font-bold text-white hover:text-indigo-400 transition-colors cursor-pointer"
                          >
                            <p className="leading-tight">{w.studentName}</p>
                            <p className="font-mono text-[10px] text-slate-400 font-normal">{w.studentRollNumber || '—'}</p>
                          </button>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                              w.triggeredBlock ? 'bg-rose-600 text-white' : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                            }`}>
                              Warning #{w.cardNumber}
                            </span>
                            {w.triggeredBlock && (
                              <span className="text-[10px] font-bold text-rose-400">(Blocked)</span>
                            )}
                          </div>
                          <p className="text-[10px] text-slate-400 mt-0.5">{w.category}</p>
                        </td>
                        <td className="py-3 px-4 max-w-xs text-slate-200">{w.reason}</td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span className="font-bold text-rose-400">-{w.coinsDeducted || 0} Coins</span>
                          <p className="text-[10px] text-slate-400">{w.coinsBefore} → {w.coinsAfter} ({w.penaltyPercent || 50}%)</p>
                        </td>
                        <td className="py-3 px-4 text-slate-300 whitespace-nowrap">
                          <span className="font-semibold text-white">{w.issuedByName}</span>{' '}
                          <span className="text-[10px] uppercase text-slate-400">({w.issuedByRole})</span>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                            w.status === 'resolved'
                              ? 'bg-emerald-500/20 text-emerald-400'
                              : 'bg-amber-500/20 text-amber-300'
                          }`}>
                            {w.status}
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

        {/* SUBTAB 2: BLOCKED STUDENTS & LETTER SUBMISSIONS (VIEW ONLY) */}
        {disciplinarySubTab === 'appeals' && (
          <div className="space-y-6">
            {filteredBlockedStudents.length > 0 && (
              <div className="space-y-2.5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-rose-400">
                  Currently Blocked Students ({filteredBlockedStudents.length})
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {filteredBlockedStudents.map(s => (
                    <div key={s._id} className="bg-slate-900/70 border border-rose-500/30 rounded-2xl p-4 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => s.rollNumber && openStudentProfile(s.rollNumber)}
                          className="text-left hover:text-indigo-400 cursor-pointer"
                        >
                          <p className="text-sm font-bold text-white">{s.name}</p>
                          <p className="text-[11px] font-mono text-slate-400">{s.rollNumber || s.email}</p>
                        </button>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-500/20 text-rose-300 border border-rose-500/30">
                          {blockTypeLabel(s.blockType)}
                        </span>
                      </div>
                      <p className="text-xs text-slate-300 bg-slate-950/60 p-2.5 rounded-xl border border-slate-800">
                        {s.blockReason || 'Disciplinary panel block'}
                      </p>
                      <div className="flex justify-between text-[11px] text-slate-400">
                        <span>Active Warnings: <strong className="text-white">{s.activeWarningCount || 0}</strong></span>
                        <span>Coins: <strong className="text-amber-400">{s.coins || 0}</strong></span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-2.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-indigo-400">
                Explanation Letters & Review Status ({filteredAppeals.length})
              </h3>
              {filteredAppeals.length === 0 ? (
                <div className="bg-slate-900/60 border border-slate-800 rounded-2xl py-12 text-center text-slate-400 text-sm">
                  No explanation letters submitted yet.
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {filteredAppeals.map(a => (
                    <div key={a._id} className="bg-slate-900/70 border border-slate-800 rounded-2xl p-4 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-bold text-white">{a.studentName}</p>
                          <p className="text-[11px] font-mono text-slate-400">
                            {a.studentRollNumber || '—'} {a.batchName ? `• ${a.batchName}` : ''} • {new Date(a.createdAt).toLocaleString()}
                          </p>
                        </div>
                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                          a.status === 'pending'
                            ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                            : a.status === 'approved'
                            ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                            : 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                        }`}>
                          {a.status}
                        </span>
                      </div>
                      <p className="text-xs text-rose-300 bg-rose-950/30 border border-rose-900/50 rounded-xl p-2.5">
                        <strong>{blockTypeLabel(a.blockType)}{a.absentDateStr ? ` (${a.absentDateStr})` : ''}:</strong> {a.blockReasonSnapshot || 'Disciplinary block'}
                      </p>
                      <p className="text-xs text-slate-300 bg-slate-950/50 border border-slate-800 rounded-xl p-2.5">
                        {a.studentExplanation}
                      </p>
                      {a.mentorRemarks && (
                        <p className="text-xs text-indigo-300">
                          <strong>Mentor Remarks ({a.reviewedByName}):</strong> {a.mentorRemarks}
                        </p>
                      )}
                      {a.letterUrl && (
                        <div className="pt-1">
                          <button
                            type="button"
                            onClick={() => setPreviewLeaveLetter({ url: a.letterUrl, title: `Disciplinary Letter — ${a.studentName || 'Student'}` })}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 cursor-pointer"
                          >
                            <Eye size={13} /> View Uploaded PDF Letter
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* SUBTAB 3: AUDIT LOGS */}
        {disciplinarySubTab === 'logs' && (
          <div className="bg-slate-900/60 border border-slate-800 rounded-2xl overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-800/70 border-b border-slate-800 text-slate-300 uppercase font-bold text-[10px] tracking-wider">
                  <tr>
                    <th className="py-3 px-4">Timestamp</th>
                    <th className="py-3 px-4">Student</th>
                    <th className="py-3 px-4">Batch</th>
                    <th className="py-3 px-4">Action</th>
                    <th className="py-3 px-4">Reason / Notes</th>
                    <th className="py-3 px-4">Impact / Letter</th>
                    <th className="py-3 px-4">Issued By</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/50">
                  {filteredLogs.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-slate-400">
                        <p className="text-sm font-semibold">No disciplinary or access records match your filter criteria.</p>
                      </td>
                    </tr>
                  ) : (
                    filteredLogs.map(log => {
                      const isWarning = log.action === 'warning';
                      const isBlock = log.action === 'block';
                      const isSuspend = log.action === 'suspend';
                      const isRestore = log.action === 'restore';

                      return (
                        <tr key={log._id} className="hover:bg-slate-800/30 transition-colors">
                          <td className="py-3 px-4 font-mono text-slate-400 whitespace-nowrap">
                            {new Date(log.createdAt).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}
                          </td>
                          <td className="py-3 px-4">
                            <button
                              type="button"
                              onClick={() => log.studentRollNumber && openStudentProfile(log.studentRollNumber)}
                              className="text-left font-bold text-white hover:text-indigo-400 transition-colors cursor-pointer"
                            >
                              <p className="leading-tight">{log.studentName}</p>
                              <p className="font-mono text-[10px] text-slate-400 font-normal">{log.studentRollNumber || log.studentEmail}</p>
                            </button>
                          </td>
                          <td className="py-3 px-4 text-slate-300 font-medium whitespace-nowrap">
                            {log.batchName || 'General'}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            {isWarning && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                                <FileWarning size={10} /> WARNING
                              </span>
                            )}
                            {isBlock && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-500/20 text-rose-400 border border-rose-500/30">
                                <Ban size={10} /> BLOCKED
                              </span>
                            )}
                            {isSuspend && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-500/20 text-amber-400 border border-amber-500/30">
                                <Clock size={10} /> SUSPENDED
                              </span>
                            )}
                            {isRestore && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                                <CheckCircle size={10} /> RESTORED
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 max-w-xs truncate text-slate-200" title={log.reason}>
                            {log.reason || '—'}
                          </td>
                          <td className="py-3 px-4 text-slate-300 whitespace-nowrap">
                            {isWarning ? (
                              <span className="text-rose-400 font-bold">-{log.coinsDeducted || 0} Coins (-50%)</span>
                            ) : isSuspend ? (
                              log.suspendedUntil ? (
                                <span>Until {new Date(log.suspendedUntil).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })} ({log.durationHours || '?'}h)</span>
                              ) : (
                                <span>{log.durationHours ? `${log.durationHours}h` : 'Temporary'}</span>
                              )
                            ) : isBlock ? (
                              <span className="text-rose-400 font-semibold">Until Letter Approved</span>
                            ) : (
                              <div className="flex items-center gap-2">
                                <span className="text-emerald-400 font-semibold">Open</span>
                                {log.attachmentUrl && (
                                  <button
                                    type="button"
                                    onClick={() => setPreviewLeaveLetter({ url: log.attachmentUrl, title: `Disciplinary Letter — ${log.studentName || 'Student'}` })}
                                    className="text-indigo-400 hover:underline font-bold cursor-pointer"
                                  >
                                    (PDF)
                                  </button>
                                )}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4 text-slate-300 whitespace-nowrap">
                            <span className="font-semibold text-white">{log.performedByName}</span>{' '}
                            <span className="text-[10px] uppercase text-slate-400">({log.performedByRole})</span>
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

        {/* SUBTAB 4: READ-ONLY RULES & REGULATIONS */}
        {disciplinarySubTab === 'rules' && (
          <div className="space-y-4">
            <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h3 className="text-base font-black text-white">{disciplinaryPolicy?.title || 'Institutional Disciplinary Policies'}</h3>
                <p className="text-xs text-slate-400 mt-0.5">{disciplinaryPolicy?.subtitle}</p>
              </div>
              <div className="flex flex-wrap gap-2 text-xs font-bold">
                <span className="px-3 py-1.5 rounded-xl bg-amber-500/15 text-amber-300 border border-amber-500/30">
                  Block Limit: {disciplinaryPolicy?.maxWarningsBeforeBlock ?? 5} Warnings
                </span>
                <span className="px-3 py-1.5 rounded-xl bg-rose-500/15 text-rose-300 border border-rose-500/30">
                  Penalty: -{disciplinaryPolicy?.coinPenaltyPercent ?? 50}% Coins
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {(disciplinaryPolicy?.sections || []).map((sec, idx) => (
                <div key={sec._id || idx} className="bg-slate-900/60 border border-slate-800 rounded-2xl p-5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-sm font-black text-white">{sec.title}</h4>
                    {sec.badge && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                        {sec.badge}
                      </span>
                    )}
                  </div>
                  {sec.summary && <p className="text-xs text-slate-400 leading-relaxed">{sec.summary}</p>}
                  <ul className="space-y-1.5 pt-1">
                    {(sec.clauses || []).map((clause, cIdx) => (
                      <li key={cIdx} className="text-xs text-slate-300 flex items-start gap-2">
                        <span className="text-indigo-400 font-black">•</span>
                        <span>{clause}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  };

  const renderSyllabusModule = () => {
    const rawSyllabus = syllabusTracks || [];
    const filteredSyllabus = rawSyllabus.filter(item => {
      const term = searchTerm.toLowerCase();
      const matchesSearch = !searchTerm ||
        (item.title || '').toLowerCase().includes(term) ||
        (item.description || '').toLowerCase().includes(term) ||
        (item.batchName || '').toLowerCase().includes(term) ||
        (item.mentorName || '').toLowerCase().includes(term) ||
        (item.subtopics || []).some(st => (st || '').toLowerCase().includes(term));

      const bId = item.batchId?._id ? item.batchId._id.toString() : item.batchId?.toString();
      const matchesBatch = !syllabusBatchFilter || bId === syllabusBatchFilter || item.batchName === syllabusBatchFilter;
      const matchesStatus = !syllabusStatusFilter || item.status === syllabusStatusFilter;

      return matchesSearch && matchesBatch && matchesStatus;
    }).sort((a, b) => new Date(b.date || b.createdAt) - new Date(a.date || a.createdAt));

    const totalSessions = rawSyllabus.length;
    const totalHours = rawSyllabus.reduce((acc, c) => acc + (Number(c.hoursSpent) || 0), 0);
    const completedCount = rawSyllabus.filter(s => s.status === 'completed').length;
    const distinctBatches = new Set(rawSyllabus.map(s => s.batchName).filter(Boolean)).size;

    const exportSyllabusToExcel = () => {
      if (!filteredSyllabus || filteredSyllabus.length === 0) {
        alert('No syllabus records available to export.');
        return;
      }
      const dataToExport = filteredSyllabus.map((item, idx) => ({
        '#': idx + 1,
        'Date': item.date ? new Date(item.date).toLocaleDateString() : (item.dateStr || 'N/A'),
        'Batch': item.batchName || 'General',
        'Mentor': item.mentorName || 'Faculty',
        'Topic / Chapter': item.title || '',
        'Concepts / Subtopics': (item.subtopics || []).join(', '),
        'Lecture Summary': item.description || '',
        'Hours Taught': item.hoursSpent || 0,
        'Progress %': `${item.completionPercentage || 0}%`,
        'Status': item.status || 'completed'
      }));

      const worksheet = XLSX.utils.json_to_sheet(dataToExport);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, "Syllabus_Audit_Report");
      XLSX.writeFile(workbook, `Syllabus_Audit_Report_${new Date().toISOString().split('T')[0]}.xlsx`);
    };

    return (
      <div className="space-y-6">
        {/* Module Header & Filters */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-black text-white flex items-center gap-2">
              <BookOpen className="text-indigo-400" size={24} />
              Daily Syllabus Audit & Coverage Tracker
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Verify daily curriculum progression, topics taught, lecture notes, and assignments uploaded by mentors.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 sm:flex-none sm:w-56">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={14} />
              <input 
                type="text" 
                placeholder="Search topic, mentor, notes..." 
                className="w-full bg-slate-900 border border-slate-700 text-sm text-white rounded-xl py-2 pl-9 pr-3 focus:outline-none focus:border-indigo-500 shadow-xs" 
                value={searchTerm} 
                onChange={(e) => setSearchTerm(e.target.value)} 
              />
            </div>
            <select 
              className="bg-slate-900 border border-slate-700 text-sm text-white rounded-xl py-2 px-3 focus:outline-none focus:border-indigo-500 shadow-xs cursor-pointer" 
              value={effectiveSyllabusBatchFilter} 
              onChange={(e) => setSyllabusBatchFilter(e.target.value)}
            >
              {batches.length > 1 && <option value="">All Batches</option>}
              {batches.map(b => <option key={b._id} value={b._id}>{b.batchName}</option>)}
            </select>
            <select 
              className="bg-slate-900 border border-slate-700 text-sm text-white rounded-xl py-2 px-3 focus:outline-none focus:border-indigo-500 shadow-xs cursor-pointer" 
              value={syllabusStatusFilter} 
              onChange={(e) => setSyllabusStatusFilter(e.target.value)}
            >
              <option value="">All Statuses</option>
              <option value="completed">Completed</option>
              <option value="in-progress">In-Progress</option>
              <option value="planned">Planned</option>
            </select>
            <button
              onClick={exportSyllabusToExcel}
              className="px-3 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-xl transition-all flex items-center gap-1.5 shadow-sm"
              title="Download Excel Report"
            >
              <FileText size={14} />
              Export
            </button>
          </div>
        </div>

        {/* Overview Stats Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-4 shadow-xs">
            <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Total Lessons</p>
            <p className="text-2xl font-black text-white mt-1">{totalSessions}</p>
          </div>
          <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-4 shadow-xs">
            <p className="text-xs font-bold text-indigo-400 uppercase tracking-wider">Instruction Hours</p>
            <p className="text-2xl font-black text-indigo-400 mt-1">{totalHours.toFixed(1)} hrs</p>
          </div>
          <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-4 shadow-xs">
            <p className="text-xs font-bold text-emerald-400 uppercase tracking-wider">Completed Topics</p>
            <p className="text-2xl font-black text-emerald-400 mt-1">{completedCount}</p>
          </div>
          <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-4 shadow-xs">
            <p className="text-xs font-bold text-amber-400 uppercase tracking-wider">Covered Batches</p>
            <p className="text-2xl font-black text-amber-400 mt-1">{distinctBatches}</p>
          </div>
        </div>

        {/* Records Table */}
        <div className="bg-slate-900/60 border border-slate-800 rounded-2xl overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-800/70 border-b border-slate-800 text-slate-300 uppercase font-bold text-[10px] tracking-wider">
                <tr>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Batch & Mentor</th>
                  <th className="py-3 px-4">Topic / Concepts</th>
                  <th className="py-3 px-4">Lecture Summary</th>
                  <th className="py-3 px-4">Hours / Progress</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Resources</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/50">
                {filteredSyllabus.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-400">
                      <BookOpen className="mx-auto mb-2 text-slate-500 opacity-50" size={32} />
                      <p className="text-sm font-semibold">No syllabus records match your filter criteria.</p>
                    </td>
                  </tr>
                ) : (
                  filteredSyllabus.map(item => {
                    const statusColor = 
                      item.status === 'completed' ? 'emerald' : 
                      item.status === 'in-progress' ? 'amber' : 'slate';

                    return (
                      <tr key={item._id} className="hover:bg-slate-800/30 transition-colors">
                        <td className="py-3 px-4 font-mono text-slate-400 whitespace-nowrap">
                          {item.date ? new Date(item.date).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' }) : (item.dateStr || '—')}
                        </td>
                        <td className="py-3 px-4">
                          <span className="font-bold text-white block">{item.batchName || 'General'}</span>
                          <span className="text-[11px] text-slate-400">By {item.mentorName || 'Faculty'}</span>
                        </td>
                        <td className="py-3 px-4 max-w-xs">
                          <p className="font-semibold text-white leading-tight">{item.title}</p>
                          {item.subtopics && item.subtopics.length > 0 && (
                            <div className="flex flex-wrap gap-1 mt-1">
                              {item.subtopics.map((st, sidx) => (
                                <span key={sidx} className="px-1.5 py-0.5 rounded text-[9px] bg-slate-800 text-indigo-300 border border-slate-700/60 font-mono">
                                  {st}
                                </span>
                              ))}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 max-w-sm">
                          <p className="text-slate-300 text-xs line-clamp-2" title={item.description}>
                            {item.description || '—'}
                          </p>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="text-slate-200 font-semibold">{item.hoursSpent || 0} hrs</div>
                          <div className="w-16 bg-slate-800 rounded-full h-1.5 mt-1 overflow-hidden border border-slate-700">
                            <div 
                              className="bg-indigo-500 h-full rounded-full" 
                              style={{ width: `${Math.min(100, Math.max(0, item.completionPercentage || 0))}%` }}
                            />
                          </div>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase bg-${statusColor}-500/20 text-${statusColor}-400 border border-${statusColor}-500/30`}>
                            {item.status || 'completed'}
                          </span>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          {item.resources && item.resources.length > 0 ? (
                            <div className="flex items-center gap-1">
                              {item.resources.map((res, ridx) => (
                                <a
                                  key={ridx}
                                  href={res.url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-[11px] px-2 py-0.5 rounded bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-400 border border-indigo-500/30 font-medium inline-block truncate max-w-[100px]"
                                  title={res.title || res.url}
                                >
                                  {res.title || 'Link'}
                                </a>
                              ))}
                            </div>
                          ) : (
                            <span className="text-slate-500 text-xs">—</span>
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
      </div>
    );
  };

  // ─── RENDER MODULES ──────────────────────────────────────
  const renderModule = () => {
    switch (activeModule) {

      // ═══ DASHBOARD ═══════════════════════════════════════
      case 'dashboard': return (
        <div className="space-y-6">
          {/* Training Info */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 bg-slate-800/50 p-4 rounded-xl border border-slate-700/50">
            <div>
              <p className="text-[10px] text-slate-500 uppercase font-bold tracking-wider">Trainer</p>
              <p className="text-sm text-white font-bold truncate">
                {currentBatchObj?.mentorId?.name || currentBatchObj?.mentorName || (currentBatchObj ? 'Faculty Assigned' : 'All Faculty Leads')}
              </p>
            </div>
            <div>
              <p className="text-[10px] text-slate-500 uppercase font-bold tracking-wider">Batch Scope</p>
              <p className="text-sm text-indigo-400 font-bold truncate">
                {currentBatchObj ? currentBatchObj.batchName : 'All Batches (Global Overview)'}
              </p>
            </div>
            <div>
              <p className="text-[10px] text-slate-500 uppercase font-bold tracking-wider">Organising</p>
              <p className="text-sm text-emerald-400 font-bold truncate">
                {currentBatchObj?.panelName || data?.panelName || 'Ethnotech Academic Sol.'}
              </p>
            </div>
            <div>
              <p className="text-[10px] text-slate-500 uppercase font-bold tracking-wider">Duration / Status</p>
              <p className="text-sm text-white font-bold truncate">
                {currentBatchObj?.startDate && currentBatchObj?.endDate 
                  ? `${new Date(currentBatchObj.startDate).toLocaleDateString([], {month: 'short', day: 'numeric'})} - ${new Date(currentBatchObj.endDate).toLocaleDateString([], {month: 'short', day: 'numeric', year: 'numeric'})}`
                  : (currentBatchObj?.status || 'Active Academic Session')}
              </p>
            </div>
          </div>

          {/* Stats Cards */}
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-4">
            {[
              { label: 'Total Students', value: dashboardStats.totalStudents, color: 'indigo' },
              { label: 'Active Now', value: dashboardStats.activeStudents, color: 'emerald', pulse: true },
              { label: 'Offline', value: dashboardStats.offlineStudents, color: 'slate' },
              { label: 'Total Tasks', value: dashboardStats.totalTasks, color: 'blue' },
              { label: 'Pending Reviews', value: dashboardStats.pendingReviews, color: 'amber' },
              { label: 'Completed Reviews', value: dashboardStats.completedReviews, color: 'emerald' },
              { label: 'Total Submissions', value: dashboardStats.totalSubmissions, color: 'cyan' },
              { label: 'Avg Attendance', value: `${dashboardStats.avgAttendanceDays}d`, color: 'teal' },
              { label: 'Avg Performance', value: `${dashboardStats.avgPerformance}%`, color: 'orange' },
              { label: 'Avg Mock Drive', value: `${dashboardStats.avgMockDriveScore || 0}%`, color: 'purple' },
              { label: 'Top LC Streak', value: `${dashboardStats.topLeetcodeStreak || 0}d`, color: 'orange' },
              { label: 'Total LC Solved', value: dashboardStats.totalLeetcodeSolved || 0, color: 'amber' },
            ].map((stat, i) => (
              <div key={i} className={`bg-slate-800 border border-slate-700 rounded-2xl p-4 relative overflow-hidden ${stat.pulse ? 'border-b-4 border-b-emerald-500' : ''}`}>
                <p className="text-slate-400 font-bold text-[10px] uppercase tracking-wider mb-1">{stat.label}</p>
                <p className={`text-2xl font-black text-${stat.color}-400`}>{stat.value}</p>
                {stat.pulse && <div className="absolute top-4 right-4 w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></div>}
              </div>
            ))}
          </div>

          {/* Real-time overview + Recent Activity */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <div className="bg-slate-800 border border-slate-700 rounded-2xl p-5 flex flex-col h-[420px]">
              <h2 className="text-base font-bold text-white mb-4 flex items-center gap-2">
                <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></div> Live Tracking ({scopedActiveStudents.length})
              </h2>
              <div className="flex-1 overflow-y-auto custom-scrollbar pr-2 space-y-2">
                {scopedActiveStudents.length === 0 ? <p className="text-slate-500 text-sm text-center mt-8">No students active right now.</p> :
                  scopedActiveStudents.map(log => (
                    <div key={log._id} className="bg-slate-900 border border-slate-700 p-3 rounded-xl flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center font-bold shrink-0 border border-emerald-500/30 text-sm">{log.studentId?.name?.charAt(0) || '?'}</div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <p className="text-sm font-bold text-white truncate">{log.studentId?.name}</p>
                          {(() => {
                            const sIdStr = (log.studentId?._id || log.studentId)?.toString();
                            const cMeta = sIdStr ? studentClusterLookup.get(sIdStr) : null;
                            return cMeta?.clusterName ? (
                              <ClusterBadge name={cMeta.clusterName} color={cMeta.clusterColor || 'indigo'} size="xs" />
                            ) : null;
                          })()}
                        </div>
                        <p className="text-[10px] text-slate-400 font-mono">{log.studentId?.rollNumber}</p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-xs font-bold text-emerald-400">{log.checkInTime ? new Date(log.checkInTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'N/A'}</p>
                        <p className="text-[10px] font-bold text-slate-400 mt-0.5">Logged: {calculateLoggedTime(log)}</p>
                      </div>
                    </div>
                  ))
                }
              </div>
            </div>

            <div className="bg-slate-800 border border-slate-700 rounded-2xl p-5 flex flex-col h-[420px]">
              <h2 className="text-base font-bold text-white mb-4 flex items-center gap-2">
                <Clock size={16} className="text-indigo-400" /> Today's Activity Timeline
              </h2>
              <div className="flex-1 overflow-y-auto custom-scrollbar pr-2 space-y-2">
                {scopedTimeline.length === 0 ? <p className="text-slate-500 text-sm text-center mt-8">No activity recorded today.</p> :
                  scopedTimeline.slice(0, 50).map((event, i) => (
                    <div key={i} className="flex items-start gap-3 p-2">
                      <div className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 text-xs ${
                        event.type === 'check-in' ? 'bg-emerald-500/20 text-emerald-400' :
                        event.type === 'check-out' ? 'bg-rose-500/20 text-rose-400' :
                        'bg-indigo-500/20 text-indigo-400'
                      }`}>
                        {event.type === 'check-in' ? <UserCheck size={14} /> : event.type === 'check-out' ? <UserX size={14} /> : <FileText size={14} />}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm text-white truncate">{event.description}</p>
                        <p className="text-[10px] text-slate-500">{new Date(event.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · {event.rollNumber}</p>
                      </div>
                    </div>
                  ))
                }
              </div>
            </div>
          </div>

          {/* Top Performers + Submission Breakdown */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-slate-800 border border-slate-700 rounded-2xl p-5 md:col-span-2 flex flex-col h-[280px]">
              <h3 className="text-sm font-bold text-white mb-4 uppercase tracking-wider flex items-center gap-2">
                <Award size={16} className="text-amber-400" /> Leaderboard (Top 5)
              </h3>
              <div className="flex-1 overflow-y-auto custom-scrollbar pr-2">
                {(() => {
                  const isMockOnlyBoard = scopedStudents.some(st => st.leaderboardMode === 'mock_drive_only');
                  return (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left whitespace-nowrap text-xs">
                        <thead>
                          <tr className="bg-slate-900 text-[10px] uppercase tracking-wider text-slate-500 font-bold">
                            <th className="py-2 px-3 text-center">Rank</th>
                            <th className="py-2 px-3">Student</th>
                            {!isMockOnlyBoard && <th className="py-2 px-3 text-center">Tasks</th>}
                            {!isMockOnlyBoard && <th className="py-2 px-3 text-center">LeetCode</th>}
                            <th className="py-2 px-3 text-center">Mock Drives</th>
                            <th className="py-2 px-3 text-center">Overall</th>
                          </tr>
                        </thead>
                        <tbody>
                          {[...scopedStudents]
                            .sort((a, b) => (b.overallScore || 0) - (a.overallScore || 0))
                            .slice(0, 5)
                            .map((s, idx) => (
                              <tr key={s._id} className="border-t border-slate-700/50 hover:bg-slate-700/20 transition-colors">
                                <td className="py-2 px-3 text-center font-bold text-slate-400">#{idx + 1}</td>
                                <td className="py-2 px-3">
                                  <div className="flex items-center gap-2">
                                    <div className="w-6 h-6 rounded-full bg-indigo-500/20 text-indigo-400 flex items-center justify-center font-bold text-[9px]">
                                      {s.name.charAt(0)}
                                    </div>
                                    <div className="min-w-0">
                                      <div className="flex items-center gap-1.5 flex-wrap">
                                        <p className="font-bold text-white truncate max-w-[120px]">{s.name}</p>
                                        {s.clusterName && (
                                          <ClusterBadge name={s.clusterName} color={s.clusterColor || 'indigo'} size="xs" />
                                        )}
                                      </div>
                                      {!isMockOnlyBoard && (
                                        <p className="text-[9px] text-orange-500 font-medium flex items-center gap-0.5">🔥 {s.leetcodeStreak || 0}d</p>
                                      )}
                                    </div>
                                  </div>
                                </td>
                                {!isMockOnlyBoard && <td className="py-2 px-3 text-center text-slate-300">{formatScore(s.totalTaskScore)}</td>}
                                {!isMockOnlyBoard && <td className="py-2 px-3 text-center text-slate-300">{(s.leetcodeStreak || 0) * 10}</td>}
                                <td className="py-2 px-3 text-center text-slate-300">{formatScore(s.totalMockDriveScore)}</td>
                                <td className="py-2 px-3 text-center font-black text-emerald-400">{formatScore(s.overallScore)}</td>
                              </tr>
                            ))}
                        </tbody>
                      </table>
                    </div>
                  );
                })()}
              </div>
            </div>

            <div className="bg-slate-800 border border-slate-700 rounded-2xl p-5">
              <h3 className="text-sm font-bold text-white mb-4 uppercase tracking-wider flex items-center gap-2"><Activity size={16} className="text-indigo-400" /> Submission Status</h3>
              <div className="space-y-3">
                {[
                  { label: 'Graded', count: dashboardStats.completedReviews, color: 'emerald' },
                  { label: 'Pending', count: dashboardStats.pendingReviews, color: 'amber' },
                  { label: 'Resubmit', count: dashboardStats.resubmitReviews, color: 'rose' },
                ].map((item, i) => (
                  <div key={i} className="flex justify-between items-center bg-slate-900 p-3 rounded-xl border border-slate-700">
                    <span className="text-xs text-slate-400 font-bold uppercase">{item.label}</span>
                    <span className={`font-black text-${item.color}-400`}>{item.count}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      );

      case 'students': return (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between">
            <h2 className="text-lg font-bold text-white">Student Monitoring ({filteredStudents.length})</h2>
            <div className="flex flex-wrap gap-2 w-full sm:w-auto">
              <button onClick={exportToExcel} className="bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold rounded-lg py-2 px-3.5 transition-colors flex items-center gap-1.5 shadow-md">
                <FileText size={16} /> Export Excel
              </button>
              <div className="relative flex-1 sm:flex-none sm:w-48">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" size={14} />
                <input type="text" placeholder="Search..." className="w-full bg-slate-800 border border-slate-700 text-sm text-white rounded-lg py-2 pl-9 pr-3 focus:outline-none focus:border-indigo-500" value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} />
              </div>
              <select className="bg-slate-800 border border-slate-700 text-sm text-white rounded-lg py-2 px-3 focus:outline-none focus:border-indigo-500" value={effectiveBatchFilter} onChange={(e) => setBatchFilter(e.target.value)}>
                {batches.length > 1 && <option value="">All Batches</option>}
                {batches.map(b => <option key={b._id} value={b._id}>{b.batchName}</option>)}
              </select>
              {scopedClusters.length > 0 && (
                <select className="bg-slate-800 border border-slate-700 text-sm text-white rounded-lg py-2 px-3 focus:outline-none focus:border-indigo-500" value={clusterFilter} onChange={(e) => setClusterFilter(e.target.value)}>
                  <option value="all">All Clusters</option>
                  {scopedClusters.map(c => <option key={c._id} value={c._id}>{c.name}</option>)}
                  <option value="unassigned">Unassigned</option>
                </select>
              )}
              <select className="bg-slate-800 border border-slate-700 text-sm text-white rounded-lg py-2 px-3 focus:outline-none focus:border-indigo-500" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                <option value="">All Status</option>
                <option value="active">Active</option>
                <option value="offline">Offline</option>
              </select>
            </div>
          </div>
 
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredStudents.map(student => {
              const batch = batches.find(b => student.batchId && b._id === student.batchId.toString());
              return (
                <div key={student._id} className="bg-slate-800 border border-slate-700 rounded-2xl p-5 hover:border-indigo-500/50 transition-colors relative overflow-hidden">
                  <div className="flex items-start gap-4 mb-4">
                    <div className={`w-12 h-12 rounded-full flex items-center justify-center font-bold text-lg shrink-0 border ${student.isActive ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30' : 'bg-slate-700 text-slate-400 border-slate-600'}`}>
                      {student.name.charAt(0)}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="font-bold text-white text-sm truncate">{student.name}</p>
                        {student.clusterName && (
                          <ClusterBadge name={student.clusterName} color={student.clusterColor || 'indigo'} size="xs" />
                        )}
                        {student.isActive && <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0"></div>}
                      </div>
                      <p className="text-xs text-slate-400 font-mono">{student.rollNumber}</p>
                      <p className="text-[10px] text-slate-500 truncate mb-1">{student.email}</p>
                      <div className="flex items-center gap-1 text-[11px] font-semibold text-orange-500">
                        <Flame size={12} fill="currentColor" className="text-orange-500 animate-pulse" />
                        <span>{student.leetcodeStreak || 0}d Streak ({student.totalLeetcodeSubmissions || 0} Solved)</span>
                      </div>
                    </div>
                    <span className={`px-2 py-1 rounded-lg text-[10px] font-bold uppercase border ${student.isActive ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30' : 'bg-slate-700 text-slate-400 border-slate-600'}`}>
                      {student.isActive ? 'Active' : 'Offline'}
                    </span>
                  </div>
 
                  <div className="grid grid-cols-4 gap-1.5 mb-4">
                    <div className="bg-slate-900/60 p-1.5 rounded-lg text-center border border-slate-700/30">
                      <p className="text-xs font-black text-indigo-400">{student.daysPresent}d</p>
                      <p className="text-[8px] text-slate-500 uppercase tracking-wider">Attend.</p>
                    </div>
                    <div className="bg-slate-900/60 p-1.5 rounded-lg text-center border border-slate-700/30">
                      <p className="text-xs font-black text-amber-400">{student.avgGrade}%</p>
                      <p className="text-[8px] text-slate-500 uppercase tracking-wider">Avg Grade</p>
                    </div>
                    <div className="bg-slate-900/60 p-1.5 rounded-lg text-center border border-slate-700/30">
                      <p className="text-xs font-black text-purple-400">{formatScore(student.totalMockDriveScore)}</p>
                      <p className="text-[8px] text-slate-500 uppercase tracking-wider">Mock Dr.</p>
                    </div>
                    <div className="bg-slate-900/60 p-1.5 rounded-lg text-center border border-slate-700/30">
                      <p className="text-xs font-black text-emerald-400">{formatScore(student.overallScore)}</p>
                      <p className="text-[8px] text-slate-500 uppercase tracking-wider">Overall</p>
                    </div>
                  </div>
 
                  <div className="flex items-center justify-between">
                    <div className="flex gap-1">
                      {student.leetcode && <a href={student.leetcode} target="_blank" rel="noreferrer" className="p-1.5 bg-slate-700 hover:bg-[#ffa116] hover:text-white text-slate-400 rounded transition-colors"><Code size={12} /></a>}
                      {student.github && <a href={student.github} target="_blank" rel="noreferrer" className="p-1.5 bg-slate-700 hover:bg-white hover:text-black text-slate-400 rounded transition-colors"><GitBranch size={12} /></a>}
                      {student.linkedin && <a href={student.linkedin} target="_blank" rel="noreferrer" className="p-1.5 bg-slate-700 hover:bg-[#0a66c2] hover:text-white text-slate-400 rounded transition-colors"><Globe size={12} /></a>}
                    </div>
                    <button onClick={() => openStudentProfile(student.rollNumber)} className="px-3 py-1.5 bg-indigo-600/20 text-indigo-400 hover:bg-indigo-600 hover:text-white text-xs font-bold rounded-lg transition-colors border border-indigo-500/30 flex items-center gap-1">
                      <Eye size={12} /> View
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      );

      // ═══ BATCHES ══════════════════════════════════════════
      case 'batches': return (
        <div className="space-y-4">
          <h2 className="text-lg font-bold text-white">Batch Monitoring</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
            {batches.map(batch => (
              <div key={batch._id} className="bg-slate-800 border border-slate-700 p-5 rounded-2xl hover:border-emerald-500/50 transition-colors">
                <div className="flex justify-between items-start mb-4">
                  <div>
                    <h3 className="font-bold text-lg text-white">{batch.batchName}</h3>
                    <p className="text-xs text-slate-400">{batch.description}</p>
                  </div>
                  <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${batch.status === 'Active' ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30' : 'bg-slate-700 text-slate-400 border-slate-600'}`}>{batch.status}</span>
                </div>

                <div className="grid grid-cols-2 gap-3 mb-4">
                  {[
                    { label: 'Students', value: batch.studentCount, color: 'white' },
                    { label: 'Live Now', value: batch.activeCount, color: 'emerald' },
                    { label: 'Tasks', value: batch.taskCount, color: 'indigo' },
                    { label: 'Avg Grade', value: `${batch.avgGrade}%`, color: 'amber' },
                  ].map((item, i) => (
                    <div key={i} className="bg-slate-900 rounded-lg p-3 text-center">
                      <p className={`text-lg font-black text-${item.color}-400`}>{item.value}</p>
                      <p className="text-[9px] text-slate-500 uppercase">{item.label}</p>
                    </div>
                  ))}
                </div>

                <div className="flex justify-between text-xs text-slate-400 border-t border-slate-700 pt-3">
                  <span>{batch.startDate ? new Date(batch.startDate).toLocaleDateString() : 'N/A'}</span>
                  <span>→</span>
                  <span>{batch.endDate ? new Date(batch.endDate).toLocaleDateString() : 'N/A'}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      );

      // ═══ LIVE ACTIVITY ═══════════════════════════════════
      case 'live': return (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></div> Live Activity Center
            </h2>
            <button onClick={() => fetchData({ forceFresh: true })} className="px-3 py-1.5 bg-slate-800 border border-slate-700 text-slate-300 text-xs font-bold rounded-lg hover:bg-slate-700 flex items-center gap-1"><RefreshCw size={12} className={syncing ? 'animate-spin' : ''} /> Refresh</button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {activeStudents.length === 0 ? <p className="col-span-full text-center text-slate-500 py-12">No students currently active.</p> :
              activeStudents.map(log => {
                const logStudentIdStr = (log.studentId?._id || log.studentId)?.toString();
                const student = students.find(s => s._id?.toString() === logStudentIdStr);
                const lastSub = submissions.find(s => student && (s.studentId?._id || s.studentId)?.toString() === student._id?.toString());
                return (
                  <div key={log._id} className="bg-slate-800 border border-emerald-500/30 rounded-2xl p-5 relative overflow-hidden">
                    <div className="absolute top-0 right-0 w-16 h-16 bg-emerald-500/5 rounded-bl-[100px]"></div>
                    <div className="flex items-center gap-3 mb-3">
                      <div className="w-10 h-10 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center font-bold border border-emerald-500/30">{log.studentId?.name?.charAt(0) || '?'}</div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <p className="text-sm font-bold text-white truncate">{log.studentId?.name}</p>
                          {(() => {
                            const sIdStr = (log.studentId?._id || log.studentId)?.toString();
                            const cMeta = sIdStr ? studentClusterLookup.get(sIdStr) : null;
                            return cMeta?.clusterName ? (
                              <ClusterBadge name={cMeta.clusterName} color={cMeta.clusterColor || 'indigo'} size="xs" />
                            ) : null;
                          })()}
                        </div>
                        <p className="text-[10px] text-slate-400 font-mono">{log.studentId?.rollNumber}</p>
                      </div>
                    </div>
                    <div className="space-y-2">
                      <div className="flex justify-between text-xs"><span className="text-slate-500">Status</span><span className="text-emerald-400 font-bold">● Active</span></div>
                      <div className="flex justify-between text-xs"><span className="text-slate-500">Checked In</span><span className="text-white font-bold">{log.checkInTime ? new Date(log.checkInTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'N/A'}</span></div>
                      {lastSub && <div className="flex justify-between text-xs"><span className="text-slate-500">Last Task</span><span className="text-indigo-400 font-bold truncate ml-2">{lastSub.taskId?.title}</span></div>}
                      <div className="flex justify-between text-xs"><span className="text-slate-500">Last Activity</span><span className="text-slate-300 font-bold">{timeAgo(log.lastCheckInTime || log.checkInTime)}</span></div>
                    </div>
                  </div>
                );
              })
            }
          </div>
        </div>
      );

      // ═══ ATTENDANCE ══════════════════════════════════════
      case 'attendance': {
        const studentMetaMap = new Map();
        scopedStudents.forEach(s => studentMetaMap.set(String(s._id), s));

        // Scope summary logs to allowed/selected students if no batchFilter is set
        const allowedStudentIds = new Set(scopedStudents.map(s => String(s._id)));
        const scopedAttLogs = attendanceSummaryLogs.filter(log =>
          effectiveBatchFilter ? true : allowedStudentIds.has(String(log.studentId))
        );

        const attTotal = scopedAttLogs.length;
        const attActive = scopedAttLogs.filter(l => l.isActive).length;
        const attPresent = scopedAttLogs.filter(l => l.status === 'Present' || l.isActive).length;
        const attAbsent = scopedAttLogs.filter(l => l.status === 'Absent' && !l.isActive && !l.isLeave).length;
        const attInvalid = scopedAttLogs.filter(l => l.status === 'Invalid').length;
        const attLeave = scopedAttLogs.filter(l => l.status === 'Leave' || (l.isLeave && !l.isActive && l.status !== 'Present')).length;
        const attWfh = scopedAttLogs.filter(l => l.accessType === 'wfh' || (l.wfhSeconds || 0) > 0).length;

        const filteredAttLogs = scopedAttLogs.filter(l => {
          const q = attendanceSearch.trim().toLowerCase();
          if (q && !(l.name || '').toLowerCase().includes(q) && !(l.rollNumber || '').toLowerCase().includes(q)) {
            return false;
          }
          if (attendanceStatusFilter === 'present') return l.status === 'Present' || l.isActive;
          if (attendanceStatusFilter === 'absent') return l.status === 'Absent' && !l.isActive && !l.isLeave;
          if (attendanceStatusFilter === 'invalid') return l.status === 'Invalid';
          if (attendanceStatusFilter === 'permission') return l.status === 'Leave' || (l.isLeave && !l.isActive && l.status !== 'Present');
          if (attendanceStatusFilter === 'wfh') return l.accessType === 'wfh' || (l.wfhSeconds || 0) > 0;
          if (attendanceStatusFilter === 'onsite') return (l.onsiteSeconds || 0) > 0 || l.accessType === 'on-site';
          return true;
        }).sort((a, b) => (b.totalSeconds || 0) - (a.totalSeconds || 0) || (a.name || '').localeCompare(b.name || ''));

        const fmtClock = (dt) => dt ? new Date(dt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '--:--';

        return (
          <div className="space-y-4">
            {/* Header & Controls */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-white">Attendance Monitoring</h2>
                <p className="text-xs text-slate-400">Detailed On-Site &amp; WFH workload tracking, status filters, and date records</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {batches.length > 1 && (
                  <select
                    className="bg-slate-800 border border-slate-700 text-xs text-white rounded-lg py-2 px-3 focus:outline-none focus:border-indigo-500 font-semibold cursor-pointer"
                    value={effectiveBatchFilter}
                    onChange={(e) => setBatchFilter(e.target.value)}
                  >
                    <option value="">All Batches</option>
                    {batches.map(b => <option key={b._id} value={b._id}>{b.batchName}</option>)}
                  </select>
                )}
                <div className="flex items-center gap-1.5 bg-slate-800 border border-slate-700 rounded-lg px-2.5 py-1.5">
                  <Calendar size={14} className="text-indigo-400 shrink-0" />
                  <input
                    type="date"
                    value={attendanceDate}
                    onChange={(e) => setAttendanceDate(e.target.value)}
                    max={new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().split('T')[0]}
                    className="bg-transparent text-xs font-bold text-white focus:outline-none cursor-pointer"
                  />
                </div>
                <button
                  onClick={fetchMonitorAttendance}
                  disabled={attendanceLoading}
                  className="p-2 bg-slate-800 border border-slate-700 rounded-lg text-slate-300 hover:text-white cursor-pointer disabled:opacity-50"
                  title="Refresh Date Attendance"
                >
                  <RefreshCw size={15} className={attendanceLoading ? 'animate-spin' : ''} />
                </button>
              </div>
            </div>

            {/* Summary Stat Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              <div className="bg-slate-800 border border-slate-700 rounded-xl p-3">
                <p className="text-[10px] uppercase font-bold text-slate-400">Strength</p>
                <p className="text-xl font-black text-white mt-0.5">{attTotal}</p>
              </div>
              <div className="bg-slate-800 border border-slate-700 rounded-xl p-3">
                <p className="text-[10px] uppercase font-bold text-emerald-400">Present</p>
                <p className="text-xl font-black text-emerald-400 mt-0.5">{attPresent} <span className="text-[10px] font-medium text-slate-400">({attActive} active)</span></p>
              </div>
              <div className="bg-slate-800 border border-slate-700 rounded-xl p-3">
                <p className="text-[10px] uppercase font-bold text-rose-400">Absent</p>
                <p className="text-xl font-black text-rose-400 mt-0.5">{attAbsent}</p>
              </div>
              <div className="bg-slate-800 border border-slate-700 rounded-xl p-3">
                <p className="text-[10px] uppercase font-bold text-amber-400">Invalid (&gt;10h)</p>
                <p className="text-xl font-black text-amber-400 mt-0.5">{attInvalid}</p>
              </div>
              <div className="bg-slate-800 border border-slate-700 rounded-xl p-3">
                <p className="text-[10px] uppercase font-bold text-indigo-400">Permission</p>
                <p className="text-xl font-black text-indigo-400 mt-0.5">{attLeave}</p>
              </div>
              <div className="bg-slate-800 border border-slate-700 rounded-xl p-3">
                <p className="text-[10px] uppercase font-bold text-cyan-400">WFH</p>
                <p className="text-xl font-black text-cyan-400 mt-0.5">{attWfh}</p>
              </div>
            </div>

            {/* Search & Status Filters */}
            <div className="bg-slate-800 border border-slate-700 rounded-2xl p-3 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
              <div className="relative flex-1 min-w-[200px]">
                <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={attendanceSearch}
                  onChange={(e) => setAttendanceSearch(e.target.value)}
                  placeholder="Search student name or roll number..."
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl pl-9 pr-3 py-1.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
                />
              </div>
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                {[
                  { id: 'all', label: `All (${attTotal})` },
                  { id: 'present', label: `Present (${attPresent})` },
                  { id: 'absent', label: `Absent (${attAbsent})` },
                  { id: 'invalid', label: `Invalid (${attInvalid})` },
                  { id: 'permission', label: `Permission (${attLeave})` },
                  { id: 'wfh', label: `WFH (${attWfh})` },
                  { id: 'onsite', label: 'On-Site' }
                ].map(tab => (
                  <button
                    key={tab.id}
                    onClick={() => setAttendanceStatusFilter(tab.id)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold whitespace-nowrap transition-all cursor-pointer ${
                      attendanceStatusFilter === tab.id
                        ? 'bg-indigo-600 text-white shadow-sm'
                        : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-700'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Detailed Attendance Table */}
            <div className="bg-slate-800 border border-slate-700 rounded-2xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left whitespace-nowrap">
                  <thead>
                    <tr className="bg-slate-900 text-xs uppercase tracking-wider text-slate-500">
                      <th className="py-3 px-4 font-semibold">Student</th>
                      <th className="py-3 px-4 font-semibold text-center">Day Status</th>
                      <th className="py-3 px-4 font-semibold text-center">On-Site Workload</th>
                      <th className="py-3 px-4 font-semibold text-center">WFH Workload</th>
                      <th className="py-3 px-4 font-semibold text-center">Date Time &amp; In/Out</th>
                      <th className="py-3 px-4 font-semibold text-center">Days Present / Avg</th>
                    </tr>
                  </thead>
                  <tbody>
                    {attendanceLoading ? (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-slate-400 text-xs font-semibold">
                          <Loader2 size={20} className="animate-spin mx-auto mb-2 text-indigo-400" />
                          Loading attendance records for {attendanceDate}...
                        </td>
                      </tr>
                    ) : filteredAttLogs.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-slate-400 text-xs font-semibold">
                          No attendance records match the current filters for {attendanceDate}.
                        </td>
                      </tr>
                    ) : (
                      filteredAttLogs.map(log => {
                        const meta = studentMetaMap.get(String(log.studentId)) || {};
                        const statusPillClass = log.isActive
                          ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30'
                          : log.status === 'Present'
                            ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30'
                            : log.status === 'Invalid'
                              ? 'bg-amber-500/20 text-amber-400 border-amber-500/30'
                              : log.status === 'Leave' || log.isLeave
                                ? 'bg-indigo-500/20 text-indigo-400 border-indigo-500/30'
                                : 'bg-rose-500/20 text-rose-400 border-rose-500/30';

                        return (
                          <tr key={log._id} className="border-t border-slate-700/50 hover:bg-slate-700/20 transition-colors">
                            <td className="py-3 px-4">
                              <div className="flex items-center gap-3">
                                <div className="w-8 h-8 rounded-full bg-indigo-500/20 text-indigo-400 flex items-center justify-center font-bold text-sm">
                                  {(log.name || 'S').charAt(0)}
                                </div>
                                <div>
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <p className="text-sm font-bold text-white">{log.name}</p>
                                    {(log.clusterName || meta.clusterName) && (
                                      <ClusterBadge
                                        name={log.clusterName || meta.clusterName}
                                        color={meta.clusterColor || 'indigo'}
                                        size="xs"
                                      />
                                    )}
                                  </div>
                                  <p className="text-[10px] text-slate-400 font-mono">{log.rollNumber}</p>
                                </div>
                              </div>
                            </td>
                            <td className="py-3 px-4 text-center">
                              <div className="flex flex-col items-center gap-1">
                                <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border uppercase ${statusPillClass}`}>
                                  {log.isActive ? 'Active' : log.status === 'Leave' ? 'Permission' : log.status}
                                </span>
                                {log.onsiteAllocated && log.wfhAllocated && (
                                  <span className={`text-[9px] font-bold ${log.bothMet ? 'text-emerald-400' : 'text-slate-400'}`}>
                                    {log.bothMet ? 'Both Met' : 'Incomplete'}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-3 px-4 text-center">
                              {log.onsiteAllocated ? (
                                <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold ${
                                  log.onsiteMet ? 'bg-emerald-500/10 text-emerald-400' : 'bg-rose-500/10 text-rose-400'
                                }`}>
                                  <Building2 size={12} />
                                  {formatTime(log.onsiteSeconds)} / {log.onsiteMinHours || 4}h
                                  {log.onsiteMet ? <Check size={12} /> : <X size={12} />}
                                </span>
                              ) : (
                                <span className="text-xs text-slate-500">—</span>
                              )}
                            </td>
                            <td className="py-3 px-4 text-center">
                              {log.wfhAllocated ? (
                                <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold ${
                                  log.wfhMet ? 'bg-emerald-500/10 text-emerald-400' : 'bg-rose-500/10 text-rose-400'
                                }`}>
                                  <Home size={12} />
                                  {formatTime(log.wfhSeconds)} / {log.wfhMinHours || 4}h
                                  {log.wfhMet ? <Check size={12} /> : <X size={12} />}
                                </span>
                              ) : (
                                <span className="text-xs text-slate-500">—</span>
                              )}
                            </td>
                            <td className="py-3 px-4 text-center">
                              <p className="text-xs font-bold text-emerald-400">{formatTime(log.totalSeconds)}</p>
                              <p className="text-[10px] text-slate-400">
                                {fmtClock(log.firstCheckIn)} – {log.isActive ? 'Active' : fmtClock(log.lastCheckOut)}
                              </p>
                            </td>
                            <td className="py-3 px-4 text-center">
                              <span className="font-bold text-white text-xs">{meta.daysPresent ?? 0}d</span>
                              <span className="text-slate-500 mx-1">•</span>
                              <span className="font-bold text-amber-400 text-xs">{meta.avgGrade ?? 0}%</span>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        );
      }

      // ═══ TASKS ═══════════════════════════════════════════
      case 'tasks': {
        const filteredTasks = tasks.filter(task => !effectiveBatchFilter || (task.batchId && (task.batchId._id || task.batchId).toString() === effectiveBatchFilter.toString()));
        return (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-white">Task Monitoring ({filteredTasks.length})</h2>
              <select 
                className="bg-slate-800 border border-slate-700 text-sm text-white rounded-lg py-2 px-3 focus:outline-none focus:border-indigo-500 font-medium" 
                value={effectiveBatchFilter} 
                onChange={(e) => setBatchFilter(e.target.value)}
              >
                {batches.length > 1 && <option value="">All Batches</option>}
                {batches.map(b => <option key={b._id} value={b._id}>{b.batchName}</option>)}
              </select>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredTasks.map(task => {
                const taskIdStr = (task._id?._id || task._id)?.toString();
                const isScheduled = task.scheduledAt && new Date(task.scheduledAt) > new Date();
                const taskSubs = submissions.filter(s => {
                  const sTaskId = (s.taskId?._id || s.taskId)?.toString();
                  return sTaskId === taskIdStr;
                });
                const gradedSubs = taskSubs.filter(s => s.status === 'graded');

                const submissionCount = task.submissionCount !== undefined ? task.submissionCount : taskSubs.length;
                const gradedCount = task.gradedCount !== undefined ? task.gradedCount : gradedSubs.length;

                const taskBatchId = (task.batchId?._id || task.batchId)?.toString();
                const batchStudents = students.filter(s => {
                  const sBatchId = (s.batchId?._id || s.batchId)?.toString();
                  return sBatchId && taskBatchId && sBatchId === taskBatchId;
                });
                const completionPct = batchStudents.length > 0 ? Math.round((submissionCount / batchStudents.length) * 100) : 0;
                
                return (
                  <div key={task._id} className={`border rounded-2xl p-5 flex flex-col justify-between min-h-[190px] ${isScheduled ? 'border-amber-500/50 bg-amber-950/5' : 'bg-slate-800 border-slate-700'}`}>
                    <div>
                      <div className="flex justify-between items-start mb-3">
                        <div className="flex-1 min-w-0">
                          <h3 className="font-bold text-white text-sm line-clamp-2 flex items-center gap-2 flex-wrap">
                            {task.title}
                            {isScheduled && (
                              <span className="bg-amber-500/20 text-amber-400 text-[10px] font-bold px-2 py-0.5 rounded border border-amber-500/30 uppercase tracking-wide">Scheduled</span>
                            )}
                          </h3>
                          <p className="text-[10px] text-slate-400 mt-1">{task.batchId?.batchName || 'Unknown Batch'} · {task.category}</p>
                        </div>
                        <span className="text-xs font-bold text-indigo-400 bg-indigo-500/10 px-2 py-1 rounded border border-indigo-500/20 shrink-0 ml-2">{task.maxMarks}M</span>
                      </div>

                      <div className="grid grid-cols-3 gap-2 mb-3">
                        <div className="bg-slate-900 p-2 rounded text-center"><p className="text-sm font-black text-white">{submissionCount}</p><p className="text-[9px] text-slate-500">Submitted</p></div>
                        <div className="bg-slate-900 p-2 rounded text-center"><p className="text-sm font-black text-emerald-400">{gradedCount}</p><p className="text-[9px] text-slate-500">Graded</p></div>
                        <div className="bg-slate-900 p-2 rounded text-center"><p className="text-sm font-black text-amber-400">{completionPct}%</p><p className="text-[9px] text-slate-500">Complete</p></div>
                      </div>
                    </div>

                    <div>
                      <div className="w-full bg-slate-700 rounded-full h-1.5 mb-2">
                        <div className="bg-indigo-500 h-1.5 rounded-full transition-all" style={{ width: `${Math.min(completionPct, 100)}%` }}></div>
                      </div>
                      <div className="flex justify-between text-[10px] text-slate-500">
                        <span>Due: {task.dueDate ? new Date(task.dueDate).toLocaleDateString() : 'N/A'}</span>
                        <span>{isScheduled ? `Release: ${new Date(task.scheduledAt).toLocaleString()}` : `Created: ${new Date(task.createdAt).toLocaleDateString()}`}</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      }

      // ═══ LEETCODE ════════════════════════════════════════
      case 'leetcode': return (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-white">LeetCode Challenges Monitoring ({leetcodeProblems ? leetcodeProblems.length : 0})</h2>
            <select 
              className="bg-slate-800 border border-slate-700 text-sm text-white rounded-lg py-2 px-3 focus:outline-none focus:border-indigo-500 font-medium" 
              value={effectiveBatchFilter} 
              onChange={(e) => setBatchFilter(e.target.value)}
            >
              {batches.length > 1 && <option value="">All Batches</option>}
              {batches.map(b => <option key={b._id} value={b._id}>{b.batchName}</option>)}
            </select>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {!leetcodeProblems || leetcodeProblems.length === 0 ? (
              <p className="col-span-full text-center text-slate-500 py-12">No LeetCode problems allocated.</p>
            ) : (
              leetcodeProblems
                .filter(p => !batchFilter || (p.batchId && (p.batchId._id || p.batchId).toString() === batchFilter))
                .map(problem => {
                  const isScheduled = problem.scheduledAt && new Date(problem.scheduledAt) > new Date();
                  const isActive = new Date(problem.deadline) > new Date() && !isScheduled;
                  const problemSubCount = typeof problem.submissionCount === 'number'
                    ? problem.submissionCount
                    : (leetcodeSubmissions ? leetcodeSubmissions.filter(s => {
                        const pId = s.problemId?._id || s.problemId;
                        return pId && pId.toString() === problem._id.toString();
                      }).length : 0);
                  const batchStudents = students.filter(s => s.batchId && problem.batchId && s.batchId.toString() === (problem.batchId._id || problem.batchId).toString());
                  const completionPct = batchStudents.length > 0 ? Math.round((problemSubCount / batchStudents.length) * 100) : 0;
                  
                  return (
                    <div key={problem._id} className={`border rounded-2xl p-5 flex flex-col justify-between min-h-[190px] ${isScheduled ? 'border-amber-500/50 bg-amber-950/5' : 'bg-slate-800 border-slate-700'}`}>
                      <div>
                        <div className="flex justify-between items-start mb-2">
                          <div className="flex-1 min-w-0">
                            <h3 className="font-bold text-white text-sm line-clamp-2 flex items-center gap-2 flex-wrap">
                              {problem.title}
                              {problem.clusterName && (
                                <ClusterBadge name={problem.clusterName} color={problem.clusterColor || 'indigo'} size="xs" />
                              )}
                              {isScheduled && <span className="bg-amber-500/20 text-amber-400 text-[10px] font-bold px-2 py-0.5 rounded border border-amber-500/30 uppercase tracking-wide">Scheduled</span>}
                              {isActive && <span className="bg-emerald-500/20 text-emerald-400 text-[10px] font-bold px-2 py-0.5 rounded border border-emerald-500/30 uppercase tracking-wide">Active</span>}
                            </h3>
                            <p className="text-[10px] text-slate-400 mt-1">{problem.batchId?.batchName || 'Unknown Batch'}</p>
                          </div>
                        </div>
                        
                        <a href={problem.problemLink} target="_blank" rel="noreferrer" className="text-xs text-indigo-400 hover:underline truncate block mb-4 max-w-full">
                          {problem.problemLink}
                        </a>
                      </div>

                      <div>
                        <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
                          <span>Submissions: <strong className="text-white font-bold">{problemSubCount}</strong> / {batchStudents.length}</span>
                          <span>{completionPct}% Complete</span>
                        </div>
                        <div className="w-full bg-slate-700 rounded-full h-1.5 mb-3">
                          <div className="bg-indigo-500 h-1.5 rounded-full transition-all" style={{ width: `${Math.min(completionPct, 100)}%` }}></div>
                        </div>
                        <div className="space-y-1 text-[10px] text-slate-500">
                          {isScheduled ? (
                            <>
                              <div className="flex justify-between">
                                <span>Release Schedule</span>
                                <span className="font-medium text-slate-400">{new Date(problem.scheduledAt).toLocaleString()}</span>
                              </div>
                              <div className="flex justify-between">
                                <span>Coins & XP Cutoff</span>
                                <span className="font-medium text-amber-400">{new Date(problem.rewardDeadline || problem.deadline).toLocaleString()}</span>
                              </div>
                            </>
                          ) : (
                            <>
                              {problem.rewardDeadline && new Date(problem.rewardDeadline).getTime() < new Date(problem.deadline).getTime() && (
                                <div className="flex justify-between">
                                  <span>Coins & XP Cutoff</span>
                                  <span className="font-medium text-amber-400">{new Date(problem.rewardDeadline).toLocaleString()}</span>
                                </div>
                              )}
                              <div className="flex justify-between">
                                <span>24h Streak / Close</span>
                                <span className="font-medium text-slate-400">{new Date(problem.deadline).toLocaleString()}</span>
                              </div>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
            )}
          </div>
        </div>
      );

      // ═══ SUBMISSIONS ═════════════════════════════════════
      case 'submissions': return (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between">
            <h2 className="text-lg font-bold text-white">Submission Monitoring</h2>
            <div className="flex gap-2">
              <div className="relative"><Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" size={14} /><input type="text" placeholder="Search..." className="bg-slate-800 border border-slate-700 text-sm text-white rounded-lg py-2 pl-9 pr-3 w-48 focus:outline-none focus:border-indigo-500" value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} /></div>
              {scopedClusters.length > 0 && (
                <select className="bg-slate-800 border border-slate-700 text-sm text-white rounded-lg py-2 px-3 focus:outline-none focus:border-indigo-500" value={clusterFilter} onChange={(e) => setClusterFilter(e.target.value)}>
                  <option value="all">All Clusters</option>
                  {scopedClusters.map(c => <option key={c._id} value={c._id}>{c.name}</option>)}
                  <option value="unassigned">Unassigned</option>
                </select>
              )}
              <select className="bg-slate-800 border border-slate-700 text-sm text-white rounded-lg py-2 px-3 focus:outline-none focus:border-indigo-500" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                <option value="">All Status</option>
                <option value="graded">Graded</option>
                <option value="submitted">Pending</option>
                <option value="resubmit">Resubmit</option>
              </select>
            </div>
          </div>

          <div className="bg-slate-800 border border-slate-700 rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left whitespace-nowrap">
                <thead><tr className="bg-slate-900 text-xs uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4 font-semibold">Student</th>
                  <th className="py-3 px-4 font-semibold">Task</th>
                  <th className="py-3 px-4 font-semibold text-center">Status</th>
                  <th className="py-3 px-4 font-semibold text-center">Grade</th>
                  <th className="py-3 px-4 font-semibold">Submitted</th>
                  <th className="py-3 px-4 font-semibold">Links</th>
                </tr></thead>
                <tbody>
                  {filteredSubmissions.slice(0, 100).map(sub => (
                    <tr key={sub._id} className="border-t border-slate-700/50 hover:bg-slate-700/20 transition-colors">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <p className="text-sm font-bold text-white">{sub.studentId?.name}</p>
                          {(() => {
                            const sIdStr = (sub.studentId?._id || sub.studentId)?.toString();
                            const cMeta = sIdStr ? studentClusterLookup.get(sIdStr) : null;
                            return cMeta?.clusterName ? <ClusterBadge name={cMeta.clusterName} color={cMeta.clusterColor} size="xs" /> : null;
                          })()}
                        </div>
                        <p className="text-[10px] text-slate-400 font-mono">{sub.studentId?.rollNumber}</p>
                      </td>
                      <td className="py-3 px-4"><p className="text-sm text-indigo-400 font-medium max-w-[200px] truncate">{sub.taskId?.title}</p><p className="text-[10px] text-slate-500">{sub.taskId?.category}</p></td>
                      <td className="py-3 px-4 text-center"><span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${sub.status === 'graded' ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30' : sub.status === 'resubmit' ? 'bg-rose-500/20 text-rose-400 border-rose-500/30' : 'bg-amber-500/20 text-amber-400 border-amber-500/30'}`}>{sub.status}</span></td>
                      <td className="py-3 px-4 text-center">{sub.grade ? <span className="font-bold text-emerald-400">{sub.grade.marksObtained}/{sub.taskId?.maxMarks}</span> : <span className="text-slate-500">-</span>}</td>
                      <td className="py-3 px-4 text-xs text-slate-400">{new Date(sub.submittedAt).toLocaleDateString()}</td>
                      <td className="py-3 px-4">
                        <div className="flex gap-1">
                          {sub.githubLink && <a href={sub.githubLink} target="_blank" rel="noreferrer" className="p-1 bg-slate-700 text-slate-400 hover:text-white rounded"><GitBranch size={12} /></a>}
                          {sub.liveLink && <a href={sub.liveLink} target="_blank" rel="noreferrer" className="p-1 bg-slate-700 text-slate-400 hover:text-white rounded"><Globe size={12} /></a>}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      );

      // ═══ GRADES ══════════════════════════════════════════
      case 'grades': return (
        <div className="space-y-4">
          <h2 className="text-lg font-bold text-white">Grade Monitoring</h2>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-4">
            {(() => {
              const graded = scopedSubmissions.filter(s => s.grade);
              const marks = graded.map(s => s.grade.marksObtained);
              const highest = marks.length ? Math.max(...marks) : 0;
              const lowest = marks.length ? Math.min(...marks) : 0;
              const avg = marks.length ? Math.round(marks.reduce((a, b) => a + b, 0) / marks.length) : 0;
              return [
                { label: 'Total Graded', value: dashboardStats.completedReviews, color: 'indigo' },
                { label: 'Highest Score', value: highest, color: 'emerald' },
                { label: 'Lowest Score', value: lowest, color: 'rose' },
                { label: 'Average Score', value: avg, color: 'amber' },
              ].map((s, i) => (
                <div key={i} className="bg-slate-800 border border-slate-700 rounded-2xl p-4 text-center">
                  <p className="text-[10px] text-slate-500 uppercase font-bold tracking-wider mb-1">{s.label}</p>
                  <p className={`text-3xl font-black text-${s.color}-400`}>{s.value}</p>
                </div>
              ));
            })()}
          </div>

          <div className="bg-slate-800 border border-slate-700 rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left whitespace-nowrap">
                <thead><tr className="bg-slate-900 text-xs uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4 font-semibold">Student</th>
                  <th className="py-3 px-4 font-semibold">Task</th>
                  <th className="py-3 px-4 font-semibold text-center">Score</th>
                  <th className="py-3 px-4 font-semibold">Feedback</th>
                  <th className="py-3 px-4 font-semibold">Reviewer</th>
                </tr></thead>
                <tbody>
                  {submissions.filter(s => s.grade).slice(0, 100).map(sub => (
                    <tr key={sub._id} className="border-t border-slate-700/50 hover:bg-slate-700/20 transition-colors">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <p className="text-sm font-bold text-white">{sub.studentId?.name}</p>
                          {(() => {
                            const sIdStr = (sub.studentId?._id || sub.studentId)?.toString();
                            const cMeta = sIdStr ? studentClusterLookup.get(sIdStr) : null;
                            return cMeta?.clusterName ? <ClusterBadge name={cMeta.clusterName} color={cMeta.clusterColor} size="xs" /> : null;
                          })()}
                        </div>
                        <p className="text-[10px] text-slate-400 font-mono">{sub.studentId?.rollNumber}</p>
                      </td>
                      <td className="py-3 px-4 text-sm text-indigo-400 font-medium max-w-[200px] truncate">{sub.taskId?.title}</td>
                      <td className="py-3 px-4 text-center"><span className="font-bold text-emerald-400 bg-emerald-500/10 px-2 py-1 rounded">{sub.grade.marksObtained}/{sub.taskId?.maxMarks}</span></td>
                      <td className="py-3 px-4 text-xs text-slate-400 max-w-[250px] truncate italic">"{sub.grade.feedback}"</td>
                      <td className="py-3 px-4 text-xs text-slate-300 font-medium">{sub.grade.reviewedBy?.name || 'Admin'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      );

      // ═══ ANALYTICS ═══════════════════════════════════════
      case 'analytics': return (
        <div className="space-y-6">
          <h2 className="text-lg font-bold text-white">Analytics Center</h2>

          {/* Platform Stats */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {[
              { label: 'Active Students', value: dashboardStats.activeStudents, color: 'emerald' },
              { label: 'Tasks Completed', value: dashboardStats.completedReviews, color: 'indigo' },
              { label: 'Total Submissions', value: dashboardStats.totalSubmissions, color: 'cyan' },
              { label: 'Overall Performance', value: `${dashboardStats.avgPerformance}%`, color: 'amber' },
            ].map((s, i) => (
              <div key={i} className="bg-slate-800 border border-slate-700 rounded-2xl p-5 text-center">
                <p className="text-[10px] text-slate-500 uppercase font-bold tracking-wider mb-2">{s.label}</p>
                <p className={`text-3xl font-black text-${s.color}-400`}>{s.value}</p>
              </div>
            ))}
          </div>

          {/* Student Performance Distribution */}
          <div className="bg-slate-800 border border-slate-700 rounded-2xl p-5">
            <h3 className="text-sm font-bold text-white mb-4 uppercase tracking-wider">Student Performance Distribution</h3>
            <div className="grid grid-cols-5 gap-3">
              {[
                { label: '90-100%', range: [90, 100], color: 'emerald' },
                { label: '70-89%', range: [70, 89], color: 'blue' },
                { label: '50-69%', range: [50, 69], color: 'amber' },
                { label: '30-49%', range: [30, 49], color: 'orange' },
                { label: '0-29%', range: [0, 29], color: 'rose' },
              ].map((tier, i) => {
                const count = scopedStudents.filter(s => (s.avgGrade || 0) >= tier.range[0] && (s.avgGrade || 0) <= tier.range[1]).length;
                const pct = scopedStudents.length > 0 ? Math.round((count / scopedStudents.length) * 100) : 0;
                return (
                  <div key={i} className="bg-slate-900 border border-slate-700 rounded-xl p-4 text-center">
                    <p className={`text-2xl font-black text-${tier.color}-400`}>{count}</p>
                    <p className="text-[10px] text-slate-500 uppercase font-bold mt-1">{tier.label}</p>
                    <div className="w-full bg-slate-700 rounded-full h-1 mt-2"><div className={`bg-${tier.color}-500 h-1 rounded-full`} style={{ width: `${pct}%` }}></div></div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Batch Comparison */}
          <div className="bg-slate-800 border border-slate-700 rounded-2xl p-5">
            <h3 className="text-sm font-bold text-white mb-4 uppercase tracking-wider">Batch-wise Analytics</h3>
            <div className="space-y-3">
              {batches.map(batch => (
                <div key={batch._id} className="bg-slate-900 border border-slate-700 rounded-xl p-4 flex items-center gap-4">
                  <div className="w-10 h-10 rounded-xl bg-indigo-500/20 text-indigo-400 flex items-center justify-center font-bold shrink-0">{batch.batchName?.charAt(0)}</div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold text-white">{batch.batchName}</p>
                    <div className="flex gap-4 mt-1 text-[10px] text-slate-400">
                      <span>{batch.studentCount} students</span>
                      <span>{batch.taskCount} tasks</span>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-4 shrink-0">
                    <div className="text-center"><p className="text-sm font-bold text-emerald-400">{batch.avgAttendanceDays}d</p><p className="text-[9px] text-slate-500">Attend.</p></div>
                    <div className="text-center"><p className="text-sm font-bold text-amber-400">{batch.avgGrade}%</p><p className="text-[9px] text-slate-500">Grade</p></div>
                    <div className="text-center"><p className="text-sm font-bold text-indigo-400">{batch.submissionCount}</p><p className="text-[9px] text-slate-500">Subs</p></div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      );

      // ═══ ACTIVITY LOGS ═══════════════════════════════════
      case 'logs': return (
        <div className="space-y-4">
          <h2 className="text-lg font-bold text-white">Activity Logs</h2>
          <div className="bg-slate-800 border border-slate-700 rounded-2xl p-5">
            <div className="space-y-1">
              {activityTimeline.length === 0 ? <p className="text-slate-500 text-center py-12">No activity logs for today.</p> :
                activityTimeline.map((event, i) => (
                  <div key={i} className="flex items-center gap-4 py-3 border-b border-slate-700/50 last:border-0 hover:bg-slate-700/10 px-3 rounded-lg transition-colors">
                    <div className="text-xs font-mono text-slate-400 w-16 shrink-0">{new Date(event.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div>
                    <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                      event.type === 'check-in' ? 'bg-emerald-500/20 text-emerald-400' :
                      event.type === 'check-out' ? 'bg-rose-500/20 text-rose-400' :
                      'bg-indigo-500/20 text-indigo-400'
                    }`}>
                      {event.type === 'check-in' ? <UserCheck size={14} /> : event.type === 'check-out' ? <UserX size={14} /> : <FileText size={14} />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm text-white">{event.description}</p>
                      <p className="text-[10px] text-slate-500 font-mono">{event.rollNumber}</p>
                    </div>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                      event.type === 'check-in' ? 'bg-emerald-500/10 text-emerald-400' :
                      event.type === 'check-out' ? 'bg-rose-500/10 text-rose-400' :
                      'bg-indigo-500/10 text-indigo-400'
                    }`}>{event.type.replace('-', ' ')}</span>
                  </div>
                ))
              }
            </div>
          </div>
        </div>
      );

      case 'mockDrives': return renderMockDrivesModule();

      case 'reports': return renderReportsModule();

      case 'enrollments': return renderEnrollmentsModule();

      case 'leaves': return renderLeavesModule();

      case 'disciplinary': return renderDisciplinaryModule();

      case 'syllabus': return renderSyllabusModule();

      default: return <p className="text-slate-500">Module not found.</p>;
    }
  };

  // ─── MAIN LAYOUT ──────────────────────────────────────────
  return (
    <div className={`h-screen w-full overflow-hidden bg-slate-900 text-slate-200 font-sans flex ${theme === 'light' ? 'verify-panel' : theme === 'orange' ? 'verify-panel-orange' : ''}`}>
      {theme === 'light' && <style>{VERIFY_LIGHT_CSS}</style>}
      {theme === 'orange' && <style>{VERIFY_ORANGE_CSS}</style>}
      {/* Sidebar - Frozen / Sticky */}
      <aside className={`fixed inset-y-0 left-0 z-40 w-64 bg-slate-800 border-r border-slate-700 flex flex-col transform transition-transform duration-300 ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'} lg:translate-x-0 lg:static lg:h-screen lg:shrink-0`}>
        <div className="p-5 border-b border-slate-700 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 bg-indigo-500/20 text-indigo-400 rounded-xl flex items-center justify-center"><ShieldCheck size={18} /></div>
            <div>
              <p className="font-bold text-white text-sm">Monitoring Center</p>
              <p className="text-[10px] text-slate-500 uppercase tracking-wider">Read-Only Access</p>
            </div>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto py-4 px-3 space-y-1 custom-scrollbar">
          {SIDEBAR_ITEMS.map(item => (
            <button key={item.id} onClick={() => { setActiveModule(item.id); setSidebarOpen(false); setSearchTerm(''); setStatusFilter(''); setBatchFilter(''); setMockBatchFilter(''); setMockDriveFilter(''); setMockStatusFilter(''); }}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${activeModule === item.id ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:bg-slate-700 hover:text-white'}`}>
              <item.icon size={16} />{item.label}
            </button>
          ))}
        </nav>

        <div className="p-4 border-t border-slate-700 space-y-3 shrink-0">
          <div className="flex items-center justify-between text-[10px] text-slate-500">
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></div>
              <span>{syncing ? 'Syncing live data...' : `Live · ${lastSyncedAt ? lastSyncedAt.toLocaleTimeString() : 'Connecting...'}`}</span>
            </div>
          </div>
          <button
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 hover:text-rose-300 border border-rose-500/20 rounded-xl text-xs font-bold transition-all cursor-pointer"
          >
            <LogOut size={14} /> Exit Monitoring
          </button>
        </div>
      </aside>

      {/* Mobile Overlay */}
      {sidebarOpen && <div className="fixed inset-0 z-30 bg-black/50 lg:hidden" onClick={() => setSidebarOpen(false)}></div>}

      {/* Main Content Area */}
      <main className="flex-1 min-w-0 h-screen flex flex-col overflow-hidden">
        {/* Top Bar - Frozen / Sticky */}
        <header className="shrink-0 z-20 bg-slate-900/80 backdrop-blur-sm border-b border-slate-800 px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button onClick={() => setSidebarOpen(!sidebarOpen)} className="lg:hidden p-2 bg-slate-800 border border-slate-700 text-slate-300 rounded-xl"><Layout size={16} /></button>
            <h1 className="text-lg font-bold text-white capitalize">{SIDEBAR_ITEMS.find(i => i.id === activeModule)?.label || 'Dashboard'}</h1>
          </div>
          <div className="flex items-center gap-2">
            {/* Global Batch Scope Switcher */}
            <select
              value={effectiveBatchFilter}
              onChange={(e) => {
                const val = e.target.value;
                setBatchFilter(val);
                try {
                  if (val) {
                    localStorage.setItem('selectedBatchId', val);
                    const bObj = batches.find(b => b._id === val);
                    if (bObj) localStorage.setItem('selectedBatchName', bObj.batchName);
                  } else {
                    localStorage.removeItem('selectedBatchId');
                    localStorage.removeItem('selectedBatchName');
                  }
                } catch (err) {}
              }}
              className="bg-slate-800 border border-slate-700 text-xs font-bold text-white rounded-xl py-1.5 px-2.5 focus:outline-none focus:border-indigo-500 cursor-pointer shadow-xs max-w-[140px] sm:max-w-[200px] truncate"
              title="Active Batch Scope"
            >
              {batches.length > 1 && <option value="">Scope: All Batches</option>}
              {batches.map(b => (
                <option key={b._id} value={b._id}>Scope: {b.batchName}</option>
              ))}
            </select>
            <div className="hidden sm:flex items-center gap-2 bg-slate-800 px-3 py-1.5 rounded-lg border border-slate-700 text-xs text-slate-400">
              <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></div>
              <span>{lastSyncedAt ? `Synced ${lastSyncedAt.toLocaleString()}` : new Date(liveTick).toLocaleString()}</span>
            </div>
            <button onClick={() => fetchData({ forceFresh: true })} title="Force Refresh Live Data" className="p-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 hover:text-white rounded-xl transition-colors cursor-pointer"><RefreshCw size={16} className={syncing ? 'animate-spin' : ''} /></button>
            <button 
              onClick={cycleTheme} 
              title={`Current Theme: ${theme.toUpperCase()} (Click to toggle Light / Orange / Dark)`} 
              className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 hover:text-white rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5"
            >
              {theme === 'light' ? <span className="flex items-center gap-1 text-amber-500"><Sun size={14} /> Light</span> : theme === 'orange' ? <span className="text-orange-400">🍊 Orange</span> : <span className="flex items-center gap-1 text-indigo-400"><Moon size={14} /> Dark</span>}
            </button>
            <button
              onClick={handleLogout}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-rose-500/15 hover:bg-rose-500/25 text-rose-400 hover:text-rose-300 border border-rose-500/30 rounded-xl text-xs font-bold transition-all cursor-pointer shadow-xs"
              title="Logout from Monitoring Center"
            >
              <LogOut size={14} />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </header>

        {/* Module Content - Scrollable Content Only */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-4 lg:px-6 lg:py-4 custom-scrollbar">
          {renderModule()}
        </div>
      </main>

      {/* ═══ STUDENT PROFILE MODAL ═══════════════════════════ */}
      {selectedStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-slate-900 border border-slate-700 rounded-3xl max-w-4xl w-full max-h-[90vh] overflow-y-auto custom-scrollbar shadow-2xl relative">
            <button onClick={() => setSelectedStudent(null)} className="absolute top-5 right-5 p-2 bg-slate-800 hover:bg-rose-500/20 text-slate-400 hover:text-rose-500 rounded-xl transition-colors z-10"><XCircle size={22} /></button>

            {detailsLoading ? (
              <div className="h-[400px] flex flex-col items-center justify-center text-slate-400"><Loader2 size={36} className="animate-spin text-indigo-500 mb-4" /><p className="text-sm">Loading Profile...</p></div>
            ) : studentDetails ? (
              <div className="p-6 sm:p-8">
                {/* Header */}
                <div className="flex flex-col sm:flex-row items-center sm:items-start gap-6 border-b border-slate-800 pb-6 mb-6">
                  <div className="w-20 h-20 rounded-full bg-slate-800 border-4 border-slate-700 overflow-hidden shrink-0">
                    {(() => {
                      const rawPhoto = studentDetails.profile.equippedAvatar || studentDetails.profile.profileImage;
                      const resolvedPhoto = resolveMediaUrl(rawPhoto, { fallback: '' });
                      return resolvedPhoto ? (
                        <img
                          src={resolvedPhoto}
                          alt=""
                          className="w-full h-full object-cover"
                          onError={(e) => handleMediaImgError(e, rawPhoto, '/logo.png')}
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-slate-500 font-bold text-3xl">{studentDetails.profile.name.charAt(0)}</div>
                      );
                    })()}
                  </div>
                  <div className="text-center sm:text-left flex-1">
                    <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 mb-1">
                      <h2 className="text-2xl font-black text-white flex items-center gap-2">{studentDetails.profile.name} <CheckCircle className="text-emerald-500" size={20} /></h2>
                      {studentDetails.profile.clusterName && (
                        <ClusterBadge
                          name={studentDetails.profile.clusterName}
                          color={studentDetails.profile.clusterColor || 'indigo'}
                          size="sm"
                        />
                      )}
                    </div>
                    <p className="text-slate-400 font-mono mb-3">{selectedStudent}</p>
                    <div className="flex flex-wrap justify-center sm:justify-start gap-2">
                      <span className="px-3 py-1 bg-slate-800 text-slate-300 rounded-lg text-xs font-bold border border-slate-700">{formatTime(studentDetails.attendance.totalSecondsLogged)} Logged</span>
                      <span className="px-3 py-1 bg-slate-800 text-slate-300 rounded-lg text-xs font-bold border border-slate-700">{studentDetails.attendance.daysPresent} Days Present</span>
                      <span className="px-3 py-1 bg-slate-800 text-slate-300 rounded-lg text-xs font-bold border border-slate-700">{studentDetails.tasks.length} Tasks Graded</span>
                      <span className="px-3 py-1 bg-slate-800 text-slate-300 rounded-lg text-xs font-bold border border-slate-700">{studentDetails.mockDrives ? studentDetails.mockDrives.length : 0} Mock Drives</span>
                      <span className="px-3 py-1 bg-slate-800 text-orange-400 rounded-lg text-xs font-bold border border-slate-700 flex items-center gap-1">
                        <Flame size={12} fill="currentColor" className="text-orange-500 animate-pulse" />
                        {studentDetails.profile.leetcodeStreak || 0}d Streak ({studentDetails.profile.totalLeetcodeSubmissions || 0} Solved)
                      </span>
                    </div>

                    {/* Contact & Links */}
                    <div className="flex flex-wrap gap-2 mt-3">
                      {studentDetails.profile.email && <span className="text-xs text-slate-400">{studentDetails.profile.email}</span>}
                      {studentDetails.profile.phone && <span className="text-xs text-slate-400">· {studentDetails.profile.phone}</span>}
                    </div>
                    <div className="flex gap-2 mt-2">
                      {studentDetails.profile.github && <a href={studentDetails.profile.github} target="_blank" rel="noreferrer" className="p-1.5 bg-slate-700 hover:bg-white hover:text-black text-slate-400 rounded-lg transition-colors"><GitBranch size={14} /></a>}
                      {studentDetails.profile.linkedin && <a href={studentDetails.profile.linkedin} target="_blank" rel="noreferrer" className="p-1.5 bg-slate-700 hover:bg-[#0a66c2] hover:text-white text-slate-400 rounded-lg transition-colors"><Globe size={14} /></a>}
                      {studentDetails.profile.leetcode && <a href={studentDetails.profile.leetcode} target="_blank" rel="noreferrer" className="p-1.5 bg-slate-700 hover:bg-[#ffa116] hover:text-white text-slate-400 rounded-lg transition-colors"><Code size={14} /></a>}
                      {studentDetails.profile.hackerrank && <a href={studentDetails.profile.hackerrank} target="_blank" rel="noreferrer" className="p-1.5 bg-slate-700 hover:bg-[#2ec866] hover:text-white text-slate-400 rounded-lg transition-colors"><Terminal size={14} /></a>}
                    </div>
                  </div>
                </div>

                {/* Tasks, Quizzes, and Mock Drives */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <div className="bg-slate-800 border border-slate-700 rounded-2xl p-5 flex flex-col h-[350px]">
                    <h3 className="text-sm font-bold text-white mb-3 flex items-center gap-2">
                      <ClipboardList className="text-indigo-400" size={16} />
                      <span>Graded Tasks ({studentDetails._tasksLoading ? '...' : studentDetails.tasks.length})</span>
                      {studentDetails._tasksLoading && <Loader2 size={14} className="animate-spin text-indigo-400 ml-auto" />}
                    </h3>
                    <div className="flex-1 overflow-y-auto pr-2 space-y-2 custom-scrollbar">
                      {studentDetails._tasksLoading && studentDetails.tasks.length === 0 ? (
                        <div className="space-y-2 pt-2">
                          {[0, 1, 2].map(skeletonIdx => (
                            <div key={skeletonIdx} className="bg-slate-900 border border-slate-700 p-3 rounded-xl animate-pulse space-y-2">
                              <div className="h-3.5 w-2/3 bg-slate-700 rounded" />
                              <div className="h-2.5 w-1/2 bg-slate-700 rounded opacity-60" />
                            </div>
                          ))}
                        </div>
                      ) : studentDetails.tasks.length === 0 ? <p className="text-slate-500 text-sm text-center mt-8">No graded tasks.</p> :
                        studentDetails.tasks.map((t, i) => (
                          <div key={i} className="bg-slate-900 border border-slate-700 p-3 rounded-xl">
                            <div className="flex justify-between items-start mb-1">
                              <h4 className="font-bold text-white text-sm line-clamp-1">{t.taskTitle}</h4>
                              <span className="shrink-0 bg-emerald-500/20 text-emerald-400 px-2 py-0.5 rounded text-[10px] font-bold border border-emerald-500/30 ml-2">{t.marksObtained}/{t.maxMarks}</span>
                            </div>
                            <p className="text-[10px] text-slate-400 italic line-clamp-1">"{t.feedback}"</p>
                          </div>
                        ))
                      }
                    </div>
                  </div>

                  <div className="bg-slate-800 border border-slate-700 rounded-2xl p-5 flex flex-col h-[350px]">
                    <h3 className="text-sm font-bold text-white mb-3 flex items-center gap-2"><Briefcase className="text-purple-400" size={16} /> Mock Drives ({studentDetails.mockDrives ? studentDetails.mockDrives.length : 0})</h3>
                    <div className="flex-1 overflow-y-auto pr-2 space-y-2 custom-scrollbar">
                      {!studentDetails.mockDrives || studentDetails.mockDrives.length === 0 ? <p className="text-slate-500 text-sm text-center mt-8">No mock drives.</p> :
                        studentDetails.mockDrives.map((m, i) => (
                          <div key={i} className="bg-slate-900 border border-slate-700 p-3 rounded-xl">
                            <div className="flex justify-between items-start mb-1">
                              <h4 className="font-bold text-white text-sm line-clamp-1">{m.mockDriveId?.title || 'Mock Drive'}</h4>
                              <span className="shrink-0 bg-purple-500/20 text-purple-400 px-2 py-0.5 rounded text-[10px] font-bold border border-purple-500/30 ml-2">{m.totalMarks} Marks</span>
                            </div>
                            {m.roundScores && m.roundScores.length > 0 ? (
                              <div className="flex flex-wrap gap-1.5 text-[10px] text-slate-400 mt-2 border-t border-slate-700/60 pt-2">
                                {m.roundScores.map((r, rIdx) => (
                                  <div key={rIdx} className="bg-slate-800 border border-slate-700/80 px-2 py-0.5 rounded-md">
                                    <span>{r.name}: </span>
                                    <span className="text-white font-bold">{formatScore(r.score)}{r.maxMarks ? `/${r.maxMarks}` : ''}</span>
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <div className="grid grid-cols-4 gap-1 text-[10px] text-slate-400 mt-2 border-t border-slate-700/60 pt-2">
                                <div>MCQ: <span className="text-white font-semibold">{m.mcq}</span></div>
                                <div>Coding: <span className="text-white font-semibold">{m.coding}</span></div>
                                <div>Tech HR: <span className="text-white font-semibold">{m.techHr}</span></div>
                                <div>HR: <span className="text-white font-semibold">{m.hr}</span></div>
                              </div>
                            )}
                            <div className="flex justify-between text-[10px] text-slate-500 mt-2 border-t border-slate-700/60 pt-1.5">
                              <span>Pct: {m.percentage}%</span>
                              <span className={`font-semibold ${m.grade === 'Pass' ? 'text-emerald-400' : 'text-rose-400'}`}>{m.grade}</span>
                            </div>
                          </div>
                        ))
                      }
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="h-[300px] flex items-center justify-center text-slate-500">Failed to load student details.</div>
            )}
          </div>
        </div>
      )}

      {/* ═══ STUDENT PERFORMANCE REPORT VIEWER MODAL ═════════ */}
      {activeMonitorReport && (
        <PerformanceReportViewer
          report={activeMonitorReport}
          onClose={() => setActiveMonitorReport(null)}
          canEditFeedback={false}
        />
      )}

      {previewLeaveLetter && (
        <LeaveLetterModal
          attachmentUrl={previewLeaveLetter.url}
          title={previewLeaveLetter.title}
          onClose={() => setPreviewLeaveLetter(null)}
        />
      )}
    </div>
  );
};

export default Verification;
