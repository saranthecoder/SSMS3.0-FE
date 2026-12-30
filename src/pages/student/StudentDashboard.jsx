import { useState, useEffect, useCallback, useRef, lazy, Suspense } from 'react';
import { useOutletContext, Link } from 'react-router-dom';
import axios from 'axios';
import { useAuth } from '../../context/AuthContext';
import Swal from 'sweetalert2';
import { BookOpen, CheckCircle, CheckCircle2, Clock, Target, Play, Square, Bell, User as UserIcon, CreditCard, ChevronRight, TrendingUp, TrendingDown, Award, Trophy, Users, MessageCircle, FileText, Gamepad2, Code, Calendar, Loader2, ClipboardCheck, Briefcase, Flame, Coins, Sparkles, Sun, X, Lock, Building2, Home, AlertTriangle, Crown, Camera, Palette, ShieldCheck, Smartphone, QrCode } from 'lucide-react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, AreaChart, Area, PieChart, Pie, Cell } from 'recharts';
import SkeletonLoader from '../../components/SkeletonLoader';
import ClusterBadge from '../../components/ClusterBadge';
import GoldCoinIcon from '../../components/GoldCoinIcon';
import NewYearBanner from '../../components/newyear/NewYearBanner';
import LiveDemoReviewWidget from '../../components/LiveDemoReviewWidget';
import { LeagueSvgIcon } from '../../components/gamification/GamificationSvgIcons';
import { resolveMediaUrl, handleMediaImgError } from '../../utils/mediaUrl';
import { resolveActiveSpecialDay } from '../../utils/taskFormatter';

const MagicDust = lazy(() =>
  import('../../components/ui/magic-dust-shader').then((m) => ({ default: m.MagicDust }))
);

const getBorderPreviewClass = (value) => {
  const map = {
    'bronze-glow': 'border-amber-700 shadow-[0_0_12px_rgba(180,83,9,0.5)]',
    'silver-pulse': 'border-slate-300 shadow-[0_0_15px_rgba(203,213,225,0.6)] animate-pulse',
    'gold-shimmer': 'border-yellow-400 shadow-[0_0_20px_rgba(234,179,8,0.9)] bg-transparent',
    'diamond-sparkle': 'border-cyan-300 shadow-[0_0_22px_rgba(34,211,238,0.8)] animate-pulse duration-700',
    'fire-ring': 'border-red-500 shadow-[0_0_25px_rgba(239,68,68,0.9)] bg-gradient-to-tr from-orange-500 to-red-600 animate-pulse',
    'lightning-arc': 'border-violet-500 shadow-[0_0_30px_rgba(139,92,246,0.95)] bg-gradient-to-tr from-violet-600 to-indigo-600 animate-pulse duration-500',
    'galaxy-swirl': 'border-pink-500 shadow-[0_0_35px_rgba(236,72,153,1)] bg-gradient-to-tr from-fuchsia-600 via-pink-600 to-purple-600 animate-pulse duration-[2000ms]',
    'rainbow-spin': 'border-transparent shadow-[0_0_25px_rgba(16,185,129,0.8)] bg-gradient-to-r from-red-500 via-green-500 via-blue-500 to-yellow-500 animate-spin',
    'emerald-pulse': 'border-emerald-400 shadow-[0_0_25px_rgba(52,211,153,0.8)] animate-pulse duration-1000',
    'ruby-fire': 'border-rose-600 shadow-[0_0_30px_rgba(225,29,72,0.9)] animate-ping duration-[2000ms]',
    'nebula-cloud': 'border-indigo-400 shadow-[0_0_30px_rgba(129,140,248,0.9)] bg-gradient-to-tr from-indigo-500 via-purple-500 to-pink-500 animate-pulse',
    'placement-ready': 'border-double border-4 border-yellow-400 shadow-[0_0_35px_rgba(250,204,21,1)] animate-bounce duration-[2000ms]',
    'top-10-border': 'border-transparent bg-gradient-to-tr from-cyan-400 via-blue-500 to-purple-600 shadow-[0_0_30px_rgba(6,182,212,0.9)] animate-pulse'
  };
  return map[value] || 'border-slate-500';
};

const PET_EMOJIS = {
  Cat: '🐱',
  Dog: '🐶',
  Robot: '🤖',
  Dragon: '🐲',
  Panda: '🐼',
  Tiger: '🐯',
  Alien: '👽',
  Phoenix: '🔥',
  'Weekly Warrior Owl': '🦉'
};

const getEffectStyles = (effectName) => {
  switch (effectName) {
    case 'fire-aura':
      return 'ring-4 ring-orange-500 ring-offset-2 shadow-[0_0_20px_#f97316] animate-pulse';
    case 'lightning-aura':
      return 'ring-4 ring-violet-500 ring-offset-2 shadow-[0_0_20px_#a855f7] animate-pulse';
    case 'galaxy-aura':
      return 'ring-4 ring-pink-500 ring-offset-2 shadow-[0_0_20px_#ec4899]';
    case 'sparkles':
      return 'ring-4 ring-yellow-400 ring-offset-2 shadow-[0_0_15px_#eab308]';
    case 'snowstorm':
      return 'ring-4 ring-sky-300 ring-offset-2 shadow-[0_0_15px_#38bdf8]';
    case 'heartbeat':
      return 'ring-4 ring-rose-500 ring-offset-2 shadow-[0_0_18px_#f43f5e]';
    case 'cyber-grid':
      return 'ring-4 ring-cyan-400 ring-offset-2 shadow-[0_0_20px_#22d3ee]';
    case 'perfect-attendance-aura':
      return 'ring-4 ring-amber-400 ring-offset-2 shadow-[0_0_25px_#f59e0b]';
    default:
      return '';
  }
};

const getNamecolorClass = (value) => {
  const classes = {
    'text-green-500': 'text-green-500',
    'text-blue-500': 'text-blue-500',
    'text-purple-500': 'text-purple-500',
    'text-amber-500': 'text-amber-500',
    'text-transparent bg-clip-text bg-gradient-to-r from-red-500 via-green-500 to-blue-500 font-extrabold': 'text-transparent bg-clip-text bg-gradient-to-r from-red-500 via-green-500 to-blue-500 font-extrabold',
    'text-emerald-600 font-extrabold': 'text-emerald-600 font-extrabold',
    'text-red-500 font-bold animate-pulse': 'text-red-500 font-bold animate-pulse',
    'text-cyan-400 font-black animate-pulse': 'text-cyan-400 font-black animate-pulse',
    'text-indigo-400 font-extrabold': 'text-indigo-400 font-extrabold',
    'text-yellow-400 font-extrabold animate-bounce duration-[2000ms]': 'text-yellow-400 font-extrabold animate-bounce duration-[2000ms]'
  };
  return classes[value] || value || '';
};

