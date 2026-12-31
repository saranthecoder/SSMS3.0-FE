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
  X,
  CheckSquare,
  Square,
  ShieldCheck,
  Loader2,
  UserCheck,
  Search
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

const STAFF_UNLOCK_PIN = '0610';

const playTone = (notes = []) => {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    let offset = 0;
    notes.forEach(({ freq, dur = 0.08, type = 'sine', gainVal = 0.11, gap = 0.02 }) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(gainVal, ctx.currentTime + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + offset + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + offset);
      osc.stop(ctx.currentTime + offset + dur + 0.01);
      offset += dur + gap;
    });
    setTimeout(() => { try { ctx.close(); } catch {} }, Math.round((offset + 0.2) * 1000));
  } catch {}
};

// Crisp retail barcode scanner beep on raw capture
const playScanBeep = () => playTone([{ freq: 1280, dur: 0.07, type: 'square', gainVal: 0.06 }]);
// Bright ascending chime on successful lock / check-in
const playSuccessChime = () => playTone([
  { freq: 880, dur: 0.09, type: 'sine', gainVal: 0.12, gap: 0.015 },
  { freq: 1175, dur: 0.11, type: 'sine', gainVal: 0.12, gap: 0.015 },
  { freq: 1568, dur: 0.18, type: 'sine', gainVal: 0.12, gap: 0.0 }
]);
// Short low buzz on unlinked / error scan
const playErrorBuzz = () => playTone([
  { freq: 240, dur: 0.12, type: 'sawtooth', gainVal: 0.06, gap: 0.03 },
  { freq: 185, dur: 0.15, type: 'sawtooth', gainVal: 0.06, gap: 0.0 }
]);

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
  const [camMirror, setCamMirror] = useState(true);
  const [linkRoll, setLinkRoll] = useState('');
  const [linking, setLinking] = useState(false);
  const [batchStudents, setBatchStudents] = useState([]);
  const [studentQuery, setStudentQuery] = useState('');
  const [manualLinkBarcode, setManualLinkBarcode] = useState('');
  const [manualLinkRoll, setManualLinkRoll] = useState('');
  const [qrFallbackDataUrl, setQrFallbackDataUrl] = useState('');
  const [releasingAll, setReleasingAll] = useState(false);
  const [selectedLockedIds, setSelectedLockedIds] = useState([]);
  const [pinModal, setPinModal] = useState(null); // { mode: 'single'|'selected'|'all', studentIds: string[], students: [{id,name,roll}], label: string }
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');
  const [pinSubmitting, setPinSubmitting] = useState(false);
  const [unlockProgress, setUnlockProgress] = useState(null);
  const unlockCancelRef = useRef(false);
  const [scanQueueCount, setScanQueueCount] = useState(0);
  const [retryingId, setRetryingId] = useState('');
  const [retryingAll, setRetryingAll] = useState(false);
  const [exceptionId, setExceptionId] = useState('');
  const [removingPendingId, setRemovingPendingId] = useState('');
  const [showManualModal, setShowManualModal] = useState(false);
  const [manualSearch, setManualSearch] = useState('');
  const [manualReason, setManualReason] = useState('Manual On-Site Check-In (No Mobile / ID Card)');
  const [selectedManualIds, setSelectedManualIds] = useState([]);
  const [manualBulkProgress, setManualBulkProgress] = useState(null);
  const manualCancelRef = useRef(false);
  const [tickNow, setTickNow] = useState(() => Date.now());
  const [showLinkedModal, setShowLinkedModal] = useState(false);
  const [successOverlay, setSuccessOverlay] = useState(null); // { title, name, roll, subtitle, tone }
  const overlayTimerRef = useRef(null);
  const lastPopupByStudentRef = useRef(new Map()); // sid -> { kind, ts } for strict 60s anti-spam cooldown
  const inputRef = useRef(null);
  const pinInputRef = useRef(null);

  const showSuccessPopup = useCallback(({ title, name = '', roll = '', subtitle = '', tone = 'emerald', studentId = '', kind = '', cooldownMs = 60000 }) => {
    const dedupeKey = studentId ? `${studentId}:${kind || title}` : '';
    if (dedupeKey) {
      const nowMs = Date.now();
      const prevTs = lastPopupByStudentRef.current.get(dedupeKey) || 0;
      if (nowMs - prevTs < cooldownMs) return false;
      lastPopupByStudentRef.current.set(dedupeKey, nowMs);
      if (lastPopupByStudentRef.current.size > 500) {
        const firstKey = lastPopupByStudentRef.current.keys().next().value;
        if (firstKey) lastPopupByStudentRef.current.delete(firstKey);
      }
    }
    if (overlayTimerRef.current) clearTimeout(overlayTimerRef.current);
    setSuccessOverlay({ title, name, roll, subtitle, tone, id: Date.now() });
    overlayTimerRef.current = setTimeout(() => {
      setSuccessOverlay(null);
    }, 2600);
    return true;
  }, []);

  useEffect(() => () => {
    if (overlayTimerRef.current) clearTimeout(overlayTimerRef.current);
  }, []);
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const scanLoopRef = useRef(null);
  const controlsRef = useRef(null);
  const camZoomRef = useRef(1.5);
  const lastCamCodeRef = useRef({ code: '', at: 0 });
  const loadDepositsInFlightRef = useRef(false);
  const scanQueueRef = useRef([]);
  const queueWorkersRef = useRef(0);
  const recentCodeMapRef = useRef(new Map());

  useEffect(() => { camZoomRef.current = camZoom; }, [camZoom]);

  const focusScanner = useCallback((evt) => {
    // Never steal focus when clicking/typing inside another input, form, button, select, or modal!
    if (evt?.target?.closest?.('input, textarea, select, button, form, a, [data-no-refocus]')) {
      return;
    }
    setTimeout(() => {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (inputRef.current) inputRef.current.focus();
    }, 60);
  }, []);

  const loadDeposits = useCallback(async (silent = false) => {
    if (silent && loadDepositsInFlightRef.current) return;
    loadDepositsInFlightRef.current = true;
    try {
      if (!silent) setLoading(true);
      // light=1 skips heavy logs populate & profileImage payloads for fast check-in board refreshes
      const params = batchId && batchId !== 'all' ? { batchId, light: 1 } : { light: 1 };
      const { data } = await axios.get('/mobile-deposit/all', { params });
      const rows = Array.isArray(data?.deposits)
        ? data.deposits
        : (Array.isArray(data?.students) ? data.students : []);
      setDeposits(rows);
    } catch {
      if (!silent) setDeposits([]);
    } finally {
      loadDepositsInFlightRef.current = false;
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
        const targetSid = String(payload.studentId);
        const nowStr = new Date().toLocaleTimeString();
        setLastResult((prev) => {
          if (!prev) return prev;
          const prevSid = String(prev.student?._id || prev.studentId || '');
          if (prevSid !== targetSid) return prev;
          const labelName = prev.student?.name || 'Student';
          const labelRoll = prev.student?.rollNumber ? ` (${prev.student.rollNumber})` : '';
          if (payload.depositStatus === 'DEPOSITED' && payload.action === 'LOCKED_CONFIRMED') {
            return {
              ...prev,
              status: 'LOCKED_ACTIVE',
              message: `${labelName}${labelRoll} — Phone locked & Check-In active!`,
              at: nowStr
            };
          }
          if (payload.action === 'PHONE_UNLOCKED_PAUSED' || payload.action === 'MOBILE_LOCK_TAMPERED') {
            return {
              ...prev,
              status: 'UNLOCKED_PAUSED',
              message: `${labelName}${labelRoll} — Phone unlocked! Check-In paused.`,
              at: nowStr
            };
          }
          if (payload.depositStatus === 'RELEASED') {
            return {
              ...prev,
              status: 'RELEASED',
              message: `${labelName}${labelRoll} — Released (break). Check-In paused.`,
              at: nowStr
            };
          }
          return prev;
        });
        let newlyConfirmedStudent = null;
        setRecentScans((prev) =>
          prev.map((item) => {
            if (String(item.student?._id || '') !== targetSid) return item;
            if (payload.depositStatus === 'DEPOSITED' && payload.action === 'LOCKED_CONFIRMED') {
              // Only record transition if this scan wasn't already LOCKED_ACTIVE
              if (item.status !== 'LOCKED_ACTIVE' && !newlyConfirmedStudent) {
                newlyConfirmedStudent = item.student || { _id: targetSid, name: 'Student', rollNumber: '' };
              }
              return {
                ...item,
                status: 'LOCKED_ACTIVE',
                message: `${item.student?.name || 'Student'} — Phone locked & Check-In active!`,
                at: nowStr
              };
            }
            if (payload.action === 'PHONE_UNLOCKED_PAUSED' || payload.action === 'MOBILE_LOCK_TAMPERED') {
              return {
                ...item,
                status: 'UNLOCKED_PAUSED',
                message: `${item.student?.name || 'Student'} — Phone unlocked! Check-In paused.`,
                at: nowStr
              };
            }
            if (payload.depositStatus === 'RELEASED') {
              return {
                ...item,
                status: 'RELEASED',
                message: `${item.student?.name || 'Student'} — Released (break). Check-In paused.`,
                at: nowStr
              };
            }
            return item;
          })
        );
        // Side effects strictly OUTSIDE state updater + guarded by 60s per-student cooldown!
        if (newlyConfirmedStudent) {
          const shown = showSuccessPopup({
            title: 'PHONE LOCKED • CHECK-IN ACTIVE',
            name: newlyConfirmedStudent.name || 'Student',
            roll: newlyConfirmedStudent.rollNumber || '',
            subtitle: 'Mobile confirmed locked & On-Site timer started!',
            tone: 'emerald',
            studentId: targetSid,
            kind: 'LOCKED_ACTIVE',
            cooldownMs: 60000
          });
          if (shown) playSuccessChime();
        }
      }
      loadDeposits(true);
    };
    socket.on('mobile-deposit-updated', onDepositUpdate);
    socket.on('mobile-collection-updated', onDepositUpdate);
    return () => {
      socket.off('mobile-deposit-updated', onDepositUpdate);
      socket.off('mobile-collection-updated', onDepositUpdate);
    };
  }, [socket, loadDeposits, showSuccessPopup]);

  const executeSingleScan = useCallback(async ({ code, retry = false }) => {
    const startAt = new Date().toLocaleTimeString();
    setLastResult({
      id: `scanning-${Date.now()}-${code}`,
      barcode: code,
      at: startAt,
      status: 'PENDING_LOCK',
      message: `${retry ? 'Retrying lock for' : 'Detected'} "${code}" — processing…`
    });
    try {
      const { data } = await axios.post('/mobile-deposit/barcode-scan', {
        barcode: code,
        batchId: batchId && batchId !== 'all' ? batchId : undefined,
        retry: retry || undefined
      });
      const entry = {
        id: `${Date.now()}-${code}`,
        barcode: code,
        at: new Date().toLocaleTimeString(),
        ...data
      };
      setLastResult(entry);
      setRecentScans((prev) => [entry, ...prev].slice(0, 25));
      if (data?.status === 'LOCKED_ACTIVE') {
        playSuccessChime();
        showSuccessPopup({
          title: data.isException ? 'EXCEPTION ACTIVE' : 'CHECK-IN ACTIVE',
          name: data.student?.name || 'Student',
          roll: data.student?.rollNumber || code,
          subtitle: data.message || 'Phone locked & On-Site timer running!',
          tone: 'emerald'
        });
      } else if (data?.status === 'PENDING_LOCK') {
        playSuccessChime();
        showSuccessPopup({
          title: retry ? 'LOCK RETRIED' : 'ID SCANNED — LOCK SENT',
          name: data.student?.name || 'Student',
          roll: data.student?.rollNumber || code,
          subtitle: 'Waiting for phone lock confirmation to start timer…',
          tone: 'amber'
        });
      } else if (data?.status === 'WFH_EXEMPT') {
        playSuccessChime();
        showSuccessPopup({
          title: 'WFH TODAY',
          name: data.student?.name || 'Student',
          roll: data.student?.rollNumber || code,
          subtitle: 'No mobile lock needed — WFH check-in unaffected.',
          tone: 'sky'
        });
      } else if (data?.status === 'QR_FALLBACK_REQUIRED') {
        playScanBeep();
        showSuccessPopup({
          title: 'NO APP • AWAITING EXCEPTION',
          name: data.student?.name || 'Student',
          roll: data.student?.rollNumber || code,
          subtitle: 'Click "Accept Exception" to start Check-In (or scan Classroom QR).',
          tone: 'amber'
        });
      }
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
      setRecentScans((prev) => [entry, ...prev].slice(0, 25));
      playErrorBuzz();
    }
  }, [batchId, loadDeposits, showSuccessPopup]);

  const drainScanQueue = useCallback(() => {
    const MAX_CONCURRENT = 3;
    while (queueWorkersRef.current < MAX_CONCURRENT && scanQueueRef.current.length > 0) {
      const next = scanQueueRef.current.shift();
      queueWorkersRef.current += 1;
      setScanQueueCount(scanQueueRef.current.length + queueWorkersRef.current);
      setScanning(true);

      executeSingleScan(next).finally(() => {
        queueWorkersRef.current = Math.max(0, queueWorkersRef.current - 1);
        const remaining = scanQueueRef.current.length + queueWorkersRef.current;
        setScanQueueCount(remaining);
        if (scanQueueRef.current.length > 0) {
          drainScanQueue();
        } else if (queueWorkersRef.current === 0) {
          setScanning(false);
          focusScanner();
        }
      });
    }
  }, [executeSingleScan, focusScanner]);

  const processBarcode = useCallback(async (rawCode, opts = {}) => {
    const code = String(rawCode || '').trim();
    if (!code) return;
    const isRetry = Boolean(opts?.retry);
    const now = Date.now();
    const key = code.toLowerCase();
    const prevAt = recentCodeMapRef.current.get(key) || 0;
    if (!isRetry && now - prevAt < 2500) return;
    recentCodeMapRef.current.set(key, now);
    if (!isRetry) setBarcode('');
    scanQueueRef.current.push({ code, retry: isRetry });
    setScanQueueCount(scanQueueRef.current.length + queueWorkersRef.current);
    drainScanQueue();
  }, [drainScanQueue]);

  const handleRetryLock = async (row) => {
    const s = row?.studentId && typeof row.studentId === 'object' ? row.studentId : row || {};
    const sid = String(s._id || row.studentId || '');
    const code = String(row.barcodeId || s.barcodeId || s.rollNumber || row.rollNumber || s.email || '').trim();
    if (!sid || !code) return;
    setRetryingId(sid);
    try {
      await executeSingleScan({ code, retry: true });
    } finally {
      setRetryingId('');
      focusScanner();
    }
  };

  const handleRemovePending = async (row) => {
    const s = getStudent(row);
    const sid = String(s._id || row?.studentId || '');
    if (!sid || removingPendingId === sid) return;
    setRemovingPendingId(sid);
    try {
      const { data } = await axios.post(`/mobile-deposit/cancel-pending/${sid}`);
      // Clear scan debounce so the student can immediately scan & retry right away
      if (s.rollNumber) recentCodeMapRef.current.delete(String(s.rollNumber).trim().toLowerCase());
      if (s.barcodeId) recentCodeMapRef.current.delete(String(s.barcodeId).trim().toLowerCase());
      // Optimistically remove from Waiting Phone Lock column
      setDeposits((prev) =>
        prev.map((item) => {
          const rSid = String((item?.studentId && item.studentId._id) || item?.studentId || '');
          if (rSid !== sid) return item;
          return {
            ...item,
            depositStatus: 'NOT_DEPOSITED',
            isKioskLocked: false,
            pendingSince: null
          };
        })
      );
      setLastResult({
        id: `removed-${Date.now()}-${sid}`,
        at: new Date().toLocaleTimeString(),
        status: 'REMOVED',
        student: { _id: sid, name: s.name || 'Student', rollNumber: s.rollNumber || '' },
        message: data?.message || `${s.name || 'Student'} removed from Waiting Phone Lock — ready to scan again.`
      });
    } catch (err) {
      setLastResult({
        id: `err-rem-${Date.now()}`,
        at: new Date().toLocaleTimeString(),
        status: 'ERROR',
        message: err?.response?.data?.message || 'Could not remove student from waiting queue.'
      });
      playErrorBuzz();
    } finally {
      setRemovingPendingId('');
      focusScanner();
    }
  };

  const handleAcceptException = async (studentObj, customReason = '') => {
    const sid = String(studentObj?._id || studentObj?.studentId || studentObj?.id || '');
    if (!sid || exceptionId === sid) return;
    setExceptionId(sid);
    try {
      const resolvedReason = String(customReason || 'Phone cannot run app — Mentor approved exception').trim();
      const { data } = await axios.post('/mobile-deposit/exception-checkin', {
        studentId: sid,
        batchId: batchId && batchId !== 'all' ? batchId : undefined,
        reason: resolvedReason
      });
      const nowStr = new Date().toLocaleTimeString();
      if (data?.status === 'WFH_EXEMPT') {
        const wfhEntry = {
          id: `wfh-${Date.now()}-${sid}`,
          at: nowStr,
          status: 'WFH_EXEMPT',
          student: data?.student || { _id: sid, name: studentObj?.name || 'Student', rollNumber: studentObj?.rollNumber || '' },
          message: data?.message || `${studentObj?.name || 'Student'} is WFH-only today — no manual check-in needed.`
        };
        setLastResult(wfhEntry);
        setRecentScans((prev) => [wfhEntry, ...prev].slice(0, 25));
        return;
      }
      const isManual = /manual/i.test(resolvedReason);
      const entry = {
        id: `exc-${Date.now()}-${sid}`,
        at: nowStr,
        status: data?.status || 'LOCKED_ACTIVE',
        isException: true,
        student: data?.student || { _id: sid, name: studentObj?.name || 'Student', rollNumber: studentObj?.rollNumber || '' },
        message: data?.message || `${studentObj?.name || 'Student'} — ${isManual ? 'Manual On-Site Check-In started!' : 'Exception approved & Check-In started!'}`
      };
      setLastResult(entry);
      setRecentScans((prev) => [entry, ...prev].slice(0, 25));
      setQrFallbackDataUrl('');

      // Optimistic instant move into Locked & Check-In Active (zero wait for board refresh!)
      setDeposits((prev) => {
        let found = false;
        const next = prev.map((row) => {
          const rSid = String((row?.studentId && row.studentId._id) || row?.studentId || '');
          if (rSid !== sid) return row;
          found = true;
          return {
            ...row,
            depositStatus: 'DEPOSITED',
            isKioskLocked: true,
            lockMode: 'MENTOR_EXCEPTION',
            pendingSince: null,
            lastTamperReason: '',
            depositTime: new Date().toISOString()
          };
        });
        if (!found) {
          next.unshift({
            studentId: sid,
            name: entry.student?.name || 'Student',
            rollNumber: entry.student?.rollNumber || '',
            depositStatus: 'DEPOSITED',
            isKioskLocked: true,
            lockMode: 'MENTOR_EXCEPTION',
            depositTime: new Date().toISOString()
          });
        }
        return next;
      });

      playSuccessChime();
      showSuccessPopup({
        title: isManual ? 'MANUAL CHECK-IN STARTED' : 'EXCEPTION APPROVED • CHECK-IN STARTED',
        name: entry.student?.name || 'Student',
        roll: entry.student?.rollNumber || '',
        subtitle: 'On-Site Check-In timer started automatically (No Mobile / ID required)!',
        tone: 'emerald'
      });
      loadDeposits(true);
    } catch (err) {
      const errMsg = err?.response?.data?.message || 'Unable to start manual check-in.';
      setLastResult({
        id: `exc-err-${Date.now()}`,
        at: new Date().toLocaleTimeString(),
        status: 'ERROR',
        message: errMsg
      });
      playErrorBuzz();
    } finally {
      setExceptionId('');
      focusScanner();
    }
  };

  const toggleManualStudent = (sid) => {
    const id = String(sid);
    setSelectedManualIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleBulkManualCheckIn = async (eligibleStudents) => {
    const targets = (eligibleStudents || []).filter((st) => selectedManualIds.includes(String(st._id)));
    if (targets.length === 0 || manualBulkProgress?.running) return;
    const resolvedReason = manualReason.trim() || 'Manual On-Site Check-In (No Mobile / ID Card)';
    manualCancelRef.current = false;
    let okCount = 0;
    let wfhCount = 0;
    let failCount = 0;
    const succeededIds = new Set();

    setManualBulkProgress({
      done: 0,
      total: targets.length,
      currentName: targets[0]?.name || '',
      okCount: 0,
      wfhCount: 0,
      failCount: 0,
      running: true,
      stopped: false,
      items: []
    });

    let completedCount = 0;
    let nextIdx = 0;
    const CONCURRENCY = Math.min(3, targets.length);

    const worker = async () => {
      while (true) {
        if (manualCancelRef.current) break;
        const myIdx = nextIdx;
        nextIdx += 1;
        if (myIdx >= targets.length) break;

        const st = targets[myIdx];
        const sid = String(st._id);
        setManualBulkProgress((prev) => (prev ? { ...prev, currentName: st.name || 'Student' } : prev));

        let itemStatus = 'ok';
        let note = 'Check-In started';
        try {
          const { data } = await axios.post('/mobile-deposit/exception-checkin', {
            studentId: sid,
            batchId: batchId && batchId !== 'all' ? batchId : undefined,
            reason: resolvedReason
          });
          if (data?.status === 'WFH_EXEMPT') {
            itemStatus = 'wfh';
            note = 'WFH exempt';
            wfhCount += 1;
          } else {
            okCount += 1;
            succeededIds.add(sid);
            // Optimistic row move so cards flip active immediately as each student finishes
            setDeposits((prev) => {
              let found = false;
              const next = prev.map((row) => {
                const rSid = String((row?.studentId && row.studentId._id) || row?.studentId || '');
                if (rSid !== sid) return row;
                found = true;
                return {
                  ...row,
                  depositStatus: 'DEPOSITED',
                  isKioskLocked: true,
                  lockMode: 'MENTOR_EXCEPTION',
                  pendingSince: null,
                  lastTamperReason: '',
                  depositTime: new Date().toISOString()
                };
              });
              if (!found) {
                next.unshift({
                  studentId: sid,
                  name: st.name || 'Student',
                  rollNumber: st.rollNumber || '',
                  depositStatus: 'DEPOSITED',
                  isKioskLocked: true,
                  lockMode: 'MENTOR_EXCEPTION',
                  depositTime: new Date().toISOString()
                });
              }
              return next;
            });
          }
          const entry = {
            id: `bulk-exc-${Date.now()}-${sid}`,
            at: new Date().toLocaleTimeString(),
            status: data?.status || 'LOCKED_ACTIVE',
            isException: itemStatus === 'ok',
            student: data?.student || { _id: sid, name: st.name, rollNumber: st.rollNumber || '' },
            message: data?.message || `${st.name} — Manual On-Site Check-In started!`
          };
          setRecentScans((prev) => [entry, ...prev].slice(0, 25));
        } catch (err) {
          itemStatus = 'error';
          note = err?.response?.data?.message || 'Failed';
          failCount += 1;
        }

        completedCount += 1;
        const doneNow = completedCount;
        const okNow = okCount;
        const wfhNow = wfhCount;
        const failNow = failCount;
        setManualBulkProgress((prev) => (prev ? {
          ...prev,
          done: doneNow,
          okCount: okNow,
          wfhCount: wfhNow,
          failCount: failNow,
          items: [{ id: sid, name: st.name, roll: st.rollNumber || '', status: itemStatus, note }, ...prev.items]
        } : prev));
      }
    };

    await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
    const wasStopped = manualCancelRef.current;

    setManualBulkProgress((prev) => (prev ? { ...prev, running: false, stopped: wasStopped } : prev));
    setSelectedManualIds((prev) => prev.filter((id) => !succeededIds.has(id)));
    if (okCount > 0) {
      playSuccessChime();
      showSuccessPopup({
        title: `MANUAL CHECK-IN (${okCount}/${targets.length})`,
        name: okCount === 1 ? (targets[0]?.name || 'Student') : `${okCount} students checked in`,
        subtitle: wfhCount > 0 ? `${wfhCount} WFH student(s) skipped safely.` : 'On-Site Check-In timers started!',
        tone: 'emerald'
      });
    } else if (failCount > 0) {
      playErrorBuzz();
    }
    loadDeposits(true);
  };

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

  const openPinUnlockModal = useCallback(({ mode, studentIds, students = [], label }) => {
    const cleanIds = [...new Set((studentIds || []).map(String).filter(Boolean))];
    if (cleanIds.length === 0) return;
    const studentMap = new Map(
      (students || []).map((st) => [String(st.id), st])
    );
    const orderedStudents = cleanIds.map((id) => studentMap.get(id) || { id, name: 'Student', roll: '' });
    unlockCancelRef.current = false;
    setUnlockProgress(null);
    setPinInput('');
    setPinError('');
    setPinModal({ mode, studentIds: cleanIds, students: orderedStudents, label });
    setTimeout(() => {
      if (pinInputRef.current) pinInputRef.current.focus();
    }, 50);
  }, []);

  const closePinModal = useCallback(() => {
    if (pinSubmitting) return;
    unlockCancelRef.current = false;
    setUnlockProgress(null);
    setPinModal(null);
    setPinInput('');
    setPinError('');
    focusScanner();
  }, [pinSubmitting, focusScanner]);

  const executePinUnlock = async (e) => {
    if (e) e.preventDefault();
    if (!pinModal || pinSubmitting) return;
    const trimmedPin = String(pinInput || '').trim();
    if (trimmedPin !== STAFF_UNLOCK_PIN) {
      setPinError('Invalid PIN! Enter 0610 to unlock and pause Check-In.');
      playErrorBuzz();
      setPinInput('');
      if (pinInputRef.current) pinInputRef.current.focus();
      return;
    }

    const { mode, studentIds, students = [], label } = pinModal;
    const targetItems = students.length > 0
      ? students
      : studentIds.map((id) => ({ id: String(id), name: mode === 'single' ? label : 'Student', roll: '' }));

    unlockCancelRef.current = false;
    setPinError('');
    setPinSubmitting(true);
    if (mode === 'all' || mode === 'selected') setReleasingAll(true);
    else if (targetItems[0]?.id) setReleasingId(targetItems[0].id);

    setUnlockProgress({
      total: targetItems.length,
      completed: 0,
      failed: 0,
      currentId: targetItems[0]?.id || '',
      done: false,
      cancelled: false,
      items: targetItems.map((st) => ({
        id: String(st.id),
        name: st.name || 'Student',
        roll: st.roll || '',
        status: 'pending',
        error: ''
      }))
    });

    const unlockedIds = [];
    let completed = 0;
    let failed = 0;
    let cancelled = false;

    try {
      for (const st of targetItems) {
        if (unlockCancelRef.current) {
          cancelled = true;
          break;
        }
        const sid = String(st.id);
        setReleasingId(sid);
        setUnlockProgress((prev) => prev ? {
          ...prev,
          currentId: sid,
          items: prev.items.map((it) => (it.id === sid ? { ...it, status: 'unlocking', error: '' } : it))
        } : prev);

        try {
          await axios.post(`/mobile-deposit/release/${sid}`, { pin: trimmedPin });
          completed += 1;
          unlockedIds.push(sid);
          setUnlockProgress((prev) => prev ? {
            ...prev,
            completed,
            items: prev.items.map((it) => (it.id === sid ? { ...it, status: 'done', error: '' } : it))
          } : prev);
        } catch (err) {
          failed += 1;
          const errMsg = err?.response?.data?.message || 'Unlock failed';
          setUnlockProgress((prev) => prev ? {
            ...prev,
            failed,
            items: prev.items.map((it) => (it.id === sid ? { ...it, status: 'error', error: errMsg } : it))
          } : prev);
        }
      }

      setUnlockProgress((prev) => prev ? {
        ...prev,
        currentId: '',
        done: true,
        cancelled
      } : prev);

      if (unlockedIds.length > 0) {
        const nowStr = new Date().toLocaleTimeString();
        const unlockedSet = new Set(unlockedIds);
        setSelectedLockedIds((prev) => prev.filter((id) => !unlockedSet.has(String(id))));
        const msg = mode === 'single' && failed === 0
          ? `${targetItems[0]?.name || label} — Mobile unlocked & On-Site Check-In paused.`
          : `Unlocked ${completed}/${targetItems.length} mobile(s)${failed > 0 ? ` (${failed} failed)` : ''}${cancelled ? ' (stopped)' : ''} — On-Site Check-In paused (WFH untouched).`;
        setLastResult({
          id: `rel-${Date.now()}`,
          at: nowStr,
          status: failed > 0 && completed === 0 ? 'ERROR' : 'RELEASED',
          message: msg
        });
        setRecentScans((prev) => [{
          id: `rel-${Date.now()}`,
          at: nowStr,
          status: failed > 0 && completed === 0 ? 'ERROR' : 'RELEASED',
          message: msg
        }, ...prev].slice(0, 20));
        await loadDeposits(true);
      }

      if (failed === 0 && !cancelled) {
        playSuccessChime();
        showSuccessPopup({
          title: 'UNLOCKED • CHECK-IN PAUSED',
          name: mode === 'single' ? (targetItems[0]?.name || label) : `${completed} Mobile(s)`,
          roll: mode === 'single' ? (targetItems[0]?.roll || '') : '',
          subtitle: 'Phone unlocked & On-Site timer placed on Hold (WFH untouched).',
          tone: 'amber'
        });
        setTimeout(() => {
          setPinModal(null);
          setUnlockProgress(null);
          setPinInput('');
          setPinError('');
          focusScanner();
        }, 900);
      } else {
        playErrorBuzz();
      }
    } finally {
      setPinSubmitting(false);
      setReleasingAll(false);
      setReleasingId('');
    }
  };

  const buildLockedStudentItems = (rows) =>
    (rows || []).map((row) => {
      const s = row?.studentId && typeof row.studentId === 'object' ? row.studentId : row || {};
      return {
        id: String(s._id || row.studentId || ''),
        name: s.name || 'Student',
        roll: s.rollNumber || ''
      };
    }).filter((x) => Boolean(x.id));

  const handleReleaseAllBreak = () => {
    if (releasingAll || grouped.locked.length === 0) return;
    const students = buildLockedStudentItems(grouped.locked);
    openPinUnlockModal({
      mode: 'all',
      studentIds: students.map((s) => s.id),
      students,
      label: `all ${students.length} locked mobile(s)`
    });
  };

  const handleReleaseSelected = () => {
    if (releasingAll || selectedLockedIds.length === 0) return;
    const idSet = new Set(selectedLockedIds.map(String));
    const students = buildLockedStudentItems(grouped.locked).filter((s) => idSet.has(s.id));
    openPinUnlockModal({
      mode: 'selected',
      studentIds: students.length > 0 ? students.map((s) => s.id) : selectedLockedIds,
      students,
      label: `${selectedLockedIds.length} selected mobile(s)`
    });
  };

  const toggleSelectLocked = (sid) => {
    const cleanId = String(sid || '');
    if (!cleanId) return;
    setSelectedLockedIds((prev) =>
      prev.includes(cleanId) ? prev.filter((id) => id !== cleanId) : [...prev, cleanId]
    );
  };

  const toggleSelectAllLocked = () => {
    const allIds = grouped.locked.map((r) => String((r.studentId && r.studentId._id) || r.studentId)).filter(Boolean);
    const allSelected = allIds.length > 0 && allIds.every((id) => selectedLockedIds.includes(id));
    setSelectedLockedIds(allSelected ? [] : allIds);
  };

  const handleUnlinkBarcode = async (studentId) => {
    try {
      await axios.delete(`/mobile-deposit/link-barcode/${studentId}`);
      loadBatchStudents();
    } catch {}
  };

  const handleManualLinkSubmit = async (e) => {
    e.preventDefault();
    const bc = manualLinkBarcode.trim();
    const roll = manualLinkRoll.trim();
    if (!bc || !roll || linking) return;
    setLinking(true);
    try {
      const { data } = await axios.post('/mobile-deposit/link-barcode', {
        barcode: bc,
        rollNumber: roll,
        batchId: batchId && batchId !== 'all' ? batchId : undefined
      });
      setManualLinkBarcode('');
      setManualLinkRoll('');
      await loadBatchStudents();
      loadDeposits(true);
      setLastResult({
        id: `${Date.now()}-${bc}`,
        barcode: bc,
        at: new Date().toLocaleTimeString(),
        ...data
      });
    } catch (err) {
      setLastResult({
        id: `${Date.now()}-${bc}`,
        barcode: bc,
        at: new Date().toLocaleTimeString(),
        status: 'ERROR',
        message: err?.response?.data?.message || 'Could not link barcode. Check Roll Number.'
      });
    } finally {
      setLinking(false);
    }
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
      setRecentScans((prev) => [entry, ...prev].slice(0, 25));
      if (data?.status === 'LOCKED_ACTIVE') {
        playSuccessChime();
        showSuccessPopup({
          title: 'CHECK-IN ACTIVE',
          name: data.student?.name || 'Student',
          roll: data.student?.rollNumber || unlinkedCode,
          subtitle: data.message || 'Phone locked & On-Site timer running!',
          tone: 'emerald'
        });
      } else if (data?.status === 'PENDING_LOCK') {
        playSuccessChime();
        showSuccessPopup({
          title: 'ID SCANNED — LOCK SENT',
          name: data.student?.name || 'Student',
          roll: data.student?.rollNumber || unlinkedCode,
          subtitle: 'Waiting for phone lock confirmation to start timer…',
          tone: 'amber'
        });
      } else if (data?.status === 'WFH_EXEMPT') {
        playSuccessChime();
        showSuccessPopup({
          title: 'WFH TODAY',
          name: data.student?.name || 'Student',
          roll: data.student?.rollNumber || unlinkedCode,
          subtitle: 'No mobile lock needed — WFH check-in unaffected.',
          tone: 'sky'
        });
      } else if (data?.status === 'QR_FALLBACK_REQUIRED') {
        playScanBeep();
        showSuccessPopup({
          title: 'NO APP • AWAITING EXCEPTION',
          name: data.student?.name || 'Student',
          roll: data.student?.rollNumber || unlinkedCode,
          subtitle: 'Click "Accept Exception" to start Check-In (or scan Classroom QR).',
          tone: 'amber'
        });
      }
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

  const handleRelease = (studentId, studentName = 'Student', studentRoll = '') => {
    if (!studentId) return;
    const sid = String(studentId);
    openPinUnlockModal({
      mode: 'single',
      studentIds: [sid],
      students: [{ id: sid, name: studentName || 'Student', roll: studentRoll || '' }],
      label: studentName || 'Student'
    });
  };

  const grouped = useMemo(() => {
    const locked = [];
    const pending = [];
    const pausedOrBreak = [];
    for (const row of deposits) {
      const st = row?.depositStatus || 'NOT_DEPOSITED';
      const isLocked = Boolean(row?.isKioskLocked);
      // STRICT: PENDING_LOCK stays in WAITING PHONE LOCK until server confirms depositStatus === 'DEPOSITED'
      if (st === 'DEPOSITED' && isLocked) locked.push(row);
      else if (st === 'PENDING_LOCK') pending.push(row);
      else if (st === 'RELEASED' || st === 'PENDING_RELEASE' || st === 'EMERGENCY_UNLOCKED' || (st === 'DEPOSITED' && !isLocked)) {
        pausedOrBreak.push(row);
      }
    }
    return { locked, pending, pausedOrBreak };
  }, [deposits]);

  useEffect(() => {
    const validIds = new Set(
      grouped.locked.map((row) => String((row?.studentId && row.studentId._id) || row?.studentId || '')).filter(Boolean)
    );
    setSelectedLockedIds((prev) => {
      const next = prev.filter((id) => validIds.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [grouped.locked]);

  // Self-heal when Socket.IO is offline/on a different cluster node:
  // poll every 2s while any student is in WAITING PHONE LOCK, and update banner/history/popup on lock!
  const prevPendingIdsRef = useRef(new Set());
  useEffect(() => {
    const prevSet = prevPendingIdsRef.current;
    const lockedNow = grouped.locked;
    const lockedMap = new Map();
    const nowStr = new Date().toLocaleTimeString();

    for (const row of lockedNow) {
      const s = row?.studentId && typeof row.studentId === 'object' ? row.studentId : row || {};
      const sid = String(s._id || row.studentId || '');
      if (!sid) continue;
      lockedMap.set(sid, s);
      if (prevSet.has(sid)) {
        const shown = showSuccessPopup({
          title: 'PHONE LOCKED • CHECK-IN ACTIVE',
          name: s.name || 'Student',
          roll: s.rollNumber || '',
          subtitle: 'Mobile confirmed locked & On-Site timer started!',
          tone: 'emerald',
          studentId: sid,
          kind: 'LOCKED_ACTIVE',
          cooldownMs: 60000
        });
        if (shown) playSuccessChime();
      }
    }

    if (lockedMap.size > 0) {
      const resolveLockedStudent = (entry) => {
        const entrySid = String(entry?.student?._id || entry?.studentId || '');
        if (entrySid && lockedMap.has(entrySid)) return lockedMap.get(entrySid);
        const bc = String(entry?.barcode || '').trim().toLowerCase();
        if (bc) {
          for (const s of lockedMap.values()) {
            const roll = String(s.rollNumber || '').trim().toLowerCase();
            const card = String(s.barcodeId || '').trim().toLowerCase();
            if ((roll && roll === bc) || (card && card === bc)) return s;
          }
        }
        return null;
      };

      setLastResult((prev) => {
        if (!prev || prev.status !== 'PENDING_LOCK') return prev;
        const s = resolveLockedStudent(prev);
        if (!s) return prev;
        const labelName = s.name || prev.student?.name || 'Student';
        const labelRoll = s.rollNumber || prev.student?.rollNumber;
        return {
          ...prev,
          status: 'LOCKED_ACTIVE',
          student: prev.student || s,
          message: `${labelName}${labelRoll ? ` (${labelRoll})` : ''} — Phone locked & Check-In active!`,
          at: nowStr
        };
      });

      setRecentScans((prev) => {
        let changed = false;
        const next = prev.map((item) => {
          if (item.status !== 'PENDING_LOCK') return item;
          const s = resolveLockedStudent(item);
          if (!s) return item;
          changed = true;
          const labelName = s.name || item.student?.name || 'Student';
          const labelRoll = s.rollNumber || item.student?.rollNumber;
          return {
            ...item,
            status: 'LOCKED_ACTIVE',
            student: item.student || s,
            message: `${labelName}${labelRoll ? ` (${labelRoll})` : ''} — Phone locked & Check-In active!`,
            at: nowStr
          };
        });
        return changed ? next : prev;
      });
    }

    prevPendingIdsRef.current = new Set(
      grouped.pending.map((row) => String((row?.studentId && row.studentId._id) || row?.studentId || ''))
    );
  }, [grouped.locked, grouped.pending, showSuccessPopup]);

  const handleRetryAllPending = async () => {
    if (retryingAll) return;
    const enrolledPending = grouped.pending.filter(
      (r) => r?.deviceEnrollmentStatus && r.deviceEnrollmentStatus !== 'NOT_ENROLLED' && r?.lastTamperReason !== 'NO_APP_AWAITING_EXCEPTION'
    );
    if (enrolledPending.length === 0) return;
    setRetryingAll(true);
    try {
      for (const row of enrolledPending) {
        const s = getStudent(row);
        const code = String(row.barcodeId || s.barcodeId || s.rollNumber || row.rollNumber || s.email || '').trim();
        if (code) await executeSingleScan({ code, retry: true });
      }
    } finally {
      setRetryingAll(false);
      focusScanner();
    }
  };

  useEffect(() => {
    if (grouped.pending.length === 0) return undefined;
    const pollTimer = setInterval(() => {
      if (!document.hidden) loadDeposits(true);
    }, 3000);
    const tickTimer = setInterval(() => {
      if (!document.hidden) setTickNow(Date.now());
    }, 1000);
    return () => {
      clearInterval(pollTimer);
      clearInterval(tickTimer);
    };
  }, [grouped.pending.length, loadDeposits]);

  const statusCardClass = (status) => {
    if (status === 'LOCKED_ACTIVE') return 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300';
    if (status === 'WFH_EXEMPT') return 'border-sky-500/40 bg-sky-500/10 text-sky-300';
    if (status === 'PENDING_LOCK' || status === 'QR_FALLBACK_REQUIRED') return 'border-amber-500/40 bg-amber-500/10 text-amber-300';
    if (status === 'UNLOCKED_PAUSED' || status === 'NOT_FOUND' || status === 'WRONG_BATCH' || status === 'NOT_ENROLLED' || status === 'PANEL_BLOCKED' || status === 'ERROR') {
      return 'border-rose-500/40 bg-rose-500/10 text-rose-300';
    }
    return 'border-slate-700 bg-slate-800/60 text-slate-200';
  };

  const getStudent = (row) => (row?.studentId && typeof row.studentId === 'object' ? row.studentId : row || {});

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-4 md:p-6 space-y-5" onClick={focusScanner}>
      {/* On-Screen Scan Success Overlay (Click to dismiss • 60s anti-spam cooldown per student) */}
      {successOverlay && (
        <div className="fixed inset-x-0 top-16 z-50 flex justify-center px-4 pointer-events-none">
          <div
            onClick={() => {
              if (overlayTimerRef.current) clearTimeout(overlayTimerRef.current);
              setSuccessOverlay(null);
            }}
            data-no-refocus="true"
            title="Click to dismiss"
            className={`pointer-events-auto cursor-pointer max-w-lg w-full rounded-2xl border-2 px-6 py-5 shadow-2xl backdrop-blur-md text-center animate-bounce ${
              successOverlay.tone === 'emerald'
                ? 'bg-emerald-950/95 border-emerald-400 text-emerald-100 shadow-emerald-500/30'
                : successOverlay.tone === 'sky'
                  ? 'bg-sky-950/95 border-sky-400 text-sky-100 shadow-sky-500/30'
                  : 'bg-amber-950/95 border-amber-400 text-amber-100 shadow-amber-500/30'
            }`}
            style={{ animationIterationCount: 1, animationDuration: '0.45s' }}
          >
            <div className="flex items-center justify-center gap-2 text-xs font-black uppercase tracking-widest mb-1.5">
              <CheckCircle2 className="w-5 h-5" />
              <span>{successOverlay.title}</span>
            </div>
            {successOverlay.name && (
              <div className="text-2xl font-black text-white leading-tight">{successOverlay.name}</div>
            )}
            {successOverlay.roll && (
              <div className="text-sm font-mono font-bold opacity-90 mt-0.5">{successOverlay.roll}</div>
            )}
            {successOverlay.subtitle && (
              <div className="text-xs opacity-90 mt-2">{successOverlay.subtitle}</div>
            )}
          </div>
        </div>
      )}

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
            onClick={() => {
              loadBatchStudents();
              setManualSearch('');
              setSelectedManualIds([]);
              setManualBulkProgress(null);
              setShowManualModal(true);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600/90 hover:bg-emerald-500 border border-emerald-400/50 text-xs font-extrabold text-white shadow-sm transition-colors cursor-pointer"
            title="Give manual On-Site Check-In without mobile deposit or ID card scan"
          >
            <UserCheck className="w-3.5 h-3.5" />
            Manual Check-In
          </button>
          <button
            type="button"
            onClick={() => { loadBatchStudents(); setShowLinkedModal(true); }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-slate-200"
          >
            <Link2 className="w-3.5 h-3.5 text-sky-400" />
            Linked ({linkedStudents.length})
          </button>
          {selectedLockedIds.length > 0 && (
            <button
              type="button"
              disabled={releasingAll}
              onClick={handleReleaseSelected}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 disabled:opacity-40 border border-rose-500/40 text-xs font-bold text-rose-200"
            >
              <Unlock className="w-3.5 h-3.5" />
              Unlock Selected ({selectedLockedIds.length})
            </button>
          )}
          <button
            type="button"
            disabled={releasingAll || grouped.locked.length === 0}
            onClick={handleReleaseAllBreak}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 disabled:opacity-40 border border-amber-500/40 text-xs font-bold text-amber-300"
          >
            <Unlock className="w-3.5 h-3.5" />
            {releasingAll ? 'Unlocking…' : `Release All Break (${grouped.locked.length})`}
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
        <label className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold uppercase tracking-wider text-emerald-400 mb-2">
          <span>Ready to Scan Student ID Card Barcode (USB Scanner / Roll Number + Enter)</span>
          {scanQueueCount > 0 && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-300 text-[11px] font-extrabold normal-case">
              <Loader2 className="w-3 h-3 animate-spin" />
              Queue: {scanQueueCount} scanning…
            </span>
          )}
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
                  <button
                    type="button"
                    onClick={() => setCamMirror((m) => !m)}
                    className={`ml-1 px-2 py-0.5 rounded-md transition-colors ${
                      camMirror ? 'bg-emerald-600 text-white' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Flip
                  </button>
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
                style={{ transform: `scaleX(${camMirror ? -1 : 1}) scale(${camZoom})` }}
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
                {['NOT_FOUND', 'WRONG_BATCH', 'NOT_ENROLLED', 'PANEL_BLOCKED', 'ERROR', 'UNLOCKED_PAUSED'].includes(lastResult.status) && (
                  <AlertTriangle className="w-5 h-5 shrink-0" />
                )}
                <span>{lastResult.message}</span>
              </div>
              <span className="text-[11px] font-mono opacity-80 shrink-0">{lastResult.at}</span>
            </div>

            {lastResult.status === 'QR_FALLBACK_REQUIRED' && (
              <div className="pt-2 border-t border-amber-500/25 flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-4">
                  {qrFallbackDataUrl && lastResult.qr?.scanUrl && (
                    <img
                      src={qrFallbackDataUrl}
                      alt="Classroom QR"
                      className="w-32 h-32 rounded-xl bg-white p-1.5 border border-amber-400/50"
                    />
                  )}
                  <div className="text-xs text-amber-100 space-y-1 max-w-sm">
                    <div className="font-extrabold flex items-center gap-1.5 text-amber-300">
                      <QrCode className="w-4 h-4" />
                      No App Installed — Exception or QR
                    </div>
                    <p className="text-slate-300">
                      <b>{lastResult.student?.name}</b> has been added to <b>Waiting Phone Lock</b>. Click <b>Accept Exception</b> to start their On-Site Check-In directly, or have them scan the Classroom QR.
                    </p>
                    {lastResult.qr?.sessionCode && (
                      <div className="font-mono text-[11px] text-amber-300">Code: {lastResult.qr.sessionCode}</div>
                    )}
                  </div>
                </div>
                {lastResult.student?._id && (
                  <button
                    type="button"
                    disabled={exceptionId === String(lastResult.student._id)}
                    onClick={() => handleAcceptException(lastResult.student)}
                    className="px-4 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-slate-950 text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0 shadow-lg"
                  >
                    {exceptionId === String(lastResult.student._id)
                      ? <Loader2 className="w-4 h-4 animate-spin" />
                      : <ShieldCheck className="w-4 h-4" />}
                    Accept Exception &amp; Start Check-In
                  </button>
                )}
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
          {grouped.locked.length > 0 && (() => {
            const allLockedSelected = grouped.locked.every((r) =>
              selectedLockedIds.includes(String((r.studentId && r.studentId._id) || r.studentId))
            );
            return (
              <div className="px-3 py-2 bg-slate-950/60 border-b border-slate-800/80 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={toggleSelectAllLocked}
                  className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-300 hover:text-white"
                >
                  {allLockedSelected
                    ? <CheckSquare className="w-3.5 h-3.5 text-emerald-400" />
                    : <Square className="w-3.5 h-3.5 text-slate-500" />}
                  {allLockedSelected ? 'Clear Selection' : `Select All (${grouped.locked.length})`}
                </button>
                {selectedLockedIds.length > 0 && (
                  <button
                    type="button"
                    disabled={releasingAll}
                    onClick={handleReleaseSelected}
                    className="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-300 text-[11px] font-extrabold inline-flex items-center gap-1"
                  >
                    <Unlock className="w-3 h-3" />
                    Unlock ({selectedLockedIds.length})
                  </button>
                )}
              </div>
            );
          })()}
          <div className="p-3 space-y-2 overflow-y-auto flex-1">
            {loading && grouped.locked.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 py-8 text-emerald-300/80">
                <Loader2 className="w-5 h-5 animate-spin" />
                <span className="text-[11px] font-semibold text-slate-400">Loading active check-ins…</span>
              </div>
            ) : grouped.locked.length === 0 ? (
              <p className="text-xs text-slate-500 text-center py-6">No confirmed locked phones yet.</p>
            ) : grouped.locked.map((row) => {
              const s = getStudent(row);
              const sid = String(s._id || row.studentId || '');
              const isSelected = selectedLockedIds.includes(sid);
              return (
                <div
                  key={sid}
                  className={`rounded-xl border px-3 py-2.5 flex items-center justify-between gap-2 transition-colors ${
                    isSelected
                      ? 'bg-amber-500/10 border-amber-400/50'
                      : 'bg-slate-950/70 border-slate-800'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <button
                      type="button"
                      onClick={() => toggleSelectLocked(sid)}
                      aria-label={`Select ${s.name || 'Student'}`}
                      className="shrink-0 text-slate-400 hover:text-emerald-300"
                    >
                      {isSelected
                        ? <CheckSquare className="w-4 h-4 text-amber-400" />
                        : <Square className="w-4 h-4 text-slate-500" />}
                    </button>
                    <div className="min-w-0 cursor-pointer" onClick={() => toggleSelectLocked(sid)}>
                      <div className="text-sm font-bold truncate flex items-center gap-1.5">
                        <span className="truncate">{s.name || 'Student'}</span>
                        {row.lockMode === 'MENTOR_EXCEPTION' && (
                          <span className="px-1.5 py-0.5 rounded bg-sky-500/20 border border-sky-400/40 text-sky-300 text-[9px] font-black uppercase tracking-wider shrink-0">
                            Exception
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-400 font-mono truncate">{s.rollNumber || ''}</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={releasingId === sid || releasingAll}
                    onClick={() => handleRelease(sid, s.name || 'Student', s.rollNumber || '')}
                    className="px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 disabled:opacity-40 border border-amber-500/35 text-amber-300 text-[11px] font-bold inline-flex items-center gap-1 shrink-0"
                  >
                    <Unlock className="w-3 h-3" />
                    Unlock
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Column 2: Waiting for Phone Lock Confirmation / Exception Approval */}
        <div className="rounded-2xl bg-slate-900 border border-amber-500/25 overflow-hidden flex flex-col max-h-[460px]">
          <div className="px-4 py-3 bg-amber-500/10 border-b border-amber-500/20 flex items-center justify-between gap-2">
            <span className="font-extrabold text-xs uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
              <Smartphone className="w-3.5 h-3.5" /> Waiting Phone Lock
            </span>
            <div className="flex items-center gap-1.5">
              {grouped.pending.filter((r) => r?.deviceEnrollmentStatus && r.deviceEnrollmentStatus !== 'NOT_ENROLLED' && r?.lastTamperReason !== 'NO_APP_AWAITING_EXCEPTION').length >= 2 && (
                <button
                  type="button"
                  disabled={retryingAll}
                  onClick={handleRetryAllPending}
                  className="px-2 py-0.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 disabled:opacity-50 border border-amber-400/40 text-amber-200 text-[10px] font-bold inline-flex items-center gap-1"
                >
                  <RefreshCw className={`w-3 h-3 ${retryingAll ? 'animate-spin' : ''}`} />
                  Retry All
                </button>
              )}
              <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-xs font-extrabold">{grouped.pending.length}</span>
            </div>
          </div>
          <div className="p-3 space-y-2 overflow-y-auto flex-1">
            {loading && grouped.pending.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 py-8 text-amber-300/80">
                <Loader2 className="w-5 h-5 animate-spin" />
                <span className="text-[11px] font-semibold text-slate-400">Checking pending locks…</span>
              </div>
            ) : grouped.pending.length === 0 ? (
              <p className="text-xs text-slate-500 text-center py-6">No phones waiting for lock ACK.</p>
            ) : grouped.pending.map((row) => {
              const s = getStudent(row);
              const sid = String(s._id || row.studentId || '');
              const isNoApp = !row.deviceEnrollmentStatus || row.deviceEnrollmentStatus === 'NOT_ENROLLED' || row.lastTamperReason === 'NO_APP_AWAITING_EXCEPTION';
              const sinceMs = row.pendingSince ? new Date(row.pendingSince).getTime() : (row.lastSync ? new Date(row.lastSync).getTime() : 0);
              const waitSec = sinceMs > 0 ? Math.max(0, Math.floor((tickNow - sinceMs) / 1000)) : 0;
              const isSlow = !isNoApp && waitSec >= 15;
              return (
                <div
                  key={sid}
                  className={`rounded-xl border px-3 py-2.5 space-y-2 ${
                    isNoApp
                      ? 'bg-sky-950/35 border-sky-500/35'
                      : isSlow
                        ? 'bg-rose-950/30 border-rose-500/35'
                        : 'bg-slate-950/70 border-amber-500/20'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-bold truncate flex items-center gap-1.5">
                        <span className="truncate">{s.name || 'Student'}</span>
                        {isNoApp && (
                          <span className="px-1.5 py-0.5 rounded bg-sky-500/20 border border-sky-400/40 text-sky-300 text-[9px] font-black uppercase tracking-wider shrink-0">
                            No App
                          </span>
                        )}
                      </div>
                      <div className={`text-[11px] font-mono truncate ${isNoApp ? 'text-sky-300/90' : isSlow ? 'text-rose-300' : 'text-amber-300/80'}`}>
                        {s.rollNumber || ''} • {isNoApp
                          ? 'awaiting exception approval'
                          : `${isSlow ? 'slow lock' : 'awaiting lock…'}${sinceMs > 0 ? ` (${waitSec}s)` : ''}`}
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {!isNoApp && (
                      <button
                        type="button"
                        disabled={retryingId === sid || retryingAll}
                        onClick={() => handleRetryLock(row)}
                        className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1 disabled:opacity-50 ${
                          isSlow
                            ? 'bg-amber-500/25 hover:bg-amber-500/35 border-amber-400/50 text-amber-200'
                            : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
                        }`}
                      >
                        <RefreshCw className={`w-3 h-3 ${retryingId === sid ? 'animate-spin' : ''}`} />
                        Retry Lock
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={exceptionId === sid || removingPendingId === sid}
                      onClick={() => handleAcceptException({ _id: sid, name: s.name, rollNumber: s.rollNumber })}
                      className="px-2.5 py-1 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 disabled:opacity-50 border border-sky-400/45 text-sky-200 text-[11px] font-extrabold inline-flex items-center gap-1"
                    >
                      {exceptionId === sid
                        ? <Loader2 className="w-3 h-3 animate-spin" />
                        : <ShieldCheck className="w-3 h-3" />}
                      Accept Exception
                    </button>
                    <button
                      type="button"
                      disabled={removingPendingId === sid || exceptionId === sid}
                      onClick={() => handleRemovePending(row)}
                      title="Remove from waiting queue so student can scan & try again"
                      className="px-2.5 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 disabled:opacity-50 border border-rose-500/40 text-rose-300 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      {removingPendingId === sid
                        ? <Loader2 className="w-3 h-3 animate-spin" />
                        : <X className="w-3 h-3" />}
                      Remove
                    </button>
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
                  <button
                    type="button"
                    disabled={exceptionId === String(sid)}
                    onClick={() => handleAcceptException(
                      { _id: sid, name: s.name, rollNumber: s.rollNumber },
                      'Manual On-Site Check-In (No Mobile / ID Card)'
                    )}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600/90 hover:bg-emerald-500 disabled:opacity-50 text-white text-[10px] font-extrabold shrink-0 transition-colors cursor-pointer"
                    title="Start On-Site Check-In without mobile or ID card scan"
                  >
                    <UserCheck className="w-3 h-3" />
                    {exceptionId === String(sid) ? 'Starting…' : 'Manual Check-In'}
                  </button>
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

      {/* PIN Confirmation Modal for Unlock & Pause Check-In */}
      {pinModal && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          data-no-refocus="true"
          onClick={closePinModal}
        >
          <div
            className="bg-slate-900 border border-amber-500/40 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden"
            data-no-refocus="true"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 bg-amber-500/10 border-b border-amber-500/25 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-300">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-white">Confirm Unlock &amp; Pause Check-In</h3>
                  <p className="text-[11px] text-amber-200/80">Staff PIN required to release mobile lock</p>
                </div>
              </div>
              <button
                type="button"
                disabled={pinSubmitting}
                onClick={closePinModal}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {!unlockProgress ? (
              <form onSubmit={executePinUnlock} className="p-5 space-y-4">
                <p className="text-xs text-slate-300 leading-relaxed">
                  Enter PIN to unlock <b className="text-white">{pinModal.label}</b> and automatically pause their On-Site Check-In timer.{' '}
                  <span className="text-sky-300 font-semibold">(WFH students are unaffected.)</span>
                </p>

                <div className="space-y-1.5">
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Confirmation PIN
                  </label>
                  <input
                    ref={pinInputRef}
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    value={pinInput}
                    onChange={(e) => {
                      const digits = e.target.value.replace(/\D/g, '').slice(0, 4);
                      setPinInput(digits);
                      if (pinError) setPinError('');
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') closePinModal();
                    }}
                    placeholder="• • • •"
                    autoFocus
                    className={`w-full px-4 py-3 rounded-xl bg-slate-950 border text-center text-2xl font-mono font-black tracking-[0.5em] text-white placeholder-slate-600 focus:outline-none ${
                      pinError
                        ? 'border-rose-500 focus:border-rose-400'
                        : 'border-slate-700 focus:border-amber-400'
                    }`}
                  />
                  {pinError && (
                    <p className="text-xs font-bold text-rose-400 flex items-center gap-1.5 pt-0.5">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      {pinError}
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-end gap-2.5 pt-1">
                  <button
                    type="button"
                    disabled={pinSubmitting}
                    onClick={closePinModal}
                    className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-slate-200"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={pinSubmitting || pinInput.length < 4}
                    className="px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-45 text-slate-950 text-xs font-extrabold inline-flex items-center gap-1.5"
                  >
                    <Unlock className="w-3.5 h-3.5" />
                    {pinSubmitting ? 'Unlocking…' : 'Unlock & Pause Check-In'}
                  </button>
                </div>
              </form>
            ) : (() => {
              const processed = unlockProgress.completed + unlockProgress.failed;
              const pct = unlockProgress.total > 0 ? Math.round((processed / unlockProgress.total) * 100) : 0;
              const pendingCount = Math.max(0, unlockProgress.total - processed);
              return (
                <div className="p-5 space-y-4">
                  {/* Live Status Header */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-extrabold text-white">
                      {!unlockProgress.done ? (
                        <Loader2 className="w-4 h-4 text-amber-400 animate-spin shrink-0" />
                      ) : unlockProgress.failed === 0 && !unlockProgress.cancelled ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                      ) : (
                        <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                      )}
                      <span>
                        {!unlockProgress.done
                          ? `Releasing student ${Math.min(processed + 1, unlockProgress.total)} of ${unlockProgress.total}…`
                          : unlockProgress.cancelled
                            ? `Stopped (${unlockProgress.completed}/${unlockProgress.total} released)`
                            : unlockProgress.failed > 0
                              ? `Finished (${unlockProgress.completed} ok, ${unlockProgress.failed} failed)`
                              : `All ${unlockProgress.completed} mobile(s) unlocked!`}
                      </span>
                    </div>
                    <span className="font-mono text-xs font-black text-amber-300">{pct}%</span>
                  </div>

                  {/* Progress Bar */}
                  <div className="h-2.5 w-full rounded-full bg-slate-950 border border-slate-800 overflow-hidden">
                    <div
                      className={`h-full transition-all duration-300 ${
                        unlockProgress.failed > 0 && unlockProgress.done
                          ? 'bg-gradient-to-r from-emerald-500 to-amber-500'
                          : 'bg-gradient-to-r from-amber-500 to-emerald-400'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>

                  {/* Counters */}
                  <div className="flex items-center gap-3 text-[11px] font-bold">
                    <span className="text-emerald-300">Released: {unlockProgress.completed}</span>
                    {unlockProgress.failed > 0 && (
                      <span className="text-rose-300">Failed: {unlockProgress.failed}</span>
                    )}
                    <span className="text-slate-400">Waiting: {pendingCount}</span>
                  </div>

                  {/* Student-by-Student Live List */}
                  <div className="max-h-60 overflow-y-auto space-y-1.5 pr-1">
                    {unlockProgress.items.map((item) => (
                      <div
                        key={item.id}
                        className={`rounded-xl border px-3 py-2 flex items-center justify-between gap-2 text-xs transition-colors ${
                          item.status === 'unlocking'
                            ? 'bg-amber-500/15 border-amber-400/50 text-amber-100'
                            : item.status === 'done'
                              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                              : item.status === 'error'
                                ? 'bg-rose-500/10 border-rose-500/35 text-rose-200'
                                : 'bg-slate-950/60 border-slate-800 text-slate-400'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          {item.status === 'unlocking' && <Loader2 className="w-3.5 h-3.5 text-amber-400 animate-spin shrink-0" />}
                          {item.status === 'done' && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                          {item.status === 'error' && <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />}
                          {item.status === 'pending' && <Clock className="w-3.5 h-3.5 text-slate-500 shrink-0" />}
                          <div className="min-w-0">
                            <div className="font-bold truncate">{item.name}</div>
                            {item.roll && (
                              <div className="font-mono text-[10px] opacity-75 truncate">{item.roll}</div>
                            )}
                          </div>
                        </div>
                        <span className="text-[10px] font-bold shrink-0 text-right max-w-[130px] truncate">
                          {item.status === 'unlocking' && 'Unlocking…'}
                          {item.status === 'done' && 'Unlocked & paused'}
                          {item.status === 'pending' && 'Waiting…'}
                          {item.status === 'error' && (item.error || 'Failed')}
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* Footer Controls */}
                  <div className="flex items-center justify-end gap-2.5 pt-1">
                    {!unlockProgress.done ? (
                      <button
                        type="button"
                        onClick={() => { unlockCancelRef.current = true; }}
                        className="px-4 py-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-xs font-bold text-rose-200"
                      >
                        Stop
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={closePinModal}
                        className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold"
                      >
                        Done
                      </button>
                    )}
                  </div>
                </div>
              );
            })()}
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
            <div className="p-4 border-b border-slate-800 bg-slate-950/60" data-no-refocus="true">
              <form onSubmit={handleManualLinkSubmit} className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={manualLinkBarcode}
                  onChange={(e) => setManualLinkBarcode(e.target.value)}
                  placeholder="ID Card Barcode (e.g. 06102003)"
                  className="flex-1 min-w-[140px] px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs font-mono text-white placeholder-slate-500 focus:border-emerald-400 focus:outline-none"
                />
                <input
                  type="text"
                  value={manualLinkRoll}
                  onChange={(e) => setManualLinkRoll(e.target.value)}
                  placeholder="Roll No (e.g. 24HR1A3086)"
                  className="flex-1 min-w-[140px] px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs font-mono text-white placeholder-slate-500 focus:border-emerald-400 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={linking || !manualLinkBarcode.trim() || !manualLinkRoll.trim()}
                  className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-extrabold"
                >
                  {linking ? 'Linking…' : 'Link ID'}
                </button>
              </form>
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

      {/* Manual On-Site Check-In Modal (Multi-Select • No Mobile / No ID Card Scan Required) */}
      {showManualModal && (() => {
        const activeIdSet = new Set(grouped.locked.map((r) => String(getStudent(r)._id || r.studentId)));
        const q = manualSearch.trim().toLowerCase();
        const filteredManualStudents = (batchStudents || []).filter((st) => {
          if (!q) return true;
          return (
            String(st.name || '').toLowerCase().includes(q) ||
            String(st.rollNumber || '').toLowerCase().includes(q) ||
            String(st.email || '').toLowerCase().includes(q)
          );
        });
        const eligibleFiltered = filteredManualStudents.filter((st) => !activeIdSet.has(String(st._id)));
        const eligibleIds = eligibleFiltered.map((st) => String(st._id));
        const selectedEligibleCount = eligibleIds.filter((id) => selectedManualIds.includes(id)).length;
        const allEligibleSelected = eligibleIds.length > 0 && selectedEligibleCount === eligibleIds.length;
        const isBulkRunning = Boolean(manualBulkProgress?.running);

        const closeManualModal = () => {
          if (isBulkRunning) return;
          setShowManualModal(false);
          setSelectedManualIds([]);
          setManualBulkProgress(null);
          focusScanner();
        };

        const toggleSelectAllFiltered = () => {
          if (allEligibleSelected) {
            setSelectedManualIds((prev) => prev.filter((id) => !eligibleIds.includes(id)));
          } else {
            setSelectedManualIds((prev) => Array.from(new Set([...prev, ...eligibleIds])));
          }
        };

        return (
          <div
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
            data-no-refocus="true"
            onClick={closeManualModal}
          >
            <div
              className="bg-slate-900 border border-emerald-500/40 rounded-2xl w-full max-w-lg max-h-[85vh] flex flex-col shadow-2xl overflow-hidden"
              data-no-refocus="true"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-5 py-4 bg-emerald-500/10 border-b border-emerald-500/25 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center text-emerald-300">
                    <UserCheck className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-extrabold text-white">Manual On-Site Check-In</h3>
                    <p className="text-[11px] text-emerald-200/80">Select one or multiple students (WFH students unaffected)</p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={isBulkRunning}
                  onClick={closeManualModal}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 border-b border-slate-800 bg-slate-950/60 space-y-2.5" data-no-refocus="true">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    name="manual_checkin_student_filter"
                    autoComplete="off"
                    autoCorrect="off"
                    spellCheck={false}
                    autoFocus
                    value={manualSearch}
                    onChange={(e) => setManualSearch(e.target.value)}
                    placeholder="Search student by Name, Roll Number, or Email…"
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white placeholder-slate-500 focus:border-emerald-400 focus:outline-none"
                  />
                </div>
                <input
                  type="text"
                  name="manual_checkin_reason"
                  autoComplete="off"
                  value={manualReason}
                  onChange={(e) => setManualReason(e.target.value)}
                  placeholder="Reason (e.g., Forgot ID card / No mobile brought)"
                  className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-[11px] text-slate-200 placeholder-slate-500 focus:border-emerald-400 focus:outline-none"
                />

                {/* Multi-select toolbar */}
                {eligibleIds.length > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                    <button
                      type="button"
                      disabled={isBulkRunning}
                      onClick={toggleSelectAllFiltered}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] font-bold text-slate-200 disabled:opacity-50 cursor-pointer"
                    >
                      {allEligibleSelected
                        ? <CheckSquare className="w-3.5 h-3.5 text-emerald-400" />
                        : <Square className="w-3.5 h-3.5 text-slate-400" />}
                      {allEligibleSelected
                        ? `Deselect All (${eligibleIds.length})`
                        : `Select All (${eligibleIds.length})`}
                    </button>

                    {selectedManualIds.length > 0 && (
                      <button
                        type="button"
                        disabled={isBulkRunning}
                        onClick={() => handleBulkManualCheckIn(batchStudents)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-[11px] font-extrabold shadow-sm cursor-pointer"
                      >
                        {isBulkRunning
                          ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          : <UserCheck className="w-3.5 h-3.5" />}
                        Check In Selected ({selectedManualIds.length})
                      </button>
                    )}
                  </div>
                )}

                {/* Live student-by-student progress loader */}
                {manualBulkProgress && (
                  <div className="rounded-xl bg-slate-900 border border-emerald-500/30 p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-bold text-emerald-300 truncate">
                        {manualBulkProgress.running
                          ? `Checking in: ${manualBulkProgress.currentName}…`
                          : manualBulkProgress.stopped
                            ? 'Stopped by mentor'
                            : 'Completed'}
                      </span>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono font-bold text-slate-200">
                          {manualBulkProgress.done}/{manualBulkProgress.total}
                        </span>
                        {manualBulkProgress.running && (
                          <button
                            type="button"
                            onClick={() => { manualCancelRef.current = true; }}
                            className="px-2 py-0.5 rounded bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/40 text-rose-200 text-[10px] font-extrabold cursor-pointer"
                          >
                            Stop
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-emerald-500 to-teal-400 transition-all duration-300"
                        style={{
                          width: `${manualBulkProgress.total > 0 ? Math.round((manualBulkProgress.done / manualBulkProgress.total) * 100) : 0}%`
                        }}
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-[10px] font-bold">
                      <span className="text-emerald-300">Checked in: {manualBulkProgress.okCount}</span>
                      {manualBulkProgress.wfhCount > 0 && (
                        <span className="text-sky-300">WFH skipped: {manualBulkProgress.wfhCount}</span>
                      )}
                      {manualBulkProgress.failCount > 0 && (
                        <span className="text-rose-300">Failed: {manualBulkProgress.failCount}</span>
                      )}
                    </div>
                  </div>
                )}
              </div>

              <div className="p-4 overflow-y-auto space-y-2 flex-1">
                {filteredManualStudents.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center py-8">
                    {batchStudents.length === 0 ? 'No students found for this batch.' : 'No matching students found.'}
                  </p>
                ) : filteredManualStudents.map((st) => {
                  const sid = String(st._id);
                  const isActiveNow = activeIdSet.has(sid);
                  const isChecked = selectedManualIds.includes(sid);
                  const isBusy = exceptionId === sid;
                  return (
                    <div
                      key={sid}
                      onClick={() => {
                        if (!isActiveNow && !isBulkRunning) toggleManualStudent(sid);
                      }}
                      className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 gap-3 transition-colors ${
                        isActiveNow
                          ? 'bg-slate-950/60 border-slate-800/80'
                          : isChecked
                            ? 'bg-emerald-500/12 border-emerald-400/50 cursor-pointer'
                            : 'bg-slate-950 border-slate-800 hover:border-slate-700 cursor-pointer'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {isActiveNow ? (
                          <span className="w-4 h-4 shrink-0" />
                        ) : (
                          <button
                            type="button"
                            disabled={isBulkRunning}
                            onClick={(e) => { e.stopPropagation(); toggleManualStudent(sid); }}
                            className="shrink-0 text-slate-400 hover:text-emerald-300 cursor-pointer disabled:opacity-40"
                            aria-label={`Select ${st.name}`}
                          >
                            {isChecked
                              ? <CheckSquare className="w-4 h-4 text-emerald-400" />
                              : <Square className="w-4 h-4" />}
                          </button>
                        )}
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-white truncate">{st.name}</div>
                          <div className="text-[11px] text-slate-400 font-mono truncate">
                            {st.rollNumber || st.email}
                          </div>
                        </div>
                      </div>
                      {isActiveNow ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 text-[11px] font-extrabold shrink-0">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Active
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={isBusy || isBulkRunning}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleAcceptException(
                              st,
                              manualReason.trim() || 'Manual On-Site Check-In (No Mobile / ID Card)'
                            );
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-[11px] font-extrabold shrink-0 transition-colors cursor-pointer"
                        >
                          {isBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UserCheck className="w-3.5 h-3.5" />}
                          {isBusy ? 'Starting…' : 'Check In'}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Sticky bottom action bar when students are selected */}
              {selectedManualIds.length > 0 && (
                <div className="px-4 py-3 bg-slate-950/90 border-t border-emerald-500/25 flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-emerald-200">
                    {selectedManualIds.length} student{selectedManualIds.length > 1 ? 's' : ''} selected
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={isBulkRunning}
                      onClick={() => setSelectedManualIds([])}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold disabled:opacity-40 cursor-pointer"
                    >
                      Clear
                    </button>
                    <button
                      type="button"
                      disabled={isBulkRunning}
                      onClick={() => handleBulkManualCheckIn(batchStudents)}
                      className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-extrabold cursor-pointer"
                    >
                      {isBulkRunning
                        ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        : <UserCheck className="w-3.5 h-3.5" />}
                      {isBulkRunning ? 'Checking in…' : `Check In All (${selectedManualIds.length})`}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        );
      })()}
    </div>
  );
};

export default BarcodeCheckIn;
