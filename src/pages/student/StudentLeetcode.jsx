import { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { useAuth } from '../../context/AuthContext';
import { Code, Flame, CheckCircle, Clock, ExternalLink, Lock, ChevronDown, ChevronUp } from 'lucide-react';
import SkeletonLoader from '../../components/SkeletonLoader';
import ClusterBadge from '../../components/ClusterBadge';
import Swal from 'sweetalert2';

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

const StudentLeetcode = () => {
  const { user, updateUser, socket } = useAuth();
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isEnrolled, setIsEnrolled] = useState(true); // default to true
  // For active submissions directly from this page
  const [activeLinks, setActiveLinks] = useState({});
  const [submitting, setSubmitting] = useState(false);

  const fetchHistory = useCallback(async () => {
    try {
      const enrollRes = await axios.get('/enrollments/my');
      const approvedEnrollments = enrollRes.data.filter(e => e.status === 'approved');

      if (approvedEnrollments.length === 0) {
        setIsEnrolled(false);
        setLoading(false);
        return;
      }

      setIsEnrolled(true);
      const { data } = await axios.get('/leetcode/history');
      setHistory(data);
    } catch (error) {
      console.error('Error fetching leetcode history:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory]);

  useEffect(() => {
    if (!socket) return;
    socket.on('clusters_updated', fetchHistory);
    return () => {
      socket.off('clusters_updated', fetchHistory);
    };
  }, [socket, fetchHistory]);

  const handleSubmit = async (problemId) => {
    const linkToSubmit = activeLinks[problemId];
    if (!linkToSubmit) {
      return Swal.fire('Error', 'Please enter your solution link', 'error');
    }
    setSubmitting(true);
    try {
      const { data } = await axios.post(`/leetcode/${problemId}/submit`, { solutionLink: linkToSubmit });
      if (data.rewardEarned === false) {
        Swal.fire(
          'Submitted (Streak Maintained)',
          'Solution saved! Your streak is maintained, though the Coins & XP deadline had passed.',
          'info'
        );
      } else {
        Swal.fire(
          'Success',
          `Solution submitted! +${data.coinsEarned ?? 40} coins, +${data.xpEarned ?? 100} XP & streak updated.`,
          'success'
        );
      }

      // Update local state context
      if (data.user) {
        updateUser({
          ...user,
          leetcodeStreak: data.user.leetcodeStreak,
          totalLeetcodeSubmissions: data.user.totalLeetcodeSubmissions,
          ...(data.user.coins !== undefined ? { coins: data.user.coins } : {}),
          ...(data.user.xp !== undefined ? { xp: data.user.xp } : {}),
          ...(data.user.level !== undefined ? { level: data.user.level } : {})
        });
      }

      // Update local state
      setHistory(prev => prev.map(p =>
        p._id === problemId
          ? {
              ...p,
              isSubmitted: true,
              solutionLink: linkToSubmit,
              rewardEligible: Boolean(data.rewardEarned),
              coinsAwarded: data.coinsEarned ?? 0,
              xpAwarded: data.xpEarned ?? 0
            }
          : p
      ));
      setActiveLinks(prev => ({...prev, [problemId]: ''}));
    } catch (error) {
      Swal.fire('Error', error.response?.data?.message || 'Could not submit solution', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <SkeletonLoader type="card-grid" />;

  if (!isEnrolled) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-center px-4">
        <div className="w-24 h-24 bg-rose-100 dark:bg-rose-900/30 rounded-full flex items-center justify-center mb-6">
          <Code size={40} className="text-rose-500" />
        </div>
        <h2 className="text-3xl font-bold text-slate-900 dark:text-white mb-4">No Batch Assigned</h2>
        <p className="text-slate-600 dark:text-slate-400 max-w-md text-base">
          You are not currently assigned to a batch. Please contact your Administrator or Mentor to be assigned to a batch.
        </p>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Code className="text-orange-500" />
            LeetCode Challenges
          </h1>
          <p className="text-slate-500 mt-1">Track your daily programming challenges and streak</p>
        </div>
        
        <div className="flex items-center gap-4">
          {/* Total Solved Counter */}
          <div className="flex items-center gap-3 bg-primary-50 dark:bg-primary-900/20 px-4 py-3 rounded-2xl border border-primary-100 dark:border-primary-800/50 shadow-sm">
            <div className="w-12 h-12 rounded-full bg-primary-100 dark:bg-primary-900/40 flex items-center justify-center text-theme-primary">
              <CheckCircle size={24} className="text-theme-primary" />
            </div>
            <div>
              <p className="text-xs font-bold text-theme-primary uppercase tracking-wider">Total Solved</p>
              <p className="text-2xl font-black text-slate-800 dark:text-white leading-none">
                {user?.totalLeetcodeSubmissions || 0} <span className="text-sm font-medium text-slate-500">Problems</span>
              </p>
            </div>
          </div>

          {/* Streak Counter */}
          <div className="flex items-center gap-3 bg-orange-50 dark:bg-orange-900/20 px-4 py-3 rounded-2xl border border-orange-100 dark:border-orange-800/50 shadow-sm">
            <div className="w-12 h-12 rounded-full bg-orange-100 dark:bg-orange-900/40 flex items-center justify-center text-orange-500">
              <Flame size={24} className={user?.leetcodeStreak > 0 ? "text-orange-500 fill-orange-500 animate-pulse" : "text-orange-400"} />
            </div>
            <div>
              <p className="text-xs font-bold text-orange-400 uppercase tracking-wider">Current Streak</p>
              <p className="text-2xl font-black text-slate-800 dark:text-white leading-none">
                {user?.leetcodeStreak || 0} <span className="text-sm font-medium text-slate-500">Days</span>
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="glass-panel p-6">
        <h2 className="text-lg font-bold text-slate-800 dark:text-white mb-6">Your Challenge History</h2>
              {history.length > 0 ? (
          <div className="space-y-8">
            {/* Scheduled & Locked (Upcoming) */}
            {(() => {
              const lockedProblems = history.filter(p => p.isLocked);
              const nextLockedProblem = [...lockedProblems].sort((a, b) => new Date(a.scheduledAt) - new Date(b.scheduledAt))[0];
              if (!nextLockedProblem) return null;
              
              return (
                <div className="glass-panel overflow-hidden rounded-3xl border border-slate-200 dark:border-slate-800 p-5 bg-indigo-50/10 dark:bg-indigo-950/5 mb-6">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-indigo-100 dark:bg-indigo-950/60 flex items-center justify-center text-indigo-500">
                        <Lock size={20} />
                      </div>
                      <div>
                        <span className="text-xs font-bold bg-indigo-100 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400 px-2 py-0.5 rounded-md border border-indigo-200 dark:border-indigo-900/50 uppercase tracking-wide">Next LeetCode Challenge</span>
                        <h3 className="text-base font-extrabold text-slate-800 dark:text-white leading-tight mt-0.5">Scheduled Challenge</h3>
                      </div>
                    </div>
                    
                    <div className="flex items-center text-xs font-semibold text-slate-500 dark:text-slate-400">
                      <span className="bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 px-3 py-1.5 rounded-xl font-bold flex items-center gap-1.5">
                        <Lock size={12} /> Unlocks: {format12HourDateTime(nextLockedProblem.scheduledAt)}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* Active Challenges (Needs Attention) */}
            <div>
              <h3 className="text-md font-bold text-slate-700 dark:text-slate-300 mb-4 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-orange-500 animate-pulse"></span>
                Needs Attention
              </h3>
              {history.filter(p => !p.isSubmitted && new Date(p.deadline) >= new Date() && !p.isLocked).length > 0 ? (
                <div className="space-y-4">
                  {history.filter(p => !p.isSubmitted && new Date(p.deadline) >= new Date() && !p.isLocked).map(problem => {
                    const effectiveRewardDeadline = problem.rewardDeadline || problem.deadline;
                    const isRewardOpen = new Date() <= new Date(effectiveRewardDeadline);
                    const hasSeparateRewardWindow = new Date(effectiveRewardDeadline).getTime() < new Date(problem.deadline).getTime();

                    return (
                    <div 
                      key={problem._id} 
                      className="p-5 rounded-2xl border transition-all bg-slate-900 border-slate-800 shadow-xl shadow-orange-500/10"
                    >
                      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                        <div className="flex-1">
                          <div className="flex items-center gap-2 flex-wrap mb-1">
                            <h3 className="font-bold text-lg text-white">
                              {problem.title}
                            </h3>
                            {(problem.clusterId?.name || problem.clusterNameSnapshot) && (
                              <ClusterBadge
                                name={problem.clusterId?.name || problem.clusterNameSnapshot}
                                color={problem.clusterId?.color || 'indigo'}
                                size="xs"
                              />
                            )}
                            <span className="bg-orange-500/20 text-orange-400 text-[10px] px-2 py-0.5 rounded font-black uppercase tracking-wider border border-orange-500/30">
                              Active
                            </span>
                            {problem.isOptionalForStudent && (
                              <span className="bg-emerald-500/20 text-emerald-300 text-[10px] px-2 py-0.5 rounded font-black uppercase tracking-wider border border-emerald-500/30">
                                Optional (Streak Safe)
                              </span>
                            )}
                            {hasSeparateRewardWindow && (
                              isRewardOpen ? (
                                <span className="bg-amber-500/15 text-amber-300 text-[10px] px-2 py-0.5 rounded font-bold border border-amber-500/30">
                                  Coins & XP Open
                                </span>
                              ) : (
                                <span className="bg-slate-800 text-slate-400 text-[10px] px-2 py-0.5 rounded font-bold border border-slate-700">
                                  Streak Only (Coins/XP Ended)
                                </span>
                              )
                            )}
                          </div>
                          <a 
                            href={problem.problemLink} 
                            target="_blank" 
                            rel="noreferrer" 
                            className="text-sm flex items-center gap-1 w-fit hover:underline text-orange-400"
                          >
                            View Problem on LeetCode <ExternalLink size={14} />
                          </a>
                          <div className="mt-2 space-y-1 text-xs font-medium text-slate-400">
                            {hasSeparateRewardWindow && (
                              <div className={`flex items-center gap-1.5 ${isRewardOpen ? 'text-amber-300' : 'text-slate-500 line-through'}`}>
                                <Clock size={13} />
                                Coins & XP (+40/+100) Cutoff: {format12HourDateTime(effectiveRewardDeadline)}
                              </div>
                            )}
                            <div className="flex items-center gap-1.5">
                              <Clock size={14} />
                              24h Streak & Submission Close: {format12HourDateTime(problem.deadline)}
                            </div>
                          </div>
                        </div>

                        <div className="w-full md:w-auto md:min-w-[300px]">
                          <div className="flex gap-2 w-full">
                            <input 
                              type="url" 
                              placeholder="Paste solution link..." 
                              className="flex-1 bg-slate-800 border border-slate-700 rounded-xl px-4 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-orange-500 transition-colors"
                              value={activeLinks[problem._id] || ''}
                              onChange={(e) => setActiveLinks({...activeLinks, [problem._id]: e.target.value})}
                            />
                            <button 
                              onClick={() => handleSubmit(problem._id)}
                              disabled={submitting}
                              className="bg-orange-500 hover:bg-orange-600 text-white px-4 py-2.5 rounded-xl text-sm font-bold transition-all shadow-lg shadow-orange-500/30 whitespace-nowrap"
                            >
                              {submitting ? '...' : 'Submit'}
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                    );
                  })}
                </div>
              ) : (
                <div className="bg-slate-50 dark:bg-slate-800/30 rounded-xl p-6 text-center border border-dashed border-slate-200 dark:border-slate-700">
                  <p className="text-slate-500 dark:text-slate-400 text-sm">No active challenges requiring your attention.</p>
                </div>
              )}
            </div>

            {/* Completed or Closed Challenges */}
            <div>
              <h3 className="text-md font-bold text-slate-700 dark:text-slate-300 mb-4 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-slate-400"></span>
                Past & Completed
              </h3>
              {history.filter(p => (p.isSubmitted || new Date(p.deadline) < new Date()) && !p.isLocked).length > 0 ? (
                <div className="space-y-4 opacity-80 hover:opacity-100 transition-opacity duration-300">
                  {history.filter(p => (p.isSubmitted || new Date(p.deadline) < new Date()) && !p.isLocked).map(problem => {
                    const isExpired = new Date(problem.deadline) < new Date();
                    const effectiveRewardDeadline = problem.rewardDeadline || problem.deadline;
                    const hasSeparateRewardWindow = new Date(effectiveRewardDeadline).getTime() < new Date(problem.deadline).getTime();
                    return (
                      <div key={problem._id} className="p-5 rounded-2xl border transition-all bg-white dark:bg-slate-800/50 border-slate-200 dark:border-slate-700/50">
                        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                          <div className="flex-1">
                            <div className="flex items-center gap-2 flex-wrap mb-1">
                              <h3 className="font-bold text-lg text-slate-800 dark:text-slate-100">
                                {problem.title}
                              </h3>
                              {(problem.clusterId?.name || problem.clusterNameSnapshot) && (
                                <ClusterBadge
                                  name={problem.clusterId?.name || problem.clusterNameSnapshot}
                                  color={problem.clusterId?.color || 'indigo'}
                                  size="xs"
                                />
                              )}
                              {problem.savedFromPreviousCluster && (
                                <span className="bg-amber-500/15 text-amber-600 dark:text-amber-300 border border-amber-500/25 text-[10px] px-2 py-0.5 rounded-full font-bold">
                                  Saved from prior cluster
                                </span>
                              )}
                              {problem.isSubmitted && problem.rewardEligible === false && (
                                <span className="bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-300 text-[10px] px-2 py-0.5 rounded font-bold uppercase tracking-wider">
                                  Streak Only
                                </span>
                              )}
                              {problem.isSubmitted && (problem.coinsAwarded > 0 || problem.xpAwarded > 0) && (
                                <span className="bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300 text-[10px] px-2 py-0.5 rounded font-bold">
                                  +{problem.coinsAwarded} Coins • +{problem.xpAwarded} XP
                                </span>
                              )}
                              {isExpired && !problem.isSubmitted && (
                                problem.isOptionalForStudent ? (
                                  <span className="bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300 text-[10px] px-2 py-0.5 rounded font-black uppercase tracking-wider">
                                    Optional (Streak Safe)
                                  </span>
                                ) : (
                                  <span className="bg-rose-100 text-rose-600 dark:bg-rose-900/30 dark:text-rose-400 text-[10px] px-2 py-0.5 rounded font-black uppercase tracking-wider">
                                    Missed
                                  </span>
                                )
                              )}
                            </div>
                            {!problem.isLocked && (
                              <a 
                                href={problem.problemLink} 
                                target="_blank" 
                                rel="noreferrer" 
                                className="text-sm flex items-center gap-1 w-fit hover:underline text-primary-500 dark:text-primary-400"
                              >
                                View Problem on LeetCode <ExternalLink size={14} />
                              </a>
                            )}
                            <div className="mt-2 space-y-0.5 text-xs font-medium text-slate-500">
                              {hasSeparateRewardWindow && (
                                <div className="flex items-center gap-1 text-amber-600 dark:text-amber-400">
                                  <Clock size={13} />
                                  Coins & XP Cutoff: {format12HourDateTime(effectiveRewardDeadline)}
                                </div>
                              )}
                              <div className="flex items-center gap-1">
                                <Clock size={14} />
                                24h Streak / Close: {format12HourDateTime(problem.deadline)}
                              </div>
                            </div>
                          </div>

                          <div className="w-full md:w-auto md:min-w-[300px]">
                            {problem.isSubmitted ? (
                              <div className="bg-primary-50 dark:bg-primary-900/20 border border-primary-200 dark:border-primary-800/50 rounded-xl p-3 flex flex-col gap-2">
                                <div className="flex items-center gap-2 text-primary-600 dark:text-primary-400 font-bold text-sm">
                                  <CheckCircle size={18} />
                                  Solution Submitted
                                </div>
                                <a 
                                  href={problem.solutionLink} 
                                  target="_blank" 
                                  rel="noreferrer" 
                                  className="text-xs text-slate-500 dark:text-slate-400 hover:text-primary-600 dark:hover:text-primary-400 hover:underline truncate block"
                                >
                                  {problem.solutionLink}
                                </a>
                              </div>
                            ) : (
                              <div className="bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 rounded-xl p-3 text-center text-slate-500 dark:text-slate-400 text-sm font-medium">
                                Submission Window Closed
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="bg-slate-50 dark:bg-slate-800/30 rounded-xl p-6 text-center border border-dashed border-slate-200 dark:border-slate-700">
                  <p className="text-slate-500 dark:text-slate-400 text-sm">No past challenges found.</p>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="text-center py-16 flex flex-col items-center justify-center text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/20 rounded-2xl border border-dashed border-slate-200 dark:border-slate-700">
            <Code size={48} className="mb-4 opacity-50 text-slate-400" />
            <h3 className="text-lg font-bold text-slate-700 dark:text-slate-300 mb-1">No Challenges Yet</h3>
            <p className="text-sm">Your batch hasn't been assigned any LeetCode challenges.</p>
          </div>
        )}
      </div>
    </div>
  );
};

export default StudentLeetcode;
