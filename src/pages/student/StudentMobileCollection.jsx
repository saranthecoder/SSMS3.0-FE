import { useState, useEffect, useRef, useCallback } from 'react';
import { useLocation, useNavigate, useOutletContext } from 'react-router-dom';
import axios from 'axios';
import jsQR from 'jsqr';
import Swal from 'sweetalert2';
import {
  Smartphone, QrCode, Camera, CameraOff, Upload, CheckCircle2, Clock,
  AlertTriangle, ShieldCheck, XCircle, Loader2, History, ArrowRight, Lock,
  Sparkles, RefreshCw, KeyRound, Utensils
} from 'lucide-react';
import Loader from '../../components/Loader';
import { useAuth } from '../../context/AuthContext';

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
    desc: 'Scan today\'s live classroom QR code to check in at the front bench, or submit a Mobile Not Brought request if applicable.',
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
  const [statusData, setStatusData] = useState(null);
  const [scanningCamera, setScanningCamera] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [submittingScan, setSubmittingScan] = useState(false);
  const [manualQrInput, setManualQrInput] = useState('');
  const [deviceTagInput, setDeviceTagInput] = useState('');
  const [notBroughtModalOpen, setNotBroughtModalOpen] = useState(false);
  const [notBroughtReason, setNotBroughtReason] = useState('');
  const [submittingNotBrought, setSubmittingNotBrought] = useState(false);

  // Google Lens / standalone Roll-Number QR states
  const [lensToken, setLensToken] = useState('');
  const [lensInfoLoading, setLensInfoLoading] = useState(standaloneScan);
  const [lensSessionInfo, setLensSessionInfo] = useState(null);
  const [lensInfoError, setLensInfoError] = useState('');
  const [rollNumberInput, setRollNumberInput] = useState(() => (user?.rollNumber || '').toUpperCase());
  const [lensResult, setLensResult] = useState(null);

  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const scanLoopRef = useRef(null);
  const scanInFlightRef = useRef(false);

  const stopCamera = useCallback(() => {
    if (scanLoopRef.current) {
      cancelAnimationFrame(scanLoopRef.current);
      scanLoopRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setScanningCamera(false);
  }, []);

  const fetchMyStatus = useCallback(async () => {
    if (standaloneScan || !user?._id) {
      setLoading(false);
      return;
    }
    try {
      const { data } = await axios.get('/mobile-collection/my-status');
      setStatusData(data);
    } catch (err) {
      console.error('Failed to load mobile collection status:', err);
    } finally {
      setLoading(false);
    }
  }, [standaloneScan, user?._id]);

  useEffect(() => {
    fetchMyStatus();
    return () => stopCamera();
  }, [fetchMyStatus, stopCamera]);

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

  const submitScannedQr = useCallback(async (qrPayload) => {
    if (!qrPayload || scanInFlightRef.current) return;
    scanInFlightRef.current = true;
    setSubmittingScan(true);
    try {
      const { data } = await axios.post('/mobile-collection/scan', {
        qrData: String(qrPayload).trim(),
        deviceTag: deviceTagInput.trim() || undefined
      });
      stopCamera();
      setManualQrInput('');
      await fetchMyStatus();
      if (syncAttendanceSession) await syncAttendanceSession();

      Swal.fire({
        icon: 'success',
        title: 'QR Scanned — Awaiting Deposit',
        text: data?.message || 'Status updated to Awaiting Deposit. Hand over your mobile at the front bench for Mentor/Admin confirmation.',
        confirmButtonColor: '#10b981'
      });
    } catch (err) {
      const msg = err.response?.data?.message || 'Failed to verify dynamic QR code.';
      Swal.fire({
        icon: err.response?.status === 409 ? 'info' : 'error',
        title: err.response?.status === 409 ? 'Already Recorded Today' : 'QR Scan Failed',
        text: msg
      });
    } finally {
      setSubmittingScan(false);
      scanInFlightRef.current = false;
    }
  }, [deviceTagInput, stopCamera, fetchMyStatus, syncAttendanceSession]);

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

  const startCameraScanner = async () => {
    setCameraError('');
    if (!navigator?.mediaDevices?.getUserMedia) {
      setCameraError('Camera access is not supported in this browser. Use QR Image Upload or paste the scan link below.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false
      });
      streamRef.current = stream;
      setScanningCamera(true);

      setTimeout(() => {
        if (!videoRef.current) return;
        videoRef.current.srcObject = stream;
        videoRef.current.setAttribute('playsinline', 'true');
        videoRef.current.play().catch(() => {});

        const scanFrame = () => {
          const video = videoRef.current;
          const canvas = canvasRef.current;
          if (!video || !canvas || !streamRef.current) return;

          if (video.readyState === video.HAVE_ENOUGH_DATA) {
            const w = video.videoWidth;
            const h = video.videoHeight;
            if (w > 0 && h > 0) {
              canvas.width = w;
              canvas.height = h;
              const ctx = canvas.getContext('2d', { willReadFrequently: true });
              ctx.drawImage(video, 0, 0, w, h);
              const imgData = ctx.getImageData(0, 0, w, h);
              const code = jsQR(imgData.data, imgData.width, imgData.height, {
                inversionAttempts: 'dontInvert'
              });
              if (code && code.data) {
                submitScannedQr(code.data);
                return;
              }
            }
          }
          scanLoopRef.current = requestAnimationFrame(scanFrame);
        };
        scanLoopRef.current = requestAnimationFrame(scanFrame);
      }, 100);
    } catch (err) {
      setCameraError(err?.message || 'Unable to access camera. Check camera permissions or upload a QR photo instead.');
      setScanningCamera(false);
    }
  };

  const handleQrImageUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const code = jsQR(imageData.data, imageData.width, imageData.height);
        if (code && code.data) {
          submitScannedQr(code.data);
        } else {
          Swal.fire({
            icon: 'error',
            title: 'No QR Detected',
            text: 'Could not detect a valid QR code inside the selected image. Try capturing closer or clearer.'
          });
        }
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSubmitNotBrought = async (e) => {
    e.preventDefault();
    if (notBroughtReason.trim().length < 5) {
      Swal.fire({
        icon: 'warning',
        title: 'Reason Required',
        text: 'Please explain briefly (at least 5 characters) why you did not bring a mobile today.'
      });
      return;
    }

    try {
      setSubmittingNotBrought(true);
      const { data } = await axios.post('/mobile-collection/not-brought', {
        batchId: statusData?.batch?._id,
        reason: notBroughtReason.trim()
      });
      setNotBroughtModalOpen(false);
      setNotBroughtReason('');
      await fetchMyStatus();
      if (syncAttendanceSession) await syncAttendanceSession();

      Swal.fire({
        icon: 'info',
        title: 'Submitted for Admin Approval',
        text: data?.message || 'Your Mobile Not Brought request has been logged. An Admin must approve it before check-in.'
      });
    } catch (err) {
      Swal.fire({
        icon: 'error',
        title: 'Request Failed',
        text: err.response?.data?.message || 'Unable to submit Mobile Not Brought request.'
      });
    } finally {
      setSubmittingNotBrought(false);
    }
  };

  const handleCancelNotBrought = async () => {
    try {
      await axios.delete('/mobile-collection/not-brought/cancel');
      await fetchMyStatus();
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
                SRSMS • Daily Mobile Collection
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
                  Next step: Leave your mobile phone at the front bench. Once Mentor/Admin confirms it, your laptop SRSMS Check-In will unlock.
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
  const session = statusData?.session;
  const restriction = statusData?.restriction || {};
  const effectiveStatus = record?.status || 'not_submitted';
  const meta = STATUS_DISPLAY[effectiveStatus] || STATUS_DISPLAY.not_submitted;
  const StatusIcon = meta.icon;
  const isWfhOnlyToday = statusData?.accessType === 'wfh';
  const isInitialCleared = Boolean(
    record?.initialCheckInGranted ||
    (record?.depositCount || 0) >= 1 ||
    effectiveStatus === 'deposited' ||
    effectiveStatus === 'not_brought_approved'
  );
  const isCleared = isInitialCleared;
  const isRedepositRound = effectiveStatus === 'released_for_break' || (effectiveStatus === 'awaiting_deposit' && (record?.depositCount || 0) >= 1);
  const canScanOrRequest = !isWfhOnlyToday && (!record || effectiveStatus === 'not_brought_rejected' || effectiveStatus === 'released_for_break');
  const showNotBroughtCard = !isWfhOnlyToday && effectiveStatus !== 'released_for_break' && (record?.depositCount || 0) === 0;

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
                {statusData?.batch?.batchName ? `${statusData.batch.batchName} • ` : ''}Scan today&apos;s classroom QR, then hand over your mobile at the front bench for Mentor/Admin confirmation.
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
              onClick={fetchMyStatus}
              className="px-3 py-2 rounded-xl bg-white/10 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw size={14} /> Refresh
            </button>
          </div>
        </div>

        {/* Today's Live Status Banner */}
        {isWfhOnlyToday ? (
          <div className="rounded-3xl p-5 sm:p-6 border bg-sky-500/15 border-sky-500/35 text-sky-700 dark:text-sky-300 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-2xl bg-white/60 dark:bg-black/25 shrink-0">
                <ShieldCheck size={22} />
              </div>
              <div>
                <p className="text-[11px] font-black uppercase tracking-wider opacity-80">WFH Schedule Today</p>
                <h2 className="text-lg font-black">No Mobile Deposit Required for WFH</h2>
                <p className="text-xs opacity-90 mt-0.5 leading-relaxed">
                  Daily front-bench mobile submission is required only for initial On-Site check-in access. You can check in directly for WFH on your dashboard.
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
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-3 border-t border-current/15 text-xs">
              <div className="rounded-xl bg-white/50 dark:bg-black/20 px-3 py-2">
                <span className="text-[10px] uppercase font-bold opacity-70 block">QR Scanned At</span>
                <strong className="font-mono">{formatIST(record.scannedAt)}</strong>
              </div>
              <div className="rounded-xl bg-white/50 dark:bg-black/20 px-3 py-2">
                <span className="text-[10px] uppercase font-bold opacity-70 block">
                  {record.confirmedAt ? 'Deposit Confirmed At' : 'Admin Review At'}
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
          )}

          {effectiveStatus === 'not_brought_pending' && (
            <div className="pt-2 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs italic opacity-85">Reason: &ldquo;{record?.notBroughtReason}&rdquo;</span>
              <button
                type="button"
                onClick={handleCancelNotBrought}
                className="px-3 py-1.5 rounded-xl bg-white/80 dark:bg-slate-900/80 text-slate-800 dark:text-white text-xs font-bold cursor-pointer hover:bg-white"
              >
                Cancel Request &amp; Scan QR Instead
              </button>
            </div>
          )}
        </div>
        )}

        {/* Scanner + Mobile Not Brought Section (Shown for initial deposit or post-lunch re-deposit) */}
        {canScanOrRequest && (
          <div className={`grid grid-cols-1 ${standaloneScan || !showNotBroughtCard ? '' : 'lg:grid-cols-12'} gap-6`}>
            {/* QR Scanner Card */}
            <div className={`${standaloneScan || !showNotBroughtCard ? '' : 'lg:col-span-7 glass-panel border border-slate-200/70 dark:border-white/10'} ${!showNotBroughtCard && !standaloneScan ? 'glass-panel border border-slate-200/70 dark:border-white/10' : ''} rounded-3xl p-5 sm:p-6 space-y-4`}>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <QrCode size={18} className="text-emerald-500" />
                  <h3 className="font-black text-base">
                    {isRedepositRound ? `Scan Classroom QR for Round #${(record?.depositCount || 1) + 1} Re-Deposit` : 'Scan Daily Classroom QR Code'}
                  </h3>
                </div>
                {session?.isActive ? (
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-500 text-[11px] font-black">
                    Session Live ({session.sessionCode})
                  </span>
                ) : (
                  <span className="px-2.5 py-0.5 rounded-full bg-slate-500/15 text-slate-400 text-[11px] font-bold">
                    Waiting for Mentor QR
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={scanningCamera ? stopCamera : startCameraScanner}
                  disabled={submittingScan}
                  className={`py-3 px-4 rounded-2xl font-black text-xs sm:text-sm flex items-center justify-center gap-2 cursor-pointer transition-all ${
                    scanningCamera
                      ? 'bg-rose-600 hover:bg-rose-500 text-white'
                      : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg shadow-emerald-600/25'
                  }`}
                >
                  {scanningCamera ? <><CameraOff size={16} /> Stop Camera</> : <><Camera size={16} /> Open Camera Scanner</>}
                </button>

                <label className="py-3 px-4 rounded-2xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 cursor-pointer">
                  <Upload size={16} />
                  Upload QR Photo
                  <input type="file" accept="image/*" onChange={handleQrImageUpload} className="hidden" />
                </label>
              </div>

              {cameraError && (
                <div className="p-3 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs font-medium">
                  {cameraError}
                </div>
              )}

              {scanningCamera && (
                <div className="relative rounded-2xl overflow-hidden bg-black border-2 border-emerald-500/50 aspect-video max-h-72 mx-auto w-full">
                  <video ref={videoRef} className="w-full h-full object-cover" muted playsInline />
                  <canvas ref={canvasRef} className="hidden" />
                  <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                    <div className="w-44 h-44 border-2 border-emerald-400 rounded-2xl shadow-[0_0_0_9999px_rgba(0,0,0,0.4)]" />
                  </div>
                  <span className="absolute bottom-2 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-black/70 text-emerald-300 text-[11px] font-bold">
                    Align Mentor&apos;s Dynamic QR inside frame
                  </span>
                </div>
              )}

              {/* Optional Device Tag & Direct Token/URL Input */}
              <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800 space-y-2.5">
                <div>
                  <label className="block text-[11px] font-bold opacity-75 mb-1">
                    Device Label / Case Note (Optional)
                  </label>
                  <input
                    type="text"
                    value={deviceTagInput}
                    onChange={(e) => setDeviceTagInput(e.target.value)}
                    placeholder="e.g., Black iPhone / Blue OnePlus"
                    className="w-full px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (manualQrInput.trim()) submitScannedQr(manualQrInput.trim());
                  }}
                  className="flex items-center gap-2"
                >
                  <div className="relative flex-1">
                    <KeyRound size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={manualQrInput}
                      onChange={(e) => setManualQrInput(e.target.value)}
                      placeholder="Or paste live QR scan link / token..."
                      className="w-full pl-8 pr-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={submittingScan || !manualQrInput.trim()}
                    className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black cursor-pointer disabled:opacity-50"
                  >
                    {submittingScan ? <Loader2 size={14} className="animate-spin" /> : 'Verify'}
                  </button>
                </form>
              </div>
            </div>

            {/* Mobile Not Brought Card (Only shown before morning Cycle 1 clearance) */}
            {showNotBroughtCard && (
            <div className={`${standaloneScan ? '' : 'lg:col-span-5 glass-panel border border-slate-200/70 dark:border-white/10'} rounded-3xl p-5 sm:p-6 flex flex-col justify-between space-y-4`}>
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <AlertTriangle size={18} className="text-amber-500" />
                  <h3 className="font-black text-base">Didn&apos;t Bring Mobile Today?</h3>
                </div>
                <p className={`text-xs leading-relaxed ${standaloneScan ? 'text-slate-300' : 'text-slate-600 dark:text-slate-300'}`}>
                  If you did not bring your mobile phone to class today, submit a <strong>Mobile Not Brought</strong> request. Your daily On-Site check-in will remain locked until an <strong>Admin approves</strong> your request.
                </p>
                <div className="rounded-2xl bg-amber-500/10 border border-amber-500/25 p-3 text-[11px] text-amber-700 dark:text-amber-300 space-y-1">
                  <p className="font-black">Security Policy:</p>
                  <p>1. QR scanning only sets status to <strong>Awaiting Deposit</strong>.</p>
                  <p>2. Only Mentor/Admin physical verification or Admin Not-Brought approval unlocks check-in.</p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setNotBroughtModalOpen(true)}
                className="w-full py-3 px-4 rounded-2xl bg-amber-600 hover:bg-amber-500 text-white font-black text-xs sm:text-sm flex items-center justify-center gap-2 shadow-lg shadow-amber-600/20 cursor-pointer"
              >
                <AlertTriangle size={16} /> Request &ldquo;Mobile Not Brought&rdquo; Approval
              </button>
            </div>
            )}
          </div>
        )}

        {/* Recent History */}
        {!standaloneScan && (
          <div className="glass-panel rounded-3xl p-5 sm:p-6 border border-slate-200/70 dark:border-white/10 space-y-3">
            <div className="flex items-center gap-2">
              <History size={18} className="text-indigo-500" />
              <h3 className="font-black text-base text-slate-900 dark:text-white">My Recent Mobile Collection Log</h3>
            </div>
            {(statusData?.history || []).length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-4">No past mobile collection records yet.</p>
            ) : (
              <div className="overflow-x-auto rounded-2xl border border-slate-200/70 dark:border-slate-800">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-900/70 border-b border-slate-200 dark:border-slate-800 text-[11px] font-black uppercase text-slate-500">
                      <th className="py-2.5 px-3">Date</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-3">Scanned At</th>
                      <th className="py-2.5 px-3">Confirmed / Reviewed</th>
                      <th className="py-2.5 px-3">Returned</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {(statusData?.history || []).map(item => {
                      const st = STATUS_DISPLAY[item.status] || STATUS_DISPLAY.not_submitted;
                      return (
                        <tr key={item._id}>
                          <td className="py-2.5 px-3 font-mono font-bold">{item.dateStr}</td>
                          <td className="py-2.5 px-3 font-bold">{st.label}</td>
                          <td className="py-2.5 px-3 font-mono text-[11px]">{formatIST(item.scannedAt)}</td>
                          <td className="py-2.5 px-3 font-mono text-[11px]">
                            {item.confirmedAt ? formatIST(item.confirmedAt) : formatIST(item.adminReviewedAt)}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-[11px]">{formatIST(item.returnedAt)}</td>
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

      {/* Mobile Not Brought Modal */}
      {notBroughtModalOpen && (
        <div className="fixed inset-0 z-[900] bg-black/65 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setNotBroughtModalOpen(false)}>
          <form
            onSubmit={handleSubmitNotBrought}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-700 p-6 shadow-2xl space-y-4 text-slate-900 dark:text-white"
          >
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                <AlertTriangle size={20} />
              </div>
              <div>
                <h3 className="font-black text-base">Mobile Not Brought Exception</h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Requires Admin approval before On-Site check-in</p>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold mb-1.5">Reason for not bringing mobile *</label>
              <textarea
                rows={3}
                value={notBroughtReason}
                onChange={(e) => setNotBroughtReason(e.target.value)}
                placeholder="e.g., Left my phone at hostel / phone sent for repair today..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs focus:outline-none focus:ring-2 focus:ring-amber-500"
                required
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setNotBroughtModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingNotBrought}
                className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {submittingNotBrought && <Loader2 size={14} className="animate-spin" />}
                Submit for Admin Approval
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default StudentMobileCollection;
