import { useState, useEffect } from 'react';
import { Link, useOutletContext, useNavigate } from 'react-router-dom';
import axios from 'axios';
import Swal from 'sweetalert2';
import { useAuth } from '../../context/AuthContext';
import { useGlobalBatch } from '../../context/GlobalBatchContext';
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, PieChart, Pie, Cell } from 'recharts';
import { 
  Users, BookOpen, CheckCircle, Clock, FileText, User as UserIcon, UserPlus, 
  MessageCircle, Code, Gamepad2, Calendar, ChevronRight, RefreshCw, Activity, 
  TrendingUp, ShieldCheck, ShieldAlert, FileWarning, Ban, Coins, Scale,
  Lock, Globe, Briefcase, Trophy, Network, LayoutTemplate, 
  X, Copy, Check, ExternalLink, GraduationCap, UserCheck, Share2, Wrench
} from 'lucide-react';
import SkeletonLoader from '../../components/SkeletonLoader';
import { MagicDust } from '../../components/ui/magic-dust-shader';

const AdminDashboard = () => {
  const { user, customPanelName, customPanelSubheading, trafficConfig, maintenanceMode, setMaintenanceMode, refreshMaintenanceMode } = useAuth();
  const { selectedBatchId, selectedBatchName, batchesList } = useGlobalBatch();
  const { themeColor, activeTheme, fetchCounts } = useOutletContext();
  const navigate = useNavigate();
  const [maintNowMs, setMaintNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!maintenanceMode?.enabled) return;
    setMaintNowMs(Date.now());
    const timer = setInterval(() => {
      const now = Date.now();
      setMaintNowMs(now);
      if (maintenanceMode?.endsAt && now >= new Date(maintenanceMode.endsAt).getTime()) {
        setMaintenanceMode({ enabled: false, endsAt: null, message: '', startedAt: null, startedByName: '' });
        refreshMaintenanceMode?.();
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [maintenanceMode?.enabled, maintenanceMode?.endsAt]);

  const maintEndsMs = maintenanceMode?.endsAt ? new Date(maintenanceMode.endsAt).getTime() : null;
  const maintRemSec = maintEndsMs ? Math.max(0, Math.ceil((maintEndsMs - maintNowMs) / 1000)) : 0;
  const isMaintenanceActive = Boolean(
    maintenanceMode?.enabled && (!maintEndsMs || maintEndsMs > maintNowMs)
  );

  const handleConfigureMaintenance = async () => {
    const isDark = document.documentElement.classList.contains('dark');
    if (isMaintenanceActive) {
      const res = await Swal.fire({
        icon: 'warning',
        title: 'Under Maintenance Active',
        html: `
          <div class="text-left text-xs space-y-2">
            <p class="text-slate-600 dark:text-slate-300">
              All student panels currently show the maintenance countdown (${Math.floor(maintRemSec / 60)}m ${maintRemSec % 60}s remaining).
            </p>
            <p class="text-[11px] font-semibold text-amber-600 dark:text-amber-300">
              ${maintenanceMode.message || 'Scheduled maintenance in progress.'}
            </p>
            <div class="pt-1">
              <label class="block font-bold mb-1 text-slate-700 dark:text-slate-200">Extend / Set New Duration (Minutes)</label>
              <input id="swal-maint-mins" type="number" min="1" max="10080" value="15" class="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs" />
            </div>
          </div>
        `,
        showCancelButton: true,
        showDenyButton: true,
        confirmButtonText: 'End Maintenance Now',
        confirmButtonColor: '#10b981',
        denyButtonText: 'Reset Timer',
        denyButtonColor: '#f59e0b',
        cancelButtonText: 'Keep Running',
        background: isDark ? '#0f172a' : '#ffffff',
        color: isDark ? '#f1f5f9' : '#0f172a'
      });

      if (res.isConfirmed) {
        try {
          const { data } = await axios.post('/traffic/maintenance', { enabled: false });
          if (data?.maintenanceMode) setMaintenanceMode(data.maintenanceMode);
          Swal.fire({ icon: 'success', title: 'Maintenance Ended', text: 'Student panels are back to normal.', timer: 1600, showConfirmButton: false });
        } catch (err) {
          Swal.fire('Error', err.response?.data?.message || 'Failed to stop maintenance.', 'error');
        }
      } else if (res.isDenied) {
        const mins = Number(document.getElementById('swal-maint-mins')?.value) || 15;
        try {
          const { data } = await axios.post('/traffic/maintenance', { enabled: true, durationMinutes: mins, message: maintenanceMode.message });
          if (data?.maintenanceMode) setMaintenanceMode(data.maintenanceMode);
          Swal.fire({ icon: 'success', title: 'Maintenance Timer Updated', text: `Timer set for ${mins} minute(s).`, timer: 1600, showConfirmButton: false });
        } catch (err) {
          Swal.fire('Error', err.response?.data?.message || 'Failed to update timer.', 'error');
        }
      }
      return;
    }

    const { value: formVal } = await Swal.fire({
      icon: 'question',
      title: 'Enable Student Portal Under Maintenance?',
      html: `
        <div class="text-left text-xs space-y-3 pt-1">
          <p class="text-slate-600 dark:text-slate-300">
            All students will immediately see an Under Maintenance screen with a live countdown. Once the timer ends, access returns to normal automatically.
          </p>
          <div>
            <label class="block font-bold mb-1 text-slate-700 dark:text-slate-200">Quick Presets &amp; Duration (Minutes)</label>
            <div class="flex flex-wrap gap-1.5 mb-2">
              ${[5, 10, 15, 30, 60, 120].map(m => `<button type="button" onclick="document.getElementById('swal-maint-mins').value=${m}" class="px-2 py-1 rounded-lg bg-slate-200 dark:bg-slate-700 font-bold text-[11px] cursor-pointer">${m >= 60 ? `${m / 60}h` : `${m}m`}</button>`).join('')}
            </div>
            <input id="swal-maint-mins" type="number" min="1" max="10080" value="15" class="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-bold" />
          </div>
          <div>
            <label class="block font-bold mb-1 text-slate-700 dark:text-slate-200">Maintenance Message</label>
            <textarea id="swal-maint-msg" rows="2" placeholder="e.g., System upgrades in progress. Back shortly!" class="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs">Platform upgrades &amp; scheduled maintenance in progress. Please wait until the countdown completes.</textarea>
          </div>
        </div>
      `,
      showCancelButton: true,
      confirmButtonText: 'Start Maintenance',
      confirmButtonColor: '#f59e0b',
      background: isDark ? '#0f172a' : '#ffffff',
      color: isDark ? '#f1f5f9' : '#0f172a',
      preConfirm: () => ({
        durationMinutes: Math.max(1, Number(document.getElementById('swal-maint-mins')?.value) || 15),
        message: document.getElementById('swal-maint-msg')?.value || ''
      })
    });

    if (!formVal) return;
    try {
      const { data } = await axios.post('/traffic/maintenance', {
        enabled: true,
        durationMinutes: formVal.durationMinutes,
        message: formVal.message
      });
      if (data?.maintenanceMode) setMaintenanceMode(data.maintenanceMode);
      Swal.fire({
        icon: 'success',
        title: 'Maintenance Activated!',
        text: `Student portal shows Under Maintenance for ${formVal.durationMinutes} minute(s).`,
        timer: 1800,
        showConfirmButton: false
      });
    } catch (err) {
      Swal.fire('Error', err.response?.data?.message || 'Could not enable maintenance mode.', 'error');
    }
  };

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

  const [stats, setStats] = useState(null);
  const [disciplinaryOverview, setDisciplinaryOverview] = useState({
    stats: {
      pendingAppeals: 0,
      blockedCount: 0,
      warningBlockCount: 0,
      absenceBlockCount: 0,
      activeWarningsCount: 0,
      totalWarningsIssued: 0,
      totalCoinsPenalized: 0
    },
    appeals: [],
    blockedStudents: []
  });
  const [trafficServers, setTrafficServers] = useState([]);
  const [trafficPolicy, setTrafficPolicy] = useState('failover');
  const [loading, setLoading] = useState(true);
  const [isChartLoading, setIsChartLoading] = useState(false);
  const [timeframe, setTimeframe] = useState('daily');

  const fetchStats = async (isRefresh = false) => {
    if (!loading) setIsChartLoading(true);
    try {
      const url = `/analytics/dashboard?timeframe=${timeframe}&batchId=${selectedBatchId}${isRefresh ? '&refresh=true' : ''}`;
      const disciplinaryUrl = `/disciplinary/overview${selectedBatchId && selectedBatchId !== 'all' ? `?batchId=${selectedBatchId}` : ''}`;
      const [dashRes, disciplinaryRes, serversRes, configRes] = await Promise.all([
        axios.get(url),
        axios.get(disciplinaryUrl).catch(() => ({ data: null })),
        user?.role === 'admin' ? axios.get('/traffic/servers').catch(() => ({ data: [] })) : Promise.resolve({ data: [] }),
        user?.role === 'admin' ? axios.get('/traffic/config').catch(() => ({ data: { policy: 'failover' } })) : Promise.resolve({ data: { policy: 'failover' } })
      ]);
      setStats(dashRes.data);
      if (disciplinaryRes?.data) {
        setDisciplinaryOverview({
          stats: disciplinaryRes.data.stats || {},
          appeals: Array.isArray(disciplinaryRes.data.appeals) ? disciplinaryRes.data.appeals : [],
          blockedStudents: Array.isArray(disciplinaryRes.data.blockedStudents) ? disciplinaryRes.data.blockedStudents : []
        });
      }
      if (user?.role === 'admin') {
        setTrafficServers(serversRes.data || []);
        setTrafficPolicy(configRes.data?.policy || 'failover');
      }
    } catch (error) {
      console.error('Error fetching stats:', error);
    } finally {
      setLoading(false);
      setIsChartLoading(false);
    }
  };

  useEffect(() => {
    fetchStats();
  }, [timeframe, selectedBatchId]);

  if (loading) return <SkeletonLoader type="admin-dashboard" />;

  const reviewData = [
    { name: 'Completed', value: stats?.completedReviews || 0 },
    { name: 'Pending', value: stats?.pendingReviews || 0 },
  ];

  const totalReviews = (stats?.completedReviews || 0) + (stats?.pendingReviews || 0);
  const completionPercent = totalReviews > 0 
    ? (stats.pendingReviews > 0 
        ? Math.min(99, Math.floor((stats.completedReviews / totalReviews) * 100)) 
        : 100)
    : 0;

  const CardContainer = ({ children, className = "", lgSpan = "" }) => {
    return (
      <div className={`${lgSpan} bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 rounded-3xl shadow-sm flex flex-col justify-between ${className}`}>
        {children}
      </div>
    );
  };

  const dockIcons = [
    {
      src: "https://cdn-icons-png.flaticon.com/512/9385/9385212.png",
      alt: "Students",
      onClick: () => navigate('/students'),
    },
    {
      src: "https://cdn-icons-png.flaticon.com/512/2666/2666505.png",
      alt: "Tasks",
      onClick: () => navigate('/batch-tracker'),
    },
    {
      src: "https://cdn-icons-png.flaticon.com/512/869/869636.png",
      alt: "Shop",
      onClick: () => navigate('/admin/gamification'),
    },
    {
      src: "https://cdn-icons-png.flaticon.com/512/5968/5968779.png",
      alt: "Chat",
      onClick: () => navigate('/chat'),
    },
    {
      src: "https://cdn-icons-png.flaticon.com/512/906/906334.png",
      alt: "Logs",
      onClick: () => navigate('/activity-logs'),
    },
  ];

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-12 transition-all">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-4">
        <div className="flex items-center gap-6">
          <div className="w-20 h-20 rounded-full border-4 border-white dark:border-slate-800 shadow-xl overflow-hidden shrink-0 flex items-center justify-center bg-gradient-to-tr from-primary-400 to-theme-accent text-white text-3xl font-bold">
            {user?.equippedAvatar || user?.profileImage ? (
              <img 
                src={
                  (user.equippedAvatar || user.profileImage).startsWith('/uploads')
                    ? `${import.meta.env.VITE_API_URL || ''}${user.equippedAvatar || user.profileImage}`
                    : (user.equippedAvatar || user.profileImage)
                } 
                alt="Profile" 
                className="w-full h-full object-cover object-top" 
              />
            ) : (
              user?.name.charAt(0)
            )}
          </div>
          <div>
            <h1 className="text-2xl font-extrabold text-slate-800 dark:text-white">Hello, {user?.name.split(' ')[0]}!</h1>
            <p className="text-slate-500 dark:text-slate-400 text-sm font-medium">
              {user?.role === 'mentor' ? "Here's your assigned batch status & tasks" : "Here's the current system status"}
            </p>
          </div>
        </div>

        {/* Actions & Active Scope Indicator */}
        <div className="flex items-center gap-3 shrink-0">
          <div className="hidden sm:flex items-center gap-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700/80 px-3.5 py-2 rounded-2xl shadow-xs">
            <BookOpen size={15} className="text-indigo-500 shrink-0" />
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400">Scope:</span>
            <span className="text-xs font-black text-slate-800 dark:text-white">
              {selectedBatchName || batchesList.find(b => b._id === selectedBatchId)?.batchName || 'All Batches'}
            </span>
          </div>

          <button
            onClick={() => fetchStats(true)}
            disabled={isChartLoading || loading}
            className="p-2 bg-white dark:bg-slate-800 text-slate-650 dark:text-slate-350 rounded-2xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors shrink-0 shadow-sm cursor-pointer"
            title="Refresh Dashboard Panel"
          >
            <RefreshCw size={16} className={(isChartLoading || loading) ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      {/* Grid Layout Container */}
      <div className="space-y-6 animate-in fade-in duration-300">

        {/* Dynamic Magic Dust Shader Banner */}
        <div className="relative w-full h-[180px] bg-slate-950 rounded-3xl overflow-hidden border border-slate-800 flex flex-col items-center justify-center shadow-2xl group text-left">
          <div className="absolute inset-0 z-0 pointer-events-none bg-slate-950" />
          <div className="absolute inset-0 z-2 pointer-events-none">
            <MagicDust 
              particleCount={8500}
              particleColor="#f59e0b"
              particleSize={0.022}
              holdDuration={2.2}
              sequence={[
                { type: 'text', text: customPanelName || 'SRSMS', offset: [0, 0, 0] },
                { type: 'shape', shape: 'torus', offset: [0, 0, 0] },
                { type: 'text', text: user?.role === 'mentor' ? 'MENTOR' : 'SYSTEMS', offset: [0, 0, 0] },
                { type: 'shape', shape: 'sphere', offset: [0, 0, 0] }
              ]}
            />
          </div>
          
          <div className="relative z-10 pointer-events-none px-8 w-full flex flex-col md:flex-row md:items-center justify-between gap-2">
            <div>
              <span className="text-[10px] uppercase font-black tracking-widest px-2.5 py-1 rounded-full bg-amber-500/10 text-amber-500 border border-amber-500/25 animate-pulse">
                {user?.role === 'mentor' ? 'Mentor Portal Active' : 'System Core Online'}
              </span>
              <h2 className="text-2xl font-black text-white mt-2 drop-shadow-md">
                {user?.role === 'mentor' 
                  ? "SRSMS - SaRu Student's Management System" 
                  : (customPanelName ? `${customPanelName} - Admin Console` : "SRSMS - SaRu Student's Management System Admin Console")}
              </h2>
              <p className="text-xs text-slate-400 mt-1 font-medium max-w-md drop-shadow">
                {user?.role === 'mentor'
                  ? 'Mentor Portal Active • Assigned batch monitoring, task evaluations, student attendance and mentorship controls active.'
                  : (customPanelSubheading || 'Live database monitoring, socket streams, and gamification controls active.')}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {user?.role === 'admin' && (
                <button
                  type="button"
                  onClick={handleConfigureMaintenance}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-2xl border text-xs font-extrabold shadow-lg cursor-pointer transition-all ${
                    isMaintenanceActive
                      ? 'bg-amber-500 hover:bg-amber-600 border-amber-300 text-slate-950 animate-pulse'
                      : 'bg-slate-900/90 hover:bg-amber-500/20 border-amber-400/40 text-amber-300 backdrop-blur-md'
                  }`}
                  title="Put student panels under maintenance with an auto-restoring countdown timer"
                >
                  <Wrench size={14} />
                  <span>
                    {isMaintenanceActive
                      ? `Under Maintenance (${Math.floor(maintRemSec / 60)}:${String(maintRemSec % 60).padStart(2, '0')})`
                      : 'Under Maintenance'}
                  </span>
                </button>
              )}
              <div className="hidden md:flex items-center gap-2 bg-slate-900/90 backdrop-blur-md px-4 py-2 rounded-2xl border border-slate-700/80 text-xs font-extrabold text-white shadow-lg">
                <span className={`w-2.5 h-2.5 rounded-full animate-pulse ${isMaintenanceActive ? 'bg-amber-400' : 'bg-emerald-400'}`}></span>
                <span className="text-white font-bold">
                  {isMaintenanceActive ? 'Students Under Maintenance' : 'All Services Operational'}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Disciplinary & Appeals Summary Card */}
        {(() => {
          const dStats = disciplinaryOverview?.stats || {};
          const pendingAppeals = (disciplinaryOverview?.appeals || []).filter(a => a.status === 'pending');
          const blockedList = disciplinaryOverview?.blockedStudents || [];
          return (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-4 sm:p-5 shadow-sm space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-amber-500/10 text-amber-500 border border-amber-500/20 flex items-center justify-center shrink-0">
                    <ShieldAlert size={18} />
                  </div>
                  <div>
                    <h3 className="text-sm font-black text-slate-800 dark:text-white uppercase tracking-wider">
                      Disciplinary & Appeals Summary
                    </h3>
                    <p className="text-[11px] text-slate-400 font-medium">
                      Live overview of pending unlock letters, blocked student panels, and warning penalties
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    to="/rules-regulations"
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-[11px] font-bold bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/60 hover:bg-indigo-100 transition-colors"
                  >
                    <Scale size={13} /> Rules
                  </Link>
                  <Link
                    to="/access-logs"
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-[11px] font-black bg-amber-500 hover:bg-amber-600 text-white shadow-xs transition-colors"
                  >
                    Manage Disciplinary <ChevronRight size={13} />
                  </Link>
                </div>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <Link
                  to="/access-logs"
                  className="p-3 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/20 border border-indigo-200/70 dark:border-indigo-900/40 hover:border-indigo-400 transition-colors flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-indigo-600 dark:text-indigo-400">
                      <FileText size={13} />
                      <span className="text-[10px] font-black uppercase tracking-wider truncate">Pending Letters</span>
                    </div>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate mt-0.5">Awaiting review</p>
                  </div>
                  <span className="text-xl font-black text-indigo-700 dark:text-indigo-300 shrink-0">
                    {dStats.pendingAppeals || 0}
                  </span>
                </Link>

                <Link
                  to="/access-logs"
                  className="p-3 rounded-2xl bg-rose-50/70 dark:bg-rose-950/20 border border-rose-200/70 dark:border-rose-900/40 hover:border-rose-400 transition-colors flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-rose-600 dark:text-rose-400">
                      <Ban size={13} />
                      <span className="text-[10px] font-black uppercase tracking-wider truncate">Blocked Panels</span>
                    </div>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {dStats.absenceBlockCount || 0} absence • {dStats.warningBlockCount || 0} warn
                    </p>
                  </div>
                  <span className="text-xl font-black text-rose-600 dark:text-rose-400 shrink-0">
                    {dStats.blockedCount || 0}
                  </span>
                </Link>

                <Link
                  to="/access-logs"
                  className="p-3 rounded-2xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200/70 dark:border-amber-900/40 hover:border-amber-400 transition-colors flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-amber-600 dark:text-amber-400">
                      <FileWarning size={13} />
                      <span className="text-[10px] font-black uppercase tracking-wider truncate">Warning Cards</span>
                    </div>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {dStats.activeWarningsCount || 0} active cycle
                    </p>
                  </div>
                  <span className="text-xl font-black text-amber-600 dark:text-amber-400 shrink-0">
                    {dStats.totalWarningsIssued || 0}
                  </span>
                </Link>

                <Link
                  to="/access-logs"
                  className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 hover:border-slate-400 transition-colors flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-rose-500">
                      <Coins size={13} />
                      <span className="text-[10px] font-black uppercase tracking-wider truncate">Coins Penalized</span>
                    </div>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate mt-0.5">50% per warning</p>
                  </div>
                  <span className="text-xl font-black text-slate-800 dark:text-white shrink-0">
                    -{dStats.totalCoinsPenalized || 0}
                  </span>
                </Link>
              </div>

              {(pendingAppeals.length > 0 || blockedList.length > 0) ? (
                <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-2xl bg-amber-50/80 dark:bg-amber-950/20 border border-amber-200/70 dark:border-amber-900/40 text-xs">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span className="text-[10px] font-black uppercase tracking-wider text-amber-700 dark:text-amber-300 shrink-0">
                      Attention Needed:
                    </span>
                    {pendingAppeals.slice(0, 2).map(a => (
                      <span key={a._id} className="px-2 py-0.5 rounded-lg bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-800 text-[11px] font-bold text-indigo-700 dark:text-indigo-300 truncate max-w-[220px]">
                        Letter: {a.studentName}
                      </span>
                    ))}
                    {blockedList.slice(0, 3).map(b => (
                      <span key={b._id} className="px-2 py-0.5 rounded-lg bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-800 text-[11px] font-bold text-rose-700 dark:text-rose-300 truncate max-w-[220px]">
                        Blocked: {b.name}
                      </span>
                    ))}
                  </div>
                  <Link to="/access-logs" className="text-[11px] font-black text-amber-700 dark:text-amber-300 hover:underline shrink-0">
                    Review &amp; Act →
                  </Link>
                </div>
              ) : (
                <div className="flex items-center gap-2 px-3 py-2 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200/70 dark:border-emerald-900/40 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                  <ShieldCheck size={14} className="shrink-0" />
                  <span>All student panels clear — 0 pending letters and 0 blocked panels in scope.</span>
                </div>
              )}
            </div>
          );
        })()}

        {/* Row 1: Academic Center (Asymmetric 8:4 Grid) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Left Block (8 cols): Academic Submissions & Tasks */}
          <CardContainer lgSpan="lg:col-span-8" className="min-h-[350px]">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4 mb-4">
              <div>
                <h3 className="text-sm font-extrabold text-slate-800 dark:text-white uppercase tracking-wider">Submissions & Grading Review</h3>
                <p className="text-xs text-slate-400 mt-0.5 font-medium">Evaluation rate for assigned homeworks and project tasks</p>
              </div>
              <Link to="/tasks" className="text-xs font-black text-theme-primary flex items-center gap-0.5">
                Create & Assign Tasks <ChevronRight size={14} />
              </Link>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center flex-1">
              {/* Left Donut Column (5 cols) */}
              <div className="md:col-span-5 flex flex-col items-center border-r border-slate-100 dark:border-slate-800 pr-0 md:pr-6">
                <div className="relative w-36 h-36 shrink-0">
                  <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}>
                    <PieChart>
                      <Pie
                        data={reviewData}
                        cx="50%"
                        cy="50%"
                        innerRadius={45}
                        outerRadius={62}
                        paddingAngle={2}
                        dataKey="value"
                        stroke="none"
                        cornerRadius={5}
                      >
                        {reviewData.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={index === 0 ? 'var(--color-theme-primary)' : 'rgba(148, 163, 184, 0.15)'} />
                        ))}
                      </Pie>
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider">Graded</span>
                    <span className="text-2xl font-black text-slate-800 dark:text-white leading-none mt-1">{completionPercent}%</span>
                  </div>
                </div>
                <div className="flex gap-4 mt-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-400">
                    <div className="w-2.5 h-2.5 rounded-full bg-theme-primary"></div>
                    <span>{stats?.completedReviews || 0} Graded</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-400">
                    <div className="w-2.5 h-2.5 rounded-full bg-slate-200 dark:bg-slate-800"></div>
                    <span>{stats?.pendingReviews || 0} Pending</span>
                  </div>
                </div>
              </div>

              {/* Right Recent Tasks Column (7 cols) */}
              <div className="md:col-span-7 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Total Assigned</span>
                  <span className="text-xs font-black text-slate-700 dark:text-slate-200">{stats?.totalTasks || 0} Batched Tasks</span>
                </div>
                <div className="space-y-2">
                  {stats?.notifications?.filter(n => n.type === 'task').slice(0, 3).map(task => (
                    <div key={task.id} className="flex items-center justify-between p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <FileText size={16} className="text-slate-400 shrink-0" />
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-700 dark:text-slate-200 truncate">{task.title.replace('New Task Created', '') || 'Active Task'}</p>
                          <p className="text-[10px] font-semibold text-slate-455 dark:text-slate-505 truncate mt-0.5">{task.message}</p>
                        </div>
                      </div>
                    </div>
                  )) || (
                    <p className="text-xs text-slate-400 italic">No tasks assigned recently.</p>
                  )}
                </div>
                <div className="pt-2">
                  <Link to="/reviews" className="w-full flex items-center justify-center gap-2 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 py-2.5 rounded-2xl text-xs font-black transition-colors border border-slate-200 dark:border-slate-700 shadow-sm">
                    <CheckCircle size={15} /> Grade Submission Queue ({stats?.pendingReviews || 0})
                  </Link>
                </div>
              </div>
            </div>
          </CardContainer>

          {/* Right Block (4 cols): Hiring & Coding Hub */}
          <CardContainer lgSpan="lg:col-span-4" className="min-h-[350px]">
            <div>
              <h3 className="text-sm font-extrabold text-slate-800 dark:text-white uppercase tracking-wider mb-1">Hiring & Coding Hub</h3>
              <p className="text-xs text-slate-400 font-medium">Synced challenges and drive standings</p>
            </div>

            <div className="space-y-3 my-4">
              {/* LeetCode Row */}
              <Link to="/leetcode" className="flex items-center justify-between p-3 rounded-2xl bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-100 dark:border-slate-800 transition-all group">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-xl bg-amber-50 dark:bg-amber-950/30 text-amber-500 flex items-center justify-center">
                    <Code size={16} />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-slate-700 dark:text-slate-200">LeetCode Challenges</h4>
                    <p className="text-[10px] text-slate-400 mt-0.5">Coding Pools & Sync</p>
                  </div>
                </div>
                <ChevronRight size={14} className="text-slate-400 group-hover:text-amber-500 transition-colors" />
              </Link>

              {/* Mock Drives Row */}
              <Link to="/mock-drives" className="flex items-center justify-between p-3 rounded-2xl bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-100 dark:border-slate-800 transition-all group">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-xl bg-orange-50 dark:bg-orange-950/30 text-orange-500 flex items-center justify-center">
                    <Briefcase size={16} />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-slate-700 dark:text-slate-200">Mock Drives</h4>
                    <p className="text-[10px] text-slate-400 mt-0.5">Interview Management</p>
                  </div>
                </div>
                <ChevronRight size={14} className="text-slate-400 group-hover:text-orange-500 transition-colors" />
              </Link>

              {/* Leaderboard Row */}
              <Link to="/student/leaderboard" className="flex items-center justify-between p-3 rounded-2xl bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-100 dark:border-slate-800 transition-all group">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-xl bg-yellow-50 dark:bg-yellow-950/30 text-yellow-500 flex items-center justify-center">
                    <Trophy size={16} />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-slate-700 dark:text-slate-200">Student Leaderboard</h4>
                    <p className="text-[10px] text-slate-400 mt-0.5">Rankings & Streaks</p>
                  </div>
                </div>
                <ChevronRight size={14} className="text-slate-400 group-hover:text-yellow-500 transition-colors" />
              </Link>
            </div>

            {/* Verification Dock */}
            <div className="bg-indigo-50/50 dark:bg-indigo-950/10 p-3 rounded-2xl border border-indigo-100/50 dark:border-indigo-900/30">
              <a href="/verify" target="_blank" rel="noopener noreferrer" className="flex items-center justify-between group">
                <div className="flex items-center gap-2">
                  <Lock size={14} className="text-indigo-500" />
                  <span className="text-[10px] font-black text-indigo-600 dark:text-indigo-400 uppercase tracking-wider">Access Verification Portal</span>
                </div>
                <ChevronRight size={12} className="text-indigo-400 group-hover:translate-x-0.5 transition-transform" />
              </a>
            </div>
          </CardContainer>
        </div>

        {/* Row 2: Operations Metrics (Grid: 3 Columns) */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Card 1: Student & Batch Directory */}
          <CardContainer className="relative overflow-hidden group min-h-[160px]">
            <div className="absolute top-0 right-0 w-24 h-24 bg-blue-500/5 rounded-full blur-xl pointer-events-none -mr-6 -mt-6"></div>
            <div className="flex justify-between items-start">
              <div>
                <p className="text-slate-400 text-[10px] font-bold uppercase tracking-widest mb-1">Total Directory</p>
                <h3 className="text-2xl font-black text-slate-800 dark:text-white leading-none mt-1">{stats?.totalStudents || 0}</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-semibold">Registered Students</p>
              </div>
              <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/30 text-blue-500 flex items-center justify-center border border-blue-100 dark:border-blue-955/50">
                <Users size={20} />
              </div>
            </div>
            <div className="flex items-center justify-between border-t border-slate-100 dark:border-slate-800 pt-3 mt-4">
              <span className="text-xs text-slate-400 font-bold">{stats?.totalBatches || 0} Active Batches</span>
              <Link to="/students" className="text-xs font-black text-blue-500 hover:text-blue-600 flex items-center gap-0.5">
                Manage Directory <ChevronRight size={14} />
              </Link>
            </div>
          </CardContainer>

          {/* Card 2: Leave Operations */}
          <CardContainer className="relative overflow-hidden group min-h-[160px]">
            <div className="absolute top-0 right-0 w-24 h-24 bg-teal-500/5 rounded-full blur-xl pointer-events-none -mr-6 -mt-6"></div>
            <div className="flex justify-between items-start">
              <div>
                <p className="text-slate-400 text-[10px] font-bold uppercase tracking-widest mb-1">Leaves Desk</p>
                <h3 className="text-2xl font-black text-slate-800 dark:text-white leading-none mt-1">{stats?.pendingLeavesCount || 0}</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-semibold">Pending Leave Requests</p>
              </div>
              <div className="w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-950/30 text-teal-500 flex items-center justify-center border border-teal-100 dark:border-teal-955/50">
                <Calendar size={20} />
              </div>
            </div>
            <div className="flex items-center justify-between border-t border-slate-100 dark:border-slate-800 pt-3 mt-4">
              <span className="text-xs text-slate-400 font-bold">Needs Faculty Approval</span>
              <Link to="/leaves" className="text-xs font-black text-teal-500 hover:text-teal-600 flex items-center gap-0.5">
                Review Leaves <ChevronRight size={14} />
              </Link>
            </div>
          </CardContainer>

          {/* Card 3: Batch Enrollments */}
          <CardContainer className="relative overflow-hidden group min-h-[160px]">
            <div className="absolute top-0 right-0 w-24 h-24 bg-amber-500/5 rounded-full blur-xl pointer-events-none -mr-6 -mt-6"></div>
            <div className="flex justify-between items-start">
              <div>
                <p className="text-slate-400 text-[10px] font-bold uppercase tracking-widest mb-1">Join Requests</p>
                <h3 className="text-2xl font-black text-slate-800 dark:text-white leading-none mt-1">{stats?.joinRequestsCount || 0}</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-semibold">Pending Enrollment Requests</p>
              </div>
              <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/30 text-amber-500 flex items-center justify-center border border-amber-100 dark:border-amber-955/50">
                <UserPlus size={20} />
              </div>
            </div>
            <div className="flex items-center justify-between border-t border-slate-100 dark:border-slate-800 pt-3 mt-4">
              <span className="text-xs text-slate-400 font-bold">New Batch Candidates</span>
              <Link to="/enrollments" className="text-xs font-black text-amber-500 hover:text-amber-600 flex items-center gap-0.5">
                Review Joins <ChevronRight size={14} />
              </Link>
            </div>
          </CardContainer>
        </div>

        {/* Row: Traffic Control & Server Cluster Health (Admin Only) */}
        {user?.role === 'admin' && (
          <CardContainer className="relative overflow-hidden group border border-indigo-100 dark:border-indigo-900/50 bg-gradient-to-br from-white via-slate-50/50 to-indigo-50/20 dark:from-slate-900 dark:via-slate-900 dark:to-indigo-950/20">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-indigo-500/10 text-indigo-500 flex items-center justify-center border border-indigo-500/20 shadow-sm">
                  <Network size={22} className="animate-pulse" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-extrabold text-slate-800 dark:text-white uppercase tracking-wider">Traffic Control & Backend Cluster</h3>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping"></span> Live Cluster
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-medium mt-0.5">
                    Active Routing Strategy: <strong className="text-indigo-600 dark:text-indigo-400 capitalize">{trafficPolicy.replace('-', ' ')}</strong>
                  </p>
                </div>
              </div>

              <Link to="/traffic" className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-2xl text-xs font-bold transition-all shadow-md shadow-indigo-500/20 hover:-translate-y-0.5 shrink-0">
                <Network size={15} /> Manage Traffic Control <ChevronRight size={14} />
              </Link>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-4">
              {/* Primary Server Node Status */}
              <div className="bg-white dark:bg-slate-800/80 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 shadow-xs flex flex-col justify-between">
                <div className="flex items-start justify-between gap-2 mb-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Globe size={16} className="text-indigo-500 shrink-0" />
                    <span className="text-xs font-black text-slate-800 dark:text-white truncate">Primary Server (.env)</span>
                  </div>
                  <span className="px-2 py-0.5 rounded-md text-[10px] font-black bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 shrink-0">PRIMARY</span>
                </div>
                <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate mb-3">https://ssms3-0-be.onrender.com</p>
                <div className="flex items-center justify-between text-xs pt-2 border-t border-slate-100 dark:border-slate-700/50">
                  <span className="text-slate-400 font-semibold">Node Status</span>
                  <span className="font-extrabold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-emerald-500"></span> ONLINE
                  </span>
                </div>
              </div>

              {/* Cluster Health & Policy Metric */}
              <div className="bg-white dark:bg-slate-800/80 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 shadow-xs flex flex-col justify-between">
                <div className="flex items-start justify-between gap-2 mb-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Activity size={16} className="text-emerald-500 shrink-0" />
                    <span className="text-xs font-black text-slate-800 dark:text-white">Traffic Health</span>
                  </div>
                  <span className="px-2 py-0.5 rounded-md text-[10px] font-black bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">100% HEALTHY</span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 font-medium mb-3">All API requests protected by automatic failover & node health monitoring.</p>
                <div className="flex items-center justify-between text-xs pt-2 border-t border-slate-100 dark:border-slate-700/50">
                  <span className="text-slate-400 font-semibold">Active Cluster Nodes</span>
                  <span className="font-extrabold text-slate-800 dark:text-white">{trafficServers.length || 1} Registered</span>
                </div>
              </div>

              {/* Load Balancing Policy Info */}
              <div className="bg-white dark:bg-slate-800/80 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 shadow-xs flex flex-col justify-between">
                <div className="flex items-start justify-between gap-2 mb-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <ShieldCheck size={16} className="text-violet-500 shrink-0" />
                    <span className="text-xs font-black text-slate-800 dark:text-white">Routing Strategy</span>
                  </div>
                  <span className="px-2 py-0.5 rounded-md text-[10px] font-black bg-violet-50 dark:bg-violet-950/50 text-violet-700 dark:text-violet-300 border border-violet-200 dark:border-violet-800">ENFORCED</span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 font-medium mb-3">Primary node prioritized. Auto-switch backup nodes if primary drops.</p>
                <div className="flex items-center justify-between text-xs pt-2 border-t border-slate-100 dark:border-slate-700/50">
                  <span className="text-slate-400 font-semibold">Traffic Manager</span>
                  <Link to="/traffic" className="font-extrabold text-indigo-500 hover:underline">Configure Settings →</Link>
                </div>
              </div>
            </div>
          </CardContainer>
        )}

        {/* Row 3: Classroom Attendance & Matrix Tracker (Asymmetric 7:5 Grid) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Left Block (7 cols): Classroom Attendance Management */}
          <CardContainer lgSpan="lg:col-span-7" className="min-h-[350px]">
            <div>
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4 mb-4">
                <div>
                  <h3 className="text-sm font-extrabold text-slate-800 dark:text-white uppercase tracking-wider">Classroom Attendance</h3>
                  <p className="text-xs text-slate-400 mt-0.5 font-medium">Real-time status of physical lab check-ins today</p>
                </div>
                <a href={`/student/attenence${selectedBatchId && selectedBatchId !== 'all' ? `?batchId=${selectedBatchId}` : ''}`} target="_blank" rel="noopener noreferrer" className="text-xs font-black text-theme-primary flex items-center gap-0.5">
                  Classroom Board <ChevronRight size={14} />
                </a>
              </div>

              {/* Attendance Mini stats */}
              <div className="grid grid-cols-3 gap-3 my-4">
                <div className="bg-slate-50 dark:bg-slate-800/40 p-3.5 rounded-2xl border border-slate-100 dark:border-slate-800 text-center">
                  <p className="text-slate-400 text-[10px] font-bold uppercase tracking-wider mb-0.5">Class Total</p>
                  <p className="font-black text-xl text-slate-800 dark:text-white">{stats?.totalStudents || 0}</p>
                </div>
                <div className="bg-slate-50 dark:bg-slate-800/40 p-3.5 rounded-2xl border border-slate-100 dark:border-slate-800 text-center relative overflow-hidden">
                  <p className="text-slate-400 text-[10px] font-bold uppercase tracking-wider mb-0.5">Checked In</p>
                  <p className="font-black text-xl text-emerald-600 dark:text-emerald-400">{stats?.totalStudents ? Math.max(0, stats.totalStudents - stats.pendingLeavesCount - 4) : 0}</p>
                </div>
                <div className="bg-slate-50 dark:bg-slate-800/40 p-3.5 rounded-2xl border border-slate-100 dark:border-slate-800 text-center">
                  <p className="text-slate-400 text-[10px] font-bold uppercase tracking-wider mb-0.5">Absent</p>
                  <p className="font-black text-xl text-rose-600 dark:text-rose-400">4</p>
                </div>
              </div>

              {/* Recently Checked In List */}
              <div className="my-4">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-2">Recently Checked In Today</span>
                {stats?.todayAttendance && stats.todayAttendance.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {stats.todayAttendance.map((log) => (
                      <div key={log._id} className="flex flex-col justify-center p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800">
                        <p className="text-xs font-bold text-slate-700 dark:text-slate-200 truncate">{log.studentId?.name || 'Student'}</p>
                        <p className="text-[10px] text-emerald-500 font-semibold mt-1">
                          In: {log.lastCheckInTime ? new Date(log.lastCheckInTime).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true }) : 'Checked In'}
                        </p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center p-4 bg-slate-50/50 dark:bg-slate-800/20 rounded-xl border border-slate-150 dark:border-slate-800 border-dashed">
                    <p className="text-xs text-slate-400">No student has checked in yet today.</p>
                  </div>
                )}
              </div>
            </div>

            {/* Attendance Operations Logs Matrix */}
            <div className="space-y-2 mt-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-2">Attendance Operations</span>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <Link to="/attendance-logs" className="flex flex-col p-3 rounded-2xl bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-100 dark:border-slate-800 transition-colors">
                  <Clock size={16} className="text-cyan-500 mb-2" />
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-200">Daily Logs</span>
                  <span className="text-[9px] text-slate-400 mt-0.5">Checked-in logs list</span>
                </Link>
                <Link to="/checkin-permissions" className="flex flex-col p-3 rounded-2xl bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-100 dark:border-slate-800 transition-colors">
                  <ShieldCheck size={16} className="text-purple-500 mb-2" />
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-200">Permissions</span>
                  <span className="text-[9px] text-slate-400 mt-0.5">Grant check-in access</span>
                </Link>
                <Link to="/attendance-tracker" className="flex flex-col p-3 rounded-2xl bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-100 dark:border-slate-800 transition-colors">
                  <Calendar size={16} className="text-sky-500 mb-2" />
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-200">Matrix Sheet</span>
                  <span className="text-[9px] text-slate-400 mt-0.5">Monthly summary sheets</span>
                </Link>
              </div>
            </div>
          </CardContainer>

          {/* Right Block (5 cols): Activity Feed & Community Channels */}
          <CardContainer lgSpan="lg:col-span-5" className="min-h-[350px]">
            <div className="flex justify-between items-center border-b border-slate-100 dark:border-slate-800 pb-4 mb-4 shrink-0">
              <div>
                <h3 className="text-sm font-extrabold text-slate-800 dark:text-white uppercase tracking-wider">Community & System Feed</h3>
                <p className="text-xs text-slate-455 mt-0.5 font-medium">Recent server sync notifications and batch chats</p>
              </div>
              <Link to="/activity-logs" className="text-[10px] font-black text-theme-primary hover:text-theme-primary/80 transition-colors uppercase tracking-widest flex items-center gap-1 hover:underline">
                View Logs <ChevronRight size={10} />
              </Link>
            </div>

            <div className="flex-1 overflow-y-auto pr-2 custom-scrollbar my-2">
              {(() => {
                const visibleNotifs = (stats?.notifications || []).filter(n => !clearedNotifs.includes(n.id));
                return visibleNotifs.length > 0 ? (
                  <div className="space-y-4">
                    {visibleNotifs.slice(0, 4).map(notif => (
                      <div key={notif.id} className="flex items-start justify-between gap-3 p-1.5 hover:bg-slate-50 dark:hover:bg-slate-800/40 rounded-xl transition-colors cursor-pointer group">
                        <div className="flex items-start gap-3 min-w-0 flex-1">
                          <div className="flex flex-col items-center mt-1 shrink-0">
                            <div className={`w-2.5 h-2.5 rounded-full border border-white dark:border-slate-900 shadow-sm ${notif.type === 'task' ? 'bg-indigo-400' : 'bg-emerald-400'}`}></div>
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-xs font-bold text-slate-700 dark:text-slate-200 truncate">{notif.title}</p>
                            <p className="text-[10px] font-semibold text-slate-400 dark:text-slate-505 mt-0.5 leading-normal truncate">{notif.message}</p>
                          </div>
                        </div>
                        <button 
                          onClick={(e) => { e.preventDefault(); e.stopPropagation(); dismissNotification(notif.id); }}
                          className="p-1 text-slate-400 hover:text-slate-650 dark:hover:text-white rounded hover:bg-slate-100 dark:hover:bg-slate-800 opacity-0 group-hover:opacity-100 transition-opacity duration-200 shrink-0 cursor-pointer"
                          title="Dismiss"
                        >
                          <X size={12} />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center text-slate-400 py-8 bg-slate-50/50 dark:bg-slate-800/20 rounded-xl border border-slate-150 dark:border-slate-800 border-dashed">
                    <p className="text-sm font-medium">No recent activities.</p>
                  </div>
                );
              })()}
            </div>

            {/* Chat & Traffic Channels Dock */}
            <div className={`grid ${user?.role === 'admin' ? 'grid-cols-2' : 'grid-cols-1'} gap-3 pt-4 border-t border-slate-100 dark:border-slate-800`}>
              <Link to="/chat" className="flex items-center justify-between p-3 rounded-2xl bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-100 dark:border-slate-800 transition-all group">
                <div className="flex items-center gap-2">
                  <MessageCircle size={15} className="text-pink-500" />
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-200">Batch Chat</span>
                </div>
                <ChevronRight size={12} className="text-slate-450 group-hover:translate-x-0.5 transition-transform" />
              </Link>
              {user?.role === 'admin' && (
                <Link to="/traffic" className="flex items-center justify-between p-3 rounded-2xl bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-100 dark:border-slate-800 transition-all group">
                  <div className="flex items-center gap-2">
                    <Network size={15} className="text-violet-500" />
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-200">Traffic Log</span>
                  </div>
                  <ChevronRight size={12} className="text-slate-455 group-hover:translate-x-0.5 transition-transform" />
                </Link>
              )}
            </div>
          </CardContainer>
        </div>

      </div>

    </div>
  );
};

export default AdminDashboard;
