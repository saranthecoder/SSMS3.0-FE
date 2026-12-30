import { useState, useEffect, useCallback } from 'react';
import { useLocation, useNavigate, useOutletContext } from 'react-router-dom';
import axios from 'axios';
import Swal from 'sweetalert2';
import {
  Smartphone, QrCode, CheckCircle2, Clock,
  AlertTriangle, ShieldCheck, XCircle, Loader2, History, ArrowRight, Lock,
  Sparkles, RefreshCw, Utensils, Eye
} from 'lucide-react';
import Loader from '../../components/Loader';
import { useAuth } from '../../context/AuthContext';
import { buildMobileCycleEntries } from '../../utils/mobileCollectionTimeline';
import { resolveActiveSpecialDay } from '../../utils/taskFormatter';

const STATUS_DISPLAY = {
  deposited: {
    label: 'Deposited (Verified at Front Bench)',
    color: 'emerald',
    desc: 'Physical mobile submission confirmed by Mentor/Admin. Daily On-Site attendance continues uninterrupted.',
    icon: CheckCircle2
  },
  released_for_break: {
    label: 'Mobile Released for Lunch / Break (Re-Deposit Required)',
    color: 'sky',
    desc: 'Your mobile was released for lunch/break. Scan today\'s QR code again when returning and drop your phone at the front bench (your morning On-Site workload continues — no duplicate check-in needed).',
    icon: Utensils
  },
  awaiting_deposit: {
    label: 'Awaiting Deposit',
    color: 'amber',
    desc: 'QR code scanned! Please physically submit your mobile at the front bench and wait for Mentor/Admin confirmation before checking in.',
    icon: Clock
  },
  not_brought_pending: {
    label: 'Mobile Not Brought — Awaiting Admin Approval',
    color: 'rose',
    desc: 'Your request is pending review. An Admin must approve your exemption before you can check in.',
    icon: AlertTriangle
  },
  not_brought_approved: {
    label: 'Mobile Not Brought — Approved by Admin',
    color: 'sky',
    desc: 'Admin approved your exception for today. Daily On-Site check-in is enabled.',
    icon: ShieldCheck
  },
  not_brought_rejected: {
    label: 'Mobile Not Brought — Rejected by Admin',
    color: 'rose',
    desc: 'Your exemption was rejected by Admin. You must scan today\'s QR and physically deposit your mobile.',
    icon: XCircle
  },
  not_submitted: {
    label: 'Pending Scan / Deposit',
    color: 'slate',
    desc: 'Scan today\'s classroom QR code using Google Lens on your phone, enter your Roll Number, and hand over your mobile at the front bench.',
    icon: QrCode
  }
};

const formatIST = (iso) => {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
  } catch {
    return '—';
  }
};

