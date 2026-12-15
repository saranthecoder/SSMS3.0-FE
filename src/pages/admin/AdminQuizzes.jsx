import { useState, useEffect, useMemo, useCallback } from 'react';
import axios from 'axios';
import Swal from 'sweetalert2';
import * as XLSX from 'xlsx';
import {
  Plus, Search, RefreshCw, Download, Trash2, Edit3, Eye, Clock,
  Calendar, FileSpreadsheet, ShieldAlert, Lock, Unlock, CheckCircle2,
  XCircle, PlayCircle, PauseCircle, Award, HelpCircle, Users, Loader2,
  ChevronDown, ChevronUp, Sparkles
} from 'lucide-react';
import Loader from '../../components/Loader';
import ClusterBadge from '../../components/ClusterBadge';
import { useGlobalBatch } from '../../context/GlobalBatchContext';

const toLocalDatetimeInputValue = (dateInput) => {
  const d = dateInput ? new Date(dateInput) : new Date();
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const formatDisplayDateTime = (dateInput) => {
  if (!dateInput) return '—';
  return new Date(dateInput).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });
};

const STATUS_BADGES = {
  live: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  upcoming: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30',
  ended: 'bg-slate-500/15 text-slate-600 dark:text-slate-300 border-slate-400/30',
  draft: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
  closed: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30'
};

const ATTEMPT_STATUS_BADGES = {
  submitted: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  auto_submitted: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  locked: 'bg-rose-500/15 text-rose-700 dark:text-rose-300',
  in_progress: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
  not_started: 'bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
};

const createEmptyQuestion = (defaultMarks = 1) => ({
  questionText: '',
  options: ['', '', '', ''],
  correctOptionIndex: 0,
  marks: Number(defaultMarks) > 0 ? Number(defaultMarks) : 1,
  explanation: ''
});

