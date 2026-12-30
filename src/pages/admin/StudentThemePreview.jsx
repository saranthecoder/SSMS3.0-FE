import { useState, useEffect, useMemo } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import axios from 'axios';
import Swal from 'sweetalert2';
import {
  LayoutDashboard,
  Smartphone,
  Gamepad2,
  Landmark,
  Scale,
  ShieldAlert,
  ClipboardList,
  Code2,
  ListChecks,
  BookOpen,
  Compass,
  BarChart3,
  Trophy,
  Users,
  Bell,
  Sun,
  Moon,
  Volume2,
  VolumeX,
  Flame,
  Sparkles,
  CheckCircle2,
  Clock,
  Calendar,
  ExternalLink,
  Play,
  X,
  Loader2,
  Snowflake,
  Palette,
  Crown,
  Gift
} from 'lucide-react';
import GoldCoinIcon from '../../components/GoldCoinIcon';
import FestivalAtmosphereOverlay from '../../components/FestivalAtmosphereOverlay';
import { applyCustomThemeVars, clearCustomThemeVars, getReadableTextColor, mixHex } from '../../utils/festivalTheme';
import { resolveFestivalAtmosphere } from '../../utils/festivalAtmosphereConfig';

const SAMPLE_NAV = [
  {
    section: 'MAIN',
    items: [
      { label: 'Dashboard', icon: LayoutDashboard, active: true },
      { label: 'Mobile Collection', icon: Smartphone },
      { label: 'Gamification Hub', icon: Gamepad2 },
      { label: 'SR Bank of India', icon: Landmark },
      { label: 'Rules & Regulations', icon: Scale },
      { label: 'Disciplinary Records', icon: ShieldAlert }
    ]
  },
  {
    section: 'LEARNING',
    items: [
      { label: 'My Tasks', icon: ClipboardList, badge: '3' },
      { label: 'LeetCode', icon: Code2 },
      { label: 'Quiz Tests', icon: ListChecks },
      { label: 'My Notes', icon: BookOpen },
      { label: 'Syllabus Tracker', icon: Compass }
    ]
  },
  {
    section: 'PERFORMANCE',
    items: [
      { label: 'My Performance Reports', icon: BarChart3 },
      { label: 'Leaderboard', icon: Trophy },
      { label: 'Friends', icon: Users }
    ]
  }
];

const SAMPLE_TASKS = [
  {
    code: 'W4D7T14C_A — First Non-Repeating Character',
    batch: 'Mother Theresa 3 Placement Batch',
    marks: 30,
    coins: 450,
    xp: 675,
    tag: 'NEW',
    level: 'SaRu IDE · Easy',
    meta: '4 Cases · TC O(N) · SC O(N)',
    due: '25/12/26 · 11:30 AM'
  },
  {
    code: 'W4D7T13C_A — Subarray Sum Equals K',
    batch: 'Mother Theresa 3 Placement Batch',
    marks: 30,
    coins: 600,
    xp: 900,
    tag: 'FESTIVAL 3X',
    level: 'SaRu IDE · Medium',
    meta: '6 Cases · TC O(N) · SC O(N)',
    due: '25/12/26 · 01:00 PM'
  },
  {
    code: 'W4D7T12C_A — Longest Consecutive Sequence',
    batch: 'Mother Theresa 3 Placement Batch',
    marks: 40,
    coins: 750,
    xp: 1125,
    tag: 'BONUS',
    level: 'SaRu IDE · Medium',
    meta: '5 Cases · TC O(N) · SC O(N)',
    due: '25/12/26 · 04:00 PM'
  }
];

