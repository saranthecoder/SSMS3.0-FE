import { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import Swal from 'sweetalert2';
import {
  FileSpreadsheet, Clock, Calendar, ShieldAlert, Play,
  Lock, Award, RefreshCw, Eye, XCircle, Maximize2, Loader2, Info
} from 'lucide-react';
import Loader from '../../components/Loader';
import ClusterBadge from '../../components/ClusterBadge';
import QuizDetailedReport from '../../components/QuizDetailedReport';

const formatISTDateTime = (dateInput) => {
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

const formatCountdownTimer = (ms) => {
  const totalSec = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
  const days = Math.floor(totalSec / 86400);
  const hrs = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = (n) => String(n).padStart(2, '0');
  if (days > 0) return `${days}d ${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
  if (hrs > 0) return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
  return `${pad(mins)}:${pad(secs)}`;
};

const resolveLiveQuizTiming = (quiz, currentNowMs) => {
  if (!quiz) return { windowState: 'ended', startsInMs: 0, endsInMs: null, attemptLeftMs: 0 };
  const startMs = quiz.startTime ? new Date(quiz.startTime).getTime() : NaN;
  const endMs = quiz.endTime ? new Date(quiz.endTime).getTime() : NaN;

  let windowState = quiz.windowState || 'live';
  let startsInMs = 0;
  let endsInMs = null;

  if (quiz.status !== 'closed' && quiz.status !== 'draft') {
    if (Number.isFinite(startMs) && currentNowMs < startMs) {
      windowState = 'upcoming';
      startsInMs = startMs - currentNowMs;
      endsInMs = Number.isFinite(endMs) ? Math.max(0, endMs - currentNowMs) : null;
    } else if (Number.isFinite(endMs) && currentNowMs >= endMs) {
      windowState = 'ended';
      startsInMs = 0;
      endsInMs = 0;
    } else {
      windowState = 'live';
      startsInMs = 0;
      endsInMs = Number.isFinite(endMs) ? Math.max(0, endMs - currentNowMs) : null;
    }
  }

  const attemptExpMs = quiz.attempt?.expiresAt ? new Date(quiz.attempt.expiresAt).getTime() : 0;
  const attemptLeftMs = quiz.attempt?.status === 'in_progress' && Number.isFinite(attemptExpMs) && attemptExpMs > 0
    ? Math.max(0, attemptExpMs - currentNowMs)
    : 0;

  return { windowState, startsInMs, endsInMs, attemptLeftMs };
};

const StudentQuizzes = () => {
  const navigate = useNavigate();
  const [quizzes, setQuizzes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [startingQuizId, setStartingQuizId] = useState('');
  const [filterTab, setFilterTab] = useState('all'); // all | live | upcoming | completed
  const [serverOffsetMs, setServerOffsetMs] = useState(0);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Result Review Modal
  const [resultModalOpen, setResultModalOpen] = useState(false);
  const [resultLoading, setResultLoading] = useState(false);
  const [resultData, setResultData] = useState(null);

  const fetchQuizzes = useCallback(async (isManual = false) => {
    if (isManual) setRefreshing(true);
    else setLoading(true);
    try {
      const { data } = await axios.get('/quizzes/my', isManual ? { _forceRefresh: true } : undefined);
      const list = Array.isArray(data) ? data : [];
      if (list[0]?.serverNow) {
        const srvMs = new Date(list[0].serverNow).getTime();
        if (Number.isFinite(srvMs)) {
          const offset = srvMs - Date.now();
          setServerOffsetMs(offset);
          setNowMs(Date.now() + offset);
        }
      }
      setQuizzes(list);
    } catch (err) {
      console.error('Failed to fetch quizzes:', err);
      Swal.fire('Error', err.response?.data?.message || 'Could not load quizzes.', 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchQuizzes();
  }, [fetchQuizzes]);

  useEffect(() => {
    const tick = setInterval(() => {
      setNowMs(Date.now() + serverOffsetMs);
    }, 1000);
    return () => clearInterval(tick);
  }, [serverOffsetMs]);

  const handleStartQuiz = async (quiz) => {
    const isResuming = quiz.attempt?.status === 'in_progress';
    const confirm = await Swal.fire({
      icon: 'info',
      title: isResuming ? `Resume "${quiz.title}"?` : `Start Placement Quiz: "${quiz.title}"`,
      html: `
        <div class="text-left text-xs space-y-2.5 pt-1">
          <div class="p-3 rounded-xl bg-slate-100 dark:bg-slate-800 space-y-1">
            <div><strong>Questions:</strong> ${quiz.questionCount} MCQs &bull; <strong>Total Marks:</strong> ${quiz.totalMarks}</div>
            <div><strong>Duration:</strong> ${quiz.durationMinutes} mins &bull; <strong>Attempts:</strong> ${quiz.maxAttempts ? `${quiz.attemptsUsed || 0} / ${quiz.maxAttempts}` : 'Unlimited'}</div>
            ${quiz.endTime ? `<div><strong>Closing:</strong> ${formatISTDateTime(quiz.endTime)}</div>` : '<div><strong>Schedule:</strong> No closing deadline (Open self-assessment)</div>'}
          </div>
          <div class="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 text-amber-800 dark:text-amber-300 space-y-1">
            <div class="font-black uppercase text-[10px]">Proctoring Setup &amp; Live Warnings</div>
            <ul class="list-disc pl-4 space-y-0.5 text-[11px]">
              <li><strong>Pre-Exam Check:</strong> Camera (single face), Microphone, and Screen Recording are verified before starting.</li>
              <li><strong>Fullscreen Mode:</strong> Entered seamlessly right after permissions are granted.</li>
              <li><strong>Warning Reference Only:</strong> Tab switches, multiple faces, or sound spikes are logged as warnings for your reference without terminating your exam.</li>
            </ul>
          </div>
          <p class="text-[11px] text-slate-500">${quiz.instructions || ''}</p>
        </div>
      `,
      showCancelButton: true,
      confirmButtonText: isResuming ? 'Verify Proctoring & Resume' : 'Continue to Pre-Exam Check',
      confirmButtonColor: '#4f46e5',
      background: document.documentElement.classList.contains('dark') ? '#0f172a' : '#ffffff',
      color: document.documentElement.classList.contains('dark') ? '#f1f5f9' : '#0f172a'
    });

    if (!confirm.isConfirmed) return;

    setStartingQuizId(quiz._id);
    navigate(`/student/quizzes/${quiz._id}/exam`);
  };

  const handleOpenResult = async (quizId, attemptNumber = null) => {
    setResultModalOpen(true);
    setResultLoading(true);
    try {
      const q = attemptNumber ? `?attemptNumber=${attemptNumber}` : '';
      const { data } = await axios.get(`/quizzes/${quizId}/result${q}`);
      setResultData(data);
    } catch (err) {
      setResultModalOpen(false);
      Swal.fire('Result Unavailable', err.response?.data?.message || 'Could not load quiz result.', 'info');
    } finally {
      setResultLoading(false);
    }
  };

  const liveQuizzes = useMemo(
    () => quizzes.map((q) => ({ ...q, ...resolveLiveQuizTiming(q, nowMs) })),
    [quizzes, nowMs]
  );

  const filteredQuizzes = useMemo(() => {
    return liveQuizzes.filter((q) => {
      const st = q.attempt?.status;
      if (filterTab === 'live') return q.windowState === 'live' && st !== 'submitted' && st !== 'auto_submitted';
      if (filterTab === 'upcoming') return q.windowState === 'upcoming';
      if (filterTab === 'completed') return st === 'submitted' || st === 'auto_submitted' || st === 'locked' || q.windowState === 'ended' || q.windowState === 'closed';
      return true;
    });
  }, [liveQuizzes, filterTab]);

  if (loading && !refreshing) {
    return <Loader text="Loading placement quizzes..." />;
  }

  return (
    <div className="max-w-6xl mx-auto space-y-4 pb-10 animate-in fade-in duration-300">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 flex items-center justify-center">
              <FileSpreadsheet size={18} />
            </span>
            <span>Placement Quizzes &amp; Assessments</span>
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Timed full-screen assessments with proctoring locks and instant placement grading.
          </p>
        </div>

        <button
          type="button"
          onClick={() => fetchQuizzes(true)}
          disabled={refreshing}
          className="self-start sm:self-auto inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
        >
          <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Self-Assessment Disclaimer Banner */}
      <div className="p-3.5 rounded-2xl bg-sky-50/90 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800/50 flex items-start gap-2.5 text-xs text-sky-900 dark:text-sky-200">
        <Info size={16} className="text-sky-600 dark:text-sky-400 shrink-0 mt-0.5" />
        <div className="leading-relaxed">
          <strong>Self-Assessment Note:</strong> Daily topic quizzes are strictly for your personal self-assessment and practice.
          Quiz marks are <strong>not added</strong> anywhere to your academic grades, performance reports, or official scores.
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { key: 'all', label: `All (${liveQuizzes.length})` },
          { key: 'live', label: `Live (${liveQuizzes.filter(q => q.windowState === 'live' && q.attempt?.status !== 'submitted' && q.attempt?.status !== 'auto_submitted').length})` },
          { key: 'upcoming', label: `Upcoming (${liveQuizzes.filter(q => q.windowState === 'upcoming').length})` },
          { key: 'completed', label: `Completed (${liveQuizzes.filter(q => q.attempt?.status === 'submitted' || q.attempt?.status === 'auto_submitted').length})` }
        ].map(tab => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setFilterTab(tab.key)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
              filterTab === tab.key
                ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-600/20'
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {filteredQuizzes.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-12 text-center">
          <FileSpreadsheet size={34} className="mx-auto text-slate-300 dark:text-slate-600 mb-3" />
          <p className="text-sm font-black text-slate-700 dark:text-slate-200">No Quizzes Found</p>
          <p className="text-xs text-slate-500 mt-1">Scheduled quizzes for your batch and cluster will appear here.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
          {filteredQuizzes.map((quiz) => {
            const att = quiz.attempt;
            const maxAttempts = quiz.maxAttempts ?? null;
            const isUnlimited = maxAttempts === null || Number(maxAttempts) <= 0;
            const attemptsUsed = quiz.attemptsUsed || 0;
            const hasBestScore = Boolean(quiz.bestAttempt);
            const isSubmitted = att?.status === 'submitted' || att?.status === 'auto_submitted';
            const isLocked = att?.status === 'locked';
            const isInProgress = att?.status === 'in_progress';
            const hasRemainingTries = isUnlimited || attemptsUsed < maxAttempts;
            const canReattempt = Boolean(quiz.windowState === 'live' && !isLocked && !isInProgress && hasRemainingTries && hasBestScore);
            const canAttend = (quiz.windowState === 'live' && !isLocked && hasRemainingTries) || isInProgress;
            const showTimingBanner = !isLocked && (
              quiz.windowState === 'upcoming' ||
              (isInProgress && quiz.attemptLeftMs > 0) ||
              (quiz.windowState === 'live' && quiz.endsInMs !== null && quiz.endsInMs > 0)
            );

            return (
              <div
                key={quiz._id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 shadow-xs flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 mb-1">
                        {isLocked ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30">
                            Locked (Violation)
                          </span>
                        ) : quiz.windowState === 'live' ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                            ● Live Now{quiz.endsInMs !== null && quiz.endsInMs > 0 ? ` • Ends in ${formatCountdownTimer(quiz.endsInMs)}` : ''}
                          </span>
                        ) : quiz.windowState === 'upcoming' ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/30">
                            Starts in {formatCountdownTimer(quiz.startsInMs)}
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                            Window Closed
                          </span>
                        )}
                        {isSubmitted && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30">
                            Attempted ({attemptsUsed})
                          </span>
                        )}
                        {quiz.clusterName && <ClusterBadge name={quiz.clusterName} color={quiz.clusterColor} />}
                      </div>
                      <h3 className="text-base font-black text-slate-900 dark:text-white truncate">{quiz.title}</h3>
                      <p className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400">{quiz.batchName}</p>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="text-sm font-black text-slate-900 dark:text-white">{quiz.questionCount} Qs</div>
                      <div className="text-[10px] font-bold text-slate-400">{quiz.totalMarks} Marks</div>
                    </div>
                  </div>

                  {/* Live Start / Active Attempt Countdown Banner */}
                  {showTimingBanner && (
                    <div className={`px-3.5 py-2.5 rounded-2xl border flex flex-wrap items-center justify-between gap-2 text-xs ${
                      quiz.windowState === 'upcoming'
                        ? 'bg-sky-50/80 dark:bg-sky-950/30 border-sky-200 dark:border-sky-800/50 text-sky-800 dark:text-sky-200'
                        : 'bg-emerald-50/80 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/50 text-emerald-800 dark:text-emerald-200'
                    }`}>
                      <div className="flex items-center gap-2 font-bold">
                        <Clock size={14} className={quiz.windowState === 'upcoming' ? 'text-sky-500' : 'text-emerald-500 animate-pulse'} />
                        <span>
                          {quiz.windowState === 'upcoming'
                            ? 'Quiz Starts In'
                            : isInProgress
                            ? 'Your Attempt Time Left'
                            : 'Quiz Ends In'}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        {isInProgress && quiz.attemptLeftMs > 0 && (
                          <span className="font-mono font-black text-sm px-2.5 py-0.5 rounded-lg bg-indigo-600 text-white">
                            {formatCountdownTimer(quiz.attemptLeftMs)}
                          </span>
                        )}
                        {quiz.windowState === 'upcoming' && (
                          <span className="font-mono font-black text-sm px-2.5 py-0.5 rounded-lg bg-sky-600 text-white">
                            {formatCountdownTimer(quiz.startsInMs)}
                          </span>
                        )}
                        {quiz.windowState === 'live' && quiz.endsInMs !== null && quiz.endsInMs > 0 && (
                          <span className="font-mono font-black text-sm px-2.5 py-0.5 rounded-lg bg-emerald-600 text-white">
                            {isInProgress ? `Window: ${formatCountdownTimer(quiz.endsInMs)}` : formatCountdownTimer(quiz.endsInMs)}
                          </span>
                        )}
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2 text-[11px] bg-slate-50 dark:bg-slate-800/60 p-3 rounded-2xl border border-slate-100 dark:border-slate-800">
                    <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                      <Calendar size={13} className="text-indigo-500 shrink-0" />
                      <span className="truncate">Opens: <strong>{formatISTDateTime(quiz.startTime)}</strong></span>
                    </div>
                    <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                      <Calendar size={13} className="text-emerald-500 shrink-0" />
                      <span className="truncate">
                        Access: <strong>{quiz.endTime ? formatISTDateTime(quiz.endTime) : 'No Deadline'}</strong>
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                      <Clock size={13} className="text-emerald-500 shrink-0" />
                      <span>Duration: <strong>{quiz.durationMinutes} min</strong></span>
                    </div>
                    <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                      <ShieldAlert size={13} className="text-rose-500 shrink-0" />
                      <span>
                        Attempts: <strong>{isUnlimited ? `${attemptsUsed} (Unlimited)` : `${attemptsUsed} / ${maxAttempts}`}</strong>
                      </span>
                    </div>
                  </div>

                  <div className="px-3 py-2 rounded-2xl bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200/70 dark:border-amber-800/40 flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold text-amber-800 dark:text-amber-300">
                    <span>
                      Clear All Qs Reward: <strong>+{quiz.rewardCoins ?? 100} Coins</strong> &amp; <strong>+{quiz.rewardXP ?? 10} XP</strong>
                    </span>
                    {quiz.totalCoinsAwarded > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-black">
                        Earned: +{quiz.totalCoinsAwarded} Coins • +{quiz.totalXpAwarded} XP ✓
                      </span>
                    )}
                  </div>

                  {(hasBestScore || (isSubmitted && att)) && (
                    <div className="p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/40 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 font-black text-emerald-700 dark:text-emerald-300">
                        <Award size={16} />
                        <span>
                          Best Score: {(quiz.bestAttempt || att).obtainedMarks} / {(quiz.bestAttempt || att).totalMarks} ({(quiz.bestAttempt || att).percentage}%)
                        </span>
                      </div>
                      {quiz.attemptHistory?.length > 0 && (
                        <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                          {quiz.attemptHistory.map(a => `#${a.attemptNumber}: ${a.obtainedMarks}/${a.totalMarks}`).join(' • ')}
                        </span>
                      )}
                    </div>
                  )}

                  {isLocked && (
                    <div className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/40 flex items-center gap-2 text-xs font-bold text-rose-700 dark:text-rose-300">
                      <Lock size={14} />
                      <span>Locked due to proctoring violations. Contact your mentor to unlock.</span>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  {(isSubmitted || hasBestScore) && (
                    <button
                      type="button"
                      onClick={() => handleOpenResult(quiz._id)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black cursor-pointer"
                    >
                      <Eye size={14} />
                      <span>{att?.canViewAnswers ? 'View Score & Answer Key' : 'View Score Summary'}</span>
                    </button>
                  )}

                  {canAttend && (
                    <button
                      type="button"
                      disabled={startingQuizId === quiz._id}
                      onClick={() => handleStartQuiz(quiz)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black shadow-md shadow-indigo-600/20 cursor-pointer disabled:opacity-50"
                    >
                      {startingQuizId === quiz._id ? <Loader2 size={14} className="animate-spin" /> : <Maximize2 size={14} />}
                      <span>
                        {startingQuizId === quiz._id
                          ? 'Launching...'
                          : isInProgress
                          ? `Resume Attempt #${att?.attemptNumber || 1}`
                          : canReattempt
                          ? (isUnlimited ? `Reattempt Quiz (Attempt #${attemptsUsed + 1})` : `Reattempt (${attemptsUsed + 1}/${maxAttempts})`)
                          : 'Start Quiz'}
                      </span>
                    </button>
                  )}

                  {!canAttend && !isSubmitted && !isLocked && (
                    <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 text-xs font-bold">
                      <Play size={13} />
                      <span>{quiz.windowState === 'upcoming' ? 'Waiting for Start Time' : 'Not Attempted'}</span>
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* POST-EXAM RESULT & ANSWER REVIEW MODAL */}
      {resultModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 bg-slate-50 dark:bg-slate-800/60">
              <div>
                <h2 className="text-base font-black text-slate-900 dark:text-white">
                  {resultData?.quiz?.title || 'Quiz Result'}
                </h2>
                <p className="text-[11px] text-slate-500">{resultData?.quiz?.batchName}</p>
              </div>
              <button
                type="button"
                onClick={() => setResultModalOpen(false)}
                className="p-1.5 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 cursor-pointer"
              >
                <XCircle size={18} />
              </button>
            </div>

            {resultLoading || !resultData ? (
              <div className="p-6">
                <Loader text="Loading detailed attempt & question report..." />
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto p-5">
                <QuizDetailedReport
                  resultData={resultData}
                  onSelectAttempt={(attNo) => handleOpenResult(resultData.quiz._id, attNo)}
                />
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default StudentQuizzes;