const AdminQuizzes = () => {
  const { selectedBatchId, batchesList } = useGlobalBatch();

  const [quizzes, setQuizzes] = useState([]);
  const [clusters, setClusters] = useState([]);
  const [filterClusters, setFilterClusters] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [batchFilter, setBatchFilter] = useState(() => (selectedBatchId && selectedBatchId !== 'all' ? selectedBatchId : 'all'));
  const [clusterFilter, setClusterFilter] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [stateFilter, setStateFilter] = useState('all');

  // Create / Edit Modal
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingQuizId, setEditingQuizId] = useState(null);
  const [editLoadingId, setEditLoadingId] = useState('');
  const [busyQuizId, setBusyQuizId] = useState('');
  const [unlockingAttemptId, setUnlockingAttemptId] = useState('');
  const [savingQuiz, setSavingQuiz] = useState(false);
  const [importingSheet, setImportingSheet] = useState(false);
  const [importWarnings, setImportWarnings] = useState([]);
  const [showSkippedDetails, setShowSkippedDetails] = useState(false);

  const [formState, setFormState] = useState(() => {
    const start = new Date(Date.now() + 5 * 60_000);
    return {
      title: '',
      description: '',
      instructions: 'Stay in fullscreen at all times. Tab switches, window changes, copy/paste, and Esc presses are monitored and will lock or auto-submit your test.',
      batchId: selectedBatchId && selectedBatchId !== 'all' ? selectedBatchId : '',
      clusterId: 'all',
      sourceSheetUrl: '',
      defaultMarksPerQuestion: 1,
      negativeMarking: 0,
      startTime: toLocalDatetimeInputValue(start),
      durationMinutes: 30,
      unlimitedAttempts: true,
      maxAttempts: 3,
      rewardCoins: 100,
      rewardXP: 10,
      requireFullscreen: true,
      maxViolationsAllowed: 3,
      autoSubmitOnMaxViolations: true,
      shuffleQuestions: false,
      shuffleOptions: false,
      resultVisibility: 'after_submit',
      status: 'published',
      questions: []
    };
  });

  // Results & Proctoring Modal
  const [resultsModalOpen, setResultsModalOpen] = useState(false);
  const [resultsLoading, setResultsLoading] = useState(false);
  const [resultsData, setResultsData] = useState(null);
  const [resultsSearch, setResultsSearch] = useState('');
  const [resultsStatusFilter, setResultsStatusFilter] = useState('all');

  useEffect(() => {
    if (selectedBatchId && selectedBatchId !== 'all') {
      setBatchFilter(selectedBatchId);
    }
  }, [selectedBatchId]);

  const fetchQuizzes = useCallback(async (isManual = false) => {
    if (isManual) setRefreshing(true);
    else setLoading(true);
    try {
      const q = batchFilter && batchFilter !== 'all' ? `?batchId=${batchFilter}` : '';
      const { data } = await axios.get(`/quizzes${q}`);
      setQuizzes(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Error loading quizzes:', err);
      Swal.fire('Error', err.response?.data?.message || 'Failed to load quizzes.', 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [batchFilter]);

  useEffect(() => {
    fetchQuizzes();
  }, [fetchQuizzes]);

  const fetchBatchClusters = useCallback(async (targetBatchId) => {
    if (!targetBatchId || targetBatchId === 'all') return [];
    try {
      const { data } = await axios.get(`/clusters?batchId=${targetBatchId}`);
      return Array.isArray(data?.clusters) ? data.clusters : (Array.isArray(data) ? data : []);
    } catch {
      return [];
    }
  }, []);

  useEffect(() => {
    if (editorOpen) {
      fetchBatchClusters(formState.batchId).then(setClusters);
    }
  }, [editorOpen, formState.batchId, fetchBatchClusters]);

  useEffect(() => {
    if (!batchFilter || batchFilter === 'all') {
      setFilterClusters([]);
      setClusterFilter('all');
      return;
    }
    fetchBatchClusters(batchFilter).then(setFilterClusters);
  }, [batchFilter, fetchBatchClusters]);

  const openCreateModal = () => {
    const start = new Date(Date.now() + 5 * 60_000);
    const defaultBatch = (batchFilter && batchFilter !== 'all')
      ? batchFilter
      : (batchesList[0]?._id || '');
    setEditingQuizId(null);
    setImportWarnings([]);
    setShowSkippedDetails(false);
    setFormState({
      title: '',
      description: '',
      instructions: 'Stay in fullscreen at all times. Tab switches, window changes, copy/paste, and Esc presses are monitored and will lock or auto-submit your test.',
      batchId: defaultBatch,
      clusterId: 'all',
      sourceSheetUrl: '',
      defaultMarksPerQuestion: 1,
      negativeMarking: 0,
      startTime: toLocalDatetimeInputValue(start),
      durationMinutes: 30,
      unlimitedAttempts: true,
      maxAttempts: 3,
      rewardCoins: 100,
      rewardXP: 10,
      requireFullscreen: true,
      maxViolationsAllowed: 3,
      autoSubmitOnMaxViolations: true,
      shuffleQuestions: false,
      shuffleOptions: false,
      resultVisibility: 'after_submit',
      status: 'published',
      questions: []
    });
    setEditorOpen(true);
  };

  const openEditModal = async (quizId) => {
    setEditLoadingId(quizId);
    try {
      const { data } = await axios.get(`/quizzes/${quizId}`);
      setEditingQuizId(data._id);
      setImportWarnings([]);
      setShowSkippedDetails(false);
      const isUnlimited = data.maxAttempts === null || data.maxAttempts === undefined || Number(data.maxAttempts) <= 0;
      setFormState({
        title: data.title || '',
        description: data.description || '',
        instructions: data.instructions || '',
        batchId: data.batchId?._id || data.batchId || '',
        clusterId: data.clusterId?._id || data.clusterId || 'all',
        sourceSheetUrl: data.sourceSheetUrl || '',
        defaultMarksPerQuestion: data.defaultMarksPerQuestion ?? 1,
        negativeMarking: data.negativeMarking ?? 0,
        startTime: toLocalDatetimeInputValue(data.startTime),
        durationMinutes: data.durationMinutes || 30,
        unlimitedAttempts: isUnlimited,
        maxAttempts: isUnlimited ? 3 : Number(data.maxAttempts),
        rewardCoins: data.rewardCoins ?? 100,
        rewardXP: data.rewardXP ?? 10,
        requireFullscreen: data.requireFullscreen ?? true,
        maxViolationsAllowed: data.maxViolationsAllowed ?? 3,
        autoSubmitOnMaxViolations: data.autoSubmitOnMaxViolations ?? true,
        shuffleQuestions: Boolean(data.shuffleQuestions),
        shuffleOptions: Boolean(data.shuffleOptions),
        resultVisibility: data.resultVisibility || 'after_submit',
        status: data.status || 'published',
        questions: (data.questions || []).map(q => ({
          _id: q._id,
          questionText: q.questionText || '',
          options: q.options?.length >= 2 ? [...q.options] : ['', '', '', ''],
          correctOptionIndex: Number(q.correctOptionIndex) || 0,
          marks: Number(q.marks) || 1,
          explanation: q.explanation || ''
        }))
      });
      setEditorOpen(true);
    } catch (err) {
      Swal.fire('Error', err.response?.data?.message || 'Could not load quiz details.', 'error');
    } finally {
      setEditLoadingId('');
    }
  };

  const handleImportGoogleSheet = async () => {
    if (!formState.sourceSheetUrl.trim()) {
      Swal.fire('Missing URL', 'Paste a Google Sheet link first.', 'warning');
      return;
    }
    setImportingSheet(true);
    setImportWarnings([]);
    try {
      const { data } = await axios.post('/quizzes/import-gsheet', {
        sheetUrl: formState.sourceSheetUrl.trim(),
        defaultMarksPerQuestion: Number(formState.defaultMarksPerQuestion) || 1
      });
      setFormState(prev => ({
        ...prev,
        questions: (data.questions || []).map(q => ({
          questionText: q.questionText,
          options: q.options.length >= 2 ? q.options : [...q.options, ''],
          correctOptionIndex: q.correctOptionIndex,
          marks: q.marks ?? (Number(prev.defaultMarksPerQuestion) || 1),
          explanation: q.explanation || ''
        }))
      }));
      setImportWarnings(data.skippedRows || []);
      Swal.fire({
        toast: true,
        position: 'top-end',
        icon: 'success',
        title: `Imported ${data.questions?.length || 0} questions (default ${data.defaultMarksPerQuestion} mark each)`,
        timer: 2500,
        showConfirmButton: false
      });
    } catch (err) {
      Swal.fire('Import Failed', err.response?.data?.message || 'Could not import Google Sheet.', 'error');
    } finally {
      setImportingSheet(false);
    }
  };

  const handleDownloadSampleCsv = () => {
    const sampleRows = [
      {
        Question: 'What is the worst-case time complexity of Binary Search?',
        'Option A': 'O(1)',
        'Option B': 'O(log n)',
        'Option C': 'O(n)',
        'Option D': 'O(n log n)',
        Answer: 'B',
        Marks: '',
        Explanation: 'Halving the search space takes log2(n) steps.'
      },
      {
        Question: 'Which HTTP method is idempotent and typically used to replace a resource?',
        'Option A': 'POST',
        'Option B': 'PUT',
        'Option C': 'CONNECT',
        'Option D': 'PATCH',
        Answer: 'B',
        Marks: '',
        Explanation: 'PUT is idempotent per HTTP spec.'
      }
    ];
    const ws = XLSX.utils.json_to_sheet(sampleRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Quiz_Template');
    XLSX.writeFile(wb, 'SRSMS_Quiz_GoogleSheet_Template.csv');
  };

  const handleApplyDefaultMarksAll = () => {
    const mark = Math.max(0.25, Number(formState.defaultMarksPerQuestion) || 1);
    setFormState(prev => ({
      ...prev,
      questions: prev.questions.map(q => ({ ...q, marks: mark }))
    }));
  };

  const handleSaveQuiz = async (targetStatus = null) => {
    if (!formState.title.trim()) {
      Swal.fire('Validation', 'Please enter a Quiz Title.', 'warning');
      return;
    }
    if (!formState.batchId) {
      Swal.fire('Validation', 'Please select a target Batch.', 'warning');
      return;
    }
    if (!formState.questions.length) {
      Swal.fire('No Questions', 'Import questions from Google Sheet or add at least one question.', 'warning');
      return;
    }

    const startIso = new Date(formState.startTime).toISOString();

    setSavingQuiz(true);
    try {
      const payload = {
        ...formState,
        status: targetStatus || formState.status,
        startTime: startIso,
        endTime: null,
        defaultMarksPerQuestion: Number(formState.defaultMarksPerQuestion) || 1,
        negativeMarking: Math.max(0, Number(formState.negativeMarking) || 0),
        durationMinutes: Math.max(1, parseInt(formState.durationMinutes, 10) || 30),
        unlimitedAttempts: Boolean(formState.unlimitedAttempts),
        maxAttempts: formState.unlimitedAttempts
          ? null
          : Math.min(100, Math.max(1, parseInt(formState.maxAttempts, 10) || 1)),
        rewardCoins: Math.max(0, Number(formState.rewardCoins) || 0),
        rewardXP: Math.max(0, Number(formState.rewardXP) || 0),
        maxViolationsAllowed: Math.max(1, parseInt(formState.maxViolationsAllowed, 10) || 3)
      };

      if (editingQuizId) {
        await axios.put(`/quizzes/${editingQuizId}`, payload);
      } else {
        await axios.post('/quizzes', payload);
      }

      setEditorOpen(false);
      await fetchQuizzes(true);
      Swal.fire({
        icon: 'success',
        title: editingQuizId ? 'Quiz Updated' : 'Quiz Created',
        text: payload.status === 'published' ? 'Students can see and attend this quiz during its scheduled timings.' : 'Saved as draft.',
        timer: 2000,
        showConfirmButton: false
      });
    } catch (err) {
      Swal.fire('Save Failed', err.response?.data?.message || 'Could not save quiz.', 'error');
    } finally {
      setSavingQuiz(false);
    }
  };

  const handleDeleteQuiz = async (quiz) => {
    const confirm = await Swal.fire({
      icon: 'warning',
      title: `Delete "${quiz.title}"?`,
      text: 'This permanently deletes the quiz and all student attempts/scores.',
      showCancelButton: true,
      confirmButtonText: 'Delete Quiz',
      confirmButtonColor: '#e11d48'
    });
    if (!confirm.isConfirmed) return;
    setBusyQuizId(quiz._id);
    try {
      await axios.delete(`/quizzes/${quiz._id}`);
      await fetchQuizzes(true);
    } catch (err) {
      Swal.fire('Error', err.response?.data?.message || 'Failed to delete quiz.', 'error');
    } finally {
      setBusyQuizId('');
    }
  };

  const handleQuickToggleStatus = async (quiz, nextStatus) => {
    setBusyQuizId(quiz._id);
    try {
      await axios.put(`/quizzes/${quiz._id}`, { status: nextStatus });
      await fetchQuizzes(true);
    } catch (err) {
      Swal.fire('Error', err.response?.data?.message || 'Failed to update status.', 'error');
    } finally {
      setBusyQuizId('');
    }
  };

  const openResultsModal = async (quizId) => {
    setResultsModalOpen(true);
    setResultsLoading(true);
    setResultsSearch('');
    setResultsStatusFilter('all');
    try {
      const { data } = await axios.get(`/quizzes/${quizId}/results`);
      setResultsData(data);
    } catch (err) {
      setResultsModalOpen(false);
      Swal.fire('Error', err.response?.data?.message || 'Failed to load quiz results.', 'error');
    } finally {
      setResultsLoading(false);
    }
  };

  const handleUnlockAttempt = async (quizId, row, action = 'resume') => {
    const label = action === 'reset'
      ? `Reset ${row.studentName}'s attempt so they can restart from 0?`
      : `Unlock ${row.studentName}'s attempt and grant +5 mins to resume?`;
    const confirm = await Swal.fire({
      icon: 'question',
      title: action === 'reset' ? 'Reset Quiz Attempt?' : 'Unlock Quiz Attempt?',
      text: label,
      showCancelButton: true,
      confirmButtonText: action === 'reset' ? 'Reset Attempt' : 'Unlock & Resume',
      confirmButtonColor: '#10b981'
    });
    if (!confirm.isConfirmed) return;
    setUnlockingAttemptId(row.attemptId);
    try {
      const { data } = await axios.post(`/quizzes/${quizId}/attempts/${row.attemptId}/unlock`, {
        action,
        extraMinutes: 5
      });
      Swal.fire({ toast: true, position: 'top-end', icon: 'success', title: data.message, timer: 2000, showConfirmButton: false });
      const res = await axios.get(`/quizzes/${quizId}/results`);
      setResultsData(res.data);
    } catch (err) {
      Swal.fire('Error', err.response?.data?.message || 'Failed to update attempt.', 'error');
    } finally {
      setUnlockingAttemptId('');
    }
  };

  const exportResultsExcel = () => {
    if (!resultsData?.rows?.length) return;
    const sheetRows = resultsData.rows.map(r => ({
      'Student Name': r.studentName,
      'Roll Number': r.rollNumber || 'N/A',
      Cluster: r.clusterName || 'All',
      Status: r.status.replace('_', ' ').toUpperCase(),
      Score: `${r.obtainedMarks} / ${r.totalMarks}`,
      'Percentage (%)': r.percentage,
      Correct: r.correctCount,
      Wrong: r.wrongCount,
      Unanswered: r.unansweredCount,
      Violations: r.violationCount
    }));
    const ws = XLSX.utils.json_to_sheet(sheetRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Quiz_Results');
    XLSX.writeFile(wb, `${(resultsData.quiz?.title || 'Quiz').replace(/\s+/g, '_')}_Results.xlsx`);
  };

  const handleReassignCluster = async (quiz) => {
    const targetBatchId = quiz.batchId?._id || quiz.batchId;
    if (!targetBatchId) return;

    const batchClusterList = await fetchBatchClusters(targetBatchId);

    if (batchClusterList.length === 0) {
      Swal.fire('No Clusters Found', 'Create Cluster A / Cluster B in Batch Management first.', 'info');
      return;
    }

    const currentCId = quiz.clusterId?._id || quiz.clusterId || '';
    const optionsHtml = [
      `<option value="all" ${!currentCId ? 'selected' : ''}>All Clusters in Batch</option>`,
      ...batchClusterList.map(c => `<option value="${c._id}" ${currentCId === c._id ? 'selected' : ''}>${c.name} (${c.studentCount || 0} students)</option>`)
    ].join('');

    const { value: pickedClusterId } = await Swal.fire({
      title: `Assign Cluster — ${quiz.title}`,
      html: `
        <div class="text-left text-xs space-y-2">
          <p class="text-slate-500">Choose whether this quiz applies to the entire batch or only a specific cluster.</p>
          <select id="swal-quiz-cluster" class="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-bold text-xs">
            ${optionsHtml}
          </select>
        </div>
      `,
      showCancelButton: true,
      confirmButtonText: 'Update Cluster',
      confirmButtonColor: '#4f46e5',
      background: document.documentElement.classList.contains('dark') ? '#0f172a' : '#ffffff',
      color: document.documentElement.classList.contains('dark') ? '#f1f5f9' : '#0f172a',
      preConfirm: () => document.getElementById('swal-quiz-cluster')?.value || 'all'
    });

    if (!pickedClusterId) return;
    setBusyQuizId(quiz._id);
    try {
      await axios.put(`/quizzes/${quiz._id}`, { clusterId: pickedClusterId });
      await fetchQuizzes(true);
      Swal.fire({ toast: true, position: 'top-end', icon: 'success', title: 'Quiz cluster updated', timer: 1800, showConfirmButton: false });
    } catch (err) {
      Swal.fire('Update Failed', err.response?.data?.message || 'Could not update quiz cluster.', 'error');
    } finally {
      setBusyQuizId('');
    }
  };

  const filteredQuizzes = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return quizzes.filter((quiz) => {
      if (stateFilter !== 'all' && quiz.windowState !== stateFilter) return false;
      if (clusterFilter === 'batch' && quiz.clusterId) return false;
      if (clusterFilter !== 'all' && clusterFilter !== 'batch') {
        const qClusterId = quiz.clusterId?._id || quiz.clusterId;
        if (String(qClusterId || '') !== String(clusterFilter)) return false;
      }
      if (!q) return true;
      return (
        (quiz.title || '').toLowerCase().includes(q) ||
        (quiz.batchId?.batchName || '').toLowerCase().includes(q) ||
        (quiz.clusterId?.name || '').toLowerCase().includes(q)
      );
    });
  }, [quizzes, searchTerm, stateFilter, clusterFilter]);

  const kpiSummary = useMemo(() => {
    let liveCount = 0;
    let totalAttempts = 0;
    let pctSum = 0;
    let pctCount = 0;
    quizzes.forEach((qz) => {
      if (qz.windowState === 'live') liveCount += 1;
      totalAttempts += qz.stats?.totalAttempts || 0;
      if ((qz.stats?.submittedCount || 0) > 0) {
        pctSum += qz.stats.avgPercentage || 0;
        pctCount += 1;
      }
    });
    return {
      totalQuizzes: quizzes.length,
      liveCount,
      totalAttempts,
      avgPct: pctCount > 0 ? Math.round((pctSum / pctCount) * 10) / 10 : 0
    };
  }, [quizzes]);

  const filteredResultRows = useMemo(() => {
    const rows = resultsData?.rows || [];
    const q = resultsSearch.trim().toLowerCase();
    return rows.filter((r) => {
      if (resultsStatusFilter !== 'all' && r.status !== resultsStatusFilter) return false;
      if (!q) return true;
      return (
        (r.studentName || '').toLowerCase().includes(q) ||
        (r.rollNumber || '').toLowerCase().includes(q) ||
        (r.clusterName || '').toLowerCase().includes(q)
      );
    });
  }, [resultsData, resultsSearch, resultsStatusFilter]);

  if (loading && !refreshing) {
    return <Loader text="Loading quizzes..." />;
  }

  return (
    <div className="max-w-7xl mx-auto space-y-4 pb-10 animate-in fade-in duration-300">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 flex items-center justify-center">
              <FileSpreadsheet size={18} />
            </span>
            <span>Quiz Tests &amp; Placement Exams</span>
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Import questions from Google Sheets with 1-mark default, set strict timings, and track proctored placement exams.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => fetchQuizzes(true)}
            disabled={refreshing}
            className="p-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 cursor-pointer"
            title="Refresh"
          >
            <RefreshCw size={15} className={refreshing ? 'animate-spin' : ''} />
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black shadow-md shadow-indigo-600/20 cursor-pointer transition-all"
          >
            <Plus size={15} />
            <span>Create Quiz</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex items-center justify-between">
          <div>
            <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">Total Quizzes</p>
            <p className="text-2xl font-black text-slate-900 dark:text-white mt-0.5">{kpiSummary.totalQuizzes}</p>
          </div>
          <FileSpreadsheet size={20} className="text-indigo-500" />
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex items-center justify-between">
          <div>
            <p className="text-[10px] font-black uppercase tracking-wider text-emerald-500">Live Right Now</p>
            <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-0.5">{kpiSummary.liveCount}</p>
          </div>
          <PlayCircle size={20} className="text-emerald-500" />
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex items-center justify-between">
          <div>
            <p className="text-[10px] font-black uppercase tracking-wider text-sky-500">Student Attempts</p>
            <p className="text-2xl font-black text-slate-900 dark:text-white mt-0.5">{kpiSummary.totalAttempts}</p>
          </div>
          <Users size={20} className="text-sky-500" />
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex items-center justify-between">
          <div>
            <p className="text-[10px] font-black uppercase tracking-wider text-amber-500">Avg Score</p>
            <p className="text-2xl font-black text-amber-600 dark:text-amber-400 mt-0.5">{kpiSummary.avgPct}%</p>
          </div>
          <Award size={20} className="text-amber-500" />
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3 flex flex-col md:flex-row gap-2.5 items-stretch md:items-center justify-between">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={14} />
          <input
            type="text"
            placeholder="Search quiz title, batch, cluster..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl py-2 pl-9 pr-3 text-xs text-slate-800 dark:text-white focus:outline-none focus:border-indigo-500"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={stateFilter}
            onChange={(e) => setStateFilter(e.target.value)}
            className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl py-2 px-3 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            <option value="all">All Statuses</option>
            <option value="live">Live Now</option>
            <option value="upcoming">Upcoming</option>
            <option value="ended">Ended</option>
            <option value="draft">Drafts</option>
            <option value="closed">Closed</option>
          </select>

          <select
            value={batchFilter}
            onChange={(e) => setBatchFilter(e.target.value)}
            className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl py-2 px-3 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            <option value="all">All Batches</option>
            {batchesList.map(b => (
              <option key={b._id} value={b._id}>{b.batchName}</option>
            ))}
          </select>

          {filterClusters.length > 0 && (
            <select
              value={clusterFilter}
              onChange={(e) => setClusterFilter(e.target.value)}
              className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl py-2 px-3 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
              title="Filter Quizzes by Cluster"
            >
              <option value="all">All Clusters</option>
              <option value="batch">Entire Batch Only</option>
              {filterClusters.map(c => (
                <option key={c._id} value={c._id}>{c.name}</option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* Quiz Cards Grid */}
      {filteredQuizzes.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-12 text-center">
          <FileSpreadsheet size={36} className="mx-auto text-slate-300 dark:text-slate-600 mb-3" />
          <h3 className="text-sm font-black text-slate-800 dark:text-white">No Quizzes Found</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Click &ldquo;Create Quiz&rdquo; to import questions from a Google Sheet and schedule a proctored test.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
          {filteredQuizzes.map((quiz) => (
            <div
              key={quiz._id}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs hover:shadow-md transition-all flex flex-col justify-between gap-3"
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase border ${STATUS_BADGES[quiz.windowState] || STATUS_BADGES.draft}`}>
                      {quiz.windowState === 'live' ? '● Live Now' : quiz.windowState}
                    </span>
                    <button
                      type="button"
                      disabled={busyQuizId === quiz._id}
                      onClick={() => handleReassignCluster(quiz)}
                      className="cursor-pointer hover:opacity-80 transition-opacity"
                      title="Click to assign or change Target Cluster"
                    >
                      {quiz.clusterId ? (
                        <ClusterBadge name={quiz.clusterId.name} color={quiz.clusterId.color} />
                      ) : (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                          All Clusters
                        </span>
                      )}
                    </button>
                  </div>

                  <div className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-right shrink-0">
                    <span className="text-xs font-black text-slate-900 dark:text-white">{quiz.questionCount} Qs</span>
                    <span className="text-[10px] font-bold text-slate-400 ml-1">&bull; {quiz.totalMarks}M</span>
                  </div>
                </div>

                <div className="min-w-0">
                  <h3 className="text-[15px] font-black text-slate-900 dark:text-white truncate">{quiz.title}</h3>
                  <p className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 truncate">
                    {quiz.batchId?.batchName || 'Batch'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
                  <span className="px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20">
                    {quiz.maxAttempts ? `Max ${quiz.maxAttempts} Attempts` : '∞ Unlimited'}
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20">
                    +{quiz.rewardCoins ?? 100} Coins / +{quiz.rewardXP ?? 10} XP
                  </span>
                  {quiz.requireFullscreen && (
                    <span className="px-2 py-0.5 rounded-md bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 inline-flex items-center gap-1">
                      <ShieldAlert size={10} /> Proctored
                    </span>
                  )}
                </div>

                {quiz.description && (
                  <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">{quiz.description}</p>
                )}

                <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11px] bg-slate-50 dark:bg-slate-800/60 p-2.5 rounded-xl border border-slate-100 dark:border-slate-800">
                  <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300 min-w-0">
                    <Calendar size={12} className="text-indigo-500 shrink-0" />
                    <span className="truncate">Start: <strong>{formatDisplayDateTime(quiz.startTime)}</strong></span>
                  </div>
                  <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300 min-w-0">
                    <Calendar size={12} className="text-emerald-500 shrink-0" />
                    <span className="truncate">
                      {quiz.endTime ? <>End: <strong>{formatDisplayDateTime(quiz.endTime)}</strong></> : <strong>No End Time</strong>}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                    <Clock size={12} className="text-emerald-500 shrink-0" />
                    <span><strong>{quiz.durationMinutes} min</strong> / try</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                    <Users size={12} className="text-amber-500 shrink-0" />
                    <span><strong>{quiz.stats?.totalAttempts || 0}</strong> tries ({quiz.stats?.avgPercentage || 0}%)</span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-slate-100 dark:border-slate-800">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => openResultsModal(quiz._id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-black cursor-pointer"
                  >
                    <Eye size={13} />
                    <span>Results &amp; Logs ({quiz.stats?.totalAttempts || 0})</span>
                  </button>
                  {quiz.status === 'draft' ? (
                    <button
                      type="button"
                      disabled={busyQuizId === quiz._id}
                      onClick={() => handleQuickToggleStatus(quiz, 'published')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-700 dark:text-indigo-300 text-[11px] font-bold cursor-pointer disabled:opacity-50"
                    >
                      {busyQuizId === quiz._id ? <Loader2 size={13} className="animate-spin" /> : <PlayCircle size={13} />}
                      <span>Publish</span>
                    </button>
                  ) : quiz.status === 'published' ? (
                    <button
                      type="button"
                      disabled={busyQuizId === quiz._id}
                      onClick={() => handleQuickToggleStatus(quiz, 'closed')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-700 dark:text-amber-300 text-[11px] font-bold cursor-pointer disabled:opacity-50"
                    >
                      {busyQuizId === quiz._id ? <Loader2 size={13} className="animate-spin" /> : <PauseCircle size={13} />}
                      <span>Close</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={busyQuizId === quiz._id}
                      onClick={() => handleQuickToggleStatus(quiz, 'published')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold cursor-pointer disabled:opacity-50"
                    >
                      {busyQuizId === quiz._id ? <Loader2 size={13} className="animate-spin" /> : <PlayCircle size={13} />}
                      <span>Reopen</span>
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={editLoadingId === quiz._id || busyQuizId === quiz._id}
                    onClick={() => openEditModal(quiz._id)}
                    className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer disabled:opacity-50"
                    title="Edit Quiz"
                  >
                    {editLoadingId === quiz._id ? <Loader2 size={14} className="animate-spin" /> : <Edit3 size={14} />}
                  </button>
                  <button
                    type="button"
                    disabled={busyQuizId === quiz._id}
                    onClick={() => handleDeleteQuiz(quiz)}
                    className="p-2 rounded-xl bg-rose-50 dark:bg-rose-950/30 hover:bg-rose-100 text-rose-600 dark:text-rose-400 cursor-pointer disabled:opacity-50"
                    title="Delete Quiz"
                  >
                    {busyQuizId === quiz._id ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* CREATE / EDIT QUIZ MODAL */}
      {editorOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 bg-slate-50 dark:bg-slate-800/60">
              <div>
                <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
                  {editingQuizId ? 'Edit Quiz & Questions' : 'Create Placement Quiz Test'}
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Import MCQs from a Google Sheet with default mark, set quiz timings, and enforce exam locks.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="p-1.5 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 cursor-pointer"
              >
                <XCircle size={19} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
              {/* Section 1: Basic Info & Scope */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="md:col-span-2">
                  <label className="block text-[11px] font-black uppercase tracking-wider text-slate-500 mb-1">Quiz Title *</label>
                  <input
                    type="text"
                    value={formState.title}
                    onChange={(e) => setFormState(p => ({ ...p, title: e.target.value }))}
                    placeholder="e.g., DSA Mock Assessment - Week 3"
                    className="w-full rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-bold text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-black uppercase tracking-wider text-slate-500 mb-1">Batch *</label>
                  <select
                    value={formState.batchId}
                    onChange={(e) => setFormState(p => ({ ...p, batchId: e.target.value, clusterId: 'all' }))}
                    className="w-full rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-bold text-slate-900 dark:text-white"
                  >
                    <option value="">Select Batch</option>
                    {batchesList.map(b => (
                      <option key={b._id} value={b._id}>{b.batchName}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-black uppercase tracking-wider text-slate-500 mb-1">Target Cluster</label>
                  <select
                    value={formState.clusterId}
                    onChange={(e) => setFormState(p => ({ ...p, clusterId: e.target.value }))}
                    className="w-full rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-bold text-slate-900 dark:text-white"
                  >
                    <option value="all">All Clusters in Batch</option>
                    {clusters.map(c => (
                      <option key={c._id} value={c._id}>
                        {c.name}{c.studentCount !== undefined ? ` (${c.studentCount} students)` : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-2">
                  <label className="block text-[11px] font-black uppercase tracking-wider text-slate-500 mb-1">Instructions Shown Before Start</label>
                  <input
                    type="text"
                    value={formState.instructions}
                    onChange={(e) => setFormState(p => ({ ...p, instructions: e.target.value }))}
                    className="w-full rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs text-slate-800 dark:text-white"
                  />
                </div>
              </div>

              {/* Section 2: Quiz Timings, Marks & Exam Lock Config */}
              <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/70 p-4 space-y-3">
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                  <Clock size={14} className="text-indigo-500" />
                  <span>Quiz Timings, Default Marks &amp; Placement Proctoring Locks</span>
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 mb-1">Start Date &amp; Time * (No Closing Deadline)</label>
                    <input
                      type="datetime-local"
                      value={formState.startTime}
                      onChange={(e) => setFormState(p => ({ ...p, startTime: e.target.value }))}
                      className="w-full rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-2.5 py-2 text-xs font-bold text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 mb-1">Duration Per Attempt (Minutes) *</label>
                    <input
                      type="number"
                      min={1}
                      max={360}
                      value={formState.durationMinutes}
                      onChange={(e) => setFormState(p => ({ ...p, durationMinutes: e.target.value }))}
                      className="w-full rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-bold text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 mb-1">Default Mark / Question</label>
                    <div className="flex gap-1">
                      <input
                        type="number"
                        min={0.25}
                        step={0.25}
                        value={formState.defaultMarksPerQuestion}
                        onChange={(e) => setFormState(p => ({ ...p, defaultMarksPerQuestion: e.target.value }))}
                        className="w-full rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-bold text-slate-900 dark:text-white"
                      />
                      {formState.questions.length > 0 && (
                        <button
                          type="button"
                          onClick={handleApplyDefaultMarksAll}
                          className="px-2.5 py-1 rounded-xl bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 text-[10px] font-black whitespace-nowrap cursor-pointer hover:bg-indigo-500/25"
                          title="Apply this mark to all questions below"
                        >
                          Apply All
                        </button>
                      )}
                    </div>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 mb-1">Max Violations Before Lock</label>
                    <input
                      type="number"
                      min={1}
                      max={10}
                      value={formState.maxViolationsAllowed}
                      onChange={(e) => setFormState(p => ({ ...p, maxViolationsAllowed: e.target.value }))}
                      className="w-full rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-bold text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <label className="block text-[10px] font-bold text-slate-500">Student Reattempts Policy</label>
                      <label className="inline-flex items-center gap-1 text-[10px] font-black text-indigo-600 dark:text-indigo-400 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(formState.unlimitedAttempts)}
                          onChange={(e) => setFormState(p => ({ ...p, unlimitedAttempts: e.target.checked }))}
                          className="accent-indigo-600 w-3.5 h-3.5"
                        />
                        <span>Unlimited</span>
                      </label>
                    </div>
                    {formState.unlimitedAttempts ? (
                      <div className="w-full rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/40 px-3 py-2 text-xs font-black text-emerald-700 dark:text-emerald-300">
                        ∞ Unlimited Attempts Enabled
                      </div>
                    ) : (
                      <input
                        type="number"
                        min={1}
                        max={100}
                        value={formState.maxAttempts}
                        onChange={(e) => setFormState(p => ({ ...p, maxAttempts: e.target.value }))}
                        placeholder="Max attempts cap"
                        className="w-full rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-bold text-slate-900 dark:text-white"
                      />
                    )}
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 mb-1">Coins Reward (Clear All Qs)</label>
                    <input
                      type="number"
                      min={0}
                      value={formState.rewardCoins}
                      onChange={(e) => setFormState(p => ({ ...p, rewardCoins: e.target.value }))}
                      className="w-full rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-bold text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 mb-1">XP Reward (Clear All Qs)</label>
                    <input
                      type="number"
                      min={0}
                      value={formState.rewardXP}
                      onChange={(e) => setFormState(p => ({ ...p, rewardXP: e.target.value }))}
                      className="w-full rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-bold text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-4 pt-1 text-xs font-bold text-slate-700 dark:text-slate-300">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formState.requireFullscreen}
                      onChange={(e) => setFormState(p => ({ ...p, requireFullscreen: e.target.checked }))}
                      className="accent-indigo-600 w-4 h-4"
                    />
                    <span>Strict Fullscreen &amp; Esc Lock</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formState.autoSubmitOnMaxViolations}
                      onChange={(e) => setFormState(p => ({ ...p, autoSubmitOnMaxViolations: e.target.checked }))}
                      className="accent-rose-600 w-4 h-4"
                    />
                    <span>Auto-Submit on Max Violations (uncheck to Lock for Mentor Unlock)</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formState.shuffleQuestions}
                      onChange={(e) => setFormState(p => ({ ...p, shuffleQuestions: e.target.checked }))}
                      className="accent-indigo-600 w-4 h-4"
                    />
                    <span>Shuffle Questions</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formState.shuffleOptions}
                      onChange={(e) => setFormState(p => ({ ...p, shuffleOptions: e.target.checked }))}
                      className="accent-indigo-600 w-4 h-4"
                    />
                    <span>Shuffle Options</span>
                  </label>

                  <div className="flex items-center gap-1.5 ml-auto">
                    <span className="text-[10px] uppercase text-slate-400 font-black">Results:</span>
                    <select
                      value={formState.resultVisibility}
                      onChange={(e) => setFormState(p => ({ ...p, resultVisibility: e.target.value }))}
                      className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-bold"
                    >
                      <option value="after_submit">Show Answers After Submit</option>
                      <option value="after_end_time">Show Answers After Quiz Closed</option>
                      <option value="manual">Score Only (Hide Answer Key)</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Section 3: Google Sheet Question Importer */}
              <div className="rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/25 border border-indigo-200 dark:border-indigo-800/50 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-black text-indigo-900 dark:text-indigo-200 flex items-center gap-1.5">
                      <Sparkles size={14} className="text-indigo-600" />
                      <span>Import Questions &amp; Answers from Google Sheet</span>
                    </h3>
                    <p className="text-[11px] text-indigo-700/80 dark:text-indigo-300/80 mt-0.5">
                      Columns supported: <strong>Question</strong>, <strong>Option A</strong>, <strong>Option B</strong>, <strong>Option C</strong>, <strong>Option D</strong>, <strong>Answer</strong> (A/B/C/D or option text), optional <strong>Marks</strong> (defaults to {formState.defaultMarksPerQuestion}).
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleDownloadSampleCsv}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-700 text-[11px] font-bold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 cursor-pointer"
                  >
                    <Download size={12} />
                    <span>Sample CSV</span>
                  </button>
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="url"
                    value={formState.sourceSheetUrl}
                    onChange={(e) => setFormState(p => ({ ...p, sourceSheetUrl: e.target.value }))}
                    placeholder="https://docs.google.com/spreadsheets/d/..."
                    className="flex-1 rounded-xl bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-700 px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                  />
                  <button
                    type="button"
                    disabled={importingSheet}
                    onClick={handleImportGoogleSheet}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black cursor-pointer disabled:opacity-50"
                  >
                    {importingSheet ? <Loader2 size={14} className="animate-spin" /> : <FileSpreadsheet size={14} />}
                    <span>{importingSheet ? 'Reading Sheet...' : 'Fetch Questions'}</span>
                  </button>
                </div>

                {importWarnings.length > 0 && (
                  <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/50 p-2.5 text-[11px] text-amber-800 dark:text-amber-300">
                    <button
                      type="button"
                      onClick={() => setShowSkippedDetails(s => !s)}
                      className="flex items-center justify-between w-full font-bold cursor-pointer"
                    >
                      <span>{importWarnings.length} row(s) skipped during import (missing fields or invalid answer key)</span>
                      {showSkippedDetails ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                    </button>
                    {showSkippedDetails && (
                      <ul className="mt-2 space-y-1 text-[10px] list-disc pl-4">
                        {importWarnings.slice(0, 10).map((w, idx) => (
                          <li key={idx}>Row {w.rowNumber}: {w.reason}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>

              {/* Section 4: Questions Review & Manual Editor */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-200">
                    Questions ({formState.questions.length}) • Total Marks: {formState.questions.reduce((s, q) => s + (Number(q.marks) || 1), 0)}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setFormState(p => ({
                      ...p,
                      questions: [...p.questions, createEmptyQuestion(p.defaultMarksPerQuestion)]
                    }))}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-[11px] font-black cursor-pointer"
                  >
                    <Plus size={13} />
                    <span>Add Question</span>
                  </button>
                </div>

                {formState.questions.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center text-xs text-slate-400">
                    No questions yet. Paste your Google Sheet link above and click <strong>Fetch Questions</strong>, or add manually.
                  </div>
                ) : (
                  <div className="space-y-3 max-h-[38vh] overflow-y-auto pr-1">
                    {formState.questions.map((q, qIdx) => (
                      <div key={qIdx} className="rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 p-3.5 space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <span className="px-2 py-0.5 rounded-lg bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 text-[10px] font-black shrink-0 mt-1">
                            Q{qIdx + 1}
                          </span>
                          <textarea
                            rows={2}
                            value={q.questionText}
                            onChange={(e) => {
                              const val = e.target.value;
                              setFormState(p => ({
                                ...p,
                                questions: p.questions.map((item, idx) => (idx === qIdx ? { ...item, questionText: val } : item))
                              }));
                            }}
                            placeholder="Question text..."
                            className="flex-1 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-bold text-slate-900 dark:text-white"
                          />
                          <div className="flex items-center gap-1.5 shrink-0">
                            <input
                              type="number"
                              min={0.25}
                              step={0.25}
                              value={q.marks}
                              onChange={(e) => {
                                const val = e.target.value;
                                setFormState(p => ({
                                  ...p,
                                  questions: p.questions.map((item, idx) => (idx === qIdx ? { ...item, marks: val } : item))
                                }));
                              }}
                              className="w-16 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-2 py-1.5 text-xs font-black text-center"
                              title="Marks for this question"
                            />
                            <button
                              type="button"
                              onClick={() => setFormState(p => ({ ...p, questions: p.questions.filter((_, idx) => idx !== qIdx) }))}
                              className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {q.options.map((opt, oIdx) => (
                            <div
                              key={oIdx}
                              className={`flex items-center gap-2 rounded-xl px-2.5 py-1.5 border ${
                                Number(q.correctOptionIndex) === oIdx
                                  ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-400 dark:border-emerald-700'
                                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700'
                              }`}
                            >
                              <input
                                type="radio"
                                name={`correct-${qIdx}`}
                                checked={Number(q.correctOptionIndex) === oIdx}
                                onChange={() => setFormState(p => ({
                                  ...p,
                                  questions: p.questions.map((item, idx) => (idx === qIdx ? { ...item, correctOptionIndex: oIdx } : item))
                                }))}
                                className="accent-emerald-600 cursor-pointer"
                                title="Mark as correct option"
                              />
                              <span className="text-[10px] font-black text-slate-400 w-4">{String.fromCharCode(65 + oIdx)}</span>
                              <input
                                type="text"
                                value={opt}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setFormState(p => ({
                                    ...p,
                                    questions: p.questions.map((item, idx) => (
                                      idx === qIdx
                                        ? { ...item, options: item.options.map((o, oi) => (oi === oIdx ? val : o)) }
                                        : item
                                    ))
                                  }));
                                }}
                                placeholder={`Option ${String.fromCharCode(65 + oIdx)}`}
                                className="flex-1 bg-transparent text-xs text-slate-800 dark:text-white focus:outline-none"
                              />
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 flex flex-wrap items-center justify-between gap-3">
              <span className="text-[11px] text-slate-500">
                Students attend this test in locked Fullscreen Placement Exam UI.
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditorOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={savingQuiz}
                  onClick={() => handleSaveQuiz('draft')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-black bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 cursor-pointer disabled:opacity-50"
                >
                  {savingQuiz && <Loader2 size={13} className="animate-spin" />}
                  <span>Save Draft</span>
                </button>
                <button
                  type="button"
                  disabled={savingQuiz}
                  onClick={() => handleSaveQuiz('published')}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl text-xs font-black bg-indigo-600 hover:bg-indigo-700 text-white shadow-md shadow-indigo-600/20 cursor-pointer disabled:opacity-50"
                >
                  {savingQuiz ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
                  <span>{editingQuizId ? 'Update & Publish' : 'Publish Quiz'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* RESULTS & PROCTORING AUDIT MODAL */}
      {resultsModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-50 dark:bg-slate-800/60">
              <div>
                <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
                  {resultsData?.quiz?.title || 'Quiz Results & Proctoring Logs'}
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {resultsData?.quiz?.batchName} • {resultsData?.quiz?.clusterName} • {resultsData?.quiz?.questionCount || 0} Qs ({resultsData?.quiz?.totalMarks || 0} Marks)
                </p>
              </div>
              <div className="flex items-center gap-2">
                {resultsData?.rows?.length > 0 && (
                  <button
                    type="button"
                    onClick={exportResultsExcel}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black cursor-pointer"
                  >
                    <Download size={13} />
                    <span>Export Excel</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setResultsModalOpen(false)}
                  className="p-1.5 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 cursor-pointer"
                >
                  <XCircle size={19} />
                </button>
              </div>
            </div>

            {resultsLoading ? (
              <div className="p-6">
                <Loader text="Loading quiz results & proctoring logs..." />
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto p-5 space-y-3">
                <div className="flex flex-col sm:flex-row gap-2 justify-between">
                  <div className="relative flex-1">
                    <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={resultsSearch}
                      onChange={(e) => setResultsSearch(e.target.value)}
                      placeholder="Filter students by name, roll number, cluster..."
                      className="w-full rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 py-1.5 pl-9 pr-3 text-xs"
                    />
                  </div>
                  <select
                    value={resultsStatusFilter}
                    onChange={(e) => setResultsStatusFilter(e.target.value)}
                    className="rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-bold"
                  >
                    <option value="all">All Statuses ({resultsData?.rows?.length || 0})</option>
                    <option value="submitted">Submitted</option>
                    <option value="auto_submitted">Auto-Submitted</option>
                    <option value="locked">Locked (Violations)</option>
                    <option value="in_progress">In Progress</option>
                    <option value="not_started">Not Started</option>
                  </select>
                </div>

                <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 dark:bg-slate-800/70 text-[10px] font-black uppercase text-slate-500">
                      <tr>
                        <th className="py-3 px-4">Student</th>
                        <th className="py-3 px-4">Cluster</th>
                        <th className="py-3 px-4">Status &amp; Attempts</th>
                        <th className="py-3 px-4">Best Score</th>
                        <th className="py-3 px-4">Accuracy</th>
                        <th className="py-3 px-4">Proctoring Violations</th>
                        <th className="py-3 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {filteredResultRows.map((row) => (
                        <tr key={row.studentId} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                          <td className="py-3 px-4">
                            <div className="font-bold text-slate-900 dark:text-white">{row.studentName}</div>
                            <div className="text-[10px] font-mono text-slate-400">{row.rollNumber || row.email}</div>
                          </td>
                          <td className="py-3 px-4">
                            {row.clusterName ? <ClusterBadge name={row.clusterName} color={row.clusterColor} /> : <span className="text-slate-400">—</span>}
                          </td>
                          <td className="py-3 px-4 space-y-1">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${ATTEMPT_STATUS_BADGES[row.status] || ATTEMPT_STATUS_BADGES.not_started}`}>
                              {row.status.replace('_', ' ')}
                            </span>
                            <div className="text-[10px] font-bold text-slate-500">
                              Attempts: {row.attemptsUsed || 0} {row.maxAttempts ? `/ ${row.maxAttempts}` : '(Unlimited)'}
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-black text-slate-900 dark:text-white">
                              {row.status === 'not_started' ? '—' : `${row.obtainedMarks} / ${row.totalMarks} (${row.percentage}%)`}
                            </div>
                            {row.attemptHistory?.length > 1 && (
                              <div className="text-[10px] text-slate-400">
                                History: {row.attemptHistory.map(a => `#${a.attemptNumber}:${a.obtainedMarks}`).join(' • ')}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4 text-[11px]">
                            {row.status === 'not_started' ? '—' : (
                              <span className="font-bold text-slate-600 dark:text-slate-300">
                                {row.correctCount}✓ • {row.wrongCount}✗ • {row.unansweredCount}−
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            {row.violationCount > 0 ? (
                              <div className="space-y-0.5">
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-500/15 text-rose-600 dark:text-rose-400">
                                  {row.violationCount} Violation(s)
                                </span>
                                <div className="text-[10px] text-slate-400 truncate max-w-[180px]" title={(row.violations || []).map(v => `${v.type}: ${v.detail}`).join(' | ')}>
                                  {(row.violations || []).map(v => v.type.replace(/_/g, ' ')).join(', ')}
                                </div>
                              </div>
                            ) : (
                              <span className="text-emerald-600 font-bold text-[11px]">Clean</span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap space-x-1">
                            {row.attemptId && row.status === 'locked' && (
                              <button
                                type="button"
                                disabled={unlockingAttemptId === row.attemptId}
                                onClick={() => handleUnlockAttempt(resultsData.quiz._id, row, 'resume')}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-black cursor-pointer disabled:opacity-50"
                              >
                                {unlockingAttemptId === row.attemptId ? <Loader2 size={11} className="animate-spin" /> : <Unlock size={11} />}
                                <span>Unlock</span>
                              </button>
                            )}
                            {row.attemptId && (
                              <button
                                type="button"
                                disabled={unlockingAttemptId === row.attemptId}
                                onClick={() => handleUnlockAttempt(resultsData.quiz._id, row, 'reset')}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 text-slate-700 dark:text-slate-200 text-[10px] font-bold cursor-pointer disabled:opacity-50"
                                title="Delete attempt so student can retake"
                              >
                                <RefreshCw size={11} className={unlockingAttemptId === row.attemptId ? 'animate-spin' : ''} />
                                <span>Reset</span>
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminQuizzes;
