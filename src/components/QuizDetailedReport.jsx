import { useMemo, useState } from 'react';
import {
  CheckCircle2, XCircle, AlertTriangle, Clock, ShieldAlert,
  Award, Info, Flag, MinusCircle, Sparkles, TrendingUp, Target, BarChart3
} from 'lucide-react';
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid,
  PieChart, Pie, Cell, AreaChart, Area
} from 'recharts';
import SaruAiAvatar from './SaruAiAvatar';

const formatDurationTaken = (startedAt, submittedAt) => {
  if (!startedAt || !submittedAt) return '—';
  const diffSec = Math.max(0, Math.floor((new Date(submittedAt).getTime() - new Date(startedAt).getTime()) / 1000));
  const hrs = Math.floor(diffSec / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  const secs = diffSec % 60;
  if (hrs > 0) return `${hrs}h ${mins}m ${secs}s`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
};

const formatISTShort = (ts) => {
  if (!ts) return '—';
  return new Date(ts).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit'
  });
};

const QuizDetailedReport = ({
  resultData,
  onSelectAttempt,
  forceLight = false
}) => {
  const [questionFilter, setQuestionFilter] = useState('all');

  const quiz = resultData?.quiz || {};
  const attempt = resultData?.attempt || {};
  const attemptHistory = resultData?.attemptHistory || [];
  const questions = resultData?.questions || [];
  const canViewAnswers = Boolean(resultData?.canViewAnswers);

  const completedAttempts = useMemo(
    () => attemptHistory.filter(a => a.status === 'submitted' || a.status === 'auto_submitted'),
    [attemptHistory]
  );

  const negativePerWrong = Number(quiz.negativeMarking) || 0;

  // Build per-question diagnostic rows once for both filters and counts
  const questionRows = useMemo(() => {
    const answerMap = new Map();
    (attempt.answers || []).forEach((a) => {
      answerMap.set(String(a.questionId), a);
    });

    return questions.map((q, idx) => {
      const ansObj = answerMap.get(String(q._id)) || {};
      const selected = ansObj.selectedOptionIndex;
      const isAnswered = selected !== null && selected !== undefined && Number(selected) >= 0;
      const isCorrect = isAnswered && Number(selected) === Number(q.correctOptionIndex);
      const isWrong = isAnswered && !isCorrect;
      const isMarked = Boolean(ansObj.markedForReview);
      const questionMarks = Number(q.marks) || 1;
      const netScore = isCorrect
        ? questionMarks
        : isWrong
        ? (negativePerWrong > 0 ? -negativePerWrong : 0)
        : 0;

      return {
        ...q,
        index: idx,
        selectedOptionIndex: isAnswered ? Number(selected) : null,
        isAnswered,
        isCorrect,
        isWrong,
        isMarked,
        questionMarks,
        netScore
      };
    });
  }, [questions, attempt.answers, negativePerWrong]);

  const filterCounts = useMemo(() => ({
    all: questionRows.length,
    correct: questionRows.filter(r => r.isCorrect).length,
    wrong: questionRows.filter(r => r.isWrong).length,
    unanswered: questionRows.filter(r => !r.isAnswered).length,
    marked: questionRows.filter(r => r.isMarked).length
  }), [questionRows]);

  const filteredQuestions = useMemo(() => {
    if (questionFilter === 'correct') return questionRows.filter(r => r.isCorrect);
    if (questionFilter === 'wrong') return questionRows.filter(r => r.isWrong);
    if (questionFilter === 'unanswered') return questionRows.filter(r => !r.isAnswered);
    if (questionFilter === 'marked') return questionRows.filter(r => r.isMarked);
    return questionRows;
  }, [questionRows, questionFilter]);

  const totalQs = Math.max(1, (attempt.correctCount || 0) + (attempt.wrongCount || 0) + (attempt.unansweredCount || 0));
  const correctPctBar = Math.round(((attempt.correctCount || 0) / totalQs) * 100);
  const wrongPctBar = Math.round(((attempt.wrongCount || 0) / totalQs) * 100);
  const skipPctBar = Math.max(0, 100 - correctPctBar - wrongPctBar);

  const cardSurface = forceLight
    ? 'bg-white border-slate-200 text-slate-900'
    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white';
  const mutedText = forceLight ? 'text-slate-600' : 'text-slate-600 dark:text-slate-400';

  return (
    <div className="space-y-4">
      {/* Self-Assessment Notice Banner */}
      <div className={`p-3.5 rounded-xl border flex items-start gap-2.5 text-xs ${
        forceLight
          ? 'bg-sky-50 border-sky-200 text-sky-900'
          : 'bg-sky-50 dark:bg-sky-950/35 border-sky-200 dark:border-sky-800/50 text-sky-900 dark:text-sky-200'
      }`}>
        <Info size={16} className="text-sky-600 shrink-0 mt-0.5" />
        <div className="leading-relaxed">
          <strong>Self-Assessment Note:</strong> This quiz is solely a daily topic self-assessment for your personal learning and practice.
          Quiz scores are <strong>not added</strong> to your academic grades, performance reports, or overall rankings.
        </div>
      </div>

      {/* Attempt Selector & Comparison Strip */}
      {completedAttempts.length > 0 && (
        <div className={`p-3.5 rounded-xl border space-y-2.5 ${cardSurface}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#0b3d91]">
              Attempt-Wise Score Breakdown ({completedAttempts.length} {quiz.maxAttempts ? `of ${quiz.maxAttempts} Attempts` : 'Attempt(s) • Unlimited'})
            </span>
            {resultData.bestAttemptNumber && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-bold">
                <Award size={12} />
                Best Score: Attempt #{resultData.bestAttemptNumber}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {completedAttempts.map((a) => {
              const isSelected = Number(attempt.attemptNumber) === Number(a.attemptNumber);
              const isBest = Number(resultData.bestAttemptNumber) === Number(a.attemptNumber);
              return (
                <button
                  key={a.attemptNumber}
                  type="button"
                  onClick={() => onSelectAttempt?.(a.attemptNumber)}
                  className={`text-left p-2.5 rounded-lg border transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-[#eff6ff] border-[#1d4ed8] ring-1 ring-[#1d4ed8] text-slate-900'
                      : forceLight
                      ? 'bg-slate-50 border-slate-200 hover:border-slate-300 text-slate-800'
                      : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 hover:border-indigo-400'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-xs font-extrabold">
                      Attempt #{a.attemptNumber}
                    </span>
                    <div className="flex items-center gap-1">
                      {isBest && (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[9px] font-bold uppercase">
                          Best
                        </span>
                      )}
                      <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase ${
                        a.status === 'auto_submitted'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-slate-200 text-slate-700'
                      }`}>
                        {a.status === 'auto_submitted' ? 'Auto' : 'Submitted'}
                      </span>
                    </div>
                  </div>
                  <div className="mt-1 flex items-baseline justify-between gap-2">
                    <span className="text-sm font-black text-[#0b3d91]">
                      {a.obtainedMarks} / {a.totalMarks}
                      <span className="text-[11px] font-bold ml-1 text-emerald-700">({a.percentage}%)</span>
                    </span>
                    <span className="text-[10px] font-semibold text-slate-500">
                      {formatDurationTaken(a.startedAt, a.submittedAt)}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Reward Banner */}
      {(attempt.coinsAwarded > 0 || attempt.xpAwarded > 0) ? (
        <div className={`p-3 rounded-xl border text-xs font-bold flex items-center justify-between gap-2 ${
          forceLight
            ? 'bg-amber-50 border-amber-200 text-amber-900'
            : 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800/40 text-amber-800 dark:text-amber-300'
        }`}>
          <span>
            Reward Credited (All Questions Cleared): +{attempt.coinsAwarded} Coins &amp; +{attempt.xpAwarded} XP
          </span>
        </div>
      ) : (!attemptHistory.some(a => Number(a.coinsAwarded) > 0 || Number(a.xpAwarded) > 0) &&
          ((quiz.rewardCoins ?? 100) > 0 || (quiz.rewardXP ?? 10) > 0)) && (
        <div className={`p-3 rounded-xl border text-xs font-semibold flex items-center justify-between gap-2 ${
          forceLight
            ? 'bg-slate-50 border-slate-200 text-slate-700'
            : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
        }`}>
          <span>
            Clear all questions correctly (100%) in an attempt to unlock <strong>+{quiz.rewardCoins ?? 100} Coins &amp; +{quiz.rewardXP ?? 10} XP</strong>.
          </span>
        </div>
      )}

      {/* Detailed Metrics for Selected Attempt */}
      <div className={`p-4 rounded-xl border space-y-3 ${cardSurface}`}>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
          <div className="text-xs font-extrabold uppercase tracking-wide text-[#0b3d91]">
            Attempt #{attempt.attemptNumber || 1} Detailed Scorecard
          </div>
          <div className={`text-[11px] font-semibold ${mutedText}`}>
            Submitted: {formatISTShort(attempt.submittedAt)}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="p-3 rounded-lg bg-blue-50 border border-blue-200 text-slate-900">
            <div className="text-[10px] font-bold uppercase text-blue-700">Total Score</div>
            <div className="text-lg font-black mt-0.5">
              {attempt.obtainedMarks} / {attempt.totalMarks}
            </div>
            <div className="text-[10px] text-slate-600 mt-0.5">
              Neg. Marking: {negativePerWrong > 0 ? `-${negativePerWrong}/wrong` : 'None'}
            </div>
          </div>

          <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-slate-900">
            <div className="text-[10px] font-bold uppercase text-emerald-700">Accuracy &amp; Hits</div>
            <div className="text-lg font-black mt-0.5">{attempt.percentage}%</div>
            <div className="text-[10px] text-emerald-800 font-semibold mt-0.5">
              {attempt.correctCount} Correct &bull; {attempt.wrongCount} Wrong &bull; {attempt.unansweredCount} Skipped
            </div>
          </div>

          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-slate-900">
            <div className="text-[10px] font-bold uppercase text-slate-600 flex items-center gap-1">
              <Clock size={11} />
              <span>Time Taken</span>
            </div>
            <div className="text-lg font-black mt-0.5">
              {formatDurationTaken(attempt.startedAt, attempt.submittedAt)}
            </div>
            <div className="text-[10px] text-slate-600 mt-0.5">
              Allowed: {quiz.durationMinutes || 30} min
            </div>
          </div>

          <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-slate-900">
            <div className="text-[10px] font-bold uppercase text-amber-700 flex items-center gap-1">
              <ShieldAlert size={11} />
              <span>Proctoring</span>
            </div>
            <div className="text-lg font-black mt-0.5">
              {attempt.violationCount || 0} Strike{(attempt.violationCount || 0) === 1 ? '' : 's'}
            </div>
            <div className="text-[10px] text-amber-800 font-semibold mt-0.5">
              Status: {attempt.status === 'auto_submitted' ? 'Auto-Submitted' : 'Submitted'}
            </div>
          </div>
        </div>

        {/* Response Distribution Bar */}
        <div className="space-y-1">
          <div className="h-2.5 w-full rounded-full overflow-hidden bg-slate-200 flex">
            {correctPctBar > 0 && (
              <div style={{ width: `${correctPctBar}%` }} className="bg-emerald-600 h-full" title={`Correct: ${attempt.correctCount}`} />
            )}
            {wrongPctBar > 0 && (
              <div style={{ width: `${wrongPctBar}%` }} className="bg-rose-600 h-full" title={`Wrong: ${attempt.wrongCount}`} />
            )}
            {skipPctBar > 0 && (
              <div style={{ width: `${skipPctBar}%` }} className="bg-slate-400 h-full" title={`Unanswered: ${attempt.unansweredCount}`} />
            )}
          </div>
          <div className={`flex flex-wrap items-center gap-4 text-[10.5px] font-semibold ${mutedText}`}>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600 inline-block" /> Correct ({attempt.correctCount})
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-rose-600 inline-block" /> Wrong ({attempt.wrongCount})
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-slate-400 inline-block" /> Unanswered ({attempt.unansweredCount})
            </span>
          </div>
        </div>
      </div>

      {/* Review by "SaRu AI": Day's Topic Strengths & Weaknesses */}
      {canViewAnswers && resultData?.saruReview && (
        <div className={`rounded-xl border overflow-hidden ${cardSurface}`}>
          <div className={`px-4 py-3 border-b flex flex-wrap items-center justify-between gap-2 ${
            forceLight
              ? 'bg-gradient-to-r from-indigo-50 via-blue-50 to-sky-50 border-indigo-200'
              : 'bg-gradient-to-r from-indigo-50/80 via-blue-50/70 to-sky-50/80 dark:from-indigo-950/50 dark:via-slate-900 dark:to-sky-950/40 border-indigo-200 dark:border-indigo-800/50'
          }`}>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#0b3d91] text-white text-[11px] font-extrabold tracking-wide shadow-xs">
                <SaruAiAvatar size={16} />
                <span>{resultData.saruReview.reviewerTag || 'Review by "SaRu AI"'}</span>
              </span>
              <span className={`text-xs font-bold ${forceLight ? 'text-slate-800' : 'text-slate-800 dark:text-slate-100'}`}>
                Today&apos;s Topic Strength &amp; Weakness Report
              </span>
            </div>
            <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border ${
              (resultData.saruReview.accuracyPct ?? 0) >= 80
                ? 'bg-emerald-100 border-emerald-300 text-emerald-800'
                : (resultData.saruReview.accuracyPct ?? 0) >= 50
                ? 'bg-amber-100 border-amber-300 text-amber-800'
                : 'bg-rose-100 border-rose-300 text-rose-800'
            }`}>
              {resultData.saruReview.masteryLevel}
            </span>
          </div>

          <div className="p-4 space-y-3.5">
            <div className={`text-xs leading-relaxed ${mutedText}`}>
              <strong className={forceLight ? 'text-slate-900' : 'text-slate-900 dark:text-white'}>
                Topic ({resultData.saruReview.topicLabel}):
              </strong>{' '}
              {resultData.saruReview.verdict}
            </div>

            {/* Visual Graph Report */}
            {resultData.saruReview.charts && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
                {/* Left: Topic / Section Breakdown Stacked Bar Chart */}
                <div className={`lg:col-span-7 p-3 rounded-lg border ${
                  forceLight
                    ? 'bg-slate-50/70 border-slate-200'
                    : 'bg-slate-50/70 dark:bg-slate-800/40 border-slate-200 dark:border-slate-700/60'
                }`}>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                    <div className={`flex items-center gap-1.5 text-[11.5px] font-extrabold ${
                      forceLight ? 'text-slate-800' : 'text-slate-800 dark:text-slate-100'
                    }`}>
                      <BarChart3 size={13} className="text-[#0b3d91]" />
                      <span>Section / Sub-Topic Breakdown</span>
                    </div>
                    <div className="flex items-center gap-2.5 text-[10px] font-bold text-slate-600">
                      <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-xs bg-emerald-600 inline-block" />Correct</span>
                      <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-xs bg-rose-600 inline-block" />Wrong</span>
                      <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-xs bg-slate-400 inline-block" />Skipped</span>
                    </div>
                  </div>
                  <div className="h-44 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={resultData.saruReview.charts.topicBreakdown || []}
                        margin={{ top: 6, right: 8, left: -18, bottom: 2 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                        <XAxis
                          dataKey="topic"
                          tick={{ fontSize: 10, fill: '#475569', fontWeight: 600 }}
                          axisLine={{ stroke: '#cbd5e1' }}
                          tickLine={false}
                          interval={0}
                          tickFormatter={(v) => (String(v).length > 14 ? `${String(v).slice(0, 12)}…` : v)}
                        />
                        <YAxis
                          tick={{ fontSize: 10, fill: '#64748b' }}
                          axisLine={false}
                          tickLine={false}
                          allowDecimals={false}
                        />
                        <Tooltip
                          contentStyle={{
                            fontSize: '11px',
                            borderRadius: '8px',
                            border: '1px solid #cbd5e1',
                            backgroundColor: '#ffffff',
                            color: '#0f172a'
                          }}
                          formatter={(val, name, props) => {
                            const acc = props?.payload?.accuracyPct ?? 0;
                            if (name === 'correct') return [`${val} (${acc}% section acc)`, 'Correct'];
                            if (name === 'wrong') return [val, 'Wrong'];
                            return [val, 'Skipped'];
                          }}
                        />
                        <Bar dataKey="correct" stackId="a" fill="#059669" radius={[0, 0, 0, 0]} maxBarSize={36} />
                        <Bar dataKey="wrong" stackId="a" fill="#e11d48" radius={[0, 0, 0, 0]} maxBarSize={36} />
                        <Bar dataKey="skipped" stackId="a" fill="#94a3b8" radius={[4, 4, 0, 0]} maxBarSize={36} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* Right: Attempt Score Progression (if > 1) or Response Split Donut */}
                <div className={`lg:col-span-5 p-3 rounded-lg border flex flex-col justify-between ${
                  forceLight
                    ? 'bg-slate-50/70 border-slate-200'
                    : 'bg-slate-50/70 dark:bg-slate-800/40 border-slate-200 dark:border-slate-700/60'
                }`}>
                  {(resultData.saruReview.charts.attemptTrend || []).length > 1 ? (
                    <>
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <div className={`flex items-center gap-1.5 text-[11.5px] font-extrabold ${
                          forceLight ? 'text-slate-800' : 'text-slate-800 dark:text-slate-100'
                        }`}>
                          <TrendingUp size={13} className="text-[#0b3d91]" />
                          <span>Attempt Score Trend (%)</span>
                        </div>
                        <span className="text-[10.5px] font-bold text-[#0b3d91]">
                          {(resultData.saruReview.charts.attemptTrend || []).length} Attempts
                        </span>
                      </div>
                      <div className="h-44 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <AreaChart
                            data={resultData.saruReview.charts.attemptTrend}
                            margin={{ top: 8, right: 12, left: -18, bottom: 2 }}
                          >
                            <defs>
                              <linearGradient id="saruTrendFill" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor="#0b3d91" stopOpacity={0.28} />
                                <stop offset="95%" stopColor="#0b3d91" stopOpacity={0.02} />
                              </linearGradient>
                            </defs>
                            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                            <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#475569', fontWeight: 700 }} axisLine={{ stroke: '#cbd5e1' }} tickLine={false} />
                            <YAxis domain={[0, 100]} tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} unit="%" />
                            <Tooltip
                              contentStyle={{
                                fontSize: '11px',
                                borderRadius: '8px',
                                border: '1px solid #cbd5e1',
                                backgroundColor: '#ffffff',
                                color: '#0f172a'
                              }}
                              formatter={(val) => [`${val}%`, 'Score']}
                            />
                            <Area
                              type="monotone"
                              dataKey="percentage"
                              stroke="#0b3d91"
                              strokeWidth={2.5}
                              fill="url(#saruTrendFill)"
                              dot={{ r: 3.5, fill: '#0b3d91', strokeWidth: 1.5, stroke: '#ffffff' }}
                            />
                          </AreaChart>
                        </ResponsiveContainer>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <div className={`flex items-center gap-1.5 text-[11.5px] font-extrabold ${
                          forceLight ? 'text-slate-800' : 'text-slate-800 dark:text-slate-100'
                        }`}>
                          <Target size={13} className="text-[#0b3d91]" />
                          <span>Response Distribution</span>
                        </div>
                        <span className="text-[10.5px] font-bold text-slate-600">
                          {attempt.totalQuestions || 0} Total Qs
                        </span>
                      </div>
                      <div className="h-44 w-full relative flex items-center">
                        <div className="w-1/2 h-full relative">
                          <ResponsiveContainer width="100%" height="100%">
                            <PieChart>
                              <Pie
                                data={(resultData.saruReview.charts.responseSummary || []).filter(d => d.value > 0)}
                                dataKey="value"
                                nameKey="name"
                                cx="50%"
                                cy="50%"
                                innerRadius={38}
                                outerRadius={60}
                                paddingAngle={2}
                              >
                                {(resultData.saruReview.charts.responseSummary || [])
                                  .filter(d => d.value > 0)
                                  .map((entry) => {
                                    const fill = entry.name === 'Correct' ? '#059669' : entry.name === 'Wrong' ? '#e11d48' : '#94a3b8';
                                    return <Cell key={entry.name} fill={fill} />;
                                  })}
                              </Pie>
                              <Tooltip
                                contentStyle={{
                                  fontSize: '11px',
                                  borderRadius: '8px',
                                  border: '1px solid #cbd5e1',
                                  backgroundColor: '#ffffff',
                                  color: '#0f172a'
                                }}
                              />
                            </PieChart>
                          </ResponsiveContainer>
                          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                            <span className="text-base font-black text-slate-900 leading-none">
                              {resultData.saruReview.accuracyPct ?? 0}%
                            </span>
                            <span className="text-[9px] font-bold uppercase text-slate-500 mt-0.5">Accuracy</span>
                          </div>
                        </div>
                        <div className="w-1/2 pl-2 space-y-2 text-[11px]">
                          {(resultData.saruReview.charts.responseSummary || []).map((item) => {
                            const dot = item.name === 'Correct' ? 'bg-emerald-600' : item.name === 'Wrong' ? 'bg-rose-600' : 'bg-slate-400';
                            const tot = Number(attempt.totalQuestions) || 1;
                            const share = Math.round((item.value / tot) * 100);
                            return (
                              <div key={item.name} className="flex items-center justify-between gap-2">
                                <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700">
                                  <span className={`w-2.5 h-2.5 rounded-xs ${dot}`} />
                                  {item.name}
                                </span>
                                <span className="font-extrabold text-slate-900 tabular-nums">
                                  {item.value} <span className="text-[10px] font-medium text-slate-500">({share}%)</span>
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </>
                  )}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {/* Strengths */}
              <div className={`p-3.5 rounded-lg border space-y-2 ${
                forceLight
                  ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
                  : 'bg-emerald-50/70 dark:bg-emerald-950/25 border-emerald-200 dark:border-emerald-800/40 text-emerald-950 dark:text-emerald-200'
              }`}>
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-emerald-800 dark:text-emerald-300">
                  <TrendingUp size={14} />
                  <span>Strengths (Concepts Mastered)</span>
                </div>
                <ul className="list-disc pl-4 space-y-1 text-[11.5px] leading-relaxed">
                  {(resultData.saruReview.strengths || []).map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              </div>

              {/* Weaknesses */}
              <div className={`p-3.5 rounded-lg border space-y-2 ${
                forceLight
                  ? 'bg-rose-50/70 border-rose-200 text-rose-950'
                  : 'bg-rose-50/70 dark:bg-rose-950/25 border-rose-200 dark:border-rose-800/40 text-rose-950 dark:text-rose-200'
              }`}>
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-rose-800 dark:text-rose-300">
                  <Target size={14} />
                  <span>Weaknesses &amp; Focus Gaps</span>
                </div>
                <ul className="list-disc pl-4 space-y-1 text-[11.5px] leading-relaxed">
                  {(resultData.saruReview.weaknesses || []).map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              </div>
            </div>

            {(resultData.saruReview.actionPlan || []).length > 0 && (
              <div className={`p-3 rounded-lg border text-[11.5px] space-y-1 ${
                forceLight
                  ? 'bg-slate-50 border-slate-200 text-slate-700'
                  : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
              }`}>
                <div className="font-extrabold text-[#0b3d91] dark:text-indigo-300 text-[11px] uppercase tracking-wider flex items-center gap-1.5">
                  <SaruAiAvatar size={15} />
                  <span>SaRu AI Next Practice Recommendation</span>
                </div>
                <ul className="list-disc pl-4 space-y-0.5">
                  {resultData.saruReview.actionPlan.map((step, i) => (
                    <li key={i}>{step}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Question-by-Question Diagnostic Section */}
      {!canViewAnswers ? (
        <div className={`p-4 rounded-xl border text-xs font-bold flex items-center gap-2 ${
          forceLight
            ? 'bg-slate-50 border-slate-200 text-slate-700'
            : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
        }`}>
          <AlertTriangle size={15} className="text-amber-500 shrink-0" />
          <span>Question-by-question answer key review is restricted until the quiz window closes or your mentor enables review.</span>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className={`text-xs font-extrabold uppercase tracking-wider ${forceLight ? 'text-[#0b3d91]' : 'text-slate-700 dark:text-slate-200'}`}>
              Question-by-Question Analysis (Attempt #{attempt.attemptNumber || 1})
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {[
                { key: 'all', label: `All (${filterCounts.all})` },
                { key: 'correct', label: `Correct (${filterCounts.correct})` },
                { key: 'wrong', label: `Wrong (${filterCounts.wrong})` },
                { key: 'unanswered', label: `Skipped (${filterCounts.unanswered})` },
                ...(filterCounts.marked > 0 ? [{ key: 'marked', label: `Reviewed (${filterCounts.marked})` }] : [])
              ].map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setQuestionFilter(f.key)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold border cursor-pointer transition-colors ${
                    questionFilter === f.key
                      ? 'bg-[#0b3d91] text-white border-[#0b3d91]'
                      : forceLight
                      ? 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {filteredQuestions.length === 0 ? (
            <div className={`p-6 rounded-xl border text-center text-xs font-semibold ${cardSurface} ${mutedText}`}>
              No questions match this filter.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredQuestions.map((q) => {
                const chosenLabel = q.selectedOptionIndex !== null
                  ? `${String.fromCharCode(65 + q.selectedOptionIndex)}. ${q.options[q.selectedOptionIndex] || ''}`
                  : 'Not Answered';
                const correctLabel = `${String.fromCharCode(65 + q.correctOptionIndex)}. ${q.options[q.correctOptionIndex] || ''}`;

                return (
                  <div
                    key={q._id}
                    className={`p-4 rounded-xl border space-y-3 ${
                      forceLight
                        ? 'bg-white border-slate-200 text-slate-900'
                        : 'bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded bg-[#0b3d91] text-white text-[10px] font-bold">
                            Q{q.index + 1}
                          </span>
                          <span className="text-[11px] font-bold text-slate-500">
                            Max Marks: +{q.questionMarks}
                          </span>
                          {q.isMarked && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-violet-100 text-violet-800 text-[10px] font-bold">
                              <Flag size={10} /> Marked for Review
                            </span>
                          )}
                        </div>
                        <p className="text-xs sm:text-sm font-bold leading-relaxed whitespace-pre-wrap">
                          {q.questionText}
                        </p>
                      </div>

                      <span className={`px-2.5 py-1 rounded-md text-[11px] font-extrabold shrink-0 border ${
                        !q.isAnswered
                          ? 'bg-slate-100 border-slate-300 text-slate-700'
                          : q.isCorrect
                          ? 'bg-emerald-50 border-emerald-300 text-emerald-700'
                          : 'bg-rose-50 border-rose-300 text-rose-700'
                      }`}>
                        {!q.isAnswered
                          ? 'Skipped (0)'
                          : q.isCorrect
                          ? `Correct (+${q.netScore})`
                          : `Wrong (${q.netScore < 0 ? q.netScore : '0'})`}
                      </span>
                    </div>

                    {/* Explicit Chosen vs Correct Comparison */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                      <div className={`px-3 py-2 rounded-lg border flex items-center gap-2 ${
                        !q.isAnswered
                          ? 'bg-slate-50 border-slate-200 text-slate-700'
                          : q.isCorrect
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                          : 'bg-rose-50 border-rose-200 text-rose-900'
                      }`}>
                        {!q.isAnswered ? (
                          <MinusCircle size={14} className="text-slate-500 shrink-0" />
                        ) : q.isCorrect ? (
                          <CheckCircle2 size={14} className="text-emerald-600 shrink-0" />
                        ) : (
                          <XCircle size={14} className="text-rose-600 shrink-0" />
                        )}
                        <span className="truncate">
                          <strong>Your Response:</strong> {chosenLabel}
                        </span>
                      </div>

                      <div className="px-3 py-2 rounded-lg border bg-emerald-50 border-emerald-200 text-emerald-900 flex items-center gap-2">
                        <CheckCircle2 size={14} className="text-emerald-600 shrink-0" />
                        <span className="truncate">
                          <strong>Correct Answer:</strong> {correctLabel}
                        </span>
                      </div>
                    </div>

                    {/* All Options Grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
                      {q.options.map((opt, oIdx) => {
                        const isRightOpt = Number(q.correctOptionIndex) === oIdx;
                        const isChosen = q.selectedOptionIndex !== null && q.selectedOptionIndex === oIdx;
                        return (
                          <div
                            key={oIdx}
                            className={`px-3 py-2 rounded-lg border flex items-center gap-2 ${
                              isRightOpt
                                ? 'bg-emerald-50 border-emerald-400 text-emerald-900 font-bold'
                                : isChosen
                                ? 'bg-rose-50 border-rose-400 text-rose-800 font-bold'
                                : forceLight
                                ? 'bg-slate-50 border-slate-200 text-slate-700'
                                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            <span className="font-extrabold">{String.fromCharCode(65 + oIdx)}.</span>
                            <span className="flex-1">{opt}</span>
                            {isRightOpt && <CheckCircle2 size={13} className="text-emerald-600 shrink-0" />}
                            {!isRightOpt && isChosen && <XCircle size={13} className="text-rose-600 shrink-0" />}
                          </div>
                        );
                      })}
                    </div>

                    {q.explanation && (
                      <div className={`px-3 py-2 rounded-lg border text-[11px] leading-relaxed ${
                        forceLight
                          ? 'bg-blue-50/70 border-blue-200 text-slate-700'
                          : 'bg-blue-50/60 dark:bg-blue-950/25 border-blue-200 dark:border-blue-800/40 text-slate-600 dark:text-slate-300'
                      }`}>
                        <strong className="text-[#0b3d91]">Explanation:</strong> {q.explanation}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default QuizDetailedReport;
