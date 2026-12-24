import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import QRCode from 'qrcode';
import { BrowserMultiFormatReader } from '@zxing/browser';
import { BarcodeFormat, DecodeHintType } from '@zxing/library';
import {
  ScanLine,
  Lock,
  Unlock,
  CheckCircle2,
  Clock,
  AlertTriangle,
  RefreshCw,
  ArrowLeft,
  Smartphone,
  Camera,
  CameraOff,
  QrCode,
  Link2,
  Trash2,
  X
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

const playScanBeep = () => {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 1050;
    gain.gain.value = 0.08;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    setTimeout(() => {
      try { osc.stop(); ctx.close(); } catch {}
    }, 90);
  } catch {}
};

const BarcodeCheckIn = () => {
  const { selectedBatchId, batchesList, socket } = useAuth();
  const [batchId, setBatchId] = useState(selectedBatchId || 'all');
  const [barcode, setBarcode] = useState('');
  const [scanning, setScanning] = useState(false);
  const [lastResult, setLastResult] = useState(null);
  const [recentScans, setRecentScans] = useState([]);
  const [deposits, setDeposits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [releasingId, setReleasingId] = useState('');
  const [camActive, setCamActive] = useState(false);
  const [camError, setCamError] = useState('');
  const [videoDevices, setVideoDevices] = useState([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState('');
  const [camZoom, setCamZoom] = useState(2);
  const [linkRoll, setLinkRoll] = useState('');
  const [linking, setLinking] = useState(false);
  const [batchStudents, setBatchStudents] = useState([]);
  const [studentQuery, setStudentQuery] = useState('');
  const [qrFallbackDataUrl, setQrFallbackDataUrl] = useState('');
  const [releasingAll, setReleasingAll] = useState(false);
  const [showLinkedModal, setShowLinkedModal] = useState(false);
  const inputRef = useRef(null);
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const scanLoopRef = useRef(null);
  const controlsRef = useRef(null);
  const camZoomRef = useRef(1.5);
  const lastCamCodeRef = useRef({ code: '', at: 0 });
  const scanningRef = useRef(false);

  useEffect(() => { camZoomRef.current = camZoom; }, [camZoom]);

  const focusScanner = useCallback(() => {
    setTimeout(() => {
      if (inputRef.current && document.activeElement?.tagName !== 'SELECT') {
        inputRef.current.focus();
      }
    }, 60);
  }, []);

  const loadDeposits = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const params = batchId && batchId !== 'all' ? { batchId } : {};
      const { data } = await axios.get('/mobile-deposit/all', { params });
      const rows = Array.isArray(data?.deposits)
        ? data.deposits
        : (Array.isArray(data?.students) ? data.students : []);
      setDeposits(rows);
    } catch {
      if (!silent) setDeposits([]);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [batchId]);

  const loadBatchStudents = useCallback(async () => {
    try {
      const params = batchId && batchId !== 'all' ? { batchId } : {};
      const { data } = await axios.get('/mobile-deposit/barcode-students', { params });
      setBatchStudents(Array.isArray(data?.students) ? data.students : []);
    } catch {}
  }, [batchId]);

  useEffect(() => {
    loadDeposits(false);
    loadBatchStudents();
    focusScanner();
  }, [loadDeposits, loadBatchStudents, focusScanner]);

  useEffect(() => {
    if (!socket) return undefined;
    const onDepositUpdate = (payload) => {
      if (payload?.studentId) {
        setRecentScans((prev) =>
          prev.map((item) => {
            if (String(item.student?._id) !== String(payload.studentId)) return item;
            if (payload.depositStatus === 'DEPOSITED' && payload.action === 'LOCKED_CONFIRMED') {
              return {
                ...item,
                status: 'LOCKED_ACTIVE',
                message: `${item.student?.name || 'Student'} — Phone locked & Check-In timer started!`
              };
            }
            if (payload.action === 'PHONE_UNLOCKED_PAUSED' || payload.action === 'MOBILE_LOCK_TAMPERED') {
              return {
                ...item,
                status: 'UNLOCKED_PAUSED',
                message: `${item.student?.name || 'Student'} — Phone unlocked! Check-In paused.`
              };
            }
            if (payload.depositStatus === 'RELEASED') {
              return {
                ...item,
                status: 'RELEASED',
                message: `${item.student?.name || 'Student'} — Released (break). Check-In paused.`
              };
            }
            return item;
          })
        );
      }
      loadDeposits(true);
    };
    socket.on('mobile-deposit-updated', onDepositUpdate);
    socket.on('mobile-collection-updated', onDepositUpdate);
    return () => {
      socket.off('mobile-deposit-updated', onDepositUpdate);
      socket.off('mobile-collection-updated', onDepositUpdate);
    };
  }, [socket, loadDeposits]);

  const processBarcode = useCallback(async (rawCode) => {
    const code = String(rawCode || '').trim();
    if (!code || scanningRef.current) return;
    scanningRef.current = true;
    setBarcode('');
    setScanning(true);
    setLastResult({
      id: `scanning-${Date.now()}`,
      barcode: code,
      at: new Date().toLocaleTimeString(),
      status: 'PENDING_LOCK',
      message: `Detected "${code}" — processing…`
    });
    try {
      const { data } = await axios.post('/mobile-deposit/barcode-scan', {
        barcode: code,
        batchId: batchId && batchId !== 'all' ? batchId : undefined
      });
      const entry = {
        id: `${Date.now()}-${code}`,
        barcode: code,
        at: new Date().toLocaleTimeString(),
        ...data
      };
      setLastResult(entry);
      setRecentScans((prev) => [entry, ...prev].slice(0, 20));
      if (data?.status === 'QR_FALLBACK_REQUIRED' && data?.qr?.scanUrl) {
        QRCode.toDataURL(data.qr.scanUrl, { width: 220, margin: 1 })
          .then((url) => setQrFallbackDataUrl(url))
          .catch(() => setQrFallbackDataUrl(''));
      } else {
        setQrFallbackDataUrl('');
      }
      loadDeposits(true);
    } catch (err) {
      const resData = err?.response?.data || {};
      const entry = {
        id: `${Date.now()}-${code}`,
        barcode: code,
        at: new Date().toLocaleTimeString(),
        status: resData.status || 'ERROR',
        student: resData.student || null,
        message: resData.message || 'Scan failed. Please try again.'
      };
      setLastResult(entry);
      setRecentScans((prev) => [entry, ...prev].slice(0, 20));
    } finally {
      scanningRef.current = false;
      setScanning(false);
      focusScanner();
    }
  }, [batchId, loadDeposits, focusScanner]);

  const stopCamera = useCallback(() => {
    if (scanLoopRef.current) {
      clearInterval(scanLoopRef.current);
      scanLoopRef.current = null;
    }
    try {
      if (controlsRef.current) {
        controlsRef.current.stop();
        controlsRef.current = null;
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      const stream = videoRef.current?.srcObject;
      if (stream && typeof stream.getTracks === 'function') {
        stream.getTracks().forEach((t) => t.stop());
      }
      if (videoRef.current) videoRef.current.srcObject = null;
    } catch {}
    setCamActive(false);
  }, []);

  const handleDecodedText = useCallback((rawText) => {
    const text = String(rawText || '').trim();
    if (!text) return;
    const now = Date.now();
    if (lastCamCodeRef.current.code === text && now - lastCamCodeRef.current.at < 2500) return;
    lastCamCodeRef.current = { code: text, at: now };
    playScanBeep();
    processBarcode(text);
  }, [processBarcode]);

  const startCamera = useCallback(async (deviceIdOverride = '') => {
    setCamError('');
    stopCamera();
    if (!navigator.mediaDevices?.getUserMedia) {
      setCamError('Camera API is not available in this browser. Use Chrome/Edge over localhost or HTTPS.');
      return;
    }
    try {
      setCamActive(true);
      const devices = await BrowserMultiFormatReader.listVideoInputDevices().catch(() => []);
      setVideoDevices(devices || []);
      const targetId = deviceIdOverride || selectedDeviceId || devices?.[0]?.deviceId || undefined;
      if (targetId && !selectedDeviceId) setSelectedDeviceId(targetId);

      // Request crisp HD/Full-HD video so small ID card barcodes stay sharp!
      const constraints = {
        audio: false,
        video: {
          ...(targetId ? { deviceId: { exact: targetId } } : { facingMode: 'environment' }),
          width: { ideal: 1920, min: 1280 },
          height: { ideal: 1080, min: 720 },
          focusMode: { ideal: 'continuous' }
        }
      };

      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      streamRef.current = stream;

      // Apply hardware zoom if camera supports it
      const track = stream.getVideoTracks()[0];
      if (track?.getCapabilities) {
        const caps = track.getCapabilities();
        if (caps?.focusMode?.includes('continuous')) {
          track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {});
        }
      }

      // Wait one tick so <video ref={videoRef} /> is mounted
      await new Promise((r) => setTimeout(r, 80));
      if (!videoRef.current) return;
      videoRef.current.srcObject = stream;
      await videoRef.current.play();

      // Build ZXing TRY_HARDER reader with all common ID-card barcode formats
      const hints = new Map();
      hints.set(DecodeHintType.TRY_HARDER, true);
      hints.set(DecodeHintType.POSSIBLE_FORMATS, [
        BarcodeFormat.CODE_128,
        BarcodeFormat.CODE_39,
        BarcodeFormat.CODE_93,
        BarcodeFormat.EAN_13,
        BarcodeFormat.EAN_8,
        BarcodeFormat.UPC_A,
        BarcodeFormat.UPC_E,
        BarcodeFormat.ITF,
        BarcodeFormat.CODABAR,
        BarcodeFormat.QR_CODE
      ]);
      const zxingReader = new BrowserMultiFormatReader(hints);

      // Prefer native hardware BarcodeDetector on Chrome/Edge (instant hardware decode!)
      const nativeDetector = typeof window !== 'undefined' && 'BarcodeDetector' in window
        ? new window.BarcodeDetector({
            formats: ['code_128', 'code_39', 'code_93', 'ean_13', 'ean_8', 'upc_a', 'upc_e', 'itf', 'codabar', 'qr_code']
          })
        : null;

      // Fast offscreen canvases: 1) tight green-box ROI strip, 2) high-contrast B&W strip for plastic ID cards
      const roiCanvas = document.createElement('canvas');
      canvasRef.current = roiCanvas;
      const roiCtx = roiCanvas.getContext('2d', { willReadFrequently: true });

      let busy = false;
      let frameTick = 0;
      scanLoopRef.current = setInterval(async () => {
        if (busy || !videoRef.current || videoRef.current.readyState < 2) return;
        busy = true;
        frameTick += 1;
        try {
          const video = videoRef.current;
          const vw = video.videoWidth;
          const vh = video.videoHeight;
          if (!vw || !vh) return;

          // Crop tightly to the zoomed GREEN BOX ROI strip (6x fewer pixels -> ~10x faster decode!)
          const z = Math.max(1, camZoomRef.current || 1);
          const zoomW = vw / z;
          const zoomH = vh / z;
          const zoomX = (vw - zoomW) / 2;
          const zoomY = (vh - zoomH) / 2;

          // Green guide box is 75% width × 40% height centered in the preview
          const roiW = zoomW * 0.80;
          const roiH = zoomH * 0.48;
          const roiX = zoomX + (zoomW - roiW) / 2;
          const roiY = zoomY + (zoomH - roiH) / 2;

          const outW = Math.min(800, Math.max(480, Math.round(roiW)));
          const outH = Math.round(outW * (roiH / roiW));
          if (roiCanvas.width !== outW || roiCanvas.height !== outH) {
            roiCanvas.width = outW;
            roiCanvas.height = outH;
          }

          // High-contrast grayscale filter makes plastic/yellow-tinted ID barcodes pop sharply!
          roiCtx.filter = 'grayscale(100%) contrast(185%) brightness(108%)';
          roiCtx.drawImage(video, roiX, roiY, roiW, roiH, 0, 0, outW, outH);
          roiCtx.filter = 'none';

          // 1. Native hardware BarcodeDetector (runs EVERY 60ms — instant < 10ms on Chrome/macOS/Windows!)
          if (nativeDetector) {
            const hits = await nativeDetector.detect(roiCanvas).catch(() => []);
            if (hits && hits.length > 0 && hits[0].rawValue) {
              handleDecodedText(hits[0].rawValue);
              return;
            }
            // Every 4th frame also check full zoomed video in case card is held near edge of box
            if (frameTick % 4 === 0) {
              const fullHits = await nativeDetector.detect(video).catch(() => []);
              if (fullHits && fullHits.length > 0 && fullHits[0].rawValue) {
                handleDecodedText(fullHits[0].rawValue);
                return;
              }
            }
          }

          // 2. Fast ZXing fallback on the tiny ROI strip (runs every 3rd tick when native detector exists, every tick otherwise)
          if (!nativeDetector || frameTick % 3 === 0) {
            try {
              const res = zxingReader.decodeFromCanvas(roiCanvas);
              if (res?.getText) handleDecodedText(res.getText());
            } catch {}
          }
        } finally {
          busy = false;
        }
      }, 65);
    } catch (err) {
      stopCamera();
      const msg = err?.name === 'NotAllowedError'
        ? 'Camera permission denied. Please allow camera access in your browser settings.'
        : (err?.message || 'Unable to access laptop camera.');
      setCamError(msg);
    }
  }, [selectedDeviceId, stopCamera, handleDecodedText]);

  useEffect(() => () => stopCamera(), [stopCamera]);

  const handleScanSubmit = async (e) => {
    e.preventDefault();
    await processBarcode(barcode);
  };

  const handleLinkBarcode = async (e) => {
    e.preventDefault();
    const unlinkedCode = lastResult?.barcode;
    const roll = linkRoll.trim();
    if (!unlinkedCode || !roll || linking) return;
    setLinking(true);
    try {
      const { data } = await axios.post('/mobile-deposit/link-barcode', {
        barcode: unlinkedCode,
        rollNumber: roll,
        batchId: batchId && batchId !== 'all' ? batchId : undefined
      });
      const entry = {
        id: `${Date.now()}-${unlinkedCode}`,
        barcode: unlinkedCode,
        at: new Date().toLocaleTimeString(),
        ...data
      };
      setLastResult(entry);
      setRecentScans((prev) => [entry, ...prev].slice(0, 20));
      setLinkRoll('');
      loadDeposits(true);
    } catch (err) {
      const resData = err?.response?.data || {};
      setLastResult({
        id: `${Date.now()}-${unlinkedCode}`,
        barcode: unlinkedCode,
        at: new Date().toLocaleTimeString(),
        status: 'ERROR',
        message: resData.message || 'Could not link barcode. Check the Roll Number.'
      });
    } finally {
      setLinking(false);
      focusScanner();
    }
  };

  const handleReleaseAllBreak = async () => {
    if (releasingAll || grouped.locked.length === 0) return;
    if (!window.confirm(`Release all ${grouped.locked.length} locked mobile(s) for break and pause their On-Site Check-In timers? (WFH students are unaffected)`)) {
      return;
    }
    setReleasingAll(true);
    try {
      const studentIds = grouped.locked.map((r) => String((r.studentId && r.studentId._id) || r.studentId));
      await Promise.allSettled([
        batchId && batchId !== 'all'
          ? axios.post('/mobile-deposit/release-bulk', { batchId, studentIds })
          : Promise.all(studentIds.map((sid) => axios.post(`/mobile-deposit/release/${sid}`))),
        batchId && batchId !== 'all'
          ? axios.post('/mobile-collection/release', {
              batchId,
              mode: 'lunch_break',
              releaseAllDeposited: true,
              holdCheckIn: true,
              note: 'Break release from Barcode Check-In — On-Site timers paused'
            })
          : Promise.resolve()
      ]);
      loadDeposits(true);
      setLastResult({
        id: `rel-all-${Date.now()}`,
        at: new Date().toLocaleTimeString(),
        status: 'RELEASED',
        message: `Released ${studentIds.length} mobile(s) for break — On-Site Check-In timers paused (WFH untouched).`
      });
    } finally {
      setReleasingAll(false);
      focusScanner();
    }
  };

  const handleUnlinkBarcode = async (studentId) => {
    try {
      await axios.delete(`/mobile-deposit/link-barcode/${studentId}`);
      loadBatchStudents();
    } catch {}
  };

  const filteredLinkCandidates = useMemo(() => {
    const q = studentQuery.trim().toLowerCase();
    if (!q) return batchStudents.slice(0, 8);
    return batchStudents
      .filter((s) =>
        `${s.name || ''} ${s.rollNumber || ''} ${s.email || ''}`.toLowerCase().includes(q)
      )
      .slice(0, 8);
  }, [batchStudents, studentQuery]);

  const linkedStudents = useMemo(
    () => batchStudents.filter((s) => Boolean(String(s.barcodeId || '').trim())),
    [batchStudents]
  );

  const handleLinkStudentObj = async (studentObj) => {
    const unlinkedCode = lastResult?.barcode;
    if (!unlinkedCode || !studentObj?._id || linking) return;
    setLinking(true);
    try {
      const { data } = await axios.post('/mobile-deposit/link-barcode', {
        barcode: unlinkedCode,
        studentId: studentObj._id,
        batchId: batchId && batchId !== 'all' ? batchId : undefined
      });
      const entry = {
        id: `${Date.now()}-${unlinkedCode}`,
        barcode: unlinkedCode,
        at: new Date().toLocaleTimeString(),
        ...data
      };
      setLastResult(entry);
      setRecentScans((prev) => [entry, ...prev].slice(0, 20));
      if (data?.status === 'QR_FALLBACK_REQUIRED' && data?.qr?.scanUrl) {
        QRCode.toDataURL(data.qr.scanUrl, { width: 220, margin: 1 })
          .then((url) => setQrFallbackDataUrl(url))
          .catch(() => setQrFallbackDataUrl(''));
      } else {
        setQrFallbackDataUrl('');
      }
      setLinkRoll('');
      setStudentQuery('');
      loadBatchStudents();
      loadDeposits(true);
    } catch (err) {
      const resData = err?.response?.data || {};
      setLastResult({
        id: `${Date.now()}-${unlinkedCode}`,
        barcode: unlinkedCode,
        at: new Date().toLocaleTimeString(),
        status: 'ERROR',
        message: resData.message || 'Could not link barcode.'
      });
    } finally {
      setLinking(false);
      focusScanner();
    }
  };

  const handleRelease = async (studentId) => {
    if (!studentId) return;
    setReleasingId(String(studentId));
    try {
      await axios.post(`/mobile-deposit/release/${studentId}`);
      loadDeposits(true);
    } catch {}
    setReleasingId('');
    focusScanner();
  };

  const grouped = useMemo(() => {
    const locked = [];
    const pending = [];
    const pausedOrBreak = [];
    for (const row of deposits) {
      const st = row?.depositStatus || 'NOT_DEPOSITED';
      const isLocked = Boolean(row?.isKioskLocked);
      if (st === 'DEPOSITED' && isLocked) locked.push(row);
      else if (st === 'PENDING_LOCK') pending.push(row);
      else if (st === 'RELEASED' || st === 'PENDING_RELEASE' || st === 'EMERGENCY_UNLOCKED' || (st === 'DEPOSITED' && !isLocked)) {
        pausedOrBreak.push(row);
      }
    }
    return { locked, pending, pausedOrBreak };
  }, [deposits]);

  const statusCardClass = (status) => {
    if (status === 'LOCKED_ACTIVE') return 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300';
    if (status === 'WFH_EXEMPT') return 'border-sky-500/40 bg-sky-500/10 text-sky-300';
    if (status === 'PENDING_LOCK' || status === 'QR_FALLBACK_REQUIRED') return 'border-amber-500/40 bg-amber-500/10 text-amber-300';
    if (status === 'UNLOCKED_PAUSED' || status === 'NOT_FOUND' || status === 'WRONG_BATCH' || status === 'NOT_ENROLLED' || status === 'ERROR') {
      return 'border-rose-500/40 bg-rose-500/10 text-rose-300';
    }
    return 'border-slate-700 bg-slate-800/60 text-slate-200';
  };

  const getStudent = (row) => (row?.studentId && typeof row.studentId === 'object' ? row.studentId : row || {});

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-4 md:p-6 space-y-5" onClick={focusScanner}>
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            to="/mobile-collection"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-slate-200"
          >
            <ArrowLeft className="w-4 h-4" />
            Back
          </Link>
          <div>
            <h1 className="text-xl md:text-2xl font-extrabold tracking-tight flex items-center gap-2">
              <ScanLine className="w-6 h-6 text-emerald-400" />
              Classroom Barcode Check-In
            </h1>
            <p className="text-xs text-slate-400">
              Scan student ID → queues mobile lock → Check-In timer auto-starts strictly after phone confirms <code className="text-emerald-300">isKioskLocked: true</code>.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={batchId}
            onChange={(e) => setBatchId(e.target.value)}
            className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs font-semibold text-slate-200"
          >
            <option value="all">All Batches</option>
            {(batchesList || []).map((b) => (
              <option key={b._id} value={b._id}>{b.batchName}</option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => { loadBatchStudents(); setShowLinkedModal(true); }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-slate-200"
          >
            <Link2 className="w-3.5 h-3.5 text-sky-400" />
            Linked ({linkedStudents.length})
          </button>
          <button
            type="button"
            disabled={releasingAll || grouped.locked.length === 0}
            onClick={handleReleaseAllBreak}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 disabled:opacity-40 border border-amber-500/40 text-xs font-bold text-amber-300"
          >
            <Unlock className="w-3.5 h-3.5" />
            {releasingAll ? 'Releasing…' : `Release All Break (${grouped.locked.length})`}
          </button>
          <button
            type="button"
            onClick={() => { loadDeposits(false); loadBatchStudents(); }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* Scanner Input Box */}
      <form onSubmit={handleScanSubmit} className="rounded-2xl bg-slate-900 border border-emerald-500/30 p-5 shadow-xl">
        <label className="block text-xs font-bold uppercase tracking-wider text-emerald-400 mb-2">
          Ready to Scan Student ID Card Barcode (USB Scanner / Roll Number + Enter)
        </label>
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            ref={inputRef}
            type="text"
            value={barcode}
            onChange={(e) => setBarcode(e.target.value)}
            placeholder="Scan barcode or enter Roll Number (e.g. 22A81A0501)…"
            autoFocus
            className="flex-1 px-4 py-3.5 rounded-xl bg-slate-950 border border-slate-700 focus:border-emerald-400 focus:outline-none text-base font-mono text-white placeholder-slate-500"
          />
          <button
            type="button"
            onClick={() => (camActive ? stopCamera() : startCamera())}
            className={`px-5 py-3.5 rounded-xl font-extrabold text-sm inline-flex items-center justify-center gap-2 transition-colors ${
              camActive
                ? 'bg-rose-600 hover:bg-rose-500 text-white'
                : 'bg-sky-600 hover:bg-sky-500 text-white'
            }`}
          >
            {camActive ? <CameraOff className="w-4 h-4" /> : <Camera className="w-4 h-4" />}
            {camActive ? 'Stop Camera' : 'Scan with Camera'}
          </button>
          <button
            type="submit"
            disabled={scanning || !barcode.trim()}
            className="px-6 py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 font-extrabold text-sm inline-flex items-center justify-center gap-2"
          >
            <ScanLine className="w-4 h-4" />
            {scanning ? 'Scanning…' : 'Scan & Lock'}
          </button>
        </div>

        {camError && (
          <div className="mt-3 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs font-semibold text-rose-300 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{camError}</span>
          </div>
        )}

        {camActive && (
          <div className="mt-4 rounded-2xl bg-slate-950 border border-sky-500/35 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
              <span className="text-xs font-bold text-sky-300 flex items-center gap-1.5">
                <Camera className="w-3.5 h-3.5 animate-pulse" />
                Hold the ID barcode flat &amp; horizontal close to the camera (inside green box)
              </span>
              <div className="flex items-center gap-2">
                <div className="inline-flex items-center rounded-lg bg-slate-900 border border-slate-700 p-0.5 text-[11px] font-bold">
                  {[1, 1.5, 2, 2.5, 3].map((z) => (
                    <button
                      key={z}
                      type="button"
                      onClick={() => setCamZoom(z)}
                      className={`px-2 py-0.5 rounded-md transition-colors ${
                        camZoom === z ? 'bg-sky-600 text-white' : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {z}x
                    </button>
                  ))}
                </div>
                {videoDevices.length > 1 && (
                  <select
                    value={selectedDeviceId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setSelectedDeviceId(nextId);
                      startCamera(nextId);
                    }}
                    className="px-2 py-1 rounded-lg bg-slate-900 border border-slate-700 text-[11px] font-semibold text-slate-200"
                  >
                    {videoDevices.map((d, i) => (
                      <option key={d.deviceId || i} value={d.deviceId}>
                        {d.label || `Camera ${i + 1}`}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>
            <div className="relative mx-auto max-w-2xl overflow-hidden rounded-xl border border-slate-800 bg-black aspect-video">
              <video
                ref={videoRef}
                className="w-full h-full object-cover transition-transform duration-150"
                style={{ transform: `scale(${camZoom})` }}
                muted
                playsInline
                autoPlay
              />
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="relative w-3/4 h-2/5 rounded-xl border-2 border-emerald-400/90 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]">
                  <div className="absolute left-3 right-3 top-1/2 -translate-y-1/2 h-0.5 bg-rose-500/80 shadow-[0_0_8px_rgba(244,63,94,0.9)]" />
                </div>
              </div>
            </div>
          </div>
        )}

        {lastResult && (
          <div className={`mt-4 rounded-xl border px-4 py-3 space-y-2.5 ${statusCardClass(lastResult.status)}`}>
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-sm font-bold">
                {lastResult.status === 'LOCKED_ACTIVE' && <CheckCircle2 className="w-5 h-5 shrink-0" />}
                {lastResult.status === 'PENDING_LOCK' && <Clock className="w-5 h-5 shrink-0 animate-pulse" />}
                {['NOT_FOUND', 'WRONG_BATCH', 'NOT_ENROLLED', 'ERROR', 'UNLOCKED_PAUSED'].includes(lastResult.status) && (
                  <AlertTriangle className="w-5 h-5 shrink-0" />
                )}
                <span>{lastResult.message}</span>
              </div>
              <span className="text-[11px] font-mono opacity-80 shrink-0">{lastResult.at}</span>
            </div>

            {lastResult.status === 'QR_FALLBACK_REQUIRED' && lastResult.qr?.scanUrl && (
              <div className="pt-2 border-t border-amber-500/25 flex flex-wrap items-center gap-4">
                {qrFallbackDataUrl && (
                  <img
                    src={qrFallbackDataUrl}
                    alt="Classroom QR"
                    className="w-36 h-36 rounded-xl bg-white p-1.5 border border-amber-400/50"
                  />
                )}
                <div className="text-xs text-amber-100 space-y-1 max-w-sm">
                  <div className="font-extrabold flex items-center gap-1.5 text-amber-300">
                    <QrCode className="w-4 h-4" />
                    No App Installed — Scan This QR
                  </div>
                  <p className="text-slate-300">
                    Ask <b>{lastResult.student?.name}</b> to scan this QR with their phone camera and submit.
                    Deposit &amp; On-Site Check-In will <b>auto-confirm &amp; start automatically</b> (no mentor click needed).
                  </p>
                  {lastResult.qr.sessionCode && (
                    <div className="font-mono text-[11px] text-amber-300">Code: {lastResult.qr.sessionCode}</div>
                  )}
                </div>
              </div>
            )}

            {lastResult.status === 'NOT_FOUND' && lastResult.barcode && (
              <div className="space-y-2 pt-2 border-t border-rose-500/25">
                <form onSubmit={handleLinkBarcode} className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold text-slate-200">
                    One-time link <code className="px-1.5 py-0.5 rounded bg-slate-950 text-emerald-300">{lastResult.barcode}</code> →
                  </span>
                  <input
                    type="text"
                    value={studentQuery || linkRoll}
                    onChange={(e) => { setStudentQuery(e.target.value); setLinkRoll(e.target.value); }}
                    placeholder="Search student Name or Roll No…"
                    className="px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs font-mono text-white placeholder-slate-500 focus:border-emerald-400 focus:outline-none min-w-[250px]"
                  />
                  <button
                    type="submit"
                    disabled={linking || !linkRoll.trim()}
                    className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-extrabold"
                  >
                    {linking ? 'Linking…' : 'Link by Roll No'}
                  </button>
                </form>
                {filteredLinkCandidates.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {filteredLinkCandidates.map((cand) => (
                      <button
                        key={cand._id}
                        type="button"
                        disabled={linking}
                        onClick={() => handleLinkStudentObj(cand)}
                        className="px-2.5 py-1 rounded-lg bg-slate-950 hover:bg-emerald-600/30 border border-slate-700 hover:border-emerald-400/60 text-[11px] font-semibold text-slate-100"
                      >
                        {cand.name} <span className="font-mono text-emerald-300">({cand.rollNumber || cand.email})</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </form>

      {/* Live 3-Column Status Board */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Column 1: Locked & Check-In Active */}
        <div className="rounded-2xl bg-slate-900 border border-emerald-500/25 overflow-hidden flex flex-col max-h-[460px]">
          <div className="px-4 py-3 bg-emerald-500/10 border-b border-emerald-500/20 flex items-center justify-between">
            <span className="font-extrabold text-xs uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5" /> Locked &amp; Check-In Active
            </span>
            <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-xs font-extrabold">{grouped.locked.length}</span>
          </div>
          <div className="p-3 space-y-2 overflow-y-auto flex-1">
            {grouped.locked.length === 0 ? (
              <p className="text-xs text-slate-500 text-center py-6">No confirmed locked phones yet.</p>
            ) : grouped.locked.map((row) => {
              const s = getStudent(row);
              const sid = s._id || row.studentId;
              return (
                <div key={String(sid)} className="rounded-xl bg-slate-950/70 border border-slate-800 px-3 py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-bold truncate">{s.name || 'Student'}</div>
                    <div className="text-[11px] text-slate-400 font-mono truncate">{s.rollNumber || ''}</div>
                  </div>
                  <button
                    type="button"
                    disabled={releasingId === String(sid)}
                    onClick={() => handleRelease(sid)}
                    className="px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-amber-300 text-[11px] font-bold inline-flex items-center gap-1 shrink-0"
                  >
                    <Unlock className="w-3 h-3" />
                    Release
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Column 2: Waiting for Phone Lock Confirmation */}
        <div className="rounded-2xl bg-slate-900 border border-amber-500/25 overflow-hidden flex flex-col max-h-[460px]">
          <div className="px-4 py-3 bg-amber-500/10 border-b border-amber-500/20 flex items-center justify-between">
            <span className="font-extrabold text-xs uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
              <Smartphone className="w-3.5 h-3.5" /> Waiting Phone Lock
            </span>
            <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-xs font-extrabold">{grouped.pending.length}</span>
          </div>
          <div className="p-3 space-y-2 overflow-y-auto flex-1">
            {grouped.pending.length === 0 ? (
              <p className="text-xs text-slate-500 text-center py-6">No phones waiting for lock ACK.</p>
            ) : grouped.pending.map((row) => {
              const s = getStudent(row);
              const sid = s._id || row.studentId;
              return (
                <div key={String(sid)} className="rounded-xl bg-slate-950/70 border border-amber-500/20 px-3 py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-bold truncate">{s.name || 'Student'}</div>
                    <div className="text-[11px] text-amber-300/80 font-mono truncate">{s.rollNumber || ''} • awaiting lock…</div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Column 3: Released (Break) / Paused */}
        <div className="rounded-2xl bg-slate-900 border border-rose-500/25 overflow-hidden flex flex-col max-h-[460px]">
          <div className="px-4 py-3 bg-rose-500/10 border-b border-rose-500/20 flex items-center justify-between">
            <span className="font-extrabold text-xs uppercase tracking-wider text-rose-300 flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5" /> Break / Unlocked (Paused)
            </span>
            <span className="px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 text-xs font-extrabold">{grouped.pausedOrBreak.length}</span>
          </div>
          <div className="p-3 space-y-2 overflow-y-auto flex-1">
            {grouped.pausedOrBreak.length === 0 ? (
              <p className="text-xs text-slate-500 text-center py-6">No students on break or paused.</p>
            ) : grouped.pausedOrBreak.map((row) => {
              const s = getStudent(row);
              const sid = s._id || row.studentId;
              const isTamper = row.depositStatus === 'DEPOSITED' && !row.isKioskLocked;
              return (
                <div key={String(sid)} className="rounded-xl bg-slate-950/70 border border-rose-500/25 px-3 py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-bold truncate">{s.name || 'Student'}</div>
                    <div className="text-[11px] text-rose-300 font-mono truncate">
                      {s.rollNumber || ''} • {isTamper ? 'Unlocked (Alert)' : 'On Break'}
                    </div>
                  </div>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-rose-500/15 text-rose-300 shrink-0">
                    Scan ID to resume
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Recent Scans Feed */}
      {recentScans.length > 0 && (
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-400 mb-3">Recent Scans</h2>
          <div className="space-y-1.5 max-h-48 overflow-y-auto">
            {recentScans.map((sc) => (
              <div key={sc.id} className="flex items-center justify-between text-xs px-3 py-2 rounded-lg bg-slate-950/60 border border-slate-800/80 gap-2">
                <span className="truncate">{sc.message}</span>
                <span className="font-mono text-[11px] text-slate-400 shrink-0">{sc.at}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Linked Barcodes Manager Modal */}
      {showLinkedModal && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4" onClick={() => setShowLinkedModal(false)}>
          <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-lg max-h-[80vh] flex flex-col overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-extrabold flex items-center gap-2">
                <Link2 className="w-4 h-4 text-sky-400" />
                Linked ID Card Barcodes ({linkedStudents.length})
              </h3>
              <button type="button" onClick={() => setShowLinkedModal(false)} className="p-1 rounded hover:bg-slate-800">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 overflow-y-auto space-y-2 flex-1">
              {linkedStudents.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-6">No ID card barcodes linked yet.</p>
              ) : linkedStudents.map((s) => (
                <div key={s._id} className="flex items-center justify-between rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-bold truncate">{s.name}</div>
                    <div className="text-[11px] text-slate-400 font-mono truncate">
                      {s.rollNumber || s.email} → <span className="text-emerald-300">{s.barcodeId}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleUnlinkBarcode(s._id)}
                    className="px-2 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-300 text-[11px] font-bold inline-flex items-center gap-1 shrink-0"
                  >
                    <Trash2 className="w-3 h-3" />
                    Unlink
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default BarcodeCheckIn;
