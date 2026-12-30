import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import Swal from 'sweetalert2';
import {
  Clock, ShieldAlert, Maximize2, CheckCircle2, Flag,
  ChevronLeft, ChevronRight, Send, RotateCcw, AlertTriangle, User, BookOpen,
  Camera, Mic, Monitor, Volume2, ChevronDown, ChevronUp, Loader2
} from 'lucide-react';
import Loader from '../../components/Loader';
import QuizDetailedReport from '../../components/QuizDetailedReport';
import { useAuth } from '../../context/AuthContext';

const formatCountdown = (totalSeconds) => {
  const sec = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(sec / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  const rem = sec % 60;
  const pad = (n) => String(n).padStart(2, '0');
  if (hrs > 0) return `${pad(hrs)}:${pad(mins)}:${pad(rem)}`;
  return `${pad(mins)}:${pad(rem)}`;
};

const formatWarningType = (type = '') =>
  String(type || 'warning').replace(/_/g, ' ').replace(/\b\w/g, ch => ch.toUpperCase());

const StudentQuizExam = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, refreshUser, focusModeEnabled } = useAuth();
  const focusModeEnabledRef = useRef(focusModeEnabled);
  focusModeEnabledRef.current = focusModeEnabled;

  // Exam lifecycle phases: 'setup' (Pre-Exam Cam/Mic/Screen Check) -> 'exam' -> 'finished'
  const [phase, setPhase] = useState('setup');
  const [startingExam, setStartingExam] = useState(false);

  const [attemptNumber, setAttemptNumber] = useState(1);
  const [errorMsg, setErrorMsg] = useState('');
  const [quiz, setQuiz] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answersByQId, setAnswersByQId] = useState({});

  // Server-synced countdown & post-exam detailed report
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [examFinishedState, setExamFinishedState] = useState(null);
  const [postExamReport, setPostExamReport] = useState(null);
  const [postExamReportLoading, setPostExamReportLoading] = useState(false);

  // Media Proctoring State (Camera, Single-Face Detection, Mic Audio Level, Screen Record)
  const [camMicReady, setCamMicReady] = useState(false);
  const [camMicError, setCamMicError] = useState('');
  const [screenReady, setScreenReady] = useState(false);
  const [screenError, setScreenError] = useState('');
  const [isRecordingScreen, setIsRecordingScreen] = useState(false);
  const [requestingMedia, setRequestingMedia] = useState(false);

  const [faceModelReady, setFaceModelReady] = useState(false);
  const [faceCount, setFaceCount] = useState(0);
  const [micLevel, setMicLevel] = useState(0);
  const [soundSpikeActive, setSoundSpikeActive] = useState(false);
  const [isFullscreenActive, setIsFullscreenActive] = useState(() => Boolean(document.fullscreenElement));

  // Warning-only proctoring reference log (NEVER terminates or locks exam)
  const [violationCount, setViolationCount] = useState(0);
  const [violationsLog, setViolationsLog] = useState([]);
  const [latestWarningBanner, setLatestWarningBanner] = useState(null);
  const [showWarningsDrawer, setShowWarningsDrawer] = useState(false);

  const expiresAtMsRef = useRef(0);
  const proctoringReadyRef = useRef(false);
  const submittingRef = useRef(false);
  const startRequestRef = useRef(null);
  const answersByQIdRef = useRef({});
  const pendingSavesRef = useRef(new Set());

  const lastViolationByTypeRef = useRef({});
  const consecutiveZeroFaceRef = useRef(0);
  const consecutiveMultiFaceRef = useRef(0);
  const consecutiveLoudMicRef = useRef(0);

  // Media Refs
  const camStreamRef = useRef(null);
  const screenStreamRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const recordedChunksRef = useRef([]);
  const audioContextRef = useRef(null);
  const analyserRef = useRef(null);
  const faceApiRef = useRef(null);
  const setupVideoRef = useRef(null);
  const hudVideoRef = useRef(null);

  const attachCamToVideoElements = useCallback(() => {
    const stream = camStreamRef.current;
    if (!stream) return;
    if (setupVideoRef.current && setupVideoRef.current.srcObject !== stream) {
      setupVideoRef.current.srcObject = stream;
    }
    if (hudVideoRef.current && hudVideoRef.current.srcObject !== stream) {
      hudVideoRef.current.srcObject = stream;
    }
  }, []);

  const cleanupMediaProctoring = useCallback(() => {
    try {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
    } catch { /* ignore stop errors */ }
    mediaRecorderRef.current = null;
    recordedChunksRef.current = [];
    setIsRecordingScreen(false);

    if (camStreamRef.current) {
      camStreamRef.current.getTracks().forEach(t => t.stop());
      camStreamRef.current = null;
    }
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach(t => t.stop());
      screenStreamRef.current = null;
    }
    if (audioContextRef.current) {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
      analyserRef.current = null;
    }
    setCamMicReady(false);
    setScreenReady(false);
  }, []);

  // Load TinyFaceDetector model locally from /models once
  useEffect(() => {
    let cancelled = false;
    const loadFaceModel = async () => {
      try {
        const faceapi = await import('@vladmandic/face-api');
        await faceapi.nets.tinyFaceDetector.loadFromUri('/models');
        if (!cancelled) {
          faceApiRef.current = faceapi;
          setFaceModelReady(true);
        }
      } catch (err) {
        console.warn('TinyFaceDetector init fallback:', err);
        if (!cancelled) {
          setFaceModelReady(true);
        }
      }
    };
    loadFaceModel();
    return () => {
      cancelled = true;
      cleanupMediaProctoring();
      if (navigator.keyboard?.unlock) {
        try { navigator.keyboard.unlock(); } catch { /* ignore */ }
      }
      if (!focusModeEnabledRef.current && document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      }
    };
  }, [cleanupMediaProctoring]);

  // Attach active webcam stream whenever setup or exam video mounts
  useEffect(() => {
    attachCamToVideoElements();
  }, [phase, camMicReady, attachCamToVideoElements]);

  // Record a reference warning WITHOUT terminating or blocking the student
  const logReferenceWarning = useCallback(async (type, detail, toastLabel) => {
    if (phase !== 'exam' || !proctoringReadyRef.current || submittingRef.current || examFinishedState) {
      return;
    }

    const now = Date.now();
    const cooldownMs = ['audio_detected', 'no_face', 'multiple_faces'].includes(type) ? 10000 : 2500;
    const prevAt = lastViolationByTypeRef.current[type] || 0;
    if (now - prevAt < cooldownMs) return;
    lastViolationByTypeRef.current[type] = now;

    const localEntry = {
      type,
      detail,
      timestamp: new Date().toISOString()
    };

    setLatestWarningBanner({ title: formatWarningType(type), detail: toastLabel || detail });

    try {
      const { data } = await axios.post(`/quizzes/${id}/violation`, { type, detail });
      setViolationCount(data.violationCount || 0);
      setViolationsLog(prev => [data.latestViolation || localEntry, ...prev]);
    } catch {
      setViolationCount(c => c + 1);
      setViolationsLog(prev => [localEntry, ...prev]);
    }
  }, [id, phase, examFinishedState]);

  // Auto-dismiss transient top-right warning toast after 3.5 seconds
  useEffect(() => {
    if (!latestWarningBanner) return undefined;
    const t = setTimeout(() => setLatestWarningBanner(null), 3500);
    return () => clearTimeout(t);
  }, [latestWarningBanner]);

  // Request Camera + Mic permission (before starting exam)
  const handleEnableCameraAndMic = async () => {
    setCamMicError('');
    setRequestingMedia(true);
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Camera & Microphone APIs are not supported in this browser.');
      }
      if (camStreamRef.current) {
        camStreamRef.current.getTracks().forEach(t => t.stop());
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' },
        audio: { echoCancellation: true, noiseSuppression: true }
      });
      camStreamRef.current = stream;

      const audioTracks = stream.getAudioTracks();
      if (!audioTracks.length) {
        throw new Error('No active microphone track detected.');
      }

      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        if (audioContextRef.current) {
          audioContextRef.current.close().catch(() => {});
        }
        const ctx = new AudioCtx();
        if (ctx.state === 'suspended') {
          await ctx.resume().catch(() => {});
        }
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        analyser.smoothingTimeConstant = 0.65;
        source.connect(analyser);
        audioContextRef.current = ctx;
        analyserRef.current = analyser;
      }

      stream.getVideoTracks().forEach((vt) => {
        vt.onended = () => {
          setCamMicReady(false);
          logReferenceWarning('camera_stopped', 'Camera feed stopped during exam', 'Camera disconnected');
        };
      });

      setCamMicReady(true);
      setTimeout(attachCamToVideoElements, 50);
    } catch (err) {
      setCamMicReady(false);
      setCamMicError(err?.message || 'Camera and Microphone permission denied. Please allow access.');
    } finally {
      setRequestingMedia(false);
    }
  };

  // Request Screen Capture + Start Screen Recording (before entering exam)
  const handleEnableScreenRecording = async () => {
    setScreenError('');
    setRequestingMedia(true);
    try {
      if (!navigator.mediaDevices?.getDisplayMedia) {
        throw new Error('Screen recording (getDisplayMedia) is not supported in this browser.');
      }
      if (screenStreamRef.current) {
        screenStreamRef.current.getTracks().forEach(t => t.stop());
      }

      const screenStream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 10, max: 15 } },
        audio: false
      });
      screenStreamRef.current = screenStream;

      const tracksToRecord = [...screenStream.getVideoTracks()];
      if (camStreamRef.current) {
        tracksToRecord.push(...camStreamRef.current.getAudioTracks());
      }

      if (typeof MediaRecorder !== 'undefined' && tracksToRecord.length > 0) {
        try {
          const combined = new MediaStream(tracksToRecord);
          const recorder = new MediaRecorder(combined);
          recordedChunksRef.current = [];
          recorder.ondataavailable = (ev) => {
            if (ev.data && ev.data.size > 0) {
              recordedChunksRef.current.push(ev.data);
            }
          };
          recorder.start(5000);
          mediaRecorderRef.current = recorder;
          setIsRecordingScreen(true);
        } catch {
          setIsRecordingScreen(true);
        }
      }

      screenStream.getVideoTracks().forEach((st) => {
        st.onended = () => {
          setScreenReady(false);
          setIsRecordingScreen(false);
          logReferenceWarning('screen_share_stopped', 'Screen sharing stopped mid-exam', 'Screen sharing was stopped');
        };
      });

      setScreenReady(true);
    } catch (err) {
      setScreenReady(false);
      setIsRecordingScreen(false);
      setScreenError(err?.message || 'Screen share permission denied. Please share your screen to continue.');
    } finally {
      setRequestingMedia(false);
    }
  };

  // Continuous Single-Face Detector Loop (runs in both 'setup' and 'exam')
  useEffect(() => {
    if (!camMicReady || !faceModelReady || phase === 'finished' || examFinishedState) return undefined;

    let stopped = false;
    const runFaceCheck = async () => {
      if (stopped) return;
      const videoEl = phase === 'exam' ? hudVideoRef.current : setupVideoRef.current;
      if (!videoEl || videoEl.readyState < 2 || videoEl.videoWidth === 0) return;

      let count;
      if (faceApiRef.current) {
        try {
          const opts = new faceApiRef.current.TinyFaceDetectorOptions({ inputSize: 224, scoreThreshold: 0.42 });
          const detections = await faceApiRef.current.detectAllFaces(videoEl, opts);
          count = Array.isArray(detections) ? detections.length : 0;
        } catch {
          count = null;
        }
      } else if ('FaceDetector' in window) {
        try {
          const fd = new window.FaceDetector({ fastMode: true, maxDetectedFaces: 5 });
          const faces = await fd.detect(videoEl);
          count = Array.isArray(faces) ? faces.length : 0;
        } catch {
          count = 1;
        }
      } else {
        // Fallback when model cannot run: treat live video frame presence as 1
        count = 1;
      }

      if (stopped || count === null) return;
      setFaceCount(count);

      if (phase === 'exam' && proctoringReadyRef.current) {
        if (count === 0) {
          consecutiveZeroFaceRef.current += 1;
          consecutiveMultiFaceRef.current = 0;
          if (consecutiveZeroFaceRef.current >= 2) {
            logReferenceWarning('no_face', 'No face detected in camera frame', 'Face not visible in camera');
          }
        } else if (count > 1) {
          consecutiveMultiFaceRef.current += 1;
          consecutiveZeroFaceRef.current = 0;
          if (consecutiveMultiFaceRef.current >= 1) {
            logReferenceWarning(
              'multiple_faces',
              `${count} faces detected in camera (only 1 allowed)`,
              `${count} faces detected in camera`
            );
          }
        } else {
          consecutiveZeroFaceRef.current = 0;
          consecutiveMultiFaceRef.current = 0;
        }
      }
    };

    const initialT = setTimeout(runFaceCheck, 350);
    const interval = setInterval(runFaceCheck, 1500);
    return () => {
      stopped = true;
      clearTimeout(initialT);
      clearInterval(interval);
    };
  }, [camMicReady, faceModelReady, phase, examFinishedState, logReferenceWarning]);

  // Continuous Microphone Audio / Sound Detection Loop (runs in both 'setup' and 'exam')
  useEffect(() => {
    if (!camMicReady || !analyserRef.current || phase === 'finished' || examFinishedState) return undefined;

    const analyser = analyserRef.current;
    const freqData = new Uint8Array(analyser.frequencyBinCount);

    const interval = setInterval(() => {
      if (!analyserRef.current) return;
      analyser.getByteFrequencyData(freqData);
      let sum = 0;
      for (let i = 0; i < freqData.length; i += 1) {
        sum += freqData[i];
      }
      const avg = freqData.length > 0 ? sum / freqData.length : 0;
      const level = Math.min(100, Math.round((avg / 90) * 100));
      setMicLevel(level);

      const isLoud = level >= 28;
      setSoundSpikeActive(isLoud);

      if (phase === 'exam' && proctoringReadyRef.current) {
        if (isLoud) {
          consecutiveLoudMicRef.current += 1;
          if (consecutiveLoudMicRef.current >= 4) {
            consecutiveLoudMicRef.current = 0;
            logReferenceWarning(
              'audio_detected',
              `Sound / voice detected on microphone (Level ${level}%)`,
              `Sound detected (${level}%)`
            );
          }
        } else {
          consecutiveLoudMicRef.current = 0;
        }
      }
    }, 200);

    return () => clearInterval(interval);
  }, [camMicReady, phase, examFinishedState, logReferenceWarning]);

  const requestExamFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen();
      }
      if (navigator.keyboard?.lock) {
        await navigator.keyboard.lock(['Escape']).catch(() => {});
      }
      setIsFullscreenActive(Boolean(document.fullscreenElement));
    } catch {
      setIsFullscreenActive(Boolean(document.fullscreenElement));
    }
  }, []);

  // Triggered from Pre-Exam Verification Gate button click (fresh user gesture -> seamless fullscreen + POST /start!)
  const handleEnterExamWithFullscreen = async () => {
    if (!camMicReady || !screenReady || faceCount !== 1) return;
    setStartingExam(true);
    setErrorMsg('');

    try {
      // Request fullscreen directly inside this click handler before async network call
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen().catch(() => {});
      }
      if (navigator.keyboard?.lock) {
        await navigator.keyboard.lock(['Escape']).catch(() => {});
      }
      setIsFullscreenActive(Boolean(document.fullscreenElement));

      if (!startRequestRef.current || startRequestRef.current.quizId !== id) {
        startRequestRef.current = {
          quizId: id,
          promise: axios.post(`/quizzes/${id}/start`)
        };
      }
      const { data } = await startRequestRef.current.promise;

      setQuiz(data.quiz);
      setAttemptNumber(data.attempt?.attemptNumber || 1);
      setQuestions(data.questions || []);
      setViolationCount(data.attempt?.violationCount || 0);
      setViolationsLog([...(data.attempt?.violations || [])].reverse());

      const initialMap = {};
      (data.attempt?.answers || []).forEach((ans) => {
        initialMap[String(ans.questionId)] = {
          selectedOptionIndex: ans.selectedOptionIndex ?? null,
          markedForReview: Boolean(ans.markedForReview),
          visited: Boolean(ans.visited)
        };
      });
      if (data.questions?.[0]?._id) {
        const firstId = String(data.questions[0]._id);
        initialMap[firstId] = {
          selectedOptionIndex: initialMap[firstId]?.selectedOptionIndex ?? null,
          markedForReview: initialMap[firstId]?.markedForReview ?? false,
          visited: true
        };
      }
      answersByQIdRef.current = initialMap;
      setAnswersByQId(initialMap);

      const serverNowMs = data.serverNow ? new Date(data.serverNow).getTime() : Date.now();
      const clockOffsetMs = serverNowMs - Date.now();
      const rawExpiresMs = new Date(data.attempt.expiresAt).getTime();
      expiresAtMsRef.current = rawExpiresMs - clockOffsetMs;

      const initialLeft = Math.max(0, Math.floor((expiresAtMsRef.current - Date.now()) / 1000));
      setRemainingSeconds(initialLeft);

      setPhase('exam');
      setTimeout(() => {
        proctoringReadyRef.current = true;
      }, 900);
    } catch (err) {
      startRequestRef.current = null;
      const resp = err.response?.data;
      if (resp?.alreadySubmitted) {
        cleanupMediaProctoring();
        setPhase('finished');
        setExamFinishedState({ alreadySubmitted: true, message: resp.message });
      } else {
        setErrorMsg(resp?.message || 'Unable to launch quiz.');
      }
    } finally {
      setStartingExam(false);
    }
  };

  // Countdown tick & automatic submit ONLY on timer expiration
  const finalizeSubmission = useCallback(async (isAuto = false) => {
    if (submittingRef.current || examFinishedState) return;
    submittingRef.current = true;
    setSubmitting(true);
    try {
      if (pendingSavesRef.current.size > 0) {
        await Promise.allSettled([...pendingSavesRef.current]);
      }
      const answersSnapshot = Object.entries(answersByQIdRef.current).map(([questionId, st]) => ({
        questionId,
        selectedOptionIndex: st?.selectedOptionIndex ?? null,
        markedForReview: Boolean(st?.markedForReview),
        visited: Boolean(st?.visited)
      }));

      const { data } = await axios.post(`/quizzes/${id}/submit`, {
        isAutoSubmit: isAuto,
        answers: answersSnapshot
      });
      cleanupMediaProctoring();
      if (!focusModeEnabledRef.current && document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      }
      if (navigator.keyboard?.unlock) {
        try { navigator.keyboard.unlock(); } catch { /* ignore */ }
      }
      setPhase('finished');
      setExamFinishedState(data.attempt || { status: isAuto ? 'auto_submitted' : 'submitted' });
      refreshUser?.();
    } catch (err) {
      submittingRef.current = false;
      if (!isAuto) {
        Swal.fire('Submit Error', err.response?.data?.message || 'Failed to submit exam.', 'error');
      }
    } finally {
      setSubmitting(false);
    }
  }, [id, examFinishedState, refreshUser, cleanupMediaProctoring]);

  useEffect(() => {
    if (phase !== 'exam' || errorMsg || examFinishedState || !quiz) return undefined;
    const timer = setInterval(() => {
      const left = Math.max(0, Math.floor((expiresAtMsRef.current - Date.now()) / 1000));
      setRemainingSeconds(left);
      if (left <= 0) {
        clearInterval(timer);
        finalizeSubmission(true);
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [phase, errorMsg, examFinishedState, quiz, finalizeSubmission]);

  // Warning-only Listeners for Fullscreen Exit, Tab Switch, Blur, Esc, Blocked Shortcuts
  useEffect(() => {
    if (phase !== 'exam' || errorMsg || examFinishedState || !quiz) return undefined;

    const handleFullscreenChange = () => {
      const activeFs = Boolean(document.fullscreenElement);
      setIsFullscreenActive(activeFs);
      if (!activeFs && proctoringReadyRef.current) {
        logReferenceWarning('fullscreen_exit', 'Exited fullscreen mode', 'Fullscreen exited (recorded as warning)');
      }
    };

    const handleVisibilityChange = () => {
      if (document.hidden && proctoringReadyRef.current) {
        logReferenceWarning('tab_switch', 'Switched browser tab during exam', 'Tab switch logged');
      }
    };

    const handleWindowBlur = () => {
      if (proctoringReadyRef.current) {
        logReferenceWarning('window_blur', 'Exam window lost focus', 'Window focus lost');
      }
    };

    const handleKeyDown = (e) => {
      const key = e.key;
      const lowerKey = String(key || '').toLowerCase();
      const hasMod = e.ctrlKey || e.metaKey;

      if (key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (proctoringReadyRef.current) {
          logReferenceWarning('esc_key', 'Pressed Esc during exam', 'Esc key blocked');
        }
        return;
      }

      const blockedCombos =
        key === 'F11' ||
        key === 'F12' ||
        key === 'PrintScreen' ||
        (hasMod && ['c', 'v', 'x', 'a', 'u', 's', 'r', 'p', 'w', 't'].includes(lowerKey)) ||
        (hasMod && e.shiftKey && ['i', 'j', 'c', 's'].includes(lowerKey)) ||
        (e.altKey && key === 'Tab');

      if (blockedCombos) {
        e.preventDefault();
        e.stopPropagation();
        if (proctoringReadyRef.current) {
          logReferenceWarning(
            'shortcut_blocked',
            `Blocked shortcut: ${hasMod ? 'Mod+' : ''}${e.shiftKey ? 'Shift+' : ''}${key}`,
            'Restricted shortcut blocked'
          );
        }
      }
    };

    const preventDefaultEvent = (e) => e.preventDefault();
    const handleBeforeUnload = (e) => {
      if (!submittingRef.current && !examFinishedState) {
        e.preventDefault();
        e.returnValue = '';
      }
    };

    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('blur', handleWindowBlur);
    window.addEventListener('keydown', handleKeyDown, true);
    document.addEventListener('contextmenu', preventDefaultEvent);
    document.addEventListener('copy', preventDefaultEvent);
    document.addEventListener('cut', preventDefaultEvent);
    document.addEventListener('paste', preventDefaultEvent);
    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('blur', handleWindowBlur);
      window.removeEventListener('keydown', handleKeyDown, true);
      document.removeEventListener('contextmenu', preventDefaultEvent);
      document.removeEventListener('copy', preventDefaultEvent);
      document.removeEventListener('cut', preventDefaultEvent);
      document.removeEventListener('paste', preventDefaultEvent);
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [phase, errorMsg, examFinishedState, quiz, logReferenceWarning]);

  const persistAnswer = useCallback(async (questionId, patch) => {
    const reqPromise = axios.put(`/quizzes/${id}/answer`, {
      questionId,
      ...patch
    });
    pendingSavesRef.current.add(reqPromise);
    try {
      const { data } = await reqPromise;
      if (data?.expired) {
        cleanupMediaProctoring();
        setPhase('finished');
        setExamFinishedState({ status: 'auto_submitted', autoReason: 'Time expired.' });
      }
    } catch (err) {
      if (err.response?.data?.expired) {
        cleanupMediaProctoring();
        setPhase('finished');
        setExamFinishedState({ status: 'auto_submitted', autoReason: 'Time expired.' });
      }
    } finally {
      pendingSavesRef.current.delete(reqPromise);
    }
  }, [id, cleanupMediaProctoring]);

  const currentQuestion = questions[currentIdx] || null;
  const currentAnswerState = currentQuestion
    ? (answersByQId[String(currentQuestion._id)] || { selectedOptionIndex: null, markedForReview: false, visited: true })
    : null;

  const goToQuestion = useCallback((nextIndex) => {
    if (nextIndex < 0 || nextIndex >= questions.length) return;
    setCurrentIdx(nextIndex);
    const targetQ = questions[nextIndex];
    if (!targetQ) return;
    const qId = String(targetQ._id);
    if (answersByQIdRef.current[qId]?.visited) return;
    const updated = {
      ...answersByQIdRef.current,
      [qId]: {
        selectedOptionIndex: answersByQIdRef.current[qId]?.selectedOptionIndex ?? null,
        markedForReview: answersByQIdRef.current[qId]?.markedForReview ?? false,
        visited: true
      }
    };
    answersByQIdRef.current = updated;
    setAnswersByQId(updated);
    persistAnswer(qId, { visited: true });
  }, [questions, persistAnswer]);

  const handleSelectOption = (optIdx) => {
    if (!currentQuestion) return;
    const qId = String(currentQuestion._id);
    const updated = {
      ...answersByQIdRef.current,
      [qId]: {
        selectedOptionIndex: optIdx,
        markedForReview: answersByQIdRef.current[qId]?.markedForReview ?? false,
        visited: true
      }
    };
    answersByQIdRef.current = updated;
    setAnswersByQId(updated);
    persistAnswer(qId, { selectedOptionIndex: optIdx, visited: true });
  };

  const handleClearResponse = () => {
    if (!currentQuestion) return;
    const qId = String(currentQuestion._id);
    const updated = {
      ...answersByQIdRef.current,
      [qId]: {
        selectedOptionIndex: null,
        markedForReview: answersByQIdRef.current[qId]?.markedForReview ?? false,
        visited: true
      }
    };
    answersByQIdRef.current = updated;
    setAnswersByQId(updated);
    persistAnswer(qId, { selectedOptionIndex: null, visited: true });
  };

  const handleToggleMarkAndNext = () => {
    if (!currentQuestion) return;
    const qId = String(currentQuestion._id);
    const nextMarked = !(answersByQIdRef.current[qId]?.markedForReview);
    const updated = {
      ...answersByQIdRef.current,
      [qId]: {
        selectedOptionIndex: answersByQIdRef.current[qId]?.selectedOptionIndex ?? null,
        markedForReview: nextMarked,
        visited: true
      }
    };
    answersByQIdRef.current = updated;
    setAnswersByQId(updated);
    persistAnswer(qId, { markedForReview: nextMarked, visited: true });
    if (currentIdx + 1 < questions.length) {
      goToQuestion(currentIdx + 1);
    }
  };

  const paletteStats = useMemo(() => {
    let answered = 0;
    let notAnswered = 0;
    let marked = 0;
    let answeredMarked = 0;
    let notVisited = 0;

    questions.forEach((q) => {
      const st = answersByQId[String(q._id)];
      const hasAns = st && st.selectedOptionIndex !== null && st.selectedOptionIndex !== undefined;
      const isMarked = Boolean(st?.markedForReview);
      const isVisited = Boolean(st?.visited);

      if (hasAns && isMarked) answeredMarked += 1;
      else if (hasAns) answered += 1;
      else if (isMarked) marked += 1;
      else if (isVisited) notAnswered += 1;
      else notVisited += 1;
    });

    return { answered, notAnswered, marked, answeredMarked, notVisited };
  }, [questions, answersByQId]);

  const warningBreakdown = useMemo(() => {
    const counts = {
      tabSwitch: 0,
      fullscreenEsc: 0,
      face: 0,
      sound: 0,
      shortcutDevice: 0
    };
    violationsLog.forEach((v) => {
      const t = v?.type;
      if (t === 'tab_switch' || t === 'window_blur') counts.tabSwitch += 1;
      else if (t === 'fullscreen_exit' || t === 'esc_key') counts.fullscreenEsc += 1;
      else if (t === 'no_face' || t === 'multiple_faces') counts.face += 1;
      else if (t === 'audio_detected') counts.sound += 1;
      else counts.shortcutDevice += 1;
    });
    return counts;
  }, [violationsLog]);

  const watermarkStyle = useMemo(() => {
    const rollLabel = String(user?.rollNumber || user?.email || user?.name || 'STUDENT')
      .replace(/[<>&"']/g, '');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="180" viewBox="0 0 300 180">
      <g transform="rotate(-26 150 90)" fill="#0f172a" fill-opacity="0.065" font-family="system-ui,-apple-system,sans-serif" text-anchor="middle">
        <text x="150" y="84" font-size="16" font-weight="800" letter-spacing="1.4">${rollLabel}</text>
        <text x="150" y="104" font-size="11.5" font-weight="700" letter-spacing="2">SRMS27 Quiz</text>
      </g>
    </svg>`;
    return {
      backgroundImage: `url("data:image/svg+xml,${encodeURIComponent(svg)}")`,
      backgroundRepeat: 'repeat'
    };
  }, [user?.rollNumber, user?.email, user?.name]);

  const handleManualSubmitConfirm = async () => {
    const confirm = await Swal.fire({
      icon: 'question',
      title: 'Submit Final Quiz Exam?',
      html: `
        <div class="text-left text-xs space-y-2 text-slate-700">
          <div class="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
            <div><strong>Answered:</strong> ${paletteStats.answered} / ${questions.length}</div>
            <div><strong>Answered &amp; Marked for Review:</strong> ${paletteStats.answeredMarked}</div>
            <div><strong>Marked for Review (Unanswered):</strong> ${paletteStats.marked}</div>
            <div><strong>Not Answered / Not Visited:</strong> ${paletteStats.notAnswered + paletteStats.notVisited}</div>
          </div>
          <p class="text-slate-500">Once submitted, you cannot alter your responses for this attempt.</p>
        </div>
      `,
      showCancelButton: true,
      confirmButtonText: 'Yes, Submit Exam',
      confirmButtonColor: '#15803d',
      cancelButtonColor: '#64748b',
      background: '#ffffff',
      color: '#0f172a'
    });
    if (confirm.isConfirmed) {
      finalizeSubmission(false);
    }
  };

  const loadPostExamReport = useCallback(async (targetAttemptNo = null) => {
    setPostExamReportLoading(true);
    try {
      const q = targetAttemptNo ? `?attemptNumber=${targetAttemptNo}` : '';
      const { data } = await axios.get(`/quizzes/${id}/result${q}`);
      setPostExamReport(data);
    } catch {
      // Fallback summary banner remains visible if report fetch fails
    } finally {
      setPostExamReportLoading(false);
    }
  }, [id]);

  useEffect(() => {
    if (!examFinishedState) return;
    loadPostExamReport(examFinishedState.attemptNumber || null);
  }, [examFinishedState, loadPostExamReport]);

  // Error Screen
  if (errorMsg) {
    return (
      <div className="min-h-screen bg-[#f3f6fa] text-slate-900 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-7 text-center space-y-4 shadow-md">
          <AlertTriangle size={34} className="mx-auto text-rose-600" />
          <h2 className="text-lg font-bold text-slate-900">Cannot Start Quiz</h2>
          <p className="text-xs text-slate-600">{errorMsg}</p>
          <button
            type="button"
            onClick={() => navigate('/student/quizzes')}
            className="px-5 py-2.5 rounded-lg bg-[#0b3d91] hover:bg-[#092f70] text-white text-xs font-bold cursor-pointer"
          >
            Return to Quizzes
          </button>
        </div>
      </div>
    );
  }

  // Post-Exam Report Screen
  if (examFinishedState || phase === 'finished') {
    return (
      <div className="min-h-screen bg-[#f3f6fa] text-slate-900 flex flex-col">
        <header className="bg-[#0b3d91] text-white px-4 sm:px-6 py-3 border-b border-[#082c6c] flex flex-wrap items-center justify-between gap-3 shrink-0 shadow-xs">
          <div className="flex items-center gap-3 min-w-0">
            <div className="px-2.5 py-1 rounded bg-white text-[#0b3d91] text-[11px] font-extrabold uppercase tracking-wide shrink-0">
              SRMS27 CBT Report
            </div>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-bold truncate text-white">
                {postExamReport?.quiz?.title || quiz?.title || 'Self-Assessment Quiz Report'}
              </h1>
              <p className="text-[11px] text-blue-100 truncate">
                {user?.name} ({user?.rollNumber || user?.email}) &bull; Attempt #{postExamReport?.attempt?.attemptNumber || attemptNumber}
                {(postExamReport?.quiz?.maxAttempts || quiz?.maxAttempts)
                  ? ` of ${postExamReport?.quiz?.maxAttempts || quiz?.maxAttempts}`
                  : ' • Unlimited Attempts'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => navigate('/student/quizzes')}
            className="px-4 py-2 rounded bg-white hover:bg-blue-50 text-[#0b3d91] text-xs font-extrabold cursor-pointer shadow-xs transition-colors"
          >
            Return to Quizzes Hub
          </button>
        </header>

        <main className="flex-1 max-w-4xl w-full mx-auto p-4 sm:p-6 space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4 shadow-xs">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
                <CheckCircle2 size={24} />
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  {examFinishedState?.status === 'auto_submitted' ? 'Quiz Auto-Submitted' : 'Quiz Submitted Successfully'}
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  {examFinishedState?.autoReason || examFinishedState?.message || 'Your responses have been evaluated cleanly.'}
                </p>
              </div>
            </div>

            {!postExamReport && examFinishedState?.totalMarks > 0 && (
              <div className="flex items-center gap-3 text-xs font-bold">
                <span className="px-3 py-1.5 rounded bg-blue-50 border border-blue-200 text-[#0b3d91]">
                  Score: {examFinishedState.obtainedMarks} / {examFinishedState.totalMarks} ({examFinishedState.percentage}%)
                </span>
              </div>
            )}
          </div>

          {postExamReportLoading && !postExamReport ? (
            <div className="bg-white border border-slate-200 rounded-xl p-8">
              <Loader text="Generating detailed score, SaRu AI review & question-by-question report..." />
            </div>
          ) : postExamReport ? (
            <QuizDetailedReport
              resultData={postExamReport}
              onSelectAttempt={loadPostExamReport}
              forceLight
            />
          ) : null}
        </main>
      </div>
    );
  }

  // PRE-EXAM CAMERA, MIC & SCREEN RECORD VERIFICATION GATE (Before entering exam!)
  if (phase === 'setup') {
    const canLaunchExam = camMicReady && screenReady && faceCount === 1 && faceModelReady && !startingExam;

    return (
      <div className="min-h-screen bg-[#f3f6fa] text-slate-900 flex flex-col">
        {startingExam && <Loader fullScreen text="Entering fullscreen & initializing CBT exam..." />}

        <header className="bg-[#0b3d91] text-white px-4 sm:px-6 py-3 border-b border-[#082c6c] flex items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-3 min-w-0">
            <div className="px-2.5 py-1 rounded bg-white text-[#0b3d91] text-[11px] font-extrabold uppercase tracking-wide shrink-0">
              SRMS27 CBT Setup
            </div>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-bold truncate">Pre-Exam Camera, Mic &amp; Screen Check</h1>
              <p className="text-[11px] text-blue-100 truncate">
                {user?.name} ({user?.rollNumber || user?.email})
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              cleanupMediaProctoring();
              navigate('/student/quizzes');
            }}
            className="px-3.5 py-1.5 rounded bg-white/15 hover:bg-white/25 text-white text-xs font-bold cursor-pointer"
          >
            Back to Quizzes
          </button>
        </header>

        <main className="flex-1 max-w-4xl w-full mx-auto p-4 sm:p-6 flex items-center justify-center">
          <div className="w-full bg-white border border-slate-200 rounded-2xl shadow-md overflow-hidden">
            <div className="bg-slate-50 border-b border-slate-200 px-6 py-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">Verify Proctoring Environment Before Entering</h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Grant Camera (single face), Microphone, and Screen Recording access first. Fullscreen starts smoothly when you click Enter Exam.
                </p>
              </div>
              <span className="px-2.5 py-1 rounded bg-sky-50 border border-sky-200 text-sky-800 text-[11px] font-bold">
                Warnings Logged for Reference Only (Non-Terminating)
              </span>
            </div>

            <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
              {/* Left: Live Webcam + Single-Face Verification + Mic Audio Meter */}
              <div className="space-y-3">
                <div className="relative rounded-xl overflow-hidden bg-slate-900 border border-slate-300 aspect-video flex items-center justify-center">
                  <video
                    ref={setupVideoRef}
                    autoPlay
                    muted
                    playsInline
                    className={`w-full h-full object-cover scale-x-[-1] ${camMicReady ? 'block' : 'hidden'}`}
                  />
                  {!camMicReady && (
                    <div className="text-center p-4 space-y-2 text-slate-300">
                      <Camera size={32} className="mx-auto text-slate-400" />
                      <p className="text-xs font-semibold">Camera preview appears here once permitted</p>
                    </div>
                  )}

                  {camMicReady && (
                    <div className={`absolute top-2.5 left-2.5 px-2.5 py-1 rounded-md text-[11px] font-bold flex items-center gap-1.5 shadow-sm ${
                      !faceModelReady
                        ? 'bg-slate-900/80 text-white'
                        : faceCount === 1
                        ? 'bg-emerald-600 text-white'
                        : 'bg-rose-600 text-white'
                    }`}>
                      <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                      <span>
                        {!faceModelReady
                          ? 'Loading face detector...'
                          : faceCount === 1
                          ? 'Single Face Verified (1)'
                          : faceCount === 0
                          ? 'No Face Visible'
                          : `${faceCount} Faces Detected — Only 1 Allowed`}
                      </span>
                    </div>
                  )}
                </div>

                {/* Live Mic Audio Meter */}
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                    <span className="flex items-center gap-1.5">
                      <Volume2 size={14} className={soundSpikeActive ? 'text-amber-600' : 'text-[#0b3d91]'} />
                      <span>Microphone Sound Monitor</span>
                    </span>
                    <span className="font-mono text-[11px]">
                      {camMicReady ? `${micLevel}% ${soundSpikeActive ? '• Sound Detected' : '• Quiet'}` : 'Not Active'}
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-slate-200 overflow-hidden">
                    <div
                      style={{ width: `${camMicReady ? Math.max(4, micLevel) : 0}%` }}
                      className={`h-full transition-all duration-150 ${
                        micLevel >= 28 ? 'bg-amber-500' : 'bg-emerald-600'
                      }`}
                    />
                  </div>
                </div>
              </div>

              {/* Right: 3-Step Checklist & Launch Action */}
              <div className="space-y-3.5">
                {/* Step 1: Camera & Microphone */}
                <div className={`p-4 rounded-xl border ${camMicReady ? 'bg-emerald-50/70 border-emerald-300' : 'bg-white border-slate-200'}`}>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${camMicReady ? 'bg-emerald-600 text-white' : 'bg-blue-50 text-[#0b3d91]'}`}>
                        <Camera size={16} />
                      </div>
                      <div>
                        <div className="text-xs font-extrabold text-slate-900">1. Camera &amp; Microphone Access</div>
                        <div className="text-[11px] text-slate-600">
                          {camMicReady ? 'Camera & Microphone active and monitoring' : 'Required before entering exam'}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={requestingMedia}
                      onClick={handleEnableCameraAndMic}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer shrink-0 ${
                        camMicReady
                          ? 'bg-emerald-600 text-white'
                          : 'bg-[#0b3d91] hover:bg-[#092f70] text-white'
                      }`}
                    >
                      {camMicReady ? 'Enabled ✓' : 'Allow Cam & Mic'}
                    </button>
                  </div>
                  {camMicError && (
                    <p className="mt-2 text-[11px] font-semibold text-rose-600">{camMicError}</p>
                  )}
                </div>

                {/* Step 2: Screen Recording */}
                <div className={`p-4 rounded-xl border ${screenReady ? 'bg-emerald-50/70 border-emerald-300' : 'bg-white border-slate-200'}`}>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${screenReady ? 'bg-emerald-600 text-white' : 'bg-blue-50 text-[#0b3d91]'}`}>
                        <Monitor size={16} />
                      </div>
                      <div>
                        <div className="text-xs font-extrabold text-slate-900">2. Screen Recording Share</div>
                        <div className="text-[11px] text-slate-600">
                          {screenReady ? 'Screen recording active during exam' : 'Share Entire Screen / Window to enable recording'}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={requestingMedia}
                      onClick={handleEnableScreenRecording}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer shrink-0 ${
                        screenReady
                          ? 'bg-emerald-600 text-white'
                          : 'bg-[#0b3d91] hover:bg-[#092f70] text-white'
                      }`}
                    >
                      {screenReady ? 'Recording ✓' : 'Share Screen'}
                    </button>
                  </div>
                  {screenError && (
                    <p className="mt-2 text-[11px] font-semibold text-rose-600">{screenError}</p>
                  )}
                </div>

                {/* Step 3: Single-Face Status */}
                <div className={`p-3.5 rounded-xl border text-xs flex items-center justify-between ${
                  camMicReady && faceCount === 1
                    ? 'bg-emerald-50/70 border-emerald-300 text-emerald-900'
                    : 'bg-amber-50/70 border-amber-200 text-amber-900'
                }`}>
                  <span className="font-bold">3. Single Face Verification:</span>
                  <span className="font-extrabold">
                    {!camMicReady
                      ? 'Waiting for Camera'
                      : !faceModelReady
                      ? 'Initializing...'
                      : faceCount === 1
                      ? '1 Face Confirmed ✓'
                      : faceCount === 0
                      ? 'Position Face in Frame'
                      : `${faceCount} Faces (1 Allowed)`}
                  </span>
                </div>

                {/* Launch Button */}
                <button
                  type="button"
                  disabled={!canLaunchExam}
                  onClick={handleEnterExamWithFullscreen}
                  className="w-full py-3 rounded-xl bg-[#16a34a] hover:bg-[#15803d] disabled:bg-slate-300 disabled:text-slate-500 text-white text-sm font-extrabold cursor-pointer disabled:cursor-not-allowed shadow-sm flex items-center justify-center gap-2 transition-colors"
                >
                  {startingExam ? <Loader2 size={16} className="animate-spin" /> : <Maximize2 size={16} />}
                  <span>
                    {!camMicReady || !screenReady
                      ? 'Allow Camera, Mic & Screen Share Above'
                      : faceCount !== 1
                      ? 'Ensure Exactly 1 Face is Visible in Camera'
                      : 'Enter Fullscreen & Start Exam Now'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </main>
      </div>
    );
  }

  const totalMarkedCount = paletteStats.marked + paletteStats.answeredMarked;

  return (
    <div className="min-h-screen lg:h-screen lg:overflow-hidden bg-[#eef2f6] text-slate-900 flex flex-col select-none font-sans">
      {submitting && (
        <Loader fullScreen text="Submitting & grading your quiz..." />
      )}

      {/* TOP JEE / NTA INSTITUTIONAL HEADER */}
      <header className="bg-[#0b3d91] text-white px-4 sm:px-6 py-2.5 border-b border-[#082c6c] flex flex-wrap items-center justify-between gap-3 shrink-0 shadow-xs relative z-40">
        <div className="flex items-center gap-3 min-w-0">
          <div className="px-2.5 py-1 rounded bg-white text-[#0b3d91] text-[11px] font-extrabold uppercase tracking-wide shrink-0 shadow-xs">
            SRMS27 CBT
          </div>
          <div className="min-w-0">
            <h1 className="text-sm sm:text-base font-bold tracking-tight truncate text-white">
              {quiz?.title || 'Placement Assessment'}
            </h1>
            <p className="text-[11px] text-blue-100 truncate">
              {quiz?.batchName} &bull; Attempt #{attemptNumber}{quiz?.maxAttempts ? ` of ${quiz.maxAttempts}` : ' • Unlimited Attempts'}
            </p>
          </div>
        </div>

        {/* TOP-RIGHT QUICK STATUS + TIMER */}
        <div className="flex flex-wrap items-center gap-2.5">
          {!isFullscreenActive && (
            <button
              type="button"
              onClick={requestExamFullscreen}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-extrabold cursor-pointer"
              title="Restore Fullscreen View"
            >
              <Maximize2 size={12} />
              <span>Fullscreen</span>
            </button>
          )}

          <div className={`px-3 py-1.5 rounded text-xs font-bold border flex items-center gap-1.5 ${
            violationCount > 0
              ? 'bg-amber-400 text-slate-950 border-amber-300'
              : 'bg-white/10 text-blue-50 border-white/20'
          }`}>
            <ShieldAlert size={14} />
            <span>Total Warnings: {violationCount}</span>
          </div>

          {/* NTA-style Time Left Box */}
          <div className={`px-3.5 py-1 rounded border flex items-center gap-2 ${
            remainingSeconds <= 60
              ? 'bg-rose-600 text-white border-rose-300 animate-pulse'
              : remainingSeconds <= 300
              ? 'bg-amber-400 text-slate-950 border-amber-300'
              : 'bg-white text-slate-900 border-slate-200'
          }`}>
            <Clock size={15} className={remainingSeconds <= 60 ? 'text-white' : 'text-[#0b3d91]'} />
            <div className="leading-tight">
              <div className={`text-[9px] font-bold uppercase tracking-wider ${remainingSeconds <= 60 ? 'text-rose-100' : 'text-slate-500'}`}>
                Time Left
              </div>
              <div className="font-mono text-sm font-extrabold tabular-nums">
                {formatCountdown(remainingSeconds)}
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Non-blocking Top-Right Warning Toast (never interrupts exam or questions) */}
      {latestWarningBanner && (
        <div className="fixed top-20 right-4 z-50 max-w-xs bg-amber-50 border border-amber-300 text-amber-950 rounded-lg px-3.5 py-2.5 shadow-lg flex items-start gap-2.5 animate-in fade-in duration-200">
          <ShieldAlert size={16} className="text-amber-600 shrink-0 mt-0.5" />
          <div className="text-xs leading-snug">
            <div className="font-extrabold">Warning Logged #{violationCount}: {latestWarningBanner.title}</div>
            <div className="text-[11px] text-amber-800">{latestWarningBanner.detail} (Exam continues normally)</div>
          </div>
        </div>
      )}

      {/* JEE SECTION & MARKING SCHEME SUB-BAR */}
      <div className="bg-white border-b border-slate-300 px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded bg-[#1d4ed8] text-white text-xs font-bold">
            <BookOpen size={13} />
            <span>Section: Assessment Questions</span>
          </span>
          <span className="text-xs font-semibold text-slate-600 hidden sm:inline">
            Total Questions: {questions.length}
          </span>
        </div>

        <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
          <span>Marking Scheme:</span>
          <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold">
            +{currentQuestion?.marks || 1} Correct
          </span>
          <span className="px-2 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 font-bold">
            -{Number(quiz?.negativeMarking) || 0} Incorrect
          </span>
        </div>
      </div>

      {/* TWO-PANE CBT STAGE (Fixed viewport on desktop; right palette scrolls internally) */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        {/* LEFT FIXED MAIN QUESTION PANE WITH ROLL NUMBER + SSMS QUIZ WATERMARK */}
        <main className="flex-1 min-h-0 bg-white flex flex-col justify-between overflow-hidden relative">
          {/* Repeating Diagonal Watermark Overlay */}
          <div
            aria-hidden="true"
            style={watermarkStyle}
            className="absolute inset-0 pointer-events-none select-none z-0"
          />

          {currentQuestion ? (
            <div className="relative z-10 flex-1 min-h-0 flex flex-col overflow-hidden">
              {/* Question Number Strip */}
              <div className="bg-[#f8fafc]/90 border-b border-slate-200 px-5 sm:px-7 py-2.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2.5">
                  <span className="text-sm font-bold text-[#0b3d91]">
                    Question No. {currentIdx + 1}
                  </span>
                  <span className="text-xs font-semibold text-slate-500">
                    of {questions.length}
                  </span>
                  {currentAnswerState?.markedForReview && (
                    <span className="px-2 py-0.5 rounded bg-violet-100 text-violet-800 border border-violet-300 text-[11px] font-bold">
                      Marked for Review
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2 text-xs font-bold">
                  <span className="text-slate-600">Type: <strong className="text-slate-900">Single Choice MCQ</strong></span>
                </div>
              </div>

              {/* Scrollable Question Body + Radio Options (when prompt is long) */}
              <div className="flex-1 min-h-0 overflow-y-auto p-5 sm:p-7">
                <div className="max-w-4xl w-full space-y-5">
                  <div className="pb-4 border-b border-slate-200">
                    <p className="text-[15px] sm:text-base font-semibold text-slate-900 whitespace-pre-wrap leading-relaxed">
                      {currentQuestion.questionText}
                    </p>
                  </div>

                  <div className="space-y-2.5">
                    {currentQuestion.options.map((optText, oIdx) => {
                      const isSelected = currentAnswerState?.selectedOptionIndex === oIdx;
                      return (
                        <button
                          key={oIdx}
                          type="button"
                          onClick={() => handleSelectOption(oIdx)}
                          className={`w-full text-left px-4 py-3.5 rounded-lg border transition-colors flex items-center gap-3.5 cursor-pointer ${
                            isSelected
                              ? 'bg-[#eff6ff]/95 border-[#1d4ed8] ring-1 ring-[#1d4ed8]'
                              : 'bg-white/80 border-slate-300 hover:bg-slate-50/90 hover:border-slate-400'
                          }`}
                        >
                          <span className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                            isSelected ? 'border-[#1d4ed8]' : 'border-slate-400'
                          }`}>
                            {isSelected && <span className="w-2 h-2 rounded-full bg-[#1d4ed8]" />}
                          </span>

                          <span className={`w-7 h-7 rounded border flex items-center justify-center text-xs font-bold shrink-0 ${
                            isSelected
                              ? 'bg-[#1d4ed8] border-[#1d4ed8] text-white'
                              : 'bg-slate-100 border-slate-300 text-slate-700'
                          }`}>
                            {String.fromCharCode(65 + oIdx)}
                          </span>

                          <span className={`text-sm flex-1 ${
                            isSelected ? 'font-semibold text-slate-950' : 'font-medium text-slate-800'
                          }`}>
                            {optText}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="relative z-10 flex-1" />
          )}

          {/* JEE CBT STICKY ACTION FOOTER */}
          <div className="relative z-10 bg-[#f8fafc]/95 border-t border-slate-300 px-5 sm:px-7 py-3 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleToggleMarkAndNext}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-[#6d28d9] hover:bg-[#5b21b6] text-white text-xs font-bold cursor-pointer shadow-xs transition-colors"
              >
                <Flag size={13} />
                <span>{currentAnswerState?.markedForReview ? 'Unmark & Next' : 'Mark for Review & Next'}</span>
              </button>
              <button
                type="button"
                onClick={handleClearResponse}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-xs font-bold cursor-pointer transition-colors"
              >
                <RotateCcw size={13} />
                <span>Clear Response</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={currentIdx <= 0}
                onClick={() => goToQuestion(currentIdx - 1)}
                className="inline-flex items-center gap-1 px-4 py-2 rounded bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 text-xs font-bold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                <ChevronLeft size={14} />
                <span>Previous</span>
              </button>
              {currentIdx + 1 < questions.length ? (
                <button
                  type="button"
                  onClick={() => goToQuestion(currentIdx + 1)}
                  className="inline-flex items-center gap-1 px-5 py-2 rounded bg-[#16a34a] hover:bg-[#15803d] text-white text-xs font-bold cursor-pointer shadow-xs transition-colors"
                >
                  <span>Save &amp; Next</span>
                  <ChevronRight size={14} />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleManualSubmitConfirm}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded bg-[#0b3d91] hover:bg-[#092f70] text-white text-xs font-bold cursor-pointer shadow-xs transition-colors"
                >
                  <Send size={13} />
                  <span>Review &amp; Submit</span>
                </button>
              )}
            </div>
          </div>
        </main>

        {/* RIGHT-CORNER LIVE PROCTORING MONITOR, WARNING COUNTS & INTERNAL QUESTION PALETTE SCROLLER */}
        <aside className="w-full lg:w-[360px] bg-[#f4f7fb] border-t lg:border-t-0 lg:border-l border-slate-300 flex flex-col min-h-0 overflow-hidden shrink-0">
          {/* BIG TOP-RIGHT LIVE CAMERA, MIC SOUND & ALL WARNING COUNTS PANEL */}
          <div className="bg-white border-b border-slate-300 p-2.5 space-y-2 shrink-0">
            {/* Large Live Webcam Box */}
            <div className="relative rounded-lg overflow-hidden bg-slate-900 border-2 border-slate-300 h-32 sm:h-36 w-full shadow-xs">
                <video
                  ref={hudVideoRef}
                  autoPlay
                  muted
                  playsInline
                  className="w-full h-full object-cover scale-x-[-1]"
                />
                {isRecordingScreen && (
                  <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-black tracking-wider flex items-center gap-1 shadow-xs">
                    <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                    REC SCREEN
                  </span>
                )}
                <span className={`absolute top-2 right-2 px-2 py-0.5 rounded text-[10px] font-extrabold flex items-center gap-1 shadow-xs ${
                  faceCount === 1 ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white'
                }`}>
                  <Camera size={11} />
                  <span>
                    {faceCount === 1
                      ? '1 Face ✓'
                      : faceCount === 0
                      ? 'No Face!'
                      : `${faceCount} Faces!`}
                  </span>
                </span>
              </div>

              {/* Mic Sound Level Bar */}
              <div className="p-2 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
                <div className="flex items-center justify-between text-[11px] font-bold">
                  <span className={`inline-flex items-center gap-1.5 ${soundSpikeActive ? 'text-amber-700' : 'text-slate-700'}`}>
                    <Mic size={12} className={soundSpikeActive ? 'text-amber-600' : 'text-[#0b3d91]'} />
                    <span>{soundSpikeActive ? 'Mic Sound Detected' : 'Microphone Active'}</span>
                  </span>
                  <span className="font-mono text-slate-800">{micLevel}%</span>
                </div>
                <div className="h-2 w-full rounded-full bg-slate-200 overflow-hidden">
                  <div
                    style={{ width: `${Math.max(4, micLevel)}%` }}
                    className={`h-full transition-all duration-150 ${
                      soundSpikeActive ? 'bg-amber-500' : 'bg-emerald-600'
                    }`}
                  />
                </div>
              </div>

              {/* All Warning Counts Grid (Reference Only) */}
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-2 space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-extrabold text-[#0b3d91]">
                  <span className="inline-flex items-center gap-1">
                    <ShieldAlert size={13} className={violationCount > 0 ? 'text-amber-600' : 'text-[#0b3d91]'} />
                    <span>All Warnings ({violationCount})</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowWarningsDrawer(s => !s)}
                    className="inline-flex items-center gap-0.5 text-[10px] font-bold text-blue-700 hover:underline cursor-pointer"
                  >
                    <span>{showWarningsDrawer ? 'Hide Log' : 'View Log'}</span>
                    {showWarningsDrawer ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-1.5 text-center text-[10px]">
                  <div className={`p-1.5 rounded border ${warningBreakdown.tabSwitch > 0 ? 'bg-amber-50 border-amber-300 text-amber-900' : 'bg-white border-slate-200 text-slate-600'}`}>
                    <div className="font-black text-xs">{warningBreakdown.tabSwitch}</div>
                    <div className="font-semibold truncate">Tab / Focus</div>
                  </div>
                  <div className={`p-1.5 rounded border ${warningBreakdown.face > 0 ? 'bg-rose-50 border-rose-300 text-rose-900' : 'bg-white border-slate-200 text-slate-600'}`}>
                    <div className="font-black text-xs">{warningBreakdown.face}</div>
                    <div className="font-semibold truncate">Face Alert</div>
                  </div>
                  <div className={`p-1.5 rounded border ${warningBreakdown.sound > 0 ? 'bg-amber-50 border-amber-300 text-amber-900' : 'bg-white border-slate-200 text-slate-600'}`}>
                    <div className="font-black text-xs">{warningBreakdown.sound}</div>
                    <div className="font-semibold truncate">Sound</div>
                  </div>
                  <div className={`p-1.5 rounded border ${warningBreakdown.fullscreenEsc > 0 ? 'bg-amber-50 border-amber-300 text-amber-900' : 'bg-white border-slate-200 text-slate-600'}`}>
                    <div className="font-black text-xs">{warningBreakdown.fullscreenEsc}</div>
                    <div className="font-semibold truncate">FS / Esc</div>
                  </div>
                  <div className={`p-1.5 rounded border ${warningBreakdown.shortcutDevice > 0 ? 'bg-amber-50 border-amber-300 text-amber-900' : 'bg-white border-slate-200 text-slate-600'}`}>
                    <div className="font-black text-xs">{warningBreakdown.shortcutDevice}</div>
                    <div className="font-semibold truncate">Keys / Rec</div>
                  </div>
                  <div className={`p-1.5 rounded border ${violationCount > 0 ? 'bg-[#eff6ff] border-blue-300 text-[#0b3d91]' : 'bg-white border-slate-200 text-slate-700'}`}>
                    <div className="font-black text-xs">{violationCount}</div>
                    <div className="font-bold truncate">Total</div>
                  </div>
                </div>

                {showWarningsDrawer && (
                  <div className="max-h-36 overflow-y-auto bg-white border border-slate-200 rounded divide-y divide-slate-100 mt-1">
                    {violationsLog.length === 0 ? (
                      <div className="p-2.5 text-center text-[10.5px] text-slate-500">
                        No warnings recorded yet.
                      </div>
                    ) : (
                      violationsLog.map((v, i) => (
                        <div key={i} className="px-2.5 py-1.5 text-[10.5px] flex items-start justify-between gap-2">
                          <div>
                            <div className="font-bold text-slate-800">{formatWarningType(v.type)}</div>
                            <div className="text-slate-600">{v.detail}</div>
                          </div>
                          <span className="text-[9.5px] font-mono text-slate-400 shrink-0">
                            {v.timestamp ? new Date(v.timestamp).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : ''}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Candidate Profile Strip */}
            <div className="bg-white border-b border-slate-200 px-3 py-2 flex items-center gap-2.5 shrink-0">
              <div className="w-7 h-7 rounded border border-slate-300 bg-slate-100 text-[#0b3d91] flex items-center justify-center shrink-0 font-bold text-xs">
                <User size={14} />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-slate-900 truncate">{user?.name || 'Candidate'}</div>
                <div className="text-[10px] font-medium text-slate-600 truncate">
                  {user?.rollNumber || user?.email}
                </div>
              </div>
            </div>

            {/* Authentic NTA / JEE Status Legend */}
            <div className="px-3 py-2.5 bg-white border-b border-slate-200 shrink-0">
              <div className="grid grid-cols-2 gap-x-2 gap-y-1.5 text-[10.5px] font-semibold text-slate-700">
                <div className="flex items-center gap-1.5">
                  <span className="w-5 h-5 rounded bg-[#16a34a] text-white flex items-center justify-center text-[10px] font-bold shrink-0 shadow-xs">
                    {paletteStats.answered}
                  </span>
                  <span>Answered</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-5 h-5 rounded bg-[#dc2626] text-white flex items-center justify-center text-[10px] font-bold shrink-0 shadow-xs">
                    {paletteStats.notAnswered}
                  </span>
                  <span>Not Answered</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-5 h-5 rounded bg-slate-100 border border-slate-300 text-slate-700 flex items-center justify-center text-[10px] font-bold shrink-0">
                    {paletteStats.notVisited}
                  </span>
                  <span>Not Visited</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-5 h-5 rounded-full bg-[#7c3aed] text-white flex items-center justify-center text-[10px] font-bold shrink-0 shadow-xs">
                    {paletteStats.marked}
                  </span>
                  <span>Marked for Review</span>
                </div>
                <div className="col-span-2 flex items-center gap-1.5 pt-0.5">
                  <span className="relative w-5 h-5 rounded-full bg-[#7c3aed] text-white flex items-center justify-center text-[10px] font-bold shrink-0 shadow-xs">
                    {paletteStats.answeredMarked}
                    <span className="absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full bg-[#22c55e] border border-white" />
                  </span>
                  <span className="text-[10px] leading-tight text-slate-600">
                    Answered &amp; Marked for Review ({totalMarkedCount})
                  </span>
                </div>
              </div>
            </div>

            {/* Question Palette Section Header + Internal Scroller Grid */}
            <div className="bg-[#dbeafe] border-b border-blue-200 px-3 py-1.5 flex items-center justify-between shrink-0">
              <span className="text-xs font-bold text-[#0b3d91]">Question Palette ({questions.length})</span>
              <span className="text-[10.5px] font-semibold text-blue-900">
                Scroll Questions ↓
              </span>
            </div>

            <div className="p-3 flex-1 min-h-[140px] overflow-y-auto overscroll-contain">
              <div className="grid grid-cols-5 gap-1.5">
                {questions.map((q, idx) => {
                  const st = answersByQId[String(q._id)];
                  const hasAns = st && st.selectedOptionIndex !== null && st.selectedOptionIndex !== undefined;
                  const isMarked = Boolean(st?.markedForReview);
                  const isVisited = Boolean(st?.visited);
                  const isActive = idx === currentIdx;

                  let btnClass = 'bg-white text-slate-700 border-slate-300 hover:border-slate-400 rounded';
                  if (hasAns && isMarked) btnClass = 'bg-[#7c3aed] text-white border-[#6d28d9] rounded-full';
                  else if (hasAns) btnClass = 'bg-[#16a34a] text-white border-[#15803d] rounded';
                  else if (isMarked) btnClass = 'bg-[#7c3aed] text-white border-[#6d28d9] rounded-full';
                  else if (isVisited) btnClass = 'bg-[#dc2626] text-white border-[#b91c1c] rounded';

                  return (
                    <button
                      key={q._id}
                      type="button"
                      onClick={() => goToQuestion(idx)}
                      className={`relative h-8 text-xs font-bold border transition-all cursor-pointer ${btnClass} ${
                        isActive ? 'ring-2 ring-[#0b3d91] ring-offset-1 ring-offset-[#f4f7fb] scale-105' : ''
                      }`}
                    >
                      {idx + 1}
                      {hasAns && isMarked && (
                        <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[#22c55e] border border-white" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

          {/* Bottom Submit Panel */}
          <div className="p-3 bg-white border-t border-slate-300 shrink-0">
            <button
              type="button"
              disabled={submitting}
              onClick={handleManualSubmitConfirm}
              className="w-full py-2.5 rounded bg-[#0b3d91] hover:bg-[#092f70] text-white text-xs font-bold shadow-xs cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50 transition-colors"
            >
              <Send size={13} />
              <span>{submitting ? 'Submitting...' : 'Submit Test'}</span>
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
};

export default StudentQuizExam;
