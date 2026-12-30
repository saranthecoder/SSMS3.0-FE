import { useState, useEffect, useMemo, useRef } from 'react';
import axios from 'axios';
import {
  RotateCw, X, Users, Sparkles, RefreshCcw, Minimize2, Maximize2,
  CheckCircle2, Radio, Clock, History, Loader2
} from 'lucide-react';
import Swal from 'sweetalert2';

const SLICE_PALETTE = [
  { fill: '#2563EB', dark: '#1E3A8A' },
  { fill: '#7C3AED', dark: '#4C1D95' },
  { fill: '#DB2777', dark: '#831843' },
  { fill: '#059669', dark: '#064E3B' },
  { fill: '#D97706', dark: '#78350F' },
  { fill: '#0891B2', dark: '#164E63' },
  { fill: '#DC2626', dark: '#7F1D1D' },
  { fill: '#4F46E5', dark: '#1E1B4B' },
  { fill: '#0D9488', dark: '#134E4A' },
  { fill: '#EA580C', dark: '#7C2D12' }
];

const formatSliceLabel = (student, total) => {
  const raw = String(student?.name || 'Student').trim();
  const maxLen = total > 40 ? 9 : total > 24 ? 12 : total > 14 ? 15 : 18;
  return raw.length > maxLen ? `${raw.slice(0, maxLen - 1)}…` : raw;
};

