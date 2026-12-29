import { useState, useEffect, useRef, useCallback } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import {
  LayoutDashboard, Users, BookOpen, FileText, CheckCircle,
  LogOut, Menu, X, User as UserIcon, Sun, Moon, Clock, Gamepad2, MessageCircle, Bell, BellOff, Code, Trophy, Calendar, Monitor,
  Briefcase, ChevronDown, ChevronRight, Palette, Network, ShieldCheck, ShieldAlert, Activity, Lock, UserCheck, ArrowLeftRight,
  AlertTriangle, Share2, Building2, BarChart3, Volume2, Play, RotateCcw, Layers, Scale, ClipboardCheck, Landmark, Wrench, Smartphone, ScanLine, Maximize2, Loader2, Sliders, Star, RefreshCw, Disc3, Timer
} from 'lucide-react';
import Swal from 'sweetalert2';
import { soundManager, SOUND_PRESETS, NOTIFICATION_EVENT_TYPES } from '../utils/soundManager';
import Loader from './Loader';
import { useGlobalBatch } from '../context/GlobalBatchContext';
import BatchSelectionModal from './BatchSelectionModal';
import StudentMobileBlocker from './StudentMobileBlocker';
import GoldCoinIcon, { getGoldCoinHtml } from './GoldCoinIcon';
import ClusterBadge from './ClusterBadge';
import SaruAiAvatar from './SaruAiAvatar';
import FocusModeMonitorPanel from './FocusModeMonitorPanel';
import SidebarEditorModal from './SidebarEditorModal';
import KeepAliveOutlet from './KeepAliveOutlet';
import {
  applySidebarCustomization,
  loadLocalSidebarPreferences,
  saveLocalSidebarPreferences
} from '../utils/sidebarCustomization';
import { invalidateCacheForRoute, invalidateCacheForSocketEvent, markManualReloadActive } from '../utils/clientApiCache';
import { applyCustomThemeVars } from '../utils/festivalTheme';
import FestivalAtmosphereOverlay from './FestivalAtmosphereOverlay';
import { triggerInternalPageReload } from '../utils/useInternalReload';
import {
  PET_EMOJIS,
  getBorderPreviewClass,
  getEffectRingClass,
  getTitleEffectClass
} from '../utils/gamificationCosmetics';
import { resolveMediaUrl, handleMediaImgError } from '../utils/mediaUrl';
import { isSundayIST } from '../utils/taskFormatter';
import DoubleCoinsCelebration from './DoubleCoinsCelebration';
import ClassStudentSpinWheelModal from './ClassStudentSpinWheelModal';
import DemoReviewPopupModal from './DemoReviewPopupModal';
import ClassTimerPopup from './ClassTimerPopup';
import NewYearBadge from './newyear/NewYearBadge';
import NewYearAmbientBackdrop from './newyear/NewYearAmbientBackdrop';
import { useNewYearTheme } from './newyear/NewYearThemeContext';

