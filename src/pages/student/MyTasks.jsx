import { useState, useEffect, useRef, useMemo } from 'react';
import { useOutletContext, useSearchParams, useLocation, useNavigate } from 'react-router-dom';
import axios from 'axios';
import Swal from 'sweetalert2';
import ReactQuill from 'react-quill-new';
import 'react-quill-new/dist/quill.snow.css';
import { Loader2, RefreshCw, Upload, ExternalLink, Lock, Calendar, FileText as FileTextIcon, UploadCloud, Link as LinkIcon, AlignLeft, Download, CheckCircle, ChevronDown, ChevronUp, Clock, AlertTriangle, X, Award, Eye, Coins, Copy, Check, Code2 } from 'lucide-react';
import SkeletonLoader from '../../components/SkeletonLoader';
import ClusterBadge from '../../components/ClusterBadge';
import ClusterBWeeklyWorkloadSection from '../../components/ClusterBWeeklyWorkloadSection';
import SaruAiAvatar from '../../components/SaruAiAvatar';
import { useAuth } from '../../context/AuthContext';
import { soundManager } from '../../utils/soundManager';
import { sanitizeTaskHtml, MAX_TEXT_SUBMISSION_LINES, countSubmissionTextLines, validateSubmissionUrl, partitionStudentTasks, isSundayIST } from '../../utils/taskFormatter';
import GoldCoinIcon, { getGoldCoinHtml } from '../../components/GoldCoinIcon';

const escapeHtml = (value) => {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
};

const formatDateTime = (dateString) => {
  if (!dateString) return '';
  const d = new Date(dateString);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yy = String(d.getFullYear()).slice(-2);
  let hours = d.getHours();
  const minutes = String(d.getMinutes()).padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12;
  hours = hours ? hours : 12; 
  const timeStr = `${String(hours).padStart(2, '0')}:${minutes} ${ampm}`;
  return `${dd}/${mm}/${yy} - ${timeStr}`;
};

const format12HourDateTime = (dateString) => {
  if (!dateString) return '';
  const d = new Date(dateString);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  let hours = d.getHours();
  const minutes = String(d.getMinutes()).padStart(2, '0');
  const seconds = String(d.getSeconds()).padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12;
  hours = hours ? hours : 12;
  return `${dd}/${mm}/${yyyy}, ${String(hours).padStart(2, '0')}:${minutes}:${seconds} ${ampm}`;
};