const StudentThemePreview = () => {
  const { slug } = useParams();
  const [searchParams] = useSearchParams();
  const [theme, setTheme] = useState(() => {
    const pPrimary = searchParams.get('primary');
    const pAccent = searchParams.get('accent');
    const pName = searchParams.get('name');
    if (pPrimary && pName) {
      return {
        name: pName,
        slug: slug || 'festival-preview',
        monthLabel: searchParams.get('month') || 'Festival',
        festivalDateLabel: searchParams.get('day') || '',
        bannerLabel: searchParams.get('banner') || `${pName} Week`,
        description: searchParams.get('desc') || 'Live sample preview of the student portal.',
        rarity: searchParams.get('rarity') || 'Mythic',
        status: searchParams.get('status') || 'draft',
        postFestivalMode: searchParams.get('mode') || 'paid',
        postFestivalPrice: Number(searchParams.get('price') || 7500),
        palette: {
          primary: pPrimary,
          accent: pAccent || pPrimary,
          surfaceTint: searchParams.get('tint') || '#fef2f2'
        }
      };
    }
    return null;
  });
  const [loading, setLoading] = useState(!theme);
  const [isDark, setIsDark] = useState(() => (
    String(slug || '').toLowerCase().includes('christmas') ||
    (typeof document !== 'undefined' && document.documentElement.classList.contains('dark'))
  ));
  const [releasing, setReleasing] = useState(false);

  useEffect(() => {
    let active = true;
    const loadTheme = async () => {
      try {
        const { data } = await axios.get('/festival-themes');
        const list = Array.isArray(data?.themes) ? data.themes : [];
        const target = String(slug || '').toLowerCase();
        const found = list.find(
          (t) => String(t.slug || '').toLowerCase() === target || String(t._id || '') === slug
        );
        if (active && found) {
          setTheme(found);
          document.title = `Preview: ${found.name} — SRMS27 Student Panel`;
        }
      } catch (err) {
        console.warn('[ThemePreview] fetch error:', err?.message);
      } finally {
        if (active) setLoading(false);
      }
    };
    loadTheme();
    return () => {
      active = false;
    };
  }, [slug]);

  useEffect(() => {
    if (theme?.palette?.primary) {
      applyCustomThemeVars(theme.slug || slug || 'festival-preview', theme.palette);
    }
    return () => {
      clearCustomThemeVars('Emerald');
    };
  }, [theme, slug]);

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) root.classList.add('dark');
    else root.classList.remove('dark');
  }, [isDark]);

  const isChristmas = useMemo(
    () => String(theme?.slug || slug || '').toLowerCase().includes('christmas'),
    [theme?.slug, slug]
  );

  const primary = theme?.palette?.primary || '#dc2626';
  const accent = theme?.palette?.accent || '#10b981';
  const primaryText = getReadableTextColor(primary);
  const accentText = getReadableTextColor(accent);
  const atm = useMemo(() => resolveFestivalAtmosphere(theme?.slug || slug || ''), [theme?.slug, slug]);
  const heroBg = isChristmas
    ? 'linear-gradient(125deg, #450a0a 0%, #991b1b 38%, #064e3b 78%, #065f46 100%)'
    : `linear-gradient(125deg, ${mixHex(primary, '#09090f', 0.62)} 0%, ${mixHex(primary, '#09090f', 0.25)} 45%, ${mixHex(accent, '#09090f', 0.35)} 100%)`;

  const handleReleaseFromPreview = async () => {
    if (!theme?._id || releasing) return;
    const res = await Swal.fire({
      title: `Release "${theme.name}"?`,
      html: `<p class="text-sm">This theme will become <b>FREE globally</b> for all students &amp; mentors for <b>7 days</b>.</p>`,
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: 'Release Now (7 Days)',
      confirmButtonColor: primary
    });
    if (!res.isConfirmed) return;
    try {
      setReleasing(true);
      await axios.post(`/festival-themes/${theme._id}/release`, {
        durationDays: 7,
        postFestivalMode: theme.postFestivalMode,
        postFestivalPrice: theme.postFestivalPrice
      });
      setTheme((prev) => (prev ? { ...prev, status: 'active' } : prev));
      Swal.fire('Festival Week Live!', `${theme.name} is now active for all users.`, 'success');
    } catch (err) {
      Swal.fire('Error', err.response?.data?.message || 'Unable to release theme.', 'error');
    } finally {
      setReleasing(false);
    }
  };

  if (loading && !theme) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 text-slate-500">
        <Loader2 size={28} className="animate-spin text-rose-500" />
        <p className="text-sm font-bold">Loading Sample Student Panel Preview...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen relative flex flex-col transition-colors duration-500">
      {/* Ambient Festival Effects (e.g., Snowfall + Twinkling Garland for Christmas) */}
      <FestivalAtmosphereOverlay slug={theme?.slug || slug || ''} />

      {/* Top Admin Preview Control Ribbon */}
      <div
        className="sticky top-0 z-[60] px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-white shadow-lg border-b border-white/20 backdrop-blur-md"
        style={{
          background: `linear-gradient(90deg, ${primary}ee 0%, #0f172aee 55%, ${accent}ee 100%)`
        }}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/20 border border-white/30 text-[10px] font-black uppercase tracking-wider shrink-0">
            {isChristmas ? <Snowflake size={12} className="animate-spin" style={{ animationDuration: '6s' }} /> : <Palette size={12} />}
            Sample Student Preview
          </span>
          <span className="text-xs sm:text-sm font-black truncate">
            {theme?.name || slug}
          </span>
          {theme?.rarity && (
            <span className="hidden sm:inline-flex px-2 py-0.5 rounded-full bg-black/30 text-[10px] font-black uppercase">
              {theme.rarity}
            </span>
          )}
          {theme?.status === 'active' && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500 text-white text-[10px] font-black uppercase">
              <CheckCircle2 size={11} /> Live
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setIsDark((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-xs font-bold cursor-pointer transition-all"
            title="Toggle Light / Dark mode"
          >
            {isDark ? <Sun size={13} /> : <Moon size={13} />}
            <span className="hidden sm:inline">{isDark ? 'Light' : 'Dark'}</span>
          </button>

          {theme?._id && theme.status !== 'active' && (
            <button
              type="button"
              onClick={handleReleaseFromPreview}
              disabled={releasing}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white text-slate-900 hover:bg-amber-50 text-xs font-black shadow-sm cursor-pointer disabled:opacity-60"
            >
              {releasing ? <Loader2 size={13} className="animate-spin" /> : <Play size={13} />}
              Release Week
            </button>
          )}

          <button
            type="button"
            onClick={() => window.close()}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-black/30 hover:bg-black/45 border border-white/20 text-xs font-bold cursor-pointer"
            title="Close preview tab"
          >
            <X size={13} />
            <span className="hidden sm:inline">Close</span>
          </button>
        </div>
      </div>

      {/* Main Student Panel Shell */}
      <div className="flex-1 flex relative">
        {/* Left Student Sidebar (Exact Layout.jsx rules: left scrollbar, no bottom scrollbar, macOS Dock breakout outside right edge) */}
        <aside className="hidden lg:flex flex-col w-64 shrink-0 glass-panel rounded-none border-y-0 border-l-0 sticky top-[45px] h-[calc(100vh-45px)] overflow-visible z-50">
          {/* Brand Logo */}
          <div className="px-4 py-4 border-b border-slate-200/40 dark:border-white/10 flex items-center gap-3">
            <div
              className="w-11 h-11 rounded-2xl flex items-center justify-center shadow-lg brand-logo-3d bg-white shrink-0"
              style={{ boxShadow: `0 8px 20px -6px ${primary}88` }}
            >
              <span className="text-sm font-black tracking-tight" style={{ color: primary }}>SR</span>
            </div>
            <div className="min-w-0">
              <div className="text-base font-black tracking-tight leading-none brand-title-3d text-slate-900 dark:text-white">
                SRMS27
              </div>
              <div
                className="text-[9px] font-black uppercase tracking-wider mt-0.5 leading-tight brand-sub-3d"
                style={{ color: accent }}
              >
                SaRu&apos;s Management System
              </div>
            </div>
          </div>

          {/* Nav List: dir="rtl" moves scrollbar to LEFT edge; lg:pr-[84px] lg:-mr-[84px] lets macOS Dock zoom OUTSIDE sidebar with NO bottom scrollbar */}
          <nav
            dir="rtl"
            className="flex-1 overflow-y-auto overflow-x-hidden sidebar-left-scrollbar py-3 lg:pr-[84px] lg:-mr-[84px]"
          >
            <div dir="ltr" className="lg:pl-4 lg:pr-3 w-full space-y-4">
              {SAMPLE_NAV.map((group) => (
                <div key={group.section}>
                  <p className="px-2 mb-1.5 text-[10px] font-black uppercase tracking-wider text-slate-400 dark:text-slate-500">
                    {group.section}
                  </p>
                  <div className="sidebar-dock-list space-y-1">
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      return (
                        <div
                          key={item.label}
                          className={`sidebar-dock-item flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl border text-xs font-bold cursor-pointer select-none ${
                            item.active
                              ? 'text-white shadow-md'
                              : 'border-transparent text-slate-700 dark:text-slate-200 hover:bg-white/60 dark:hover:bg-white/10'
                          }`}
                          style={
                            item.active
                              ? {
                                  background: `linear-gradient(135deg, ${primary} 0%, ${accent} 100%)`,
                                  borderColor: 'rgba(255,255,255,0.35)',
                                  boxShadow: `0 6px 18px -6px ${primary}99`
                                }
                              : undefined
                          }
                        >
                          <span className="flex items-center gap-2.5 truncate">
                            <Icon size={15} className="sidebar-dock-icon shrink-0" />
                            <span className="truncate">{item.label}</span>
                          </span>
                          {item.badge && (
                            <span
                              className="px-1.5 py-0.5 rounded-full text-[9px] font-black text-white"
                              style={{ backgroundColor: item.active ? 'rgba(255,255,255,0.28)' : primary }}
                            >
                              {item.badge}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </nav>

          {/* Festive Sidebar Footer */}
          <div className="p-3 border-t border-slate-200/40 dark:border-white/10">
            <div
              className="rounded-2xl p-3 text-white text-[11px] font-bold shadow-md flex items-center gap-2.5"
              style={{ background: `linear-gradient(135deg, ${primary} 0%, ${accent} 100%)` }}
            >
              {isChristmas ? <Gift size={18} className="shrink-0" /> : <Sparkles size={18} className="shrink-0" />}
              <div className="min-w-0">
                <p className="font-black truncate leading-tight">{theme?.bannerLabel || theme?.name}</p>
                <p className="text-[10px] opacity-85 truncate">Preview Active</p>
              </div>
            </div>
          </div>
        </aside>

        {/* Right Content Column */}
        <div className="flex-1 min-w-0 flex flex-col">
          {/* Student Top Navbar */}
          <header className="sticky top-[45px] z-30 h-16 px-4 sm:px-6 flex items-center justify-between gap-3 border-b backdrop-blur-xl">
            <div className="flex items-center gap-2 min-w-0">
              <h1 className="text-base sm:text-lg font-black text-slate-900 dark:text-white truncate">
                Dashboard
              </h1>
              {atm?.greeting && (
                <span
                  className="hidden sm:inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[10px] font-black uppercase"
                  style={{
                    backgroundColor: `${primary}22`,
                    borderColor: `${primary}55`,
                    color: isDark ? mixHex(primary, '#ffffff', 0.65) : mixHex(primary, '#0f172a', 0.25)
                  }}
                >
                  {isChristmas ? <Snowflake size={11} /> : <Sparkles size={11} />}
                  {atm.greeting}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 text-[11px] font-bold">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                24 Online
              </span>
              <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/70 dark:bg-white/10 border border-slate-200/70 dark:border-white/15 text-[11px] font-bold text-slate-700 dark:text-slate-200">
                <Clock size={12} /> 02:18:45
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-500/40 text-amber-700 dark:text-amber-300 text-[11px] font-black">
                <GoldCoinIcon size={13} /> 5,866 Coins
              </span>
              <span className="hidden lg:inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/60 dark:bg-white/10 border border-slate-200/70 dark:border-white/10 text-[11px] font-bold text-slate-600 dark:text-slate-300">
                <VolumeX size={12} /> DND
              </span>
              <button type="button" className="hidden sm:flex p-1.5 rounded-full bg-white/60 dark:bg-white/10 border border-slate-200/70 dark:border-white/10 text-slate-600 dark:text-slate-200">
                <Volume2 size={14} />
              </button>
              <button type="button" className="relative p-1.5 rounded-full bg-white/60 dark:bg-white/10 border border-slate-200/70 dark:border-white/10 text-slate-600 dark:text-slate-200">
                <Bell size={14} />
                <span className="absolute -top-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-rose-500 text-white text-[8px] font-black flex items-center justify-center">3</span>
              </button>
              <div className="flex items-center gap-2 pl-1">
                <div className="hidden sm:block text-right leading-tight">
                  <p className="text-[11px] font-black text-slate-900 dark:text-white">AARAV.K</p>
                  <span
                    className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded-full text-[9px] font-black text-white"
                    style={{ background: `linear-gradient(90deg, ${primary}, ${accent})` }}
                  >
                    <Crown size={9} /> Legend
                  </span>
                </div>
                <div
                  className="w-9 h-9 rounded-full p-0.5 shadow-md"
                  style={{ background: `linear-gradient(135deg, ${primary}, ${accent})` }}
                >
                  <div className="w-full h-full rounded-full bg-slate-900 text-white flex items-center justify-center text-xs font-black">
                    AK
                  </div>
                </div>
              </div>
            </div>
          </header>

          {/* Main Dashboard Body */}
          <main className="p-4 sm:p-6 space-y-5 max-w-[1400px] w-full mx-auto relative z-10">
            {/* Hero Student Welcome Banner */}
            <div
              className="rounded-3xl p-5 sm:p-6 text-white shadow-xl border border-white/20 relative overflow-hidden"
              style={{ background: heroBg }}
            >
              {/* Soft decorative shimmer orb */}
              <div
                className="pointer-events-none absolute -top-12 -right-12 w-56 h-56 rounded-full blur-3xl opacity-45"
                style={{ backgroundColor: accent }}
              />
              <div
                className="pointer-events-none absolute -bottom-14 left-1/3 w-48 h-48 rounded-full blur-3xl opacity-35"
                style={{ backgroundColor: primary }}
              />

              <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
                <div className="flex items-center gap-4">
                  <div
                    className="w-16 h-16 sm:w-20 sm:h-20 rounded-full p-1 shadow-xl shrink-0"
                    style={{ background: `linear-gradient(135deg, ${accent}, #facc15, ${primary})` }}
                  >
                    <div className="w-full h-full rounded-full bg-slate-950 flex items-center justify-center text-xl font-black">
                      AK
                    </div>
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2 mb-1.5">
                      <span className="px-2.5 py-0.5 rounded-full bg-white/15 border border-white/25 text-[10px] font-black uppercase tracking-wider">
                        SRMS27 Student Portal
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/25 border border-emerald-400/40 text-[10px] font-black uppercase tracking-wider">
                        Cluster A
                      </span>
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black uppercase tracking-wider shadow-sm">
                        {isChristmas ? <Snowflake size={11} /> : <Sparkles size={11} />}
                        {theme?.bannerLabel || theme?.name} · 3X Coins
                      </span>
                    </div>
                    <h2 className="text-2xl sm:text-3xl font-black tracking-tight">
                      Hello, AARAV.K! {atm?.greeting || ''}
                    </h2>
                    <p className="text-xs text-white/80 mt-0.5">
                      {theme?.description || "SaRu's Management System · Sample Student Dashboard Preview"}
                    </p>
                  </div>
                </div>

                {/* Stat Chips */}
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-2.5 shrink-0">
                  <div className="rounded-2xl bg-black/30 backdrop-blur-md border border-white/15 px-3.5 py-2 flex items-center gap-2.5">
                    <Flame size={16} className="text-amber-300" />
                    <div>
                      <p className="text-[9px] uppercase font-bold text-white/60">Streak</p>
                      <p className="text-sm font-black">28 Days</p>
                    </div>
                  </div>
                  <div className="rounded-2xl bg-black/30 backdrop-blur-md border border-white/15 px-3.5 py-2 flex items-center gap-2.5">
                    <Crown size={16} className="text-yellow-300" />
                    <div>
                      <p className="text-[9px] uppercase font-bold text-white/60">League</p>
                      <p className="text-sm font-black">Diamond</p>
                    </div>
                  </div>
                  <div className="rounded-2xl bg-black/30 backdrop-blur-md border border-white/15 px-3.5 py-2 flex items-center gap-2.5">
                    <Sparkles size={16} className="text-sky-300" />
                    <div>
                      <p className="text-[9px] uppercase font-bold text-white/60">Level</p>
                      <p className="text-sm font-black">Lvl 29</p>
                    </div>
                  </div>
                  <div className="rounded-2xl bg-black/30 backdrop-blur-md border border-white/15 px-3.5 py-2 flex items-center gap-2.5">
                    <GoldCoinIcon size={16} />
                    <div>
                      <p className="text-[9px] uppercase font-bold text-white/60">Coins 3X</p>
                      <p className="text-sm font-black text-amber-200">5,866</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Festival Bonus Announcement Bar */}
            <div className="glass-panel p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 border-2" style={{ borderColor: `${primary}44` }}>
              <div className="flex items-center gap-3">
                <div
                  className="w-11 h-11 rounded-2xl text-white flex items-center justify-center shadow-md shrink-0"
                  style={{ background: `linear-gradient(135deg, ${primary}, ${accent})` }}
                >
                  {isChristmas ? <Gift size={20} /> : <Sparkles size={20} />}
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-black text-slate-900 dark:text-white">
                      {theme?.bannerLabel || theme?.name} • 3X Festival Coins
                    </p>
                    <span
                      className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase text-white"
                      style={{ backgroundColor: accent }}
                    >
                      {theme?.monthLabel} {theme?.festivalDateLabel ? `· ${theme.festivalDateLabel}` : ''}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                    3× Check-In (+30 Coins) · 3× Each Task Coins · 3× Workload Bonus Milestones
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="btn-primary px-4 py-2 text-xs font-black uppercase tracking-wider shrink-0"
              >
                Earn 3X Festival Coins →
              </button>
            </div>

            {/* 3-Column Metrics Row */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              {/* Task Completion Card */}
              <div
                className="lg:col-span-4 rounded-3xl p-5 text-white shadow-lg flex items-center justify-between gap-4"
                style={{ background: `linear-gradient(135deg, ${accent} 0%, ${primary} 120%)` }}
              >
                <div>
                  <p className="text-xs font-black uppercase tracking-wider opacity-85">Task Completion</p>
                  <p className="text-3xl font-black mt-1">98%</p>
                  <div className="mt-3 space-y-1 text-xs font-bold opacity-95">
                    <p>● Completed: 424</p>
                    <p>● Pending: 7</p>
                  </div>
                </div>
                <div className="w-24 h-24 rounded-full border-[10px] border-white/90 border-t-white/30 flex flex-col items-center justify-center shrink-0">
                  <span className="text-[10px] font-bold uppercase opacity-80">Done</span>
                  <span className="text-xl font-black">98%</span>
                </div>
              </div>

              {/* Student ID Card */}
              <div
                className="lg:col-span-5 rounded-3xl p-5 text-white shadow-lg flex flex-col justify-between"
                style={{ background: `linear-gradient(135deg, ${primary} 0%, #0f172a 140%)` }}
              >
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-[10px] font-black uppercase tracking-wider opacity-75">Student ID Card</p>
                    <p className="text-lg font-black">SRMS27 Base · Cluster A</p>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-white/20 text-[10px] font-black uppercase">
                    Active
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mt-4 pt-3 border-t border-white/20 text-xs">
                  <div>
                    <p className="text-[9px] uppercase opacity-70">Name</p>
                    <p className="font-black">AARAV.K</p>
                  </div>
                  <div>
                    <p className="text-[9px] uppercase opacity-70">Roll No</p>
                    <p className="font-black">24HR1A3121</p>
                  </div>
                  <div>
                    <p className="text-[9px] uppercase opacity-70">Rank</p>
                    <p className="font-black">#16 Global</p>
                  </div>
                </div>
              </div>

              {/* Theme Palette Spec Card */}
              <div className="lg:col-span-3 glass-panel p-5 flex flex-col justify-between gap-3">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Theme Specification
                  </p>
                  <p className="text-sm font-black text-slate-900 dark:text-white mt-0.5 truncate">
                    {theme?.name}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <div className="flex-1 rounded-xl p-2 text-center border border-black/10 text-white text-[9px] font-mono font-bold" style={{ backgroundColor: primary }}>
                    {primary}
                  </div>
                  <div className="flex-1 rounded-xl p-2 text-center border border-black/10 text-white text-[9px] font-mono font-bold" style={{ backgroundColor: accent }}>
                    {accent}
                  </div>
                </div>
                <div className="flex items-center justify-between text-[11px] font-bold text-slate-600 dark:text-slate-300">
                  <span>After Week:</span>
                  <span className="inline-flex items-center gap-1 font-black text-amber-600 dark:text-amber-400">
                    {theme?.postFestivalMode === 'free' ? 'FREE' : (
                      <>{Number(theme?.postFestivalPrice || 0).toLocaleString()} <GoldCoinIcon size={12} /></>
                    )}
                  </span>
                </div>
              </div>
            </div>

            {/* Workload Bonus Milestones Preview */}
            <div className="glass-panel p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Trophy size={18} style={{ color: primary }} />
                  <h3 className="text-sm font-black text-slate-900 dark:text-white">
                    SaRu Workload Bonus — Sample Progress (54%)
                  </h3>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-500 dark:text-slate-400">
                  <Calendar size={13} /> Ends 11:59 PM IST
                </span>
              </div>
              <div className="w-full h-2.5 rounded-full bg-slate-200/80 dark:bg-white/10 overflow-hidden">
                <div
                  className="h-full rounded-full transition-all"
                  style={{ width: '54%', background: `linear-gradient(90deg, ${primary}, ${accent})` }}
                />
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {[
                  { pct: '25%', coins: '+3,000', state: 'claimable' },
                  { pct: '50%', coins: '+6,000', state: 'claimable' },
                  { pct: '75%', coins: '+15,000', state: 'locked' },
                  { pct: '100%', coins: '+30,000', state: 'locked' }
                ].map((m) => (
                  <div
                    key={m.pct}
                    className={`rounded-xl px-3 py-2 text-center border text-xs transition-all ${
                      m.state === 'claimable'
                        ? 'bg-gradient-to-r from-emerald-500 to-teal-500 border-emerald-300 text-white shadow-md shadow-emerald-500/25'
                        : 'bg-white/50 dark:bg-white/5 border-slate-200/70 dark:border-white/10 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <p className="text-[10px] font-black uppercase">
                      {m.state === 'claimable' ? `CLAIM ${m.pct}` : m.pct}
                    </p>
                    <p className="font-black mt-0.5">{m.coins} Coins</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Sample Task Cards Grid */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {SAMPLE_TASKS.map((task) => (
                <div key={task.code} className="glass-panel p-4 flex flex-col gap-3 card-hover">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase"
                      style={{ backgroundColor: accent, color: accentText }}
                    >
                      Cluster A
                    </span>
                    <span
                      className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase"
                      style={{ backgroundColor: primary, color: primaryText }}
                    >
                      {task.tag}
                    </span>
                  </div>
                  <div>
                    <h4 className="text-sm font-black text-slate-900 dark:text-white leading-snug">
                      {task.code}
                    </h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{task.batch}</p>
                  </div>
                  <div className="rounded-xl p-2.5 bg-slate-50/80 dark:bg-white/5 border border-slate-200/60 dark:border-white/10 flex items-center justify-between text-xs">
                    <span className="font-black text-slate-700 dark:text-slate-200">{task.marks} Marks</span>
                    <span className="font-black text-amber-600 dark:text-amber-400 flex items-center gap-1">
                      <GoldCoinIcon size={12} /> +{task.coins} · +{task.xp} XP
                    </span>
                  </div>
                  <p className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                    {task.level} · {task.meta}
                  </p>
                  <div className="mt-auto pt-1 flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold text-slate-400 truncate">Due {task.due}</span>
                    <button
                      type="button"
                      className="btn-primary px-3 py-1.5 text-[11px] font-black inline-flex items-center gap-1 shrink-0"
                    >
                      <ExternalLink size={11} /> Solve in IDE
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </main>
        </div>
      </div>
    </div>
  );
};

export default StudentThemePreview;