const themeDisplayNames = {
  Emerald: 'Emerald Classic',
  Ocean: 'Abyssal Atlantis',
  Midnight: 'Astral Midnight',
  Sakura: 'Kyoto Sakura',
  Aurora: 'Aurora Borealis',
  Solar: 'Solar Corona',
  NeonTokyo: 'Neon Tokyo 2099',
  Inferno: 'Flame Inferno',
  Obsidian: 'Void Obsidian',
  InfinityVoid: 'Infinity Domain',
  SunBreathing: 'Sun Breathing',
  ShadowMonarch: 'Shadow Monarch',
  Amber: 'Legendary Gold',
  Amethyst: 'Master Purple',
  Cyber: 'Cosmic Diamond',
  Crimson: 'Ruby Sovereign',
  Mint: 'Forest Sovereign'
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

const formatNotifTime = (time) => {
  if (!time) return 'Just now';
  const d = new Date(time);
  if (isNaN(d.getTime())) return 'Just now';
  let hours = d.getHours();
  const minutes = String(d.getMinutes()).padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12 || 12;
  return `${hours}:${minutes} ${ampm}`;
};

const Layout = () => {
  const {
    user,
    updateUser,
    logout,
    refreshUser,
    returnStaffSession,
    isTestStudentTab,
    tabTestBatchName,
    openTestStudentNewTab,
    closeTestStudentTab,
    exitTestStudentPanel,
    updateBatchFocusModeState,
    socket,
    maintenanceMode,
    setMaintenanceMode,
    refreshMaintenanceMode,
    customPanelName: authPanelName,
    customPanelSubheading: authPanelSubheading,
    setStudentSessionCheckedIn
  } = useAuth();
  const [launchingTestStudent, setLaunchingTestStudent] = useState(false);
  const [testClusterOpen, setTestClusterOpen] = useState(false);
  const [switchingTestCluster, setSwitchingTestCluster] = useState(false);
  const [testClusterTier, setTestClusterTier] = useState('A');
  const [testClusterPrefs, setTestClusterPrefs] = useState({
    workloadPercent: 100,
    excludeSundayWorkload: false,
    excludeFestivalWorkload: false,
    excludeDailyWfhWorkload: false
  });
  const [togglingFocusMode, setTogglingFocusMode] = useState(false);
  const [focusModalOpen, setFocusModalOpen] = useState(false);
  const [sidebarEditorOpen, setSidebarEditorOpen] = useState(false);
  const [classWheelOpen, setClassWheelOpen] = useState(false);
  const [liveClassWheelSession, setLiveClassWheelSession] = useState(null);
  const [reloadingInternal, setReloadingInternal] = useState(false);
  const [routeReloadNonces, setRouteReloadNonces] = useState({});
  const [localSidebarPrefs, setLocalSidebarPrefs] = useState(() => loadLocalSidebarPreferences(user));
  useEffect(() => {
    setLocalSidebarPrefs(user?.sidebarPreferences ?? loadLocalSidebarPreferences(user));
  }, [user?._id, user?.role, user?.sidebarPreferences]);
  const [maintenanceNowMs, setMaintenanceNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!maintenanceMode?.enabled) return;
    setMaintenanceNowMs(Date.now());
    const id = setInterval(() => {
      const now = Date.now();
      setMaintenanceNowMs(now);
      if (maintenanceMode?.endsAt && now >= new Date(maintenanceMode.endsAt).getTime()) {
        setMaintenanceMode({ enabled: false, endsAt: null, message: '', startedAt: null, startedByName: '' });
        refreshMaintenanceMode?.();
      }
    }, 1000);
    return () => clearInterval(id);
  }, [maintenanceMode?.enabled, maintenanceMode?.endsAt]);

  const maintenanceEndsMs = maintenanceMode?.endsAt ? new Date(maintenanceMode.endsAt).getTime() : null;
  const maintenanceRemainingSec = maintenanceEndsMs ? Math.max(0, Math.ceil((maintenanceEndsMs - maintenanceNowMs) / 1000)) : 0;
  const isStudentUnderMaintenance = Boolean(
    user?.role === 'student' &&
    maintenanceMode?.enabled &&
    (!maintenanceEndsMs || maintenanceEndsMs > maintenanceNowMs)
  );
  const { selectedBatchId, selectedBatchName, selectedBatch, batchesList, openBatchModal, refreshBatches, isBatchClosed: contextIsBatchClosed } = useGlobalBatch();
  const activeBatch = selectedBatch || batchesList.find(b => b._id === selectedBatchId) || batchesList[0];
  const isBatchClosed = contextIsBatchClosed || (activeBatch 
    ? ((activeBatch.status || '').toLowerCase() === 'completed' || (activeBatch.endDate && new Date(activeBatch.endDate) <= new Date()))
    : false);
  const customPanelName = user?.role === 'admin' 
    ? 'SRAC 2.0' 
    : user?.role === 'mentor'
    ? "SRMS - SaRu's Management System"
    : (authPanelName || activeBatch?.panelName?.trim() || 'SRMS');
  const customPanelSubheading = user?.role === 'admin' 
    ? 'SR Admin Console & Maintenance System' 
    : user?.role === 'mentor'
    ? "SaRu's Management System"
    : (authPanelSubheading || activeBatch?.panelSubheading?.trim() || "SaRu's Management System");
  const navigate = useNavigate();
  const location = useLocation();
  const pathnameRef = useRef(location.pathname);
  pathnameRef.current = location.pathname;
  const userRef = useRef(user);
  userRef.current = user;

  const handleLaunchTestStudentPanel = () => {
    const targetBatchId = activeBatch?._id || selectedBatchId;
    if (!targetBatchId || launchingTestStudent) return;
    setLaunchingTestStudent(true);
    const opened = openTestStudentNewTab(targetBatchId);
    if (!opened) {
      Swal.fire('Pop-up Blocked', 'Please allow pop-ups in your browser to open SaRu AI - student in a new tab.', 'info');
    }
    setTimeout(() => setLaunchingTestStudent(false), 400);
  };

  const handleExitTestStudentPanel = async () => {
    if (isTestStudentTab) {
      await closeTestStudentTab();
      return;
    }
    const returnRoute = await exitTestStudentPanel();
    navigate(returnRoute || '/', { replace: true });
  };

  const openTestClusterSwitcher = async () => {
    const nextOpen = !testClusterOpen;
    setTestClusterOpen(nextOpen);
    if (!nextOpen) return;
    const activeBatchId = activeBatch?._id || user?.testBatchId || checkInAccess?.batchId || '';
    try {
      const { data } = await axios.get(
        `/clusters/student/available${activeBatchId ? `?batchId=${activeBatchId}` : ''}`,
        { _skipOutagePopup: true, timeout: 6000 }
      );
      const entry = (data?.batches || [])[0];
      if (entry?.currentCluster) {
        const isB = /B/i.test(entry.currentCluster.tier || entry.currentCluster.name || '') ||
          entry.currentCluster.workloadType === 'flexible';
        setTestClusterTier(isB ? 'B' : 'A');
        if (entry.currentPreferences) {
          setTestClusterPrefs({
            workloadPercent: Number(entry.currentPreferences.workloadPercent) || 100,
            excludeSundayWorkload: Boolean(entry.currentPreferences.excludeSundayWorkload),
            excludeFestivalWorkload: Boolean(entry.currentPreferences.excludeFestivalWorkload),
            excludeDailyWfhWorkload: Boolean(entry.currentPreferences.excludeDailyWfhWorkload)
          });
        }
      }
    } catch {
      const curName = String(checkInAccess?.cluster?.name || '');
      setTestClusterTier(/B/i.test(curName) ? 'B' : 'A');
    }
  };

  const handleApplyTestClusterSwitch = async () => {
    const targetBatchId = activeBatch?._id || user?.testBatchId || checkInAccess?.batchId || selectedBatchId;
    if (!targetBatchId || switchingTestCluster) return;
    try {
      setSwitchingTestCluster(true);
      const { data } = await axios.post('/clusters/test-student/switch', {
        batchId: targetBatchId,
        clusterTier: testClusterTier,
        preferences: testClusterTier === 'B' ? testClusterPrefs : undefined
      });
      setTestClusterOpen(false);
      invalidateCacheForSocketEvent('clusters_updated', user?._id);
      await Promise.all([syncAttendanceSession?.(), fetchCounts?.()]);
      window.dispatchEvent(new CustomEvent('ssms_test_cluster_updated', { detail: data }));
    } catch (err) {
      Swal.fire(
        'Switch Failed',
        err.response?.data?.message || 'Unable to switch test student cluster.',
        'error'
      );
    } finally {
      setSwitchingTestCluster(false);
    }
  };

  const handleToggleFocusMode = async (nextState = null) => {
    const targetBatch = activeBatch;
    if (!targetBatch?._id || togglingFocusMode) return;
    const enableTarget = nextState !== null ? Boolean(nextState) : !Boolean(targetBatch.focusModeEnabled);

    if (enableTarget) {
      const confirm = await Swal.fire({
        icon: 'warning',
        title: `Enable Focus Mode for ${targetBatch.batchName}?`,
        html: `<div class="text-left text-xs space-y-1.5">
          <p>Students will be prompted to enter <b>Focus Full-Screen Mode</b> cleanly (no penalty until entered).</p>
          <p>• Once entered, exiting full-screen, pressing <b>Windows key</b>, <b>Alt+Tab</b>, or shifting desktops deducts <b>10% coins</b> immediately + every <b>10 seconds</b> outside.</p>
          <p>• <b>5 violations in a day</b> automatically raises a <b>SaRu AI Warning Card (50% coin penalty)</b>.</p>
        </div>`,
        showCancelButton: true,
        confirmButtonText: 'Enable Focus Mode',
        confirmButtonColor: '#e11d48'
      });
      if (!confirm.isConfirmed) return;
    }

    try {
      setTogglingFocusMode(true);
      const { data } = await axios.put(`/batches/${targetBatch._id}/focus-mode`, { enabled: enableTarget });
      updateBatchFocusModeState({
        batchId: targetBatch._id,
        focusModeEnabled: Boolean(data.focusModeEnabled),
        focusModeStartedAt: data.focusModeStartedAt || null
      });
    } catch (err) {
      Swal.fire('Focus Mode Error', err.response?.data?.message || 'Unable to update Focus Mode.', 'error');
    } finally {
      setTogglingFocusMode(false);
    }
  };
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(window.innerWidth < 1024);
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);

  // Freeze background scrolling when mobile bottom menu is open
  useEffect(() => {
    if (mobileMoreOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [mobileMoreOpen]);

  // Collapsible sidebar sections state
  const [expandedSections, setExpandedSections] = useState(() => {
    try {
      const saved = localStorage.getItem('expandedSections');
      if (saved) return JSON.parse(saved);
    } catch (e) {}
    return {
      Overview: false,
      Academic: false,
      Management: false,
      Operations: false,
      Account: false,
      Main: false,
      Learning: false,
      Performance: false,
      'Batches & Chat': false
    };
  });

  // Pinned sections state (clicked sections that stay open and styled dark)
  const [pinnedSections, setPinnedSections] = useState(() => {
    try {
      const saved = localStorage.getItem('pinnedSections');
      if (saved) return JSON.parse(saved);
    } catch (e) {}
    return {
      Overview: false,
      Academic: false,
      Management: false,
      Operations: false,
      Account: false,
      Main: false,
      Learning: false,
      Performance: false,
      'Batches & Chat': false
    };
  });

  const toggleSection = (label) => {
    setPinnedSections(prev => {
      const isPinned = !prev[label];
      const updatedPinned = { ...prev, [label]: isPinned };
      try {
        localStorage.setItem('pinnedSections', JSON.stringify(updatedPinned));
      } catch (e) {}
      
      // Sync expanded state with pin state
      setExpandedSections(prevExpanded => {
        const updatedExpanded = { ...prevExpanded, [label]: isPinned };
        try {
          localStorage.setItem('expandedSections', JSON.stringify(updatedExpanded));
        } catch (e) {}
        return updatedExpanded;
      });

      return updatedPinned;
    });
  };

  const openSection = (label) => {
    setExpandedSections(prev => {
      if (prev[label]) return prev;
      const updated = { ...prev, [label]: true };
      try {
        localStorage.setItem('expandedSections', JSON.stringify(updated));
      } catch (e) {}
      return updated;
    });
  };

  const closeSection = (label) => {
    if (pinnedSections[label]) return; // If pinned, do not collapse on mouse leave
    setExpandedSections(prev => {
      if (!prev[label]) return prev;
      const updated = { ...prev, [label]: false };
      try {
        localStorage.setItem('expandedSections', JSON.stringify(updated));
      } catch (e) {}
      return updated;
    });
  };

  // --- HSL Shade Generator for Custom Colors ---
  const hexToHSL = (hex) => {
    let r = parseInt(hex.slice(1,3),16)/255, g = parseInt(hex.slice(3,5),16)/255, b = parseInt(hex.slice(5,7),16)/255;
    const max = Math.max(r,g,b), min = Math.min(r,g,b), d = max - min;
    let h = 0, s = 0, l = (max+min)/2;
    if (d !== 0) { s = l > 0.5 ? d/(2-max-min) : d/(max-min); h = max===r ? ((g-b)/d+(g<b?6:0))*60 : max===g ? ((b-r)/d+2)*60 : ((r-g)/d+4)*60; }
    return { h: Math.round(h), s: Math.round(s*100), l: Math.round(l*100) };
  };
  const hslToHex = (h,s,l) => {
    s/=100; l/=100;
    const a = s*Math.min(l,1-l);
    const f = n => { const k=(n+h/30)%12; return Math.round(255*(l-a*Math.max(Math.min(k-3,9-k,1),-1))); };
    return '#'+[f(0),f(8),f(4)].map(x=>x.toString(16).padStart(2,'0')).join('');
  };
  const generateThemeFromHex = (hex) => {
    const { h, s } = hexToHSL(hex);
    const shades = {
      50: hslToHex(h, Math.min(s,30), 97), 100: hslToHex(h, Math.min(s,40), 94),
      200: hslToHex(h, Math.min(s,50), 86), 300: hslToHex(h, Math.min(s,55), 74),
      400: hslToHex(h, s, 60), 500: hex,
      600: hslToHex(h, s, 42), 700: hslToHex(h, s, 34),
      800: hslToHex(h, s, 26), 900: hslToHex(h, s, 20)
    };
    const accent = hslToHex((h+20)%360, s, 50);
    return {
      name: 'Custom', primary: hex, accent,
      shades,
      bgLight: { start: shades[100], middle: shades[50], end: '#ffffff' },
      bgDark: { start: hslToHex(h, Math.min(s,50), 6), middle: hslToHex(h, Math.min(s,40), 3), end: '#010101' }
    };
  };

  const themes = [
    {
      name: 'Emerald',
      primary: '#10b981',
      accent: '#14b8a6',
      shades: { 50: '#f0fdf4', 100: '#dcfce7', 200: '#a7f3d0', 300: '#6ee7b7', 400: '#34d399', 500: '#10b981', 600: '#059669', 700: '#047857', 800: '#065f46', 900: '#064e3b' },
      bgLight: { start: '#dcfce7', middle: '#f0fdf4', end: '#ffffff' },
      bgDark: { start: '#052217', middle: '#02120c', end: '#010604' },
      font: "'Inter', sans-serif",
      radius: '24px',
      btnRadius: '12px',
      glow: '0 8px 30px rgba(16, 185, 129, 0.15)',
      speedMultiplier: '1.0'
    },
    {
      name: 'Ocean',
      primary: '#0ea5e9',
      accent: '#06b6d4',
      shades: { 50: '#f0f9ff', 100: '#e0f2fe', 200: '#bae6fd', 300: '#7dd3fc', 400: '#38bdf8', 500: '#0ea5e9', 600: '#0284c7', 700: '#0369a1', 800: '#075985', 900: '#0c4a6e' },
      bgLight: { start: '#bae6fd', middle: '#e0f2fe', end: '#f8fafc' },
      bgDark: { start: '#031d33', middle: '#020c1a', end: '#00040a' },
      font: "'Outfit', sans-serif",
      radius: '24px',
      btnRadius: '12px',
      glow: '0 0 26px rgba(14, 165, 233, 0.35), 0 0 50px rgba(6, 182, 212, 0.15)',
      speedMultiplier: '1.0'
    },
    {
      name: 'Midnight',
      primary: '#6366f1',
      accent: '#818cf8',
      shades: { 50: '#eef2ff', 100: '#e0e7ff', 200: '#c7d2fe', 300: '#a5b4fc', 400: '#818cf8', 500: '#6366f1', 600: '#4f46e5', 700: '#4338ca', 800: '#3730a3', 900: '#312e81' },
      bgLight: { start: '#c7d2fe', middle: '#e0e7ff', end: '#f8fafc' },
      bgDark: { start: '#0c0a2e', middle: '#05041a', end: '#010107' },
      font: "'Space Grotesk', sans-serif",
      radius: '18px',
      btnRadius: '10px',
      glow: '0 0 24px rgba(99, 102, 241, 0.45), 0 0 48px rgba(129, 140, 248, 0.18)',
      speedMultiplier: '1.1'
    },
    {
      name: 'Sakura',
      primary: '#ec4899',
      accent: '#fb7185',
      shades: { 50: '#fdf2f8', 100: '#fce7f3', 200: '#fbcfe8', 300: '#f9a8d4', 400: '#f472b6', 500: '#ec4899', 600: '#db2777', 700: '#be185d', 800: '#9d174d', 900: '#831843' },
      bgLight: { start: '#fbcfe8', middle: '#fce7f3', end: '#fff5f9' },
      bgDark: { start: '#26081a', middle: '#12030c', end: '#050003' },
      font: "'Playfair Display', serif",
      radius: '28px',
      btnRadius: '14px',
      glow: '0 0 26px rgba(236, 72, 153, 0.45), 0 0 54px rgba(251, 113, 133, 0.18)',
      speedMultiplier: '0.85'
    },
    {
      name: 'Aurora',
      primary: '#14b8a6',
      accent: '#a855f7',
      shades: { 50: '#f0fdfa', 100: '#ccfbf1', 200: '#99f6e4', 300: '#5eead4', 400: '#2dd4bf', 500: '#14b8a6', 600: '#0d9488', 700: '#0f766e', 800: '#115e59', 900: '#134e4a' },
      bgLight: { start: '#99f6e4', middle: '#ede9fe', end: '#f8fafc' },
      bgDark: { start: '#042228', middle: '#110a2c', end: '#020209' },
      font: "'Space Grotesk', sans-serif",
      radius: '22px',
      btnRadius: '12px',
      glow: '0 0 30px rgba(20, 184, 166, 0.45), 0 0 60px rgba(168, 85, 247, 0.28)',
      speedMultiplier: '0.85'
    },
    {
      name: 'Solar',
      primary: '#f97316',
      accent: '#facc15',
      shades: { 50: '#fff7ed', 100: '#ffedd5', 200: '#fed7aa', 300: '#fdba74', 400: '#fb923c', 500: '#f97316', 600: '#ea580c', 700: '#c2410c', 800: '#9a3412', 900: '#7c2d12' },
      bgLight: { start: '#fed7aa', middle: '#fef3c7', end: '#fffdf7' },
      bgDark: { start: '#291202', middle: '#140801', end: '#050200' },
      font: "'Space Grotesk', sans-serif",
      radius: '20px',
      btnRadius: '12px',
      glow: '0 0 30px rgba(249, 115, 22, 0.5), 0 0 58px rgba(250, 204, 21, 0.25)',
      speedMultiplier: '0.9'
    },
    {
      name: 'NeonTokyo',
      primary: '#ec4899',
      accent: '#06b6d4',
      shades: { 50: '#fdf2f8', 100: '#fce7f3', 200: '#fbcfe8', 300: '#f9a8d4', 400: '#f472b6', 500: '#ec4899', 600: '#db2777', 700: '#be185d', 800: '#9d174d', 900: '#831843' },
      bgLight: { start: '#f5d0fe', middle: '#cffafe', end: '#faf5ff' },
      bgDark: { start: '#21042c', middle: '#061529', end: '#020208' },
      font: "'Share Tech Mono', monospace",
      radius: '16px',
      btnRadius: '10px',
      glow: '0 0 30px rgba(236, 72, 153, 0.55), 0 0 60px rgba(6, 182, 212, 0.32)',
      speedMultiplier: '0.8'
    },
    {
      name: 'Inferno',
      primary: '#ef4444',
      accent: '#fb923c',
      shades: { 50: '#fef2f2', 100: '#fee2e2', 200: '#fecaca', 300: '#fca5a5', 400: '#f87171', 500: '#ef4444', 600: '#dc2626', 700: '#b91c1c', 800: '#991b1b', 900: '#7f1d1d' },
      bgLight: { start: '#fecaca', middle: '#ffedd5', end: '#fff8f6' },
      bgDark: { start: '#2b0505', middle: '#160302', end: '#050101' },
      font: "'Cinzel', serif",
      radius: '16px',
      btnRadius: '10px',
      glow: '0 0 32px rgba(239, 68, 68, 0.58), 0 0 62px rgba(251, 146, 60, 0.28)',
      speedMultiplier: '0.8'
    },
    {
      name: 'Obsidian',
      primary: '#8b5cf6',
      accent: '#c084fc',
      shades: { 50: '#f5f3ff', 100: '#ede9fe', 200: '#ddd6fe', 300: '#c4b5fd', 400: '#a78bfa', 500: '#8b5cf6', 600: '#7c3aed', 700: '#6d28d9', 800: '#5b21b6', 900: '#4c1d95' },
      bgLight: { start: '#ddd6fe', middle: '#f1f5f9', end: '#ffffff' },
      bgDark: { start: '#0d061c', middle: '#05020d', end: '#000002' },
      font: "'Space Grotesk', sans-serif",
      radius: '18px',
      btnRadius: '10px',
      glow: '0 0 30px rgba(139, 92, 246, 0.55), 0 0 56px rgba(192, 132, 252, 0.25)',
      speedMultiplier: '1.0'
    },
    {
      name: 'InfinityVoid',
      primary: '#38bdf8',
      accent: '#818cf8',
      shades: { 50: '#f0f9ff', 100: '#e0f2fe', 200: '#bae6fd', 300: '#7dd3fc', 400: '#38bdf8', 500: '#0284c7', 600: '#0369a1', 700: '#1d4ed8', 800: '#1e3a8a', 900: '#0f172a' },
      bgLight: { start: '#bae6fd', middle: '#e0e7ff', end: '#f8faff' },
      bgDark: { start: '#03152e', middle: '#0b0a2a', end: '#010107' },
      font: "'Outfit', sans-serif",
      radius: '22px',
      btnRadius: '14px',
      glow: '0 0 34px rgba(56, 189, 248, 0.55), 0 0 68px rgba(129, 140, 248, 0.3)',
      speedMultiplier: '0.75'
    },
    {
      name: 'SunBreathing',
      primary: '#dc2626',
      accent: '#f59e0b',
      shades: { 50: '#fef2f2', 100: '#fee2e2', 200: '#fecaca', 300: '#fca5a5', 400: '#f87171', 500: '#dc2626', 600: '#b91c1c', 700: '#991b1b', 800: '#7f1d1d', 900: '#450a0a' },
      bgLight: { start: '#fecaca', middle: '#fef3c7', end: '#fffbf5' },
      bgDark: { start: '#2d0606', middle: '#1c0b02', end: '#060101' },
      font: "'Cinzel', serif",
      radius: '20px',
      btnRadius: '12px',
      glow: '0 0 34px rgba(220, 38, 38, 0.6), 0 0 68px rgba(245, 158, 11, 0.32)',
      speedMultiplier: '0.75'
    },
    {
      name: 'ShadowMonarch',
      primary: '#7c3aed',
      accent: '#3b82f6',
      shades: { 50: '#f5f3ff', 100: '#ede9fe', 200: '#ddd6fe', 300: '#c4b5fd', 400: '#a78bfa', 500: '#7c3aed', 600: '#6d28d9', 700: '#5b21b6', 800: '#3b0764', 900: '#1e1b4b' },
      bgLight: { start: '#ddd6fe', middle: '#dbeafe', end: '#f8f7ff' },
      bgDark: { start: '#120329', middle: '#04081c', end: '#000003' },
      font: "'Outfit', sans-serif",
      radius: '18px',
      btnRadius: '12px',
      glow: '0 0 36px rgba(124, 58, 237, 0.62), 0 0 70px rgba(59, 130, 246, 0.3)',
      speedMultiplier: '0.75'
    },
    {
      name: 'Amber',
      primary: '#f59e0b',
      accent: '#eab308',
      shades: { 50: '#fffbeb', 100: '#fef3c7', 200: '#fde68a', 300: '#fcd34d', 400: '#fbbf24', 500: '#f59e0b', 600: '#d97706', 700: '#b45309', 800: '#92400e', 900: '#78350f' },
      bgLight: { start: '#fde68a', middle: '#fef3c7', end: '#fffdf7' },
      bgDark: { start: '#211300', middle: '#110a00', end: '#050200' },
      font: "'Cinzel', serif",
      radius: '20px',
      btnRadius: '14px',
      glow: '0 0 30px rgba(245, 158, 11, 0.5), 0 0 60px rgba(234, 179, 8, 0.2)',
      speedMultiplier: '0.75'
    },
    {
      name: 'Amethyst',
      primary: '#8b5cf6',
      accent: '#6366f1',
      shades: { 50: '#f5f3ff', 100: '#ede9fe', 200: '#ddd6fe', 300: '#c4b5fd', 400: '#a78bfa', 500: '#8b5cf6', 600: '#7c3aed', 700: '#6d28d9', 800: '#5b21b6', 900: '#4c1d95' },
      bgLight: { start: '#ddd6fe', middle: '#ede9fe', end: '#faf8ff' },
      bgDark: { start: '#160d33', middle: '#080518', end: '#020106' },
      font: "'Outfit', sans-serif",
      radius: '18px',
      btnRadius: '12px',
      glow: '0 0 28px rgba(139, 92, 246, 0.5)',
      speedMultiplier: '0.8'
    },
    {
      name: 'Cyber',
      primary: '#22d3ee',
      accent: '#a78bfa',
      shades: { 50: '#ecfeff', 100: '#cffafe', 200: '#a5f3fc', 300: '#67e8f9', 400: '#22d3ee', 500: '#06b6d4', 600: '#0891b2', 700: '#0e7490', 800: '#155e75', 900: '#164e63' },
      bgLight: { start: '#a5f3fc', middle: '#e0f2fe', end: '#f8feff' },
      bgDark: { start: '#061829', middle: '#030b14', end: '#010305' },
      font: "'Share Tech Mono', monospace",
      radius: '20px',
      btnRadius: '14px',
      glow: '0 0 32px rgba(34, 211, 238, 0.5), 0 0 62px rgba(167, 139, 250, 0.22)',
      speedMultiplier: '0.85'
    },
    {
      name: 'Crimson',
      primary: '#e11d48',
      accent: '#f43f5e',
      shades: { 50: '#fff1f2', 100: '#ffe4e6', 200: '#fecdd3', 300: '#fda4af', 400: '#fb7185', 500: '#e11d48', 600: '#be123c', 700: '#9f1239', 800: '#881337', 900: '#4c0519' },
      bgLight: { start: '#fecdd3', middle: '#ffe4e6', end: '#fff8f9' },
      bgDark: { start: '#24040c', middle: '#110206', end: '#040001' },
      font: "'Outfit', sans-serif",
      radius: '20px',
      btnRadius: '14px',
      glow: '0 0 30px rgba(244, 63, 94, 0.5), 0 0 60px rgba(225, 29, 72, 0.2)',
      speedMultiplier: '0.75'
    },
    {
      name: 'Mint',
      primary: '#2dd4bf',
      accent: '#10b981',
      shades: { 50: '#f0fdfa', 100: '#ccfbf1', 200: '#99f6e4', 300: '#5eead4', 400: '#2dd4bf', 500: '#14b8a6', 600: '#0d9488', 700: '#0f766e', 800: '#115e59', 900: '#134e4a' },
      bgLight: { start: '#99f6e4', middle: '#ccfbf1', end: '#f4fffd' },
      bgDark: { start: '#021e14', middle: '#010d08', end: '#000302' },
      font: "'Space Grotesk', sans-serif",
      radius: '20px',
      btnRadius: '14px',
      glow: '0 0 30px rgba(45, 212, 191, 0.45), 0 0 60px rgba(16, 185, 129, 0.2)',
      speedMultiplier: '0.8'
    }
  ];

  const [themeColor, setThemeColor] = useState(() => {
    return localStorage.getItem('theme-color') || 'Emerald';
  });
  const [customColor, setCustomColor] = useState(() => {
    return localStorage.getItem('custom-theme-color') || '#6366f1';
  });
  const [customFont, setCustomFont] = useState(() => {
    return localStorage.getItem('custom-theme-font') || 'Inter';
  });
  const [customFontSize, setCustomFontSize] = useState(() => {
    return localStorage.getItem('custom-theme-fontsize') || '100%';
  });

  const [showThemeMenu, setShowThemeMenu] = useState(false);
  const themeMenuRef = useRef(null);
  const [activeFestivalTheme, setActiveFestivalTheme] = useState(null);
  const activeFestivalThemeRef = useRef(null);
  const storeThemeConfigsRef = useRef({});
  const [userOverrodeFestival, setUserOverrodeFestival] = useState(() => {
    try {
      return localStorage.getItem('ssms_user_theme_override') === '1';
    } catch {
      return false;
    }
  });
  const userOverrodeFestivalRef = useRef(userOverrodeFestival);

  const applyThemeColor = (themeName, isExplicitUserChoice = false) => {
    const activeFest = activeFestivalThemeRef.current;
    const festSlug = activeFest?.slug || '';

    if (isExplicitUserChoice) {
      const pickedIsActiveFest = Boolean(festSlug && themeName === festSlug);
      if (pickedIsActiveFest) {
        userOverrodeFestivalRef.current = false;
        setUserOverrodeFestival(false);
        try { localStorage.removeItem('ssms_user_theme_override'); } catch {}
      } else {
        userOverrodeFestivalRef.current = true;
        setUserOverrodeFestival(true);
        try { localStorage.setItem('ssms_user_theme_override', '1'); } catch {}
      }
    }

    if (activeFest?.palette?.primary && !userOverrodeFestivalRef.current) {
      applyCustomThemeVars(festSlug || 'festival-active', activeFest.palette);
      setThemeColor(festSlug || 'festival-active');
      return;
    }
    // Clear festival theme attribute when student picks a personal theme
    document.documentElement.removeAttribute('data-theme-kind');
    const resolvedInput = themeName || 'Emerald';
    try {
      window.dispatchEvent(new CustomEvent('ssms-theme-changed', { detail: resolvedInput }));
    } catch {}
    const customShopTheme = storeThemeConfigsRef.current[resolvedInput];
    if (customShopTheme?.primary) {
      applyCustomThemeVars(resolvedInput, customShopTheme);
      setThemeColor(resolvedInput);
      return;
    }
    let selected;
    if (resolvedInput === 'Custom') {
      const savedCustom = localStorage.getItem('custom-theme-color') || customColor;
      selected = generateThemeFromHex(savedCustom);
    } else {
      selected = themes.find(t => t.name === resolvedInput) || themes[0];
    }
    const resolvedName = selected.name || resolvedInput;
    document.documentElement.setAttribute('data-theme', resolvedName);
    document.documentElement.style.setProperty('--color-theme-primary', selected.primary);
    document.documentElement.style.setProperty('--color-theme-accent', selected.accent);
    
    // Inject custom fonts and parameters
    if (themeName === 'Custom') {
      const fontVal = localStorage.getItem('custom-theme-font') || customFont;
      const sizeVal = localStorage.getItem('custom-theme-fontsize') || customFontSize;
      document.documentElement.style.setProperty('--font-family-theme', `'${fontVal}', sans-serif`);
      document.documentElement.style.setProperty('--theme-font-size-adjust', sizeVal);
      document.documentElement.style.setProperty('--theme-border-radius', '24px');
      document.documentElement.style.setProperty('--theme-button-border-radius', '12px');
      document.documentElement.style.setProperty('--theme-glow-shadow', 'none');
      document.documentElement.style.setProperty('--theme-speed-multiplier', '1.0');
    } else {
      document.documentElement.style.setProperty('--font-family-theme', selected.font || "'Inter', sans-serif");
      document.documentElement.style.setProperty('--theme-font-size-adjust', '100%');
      document.documentElement.style.setProperty('--theme-border-radius', selected.radius || '24px');
      document.documentElement.style.setProperty('--theme-button-border-radius', selected.btnRadius || '12px');
      document.documentElement.style.setProperty('--theme-glow-shadow', selected.glow || 'none');
      document.documentElement.style.setProperty('--theme-speed-multiplier', selected.speedMultiplier || '1.0');
    }

    // Inject all 10 shades for the selected theme dynamically
    document.documentElement.style.setProperty('--color-primary-50', selected.shades[50]);
    document.documentElement.style.setProperty('--color-primary-100', selected.shades[100]);
    document.documentElement.style.setProperty('--color-primary-200', selected.shades[200]);
    document.documentElement.style.setProperty('--color-primary-300', selected.shades[300]);
    document.documentElement.style.setProperty('--color-primary-400', selected.shades[400]);
    document.documentElement.style.setProperty('--color-primary-500', selected.shades[500]);
    document.documentElement.style.setProperty('--color-primary-600', selected.shades[600]);
    document.documentElement.style.setProperty('--color-primary-700', selected.shades[700]);
    document.documentElement.style.setProperty('--color-primary-800', selected.shades[800]);
    document.documentElement.style.setProperty('--color-primary-900', selected.shades[900]);

    // Inject the gradient background variables dynamically
    document.documentElement.style.setProperty('--bg-gradient-start', selected.bgLight.start);
    document.documentElement.style.setProperty('--bg-gradient-middle', selected.bgLight.middle);
    document.documentElement.style.setProperty('--bg-gradient-end', selected.bgLight.end);
    document.documentElement.style.setProperty('--dark-bg-gradient-start', selected.bgDark.start);
    document.documentElement.style.setProperty('--dark-bg-gradient-middle', selected.bgDark.middle);
    document.documentElement.style.setProperty('--dark-bg-gradient-end', selected.bgDark.end);
    
    localStorage.setItem('theme-color', resolvedName);
    setThemeColor(resolvedName);
  };

  const handleCustomColorChange = (hex) => {
    setCustomColor(hex);
    localStorage.setItem('custom-theme-color', hex);
    localStorage.setItem('theme-color', 'Custom');
    setThemeColor('Custom');
    setGamificationData(prev => prev ? { ...prev, currentTheme: 'Custom' } : { currentTheme: 'Custom' });
    
    // Save custom theme selection to backend database if not already set
    if (gamificationData?.currentTheme !== 'Custom') {
      axios.post('/gamification/shop/equip', { category: 'theme', value: 'Custom' })
        .then(() => {
          if (socket) socket.emit('equip_change', { category: 'theme', value: 'Custom' });
        })
        .catch(err => console.error('Failed to equip Custom theme on backend:', err));
    }
    const custom = generateThemeFromHex(hex);
    document.documentElement.style.setProperty('--color-theme-primary', custom.primary);
    document.documentElement.style.setProperty('--color-theme-accent', custom.accent);
    
    // Inject default values for custom color
    document.documentElement.style.setProperty('--font-family-theme', `'${customFont}', sans-serif`);
    document.documentElement.style.setProperty('--theme-font-size-adjust', customFontSize);
    document.documentElement.style.setProperty('--theme-border-radius', '24px');
    document.documentElement.style.setProperty('--theme-button-border-radius', '12px');
    document.documentElement.style.setProperty('--theme-glow-shadow', 'none');
    document.documentElement.style.setProperty('--theme-speed-multiplier', '1.0');

    Object.entries(custom.shades).forEach(([k,v]) => document.documentElement.style.setProperty(`--color-primary-${k}`, v));
    document.documentElement.style.setProperty('--bg-gradient-start', custom.bgLight.start);
    document.documentElement.style.setProperty('--bg-gradient-middle', custom.bgLight.middle);
    document.documentElement.style.setProperty('--bg-gradient-end', custom.bgLight.end);
    document.documentElement.style.setProperty('--dark-bg-gradient-start', custom.bgDark.start);
    document.documentElement.style.setProperty('--dark-bg-gradient-middle', custom.bgDark.middle);
    document.documentElement.style.setProperty('--dark-bg-gradient-end', custom.bgDark.end);
  };

  const handleCustomFontChange = (font) => {
    setCustomFont(font);
    localStorage.setItem('custom-theme-font', font);
    if (themeColor === 'Custom') {
      document.documentElement.style.setProperty('--font-family-theme', `'${font}', sans-serif`);
    }
  };

  const handleCustomFontSizeChange = (size) => {
    setCustomFontSize(size);
    localStorage.setItem('custom-theme-fontsize', size);
    if (themeColor === 'Custom') {
      document.documentElement.style.setProperty('--theme-font-size-adjust', size);
    }
  };

  const isThemeUnlocked = (themeName) => {
    if (user?.role !== 'student') return true;
    if (themeName === 'Emerald') return true;
    
    const currentEquipped = gamificationData?.currentTheme || '';
    if (currentEquipped === themeName) return true;
    
    const unlocked = gamificationData?.unlockedThemes || [];
    if (unlocked.includes(themeName)) return true;
    
    // Check badge requirements for achievement-locked themes
    const userBadges = gamificationData?.badges || [];
    console.log('[ThemeLockCheck] name:', themeName, 'current:', currentEquipped, 'unlocked:', unlocked, 'badges:', userBadges.map(b => typeof b === 'object' ? b.name : b));
    
    if (themeName === 'Amethyst') {
      return userBadges.some(b => b && (b.name === 'Coding Legend' || b === 'Coding Legend'));
    }
    if (themeName === 'Amber') {
      return userBadges.some(b => b && (b.name === 'Millionaire' || b === 'Millionaire'));
    }
    if (themeName === 'Cyber') {
      return userBadges.some(b => b && (b.name === 'Legend League' || b === 'Legend League'));
    }
    if (themeName === 'Crimson') {
      return userBadges.some(b => b && (b.name === 'Coding Titan' || b === 'Coding Titan'));
    }
    if (themeName === 'Mint') {
      return userBadges.some(b => b && (b.name === 'Perfect Attendance' || b === 'Perfect Attendance'));
    }
    return false;
  };

  const isCustomColorAllowed = () => {
    if (user?.role !== 'student') return true;
    if (gamificationData?.isRankOne) return true;
    
    // Unlocks as achievement reward (Coding Master or Legend League badge)
    const userBadges = gamificationData?.badges || [];
    return userBadges.some(b => b.name === 'Coding Master' || b.name === 'Legend League');
  };

  useEffect(() => {
    applyThemeColor(themeColor);
  }, [themeColor]);

  // Close theme menu on click outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (themeMenuRef.current && !themeMenuRef.current.contains(event.target)) {
        setShowThemeMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 1024);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Dark mode state - Defaults to true (Dark Mode) for rich black aesthetic
  const [darkMode, setDarkMode] = useState(() => {
    try {
      const savedTheme = localStorage.getItem('theme');
      return savedTheme !== 'light';
    } catch {
      return true;
    }
  });

  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [darkMode]);

  const [sessionActive, setSessionActive] = useState(() => {
    try {
      return localStorage.getItem('sessionActive') === 'true';
    } catch {
      return false;
    }
  });
  const [sessionOnHold, setSessionOnHold] = useState(false);
  const [sessionHoldReason, setSessionHoldReason] = useState('');

  useEffect(() => {
    setStudentSessionCheckedIn(Boolean(user?.role === 'student' && sessionActive));
  }, [user?.role, sessionActive, setStudentSessionCheckedIn]);
  const [attendanceId, setAttendanceId] = useState(() => {
    try {
      return localStorage.getItem('attendanceId') || null;
    } catch {
      return null;
    }
  });
  const getTodayKey = () => {
    try {
      return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
    } catch {
      return new Date(Date.now() + 19800000).toISOString().split('T')[0];
    }
  };
  const computeAnchorLiveTotals = (cached) => {
    if (!cached) return null;
    const mode = cached.currentAccessType || 'on-site';
    const hasAnchor = Boolean(cached.sessionActive && cached.lastCheckInMs);
    if (!hasAnchor) {
      const onsite = Number(cached.onsiteSeconds || 0);
      const wfh = Number(cached.wfhSeconds || 0);
      return {
        onsite,
        wfh,
        session: Number(cached.sessionSeconds ?? (mode === 'wfh' ? wfh : onsite))
      };
    }
    const delta = Math.max(0, Math.floor((Date.now() - Number(cached.lastCheckInMs)) / 1000));
    const baseOnsite = Number(cached.baseOnsiteSeconds ?? cached.onsiteSeconds ?? 0);
    const baseWfh = Number(cached.baseWfhSeconds ?? cached.wfhSeconds ?? 0);
    const onsite = mode === 'wfh' ? baseOnsite : baseOnsite + delta;
    const wfh = mode === 'wfh' ? baseWfh + delta : baseWfh;
    return {
      onsite,
      wfh,
      session: mode === 'wfh' ? wfh : onsite
    };
  };
  const readCachedStudentState = () => {
    if (!user?._id || user?.role !== 'student') return null;
    const key = `ssms_student_session_${user._id}_${getTodayKey()}`;
    try {
      const raw = sessionStorage.getItem(key) || localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  };
  const initialCachedStudent = readCachedStudentState();
  const initialLiveTotals = computeAnchorLiveTotals(initialCachedStudent);

  const [sessionSeconds, setSessionSeconds] = useState(() => initialLiveTotals?.session || 0);
  const [onsiteSeconds, setOnsiteSeconds] = useState(() => initialLiveTotals?.onsite || 0);
  const [wfhSeconds, setWfhSeconds] = useState(() => initialLiveTotals?.wfh || 0);
  const [currentAccessType, setCurrentAccessType] = useState(() => initialCachedStudent?.currentAccessType || 'on-site');
  const [checkInAccess, setCheckInAccess] = useState(() => initialCachedStudent?.checkInAccess || { hasAccess: false, accessType: null });
  const [attendanceLimits, setAttendanceLimits] = useState(() => initialCachedStudent?.attendanceLimits || null);
  const [failedAvatarSrcs, setFailedAvatarSrcs] = useState({});
  const currentAccessTypeRef = useRef(initialCachedStudent?.currentAccessType || 'on-site');
  useEffect(() => { currentAccessTypeRef.current = currentAccessType; }, [currentAccessType]);
  const [isSyncing, setIsSyncing] = useState(user?.role === 'student');
  const [attendanceSynced, setAttendanceSynced] = useState(() => Boolean(initialCachedStudent));
  const activeAnchorRef = useRef(
    initialCachedStudent?.sessionActive && initialCachedStudent?.lastCheckInMs
      ? {
          lastCheckInMs: Number(initialCachedStudent.lastCheckInMs),
          baseOnsiteSeconds: Number(initialCachedStudent.baseOnsiteSeconds || 0),
          baseWfhSeconds: Number(initialCachedStudent.baseWfhSeconds || 0),
          mode: initialCachedStudent.currentAccessType || 'on-site'
        }
      : null
  );
  const [coinsLoaded, setCoinsLoaded] = useState(() => {
    try {
      return Boolean(user?._id && sessionStorage.getItem(`ssms_coins_${user._id}`) !== null);
    } catch {
      return false;
    }
  });
  const [userCoins, setUserCoins] = useState(() => {
    try {
      return user?._id ? (Number(sessionStorage.getItem(`ssms_coins_${user._id}`)) || 0) : 0;
    } catch {
      return 0;
    }
  });
  const [gamificationData, setGamificationData] = useState(null);
  useEffect(() => {
    try {
      const cached = user?._id ? sessionStorage.getItem(`ssms_coins_${user._id}`) : null;
      if (cached !== null) {
        setUserCoins(Number(cached) || 0);
        setCoinsLoaded(true);
      } else {
        setUserCoins(0);
        setCoinsLoaded(false);
      }
    } catch {
      setUserCoins(0);
      setCoinsLoaded(false);
    }
    setGamificationData(null);
  }, [user?._id]);
  const sessionSecondsRef = useRef(0);
  useEffect(() => { sessionSecondsRef.current = sessionSeconds; }, [sessionSeconds]);
  const attendanceIdRef = useRef(null);
  const syncRetryCountRef = useRef(0);

  useEffect(() => {
    if (gamificationData) {
      applyThemeColor(gamificationData.currentTheme || 'Emerald');
    } else {
      const savedTheme = localStorage.getItem('theme-color') || user?.currentTheme || 'Emerald';
      applyThemeColor(savedTheme);
    }
  }, [gamificationData, gamificationData?.currentTheme, user?.currentTheme, activeFestivalTheme]);

  useEffect(() => {
    if (!user?._id) return;
    let cancelled = false;
    const loadFestivalThemeState = async () => {
      try {
        const [activeRes, configsRes] = await Promise.allSettled([
          axios.get('/festival-themes/active', { _skipOutagePopup: true }),
          axios.get('/festival-themes/store-configs', { _skipOutagePopup: true })
        ]);
        if (cancelled) return;
        if (configsRes.status === 'fulfilled') {
          const map = {};
          for (const item of configsRes.value?.data?.themes || []) {
            if (item?.value && item?.themeConfig?.primary) {
              map[item.value] = item.themeConfig;
            }
          }
          storeThemeConfigsRef.current = map;
        }
        const fest = activeRes.status === 'fulfilled' ? (activeRes.value?.data?.activeTheme || null) : null;
        activeFestivalThemeRef.current = fest;
        setActiveFestivalTheme(fest);
        if (fest?.palette?.primary && !userOverrodeFestivalRef.current) {
          const festSlug = fest.slug || 'festival-active';
          applyCustomThemeVars(festSlug, fest.palette);
          setThemeColor(festSlug);
          if (festSlug.toLowerCase().includes('christmas')) {
            try {
              if (sessionStorage.getItem('ssms_christmas_mode_override') !== 'light') {
                setDarkMode(true);
              }
            } catch {
              setDarkMode(true);
            }
          }
        } else {
          const personalTheme = gamificationData?.currentTheme || localStorage.getItem('theme-color') || user?.currentTheme || 'Emerald';
          applyThemeColor(personalTheme);
        }
      } catch {
        // ignore festival theme fetch errors
      }
    };
    loadFestivalThemeState();
    const handleFestivalSocket = (payload) => {
      const next = payload?.activeTheme !== undefined ? payload.activeTheme : null;
      if (payload?.action === 'released' || payload?.action === 'updated') {
        activeFestivalThemeRef.current = next;
        setActiveFestivalTheme(next);
        if (next?.palette?.primary && !userOverrodeFestivalRef.current) {
          const festSlug = next.slug || 'festival-active';
          applyCustomThemeVars(festSlug, next.palette);
          setThemeColor(festSlug);
        }
      } else {
        loadFestivalThemeState();
      }
    };
    if (socket) {
      socket.on('festival-theme-updated', handleFestivalSocket);
    }
    return () => {
      cancelled = true;
      if (socket) socket.off('festival-theme-updated', handleFestivalSocket);
    };
  }, [user?._id, socket]);

  // Daily 10:00 AM IST SRST (SaRu Service Tax) student popup & auto coin sync
  const shownSrstKeyRef = useRef('');
  const presentSrstPopup = useCallback((payload) => {
    if (!payload || user?.role !== 'student') return;
    const taxAmount = Number(payload.taxAmount || 0);
    const slabs = Number(payload.slabs || 0);
    const dateKey = String(payload.dateKey || '');
    if (taxAmount <= 0 || slabs <= 0) return;
    const dedupeKey = `${dateKey}-${taxAmount}`;
    if (shownSrstKeyRef.current === dedupeKey) return;
    shownSrstKeyRef.current = dedupeKey;

    if (typeof payload.newBalance === 'number') {
      window.dispatchEvent(new CustomEvent('ssms:coins-updated', { detail: { coins: payload.newBalance } }));
      setGamificationData((prev) => (prev ? { ...prev, coins: payload.newBalance, pendingSrstPopup: null } : prev));
    }

    Swal.fire({
      title: 'SRST — SaRu Service Tax Paid',
      icon: 'info',
      confirmButtonText: 'Okay, Got It',
      confirmButtonColor: '#7c3aed',
      html: `
        <div class="text-left text-sm space-y-2.5">
          <p class="text-slate-600">
            Daily <b>10:00 AM IST</b> automated tax collection completed.
            <b>10% SRST</b> is charged for every full <b>5,00,000 Coins</b> slab and paid automatically to your <b>Mentor</b>.
          </p>
          <div class="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-1.5 text-xs">
            <div class="flex justify-between"><span>Previous Balance</span><b>${Number(payload.previousBalance || 0).toLocaleString()} Coins</b></div>
            <div class="flex justify-between"><span>Eligible 5-Lakh Slabs</span><b>${slabs} × 5,00,000</b></div>
            <div class="flex justify-between text-rose-600 font-bold"><span>SRST Auto-Paid (10%)</span><b>−${taxAmount.toLocaleString()} Coins</b></div>
            <div class="flex justify-between border-t border-slate-200 pt-1.5 text-emerald-700 font-bold"><span>Remaining Balance</span><b>${Number(payload.newBalance || 0).toLocaleString()} Coins</b></div>
          </div>
        </div>
      `
    }).finally(() => {
      axios.post('/gamification/ack-srst-popup').catch(() => {});
    });
  }, [user?.role]);

  useEffect(() => {
    if (user?.role !== 'student') return undefined;
    if (gamificationData?.pendingSrstPopup?.taxAmount > 0 && gamificationData.pendingSrstPopup.seen === false) {
      presentSrstPopup(gamificationData.pendingSrstPopup);
    }
    if (!socket) return undefined;
    socket.on('daily-srst-deducted', presentSrstPopup);
    return () => {
      socket.off('daily-srst-deducted', presentSrstPopup);
    };
  }, [user?.role, socket, gamificationData?.pendingSrstPopup, presentSrstPopup]);

  // Live Class Student Spin Wheel (Viva) — student overlay hydration + real-time Socket.io sync
  useEffect(() => {
    if (!user?._id || user.role !== 'student') return undefined;
    let active = true;
    axios.get('/class-wheel/active')
      .then((res) => {
        if (!active) return;
        if (res.data?.active?.isOpen) {
          setLiveClassWheelSession({ ...res.data.active, _event: 'hydrate' });
        }
      })
      .catch(() => {});
    return () => { active = false; };
  }, [user?._id, user?.role]);

  useEffect(() => {
    if (!socket || user?.role !== 'student') return undefined;
    const onOpen = (payload) => {
      if (payload) setLiveClassWheelSession({ ...payload, _event: 'open' });
    };
    const onSpin = (payload) => {
      if (payload) setLiveClassWheelSession({ ...payload, _event: 'spin' });
    };
    const onUpdated = (payload) => {
      if (payload) setLiveClassWheelSession({ ...payload, _event: 'updated' });
    };
    const onClose = () => {
      setLiveClassWheelSession(null);
    };
    socket.on('class-wheel:open', onOpen);
    socket.on('class-wheel:spin', onSpin);
    socket.on('class-wheel:updated', onUpdated);
    socket.on('class-wheel:close', onClose);
    return () => {
      socket.off('class-wheel:open', onOpen);
      socket.off('class-wheel:spin', onSpin);
      socket.off('class-wheel:updated', onUpdated);
      socket.off('class-wheel:close', onClose);
    };
  }, [socket, user?.role]);

  useEffect(() => {
    const handleShopThemeChange = (e) => {
      const nextTheme = e?.detail?.theme || 'Emerald';
      applyThemeColor(nextTheme, true);
      setGamificationData(prev => (prev ? { ...prev, currentTheme: nextTheme } : prev));
    };
    window.addEventListener('ssms-theme-change', handleShopThemeChange);
    return () => window.removeEventListener('ssms-theme-change', handleShopThemeChange);
  }, []);

  useEffect(() => {
    if (user?.role === 'mentor') {
      document.title = "SRMS - SaRu's Management System";
      return;
    }
    if (customPanelName && customPanelSubheading) {
      document.title = `${customPanelName} (${customPanelSubheading})`;
    } else if (customPanelName) {
      document.title = customPanelName;
    } else {
      document.title = "SRMS - SaRu's Management System";
    }
  }, [user?.role, customPanelName, customPanelSubheading]);

  useEffect(() => {
    localStorage.setItem('sessionActive', sessionActive ? 'true' : 'false');
  }, [sessionActive]);

  useEffect(() => {
    if (attendanceId) {
      localStorage.setItem('attendanceId', attendanceId);
      attendanceIdRef.current = attendanceId;
    } else {
      localStorage.removeItem('attendanceId');
      attendanceIdRef.current = null;
    }
  }, [attendanceId]);

  // Notification count state
  const [pendingCount, setPendingCount] = useState(0);
  const [chatCount, setChatCount] = useState(0);
  const [friendRequestsCount, setFriendRequestsCount] = useState(0);
  const [leavesCount, setLeavesCount] = useState(0);
  const [disciplinaryAppealsCount, setDisciplinaryAppealsCount] = useState(0);
  const [joinsCount, setJoinsCount] = useState(0);
  const [clusterRequestsCount, setClusterRequestsCount] = useState(0);
  const [onlineStudentsCount, setOnlineStudentsCount] = useState(0);

  const [activeLeaveStatus, setActiveLeaveStatus] = useState({ isOnLeave: false, message: '' });

  // Header Notifications state
  const [notifications, setNotifications] = useState([]);
  const [showNotifications, setShowNotifications] = useState(false);
  const notificationRef = useRef(null);

  // User-scoped storage key for notifications
  const getClearedNotifsKey = useCallback(() => {
    return user?._id ? `clearedNotifs_${user._id}` : 'clearedNotifs_guest';
  }, [user?._id]);

  const getPersistedClearedNotifs = useCallback(() => {
    try {
      const key = user?._id ? `clearedNotifs_${user._id}` : 'clearedNotifs_guest';
      return JSON.parse(localStorage.getItem(key)) || [];
    } catch {
      return [];
    }
  }, [user?._id]);

  // Persisted cleared notifications
  const [clearedNotifs, setClearedNotifs] = useState(() => {
    try {
      const uid = user?._id || JSON.parse(sessionStorage.getItem('ssms_tab_user') || localStorage.getItem('user') || '{}')?._id;
      const key = uid ? `clearedNotifs_${uid}` : 'clearedNotifs_guest';
      return JSON.parse(localStorage.getItem(key)) || [];
    } catch {
      return [];
    }
  });

  // Sync state when user changes
  useEffect(() => {
    setClearedNotifs(getPersistedClearedNotifs());
  }, [getPersistedClearedNotifs]);

  // Track seen badge counts to hide red dots permanently until new updates arrive
  const [seenCounts, setSeenCounts] = useState(() => {
    try { return JSON.parse(localStorage.getItem('seenBadgeCounts')) || {}; } catch { return {}; }
  });

  const notifLengthRef = useRef(0);
  const knownNotifIdsRef = useRef(null);
  const [toastStack, setToastStack] = useState([]);

  const isMentorOrAdmin = user?.role === 'mentor' || user?.role === 'admin';
  const [dndMode, setDndMode] = useState(() => {
    try { return localStorage.getItem('ssms_dnd_mode') === 'true'; } catch { return false; }
  });
  const dndModeRef = useRef(dndMode);
  useEffect(() => {
    dndModeRef.current = dndMode;
    try { localStorage.setItem('ssms_dnd_mode', String(dndMode)); } catch {}
  }, [dndMode]);

  const toggleDndMode = useCallback(() => {
    setDndMode(prev => {
      const next = !prev;
      if (next) setToastStack([]);
      return next;
    });
  }, []);

  const [showSoundStudio, setShowSoundStudio] = useState(false);
  const [soundAllocations, setSoundAllocations] = useState(() => soundManager.getAllocations());
  const [activePreviewSoundId, setActivePreviewSoundId] = useState(null);

  const playNotifSound = useCallback((eventKey) => {
    if (dndModeRef.current) return;
    if (eventKey) {
      soundManager.playForEvent(eventKey);
    } else {
      soundManager.playNotification();
    }
  }, []);

  const getNotifSoundKey = (item) => {
    const t = (item?.type || '').toLowerCase();
    if (t === 'submission') return 'submission';
    if (t === 'leave') return 'leave_request';
    if (t === 'task') return 'new_task';
    if (t === 'grade') return 'task_graded';
    return 'announcement';
  };

  const handlePreviewPreset = (presetId) => {
    setActivePreviewSoundId(presetId);
    soundManager.playPreset(presetId);
    setTimeout(() => {
      setActivePreviewSoundId((curr) => (curr === presetId ? null : curr));
    }, 650);
  };

  const handleAssignSound = (eventKey, presetId) => {
    const updated = soundManager.setEventSound(eventKey, presetId);
    setSoundAllocations(updated);
    soundManager.playPreset(presetId);
  };

  const handleResetSounds = () => {
    const reset = soundManager.resetAllocations();
    setSoundAllocations(reset);
    soundManager.playNotification();
  };

  // Centralized Notification Navigation Engine: Opens the exact task, submission, leave, or chat
  const navigateToNotificationTarget = useCallback((notif) => {
    if (!notif) return;
    
    // Extract metadata
    const notifType = (notif.type || notif.typeLabel || '').toLowerCase();
    const title = (notif.title || '').trim();
    const titleLower = title.toLowerCase();
    const text = (notif.text || notif.message || '').trim();
    const textLower = text.toLowerCase();

    // Try extracting quoted task title: e.g. 'Madhankumar S submitted "D2T15"' -> 'D2T15'
    const quotedMatch = text.match(/"([^"]+)"/) || title.match(/"([^"]+)"/);
    const extractedTaskTitle = notif.taskTitle || (quotedMatch ? quotedMatch[1] : '');

    // Try extracting student name: e.g. 'Madhankumar S submitted "D2T15"' -> 'Madhankumar S'
    const studentMatch = text.match(/^(.+?)\s+submitted/i) || text.match(/^(.+?)\s+requested/i);
    const extractedStudentName = notif.studentName || (studentMatch ? studentMatch[1].trim() : '');

    // 1. SUBMISSION NOTIFICATIONS (Student submitted task -> Mentor/Admin reviews it)
    if (notifType.includes('submission') || titleLower.includes('submission') || textLower.includes('submitted')) {
      if (user?.role === 'admin' || user?.role === 'mentor') {
        const queryTerm = extractedTaskTitle || extractedStudentName || '';
        const searchParam = queryTerm ? `?search=${encodeURIComponent(queryTerm)}` : '';
        navigate(`/reviews${searchParam}`, { 
          state: { 
            search: queryTerm, 
            taskTitle: extractedTaskTitle,
            studentName: extractedStudentName,
            submissionId: notif.submissionId
          } 
        });
        return;
      } else {
        const param = extractedTaskTitle ? `?taskTitle=${encodeURIComponent(extractedTaskTitle)}` : '';
        navigate(`/student/tasks${param}`, { state: { taskTitle: extractedTaskTitle } });
        return;
      }
    }

    // 2. TASK CREATED / ASSIGNED NOTIFICATIONS
    if (notifType.includes('task') || titleLower.includes('task')) {
      if (user?.role === 'student') {
        const param = notif.taskId ? `?taskId=${notif.taskId}` : (extractedTaskTitle ? `?taskTitle=${encodeURIComponent(extractedTaskTitle)}` : (text ? `?taskTitle=${encodeURIComponent(text)}` : ''));
        navigate(`/student/tasks${param}`, {
          state: { taskId: notif.taskId, taskTitle: extractedTaskTitle || text }
        });
        return;
      } else {
        const param = notif.taskId ? `?taskId=${notif.taskId}` : (extractedTaskTitle ? `?taskTitle=${encodeURIComponent(extractedTaskTitle)}` : '');
        navigate(`/tasks${param}`, {
          state: { taskId: notif.taskId, taskTitle: extractedTaskTitle }
        });
        return;
      }
    }

    // 3. TASK GRADED / SCORED NOTIFICATIONS
    if (notifType.includes('grade') || titleLower.includes('grade') || titleLower.includes('score')) {
      if (user?.role === 'student') {
        navigate('/student/grades');
        return;
      }
    }

    // 4. RE-SUBMISSION REQUESTED
    if (titleLower.includes('re-submission') || textLower.includes('re-submission') || textLower.includes('resubmit')) {
      if (user?.role === 'student') {
        navigate(`/student/tasks?filter=resubmit${extractedTaskTitle ? `&taskTitle=${encodeURIComponent(extractedTaskTitle)}` : ''}`, {
          state: { filter: 'resubmit', taskTitle: extractedTaskTitle }
        });
        return;
      }
    }

    // 5. LEAVE REQUESTS
    if (notifType.includes('leave') || titleLower.includes('leave') || textLower.includes('leave')) {
      if (user?.role === 'student') {
        navigate('/student/leave-application');
      } else {
        navigate('/leave-requests');
      }
      return;
    }

    // 5b. CLUSTER JOIN / SHIFT REQUESTS
    if (notifType.includes('cluster') || titleLower.includes('cluster')) {
      navigate(user?.role === 'student' ? '/student/batches' : '/cluster-requests');
      return;
    }

    // 6. BATCH ENROLLMENT / JOIN REQUESTS
    if (notifType.includes('enroll') || titleLower.includes('join') || textLower.includes('join') || titleLower.includes('enroll')) {
      if (user?.role === 'student') {
        navigate('/student/batches');
      } else {
        navigate('/enrollments');
      }
      return;
    }

    // 7. COINS / SHOP / GAMIFICATION
    if (notifType.includes('coin') || titleLower.includes('coin') || titleLower.includes('achievement') || titleLower.includes('badge') || titleLower.includes('reward')) {
      if (user?.role === 'student') {
        navigate('/student/shop');
      } else {
        navigate('/gamification');
      }
      return;
    }

    // 8. CHAT / DIRECT / GROUP / BATCH
    if (notifType.includes('chat') || notifType.includes('message') || titleLower.includes('message') || titleLower.includes('announcement')) {
      navigate(user?.role === 'student' ? '/student/chat' : '/chat');
      return;
    }

    // 9. FRIEND REQUESTS
    if (notifType.includes('friend') || titleLower.includes('friend')) {
      navigate(user?.role === 'student' ? '/student/connections' : '/');
      return;
    }

    // Default fallback
    if (user?.role === 'student') {
      navigate('/student/dashboard');
    } else {
      navigate('/dashboard');
    }
  }, [user, navigate]);

  // Native Side Notification Stack Engine (Persistent until X clicked, multi-card stacked, glossy frosted blur)
  const showGlossyNotification = useCallback(({
    typeLabel = 'Notification',
    title = '',
    subtitle = '',
    text = '',
    iconLetter = '🔔',
    gradient = 'linear-gradient(135deg, #6366f1, #d946ef)',
    actionText = 'View',
    confirmButtonText,
    onConfirm = null,
    time = new Date(),
    taskId = null,
    taskTitle = '',
    studentName = '',
    submissionId = null,
    type = ''
  }) => {
    if (dndModeRef.current) {
      return;
    }
    const newId = Date.now() + Math.random().toString(36).substring(2, 7);
    const item = {
      id: newId,
      typeLabel,
      title,
      subtitle,
      text,
      iconLetter,
      gradient,
      actionText: actionText || confirmButtonText || '',
      onConfirm,
      time: time || new Date(),
      taskId,
      taskTitle,
      studentName,
      submissionId,
      type
    };

      setToastStack(prev => {
      // Deduplicate if identical title and text already present
      const isDup = prev.some(t => (t.id === newId) || (t.title === title && t.text === text));
      if (isDup) return prev;
      return [item, ...prev];
    });
  }, [user?.role]);

  const removeToast = useCallback((id) => {
    setToastStack(prev => prev.filter(t => t.id !== id));
  }, []);

  const clearAllToasts = useCallback(() => {
    setToastStack([]);
  }, []);

  const handleToastClick = useCallback((toast) => {
    removeToast(toast.id);
    if (typeof toast.onConfirm === 'function') {
      toast.onConfirm();
    } else {
      navigateToNotificationTarget(toast);
    }
  }, [removeToast, navigateToNotificationTarget]);

  const handleToastClose = useCallback((e, toastId) => {
    e.stopPropagation();
    removeToast(toastId);
  }, [removeToast]);

  useEffect(() => {
    notifLengthRef.current = notifications.length;
  }, [notifications.length]);

  // Clear badge when visiting the route
  useEffect(() => {
    const updateSeen = (key, count) => {
      if (count > 0 && seenCounts[key] !== count) {
        setSeenCounts(prev => {
          const next = { ...prev, [key]: count };
          localStorage.setItem('seenBadgeCounts', JSON.stringify(next));
          return next;
        });
      }
    };
    if (location.pathname.startsWith('/student/tasks')) updateSeen('tasks', pendingCount);
    if (location.pathname.startsWith('/student/chat') || location.pathname.startsWith('/chat')) {
      updateSeen('chats', chatCount);
      setChatCount(0);
    }
    if (location.pathname.startsWith('/student/connections')) updateSeen('connections', friendRequestsCount);
    if (location.pathname.startsWith('/reviews')) updateSeen('reviews', pendingCount);
    if (location.pathname.startsWith('/enrollments')) updateSeen('joins', joinsCount);
    if (location.pathname.startsWith('/leaves')) updateSeen('leaves', leavesCount);
    if (location.pathname.startsWith('/access-logs')) updateSeen('disciplinaryAppeals', disciplinaryAppealsCount);
    if (
      location.pathname.startsWith('/cluster-requests') ||
      location.pathname.startsWith('/cluster-applications') ||
      location.pathname.startsWith('/clusters')
    ) {
      updateSeen('clusterRequests', clusterRequestsCount);
    }
  }, [location.pathname, pendingCount, chatCount, joinsCount, leavesCount, disciplinaryAppealsCount, clusterRequestsCount, seenCounts]);

  // Global Click Sound & Particle Effect Listener
  useEffect(() => {
    const handleGlobalClick = (e) => {
      const isClickable = e.target.closest('button, a, select, input[type="submit"]');
      if (isClickable) {
        soundManager.init(); // Init context if needed
        soundManager.playClick();
      }

      // Dynamic cursor click particle effects
      const activeEffect = gamificationData?.equippedEffect || user?.equippedEffect;
      if (activeEffect) {
        const getEffectParticles = (eff) => {
          switch (eff) {
            case 'sparkles':
              return ['✨', '⭐', '🌟'];
            case 'fire-aura':
              return ['🔥', '💥', '✨'];
            case 'lightning-aura':
              return ['⚡', '🌀', '✨'];
            case 'galaxy-aura':
              return ['🪐', '✨', '☄️'];
            case 'snowstorm':
              return ['❄️', '❄️', '⛄'];
            case 'heartbeat':
              return ['❤️', '💖', '💗', '💘'];
            case 'cyber-grid':
              return ['0', '1', '👾'];
            case 'perfect-attendance-aura':
              return ['👑', '⭐', '✨'];
            default:
              return [];
          }
        };

        const items = getEffectParticles(activeEffect);
        if (items.length > 0) {
          const particleCount = 8;
          for (let i = 0; i < particleCount; i++) {
            const el = document.createElement('span');
            el.className = 'click-particle';
            el.textContent = items[Math.floor(Math.random() * items.length)];

            const angle = Math.random() * Math.PI * 2;
            const distance = 40 + Math.random() * 60;
            const x = Math.cos(angle) * distance;
            const y = Math.sin(angle) * distance;
            const rotate = -180 + Math.random() * 360;
            const fontSize = 10 + Math.random() * 14;

            el.style.left = `${e.clientX}px`;
            el.style.top = `${e.clientY}px`;
            el.style.fontSize = `${fontSize}px`;
            el.style.setProperty('--x', `${x}px`);
            el.style.setProperty('--y', `${y}px`);
            el.style.setProperty('--r', `${rotate}deg`);

            document.body.appendChild(el);
            setTimeout(() => el.remove(), 700);
          }
        }
      }
    };
    document.addEventListener('click', handleGlobalClick);
    return () => document.removeEventListener('click', handleGlobalClick);
  }, [gamificationData?.equippedEffect, user?.equippedEffect]);

  // Initialize Dark/Light Mode & Close Notifications on Outside Click
  useEffect(() => {
    try {
      const savedTheme = localStorage.getItem('theme');
      if (savedTheme === 'dark') {
        document.documentElement.classList.add('dark');
        setDarkMode(true);
      } else {
        document.documentElement.classList.remove('dark');
        setDarkMode(false);
      }
    } catch (e) {
      document.documentElement.classList.remove('dark');
      setDarkMode(false);
    }

    const handleClickOutside = (event) => {
      if (notificationRef.current && !notificationRef.current.contains(event.target)) {
        setShowNotifications(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const toggleDarkMode = () => {
    if (darkMode) {
      document.documentElement.classList.remove('dark');
      setDarkMode(false);
      try {
        localStorage.setItem('theme', 'light');
        sessionStorage.setItem('ssms_christmas_mode_override', 'light');
      } catch (e) {}
    } else {
      document.documentElement.classList.add('dark');
      setDarkMode(true);
      try {
        localStorage.setItem('theme', 'dark');
        sessionStorage.setItem('ssms_christmas_mode_override', 'dark');
      } catch (e) {}
    }
  };

  // Student Attendance Tracking
  const [isCheckingIn, setIsCheckingIn] = useState(false);
  const [doubleCoinsFx, setDoubleCoinsFx] = useState(null);
  const doubleCoinsTimerRef = useRef(null);
  const doubleCoinsSeqRef = useRef(0);
  const lastDoubleCoinsFxRef = useRef({ key: '', at: 0 });
  const checkingInRef = useRef(false);
  const timerIntervalRef = useRef(null);

  const updateUserRef = useRef(updateUser);
  const triggerDoubleCoinsFx = (payload) => {
    if (!payload) return;
    const now = Date.now();
    const dedupeKey = payload.dedupeKey || '';
    if (dedupeKey && lastDoubleCoinsFxRef.current.key === dedupeKey && (now - lastDoubleCoinsFxRef.current.at) < 6000) {
      return;
    }
    if (dedupeKey) {
      lastDoubleCoinsFxRef.current = { key: dedupeKey, at: now };
    }
    if (doubleCoinsTimerRef.current) clearTimeout(doubleCoinsTimerRef.current);
    doubleCoinsSeqRef.current += 1;
    setDoubleCoinsFx({ ...payload, fxId: doubleCoinsSeqRef.current });
    doubleCoinsTimerRef.current = setTimeout(() => {
      setDoubleCoinsFx(null);
    }, 4200);
  };

  useEffect(() => {
    updateUserRef.current = updateUser;
  }, [updateUser]);

  useEffect(() => {
    const syncNavbarCoins = (nextCoins) => {
      if (typeof nextCoins !== 'number' || Number.isNaN(nextCoins)) return;
      setUserCoins(nextCoins);
      setCoinsLoaded(true);
      try {
        if (userRef.current?._id) {
          sessionStorage.setItem(`ssms_coins_${userRef.current._id}`, String(nextCoins));
        }
      } catch (cacheErr) {
        console.warn('Failed updating coins session cache:', cacheErr);
      }
      if (userRef.current && userRef.current.coins !== nextCoins) {
        updateUserRef.current?.({ ...userRef.current, coins: nextCoins });
      }
    };
    const onGlobalCoinsUpdated = (event) => {
      syncNavbarCoins(Number(event?.detail?.newCoins));
    };
    const onGlobalDoubleCoins = (event) => {
      const detail = event?.detail;
      if (!detail) return;
      if (typeof detail.newCoins === 'number') {
        syncNavbarCoins(detail.newCoins);
      }
      triggerDoubleCoinsFx(detail);
    };
    window.addEventListener('ssms:coins-updated', onGlobalCoinsUpdated);
    window.addEventListener('ssms:double-coins-fx', onGlobalDoubleCoins);
    return () => {
      window.removeEventListener('ssms:coins-updated', onGlobalCoinsUpdated);
      window.removeEventListener('ssms:double-coins-fx', onGlobalDoubleCoins);
      if (doubleCoinsTimerRef.current) clearTimeout(doubleCoinsTimerRef.current);
    };
  }, []);

  const startSession = async () => {
    if (checkingInRef.current || sessionActive) return;
    checkingInRef.current = true;
    setIsCheckingIn(true);
    try {
      const { data } = await axios.post('/attendance/checkin');
      const mode = data.accessType || currentAccessTypeRef.current || 'on-site';
      const baseOnsite = Number(data.onsiteDurationSeconds || 0);
      const baseWfh = Number(data.wfhDurationSeconds || 0);
      const lastCheckInMs = data.lastCheckInTime ? Math.min(Date.now(), new Date(data.lastCheckInTime).getTime()) : Date.now();
      activeAnchorRef.current = {
        lastCheckInMs,
        baseOnsiteSeconds: baseOnsite,
        baseWfhSeconds: baseWfh,
        mode
      };
      setAttendanceId(data._id);
      attendanceIdRef.current = data._id;
      localStorage.setItem('attendanceId', data._id);
      setCurrentAccessType(mode);
      currentAccessTypeRef.current = mode;
      setSessionActive(true);
      localStorage.setItem('sessionActive', 'true');
      await syncAttendanceSession();

      const rewardInfo = data?.checkInReward || null;
      const isFestivalSpecialCheckIn = Boolean(rewardInfo?.isFestivalSpecial || rewardInfo?.specialType === 'festival');
      const isSundaySpecialCheckIn = !isFestivalSpecialCheckIn && Boolean(rewardInfo?.isSundaySpecial ?? isSundayIST(getTodayKey()));
      if (rewardInfo?.totalCoins !== undefined && rewardInfo?.totalCoins !== null) {
        const nextCoins = Number(rewardInfo.totalCoins);
        setUserCoins(nextCoins);
        setCoinsLoaded(true);
        try {
          if (user?._id) sessionStorage.setItem(`ssms_coins_${user._id}`, String(nextCoins));
        } catch (cacheErr) {
          console.warn('Failed updating coins session cache:', cacheErr);
        }
        if (userRef.current || user) {
          updateUser?.({ ...(userRef.current || user), coins: nextCoins });
        }
      }
      if (isFestivalSpecialCheckIn || isSundaySpecialCheckIn) {
        const coinsAwarded = Number(rewardInfo?.coinsAwarded || 0);
        const alreadyAwarded = Boolean(rewardInfo?.alreadyAwardedToday && coinsAwarded === 0);
        const multiplier = Number(rewardInfo?.multiplier || (isFestivalSpecialCheckIn ? 3 : 2));
        const displayCoins = coinsAwarded > 0 ? coinsAwarded : (10 * multiplier);
        triggerDoubleCoinsFx({
          dedupeKey: `checkin_${getTodayKey()}`,
          theme: isFestivalSpecialCheckIn ? 'purple-gold' : 'gold',
          specialType: isFestivalSpecialCheckIn ? 'festival' : 'sunday',
          festivalName: rewardInfo?.festivalName || null,
          badgeLabel: isFestivalSpecialCheckIn
            ? `Festival Special${rewardInfo?.festivalName ? ` • ${rewardInfo.festivalName}` : ''} • ${multiplier}x Check-In`
            : `Sunday Special • ${multiplier}x Check-In`,
          heading: isFestivalSpecialCheckIn ? 'TRIPLE COINS!' : 'DOUBLE COINS!',
          coinsAwarded: displayCoins,
          multiplier,
          headlineText: alreadyAwarded
            ? (isFestivalSpecialCheckIn ? `Festival ${multiplier}x Triple Bonus Day is Active!` : `Sunday ${multiplier}x Double Bonus Day is Active!`)
            : `+${displayCoins} Check-In Coins Credited (${multiplier} × 10)`,
          subtext: isFestivalSpecialCheckIn
            ? `WFH tasks today also unlock shining Purple Gold ${multiplier}x Triple Bonus rewards!`
            : `WFH tasks today also unlock shining ${multiplier}x Double Bonus rewards!`
        });
      }
    } catch (error) {
      console.error('Checkin failed:', error);
      Swal.fire({
        title: 'Check-in Failed',
        text: error.response?.data?.message || 'Unable to check in at this time.',
        icon: 'error',
        confirmButtonText: 'Understood'
      });
    } finally {
      checkingInRef.current = false;
      setIsCheckingIn(false);
    }
  };

  useEffect(() => {
    if (sessionActive) {
      if (!timerIntervalRef.current) {
        let lastTick = Date.now();
        timerIntervalRef.current = setInterval(() => {
          const now = Date.now();
          const anchor = activeAnchorRef.current;
          if (anchor && anchor.lastCheckInMs) {
            const elapsed = Math.max(0, Math.floor((now - anchor.lastCheckInMs) / 1000));
            const nextOnsite = anchor.mode === 'wfh' ? anchor.baseOnsiteSeconds : anchor.baseOnsiteSeconds + elapsed;
            const nextWfh = anchor.mode === 'wfh' ? anchor.baseWfhSeconds + elapsed : anchor.baseWfhSeconds;
            setOnsiteSeconds(nextOnsite);
            setWfhSeconds(nextWfh);
            setSessionSeconds(anchor.mode === 'wfh' ? nextWfh : nextOnsite);
            lastTick = now;
            return;
          }
          const delta = Math.floor((now - lastTick) / 1000);
          if (delta > 0) {
            setSessionSeconds(prev => prev + delta);
            if (currentAccessTypeRef.current === 'wfh') {
              setWfhSeconds(prev => prev + delta);
            } else {
              setOnsiteSeconds(prev => prev + delta);
            }
            lastTick += delta * 1000;
          }
        }, 1000);
      }
    } else {
      if (timerIntervalRef.current) {
        clearInterval(timerIntervalRef.current);
        timerIntervalRef.current = null;
      }
    }

    return () => {
      if (timerIntervalRef.current) {
        clearInterval(timerIntervalRef.current);
        timerIntervalRef.current = null;
      }
    };
  }, [sessionActive]);

  // Sync attendance session and active leave state (run on mount & checked state updates)
  const syncAttendanceSession = useCallback(async () => {
    if (!user || user.role !== 'student') return;
    try {
      try {
        const { data: leaveData } = await axios.get('/leaves/active-status');
        setActiveLeaveStatus({ isOnLeave: leaveData.isOnLeave, message: leaveData.message });
      } catch (leaveErr) {
        console.error('Failed to fetch active leave status:', leaveErr);
      }

      // Restore today's attendance session state and current check-in access mode (cache-busted)
      const [summarySettled, accessSettled] = await Promise.allSettled([
        axios.get(`/attendance/my-summary?_t=${Date.now()}`),
        axios.get(`/checkin-access/my-status?_t=${Date.now()}`)
      ]);

      if (summarySettled.status !== 'fulfilled') {
        throw summarySettled.reason || new Error('Attendance summary fetch failed');
      }
      syncRetryCountRef.current = 0;

      const summaryRes = summarySettled.value;
      const accessRes = accessSettled.status === 'fulfilled' ? accessSettled.value : null;

      const todayStr = getTodayKey();
      const todayRecords = (summaryRes.data || []).filter(r => {
        const rDate = r.date || (r.firstCheckIn ? new Date(r.firstCheckIn).toISOString().split('T')[0] : '');
        return rDate === todayStr;
      });

      const resolvedAccess = accessRes?.data ? accessRes.data : checkInAccess;
      const grantedAccessType = resolvedAccess?.hasAccess ? resolvedAccess.accessType : null;
      if (accessRes?.data) {
        setCheckInAccess(accessRes.data);
      }

      if (todayRecords.length > 0) {
        let activeRecord = todayRecords.find(r => r.isActive);
        if (activeRecord && grantedAccessType && activeRecord.accessType !== grantedAccessType) {
          try {
            await axios.post('/attendance/checkin');
            const refreshedSummary = await axios.get(`/attendance/my-summary?_t=${Date.now()}`);
            const refreshedToday = (refreshedSummary.data || []).filter(r => {
              const rDate = r.date || (r.firstCheckIn ? new Date(r.firstCheckIn).toISOString().split('T')[0] : '');
              return rDate === todayStr;
            });
            if (refreshedToday.length > 0) {
              todayRecords.splice(0, todayRecords.length, ...refreshedToday);
              activeRecord = todayRecords.find(r => r.isActive);
            }
          } catch (switchErr) {
            console.warn('Auto mode switch skipped:', switchErr?.response?.data?.message || switchErr.message);
          }
        }
        const primaryRecord = activeRecord || todayRecords[0];

        // Capture previous session state BEFORE updating refs so initial mount/refresh always syncs!
        const prevAttendanceId = attendanceIdRef.current;
        const wasSessionActive = sessionSecondsRef.current > 0 || prevAttendanceId !== null;

        // /attendance/my-summary already includes active session elapsed seconds in onsiteSeconds & wfhSeconds
        const baseOnsite = primaryRecord.onsiteSeconds || 0;
        const baseWfh = primaryRecord.wfhSeconds || 0;
        const activeMode = activeRecord
          ? (activeRecord.accessType || 'on-site')
          : (grantedAccessType || primaryRecord?.accessType || 'on-site');

        let anchorLastCheckInMs = null;
        let anchorBaseOnsite = Number(primaryRecord.baseOnsiteSeconds ?? baseOnsite);
        let anchorBaseWfh = Number(primaryRecord.baseWfhSeconds ?? baseWfh);

        if (activeRecord) {
          const clientNow = Date.now();
          const serverOffsetMs = primaryRecord.serverNowMs ? (clientNow - Number(primaryRecord.serverNowMs)) : 0;
          const rawCheckInMs = activeRecord.lastCheckInTime
            ? new Date(activeRecord.lastCheckInTime).getTime() + serverOffsetMs
            : clientNow;
          anchorLastCheckInMs = Math.min(clientNow, rawCheckInMs);
          activeAnchorRef.current = {
            lastCheckInMs: anchorLastCheckInMs,
            baseOnsiteSeconds: anchorBaseOnsite,
            baseWfhSeconds: anchorBaseWfh,
            mode: activeMode
          };
          setSessionActive(true);
          setSessionOnHold(false);
          setSessionHoldReason('');
          setAttendanceId(activeRecord._id);
          attendanceIdRef.current = activeRecord._id;
          localStorage.setItem('sessionActive', 'true');
          localStorage.setItem('attendanceId', activeRecord._id);
        } else {
          activeAnchorRef.current = null;
          setSessionActive(false);
          const recOnHold = Boolean(
            (primaryRecord.isOnHold && primaryRecord.accessType !== 'wfh') ||
            (resolvedAccess?.mobileCollection?.checkInOnHold && resolvedAccess?.accessType !== 'wfh')
          );
          setSessionOnHold(recOnHold);
          setSessionHoldReason(
            recOnHold
              ? (primaryRecord.holdReason || resolvedAccess?.mobileCollection?.checkInHoldReason || 'Mobile released — timer paused until re-deposit')
              : ''
          );
          setAttendanceId(null);
          attendanceIdRef.current = null;
          localStorage.removeItem('sessionActive');
          localStorage.removeItem('attendanceId');
        }

        const targetSessionSeconds = activeMode === 'wfh' ? baseWfh : baseOnsite;
        const isSameActiveSession = Boolean(wasSessionActive && activeRecord && prevAttendanceId === activeRecord._id && currentAccessTypeRef.current === activeMode);
        const withinJitter = Math.abs(targetSessionSeconds - sessionSecondsRef.current) <= 5;

        if (!isSameActiveSession || !withinJitter || (sessionSecondsRef.current === 0 && targetSessionSeconds > 0)) {
          setOnsiteSeconds(baseOnsite);
          setWfhSeconds(baseWfh);
          setSessionSeconds(targetSessionSeconds);
        }
        setCurrentAccessType(activeMode);

        const nextLimits = {
          onsiteMinHours: primaryRecord.onsiteMinHours,
          onsiteMaxHours: primaryRecord.onsiteMaxHours,
          wfhMinHours: primaryRecord.wfhMinHours,
          wfhMaxHours: primaryRecord.wfhMaxHours,
          onsiteAllocated: Boolean(primaryRecord.onsiteAllocated || baseOnsite > 0),
          wfhAllocated: Boolean(primaryRecord.wfhAllocated || baseWfh > 0),
          status: primaryRecord.status,
          manualOverride: Boolean(primaryRecord.manualOverride)
        };
        setAttendanceLimits(nextLimits);

        try {
          const snapshot = JSON.stringify({
            sessionActive: Boolean(activeRecord),
            attendanceId: activeRecord?._id || null,
            lastCheckInMs: anchorLastCheckInMs,
            baseOnsiteSeconds: anchorBaseOnsite,
            baseWfhSeconds: anchorBaseWfh,
            onsiteSeconds: baseOnsite,
            wfhSeconds: baseWfh,
            sessionSeconds: targetSessionSeconds,
            currentAccessType: activeMode,
            checkInAccess: resolvedAccess,
            attendanceLimits: nextLimits
          });
          const key = `ssms_student_session_${user._id}_${todayStr}`;
          sessionStorage.setItem(key, snapshot);
          localStorage.setItem(key, snapshot);
        } catch {}
      } else {
        activeAnchorRef.current = null;
        setSessionActive(false);
        const mobHold = Boolean(resolvedAccess?.mobileCollection?.checkInOnHold && resolvedAccess?.accessType !== 'wfh');
        setSessionOnHold(mobHold);
        setSessionHoldReason(mobHold ? (resolvedAccess?.mobileCollection?.checkInHoldReason || '') : '');
        setAttendanceId(null);
        attendanceIdRef.current = null;
        localStorage.removeItem('sessionActive');
        localStorage.removeItem('attendanceId');
        setSessionSeconds(0);
        setOnsiteSeconds(0);
        setWfhSeconds(0);
        setCurrentAccessType(grantedAccessType || 'on-site');
        try {
          const emptySnapshot = JSON.stringify({
            sessionActive: false,
            onsiteSeconds: 0,
            wfhSeconds: 0,
            sessionSeconds: 0,
            currentAccessType: grantedAccessType || 'on-site',
            checkInAccess: resolvedAccess
          });
          const key = `ssms_student_session_${user._id}_${todayStr}`;
          sessionStorage.setItem(key, emptySnapshot);
          localStorage.setItem(key, emptySnapshot);
        } catch {}
      }
      setAttendanceSynced(true);
      setIsSyncing(false);
    } catch (attErr) {
      console.error('Failed to restore attendance session:', attErr);
      if (syncRetryCountRef.current < 2) {
        syncRetryCountRef.current += 1;
        setTimeout(() => {
          syncAttendanceSession();
        }, 1500);
      } else {
        setIsSyncing(false);
      }
    }
  }, [user?._id, user?.role]);

  // Fetch pending notifications count – extracted to component scope so child pages can call it
  const fetchCounts = useCallback(async () => {
    try {
      const batchParam = selectedBatchId ? `?batchId=${selectedBatchId}` : '';
      const { data: onlineData } = await axios.get(`/attendance/active-count${batchParam}`, { _skipOutagePopup: true });
      setOnlineStudentsCount(onlineData.activeCount || 0);

      const currentCleared = getPersistedClearedNotifs();

      if (user?.role === 'admin' || user?.role === 'mentor') {
        const dashUrl = `/analytics/dashboard?timeframe=daily&batchId=${selectedBatchId || 'all'}`;
        const [dashboardRes, gamificationRes] = await Promise.all([
          axios.get(dashUrl, { _skipOutagePopup: true }),
          axios.get('/gamification/status', { _skipOutagePopup: true }).catch(e => ({ data: {} }))
        ]);
        const data = dashboardRes.data;
        const gamification = gamificationRes.data;

        setPendingCount(data.pendingReviews || 0);
        setLeavesCount(data.pendingLeavesCount || 0);
        setDisciplinaryAppealsCount(data.pendingDisciplinaryAppealsCount || 0);
        setJoinsCount(data.joinRequestsCount || 0);
        setClusterRequestsCount(data.pendingClusterRequestsCount || 0);
        setChatCount(data.recentChats || 0);

        const seenIds = new Set();
        const newNotifs = (data.notifications || []).filter(n => {
          if (!n || !n.id || seenIds.has(n.id) || currentCleared.includes(n.id)) return false;
          seenIds.add(n.id);
          return true;
        });

        if (knownNotifIdsRef.current === null) {
          knownNotifIdsRef.current = new Set(newNotifs.map(n => n.id));
        } else {
          const brandNew = newNotifs.filter(n => !knownNotifIdsRef.current.has(n.id));
          brandNew.forEach(n => knownNotifIdsRef.current.add(n.id));

          if (brandNew.length > 0) {
            playNotifSound(getNotifSoundKey(brandNew[0]));
            brandNew.slice(0, 4).forEach((item) => {
              showGlossyNotification({
                typeLabel: item.type === 'submission' ? 'New Submission' : item.type === 'task' ? 'Task Notification' : item.type === 'leave' ? 'Leave Request' : item.type === 'grade' ? 'Academic Update' : 'Academic Alert',
                title: item.title || 'Notification',
                subtitle: item.time ? new Date(item.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '',
                text: item.message || item.text || '',
                iconLetter: item.type === 'submission' ? '📤' : item.type === 'task' ? '📋' : item.type === 'leave' ? '🏖️' : item.type === 'grade' ? '📝' : '🔔',
                gradient: item.type === 'submission' 
                  ? 'linear-gradient(135deg, #8b5cf6, #d946ef)' 
                  : item.type === 'task' 
                    ? 'linear-gradient(135deg, #6366f1, #3b82f6)' 
                    : item.type === 'leave'
                      ? 'linear-gradient(135deg, #f59e0b, #ef4444)'
                      : 'linear-gradient(135deg, #6366f1, #a855f7)',
                actionText: 'View',
                taskId: item.taskId,
                taskTitle: item.taskTitle,
                studentName: item.studentName,
                submissionId: item.submissionId,
                type: item.type,
                onConfirm: () => navigateToNotificationTarget(item)
              });
            });
          }
        }

        setNotifications(newNotifs);
        setUserCoins(gamification.coins || 0);
        setGamificationData(gamification);
      } else if (user?.role === 'student') {
        const [analyticsSettled, gamificationSettled, friendsSettled] = await Promise.allSettled([
          axios.get(`/analytics/student/${user._id}?mini=true`, { _skipOutagePopup: true }),
          axios.get('/gamification/status', { _skipOutagePopup: true }),
          axios.get('/gamification/friends', { _skipOutagePopup: true })
        ]);
        const data = analyticsSettled.status === 'fulfilled' ? analyticsSettled.value.data : null;
        const gamification = gamificationSettled.status === 'fulfilled' ? gamificationSettled.value.data : null;
        const friendsData = friendsSettled.status === 'fulfilled' ? friendsSettled.value.data : null;

        if (data) {
          setPendingCount(data.pendingTasks || 0);
          setChatCount(data.recentChats || 0);
        }
        if (friendsData) {
          setFriendRequestsCount(friendsData?.pendingIncoming?.length || 0);
        }
        if (gamification) {
          const coinsVal = gamification.coins || 0;
          setUserCoins(coinsVal);
          setCoinsLoaded(true);
          setGamificationData(gamification);
          try { sessionStorage.setItem(`ssms_coins_${user._id}`, String(coinsVal)); } catch {}
        }

        const seenIds = new Set();
        const newNotifs = ((data && data.notifications) || []).filter(n => {
          if (!n || !n.id || seenIds.has(n.id) || currentCleared.includes(n.id)) return false;
          seenIds.add(n.id);
          return true;
        });

        if (knownNotifIdsRef.current === null) {
          knownNotifIdsRef.current = new Set(newNotifs.map(n => n.id));
        } else {
          const brandNew = newNotifs.filter(n => !knownNotifIdsRef.current.has(n.id));
          brandNew.forEach(n => knownNotifIdsRef.current.add(n.id));

          if (brandNew.length > 0) {
            playNotifSound(getNotifSoundKey(brandNew[0]));
            brandNew.slice(0, 4).forEach((item) => {
              showGlossyNotification({
                typeLabel: item.type === 'task' ? 'New Task' : item.type === 'grade' ? 'Task Graded' : 'Academic Alert',
                title: item.title || 'Notification',
                subtitle: item.time ? new Date(item.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '',
                text: item.message || item.text || '',
                iconLetter: item.type === 'task' ? '📋' : item.type === 'grade' ? '📝' : '🔔',
                gradient: item.type === 'grade' ? 'linear-gradient(135deg, #10b981, #059669)' : 'linear-gradient(135deg, #6366f1, #3b82f6)',
                actionText: 'View',
                taskId: item.taskId,
                taskTitle: item.taskTitle,
                submissionId: item.submissionId,
                type: item.type,
                onConfirm: () => navigateToNotificationTarget(item)
              });
            });
          }
        }

        setNotifications(newNotifs);
      }
    } catch (e) {
      console.error('Failed to fetch counts');
    }
  }, [user?._id, user?.role, selectedBatchId, getPersistedClearedNotifs]);

  const handleInternalPageReload = useCallback(async () => {
    if (reloadingInternal) return;
    setReloadingInternal(true);
    const activePath = pathnameRef.current || '/';
    try {
      // Guarantee every API request initiated by the remounted panel hits the live server
      markManualReloadActive(3000);
      invalidateCacheForRoute(activePath, user?._id);
      triggerInternalPageReload(activePath);
      setRouteReloadNonces(prev => ({
        ...prev,
        [activePath]: Number(prev[activePath] || 0) + 1
      }));
      await Promise.allSettled([
        fetchCounts?.(),
        syncAttendanceSession?.(),
        refreshBatches?.(true)
      ]);
    } finally {
      setTimeout(() => setReloadingInternal(false), 750);
    }
  }, [reloadingInternal, user?._id, fetchCounts, syncAttendanceSession, refreshBatches]);

  useEffect(() => {
    if (user?._id) {
      fetchCounts();
      syncAttendanceSession();
      
      let intervalId;
      let resumeTimeoutId;
      const startInterval = (ms) => {
        if (intervalId) clearInterval(intervalId);
        intervalId = setInterval(fetchCounts, ms);
      };

      // Active polling: 60s + random stagger (0-8s) so 200+ students never hit backends on the exact same second
      const pollJitterMs = Math.floor(Math.random() * 8000);
      startInterval(60000 + pollJitterMs);

      const handleVisibilityChange = () => {
        if (document.hidden) {
          if (resumeTimeoutId) clearTimeout(resumeTimeoutId);
          // Throttle background polling to 3 minutes to optimize free backend nodes
          startInterval(180000 + pollJitterMs);
        } else {
          // Wait briefly with jitter after sleep/tab-resume so OS Wi-Fi & sockets settle without thundering herd
          if (resumeTimeoutId) clearTimeout(resumeTimeoutId);
          resumeTimeoutId = setTimeout(() => {
            fetchCounts();
          }, 1000 + Math.floor(Math.random() * 1500));
          startInterval(60000 + pollJitterMs);
        }
      };

      document.addEventListener('visibilitychange', handleVisibilityChange);

        return () => {
        if (intervalId) clearInterval(intervalId);
        if (resumeTimeoutId) clearTimeout(resumeTimeoutId);
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      };
    }
  }, [user?._id, fetchCounts, syncAttendanceSession]); // Re-fetch or clear only when user identity or batch scope changes

  // Auto-refresh check-in status right at scheduled Auto-WFH unlock time (IST) even without tab focus or socket push
  useEffect(() => {
    const dw = checkInAccess?.dailyWorkload;
    if (user?.role !== 'student' || !dw?.autoWfhEnabled || dw?.autoWfhGranted || !dw?.autoWfhTime) {
      return;
    }

    const parts = String(dw.autoWfhTime).trim().split(':');
    if (parts.length < 2) return;
    const hh = String(parseInt(parts[0], 10) || 19).padStart(2, '0');
    const mm = String(parseInt(parts[1], 10) || 0).padStart(2, '0');
    const todayIST = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
    const targetMs = Date.parse(`${todayIST}T${hh}:${mm}:00+05:30`);
    if (Number.isNaN(targetMs)) return;

    const rawDelay = targetMs - Date.now() + 1500;
    const delayMs = rawDelay <= 0 ? 1500 : Math.min(rawDelay, 12 * 3600 * 1000);
    const timer = setTimeout(() => {
      syncAttendanceSession();
    }, delayMs);

    return () => clearTimeout(timer);
  }, [
    user?.role,
    checkInAccess?.dailyWorkload?.autoWfhEnabled,
    checkInAccess?.dailyWorkload?.autoWfhGranted,
    checkInAccess?.dailyWorkload?.autoWfhTime,
    syncAttendanceSession
  ]);

  // Listen for real-time administrator force-checkout and access restriction events
  useEffect(() => {
    if (socket && user?.role === 'student') {
      const handleForceCheckout = (data) => {
        playNotifSound('alert_warning');
        console.log('Force-checkout event received via socket:', data);
        activeAnchorRef.current = null;
        setSessionActive(false);
        setAttendanceId(null);
        attendanceIdRef.current = null;
        localStorage.removeItem('sessionActive');
        localStorage.removeItem('attendanceId');
        if (timerIntervalRef.current) {
          clearInterval(timerIntervalRef.current);
          timerIntervalRef.current = null;
        }
        Swal.fire({
          icon: 'warning',
          title: 'Session Checked Out',
          text: data?.reason ? `Your session was ended: ${data.reason}` : 'Your active attendance session has been ended by the mentor/administrator.',
          confirmButtonColor: '#f97316'
        });
      };

      const handleAccessRestricted = (data) => {
        playNotifSound('alert_warning');
        activeAnchorRef.current = null;
        setSessionActive(false);
        setAttendanceId(null);
        attendanceIdRef.current = null;
        localStorage.removeItem('sessionActive');
        localStorage.removeItem('attendanceId');
        if (timerIntervalRef.current) {
          clearInterval(timerIntervalRef.current);
          timerIntervalRef.current = null;
        }

        const isSuspension = data.action === 'suspend';
        const untilStr = data.suspendedUntil ? new Date(data.suspendedUntil).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : '';

        if (!isSuspension) {
          // Disciplinary block -> transition directly into locked letter submission portal
          refreshUser?.();
          Swal.fire({
            icon: 'error',
            title: '⛔ Student Panel Blocked',
            html: `
              <div class="text-left text-sm space-y-2">
                <p class="text-slate-700 dark:text-slate-300">Your panel access has been <strong>blocked</strong>${data.byName ? ` by ${data.byName}` : ''}.</p>
                ${data.reason ? `<div class="p-3 bg-red-500/10 border border-red-500/20 rounded-xl text-red-600 dark:text-red-400 font-medium"><strong>Reason:</strong> ${data.reason}</div>` : ''}
                <p class="text-xs text-slate-500">Upload and submit your explanation letter for mentor approval to reopen your panel.</p>
              </div>
            `,
            confirmButtonColor: '#ef4444',
            confirmButtonText: 'Open Letter Portal'
          });
          return;
        }

        Swal.fire({
          icon: 'warning',
          title: '⏳ Panel Access Suspended',
          html: `
            <div class="text-left text-sm space-y-2.5">
              <p class="text-slate-700 dark:text-slate-300">You are temporarily suspended from accessing the student management panel by your ${data.by || 'mentor'}.</p>
              ${untilStr ? `
                <div class="p-3 bg-amber-500/10 border border-amber-500/30 rounded-xl space-y-1">
                  <p class="text-[11px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">Suspension Lifts At:</p>
                  <p class="text-xs font-mono font-black text-amber-900 dark:text-amber-200">${untilStr}</p>
                </div>
              ` : ''}
              ${data.reason ? `
                <div class="p-3 bg-red-500/10 border border-red-500/20 rounded-xl text-red-600 dark:text-red-400 font-medium">
                  <strong>Reason:</strong> ${data.reason}
                </div>
              ` : ''}
              <p class="text-xs text-slate-500">You will be logged out of the session now.</p>
            </div>
          `,
          confirmButtonColor: '#f59e0b',
          confirmButtonText: 'Log Out',
          allowOutsideClick: false,
          allowEscapeKey: false
        }).then(() => {
          logout();
          navigate('/login');
        });
      };

      const handleWarningCardIssued = (data) => {
        playNotifSound('alert_warning');
        refreshUser?.();
        fetchCounts?.();
        showGlossyNotification({
          typeLabel: 'Disciplinary Warning',
          title: `Warning Card #${data?.cardNumber || ''} Issued`,
          subtitle: `${data?.coinsDeducted ?? 0} Coins Deducted (50% Penalty)`,
          text: `${data?.reason || 'Conduct violation'} • Remaining balance: ${data?.coinsAfter ?? 0} coins.`,
          iconLetter: '⚠️',
          gradient: 'linear-gradient(135deg, #f59e0b, #dc2626)',
          confirmButtonText: 'View Standing',
          onConfirm: () => navigate('/student/disciplinary')
        });
      };

      const handleAccessRestored = (data) => {
        playNotifSound('task_graded');
        refreshUser?.();
        fetchCounts?.();
        showGlossyNotification({
          typeLabel: 'Access Restored',
          title: 'Panel Access Restored',
          subtitle: 'Status: Active',
          text: data?.message || 'Your student panel access has been restored!',
          iconLetter: '✅',
          gradient: 'linear-gradient(135deg, #10b981, #059669)',
          confirmButtonText: 'Great!',
          timer: 6000
        });
      };

      socket.on('force-checkout', handleForceCheckout);
      socket.on('account-access-restricted', handleAccessRestricted);
      socket.on('warning-card-issued', handleWarningCardIssued);
      socket.on('account-access-restored', handleAccessRestored);

        return () => {
        socket.off('force-checkout', handleForceCheckout);
        socket.off('account-access-restricted', handleAccessRestricted);
        socket.off('warning-card-issued', handleWarningCardIssued);
        socket.off('account-access-restored', handleAccessRestored);
      };
    }

    if (socket && (user?.role === 'mentor' || user?.role === 'admin')) {
      const handleAppealSubmitted = (data) => {
        playNotifSound('alert_warning');
        setDisciplinaryAppealsCount(prev => prev + 1);
        fetchCounts?.();
        showGlossyNotification({
          typeLabel: 'Disciplinary Appeal',
          title: `${data?.studentName || 'Student'} Submitted Letter`,
          subtitle: data?.batchName || 'Panel Unblock Request',
          text: 'Explanation letter uploaded and awaiting your review to reopen panel.',
          iconLetter: '📄',
          gradient: 'linear-gradient(135deg, #f59e0b, #ef4444)',
          confirmButtonText: 'Review Letter',
          onConfirm: () => navigate('/access-logs')
        });
      };

      socket.on('disciplinary-appeal-submitted', handleAppealSubmitted);
      return () => {
        socket.off('disciplinary-appeal-submitted', handleAppealSubmitted);
      };
    }
  }, [socket, user?._id, user?.role, logout, navigate, refreshUser, fetchCounts, showGlossyNotification]);

  // Real-time Messaging, Announcements & Social Notifications (WhatsApp-style Top-Right Popup)
  useEffect(() => {
    const activeUser = userRef.current;
    if (!socket || !activeUser) return;

    const chatPath = activeUser.role === 'student' ? '/student/chat' : '/chat';

    const handleDirectMessageNotif = (data) => {
      playNotifSound('direct_message');
      setChatCount(prev => prev + 1);

      if (!pathnameRef.current.includes('/chat')) {
        showGlossyNotification({
          typeLabel: 'Direct Message',
          title: data.senderName,
          text: data.text,
          iconLetter: (data.senderName || 'U').charAt(0).toUpperCase(),
          gradient: 'linear-gradient(135deg, #6366f1, #8b5cf6)',
          confirmButtonText: 'Reply 💬',
          timer: false,
          onConfirm: () => navigate(chatPath)
        });
      }
    };

    const handleGroupMessageNotif = (data) => {
      playNotifSound('group_batch_message');
      setChatCount(prev => prev + 1);

      if (!pathnameRef.current.includes('/chat')) {
        showGlossyNotification({
          typeLabel: 'Group Chat',
          title: data.groupName || 'Chat Group',
          subtitle: `Sent by ${data.senderName}`,
          text: data.text,
          iconLetter: (data.groupName || 'G').charAt(0).toUpperCase(),
          gradient: 'linear-gradient(135deg, #a855f7, #ec4899)',
          confirmButtonText: 'Reply 💬',
          timer: false,
          onConfirm: () => navigate(chatPath)
        });
      }
    };

    const handleBatchMessageNotif = (data) => {
      playNotifSound('group_batch_message');
      setChatCount(prev => prev + 1);

      if (!pathnameRef.current.includes('/chat')) {
        showGlossyNotification({
          typeLabel: 'Batch Channel',
          title: data.batchName || 'Academic Batch',
          subtitle: `Sent by ${data.senderName}`,
          text: data.text,
          iconLetter: '#',
          gradient: 'linear-gradient(135deg, #3b82f6, #06b6d4)',
          confirmButtonText: 'Open Chat 💬',
          timer: false,
          onConfirm: () => navigate(chatPath)
        });
      }
    };

    const handleAnnouncementNotif = (data) => {
      playNotifSound('announcement');
      showGlossyNotification({
        typeLabel: 'Announcement',
        title: data.title ? `📢 ${data.title}` : '📢 Broadcast Announcement',
        subtitle: data.senderName ? `By ${data.senderName}` : 'Academic Announcement',
        text: data.text,
        iconLetter: '📢',
        gradient: 'linear-gradient(135deg, #f59e0b, #ef4444)',
        confirmButtonText: 'View Chat 💬',
        timer: 8000,
        onConfirm: () => navigate(chatPath)
      });
    };

    const handleFriendRequestReceived = (data) => {
      setFriendRequestsCount(prev => prev + 1);
      playNotifSound('friend_request');
      showGlossyNotification({
        typeLabel: 'Friend Request',
        title: data.requester.name,
        subtitle: data.requester.rollNumber ? `Roll: ${data.requester.rollNumber}` : 'Student Connection',
        text: 'Sent you a friend request. Accept in Connections or Chat to unlock private messaging!',
        iconLetter: '🤝',
        gradient: 'linear-gradient(135deg, #3b82f6, #10b981)',
        confirmButtonText: 'View Request 🤝',
        timer: 8000,
        onConfirm: () => navigate(user?.role === 'student' ? '/student/connections' : '/')
      });
    };

    const handleFriendRequestAccepted = (data) => {
      playNotifSound('friend_request');
      setFriendRequestsCount(prev => Math.max(0, prev - 1));
      showGlossyNotification({
        typeLabel: 'Friend Connected',
        title: data.friend.name,
        subtitle: 'Connection Accepted',
        text: `You and ${data.friend.name} are now friends! 1-on-1 private messaging and coin sharing are now unlocked.`,
        iconLetter: '🎉',
        gradient: 'linear-gradient(135deg, #10b981, #06b6d4)',
        confirmButtonText: 'Message Friend 💬',
        timer: 8000,
        onConfirm: () => navigate(chatPath)
      });
    };

    const handleCoinsReceived = (data) => {
      playNotifSound('coins_reward');
      if (typeof data.newCoins === 'number') {
        setUserCoins(data.newCoins);
      } else if (typeof data.amount === 'number') {
        setUserCoins(prev => prev + data.amount);
      }
      showGlossyNotification({
        typeLabel: 'Coins Received',
        title: `+${data.amount} Coins`,
        subtitle: data.sender?.name || 'SRSMS Rewards',
        text: data.reason || `${data.sender?.name || 'A friend'} shared ${data.amount} gamification coins with you!`,
        iconLetter: <GoldCoinIcon size={22} />,
        gradient: 'linear-gradient(135deg, #f59e0b, #d97706)',
        confirmButtonText: user?.role === 'student' ? 'Shop Rewards 🛍️' : 'View Coins',
        timer: 7000,
        onConfirm: () => navigate(user?.role === 'student' ? '/student/shop' : '/gamification')
      });
    };

    const handleNewTaskAssigned = (data) => {
      playNotifSound('new_task');
      fetchCounts();
      showGlossyNotification({
        typeLabel: 'New Task Assigned',
        title: data?.title || 'Academic Task Assigned',
        subtitle: data?.batchName || 'Your Batch',
        text: data?.title ? `"${data.title}" has been published! Complete it to earn 10x marks in coins.` : 'A new task has been assigned to your batch.',
        iconLetter: '📋',
        gradient: 'linear-gradient(135deg, #6366f1, #3b82f6)',
        actionText: 'View Task',
        taskId: data?._id || data?.taskId,
        taskTitle: data?.title,
        type: 'task',
        onConfirm: () => navigateToNotificationTarget({
          type: 'task',
          title: data?.title || 'New Task Assigned',
          text: data?.title || '',
          taskId: data?._id || data?.taskId,
          taskTitle: data?.title
        })
      });
    };

    const handleTaskGraded = (data) => {
      playNotifSound('task_graded');
      fetchCounts();
      if (typeof data?.newCoins === 'number') {
        setUserCoins(data.newCoins);
        setCoinsLoaded(true);
        try {
          if (userRef.current?._id) {
            sessionStorage.setItem(`ssms_coins_${userRef.current._id}`, String(data.newCoins));
          }
        } catch (cacheErr) {
          console.warn('Failed updating coins session cache:', cacheErr);
        }
        if (userRef.current) {
          updateUser?.({ ...userRef.current, coins: data.newCoins });
        }
      } else if (typeof data?.coinsAwarded === 'number' && data.coinsAwarded > 0) {
        setUserCoins(prev => prev + data.coinsAwarded);
      }
      const isSundayTaskReward = Boolean(
        user?.role === 'student' &&
        data?.coinsAwarded > 0 &&
        (data?.isSundaySpecial || isSundayIST(getTodayKey()))
      );
      if (isSundayTaskReward) {
        const multiplier = Number(data?.coinMultiplier || 2);
        triggerDoubleCoinsFx({
          dedupeKey: data?.submissionId ? `task_${data.submissionId}` : undefined,
          badgeLabel: `Sunday Special • ${multiplier}x Task Bonus`,
          heading: 'DOUBLE COINS!',
          coinsAwarded: Number(data.coinsAwarded),
          multiplier,
          headlineText: `+${Number(data.coinsAwarded).toLocaleString()} Task Coins Credited (${multiplier}× Bonus!)`,
          subtext: data?.title
            ? `"${data.title}" completed on Sunday Special!`
            : 'Sunday Special 2x task coins added to your wallet!'
        });
      }
      const isSaruAi = data?.gradedBy === 'SaRu AI';
      const coinNote = data?.coinsAwarded > 0 ? ` • +${data.coinsAwarded} Coins${isSundayTaskReward ? ' (2× Sunday!)' : ''}` : '';
      const caseNote = data?.passedCount !== undefined && data?.totalCount
        ? ` (${data.passedCount}/${data.totalCount} cases)`
        : '';
      showGlossyNotification({
        typeLabel: isSaruAi ? 'SaRu AI Grading' : 'Task Graded',
        title: data?.title || (isSaruAi ? 'Graded by SaRu AI' : 'Task Reviewed'),
        subtitle: data?.marksObtained !== undefined
          ? `Score: ${data.marksObtained} / ${data.maxMarks || 100}${caseNote}${coinNote}${isSaruAi ? ' • SaRu IDE' : ''}`
          : (isSaruAi ? 'Evaluated by SaRu AI' : 'Evaluated by Mentor'),
        text: data?.title
          ? (isSaruAi
              ? `Your submission for "${data.title}" was evaluated by SaRu AI Grading!`
              : `Your submission for "${data.title}" was reviewed by your mentor!`)
          : (isSaruAi ? 'Your task submission was evaluated by SaRu AI Grading.' : 'Your task submission was reviewed.'),
        iconLetter: isSaruAi ? '✨' : '✅',
        gradient: isSaruAi ? 'linear-gradient(135deg, #4f46e5, #059669)' : 'linear-gradient(135deg, #10b981, #059669)',
        actionText: 'View Grades',
        taskId: data?.taskId,
        taskTitle: data?.title,
        type: 'grade',
        onConfirm: () => navigateToNotificationTarget({
          type: 'grade',
          title: data?.title || (isSaruAi ? 'SaRu AI Grading' : 'Task Graded'),
          taskId: data?.taskId
        })
      });
    };

    socket.on('new-direct-message-notification', handleDirectMessageNotif);
    socket.on('new-group-message-notification', handleGroupMessageNotif);
    socket.on('new-batch-message-notification', handleBatchMessageNotif);
    socket.on('announcement-broadcast', handleAnnouncementNotif);
    socket.on('friend-request-received', handleFriendRequestReceived);
    socket.on('friend-request-accepted', handleFriendRequestAccepted);
    socket.on('coins-received', handleCoinsReceived);
    socket.on('new-task-assigned', handleNewTaskAssigned);
    socket.on('task-graded', handleTaskGraded);

    const handleCheckInAccessUpdated = () => {
      syncAttendanceSession();
    };
    const handleMobileCollectionUpdated = (payload) => {
      syncAttendanceSession();
      if (user?.role === 'student' && payload?.action === 'mobile_released_checkin_hold') {
        playNotifSound('announcement');
        showGlossyNotification({
          typeLabel: 'On-Site Check-In On Hold',
          title: 'Timer Paused — Mobile Released',
          subtitle: 'Re-submit Mobile to Resume',
          text: 'Your mobile was released with Check-In Hold. Your On-Site timer is paused and will resume from this point once you submit & confirm your mobile again.',
          iconLetter: '⏸️',
          gradient: 'linear-gradient(135deg, #d97706, #ea580c)',
          actionText: 'Open Mobile Panel',
          route: '/student/mobile-collection'
        });
      } else if (user?.role === 'student' && (payload?.action === 'deposit_confirmed' || payload?.action === 'not_brought_approved')) {
        playNotifSound('task_graded');
        showGlossyNotification({
          typeLabel: 'Mobile Collection Verified',
          title: payload?.timerResumed ? 'On-Site Timer Resumed!' : 'Daily Check-In Unlocked!',
          subtitle: payload?.action === 'not_brought_approved' ? 'Admin Approved Exemption' : 'Physical Deposit Confirmed',
          text: payload?.timerResumed
            ? 'Mobile re-deposit confirmed! Your On-Site check-in timer has resumed from where it stopped.'
            : 'Your mobile submission is verified. You can now click Check In on your Student Dashboard.',
          iconLetter: '📱',
          gradient: 'linear-gradient(135deg, #10b981, #0d9488)',
          actionText: 'Go to Dashboard',
          route: '/student'
        });
      }
    };
    const handleClustersUpdated = (payload) => {
      syncAttendanceSession();
      if (user?.role === 'student' && payload?.resetAll) {
        playNotifSound('announcement');
        showGlossyNotification({
          typeLabel: 'Cluster Reset',
          title: 'Re-Apply for Your Cluster',
          subtitle: 'Updated by Mentor',
          text: 'Your batch mentor reset cluster assignments. Open My Batches to select and apply for your cluster.',
          iconLetter: '🔄',
          gradient: 'linear-gradient(135deg, #4f46e5, #0ea5e9)',
          actionText: 'Open My Batches',
          onConfirm: () => navigate('/student/batches')
        });
      }
    };
    const handleTempAccessUpdated = (payload) => {
      refreshUser?.();
      syncAttendanceSession();
      if (payload?.active) {
        playNotifSound('success');
        showGlossyNotification({
          typeLabel: 'Temporary Panel Access',
          title: `1-Day Access Granted (${payload.tempAccessDateStr || 'Today'})`,
          subtitle: payload.tempAccessWithoutCheckIn ? 'Tasks enabled without Check-In' : 'Temporary exemption active',
          text: payload.reason || 'Granted by admin/mentor for today.',
          iconLetter: '🔓',
          gradient: 'linear-gradient(135deg, #0284c7, #4f46e5)',
          route: '/student/tasks'
        });
      }
    };
    socket.on('checkin-access-updated', handleCheckInAccessUpdated);
    socket.on('checkin_access_updated', handleCheckInAccessUpdated);
    socket.on('mobile-collection-updated', handleMobileCollectionUpdated);
    socket.on('daily-workload-updated', handleCheckInAccessUpdated);
    socket.on('attendance_policy_updated', handleCheckInAccessUpdated);
    socket.on('attendance_updated', handleCheckInAccessUpdated);
    socket.on('attendance-updated', handleCheckInAccessUpdated);
    socket.on('clusters_updated', handleClustersUpdated);
    socket.on('temp-access-updated', handleTempAccessUpdated);

    const handleClusterRequestSync = (payload) => {
      if (user?.role === 'admin' || user?.role === 'mentor') {
        fetchCounts();
      } else {
        handleCheckInAccessUpdated();
        fetchCounts();
        const reqObj = payload?.request;
        if (payload?.status && reqObj) {
          const isApproved = payload.status === 'approved';
          const isChange = reqObj.requestType === 'preference_update' || reqObj.requestType === 'shift';
          const pct = reqObj.approvedPreferences?.workloadPercent || reqObj.requestedPreferences?.workloadPercent || 100;
          const clusterName = reqObj.targetClusterNameSnapshot || reqObj.targetClusterId?.name || 'Cluster';
          playNotifSound(isApproved ? 'task_graded' : 'announcement');
          showGlossyNotification({
            typeLabel: isApproved
              ? (isChange ? 'Preference Change Approved' : 'Preferences Approved')
              : 'Preference Rejected',
            title: isApproved
              ? (isChange ? `Preference Change Approved (${pct}%)` : `${clusterName} Approved (${pct}%)`)
              : `${clusterName} Request Rejected`,
            subtitle: reqObj.batchId?.batchName || 'Cluster Workload',
            text: isApproved
              ? `Active workload rules (${pct}%)${reqObj.effectiveFromDateStr ? ` take effect ${reqObj.effectiveFromDateStr}` : ' are updated'}.`
              : (reqObj.reviewNote || 'Your cluster preference request was rejected by mentor.'),
            iconLetter: isApproved ? '✅' : '⚠️',
            gradient: isApproved
              ? 'linear-gradient(135deg, #10b981, #059669)'
              : 'linear-gradient(135deg, #e11d48, #f59e0b)',
            route: '/student/tasks'
          });
        }
      }
    };
    const handleFocusPenaltyApplied = (payload) => {
      if (typeof payload?.remainingCoins === 'number') {
        setUserCoins(payload.remainingCoins);
      }
      fetchCounts?.();
    };
    const handleFocusRefundApplied = (payload) => {
      if (typeof payload?.remainingCoins === 'number') {
        setUserCoins(payload.remainingCoins);
      }
      if (Number(payload?.refundedCoins) > 0) {
        showNotificationPopup({
          id: `focus-refund-${Date.now()}`,
          title: 'Focus Mode Coins Resent',
          subtitle: payload.batchName || 'SaRu AI Refund',
          text: `+${payload.refundedCoins} Coins returned to your account${payload.refundedByName ? ` by ${payload.refundedByName}` : ''}.`,
          iconLetter: '🪙',
          gradient: 'linear-gradient(135deg, #10b981, #059669)',
          route: '/student/bank'
        });
      }
      fetchCounts?.();
    };
    socket.on('cluster_request_created', handleClusterRequestSync);
    socket.on('cluster_request_resolved', handleClusterRequestSync);
    socket.on('focus-mode-penalty-applied', handleFocusPenaltyApplied);
    socket.on('focus-mode-refund-applied', handleFocusRefundApplied);

    return () => {
      socket.off('cluster_request_created', handleClusterRequestSync);
      socket.off('cluster_request_resolved', handleClusterRequestSync);
      socket.off('focus-mode-penalty-applied', handleFocusPenaltyApplied);
      socket.off('focus-mode-refund-applied', handleFocusRefundApplied);
      socket.off('new-direct-message-notification', handleDirectMessageNotif);
      socket.off('new-group-message-notification', handleGroupMessageNotif);
      socket.off('new-batch-message-notification', handleBatchMessageNotif);
      socket.off('announcement-broadcast', handleAnnouncementNotif);
      socket.off('friend-request-received', handleFriendRequestReceived);
      socket.off('friend-request-accepted', handleFriendRequestAccepted);
      socket.off('coins-received', handleCoinsReceived);
      socket.off('new-task-assigned', handleNewTaskAssigned);
      socket.off('task-graded', handleTaskGraded);
      socket.off('checkin-access-updated', handleCheckInAccessUpdated);
      socket.off('checkin_access_updated', handleCheckInAccessUpdated);
      socket.off('mobile-collection-updated', handleMobileCollectionUpdated);
      socket.off('daily-workload-updated', handleCheckInAccessUpdated);
      socket.off('attendance_policy_updated', handleCheckInAccessUpdated);
      socket.off('attendance_updated', handleCheckInAccessUpdated);
      socket.off('attendance-updated', handleCheckInAccessUpdated);
      socket.off('clusters_updated', handleClustersUpdated);
      socket.off('temp-access-updated', handleTempAccessUpdated);
    };
  }, [socket, user?._id, user?.role, navigate, fetchCounts, syncAttendanceSession]);



  const endSession = async (overrideSeconds) => {
    if (checkingInRef.current) return;
    if (user?.role === 'student' && attendanceIdRef.current) {
      checkingInRef.current = true;
      setIsCheckingIn(true);
      try {
        const finalSeconds = typeof overrideSeconds === 'number' ? overrideSeconds : sessionSecondsRef.current;
        await axios.post(`/attendance/checkout/${attendanceIdRef.current}`, {
          totalSeconds: finalSeconds
        });
        
        activeAnchorRef.current = null;
        setSessionActive(false);
        setAttendanceId(null);
        attendanceIdRef.current = null;
        localStorage.removeItem('sessionActive');
        localStorage.removeItem('attendanceId');

        if (timerIntervalRef.current) {
          clearInterval(timerIntervalRef.current);
          timerIntervalRef.current = null;
        }

        // Fetch fresh aggregated total
        try {
          await syncAttendanceSession();
        } catch (e) { console.error('Failed to sync summary:', e); }

        Swal.fire({
          icon: 'success',
          title: 'Checked Out Successfully',
          text: 'Have a great day! Your attendance session has been ended.',
          confirmButtonColor: '#10b981',
          timer: 3500
        });

      } catch (e) {
        console.error('Checkout failed:', e);
        Swal.fire({
          icon: 'error',
          title: 'Check-out Failed',
          text: e.response?.data?.message || 'Unable to check out. Please verify your internet connection and try again.',
          confirmButtonColor: '#ef4444'
        });
      } finally {
        checkingInRef.current = false;
        setIsCheckingIn(false);
      }
    } else {
      setSessionActive(false);
      localStorage.removeItem('sessionActive');
      if (timerIntervalRef.current) {
        clearInterval(timerIntervalRef.current);
        timerIntervalRef.current = null;
      }
      Swal.fire({
        icon: 'warning',
        title: 'Check-out Resynced',
        text: 'The active session could not be verified on the server, but your local session has been cleared.',
        confirmButtonColor: '#f59e0b'
      });
    }
  };

  const handleLogout = async () => {
    if (user?.role === 'student' && sessionActive) {
      Swal.fire({
        icon: 'warning',
        title: 'Please Check Out First',
        text: 'You must check out from your current attendance session before logging out.',
        confirmButtonColor: '#10b981'
      });
      return;
    }

    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }

    localStorage.removeItem('sessionActive');
    localStorage.removeItem('attendanceId');
    await logout();
    navigate('/login');
  };

  const formatTime = (totalSeconds) => {
    const h = Math.floor(totalSeconds / 3600).toString().padStart(2, '0');
    const m = Math.floor((totalSeconds % 3600) / 60).toString().padStart(2, '0');
    const s = (totalSeconds % 60).toString().padStart(2, '0');
    return `${h}:${m}:${s}`;
  };

  const clearNotification = (id) => {
    const currentCleared = getPersistedClearedNotifs();
    const updatedCleared = Array.from(new Set([...currentCleared, id]));
    setClearedNotifs(updatedCleared);
    localStorage.setItem(getClearedNotifsKey(), JSON.stringify(updatedCleared));
    setNotifications(prev => prev.filter(n => n.id !== id));
  };

  const clearAllNotifications = () => {
    const currentCleared = getPersistedClearedNotifs();
    const allIds = notifications.map(n => n.id);
    const updatedCleared = Array.from(new Set([...currentCleared, ...allIds]));
    setClearedNotifs(updatedCleared);
    localStorage.setItem(getClearedNotifsKey(), JSON.stringify(updatedCleared));
    setNotifications([]);
    setShowNotifications(false);
  };

  const getBadge = (key, count) => {
    if (key === 'chats' && (location.pathname.startsWith('/chat') || location.pathname.startsWith('/student/chat'))) {
      return 0;
    }
    if (!count || count <= 0) return 0;
    const seen = seenCounts[key] || 0;
    return count > seen ? (count - seen) : 0;
  };

  const adminSections = [
    {
      label: 'Overview',
      links: [
        { name: 'Dashboard', path: '/', icon: <LayoutDashboard size={20} /> },
        { name: 'Portal Directory & Links', path: '/portals', icon: <Share2 size={20} /> },
        { name: 'Traffic Control', path: '/traffic', icon: <Network size={20} /> },
      ]
    },
    {
      label: 'Academic',
      links: [
        { name: 'SaRu AI Workload', path: '/workload-dashboard', icon: <SaruAiAvatar size={20} /> },
        { name: 'Task Management', path: '/tasks', icon: <FileText size={20} /> },
        { name: 'Review Submissions', path: '/reviews', icon: <CheckCircle size={20} />, badge: getBadge('reviews', pendingCount) },
        { name: 'LeetCode Challenges', path: '/leetcode', icon: <Code size={20} /> },
        { name: 'Quiz Tests', path: '/quizzes', icon: <ClipboardCheck size={20} /> },
        { name: 'Mock Drives', path: '/mock-drives', icon: <Briefcase size={20} /> },
        { name: 'Leaderboard', path: '/student/leaderboard', icon: <Trophy size={20} /> },
        { name: 'Cluster Leaderboard', path: '/student/cluster-leaderboard', icon: <Layers size={20} /> },
        { name: 'Study Notes', path: '/admin/notes', icon: <BookOpen size={20} /> },
        { name: 'Syllabus Tracker', path: '/syllabus-tracker', icon: <BookOpen size={20} /> },
      ]
    },
    {
      label: 'Management',
      links: [
        { name: 'Mentor Management', path: '/mentors', icon: <UserCheck size={20} /> },
        { name: 'Batch & Student Setup', path: '/batches', icon: <BookOpen size={20} /> },
        { name: 'Cluster Management', path: '/clusters', icon: <Layers size={20} />, badge: getBadge('clusterRequests', clusterRequestsCount) },
        { name: 'Student Directory', path: '/students', icon: <Users size={20} /> },
        { name: 'Task Tracker', path: '/batch-tracker', icon: <BookOpen size={20} /> },
        { name: 'Gamification Shop Management', path: '/admin/gamification', icon: <Gamepad2 size={20} /> },
        { name: 'Gamification Hub (Free)', path: '/student/wardrobe', icon: <Gamepad2 size={20} /> },
      ]
    },
    {
      label: 'Operations',
      links: [
        { name: 'Attendance', path: '/attendance-logs', icon: <Clock size={20} /> },
        { name: 'Classroom Attendance', path: '/classroom-attendance', icon: <Users size={20} /> },
        { name: 'Check-In Permissions', path: '/checkin-permissions', icon: <ShieldCheck size={20} /> },
        { name: 'Mobile Collection', path: '/mobile-collection', icon: <Smartphone size={20} /> },
        { name: 'Barcode Check-In', path: '/barcode-checkin', icon: <ScanLine size={20} /> },
        { name: 'Focus Mode Monitor', path: '/focus-mode', icon: <Maximize2 size={20} /> },
        { name: 'Class Spin Wheel', path: '#class-spin-wheel', icon: <Disc3 size={20} />, onClick: () => setClassWheelOpen(true) },
        { name: 'Demo Reviews', path: '/demo-reviews', icon: <Star size={20} /> },
        { name: 'Class Timer', path: '/class-timer', icon: <Timer size={20} /> },
        { name: 'Attendance Tracker', path: '/attendance-tracker', icon: <Clock size={20} /> },
        { name: 'Performance Reports', path: '/performance-reports', icon: <BarChart3 size={20} /> },
        { name: 'Cluster Applications', path: '/cluster-applications', icon: <Layers size={20} />, badge: getBadge('clusterRequests', clusterRequestsCount) },
        { name: 'Leave Requests', path: '/leaves', icon: <Calendar size={20} />, badge: getBadge('leaves', leavesCount) },
        { name: 'Batch Chat', path: '/chat', icon: <MessageCircle size={20} />, badge: getBadge('chats', chatCount) },
        { name: 'Activity Logs', path: '/activity-logs', icon: <Activity size={20} /> },
        { name: 'Disciplinary & Appeals', path: '/access-logs', icon: <ShieldAlert size={20} />, badge: getBadge('disciplinaryAppeals', disciplinaryAppealsCount) },
        { name: 'SR Bank', path: '/mentor-treasury', icon: <Landmark size={20} /> },
        { name: 'Rules & Regulations', path: '/rules-regulations', icon: <Scale size={20} /> },
      ]
    },
    {
      label: 'Account',
      links: [
        { name: 'Admin Profile', path: '/profile', icon: <UserIcon size={20} /> },
      ]
    }
  ];

  const mentorSections = [
    {
      label: 'Overview',
      links: [
        { name: 'Dashboard', path: '/', icon: <LayoutDashboard size={20} /> },
        { name: 'Disciplinary & Appeals', path: '/access-logs', icon: <ShieldAlert size={20} />, badge: getBadge('disciplinaryAppeals', disciplinaryAppealsCount) },
        { name: 'SR Bank', path: '/mentor-treasury', icon: <Landmark size={20} /> },
      ]
    },
    {
      label: 'Academic',
      links: [
        { name: 'SaRu AI Workload', path: '/workload-dashboard', icon: <SaruAiAvatar size={20} /> },
        { name: 'Task Management', path: '/tasks', icon: <FileText size={20} /> },
        { name: 'Review Submissions', path: '/reviews', icon: <CheckCircle size={20} />, badge: getBadge('reviews', pendingCount) },
        { name: 'LeetCode Challenges', path: '/leetcode', icon: <Code size={20} /> },
        { name: 'Quiz Tests', path: '/quizzes', icon: <ClipboardCheck size={20} /> },
        { name: 'Mock Drives', path: '/mock-drives', icon: <Briefcase size={20} /> },
        { name: 'Leaderboard', path: '/student/leaderboard', icon: <Trophy size={20} /> },
        { name: 'Cluster Leaderboard', path: '/student/cluster-leaderboard', icon: <Layers size={20} /> },
        { name: 'Study Notes', path: '/admin/notes', icon: <BookOpen size={20} /> },
        { name: 'Syllabus Tracker', path: '/syllabus-tracker', icon: <BookOpen size={20} /> },
      ]
    },
    {
      label: 'Management',
      links: [
        { name: 'My Assigned Batches', path: '/batches', icon: <BookOpen size={20} /> },
        { name: 'Cluster Management', path: '/clusters', icon: <Layers size={20} />, badge: getBadge('clusterRequests', clusterRequestsCount) },
        { name: 'Batch Students', path: '/students', icon: <Users size={20} /> },
        { name: 'Task Tracker', path: '/batch-tracker', icon: <BookOpen size={20} /> },
        { name: 'Gamification Hub (Free)', path: '/student/wardrobe', icon: <Gamepad2 size={20} /> },
      ]
    },
    {
      label: 'Operations',
      links: [
        { name: 'Attendance Logs', path: '/attendance-logs', icon: <Clock size={20} /> },
        { name: 'Classroom Attendance', path: '/classroom-attendance', icon: <Users size={20} /> },
        { name: 'Check-In Permissions', path: '/checkin-permissions', icon: <ShieldCheck size={20} /> },
        { name: 'Mobile Collection', path: '/mobile-collection', icon: <Smartphone size={20} /> },
        { name: 'Barcode Check-In', path: '/barcode-checkin', icon: <ScanLine size={20} /> },
        { name: 'Focus Mode Monitor', path: '/focus-mode', icon: <Maximize2 size={20} /> },
        { name: 'Class Spin Wheel', path: '#class-spin-wheel', icon: <Disc3 size={20} />, onClick: () => setClassWheelOpen(true) },
        { name: 'Demo Reviews', path: '/demo-reviews', icon: <Star size={20} /> },
        { name: 'Class Timer', path: '/class-timer', icon: <Timer size={20} /> },
        { name: 'Attendance Tracker', path: '/attendance-tracker', icon: <Clock size={20} /> },
        { name: 'Performance Reports', path: '/performance-reports', icon: <BarChart3 size={20} /> },
        { name: 'Cluster Applications', path: '/cluster-applications', icon: <Layers size={20} />, badge: getBadge('clusterRequests', clusterRequestsCount) },
        { name: 'Leave Requests', path: '/leaves', icon: <Calendar size={20} />, badge: getBadge('leaves', leavesCount) },
        { name: 'Batch Chat', path: '/chat', icon: <MessageCircle size={20} />, badge: getBadge('chats', chatCount) },
        { name: 'Activity Logs', path: '/activity-logs', icon: <Activity size={20} /> },
        { name: 'Rules & Regulations', path: '/rules-regulations', icon: <Scale size={20} /> },
      ]
    },
    {
      label: 'Account',
      links: [
        { name: 'Mentor Profile', path: '/profile', icon: <UserIcon size={20} /> },
      ]
    }
  ];

  const studentSections = [
    {
      label: 'Main',
      links: [
        { name: 'Dashboard', path: '/student', icon: <LayoutDashboard size={20} /> },
        { name: 'Mobile Collection', path: '/student/mobile-collection', icon: <Smartphone size={20} /> },
        { name: 'Gamification Hub', path: '/student/wardrobe', icon: <Gamepad2 size={20} /> },
        { name: 'SR Bank of India', path: '/student/bank', icon: <Landmark size={20} /> },
        { name: 'Rules & Regulations', path: '/rules-regulations', icon: <Scale size={20} /> },
        { name: 'Disciplinary Records', path: '/student/disciplinary', icon: <ShieldAlert size={20} /> },
      ]
    },
    {
      label: 'Learning',
      links: [
        { name: 'My Tasks', path: '/student/tasks', icon: <FileText size={20} />, badge: getBadge('tasks', pendingCount) },
        { name: 'LeetCode', path: '/student/leetcode', icon: <Code size={20} /> },
        { name: 'Quiz Tests', path: '/student/quizzes', icon: <ClipboardCheck size={20} /> },
        { name: 'My Notes', path: '/student/notes', icon: <BookOpen size={20} /> },
        { name: 'Syllabus Tracker', path: '/student/syllabus', icon: <BookOpen size={20} /> },
      ]
    },
    {
      label: 'Performance',
      links: [
        { name: 'My Performance Reports', path: '/student/reports', icon: <BarChart3 size={20} /> },
        { name: 'My Grades', path: '/student/grades', icon: <CheckCircle size={20} /> },
        { name: 'Mock Drives', path: '/student/grades?tab=mockDrives', icon: <Briefcase size={20} /> },
        { name: 'Leaderboard', path: '/student/leaderboard', icon: <Trophy size={20} /> },
        { name: 'Cluster Leaderboard', path: '/student/cluster-leaderboard', icon: <Layers size={20} /> },
        { name: 'My Demo Feedback', path: '/student/demo-reviews', icon: <Star size={20} /> },
        { name: 'Attendance Tracker', path: '/attendance-tracker', icon: <Clock size={20} /> },
      ]
    },
    {
      label: 'Batches & Chat',
      links: [
        { name: 'My Batches', path: '/student/my-batches', icon: <Users size={20} /> },
        { name: 'Friend Connections', path: '/student/connections', icon: <UserCheck size={20} />, badge: getBadge('connections', friendRequestsCount) },
        { name: 'Batch Chat', path: '/student/chat', icon: <MessageCircle size={20} />, badge: getBadge('chats', chatCount) },
      ]
    },
    {
      label: 'Account',
      links: [
        { name: 'Login Activity', path: '/student/attendance', icon: <Clock size={20} /> },
        { name: 'Leave Application', path: '/student/leaves', icon: <Calendar size={20} /> },
        { name: 'My Profile', path: '/student/profile', icon: <UserIcon size={20} /> },
      ]
    }
  ];

  const canCustomizeSidebar = user?.role === 'mentor' || user?.role === 'student';
  const rawRoleSections = user?.role === 'admin' ? adminSections : (user?.role === 'mentor' ? mentorSections : studentSections);
  const activeSidebarPrefs = canCustomizeSidebar ? (user?.sidebarPreferences ?? localSidebarPrefs ?? null) : null;
  const sections = canCustomizeSidebar
    ? applySidebarCustomization(rawRoleSections, activeSidebarPrefs)
    : rawRoleSections;

  const handleSaveSidebarPreferences = useCallback(async (nextPrefs) => {
    saveLocalSidebarPreferences(user, nextPrefs);
    setLocalSidebarPrefs(nextPrefs);
    if (nextPrefs?.customSections?.length) {
      for (const secKey of nextPrefs.customSections) {
        const displayName = nextPrefs.customSectionNames?.[secKey] || secKey;
        if (displayName) openSection(displayName);
      }
    }
    if (user && updateUser) {
      updateUser({ ...user, sidebarPreferences: nextPrefs });
    }
    try {
      const res = await axios.put('/auth/sidebar-preferences', {
        sidebarPreferences: nextPrefs,
        reset: !nextPrefs
      });
      const persisted = res.data?.sidebarPreferences ?? nextPrefs;
      saveLocalSidebarPreferences(user, persisted);
      setLocalSidebarPrefs(persisted);
      if (user && updateUser) {
        updateUser({ ...user, sidebarPreferences: persisted });
      }
    } catch {
      // Keep local customization active even if offline/transiently unreachable
    }
  }, [user, updateUser]);

  const sectionsRef = useRef(sections);
  sectionsRef.current = sections;

  // Active page title for the frozen top bar header
  const activeLink = sections?.flatMap(s => s.links).find(link => {
    if (link.path.includes('?')) {
      return location.pathname === link.path.split('?')[0] && location.search.includes(link.path.split('?')[1]);
    }
    return location.pathname === link.path || (link.path !== '/' && link.path !== '/student' && location.pathname.startsWith(link.path));
  });
  const activePageTitle = activeLink?.name || (user?.role === 'admin' ? 'Dashboard' : (user?.role === 'mentor' ? 'Dashboard' : 'Dashboard'));

  // Auto-expand section containing the active path on mount and navigation
  useEffect(() => {
    const activeSections = sectionsRef.current;
    if (!activeSections) return;
    const activeSection = activeSections.find(section => 
      section.links.some(link => 
        location.pathname === link.path || 
        (link.path !== '/' && link.path !== '/student' && location.pathname.startsWith(link.path))
      )
    );
    if (activeSection) {
      setExpandedSections(prev => {
        if (prev[activeSection.label]) return prev;
        const updated = { ...prev, [activeSection.label]: true };
        try {
          localStorage.setItem('expandedSections', JSON.stringify(updated));
        } catch (e) {}
        return updated;
      });
      setPinnedSections(prev => {
        if (prev[activeSection.label]) return prev;
        const updated = { ...prev, [activeSection.label]: true };
        try {
          localStorage.setItem('pinnedSections', JSON.stringify(updated));
        } catch (e) {}
        return updated;
      });
    }
  }, [location.pathname, user?.role]);

  // Student Panel Laptop-Only Restriction
  const [isStudentMobile, setIsStudentMobile] = useState(() => {
    if (typeof window === 'undefined' || user?.role !== 'student') return false;
    const isMobileUA = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent || '');
    return isMobileUA || window.innerWidth < 1024;
  });

  useEffect(() => {
    if (user?.role !== 'student') return;
    const checkViewport = () => {
      const isMobileUA = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent || '');
      setIsStudentMobile(isMobileUA || window.innerWidth < 1024);
    };
    checkViewport();
    window.addEventListener('resize', checkViewport);
    window.addEventListener('orientationchange', checkViewport);
    return () => {
      window.removeEventListener('resize', checkViewport);
      window.removeEventListener('orientationchange', checkViewport);
    };
  }, [user?.role]);

  const { triggerWelcomeIfNeeded, isActive: isNewYearActive } = useNewYearTheme();
  useEffect(() => {
    if (user?._id && isNewYearActive) {
      const t = setTimeout(() => triggerWelcomeIfNeeded(user._id), 900);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [user?._id, isNewYearActive, triggerWelcomeIfNeeded]);

  if (user?.role === 'student' && isStudentMobile) {
    return <StudentMobileBlocker onLogout={logout} />;
  }

  return (
    <div className={`transition-colors duration-500 flex bg-transparent relative ${location.pathname.includes('/chat') ? 'h-screen overflow-hidden' : 'min-h-screen'}`}>
      <FestivalAtmosphereOverlay slug={userOverrodeFestival ? '' : (activeFestivalTheme?.slug || '')} />
      <NewYearAmbientBackdrop />
      {/* Signature Theme Card Shimmer, Surface Tint & Button Glow Overrides across ALL Equipped Themes */}
      {themeColor && themeColor !== 'Emerald' && themeColor !== 'Custom' && (() => {
        const activeThemeObj = themes.find(t => t.name === themeColor) || themes[0];
        const p = activeThemeObj.primary;
        const a = activeThemeObj.accent;
        const dkStart = activeThemeObj.bgDark.start;
        const dkMid = activeThemeObj.bgDark.middle;
        const ltStart = activeThemeObj.bgLight.start;
        const ltMid = activeThemeObj.bgLight.middle;

        return (
          <style>{`
            .dark .glass-panel {
              background: linear-gradient(145deg, color-mix(in srgb, ${dkStart} 72%, rgba(15, 23, 42, 0.72)) 0%, color-mix(in srgb, ${dkMid} 84%, rgba(2, 6, 23, 0.85)) 100%) !important;
              border-color: color-mix(in srgb, ${p} 34%, rgba(255, 255, 255, 0.12)) !important;
              box-shadow: 0 12px 34px -8px rgba(0, 0, 0, 0.6), 0 0 22px color-mix(in srgb, ${p} 18%, transparent) !important;
            }
            .glass-panel {
              background: linear-gradient(145deg, rgba(255, 255, 255, 0.84) 0%, color-mix(in srgb, ${ltMid} 70%, rgba(255, 255, 255, 0.88)) 100%) !important;
              border-color: color-mix(in srgb, ${p} 32%, rgba(255, 255, 255, 0.75)) !important;
              box-shadow: 0 10px 30px -10px color-mix(in srgb, ${p} 22%, rgba(15, 23, 42, 0.08)) !important;
            }
            [class*="bg-gradient-to-br"][class*="from-primary-"] {
              background: linear-gradient(135deg, ${p}, ${a}) !important;
              box-shadow: 0 12px 32px -8px color-mix(in srgb, ${p} 48%, transparent) !important;
              position: relative !important;
              overflow: hidden !important;
            }
            [class*="bg-gradient-to-br"][class*="from-primary-"]::after {
              content: '';
              position: absolute;
              top: 0;
              left: -150%;
              width: 50%;
              height: 100%;
              background: linear-gradient(
                90deg,
                rgba(255, 255, 255, 0) 0%,
                color-mix(in srgb, ${ltStart} 35%, rgba(255, 255, 255, 0.25)) 50%,
                rgba(255, 255, 255, 0) 100%
              );
              transform: skewX(-25deg);
              animation: card-sweeping-shine 6.5s infinite ease-in-out;
              pointer-events: none;
              z-index: 5;
            }
            @keyframes card-sweeping-shine {
              0% { left: -150%; }
              30% { left: 150%; }
              100% { left: 150%; }
            }
            .btn-primary {
              background: linear-gradient(135deg, ${p}, ${a}) !important;
              border-color: color-mix(in srgb, ${a} 45%, white) !important;
              box-shadow: 0 6px 20px -4px color-mix(in srgb, ${p} 52%, transparent) !important;
              color: #ffffff !important;
            }
            .btn-primary:hover {
              box-shadow: ${activeThemeObj.glow || `0 8px 26px ${p}66`} !important;
            }
          `}</style>
        );
      })()}
      {/* Background Signature Theme Atmosphere + Animated Canvas */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none z-0">
        {/* Base Ambient Theme Orbs */}
        <div className="absolute top-1/4 left-1/4 w-[520px] h-[520px] bg-theme-primary/10 dark:bg-theme-primary/10 rounded-full blur-[110px] animate-float-slow"></div>
        <div className="absolute bottom-1/4 right-1/5 w-[440px] h-[440px] bg-theme-accent/10 dark:bg-theme-accent/10 rounded-full blur-[90px] animate-float-medium"></div>
        <div className="absolute top-1/2 right-1/3 w-[320px] h-[320px] bg-theme-primary/8 dark:bg-theme-primary/8 rounded-full blur-[70px] animate-float-fast"></div>

        {/* Theme-Specific Signature Effects */}
        {(themeColor === 'Aurora' || themeColor === 'Mint') && (
          <>
            <div className="absolute -top-32 -left-24 w-[85vw] h-[360px] rounded-full blur-[95px] opacity-45 dark:opacity-55 animate-aurora-1" style={{ background: 'linear-gradient(110deg, rgba(20,184,166,0.42), rgba(56,189,248,0.32), rgba(168,85,247,0.38))' }} />
            <div className="absolute top-1/3 -right-28 w-[70vw] h-[300px] rounded-full blur-[110px] opacity-35 dark:opacity-45 animate-aurora-2" style={{ background: 'linear-gradient(110deg, rgba(168,85,247,0.34), rgba(16,185,129,0.32), rgba(34,211,238,0.28))' }} />
          </>
        )}

        {(themeColor === 'NeonTokyo' || themeColor === 'Cyber') && (
          <>
            <div className="absolute inset-0 theme-cyber-grid opacity-55 dark:opacity-75" />
            <div className="absolute inset-x-0 h-[2px] animate-scanline" style={{ background: 'linear-gradient(90deg, transparent, var(--color-theme-primary), var(--color-theme-accent), transparent)', boxShadow: '0 0 18px var(--color-theme-primary)' }} />
          </>
        )}

        {(themeColor === 'Solar' || themeColor === 'Amber' || themeColor === 'SunBreathing') && (
          <>
            <div className="absolute -top-40 -right-40 w-[560px] h-[560px] rounded-full blur-[75px] opacity-40 dark:opacity-50 animate-orbit-slow" style={{ background: 'conic-gradient(from 0deg, rgba(245,158,11,0.45), rgba(220,38,38,0.18), rgba(250,204,21,0.48), rgba(245,158,11,0.15), rgba(245,158,11,0.45))' }} />
            {themeColor === 'SunBreathing' && (
              <div className="absolute top-[12%] right-[10%] w-64 h-64 rounded-full border-2 border-amber-400/20 dark:border-amber-400/25 animate-orbit-slow shadow-[0_0_60px_rgba(245,158,11,0.25)]" />
            )}
          </>
        )}

        {(themeColor === 'Inferno' || themeColor === 'Crimson' || themeColor === 'SunBreathing') && (
          <>
            <div className="absolute inset-x-0 bottom-0 h-56 opacity-45 dark:opacity-60" style={{ background: 'radial-gradient(ellipse at 50% 100%, rgba(239,68,68,0.35) 0%, rgba(249,115,22,0.18) 45%, transparent 75%)' }} />
            {[12, 28, 46, 67, 83].map((leftPct, idx) => (
              <div key={leftPct} className="absolute bottom-6 w-2 h-2 rounded-full bg-orange-400/80 shadow-[0_0_12px_#fb923c] animate-ember" style={{ left: `${leftPct}%`, animationDelay: `${idx * 0.9}s` }} />
            ))}
          </>
        )}

        {themeColor === 'Sakura' && (
          <>
            {[10, 26, 44, 62, 78, 90].map((leftPct, idx) => (
              <div key={leftPct} className="absolute top-10 w-3.5 h-2.5 rounded-full bg-pink-400/60 dark:bg-pink-300/60 shadow-[0_0_10px_rgba(244,114,182,0.5)] animate-petal" style={{ left: `${leftPct}%`, animationDelay: `${idx * 1.15}s` }} />
            ))}
          </>
        )}

        {(themeColor === 'InfinityVoid' || themeColor === 'Obsidian' || themeColor === 'ShadowMonarch' || themeColor === 'Amethyst') && (
          <>
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[640px] h-[640px] rounded-full border border-theme-primary/15 dark:border-theme-primary/25 animate-orbit-slow" />
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[420px] h-[420px] rounded-full border border-dashed border-theme-accent/20 dark:border-theme-accent/30 animate-orbit-slow" style={{ animationDirection: 'reverse' }} />
            {themeColor === 'ShadowMonarch' && (
              <div className="absolute inset-x-0 bottom-0 h-60 opacity-50 dark:opacity-70" style={{ background: 'radial-gradient(ellipse at 50% 100%, rgba(124,58,237,0.42) 0%, rgba(59,130,246,0.18) 50%, transparent 78%)' }} />
            )}
          </>
        )}

        {(themeColor === 'Midnight' || themeColor === 'Ocean') && (
          <>
            <div className="absolute inset-x-0 top-0 h-64 opacity-35 dark:opacity-50" style={{ background: 'radial-gradient(ellipse at 50% 0%, color-mix(in srgb, var(--color-theme-primary) 35%, transparent) 0%, transparent 72%)' }} />
          </>
        )}
        {/* Floating Tech Logos */}
        {/* Python */}
        <svg className="absolute w-10 h-10 opacity-20 dark:opacity-35 animate-bubble-1 top-[12%] left-[8%]" viewBox="0 0 24 24" fill="var(--color-theme-primary)">
          <path d="M12.012 2c-1.38 0-2.613.11-3.413.298-.8.187-1.488.528-1.927.994-.439.466-.63 1.045-.63 1.932v1.547h6.087v.867H6.042c-1.38 0-2.613.11-3.413.298-.8.187-1.488.528-1.927.994-.439.466-.63 1.045-.63 1.932v3.743c0 .887.19 1.466.63 1.932.44.466 1.127.807 1.927.994.8.188 2.033.298 3.413.298h.813v-1.127c0-1.173.498-2.26 1.378-3.003.88-.743 2.062-1.123 3.325-1.123h3.565c.887 0 1.466-.191 1.932-.63.466-.44.807-1.127.994-1.927.188-.8.298-2.033.298-3.413V6.042c0-1.38-.11-2.613-.298-3.413-.187-.8-.528-1.488-.994-1.927-.466-.439-1.045-.63-1.932-.63h-4.329zm-3.127 1.585a.738.738 0 1 1 0 1.476.738.738 0 0 1 0-1.476zm6.245 4.773v1.127c0 1.173-.498 2.26-1.378 3.003-.88.743-2.062 1.123-3.325 1.123H6.862c-.887 0-1.466.191-1.932.63-.466.44-.807 1.127-.994 1.927-.188.8-.298 2.033-.298 3.413v4.329c0 1.38.11 2.613.298 3.413.187.8.528 1.488.994 1.927.466.439 1.045.63 1.932.63h4.329c1.38 0 2.613-.11 3.413-.298.8-.187 1.488-.528 1.927-.994.439-.466.63-1.045.63-1.932v-1.547h-6.087v-.867h6.087c1.38 0 2.613-.11 3.413-.298.8-.187 1.488-.528 1.927-.994.439-.466.63-1.045.63-1.932v-3.743c0-.887-.19-1.466-.63-1.932-.44-.466-1.127-.807-1.927-.994-.8-.188-2.033-.298-3.413-.298h-.813zm3.127 10.772a.738.738 0 1 1 0 1.476.738.738 0 0 1 0-1.476z"/>
        </svg>
        {/* React / MERN */}
        <svg className="absolute w-10 h-10 opacity-20 dark:opacity-35 animate-bubble-2 top-[40%] left-[12%]" viewBox="0 0 24 24" fill="var(--color-theme-primary)">
          <circle cx="12" cy="12" r="2"/>
          <ellipse cx="12" cy="12" rx="10" ry="3.5" fill="none" stroke="var(--color-theme-primary)" strokeWidth="1.2"/>
          <ellipse cx="12" cy="12" rx="10" ry="3.5" fill="none" stroke="var(--color-theme-primary)" strokeWidth="1.2" transform="rotate(60 12 12)"/>
          <ellipse cx="12" cy="12" rx="10" ry="3.5" fill="none" stroke="var(--color-theme-primary)" strokeWidth="1.2" transform="rotate(120 12 12)"/>
        </svg>
        {/* Java */}
        <svg className="absolute w-11 h-11 opacity-15 dark:opacity-30 animate-bubble-3 top-[72%] left-[22%]" viewBox="0 0 24 24" fill="none" stroke="var(--color-theme-primary)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M18 8h1a4 4 0 0 1 0 8h-1"/>
          <path d="M2 8h16v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V8z"/>
          <line x1="6" y1="2" x2="6" y2="4"/>
          <line x1="10" y1="2" x2="10" y2="4"/>
          <line x1="14" y1="2" x2="14" y2="4"/>
        </svg>
        {/* Docker */}
        <svg className="absolute w-11 h-11 opacity-20 dark:opacity-35 animate-bubble-4 top-[20%] right-[12%]" viewBox="0 0 24 24" fill="none" stroke="var(--color-theme-accent)" strokeWidth="1.5" strokeLinejoin="round">
          <path d="M2 13.5c0-1.8 1-3.5 3-4.5 3-1.5 6-1 9 1 1.5 1 3 .5 4.5-.5.5-.3 1-.5 1.5-.5s.8.3.8.8c0 1.2-.5 2.5-1.5 3.5S16 16.5 13.5 16.5H5.5C3.5 16.5 2 15.3 2 13.5z"/>
          <path d="M12.5 8h2v2h-2zM9.5 8h2v2h-2zM6.5 8h2v2h-2zM9.5 5h2v2h-2z"/>
        </svg>
        {/* Node.js */}
        <svg className="absolute w-11 h-11 opacity-15 dark:opacity-30 animate-bubble-5 top-[60%] right-[18%]" viewBox="0 0 24 24" fill="none" stroke="var(--color-theme-primary)" strokeWidth="1.5" strokeLinejoin="round">
          <path d="M12 2L3.5 7v10L12 22l8.5-5V7L12 2z"/>
          <path d="M12 22V12"/>
        </svg>
        {/* C */}
        <svg className="absolute w-9 h-9 opacity-20 dark:opacity-35 animate-bubble-6 top-[32%] right-[32%]" viewBox="0 0 24 24" fill="none" stroke="var(--color-theme-accent)" strokeWidth="2" strokeLinecap="round">
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
          <path d="M14.5 9.5a3 3 0 1 0 0 5" stroke="var(--color-theme-accent)" strokeWidth="2.5"/>
        </svg>
        {/* C++ */}
        <svg className="absolute w-10 h-10 opacity-20 dark:opacity-35 animate-bubble-7 top-[82%] right-[38%]" viewBox="0 0 24 24" fill="none" stroke="var(--color-theme-primary)" strokeWidth="2" strokeLinecap="round">
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
          <path d="M11 9.5a2 2 0 1 0 0 5" stroke="var(--color-theme-primary)" strokeWidth="2"/>
          <path d="M14 12h3M15.5 10.5v3"/>
        </svg>
        {/* GitHub */}
        <svg className="absolute w-9 h-9 opacity-15 dark:opacity-30 animate-bubble-8 top-[50%] left-[42%]" viewBox="0 0 24 24" fill="var(--color-theme-accent)">
          <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"/>
        </svg>
        {/* Redis */}
        <svg className="absolute w-9 h-9 opacity-15 dark:opacity-30 animate-bubble-1 top-[88%] left-[55%]" style={{animationDelay: '3s'}} viewBox="0 0 24 24" fill="none" stroke="var(--color-theme-primary)" strokeWidth="1.5" strokeLinejoin="round">
          <path d="M12 2L2 7l10 5 10-5-10-5z"/>
          <path d="M2 12l10 5 10-5"/>
          <path d="M2 17l10 5 10-5"/>
        </svg>
        {/* Nginx */}
        <svg className="absolute w-8 h-8 opacity-20 dark:opacity-35 animate-bubble-3 top-[5%] left-[55%]" style={{animationDelay: '5s'}} viewBox="0 0 24 24" fill="none" stroke="var(--color-theme-accent)" strokeWidth="1.5" strokeLinecap="round">
          <rect x="3" y="3" width="18" height="18" rx="3" strokeWidth="1.5"/>
          <path d="M8 7v10l8-10v10" strokeWidth="2"/>
        </svg>
        {/* MySQL */}
        <svg className="absolute w-10 h-10 opacity-15 dark:opacity-30 animate-bubble-5 top-[40%] right-[80%]" viewBox="0 0 24 24" fill="none" stroke="var(--color-theme-primary)" strokeWidth="1.5" strokeLinecap="round">
          <path d="M3 12c4-6 10-8 15-4 1.5 1.2 2 3.2 2.5 5 .5 1.8-1 2.5-2.5 2s-3.5-2-6.5-1-6 3.5-8.5 3c-1.5-.3-2.5-2-2.5-5z"/>
        </svg>
        {/* Ubuntu */}
        <svg className="absolute w-9 h-9 opacity-20 dark:opacity-35 animate-bubble-7 top-[75%] right-[85%]" viewBox="0 0 24 24" fill="none" stroke="var(--color-theme-accent)" strokeWidth="1.5">
          <circle cx="12" cy="12" r="8"/>
          <circle cx="12" cy="4" r="1.5" fill="currentColor"/>
          <circle cx="5.07" cy="16" r="1.5" fill="currentColor"/>
          <circle cx="18.93" cy="16" r="1.5" fill="currentColor"/>
        </svg>
        {/* Slack */}
        <svg className="absolute w-9 h-9 opacity-15 dark:opacity-30 animate-bubble-2 top-[20%] left-[85%]" viewBox="0 0 24 24" fill="var(--color-theme-primary)">
          <rect x="4" y="9" width="6" height="2" rx="1"/>
          <rect x="8" y="5" width="2" height="10" rx="1"/>
          <rect x="14" y="13" width="6" height="2" rx="1"/>
          <rect x="14" y="9" width="2" height="10" rx="1"/>
        </svg>
        {/* DB (Database stack) */}
        <svg className="absolute w-8 h-8 opacity-20 dark:opacity-35 animate-bubble-3 top-[5%] left-[30%]" viewBox="0 0 24 24" fill="none" stroke="var(--color-theme-accent)" strokeWidth="1.5">
          <ellipse cx="12" cy="5" rx="8" ry="3"/>
          <path d="M4 5v6c0 1.66 3.58 3 8 3s8-1.34 8-3V5"/>
          <path d="M4 11v6c0 1.66 3.58 3 8 3s8-1.34 8-3v-6"/>
        </svg>
        {/* HTML5 */}
        <svg className="absolute w-10 h-10 opacity-15 dark:opacity-30 animate-bubble-5 top-[52%] left-[2%]" viewBox="0 0 24 24" fill="var(--color-theme-primary)">
          <path d="M5 2l1.5 15L12 20l5.5-3L19 2H5zm10 6H8.5l.2 2H15l-.6 6.5-2.4 1-2.4-1-.1-1.5h1.8l.1.5.6.2.6-.2V12H8.1l-.5-5H15l-.1 1z"/>
        </svg>
        {/* CSS3 */}
        <svg className="absolute w-10 h-10 opacity-15 dark:opacity-30 animate-bubble-2 top-[62%] right-[5%]" viewBox="0 0 24 24" fill="var(--color-theme-accent)">
          <path d="M5 2h14l-1.5 15L12 20l-5.5-3L5 2zm10 5H8.5l-.2-2h6.9v-2H6.3l.6 6h6.1l-.3 3.5-1.7.5-1.7-.5-.1-1.5H7.2l.2 3.5 4.6 1.3 4.6-1.3.4-6.5z"/>
        </svg>
        {/* JavaScript (JS) */}
        <svg className="absolute w-20 h-20 opacity-20 dark:opacity-35 animate-bubble-6 top-[22%] left-[50%]" viewBox="0 0 24 24" fill="var(--color-theme-primary)">
          <rect x="3" y="3" width="18" height="18" rx="2"/>
          <text x="7" y="16" fontSize="10" fontWeight="bold" fill="white" fontFamily="sans-serif">JS</text>
        </svg>
        {/* TypeScript (TS) */}
        <svg className="absolute w-20 h-20 opacity-20 dark:opacity-35 animate-bubble-8 top-[78%] left-[70%]" viewBox="0 0 24 24" fill="var(--color-theme-accent)">
          <rect x="3" y="3" width="18" height="18" rx="2"/>
          <text x="7" y="16" fontSize="10" fontWeight="bold" fill="white" fontFamily="sans-serif">TS</text>
        </svg>
        {/* Postman */}
        <svg className="absolute w-10 h-10 opacity-15 dark:opacity-30 animate-bubble-4 top-[85%] right-[22%]" viewBox="0 0 24 24" fill="none" stroke="var(--color-theme-primary)" strokeWidth="1.5" strokeLinecap="round">
          <path d="M12 2s4 4 4 9v6c0 1-1 2-2 2h-4c-1 0-2-1-2-2v-6c0-5 4-9 4-9zm-2 19h4v2h-4z"/>
        </svg>
      </div>
      {isSyncing && (
        <div className="fixed top-18 right-5 z-[900] inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-900/90 text-white border border-slate-700/80 shadow-lg backdrop-blur-md text-xs font-bold">
          <Loader2 size={14} className="animate-spin text-theme-primary" />
          <span>Syncing Attendance...</span>
        </div>
      )}

      {/* Mobile Sidebar Overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-slate-900/50 z-40 lg:hidden backdrop-blur-sm transition-opacity"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar (Desktop only - hidden on mobile, use bottom nav instead) */}
      <aside
        style={{ fontFamily: "'ALEXANDER', 'Alexandria', sans-serif" }}
        className={`fixed z-50 flex-col overflow-visible transition-transform duration-300 ease-in-out hidden lg:flex inset-y-0 left-0 w-64 glass-panel rounded-none border-r border-slate-200/60 dark:border-white/10 translate-x-0`}
      >
        {/* Drag indicator removed - sidebar is desktop-only now */}
        <div className="h-16 lg:h-18 flex items-center px-4 border-b border-slate-200/60 dark:border-white/10 bg-slate-50/40 dark:bg-black/10">
          <div className="flex items-center gap-3 group cursor-pointer min-w-0 flex-1">
            <div className="relative shrink-0">
              <div className="absolute inset-0 bg-theme-primary/20 blur-xl rounded-full scale-150 group-hover:bg-theme-primary/30 transition-all duration-500"></div>
              <div className="relative w-11 h-11 rounded-xl brand-logo-3d p-0.5 flex items-center justify-center overflow-hidden">
                <img src="/logo.png" alt="SRMS Logo" className="w-full h-full object-contain rounded-lg" />
              </div>
            </div>
            <div className="flex flex-col relative z-10 min-w-0 flex-1 justify-center">
              <span className="brand-title-3d font-black text-[20px] leading-tight text-slate-900 dark:text-white group-hover:text-theme-primary truncate" title={user?.role === 'mentor' ? "SRMS - SaRu's Management System" : (customPanelName || 'SRMS')}>
                {user?.role === 'mentor' ? 'SRMS' : (customPanelName || 'SRMS')}
              </span>
              <span className="brand-sub-3d text-[9px] font-black tracking-wider text-theme-primary uppercase leading-[1.2] line-clamp-2" title={customPanelSubheading || "SaRu's Management System"}>
                {customPanelSubheading || "SaRu's Management System"}
              </span>
            </div>
          </div>
          <button
            className="ml-auto lg:hidden text-slate-500 hover:text-slate-700 dark:text-slate-400"
            onClick={() => setSidebarOpen(false)}
          >
            <X size={20} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto overflow-x-hidden py-3 lg:pr-[84px] lg:-mr-[84px] sidebar-left-scrollbar lg:pointer-events-none">
          <div className="px-3 lg:pl-4 lg:pr-3 w-full" dir="ltr">
          {canCustomizeSidebar && (
            <div className="mb-2.5 px-1 lg:w-full lg:pointer-events-auto">
              <button
                type="button"
                onClick={() => {
                  setSidebarEditorOpen(true);
                  setSidebarOpen(false);
                }}
                className="w-full flex items-center justify-between px-3 py-2 rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50/80 dark:bg-white/5 hover:bg-theme-primary/10 hover:border-theme-primary/40 text-slate-600 dark:text-slate-300 hover:text-theme-primary text-[11px] font-bold transition-colors duration-200 cursor-pointer"
                title="Customize sidebar buttons: pin, reorder, rename, or hide tabs"
              >
                <span className="flex items-center gap-2">
                  <Sliders size={13} className="text-theme-primary" />
                  <span>Edit Sidebar Buttons</span>
                </span>
                {activeSidebarPrefs && (
                  <span className="px-1.5 py-0.5 rounded-md bg-theme-primary/15 text-theme-primary text-[9px] font-black uppercase">
                    Custom
                  </span>
                )}
              </button>
            </div>
          )}

          {sections.map((section, sIdx) => {
            const isSectionExpanded = section.isPinnedSection
              ? expandedSections[section.label] !== false
              : Boolean(expandedSections[section.label]);
            return (
              <div key={section.label} className="mb-2 lg:w-full lg:pointer-events-auto">
                {sIdx > 0 && (
                  <div className="mx-3 my-2 border-t border-slate-100 dark:border-white/5"></div>
                )}
                
                {/* Collapsible Section Header */}
                <button
                  onClick={() => toggleSection(section.label)}
                  className={`w-full flex items-center justify-between px-3 py-2 text-[10px] font-black uppercase tracking-[0.15em] transition-colors cursor-pointer border-l-[3px] border-transparent ${
                    section.isPinnedSection
                      ? 'text-amber-600 dark:text-amber-400 hover:text-amber-700'
                      : 'text-slate-400 dark:text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  <span className="flex items-center gap-1.5">
                    {section.isPinnedSection && <Star size={11} className="fill-amber-500 text-amber-500" />}
                    <span>{section.label}</span>
                  </span>
                  {isSectionExpanded ? (
                    <ChevronDown size={12} className="text-slate-400 dark:text-slate-500" />
                  ) : (
                    <ChevronRight size={12} className="text-slate-400 dark:text-slate-500" />
                  )}
                </button>

                {/* Section Links */}
                {isSectionExpanded && (
                  <div className="sidebar-dock-list space-y-1 mt-1 animate-in slide-in-from-top-1 duration-150">
                    {section.links.map((link) => {
                      const isActionLink = typeof link.onClick === 'function';
                      const [linkPathname, linkSearch] = link.path.split('?');
                      const isActive = !isActionLink && (linkSearch 
                        ? (location.pathname === linkPathname && location.search.includes(linkSearch))
                        : (!location.search.includes('tab=') && (
                            location.pathname === linkPathname || 
                            (linkPathname !== '/' && linkPathname !== '/student' && location.pathname.startsWith(linkPathname))
                          )));
                      if (isActionLink) {
                        return (
                          <button
                            key={`${section.label}-${link.path}`}
                            type="button"
                            onClick={() => { setSidebarOpen(false); link.onClick(); }}
                            className="sidebar-dock-item group w-full flex items-center justify-between px-3 py-2 rounded-xl text-[13px] border-l-4 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white font-medium border-transparent hover:border-theme-primary/70 cursor-pointer text-left"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <span className="sidebar-dock-icon shrink-0 text-amber-500 group-hover:text-amber-400">
                                {link.icon}
                              </span>
                              <span className="truncate">{link.name}</span>
                            </div>
                          </button>
                        );
                      }
                      return (
                        <Link
                          key={`${section.label}-${link.path}`}
                          to={link.path}
                          className={`sidebar-dock-item group flex items-center justify-between px-3 py-2 rounded-xl text-[13px] border-l-4 ${
                            isActive
                              ? 'bg-gradient-to-r from-theme-primary/10 to-theme-accent/5 text-theme-primary font-bold border-theme-primary shadow-[0_2px_10px_-3px_var(--color-theme-primary)]'
                              : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white font-medium border-transparent hover:border-theme-primary/70'
                          }`}
                          onClick={() => setSidebarOpen(false)}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className={`sidebar-dock-icon shrink-0 ${isActive ? 'text-theme-primary scale-105' : 'text-slate-400 dark:text-slate-500 group-hover:text-theme-primary'}`}>
                              {link.icon}
                            </span>
                            <span className="truncate">{link.name}</span>
                          </div>
                          {link.badge > 0 && !isActive && (
                            <span className="bg-gradient-to-r from-indigo-500 to-purple-600 text-white text-[10px] font-black px-2 py-0.5 rounded-full shadow-sm shadow-indigo-500/30 animate-pulse">
                              {link.badge}
                            </span>
                          )}
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
          </div>
        </div>

        <div className="p-4 border-t border-slate-100 dark:border-white/10 relative z-50">
          <button
            onClick={handleLogout}
            className="sidebar-dock-item group flex items-center gap-3 px-3 py-2.5 rounded-xl w-full text-left text-red-600 dark:text-red-400 hover:text-red-500 border border-transparent text-[13px] font-bold cursor-pointer"
          >
            <LogOut size={20} className="sidebar-dock-icon shrink-0" />
            Logout
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className={`flex-1 flex flex-col min-w-0 w-full overflow-x-clip lg:ml-64 relative ${location.pathname.includes('/chat') ? 'h-screen overflow-hidden' : ''}`}>
        {/* Frozen Top Bar Header */}
        <header className="sticky top-0 z-40 h-16 lg:h-[68px] w-full shrink-0 flex items-center justify-between gap-2 lg:gap-3 px-3 sm:px-5 lg:px-6 bg-white/75 dark:bg-slate-900/75 backdrop-blur-2xl border-b border-slate-200/60 dark:border-white/10 transition-colors duration-300 overflow-x-clip">
          {/* Left: Mobile Brand / Desktop Title & Badge */}
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
            {/* Mobile Branding */}
            <div className="lg:hidden flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-white/80 dark:bg-slate-800/80 shadow-2xs p-1 flex items-center justify-center overflow-hidden shrink-0 border border-slate-200/60 dark:border-white/10">
                <img src="/logo.png" alt="Logo" className="w-full h-full object-contain" />
              </div>
              <span className="hidden sm:inline font-black text-xs tracking-tight text-slate-800 dark:text-white uppercase truncate max-w-[120px]">
                {user?.role === 'admin' ? 'SRAC 2.0' : 'SRMS'}
              </span>
              <button
                type="button"
                onClick={handleInternalPageReload}
                disabled={reloadingInternal}
                className="lg:hidden p-1.5 rounded-lg border border-slate-200/80 dark:border-slate-700/80 bg-white/80 dark:bg-slate-800/80 text-slate-500 hover:text-theme-primary cursor-pointer shrink-0"
                title="Reload current view data from server"
              >
                <RefreshCw size={12} className={reloadingInternal ? 'animate-spin text-theme-primary' : ''} />
              </button>
            </div>

            {/* Desktop Active Page Title & Custom Panel Name Badge */}
            <div className="hidden lg:flex items-center gap-2.5 min-w-0">
              <h1 className="text-base xl:text-lg font-black text-slate-900 dark:text-white capitalize tracking-tight truncate whitespace-nowrap">
                {activePageTitle}
              </h1>
              <button
                type="button"
                onClick={handleInternalPageReload}
                disabled={reloadingInternal}
                className="p-1.5 rounded-lg border border-slate-200/80 dark:border-slate-700/80 bg-white/80 dark:bg-slate-800/80 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-500 hover:text-theme-primary transition-colors cursor-pointer shrink-0"
                title="Reload current view data from server"
              >
                <RefreshCw size={13} className={reloadingInternal ? 'animate-spin text-theme-primary' : ''} />
              </button>
              <NewYearBadge className="hidden sm:inline-flex" />
              {user?.role !== 'mentor' && customPanelName && (
                <span className="hidden 2xl:inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-theme-primary/10 text-theme-primary border border-theme-primary/20 truncate max-w-[180px] shadow-2xs shrink-0">
                  <Building2 size={12} className="shrink-0" />
                  <span className="truncate">{customPanelName}</span>
                </span>
              )}
            </div>
          </div>

          <div className="ml-auto flex items-center justify-end gap-1.5 xl:gap-2 shrink-0">

             {/* Online Students Count */}
            <div
              title={`${onlineStudentsCount} Online`}
              className="hidden md:flex items-center gap-1.5 bg-slate-500/10 dark:bg-white/5 text-slate-700 dark:text-slate-300 px-2.5 py-1 rounded-full text-xs font-semibold border border-slate-300/40 dark:border-white/10 shrink-0 whitespace-nowrap"
            >
              <div className="w-2 h-2 rounded-full bg-theme-primary animate-pulse shrink-0"></div>
              <span>{onlineStudentsCount} <span className="hidden xl:inline">Online</span></span>
            </div>

            {/* Student Timer */}
            {user?.role === 'student' && sessionActive && (
              <div className="hidden sm:flex items-center gap-1.5 bg-theme-primary/10 text-theme-primary px-2.5 py-1 rounded-full text-xs font-bold border border-theme-primary/20 shrink-0 whitespace-nowrap tabular-nums">
                <Clock size={14} className="animate-pulse shrink-0" />
                <span>{formatTime(sessionSeconds)}</span>
              </div>
            )}
            {user?.role === 'student' && !sessionActive && sessionOnHold && (
              <div
                className="hidden sm:flex items-center gap-1.5 bg-amber-500/15 text-amber-600 dark:text-amber-300 px-2.5 py-1 rounded-full text-xs font-black border border-amber-500/35 shrink-0 whitespace-nowrap tabular-nums"
                title={sessionHoldReason || 'Check-In on Hold — submit & confirm your mobile to resume timer'}
              >
                <Clock size={14} className="shrink-0" />
                <span>{formatTime(sessionSeconds)}</span>
                <span className="px-1.5 py-0.2 rounded bg-amber-500 text-slate-950 text-[9px] font-black uppercase">HOLD</span>
              </div>
            )}

            {/* Student Coins Display */}
            {user?.role === 'student' && (
              <div className="flex items-center gap-1.5 bg-amber-500/10 text-amber-600 dark:text-amber-400 px-2.5 py-1 rounded-full text-xs font-extrabold border border-amber-500/20 shrink-0 whitespace-nowrap tabular-nums">
                <GoldCoinIcon size={16} className="shrink-0" />
                {coinsLoaded ? (
                  <span>{Number(userCoins || 0).toLocaleString()} <span className="hidden xl:inline">Coins</span></span>
                ) : (
                  <span className="inline-block w-10 h-3.5 bg-amber-500/20 rounded animate-pulse" />
                )}
              </div>
            )}

            {/* Student Hint Diamonds Display */}
            {user?.role === 'student' && (
              <button
                type="button"
                onClick={() => navigate('/student/wardrobe')}
                title="Hint Diamonds — Buy in Gamification Shop (1,000 Coins + 100 XP) & use in SaRu IDE to unlock hidden test cases"
                className="flex items-center gap-1 bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-700 dark:text-cyan-300 px-2.5 py-1 rounded-full text-xs font-extrabold border border-cyan-500/25 shrink-0 whitespace-nowrap tabular-nums transition-colors cursor-pointer"
              >
                <span className="text-sm leading-none shrink-0">💎</span>
                <span>{Number(gamificationData?.diamonds ?? user?.diamonds ?? 0).toLocaleString()}</span>
              </button>
            )}

            {/* DND Mode Toggle (Desktop/Tablet inline; mobile lives inside Notifications panel for zero overflow) */}
            <button
              onClick={toggleDndMode}
              title={dndMode ? 'Do Not Disturb is ON — Click to resume notification popups & sounds' : 'Enable Do Not Disturb (Mute notification popups & sounds)'}
              className={`hidden sm:flex items-center gap-1.5 px-2 py-1.5 rounded-xl border text-xs font-bold transition-all cursor-pointer shrink-0 whitespace-nowrap ${
                dndMode
                  ? 'bg-rose-500/15 text-rose-500 dark:text-rose-400 border-rose-500/30 shadow-sm'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white border-slate-300/40 dark:border-white/10 hover:bg-slate-500/10 dark:hover:bg-white/10'
              }`}
              aria-label="Toggle Do Not Disturb"
            >
              <BellOff size={15} className="shrink-0" />
              <span className="hidden xl:inline">{dndMode ? 'DND On' : 'DND'}</span>
            </button>

            {/* Notification Sound Studio Button (Desktop/Tablet inline; mobile inside Notifications panel) */}
            <button
              onClick={() => setShowSoundStudio(true)}
              title="Preview & Allocate Notification Sounds"
              className="hidden sm:flex items-center justify-center p-2 text-slate-500 hover:text-indigo-500 dark:text-slate-400 dark:hover:text-indigo-400 rounded-xl transition-all hover:bg-indigo-500/10 border border-slate-300/40 dark:border-white/10 cursor-pointer shrink-0"
              aria-label="Notification Sounds"
            >
              <Volume2 size={18} />
            </button>

            {/* Notifications Bell */}
            <div className="relative shrink-0" ref={notificationRef}>
              <button
                onClick={() => setShowNotifications(!showNotifications)}
                className={`relative p-1.5 sm:p-2 rounded-xl transition-all border cursor-pointer ${
                  dndMode
                    ? 'bg-rose-500/10 text-rose-500 border-rose-500/30'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white hover:bg-slate-500/10 dark:hover:bg-white/10 border-slate-300/40 dark:border-white/10'
                }`}
                aria-label="Notifications"
                title={dndMode ? 'Notifications (DND Active)' : 'Notifications & Sound Controls'}
              >
                {dndMode ? <BellOff size={16} className="sm:w-[18px] sm:h-[18px]" /> : <Bell size={16} className="sm:w-[18px] sm:h-[18px]" />}
                {notifications.length > 0 && !dndMode && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 bg-rose-500 rounded-full text-[9px] font-bold text-white flex items-center justify-center shadow-md animate-in zoom-in">
                    {notifications.length > 99 ? '99+' : notifications.length}
                  </span>
                )}
              </button>

              {showNotifications && (
                <div className="fixed sm:absolute top-[4.25rem] sm:top-full sm:mt-2 right-2.5 sm:right-0 left-2.5 sm:left-auto sm:w-88 max-h-[calc(100dvh-6rem)] sm:max-h-[75vh] flex flex-col bg-white dark:bg-slate-800 rounded-2xl shadow-2xl border border-slate-100 dark:border-slate-700/80 overflow-hidden z-50 origin-top-right animate-in fade-in slide-in-from-top-2">
                  <div className="p-3 sm:p-4 border-b border-slate-100 dark:border-slate-700 flex flex-col gap-2.5 bg-slate-50 dark:bg-slate-800/50">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h3 className="font-bold text-sm sm:text-base text-slate-800 dark:text-white leading-none">Notifications</h3>
                        <span className="text-[10px] text-slate-500 font-medium">
                          {notifications.length} Unread{dndMode ? ' • DND Active' : ''}
                        </span>
                      </div>
                      {notifications.length > 0 && (
                        <button onClick={clearAllNotifications} className="text-xs font-bold text-emerald-600 dark:text-emerald-400 hover:text-emerald-700 cursor-pointer shrink-0">
                          Mark all read
                        </button>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={toggleDndMode}
                        className={`flex-1 flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                          dndMode
                            ? 'bg-rose-500/15 text-rose-500 border-rose-500/30'
                            : 'bg-white dark:bg-slate-700 text-slate-600 dark:text-slate-200 border-slate-200 dark:border-slate-600'
                        }`}
                      >
                        <BellOff size={12} />
                        {dndMode ? 'DND: ON' : 'DND: OFF'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowNotifications(false);
                          setShowSoundStudio(true);
                        }}
                        className="flex-1 flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold border bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/20 hover:bg-indigo-500/20 transition-colors cursor-pointer"
                      >
                        <Volume2 size={12} />
                        Sounds
                      </button>
                    </div>
                  </div>
                  <div className="max-h-72 sm:max-h-80 overflow-y-auto custom-scrollbar">
                    {notifications.length > 0 ? (
                      notifications.map(notif => (
                        <div 
                          key={notif.id} 
                          onClick={() => {
                            setShowNotifications(false);
                            navigateToNotificationTarget(notif);
                          }}
                          className="p-3 sm:p-4 border-b border-slate-50 dark:border-slate-700/50 hover:bg-slate-50 dark:hover:bg-slate-700/30 transition-colors relative group cursor-pointer"
                        >
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              clearNotification(notif.id);
                            }}
                            className="absolute top-3 right-3 text-slate-300 hover:text-rose-500 sm:opacity-0 group-hover:opacity-100 transition-opacity p-1 z-10"
                            aria-label="Mark as read"
                          >
                            <X size={14} />
                          </button>
                          <p className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200 mb-0.5 pr-6">{notif.title}</p>
                          <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 pr-4 leading-normal">{notif.message}</p>
                          <p className="text-[9px] sm:text-[10px] text-slate-400 mt-1.5 font-medium">{new Date(notif.time).toLocaleString()}</p>
                        </div>
                      ))
                    ) : (
                      <div className="p-6 text-center flex flex-col items-center justify-center text-slate-500 dark:text-slate-400">
                        <CheckCircle size={24} className="text-emerald-500 mb-2 opacity-50" />
                        <p className="text-sm font-medium">All caught up!</p>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Theme Selector Toggle */}
            <div className="relative shrink-0" ref={themeMenuRef}>
              <button
                onClick={() => setShowThemeMenu(!showThemeMenu)}
                className="p-1.5 sm:p-2 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white rounded-xl transition-all hover:bg-slate-500/10 dark:hover:bg-white/10 border border-slate-300/40 dark:border-white/10 cursor-pointer"
                aria-label="Select theme color"
              >
                <Palette size={16} className="sm:w-[18px] sm:h-[18px]" />
              </button>

              {showThemeMenu && (
                <div className="fixed sm:absolute top-[4.25rem] sm:top-full sm:mt-2 right-2.5 sm:right-0 left-2.5 sm:left-auto sm:w-[280px] max-h-[calc(100dvh-6rem)] sm:max-h-[70vh] overflow-y-auto bg-white dark:bg-slate-800 rounded-2xl shadow-2xl border border-slate-100 dark:border-slate-700 overflow-hidden z-50 origin-top-right animate-in fade-in slide-in-from-top-2">
                  <div className="p-3 border-b border-slate-100 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 flex items-center justify-between">
                    <h3 className="text-xs font-bold text-slate-800 dark:text-white leading-none">Theme Colors</h3>
                    <span className="text-[10px] text-slate-400 font-medium">{themes.length + 1} themes</span>
                  </div>
                  <div className="p-3 grid grid-cols-4 gap-2">
                    {themes.map((t) => (
                      <button
                        key={t.name}
                        onClick={() => {
                          if (!isThemeUnlocked(t.name)) {
                            Swal.fire({
                              title: 'Theme Locked!',
                              text: `The ${themeDisplayNames[t.name] || t.name} is locked. You can unlock/buy it in the Gamification Hub Shop!`,
                              icon: 'lock',
                              confirmButtonColor: 'var(--color-theme-primary)',
                              background: document.documentElement.classList.contains('dark') ? '#1e293b' : '#ffffff',
                              color: document.documentElement.classList.contains('dark') ? '#ffffff' : '#0f172a'
                            });
                            return;
                          }
                          applyThemeColor(t.name, true);
                          setGamificationData(prev => prev ? { ...prev, currentTheme: t.name } : { currentTheme: t.name });
                          setShowThemeMenu(false);
                          
                          // Save equipped theme to backend database
                          axios.post('/gamification/shop/equip', { category: 'theme', value: t.name })
                            .then(() => {
                              if (socket) socket.emit('equip_change', { category: 'theme', value: t.name });
                            })
                            .catch(err => console.error('Failed to equip theme via navbar:', err));
                        }}
                        className={`flex flex-col items-center gap-1.5 p-2 rounded-xl transition-all duration-150 cursor-pointer group relative ${
                          themeColor === t.name
                            ? 'bg-slate-100 dark:bg-slate-700 ring-2 ring-offset-1 dark:ring-offset-slate-800'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-700/50'
                        } ${!isThemeUnlocked(t.name) ? 'opacity-60' : ''}`}
                        style={themeColor === t.name ? { '--tw-ring-color': t.primary } : {}}
                        title={themeDisplayNames[t.name] || t.name}
                      >
                        <div className="relative">
                          <span
                            className="w-7 h-7 rounded-full border-2 border-white dark:border-slate-600 shadow-md block group-hover:scale-110 transition-transform"
                            style={{ background: `linear-gradient(135deg, ${t.primary}, ${t.accent})`, boxShadow: `0 2px 10px ${t.primary}55` }}
                          />
                          {themeColor === t.name && (
                            <svg className="absolute inset-0 w-7 h-7 text-white drop-shadow" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
                          )}
                          {!isThemeUnlocked(t.name) && (
                            <div className="absolute -top-1 -right-1 w-4 h-4 bg-slate-900/90 dark:bg-slate-700/95 rounded-full flex items-center justify-center text-white border border-white/20">
                              <Lock size={8} />
                            </div>
                          )}
                        </div>
                        <span className={`text-[9px] font-semibold leading-none truncate w-full text-center ${
                          themeColor === t.name ? 'text-slate-900 dark:text-white' : 'text-slate-500 dark:text-slate-400'
                        }`}>{themeDisplayNames[t.name] || t.name}</span>
                      </button>
                    ))}
                  </div>
                  {/* Custom Color Picker */}
                  <div className="border-t border-slate-100 dark:border-slate-700 p-3">
                    <div className="flex items-center gap-3">
                      <label
                        className="relative cursor-pointer group shrink-0"
                        title={!isCustomColorAllowed() ? "Locked - Reached Rank #1 to unlock" : "Pick a custom color"}
                        onClick={(e) => {
                          if (!isCustomColorAllowed()) {
                            e.preventDefault();
                            Swal.fire({
                              title: 'Custom Theme Locked!',
                              text: 'Custom themes are exclusive to the #1 ranked student, or unlocked via the Coding Master / Legend League achievements!',
                              icon: 'lock',
                              confirmButtonColor: 'var(--color-theme-primary)',
                              background: document.documentElement.classList.contains('dark') ? '#1e293b' : '#ffffff',
                              color: document.documentElement.classList.contains('dark') ? '#ffffff' : '#0f172a'
                            });
                          }
                        }}
                      >
                        <span
                          className="w-7 h-7 rounded-full border-2 border-white dark:border-slate-600 shadow-md block group-hover:scale-110 transition-transform relative"
                          style={{ background: `conic-gradient(#f43f5e, #f59e0b, #10b981, #0ea5e9, #8b5cf6, #ec4899, #f43f5e)` }}
                        >
                          {!isCustomColorAllowed() && (
                            <div className="absolute inset-0 bg-slate-900/40 rounded-full flex items-center justify-center text-white">
                              <Lock size={10} />
                            </div>
                          )}
                        </span>
                        {themeColor === 'Custom' && (
                          <svg className="absolute inset-0 w-7 h-7 text-white drop-shadow" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
                        )}
                        {isCustomColorAllowed() && (
                          <input
                            type="color"
                            value={customColor}
                            onChange={(e) => handleCustomColorChange(e.target.value)}
                            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                          />
                        )}
                      </label>
                      <div className="flex-1">
                        <p className={`text-[11px] font-bold leading-none ${
                          themeColor === 'Custom' ? 'text-slate-900 dark:text-white' : 'text-slate-600 dark:text-slate-400'
                        }`}>Custom Color Theme</p>
                        <p className="text-[9px] text-slate-400 mt-0.5">
                          {!isCustomColorAllowed() ? "Requires Rank #1 or Coding Master" : "Customize your workspace style"}
                        </p>
                      </div>
                      <span className="text-[10px] font-mono text-slate-400 bg-slate-50 dark:bg-slate-700 px-1.5 py-0.5 rounded">{themeColor === 'Custom' ? customColor : '—'}</span>
                    </div>

                    {/* Font and Size Controls - only show if unlocked & selected Custom Theme */}
                    {isCustomColorAllowed() && themeColor === 'Custom' && (
                      <div className="mt-3 pt-2 border-t border-slate-100 dark:border-slate-700/60 flex flex-col gap-2.5 animate-fadeIn">
                        {/* Font Family Selector */}
                        <div className="flex flex-col gap-1">
                          <label className="text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Font Family</label>
                          <select
                            value={customFont}
                            onChange={(e) => handleCustomFontChange(e.target.value)}
                            className="w-full text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg p-1.5 focus:outline-none focus:ring-1 focus:ring-primary-500 text-slate-700 dark:text-slate-300 font-medium"
                          >
                            <option value="Inter">Inter (Clean)</option>
                            <option value="Outfit">Outfit (Modern)</option>
                            <option value="Space Grotesk">Space Grotesk (Tech)</option>
                            <option value="Cinzel">Cinzel (Royal)</option>
                            <option value="Playfair Display">Playfair Display (Elegant)</option>
                            <option value="Share Tech Mono">Share Tech Mono (Console)</option>
                          </select>
                        </div>

                        {/* Font Size Selector */}
                        <div className="flex flex-col gap-1">
                          <label className="text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Font Size Scale</label>
                          <div className="grid grid-cols-3 gap-1 bg-slate-100 dark:bg-slate-900/60 p-0.5 rounded-lg border border-slate-200 dark:border-slate-700">
                            {[
                              { label: 'Small', value: '100%' },
                              { label: 'Medium', value: '106.25%' },
                              { label: 'Large', value: '112.5%' }
                            ].map((sz) => (
                              <button
                                key={sz.value}
                                onClick={() => handleCustomFontSizeChange(sz.value)}
                                className={`text-[10px] font-bold py-1 px-1.5 rounded-md transition-all cursor-pointer ${
                                  customFontSize === sz.value
                                    ? 'bg-white dark:bg-slate-800 text-primary-500 shadow-sm border border-slate-200 dark:border-slate-700/60'
                                    : 'text-slate-400 hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-300'
                                }`}
                              >
                                {sz.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Read-Only Global Active Batch Indicator for Admin & Mentor */}
            {(user?.role === 'admin' || user?.role === 'mentor') && (
              <div className="flex items-center gap-1 sm:gap-2 bg-slate-500/10 dark:bg-white/5 border border-slate-300/40 dark:border-white/10 px-2 py-1 sm:px-3 sm:py-1.5 rounded-xl shadow-2xs min-w-0 max-w-[140px] sm:max-w-none shrink">
                <div className="flex items-center gap-1 sm:gap-1.5 min-w-0">
                  <span className="relative flex h-2 w-2 shrink-0">
                    {isBatchClosed ? (
                      <span className="relative inline-flex rounded-full h-2 w-2 bg-red-500"></span>
                    ) : (
                      <>
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                      </>
                    )}
                  </span>
                  <BookOpen size={12} className={`hidden sm:inline shrink-0 ${isBatchClosed ? 'text-red-500 dark:text-red-400' : 'text-indigo-500 dark:text-indigo-400'}`} />
                  <span 
                    className="text-[10px] sm:text-[11px] font-black text-slate-800 dark:text-slate-100 truncate max-w-[76px] sm:max-w-[170px]"
                    title={selectedBatchName || activeBatch?.batchName || 'No Batch'}
                  >
                    {selectedBatchName || activeBatch?.batchName || 'No Batch'}
                  </span>
                  {isBatchClosed && (
                    <span className="hidden sm:inline px-1.5 py-0.5 rounded text-[9px] font-black uppercase tracking-wider bg-red-500/10 dark:bg-red-950/60 text-red-600 dark:text-red-400 border border-red-500/20 shrink-0">
                      Closed
                    </span>
                  )}
                </div>
                {(user?.role === 'admin' || user?.role === 'mentor') && (
                  <>
                    {activeBatch?._id && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            if (activeBatch.focusModeEnabled) {
                              setFocusModalOpen(true);
                            } else {
                              handleToggleFocusMode(true);
                            }
                          }}
                          disabled={togglingFocusMode}
                          className={`flex items-center gap-1 text-[10px] font-black px-2 py-0.5 rounded-lg border transition-all shrink-0 cursor-pointer disabled:opacity-60 ${
                            activeBatch.focusModeEnabled
                              ? 'bg-rose-500/20 text-rose-600 dark:text-rose-300 border-rose-500/40 animate-pulse shadow-sm'
                              : 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30 hover:bg-amber-500/20'
                          }`}
                          title={
                            activeBatch.focusModeEnabled
                              ? `Focus Mode ACTIVE for ${activeBatch.batchName} — Click to view penalties or turn OFF`
                              : `Enable Focus Mode (Locks all ${activeBatch.batchName} student panels into Full-Screen)`
                          }
                        >
                          <Maximize2 size={10} />
                          <span className="hidden sm:inline">
                            {togglingFocusMode
                              ? 'Updating...'
                              : activeBatch.focusModeEnabled
                                ? 'Focus ON'
                                : 'Focus Mode'}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={handleLaunchTestStudentPanel}
                          disabled={launchingTestStudent}
                          className="flex items-center gap-1 text-[10px] font-bold text-emerald-700 dark:text-emerald-300 hover:text-emerald-800 dark:hover:text-emerald-200 bg-emerald-50/90 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 border border-emerald-200/70 dark:border-emerald-800/60 px-1.5 py-0.5 rounded-lg transition-all shrink-0 cursor-pointer disabled:opacity-60"
                          title={`Test Student Panel as SaRu AI - student (${activeBatch.batchName})`}
                        >
                          <Play size={10} />
                          <span className="hidden md:inline">{launchingTestStudent ? 'Opening...' : 'Test Student'}</span>
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={openBatchModal}
                      className="flex items-center gap-1 text-[10px] font-bold text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300 bg-indigo-50/80 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 border border-indigo-200/60 dark:border-indigo-800/60 px-1.5 py-0.5 rounded-lg transition-all shrink-0 cursor-pointer"
                      title="Switch Global Active Batch"
                    >
                      <ArrowLeftRight size={10} />
                      <span className="hidden sm:inline">Switch</span>
                    </button>
                  </>
                )}
              </div>
            )}

            {/* Active Cluster Pill for Student */}
            {user?.role === 'student' && checkInAccess?.cluster?.name && (
              <div className="hidden sm:flex items-center shrink-0 whitespace-nowrap">
                <ClusterBadge
                  name={checkInAccess.cluster.name}
                  color={checkInAccess.cluster.color || 'indigo'}
                  size="sm"
                />
              </div>
            )}

            {/* Dark Mode Toggle */}
            <button
              onClick={toggleDarkMode}
              className="p-1.5 sm:p-2 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white rounded-xl transition-all hover:bg-slate-500/10 dark:hover:bg-white/10 border border-slate-300/40 dark:border-white/10 cursor-pointer shrink-0"
              aria-label="Toggle dark mode"
            >
              {darkMode ? <Sun size={16} className="sm:w-[18px] sm:h-[18px]" /> : <Moon size={16} className="sm:w-[18px] sm:h-[18px]" />}
            </button>

            <div className="hidden md:flex flex-col items-end text-right border-l border-slate-200 dark:border-white/10 pl-3 pr-1 shrink-0 max-w-[160px]">
              <p className={`text-sm font-bold leading-tight whitespace-nowrap truncate max-w-full ${getNamecolorClass(gamificationData?.currentNamecolor || user?.currentNamecolor) || 'text-slate-800 dark:text-white'} namecolor-shine`}>{user?.name}</p>
              <p className={`text-[10px] font-bold capitalize mt-0.5 whitespace-nowrap ${
                (gamificationData?.equippedTitle || gamificationData?.currentTitle || user?.equippedTitle || user?.currentTitle)
                  ? `inline-flex items-center gap-1 px-2 py-0.5 rounded-full border whitespace-nowrap ${getTitleEffectClass(gamificationData?.equippedTitle || gamificationData?.currentTitle || user?.equippedTitle || user?.currentTitle)}`
                  : 'text-slate-400 dark:text-slate-500'
              }`}>
                {(gamificationData?.equippedTitle || gamificationData?.currentTitle || user?.equippedTitle || user?.currentTitle) ? `🏆 ${gamificationData?.equippedTitle || gamificationData?.currentTitle || user?.equippedTitle || user?.currentTitle}` : user?.role}
              </p>
            </div>
            <div className="relative shrink-0">
              <div className={`w-8 h-8 sm:w-10 sm:h-10 rounded-lg sm:rounded-xl flex items-center justify-center relative ${
                (gamificationData?.profileBorder || user?.profileBorder)
                  ? `border-2 sm:border-3 p-0.5 ${getBorderPreviewClass(gamificationData?.profileBorder || user?.profileBorder)}` 
                  : 'bg-gradient-to-br from-theme-primary to-theme-accent text-white shadow-md'
              } ${getEffectRingClass(gamificationData?.equippedEffect || user?.equippedEffect)}`}>
                <div className="w-full h-full rounded-md sm:rounded-lg overflow-hidden flex items-center justify-center">
                  {(() => {
                    const avatarRaw = gamificationData?.equippedAvatar || user?.equippedAvatar || user?.profileImage;
                    const resolvedSrc = resolveMediaUrl(avatarRaw, { fallback: '/logo.png' });
                    return (
                      <img
                        key={resolvedSrc}
                        src={resolvedSrc}
                        alt="Profile"
                        className="w-full h-full object-cover object-top"
                        onError={(e) => handleMediaImgError(e, avatarRaw, '/logo.png')}
                      />
                    );
                  })()}
                </div>
              </div>
              {(gamificationData?.equippedPet || user?.equippedPet) && (
                <div className="absolute -bottom-1 -right-1 bg-white dark:bg-slate-800 shadow-md border border-slate-200 dark:border-slate-700/60 rounded-full w-4 h-4 sm:w-5 sm:h-5 flex items-center justify-center text-[10px] sm:text-xs animate-bounce" style={{ zIndex: 10 }} title={`Pet: ${gamificationData?.equippedPet || user?.equippedPet}`}>
                  {PET_EMOJIS[gamificationData?.equippedPet || user?.equippedPet] || '🐾'}
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Page Content */}
        {(() => {
          const isChatPage = location.pathname.includes('/chat');
          return (
            <div className={`flex-1 relative min-h-0 ${isChatPage ? 'p-0 sm:p-2 lg:p-3 overflow-hidden h-[calc(100vh-7.5rem)] lg:h-[calc(100vh-4.5rem)] pb-14 lg:pb-0' : 'overflow-auto p-4 lg:p-8 pt-4 pb-20 lg:pb-8'}`}>
              {!isChatPage && isBatchClosed && (
                <div className="mb-5 px-4 py-3 rounded-2xl bg-amber-500/10 border border-amber-500/25 flex items-center justify-between gap-3 text-xs text-amber-800 dark:text-amber-200 shadow-xs animate-fadeIn">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-xl bg-amber-500/20 flex items-center justify-center shrink-0 text-amber-600 dark:text-amber-400">
                      <AlertTriangle size={18} />
                    </div>
                    <div className="min-w-0">
                      <p className="font-extrabold text-xs sm:text-sm text-slate-900 dark:text-white truncate">
                        Academic Batch "{selectedBatchName || activeBatch?.batchName}" is Closed
                      </p>
                      <p className="text-[11px] text-amber-700 dark:text-amber-300 font-medium truncate">
                        Completed on {activeBatch?.endDate ? new Date(activeBatch.endDate).toLocaleDateString() : 'deadline'}. The application is displaying historical records in read-only mode.
                      </p>
                    </div>
                  </div>
                  {(user?.role === 'admin' || user?.role === 'mentor') && (
                    <button 
                      onClick={openBatchModal}
                      className="px-3 py-1.5 bg-amber-600 hover:bg-amber-500 text-white font-extrabold rounded-xl text-xs transition-colors shrink-0 shadow-sm cursor-pointer"
                    >
                      Switch Batch
                    </button>
                  )}
                </div>
              )}
              {user?.role === 'student' && (() => {
                const istToday = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
                const hasTemp = Boolean(user?.tempAccessDateStr && String(user.tempAccessDateStr).slice(0, 10) === istToday);
                if (!hasTemp) return null;
                return (
                  <div className="mb-3 px-3.5 py-2.5 rounded-2xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2 shadow-xs">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-xl bg-sky-500/20 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                        <ShieldCheck size={16} />
                      </div>
                      <div className="min-w-0">
                        <p className="font-extrabold text-xs text-slate-900 dark:text-white truncate">
                          Temporary 1-Day Panel Access Active ({istToday}){user?.tempAccessWithoutCheckIn ? ' — No Check-In Required' : ''}
                        </p>
                        <p className="text-[11px] text-sky-700 dark:text-sky-300 font-medium truncate">
                          {user?.tempAccessReason || 'Emergency leave exception granted for completing tasks from home today.'}
                          {user?.isBlocked ? ' • Underlying block resumes after today unless resolved.' : ''}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })()}
              {reloadingInternal && (
                <div className="mb-3 rounded-xl border border-indigo-500/30 bg-indigo-50/90 dark:bg-indigo-950/50 px-3.5 py-2 flex items-center gap-2.5 text-xs font-bold text-indigo-700 dark:text-indigo-200 shadow-xs animate-fadeIn">
                  <Loader2 size={14} className="animate-spin shrink-0 text-indigo-500" />
                  <span>Reloading latest panel data from server...</span>
                </div>
              )}
              <KeepAliveOutlet
                userId={user?._id}
                enabled={user?.role === 'student'}
                routeNonces={routeReloadNonces}
                context={{
                  sessionActive, sessionOnHold, sessionHoldReason, startSession, endSession, sessionSeconds, onsiteSeconds, wfhSeconds, currentAccessType, checkInAccess, attendanceLimits, syncAttendanceSession, formatTime, isCheckingIn, activeLeaveStatus, isSyncing, attendanceSynced,
                  themeColor, activeTheme: themes.find(t => t.name === themeColor) || themes[0],
                  userCoins, gamificationData, fetchCounts, showGlossyNotification, handleInternalPageReload
                }}
              />
            </div>
          );
        })()}
      </main>

      {/* Global Student Panel Under Maintenance Overlay with Live Countdown */}
      {isStudentUnderMaintenance && (() => {
        const hrs = Math.floor(maintenanceRemainingSec / 3600);
        const mins = Math.floor((maintenanceRemainingSec % 3600) / 60);
        const secs = maintenanceRemainingSec % 60;
        const pad = (n) => String(n).padStart(2, '0');
        const untilFormatted = maintenanceEndsMs
          ? new Date(maintenanceEndsMs).toLocaleString('en-IN', {
              timeZone: 'Asia/Kolkata',
              day: '2-digit',
              month: 'short',
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit'
            })
          : 'Shortly';

        return (
          <div className="fixed inset-0 z-[1000] bg-slate-950/95 backdrop-blur-xl flex items-center justify-center p-4">
            <div className="w-full max-w-lg rounded-3xl bg-slate-900 border border-amber-500/30 shadow-2xl p-6 sm:p-8 text-center space-y-5 relative overflow-hidden">
              <div className="absolute -top-24 -right-24 w-56 h-56 rounded-full bg-amber-500/10 blur-3xl pointer-events-none" />
              <div className="absolute -bottom-24 -left-24 w-56 h-56 rounded-full bg-indigo-500/10 blur-3xl pointer-events-none" />

              <div className="relative flex flex-col items-center gap-3">
                <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-amber-500 to-orange-600 text-white flex items-center justify-center shadow-lg shadow-amber-500/30 animate-pulse">
                  <Wrench size={32} />
                </div>
                <span className="px-3 py-1 rounded-full bg-amber-500/15 border border-amber-400/30 text-[11px] font-black uppercase tracking-widest text-amber-300">
                  SRMS • Scheduled Maintenance
                </span>
                <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                  System Under Maintenance
                </h1>
                <p className="text-xs sm:text-sm text-slate-300 font-medium leading-relaxed max-w-md">
                  {maintenanceMode.message || 'We are upgrading SRMS to serve you better. Your portal will automatically return to normal once the countdown completes.'}
                </p>
              </div>

              <div className="relative rounded-2xl bg-black/40 border border-white/10 p-5 space-y-2">
                <p className="text-[11px] font-extrabold uppercase tracking-widest text-slate-400">
                  Estimated Return Time: <span className="text-amber-300">{untilFormatted} IST</span>
                </p>
                <div className="flex items-center justify-center gap-2 sm:gap-3 pt-1">
                  <div className="min-w-[68px] px-3 py-2 rounded-xl bg-slate-800/90 border border-slate-700">
                    <div className="font-mono text-2xl sm:text-3xl font-black text-white">{pad(hrs)}</div>
                    <div className="text-[9px] font-bold uppercase tracking-wider text-slate-400">Hours</div>
                  </div>
                  <span className="text-2xl font-black text-amber-400">:</span>
                  <div className="min-w-[68px] px-3 py-2 rounded-xl bg-slate-800/90 border border-slate-700">
                    <div className="font-mono text-2xl sm:text-3xl font-black text-white">{pad(mins)}</div>
                    <div className="text-[9px] font-bold uppercase tracking-wider text-slate-400">Minutes</div>
                  </div>
                  <span className="text-2xl font-black text-amber-400">:</span>
                  <div className="min-w-[68px] px-3 py-2 rounded-xl bg-slate-800/90 border border-slate-700">
                    <div className="font-mono text-2xl sm:text-3xl font-black text-amber-300">{pad(secs)}</div>
                    <div className="text-[9px] font-bold uppercase tracking-wider text-slate-400">Seconds</div>
                  </div>
                </div>
              </div>

              <div className="relative flex flex-wrap items-center justify-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => refreshMaintenanceMode?.()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-extrabold cursor-pointer transition-colors"
                >
                  <RotateCcw size={14} /> Check Status
                </button>
                <button
                  type="button"
                  onClick={logout}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-bold cursor-pointer transition-colors"
                >
                  <LogOut size={14} /> Logout
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Mobile More Menu Overlay */}
      {mobileMoreOpen && (
        <div className="fixed inset-0 z-[60] lg:hidden" onClick={() => setMobileMoreOpen(false)}>
          <div className="absolute inset-0 bg-black/65 backdrop-blur-sm" />
          <div className="fixed inset-x-0 bottom-0 z-[65] max-h-[82vh] overflow-y-auto bg-slate-900/98 dark:bg-slate-950/98 border-t border-slate-700/50 rounded-t-3xl shadow-[0_-12px_32px_rgba(0,0,0,0.6)] backdrop-blur-2xl animate-slideUp pb-16" onClick={(e) => e.stopPropagation()}>
            <div className="w-10 h-1 bg-slate-600/40 rounded-full mx-auto mt-2.5 mb-1" />
            <div className="px-3.5 pt-1">
              {/* Mobile More Menu Header */}
              <div className="flex items-center justify-between mb-3 pb-2 border-b border-slate-700/40">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-white shadow p-0.5 flex items-center justify-center overflow-hidden shrink-0">
                    <img src="/logo.png" alt="SRMS" className="w-full h-full object-contain rounded" />
                  </div>
                  <div>
                    <span className="brand-title-3d font-black text-sm text-white leading-tight">{customPanelName || 'SRMS'}</span>
                    <span className="block text-[8px] font-bold tracking-wider text-theme-primary uppercase">{customPanelSubheading || "SaRu's Management System"}</span>
                  </div>
                </div>
                <button onClick={() => setMobileMoreOpen(false)} className="p-1.5 text-slate-400 hover:text-white rounded-lg bg-slate-800/60 border border-slate-700/30 cursor-pointer">
                  <X size={18} />
                </button>
              </div>

              {/* All Navigation Links */}
              <div className="space-y-3.5">
                {sections.map((section) => (
                  <div key={section.label}>
                    <p className="text-[9px] font-black uppercase tracking-widest text-slate-500 mb-1.5 px-0.5">{section.label}</p>
                    <div className="grid grid-cols-4 gap-2">
                      {section.links.map((link) => {
                        const isActionLink = typeof link.onClick === 'function';
                        const isActive = !isActionLink && (location.pathname === link.path || (link.path !== '/' && link.path !== '/student' && location.pathname.startsWith(link.path)));
                        if (isActionLink) {
                          return (
                            <button
                              key={link.path}
                              type="button"
                              onClick={() => { setMobileMoreOpen(false); link.onClick(); }}
                              className="flex flex-col items-center gap-1 py-2 px-1 rounded-xl text-center transition-all active:scale-95 bg-slate-800/30 border border-slate-700/20 text-amber-400 cursor-pointer"
                            >
                              <div className="relative">{link.icon}</div>
                              <span className="text-[9px] font-semibold leading-tight line-clamp-1">{link.name}</span>
                            </button>
                          );
                        }
                        return (
                          <Link
                            key={link.path}
                            to={link.path}
                            onClick={() => setMobileMoreOpen(false)}
                            className={`flex flex-col items-center gap-1 py-2 px-1 rounded-xl text-center transition-all active:scale-95 ${
                              isActive
                                ? 'bg-theme-primary/10 border border-theme-primary/30 text-theme-primary'
                                : 'bg-slate-800/30 border border-slate-700/20 text-slate-400'
                            }`}
                          >
                            <div className="relative">
                              {link.icon}
                              {link.badge > 0 && (
                                <span className="absolute -top-1 -right-1.5 min-w-3.5 h-3.5 bg-gradient-to-r from-indigo-500 to-purple-600 text-white text-[8px] font-black rounded-full flex items-center justify-center px-1 shadow animate-pulse">
                                  {link.badge}
                                </span>
                              )}
                            </div>
                            <span className="text-[9px] font-semibold leading-tight line-clamp-1">{link.name}</span>
                          </Link>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>

              {/* Edit Sidebar Buttons (Mobile More Drawer) */}
              {canCustomizeSidebar && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMoreOpen(false);
                    setSidebarEditorOpen(true);
                  }}
                  className="w-full mt-4 flex items-center justify-center gap-2 px-3 py-2.5 bg-theme-primary/15 text-theme-primary border border-theme-primary/30 rounded-xl font-bold text-xs active:scale-95 transition-all cursor-pointer"
                >
                  <Sliders size={15} /> Edit Sidebar Buttons
                </button>
              )}

              {/* Logout Button */}
              <button
                onClick={() => { setMobileMoreOpen(false); logout(); }}
                className="w-full mt-4 flex items-center justify-center gap-2 px-3 py-2.5 bg-rose-500/10 text-rose-400 border border-rose-500/20 rounded-xl font-bold text-xs active:scale-95 transition-all cursor-pointer"
              >
                <LogOut size={18} /> Logout
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Universal Mobile Bottom Navigation Bar (all roles) */}
      <div className="fixed bottom-0 left-0 right-0 z-50 lg:hidden bg-slate-900/95 dark:bg-slate-950/95 backdrop-blur-xl border-t border-slate-700/30 px-1 flex items-center justify-around" style={{ paddingBottom: 'max(0.3rem, env(safe-area-inset-bottom))', paddingTop: '0.3rem' }}>
        {(() => {
          const role = user?.role;
          const mobileNavItems = role === 'student' ? [
            { name: 'Home', path: '/student', icon: <LayoutDashboard size={20} /> },
            { name: 'Tasks', path: '/student/tasks', icon: <FileText size={20} /> },
            { name: 'Attendance', path: '/student/attendance', icon: <Clock size={20} /> },
            { name: 'Chat', path: '/student/chat', icon: <MessageCircle size={20} /> },
            { name: 'More', isAction: true, action: () => setMobileMoreOpen(prev => !prev), icon: <Menu size={20} /> }
          ] : role === 'mentor' ? [
            { name: 'Home', path: '/', icon: <LayoutDashboard size={20} /> },
            { name: 'Tasks', path: '/tasks', icon: <FileText size={20} /> },
            { name: 'Reviews', path: '/reviews', icon: <CheckCircle size={20} /> },
            { name: 'Chat', path: '/chat', icon: <MessageCircle size={20} /> },
            { name: 'More', isAction: true, action: () => setMobileMoreOpen(prev => !prev), icon: <Menu size={20} /> }
          ] : [
            { name: 'Home', path: '/', icon: <LayoutDashboard size={20} /> },
            { name: 'Attend', path: '/attendance-logs', icon: <Clock size={20} /> },
            { name: 'Tasks', path: '/tasks', icon: <FileText size={20} /> },
            { name: 'Chat', path: '/chat', icon: <MessageCircle size={20} /> },
            { name: 'More', isAction: true, action: () => setMobileMoreOpen(prev => !prev), icon: <Menu size={20} /> }
          ];

          return mobileNavItems.map((item, index) => {
            const isLinkActive = item.path && (
              location.pathname === item.path || 
              (item.path !== '/' && item.path !== '/student' && location.pathname.startsWith(item.path))
            );
            
            return item.isAction ? (
              <button
                key={index}
                onClick={item.action}
                className={`flex flex-col items-center justify-center gap-0.5 flex-1 py-1 active:scale-95 transition-all cursor-pointer bg-transparent border-none ${
                  mobileMoreOpen ? 'text-theme-primary' : 'text-slate-400'
                }`}
              >
                <div className={`transition-all ${mobileMoreOpen ? 'text-theme-primary' : ''}`}>
                  {mobileMoreOpen ? <X size={20} /> : item.icon}
                </div>
                <span className="text-[9px] font-semibold leading-none">{mobileMoreOpen ? 'Close' : item.name}</span>
              </button>
            ) : (
              <Link
                key={index}
                to={item.path}
                onClick={() => setMobileMoreOpen(false)}
                className={`flex flex-col items-center justify-center gap-0.5 flex-1 py-1 active:scale-95 transition-all ${
                  isLinkActive 
                    ? 'text-theme-primary' 
                    : 'text-slate-400'
                }`}
              >
                <div className="relative">
                  {item.icon}
                  {(item.name === 'Chat' || item.name === 'Batch Chat') && getBadge('chats', chatCount) > 0 && (
                    <span className="absolute -top-1 -right-2 min-w-3.5 h-3.5 bg-gradient-to-r from-indigo-500 to-purple-600 text-white text-[8px] font-black rounded-full flex items-center justify-center px-0.5 shadow animate-pulse">
                      {getBadge('chats', chatCount)}
                    </span>
                  )}
                  {(item.name === 'Reviews') && pendingCount > 0 && (
                    <span className="absolute -top-1 -right-2 w-3.5 h-3.5 bg-red-500 text-white text-[8px] font-bold rounded-full flex items-center justify-center shadow">
                      {pendingCount}
                    </span>
                  )}
                </div>
                <span className={`text-[9px] leading-none ${isLinkActive ? 'font-bold' : 'font-medium'}`}>{item.name}</span>
              </Link>
            );
          });
        })()}
      </div>
      {/* Global Academic Batch Selection Modal for Admin & Mentor */}
      {(user?.role === 'admin' || user?.role === 'mentor') && <BatchSelectionModal />}

      {/* Floating Frosted Glass Notification Stack (macOS / iOS Notification Center Style) */}
      {toastStack.length > 0 && !dndMode && (
        <aside 
          aria-label="Notification Stack" 
          className="fixed top-[4.25rem] sm:top-20 left-3 right-3 sm:left-auto sm:right-6 z-[99999] flex flex-col gap-2 sm:gap-2.5 sm:w-[360px] pointer-events-none animate-in fade-in slide-in-from-top-4 duration-300"
        >
          {/* Stacked Cards Container - Limited to 3 visible cards max, grouped if more */}
          <div className="flex flex-col gap-2 sm:gap-2.5 max-h-[calc(100dvh-10rem)] sm:max-h-[75vh] overflow-y-auto no-scrollbar pr-0.5 pb-1">
            {/* Show top 2 latest notifications if more than 3, otherwise up to 3 */}
            {toastStack.slice(0, toastStack.length > 3 ? 2 : 3).map((toast) => (
              <div
                key={toast.id}
                onClick={() => handleToastClick(toast)}
                className="pointer-events-auto shrink-0 relative overflow-hidden rounded-2xl bg-slate-900/85 dark:bg-slate-950/90 backdrop-blur-3xl border border-white/15 shadow-[0_14px_40px_-6px_rgba(0,0,0,0.7)] hover:shadow-[0_18px_48px_-4px_rgba(0,0,0,0.85)] p-3.5 transition-all duration-200 hover:scale-[1.01] hover:border-white/25 cursor-pointer animate-in fade-in slide-in-from-top-3 select-none min-h-[76px]"
              >
                {/* Ambient glow matching notification gradient */}
                <div 
                  className="absolute -top-10 -right-10 w-28 h-28 rounded-full blur-2xl opacity-25 pointer-events-none"
                  style={{ background: toast.gradient || 'linear-gradient(135deg, #6366f1, #d946ef)' }}
                />

                <div className="relative z-10 flex items-start gap-3">
                  {/* Left App / Source Squircle Icon */}
                  <div 
                    className="w-10 h-10 rounded-xl flex items-center justify-center text-white font-extrabold text-base shrink-0 shadow-md ring-1 ring-white/20"
                    style={{ background: toast.gradient || 'linear-gradient(135deg, #6366f1, #d946ef)' }}
                  >
                    {toast.iconLetter || '💬'}
                  </div>

                  {/* Body Content */}
                  <div className="flex-1 min-w-0 pr-6">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-[13px] font-bold text-white truncate leading-tight">
                        {toast.title}
                      </h4>
                      <span className="text-[10px] font-medium text-slate-400 font-mono shrink-0">
                        {formatNotifTime(toast.time)}
                      </span>
                    </div>

                    {toast.subtitle && (
                      <p className="text-[11px] font-semibold text-indigo-300 dark:text-indigo-400 truncate mt-0.5">
                        {toast.subtitle}
                      </p>
                    )}

                    <p className="text-xs text-slate-200 leading-snug line-clamp-2 mt-1 break-words">
                      {toast.text}
                    </p>

                    {toast.actionText && (
                      <div className="mt-2.5 flex justify-end">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleToastClick(toast);
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider bg-white/15 hover:bg-white/25 active:bg-white/35 text-white border border-white/20 shadow-xs transition-all hover:scale-105 active:scale-95 cursor-pointer"
                        >
                          <span>{toast.actionText}</span>
                          <span className="text-xs leading-none">→</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Close X Button */}
                  <button
                    onClick={(e) => handleToastClose(e, toast.id)}
                    className="absolute top-2.5 right-2.5 w-6 h-6 rounded-full bg-white/10 hover:bg-rose-500/80 hover:text-white text-slate-300 flex items-center justify-center transition-all cursor-pointer z-20"
                    title="Dismiss notification"
                  >
                    <X size={13} />
                  </button>
                </div>
              </div>
            ))}

            {/* If more than 3 notifications, show iOS-style stacked grouping card */}
            {toastStack.length > 3 && (
              <div
                onClick={() => {
                  const hasSubmissions = toastStack.some(t => t.type?.includes('submission') || t.title?.toLowerCase().includes('submission') || t.text?.toLowerCase().includes('submitted'));
                  if (hasSubmissions && (user?.role === 'admin' || user?.role === 'mentor')) {
                    navigate('/reviews');
                  } else if (user?.role === 'student') {
                    navigate('/student/tasks');
                  } else {
                    setShowNotifications(true);
                  }
                }}
                className="pointer-events-auto shrink-0 group relative overflow-hidden rounded-2xl bg-slate-900/90 dark:bg-slate-950/95 backdrop-blur-3xl border border-white/20 shadow-[0_14px_40px_-6px_rgba(0,0,0,0.75)] p-3.5 transition-all duration-200 hover:scale-[1.01] hover:border-white/30 cursor-pointer animate-in fade-in select-none min-h-[76px]"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 via-purple-600 to-pink-500 flex items-center justify-center text-white font-extrabold text-sm shrink-0 shadow-md ring-1 ring-white/20">
                    +{toastStack.length - 2}
                  </div>
                  <div className="flex-1 min-w-0 pr-2">
                    <div className="flex items-center justify-between gap-1">
                      <h4 className="text-[13px] font-bold text-white truncate">
                        +{toastStack.length - 2} More Notifications
                      </h4>
                      <span className="text-[10px] text-slate-400 font-mono">Earlier</span>
                    </div>
                    <p className="text-xs text-slate-300 truncate mt-0.5">
                      {toastStack.some(t => t.type?.includes('submission') || t.title?.toLowerCase().includes('submission'))
                        ? `${toastStack.length - 2} student submissions waiting for review`
                        : `${toastStack.length - 2} additional notifications in stack`
                      }
                    </p>
                  </div>
                  <button
                    type="button"
                    className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-[11px] font-bold bg-white/15 hover:bg-white/25 active:bg-white/35 text-white border border-white/25 shadow-md transition-all group-hover:scale-105"
                  >
                    <span>View All</span>
                    <span className="text-xs leading-none">→</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Bottom Floating Action Bar matching reference screenshot (Clear All pill + circular (X) button) */}
          <div className="flex items-center justify-center gap-2 pt-0.5 pointer-events-auto">
            <button
              onClick={clearAllToasts}
              className="px-3.5 py-1 rounded-full bg-slate-900/80 dark:bg-black/60 hover:bg-slate-800/95 text-slate-200 hover:text-white text-xs font-semibold backdrop-blur-2xl border border-white/15 shadow-lg transition-all hover:scale-105 active:scale-95 cursor-pointer flex items-center gap-1.5"
            >
              <span>Clear All</span>
            </button>
            <button
              onClick={clearAllToasts}
              className="w-7 h-7 rounded-full bg-slate-900/80 dark:bg-black/60 hover:bg-rose-500/90 text-slate-300 hover:text-white backdrop-blur-2xl border border-white/15 shadow-lg flex items-center justify-center transition-all hover:scale-110 active:scale-95 cursor-pointer"
              title="Clear all notifications"
            >
              <X size={13} className="stroke-[2.5]" />
            </button>
          </div>
        </aside>
      )}

      {/* Notification Sound Studio & Allocation Modal */}
      {showSoundStudio && (
        <div
          className="fixed inset-0 z-[100000] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-2.5 sm:p-4"
          onClick={() => setShowSoundStudio(false)}
        >
          <div
            className="w-full max-w-4xl max-h-[88dvh] flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 sm:px-5 sm:py-4 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-slate-50 dark:bg-slate-950/60">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="p-2 rounded-xl bg-indigo-500/10 text-indigo-500 border border-indigo-500/20 shrink-0">
                  <Volume2 size={18} />
                </span>
                <div className="min-w-0">
                  <h3 className="text-sm sm:text-base font-extrabold text-slate-800 dark:text-white leading-tight truncate">
                    Notification Sound Studio
                  </h3>
                  <p className="text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400">
                    Tap Play to preview, or assign a sound to each alert
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 ml-auto shrink-0">
                <button
                  type="button"
                  onClick={handleResetSounds}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] sm:text-xs font-bold bg-slate-200/70 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
                  title="Reset to default sound allocation"
                >
                  <RotateCcw size={12} /> <span className="hidden sm:inline">Reset Defaults</span><span className="sm:hidden">Reset</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowSoundStudio(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-3.5 sm:p-5 grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6">
              {/* Left Column: All 12 Available Sounds */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Available Sound Effects ({SOUND_PRESETS.length})
                  </h4>
                  <span className="text-[11px] text-indigo-500 font-semibold">Click ▶ to Listen</span>
                </div>
                <div className="space-y-2">
                  {SOUND_PRESETS.map((preset) => {
                    const isPlaying = activePreviewSoundId === preset.id;
                    return (
                      <div
                        key={preset.id}
                        className={`flex items-center justify-between gap-3 p-2.5 rounded-xl border transition-all ${
                          isPlaying
                            ? 'bg-indigo-500/10 border-indigo-500/40 shadow-sm'
                            : 'bg-slate-50 dark:bg-slate-950 border-slate-200/80 dark:border-slate-800'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="inline-flex items-center justify-center w-5 h-5 rounded-md bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 text-[10px] font-black shrink-0">
                              {preset.number}
                            </span>
                            <span className="text-xs font-bold text-slate-800 dark:text-white truncate">
                              {preset.name}
                            </span>
                            <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-slate-200/80 dark:bg-slate-800 text-slate-500 dark:text-slate-400 shrink-0">
                              {preset.category}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate pl-7">
                            {preset.desc}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handlePreviewPreset(preset.id)}
                          className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer transition-all ${
                            isPlaying
                              ? 'bg-indigo-600 text-white'
                              : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:border-indigo-500 hover:text-indigo-500'
                          }`}
                        >
                          <Play size={11} className="fill-current" /> Play
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Right Column: Notification Event Allocation */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Allocated Notification Sounds
                  </h4>
                  <span className="text-[11px] text-emerald-500 font-semibold">Auto-Saved</span>
                </div>
                <div className="space-y-2">
                  {NOTIFICATION_EVENT_TYPES.map((ev) => {
                    const assignedId = soundAllocations[ev.key];
                    return (
                      <div
                        key={ev.key}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-sm shrink-0 flex items-center">{ev.key === 'coins_reward' ? <GoldCoinIcon size={16} /> : ev.icon}</span>
                          <span className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate">
                            {ev.label}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 w-full sm:w-auto shrink-0">
                          <select
                            value={assignedId}
                            onChange={(e) => handleAssignSound(ev.key, e.target.value)}
                            className="flex-1 min-w-0 sm:flex-none bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-[11px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                          >
                            {SOUND_PRESETS.map((p) => (
                              <option key={p.id} value={p.id}>
                                #{p.number} {p.name}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() => handlePreviewPreset(assignedId)}
                            className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500 hover:text-white border border-emerald-500/20 cursor-pointer"
                            title="Test allocated sound"
                          >
                            <Play size={11} className="fill-current" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Focus Mode Mentor Control & Live Student Monitor Modal */}
      {focusModalOpen && (user?.role === 'admin' || user?.role === 'mentor') && activeBatch?._id && (
        <div className="fixed inset-0 z-[1000] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-4xl rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 bg-slate-50 dark:bg-slate-800/60">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className={`p-2 rounded-xl ${activeBatch.focusModeEnabled ? 'bg-rose-500/15 text-rose-500' : 'bg-indigo-500/15 text-indigo-500'}`}>
                  <Maximize2 size={18} />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-black text-slate-900 dark:text-white truncate">
                    Focus Mode Live Monitor — {activeBatch.batchName}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Live view of students inside Focus Mode, Windows-key/app switches, and SaRu AI penalties.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setFocusModalOpen(false);
                    navigate('/focus-mode');
                  }}
                  className="px-2.5 py-1 rounded-lg bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 text-[11px] font-bold cursor-pointer hover:bg-indigo-500/25"
                >
                  Open Full View
                </button>
                <button
                  type="button"
                  onClick={() => setFocusModalOpen(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            <div className="p-5 overflow-y-auto flex-1">
              <FocusModeMonitorPanel
                compactModal
                onCloseModal={() => setFocusModalOpen(false)}
              />
            </div>
          </div>
        </div>
      )}

      {/* Floating Control & Cluster Switcher while testing Student Panel as SaRu AI - student */}
      {user?.role === 'student' && (user?.isTestStudent || isTestStudentTab || returnStaffSession?.user) && (
        <div className="fixed bottom-20 lg:bottom-5 right-4 lg:right-5 z-[9998] flex flex-col items-end gap-2">
          {testClusterOpen && (
            <div className="w-80 rounded-2xl bg-slate-900/98 text-white border border-indigo-500/50 shadow-2xl p-4 space-y-3 backdrop-blur-md">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-black text-indigo-300 flex items-center gap-1.5">
                  <Layers size={14} /> Test Cluster &amp; Custom Options
                </span>
                <button
                  type="button"
                  onClick={() => setTestClusterOpen(false)}
                  className="text-slate-400 hover:text-white p-0.5 cursor-pointer"
                >
                  <X size={15} />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setTestClusterTier('A')}
                  className={`py-2 px-2.5 rounded-xl text-xs font-black border cursor-pointer transition-all ${
                    testClusterTier === 'A'
                      ? 'bg-emerald-600 border-emerald-400 text-white shadow'
                      : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  Cluster A
                  <span className="block text-[9px] font-medium opacity-85">Structured 100%</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTestClusterTier('B')}
                  className={`py-2 px-2.5 rounded-xl text-xs font-black border cursor-pointer transition-all ${
                    testClusterTier === 'B'
                      ? 'bg-indigo-600 border-indigo-400 text-white shadow'
                      : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  Cluster B
                  <span className="block text-[9px] font-medium opacity-85">Flexible Custom</span>
                </button>
              </div>

              {testClusterTier === 'B' && (
                <div className="space-y-2.5 pt-1 border-t border-slate-800">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                      Workload Load %
                    </p>
                    <div className="grid grid-cols-4 gap-1.5">
                      {[100, 75, 50, 25].map((pct) => (
                        <button
                          key={pct}
                          type="button"
                          onClick={() => setTestClusterPrefs((prev) => ({ ...prev, workloadPercent: pct }))}
                          className={`py-1.5 rounded-lg text-xs font-black border cursor-pointer ${
                            testClusterPrefs.workloadPercent === pct
                              ? 'bg-amber-500 border-amber-300 text-slate-950'
                              : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                          }`}
                        >
                          {pct}%
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5 text-[11px]">
                    <label className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-slate-800/80 cursor-pointer">
                      <span>Exclude Sunday Workload</span>
                      <input
                        type="checkbox"
                        checked={testClusterPrefs.excludeSundayWorkload}
                        onChange={(e) =>
                          setTestClusterPrefs((prev) => ({ ...prev, excludeSundayWorkload: e.target.checked }))
                        }
                        className="rounded text-indigo-500"
                      />
                    </label>
                    <label className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-slate-800/80 cursor-pointer">
                      <span>Exclude Festival / Holiday</span>
                      <input
                        type="checkbox"
                        checked={testClusterPrefs.excludeFestivalWorkload}
                        onChange={(e) =>
                          setTestClusterPrefs((prev) => ({ ...prev, excludeFestivalWorkload: e.target.checked }))
                        }
                        className="rounded text-indigo-500"
                      />
                    </label>
                    <label className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-slate-800/80 cursor-pointer">
                      <span>Exclude Daily WFH</span>
                      <input
                        type="checkbox"
                        checked={testClusterPrefs.excludeDailyWfhWorkload}
                        onChange={(e) =>
                          setTestClusterPrefs((prev) => ({ ...prev, excludeDailyWfhWorkload: e.target.checked }))
                        }
                        className="rounded text-indigo-500"
                      />
                    </label>
                  </div>
                </div>
              )}

              <button
                type="button"
                disabled={switchingTestCluster}
                onClick={handleApplyTestClusterSwitch}
                className="w-full py-2 rounded-xl bg-gradient-to-r from-indigo-500 to-emerald-500 hover:from-indigo-400 hover:to-emerald-400 text-white text-xs font-black cursor-pointer disabled:opacity-60"
              >
                {switchingTestCluster
                  ? 'Switching...'
                  : testClusterTier === 'A'
                    ? 'Switch to Cluster A'
                    : `Apply Cluster B (${testClusterPrefs.workloadPercent}%)`}
              </button>
            </div>
          )}

          <div className="flex items-center gap-2 px-3 py-2 rounded-2xl bg-slate-900/95 text-white border border-indigo-500/50 shadow-2xl backdrop-blur-md">
            <SaruAiAvatar size={22} />
            <div className="text-[11px] leading-tight">
              <p className="font-black text-indigo-300">Testing: {user?.name || 'SaRu AI - student'}</p>
              <p className="text-[10px] text-slate-300 truncate max-w-[160px]">
                {tabTestBatchName || returnStaffSession?.batchName || activeBatch?.batchName || 'Student Panel'}
              </p>
            </div>
            {(user?.isTestStudent || isTestStudentTab || returnStaffSession?.user) && (
              <button
                type="button"
                onClick={openTestClusterSwitcher}
                className="px-2.5 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-amber-300 text-[11px] font-extrabold transition-colors cursor-pointer shrink-0 flex items-center gap-1"
                title="Switch Test Student between Cluster A and Cluster B custom options"
              >
                <Layers size={12} />
                {checkInAccess?.cluster?.name || `Cluster ${testClusterTier}`}
              </button>
            )}
            {(isTestStudentTab || returnStaffSession?.user) && (
              <button
                type="button"
                onClick={handleExitTestStudentPanel}
                className="px-2.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-extrabold transition-colors cursor-pointer shrink-0"
              >
                {isTestStudentTab
                  ? 'Close Test Tab'
                  : `Exit to ${returnStaffSession?.user?.role === 'admin' ? 'Admin' : 'Mentor'}`}
              </button>
            )}
          </div>
        </div>
      )}

      <DoubleCoinsCelebration
        key={doubleCoinsFx?.fxId || 'idle'}
        celebration={doubleCoinsFx}
        onClose={() => {
          if (doubleCoinsTimerRef.current) clearTimeout(doubleCoinsTimerRef.current);
          setDoubleCoinsFx(null);
        }}
      />

      {canCustomizeSidebar && (
        <SidebarEditorModal
          isOpen={sidebarEditorOpen}
          onClose={() => setSidebarEditorOpen(false)}
          baseSections={rawRoleSections}
          initialPreferences={activeSidebarPrefs}
          roleLabel={user?.role === 'mentor' ? 'Mentor' : 'Student'}
          onSave={handleSaveSidebarPreferences}
        />
      )}

      {/* Host Modal (Admin & Mentor) */}
      {(user?.role === 'admin' || user?.role === 'mentor') && classWheelOpen && (
        <ClassStudentSpinWheelModal
          isOpen={classWheelOpen}
          isHost={true}
          currentUserId={user?._id}
          availableBatches={Array.isArray(batchesList) ? batchesList : []}
          defaultBatchId={selectedBatchId || ''}
          onCloseLocal={() => setClassWheelOpen(false)}
        />
      )}

      {/* Live Overlay for Students */}
      {user?.role === 'student' && liveClassWheelSession && (
        <ClassStudentSpinWheelModal
          isOpen={true}
          isHost={false}
          currentUserId={user?._id}
          session={liveClassWheelSession}
        />
      )}

      {/* Live Anonymous Demo Peer Review Popup for Students */}
      {user?.role === 'student' && (
        <DemoReviewPopupModal user={user} socket={socket} />
      )}

      {/* Live Broadcast Classroom Timer Popup (Draggable + Resizable + Voice/SFX) */}
      {user?.role === 'student' && (
        <ClassTimerPopup user={user} socket={socket} />
      )}
    </div>
  );
};

export default Layout;