const StudentMobileCollection = ({ standaloneScan = false }) => {
  const { user, socket } = useAuth();
  const outletCtx = useOutletContext() || {};
  const { syncAttendanceSession } = outletCtx;
  const location = useLocation();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(!standaloneScan);
  const [refreshingStatus, setRefreshingStatus] = useState(false);
  const [cancellingNotBrought, setCancellingNotBrought] = useState(false);
  const [statusData, setStatusData] = useState(null);
  const [submittingScan, setSubmittingScan] = useState(false);
  const [deviceTagInput, setDeviceTagInput] = useState('');
  const [historyStartDate, setHistoryStartDate] = useState('');
  const [historyEndDate, setHistoryEndDate] = useState('');
  const [auditModalRecord, setAuditModalRecord] = useState(null);

  // Google Lens / standalone Roll-Number QR states
  const [lensToken, setLensToken] = useState('');
  const [lensInfoLoading, setLensInfoLoading] = useState(standaloneScan);
  const [lensSessionInfo, setLensSessionInfo] = useState(null);
  const [lensInfoError, setLensInfoError] = useState('');
  const [rollNumberInput, setRollNumberInput] = useState(() => (user?.rollNumber || '').toUpperCase());
  const [lensResult, setLensResult] = useState(null);

  const fetchMyStatus = useCallback(async (overrideRange = null, silent = true) => {
    if (standaloneScan || !user?._id) {
      setLoading(false);
      return;
    }
    try {
      if (!silent) setRefreshingStatus(true);
      const sDate = overrideRange ? overrideRange.startDate : historyStartDate;
      const eDate = overrideRange ? overrideRange.endDate : historyEndDate;
      const { data } = await axios.get('/mobile-collection/my-status', {
        params: {
          startDate: sDate || undefined,
          endDate: eDate || undefined
        }
      });
      setStatusData(data);
    } catch (err) {
      console.error('Failed to load mobile collection status:', err);
    } finally {
      setRefreshingStatus(false);
      setLoading(false);
    }
  }, [standaloneScan, user?._id, historyStartDate, historyEndDate]);

  useEffect(() => {
    fetchMyStatus();
  }, [fetchMyStatus]);

  useEffect(() => {
    if (user?.rollNumber && !rollNumberInput) {
      setRollNumberInput(String(user.rollNumber).toUpperCase());
    }
  }, [user?.rollNumber, rollNumberInput]);

  // Google Lens standalone landing: inspect ?t=... token cleanly without requiring login
  useEffect(() => {
    if (!standaloneScan) return;
    const params = new URLSearchParams(location.search);
    const tokenParam = params.get('t') || params.get('token') || '';
    setLensToken(tokenParam);

    if (!tokenParam) {
      setLensInfoLoading(false);
      setLensInfoError('No QR token found in this link. Please scan the live Daily Mobile Collection QR using Google Lens.');
      return;
    }

    let cancelled = false;
    setLensInfoLoading(true);
    setLensInfoError('');
    axios.get('/mobile-collection/qr-info', { params: { t: tokenParam } })
      .then(({ data }) => {
        if (!cancelled) {
          setLensSessionInfo(data);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setLensSessionInfo(null);
          setLensInfoError(err.response?.data?.message || 'This dynamic QR code has expired or is invalid. Scan the refreshed QR on the screen.');
        }
      })
      .finally(() => {
        if (!cancelled) setLensInfoLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [standaloneScan, location.search]);

  // Socket real-time updates when Mentor confirms deposit or Admin approves Not Brought
  useEffect(() => {
    if (!socket || !user?._id || standaloneScan) return;
    const handleUpdate = () => {
      fetchMyStatus();
      if (syncAttendanceSession) syncAttendanceSession();
    };
    socket.on('mobile-collection-updated', handleUpdate);
    return () => {
      socket.off('mobile-collection-updated', handleUpdate);
    };
  }, [socket, user?._id, standaloneScan, fetchMyStatus, syncAttendanceSession]);

  const handleLensRollSubmit = async (e) => {
    e.preventDefault();
    const cleanRoll = rollNumberInput.trim().toUpperCase();
    if (!cleanRoll || cleanRoll.length < 2) {
      Swal.fire({
        icon: 'warning',
        title: 'Roll Number Required',
        text: 'Please enter your valid Roll Number before submitting.'
      });
      return;
    }
    if (!lensToken) {
      Swal.fire({
        icon: 'error',
        title: 'Missing QR Code',
        text: 'Please scan the live QR code with Google Lens first.'
      });
      return;
    }

    try {
      setSubmittingScan(true);
      const { data } = await axios.post('/mobile-collection/scan-by-roll', {
        token: lensToken,
        rollNumber: cleanRoll,
        deviceTag: deviceTagInput.trim() || undefined
      });
      setLensResult({
        type: 'success',
        message: data?.message || 'QR verified! Status set to Awaiting Deposit.',
        record: data?.record || null,
        student: data?.student || { rollNumber: cleanRoll }
      });
    } catch (err) {
      const status = err.response?.status;
      const errData = err.response?.data || {};
      if (status === 409 && errData.record) {
        setLensResult({
          type: 'already',
          message: errData.message,
          record: errData.record,
          student: errData.student || { rollNumber: cleanRoll }
        });
      } else {
        Swal.fire({
          icon: 'error',
          title: 'Submission Failed',
          text: errData.message || 'Unable to submit roll number. Please try scanning the latest QR again.'
        });
      }
    } finally {
      setSubmittingScan(false);
    }
  };

  const handleCancelNotBrought = async () => {
    if (cancellingNotBrought) return;
    setCancellingNotBrought(true);
    try {
      await axios.delete('/mobile-collection/not-brought/cancel');
      await fetchMyStatus(undefined, true);
      if (syncAttendanceSession) await syncAttendanceSession();
      Swal.fire({
        toast: true,
        position: 'top-end',
        icon: 'success',
        title: 'Request cancelled. You can scan QR now.',
        showConfirmButton: false,
        timer: 2200
      });
    } catch (err) {
      Swal.fire({
        icon: 'error',
        title: 'Cancel Failed',
        text: err.response?.data?.message || 'Unable to cancel pending request.'
      });
    } finally {
      setCancellingNotBrought(false);
    }
  };

  if (standaloneScan) {
    const resRec = lensResult?.record;
    const resMeta = STATUS_DISPLAY[resRec?.status || 'awaiting_deposit'] || STATUS_DISPLAY.awaiting_deposit;
    const ResIcon = resMeta.icon;

    return (
      <div className="min-h-screen bg-slate-950 text-white p-4 sm:p-6 flex items-center justify-center">
        <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-3xl p-6 space-y-5 shadow-2xl">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shadow-lg shrink-0">
              <Smartphone size={24} />
            </div>
            <div>
              <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[10px] font-black uppercase tracking-wider">
                SRMS27 • Daily Mobile Collection
              </span>
              <h1 className="text-xl font-black text-white mt-0.5">Front-Bench Check-In</h1>
            </div>
          </div>

          {lensInfoLoading ? (
            <div className="py-10 flex flex-col items-center justify-center gap-3 text-slate-300 text-xs">
              <Loader2 size={28} className="animate-spin text-emerald-400" />
              <span>Verifying live classroom QR code...</span>
            </div>
          ) : lensInfoError ? (
            <div className="rounded-2xl bg-rose-500/15 border border-rose-500/30 p-4 space-y-2 text-rose-200">
              <div className="flex items-center gap-2 font-black text-sm">
                <XCircle size={18} className="text-rose-400 shrink-0" />
                QR Expired or Invalid
              </div>
              <p className="text-xs leading-relaxed opacity-90">{lensInfoError}</p>
              <p className="text-[11px] text-rose-300/80 pt-1">
                Point Google Lens / Phone Camera at the current live QR on the classroom screen and tap the new link.
              </p>
            </div>
          ) : lensResult ? (
            <div className="rounded-2xl bg-emerald-500/15 border border-emerald-500/35 p-5 space-y-4">
              <div className="flex items-start gap-3">
                <div className="p-2.5 rounded-xl bg-emerald-500/25 text-emerald-300 shrink-0">
                  <ResIcon size={22} />
                </div>
                <div>
                  <span className="text-[10px] font-black uppercase tracking-wider text-emerald-300">
                    {lensResult.type === 'already' ? 'Current Daily Status' : 'Submitted Successfully'}
                  </span>
                  <h2 className="text-lg font-black text-white">{resMeta.label}</h2>
                  <p className="text-xs text-slate-200 mt-1 leading-relaxed">{lensResult.message}</p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-3 border-t border-emerald-400/20 text-xs">
                <div className="rounded-xl bg-black/25 p-2.5">
                  <span className="text-[10px] text-slate-400 uppercase block">Student</span>
                  <strong className="text-white">{lensResult.student?.name || 'Student'}</strong>
                </div>
                <div className="rounded-xl bg-black/25 p-2.5">
                  <span className="text-[10px] text-slate-400 uppercase block">Roll Number</span>
                  <strong className="font-mono text-emerald-300">{lensResult.student?.rollNumber}</strong>
                </div>
                {resRec?.scannedAt && (
                  <div className="rounded-xl bg-black/25 p-2.5 col-span-2">
                    <span className="text-[10px] text-slate-400 uppercase block">Scanned Timestamp</span>
                    <strong className="font-mono text-white">{formatIST(resRec.scannedAt)}</strong>
                  </div>
                )}
              </div>

              {resRec?.status === 'awaiting_deposit' && (
                <div className="rounded-xl bg-amber-500/15 border border-amber-400/30 p-3 text-xs text-amber-200 font-semibold">
                  Next step: Leave your mobile phone at the front bench. Once Mentor/Admin confirms it, your laptop SRMS27 Check-In will unlock.
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  setLensResult(null);
                  setRollNumberInput('');
                }}
                className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 cursor-pointer"
              >
                Submit Another Student Roll Number
              </button>
            </div>
          ) : (
            <form onSubmit={handleLensRollSubmit} className="space-y-4">
              {lensSessionInfo && (
                <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/30 p-3.5 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-black text-emerald-300">{lensSessionInfo.batchName}</p>
                    <p className="text-[11px] text-slate-300 font-mono">
                      {lensSessionInfo.dateStr} • Session {lensSessionInfo.sessionCode}
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-black uppercase">
                    Live QR
                  </span>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-200 mb-1.5">
                  Enter Your Roll Number *
                </label>
                <input
                  type="text"
                  value={rollNumberInput}
                  onChange={(e) => setRollNumberInput(e.target.value.toUpperCase())}
                  placeholder="e.g., 24HR1A0528"
                  autoFocus
                  required
                  className="w-full px-4 py-3.5 rounded-2xl bg-slate-950 border-2 border-slate-700 focus:border-emerald-500 text-base font-mono font-bold text-white uppercase tracking-wider focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1.5">
                  Phone Description / Note (Optional)
                </label>
                <input
                  type="text"
                  value={deviceTagInput}
                  onChange={(e) => setDeviceTagInput(e.target.value)}
                  placeholder="e.g., Black Samsung / Blue Case"
                  className="w-full px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-700 focus:border-emerald-500 text-xs text-white focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={submittingScan || !rollNumberInput.trim()}
                className="w-full py-3.5 px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-sm flex items-center justify-center gap-2 shadow-lg shadow-emerald-600/30 cursor-pointer disabled:opacity-50"
              >
                {submittingScan ? <Loader2 size={18} className="animate-spin" /> : <CheckCircle2 size={18} />}
                Submit Roll Number
              </button>

              <p className="text-[11px] text-slate-400 text-center leading-relaxed">
                Submitting marks status as <strong className="text-amber-300">Awaiting Deposit</strong>. Physical handover to Mentor/Admin at the front bench is required to enable Check-In.
              </p>
            </form>
          )}

          <div className="pt-3 border-t border-slate-800 flex items-center justify-between text-[11px] text-slate-400">
            <span>Didn&apos;t bring a mobile today?</span>
            <button
              type="button"
              onClick={() => navigate(user ? '/student/mobile-collection' : '/login')}
              className="text-indigo-400 hover:text-indigo-300 font-bold flex items-center gap-1 cursor-pointer"
            >
              {user ? 'Open Portal' : 'Login on Laptop'} <ArrowRight size={12} />
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (loading) {
    return <Loader />;
  }

  const record = statusData?.record;
  const restriction = statusData?.restriction || {};
  const effectiveStatus = record?.status || 'not_submitted';
  const meta = STATUS_DISPLAY[effectiveStatus] || STATUS_DISPLAY.not_submitted;
  const StatusIcon = meta.icon;
  const activeSpecial = resolveActiveSpecialDay(
    statusData ? { ...statusData, specialDateStr: statusData.dateStr } : null
  );
  const isFestivalToday = activeSpecial.isFestival;
  const isSundayToday = activeSpecial.isSpecial;
  const isWfhOnlyToday = statusData?.accessType === 'wfh' || isSundayToday;
  const isInitialCleared = Boolean(
    record?.initialCheckInGranted ||
    (record?.depositCount || 0) >= 1 ||
    effectiveStatus === 'deposited' ||
    effectiveStatus === 'not_brought_approved'
  );
  const isCleared = isInitialCleared;
  const isRedepositRound = effectiveStatus === 'released_for_break' || (effectiveStatus === 'awaiting_deposit' && (record?.depositCount || 0) >= 1);

  const colorClasses = {
    emerald: 'bg-emerald-500/15 border-emerald-500/35 text-emerald-700 dark:text-emerald-300',
    amber: 'bg-amber-500/15 border-amber-500/35 text-amber-700 dark:text-amber-300',
    rose: 'bg-rose-500/15 border-rose-500/35 text-rose-700 dark:text-rose-300',
    sky: 'bg-sky-500/15 border-sky-500/35 text-sky-700 dark:text-sky-300',
    slate: 'bg-slate-500/10 border-slate-300/60 dark:border-slate-700 text-slate-700 dark:text-slate-200'
  }[meta.color];

  return (
    <div className={`${standaloneScan ? 'min-h-screen bg-slate-950 text-white p-4 sm:p-8 flex items-center justify-center' : 'space-y-6 animate-fadeIn'}`}>
      <div className={`${standaloneScan ? 'max-w-lg w-full bg-slate-900 border border-slate-800 rounded-3xl p-6 space-y-5 shadow-2xl' : 'space-y-6'}`}>
        {/* Header */}
        <div className={`${standaloneScan ? '' : 'glass-panel rounded-3xl p-5 sm:p-6 border border-slate-200/70 dark:border-white/10'} flex flex-col sm:flex-row sm:items-center justify-between gap-4`}>
          <div className="flex items-start gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shadow-lg shrink-0">
              <Smartphone size={24} />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className={`text-xl sm:text-2xl font-black tracking-tight ${standaloneScan ? 'text-white' : 'text-slate-900 dark:text-white'}`}>
                  Daily Mobile Collection
                </h1>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black uppercase tracking-wider bg-emerald-500/15 text-emerald-500 border border-emerald-500/30">
                  {statusData?.dateStr || 'Today'} IST
                </span>
              </div>
              <p className={`text-xs sm:text-sm mt-1 ${standaloneScan ? 'text-slate-300' : 'text-slate-600 dark:text-slate-300'}`}>
                {statusData?.batch?.batchName ? `${statusData.batch.batchName} • ` : ''}Scan today&apos;s classroom QR using Google Lens on your phone, submit your Roll Number, and hand over your mobile at the front bench.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {standaloneScan && (
              <button
                type="button"
                onClick={() => navigate('/student')}
                className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer"
              >
                Dashboard <ArrowRight size={14} />
              </button>
            )}
            <button
              type="button"
              onClick={() => fetchMyStatus(null, false)}
              disabled={refreshingStatus}
              className="px-3 py-2 rounded-xl bg-white/10 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw size={14} className={refreshingStatus ? 'animate-spin' : ''} /> {refreshingStatus ? 'Refreshing...' : 'Refresh'}
            </button>
          </div>
        </div>

        {/* Today's Live Status Banner */}
        {isWfhOnlyToday ? (
          <div className={`rounded-3xl p-5 sm:p-6 border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            isFestivalToday
              ? 'festival-shine-card bg-gradient-to-r from-purple-50 via-fuchsia-50 to-amber-50 dark:from-purple-950/60 dark:via-slate-900 dark:to-amber-950/40 border-amber-300/80 dark:border-purple-400/50 text-purple-900 dark:text-amber-200'
              : isSundayToday
                ? 'sunday-shine-card bg-gradient-to-r from-amber-50 via-yellow-50 to-orange-50 dark:from-amber-950/45 dark:via-slate-900 dark:to-orange-950/35 border-amber-300/80 dark:border-amber-500/45 text-amber-900 dark:text-amber-200'
                : 'bg-sky-500/15 border-sky-500/35 text-sky-700 dark:text-sky-300'
          }`}>
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-2xl bg-white/60 dark:bg-black/25 shrink-0">
                <ShieldCheck size={22} />
              </div>
              <div>
                <p className="text-[11px] font-black uppercase tracking-wider opacity-80">
                  {isSundayToday ? 'Sunday Special • WFH Only' : 'WFH Schedule Today'}
                </p>
                <h2 className="text-lg font-black">
                  {isSundayToday ? 'No Mobile Submission Required on Sundays' : 'No Mobile Deposit Required for WFH'}
                </h2>
                <p className="text-xs opacity-90 mt-0.5 leading-relaxed">
                  {isSundayToday
                    ? 'Sundays run in WFH mode only (no On-Site session). You do not need to scan or submit your mobile today.'
                    : 'Daily front-bench mobile submission is required only for initial On-Site check-in access. You can check in directly for WFH on your dashboard.'}
                </p>
              </div>
            </div>
          </div>
        ) : (
        <div className={`rounded-3xl p-5 sm:p-6 border ${colorClasses} space-y-3`}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-2xl bg-white/60 dark:bg-black/25 shrink-0">
                <StatusIcon size={22} />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-[11px] font-black uppercase tracking-wider opacity-80">Today&apos;s Mobile Status</p>
                  {record?.depositCount > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-white/60 dark:bg-black/30 text-[10px] font-black">
                      {isRedepositRound && effectiveStatus === 'awaiting_deposit'
                        ? `Re-Deposit Round #${record.depositCount + 1}`
                        : `Completed Rounds: ${record.depositCount}`}
                    </span>
                  )}
                </div>
                <h2 className="text-lg font-black">{meta.label}</h2>
                <p className="text-xs opacity-90 mt-0.5 leading-relaxed">{meta.desc}</p>
              </div>
            </div>

            <div className="shrink-0 flex items-center gap-2">
              {isCleared ? (
                <span className="px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-black flex items-center gap-1.5 shadow-sm">
                  <Sparkles size={14} /> {effectiveStatus === 'released_for_break' || (effectiveStatus === 'awaiting_deposit' && isInitialCleared) ? 'Morning Check-In Active' : 'Check-In Enabled'}
                </span>
              ) : restriction?.enforced ? (
                <span className="px-3.5 py-2 rounded-xl bg-rose-600 text-white text-xs font-black flex items-center gap-1.5 shadow-sm">
                  <Lock size={14} /> Check-In Locked
                </span>
              ) : null}
            </div>
          </div>

          {record && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-3 border-t border-current/15 text-xs">
                <div className="rounded-xl bg-white/50 dark:bg-black/20 px-3 py-2">
                  <span className="text-[10px] uppercase font-bold opacity-70 block">Latest QR Scan</span>
                  <strong className="font-mono">{formatIST(record.scannedAt)}</strong>
                </div>
                <div className="rounded-xl bg-white/50 dark:bg-black/20 px-3 py-2">
                  <span className="text-[10px] uppercase font-bold opacity-70 block">
                    {record.confirmedAt ? 'Latest Deposit Confirmed' : 'Admin Review At'}
                  </span>
                  <strong className="font-mono">
                    {record.confirmedAt ? formatIST(record.confirmedAt) : formatIST(record.adminReviewedAt)}
                  </strong>
                </div>
                <div className="rounded-xl bg-white/50 dark:bg-black/20 px-3 py-2">
                  <span className="text-[10px] uppercase font-bold opacity-70 block">Verified By / Slot</span>
                  <strong>
                    {record.confirmedBy?.name || record.adminReviewedBy?.name || 'Pending Staff'}
                    {record.deviceTag ? ` • ${record.deviceTag}` : ''}
                  </strong>
                </div>
              </div>

              {buildMobileCycleEntries(record).length > 0 && (
                <div className="pt-2 space-y-1.5 text-[11px]">
                  <p className="text-[10px] font-black uppercase tracking-wider opacity-75">Today&apos;s Taking &amp; Depositing Rounds</p>
                  <div className="flex flex-wrap gap-2">
                    {buildMobileCycleEntries(record).map((c) => (
                      <div key={c.cycleNumber} className="px-3 py-1.5 rounded-xl bg-white/60 dark:bg-black/25 border border-current/15 flex flex-wrap items-center gap-1.5">
                        <span className="font-black">Round #{c.cycleNumber}:</span>
                        {c.confirmedAt && <span className="font-mono">Deposited {formatIST(c.confirmedAt)}</span>}
                        {c.releasedAt && (
                          <span className="font-mono opacity-90">
                            → Taken {formatIST(c.releasedAt)}{c.releaseReason ? ` (${c.releaseReason})` : ''}
                          </span>
                        )}
                        {!c.releasedAt && c.isActiveHold && (
                          <span className="px-1.5 py-0.5 rounded bg-emerald-600/20 font-bold">Held at Bench</span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}

          {effectiveStatus === 'not_brought_pending' && (
            <div className="pt-2 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs italic opacity-85">Reason: &ldquo;{record?.notBroughtReason}&rdquo;</span>
              <button
                type="button"
                onClick={handleCancelNotBrought}
                disabled={cancellingNotBrought}
                className="px-3 py-1.5 rounded-xl bg-white/80 dark:bg-slate-900/80 text-slate-800 dark:text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 hover:bg-white"
              >
                {cancellingNotBrought && <Loader2 size={13} className="animate-spin" />}
                {cancellingNotBrought ? 'Cancelling...' : 'Cancel Request & Scan QR Instead'}
              </button>
            </div>
          )}
        </div>
        )}

        {/* Date-Wise Taking & Depositing History */}
        {!standaloneScan && (
          <div className="glass-panel rounded-3xl p-5 sm:p-6 border border-slate-200/70 dark:border-white/10 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <History size={18} className="text-indigo-500" />
                  <h3 className="font-black text-base text-slate-900 dark:text-white">My Date-Wise Mobile Taking &amp; Depositing Records</h3>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Daily history of QR scans, front-bench deposits, break-time releases, post-break re-deposits, and returns.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="date"
                  value={historyStartDate}
                  onChange={(e) => {
                    const val = e.target.value;
                    setHistoryStartDate(val);
                    fetchMyStatus({ startDate: val, endDate: historyEndDate });
                  }}
                  className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold"
                />
                <span className="text-xs text-slate-400">to</span>
                <input
                  type="date"
                  value={historyEndDate}
                  onChange={(e) => {
                    const val = e.target.value;
                    setHistoryEndDate(val);
                    fetchMyStatus({ startDate: historyStartDate, endDate: val });
                  }}
                  className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold"
                />
                {(historyStartDate || historyEndDate) && (
                  <button
                    type="button"
                    onClick={() => {
                      setHistoryStartDate('');
                      setHistoryEndDate('');
                      fetchMyStatus({ startDate: '', endDate: '' });
                    }}
                    className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold cursor-pointer hover:bg-slate-200 dark:hover:bg-slate-700"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>

            {(statusData?.history || []).length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-4">No mobile collection records found for the selected date range.</p>
            ) : (
              <div className="overflow-x-auto rounded-2xl border border-slate-200/70 dark:border-slate-800">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-900/70 border-b border-slate-200 dark:border-slate-800 text-[11px] font-black uppercase text-slate-500">
                      <th className="py-2.5 px-3">Date</th>
                      <th className="py-2.5 px-3">Status &amp; Rounds</th>
                      <th className="py-2.5 px-3">Taking &amp; Depositing Timeline</th>
                      <th className="py-2.5 px-3 text-right">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {(statusData?.history || []).map(item => {
                      const st = STATUS_DISPLAY[item.status] || STATUS_DISPLAY.not_submitted;
                      const cycles = buildMobileCycleEntries(item);
                      return (
                        <tr key={item._id} className="align-top hover:bg-slate-50/60 dark:hover:bg-slate-900/40">
                          <td className="py-3 px-3 font-mono font-bold whitespace-nowrap">{item.dateStr}</td>
                          <td className="py-3 px-3 space-y-1">
                            <div className="font-bold text-slate-800 dark:text-slate-100">{st.label}</div>
                            <div className="flex flex-wrap gap-1.5 text-[10px]">
                              {item.depositCount > 0 && (
                                <span className="px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-600 dark:text-indigo-300 font-bold">
                                  {item.depositCount} Deposit{item.depositCount > 1 ? 's' : ''}
                                </span>
                              )}
                              {item.initialCheckInGranted && (
                                <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-bold">
                                  Check-In Unlocked
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-3 space-y-1.5 text-[11px]">
                            {cycles.length > 0 ? cycles.map((c) => (
                              <div key={c.cycleNumber} className="px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60 space-y-0.5">
                                <div className="font-black text-slate-700 dark:text-slate-200">
                                  Round #{c.cycleNumber}
                                  {c.checkInGranted && <span className="ml-1.5 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">• Morning Check-In Granted</span>}
                                </div>
                                <div className="text-slate-600 dark:text-slate-300 flex flex-wrap gap-x-3 gap-y-0.5 font-mono text-[10px]">
                                  {c.scannedAt && <span>QR Scan: {formatIST(c.scannedAt)}</span>}
                                  {c.confirmedAt && (
                                    <span>
                                      Deposited: {formatIST(c.confirmedAt)}{c.confirmedByName ? ` (${c.confirmedByName})` : ''}
                                    </span>
                                  )}
                                  {c.releasedAt && (
                                    <span className="text-indigo-600 dark:text-indigo-300">
                                      Taken: {formatIST(c.releasedAt)}{c.releaseReason ? ` [${c.releaseReason}]` : ''}
                                    </span>
                                  )}
                                </div>
                              </div>
                            )) : (
                              <div className="text-slate-500 dark:text-slate-400 font-mono text-[11px]">
                                {item.scannedAt ? `Scanned: ${formatIST(item.scannedAt)}` : ''}
                                {item.adminReviewedAt ? ` • Reviewed: ${formatIST(item.adminReviewedAt)}` : ''}
                                {!item.scannedAt && !item.adminReviewedAt ? '—' : ''}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-3 text-right">
                            <button
                              type="button"
                              onClick={() => setAuditModalRecord(item)}
                              className="px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-300 font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Eye size={12} /> Log ({item.auditLogs?.length || 0})
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Student Full Date Audit Timeline Modal */}
      {auditModalRecord && (
        <div className="fixed inset-0 z-[900] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setAuditModalRecord(null)}>
          <div className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-700 p-6 shadow-2xl space-y-4 max-h-[85vh] overflow-y-auto text-slate-900 dark:text-white" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-black text-base">Mobile Taking &amp; Depositing Log — {auditModalRecord.dateStr}</h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Chronological step-by-step timestamps</p>
              </div>
              <button
                type="button"
                onClick={() => setAuditModalRecord(null)}
                className="px-3 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-bold cursor-pointer"
              >
                Close
              </button>
            </div>
            <div className="space-y-2">
              {(auditModalRecord.auditLogs || []).slice().reverse().map((log, idx) => (
                <div key={idx} className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-black text-indigo-600 dark:text-indigo-300">{log.action}</span>
                    <span className="font-mono text-[11px] text-slate-500">{formatIST(log.timestamp)}</span>
                  </div>
                  {(log.fromStatus || log.toStatus) && (
                    <p className="text-[11px]">
                      Status: <span className="font-mono">{log.fromStatus || 'none'}</span> → <span className="font-mono font-bold">{log.toStatus}</span>
                    </p>
                  )}
                  <p className="text-[11px] opacity-80">By: <strong>{log.actorName || 'System'}</strong> ({log.actorRole || 'system'})</p>
                  {log.note && <p className="text-[11px] italic opacity-75">{log.note}</p>}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

export default StudentMobileCollection;