const format12HourTime = (time24 = '19:00') => {
  if (!time24) return '';
  const [h, m] = time24.split(':');
  let hour = parseInt(h, 10);
  const ampm = hour >= 12 ? 'PM' : 'AM';
  hour = hour % 12 || 12;
  return `${String(hour).padStart(2, '0')}:${m || '00'} ${ampm}`;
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

const StudentDashboard = () => {
  const { user, updateUser, socket, customPanelName, customPanelSubheading } = useAuth();
  const { 
    sessionActive, sessionOnHold, sessionHoldReason, startSession, endSession, sessionSeconds, onsiteSeconds, wfhSeconds, currentAccessType, checkInAccess: contextCheckInAccess, attendanceLimits, syncAttendanceSession, formatTime, isCheckingIn, activeLeaveStatus, isSyncing, attendanceSynced,
    themeColor, activeTheme, userCoins, gamificationData, fetchCounts
  } = useOutletContext();
  const [analytics, setAnalytics] = useState(() => {
    try {
      const raw = user?._id ? sessionStorage.getItem(`ssms_student_analytics_${user._id}`) : null;
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });

  const [clearedNotifs, setClearedNotifs] = useState(() => {
    try {
      const key = user?._id ? `clearedNotifs_${user._id}` : 'clearedNotifs_guest';
      return JSON.parse(localStorage.getItem(key)) || [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      const key = user?._id ? `clearedNotifs_${user._id}` : 'clearedNotifs_guest';
      setClearedNotifs(JSON.parse(localStorage.getItem(key)) || []);
    } catch {
      setClearedNotifs([]);
    }
  }, [user?._id]);

  const dismissNotification = (id) => {
    const key = user?._id ? `clearedNotifs_${user._id}` : 'clearedNotifs_guest';
    const current = (() => {
      try { return JSON.parse(localStorage.getItem(key)) || []; } catch { return []; }
    })();
    const updated = Array.from(new Set([...current, id]));
    setClearedNotifs(updated);
    localStorage.setItem(key, JSON.stringify(updated));
    if (fetchCounts) fetchCounts();
  };
  const [attendanceStats, setAttendanceStats] = useState(() => {
    try {
      const raw = user?._id ? sessionStorage.getItem(`ssms_student_analytics_${user._id}`) : null;
      const parsed = raw ? JSON.parse(raw) : null;
      return parsed?.attendanceStats || { present: 0, absent: 0, leave: 0, inProgress: 0, invalid: 0, total: 0, percentage: 0 };
    } catch {
      return { present: 0, absent: 0, leave: 0, inProgress: 0, invalid: 0, total: 0, percentage: 0 };
    }
  });
  const [localCheckInAccess, setLocalCheckInAccess] = useState({ hasAccess: false, accessType: null });

  // Always prefer authoritative contextCheckInAccess once loaded so mobile submission locks/unlocks reflect immediately
  const checkInAccess = (contextCheckInAccess?.policy || contextCheckInAccess?.mobileCollection)
    ? contextCheckInAccess
    : (localCheckInAccess?.policy || localCheckInAccess?.mobileCollection ? localCheckInAccess : (contextCheckInAccess?.hasAccess ? contextCheckInAccess : localCheckInAccess));

  const [activeLeetcode, setActiveLeetcode] = useState([]);
  const [mockScores, setMockScores] = useState([]);
  const [leetcodeLinks, setLeetcodeLinks] = useState({});
  const [submittingLeetcode, setSubmittingLeetcode] = useState(false);
  const [loading, setLoading] = useState(() => !analytics);
  const [analyticsFailed, setAnalyticsFailed] = useState(false);

  // Reactively detect globally active Festival Theme (e.g., Christmas Ruby Frost) on <html>
  // Placed above all early returns to follow React Rules of Hooks.
  const [activeFestSlug, setActiveFestSlug] = useState(() => (
    typeof document !== 'undefined' && document.documentElement.getAttribute('data-theme-kind') === 'festival'
      ? (document.documentElement.getAttribute('data-theme') || 'festival')
      : ''
  ));
  useEffect(() => {
    if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return undefined;
    const syncFest = () => {
      const isFest = document.documentElement.getAttribute('data-theme-kind') === 'festival';
      setActiveFestSlug(isFest ? (document.documentElement.getAttribute('data-theme') || 'festival') : '');
    };
    syncFest();
    const obs = new MutationObserver(syncFest);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-theme-kind'] });
    return () => obs.disconnect();
  }, []);

  const isMountedRef = useRef(true);
  const retryTimerRef = useRef(null);
  const fetchAnalyticsRef = useRef(null);
  const userId = user?._id;

  const fetchAnalytics = useCallback(async (attempt = 0, { bypassCache = false } = {}) => {
    if (!userId) return;
    try {
      const analyticsUrl = bypassCache
        ? `/analytics/student/${userId}?refresh=1`
        : `/analytics/student/${userId}`;
      const reqCfg = bypassCache ? { _forceRefresh: true } : undefined;
      const [analyticsSettled, leetcodeSettled, accessSettled, mockSettled] = await Promise.allSettled([
        axios.get(analyticsUrl, reqCfg),
        axios.get('/leetcode/active', reqCfg),
        axios.get('/checkin-access/my-status'),
        axios.get(`/mock-drives/student/${userId}`, reqCfg)
      ]);
      if (!isMountedRef.current) return;

      if (analyticsSettled.status === 'fulfilled' && analyticsSettled.value?.data) {
        const analyticsData = analyticsSettled.value.data;
        setAnalytics(analyticsData);
        setAnalyticsFailed(false);
        if (analyticsData.attendanceStats) {
          setAttendanceStats(analyticsData.attendanceStats);
        }
        try {
          sessionStorage.setItem(`ssms_student_analytics_${userId}`, JSON.stringify(analyticsData));
        } catch {
          // Ignore storage quota errors
        }
        setLoading(false);
      } else if (attempt < 2) {
        retryTimerRef.current = setTimeout(() => fetchAnalyticsRef.current?.(attempt + 1, { bypassCache }), 1500);
      } else {
        setAnalyticsFailed(true);
        setLoading(false);
      }

      if (leetcodeSettled.status === 'fulfilled' && Array.isArray(leetcodeSettled.value?.data)) {
        setActiveLeetcode(leetcodeSettled.value.data);
      }
      if (accessSettled.status === 'fulfilled' && accessSettled.value?.data) {
        setLocalCheckInAccess(accessSettled.value.data);
      }
      if (mockSettled.status === 'fulfilled' && Array.isArray(mockSettled.value?.data)) {
        setMockScores(mockSettled.value.data);
      }
    } catch (error) {
      console.error('Error fetching analytics:', error);
      if (attempt < 2 && isMountedRef.current) {
        retryTimerRef.current = setTimeout(() => fetchAnalyticsRef.current?.(attempt + 1, { bypassCache }), 1500);
      } else if (isMountedRef.current) {
        setAnalyticsFailed(true);
        setLoading(false);
      }
    }
  }, [userId]);

  useEffect(() => {
    fetchAnalyticsRef.current = fetchAnalytics;
  }, [fetchAnalytics]);

  // Initial load & refresh whenever sessionActive toggles (check-in / check-out)
  useEffect(() => {
    isMountedRef.current = true;
    if (userId) {
      fetchAnalytics();
    }
    return () => {
      isMountedRef.current = false;
      if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
    };
  }, [userId, sessionActive, fetchAnalytics]);

  // Auto-refresh dashboard stats cleanly on window focus (throttled to >= 30s to prevent refetch storms)
  const lastFocusSyncRef = useRef(0);
  useEffect(() => {
    const handleFocus = () => {
      const now = Date.now();
      if (now - lastFocusSyncRef.current < 30000) return;
      lastFocusSyncRef.current = now;
      fetchAnalytics(0, { bypassCache: false });
    };
    window.addEventListener('focus', handleFocus);
    return () => window.removeEventListener('focus', handleFocus);
  }, [fetchAnalytics]);

  // Refresh dashboard in real time when grades, tasks, attendance, or workload policies update
  // Layout.jsx already handles syncAttendanceSession() and fetchCounts() on these events
  useEffect(() => {
    if (!socket) return;
    let debounceTimer = null;
    const handleRealtimeRefresh = () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      const jitterMs = 500 + Math.floor(Math.random() * 1200);
      debounceTimer = setTimeout(() => {
        fetchAnalytics(0, { bypassCache: true });
      }, jitterMs);
    };
    const events = [
      'task-graded',
      'new-task-assigned',
      'checkin-access-updated',
      'checkin_access_updated',
      'mobile-collection-updated',
      'daily-workload-updated',
      'attendance_policy_updated',
      'attendance_updated',
      'clusters_updated',
      'force-checkout'
    ];
    events.forEach(ev => socket.on(ev, handleRealtimeRefresh));
    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      events.forEach(ev => socket.off(ev, handleRealtimeRefresh));
    };
  }, [socket, fetchAnalytics]);

  if (loading || (!analytics && !analyticsFailed) || (isSyncing && !attendanceSynced)) {
    return <SkeletonLoader type="student-dashboard" />;
  }

  if (analyticsFailed && !analytics) {
    return (
      <div className="max-w-xl mx-auto mt-12 p-8 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 text-center space-y-4 shadow-lg">
        <AlertTriangle className="mx-auto text-amber-500" size={36} />
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">Loading Your Dashboard Data...</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          The server is taking a moment to respond. Please tap retry to load your latest attendance and task progress.
        </p>
        <button
          onClick={() => {
            setAnalyticsFailed(false);
            setLoading(true);
            fetchAnalytics(0, { bypassCache: true });
          }}
          className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-sm font-bold cursor-pointer inline-flex items-center gap-2"
        >
          <Loader2 size={14} className={loading ? 'animate-spin' : 'hidden'} />
          Retry Now
        </button>
      </div>
    );
  }

  const completionData = [
    { name: 'Completed', value: analytics?.completedTasks || 0 },
    { name: 'Pending', value: analytics?.pendingTasks || 0 },
  ];
  const COLORS = ['#10b981', '#cbd5e1'];
  const DARK_COLORS = ['#34d399', '#334155'];

  const processedChartData = analytics?.chartData || [];

  const handleLeetcodeSubmit = async (problemId) => {
    const linkToSubmit = leetcodeLinks[problemId];
    if (!linkToSubmit) {
      Swal.fire('Error', 'Please enter your solution link', 'error');
      return;
    }
    setSubmittingLeetcode(true);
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
          `LeetCode solution submitted! +${data.coinsEarned ?? 40} coins, +${data.xpEarned ?? 100} XP & streak updated.`,
          'success'
        );
      }
      if (data?.user && updateUser) {
        updateUser({
          ...user,
          leetcodeStreak: data.user.leetcodeStreak,
          totalLeetcodeSubmissions: data.user.totalLeetcodeSubmissions,
          ...(data.user.coins !== undefined ? { coins: data.user.coins } : {}),
          ...(data.user.xp !== undefined ? { xp: data.user.xp } : {}),
          ...(data.user.level !== undefined ? { level: data.user.level } : {})
        });
      }
      // Update UI state and refresh live coins/streak/rank
      setActiveLeetcode(prev => prev.map(p => (
        p._id === problemId
          ? {
              ...p,
              isSubmitted: true,
              rewardEligible: Boolean(data.rewardEarned),
              coinsAwarded: data.coinsEarned ?? 0,
              xpAwarded: data.xpEarned ?? 0
            }
          : p
      )));
      setLeetcodeLinks(prev => ({ ...prev, [problemId]: '' }));
      if (fetchCounts) fetchCounts();
      fetchAnalytics();
    } catch (error) {
      Swal.fire('Error', error.response?.data?.message || 'Could not submit solution', 'error');
    } finally {
      setSubmittingLeetcode(false);
    }
  };

  const quickLinks = [
    { name: 'My Batches', path: '/student/my-batches', icon: <Users size={20} />, color: 'text-indigo-500', bg: 'bg-indigo-50 dark:bg-indigo-500/10' },
    { name: 'Batch Chat', path: '/student/chat', icon: <MessageCircle size={20} />, color: 'text-purple-500', bg: 'bg-purple-50 dark:bg-purple-500/10' },
    { name: 'My Tasks', path: '/student/tasks', icon: <FileText size={20} />, color: 'text-rose-500', bg: 'bg-rose-50 dark:bg-rose-500/10' },
    { name: 'LeetCode', path: '/student/leetcode', icon: <Code size={20} />, color: 'text-amber-500', bg: 'bg-amber-50 dark:bg-amber-500/10' },
    { name: 'Leaderboard', path: '/student/leaderboard', icon: <Trophy size={20} />, color: 'text-yellow-500', bg: 'bg-yellow-50 dark:bg-yellow-500/10' },
    { name: 'My Grades', path: '/student/grades', icon: <CheckCircle size={20} />, color: 'text-theme-primary', bg: 'bg-primary-50 dark:bg-primary-500/10' },
    { name: 'Mock Drives', path: '/student/grades?tab=mockDrives', icon: <Briefcase size={20} />, color: 'text-emerald-500', bg: 'bg-emerald-50 dark:bg-emerald-500/10' },
    { name: 'Apply Leave', path: '/student/leaves', icon: <Calendar size={20} />, color: 'text-teal-500', bg: 'bg-teal-50 dark:bg-teal-500/10' },
    { name: 'Login Activity', path: '/student/attendance', icon: <Clock size={20} />, color: 'text-cyan-500', bg: 'bg-cyan-50 dark:bg-cyan-500/10' },
    { name: 'My Profile', path: '/student/profile', icon: <UserIcon size={20} />, color: 'text-slate-500', bg: 'bg-slate-50 dark:bg-slate-500/10' },
  ];

  const activeSpecial = resolveActiveSpecialDay(checkInAccess);
  const isFestivalHomeSpecial = activeSpecial.isFestival;
  const isSundayHomeSpecial = activeSpecial.isSunday;
  const isAnySpecialDay = activeSpecial.isSpecial;

  const isGlobalFestivalTheme = Boolean(activeFestSlug);
  const isChristmasActive = activeFestSlug.toLowerCase().includes('christmas');
  const useEmeraldCards = !isGlobalFestivalTheme && themeColor === 'Emerald';

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-12">
      <NewYearBanner role="student" />
      <LiveDemoReviewWidget user={user} socket={socket} showHistoryLink />
      {/* Dynamic Magic Dust Shader Header Banner */}
      <div
        className={`relative w-full min-h-[180px] rounded-3xl overflow-hidden border flex flex-col justify-center p-6 md:p-8 shadow-2xl mb-6 text-left ${
          isChristmasActive
            ? 'border-white/25 shadow-[0_14px_40px_-10px_rgba(220,38,38,0.4)]'
            : isFestivalHomeSpecial
              ? 'bg-slate-950 border-purple-400/60 shadow-[0_14px_40px_-10px_rgba(168,85,247,0.45)]'
              : isSundayHomeSpecial
                ? 'bg-slate-950 border-amber-400/50 shadow-[0_14px_40px_-10px_rgba(245,158,11,0.35)]'
                : 'bg-slate-950 border-slate-800'
        }`}
        style={
          isChristmasActive
            ? { background: 'linear-gradient(125deg, #1b0a10 0%, #0f172a 55%, #071b16 100%)', boxShadow: 'inset 0 1.5px 0 rgba(255,255,255,0.22), 0 14px 36px -10px rgba(220,38,38,0.32)' }
            : isGlobalFestivalTheme
              ? { background: 'linear-gradient(125deg, var(--dark-bg-gradient-start, #0f172a) 0%, var(--color-theme-primary) 55%, var(--color-theme-accent) 100%)' }
              : undefined
        }
      >
        {!isGlobalFestivalTheme && <div className="absolute inset-0 z-0 pointer-events-none bg-slate-950" />}
        <div className="absolute inset-0 z-2 pointer-events-none">
          <Suspense fallback={null}>
            <MagicDust 
              particleCount={2400}
              particleColor="#f59e0b"
              particleSize={0.022}
              holdDuration={2.2}
              sequence={[
                { type: 'text', text: customPanelName || 'SRMS27', offset: [0, 0, 0] },
                { type: 'shape', shape: 'torus', offset: [0, 0, 0] },
                { type: 'text', text: user?.name.toUpperCase() || 'STUDENT', offset: [0, 0, 0] },
                { type: 'shape', shape: 'sphere', offset: [0, 0, 0] }
              ]}
            />
          </Suspense>
        </div>

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex items-center gap-5">
            <div className="relative shrink-0">
              <div className={`w-20 h-20 rounded-full flex items-center justify-center relative ${
                gamificationData?.profileBorder 
                  ? `border-[3px] p-0.5 ${getBorderPreviewClass(gamificationData.profileBorder)}` 
                  : 'border-2 border-slate-700 bg-slate-800 shadow-xl'
              } ${getEffectStyles(gamificationData?.equippedEffect || user?.equippedEffect)}`}>
                <div className="w-full h-full rounded-full overflow-hidden flex items-center justify-center bg-slate-900">
                  {(() => {
                    const rawPhoto = gamificationData?.equippedAvatar || user?.equippedAvatar || user?.profileImage;
                    const resolvedPhoto = resolveMediaUrl(rawPhoto, { fallback: '' });
                    return resolvedPhoto ? (
                      <img
                        key={resolvedPhoto}
                        src={resolvedPhoto}
                        alt="Avatar"
                        className="w-full h-full object-cover object-top"
                        onError={(e) => handleMediaImgError(e, rawPhoto, '/logo.png')}
                      />
                    ) : (
                      <span className="text-3xl font-extrabold text-white">{user?.name?.charAt(0)}</span>
                    );
                  })()}
                </div>
              </div>
              {(gamificationData?.equippedPet || user?.equippedPet) && (
                <div className="absolute -bottom-1 -right-1 bg-slate-900 shadow-lg border border-slate-700 rounded-full w-7 h-7 flex items-center justify-center text-sm animate-bounce" title={`Pet: ${gamificationData?.equippedPet || user?.equippedPet}`}>
                  {PET_EMOJIS[gamificationData?.equippedPet || user?.equippedPet] || '🐾'}
                </div>
              )}
            </div>
            <div className="space-y-1.5 flex flex-col justify-center">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex text-[9px] uppercase font-black tracking-widest px-2.5 py-0.5 rounded-full bg-amber-500/10 text-amber-500 border border-amber-500/25 animate-pulse">
                  {customPanelName ? `${customPanelName} Student Portal` : 'Learning Portal Active'}
                </span>
                {(analytics?.activeCluster?.name || checkInAccess?.cluster?.name) && (
                  <ClusterBadge
                    name={analytics?.activeCluster?.name || checkInAccess?.cluster?.name}
                    color={analytics?.activeCluster?.color || checkInAccess?.cluster?.color || 'indigo'}
                    size="xs"
                  />
                )}
                {isSundayHomeSpecial && (
                  <span className="sunday-shine-pill inline-flex items-center gap-1 text-[9px] uppercase font-black tracking-widest px-2.5 py-0.5 rounded-full bg-gradient-to-r from-amber-400 via-yellow-300 to-orange-400 text-slate-950 border border-yellow-200 shadow-sm">
                    <Sparkles size={10} /> Sunday Special • 2x Coins
                  </span>
                )}
              </div>
              <h1 className="text-2xl font-black text-white leading-tight drop-shadow-md">
                Hello, {user?.name.split(' ')[0]}!
              </h1>
              <div className="flex flex-wrap items-center gap-2 text-slate-400">
                <p className="text-xs font-semibold">{customPanelSubheading || 'Great, your learning is on track'}</p>
                {(gamificationData?.equippedTitle || gamificationData?.currentTitle || user?.equippedTitle || user?.currentTitle) && (
                  <span className="inline-flex items-center gap-1 text-[9px] uppercase tracking-wider font-extrabold px-2 py-0.5 rounded bg-amber-500/10 text-amber-450 border border-amber-500/20 shadow-sm">
                    <Trophy size={11} className="text-amber-400 shrink-0" />
                    <span>{gamificationData?.equippedTitle || gamificationData?.currentTitle || user?.equippedTitle || user?.currentTitle}</span>
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Quick Stats Pills - 2X2 Grid on the Right */}
          <div className="grid grid-cols-2 gap-2.5 shrink-0 z-10 w-full lg:w-auto mt-4 lg:mt-0 max-w-[400px]">
            {/* Streak Counter */}
            <div className="flex items-center gap-2.5 bg-slate-900/90 backdrop-blur-md px-3.5 py-2.5 rounded-2xl border border-slate-800/80 text-xs font-bold text-slate-350 shadow-inner w-[160px] justify-between">
              <div className="flex items-center gap-1.5 min-w-0">
                <Flame size={14} className="text-orange-500 shrink-0" />
                <span className="truncate">Streak</span>
              </div>
              <span className="text-white font-black text-[11px] shrink-0">{gamificationData?.leetcodeStreak !== undefined ? gamificationData.leetcodeStreak : (user?.leetcodeStreak || 0)}d</span>
            </div>
            
            {/* League */}
            <div className="flex items-center gap-2 bg-slate-900/90 backdrop-blur-md px-3 py-2 rounded-2xl border border-slate-800/80 text-xs font-bold text-slate-350 shadow-inner w-[172px] justify-between">
              <div className="flex items-center gap-1.5 min-w-0">
                <LeagueSvgIcon league={gamificationData?.league || 'Bronze'} size={22} animated />
                <span className="truncate">League</span>
              </div>
              <span className="text-white font-black text-[11px] shrink-0 truncate">{gamificationData?.league || 'Bronze'}</span>
            </div>

            {/* Level */}
            <div className="flex items-center gap-2.5 bg-slate-900/90 backdrop-blur-md px-3.5 py-2.5 rounded-2xl border border-slate-800/80 text-xs font-bold text-slate-350 shadow-inner w-[160px] justify-between">
              <div className="flex items-center gap-1.5 min-w-0">
                <Sparkles size={14} className="text-violet-400 shrink-0" />
                <span className="truncate">Level</span>
              </div>
              <span className="text-white font-black text-[11px] shrink-0">Lvl {gamificationData?.level || 1}</span>
            </div>

            {/* Coins */}
            <Link to="/student/wardrobe" className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-2xl border text-xs font-bold text-amber-450 shadow-sm transition-all hover:scale-[1.02] active:scale-[0.98] w-[160px] justify-between ${
              isSundayHomeSpecial
                ? 'bg-amber-500/20 hover:bg-amber-500/30 border-amber-400/50'
                : 'bg-amber-500/10 hover:bg-amber-500/20 border-amber-500/25'
            }`}>
              <div className="flex items-center gap-1.5 min-w-0">
                <Coins size={14} className="text-amber-550 shrink-0" />
                <span className="truncate">Coins</span>
                {isSundayHomeSpecial && (
                  <span className="px-1 py-0.2 rounded bg-amber-400 text-slate-950 text-[9px] font-black leading-none">
                    2×
                  </span>
                )}
              </div>
              <span className="text-white font-black text-[11px] shrink-0">{userCoins}</span>
            </Link>
          </div>
        </div>
      </div>

      {/* Festival Special (Purple Gold 3x) / Sunday Special (Gold 2x) Celebration Strip */}
      {isAnySpecialDay && (
        <div className={`rounded-3xl border px-5 py-4 shadow-lg flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
          isFestivalHomeSpecial
            ? 'festival-shine-card border-amber-300/80 dark:border-purple-400/55 bg-gradient-to-r from-purple-50 via-fuchsia-50/90 to-amber-50 dark:from-purple-950/60 dark:via-slate-900/95 dark:to-amber-950/40'
            : 'sunday-shine-card border-amber-300/90 dark:border-amber-500/45 bg-gradient-to-r from-amber-50 via-yellow-50/90 to-orange-50 dark:from-amber-950/45 dark:via-slate-900/95 dark:to-orange-950/35'
        }`}>
          <div className="flex items-start sm:items-center gap-3.5 relative z-10 min-w-0">
            <div className={`w-11 h-11 rounded-2xl flex items-center justify-center shadow-md shrink-0 ${
              isFestivalHomeSpecial
                ? 'bg-gradient-to-br from-purple-600 via-fuchsia-500 to-amber-400 text-white'
                : 'bg-gradient-to-br from-amber-400 to-orange-500 text-slate-950'
            }`}>
              {isFestivalHomeSpecial ? <Sparkles size={22} className="animate-pulse" /> : <Sun size={22} className="animate-pulse" />}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className={`text-sm sm:text-base font-black tracking-tight ${
                  isFestivalHomeSpecial ? 'text-purple-900 dark:text-amber-200' : 'text-amber-900 dark:text-amber-200'
                }`}>
                  {isFestivalHomeSpecial
                    ? `Festival Special (${activeSpecial.festivalName}) • 3x Triple Coins Day!`
                    : 'Sunday Special • 2x Double Coins Day!'}
                </h2>
                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider shadow-2xs ${
                  isFestivalHomeSpecial
                    ? 'festival-shine-pill bg-gradient-to-r from-purple-600 via-fuchsia-500 to-amber-400 text-white'
                    : 'sunday-shine-pill bg-gradient-to-r from-amber-500 via-yellow-400 to-orange-500 text-slate-950'
                }`}>
                  <Sparkles size={10} /> WFH Only • No Mobile Deposit
                </span>
              </div>
              <div className={`flex flex-wrap items-center gap-2 mt-1.5 text-[11px] font-bold ${
                isFestivalHomeSpecial ? 'text-purple-800/90 dark:text-purple-100/85' : 'text-amber-800/90 dark:text-amber-100/85'
              }`}>
                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white/80 dark:bg-slate-950/55 border ${
                  isFestivalHomeSpecial ? 'border-purple-200/80 dark:border-purple-700/50' : 'border-amber-200/80 dark:border-amber-700/50'
                }`}>
                  <GoldCoinIcon size={13} /> {isFestivalHomeSpecial ? '3× Check-In (+30)' : '2× Check-In (+20)'}
                </span>
                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white/80 dark:bg-slate-950/55 border ${
                  isFestivalHomeSpecial ? 'border-purple-200/80 dark:border-purple-700/50' : 'border-amber-200/80 dark:border-amber-700/50'
                }`}>
                  <GoldCoinIcon size={13} /> {isFestivalHomeSpecial ? '3× Each Task Coins' : '2× Each Task Coins'}
                </span>
                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white/80 dark:bg-slate-950/55 border ${
                  isFestivalHomeSpecial ? 'border-purple-200/80 dark:border-purple-700/50' : 'border-amber-200/80 dark:border-amber-700/50'
                }`}>
                  <GoldCoinIcon size={13} /> {isFestivalHomeSpecial ? '3× WFH Bonus (Up to +30,000)' : '2× WFH Bonus (Up to +20,000)'}
                </span>
              </div>
            </div>
          </div>

          <Link
            to="/student/tasks"
            className={`relative z-10 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-2xl hover:brightness-105 text-xs font-black uppercase tracking-wider shadow-md shrink-0 transition-all ${
              isFestivalHomeSpecial
                ? 'bg-gradient-to-r from-purple-600 via-fuchsia-500 to-amber-400 text-white'
                : 'bg-gradient-to-r from-amber-500 via-yellow-400 to-orange-500 text-slate-950'
            }`}
          >
            {isFestivalHomeSpecial ? 'Earn 3x Festival Coins' : 'Earn 2x WFH Coins'} <ChevronRight size={14} />
          </Link>
        </div>
      )}

      {/* Rank #1 Perks Announcement */}
      {gamificationData?.isRankOne && (
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-amber-500/20 via-yellow-500/10 to-amber-600/20 border border-amber-500/30 p-6 md:p-8 shadow-xl shadow-amber-500/5 mb-6 group animate-in slide-in-from-top-4 duration-300 text-left">
          <div className="absolute top-0 right-0 w-64 h-64 bg-amber-500/10 rounded-full blur-3xl -mr-20 -mt-20 pointer-events-none group-hover:bg-amber-500/20 transition-all duration-700"></div>
          <div className="flex flex-col md:flex-row items-start md:items-center gap-6 relative z-10">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-amber-400 to-yellow-500 flex items-center justify-center shadow-lg shadow-amber-500/20 shrink-0">
              <Crown size={32} className="text-slate-900" />
            </div>
            <div className="flex-1 space-y-2">
              <h2 className="text-xl font-extrabold text-amber-500 dark:text-amber-400 flex items-center gap-2">
                Leaderboard Dominance: You are Rank #1!
                <span className="text-[10px] uppercase font-black tracking-widest px-2 py-0.5 rounded bg-amber-500 text-slate-900 animate-pulse">Top Unlocked Perks</span>
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 font-medium">
                Congratulations! As the reigning Top #1 student on the SRMS27 leaderboard, you have unlocked exclusive legendary privileges:
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-3">
                <div className="flex items-start gap-3 bg-amber-500/5 dark:bg-amber-500/10 border border-amber-500/10 rounded-2xl p-3.5 hover:bg-amber-500/10 transition-colors">
                  <div className="w-8 h-8 rounded-lg bg-amber-500/10 flex items-center justify-center shrink-0 mt-0.5">
                    <Camera size={16} className="text-amber-500" />
                  </div>
                  <div>
                    <h4 className="text-xs font-black uppercase text-amber-600 dark:text-amber-400 tracking-wider">Custom Profile Photo</h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 font-semibold mt-0.5">Upload any custom photo from your device. Go to <Link to="/student/profile" className="underline font-bold text-amber-500">My Profile</Link> and click your picture to upload!</p>
                  </div>
                </div>
                <div className="flex items-start gap-3 bg-amber-500/5 dark:bg-amber-500/10 border border-amber-500/10 rounded-2xl p-3.5 hover:bg-amber-500/10 transition-colors">
                  <div className="w-8 h-8 rounded-lg bg-amber-500/10 flex items-center justify-center shrink-0 mt-0.5">
                    <Palette size={16} className="text-amber-500" />
                  </div>
                  <div>
                    <h4 className="text-xs font-black uppercase text-amber-600 dark:text-amber-400 tracking-wider">Workspace Color Theme Customizer</h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 font-semibold mt-0.5">Style your workspace by picking a custom hex color from the palette menu in the top navbar header.</p>
                  </div>
                </div>
                <div className="flex items-start gap-3 bg-amber-500/5 dark:bg-amber-500/10 border border-amber-500/10 rounded-2xl p-3.5 hover:bg-amber-500/10 transition-colors">
                  <div className="w-8 h-8 rounded-lg bg-amber-500/10 flex items-center justify-center shrink-0 mt-0.5">
                    <Sparkles size={16} className="text-amber-500" />
                  </div>
                  <div>
                    <h4 className="text-xs font-black uppercase text-amber-600 dark:text-amber-400 tracking-wider">Pulsing Profile Glow</h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 font-semibold mt-0.5">Your profile image has a glowing ring aura highlighting your top rank in lists, chats, and rankings.</p>
                  </div>
                </div>
                <div className="flex items-start gap-3 bg-amber-500/5 dark:bg-amber-500/10 border border-amber-500/10 rounded-2xl p-3.5 hover:bg-amber-500/10 transition-colors">
                  <div className="w-8 h-8 rounded-lg bg-amber-500/10 flex items-center justify-center shrink-0 mt-0.5">
                    <Flame size={16} className="text-amber-500" />
                  </div>
                  <div>
                    <h4 className="text-xs font-black uppercase text-amber-600 dark:text-amber-400 tracking-wider">Reigning Champion Prestige</h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 font-semibold mt-0.5">Showcase your rank position badge across the learning board and earn admiration from peers.</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Row 1: 2-Column Bento Grid: Left (Task Completion & Your Rank) | Right (Student ID & CheckIN) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch mb-6">
        
        {/* Left Column: Top = Task Completion, Bottom = Your Rank */}
        <div className="lg:col-span-4 flex flex-col gap-6">
          {/* Left Top: Task Completion */}
          <Link
            to="/student/tasks"
            className={`flex-1 p-5 md:p-6 rounded-3xl border-t border-white/40 border-b-[3px] border-black/20 flex flex-col justify-between hover:-translate-y-1 active:translate-y-1 active:border-b-0 transition-all cursor-pointer block relative overflow-hidden group text-white ${
              useEmeraldCards
                ? 'bg-gradient-to-br from-emerald-400 to-emerald-600 shadow-lg shadow-emerald-500/40 hover:shadow-[0_12px_20px_-6px_rgba(16,185,129,0.5)]'
                : 'bg-gradient-to-br from-primary-400 to-primary-600 shadow-lg shadow-theme-primary/40 hover:shadow-[0_12px_20px_-6px_var(--color-theme-primary)]'
            }`}
            style={
              isChristmasActive
                ? { background: 'linear-gradient(145deg, rgba(15,23,42,0.88) 0%, rgba(15,23,42,0.78) 65%, rgba(6,78,59,0.42) 100%)', borderColor: 'rgba(255,255,255,0.14)', boxShadow: 'inset 0 1.5px 0 rgba(255,255,255,0.22), 0 12px 30px -10px rgba(0,0,0,0.55)' }
                : isGlobalFestivalTheme
                  ? { background: 'linear-gradient(135deg, var(--color-theme-accent) 0%, var(--color-theme-primary) 120%)' }
                  : undefined
            }
          >
            <div className="absolute top-0 right-0 w-32 h-32 bg-white/20 rounded-full blur-2xl -mr-10 -mt-10 pointer-events-none"></div>
            <div className="relative z-10 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-white mb-0.5 drop-shadow-sm">Task Completion</h3>
                <p className={`text-xs font-medium drop-shadow-sm ${themeColor === 'Emerald' ? 'text-emerald-50' : 'text-primary-50'}`}>Your progress overview</p>
              </div>
              <div className="w-8 h-8 rounded-xl bg-white/15 flex items-center justify-center backdrop-blur-xs">
                <CheckCircle2 size={16} className="text-white" />
              </div>
            </div>
            
            <div className="flex flex-col items-center w-full my-auto py-2 relative z-10">
              <div className="relative w-28 h-28 shrink-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={completionData}
                      cx="50%"
                      cy="50%"
                      innerRadius={40}
                      outerRadius={56}
                      paddingAngle={2}
                      dataKey="value"
                      stroke="none"
                      cornerRadius={4}
                    >
                      {completionData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={index === 0 ? '#ffffff' : 'rgba(255,255,255,0.25)'} />
                      ))}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-[10px] text-white/80 font-semibold uppercase tracking-wider drop-shadow-sm">Done</span>
                  <span className="text-xl font-bold text-white leading-none mt-1 drop-shadow-md">{analytics?.taskCompletionRate || 0}%</span>
                </div>
              </div>
            </div>

            <div className="relative z-10 bg-black/10 rounded-xl p-2.5 backdrop-blur-xs border border-white/10 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full bg-white shadow-sm"></div>
                  <span className="text-white font-semibold drop-shadow-sm">Completed</span>
                </div>
                <span className="font-bold text-white drop-shadow-sm">{analytics?.completedTasks || 0}</span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full bg-white/30"></div>
                  <span className="text-white font-semibold drop-shadow-sm">Pending</span>
                </div>
                <span className="font-bold text-white drop-shadow-sm">{analytics?.pendingTasks || 0}</span>
              </div>
            </div>
          </Link>

          {/* Left Bottom: Your Rank (Leaderboard) */}
          <Link
            to="/student/leaderboard"
            className={`flex-1 relative overflow-hidden rounded-3xl p-5 md:p-6 text-white border-t border-white/40 border-b-[3px] border-black/20 flex flex-col justify-between hover:-translate-y-1 active:translate-y-1 active:border-b-0 transition-all cursor-pointer group ${
              useEmeraldCards
                ? 'bg-gradient-to-br from-amber-500 to-orange-600 shadow-lg shadow-orange-500/40'
                : 'bg-gradient-to-br from-primary-500 to-theme-accent shadow-lg shadow-theme-primary/40'
            }`}
            style={
              isChristmasActive
                ? { background: 'linear-gradient(145deg, rgba(15,23,42,0.88) 0%, rgba(15,23,42,0.78) 62%, rgba(127,29,29,0.42) 100%)', borderColor: 'rgba(255,255,255,0.14)', boxShadow: 'inset 0 1.5px 0 rgba(255,255,255,0.22), 0 12px 30px -10px rgba(0,0,0,0.55)' }
                : isGlobalFestivalTheme
                  ? { background: 'linear-gradient(135deg, var(--color-theme-primary) 0%, #0f172a 135%)' }
                  : undefined
            }
          >
            <div className="absolute top-0 right-0 w-32 h-32 bg-white/20 rounded-full blur-2xl -mr-10 -mt-10"></div>
            <div>
              <div className="flex items-center justify-between mb-3">
                <div className="w-10 h-10 bg-white/20 rounded-xl flex items-center justify-center backdrop-blur-sm group-hover:scale-110 transition-transform shadow-inner">
                  <Trophy size={20} className={themeColor === 'Emerald' ? 'text-amber-100' : 'text-primary-100'} />
                </div>
                <span className={`text-[10px] font-bold tracking-widest uppercase px-2.5 py-1 rounded-full bg-white/15 border border-white/20 ${themeColor === 'Emerald' ? 'text-amber-100' : 'text-primary-100'}`}>
                  Leaderboard
                </span>
              </div>
              <p className="text-2xl font-black leading-tight">
                {analytics?.rank && analytics.rank !== 'N/A' ? `Your Rank: #${analytics.rank}` : 'View Your Ranking'}
              </p>
              {analytics?.rank && analytics.rank !== 'N/A' && (
                <p className={`text-xs font-semibold mt-2 leading-relaxed drop-shadow-sm transition-all duration-300 ${themeColor === 'Emerald' ? 'text-amber-50/90' : 'text-primary-50/90'}`}>
                  {analytics.rank === 1 && "You're leading the pack! Outstanding job!"}
                  {analytics.rank > 1 && analytics.rank <= 3 && "So close to the top! Keep pushing!"}
                  {analytics.rank > 3 && analytics.rank <= 10 && "Amazing! You are in the top 10!"}
                  {analytics.rank > 10 && "Keep climbing! Daily consistency pays off!"}
                </p>
              )}
            </div>
            <div className="mt-4 flex items-center justify-between bg-black/10 rounded-xl p-3 backdrop-blur-sm border border-white/10 group-hover:bg-black/20 transition-colors">
              <span className={`text-xs font-bold ${themeColor === 'Emerald' ? 'text-amber-50' : 'text-primary-50'}`}>Compare with peers</span>
              <ChevronRight size={16} />
            </div>
          </Link>
        </div>

        {/* Right Column: Top = Student ID, Bottom = CheckIN */}
        <div className="lg:col-span-8 flex flex-col gap-6">
          {/* Right Top: Student ID Card */}
          <div
            className={`relative overflow-hidden rounded-3xl p-5 md:p-6 text-white border-t border-white/40 border-b-[3px] border-black/20 flex flex-col group ${
              useEmeraldCards
                ? 'bg-gradient-to-br from-emerald-400 to-teal-600 shadow-lg shadow-emerald-500/40'
                : 'bg-gradient-to-br from-primary-400 to-theme-accent shadow-lg shadow-theme-accent/40'
            }`}
            style={
              isChristmasActive
                ? { background: 'linear-gradient(145deg, rgba(15,23,42,0.9) 0%, rgba(28,10,16,0.82) 55%, rgba(15,23,42,0.92) 100%)', borderColor: 'rgba(255,255,255,0.14)', boxShadow: 'inset 0 1.5px 0 rgba(255,255,255,0.22), 0 12px 30px -10px rgba(0,0,0,0.55)' }
                : isGlobalFestivalTheme
                  ? { background: 'linear-gradient(135deg, var(--color-theme-primary) 0%, #0f172a 140%)' }
                  : undefined
            }
          >
            <div className="absolute top-0 right-0 w-32 h-32 bg-white/10 rounded-full -mr-10 -mt-10 blur-2xl"></div>
            <div className="absolute bottom-0 left-0 w-24 h-24 bg-black/10 rounded-full -ml-8 -mb-8 blur-xl"></div>
            
            <div className="relative z-10 flex justify-between items-start mb-3">
              <Link to="/student/attendance" className="group flex flex-col hover:opacity-80 transition-opacity">
                <p className="text-emerald-50 text-xs font-medium uppercase tracking-wider mb-1 flex items-center gap-1">
                  Student ID Card <ChevronRight size={12} className="opacity-0 group-hover:opacity-100 transition-opacity translate-x-[-5px] group-hover:translate-x-0" />
                </p>
                <h3 className="font-bold text-lg leading-none flex flex-wrap items-center gap-2">
                  SRMS27 Base
                  {(analytics?.activeCluster?.name || checkInAccess?.cluster?.name) && (
                    <ClusterBadge
                      name={analytics?.activeCluster?.name || checkInAccess?.cluster?.name}
                      color={analytics?.activeCluster?.color || checkInAccess?.cluster?.color || 'indigo'}
                      size="xs"
                    />
                  )}
                  {isSundayHomeSpecial && !checkInAccess.hasAccess && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-300 text-slate-950 border border-yellow-200">
                      <Sun size={11} className="shrink-0" />
                      Sunday • WFH Only
                    </span>
                  )}
                  {checkInAccess.hasAccess && (() => {
                    const dw = checkInAccess.dailyWorkload || {};
                    const isDualMode = Boolean(
                      (dw.onsiteAllocated && dw.wfhAllocated) ||
                      (onsiteSeconds > 0 && wfhSeconds > 0) ||
                      (checkInAccess.accessType === 'wfh' && onsiteSeconds > 0) ||
                      (checkInAccess.accessType === 'on-site' && wfhSeconds > 0)
                    );
                    const onsiteMin = Number(dw.onsiteMinHours || checkInAccess.onsiteMinHours || 2);
                    const wfhMin = Number(dw.wfhMinHours || checkInAccess.wfhMinHours || 3);

                    if (isDualMode) {
                      return (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-400 text-slate-950 border border-emerald-300">
                          <Building2 size={11} className="shrink-0" />
                          <Home size={11} className="shrink-0" />
                          Dual: On-Site ({onsiteMin}h) + WFH ({wfhMin}h)
                        </span>
                      );
                    }

                    return (
                      <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                        checkInAccess.accessType === 'wfh' 
                          ? 'bg-sky-400 text-slate-950 border border-sky-300' 
                          : 'bg-emerald-400 text-slate-950 border border-emerald-300'
                      }`}>
                        {checkInAccess.accessType === 'wfh' ? <Home size={11} className="shrink-0" /> : <Building2 size={11} className="shrink-0" />}
                        {checkInAccess.accessType === 'wfh' ? 'WFH' : 'On-Site'} ({checkInAccess.minHours || checkInAccess.workHours || 3}h)
                      </span>
                    );
                  })()}
                </h3>
              </Link>
              <Link to="/student/profile" className="hover:opacity-80 transition-opacity p-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/10" title="My Profile">
                <UserIcon size={20} className="opacity-90" />
              </Link>
            </div>

            <div className="relative z-10 grid grid-cols-2 md:grid-cols-4 gap-2.5 my-1">
              <div className="bg-white/10 backdrop-blur-xs rounded-xl p-2.5 border border-white/10">
                <p className={`text-[10px] font-bold uppercase tracking-wider mb-0.5 ${themeColor === 'Emerald' ? 'text-emerald-100/75' : 'text-primary-100/75'}`}>Student Name</p>
                <p className="font-bold text-sm leading-tight truncate">{user?.name || 'NOT SET'}</p>
              </div>
              <div className="bg-white/10 backdrop-blur-xs rounded-xl p-2.5 border border-white/10">
                <p className={`text-[10px] font-bold uppercase tracking-wider mb-0.5 ${themeColor === 'Emerald' ? 'text-emerald-100/75' : 'text-primary-100/75'}`}>Roll Number</p>
                <p className="font-mono font-bold text-sm tracking-wider leading-tight truncate">{user?.rollNumber || 'NOT SET'}</p>
              </div>
              <div className="bg-white/10 backdrop-blur-xs rounded-xl p-2.5 border border-white/10">
                <p className={`text-[10px] font-bold uppercase tracking-wider mb-0.5 ${themeColor === 'Emerald' ? 'text-emerald-100/75' : 'text-primary-100/75'}`}>Email Address</p>
                <p className="font-medium text-xs truncate opacity-90">{user?.email || 'NOT SET'}</p>
              </div>
              <div className="bg-white/10 backdrop-blur-xs rounded-xl p-2.5 border border-white/10">
                <p className={`text-[10px] font-bold uppercase tracking-wider mb-0.5 ${themeColor === 'Emerald' ? 'text-emerald-100/75' : 'text-primary-100/75'}`}>Phone Number</p>
                <p className="font-mono font-medium text-xs opacity-90">{user?.phone || 'NOT SET'}</p>
              </div>
            </div>
          </div>

          {/* Right Bottom: CheckIN (Requirements + Stored/Badges + Timer + Check In Action) */}
          <div
            className={`relative overflow-hidden rounded-3xl p-5 md:p-6 text-white border-t border-white/40 border-b-[3px] border-black/20 flex-1 flex flex-col justify-between group ${
              useEmeraldCards
                ? 'bg-gradient-to-br from-emerald-500 to-teal-700 shadow-lg shadow-emerald-600/40'
                : 'bg-gradient-to-br from-primary-500 to-theme-accent shadow-lg shadow-theme-accent/40'
            }`}
            style={
              isChristmasActive
                ? { background: 'linear-gradient(145deg, rgba(15,23,42,0.9) 0%, rgba(6,30,24,0.82) 58%, rgba(15,23,42,0.92) 100%)', borderColor: 'rgba(255,255,255,0.14)', boxShadow: 'inset 0 1.5px 0 rgba(255,255,255,0.22), 0 12px 30px -10px rgba(0,0,0,0.55)' }
                : isGlobalFestivalTheme
                  ? { background: 'linear-gradient(135deg, #064e3b 0%, var(--color-theme-primary) 135%)' }
                  : undefined
            }
          >
            {/* Card Decorations */}
            <div className="absolute top-0 right-0 w-32 h-32 bg-white/10 rounded-full -mr-10 -mt-10 blur-2xl"></div>
            <div className="absolute bottom-0 left-0 w-24 h-24 bg-black/10 rounded-full -ml-8 -mb-8 blur-xl"></div>

            {/* Attendance Requirements Card (Matching User Specification) */}
            {(checkInAccess.hasAccess || sessionActive) ? (() => {
              const effectiveMode = checkInAccess.accessType || currentAccessType || 'on-site';
              const dw = checkInAccess.dailyWorkload || {};
              const isDualMode = Boolean(
                (dw.onsiteAllocated && dw.wfhAllocated) ||
                (onsiteSeconds > 0 && wfhSeconds > 0) ||
                (effectiveMode === 'wfh' && onsiteSeconds > 0) ||
                (effectiveMode === 'on-site' && wfhSeconds > 0)
              );
              const onsiteMin = Number(dw.onsiteMinHours || checkInAccess.onsiteMinHours || attendanceLimits?.onsiteMinHours || checkInAccess.policy?.onsiteMinHours || 2);
              const onsiteMax = Number(dw.onsiteMaxHours || checkInAccess.onsiteMaxHours || attendanceLimits?.onsiteMaxHours || checkInAccess.policy?.onsiteMaxHours || 10);
              const wfhMin = Number(dw.wfhMinHours || checkInAccess.wfhMinHours || attendanceLimits?.wfhMinHours || checkInAccess.policy?.wfhMinHours || 3);
              const wfhMax = Number(dw.wfhMaxHours || checkInAccess.wfhMaxHours || attendanceLimits?.wfhMaxHours || checkInAccess.policy?.wfhMaxHours || 10);

              const onsiteSecsReq = onsiteMin * 3600;
              const wfhSecsReq = wfhMin * 3600;
              const onsiteSatisfied = onsiteSeconds >= onsiteSecsReq;
              const wfhSatisfied = wfhSeconds >= wfhSecsReq;
              const isMentorPresentToday = Boolean(attendanceLimits?.manualOverride && attendanceLimits?.status === 'Present');

              return (
                <div className="relative z-10 bg-black/25 backdrop-blur-md rounded-2xl p-3 mb-3 border border-white/15 text-white">
                  {/* Card Header */}
                  <div className="flex items-center justify-between text-xs mb-2 flex-wrap gap-1">
                    <span className="font-extrabold uppercase tracking-wider text-[11px] flex items-center gap-1.5 text-white">
                      <Clock size={14} className="text-amber-300" /> Attendance Requirements (Present Criteria)
                    </span>
                    <div className="flex items-center gap-1.5">
                      {isMentorPresentToday && (
                        <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-500/35 border border-emerald-300/40 text-emerald-100 flex items-center gap-1">
                          <CheckCircle2 size={10} /> Mentor Approved
                        </span>
                      )}
                      <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-white/20 border border-white/20 text-white flex items-center gap-1">
                      {isDualMode ? (
                        <>
                          <Building2 size={10} />
                          <Home size={10} />
                          Dual Mode ({onsiteMin}h + {wfhMin}h)
                        </>
                      ) : effectiveMode === 'wfh' ? (
                        <>
                          <Home size={10} />
                          {isSundayHomeSpecial ? 'Sunday 2× WFH' : 'WFH Mode'}
                        </>
                      ) : (
                        <>
                          <Building2 size={10} />
                          On-Site Mode
                        </>
                      )}
                      </span>
                    </div>
                  </div>

                  {/* Two Criteria Boxes: Dual Mode vs Single Mode */}
                  {isDualMode ? (
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      {/* Box 1: On-Site Requirement */}
                      <div className={`rounded-xl p-2.5 border transition-all ${
                        onsiteSatisfied ? 'bg-emerald-500/20 border-emerald-400/40' : 'bg-white/10 border-white/10'
                      }`}>
                        <div className="flex items-center justify-between">
                          <p className="text-[10px] uppercase font-bold text-emerald-200 flex items-center gap-1">
                            <Building2 size={10} /> On-Site Workload
                          </p>
                          {onsiteSatisfied && (
                            <span className="text-[9px] font-black uppercase px-1.5 py-0.2 rounded bg-emerald-400/30 text-emerald-200">
                              Met
                            </span>
                          )}
                        </div>
                        <div className="flex items-baseline gap-1 mt-0.5">
                          <span className="font-black text-lg text-white">{onsiteMin}h</span>
                          <span className="text-[11px] text-white/80">min required</span>
                        </div>
                        <p className="text-[10px] text-emerald-100/70 mt-1">
                          Logged: <strong className="text-white font-mono">{formatTime(onsiteSeconds)}</strong>
                          {!onsiteSatisfied && ` • ${Math.ceil((onsiteSecsReq - onsiteSeconds) / 60)}m left`}
                        </p>
                      </div>

                      {/* Box 2: WFH Requirement */}
                      <div className={`rounded-xl p-2.5 border transition-all ${
                        wfhSatisfied ? 'bg-sky-500/20 border-sky-400/40' : 'bg-white/10 border-white/10'
                      }`}>
                        <div className="flex items-center justify-between">
                          <p className="text-[10px] uppercase font-bold text-sky-200 flex items-center gap-1">
                            <Home size={10} /> WFH Workload
                          </p>
                          {wfhSatisfied && (
                            <span className="text-[9px] font-black uppercase px-1.5 py-0.2 rounded bg-sky-400/30 text-sky-200">
                              Met
                            </span>
                          )}
                        </div>
                        <div className="flex items-baseline gap-1 mt-0.5">
                          <span className="font-black text-lg text-white">{wfhMin}h</span>
                          <span className="text-[11px] text-white/80">min required</span>
                        </div>
                        <p className="text-[10px] text-sky-100/70 mt-1">
                          Logged: <strong className="text-white font-mono">{formatTime(wfhSeconds)}</strong>
                          {!wfhSatisfied && (
                            dw.autoWfhEnabled && !dw.autoWfhGranted ? (
                              <span className="block text-sky-200 font-semibold mt-0.5">
                                Auto-unlocks @ {format12HourTime(dw.autoWfhTime)}
                              </span>
                            ) : (
                              ` • ${Math.ceil((wfhSecsReq - wfhSeconds) / 60)}m left`
                            )
                          )}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="bg-white/10 rounded-xl p-2.5 border border-white/10">
                        <p className="text-[10px] uppercase font-bold text-emerald-200">Minimum Hours (Present)</p>
                        <div className="flex items-baseline gap-1 mt-0.5">
                          <span className="font-black text-lg text-white">
                            {checkInAccess.minHours || checkInAccess.workHours || 3}h
                          </span>
                          <span className="text-[11px] text-white/80">min required</span>
                        </div>
                        <p className="text-[10px] text-emerald-100/70 mt-1">Must maintain at least {checkInAccess.minHours || checkInAccess.workHours || 3} hours to get Present</p>
                      </div>

                      <div className="bg-white/10 rounded-xl p-2.5 border border-white/10">
                        <p className="text-[10px] uppercase font-bold text-amber-200">Maximum Valid Hours</p>
                        <div className="flex items-baseline gap-1 mt-0.5">
                          <span className="font-black text-lg text-white">
                            {checkInAccess.maxHours || 10}h
                          </span>
                          <span className="text-[11px] text-white/80">max allowed</span>
                        </div>
                        <p className="text-[10px] text-amber-100/70 mt-1">Hours above {checkInAccess.maxHours || 10}h are marked as Invalid</p>
                      </div>
                    </div>
                  )}

                  {/* Live Session Progress Feedback Banner */}
                  {(() => {
                    if (isMentorPresentToday) {
                      return (
                        <div className="mt-2.5 p-2 rounded-xl bg-emerald-500/30 border border-emerald-300/40 text-xs font-bold text-emerald-100 flex items-center gap-2">
                          <CheckCircle2 size={15} className="text-emerald-300 shrink-0" />
                          <span>Marked Present by Mentor! Today&apos;s attendance is approved as Present.</span>
                        </div>
                      );
                    }
                    if (isDualMode) {
                      if (onsiteSatisfied && wfhSatisfied) {
                        return (
                          <div className="mt-2.5 p-2 rounded-xl bg-emerald-500/30 border border-emerald-300/40 text-xs font-bold text-emerald-100 flex items-center gap-2">
                            <CheckCircle2 size={15} className="text-emerald-300 shrink-0" />
                            <span>Present Criteria Met! Both On-Site ({onsiteMin}h) and WFH ({wfhMin}h) requirements satisfied.</span>
                          </div>
                        );
                      }
                      if (onsiteSatisfied && !wfhSatisfied) {
                        const remM = Math.ceil((wfhSecsReq - wfhSeconds) / 60);
                        const remH = Math.floor(remM / 60);
                        const remMins = remM % 60;
                        return (
                          <div className="mt-2.5 p-2 rounded-xl bg-amber-500/25 border border-amber-300/40 text-xs font-bold text-amber-100 flex items-center gap-2">
                            <Clock size={15} className="text-amber-200 shrink-0" />
                            <span>On-Site satisfied! Complete {remH > 0 ? `${remH}h ` : ''}{remMins}m more in WFH mode to qualify as Present.</span>
                          </div>
                        );
                      }
                      if (!onsiteSatisfied && wfhSatisfied) {
                        const remM = Math.ceil((onsiteSecsReq - onsiteSeconds) / 60);
                        const remH = Math.floor(remM / 60);
                        const remMins = remM % 60;
                        return (
                          <div className="mt-2.5 p-2 rounded-xl bg-amber-500/25 border border-amber-300/40 text-xs font-bold text-amber-100 flex items-center gap-2">
                            <Clock size={15} className="text-amber-200 shrink-0" />
                            <span>WFH satisfied! Complete {remH > 0 ? `${remH}h ` : ''}{remMins}m more in On-Site mode to qualify as Present.</span>
                          </div>
                        );
                      }
                      return (
                        <div className="mt-2.5 p-2 rounded-xl bg-amber-500/25 border border-amber-300/40 text-xs font-bold text-amber-100 flex items-center gap-2">
                          <Clock size={15} className="text-amber-200 shrink-0" />
                          <span>Dual Workload Active: Complete both On-Site (Min {onsiteMin}h) and WFH (Min {wfhMin}h) to qualify as Present.</span>
                        </div>
                      );
                    }

                    const reqHours = Number(checkInAccess.minHours || checkInAccess.workHours || 3);
                    const maxHours = Number(checkInAccess.maxHours || 10);
                    const minSecs = reqHours * 3600;
                    const maxSecs = maxHours * 3600;

                    if (sessionSeconds > maxSecs) {
                      return (
                        <div className="mt-2.5 p-2 rounded-xl bg-rose-500/30 border border-rose-300/40 text-xs font-bold text-rose-100 flex items-center gap-2">
                          <AlertTriangle size={15} className="text-rose-300 shrink-0" />
                          <span>Session exceeded {maxHours}h max limit! Marked as Invalid overtime. Check out now.</span>
                        </div>
                      );
                    }
                    if (sessionSeconds >= minSecs) {
                      return (
                        <div className="mt-2.5 p-2 rounded-xl bg-emerald-500/30 border border-emerald-300/40 text-xs font-bold text-emerald-100 flex items-center gap-2">
                          <CheckCircle2 size={15} className="text-emerald-300 shrink-0" />
                          <span>Present Criteria Met for {effectiveMode === 'wfh' ? 'WFH' : 'On-Site'}! You have logged {Math.floor(sessionSeconds / 3600)}h {Math.floor((sessionSeconds % 3600) / 60)}m.</span>
                        </div>
                      );
                    }
                    const remSecs = Math.max(0, minSecs - sessionSeconds);
                    const remH = Math.floor(remSecs / 3600);
                    const remM = Math.ceil((remSecs % 3600) / 60);
                    return (
                      <div className="mt-2.5 p-2 rounded-xl bg-amber-500/25 border border-amber-300/40 text-xs font-bold text-amber-100 flex items-center gap-2">
                        <Clock size={15} className="text-amber-200 shrink-0" />
                        <span>{remH > 0 ? `${remH}h ` : ''}{remM}m more needed to qualify as Present in {effectiveMode === 'wfh' ? 'WFH' : 'On-Site'} mode (Min {reqHours}h required).</span>
                      </div>
                    );
                  })()}
                </div>
              );
            })() : attendanceLimits?.manualOverride && attendanceLimits?.status === 'Present' ? (
              <div className="relative z-10 bg-emerald-500/25 backdrop-blur-md rounded-2xl p-3 mb-3 border border-emerald-300/40 text-white flex items-center justify-between gap-3 shadow-inner">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-emerald-500/30 border border-emerald-300/40 flex items-center justify-center text-emerald-200 shrink-0">
                    <CheckCircle2 size={15} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-emerald-100 leading-tight">
                      Attendance Marked Present by Mentor
                    </p>
                    <p className="text-[11px] text-emerald-100/80 truncate mt-0.5">
                      Today&apos;s attendance status has been manually approved as Present.
                    </p>
                  </div>
                </div>
                <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full bg-emerald-500/35 border border-emerald-300/40 text-emerald-100 shrink-0">
                  Present
                </span>
              </div>
            ) : checkInAccess?.holidayExempt ? (
              <div className="relative z-10 bg-purple-500/20 backdrop-blur-md rounded-2xl p-3 mb-3 border border-purple-300/35 text-white flex items-center justify-between gap-3 shadow-inner">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-purple-400/25 border border-purple-300/40 flex items-center justify-center text-purple-100 shrink-0">
                    <Sparkles size={15} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-white leading-tight">
                      {checkInAccess.holidayReason || 'Holiday Today (Cluster B Preference)'}
                    </p>
                    <p className="text-[11px] text-purple-100/80 truncate mt-0.5">
                      0 Check-In hours required today under your approved exclusion settings.
                    </p>
                  </div>
                </div>
                <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full bg-purple-500/35 border border-purple-200/40 text-white shrink-0">
                  Holiday
                </span>
              </div>
            ) : (
              <div className="relative z-10 bg-black/20 backdrop-blur-md rounded-2xl p-3 mb-3 border border-white/15 text-white flex items-center justify-between gap-3 shadow-inner">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center text-white/80 shrink-0">
                    {checkInAccess?.dailyWorkload?.autoWfhEnabled && !checkInAccess?.dailyWorkload?.autoWfhGranted ? <Clock size={15} className="text-sky-300" /> : <Lock size={15} />}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-white leading-tight">
                      {checkInAccess?.dailyWorkload?.autoWfhEnabled && !checkInAccess?.dailyWorkload?.autoWfhGranted
                        ? `WFH Check-In Auto-Unlocks @ ${format12HourTime(checkInAccess.dailyWorkload.autoWfhTime || '19:00')} IST`
                        : 'Check-In Access Not Granted Today'}
                    </p>
                    <p className="text-[11px] text-white/70 truncate mt-0.5">
                      {checkInAccess?.dailyWorkload?.autoWfhEnabled && !checkInAccess?.dailyWorkload?.autoWfhGranted
                        ? 'Your Work From Home check-in will open automatically at the scheduled time.'
                        : isSundayHomeSpecial
                        ? 'Sunday Special runs in WFH mode only (no mobile submission required).'
                        : 'Please contact your mentor to authorize attendance.'}
                    </p>
                  </div>
                </div>
                <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full bg-white/15 border border-white/20 text-white/80 shrink-0">
                  {checkInAccess?.dailyWorkload?.autoWfhEnabled && !checkInAccess?.dailyWorkload?.autoWfhGranted ? 'Scheduled' : 'No Access'}
                </span>
              </div>
            )}

            {/* Check-In Access Not Granted Banner */}

            {/* Daily Mobile Collection Gate Status (On-Site Only — never shown for WFH or Sundays) */}
            {checkInAccess?.mobileCollection?.enforced &&
              !isAnySpecialDay &&
              (sessionActive ? currentAccessType : checkInAccess?.accessType) !== 'wfh' &&
              (() => {
              const mc = checkInAccess.mobileCollection;
              const isCleared = mc.status === 'deposited' || mc.status === 'not_brought_approved' || Boolean(mc.initialCheckInGranted) || (mc.depositCount || 0) >= 1;
              const needsRedepositAction = mc.status === 'released_for_break';
              return (
                <div className={`relative z-10 rounded-2xl p-3 mb-3 border backdrop-blur-md flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-white ${
                  mc.status === 'deposited' || mc.status === 'not_brought_approved'
                    ? 'bg-emerald-500/20 border-emerald-300/40'
                    : needsRedepositAction
                    ? 'bg-indigo-500/25 border-indigo-300/40'
                    : 'bg-amber-500/20 border-amber-300/40'
                }`}>
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                      mc.status === 'deposited' || mc.status === 'not_brought_approved'
                        ? 'bg-emerald-400/30 text-emerald-100'
                        : needsRedepositAction
                        ? 'bg-indigo-400/30 text-indigo-100'
                        : 'bg-amber-400/30 text-amber-100'
                    }`}>
                      <Smartphone size={16} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold leading-tight">
                        Daily Mobile Collection:{' '}
                        {mc.status === 'deposited'
                          ? (mc.depositCount > 1 ? `Re-Deposited (Round #${mc.depositCount})` : 'Deposited (Confirmed)')
                          : mc.status === 'not_brought_approved'
                          ? 'Mobile Not Brought (Admin Approved)'
                          : mc.status === 'released_for_break'
                          ? 'Released for Lunch (Scan & Re-Deposit After Break)'
                          : mc.status === 'awaiting_deposit'
                          ? (isCleared ? 'Re-Deposit Scanned — Drop at Bench (Workload Continues)' : 'Awaiting Front-Bench Confirmation')
                          : mc.status === 'not_brought_pending'
                          ? 'Mobile Not Brought (Admin Pending)'
                          : mc.status === 'not_brought_rejected'
                          ? 'Not Brought Rejected (Scan QR)'
                          : 'QR Scan & Deposit Required'}
                      </p>
                      <p className="text-[11px] text-white/80 truncate mt-0.5">
                        {mc.message || (isCleared ? 'Physical submission verified.' : 'Scan classroom QR & hand over mobile at front bench.')}
                      </p>
                    </div>
                  </div>
                      {(!isCleared || needsRedepositAction) && (
                        <Link
                          to="/student/mobile-collection"
                          className="px-3 py-1.5 rounded-xl bg-white text-slate-900 hover:bg-amber-50 text-[11px] font-black flex items-center gap-1.5 shrink-0 shadow-sm"
                        >
                          <Smartphone size={13} /> {needsRedepositAction ? 'View Re-Deposit Status' : 'Mobile Status'}
                        </Link>
                      )}
                </div>
              );
            })()}

            {(() => {
              const isSundayWfhOnly = isAnySpecialDay;
              const displayMode = sessionActive
                ? currentAccessType
                : (checkInAccess?.accessType || (isSundayWfhOnly ? 'wfh' : currentAccessType));
              const showMobileHold = !isSundayWfhOnly && (sessionOnHold || checkInAccess?.mobileCollection?.checkInOnHold) && displayMode !== 'wfh';
              const showMobileBlock = !isSundayWfhOnly && Boolean(checkInAccess?.mobileCollection?.checkInBlocked);
              // Manual Check-In & Check-Out are disabled for On-Site students (automated via ID card barcode scan / Mentor lock).
              // WFH, Sunday Special, and Festival Special check-in logic remains strictly untouched!
              const isManualAllowed = isSundayWfhOnly || displayMode === 'wfh';
              return (
                <div className={`relative z-10 flex items-center justify-between mt-auto pt-3 border-t ${
                  themeColor === 'Emerald' ? 'border-emerald-400/30' : 'border-primary-400/30'
                }`}>
                  <div>
                    <p className={`text-xs mb-1 flex items-center gap-1.5 ${themeColor === 'Emerald' ? 'text-emerald-100' : 'text-primary-100'}`}>
                      {displayMode === 'wfh' ? <Home size={12} className="shrink-0 text-sky-200" /> : <Building2 size={12} className="shrink-0 text-emerald-200" />}
                      <span>
                        {showMobileHold
                          ? 'Timer Paused (Check-In On Hold)'
                          : isSundayWfhOnly
                          ? 'Active Timer (WFH • Sunday Special)'
                          : `Active Timer (${displayMode === 'wfh' ? 'WFH' : 'On-Site'})`}
                      </span>
                    </p>
                    <p className="font-mono font-bold text-2xl">{formatTime(sessionSeconds)}</p>
                  </div>
                  <div>
                    {sessionActive ? (
                      isManualAllowed ? (
                        <button 
                          onClick={() => endSession()} 
                          disabled={isCheckingIn}
                          className={`bg-rose-500 hover:bg-rose-600 text-white px-8 py-3 rounded-xl text-base font-black transition-all shadow-lg shadow-rose-500/40 flex items-center gap-2 cursor-pointer ${isCheckingIn ? 'opacity-70 cursor-not-allowed' : 'hover:shadow-xl hover:-translate-y-1 active:translate-y-0.5'}`}
                        >
                          {isCheckingIn ? <Loader2 size={16} className="animate-spin" /> : <Square size={16} fill="currentColor" />} 
                          Check Out
                        </button>
                      ) : (
                        <button
                          disabled
                          title="On-Site Check-Out is automatic when your mobile is unlocked at the Mentor Desk"
                          className="bg-white/20 text-white/90 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold flex items-center gap-2 border border-white/25 cursor-not-allowed shadow-inner"
                        >
                          <Lock size={14} className="text-emerald-200 shrink-0" />
                          Auto Check-In Active
                        </button>
                      )
                    ) : showMobileHold ? (
                      <div className="flex flex-col items-end">
                        <span className="text-[11px] font-bold text-amber-200 mb-1.5 max-w-[260px] text-right">
                          {sessionHoldReason || checkInAccess?.mobileCollection?.checkInHoldReason || 'Mobile unlocked — Check-In paused until you scan your ID card at the desk.'}
                        </span>
                        <button
                          disabled
                          className="bg-amber-400/25 text-amber-100 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-black flex items-center gap-2 border border-amber-300/40 cursor-not-allowed shadow-inner"
                        >
                          <Smartphone size={15} />
                          Paused • Scan ID Card to Resume
                        </button>
                      </div>
                    ) : checkInAccess?.tempAccess?.active && checkInAccess?.tempAccess?.withoutCheckIn ? (
                      <div className="flex flex-col items-end">
                        <span className="text-[11px] font-bold text-sky-100 mb-1.5 max-w-[240px] text-right">
                          {checkInAccess.tempAccess.reason || `Temporary panel access granted for ${checkInAccess.tempAccess.dateStr}`}
                        </span>
                        <span className="bg-sky-500/30 text-white px-5 py-2.5 rounded-xl text-xs font-black flex items-center gap-2 border border-sky-200/40 shadow-sm">
                          <ShieldCheck size={15} />
                          Temp Access Today (No Check-In)
                        </span>
                      </div>
                    ) : activeLeaveStatus?.isOnLeave ? (
                      <div className="flex flex-col items-end">
                        <span className="text-xs font-bold text-amber-200 mb-2 max-w-[180px] text-right">
                          {activeLeaveStatus.message}
                        </span>
                        <button 
                          disabled
                          className="bg-white/50 text-slate-800/50 px-8 py-3 rounded-xl text-base font-black flex items-center gap-2 cursor-not-allowed"
                        >
                          <Calendar size={16} /> 
                          On Leave
                        </button>
                      </div>
                    ) : !isManualAllowed ? (
                      <div className="flex flex-col items-end">
                        <span className="text-[11px] font-bold text-white/80 mb-1 max-w-[260px] text-right">
                          Manual Check-In / Check-Out disabled for On-Site.
                        </span>
                        <button
                          disabled
                          title="Scan your ID card barcode at the Mentor Desk to start Check-In automatically"
                          className="bg-white/20 text-white/85 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-black flex items-center gap-2 border border-white/25 cursor-not-allowed shadow-inner"
                        >
                          <Lock size={14} className="shrink-0" />
                          Auto via ID Card Scan
                        </button>
                      </div>
                    ) : !checkInAccess.hasAccess ? (
                      showMobileBlock ? (
                        <Link
                          to="/student/mobile-collection"
                          className="bg-amber-400 hover:bg-amber-300 text-slate-950 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-black flex items-center gap-2 shadow-lg transition-all"
                        >
                          <QrCode size={15} />
                          {checkInAccess.mobileCollection.status === 'awaiting_deposit'
                            ? 'Awaiting Front-Bench Confirm'
                            : checkInAccess.mobileCollection.status === 'not_brought_pending'
                            ? 'Awaiting Admin Approval'
                            : 'Submit your mobile from the SR Mobile App.'}
                        </Link>
                      ) : (
                        <button 
                          disabled
                          className="bg-white/20 hover:bg-white/20 text-white/70 px-6 py-2.5 rounded-xl text-sm font-bold flex items-center gap-2 border border-white/15 cursor-not-allowed shadow-inner"
                        >
                          <Lock size={15} /> 
                          Check-In Locked
                        </button>
                      )
                    ) : showMobileBlock ? (
                      <Link
                        to="/student/mobile-collection"
                        className="bg-amber-400 hover:bg-amber-300 text-slate-950 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-black flex items-center gap-2 shadow-lg transition-all"
                      >
                        <Smartphone size={15} />
                        {checkInAccess.mobileCollection.status === 'awaiting_deposit'
                          ? 'Confirm Mobile at Bench'
                          : checkInAccess.mobileCollection.status === 'not_brought_pending'
                          ? 'Admin Approval Pending'
                          : 'Submit Mobile to Check In'}
                      </Link>
                    ) : (
                      <button 
                        onClick={() => startSession()} 
                        disabled={isCheckingIn}
                        className={`px-7 py-3 rounded-xl text-base font-black transition-all flex items-center gap-2 cursor-pointer ${
                          isFestivalHomeSpecial
                            ? 'festival-shine-pill bg-gradient-to-r from-purple-600 via-fuchsia-500 to-amber-400 hover:brightness-105 text-white border border-amber-200/90 shadow-lg shadow-purple-500/40'
                            : isSundayWfhOnly
                            ? 'sunday-shine-pill bg-gradient-to-r from-amber-400 via-yellow-300 to-orange-400 hover:brightness-105 text-slate-950 border border-yellow-200 shadow-lg shadow-amber-500/40'
                            : themeColor === 'Emerald'
                            ? 'bg-white text-emerald-600 hover:bg-emerald-50 shadow-lg shadow-black/10'
                            : 'bg-white text-theme-primary hover:bg-primary-50 shadow-lg shadow-black/10'
                        } ${isCheckingIn ? 'opacity-70 cursor-not-allowed' : 'hover:shadow-xl hover:-translate-y-1 active:translate-y-0.5'}`}
                      >
                        {isCheckingIn ? <Loader2 size={16} className="animate-spin" /> : isSundayWfhOnly ? <Sparkles size={16} /> : <Play size={16} fill="currentColor" />} 
                        {isFestivalHomeSpecial ? 'Festival 3 X Bonus' : isSundayWfhOnly ? 'Sunday 2 X Bonus' : `Check In ${displayMode === 'wfh' ? '(WFH)' : ''}`}
                      </button>
                )}
              </div>
            </div>
              );
            })()}
          </div>
        </div>
      </div>

      {/* Row 2: Performance Insights (4) + Mock Drives (4) + Attendance (4) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch mb-6">
        
        {/* Performance Insights */}
        <Link
          to="/student/grades"
          className={`lg:col-span-4 p-6 rounded-3xl border-t border-white/40 border-b-[3px] border-black/20 flex flex-col justify-between hover:-translate-y-1 active:translate-y-1 active:border-b-0 transition-all cursor-pointer block relative overflow-hidden group text-white ${
            useEmeraldCards
              ? 'bg-gradient-to-br from-indigo-500 to-blue-600 shadow-lg shadow-indigo-500/40'
              : 'bg-gradient-to-br from-primary-500 to-theme-accent shadow-lg shadow-theme-primary/40'
          }`}
          style={
            isChristmasActive
              ? { background: 'linear-gradient(145deg, rgba(15,23,42,0.9) 0%, rgba(15,23,42,0.82) 65%, rgba(127,29,29,0.34) 100%)', borderColor: 'rgba(255,255,255,0.14)', boxShadow: 'inset 0 1.5px 0 rgba(255,255,255,0.2), 0 12px 28px -10px rgba(0,0,0,0.55)' }
              : isGlobalFestivalTheme
                ? { background: 'linear-gradient(135deg, #0f172a 0%, var(--color-theme-primary) 120%)' }
                : undefined
          }
        >
          <div className="absolute top-0 right-0 w-32 h-32 bg-white/10 rounded-full blur-3xl pointer-events-none"></div>
          
          <div className="relative z-10 flex flex-col h-full justify-between">
            <h3 className="text-sm font-extrabold text-white mb-4 uppercase tracking-wider drop-shadow-sm">Performance Insights</h3>
            
            <div className="flex-1 flex flex-col justify-center gap-3">
              <div className="bg-white/10 p-4 rounded-2xl border border-white/20 shadow-inner">
                <div className="flex justify-between items-center">
                  <div>
                    <span className={`font-bold text-[10px] uppercase tracking-wide ${themeColor === 'Emerald' ? 'text-indigo-100' : 'text-primary-100'}`}>Average Score</span>
                    <div className="text-2xl font-black text-white leading-none mt-1 drop-shadow-md">
                      {analytics?.averageScore || 0}%
                    </div>
                  </div>
                  <div className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center text-white shadow-[inset_0_2px_3px_rgba(255,255,255,0.4)]">
                    <Target size={16} />
                  </div>
                </div>
              </div>
              
              <div className="grid grid-cols-2 gap-3 w-full">
                <div className="bg-white/10 p-3 rounded-2xl border border-white/20 shadow-inner flex flex-col items-center justify-center text-center">
                  <div className="w-8 h-8 rounded-full flex items-center justify-center mb-1 bg-white/20 text-white">
                    {analytics?.performanceTrend === 'Improving' ? <TrendingUp size={16} strokeWidth={3} /> : <TrendingDown size={16} strokeWidth={3} />}
                  </div>
                  <span className={`text-[9px] font-bold uppercase tracking-wider mb-0.5 ${themeColor === 'Emerald' ? 'text-indigo-100' : 'text-primary-100'}`}>Trend</span>
                  <span className="text-xs font-black text-white drop-shadow-sm">{analytics?.performanceTrend || 'N/A'}</span>
                </div>
                
                <div className="bg-white/10 p-3 rounded-2xl border border-white/20 shadow-inner flex flex-col items-center justify-center text-center">
                  <div className="w-8 h-8 rounded-full flex items-center justify-center mb-1 bg-white/20 text-white">
                    <Award size={16} strokeWidth={3} />
                  </div>
                  <span className={`text-[9px] font-bold uppercase tracking-wider mb-0.5 ${themeColor === 'Emerald' ? 'text-indigo-100' : 'text-primary-100'}`}>Grades</span>
                  <span className="text-xs font-black text-white drop-shadow-sm">{analytics?.totalGradesReceived || 0} Total</span>
                </div>
              </div>
            </div>

            <div className="mt-3 flex items-center justify-between bg-black/10 rounded-xl p-2.5 backdrop-blur-sm border border-white/10 group-hover:bg-black/20 transition-colors">
              <span className={`text-[10px] font-bold ${themeColor === 'Emerald' ? 'text-indigo-100' : 'text-primary-100'}`}>View Academic Reports</span>
              <ChevronRight size={14} />
            </div>
          </div>
        </Link>

        {/* Mock Drives Widget */}
        {(() => {
          const validMockScores = mockScores.filter(s => s.mockDriveId);
          const latestMock = validMockScores[0];
          const rawMockPct = Number(latestMock?.percentage || 0);
          const maxMockM = Number(latestMock?.mockDriveId?.maxMarks || 0);
          const computedMockPct = maxMockM > 0 ? ((Number(latestMock?.totalMarks || 0) / maxMockM) * 100) : 0;
          const latestMockPct = latestMock
            ? Math.round(
                (rawMockPct > 1 || (rawMockPct > 0 && computedMockPct <= 2))
                  ? rawMockPct
                  : (computedMockPct > 0 ? computedMockPct : rawMockPct)
              )
            : 0;
          return (
            <Link
              to="/student/grades?tab=mockDrives"
              className={`lg:col-span-4 p-6 rounded-3xl border-t border-white/40 border-b-[3px] border-black/20 flex flex-col justify-between hover:-translate-y-1 active:translate-y-1 active:border-b-0 transition-all cursor-pointer block relative overflow-hidden group text-white ${
                useEmeraldCards
                  ? 'bg-gradient-to-br from-emerald-500 to-teal-600 shadow-lg shadow-teal-500/40'
                  : 'bg-gradient-to-br from-primary-400 to-theme-accent/95 shadow-lg shadow-theme-primary/40'
              }`}
              style={
                isChristmasActive
                  ? { background: 'linear-gradient(145deg, rgba(15,23,42,0.9) 0%, rgba(15,23,42,0.82) 65%, rgba(6,78,59,0.34) 100%)', borderColor: 'rgba(255,255,255,0.14)', boxShadow: 'inset 0 1.5px 0 rgba(255,255,255,0.2), 0 12px 28px -10px rgba(0,0,0,0.55)' }
                  : isGlobalFestivalTheme
                    ? { background: 'linear-gradient(135deg, var(--color-theme-accent) 0%, #0f172a 130%)' }
                    : undefined
              }
            >
              <div className="absolute top-0 right-0 w-32 h-32 bg-white/20 rounded-full blur-2xl -mr-10 -mt-10 pointer-events-none"></div>
              <div className="absolute bottom-0 left-0 w-24 h-24 bg-black/10 rounded-full blur-xl -ml-8 -mb-8 pointer-events-none"></div>

              <div className="relative z-10 flex flex-col h-full justify-between">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-white/20 rounded-xl flex items-center justify-center backdrop-blur-sm group-hover:scale-110 transition-transform shadow-inner">
                      <Briefcase size={20} className={themeColor === 'Emerald' ? 'text-teal-100' : 'text-primary-100'} />
                    </div>
                    <h3 className="text-sm font-extrabold text-white uppercase tracking-wider drop-shadow-sm">Mock Drives</h3>
                  </div>
                  <span className={`text-[10px] font-bold bg-white/10 px-2 py-1 rounded-full border border-white/20 ${themeColor === 'Emerald' ? 'text-teal-100' : 'text-primary-100'}`}>{validMockScores.length} Drives</span>
                </div>

                {validMockScores.length > 0 ? (
                  <div className="flex-1 flex flex-col justify-center items-center gap-2">
                    <div className="bg-white/15 px-4 py-2 rounded-2xl border border-white/20 shadow-inner text-center w-full max-w-[200px]">
                      <span className="text-[10px] font-extrabold uppercase tracking-widest text-teal-100 block">Latest Performance</span>
                      <span className="text-3xl font-black text-white leading-none mt-1 inline-block drop-shadow-md">
                        {latestMockPct}%
                      </span>
                    </div>
                    <div className="w-full text-center mt-2">
                      <p className="text-xs font-bold truncate px-2 max-w-[220px] mx-auto text-white">{latestMock?.mockDriveId?.title}</p>
                      <p className={`text-[10px] uppercase font-bold tracking-wider mt-1 ${themeColor === 'Emerald' ? 'text-teal-100' : 'text-primary-100'}`}>
                        Grade: {latestMock?.attended ? latestMock?.grade : 'ABSENT'}
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="flex-1 flex flex-col items-center justify-center py-4">
                    <p className="text-sm font-bold text-white drop-shadow-sm">No Mock Drives yet</p>
                    <p className={`text-[10px] font-medium text-center mt-1 max-w-[180px] ${themeColor === 'Emerald' ? 'text-teal-100' : 'text-primary-100'}`}>Mock placement reports will show up here</p>
                  </div>
                )}

                <div className="mt-3 flex items-center justify-between bg-black/10 rounded-xl p-2.5 backdrop-blur-sm border border-white/10 group-hover:bg-black/20 transition-colors">
                  <span className={`text-[10px] font-bold ${themeColor === 'Emerald' ? 'text-teal-100' : 'text-primary-100'}`}>View Details</span>
                  <ChevronRight size={14} />
                </div>
              </div>
            </Link>
          );
        })()}

        {/* Attendance Widget */}
        <Link
          to="/attendance-tracker"
          className={`lg:col-span-4 p-6 rounded-3xl border-t border-white/40 border-b-[3px] border-black/20 flex flex-col hover:-translate-y-1 active:translate-y-1 active:border-b-0 transition-all cursor-pointer block relative overflow-hidden group text-white ${
            useEmeraldCards
              ? 'bg-gradient-to-br from-violet-500 to-purple-700 shadow-lg shadow-purple-500/40'
              : 'bg-gradient-to-br from-primary-500 to-theme-accent shadow-lg shadow-theme-primary/40'
          }`}
          style={
            isChristmasActive
              ? { background: 'linear-gradient(145deg, rgba(15,23,42,0.9) 0%, rgba(28,10,16,0.75) 55%, rgba(6,30,24,0.78) 100%)', borderColor: 'rgba(255,255,255,0.14)', boxShadow: 'inset 0 1.5px 0 rgba(255,255,255,0.2), 0 12px 28px -10px rgba(0,0,0,0.55)' }
              : isGlobalFestivalTheme
                ? { background: 'linear-gradient(135deg, var(--color-theme-primary) 0%, var(--color-theme-accent) 125%)' }
                : undefined
          }
        >
          <div className="absolute top-0 right-0 w-32 h-32 bg-white/20 rounded-full blur-2xl -mr-10 -mt-10 pointer-events-none"></div>
          <div className="absolute bottom-0 left-0 w-24 h-24 bg-black/10 rounded-full blur-xl -ml-8 -mb-8 pointer-events-none"></div>

          <div className="relative z-10 flex flex-col h-full">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-white/20 rounded-xl flex items-center justify-center backdrop-blur-sm group-hover:scale-110 transition-transform shadow-inner">
                  <ClipboardCheck size={20} className={themeColor === 'Emerald' ? 'text-purple-100' : 'text-primary-100'} />
                </div>
                <h3 className="text-sm font-extrabold text-white uppercase tracking-wider drop-shadow-sm">Attendance</h3>
              </div>
              <span className={`text-[10px] font-bold bg-white/10 px-2 py-1 rounded-full border border-white/20 ${themeColor === 'Emerald' ? 'text-purple-100' : 'text-primary-100'}`}>{attendanceStats.total} Days</span>
            </div>

            {/* Circular % */}
            <div className="flex-1 flex flex-col items-center justify-center gap-4">
              <div className="relative w-28 h-28">
                <svg viewBox="0 0 36 36" className="w-full h-full -rotate-90">
                  <circle cx="18" cy="18" r="15.915" fill="none" stroke="rgba(255,255,255,0.15)" strokeWidth="3" />
                  <circle cx="18" cy="18" r="15.915" fill="none" stroke="white" strokeWidth="3" strokeDasharray={`${attendanceStats.percentage} ${100 - attendanceStats.percentage}`} strokeLinecap="round" className="transition-all duration-1000" style={{ filter: 'drop-shadow(0 0 6px rgba(255,255,255,0.6))' }} />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-2xl font-black text-white leading-none drop-shadow-md">{attendanceStats.percentage}%</span>
                  <span className={`text-[9px] font-bold uppercase tracking-widest mt-0.5 ${themeColor === 'Emerald' ? 'text-purple-100' : 'text-primary-100'}`}>Overall</span>
                </div>
              </div>

              {/* Status Breakdown */}
              <div className="grid grid-cols-3 gap-2 w-full">
                <div className="bg-white/10 rounded-xl p-2.5 text-center border border-white/10 group-hover:bg-white/15 transition-colors">
                  <p className="text-lg font-black text-white leading-none drop-shadow-sm">{attendanceStats.present}</p>
                  <p className="text-[9px] font-bold text-emerald-200 uppercase tracking-wider mt-1">Present</p>
                </div>
                <div className="bg-white/10 rounded-xl p-2.5 text-center border border-white/10 group-hover:bg-white/15 transition-colors">
                  <p className="text-lg font-black text-white leading-none drop-shadow-sm">{attendanceStats.absent}</p>
                  <p className="text-[9px] font-bold text-rose-200 uppercase tracking-wider mt-1">Absent</p>
                </div>
                <div className="bg-white/10 rounded-xl p-2.5 text-center border border-white/10 group-hover:bg-white/15 transition-colors">
                  <p className="text-lg font-black text-white leading-none drop-shadow-sm">{attendanceStats.leave}</p>
                  <p className="text-[9px] font-bold text-indigo-200 uppercase tracking-wider mt-1">Leave</p>
                </div>
              </div>
            </div>

            <div className="mt-3 flex items-center justify-between bg-black/10 rounded-xl p-2.5 backdrop-blur-sm border border-white/10 group-hover:bg-black/20 transition-colors">
              <span className={`text-[10px] font-bold ${themeColor === 'Emerald' ? 'text-purple-100' : 'text-primary-100'}`}>View Full Attendance</span>
              <ChevronRight size={14} />
            </div>
          </div>
        </Link>
      </div>

      {/* Row 3: Batches Overview (4), Batch Chat (4), Leave App (4) */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-stretch mb-6">
        <Link to="/student/my-batches" className={`md:col-span-6 lg:col-span-4 p-6 rounded-3xl border-t border-white/40 border-b-[3px] border-black/20 flex flex-col hover:-translate-y-1 active:translate-y-1 active:border-b-0 transition-all cursor-pointer block min-h-[250px] relative overflow-hidden group text-white ${
          themeColor === 'Emerald'
            ? 'bg-gradient-to-br from-blue-400 to-indigo-600 shadow-lg shadow-blue-500/40'
            : 'bg-gradient-to-br from-primary-400 to-theme-accent shadow-lg shadow-theme-primary/40'
        }`}>
          <div className="absolute top-0 left-0 w-32 h-32 bg-white/10 rounded-full blur-3xl pointer-events-none"></div>
          <div className="flex justify-between items-center mb-5 shrink-0 relative z-10">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-full bg-white/20 shadow-[inset_0_2px_4px_rgba(255,255,255,0.4)] flex items-center justify-center text-white">
                <Users size={16} />
              </div>
              <h3 className="text-sm font-extrabold text-white leading-none drop-shadow-sm">Batches</h3>
            </div>
            <span className={`text-[10px] font-bold bg-white/90 px-2 py-1 rounded-full shadow-sm ${themeColor === 'Emerald' ? 'text-blue-700' : 'text-theme-primary'}`}>{analytics?.myBatchesCount || 0} Joined</span>
          </div>
          
          <div className="flex-1 overflow-y-auto custom-scrollbar flex flex-col justify-center relative z-10">
            {analytics?.activeBatchesList && analytics.activeBatchesList.length > 0 ? (
              <div className="space-y-3">
                {analytics.activeBatchesList.map(b => (
                  <div key={b._id} className="bg-white/10 p-3.5 rounded-xl border border-white/20 flex items-center justify-between gap-2 group/item hover:bg-white/20 transition-colors shadow-inner">
                    <div className="flex items-center gap-2 min-w-0 flex-wrap">
                      <span className={`font-bold text-sm text-white transition-colors drop-shadow-sm truncate ${themeColor === 'Emerald' ? 'group-hover/item:text-blue-100' : 'group-hover/item:text-primary-100'}`}>{b.batchName}</span>
                      {b.clusterName && (
                        <ClusterBadge name={b.clusterName} color={b.clusterColor || 'indigo'} size="xs" />
                      )}
                    </div>
                    <span className="text-[10px] uppercase font-bold text-white bg-white/20 px-2 py-0.5 rounded shadow-sm shrink-0">{b.status}</span>
                  </div>
                ))}
              </div>
            ) : (
              <div className={`text-center py-4 text-xs font-medium bg-white/5 rounded-xl border border-dashed ${themeColor === 'Emerald' ? 'text-blue-100 border-white/20' : 'text-primary-100 border-white/20'}`}>No active batches</div>
            )}
          </div>
          <div className="mt-4 pt-3 border-t border-white/20 text-center relative z-10">
            <span className="text-[10px] font-extrabold text-white/80 group-hover:text-white uppercase tracking-widest transition-colors flex items-center justify-center gap-1 drop-shadow-sm">
              {analytics?.availableBatchesCount || 0} More Available to Join <ChevronRight size={12}/>
            </span>
          </div>
        </Link>

        {/* Batch Chat Bento */}
        <Link to="/student/chat" className={`md:col-span-6 lg:col-span-4 p-6 rounded-3xl border-t border-white/40 border-b-[3px] border-black/20 flex flex-col hover:-translate-y-1 active:translate-y-1 active:border-b-0 transition-all cursor-pointer block relative overflow-hidden min-h-[250px] group text-white ${
          themeColor === 'Emerald'
            ? 'bg-gradient-to-br from-pink-400 to-rose-600 shadow-lg shadow-pink-500/40'
            : 'bg-gradient-to-br from-primary-400 to-theme-accent shadow-lg shadow-theme-primary/40'
        }`}>
          <div className="absolute top-0 right-0 w-32 h-32 bg-white/20 rounded-full blur-3xl -mr-10 -mt-10 pointer-events-none"></div>
          <div className="flex items-center justify-between mb-5 relative z-10">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-full bg-white/25 shadow-[inset_0_2px_4px_rgba(255,255,255,0.4)] flex items-center justify-center text-white">
                <MessageCircle size={16} />
              </div>
              <h3 className="text-sm font-extrabold text-white leading-none drop-shadow-sm">Batch Chat</h3>
            </div>
            {analytics?.recentChats > 0 && <span className="flex h-2.5 w-2.5 relative"><span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75"></span><span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-white"></span></span>}
          </div>

          <div className="flex-1 space-y-3 relative z-10 flex flex-col justify-center">
            {analytics?.recentMessagesList && analytics.recentMessagesList.length > 0 ? (
              analytics.recentMessagesList.map(msg => (
                <div key={msg._id} className="bg-white/10 p-3 rounded-xl border border-white/20 shadow-inner flex items-start gap-3 hover:bg-white/20 transition-colors">
                  <div className={`w-8 h-8 rounded-full bg-white/90 flex items-center justify-center text-xs font-bold shrink-0 shadow-sm ${
                    themeColor === 'Emerald' ? 'text-pink-600' : 'text-theme-primary'
                  }`}>{msg.senderId?.name?.charAt(0) || '?'}</div>
                  <div className="flex-1 min-w-0">
                    <p className={`text-[10px] font-bold mb-0.5 ${themeColor === 'Emerald' ? 'text-pink-100' : 'text-primary-100'}`}>{msg.senderId?.name || 'User'}</p>
                    <p className="text-xs font-medium text-white truncate drop-shadow-sm">{msg.text}</p>
                  </div>
                </div>
              ))
            ) : (
              <div className={`text-center py-6 text-xs font-medium bg-white/5 rounded-xl border border-dashed ${themeColor === 'Emerald' ? 'text-pink-100 border-white/20' : 'text-primary-100 border-white/20'}`}>No recent messages</div>
            )}
          </div>
        </Link>

        {/* Leave Application Bento */}
        <Link to="/student/leaves" className={`md:col-span-12 lg:col-span-4 p-6 rounded-3xl border-t border-white/40 border-b-[3px] border-black/20 flex flex-col hover:-translate-y-1 active:translate-y-1 active:border-b-0 transition-all cursor-pointer block relative overflow-hidden min-h-[250px] group text-white ${
          themeColor === 'Emerald'
            ? 'bg-gradient-to-br from-teal-400 to-emerald-600 shadow-lg shadow-teal-500/40'
            : 'bg-gradient-to-br from-primary-400 to-theme-accent/90 shadow-lg shadow-theme-primary/40'
        }`}>
          <div className="absolute bottom-0 right-0 w-40 h-40 bg-white/20 rounded-full blur-3xl -mr-10 -mb-10 pointer-events-none"></div>
          <div className="flex items-center justify-between mb-5 relative z-10">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-full bg-white/25 shadow-[inset_0_2px_4px_rgba(255,255,255,0.4)] flex items-center justify-center text-white">
                <Calendar size={16} />
              </div>
              <h3 className="text-sm font-extrabold text-white leading-none drop-shadow-sm">Leave Requests</h3>
            </div>
            {analytics?.pendingLeavesCount > 0 && <span className={`bg-white/90 text-[10px] font-bold px-2 py-1 rounded-full shadow-sm ${themeColor === 'Emerald' ? 'text-teal-700' : 'text-theme-primary'}`}>{analytics.pendingLeavesCount} Pending</span>}
          </div>

          <div className="flex-1 flex flex-col justify-center relative z-10">
            {analytics?.latestLeave ? (
              <div className="bg-white/10 p-5 rounded-2xl border border-white/20 shadow-inner text-center group-hover:scale-[1.02] transition-transform">
                <p className={`text-[10px] font-bold uppercase tracking-widest mb-1.5 drop-shadow-sm ${themeColor === 'Emerald' ? 'text-teal-100' : 'text-primary-100'}`}>Latest Request</p>
                <p className="text-lg font-black text-white mb-1 drop-shadow-sm">
                  {analytics.latestLeave.leaveType === 'multiple_days' && analytics.latestLeave.endDate
                    ? `${analytics.latestLeave.startDate} to ${analytics.latestLeave.endDate}`
                    : analytics.latestLeave.leaveType === 'hours' && analytics.latestLeave.startDate
                      ? `${analytics.latestLeave.startDate}${analytics.latestLeave.startTime && analytics.latestLeave.endTime ? ` (${analytics.latestLeave.startTime} - ${analytics.latestLeave.endTime})` : ''}`
                      : (analytics.latestLeave.startDate || analytics.latestLeave.date)}
                </p>
                <p className="text-xs font-medium text-white/90 truncate px-4 mb-4">"{analytics.latestLeave.reason}"</p>
                <div className="flex justify-center">
                  <span className={`text-[10px] font-extrabold uppercase tracking-widest px-4 py-1.5 rounded-full shadow-sm ${
                    analytics.latestLeave.status === 'approved' 
                      ? (themeColor === 'Emerald' ? 'bg-white text-teal-600' : 'bg-white text-theme-primary') 
                      : analytics.latestLeave.status === 'rejected' 
                        ? 'bg-rose-500 text-white' 
                        : 'bg-white/30 text-white border border-white/40'
                  }`}>
                    {analytics.latestLeave.status}
                  </span>
                </div>
              </div>
            ) : (
               <div className="text-center bg-white/5 py-6 rounded-2xl border border-dashed border-white/20">
                 <div className="w-10 h-10 rounded-full bg-white/20 shadow-inner mx-auto flex items-center justify-center text-white mb-2"><Calendar size={16}/></div>
                 <p className="text-sm font-bold text-white drop-shadow-sm">Need a break?</p>
                 <p className={`text-xs font-medium mt-1 ${themeColor === 'Emerald' ? 'text-teal-100' : 'text-primary-100'}`}>Apply for leave here</p>
               </div>
            )}
          </div>
        </Link>
      </div>

      {/* Row 4: LeetCode Daily Challenge */}
      {activeLeetcode.length > 0 && (
        <div className="mb-6 grid grid-cols-1 lg:grid-cols-2 gap-6">
          {activeLeetcode.map(problem => {
            if (problem.isLocked) {
              return (
                <div key={problem._id} className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-700 to-slate-800 p-6 text-white border-t border-white/20 border-b-[3px] border-black/20 shadow-lg hover:-translate-y-0.5 active:translate-y-0 active:border-b-0 transition-all group">
                  <div className="absolute top-0 right-0 w-32 h-32 bg-white/5 rounded-full blur-3xl -mr-10 -mt-10 pointer-events-none"></div>
                  
                  <div className="relative z-10 flex flex-col h-full justify-between">
                    <div>
                      <div className="flex justify-between items-start mb-2">
                        <h3 className="font-bold text-lg text-slate-300 flex items-center gap-2 drop-shadow-sm">
                          <Lock size={20} className="text-slate-400" />
                          Upcoming Challenge
                        </h3>
                        <div className="bg-white/10 text-slate-300 text-[10px] font-bold px-2.5 py-1 rounded border border-white/10 flex items-center gap-1 shadow-inner uppercase tracking-wider">
                          Locked
                        </div>
                      </div>
                      <p className="text-slate-400 text-xs mb-4">This challenge is scheduled and locked.</p>
                      <span className="text-xl font-bold text-slate-400 flex items-center gap-2 mb-6 leading-tight">
                        <Lock size={20} className="text-slate-400" /> Scheduled Challenge
                      </span>
                    </div>
                    
                    <div className="bg-black/20 border border-white/10 shadow-inner rounded-xl p-3 flex items-center gap-3 text-slate-300 font-bold text-sm">
                      <Lock size={16} className="text-slate-400" />
                      Unlocks: {format12HourDateTime(problem.scheduledAt)}
                    </div>
                  </div>
                </div>
              );
            }

            // Calculate remaining times for reward cutoff & 24h close
            const now = new Date();
            const deadline = new Date(problem.deadline);
            const rewardDeadline = new Date(problem.rewardDeadline || problem.deadline);
            const hasSeparateRewardWindow = rewardDeadline.getTime() < deadline.getTime();
            const isRewardOpen = now <= rewardDeadline;
            const diffHours = Math.max(0, Math.floor((deadline - now) / (1000 * 60 * 60)));
            const diffMins = Math.max(0, Math.floor(((deadline - now) % (1000 * 60 * 60)) / (1000 * 60)));
            const rewHours = Math.max(0, Math.floor((rewardDeadline - now) / (1000 * 60 * 60)));
            const rewMins = Math.max(0, Math.floor(((rewardDeadline - now) % (1000 * 60 * 60)) / (1000 * 60)));

            return (
              <div key={problem._id} className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-orange-500 to-red-600 p-6 text-white border-t border-white/40 border-b-[3px] border-black/20 shadow-lg shadow-orange-500/40 hover:-translate-y-1 active:translate-y-1 active:border-b-0 transition-all group">
                <div className="absolute top-0 right-0 w-32 h-32 bg-white/20 rounded-full blur-3xl -mr-10 -mt-10 pointer-events-none"></div>
                
                <div className="relative z-10 flex flex-col h-full justify-between">
                  <div>
                    <div className="flex justify-between items-start gap-2 mb-2">
                      <h3 className="font-bold text-lg text-white flex items-center gap-2 flex-wrap drop-shadow-sm">
                        <svg className="text-white drop-shadow-sm" xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/></svg>
                        Daily LeetCode Challenge
                        {(problem.clusterId?.name || problem.clusterNameSnapshot) && (
                          <ClusterBadge
                            name={problem.clusterId?.name || problem.clusterNameSnapshot}
                            color={problem.clusterId?.color || 'indigo'}
                            size="xs"
                          />
                        )}
                        {problem.isOptionalForStudent && (
                          <span className="bg-emerald-400/25 text-emerald-100 border border-emerald-200/40 text-[10px] px-2 py-0.5 rounded-full font-extrabold uppercase tracking-wider">
                            Optional (Streak Safe)
                          </span>
                        )}
                      </h3>
                      {!problem.isSubmitted && (
                        <div className="flex flex-col items-end gap-1 shrink-0">
                          {hasSeparateRewardWindow && (
                            <div className={`text-[11px] font-bold px-2 py-0.5 rounded border flex items-center gap-1 ${
                              isRewardOpen
                                ? 'bg-amber-300/25 text-amber-100 border-amber-200/40'
                                : 'bg-black/25 text-white/75 border-white/20'
                            }`}>
                              <Clock size={11} />
                              {isRewardOpen
                                ? `Coins & XP: ${rewHours}h ${rewMins}m`
                                : 'Coins & XP Ended'}
                            </div>
                          )}
                          <div className="bg-white/20 text-white text-xs font-bold px-2 py-1 rounded border border-white/30 flex items-center gap-1 shadow-[inset_0_1px_2px_rgba(255,255,255,0.4)]">
                            <Clock size={12} /> Streak Close: {diffHours}h {diffMins}m
                          </div>
                        </div>
                      )}
                    </div>
                    <p className="text-orange-100 text-sm mb-4 drop-shadow-sm">
                      {hasSeparateRewardWindow && !isRewardOpen && !problem.isSubmitted
                        ? 'Coins & XP window ended — submit before 24h close to keep your streak!'
                        : "Complete today's problem on time for +40 coins, +100 XP & streak!"}
                    </p>
                    <a href={problem.problemLink} target="_blank" rel="noreferrer" className="text-xl font-bold text-white hover:text-orange-200 transition-colors hover:underline mb-6 block drop-shadow-sm">
                      {problem.title}
                    </a>
                  </div>
                  
                  {problem.isSubmitted ? (
                    <div className="bg-white/20 border border-white/30 shadow-inner rounded-xl p-3 flex items-center gap-3 text-white font-bold">
                      <CheckCircle size={20} />
                      {problem.rewardEligible === false
                        ? 'Submitted! Streak Maintained (after Coins & XP cutoff).'
                        : 'Challenge Completed! Streak & Rewards Maintained.'}
                    </div>
                  ) : (
                    <div className="flex gap-3 items-center">
                      <input 
                        type="url" 
                        placeholder="Paste your solution link here..." 
                        className="flex-1 bg-black/20 border border-black/30 rounded-xl px-4 py-2.5 text-sm text-white placeholder-white/50 focus:outline-none focus:border-white/50 focus:ring-1 focus:ring-white/50 transition-all shadow-inner"
                        value={leetcodeLinks[problem._id] || ''}
                        onChange={(e) => setLeetcodeLinks({ ...leetcodeLinks, [problem._id]: e.target.value })}
                      />
                      <button 
                        onClick={() => handleLeetcodeSubmit(problem._id)}
                        disabled={submittingLeetcode}
                        className="bg-white text-orange-600 hover:bg-orange-50 px-4 py-2.5 rounded-xl text-sm font-bold transition-all shadow-lg hover:-translate-y-0.5 active:translate-y-0.5"
                      >
                        {submittingLeetcode ? '...' : 'Submit'}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Row 5: Scores for the last 6 tasks & Recent Activities */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        
        {/* Bottom Left: Smooth Area Chart for Grades */}
        <div className={`lg:col-span-5 p-6 rounded-3xl border-t border-white/40 border-b-[3px] border-black/20 flex flex-col min-h-[350px] text-white hover:-translate-y-1 active:translate-y-1 active:border-b-0 transition-all block relative overflow-hidden group ${
          themeColor === 'Emerald'
            ? 'bg-gradient-to-br from-cyan-400 to-blue-500 shadow-lg shadow-blue-500/40'
            : 'bg-gradient-to-br from-primary-400 to-theme-accent shadow-lg shadow-theme-primary/40'
        }`}>
          <div className="absolute top-0 left-0 w-48 h-48 bg-white/20 rounded-full blur-3xl pointer-events-none -ml-10 -mt-10"></div>
          <div className="flex justify-between items-center mb-6 relative z-10">
            <h3 className="text-sm font-extrabold text-white drop-shadow-sm">Score History</h3>
            <button className={`text-xs font-bold bg-white px-3 py-1.5 rounded-full transition-colors shadow-sm ${
              themeColor === 'Emerald' ? 'text-blue-600 hover:bg-blue-50' : 'text-theme-primary hover:bg-primary-50'
            }`}>
              View All
            </button>
          </div>
          
          {processedChartData && processedChartData.length > 0 ? (
            <div className="flex-1 w-full mt-2 relative z-10">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={processedChartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="colorScore" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#ffffff" stopOpacity={0.5}/>
                      <stop offset="95%" stopColor="#ffffff" stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: themeColor === 'Emerald' ? '#e0f2fe' : 'rgba(255, 255, 255, 0.7)' }} dy={10} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: themeColor === 'Emerald' ? '#e0f2fe' : 'rgba(255, 255, 255, 0.7)' }} domain={[0, 100]} />
                  <Tooltip 
                    contentStyle={{ borderRadius: '12px', border: '1px solid rgba(255,255,255,0.2)', backgroundColor: 'rgba(255,255,255,0.9)', backdropFilter: 'blur(8px)', padding: '12px', color: '#0f172a' }}
                    itemStyle={{ color: '#0f172a', fontWeight: 'bold' }}
                    formatter={(value, _name, item) => {
                      const marks = item?.payload?.marksObtained;
                      const max = item?.payload?.max;
                      return max !== undefined && marks !== undefined
                        ? [`${value}% (${marks}/${max})`, 'Score']
                        : [`${value}%`, 'Score'];
                    }}
                  />
                  <Area type="monotone" dataKey="score" stroke="#ffffff" strokeWidth={3} fillOpacity={1} fill="url(#colorScore)" dot={{ r: 4, fill: '#ffffff', strokeWidth: 0 }} activeDot={{ r: 6, fill: '#ffffff', stroke: themeColor === 'Emerald' ? 'rgba(14,165,233,1)' : (activeTheme?.primary || '#10b981'), strokeWidth: 2 }} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className={`flex-1 flex flex-col justify-center items-center relative z-10 ${themeColor === 'Emerald' ? 'text-cyan-100' : 'text-primary-100'}`}>
              <p className="text-sm font-medium">No grade data available yet.</p>
            </div>
          )}
        </div>

        {/* Bottom Right: Sleek Recent Activities Feed */}
        <div className="lg:col-span-7 bg-gradient-to-br from-slate-700 to-slate-900 p-6 rounded-3xl border-t border-white/40 border-b-[3px] border-black/40 shadow-lg shadow-slate-900/40 flex flex-col min-h-[350px] max-h-[350px] text-white hover:-translate-y-1 active:translate-y-1 active:border-b-0 transition-all block relative overflow-hidden group">
          <div className="absolute top-0 right-0 w-32 h-32 bg-white/5 rounded-full blur-3xl pointer-events-none -mr-10 -mt-10"></div>
          <div className="flex justify-between items-center mb-6 shrink-0 relative z-10">
            <h3 className="text-sm font-extrabold text-white drop-shadow-sm">Recent Activities Feed</h3>
            <span className="text-xs font-bold text-slate-300 uppercase tracking-widest drop-shadow-sm">Latest</span>
          </div>

          <div className="overflow-y-auto pr-2 custom-scrollbar flex-1 relative z-10">
             {(() => {
               const visibleNotifs = (analytics?.notifications || []).filter(n => !clearedNotifs.includes(n.id));
               return visibleNotifs.length > 0 ? (
                 <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-6">
                 {visibleNotifs.map((notif, idx) => (
                   <div key={notif.id} className="flex items-start gap-4 group/item hover:bg-white/5 p-2 -mx-2 rounded-xl transition-colors cursor-pointer group/notif">
                     <div className="flex flex-col items-center mt-1">
                       <div className={`w-3 h-3 rounded-full border-2 border-slate-700 shadow-[0_0_8px_rgba(255,255,255,0.3)] ${notif.type === 'task' ? 'bg-indigo-400' : 'bg-emerald-400'}`}></div>
                     </div>
                     <div className="flex-1 min-w-0 pb-1">
                       <p className="text-sm font-bold text-white truncate drop-shadow-sm">{notif.title}</p>
                       <p className="text-xs font-medium text-slate-300 mt-0.5 leading-snug drop-shadow-sm">{notif.message}</p>
                     </div>
                     <div className="flex items-center gap-2 shrink-0">
                       <span className={`text-[10px] font-black uppercase tracking-wider px-2 py-1 rounded shadow-sm ${notif.type === 'grade' ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' : 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30'}`}>
                         {notif.type === 'grade' ? `+${notif.title.match(/\d+/)?.[0] || 0}` : 'New'}
                       </span>
                       <button 
                         onClick={(e) => { e.preventDefault(); e.stopPropagation(); dismissNotification(notif.id); }}
                         className="p-1 text-slate-400 hover:text-white rounded hover:bg-white/10 opacity-0 group-hover/notif:opacity-100 transition-opacity duration-200 cursor-pointer"
                         title="Dismiss"
                       >
                         <X size={12} />
                       </button>
                     </div>
                   </div>
                 ))}
                 </div>
               ) : (
                 <div className="text-center text-slate-400 py-8 bg-white/5 rounded-xl border border-white/10 border-dashed">
                   <p className="text-sm font-medium">No recent activities.</p>
                 </div>
               );
             })()}
          </div>
        </div>
      </div>
    </div>
  );
};

export default StudentDashboard;