const ClassStudentSpinWheelModal = ({
  isOpen,
  isHost = false,
  currentUserId = '',
  availableBatches = [],
  defaultBatchId = '',
  session = null,
  onCloseLocal
}) => {
  const [selectedBatchId, setSelectedBatchId] = useState(defaultBatchId || '');
  const [selectedClusterId, setSelectedClusterId] = useState('all');
  const [clusters, setClusters] = useState([]);

  // Shared live wheel state
  const [students, setStudents] = useState([]);
  const [totalInBatch, setTotalInBatch] = useState(0);
  const [selectedCount, setSelectedCount] = useState(0);
  const [recentWinners, setRecentWinners] = useState([]);
  const [batchName, setBatchName] = useState('');
  const [hostName, setHostName] = useState('');
  const [isLiveOpen, setIsLiveOpen] = useState(false);

  // Spin animation state
  const [rotation, setRotation] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [spinDurationMs, setSpinDurationMs] = useState(5500);
  const [winner, setWinner] = useState(null);
  const [loading, setLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState(''); // 'launching' | 'spinning' | 'resetting' | 'closing' | ''
  const [minimized, setMinimized] = useState(false);

  const finishTimerRef = useRef(null);
  const pendingNextStudentsRef = useRef(null);
  const pendingSelectionMetaRef = useRef(null); // { selectedCount, recentWinners } revealed only when moving to next spin
  const handledSpinIdRef = useRef('');

  const commitPendingSelection = () => {
    if (pendingNextStudentsRef.current) {
      setStudents(pendingNextStudentsRef.current);
      pendingNextStudentsRef.current = null;
    }
    if (pendingSelectionMetaRef.current) {
      setSelectedCount(Number(pendingSelectionMetaRef.current.selectedCount) || 0);
      setRecentWinners(Array.isArray(pendingSelectionMetaRef.current.recentWinners) ? pendingSelectionMetaRef.current.recentWinners : []);
      pendingSelectionMetaRef.current = null;
    }
  };

  // Preselect default batch for host
  useEffect(() => {
    if (!isHost) return;
    if (defaultBatchId && !selectedBatchId) {
      setSelectedBatchId(defaultBatchId);
    } else if (!selectedBatchId && availableBatches.length > 0) {
      setSelectedBatchId(availableBatches[0]._id);
    }
  }, [isHost, defaultBatchId, availableBatches, selectedBatchId]);

  // Load clusters when host switches batch
  useEffect(() => {
    if (!isHost || !selectedBatchId || !isOpen) return;
    let active = true;
    axios
      .get('/clusters', { params: { batchId: selectedBatchId } })
      .then((res) => {
        if (!active) return;
        const list = Array.isArray(res.data?.clusters) ? res.data.clusters : Array.isArray(res.data) ? res.data : [];
        setClusters(list.filter((c) => !c.isDeleted));
      })
      .catch(() => {
        if (active) setClusters([]);
      });
    return () => { active = false; };
  }, [isHost, selectedBatchId, isOpen]);

  // Load persisted wheel state for host
  useEffect(() => {
    if (!isHost || !selectedBatchId || !isOpen) return;
    let active = true;
    setLoading(true);
    axios
      .get(`/class-wheel/state/${selectedBatchId}`, { params: { clusterId: selectedClusterId } })
      .then(({ data }) => {
        if (!active) return;
        setStudents(Array.isArray(data.remainingStudents) ? data.remainingStudents : []);
        setTotalInBatch(Number(data.totalInBatch) || 0);
        setSelectedCount(Number(data.selectedCount) || 0);
        setRecentWinners(Array.isArray(data.recentWinners) ? data.recentWinners : []);
        setBatchName(data.batchName || '');
        setHostName(data.hostName || '');
        setIsLiveOpen(Boolean(data.isOpen));
        setWinner(null);
      })
      .catch((err) => {
        console.warn('[ClassWheel] state load failed:', err?.response?.data?.message || err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [isHost, selectedBatchId, selectedClusterId, isOpen]);

  // Cleanup timers on unmount
  useEffect(() => () => {
    if (finishTimerRef.current) clearTimeout(finishTimerRef.current);
  }, []);

  // React to live Socket.io session updates (for Students AND synchronized Host)
  useEffect(() => {
    if (!session) return;
    setBatchName(session.batchName || '');
    setHostName(session.hostName || 'Host');
    setTotalInBatch(Number(session.totalInBatch) || 0);

    // Incoming live SPIN event — NEVER spoil winner in Already Selected / Picked count before spin ends & moves on!
    if (session._event === 'spin' && session.spinId && session.spinId !== handledSpinIdRef.current) {
      handledSpinIdRef.current = session.spinId;
      // Commit previous round's winner if still pending
      commitPendingSelection();
      setMinimized(false);
      setWinner(null);
      if (Array.isArray(session.students)) setStudents(session.students);

      // Defer new winner's Selected count & Already Selected list until moving to next spin
      pendingSelectionMetaRef.current = {
        selectedCount: Number(session.selectedCount) || 0,
        recentWinners: Array.isArray(session.recentWinners) ? session.recentWinners : []
      };
      pendingNextStudentsRef.current = Array.isArray(session.nextRemainingStudents)
        ? session.nextRemainingStudents
        : null;

      const hostDur = Number(session.durationMs) || 5500;
      const studentExtraMs = Number(session.studentExtraDurationMs) || 2000;
      // For students, ALWAYS spin slower/longer (hostDur + 2s) starting from receipt so
      // skewed laptop clocks can NEVER reveal the winner before the mentor!
      const effectiveDur = isHost ? hostDur : hostDur + studentExtraMs;

      if (isHost) {
        const elapsed = Math.max(0, Date.now() - (Number(session.spinStartedAt) || Date.now()));
        const remainingMs = Math.max(0, effectiveDur - elapsed);
        if (remainingMs <= 80) {
          setSpinDurationMs(0);
          setRotation(Number(session.targetRotation) || 0);
          setSpinning(false);
          setWinner(session.winner || null);
        } else {
          setSpinDurationMs(remainingMs);
          setSpinning(true);
          requestAnimationFrame(() => {
            requestAnimationFrame(() => {
              setRotation(Number(session.targetRotation) || 0);
            });
          });
          if (finishTimerRef.current) clearTimeout(finishTimerRef.current);
          finishTimerRef.current = setTimeout(() => {
            setSpinning(false);
            setWinner(session.winner || null);
          }, remainingMs + 70);
        }
      } else {
        setSpinDurationMs(effectiveDur);
        setSpinning(true);
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            setRotation(Number(session.targetRotation) || 0);
          });
        });
        if (finishTimerRef.current) clearTimeout(finishTimerRef.current);
        finishTimerRef.current = setTimeout(() => {
          setSpinning(false);
          setWinner(session.winner || null);
        }, effectiveDur + 120);
      }
      return;
    }

    // Open or Updated (e.g. Reset)
    if (session._event === 'open' || session._event === 'updated' || session._event === 'hydrate') {
      if (finishTimerRef.current) clearTimeout(finishTimerRef.current);
      setSpinning(false);
      pendingNextStudentsRef.current = null;
      pendingSelectionMetaRef.current = null;
      if (Array.isArray(session.students)) setStudents(session.students);
      setSelectedCount(Number(session.selectedCount) || 0);
      setRecentWinners(Array.isArray(session.recentWinners) ? session.recentWinners : []);
      if (session._event === 'updated') {
        setWinner(null);
        setRotation(0);
        handledSpinIdRef.current = '';
      }
      if (session._event === 'hydrate' && session.lastSpin?.spinId) {
        const ls = session.lastSpin;
        const offsetMs = typeof session._serverOffsetMs === 'number' ? session._serverOffsetMs : 0;
        const serverEstimatedNow = Date.now() + offsetMs;
        const hostDur = Number(ls.durationMs) || 5500;
        const studentExtraMs = Number(ls.studentExtraDurationMs) || 2000;
        const effectiveDur = isHost ? hostDur : hostDur + studentExtraMs;
        const elapsed = Math.max(0, serverEstimatedNow - (Number(ls.spinStartedAt) || serverEstimatedNow));
        const remainingMs = Math.max(0, effectiveDur - elapsed);
        if (remainingMs > 120) {
          handledSpinIdRef.current = ls.spinId;
          // Hide the in-progress winner from Already Selected until moving to next
          const prevWinners = Array.isArray(session.recentWinners)
            ? session.recentWinners.filter((w) => String(w.studentId) !== String(ls.winner?.studentId))
            : [];
          setRecentWinners(prevWinners);
          setSelectedCount(Math.max(0, (Number(session.selectedCount) || 1) - 1));
          pendingSelectionMetaRef.current = {
            selectedCount: Number(session.selectedCount) || 0,
            recentWinners: Array.isArray(session.recentWinners) ? session.recentWinners : []
          };
          setSpinDurationMs(remainingMs);
          setSpinning(true);
          requestAnimationFrame(() => {
            requestAnimationFrame(() => setRotation(Number(ls.targetRotation) || 0));
          });
          finishTimerRef.current = setTimeout(() => {
            setSpinning(false);
            setWinner(ls.winner || null);
          }, remainingMs + 100);
        } else {
          setRotation(Number(ls.targetRotation) || 0);
          setWinner(ls.winner || null);
        }
      }
    }
  }, [session, isHost]);

  // Smoothly kick off GPU-accelerated CSS rotation using double rAF so browser commits start frame
  const startSmoothRotation = (targetRot, durMs, onDone) => {
    setSpinDurationMs(durMs);
    setSpinning(true);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        setRotation(Number(targetRot) || 0);
      });
    });
    if (finishTimerRef.current) clearTimeout(finishTimerRef.current);
    finishTimerRef.current = setTimeout(onDone, durMs + 70);
  };

  // Host actions
  const handleLaunchLive = async () => {
    if (!selectedBatchId || actionLoading) return;
    try {
      setActionLoading('launching');
      const { data } = await axios.post('/class-wheel/open', {
        batchId: selectedBatchId,
        clusterId: selectedClusterId
      });
      setStudents(data.students || []);
      setTotalInBatch(Number(data.totalInBatch) || 0);
      setSelectedCount(Number(data.selectedCount) || 0);
      setRecentWinners(data.recentWinners || []);
      setBatchName(data.batchName || '');
      setHostName(data.hostName || '');
      setIsLiveOpen(true);
      setWinner(null);
    } catch (err) {
      Swal.fire({ title: 'Unable to Launch', text: err.response?.data?.message || err.message, icon: 'error', customClass: { container: '!z-[10050]' } });
    } finally {
      setActionLoading('');
    }
  };

  const handleSpin = async () => {
    if (spinning || actionLoading || !selectedBatchId) return;
    // Commit previous winner into Already Selected & remove them from the wheel before starting next spin
    commitPendingSelection();
    setWinner(null);
    try {
      setActionLoading('spinning');
      const { data } = await axios.post('/class-wheel/spin', {
        batchId: selectedBatchId,
        clusterId: selectedClusterId,
        currentRotation: rotation,
        durationMs: 5500
      });
      setIsLiveOpen(true);
      handledSpinIdRef.current = data.spinId;
      setWinner(null);
      setStudents(data.students || []);
      setTotalInBatch(Number(data.totalInBatch) || 0);

      // Keep new winner hidden from Already Selected & Picked count until moving to next spin!
      pendingNextStudentsRef.current = Array.isArray(data.nextRemainingStudents) ? data.nextRemainingStudents : null;
      pendingSelectionMetaRef.current = {
        selectedCount: Number(data.selectedCount) || 0,
        recentWinners: Array.isArray(data.recentWinners) ? data.recentWinners : []
      };

      setActionLoading('');
      startSmoothRotation(data.targetRotation, data.durationMs || 5500, () => {
        setSpinning(false);
        setWinner(data.winner || null);
      });
    } catch (err) {
      setActionLoading('');
      Swal.fire({ title: 'Cannot Spin', text: err.response?.data?.message || err.message, icon: 'warning', customClass: { container: '!z-[10050]' } });
    }
  };

  const handleRemoveWinnerForNext = () => {
    if (pendingNextStudentsRef.current || pendingSelectionMetaRef.current) {
      commitPendingSelection();
    } else if (winner) {
      setStudents((prev) => prev.filter((s) => s.studentId !== winner.studentId));
    }
    setWinner(null);
  };

  const handleResetAll = async () => {
    if (!selectedBatchId || actionLoading) return;
    const confirm = await Swal.fire({
      title: 'Reset Spin Wheel?',
      text: 'This will add ALL students present today back into the wheel and clear the saved Viva selection list.',
      icon: 'question',
      showCancelButton: true,
      confirmButtonColor: '#6366f1',
      confirmButtonText: 'Yes, Reset All',
      customClass: { container: '!z-[10050]' },
      didOpen: () => {
        const c = Swal.getContainer();
        if (c) c.style.zIndex = '10050';
      }
    });
    if (!confirm.isConfirmed) return;

    try {
      setActionLoading('resetting');
      const { data } = await axios.post('/class-wheel/reset', {
        batchId: selectedBatchId,
        clusterId: selectedClusterId
      });
      if (finishTimerRef.current) clearTimeout(finishTimerRef.current);
      setSpinning(false);
      pendingNextStudentsRef.current = null;
      pendingSelectionMetaRef.current = null;
      handledSpinIdRef.current = '';
      setWinner(null);
      setRotation(0);
      setStudents(data.students || []);
      setTotalInBatch(Number(data.totalInBatch) || 0);
      setSelectedCount(0);
      setRecentWinners([]);
    } catch (err) {
      Swal.fire({ title: 'Reset Failed', text: err.response?.data?.message || err.message, icon: 'error', customClass: { container: '!z-[10050]' } });
    } finally {
      setActionLoading('');
    }
  };

  const handleCloseForEveryone = async () => {
    if (!isHost || actionLoading) return;
    if (isLiveOpen) {
      const confirm = await Swal.fire({
        title: 'Close Live Spin Wheel?',
        text: 'This will close the spin wheel overlay for all students in this batch.',
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#e11d48',
        confirmButtonText: 'Yes, Close Live',
        cancelButtonText: 'Cancel',
        customClass: { container: '!z-[10050]' },
        didOpen: () => {
          const c = Swal.getContainer();
          if (c) c.style.zIndex = '10050';
        }
      });
      if (!confirm.isConfirmed) return;
    }
    try {
      setActionLoading('closing');
      if (selectedBatchId && isLiveOpen) {
        await axios.post('/class-wheel/close', {
          batchId: selectedBatchId,
          clusterId: selectedClusterId
        });
      }
      setIsLiveOpen(false);
    } catch {
      // Close locally even if network flickers
    } finally {
      setActionLoading('');
      if (onCloseLocal) onCloseLocal();
    }
  };

  const wheelCount = students.length;
  const segAngle = wheelCount > 0 ? 360 / wheelCount : 360;
  const viewSize = 440;
  const center = viewSize / 2;
  const outerR = 206;
  const innerR = 186;

  const fontSize = useMemo(() => {
    if (wheelCount <= 8) return 15;
    if (wheelCount <= 16) return 12.5;
    if (wheelCount <= 28) return 10;
    if (wheelCount <= 42) return 8.2;
    return 6.8;
  }, [wheelCount]);

  if (!isOpen) return null;

  // Minimized floating pill for both Admin/Mentor (host) and Students
  if (minimized) {
    return (
      <div
        data-focus-safe="true"
        className="fixed bottom-5 right-5 z-[9996] flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-gradient-to-r from-indigo-600 via-purple-600 to-fuchsia-600 text-white font-black text-xs shadow-2xl border border-white/25"
      >
        <button
          type="button"
          onClick={() => setMinimized(false)}
          className="flex items-center gap-2 cursor-pointer"
          title="Expand Class Student Spin Wheel"
        >
          <Radio size={14} className={`text-rose-200 ${spinning ? 'animate-pulse' : ''}`} />
          <span className="max-w-[210px] truncate">
            {isHost ? 'Spin Wheel' : 'Live Viva Wheel'} •{' '}
            {spinning ? 'Spinning…' : winner ? `Picked: ${winner.name}` : `${wheelCount} Left`}
          </span>
          <Maximize2 size={13} className="shrink-0" />
        </button>
        {isHost && (
          <button
            type="button"
            onClick={handleCloseForEveryone}
            title="Close for Everyone"
            className="ml-1 w-6 h-6 rounded-full bg-white/15 hover:bg-rose-500/60 flex items-center justify-center cursor-pointer"
          >
            <X size={12} />
          </button>
        )}
      </div>
    );
  }

  const isMeSelected = Boolean(winner && currentUserId && String(winner.studentId) === String(currentUserId));

  return (
    <div
      data-focus-safe="true"
      data-focus-safe-modal="true"
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[9995] flex items-center justify-center bg-slate-950/85 backdrop-blur-md p-3 sm:p-5 overflow-y-auto"
      onClick={isHost ? undefined : undefined}
    >
      <div className="relative w-full max-w-5xl my-auto bg-gradient-to-br from-slate-900 via-indigo-950/95 to-slate-950 rounded-[2rem] border border-indigo-400/35 shadow-[0_30px_90px_-15px_rgba(0,0,0,0.9),0_0_55px_-18px_rgba(99,102,241,0.5)] p-4 sm:p-6 overflow-hidden">
        {/* Ambient glows */}
        <div className="pointer-events-none absolute -top-24 -left-24 w-72 h-72 rounded-full bg-indigo-500/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -right-24 w-72 h-72 rounded-full bg-fuchsia-500/20 blur-3xl" />

        {/* Header */}
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center shadow-lg shrink-0">
              <RotateCw size={22} className={`text-slate-950 ${spinning ? 'animate-spin' : ''}`} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-lg sm:text-xl font-black text-white tracking-tight truncate">
                  Class Student Spin Wheel
                </h2>
                <span className="px-2.5 py-0.5 rounded-full bg-indigo-500/25 border border-indigo-400/40 text-indigo-200 text-[10px] font-black uppercase tracking-wider">
                  Viva Selection
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-[10px] font-black uppercase tracking-wider">
                  Checked-In Only
                </span>
                {(isLiveOpen || !isHost) && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-500/25 border border-rose-400/50 text-rose-200 text-[10px] font-black uppercase animate-pulse">
                    <Radio size={10} /> LIVE
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-300/85 truncate mt-0.5">
                {batchName || 'Select a batch'} • Hosted by <span className="font-bold text-amber-300">{hostName || (isHost ? 'You' : 'Mentor/Admin')}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 text-[11px] font-black">
              <Users size={13} /> {wheelCount} Left
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-400/35 text-amber-300 text-[11px] font-black">
              <CheckCircle2 size={13} /> {selectedCount}/{totalInBatch} Picked
            </span>
            <button
              type="button"
              onClick={() => setMinimized(true)}
              title="Minimize Spin Wheel"
              className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-slate-200 flex items-center justify-center cursor-pointer"
            >
              <Minimize2 size={15} />
            </button>
            {isHost && (
              <button
                type="button"
                onClick={handleCloseForEveryone}
                title="Close for Everyone"
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-rose-500/40 text-slate-200 flex items-center justify-center cursor-pointer"
              >
                <X size={16} />
              </button>
            )}
          </div>
        </div>

        {/* Main Split Layout */}
        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
          {/* Left: Big 3D Wheel Stage */}
          <div className="lg:col-span-7 flex flex-col items-center">
            <div className="relative w-full max-w-[430px] aspect-square flex items-center justify-center">
              {/* Top Pointer Arrow */}
              <div className={`absolute -top-2 left-1/2 -translate-x-1/2 z-30 ${spinning ? 'animate-bounce' : ''}`}>
                <svg width="42" height="42" viewBox="0 0 46 46" style={{ filter: 'drop-shadow(0 6px 10px rgba(0,0,0,0.8))' }}>
                  <path d="M23 41 L7 8 H39 Z" fill="#FBBF24" stroke="#FFFBEB" strokeWidth="2.5" strokeLinejoin="round" />
                  <circle cx="23" cy="14" r="4.8" fill="#FEF08A" stroke="#78350F" strokeWidth="1.6" />
                </svg>
              </div>

              {wheelCount === 0 ? (
                <div className="w-[85%] h-[85%] rounded-full border-4 border-dashed border-amber-400/50 bg-slate-900/70 flex flex-col items-center justify-center text-center p-6">
                  <Sparkles size={40} className="text-amber-400 mb-3" />
                  <p className="text-lg font-black text-white">
                    {totalInBatch === 0 ? 'No Students Checked In Today' : 'All Checked-In Students Picked!'}
                  </p>
                  <p className="text-xs text-slate-300 mt-1">
                    {totalInBatch === 0
                      ? 'Only students currently checked in today appear in the wheel.'
                      : isHost
                        ? 'Click "Reset All" to add all checked-in students back into the wheel.'
                        : 'Waiting for host to reset the wheel.'}
                  </p>
                </div>
              ) : (
                <svg viewBox={`0 0 ${viewSize} ${viewSize}`} className="w-full h-full overflow-visible">
                  <defs>
                    <linearGradient id="cw-bezel" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#FEF9C3" />
                      <stop offset="30%" stopColor="#F59E0B" />
                      <stop offset="70%" stopColor="#78350F" />
                      <stop offset="100%" stopColor="#FBBF24" />
                    </linearGradient>
                    <radialGradient id="cw-hub" cx="35%" cy="28%" r="72%">
                      <stop offset="0%" stopColor="#FFFBEB" />
                      <stop offset="40%" stopColor="#FBBF24" />
                      <stop offset="100%" stopColor="#78350F" />
                    </radialGradient>
                  </defs>

                  <circle cx={center} cy={center} r={outerR + 5} fill="url(#cw-bezel)" stroke="#FFFBEB" strokeWidth="2" />
                  <circle cx={center} cy={center} r={innerR + 2} fill="#0F172A" />

                  <g
                    style={{
                      transformOrigin: `${center}px ${center}px`,
                      transform: `rotate(${rotation}deg) translateZ(0)`,
                      transitionProperty: 'transform',
                      transitionDuration: spinning ? `${spinDurationMs}ms` : '0ms',
                      transitionTimingFunction: isHost
                        ? 'cubic-bezier(0.12, 0.72, 0.08, 1)'
                        : 'cubic-bezier(0.08, 0.78, 0.06, 1)',
                      willChange: spinning ? 'transform' : 'auto',
                      backfaceVisibility: 'hidden'
                    }}
                  >
                    {students.map((st, i) => {
                      const pal = SLICE_PALETTE[i % SLICE_PALETTE.length];
                      const startAngle = (i * segAngle - 90) * (Math.PI / 180);
                      const endAngle = ((i + 1) * segAngle - 90) * (Math.PI / 180);
                      const midDeg = i * segAngle + segAngle / 2;
                      const midRad = (midDeg - 90) * (Math.PI / 180);
                      const tx = center + innerR * 0.62 * Math.cos(midRad);
                      const ty = center + innerR * 0.62 * Math.sin(midRad);
                      const normMid = ((midDeg % 360) + 360) % 360;
                      const textRot = normMid > 90 && normMid < 270 ? midDeg + 180 : midDeg;

                      if (wheelCount === 1) {
                        return (
                          <g key={st.studentId}>
                            <circle cx={center} cy={center} r={innerR} fill={pal.fill} stroke="#FEF08A" strokeWidth="2" />
                            <text
                              x={center}
                              y={center - 72}
                              fill="#FFFFFF"
                              fontSize="16"
                              fontWeight="900"
                              textAnchor="middle"
                              dominantBaseline="central"
                            >
                              {formatSliceLabel(st, 1)}
                            </text>
                          </g>
                        );
                      }

                      const x1 = center + innerR * Math.cos(startAngle);
                      const y1 = center + innerR * Math.sin(startAngle);
                      const x2 = center + innerR * Math.cos(endAngle);
                      const y2 = center + innerR * Math.sin(endAngle);
                      const largeArc = segAngle > 180 ? 1 : 0;

                      return (
                        <g key={st.studentId}>
                          <path
                            d={`M${center},${center} L${x1},${y1} A${innerR},${innerR} 0 ${largeArc},1 ${x2},${y2} Z`}
                            fill={pal.fill}
                            stroke="rgba(255,255,255,0.45)"
                            strokeWidth={wheelCount > 36 ? '0.8' : '1.4'}
                          />
                          <g transform={`translate(${tx}, ${ty}) rotate(${textRot - 90})`}>
                            <text
                              x="0"
                              y="0"
                              fill="#FFFFFF"
                              fontSize={fontSize}
                              fontWeight="800"
                              textAnchor="middle"
                              dominantBaseline="central"
                              style={{ paintOrder: 'stroke', stroke: 'rgba(15,23,42,0.72)', strokeWidth: 2.5 }}
                            >
                              {formatSliceLabel(st, wheelCount)}
                            </text>
                          </g>
                        </g>
                      );
                    })}
                  </g>

                  {/* Center Hub */}
                  <g onClick={isHost ? handleSpin : undefined} style={{ cursor: isHost && !spinning && wheelCount > 0 ? 'pointer' : 'default' }}>
                    <circle cx={center} cy={center + 4} r="38" fill="rgba(0,0,0,0.5)" />
                    <circle cx={center} cy={center} r="36" fill="url(#cw-hub)" stroke="#FFFBEB" strokeWidth="2.5" />
                    <circle cx={center} cy={center} r="27" fill="#0F172A" stroke="#FDE047" strokeWidth="2" />
                    <text x={center} y={center + 1} fill="#FDE047" fontSize="12" fontWeight="900" textAnchor="middle" dominantBaseline="central" style={{ letterSpacing: '0.08em' }}>
                      {spinning ? '•••' : isHost ? 'SPIN' : 'LIVE'}
                    </text>
                  </g>
                </svg>
              )}
            </div>
          </div>

          {/* Right: Winner Spotlight, Host Controls & History */}
          <div className="lg:col-span-5 flex flex-col gap-3.5">
            {/* Winner Announcement */}
            {winner && (
              <div className={`rounded-2xl p-4 border text-center transition-all ${
                isMeSelected
                  ? 'bg-gradient-to-br from-amber-500/30 via-yellow-500/20 to-orange-500/30 border-amber-300 shadow-[0_0_30px_-5px_rgba(251,191,36,0.65)]'
                  : 'bg-gradient-to-br from-emerald-500/20 to-indigo-500/20 border-emerald-400/50'
              }`}>
                <p className={`text-[10px] font-black uppercase tracking-widest inline-flex items-center gap-1 ${
                  isMeSelected ? 'text-yellow-300' : 'text-emerald-300'
                }`}>
                  <Sparkles size={13} />
                  {isMeSelected ? 'YOU WERE SELECTED FOR VIVA!' : 'SELECTED FOR VIVA'}
                </p>
                <p className="text-2xl font-black text-white mt-1 leading-tight">{winner.name}</p>
                <p className="text-xs font-mono text-amber-200/90 mt-0.5">
                  {winner.rollNumber || 'Student'}{winner.clusterName ? ` • ${winner.clusterName}` : ''}
                </p>
                <p className="text-[10px] text-slate-300 mt-1.5">
                  Saved &amp; removed from the wheel until Reset.
                </p>
              </div>
            )}

            {/* Status Banner for Students */}
            {!isHost && !winner && (
              <div className="rounded-2xl bg-white/5 border border-white/10 p-4 text-center">
                <Clock size={22} className={`mx-auto mb-1.5 ${spinning ? 'text-amber-400 animate-spin' : 'text-indigo-300'}`} />
                <p className="text-sm font-extrabold text-white">
                  {spinning ? 'Spinning live across your batch...' : 'Waiting for host to spin the wheel...'}
                </p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Watch live — the selected student will be highlighted here!
                </p>
              </div>
            )}

            {/* Host Controls */}
            {isHost && (
              <div className="rounded-2xl bg-white/5 border border-white/10 p-3.5 space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Batch</label>
                    <select
                      value={selectedBatchId}
                      onChange={(e) => { setSelectedBatchId(e.target.value); setSelectedClusterId('all'); }}
                      disabled={spinning}
                      className="w-full rounded-xl bg-slate-900 border border-slate-700 text-white text-xs px-2.5 py-2 font-semibold"
                    >
                      {availableBatches.map((b) => (
                        <option key={b._id} value={b._id}>{b.batchName}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Cluster</label>
                    <select
                      value={selectedClusterId}
                      onChange={(e) => setSelectedClusterId(e.target.value)}
                      disabled={spinning}
                      className="w-full rounded-xl bg-slate-900 border border-slate-700 text-white text-xs px-2.5 py-2 font-semibold"
                    >
                      <option value="all">All Clusters</option>
                      {clusters.map((c) => (
                        <option key={c._id} value={c._id}>{c.name}</option>
                      ))}
                    </select>
                  </div>
                </div>

                {!isLiveOpen ? (
                  <button
                    type="button"
                    onClick={handleLaunchLive}
                    disabled={loading || Boolean(actionLoading) || !selectedBatchId}
                    className="w-full py-3 rounded-xl bg-gradient-to-r from-indigo-500 via-purple-500 to-fuchsia-500 text-white font-black text-sm shadow-lg hover:brightness-110 transition-all cursor-pointer disabled:opacity-50 inline-flex items-center justify-center gap-2"
                  >
                    {(loading || actionLoading === 'launching') && <Loader2 size={16} className="animate-spin" />}
                    {actionLoading === 'launching' ? 'Launching to Students...' : loading ? 'Loading Checked-In Students...' : 'Launch Live to All Students'}
                  </button>
                ) : (
                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={winner ? () => { handleRemoveWinnerForNext(); setTimeout(handleSpin, 80); } : handleSpin}
                      disabled={spinning || Boolean(actionLoading) || wheelCount === 0}
                      className="w-full py-3 rounded-xl bg-gradient-to-r from-amber-400 via-yellow-300 to-orange-500 text-slate-950 font-black text-sm shadow-lg hover:brightness-105 transition-all cursor-pointer disabled:opacity-50 inline-flex items-center justify-center gap-2"
                    >
                      {(spinning || actionLoading === 'spinning') && <Loader2 size={16} className="animate-spin" />}
                      {actionLoading === 'spinning' ? 'Selecting Winner...' : spinning ? 'Spinning Live...' : winner ? 'Remove Winner & Spin Next' : 'SPIN WHEEL LIVE'}
                    </button>
                    {winner && !spinning && !actionLoading && (
                      <button
                        type="button"
                        onClick={handleRemoveWinnerForNext}
                        className="w-full py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs cursor-pointer"
                      >
                        Remove Winner From Wheel
                      </button>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleResetAll}
                    disabled={spinning || loading || Boolean(actionLoading)}
                    className="py-2 rounded-xl bg-indigo-500/20 hover:bg-indigo-500/35 border border-indigo-400/40 text-indigo-200 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {actionLoading === 'resetting' ? <Loader2 size={13} className="animate-spin" /> : <RefreshCcw size={13} />}
                    {actionLoading === 'resetting' ? 'Resetting...' : 'Reset All'}
                  </button>
                  <button
                    type="button"
                    onClick={handleCloseForEveryone}
                    disabled={spinning || Boolean(actionLoading)}
                    className="py-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/40 text-rose-200 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {actionLoading === 'closing' ? <Loader2 size={13} className="animate-spin" /> : <X size={13} />}
                    {actionLoading === 'closing' ? 'Closing...' : 'Close Live'}
                  </button>
                </div>
              </div>
            )}

            {/* Saved Selected Students History */}
            <div className="rounded-2xl bg-slate-900/70 border border-slate-700/60 p-3.5 max-h-48 overflow-y-auto">
              <p className="text-[10px] font-black uppercase tracking-wider text-slate-400 flex items-center gap-1.5 mb-2">
                <History size={12} className="text-amber-400" />
                Already Selected ({recentWinners.length})
              </p>
              {recentWinners.length === 0 ? (
                <p className="text-[11px] text-slate-500">No students selected yet.</p>
              ) : (
                <div className="space-y-1.5">
                  {recentWinners.map((rw, idx) => (
                    <div
                      key={`${rw.studentId}-${idx}`}
                      className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white/5 text-xs"
                    >
                      <span className="font-bold text-white truncate">
                        {idx + 1}. {rw.name}
                      </span>
                      <span className="font-mono text-[10px] text-slate-400 shrink-0">{rw.rollNumber || ''}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ClassStudentSpinWheelModal;