// Live real-time Countdown Timer with seconds for Task Deadlines
const TaskCountdownTimer = ({ dueDate, isSubmitted, submission }) => {
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const interval = setInterval(() => {
      setNow(Date.now());
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  if (!dueDate) return null;

  const dueTime = new Date(dueDate).getTime();
  const diffMs = dueTime - now;

  // If student already submitted
  if (isSubmitted && submission) {
    const subTime = new Date(submission.submittedAt || submission.createdAt).getTime();
    const wasLate = subTime > dueTime;
    if (wasLate) {
      const delayMs = subTime - dueTime;
      const delayHours = Math.ceil(delayMs / (1000 * 60 * 60));
      const penalty = submission.latePenalty || delayHours;
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[10px] font-black bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
          <Clock size={11} className="text-rose-500" />
          <span>Submitted {delayHours}h late (-{penalty} mark{penalty > 1 ? 's' : ''})</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[10px] font-black bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
        <CheckCircle size={11} className="text-emerald-500" />
        <span>Submitted on time</span>
      </span>
    );
  }

  // Not submitted yet - Active Countdown or Expired
  if (diffMs > 0) {
    const totalSec = Math.floor(diffMs / 1000);
    const d = Math.floor(totalSec / 86400);
    const h = Math.floor((totalSec % 86400) / 3600);
    const m = Math.floor((totalSec % 3600) / 60);
    const s = totalSec % 60;

    const pad = (n) => String(n).padStart(2, '0');
    const isUrgent = diffMs < 3600000; // under 1 hour

    return (
      <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[10px] font-mono font-black border transition-all ${
        isUrgent
          ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/40 animate-pulse'
          : 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800'
      }`}>
        <Clock size={11} className={isUrgent ? 'text-amber-500 animate-spin' : 'text-indigo-500'} />
        <span>
          {d > 0 ? `${d}d ${pad(h)}h ${pad(m)}m ${pad(s)}s` : `${pad(h)}h ${pad(m)}m ${pad(s)}s`}
        </span>
      </span>
    );
  }

  // Deadline Expired (Overdue)
  const overdueMs = Math.abs(diffMs);
  const overdueHours = Math.ceil(overdueMs / (1000 * 60 * 60));
  const penalty = overdueHours;

  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[10px] font-black bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
      <AlertTriangle size={11} className="text-rose-500 shrink-0" />
      <span>Expired (-{penalty} mark{penalty > 1 ? 's' : ''} penalty)</span>
    </span>
  );
};

const MyTasks = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const [tasks, setTasks] = useState([]);
  const [submissions, setSubmissions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const hasLoadedOnceRef = useRef(false);
  const { socket, focusModeEnabled } = useAuth();
  const [isEnrolled, setIsEnrolled] = useState(true); // default to true until checked
  const [activeTask, setActiveTask] = useState(null);
  const [selectedTaskForDetails, setSelectedTaskForDetails] = useState(null);
  const [selectedSubmissionForDetails, setSelectedSubmissionForDetails] = useState(null);
  const [loadingSubmissionModal, setLoadingSubmissionModal] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [copiedInstructions, setCopiedInstructions] = useState(false);
  const [studentSubmittedLinks, setStudentSubmittedLinks] = useState([]);
  const [workloadCategoryFilter, setWorkloadCategoryFilter] = useState('all');
  const [isClusterBActive, setIsClusterBActive] = useState(null);
  const [taskStatusFilter, setTaskStatusFilter] = useState(() => {
    const paramTab = searchParams.get('tab');
    return ['incomplete', 'completed', 'all'].includes(paramTab) ? paramTab : 'incomplete';
  });
  const handledDeepLinkRef = useRef(null);
  const { themeColor, activeTheme, fetchCounts } = useOutletContext() || {};
  
  const [subData, setSubData] = useState({ 
    submissionType: 'text', 
    textContent: '', 
    linkUrl: '', 
    remarks: '' 
  });

  const quillModules = {
    toolbar: [
      [{ 'header': [1, 2, 3, false] }],
      ['bold', 'italic', 'underline', 'strike'],
      [{ 'list': 'ordered'}, { 'list': 'bullet' }],
      ['link', 'clean']
    ]
  };

  const fetchTasks = async ({ silent = false, forceRefresh = false } = {}) => {
    try {
      if (silent || hasLoadedOnceRef.current) {
        setRefreshing(true);
      }
      const reqCfg = forceRefresh ? { _forceRefresh: true } : undefined;
      // First check if enrolled
      const enrollRes = await axios.get('/enrollments/my', reqCfg);
      const approvedEnrollments = enrollRes.data.filter(e => e.status === 'approved');
      
      if (approvedEnrollments.length === 0) {
        setIsEnrolled(false);
        hasLoadedOnceRef.current = true;
        setLoading(false);
        return; // Don't fetch tasks if not enrolled
      }

      setIsEnrolled(true);
      const [tasksRes, subsRes] = await Promise.all([
        axios.get('/tasks', reqCfg),
        axios.get('/submissions', reqCfg) // Returns student's submissions
      ]);
      
      // Sort tasks by effective release date (scheduledAt if present, else createdAt) newest first
      const sortedTasks = tasksRes.data.sort((a, b) => {
        const aEff = new Date(a.scheduledAt || a.createdAt).getTime();
        const bEff = new Date(b.scheduledAt || b.createdAt).getTime();
        if (bEff !== aEff) return bEff - aEff;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });
      
      setTasks(sortedTasks);
      setSubmissions(subsRes.data);
      hasLoadedOnceRef.current = true;
    } catch (error) {
      console.error('Error fetching tasks:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const handleLaunchLocalIde = async (targetTaskId) => {
    try {
      const { data } = await axios.post('/code/ide-launch-token', {
        taskId: targetTaskId,
        returnOrigin: window.location.origin
      });
      if (!data?.launchUrl) throw new Error('Could not generate launch link.');
      window.location.href = data.launchUrl;
      Swal.fire({
        icon: 'info',
        title: 'Open SaRu IDE Local',
        html: '<p class="text-xs text-slate-600">If your desktop app didn&apos;t open automatically, make sure <b>SaRu IDE</b> is installed on your laptop (Windows / macOS) with JDK 17+.</p>',
        confirmButtonColor: '#10b981',
        timer: 5000
      });
    } catch (err) {
      Swal.fire('Local IDE Launch Failed', err.response?.data?.message || err.message, 'error');
    }
  };

  const handleOpenCodingIde = (targetTaskId, { enterFullscreen = true } = {}) => {
    if (enterFullscreen && typeof document !== 'undefined' && !document.fullscreenElement) {
      try {
        const el = document.documentElement;
        const reqFn = el?.requestFullscreen || el?.webkitRequestFullscreen || el?.mozRequestFullScreen || el?.msRequestFullscreen;
        if (typeof reqFn === 'function') {
          Promise.resolve(reqFn.call(el)).catch(() => {});
        }
      } catch {
        // Fallback overlay in StudentCodingIDE prompts if browser blocks direct fullscreen
      }
    }
    navigate(`/student/coding-ide/${targetTaskId}`, {
      state: {
        from: `${location.pathname}${location.search || ''}`,
        openedSameTab: true
      }
    });
  };

  useEffect(() => {
    fetchTasks();
    const handleCodingSubmittedSync = (e) => {
      if (e.key === 'ssms_coding_submitted_at') {
        fetchTasks({ silent: true, forceRefresh: true });
      }
    };
    const handleTestClusterUpdated = () => {
      fetchTasks({ silent: true, forceRefresh: true });
    };
    let lastFocusSyncAt = 0;
    const handleWindowFocusSync = () => {
      // Auto-refresh when student returns to browser from desktop SaRu IDE (throttled to 10s)
      const now = Date.now();
      if (now - lastFocusSyncAt < 10000) return;
      lastFocusSyncAt = now;
      fetchTasks({ silent: true, forceRefresh: true });
    };
    window.addEventListener('storage', handleCodingSubmittedSync);
    window.addEventListener('ssms_test_cluster_updated', handleTestClusterUpdated);
    window.addEventListener('focus', handleWindowFocusSync);
    return () => {
      window.removeEventListener('storage', handleCodingSubmittedSync);
      window.removeEventListener('ssms_test_cluster_updated', handleTestClusterUpdated);
      window.removeEventListener('focus', handleWindowFocusSync);
    };
  }, []);

  // Internally reload tasks & workloads when new tasks, grades, or Cluster B allocations arrive
  useEffect(() => {
    if (!socket) return;
    let debounceTimer = null;
    const triggerSilentSync = () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        fetchTasks({ silent: true, forceRefresh: true });
      }, 500);
    };
    const events = ['new-task-assigned', 'task-graded', 'weekly_workload_published', 'daily-workload-updated', 'clusters_updated'];
    events.forEach((ev) => socket.on(ev, triggerSilentSync));
    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      events.forEach((ev) => socket.off(ev, triggerSilentSync));
    };
  }, [socket]);

  // Auto-open task details modal ONCE if navigating from a notification referencing a task,
  // then immediately clear URL params & location.state so page refreshes never re-open it.
  useEffect(() => {
    const targetTaskId = searchParams.get('taskId') || location.state?.taskId;
    const targetTaskTitle = (searchParams.get('taskTitle') || location.state?.taskTitle || '').trim().toLowerCase();
    const deepLinkKey = `${targetTaskId || ''}::${targetTaskTitle}`;

    if ((targetTaskId || targetTaskTitle) && tasks.length > 0 && handledDeepLinkRef.current !== deepLinkKey) {
      handledDeepLinkRef.current = deepLinkKey;
      const match = tasks.find(t => 
        (targetTaskId && t._id === targetTaskId) || 
        (targetTaskTitle && t.title?.toLowerCase() === targetTaskTitle) ||
        (targetTaskTitle && t.title?.toLowerCase().includes(targetTaskTitle))
      );

      // Clear taskId/taskTitle from URL and state immediately so refresh won't re-trigger
      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete('taskId');
      nextParams.delete('taskTitle');
      const nextSearch = nextParams.toString();
      navigate(`${location.pathname}${nextSearch ? `?${nextSearch}` : ''}`, { replace: true, state: null });

      if (match) {
        const alreadySubmitted = submissions.some(
          s => (s.taskId?._id === match._id || s.taskId === match._id) && s.status !== 'resubmit'
        );
        if (!alreadySubmitted) {
          setSelectedTaskForDetails(match);
        }
      }
    }
  }, [tasks, submissions, searchParams, location.state, location.pathname, navigate]);

  const handleOpenSubmitModal = (task) => {
    setActiveTask(task);
    const existingSub = submissions.find(s => s.taskId?._id === task._id || s.taskId === task._id);
    if (existingSub) {
      setSubData({
        submissionType: existingSub.submissionType || 'text',
        textContent: existingSub.textContent || '',
        linkUrl: existingSub.linkUrl || '',
        remarks: existingSub.remarks || ''
      });
      setStudentSubmittedLinks(existingSub.submittedLinks || []);
    } else {
      setSubData({ submissionType: 'text', textContent: '', linkUrl: '', remarks: '' });
      const initialLinks = (task.requiredLinks || []).map(rl => ({ label: rl.label, url: '' }));
      setStudentSubmittedLinks(initialLinks);
    }
  };

  useEffect(() => {
    window.__ssmsOpenTaskSubmit = (taskId) => {
      const matched = tasks.find(t => t._id === taskId);
      if (matched) {
        handleOpenSubmitModal(matched);
        window.focus();
      }
    };
    return () => {
      delete window.__ssmsOpenTaskSubmit;
    };
  }, [tasks, submissions]);

  const lockedTasks = useMemo(() => tasks.filter(task => task.isLocked), [tasks]);
  const activeTasks = useMemo(() => tasks.filter(task => !task.isLocked), [tasks]);
  const { incompleteTasks, completedTasks, submissionByTaskId } = useMemo(
    () => partitionStudentTasks(activeTasks, submissions),
    [activeTasks, submissions]
  );

  const displayedTasks = useMemo(() => {
    const base = taskStatusFilter === 'completed'
      ? completedTasks
      : taskStatusFilter === 'all'
      ? activeTasks
      : incompleteTasks;
    if (!workloadCategoryFilter || workloadCategoryFilter === 'all') return base;
    return base.filter(t => (t.allocationMeta?.workloadCategory || t.workloadCategory || 'regular_classroom') === workloadCategoryFilter);
  }, [taskStatusFilter, incompleteTasks, completedTasks, activeTasks, workloadCategoryFilter]);

  const nextLockedTask = useMemo(
    () => [...lockedTasks].sort((a, b) => new Date(a.scheduledAt) - new Date(b.scheduledAt))[0],
    [lockedTasks]
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (uploading || !activeTask) return;

    const hasRequiredLinks = Array.isArray(activeTask.requiredLinks) && activeTask.requiredLinks.length > 0;
    if (hasRequiredLinks) {
      for (const reqLink of activeTask.requiredLinks) {
        const matched = studentSubmittedLinks.find(sl => sl && sl.label === reqLink.label);
        const val = String(matched?.url || '').trim();
        if (reqLink.isMandatory && !val) {
          Swal.fire({
            title: 'Task Not Submitted',
            text: `Mandatory link "${reqLink.label}" is missing. Please provide a valid URL before submitting.`,
            icon: 'warning',
            confirmButtonColor: '#6366f1'
          });
          return;
        }
        if (val) {
          const urlCheck = validateSubmissionUrl(val, reqLink.label);
          if (!urlCheck.valid) {
            Swal.fire({
              title: 'Task Not Submitted',
              text: urlCheck.message,
              icon: 'error',
              confirmButtonColor: '#6366f1'
            });
            return;
          }
        }
      }
    } else if (subData.submissionType === 'text') {
      const lineCount = countSubmissionTextLines(subData.textContent);
      if (lineCount === 0) {
        Swal.fire({
          title: 'Task Not Submitted',
          text: `Your text submission is empty. Please write or paste your answer/code (maximum ${MAX_TEXT_SUBMISSION_LINES} lines).`,
          icon: 'warning',
          confirmButtonColor: '#6366f1'
        });
        return;
      }
      if (lineCount > MAX_TEXT_SUBMISSION_LINES) {
        const excess = lineCount - MAX_TEXT_SUBMISSION_LINES;
        Swal.fire({
          title: 'Task Not Submitted',
          text: `Your text submission has ${lineCount} lines, which exceeds the ${MAX_TEXT_SUBMISSION_LINES}-line limit by ${excess} line${excess > 1 ? 's' : ''}. Please shorten it or switch to Link submission.`,
          icon: 'error',
          confirmButtonColor: '#6366f1'
        });
        return;
      }
    } else if (subData.submissionType === 'link') {
      const linkCheck = validateSubmissionUrl(subData.linkUrl, 'Project Link / GitHub URL');
      if (!linkCheck.valid) {
        Swal.fire({
          title: 'Task Not Submitted',
          text: linkCheck.message,
          icon: 'error',
          confirmButtonColor: '#6366f1'
        });
        return;
      }
    }

    setUploading(true);
    try {
      let fileUrl = null;
      const submittedTaskMarks = activeTask.maxMarks || 0;

      const { data: resData } = await axios.post('/submissions', {
        taskId: activeTask._id,
        submissionType: subData.submissionType,
        textContent: subData.textContent,
        linkUrl: subData.linkUrl,
        fileUrl,
        remarks: subData.remarks,
        submittedLinks: studentSubmittedLinks
      });

      const coinsAwarded = resData?.coinsAwarded;
      const xpAwarded = resData?.xpAwarded || 0;
      const allocatedMarks = resData?.taskMarks || submittedTaskMarks;
      const responseLatePenalty = resData?.latePenalty || 0;
      const effectiveMarks = resData?.effectiveMarks ?? Math.max(0, allocatedMarks - responseLatePenalty);
      const saruGrade = resData?.grade || resData?.saruReview || null;
      const reviewText = saruGrade?.feedback || resData?.saruReview?.feedback || '';
      const scoreBlockHtml = saruGrade
        ? `<div class="p-3 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 text-left space-y-1.5">
            <div class="flex items-center justify-between text-xs font-extrabold text-indigo-700 dark:text-indigo-300">
              <span>SaRu AI Auto-Grade</span>
              <span>${escapeHtml(saruGrade.marksObtained ?? effectiveMarks)} / ${escapeHtml(allocatedMarks)} Marks</span>
            </div>
            ${reviewText ? `<p class="text-[11px] text-slate-600 dark:text-slate-300 whitespace-pre-line leading-relaxed">${escapeHtml(reviewText)}</p>` : ''}
          </div>`
        : '';

      const submittedTaskTitle = activeTask.title;
      setActiveTask(null);
      setSelectedTaskForDetails(null);
      setSubData({ submissionType: 'text', textContent: '', linkUrl: '', remarks: '' });
      setStudentSubmittedLinks([]);
      await fetchTasks();
      if (typeof fetchCounts === 'function') {
        fetchCounts();
      }

      const isFestivalTaskReward = Boolean(resData?.isFestivalSpecial || resData?.specialTheme === 'purple-gold' || Number(resData?.coinMultiplier) >= 3);
      const isSundayTaskReward = !isFestivalTaskReward && Boolean(resData?.isSundaySpecial || (coinsAwarded > 0 && isSundayIST()));
      const coinMultiplier = Number(resData?.coinMultiplier || (isFestivalTaskReward ? 3 : isSundayTaskReward ? 2 : 1));
      if (coinsAwarded > 0 && (isFestivalTaskReward || isSundayTaskReward)) {
        window.dispatchEvent(new CustomEvent('ssms:double-coins-fx', {
          detail: {
            dedupeKey: resData?._id ? `task_${resData._id}` : undefined,
            theme: isFestivalTaskReward ? 'purple-gold' : 'gold',
            specialType: isFestivalTaskReward ? 'festival' : 'sunday',
            festivalName: resData?.festivalName || null,
            badgeLabel: isFestivalTaskReward
              ? `Festival Special${resData?.festivalName ? ` • ${resData.festivalName}` : ''} • ${coinMultiplier}x Task Bonus`
              : `Sunday Special • ${coinMultiplier}x Task Bonus`,
            heading: isFestivalTaskReward ? 'TRIPLE COINS!' : 'DOUBLE COINS!',
            coinsAwarded: Number(coinsAwarded),
            multiplier: coinMultiplier,
            newCoins: resData?.newCoins,
            headlineText: `+${Number(coinsAwarded).toLocaleString()} Task Coins Credited (${coinMultiplier}× Bonus!)`,
            subtext: submittedTaskTitle
              ? `"${submittedTaskTitle}" completed on ${isFestivalTaskReward ? 'Festival Special' : 'Sunday Special'}!`
              : `${isFestivalTaskReward ? 'Festival Special 3x' : 'Sunday Special 2x'} task coins added to your wallet!`
          }
        }));
      }

      if (coinsAwarded > 0 || xpAwarded > 0) {
        try {
          soundManager.playSuccess();
        } catch { /* ignore sound playback errors */ }

        Swal.fire({
          title: responseLatePenalty > 0 ? '⏰ Submitted Late!' : '🎉 Graded by SaRu AI!',
          html: `
            <div class="space-y-3 py-2 text-center">
              <div class="flex justify-center animate-bounce">${getGoldCoinHtml(42)}</div>
              ${isSundayTaskReward && coinsAwarded > 0 ? `<div class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300 text-[11px] font-black uppercase">✨ Sunday Special 2x Double Coins!</div>` : ''}
              <p class="text-base font-bold text-slate-800 dark:text-slate-100 inline-flex items-center justify-center gap-2 flex-wrap">
                You earned <span class="text-amber-500 font-extrabold text-xl">+${coinsAwarded} Coins</span>
                ${xpAwarded > 0 ? `<span class="text-slate-400">&amp;</span> <span class="text-violet-500 font-extrabold text-xl">+${xpAwarded} XP</span>` : ''}!
              </p>
              ${scoreBlockHtml}
              <p class="text-xs text-slate-500 dark:text-slate-400">
                ${responseLatePenalty > 0
                  ? `Late penalty (-${responseLatePenalty} mark${responseLatePenalty > 1 ? 's' : ''}) reduced your final score to ${effectiveMarks}/${allocatedMarks} marks.`
                  : `Evaluated immediately by SaRu AI (${effectiveMarks}/${allocatedMarks} marks).`}
              </p>
            </div>
          `,
          icon: responseLatePenalty > 0 ? 'warning' : 'success',
          confirmButtonText: responseLatePenalty > 0 ? 'OK' : 'Awesome!',
          confirmButtonColor: '#6366f1'
        });
      } else if (responseLatePenalty > 0) {
        Swal.fire({
          title: '⏰ Late Submission',
          html: `<div class="space-y-2 text-left"><p class="text-xs text-slate-600">Task submitted, but 0 coins &amp; 0 XP were awarded because late penalty (-${responseLatePenalty} marks) reduced your score to 0/${allocatedMarks}.</p>${scoreBlockHtml}</div>`,
          icon: 'warning'
        });
      } else {
        Swal.fire({
          title: 'Graded by SaRu AI',
          html: scoreBlockHtml || '<p class="text-sm">Task submitted &amp; evaluated successfully!</p>',
          icon: 'success'
        });
      }
    } catch (error) {
      const reason = error.response?.data?.message || (error.response
        ? `Submission failed with server status ${error.response.status}.`
        : 'Network connection error while submitting your work. Please check your internet and try again.');
      Swal.fire({ title: 'Task Not Submitted', text: reason, icon: 'error' });
    } finally {
      setUploading(false);
    }
  };

  const handleViewSubmission = async (sub) => {
    if (focusModeEnabled) {
      try {
        setLoadingSubmissionModal(true);
        setSelectedSubmissionForDetails({ _id: sub._id, taskId: sub.taskId, status: sub.status });
        const { data: fullSub } = await axios.get(`/submissions/${sub._id}`);
        setSelectedSubmissionForDetails(fullSub);
      } catch (error) {
        setSelectedSubmissionForDetails(null);
        Swal.fire('Error', error.response?.data?.message || 'Could not fetch submission details.', 'error');
      } finally {
        setLoadingSubmissionModal(false);
      }
      return;
    }

    const newWin = window.open('about:blank', '_blank');
    if (!newWin) {
      Swal.fire('Popup Blocked', 'Please allow popups for this site to view submitted work in a new tab.', 'warning');
      return;
    }

    try {
      newWin.document.open();
      newWin.document.write('<html><body style="font-family:system-ui,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;color:#64748b;background:#f8fafc;">Loading submission details...</body></html>');
      newWin.document.close();

      const { data: fullSub } = await axios.get(`/submissions/${sub._id}`);
      const isDark = document.documentElement.classList.contains('dark');
      const taskTitle = escapeHtml(fullSub.taskId?.title || sub.taskId?.title || 'My Submitted Work');
      const taskCategory = escapeHtml(fullSub.taskId?.category || sub.taskId?.category || 'General');
      const maxMarks = Number(fullSub.taskId?.maxMarks ?? sub.taskId?.maxMarks ?? 10) || 10;
      const grade = fullSub.grade || null;
      const latePenalty = Number(grade?.latePenalty ?? fullSub.latePenalty ?? 0);
      const isLate = Boolean(fullSub.isLate || latePenalty > 0);
      const coinsEarned = Number(fullSub.coinsAwarded ?? 0);
      const xpEarned = Number(fullSub.xpAwarded ?? 0);
      const submittedTimeText = escapeHtml(formatDateTime(fullSub.submittedAt || fullSub.createdAt) || '—');

      const statusLabel = fullSub.status === 'graded' ? 'Graded' : fullSub.status === 'resubmit' ? 'Resubmit Requested' : 'Submitted';
      const statusClass = fullSub.status === 'graded' ? 'pill-emerald' : fullSub.status === 'resubmit' ? 'pill-amber' : 'pill-blue';

      const gradePct = grade && maxMarks > 0 ? Math.round((Number(grade.marksObtained) / maxMarks) * 100) : null;
      const scoreSummaryText = grade
        ? `${grade.marksObtained} / ${maxMarks}${gradePct !== null ? ` (${gradePct}%)` : ''}`
        : 'Pending Mentor Review';

      const gradeCardHtml = grade
        ? `<div class="grade-card">
            <div class="grade-head">
              <div>
                <div class="grade-eyebrow">Evaluation &amp; Mentor Feedback</div>
                <div class="grade-score">Score: <strong>${escapeHtml(grade.marksObtained)}</strong> / ${maxMarks} Marks ${gradePct !== null ? `<span class="pct-pill">${gradePct}%</span>` : ''}</div>
              </div>
              <div class="grade-meta">
                ${(grade.evaluationSource === 'saru_ai' || grade.evaluatedByName === 'SaRu AI')
                  ? '<span>Reviewed by <strong>SaRu AI</strong></span>'
                  : (grade.evaluatedByName || grade.reviewedBy?.name)
                    ? `<span>Reviewed by <strong>${escapeHtml(grade.evaluatedByName || grade.reviewedBy.name)}</strong></span>`
                    : ''}
                ${grade.reviewedAt ? `<span>${escapeHtml(formatDateTime(grade.reviewedAt))}</span>` : ''}
              </div>
            </div>
            ${latePenalty > 0 ? `<div class="penalty-note">Late Penalty Applied: -${latePenalty} mark${latePenalty > 1 ? 's' : ''}${grade.rawMarks !== undefined ? ` (Raw: ${escapeHtml(grade.rawMarks)} → Final: ${escapeHtml(grade.marksObtained)})` : ''}</div>` : ''}
            ${grade.feedback ? `<div class="feedback-box">${escapeHtml(grade.feedback).replace(/\n/g, '<br/>')}</div>` : ''}
          </div>`
        : `<div class="pending-card">Awaiting mentor grading. Preliminary submission rewards shown above.</div>`;

      const linksHtml = fullSub.submittedLinks && fullSub.submittedLinks.length > 0
        ? `<div class="section">
            <h3 class="section-title">Submitted Links</h3>
            <div class="links-list">
              ${fullSub.submittedLinks.map(link => `
                <a class="link-item" href="${escapeHtml(link.url)}" target="_blank" rel="noreferrer">
                  <span class="link-label">${escapeHtml(link.label)}</span>
                  <span class="link-url">${escapeHtml(link.url)} ↗</span>
                </a>
              `).join('')}
            </div>
          </div>`
        : '';

      const singleLinkHtml = fullSub.submissionType === 'link' && fullSub.linkUrl
        ? `<div class="section">
            <h3 class="section-title">Submitted Reference Link</h3>
            <a class="link-item" href="${escapeHtml(fullSub.linkUrl)}" target="_blank" rel="noreferrer">
              <span class="link-label">Project / Task URL</span>
              <span class="link-url">${escapeHtml(fullSub.linkUrl)} ↗</span>
            </a>
          </div>`
        : '';

      const fileHtml = fullSub.submissionType === 'file' && fullSub.fileUrl
        ? (() => {
            const fullUrl = fullSub.fileUrl.startsWith('http') ? fullSub.fileUrl : `${import.meta.env.VITE_API_URL}${fullSub.fileUrl}`;
            return `<div class="section">
              <h3 class="section-title">Submitted File</h3>
              <a class="link-item" href="${escapeHtml(fullUrl)}" target="_blank" rel="noreferrer">
                <span class="link-label">Download Submitted Attachment</span>
                <span class="link-url">Open File ↗</span>
              </a>
            </div>`;
          })()
        : '';

      const rawTextHtml = fullSub.textContent && fullSub.textContent !== '<p><br></p>' && fullSub.textContent.trim() !== ''
        ? sanitizeTaskHtml(fullSub.textContent)
        : '';
      const hasDarkInlineBg = /background(-color)?\s*:/i.test(rawTextHtml);

      const contentHtml = rawTextHtml
        ? `<div class="section">
            <h3 class="section-title">Submitted Answer / Code</h3>
            <div class="work-viewer ql-editor ${hasDarkInlineBg ? 'work-code-dark' : ''}">${rawTextHtml}</div>
          </div>`
        : '';

      const remarksHtml = fullSub.remarks
        ? `<div class="section">
            <h3 class="section-title">Student Remarks</h3>
            <div class="remarks-box">${escapeHtml(fullSub.remarks)}</div>
          </div>`
        : '';

      newWin.document.open();
      newWin.document.write(`<!doctype html>
<html lang="en" class="${isDark ? 'dark' : ''}">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${taskTitle} — Submitted Work</title>
    <link rel="stylesheet" href="https://cdn.quilljs.com/1.3.6/quill.snow.css" />
    <style>
      :root {
        --bg-page: #f1f5f9;
        --bg-card: #ffffff;
        --bg-header: linear-gradient(90deg, #f8fafc 0%, #ffffff 65%, rgba(238, 242, 255, 0.55) 100%);
        --bg-meta: #f1f5f9;
        --bg-soft: #f8fafc;
        --border: #e2e8f0;
        --text-main: #0f172a;
        --text-sub: #334155;
        --text-muted: #64748b;
      }
      html.dark {
        --bg-page: #020617;
        --bg-card: #0f172a;
        --bg-header: linear-gradient(90deg, #0f172a 0%, #0f172a 65%, rgba(30, 27, 75, 0.45) 100%);
        --bg-meta: rgba(30, 41, 59, 0.75);
        --bg-soft: rgba(2, 6, 23, 0.85);
        --border: #1e293b;
        --text-main: #f8fafc;
        --text-sub: #cbd5e1;
        --text-muted: #94a3b8;
      }
      * { box-sizing: border-box; }
      body {
        margin: 0;
        min-height: 100vh;
        padding: 28px 16px 40px;
        font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        background: var(--bg-page);
        color: var(--text-main);
        line-height: 1.6;
      }
      .container {
        max-width: 900px;
        margin: 0 auto;
        background: var(--bg-card);
        border: 1px solid var(--border);
        border-radius: 24px;
        box-shadow: 0 24px 50px -12px rgba(15, 23, 42, 0.16);
        overflow: hidden;
      }
      .header {
        padding: 22px 26px;
        border-bottom: 1px solid var(--border);
        background: var(--bg-header);
        display: flex;
        flex-wrap: wrap;
        align-items: flex-start;
        justify-content: space-between;
        gap: 14px;
      }
      .pills { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 8px; }
      .pill { font-size: 11px; font-weight: 800; padding: 3px 10px; border-radius: 999px; text-transform: uppercase; letter-spacing: 0.04em; }
      .pill-slate { background: rgba(148, 163, 184, 0.18); color: var(--text-sub); }
      .pill-emerald { background: rgba(16, 185, 129, 0.14); color: #059669; border: 1px solid rgba(16, 185, 129, 0.25); }
      .pill-blue { background: rgba(59, 130, 246, 0.14); color: #2563eb; border: 1px solid rgba(59, 130, 246, 0.25); }
      .pill-amber { background: rgba(245, 158, 11, 0.14); color: #d97706; border: 1px solid rgba(245, 158, 11, 0.28); }
      .pill-rose { background: rgba(244, 63, 94, 0.12); color: #e11d48; border: 1px solid rgba(244, 63, 94, 0.25); }
      h1 { margin: 0; font-size: 22px; font-weight: 900; color: var(--text-main); line-height: 1.25; }
      .subline { margin: 4px 0 0; font-size: 12px; color: var(--text-muted); font-weight: 600; }
      .reward-badges { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; }
      .coin-pill {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 7px 13px;
        border-radius: 12px;
        background: rgba(245, 158, 11, 0.12);
        border: 1px solid rgba(245, 158, 11, 0.28);
        color: #d97706;
        font-size: 13px;
        font-weight: 900;
      }
      html.dark .coin-pill { color: #fcd34d; background: rgba(120, 53, 15, 0.35); }
      .xp-pill {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        padding: 7px 13px;
        border-radius: 12px;
        background: rgba(139, 92, 246, 0.12);
        border: 1px solid rgba(139, 92, 246, 0.28);
        color: #7c3aed;
        font-size: 13px;
        font-weight: 900;
      }
      html.dark .xp-pill { color: #c4b5fd; }
      .meta-bar {
        padding: 12px 26px;
        background: var(--bg-meta);
        border-bottom: 1px solid var(--border);
        display: flex;
        flex-wrap: wrap;
        gap: 16px;
        align-items: center;
        justify-content: space-between;
        font-size: 12px;
        font-weight: 700;
        color: var(--text-sub);
      }
      .body { padding: 26px; space-y: 18px; }
      .grade-card {
        background: linear-gradient(135deg, rgba(16, 185, 129, 0.09), rgba(6, 182, 212, 0.08));
        border: 1px solid rgba(16, 185, 129, 0.28);
        border-radius: 18px;
        padding: 18px 22px;
        margin-bottom: 22px;
      }
      .grade-head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 12px; }
      .grade-eyebrow { font-size: 10px; font-weight: 900; text-transform: uppercase; letter-spacing: 0.07em; color: #059669; }
      .grade-score { font-size: 20px; font-weight: 800; color: var(--text-main); margin-top: 2px; display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
      .pct-pill { font-size: 12px; padding: 2px 9px; border-radius: 999px; background: #10b981; color: #fff; font-weight: 800; }
      .grade-meta { font-size: 12px; color: var(--text-muted); display: flex; flex-direction: column; align-items: flex-end; gap: 2px; }
      .penalty-note { margin-top: 10px; font-size: 12px; font-weight: 700; color: #dc2626; background: rgba(239, 68, 68, 0.1); padding: 6px 10px; border-radius: 8px; display: inline-block; }
      .feedback-box { margin-top: 12px; padding: 12px 14px; border-radius: 12px; background: var(--bg-card); border: 1px solid var(--border); font-size: 13px; color: var(--text-sub); }
      .pending-card {
        background: rgba(59, 130, 246, 0.08);
        border: 1px solid rgba(59, 130, 246, 0.22);
        color: #2563eb;
        border-radius: 14px;
        padding: 13px 16px;
        font-size: 13px;
        font-weight: 700;
        margin-bottom: 22px;
      }
      html.dark .pending-card { color: #93c5fd; }
      .section { margin-top: 18px; }
      .section:first-child { margin-top: 0; }
      .section-title { margin: 0 0 10px; font-size: 11px; font-weight: 900; text-transform: uppercase; letter-spacing: 0.07em; color: #4f46e5; }
      html.dark .section-title { color: #818cf8; }
      .links-list { display: grid; grid-template-columns: 1fr; gap: 8px; }
      .link-item {
        display: flex;
        flex-wrap: wrap;
        justify-content: space-between;
        align-items: center;
        gap: 8px;
        padding: 12px 16px;
        border-radius: 12px;
        background: var(--bg-soft);
        border: 1px solid var(--border);
        text-decoration: none;
      }
      .link-label { font-size: 13px; font-weight: 800; color: var(--text-main); }
      .link-url { font-size: 12px; font-weight: 700; color: #2563eb; word-break: break-all; }
      .work-viewer.ql-editor {
        background: var(--bg-soft);
        border: 1px solid var(--border);
        border-radius: 16px;
        padding: 24px 28px !important;
        font-size: 14px;
        line-height: 1.65;
        overflow-x: auto;
        color: var(--text-main);
      }
      .work-viewer.work-code-dark {
        background: #0f172a !important;
        border-color: #1e293b !important;
        color: #e2e8f0 !important;
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      }
      .work-viewer.work-code-dark * {
        background: transparent !important;
        background-color: transparent !important;
      }
      .remarks-box {
        background: var(--bg-soft);
        border: 1px solid var(--border);
        border-radius: 14px;
        padding: 14px 18px;
        font-size: 14px;
        color: var(--text-sub);
      }
      .footer {
        padding: 14px 24px;
        border-top: 1px solid var(--border);
        background: var(--bg-soft);
        display: flex;
        justify-content: flex-end;
      }
      .close-btn {
        padding: 9px 18px;
        border-radius: 12px;
        border: 1px solid var(--border);
        background: var(--bg-card);
        color: var(--text-sub);
        font-size: 12px;
        font-weight: 700;
        cursor: pointer;
      }
      @media (max-width: 640px) {
        body { padding: 10px 8px 28px; }
        .header, .meta-bar, .body, .footer { padding: 14px 16px; }
        .work-viewer.ql-editor { padding: 16px !important; }
        .grade-meta { align-items: flex-start; }
      }
    </style>
  </head>
  <body>
    <div class="container">
      <div class="header">
        <div>
          <div class="pills">
            <span class="pill pill-slate">${taskCategory}</span>
            <span class="pill ${statusClass}">${statusLabel}</span>
            <span class="pill ${isLate ? 'pill-rose' : 'pill-emerald'}">${isLate ? `Late (${latePenalty}m penalty)` : 'On Time'}</span>
          </div>
          <h1>${taskTitle}</h1>
          <p class="subline">Submitted on: ${submittedTimeText}</p>
        </div>
        <div class="reward-badges">
          <span class="coin-pill">${getGoldCoinHtml(16)} +${coinsEarned} Coins</span>
          <span class="xp-pill">⚡ +${xpEarned} XP</span>
        </div>
      </div>

      <div class="meta-bar">
        <span>Grade: <strong>${escapeHtml(scoreSummaryText)}</strong></span>
        <span>Type: <strong style="text-transform:uppercase;">${escapeHtml(fullSub.submissionType || 'text')}</strong></span>
        <span>Max Marks: <strong>${maxMarks}</strong></span>
      </div>

      <div class="body">
        ${gradeCardHtml}
        ${linksHtml}
        ${singleLinkHtml}
        ${fileHtml}
        ${contentHtml}
        ${remarksHtml}
      </div>

      <div class="footer">
        <button onclick="window.close()" class="close-btn" type="button">Close</button>
      </div>
    </div>
  </body>
</html>`);
      newWin.document.close();
    } catch (error) {
      try { newWin.close(); } catch (_) {}
      console.error('Error fetching submission details:', error);
      Swal.fire('Error', 'Could not fetch submission details.', 'error');
    }
  };

  const handleViewTaskText = (task) => {
    if (focusModeEnabled) {
      setSelectedTaskForDetails(task);
      return;
    }
    const newWin = window.open('about:blank', '_blank');
    if (!newWin) {
      // Fallback to modal only if the browser blocked window.open
      setSelectedTaskForDetails(task);
      return;
    }

    const isDark = document.documentElement.classList.contains('dark');
    const detailSub = submissions.find(s => (s.taskId?._id === task._id || s.taskId === task._id));
    const isSubmitted = !!detailSub;
    const isAlreadySubmitted = !!(detailSub && detailSub.status !== 'resubmit');

    const safeTitle = escapeHtml(task.title || 'Task Details');
    const safeBatch = escapeHtml(task.batchId?.batchName || 'Active Batch');
    const safeCategory = escapeHtml(task.category || 'General');
    const deadlineText = escapeHtml(formatDateTime(task.dueDate) || '—');
    const maxMarks = Number(task.maxMarks) || 0;
    const currentOverdueHrs = (!isSubmitted && task.dueDate && Date.now() > new Date(task.dueDate).getTime())
      ? Math.ceil((Date.now() - new Date(task.dueDate).getTime()) / 3600000)
      : (detailSub?.latePenalty || 0);
    const effectiveMarks = Math.max(0, maxMarks - currentOverdueHrs);
    const rewardCoins = (isAlreadySubmitted && detailSub?.coinsAwarded !== undefined)
      ? detailSub.coinsAwarded
      : effectiveMarks * 10;
    const rewardXp = (isAlreadySubmitted && detailSub?.xpAwarded !== undefined)
      ? detailSub.xpAwarded
      : effectiveMarks * 15;
    const descriptionHtml = sanitizeTaskHtml(task.description) || '<p style="color:#64748b;font-style:italic;">No instructions provided.</p>';
    const startIso = (task.scheduledAt || task.createdAt) ? new Date(task.scheduledAt || task.createdAt).toISOString() : '';
    const dueIso = task.dueDate ? new Date(task.dueDate).toISOString() : '';
    const subIso = detailSub ? new Date(detailSub.submittedAt || detailSub.createdAt).toISOString() : '';
    const latePenalty = Number(detailSub?.latePenalty || 0);

    const requiredLinksHtml = task.requiredLinks && task.requiredLinks.length > 0
      ? `<div class="section">
          <h3 class="section-title">Required Submission Links</h3>
          <div class="links-grid">
            ${task.requiredLinks.map((rl) => `
              <div class="link-card">
                <span class="link-label">${escapeHtml(rl.label)}</span>
                <span class="badge ${rl.isMandatory ? 'badge-red' : 'badge-slate'}">${rl.isMandatory ? 'Mandatory' : 'Optional'}</span>
              </div>
            `).join('')}
          </div>
        </div>`
      : '';

    const footerActionHtml = isAlreadySubmitted
      ? `<span class="submitted-badge">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
          Already Submitted
        </span>`
      : `<button id="proceedSubmitBtn" class="submit-btn" type="button">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
          ${detailSub?.status === 'resubmit' ? 'Resubmit Task' : 'Proceed to Submit'}
        </button>`;

    newWin.document.open();
    newWin.document.write(`<!doctype html>
<html lang="en" class="${isDark ? 'dark' : ''}">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${safeTitle} — SRSMS Task</title>
    <link rel="stylesheet" href="https://cdn.quilljs.com/1.3.6/quill.snow.css" />
    <style>
      :root {
        --bg-page: #f1f5f9;
        --bg-card: #ffffff;
        --bg-header: linear-gradient(90deg, #f8fafc 0%, #ffffff 60%, rgba(238, 242, 255, 0.55) 100%);
        --bg-meta: #f1f5f9;
        --bg-viewer: #f8fafc;
        --bg-footer: #f8fafc;
        --border-color: #e2e8f0;
        --text-main: #0f172a;
        --text-sub: #334155;
        --text-muted: #64748b;
        --divider: #cbd5e1;
      }
      html.dark {
        --bg-page: #020617;
        --bg-card: #0f172a;
        --bg-header: linear-gradient(90deg, #0f172a 0%, #0f172a 60%, rgba(30, 27, 75, 0.45) 100%);
        --bg-meta: rgba(30, 41, 59, 0.75);
        --bg-viewer: rgba(2, 6, 23, 0.85);
        --bg-footer: #0f172a;
        --border-color: #1e293b;
        --text-main: #f8fafc;
        --text-sub: #cbd5e1;
        --text-muted: #94a3b8;
        --divider: #334155;
      }
      * { box-sizing: border-box; }
      body {
        margin: 0;
        min-height: 100vh;
        padding: 28px 16px 40px;
        font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        background: var(--bg-page);
        color: var(--text-main);
        line-height: 1.65;
      }
      .container {
        max-width: 900px;
        margin: 0 auto;
        background: var(--bg-card);
        border: 1px solid var(--border-color);
        border-radius: 24px;
        box-shadow: 0 24px 50px -12px rgba(15, 23, 42, 0.16);
        overflow: hidden;
      }
      .header {
        padding: 22px 26px;
        border-bottom: 1px solid var(--border-color);
        background: var(--bg-header);
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 16px;
      }
      .pills { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 8px; }
      .pill {
        font-size: 11px;
        font-weight: 700;
        padding: 3px 10px;
        border-radius: 999px;
      }
      .pill-batch { background: rgba(148, 163, 184, 0.18); color: var(--text-sub); }
      .pill-cat { background: rgba(16, 185, 129, 0.12); color: #059669; border: 1px solid rgba(16, 185, 129, 0.25); }
      html.dark .pill-cat { color: #34d399; }
      h1 { margin: 0; font-size: 24px; font-weight: 900; color: var(--text-main); line-height: 1.25; }
      .meta-bar {
        padding: 13px 26px;
        background: var(--bg-meta);
        border-bottom: 1px solid var(--border-color);
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        font-size: 12px;
        font-weight: 700;
        color: var(--text-sub);
      }
      .meta-group { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; }
      .meta-item { display: inline-flex; align-items: center; gap: 6px; }
      .meta-divider { width: 1px; height: 16px; background: var(--divider); }
      .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; color: var(--text-main); }
      .marks-val { color: #059669; font-weight: 800; }
      html.dark .marks-val { color: #34d399; }
      .coin-tag {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        background: rgba(245, 158, 11, 0.12);
        color: #d97706;
        border: 1px solid rgba(245, 158, 11, 0.28);
        padding: 3px 10px;
        border-radius: 8px;
      }
      html.dark .coin-tag { color: #fcd34d; background: rgba(120, 53, 15, 0.35); }
      .timer-pill {
        display: inline-flex;
        flex-direction: column;
        align-items: flex-end;
        justify-content: center;
        gap: 3px;
        padding: 10px 18px;
        border-radius: 16px;
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        border: 2px solid transparent;
        flex-shrink: 0;
        transition: all 0.25s ease;
      }
      .timer-label {
        font-family: system-ui, -apple-system, sans-serif;
        font-size: 10px;
        font-weight: 900;
        letter-spacing: 0.08em;
        text-transform: uppercase;
        display: inline-flex;
        align-items: center;
        gap: 4px;
      }
      .timer-value {
        font-size: 20px;
        font-weight: 900;
        line-height: 1.1;
        display: inline-flex;
        align-items: center;
        gap: 8px;
      }
      .timer-green {
        background: #ecfdf5;
        color: #059669;
        border-color: #6ee7b7;
        box-shadow: 0 6px 18px rgba(16, 185, 129, 0.14);
      }
      html.dark .timer-green {
        background: rgba(6, 78, 59, 0.45);
        color: #34d399;
        border-color: rgba(16, 185, 129, 0.45);
      }
      .timer-yellow {
        background: #fef9c3;
        color: #b45309;
        border-color: #facc15;
        box-shadow: 0 6px 20px rgba(234, 179, 8, 0.22);
      }
      html.dark .timer-yellow {
        background: rgba(113, 63, 18, 0.48);
        color: #fde047;
        border-color: rgba(250, 204, 21, 0.55);
      }
      .timer-red {
        background: #fef2f2;
        color: #dc2626;
        border-color: #ef4444;
        box-shadow: 0 6px 24px rgba(239, 68, 68, 0.3);
        animation: redWarningPulse 1.15s ease-in-out infinite;
      }
      html.dark .timer-red {
        background: rgba(127, 29, 29, 0.55);
        color: #fca5a5;
        border-color: #ef4444;
      }
      @keyframes redWarningPulse {
        0%, 100% { transform: scale(1); box-shadow: 0 6px 22px rgba(239, 68, 68, 0.28); }
        50% { transform: scale(1.02); box-shadow: 0 8px 28px rgba(239, 68, 68, 0.5); }
      }
      .body { padding: 26px; }
      .ql-editor { font-size: 15px; color: var(--text-main); line-height: 1.7; }
      .instructions {
        background: var(--bg-viewer);
        border: 1px solid var(--border-color);
        border-radius: 16px;
        overflow-x: auto;
        box-shadow: inset 0 2px 4px rgba(15, 23, 42, 0.04);
      }
      .instructions.ql-editor {
        padding: 30px 34px !important;
      }
      .instructions p { margin: 8px 0; }
      .instructions p:first-child, .instructions h1:first-child, .instructions h2:first-child, .instructions h3:first-child { margin-top: 0; }
      .instructions p:last-child, .instructions ul:last-child, .instructions ol:last-child { margin-bottom: 0; }
      .instructions ul, .instructions ol { padding-left: 22px; margin: 10px 0; }
      .instructions pre {
        background: #0f172a;
        color: #e2e8f0;
        border-radius: 10px;
        padding: 14px;
        overflow-x: auto;
      }
      .section { margin-top: 22px; }
      .section-title {
        margin: 0 0 12px;
        font-size: 12px;
        font-weight: 900;
        text-transform: uppercase;
        letter-spacing: 0.06em;
        color: #4f46e5;
      }
      .links-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 10px; }
      .link-card {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 12px 14px;
        border-radius: 12px;
        background: var(--bg-viewer);
        border: 1px solid var(--border-color);
      }
      .link-label { font-size: 13px; font-weight: 700; color: var(--text-main); }
      .badge { font-size: 10px; font-weight: 800; padding: 3px 8px; border-radius: 999px; text-transform: uppercase; }
      .badge-red { background: #fee2e2; color: #dc2626; }
      .badge-slate { background: #e2e8f0; color: #475569; }
      .footer {
        padding: 16px 24px;
        border-top: 1px solid var(--border-color);
        background: var(--bg-footer);
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
      }
      .close-btn {
        padding: 9px 16px;
        border-radius: 12px;
        border: 1px solid var(--border-color);
        background: var(--bg-card);
        color: var(--text-sub);
        font-size: 12px;
        font-weight: 700;
        cursor: pointer;
      }
      .close-btn:hover { background: var(--bg-meta); }
      .submit-btn {
        display: inline-flex;
        align-items: center;
        gap: 7px;
        padding: 10px 20px;
        border: 0;
        border-radius: 12px;
        background: linear-gradient(90deg, #10b981, #059669);
        color: #ffffff;
        font-size: 12px;
        font-weight: 800;
        box-shadow: 0 6px 18px rgba(16, 185, 129, 0.28);
        cursor: pointer;
      }
      .submit-btn:hover { opacity: 0.94; }
      .submitted-badge {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 8px 14px;
        border-radius: 12px;
        background: rgba(16, 185, 129, 0.14);
        color: #059669;
        border: 1px solid rgba(16, 185, 129, 0.25);
        font-size: 12px;
        font-weight: 800;
      }
      @media (max-width: 640px) {
        body { padding: 10px 8px 28px; }
        .header { flex-direction: column; align-items: stretch; }
        .timer-pill { align-items: flex-start; width: 100%; }
        .timer-value { font-size: 17px; }
        .header, .meta-bar, .body, .footer { padding: 14px 16px; }
        .instructions.ql-editor { padding: 18px !important; }
        .meta-divider { display: none; }
        h1 { font-size: 20px; }
      }
    </style>
  </head>
  <body>
    <div class="container">
      <div class="header">
        <div>
          <div class="pills">
            <span class="pill pill-batch">${safeBatch}</span>
            <span class="pill pill-cat">${safeCategory}</span>
          </div>
          <h1>${safeTitle}</h1>
        </div>
        <div id="liveTimerPill" class="timer-pill"></div>
      </div>

      <div class="meta-bar">
        <div class="meta-group">
          <span class="meta-item">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#6366f1" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
            Deadline: <strong class="mono">${deadlineText}</strong>
          </span>
          <span class="meta-divider"></span>
          <span class="meta-item">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#f59e0b" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="6"/><path d="M15.477 12.89 17 22l-5-3-5 3 1.523-9.11"/></svg>
            Marks: <strong class="marks-val">${maxMarks}</strong>
          </span>
          <span class="meta-divider"></span>
          <span class="coin-tag">
            ${getGoldCoinHtml(15)}
            Reward: <strong class="mono">+${rewardCoins} Coins</strong>
          </span>
          <span class="meta-divider"></span>
          <span class="meta-item" style="color:#7c3aed;">
            ⚡ <strong class="mono">+${rewardXp} XP</strong>
          </span>
        </div>
      </div>

      <div class="body">
        <div id="taskInstructions" class="instructions ql-editor">${descriptionHtml}</div>
        ${requiredLinksHtml}
      </div>

      <div class="footer">
        <button id="closeTabBtn" class="close-btn" type="button">Close</button>
        ${footerActionHtml}
      </div>
    </div>

    <script>
      (function () {
        var startIso = ${JSON.stringify(startIso)};
        var dueIso = ${JSON.stringify(dueIso)};
        var subIso = ${JSON.stringify(subIso)};
        var isSubmitted = ${JSON.stringify(isSubmitted)};
        var latePenalty = ${JSON.stringify(latePenalty)};
        var taskId = ${JSON.stringify(task._id)};
        var timerEl = document.getElementById('liveTimerPill');

        function pad(n) { return String(n).padStart(2, '0'); }
        function clockIcon() {
          return '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>';
        }
        function warnIcon() {
          return '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>';
        }

        function renderTimer() {
          if (!timerEl || !dueIso) {
            if (timerEl) timerEl.style.display = 'none';
            return;
          }
          var dueTime = new Date(dueIso).getTime();
          if (isSubmitted && subIso) {
            var subTime = new Date(subIso).getTime();
            if (subTime > dueTime) {
              var delayHours = Math.ceil((subTime - dueTime) / 3600000);
              var pen = latePenalty || delayHours;
              timerEl.className = 'timer-pill timer-red';
              timerEl.innerHTML =
                '<span class="timer-label">' + warnIcon() + ' LATE SUBMISSION</span>' +
                '<span class="timer-value">' + clockIcon() + '<span>Submitted ' + delayHours + 'h late (-' + pen + ' mark' + (pen > 1 ? 's' : '') + ')</span></span>';
            } else {
              timerEl.className = 'timer-pill timer-green';
              timerEl.innerHTML =
                '<span class="timer-label">COMPLETED</span>' +
                '<span class="timer-value">' + clockIcon() + '<span>Submitted on time</span></span>';
            }
            return;
          }

          var nowMs = Date.now();
          var diffMs = dueTime - nowMs;
          var startTime = startIso ? new Date(startIso).getTime() : 0;
          var totalWindow = (startTime > 0 && dueTime > startTime) ? (dueTime - startTime) : 0;
          var yellowThreshold = totalWindow > 0 ? Math.min(45 * 60000, Math.round(totalWindow * 0.5)) : 45 * 60000;
          var redThreshold = totalWindow > 0 ? Math.min(15 * 60000, Math.round(totalWindow * 0.25)) : 15 * 60000;

          if (diffMs > 0) {
            var totalSec = Math.floor(diffMs / 1000);
            var d = Math.floor(totalSec / 86400);
            var h = Math.floor((totalSec % 86400) / 3600);
            var m = Math.floor((totalSec % 3600) / 60);
            var s = totalSec % 60;
            var str = d > 0 ? (d + 'd ' + pad(h) + 'h ' + pad(m) + 'm ' + pad(s) + 's') : (pad(h) + 'h ' + pad(m) + 'm ' + pad(s) + 's');

            if (diffMs <= redThreshold) {
              timerEl.className = 'timer-pill timer-red';
              timerEl.innerHTML =
                '<span class="timer-label">' + warnIcon() + ' WARNING! FINAL MINUTES</span>' +
                '<span class="timer-value">' + clockIcon() + '<span>' + str + '</span></span>';
            } else if (diffMs <= yellowThreshold) {
              timerEl.className = 'timer-pill timer-yellow';
              timerEl.innerHTML =
                '<span class="timer-label">HURRY UP • TIME LOW</span>' +
                '<span class="timer-value">' + clockIcon() + '<span>' + str + '</span></span>';
            } else {
              timerEl.className = 'timer-pill timer-green';
              timerEl.innerHTML =
                '<span class="timer-label">TIME REMAINING</span>' +
                '<span class="timer-value">' + clockIcon() + '<span>' + str + '</span></span>';
            }
          } else {
            var overdueHours = Math.ceil(Math.abs(diffMs) / 3600000);
            timerEl.className = 'timer-pill timer-red';
            timerEl.innerHTML =
              '<span class="timer-label">' + warnIcon() + ' WARNING! DEADLINE PASSED</span>' +
              '<span class="timer-value">' + clockIcon() + '<span>Overdue ' + overdueHours + 'h (-' + overdueHours + ' mark' + (overdueHours > 1 ? 's' : '') + ')</span></span>';
          }
        }

        renderTimer();
        if (!isSubmitted && dueIso) {
          setInterval(renderTimer, 1000);
        }

        document.getElementById('closeTabBtn')?.addEventListener('click', function () {
          window.close();
        });

        document.getElementById('proceedSubmitBtn')?.addEventListener('click', function () {
          try {
            if (window.opener && typeof window.opener.__ssmsOpenTaskSubmit === 'function') {
              window.opener.__ssmsOpenTaskSubmit(taskId);
              window.opener.focus();
            }
          } catch (e) {}
          window.close();
        });
      })();
    </script>
  </body>
</html>`);
    newWin.document.close();
  };

  if (loading) return <SkeletonLoader type="table" />;

  if (!isEnrolled) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-center px-4">
        <div className="w-24 h-24 bg-rose-100 dark:bg-rose-900/30 rounded-full flex items-center justify-center mb-6">
          <FileTextIcon size={40} className="text-rose-500" />
        </div>
        <h2 className="text-3xl font-bold text-slate-900 dark:text-white mb-4">No Batch Assigned</h2>
        <p className="text-slate-600 dark:text-slate-400 max-w-md text-base">
          You are not currently assigned to a batch. Please contact your Administrator or Mentor to be assigned to a batch.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">My Tasks</h1>
            {refreshing ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 text-indigo-600 dark:text-indigo-300 text-[11px] font-bold">
                <RefreshCw size={11} className="animate-spin" />
                Syncing tasks...
              </span>
            ) : (
              <button
                type="button"
                onClick={() => fetchTasks({ silent: true, forceRefresh: true })}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-bold text-slate-500 hover:text-indigo-600 dark:text-slate-400 dark:hover:text-indigo-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                title="Refresh tasks internally"
              >
                <RefreshCw size={12} />
                Refresh
              </button>
            )}

            {/* SaRu IDE Desktop Direct Download Buttons (asks confirmation, then downloads latest GitHub Release!) */}
            <div className="inline-flex items-center gap-1.5 ml-1 flex-wrap">
              <button
                type="button"
                onClick={async () => {
                  const confirm = await Swal.fire({
                    icon: 'question',
                    title: 'Download SaRu IDE for Windows?',
                    html: '<p class="text-xs text-slate-600 mb-2">Download the latest <b>SaRu IDE (.exe)</b> installer from GitHub Releases?</p><div style="text-align:left;font-size:11px;padding:8px 10px;border-radius:8px;background:#fffbeb;border:1px solid #fde68a;color:#92400e;"><b>First-time install tip:</b> If Windows shows <i>"Unknown publisher"</i>, click <b>More info → Run anyway</b>.</div>',
                    showCancelButton: true,
                    confirmButtonText: 'Download',
                    cancelButtonText: 'Cancel',
                    confirmButtonColor: '#10b981'
                  });
                  if (!confirm.isConfirmed) return;
                  const envUrl = import.meta.env.VITE_SARU_IDE_WIN_URL;
                  if (envUrl) { window.open(envUrl, '_blank', 'noopener,noreferrer'); return; }
                  const fallback = 'https://github.com/saranthecoder/SaRu-IDE/releases/latest';
                  try {
                    const r = await fetch('https://api.github.com/repos/saranthecoder/SaRu-IDE/releases/latest');
                    const rel = await r.json();
                    const asset = (rel?.assets || []).find((a) => /\.exe$/i.test(a.name || ''));
                    if (asset?.browser_download_url) {
                      const a = document.createElement('a');
                      a.href = asset.browser_download_url;
                      a.download = asset.name;
                      document.body.appendChild(a);
                      a.click();
                      a.remove();
                      Swal.fire({ toast: true, position: 'top-end', icon: 'success', title: `Downloading ${asset.name} (${rel.tag_name || 'latest'})`, showConfirmButton: false, timer: 3000 });
                      return;
                    }
                  } catch {}
                  window.open(fallback, '_blank', 'noopener,noreferrer');
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold transition-colors cursor-pointer"
                title="Download latest SaRu IDE for Windows (.exe)"
              >
                <Download size={12} />
                <span>IDE Win (.exe)</span>
              </button>
              <button
                type="button"
                onClick={async () => {
                  const confirm = await Swal.fire({
                    icon: 'question',
                    title: 'Download SaRu IDE for macOS?',
                    html: '<p class="text-xs text-slate-600 mb-2">Download the latest <b>SaRu IDE (.dmg)</b> installer from GitHub Releases?</p><div style="text-align:left;font-size:11px;padding:8px 10px;border-radius:8px;background:#eff6ff;border:1px solid #bfdbfe;color:#1e40af;"><b>If macOS says "damaged and can\'t be opened":</b><br/>Drag <b>SaRu IDE</b> to <b>Applications</b>, then run in Terminal:<br/><code style="display:block;margin-top:4px;padding:4px 6px;border-radius:4px;background:#dbeafe;user-select:all;">xattr -cr "/Applications/SaRu IDE.app"</code></div>',
                    showCancelButton: true,
                    confirmButtonText: 'Download',
                    cancelButtonText: 'Cancel',
                    confirmButtonColor: '#0284c7'
                  });
                  if (!confirm.isConfirmed) return;
                  const envUrl = import.meta.env.VITE_SARU_IDE_MAC_URL;
                  if (envUrl) { window.open(envUrl, '_blank', 'noopener,noreferrer'); return; }
                  const fallback = 'https://github.com/saranthecoder/SaRu-IDE/releases/latest';
                  try {
                    const r = await fetch('https://api.github.com/repos/saranthecoder/SaRu-IDE/releases/latest');
                    const rel = await r.json();
                    const asset = (rel?.assets || []).find((a) => /\.dmg$/i.test(a.name || ''));
                    if (asset?.browser_download_url) {
                      const a = document.createElement('a');
                      a.href = asset.browser_download_url;
                      a.download = asset.name;
                      document.body.appendChild(a);
                      a.click();
                      a.remove();
                      Swal.fire({ toast: true, position: 'top-end', icon: 'success', title: `Downloading ${asset.name} (${rel.tag_name || 'latest'})`, showConfirmButton: false, timer: 3000 });
                      return;
                    }
                  } catch {}
                  window.open(fallback, '_blank', 'noopener,noreferrer');
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/35 text-sky-700 dark:text-sky-300 text-[11px] font-bold transition-colors cursor-pointer"
                title="Download latest SaRu IDE for macOS (.dmg)"
              >
                <Download size={12} />
                <span>IDE Mac (.dmg)</span>
              </button>
            </div>
          </div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mt-1">
            {incompleteTasks.length > 0
              ? `${incompleteTasks.length} incomplete task${incompleteTasks.length === 1 ? '' : 's'} remaining to submit`
              : 'All unlocked tasks submitted'}
          </p>
        </div>

        {/* Incomplete / Completed / All Filter Tabs (All tasks till now) */}
        <div className="inline-flex items-center p-1.5 rounded-2xl bg-white/80 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 shadow-sm backdrop-blur-md self-start sm:self-auto gap-1 flex-wrap">
          <button
            type="button"
            onClick={() => setTaskStatusFilter('incomplete')}
            className={`px-3.5 py-2 rounded-xl text-xs font-extrabold transition-all flex items-center gap-2 cursor-pointer ${
              taskStatusFilter === 'incomplete'
                ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-md shadow-amber-500/25'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700/60'
            }`}
          >
            <Clock size={14} />
            <span>Incomplete</span>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
              taskStatusFilter === 'incomplete'
                ? 'bg-white/25 text-white'
                : 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300'
            }`}>
              {incompleteTasks.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setTaskStatusFilter('completed')}
            className={`px-3.5 py-2 rounded-xl text-xs font-extrabold transition-all flex items-center gap-2 cursor-pointer ${
              taskStatusFilter === 'completed'
                ? 'bg-gradient-to-r from-emerald-500 to-teal-600 text-white shadow-md shadow-emerald-500/25'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700/60'
            }`}
          >
            <CheckCircle size={14} />
            <span>Completed</span>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
              taskStatusFilter === 'completed'
                ? 'bg-white/25 text-white'
                : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
            }`}>
              {completedTasks.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setTaskStatusFilter('all')}
            className={`px-3.5 py-2 rounded-xl text-xs font-extrabold transition-all flex items-center gap-2 cursor-pointer ${
              taskStatusFilter === 'all'
                ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-md'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700/60'
            }`}
          >
            <span>All</span>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
              taskStatusFilter === 'all'
                ? 'bg-white/20 dark:bg-slate-900/15 text-white dark:text-slate-900'
                : 'bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
            }`}>
              {activeTasks.length}
            </span>
          </button>
        </div>
      </div>

      {/* Cluster B Only: Merged Workload + Next Scheduled Work Bar */}
      {(() => {
        const nextScheduledContent = nextLockedTask ? (
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-indigo-100 dark:bg-indigo-950/60 flex items-center justify-center text-indigo-500 shrink-0">
                <Lock size={17} />
              </div>
              <div className="min-w-0">
                <span className="text-[10px] font-bold bg-indigo-100 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400 px-2 py-0.5 rounded-md border border-indigo-200 dark:border-indigo-900/50 uppercase tracking-wide">
                  Next Scheduled Work
                </span>
                <h3 className="text-sm font-extrabold text-slate-800 dark:text-white leading-tight mt-0.5 truncate">
                  Scheduled Task ({nextLockedTask.batchId?.batchName})
                </h3>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-semibold text-slate-500 dark:text-slate-400 shrink-0">
              <span className="flex items-center gap-1.5">
                <Calendar size={13} className="text-slate-400" /> Due: {formatDateTime(nextLockedTask.dueDate)}
              </span>
              {nextLockedTask.maxMarks !== undefined && <span>Marks: {nextLockedTask.maxMarks}</span>}
              <span className="bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 px-3 py-1 rounded-xl font-bold flex items-center gap-1.5">
                <Lock size={12} /> Unlocks: {format12HourDateTime(nextLockedTask.scheduledAt)}
              </span>
            </div>
          </div>
        ) : null;

        return (
          <>
            <ClusterBWeeklyWorkloadSection
              workloadCategoryFilter={workloadCategoryFilter}
              onWorkloadCategoryFilterChange={setWorkloadCategoryFilter}
              taskStatusFilter={taskStatusFilter}
              onClusterBActiveChange={setIsClusterBActive}
              activeTasks={activeTasks}
              submissionByTaskId={submissionByTaskId}
              tasksVersion={tasks.length + submissions.length}
              nextScheduledFooter={nextScheduledContent}
            />

            {/* Standalone Next Scheduled Work Banner (for unassigned students) */}
            {isClusterBActive === false && nextScheduledContent && (
              <div className="glass-panel overflow-hidden rounded-3xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5 bg-indigo-50/10 dark:bg-indigo-950/5">
                {nextScheduledContent}
              </div>
            )}
          </>
        );
      })()}
      
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {displayedTasks.map(task => {
          const submission = submissionByTaskId.get(String(task._id));
          const isSubmitted = Boolean(submission && submission.status !== 'resubmit');
          const isResubmit = submission?.status === 'resubmit';
          const isNew = new Date(task.createdAt) > new Date(Date.now() - 24 * 60 * 60 * 1000);
          const isOverdue = new Date() > new Date(task.dueDate) && !isSubmitted;

          const rawMax = Number(task.maxMarks) || 0;
          const overdueHrsNow = (!isSubmitted && task.dueDate && Date.now() > new Date(task.dueDate).getTime())
            ? Math.ceil((Date.now() - new Date(task.dueDate).getTime()) / 3600000)
            : (submission?.latePenalty || 0);
          const reducedMarks = Math.max(0, rawMax - overdueHrsNow);
          const displayCoins = (isSubmitted && submission?.coinsAwarded !== undefined)
            ? submission.coinsAwarded
            : reducedMarks * 10;
          const displayXp = (isSubmitted && submission?.xpAwarded !== undefined)
            ? submission.xpAwarded
            : reducedMarks * 15;

          const isCodingQueued =
            task.taskType === 'coding' &&
            submission?.status !== 'graded' &&
            ['queued', 'compiling'].includes(submission?.codingResult?.evaluationStatus);

          const totalCodingCases = task.codingSpec?.totalTestCases || (task.codingSpec?.testCases?.length || 0);

          return (
            <div
              key={task._id}
              className={`christmas-task-card group relative rounded-2xl bg-white dark:bg-slate-900 border transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg flex flex-col p-5 ${
                isOverdue
                  ? 'border-rose-200 dark:border-rose-900/60 border-l-4 border-l-rose-500 shadow-sm'
                  : 'border-slate-200/90 dark:border-slate-800 shadow-sm shadow-slate-200/40 dark:shadow-black/30'
              }`}
            >
              {/* Top Row: Context Tags (Left) + Countdown / Status (Right) */}
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                  {task.allocationMeta ? (
                    <>
                      <ClusterBadge name="Cluster B" color="emerald" size="xs" />
                      <span
                        className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full font-bold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-800/50"
                        title={task.allocationMeta.overrideReason || `Personalized Cluster B allocation (${task.allocationMeta.approvedWorkloadPercent}%)`}
                      >
                        {task.allocationMeta.allocationSource === 'manual_mentor'
                          ? 'Mentor Override'
                          : `${task.allocationMeta.approvedWorkloadPercent}% Load`}
                      </span>
                    </>
                  ) : (
                    (task.clusterId?.name || task.clusterNameSnapshot) && (
                      <ClusterBadge
                        name={task.clusterId?.name || task.clusterNameSnapshot}
                        color={task.clusterId?.color || 'indigo'}
                        size="xs"
                      />
                    )
                  )}
                  {isOverdue && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wide bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400 border border-rose-200 dark:border-rose-800/50">
                      Overdue
                    </span>
                  )}
                  {isResubmit && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wide bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200 dark:border-amber-800/50">
                      Resubmit
                    </span>
                  )}
                  {task.isOptional && (
                    <span
                      className="text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wide bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300 border border-slate-200 dark:border-slate-700"
                      title="Optional task — does not block daily Check-In eligibility"
                    >
                      Optional
                    </span>
                  )}
                  {!isOverdue && !isSubmitted && isNew && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wide bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-800/50">
                      New
                    </span>
                  )}
                </div>

                <div className="shrink-0">
                  <TaskCountdownTimer dueDate={task.dueDate} isSubmitted={isSubmitted} submission={submission} />
                </div>
              </div>

              {/* Title + Subtle Batch Subtitle */}
              <div className="mb-3.5">
                <h3 className="font-bold text-[15px] text-slate-900 dark:text-white leading-snug line-clamp-2 group-hover:text-primary-600 dark:group-hover:text-primary-400 transition-colors">
                  {task.title}
                </h3>
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-1 truncate">
                  {task.batchId?.batchName || 'Active Batch'}
                  {task.allocationMeta?.workloadCategory && task.allocationMeta.workloadCategory !== 'classroom'
                    ? ` · ${
                        task.allocationMeta.workloadCategory === 'daily_wfh'
                          ? 'Daily WFH'
                          : task.allocationMeta.workloadCategory === 'sunday_workload'
                          ? 'Sunday'
                          : 'Festival'
                      }`
                    : ''}
                  {task.savedFromPreviousCluster ? ' · Saved from prior cluster' : ''}
                </p>
              </div>

              {/* Clean Unified Rewards & Specs Surface */}
              <div className="rounded-xl bg-slate-50/90 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-700/60 px-3.5 py-2.5 mb-4 space-y-2 flex-1 flex flex-col justify-center">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-slate-700 dark:text-slate-200">
                    {task.maxMarks} Marks
                  </span>
                  <div className="flex items-center gap-3 font-bold">
                    <span className={`inline-flex items-center gap-1 ${
                      overdueHrsNow > 0
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-amber-600 dark:text-amber-400'
                    }`}>
                      <GoldCoinIcon size={13} />
                      {isSubmitted ? `+${displayCoins}` : `+${displayCoins}${overdueHrsNow > 0 ? ' (Late)' : ''}`}
                    </span>
                    <span className="text-violet-600 dark:text-violet-400 font-semibold">
                      +{displayXp} XP
                    </span>
                  </div>
                </div>

                {task.taskType === 'coding' ? (
                  <div className="pt-2 border-t border-slate-200/70 dark:border-slate-700/60 flex items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-300">
                    <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                      SaRu IDE · {task.codingSpec?.difficulty || 'Medium'}
                    </span>
                    <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400 truncate">
                      {totalCodingCases} Cases · TC {task.codingSpec?.expectedTimeComplexity || 'O(N)'} · SC {task.codingSpec?.expectedSpaceComplexity || 'O(1)'}
                    </span>
                  </div>
                ) : task.taskType === 'file' && task.fileUrl ? (
                  <div className="pt-2 border-t border-slate-200/70 dark:border-slate-700/60">
                    <a
                      href={task.fileUrl.startsWith('http') ? task.fileUrl : `${import.meta.env.VITE_API_URL}${task.fileUrl}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-theme-primary hover:underline cursor-pointer"
                    >
                      <FileTextIcon size={14} /> Download Task Instructions
                    </a>
                  </div>
                ) : task.taskType === 'link' && task.linkUrl ? (
                  <div className="pt-2 border-t border-slate-200/70 dark:border-slate-700/60">
                    <a
                      href={task.linkUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                    >
                      <LinkIcon size={14} /> Open Task Reference Link
                    </a>
                  </div>
                ) : (
                  <div className="pt-2 border-t border-slate-200/70 dark:border-slate-700/60">
                    <button
                      type="button"
                      onClick={() => handleViewTaskText(task)}
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-primary-600 dark:text-primary-400 hover:underline cursor-pointer"
                    >
                      <Eye size={14} /> View Task Instructions
                    </button>
                  </div>
                )}
              </div>

              {/* Clean Footer Bar: Due Date (Left) + Single Clear Primary CTA (Right) */}
              <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800 mt-auto">
                <div className={`inline-flex items-center gap-1.5 text-[11px] font-semibold ${
                  isOverdue ? 'text-rose-600 dark:text-rose-400' : 'text-slate-500 dark:text-slate-400'
                }`}>
                  <Calendar size={13} className="shrink-0" />
                  <span>Due {formatDateTime(task.dueDate)}</span>
                </div>

                {isSubmitted ? (
                  <div className="flex items-center gap-1.5 shrink-0">
                    {task.taskType === 'coding' ? (
                      <button
                        type="button"
                        onClick={() => handleOpenCodingIde(task._id, { enterFullscreen: false })}
                        className="text-xs font-bold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 px-2.5 py-1.5 rounded-xl transition-colors flex items-center gap-1 cursor-pointer"
                      >
                        <ExternalLink size={12} /> Code
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleViewSubmission(submission)}
                        className="text-xs font-bold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 px-2.5 py-1.5 rounded-xl transition-colors flex items-center gap-1 cursor-pointer"
                      >
                        <Eye size={12} /> View
                      </button>
                    )}
                    <span className={`px-2.5 py-1.5 text-[11px] font-bold rounded-xl whitespace-nowrap ${
                      submission.status === 'graded'
                        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/50'
                        : isCodingQueued
                          ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/50'
                          : 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 border border-blue-200 dark:border-blue-800/50'
                    }`}>
                      {submission.status === 'graded'
                        ? 'Graded'
                        : isCodingQueued
                          ? 'Grading...'
                          : 'Submitted'}
                    </span>
                  </div>
                ) : task.taskType === 'coding' ? (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleLaunchLocalIde(task._id)}
                      title="Open in SRMS Code Studio (Local JDK, No Copy-Paste)"
                      className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-2 px-2.5 text-[11px] rounded-xl flex items-center gap-1 shadow-sm transition-colors whitespace-nowrap cursor-pointer shrink-0"
                    >
                      <Code2 size={12} /> Local IDE
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenCodingIde(task._id, { enterFullscreen: true })}
                      className="bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-600 dark:hover:bg-indigo-500 text-white font-bold py-2 px-3 text-xs rounded-xl flex items-center gap-1.5 shadow-sm transition-colors whitespace-nowrap cursor-pointer shrink-0"
                    >
                      <ExternalLink size={13} /> {isResubmit ? 'Resubmit' : 'Web IDE'}
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleOpenSubmitModal(task)}
                    className="bg-gradient-to-r from-primary-500 to-theme-accent hover:from-primary-600 hover:to-theme-accent text-white font-bold py-2 px-3.5 text-xs rounded-xl flex items-center gap-1.5 shadow-sm transition-all whitespace-nowrap cursor-pointer shrink-0"
                  >
                    <Upload size={13} /> {isResubmit ? 'Resubmit' : 'View & Submit'}
                  </button>
                )}
              </div>
            </div>
          );
        })}
        {activeTasks.length === 0 ? (
          <div className="col-span-full p-8 text-center text-slate-500 dark:text-slate-400">No active tasks found for your batches.</div>
        ) : displayedTasks.length === 0 && taskStatusFilter === 'incomplete' ? (
          <div className="col-span-full glass-panel rounded-3xl p-10 text-center border border-emerald-200 dark:border-emerald-800/40 space-y-3">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-emerald-100 dark:bg-emerald-900/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <CheckCircle size={28} />
            </div>
            <h3 className="text-lg font-extrabold text-slate-800 dark:text-white">All tasks completed!</h3>
            <p className="text-sm text-slate-500 dark:text-slate-400">You have submitted all {activeTasks.length} unlocked task(s).</p>
            {completedTasks.length > 0 && (
              <button
                type="button"
                onClick={() => setTaskStatusFilter('completed')}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer transition-colors"
              >
                <CheckCircle size={14} /> View Completed ({completedTasks.length})
              </button>
            )}
          </div>
        ) : displayedTasks.length === 0 && taskStatusFilter === 'completed' ? (
          <div className="col-span-full glass-panel rounded-3xl p-10 text-center border border-slate-200 dark:border-slate-700 space-y-3">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-100 dark:bg-amber-900/40 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <Clock size={28} />
            </div>
            <h3 className="text-lg font-extrabold text-slate-800 dark:text-white">No completed tasks yet</h3>
            <p className="text-sm text-slate-500 dark:text-slate-400">Submit your pending tasks to track them here.</p>
            {incompleteTasks.length > 0 && (
              <button
                type="button"
                onClick={() => setTaskStatusFilter('incomplete')}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold cursor-pointer transition-colors"
              >
                <Clock size={14} /> View Incomplete ({incompleteTasks.length})
              </button>
            )}
          </div>
        ) : null}
      </div>

      {activeTask && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-xl w-full max-w-4xl overflow-hidden border border-slate-200 dark:border-slate-800">
            <div className="p-6 border-b border-slate-100 dark:border-white/10 flex justify-between items-center bg-slate-50 dark:bg-white/5">
              <h2 className="text-xl font-bold text-slate-800 dark:text-slate-100">Submit Task</h2>
              <button onClick={() => setActiveTask(null)} className="text-slate-400 hover:text-slate-600 dark:text-slate-300">&times;</button>
            </div>
            
            <div className="p-4 bg-primary-50/50 dark:bg-primary-900/10 border-b border-primary-100 dark:border-primary-900/30 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <p className="font-semibold text-primary-900 dark:text-primary-300">{activeTask.title}</p>
                <div className="flex items-center gap-2 mt-1 flex-wrap">
                  <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">Marks: {activeTask.maxMarks}</span>
                  {(() => {
                    const rawMax = Number(activeTask.maxMarks) || 0;
                    const lateHrs = (activeTask.dueDate && Date.now() > new Date(activeTask.dueDate).getTime())
                      ? Math.ceil((Date.now() - new Date(activeTask.dueDate).getTime()) / 3600000)
                      : 0;
                    const effMarks = Math.max(0, rawMax - lateHrs);
                    return (
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className={`text-xs font-black px-2.5 py-0.5 rounded-full border inline-flex items-center gap-1.5 ${
                          lateHrs > 0
                            ? 'text-rose-600 dark:text-rose-400 bg-rose-500/10 border-rose-500/25'
                            : 'text-amber-600 dark:text-amber-400 bg-amber-500/10 border-amber-500/20'
                        }`}>
                          <GoldCoinIcon size={14} /> Earn +{effMarks * 10} Coins{lateHrs > 0 ? ` (-${lateHrs}h late)` : ''}
                        </span>
                        <span className="text-xs font-black px-2.5 py-0.5 rounded-full border text-violet-600 dark:text-violet-400 bg-violet-500/10 border-violet-500/20 inline-flex items-center gap-1">
                          ⚡ +{effMarks * 15} XP
                        </span>
                      </div>
                    );
                  })()}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">Deadline: {formatDateTime(activeTask.dueDate)}</span>
                <TaskCountdownTimer dueDate={activeTask.dueDate} isSubmitted={false} />
              </div>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-5 overflow-y-auto max-h-[85vh]">
              
              {activeTask.requiredLinks && activeTask.requiredLinks.length > 0 ? (
                /* Multiple Custom Links Submission Form */
                <div className="space-y-4">
                  <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider mb-2 border-b border-slate-100 dark:border-slate-800 pb-1.5">
                    Requested Submission Links
                  </h3>
                  {activeTask.requiredLinks.map((reqLink, idx) => {
                    const currentVal = studentSubmittedLinks.find(sl => sl.label === reqLink.label)?.url || '';
                    const trimmedVal = currentVal.trim();
                    const urlCheck = trimmedVal ? validateSubmissionUrl(trimmedVal, reqLink.label) : { valid: true };
                    return (
                      <div key={idx} className="space-y-1.5">
                        <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 flex items-center justify-between">
                          <span>{reqLink.label}</span>
                          <span className={reqLink.isMandatory ? 'text-rose-500 font-bold text-xs' : 'text-slate-400 text-xs'}>
                            {reqLink.isMandatory ? 'Mandatory' : 'Optional'}
                          </span>
                        </label>
                        <input
                          required={reqLink.isMandatory}
                          type="url"
                          className={`input-field ${!urlCheck.valid ? '!border-rose-500 ring-1 ring-rose-500/40' : ''}`}
                          placeholder="https://..."
                          value={currentVal}
                          onChange={(e) => {
                            const updated = [...studentSubmittedLinks];
                            const existingIdx = updated.findIndex(sl => sl.label === reqLink.label);
                            if (existingIdx > -1) {
                              updated[existingIdx].url = e.target.value;
                            } else {
                              updated.push({ label: reqLink.label, url: e.target.value });
                            }
                            setStudentSubmittedLinks(updated);
                          }}
                        />
                        {!urlCheck.valid && (
                          <p className="text-xs font-semibold text-rose-500 flex items-center gap-1">
                            <AlertTriangle size={12} className="shrink-0" />
                            <span>{urlCheck.message}</span>
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                /* Standard Single Field Submission Form */
                <>
                  {/* Submission Type Toggle */}
                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-2">How would you like to submit?</label>
                    <div className="grid grid-cols-2 gap-2 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg">
                      <button 
                        type="button"
                        className={`flex items-center justify-center gap-2 py-2 text-sm font-medium rounded-md transition-colors ${subData.submissionType === 'text' ? 'bg-white dark:bg-slate-700 shadow-sm text-slate-900 dark:text-white' : 'text-slate-500 hover:text-slate-700 dark:text-slate-400'}`}
                        onClick={() => setSubData({...subData, submissionType: 'text'})}
                      >
                        <AlignLeft size={16} /> Text
                      </button>
                      <button 
                        type="button"
                        className={`flex items-center justify-center gap-2 py-2 text-sm font-medium rounded-md transition-colors ${subData.submissionType === 'link' ? 'bg-white dark:bg-slate-700 shadow-sm text-slate-900 dark:text-white' : 'text-slate-500 hover:text-slate-700 dark:text-slate-400'}`}
                        onClick={() => setSubData({...subData, submissionType: 'link'})}
                      >
                        <LinkIcon size={16} /> Link
                      </button>
                    </div>
                  </div>

                  {/* Dynamic Submission Input */}
                  {subData.submissionType === 'text' && (() => {
                    const textLineCount = countSubmissionTextLines(subData.textContent);
                    const isOverLineLimit = textLineCount > MAX_TEXT_SUBMISSION_LINES;
                    const excessLines = textLineCount - MAX_TEXT_SUBMISSION_LINES;
                    return (
                      <div className="flex flex-col">
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <label className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                            Text / Code Submission <span className="text-xs text-slate-400 font-normal">(Max {MAX_TEXT_SUBMISSION_LINES} lines)</span>
                          </label>
                          <span className={`text-xs font-bold px-2 py-0.5 rounded-full border ${
                            isOverLineLimit
                              ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/30'
                              : textLineCount >= 90
                                ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30'
                                : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
                          }`}>
                            {textLineCount} / {MAX_TEXT_SUBMISSION_LINES} lines
                          </span>
                        </div>
                        <div className={`bg-white dark:bg-slate-900 rounded-lg overflow-hidden border ${isOverLineLimit ? 'border-rose-500 ring-1 ring-rose-500/40' : 'border-slate-200 dark:border-slate-700'}`}>
                          <ReactQuill 
                            theme="snow" 
                            value={subData.textContent} 
                            onChange={(val) => setSubData({...subData, textContent: val})} 
                            modules={quillModules}
                            className="h-64 mb-12 text-slate-900 dark:text-white"
                          />
                        </div>
                        {isOverLineLimit && (
                          <div className="mt-2 p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs font-semibold flex items-start gap-2">
                            <AlertTriangle size={15} className="shrink-0 mt-0.5" />
                            <span>
                              Task cannot be submitted: {textLineCount} lines entered, which exceeds the {MAX_TEXT_SUBMISSION_LINES}-line limit by {excessLines} line{excessLines > 1 ? 's' : ''}. Reduce your text or use Link submission.
                            </span>
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {subData.submissionType === 'link' && (() => {
                    const trimmedLink = String(subData.linkUrl || '').trim();
                    const linkCheck = trimmedLink ? validateSubmissionUrl(trimmedLink, 'Project Link / GitHub URL') : { valid: true };
                    return (
                      <div className="space-y-1.5">
                        <label className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                          Project Link / GitHub URL <span className="text-xs text-slate-400 font-normal">(URL Link Only — Do Not Paste Code)</span>
                        </label>
                        <input
                          required
                          type="url"
                          className={`input-field ${!linkCheck.valid ? '!border-rose-500 ring-1 ring-rose-500/40' : ''}`}
                          placeholder="https://github.com/..."
                          value={subData.linkUrl}
                          onChange={e => setSubData({...subData, linkUrl: e.target.value})}
                        />
                        {!linkCheck.valid && (
                          <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs font-semibold flex items-start gap-2">
                            <AlertTriangle size={15} className="shrink-0 mt-0.5" />
                            <span>{linkCheck.message}</span>
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </>
              )}

              {/* Remarks Box */}
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1">Remarks / Comments (Optional)</label>
                <textarea className="input-field" rows="2" placeholder="Any additional comments for the reviewer?" value={subData.remarks} onChange={e => setSubData({...subData, remarks: e.target.value})}></textarea>
              </div>

              <div className="pt-4 flex gap-3">
                <button type="button" onClick={() => setActiveTask(null)} className="flex-1 py-2 px-4 rounded-lg font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-white/10 hover:bg-slate-200 transition-colors">Cancel</button>
                {(() => {
                  const hasCustomLinks = Boolean(activeTask.requiredLinks && activeTask.requiredLinks.length > 0);
                  const isTextLimitExceeded = !hasCustomLinks
                    && subData.submissionType === 'text'
                    && countSubmissionTextLines(subData.textContent) > MAX_TEXT_SUBMISSION_LINES;
                  const hasInvalidSingleLink = !hasCustomLinks
                    && subData.submissionType === 'link'
                    && String(subData.linkUrl || '').trim().length > 0
                    && !validateSubmissionUrl(subData.linkUrl, 'Project Link / GitHub URL').valid;
                  const hasInvalidRequiredLink = hasCustomLinks && activeTask.requiredLinks.some(reqLink => {
                    const matched = studentSubmittedLinks.find(sl => sl && sl.label === reqLink.label);
                    const val = String(matched?.url || '').trim();
                    return val.length > 0 && !validateSubmissionUrl(val, reqLink.label).valid;
                  });
                  const isSubmitDisabled = uploading || isTextLimitExceeded || hasInvalidSingleLink || hasInvalidRequiredLink;
                  const disabledReason = isTextLimitExceeded
                    ? `Text submission exceeds the ${MAX_TEXT_SUBMISSION_LINES}-line limit`
                    : (hasInvalidSingleLink || hasInvalidRequiredLink)
                      ? 'Invalid link: enter a valid HTTP/HTTPS URL (no code or spaces)'
                      : 'Submit Work';

                  return (
                    <button
                      type="submit"
                      disabled={isSubmitDisabled}
                      title={disabledReason}
                      className="flex-1 btn-primary flex justify-center items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {uploading ? <Loader2 size={18} className="animate-spin" /> : null}
                      {uploading
                        ? 'Submitting...'
                        : isTextLimitExceeded
                          ? `Limit Exceeded (Max ${MAX_TEXT_SUBMISSION_LINES} Lines)`
                          : (hasInvalidSingleLink || hasInvalidRequiredLink)
                            ? 'Valid URL Link Required'
                            : 'Submit Work'}
                    </button>
                  );
                })()}
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Task Details Modal (In-App Rich View) */}
      {selectedTaskForDetails && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-50 p-4 sm:p-6 overflow-y-auto animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 rounded-3xl shadow-2xl w-full max-w-4xl overflow-hidden border border-slate-200 dark:border-slate-800 my-auto flex flex-col max-h-[90vh]">
            
            {/* Header */}
            <div className="p-5 sm:p-6 border-b border-slate-100 dark:border-slate-800 flex justify-between items-start gap-4 bg-gradient-to-r from-slate-50 via-white to-indigo-50/30 dark:from-slate-900 dark:via-slate-900 dark:to-indigo-950/40">
              <div className="space-y-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                    {selectedTaskForDetails.batchId?.batchName || 'Active Batch'}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                    {selectedTaskForDetails.category || 'General'}
                  </span>
                </div>
                <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white leading-tight">
                  {selectedTaskForDetails.title}
                </h2>
              </div>
              <button 
                onClick={() => setSelectedTaskForDetails(null)} 
                className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-colors cursor-pointer"
                title="Close"
              >
                <X size={20} />
              </button>
            </div>

            {/* Meta Highlights Banner */}
            <div className="px-6 py-3.5 bg-slate-100/70 dark:bg-slate-800/60 border-b border-slate-200/60 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-3 flex-wrap">
                <div className="flex items-center gap-1.5 font-bold text-slate-700 dark:text-slate-300">
                  <Calendar size={14} className="text-indigo-500" />
                  <span>Deadline: <strong className="text-slate-900 dark:text-white font-mono">{formatDateTime(selectedTaskForDetails.dueDate)}</strong></span>
                </div>
                <div className="h-4 w-px bg-slate-300 dark:bg-slate-700 hidden sm:block" />
                <div className="flex items-center gap-1.5 font-bold text-slate-700 dark:text-slate-300">
                  <Award size={14} className="text-amber-500" />
                  <span>Marks: <strong className="text-emerald-600 dark:text-emerald-400">{selectedTaskForDetails.maxMarks}</strong></span>
                </div>
                <div className="h-4 w-px bg-slate-300 dark:bg-slate-700 hidden sm:block" />
                <div className="flex items-center gap-1.5 font-bold text-amber-600 dark:text-amber-400 bg-amber-500/10 dark:bg-amber-950/40 px-2.5 py-0.5 rounded-lg border border-amber-500/20 dark:border-amber-500/30">
                  <Coins size={14} className="text-amber-500" />
                  <span>Reward: <strong className="font-mono text-amber-500 dark:text-amber-300">+{(Number(selectedTaskForDetails.maxMarks) || 0) * 10} Coins</strong></span>
                </div>
              </div>
              <TaskCountdownTimer 
                dueDate={selectedTaskForDetails.dueDate} 
                isSubmitted={!!submissions.find(s => (s.taskId?._id === selectedTaskForDetails._id || s.taskId === selectedTaskForDetails._id))}
                submission={submissions.find(s => (s.taskId?._id === selectedTaskForDetails._id || s.taskId === selectedTaskForDetails._id))}
              />
            </div>

            {/* Scrollable Content Body */}
            <div className="flex-1 overflow-y-auto overflow-x-hidden min-w-0 p-6 sm:p-8 space-y-6 bg-white dark:bg-slate-900">
              
              {/* Attached External Links / Files if any */}
              {selectedTaskForDetails.taskType === 'file' && selectedTaskForDetails.fileUrl && (
                <div className="p-4 bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/50 rounded-2xl flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                      <FileTextIcon size={20} />
                    </div>
                    <div>
                      <p className="text-xs font-bold text-slate-700 dark:text-slate-200">Attached Task File</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">Download the reference or assignment file</p>
                    </div>
                  </div>
                  <a
                    href={selectedTaskForDetails.fileUrl.startsWith('http') ? selectedTaskForDetails.fileUrl : `${import.meta.env.VITE_API_URL}${selectedTaskForDetails.fileUrl}`}
                    target="_blank"
                    rel="noreferrer"
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-xs transition-colors flex items-center gap-1.5 shrink-0"
                  >
                    <Download size={14} /> Download File
                  </a>
                </div>
              )}

              {selectedTaskForDetails.taskType === 'link' && selectedTaskForDetails.linkUrl && (
                <div className="p-4 bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200/80 dark:border-indigo-800/50 rounded-2xl flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                      <LinkIcon size={20} />
                    </div>
                    <div>
                      <p className="text-xs font-bold text-slate-700 dark:text-slate-200">Task Reference Link</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-md">{selectedTaskForDetails.linkUrl}</p>
                    </div>
                  </div>
                  <a
                    href={selectedTaskForDetails.linkUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl shadow-xs transition-colors flex items-center gap-1.5 shrink-0"
                  >
                    <ExternalLink size={14} /> Open Link
                  </a>
                </div>
              )}

              {/* Task Instructions */}
              <div className="space-y-3 min-w-0 w-full">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-xs font-black uppercase tracking-wider text-indigo-600 dark:text-indigo-400 flex items-center gap-2">
                    <FileTextIcon size={14} /> Task Instructions & Details
                  </h4>
                  {selectedTaskForDetails.description && (
                    <button
                      type="button"
                      onClick={() => {
                        const tmp = document.createElement('div');
                        tmp.innerHTML = sanitizeTaskHtml(selectedTaskForDetails.description);
                        const plainText = (tmp.textContent || tmp.innerText || '').trim();
                        navigator.clipboard.writeText(plainText);
                        setCopiedInstructions(true);
                        setTimeout(() => setCopiedInstructions(false), 1800);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 text-indigo-600 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      {copiedInstructions ? <><Check size={12} /> Copied</> : <><Copy size={12} /> Copy Text</>}
                    </button>
                  )}
                </div>
                <div className="bg-slate-50/90 dark:bg-slate-950/80 p-6 sm:p-8 rounded-2xl border border-slate-200 dark:border-slate-800/80 shadow-inner min-w-0 w-full overflow-hidden">
                  <div 
                    className="prose dark:prose-invert max-w-none text-slate-900 dark:text-slate-100 font-medium text-sm sm:text-base leading-relaxed !p-0 task-content-viewer min-w-0 w-full select-text"
                    dangerouslySetInnerHTML={{ __html: sanitizeTaskHtml(selectedTaskForDetails.description) || '<p class="text-slate-400 italic">No instructions provided.</p>' }}
                  />
                </div>
              </div>

              {/* Requested Student Submission Fields / Links */}
              {selectedTaskForDetails.requiredLinks && selectedTaskForDetails.requiredLinks.length > 0 && (
                <div className="space-y-3 pt-2">
                  <h4 className="text-xs font-black uppercase tracking-wider text-slate-400 dark:text-slate-500">
                    Required Submission Links
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {selectedTaskForDetails.requiredLinks.map((reqLink, idx) => (
                      <div key={idx} className="p-3 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60 rounded-xl flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-800 dark:text-slate-200">{reqLink.label}</span>
                        <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full ${reqLink.isMandatory ? 'bg-rose-500/10 text-rose-600 border border-rose-500/20' : 'bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-300'}`}>
                          {reqLink.isMandatory ? 'Mandatory' : 'Optional'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="p-4 sm:p-5 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex items-center justify-between">
              <button
                onClick={() => setSelectedTaskForDetails(null)}
                className="px-4 py-2 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-xs font-bold rounded-xl transition-colors cursor-pointer"
              >
                Close
              </button>
              {(() => {
                const detailSub = submissions.find(s => (s.taskId?._id === selectedTaskForDetails._id || s.taskId === selectedTaskForDetails._id));
                if (detailSub && detailSub.status !== 'resubmit') {
                  return (
                    <span className="px-4 py-2 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border border-emerald-500/20 text-xs font-bold flex items-center gap-1.5">
                      <CheckCircle size={14} /> Already Submitted
                    </span>
                  );
                }
                return (
                  <button
                    onClick={() => {
                      const taskToSubmit = selectedTaskForDetails;
                      setSelectedTaskForDetails(null);
                      handleOpenSubmitModal(taskToSubmit);
                    }}
                    className="px-5 py-2.5 bg-gradient-to-r from-primary-500 to-theme-accent hover:from-primary-600 hover:to-theme-accent text-white font-bold text-xs rounded-xl shadow-md transition-all flex items-center gap-1.5 cursor-pointer"
                  >
                    <Upload size={14} /> {detailSub?.status === 'resubmit' ? 'Resubmit Task' : 'Proceed to Submit'}
                  </button>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {/* In-App Submission Details Modal (used in Focus Mode so viewing past work stays locked inside Focus) */}
      {selectedSubmissionForDetails && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl w-full max-w-2xl max-h-[85vh] flex flex-col border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-800/60">
              <div>
                <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                  {selectedSubmissionForDetails.taskId?.title || 'Submission Details'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Submitted: {formatDateTime(selectedSubmissionForDetails.submittedAt || selectedSubmissionForDetails.createdAt) || '—'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedSubmissionForDetails(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-4 text-sm text-slate-700 dark:text-slate-200">
              {loadingSubmissionModal ? (
                <div className="py-10 flex items-center justify-center">
                  <Loader2 size={24} className="animate-spin text-primary-500" />
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-3 gap-3 text-xs">
                    <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800">
                      <p className="text-slate-500 dark:text-slate-400 font-bold uppercase text-[10px]">Status</p>
                      <p className="font-extrabold capitalize mt-0.5">{selectedSubmissionForDetails.status || 'submitted'}</p>
                    </div>
                    <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30">
                      <p className="text-emerald-700 dark:text-emerald-300 font-bold uppercase text-[10px]">Marks</p>
                      <p className="font-extrabold mt-0.5">
                        {selectedSubmissionForDetails.grade
                          ? `${selectedSubmissionForDetails.grade.marksObtained} / ${selectedSubmissionForDetails.taskId?.maxMarks ?? 10}`
                          : 'Pending Review'}
                      </p>
                    </div>
                    <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30">
                      <p className="text-amber-700 dark:text-amber-300 font-bold uppercase text-[10px]">Rewards</p>
                      <p className="font-extrabold mt-0.5">
                        +{selectedSubmissionForDetails.coinsAwarded ?? 0} Coins
                      </p>
                    </div>
                  </div>
                  {selectedSubmissionForDetails.grade?.feedback && (
                    <div className="p-3.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800/50 text-xs">
                      <p className="font-bold text-indigo-700 dark:text-indigo-300 mb-1">Reviewer Feedback</p>
                      <p>{selectedSubmissionForDetails.grade.feedback}</p>
                    </div>
                  )}
                  {selectedSubmissionForDetails.textContent && (
                    <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                      <p className="text-[11px] font-bold uppercase text-slate-500 mb-1.5">Submitted Text</p>
                      <div
                        className="prose dark:prose-invert max-w-none text-xs"
                        dangerouslySetInnerHTML={{ __html: sanitizeTaskHtml(selectedSubmissionForDetails.textContent) }}
                      />
                    </div>
                  )}
                  {selectedSubmissionForDetails.linkUrl && (
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs">
                      <p className="font-bold text-slate-500 mb-1">Submitted Link</p>
                      <p className="font-mono break-all text-primary-600 dark:text-primary-400">{selectedSubmissionForDetails.linkUrl}</p>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default MyTasks;
