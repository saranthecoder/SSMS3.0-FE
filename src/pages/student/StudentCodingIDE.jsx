import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import Editor from '@monaco-editor/react';
import axios from 'axios';
import Swal from 'sweetalert2';
import {
  Play,
  Send,
  Terminal as TerminalIcon,
  FileCode2,
  FolderOpen,
  Plus,
  Trash2,
  RotateCcw,
  ArrowLeft,
  CheckCircle2,
  XCircle,
  Sparkles,
  ShieldAlert,
  Clock,
  Lock,
  BookOpen,
  Award,
  Loader2,
  Sun,
  Moon,
  TerminalSquare,
  HelpCircle,
  ChevronDown,
  ChevronRight,
  Wifi,
  WifiOff,
  Maximize2
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import SaruAiAvatar from '../../components/SaruAiAvatar';
import GoldCoinIcon from '../../components/GoldCoinIcon';
import DoubleCoinsCelebration from '../../components/DoubleCoinsCelebration';
import { sanitizeTaskHtml, isSundayIST } from '../../utils/taskFormatter';
import { registerJavaIdeCompletions } from '../../utils/javaIdeCompletions';
import { classifyIdeExecutionError } from '../../utils/codingErrorClassifier';
import { isNodeEligible, normalizeUrl, sortNodesForLoadSpread } from '../../utils/trafficRouter';

const JAVA_LANG_META = { id: 'java', label: 'Java 21', monacoLang: 'java', ext: 'java', defaultFile: 'Main.java' };

const DEFAULT_JAVA_TEMPLATE =
  'import java.util.*;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        \n    }\n}\n';

const isJavaFile = (fname = '') => String(fname).toLowerCase().endsWith('.java');

const filterJavaWorkspaceFiles = (list = []) => {
  if (!Array.isArray(list)) return [];
  return list
    .filter((f) => f && isJavaFile(f.filename))
    .map((f) => ({ filename: f.filename, content: f.content || '' }));
};

const detectMonacoLanguage = (filename = '') => {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.json')) return 'json';
  return 'java';
};

/**
 * Generates tailored STDIN/STDOUT Java 21 guidance from a sample case when available
 * so students know exactly how to read 1D arrays, two arrays, array+target, 2D matrices, or primitives.
 */
const buildJavaGuideSnippet = (sampleCase) => {
  const rawIn = String(sampleCase?.input ?? '').trim();
  const rawOut = String(sampleCase?.expectedOutput ?? '').trim();
  const lines = rawIn ? rawIn.split(/\r?\n/).map((l) => l.trim()).filter(Boolean) : [];
  const normalizedTokens = rawIn
    ? rawIn
        .replace(/\b[a-zA-Z_][a-zA-Z0-9_]*\s*=\s*/g, '')
        .replace(/[\[\],]/g, ' ')
        .trim()
        .split(/\s+/)
        .filter(Boolean)
    : [];
  const is2DMatrix = /^\s*\[\s*\[[\s\S]*\]\s*\]\s*$/.test(rawIn);
  const isTwoArrays = /\[[^\[\]]+\]\s*,?\s*\[[^\[\]]+\]/.test(rawIn);
  const isArrayPlusTarget = !is2DMatrix && !isTwoArrays && /\[[^\[\]]+\]\s*,?\s*-?\d+/.test(rawIn);
  const isBracketArray = /^\s*\[[\s\S]*\]\s*$/.test(rawIn) || /\[[\s\S]*,[\s\S]*\]/.test(rawIn);
  const allNumericTokens = normalizedTokens.length > 0 && normalizedTokens.every((t) => /^-?\d+(?:\.\d+)?$/.test(t));

  let readExample = 'int a = sc.nextInt();\nint b = sc.nextInt();';
  let inputShapeNote = '';
  const printTarget = 'ans';

  const isArraySizeThenElements =
    !is2DMatrix &&
    !isTwoArrays &&
    !isArrayPlusTarget &&
    !isBracketArray &&
    allNumericTokens &&
    ((lines.length >= 2 && /^-?\d+$/.test(lines[0]) && Number(lines[0]) > 0 && Number(lines[0]) === normalizedTokens.length - 1) ||
      (lines.length === 1 && /^-?\d+$/.test(normalizedTokens[0]) && Number(normalizedTokens[0]) > 0 && Number(normalizedTokens[0]) === normalizedTokens.length - 1));

  if (is2DMatrix) {
    readExample =
      'List<int[]> rows = new ArrayList<>();\nwhile (sc.hasNextLine()) {\n    String ln = sc.nextLine().trim();\n    if (ln.isEmpty()) continue;\n    Scanner ls = new Scanner(ln);\n    List<Integer> r = new ArrayList<>();\n    while (ls.hasNextInt()) r.add(ls.nextInt());\n    rows.add(r.stream().mapToInt(i -> i).toArray());\n}';
    inputShapeNote = 'No r/c dimensions in STDIN — read rows dynamically line-by-line (not int r = sc.nextInt()).';
  } else if (isArraySizeThenElements) {
    readExample = 'int n = sc.nextInt();\nint[] arr = new int[n];\nfor (int i = 0; i < n; i++) {\n    arr[i] = sc.nextInt();\n}';
    inputShapeNote = 'Array size n comes first, followed by n elements — declare int[] arr = new int[n] and read one by one with sc.nextInt().';
  } else if (isTwoArrays) {
    readExample =
      'Scanner s1 = new Scanner(sc.nextLine());\nList<Integer> a = new ArrayList<>();\nwhile (s1.hasNextInt()) a.add(s1.nextInt());\nScanner s2 = new Scanner(sc.nextLine());\nList<Integer> b = new ArrayList<>();\nwhile (s2.hasNextInt()) b.add(s2.nextInt());';
    inputShapeNote = 'No size n in STDIN — Line 1 is Array 1 and Line 2 is Array 2 (parse each line with new Scanner(sc.nextLine())).';
  } else if (isArrayPlusTarget) {
    readExample =
      'Scanner ls = new Scanner(sc.nextLine());\nList<Integer> list = new ArrayList<>();\nwhile (ls.hasNextInt()) list.add(ls.nextInt());\nint target = sc.nextInt();';
    inputShapeNote = 'No size n in STDIN — Line 1 is the array and Line 2 is the target/k value.';
  } else if (lines.length === 1 && normalizedTokens.length === 1 && !/^-?\d+$/.test(normalizedTokens[0])) {
    readExample = 'String s = sc.next();';
  } else if (isBracketArray || (lines.length === 1 && allNumericTokens && normalizedTokens.length >= 3)) {
    readExample =
      'List<Integer> list = new ArrayList<>();\nwhile (sc.hasNextInt()) list.add(sc.nextInt());\nint[] arr = list.stream().mapToInt(i -> i).toArray();';
    inputShapeNote = 'No size n in STDIN — only array elements are passed (use while (sc.hasNextInt()), NOT int n = sc.nextInt()).';
  } else if (lines.length >= 2 && /^-?\d+$/.test(normalizedTokens[0]) && normalizedTokens.length > 2) {
    readExample = 'int n = sc.nextInt();\nint[] arr = new int[n];\nfor (int i = 0; i < n; i++) arr[i] = sc.nextInt();';
    inputShapeNote = 'Size n comes first, followed by array elements — read int n = sc.nextInt() and loop to fill int[] arr = new int[n].';
  } else if (normalizedTokens.length === 1 && /^-?\d+$/.test(normalizedTokens[0])) {
    readExample = 'int n = sc.nextInt();';
  } else if (normalizedTokens.length === 2 && normalizedTokens.every((t) => /^-?\d+$/.test(t))) {
    readExample = 'int a = sc.nextInt();\nint b = sc.nextInt();';
  }

  return {
    readExample,
    inputShapeNote,
    hasArraySyntax: is2DMatrix || isArraySizeThenElements || isTwoArrays || isArrayPlusTarget || isBracketArray || (lines.length === 1 && allNumericTokens && normalizedTokens.length >= 3),
    printExample: rawOut ? `System.out.println(${printTarget}); // outputs e.g. ${rawOut.split(/\r?\n/)[0].slice(0, 24)}` : `System.out.println(${printTarget});`
  };
};

const isStockJavaStarter = (content = '') =>
  /\/\/\s*(?:1\.\s*Read (?:STDIN|test input)|Input Guide:|How to read this input in Java:|Print final answer via)/i.test(
    String(content || '')
  );

const stripStockInstructionComments = (content = '') => {
  if (!isStockJavaStarter(content)) return content;
  const lines = String(content).split('\n');
  let strippingGuideBlock = false;
  const cleaned = lines.filter((line) => {
    const trimmed = line.trim();
    if (/^\/\/\s*How to read this input in Java:/i.test(trimmed)) {
      strippingGuideBlock = true;
      return false;
    }
    if (strippingGuideBlock) {
      if (trimmed.startsWith('//   ') || trimmed === '//') return false;
      strippingGuideBlock = false;
    }
    if (
      /^\/\/\s*(?:1\.\s*Read (?:STDIN|test input)|2\.\s*PRINT your answer|Note:\s*Grading reads|Input Guide:|Print final answer via)/i.test(
        trimmed
      )
    ) {
      return false;
    }
    return true;
  });
  return cleaned.join('\n').replace(/\n{3,}/g, '\n\n');
};

const sanitizeStarterFilesForEditor = (starterFiles = []) => {
  if (!Array.isArray(starterFiles) || starterFiles.length === 0) {
    return [{ filename: JAVA_LANG_META.defaultFile, content: DEFAULT_JAVA_TEMPLATE }];
  }
  return starterFiles.map((f, idx) =>
    idx === 0 ? { ...f, content: stripStockInstructionComments(f.content) } : f
  );
};

/**
 * Reconstructs the IDE test-case execution report from persisted submission details
 * so students inspecting a graded challenge see Sample & Hidden pass/fail results + revealed I/O.
 */
const buildSavedExecReport = (codingResult, allSpecCases = []) => {
  const details = Array.isArray(codingResult?.testCaseDetails) ? codingResult.testCaseDetails : [];
  if (details.length === 0) return null;

  const sampleList = allSpecCases.filter((tc) => tc && tc.isSample !== false);
  const hiddenList = allSpecCases.filter((tc) => tc && tc.isSample === false);
  let sampleIdx = 0;
  let hiddenIdx = 0;

  const results = details.map((d, i) => {
    const isSample = d?.isSample !== false;
    const caseMeta = allSpecCases.length === details.length
      ? allSpecCases[i]
      : (isSample ? sampleList[sampleIdx++] : hiddenList[hiddenIdx++]);
    return {
      index: d.index || i + 1,
      isSample,
      passed: Boolean(d.passed),
      status: d.status || (d.passed ? 'Accepted' : 'Wrong Answer'),
      runtimeMs: Number(d.runtimeMs) || 0,
      input: caseMeta?.input ?? '',
      expectedOutput: caseMeta?.expectedOutput ?? '',
      actualOutput: d.actualOutput || '',
      stderr: d.error || ''
    };
  });

  const passedCount = Number.isFinite(Number(codingResult?.passedTestCases))
    ? Number(codingResult.passedTestCases)
    : results.filter((r) => r.passed).length;

  return {
    compiled: true,
    compileError: '',
    passedCount,
    totalCount: Number(codingResult?.totalTestCases) || results.length,
    totalRuntimeMs: Number(codingResult?.runtimeMs) || 0,
    results
  };
};

const StudentCodingIDE = () => {
  const { taskId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { user, updateUser, socket, focusModeEnabled, isLoadingBatches } = useAuth();
  const focusModeEnabledRef = useRef(focusModeEnabled);
  focusModeEnabledRef.current = focusModeEnabled;
  const isLoadingBatchesRef = useRef(isLoadingBatches);
  isLoadingBatchesRef.current = isLoadingBatches;

  const [doubleCoinsFx, setDoubleCoinsFx] = useState(null);
  const doubleCoinsResolveRef = useRef(null);

  const [loading, setLoading] = useState(true);
  const [task, setTask] = useState(null);
  const [existingSubmission, setExistingSubmission] = useState(null);
  const [existingGrade, setExistingGrade] = useState(null);

  // IDE Workspace State (Java 21 only)
  const [language, setLanguage] = useState(JAVA_LANG_META.id);
  const [files, setFiles] = useState([{ filename: JAVA_LANG_META.defaultFile, content: DEFAULT_JAVA_TEMPLATE }]);
  const [activeFilename, setActiveFilename] = useState(JAVA_LANG_META.defaultFile);
  const [creatingFile, setCreatingFile] = useState(false);
  const [newFilename, setNewFilename] = useState('');
  const [leftTab, setLeftTab] = useState('problem'); // 'problem' | 'explorer'
  const [bottomTab, setBottomTab] = useState('testcases'); // 'testcases' | 'terminal' | 'saru'
  const [showJavaGuide, setShowJavaGuide] = useState(false);
  const [vsIdeTheme, setVsIdeTheme] = useState(() => {
    try {
      return localStorage.getItem('srsms_vscode_theme') === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });
  const isDarkIde = vsIdeTheme !== 'light';

  const toggleVsIdeTheme = () => {
    setVsIdeTheme((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      try {
        localStorage.setItem('srsms_vscode_theme', next);
      } catch { /* ignore storage error */ }
      return next;
    });
  };

  // Anti-Copy-Paste & Telemetry
  const [pasteAlert, setPasteAlert] = useState('');
  const [keystrokeCount, setKeystrokeCount] = useState(0);
  const [pasteBlockedCount, setPasteBlockedCount] = useState(0);
  const [runCount, setRunCount] = useState(0);
  const editorRef = useRef(null);
  const completionDisposableRef = useRef(null);
  const skipPasteDetectionRef = useRef(false);

  // Execution, Test Cases & SaRu AI State
  const [runningTests, setRunningTests] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [execReport, setExecReport] = useState(null);
  const [runProgress, setRunProgress] = useState(null);
  const [submitProgress, setSubmitProgress] = useState(null);
  const [ideErrorBanner, setIdeErrorBanner] = useState(null);
  const [isOnline, setIsOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine !== false : true));
  const [selectedCaseIdx, setSelectedCaseIdx] = useState(0);
  const [saruAnalysis, setSaruAnalysis] = useState(null);

  // Inbuilt Terminal State
  const [terminalCmd, setTerminalCmd] = useState('');
  const [terminalStdin, setTerminalStdin] = useState('');
  const [showStdinBox, setShowStdinBox] = useState(false);
  const [terminalBusy, setTerminalBusy] = useState(false);
  const [terminalHistory, setTerminalHistory] = useState([
    { type: 'info', text: 'SaRu IDE Sandboxed Java 21 Terminal ready. Type "help", "ls", "run", or "javac Main.java && java Main".' }
  ]);
  const [cmdHistory, setCmdHistory] = useState([]);
  const [cmdHistIdx, setCmdHistIdx] = useState(-1);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const termEndRef = useRef(null);
  const lastRunMetaRef = useRef({ apiBase: '', execProofToken: '', workspaceKey: '' });
  const [isFullscreen, setIsFullscreen] = useState(() => Boolean(typeof document !== 'undefined' && document.fullscreenElement));
  const [fullscreenPromptNeeded, setFullscreenPromptNeeded] = useState(false);
  const [exitingFullscreenWarning, setExitingFullscreenWarning] = useState(false);
  const hasEnteredFullscreenRef = useRef(Boolean(typeof document !== 'undefined' && document.fullscreenElement));
  const closingIdeRef = useRef(false);
  const fullscreenExitSwalOpenRef = useRef(false);

  const storageKey = `srsms_ide_${user?._id || 'user'}_${taskId}`;
  const isLockedSubmitted = existingSubmission && existingSubmission.status !== 'resubmit';
  const evalStatus = existingSubmission?.codingResult?.evaluationStatus || 'none';
  const isQueuedEval = Boolean(
    isLockedSubmitted &&
      existingSubmission?.status !== 'graded' &&
      (evalStatus === 'queued' || evalStatus === 'compiling')
  );
  const isEvalFailed = Boolean(
    isLockedSubmitted && existingSubmission?.status !== 'graded' && evalStatus === 'failed'
  );

  const returnToStudentPanel = useCallback(async ({ notifyOpenerSubmitted = false } = {}) => {
    closingIdeRef.current = true;
    try {
      if (
        !focusModeEnabledRef.current &&
        !isLoadingBatchesRef.current &&
        typeof document !== 'undefined' &&
        document.fullscreenElement &&
        document.exitFullscreen
      ) {
        await document.exitFullscreen().catch(() => {});
      }
    } catch {}
    if (notifyOpenerSubmitted) {
      try {
        localStorage.setItem('ssms_coding_submitted_at', `${taskId}:${Date.now()}`);
      } catch { /* ignore storage error */ }
    }
    const openedSameTab = Boolean(location.state?.openedSameTab || location.state?.from);
    const hasOpener = !openedSameTab && Boolean(window.opener && !window.opener.closed);
    if (hasOpener) {
      try {
        window.opener.focus();
      } catch {}
      window.close();
      setTimeout(() => {
        if (!window.closed) {
          navigate(location.state?.from || '/student/tasks', { replace: true });
        }
      }, 300);
      return;
    }
    navigate(location.state?.from || '/student/tasks', { replace: true });
  }, [navigate, location.state, taskId, focusModeEnabled]);

  const enterFullscreenMode = useCallback(async () => {
    if (typeof document === 'undefined') return false;
    const el = document.documentElement;
    if (!el) return false;
    if (document.fullscreenElement) {
      hasEnteredFullscreenRef.current = true;
      setIsFullscreen(true);
      setFullscreenPromptNeeded(false);
      setExitingFullscreenWarning(false);
      return true;
    }
    const reqFn = el.requestFullscreen || el.webkitRequestFullscreen || el.mozRequestFullScreen || el.msRequestFullscreen;
    if (typeof reqFn !== 'function') {
      setFullscreenPromptNeeded(false);
      return false;
    }
    try {
      await reqFn.call(el);
      hasEnteredFullscreenRef.current = true;
      setIsFullscreen(true);
      setFullscreenPromptNeeded(false);
      setExitingFullscreenWarning(false);
      return true;
    } catch {
      setIsFullscreen(false);
      setFullscreenPromptNeeded(true);
      return false;
    }
  }, []);

  useEffect(() => {
    if (loading || !task || isLockedSubmitted || user?.role !== 'student') return undefined;
    if (typeof document === 'undefined' || document.fullscreenEnabled === false) return undefined;

    if (!document.fullscreenElement) {
      enterFullscreenMode();
    } else {
      hasEnteredFullscreenRef.current = true;
      setIsFullscreen(true);
      setFullscreenPromptNeeded(false);
    }

    const onFullscreenChange = async () => {
      const nowFull = Boolean(document.fullscreenElement);
      setIsFullscreen(nowFull);
      if (nowFull) {
        hasEnteredFullscreenRef.current = true;
        setFullscreenPromptNeeded(false);
        setExitingFullscreenWarning(false);
        if (fullscreenExitSwalOpenRef.current) {
          fullscreenExitSwalOpenRef.current = false;
          Swal.close();
        }
        return;
      }

      if (
        focusModeEnabledRef.current ||
        !hasEnteredFullscreenRef.current ||
        closingIdeRef.current ||
        isLockedSubmitted ||
        fullscreenExitSwalOpenRef.current
      ) {
        return;
      }

      fullscreenExitSwalOpenRef.current = true;
      setExitingFullscreenWarning(true);
      let secsLeft = 6;
      let timerInterval = null;
      const result = await Swal.fire({
        icon: 'warning',
        title: 'Exiting Full-Screen Will Close Your IDE',
        html: `<div class="text-left text-xs space-y-2">
          <p><b>Warning:</b> You left full-screen mode. Exiting full-screen will close your SaRu IDE and return you to the normal Student Panel.</p>
          <p class="font-semibold text-rose-600">Closing IDE &amp; returning to Student Panel in <span id="fs-exit-countdown">${secsLeft}</span>s...</p>
          <p class="text-slate-500">Your typed code is auto-saved locally in this browser.</p>
        </div>`,
        allowOutsideClick: false,
        allowEscapeKey: false,
        showCancelButton: true,
        confirmButtonText: 'Return to Student Panel Now',
        cancelButtonText: 'Stay & Re-Enter Full-Screen',
        confirmButtonColor: '#ef4444',
        cancelButtonColor: '#007acc',
        timer: 6000,
        timerProgressBar: true,
        didOpen: () => {
          const span = document.getElementById('fs-exit-countdown');
          timerInterval = setInterval(() => {
            secsLeft = Math.max(0, secsLeft - 1);
            if (span) span.textContent = String(secsLeft);
          }, 1000);
        },
        willClose: () => {
          if (timerInterval) clearInterval(timerInterval);
        }
      });
      fullscreenExitSwalOpenRef.current = false;

      if (result.dismiss === Swal.DismissReason.cancel) {
        await enterFullscreenMode();
      } else {
        await returnToStudentPanel();
      }
    };

    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => {
      document.removeEventListener('fullscreenchange', onFullscreenChange);
    };
  }, [loading, task?._id, isLockedSubmitted, user?.role, focusModeEnabled, enterFullscreenMode, returnToStudentPanel]);

  useEffect(() => {
    const goOnline = () => {
      setIsOnline(true);
      setIdeErrorBanner((prev) => (prev && prev.category === 'offline' ? null : prev));
    };
    const goOffline = () => setIsOnline(false);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);

  useEffect(() => {
    if (!task?.dueDate || isLockedSubmitted) return;
    const id = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(id);
  }, [task?.dueDate, isLockedSubmitted]);

  const triggerPasteWarning = useCallback((reason = 'Copy/Paste & Drop are disabled inside SaRu IDE — type everything yourself.') => {
    setPasteBlockedCount((c) => c + 1);
    setPasteAlert(reason);
    setTimeout(() => setPasteAlert(''), 3200);
  }, []);

  useEffect(() => {
    if (!socket || !taskId) return undefined;
    const onTaskGraded = async (data) => {
      if (String(data?.taskId) !== String(taskId)) return;
      try {
        const subId = existingSubmission?._id || data?.submissionId;
        if (!subId) return;
        const detailRes = await axios.get(`/submissions/${subId}`);
        setExistingSubmission(detailRes.data);
        setExistingGrade(detailRes.data?.grade || null);
        if (detailRes.data?.codingResult?.saruComplexity) {
          setSaruAnalysis(detailRes.data.codingResult.saruComplexity);
        }
        const restoredReport = buildSavedExecReport(
          detailRes.data?.codingResult,
          Array.isArray(task?.codingSpec?.testCases) ? task.codingSpec.testCases : []
        );
        if (restoredReport) setExecReport(restoredReport);
      } catch {
        // Ignore transient refresh failure; notification already alerts student
      }
    };
    socket.on('task-graded', onTaskGraded);
    return () => {
      socket.off('task-graded', onTaskGraded);
    };
  }, [socket, taskId, existingSubmission?._id, task]);

  useEffect(() => {
    const load = async () => {
      try {
        setLoading(true);
        const [taskRes, subsRes] = await Promise.all([
          axios.get(`/tasks/${taskId}`),
          axios.get(`/submissions?taskId=${taskId}`).catch(() => ({ data: [] }))
        ]);
        const t = taskRes.data;
        setTask(t);

        const subsList = Array.isArray(subsRes.data) ? subsRes.data : [];
        const mySub = subsList.find((s) => String(s.taskId?._id || s.taskId) === String(taskId));
        if (mySub) {
          try {
            const detailRes = await axios.get(`/submissions/${mySub._id}`);
            setExistingSubmission(detailRes.data);
            setExistingGrade(detailRes.data?.grade || null);
            const submittedFiles = filterJavaWorkspaceFiles(detailRes.data?.codingResult?.files);
            if (submittedFiles.length > 0) {
              skipPasteDetectionRef.current = true;
              setFiles(submittedFiles);
              const entry = submittedFiles.find((f) => f.filename === detailRes.data.codingResult.entryFile)?.filename || submittedFiles[0].filename;
              setActiveFilename(entry);
              setLanguage('java');
              if (detailRes.data.codingResult.saruComplexity) {
                setSaruAnalysis(detailRes.data.codingResult.saruComplexity);
              }
              const restoredReport = buildSavedExecReport(
                detailRes.data.codingResult,
                Array.isArray(t?.codingSpec?.testCases) ? t.codingSpec.testCases : []
              );
              if (restoredReport) setExecReport(restoredReport);
              return;
            }
          } catch {
            setExistingSubmission(mySub);
          }
        }

        const spec = t?.codingSpec || {};
        const rawJavaStarters = filterJavaWorkspaceFiles(spec.starterFiles);
        const starter = sanitizeStarterFilesForEditor(
          rawJavaStarters.length > 0
            ? rawJavaStarters
            : [{ filename: JAVA_LANG_META.defaultFile, content: DEFAULT_JAVA_TEMPLATE }]
        );

        // Restore local Java draft if any (drop stale non-Java tabs like main.py)
        try {
          const savedRaw = localStorage.getItem(storageKey);
          if (savedRaw) {
            const saved = JSON.parse(savedRaw);
            const savedJavaFiles = sanitizeStarterFilesForEditor(filterJavaWorkspaceFiles(saved.files));
            if (savedJavaFiles.length > 0) {
              skipPasteDetectionRef.current = true;
              setFiles(savedJavaFiles);
              const activeJava = savedJavaFiles.find((f) => f.filename === saved.activeFilename)?.filename || savedJavaFiles[0].filename;
              setActiveFilename(activeJava);
              setLanguage('java');
              setKeystrokeCount(Number(saved.keystrokeCount) || 0);
              if (saved.customSampleStdin) {
                setTerminalStdin(saved.customSampleStdin);
              } else if (spec.testCases?.[0]?.input) {
                setTerminalStdin(spec.testCases[0].input);
                setShowStdinBox(true);
              }
              return;
            }
          }
        } catch { /* ignore storage error */ }

        skipPasteDetectionRef.current = true;
        setLanguage('java');
        setFiles(starter);
        setActiveFilename(starter[0].filename);
        if (spec.testCases?.[0]?.input) {
          setTerminalStdin(spec.testCases[0].input);
          setShowStdinBox(true);
        }
      } catch (err) {
        await Swal.fire('Unable to Open SaRu IDE', err.response?.data?.message || 'Task unavailable.', 'error');
        await returnToStudentPanel();
      } finally {
        setLoading(false);
        setTimeout(() => { skipPasteDetectionRef.current = false; }, 120);
      }
    };
    load();
  }, [taskId, storageKey, navigate]);

  // Persist workspace locally
  useEffect(() => {
    if (loading || !task || isLockedSubmitted) return;
    try {
      localStorage.setItem(
        storageKey,
        JSON.stringify({ files, activeFilename, language, keystrokeCount, customSampleStdin: terminalStdin })
      );
    } catch { /* ignore storage error */ }
  }, [files, activeFilename, language, keystrokeCount, terminalStdin, loading, task, isLockedSubmitted, storageKey]);

  useEffect(() => {
    termEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [terminalHistory]);

  useEffect(() => {
    return () => {
      completionDisposableRef.current?.dispose();
    };
  }, []);

  const activeFile = useMemo(
    () => files.find((f) => f.filename === activeFilename) || files[0] || { filename: JAVA_LANG_META.defaultFile, content: '' },
    [files, activeFilename]
  );

  const handleCreateFile = (e) => {
    e.preventDefault();
    let raw = newFilename.trim().replace(/[^a-zA-Z0-9._-]/g, '');
    if (!raw || raw.length > 60) {
      return Swal.fire('Invalid Filename', 'Use letters, numbers, ".", "_", or "-".', 'warning');
    }
    if (!raw.toLowerCase().endsWith('.java')) {
      raw = `${raw.replace(/\.[^.]+$/, '')}.java`;
    }
    const className = raw.replace(/\.java$/i, '');
    if (files.some((f) => f.filename.toLowerCase() === raw.toLowerCase())) {
      return Swal.fire('Duplicate File', `A file named "${raw}" already exists.`, 'warning');
    }
    skipPasteDetectionRef.current = true;
    setFiles((prev) => [...prev, { filename: raw, content: `class ${className} {\n    \n}\n` }]);
    setActiveFilename(raw);
    setNewFilename('');
    setCreatingFile(false);
    setTimeout(() => { skipPasteDetectionRef.current = false; }, 80);
  };

  const handleDeleteFile = (fname) => {
    if (isLockedSubmitted || files.length <= 1) return;
    const next = files.filter((f) => f.filename !== fname);
    skipPasteDetectionRef.current = true;
    setFiles(next);
    if (activeFilename === fname && next[0]) setActiveFilename(next[0].filename);
    setTimeout(() => { skipPasteDetectionRef.current = false; }, 80);
  };

  const handleResetStarter = async () => {
    if (isLockedSubmitted) return;
    const res = await Swal.fire({
      icon: 'warning',
      title: 'Reset to Java Starter Template?',
      text: 'This replaces your current active file content with the default Main.java template.',
      showCancelButton: true,
      confirmButtonText: 'Reset File'
    });
    if (!res.isConfirmed) return;
    skipPasteDetectionRef.current = true;
    setFiles((prev) => prev.map((f) => (f.filename === activeFile.filename ? { ...f, content: DEFAULT_JAVA_TEMPLATE } : f)));
    setTimeout(() => { skipPasteDetectionRef.current = false; }, 100);
  };

  const handleEditorMount = (editor, monaco) => {
    editorRef.current = editor;
    completionDisposableRef.current?.dispose();
    completionDisposableRef.current = registerJavaIdeCompletions(monaco);

    // Block Ctrl/Cmd + V, Ctrl/Cmd + C, Ctrl/Cmd + X, Shift + Insert inside Monaco
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyV, () => {
      triggerPasteWarning('Paste (Ctrl/Cmd+V) is disabled in SaRu IDE.');
    });
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyC, () => {
      triggerPasteWarning('Copy (Ctrl/Cmd+C) is disabled in SaRu IDE.');
    });
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyX, () => {
      triggerPasteWarning('Cut (Ctrl/Cmd+X) is disabled in SaRu IDE.');
    });
    editor.addCommand(monaco.KeyMod.Shift | monaco.KeyCode.Insert, () => {
      triggerPasteWarning('Paste shortcut is disabled in SaRu IDE.');
    });

    // Catch any browser/IME paste event that reaches Monaco & revert multi-char paste
    editor.onDidPaste(() => {
      if (skipPasteDetectionRef.current) return;
      triggerPasteWarning('Pasting external code is blocked — write your code by hand.');
      editor.trigger('anti-paste', 'undo', null);
    });
  };

  const handleEditorChange = (val) => {
    if (isLockedSubmitted) return;
    const nextContent = val ?? '';
    setFiles((prev) => prev.map((f) => (f.filename === activeFile.filename ? { ...f, content: nextContent } : f)));
    if (!skipPasteDetectionRef.current) {
      setKeystrokeCount((c) => c + 1);
    }
  };

  const showClassifiedIdeError = (err, action, retryFn = null) => {
    const info = classifyIdeExecutionError(err, action, isOnline);
    setIdeErrorBanner(info);
    if (action !== 'terminal') {
      setBottomTab('testcases');
    }

    const offerQueueSubmit = action === 'run' && info.retryable && !info.isUserCodeIssue && !isLockedSubmitted;
    const stepsHtml = info.steps
      .map((s, idx) => `<li style="margin-bottom:4px;"><b>${idx + 1}.</b> ${s}</li>`)
      .join('');

    Swal.fire({
      icon: info.isUserCodeIssue ? 'error' : 'warning',
      title: info.title,
      html: `<div class="text-left text-xs space-y-2.5">
        ${!info.isUserCodeIssue ? `<div style="padding:6px 10px;border-radius:8px;background:#fffbeb;border:1px solid #fde68a;color:#92400e;font-weight:700;">Good news: This is NOT a runtime or compile bug in your Java code, and your code stays auto-saved here.</div>` : ''}
        <p style="line-height:1.5;">${info.explanation}</p>
        ${offerQueueSubmit ? `<div style="padding:6px 10px;border-radius:8px;background:#eef2ff;border:1px solid #c7d2fe;color:#3730a3;font-weight:600;">Tip: You don't have to wait for the compiler queue — click <b>Submit to SaRu IDE Queue</b> to lock your submission on time and get notified once graded.</div>` : ''}
        <div style="padding:8px 10px;border-radius:8px;background:#f8fafc;border:1px solid #e2e8f0;">
          <p style="font-weight:700;margin-bottom:4px;color:#0f172a;">What to do next:</p>
          <ol style="margin:0;padding-left:0;list-style:none;color:#334155;">${stepsHtml}</ol>
        </div>
      </div>`,
      confirmButtonText: info.retryable && retryFn ? `Retry ${action === 'submit' ? 'Submit' : 'Run Tests'}` : 'OK',
      showDenyButton: offerQueueSubmit,
      denyButtonText: 'Submit to SaRu IDE Queue',
      denyButtonColor: '#10b981',
      showCancelButton: Boolean(info.retryable && retryFn),
      cancelButtonText: 'Close',
      confirmButtonColor: info.retryable ? '#007acc' : '#475569'
    }).then((res) => {
      if (res.isDenied && offerQueueSubmit) {
        handleSubmitSolution('queue');
        return;
      }
      if (res.isConfirmed && info.retryable && retryFn) {
        retryFn();
      }
    });

    return info;
  };

  const ideNodeCursorRef = useRef(Math.floor(Math.random() * 10000));

  const getCandidateApiBases = () => {
    const origins = [];
    const pushBase = (raw) => {
      const clean = normalizeUrl(raw || '').replace(/\/api$/i, '');
      if (!clean) return;
      const apiBase = `${clean}/api`;
      if (!origins.includes(apiBase)) origins.push(apiBase);
    };
    try {
      const saved = localStorage.getItem('trafficConfig');
      const parsed = saved ? JSON.parse(saved) : null;
      const isWeb = typeof window !== 'undefined' && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1';
      ideNodeCursorRef.current += 1;
      const spreadNodes = sortNodesForLoadSpread(parsed?.servers || [], {
        isOnWebDomain: isWeb,
        rrIndex: ideNodeCursorRef.current
      });
      spreadNodes.forEach((s) => pushBase(s.url));
      if (origins.length === 0) {
        (parsed?.servers || [])
          .filter((s) => isNodeEligible(s, { isOnWebDomain: isWeb }))
          .forEach((s) => pushBase(s.url));
      }
    } catch {}
    pushBase(axios.defaults.baseURL || '');
    if (origins.length === 0) {
      pushBase(import.meta.env.VITE_API_URL || 'http://localhost:3000');
    }
    return origins;
  };

  const executeWorkspaceStream = async () => {
    setIdeErrorBanner(null);
    setBottomTab('testcases');
    setSelectedCaseIdx(0);
    setRunCount((r) => r + 1);

    const expectedTotal = allSpecCases.length > 0 ? allSpecCases.length : 1;
    setRunProgress({
      phase: 'compiling',
      queuePosition: null,
      completedCount: 0,
      totalCount: expectedTotal,
      activeCaseIndex: 1,
      passedCount: 0,
      failedCount: 0,
      caseMeta: allSpecCases.map((tc, i) => ({ index: i + 1, isSample: tc?.isSample !== false }))
    });

    const workspaceKey = `${taskId}:${language}:${activeFile.filename}:${JSON.stringify(files)}`;
    const bodyPayload = JSON.stringify({
      taskId,
      files,
      language,
      entryFile: activeFile.filename,
      mode: 'sample'
    });
    const candidateBases = getCandidateApiBases();
    const maxAttempts = Math.min(5, Math.max(1, candidateBases.length));
    let lastNodeErr = null;

    for (let i = 0; i < maxAttempts; i += 1) {
      const apiBase = candidateBases[i];
      try {
        const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const timerId = controller ? setTimeout(() => controller.abort(), 50000) : null;
        let resp;
        try {
          resp = await fetch(`${apiBase}/code/run-stream`, {
            method: 'POST',
            credentials: 'include',
            headers: {
              'Content-Type': 'application/json',
              ...(user?._id ? { 'x-user-id': user._id } : {})
            },
            body: bodyPayload,
            signal: controller ? controller.signal : undefined
          });
        } finally {
          if (timerId) clearTimeout(timerId);
        }

        if (!resp.ok) {
          const errJson = await resp.json().catch(() => ({}));
          const errObj = { response: { status: resp.status, data: errJson } };
          const shouldFailover =
            resp.status >= 500 ||
            resp.status === 429 ||
            Boolean(errJson?.overloaded || errJson?.retryable || errJson?.isNetworkOrCompilerInfra);
          if (shouldFailover && i + 1 < maxAttempts) {
            lastNodeErr = errObj;
            continue;
          }
          throw errObj;
        }

        if (!resp.body || typeof resp.body.getReader !== 'function') {
          const { data } = await axios.post(
            '/code/run',
            { taskId, files, language, entryFile: activeFile.filename, mode: 'sample' },
            { timeout: 65000, _skipOutagePopup: true }
          );
          setExecReport(data);
          if (data.saruComplexity) setSaruAnalysis(data.saruComplexity);
          const runMeta = {
            apiBase,
            execProofToken: data.execProofToken || '',
            workspaceKey,
            compiled: Boolean(data.compiled),
            passedCount: Number(data.passedCount) || 0,
            totalCount: Number(data.totalCount) || expectedTotal
          };
          if (data.compiled) {
            lastRunMetaRef.current = {
              apiBase: runMeta.apiBase,
              execProofToken: runMeta.execProofToken,
              workspaceKey: runMeta.workspaceKey
            };
          }
          setRunProgress(null);
          return runMeta;
        }

        const reader = resp.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let liveResults = new Array(expectedTotal).fill(null);
        let finalExecReport = null;
        let finalProofToken = '';

        const handleStreamEvent = (ev) => {
          if (!ev || typeof ev !== 'object') return;
          if (ev.type === 'init') {
            const total = ev.totalCount || expectedTotal;
            liveResults = new Array(total).fill(null);
            setExecReport({ compiled: true, compileError: '', passedCount: 0, totalCount: total, results: [] });
            setRunProgress({
              phase: 'compiling',
              queuePosition: null,
              completedCount: 0,
              totalCount: total,
              activeCaseIndex: 1,
              passedCount: 0,
              failedCount: 0,
              caseMeta: Array.isArray(ev.cases) ? ev.cases : []
            });
          } else if (ev.type === 'queued') {
            setRunProgress((prev) =>
              prev ? { ...prev, phase: 'queued', queuePosition: ev.position || 1 } : prev
            );
          } else if (ev.type === 'compiling') {
            setRunProgress((prev) =>
              prev ? { ...prev, phase: 'compiling', queuePosition: null, totalCount: ev.totalCount || prev.totalCount } : prev
            );
          } else if (ev.type === 'case_start') {
            setRunProgress((prev) =>
              prev ? { ...prev, phase: 'running', queuePosition: null, activeCaseIndex: ev.index } : prev
            );
          } else if (ev.type === 'case_result' && ev.result) {
            const r = ev.result;
            const slot = Math.max(0, (Number(r.index) || 1) - 1);
            if (slot >= liveResults.length) {
              liveResults = [...liveResults, ...new Array(slot - liveResults.length + 1).fill(null)];
            }
            liveResults[slot] = r;
            const completedRows = liveResults.filter(Boolean);
            const passed = completedRows.filter((x) => x.passed).length;
            const failed = completedRows.length - passed;
            const nextIdx = liveResults.findIndex((x) => !x);
            setExecReport({
              compiled: true,
              compileError: '',
              passedCount: passed,
              totalCount: liveResults.length,
              results: [...liveResults]
            });
            setRunProgress((prev) =>
              prev
                ? {
                    ...prev,
                    phase: 'running',
                    queuePosition: null,
                    completedCount: completedRows.length,
                    totalCount: ev.total || liveResults.length,
                    activeCaseIndex: nextIdx >= 0 ? nextIdx + 1 : null,
                    passedCount: passed,
                    failedCount: failed
                  }
                : prev
            );
          } else if (ev.type === 'done' && ev.execReport) {
            finalExecReport = ev.execReport;
            finalProofToken = ev.execProofToken || ev.execReport?.execProofToken || '';
            setExecReport(ev.execReport);
            if (ev.saruComplexity) setSaruAnalysis(ev.saruComplexity);
            if (ev.execReport.compiled) {
              lastRunMetaRef.current = {
                apiBase,
                execProofToken: finalProofToken,
                workspaceKey
              };
            }
            setRunProgress(null);
          } else if (ev.type === 'error') {
            throw { response: { status: ev.status || 503, data: ev } };
          }
        };

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          let nlIdx;
          while ((nlIdx = buffer.indexOf('\n')) !== -1) {
            const rawLine = buffer.slice(0, nlIdx).trim();
            buffer = buffer.slice(nlIdx + 1);
            if (rawLine) {
              handleStreamEvent(JSON.parse(rawLine));
            }
          }
        }
        if (buffer.trim()) {
          handleStreamEvent(JSON.parse(buffer.trim()));
        }
        if (!finalExecReport && i + 1 < maxAttempts) {
          lastNodeErr = new Error('Incomplete compiler stream');
          continue;
        }
        setRunProgress(null);

        return {
          apiBase,
          execProofToken: finalProofToken,
          workspaceKey,
          compiled: Boolean(finalExecReport?.compiled),
          passedCount: Number(finalExecReport?.passedCount) || 0,
          totalCount: Number(finalExecReport?.totalCount) || expectedTotal
        };
      } catch (err) {
        const status = Number(err?.response?.status || 0);
        const data = err?.response?.data || {};
        const isClientNonRetryable = status >= 400 && status < 500 && status !== 429 && !data?.retryable;
        if (isClientNonRetryable) {
          throw err;
        }
        lastNodeErr = err;
        if (i + 1 < maxAttempts) {
          setRunProgress((prev) =>
            prev ? { ...prev, phase: 'compiling', queuePosition: null } : prev
          );
          continue;
        }
      }
    }

    throw lastNodeErr || new Error('Network Error');
  };

  const handleRunTests = async () => {
    if (runningTests || submitting) return;
    try {
      setRunningTests(true);
      await executeWorkspaceStream();
    } catch (err) {
      setRunProgress(null);
      showClassifiedIdeError(err, 'run', handleRunTests);
    } finally {
      setRunningTests(false);
    }
  };

  const handleExecuteTerminal = async (explicitCmd = null) => {
    const raw = (explicitCmd !== null ? explicitCmd : terminalCmd).trim();
    if (!raw && explicitCmd === null) return;
    if (raw === 'clear') {
      setTerminalHistory([]);
      setTerminalCmd('');
      return;
    }

    const cmdToRun = raw || 'run';
    setTerminalHistory((prev) => [...prev, { type: 'cmd', text: `student@srsms:~/workspace$ ${cmdToRun}` }]);
    if (explicitCmd === null && raw) {
      setCmdHistory((prev) => [raw, ...prev.slice(0, 29)]);
      setCmdHistIdx(-1);
      setTerminalCmd('');
    }

    try {
      setIdeErrorBanner(null);
      setTerminalBusy(true);
      setBottomTab('terminal');
      setRunCount((r) => r + 1);
      const { data } = await axios.post(
        '/code/terminal',
        {
          taskId,
          files,
          language,
          entryFile: activeFile.filename,
          command: cmdToRun,
          stdin: terminalStdin
        },
        { timeout: 45000, _skipOutagePopup: true }
      );
      if (data.stdout) {
        setTerminalHistory((prev) => [...prev, { type: 'stdout', text: data.stdout }]);
      }
      if (data.stderr) {
        setTerminalHistory((prev) => [...prev, { type: 'stderr', text: data.stderr }]);
      }
      if (!data.stdout && !data.stderr) {
        setTerminalHistory((prev) => [...prev, { type: 'info', text: `(Process exited with code ${data.exitCode ?? 0} in ${data.runtimeMs ?? 0}ms — no output)` }]);
      } else if (data.runtimeMs > 0) {
        setTerminalHistory((prev) => [...prev, { type: 'info', text: `[Exited ${data.exitCode ?? 0} • ${data.runtimeMs}ms]` }]);
      }
      if (data.saruComplexity) setSaruAnalysis(data.saruComplexity);
    } catch (err) {
      const info = classifyIdeExecutionError(err, 'terminal', isOnline);
      setTerminalHistory((prev) => [
        ...prev,
        {
          type: 'stderr',
          text: `[${info.title}] ${info.explanation} → ${info.steps[0] || 'Check internet and retry.'}`
        }
      ]);
    } finally {
      setTerminalBusy(false);
    }
  };

  const handleSubmitSolution = async (submitMode = null) => {
    if (isLockedSubmitted || submitting || runningTests) return;

    const expectedTotal = allSpecCases.length > 0 ? allSpecCases.length : 1;
    const workspaceKey = `${taskId}:${language}:${activeFile.filename}:${JSON.stringify(files)}`;
    let matchedRun =
      lastRunMetaRef.current?.workspaceKey === workspaceKey && lastRunMetaRef.current?.execProofToken
        ? lastRunMetaRef.current
        : null;
    const usedCachedRun = Boolean(matchedRun);
    let verifiedPassedCount = execReport?.passedCount;
    let verifiedTotalCount = expectedTotal;

    let useAsyncQueue = submitMode === 'queue';
    if (!useAsyncQueue) {
      if (matchedRun) {
        const confirm = await Swal.fire({
          icon: 'question',
          title: 'Submit & Auto-Grade via SaRu IDE?',
          html: `<div class="text-left text-xs space-y-1.5">
            <p>Your unchanged code already passed <b>Run Tests</b> and will be graded &amp; finalized immediately by <b>SaRu AI</b>.</p>
          </div>`,
          showCancelButton: true,
          confirmButtonText: 'Submit & Post Marks',
          confirmButtonColor: '#10b981'
        });
        if (!confirm.isConfirmed) return;
      } else {
        const confirm = await Swal.fire({
          icon: 'question',
          title: 'Submit to SaRu IDE Queue (No Wait)?',
          html: `<div class="text-left text-xs space-y-2">
            <p><b>Submit Now (Recommended before deadline):</b> Locks your submission timestamp <b>immediately</b> without waiting on compiler queues. <b>SaRu IDE</b> compiles &amp; grades all ${expectedTotal} test cases in the background and notifies you once marks &amp; Coins/XP are posted.</p>
            <p class="text-slate-500">Or choose <b>Run All Tests First &amp; Wait</b> to watch every test case execute live before closing.</p>
          </div>`,
          showCancelButton: true,
          showDenyButton: true,
          confirmButtonText: 'Submit Now (Grade Later)',
          denyButtonText: 'Run All Tests First & Wait',
          confirmButtonColor: '#10b981',
          denyButtonColor: '#007acc'
        });
        if (!confirm.isConfirmed && !confirm.isDenied) return;
        useAsyncQueue = Boolean(confirm.isConfirmed);
      }
    }

    try {
      setIdeErrorBanner(null);
      setSubmitting(true);
      setBottomTab('testcases');
      setSelectedCaseIdx(0);

      if (useAsyncQueue) {
        setSubmitProgress({ step: 'queueing', totalCount: expectedTotal, usedCachedRun: false });
        const { data } = await axios.post(
          '/submissions/coding',
          {
            taskId,
            files,
            language,
            entryFile: activeFile.filename,
            antiCheat: { keystrokeCount, pasteBlockedCount, runCount },
            asyncQueue: true
          },
          { timeout: 30000, _skipOutagePopup: true }
        );

        setSubmitProgress(null);
        try { localStorage.removeItem(storageKey); } catch { /* ignore storage error */ }
        if (data?.submission) setExistingSubmission(data.submission);
        if (data?.saruComplexity) setSaruAnalysis(data.saruComplexity);

        await Swal.fire({
          icon: 'success',
          title: 'Submitted! SaRu IDE Grading in Background',
          html: `<div class="text-left text-xs space-y-1.5">
            <p><b>Status:</b> Submission locked on time &amp; queued for background evaluation (${expectedTotal} test cases).</p>
            <p><b>Estimated Complexity:</b> TC ${data?.saruComplexity?.timeComplexity || '—'} • SC ${data?.saruComplexity?.spaceComplexity || '—'}</p>
            <p><b>Notification:</b> Your final marks, hidden test case breakdown &amp; Coins/XP will pop up automatically once SaRu IDE finishes grading.</p>
            <p style="margin-top:8px;color:#059669;font-weight:700;">Returning to Student Panel so you can continue next tasks...</p>
          </div>`,
          timer: 2600,
          timerProgressBar: true,
          confirmButtonText: 'Back to Panel',
          confirmButtonColor: '#10b981'
        });

        await returnToStudentPanel({ notifyOpenerSubmitted: true });
        return;
      }

      // If student chose "Run All Tests First & Wait" without a cached Run, stream test cases 1..N live
      if (!matchedRun) {
        setSubmitProgress({ step: 'testing', totalCount: expectedTotal, usedCachedRun: false });
        const streamRes = await executeWorkspaceStream();
        if (!streamRes?.compiled) {
          setSubmitProgress(null);
          return;
        }
        verifiedPassedCount = streamRes.passedCount;
        verifiedTotalCount = streamRes.totalCount || expectedTotal;
        if (streamRes.execProofToken) {
          matchedRun = {
            apiBase: streamRes.apiBase,
            execProofToken: streamRes.execProofToken,
            workspaceKey: streamRes.workspaceKey
          };
        }
      }

      setSubmitProgress({
        step: 'grading',
        totalCount: verifiedTotalCount,
        passedCount: verifiedPassedCount,
        usedCachedRun
      });

      const { data } = await axios.post(
        '/submissions/coding',
        {
          taskId,
          files,
          language,
          entryFile: activeFile.filename,
          antiCheat: { keystrokeCount, pasteBlockedCount, runCount },
          asyncQueue: false,
          ...(matchedRun?.execProofToken ? { execProofToken: matchedRun.execProofToken } : {})
        },
        {
          timeout: 75000,
          _skipOutagePopup: true,
          ...(matchedRun?.apiBase ? { baseURL: matchedRun.apiBase, _stickyNode: true } : {})
        }
      );

      setSubmitProgress(null);

      try { localStorage.removeItem(storageKey); } catch { /* ignore storage error */ }
      setExistingSubmission(data.submission);
      setExistingGrade(data.grade);
      if (data.execRes) setExecReport(data.execRes);
      if (data.saruComplexity) setSaruAnalysis(data.saruComplexity);
      setSelectedCaseIdx(0);
      setBottomTab('testcases');

      if (typeof data?.newCoins === 'number') {
        try {
          if (user?._id) sessionStorage.setItem(`ssms_coins_${user._id}`, String(data.newCoins));
        } catch { /* ignore storage error */ }
        if (user) {
          updateUser?.({ ...user, coins: data.newCoins });
        }
      }

      const ideCoinsAwarded = Number(data?.coinsAwarded || 0);
      const isFestivalTaskBonus = Boolean(data?.isFestivalSpecial || data?.specialTheme === 'purple-gold' || Number(data?.coinMultiplier) >= 3);
      const isSundayTaskBonus = !isFestivalTaskBonus && Boolean(data?.isSundaySpecial || (ideCoinsAwarded > 0 && isSundayIST()));
      if (ideCoinsAwarded > 0 && (isFestivalTaskBonus || isSundayTaskBonus)) {
        const multiplier = Number(data?.coinMultiplier || (isFestivalTaskBonus ? 3 : 2));
        await new Promise((resolve) => {
          let settled = false;
          const finish = () => {
            if (settled) return;
            settled = true;
            doubleCoinsResolveRef.current = null;
            setDoubleCoinsFx(null);
            resolve();
          };
          const timer = setTimeout(finish, 3000);
          doubleCoinsResolveRef.current = () => {
            clearTimeout(timer);
            finish();
          };
          setDoubleCoinsFx({
            theme: isFestivalTaskBonus ? 'purple-gold' : 'gold',
            specialType: isFestivalTaskBonus ? 'festival' : 'sunday',
            festivalName: data?.festivalName || null,
            badgeLabel: isFestivalTaskBonus
              ? `Festival Special${data?.festivalName ? ` • ${data.festivalName}` : ''} • ${multiplier}x Coding Bonus`
              : `Sunday Special • ${multiplier}x Coding Bonus`,
            heading: isFestivalTaskBonus ? 'TRIPLE COINS!' : 'DOUBLE COINS!',
            coinsAwarded: ideCoinsAwarded,
            multiplier,
            headlineText: `+${ideCoinsAwarded.toLocaleString()} Task Coins Credited (${multiplier}× Bonus!)`,
            subtext: task?.title
              ? `"${task.title}" completed on ${isFestivalTaskBonus ? 'Festival Special' : 'Sunday Special'}!`
              : `${isFestivalTaskBonus ? 'Festival Special 3x' : 'Sunday Special 2x'} task coins added to your wallet!`,
            buttonLabel: 'Continue'
          });
        });
      }

      const allResults = Array.isArray(data.execRes?.results) ? data.execRes.results : [];
      const hiddenResults = allResults.filter((r) => r && r.isSample === false);
      const hiddenPassed = hiddenResults.filter((r) => r.passed).length;
      const hiddenFailed = hiddenResults.length - hiddenPassed;
      const hiddenPillsHtml = hiddenResults.length > 0
        ? `<div style="margin-top:6px;padding:8px;border-radius:8px;background:#f8fafc;border:1px solid #e2e8f0;">
            <p style="font-weight:700;margin-bottom:4px;color:#0f172a;">
              Hidden Test Cases: <span style="color:#059669;">${hiddenPassed} Passed</span> • <span style="color:${hiddenFailed > 0 ? '#dc2626' : '#64748b'};">${hiddenFailed} Failed</span>
            </p>
            <div style="display:flex;flex-wrap:wrap;gap:4px;">
              ${hiddenResults.map((hr, idx) => (
                `<span style="display:inline-flex;align-items:center;padding:2px 6px;border-radius:4px;font-size:10px;font-family:monospace;font-weight:700;background:${hr.passed ? '#dcfce7' : '#fee2e2'};color:${hr.passed ? '#166534' : '#991b1b'};border:1px solid ${hr.passed ? '#86efac' : '#fca5a5'};">H${idx + 1} ${hr.passed ? '✓' : '✗'}</span>`
              )).join('')}
            </div>
          </div>`
        : '';

      await Swal.fire({
        icon: data.autoGrade?.passedCount === data.autoGrade?.totalCount ? 'success' : 'info',
        title: `SaRu AI Auto-Graded: ${data.autoGrade?.finalMarks} / ${data.autoGrade?.maxMarks} Marks`,
        html: `<div class="text-left text-xs space-y-1.5">
          <p><b>Test Cases Passed:</b> ${data.autoGrade?.passedCount} / ${data.autoGrade?.totalCount} (${data.autoGrade?.passPercent}%)</p>
          ${hiddenPillsHtml}
          <p><b>Estimated Complexity:</b> TC ${data.saruComplexity?.timeComplexity} • SC ${data.saruComplexity?.spaceComplexity}</p>
          <p><b>Rewards Earned:</b> +${data.coinsAwarded || 0} Coins${isSundayTaskBonus && ideCoinsAwarded > 0 ? ' <span style="color:#d97706;font-weight:800;">(2× Sunday Double Coins!)</span>' : ''} &amp; +${data.xpAwarded || 0} XP</p>
          <p style="margin-top:8px;color:#059669;font-weight:700;">Returning to Student Panel...</p>
        </div>`,
        timer: 2500,
        timerProgressBar: true,
        confirmButtonText: 'Back to Panel',
        confirmButtonColor: '#10b981'
      });

      await returnToStudentPanel({ notifyOpenerSubmitted: true });
    } catch (err) {
      setRunProgress(null);
      if (err.response?.data?.compileError) {
        setExecReport({ compiled: false, compileError: err.response.data.compileError, results: [] });
        setBottomTab('testcases');
      }
      showClassifiedIdeError(err, 'submit', () => handleSubmitSolution(submitMode));
    } finally {
      setSubmitting(false);
      setSubmitProgress(null);
    }
  };

  if (loading) {
    return (
      <div
        className={`vscode-ide-root min-h-screen flex flex-col items-center justify-center gap-3 ${
          isDarkIde ? 'bg-[#1e1e1e] text-[#cccccc]' : 'bg-[#f3f3f3] text-[#1f2937]'
        }`}
      >
        <Loader2 size={32} className="animate-spin text-[#007acc]" />
        <p className="text-sm font-semibold">Booting SaRu IDE (Java 21)...</p>
      </div>
    );
  }

  const codingSpec = task?.codingSpec || {};
  const allSpecCases = Array.isArray(codingSpec.testCases) ? codingSpec.testCases : [];
  const sampleCases = allSpecCases.filter((tc) => tc && tc.isSample !== false);
  const hiddenCount = codingSpec.hiddenCount || 0;
  const activeResults = execReport?.results || [];
  const currentCaseResult = activeResults[selectedCaseIdx] || null;
  const currentSample = sampleCases[selectedCaseIdx] || null;

  const timerInfo = (() => {
    if (!task?.dueDate || isLockedSubmitted) return null;
    const dueMs = new Date(task.dueDate).getTime();
    if (Number.isNaN(dueMs)) return null;
    const diffMs = dueMs - nowMs;
    const isOverdue = diffMs <= 0;
    const absSecs = Math.floor(Math.abs(diffMs) / 1000);
    const days = Math.floor(absSecs / 86400);
    const hrs = Math.floor((absSecs % 86400) / 3600);
    const mins = Math.floor((absSecs % 3600) / 60);
    const secs = absSecs % 60;
    const clockStr = `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    const fullStr = days > 0 ? `${days}d ${clockStr}` : clockStr;
    const overdueHrs = isOverdue ? Math.max(1, Math.ceil(Math.abs(diffMs) / 3600000)) : 0;
    const isUrgent = !isOverdue && diffMs <= 15 * 60 * 1000;
    return {
      isOverdue,
      isUrgent,
      label: isOverdue ? `Overdue ${fullStr} (-${overdueHrs}m)` : `${fullStr} left`,
      title: isOverdue
        ? `Deadline passed (${overdueHrs} mark late penalty). Submit now to save your score.`
        : `Time remaining before deadline (${new Date(task.dueDate).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })})`
    };
  })();

  // Dedicated VS Code Dark+ / Light+ surface palette (completely independent of SRSMS shop themes)
  const ui = isDarkIde
    ? {
        root: 'bg-[#1e1e1e] text-[#cccccc]',
        titleBar: 'bg-[#181818] border-[#2b2b2b] text-[#cccccc]',
        titleSubBtn: 'bg-[#2a2d2e] hover:bg-[#37373d] text-[#cccccc] border-[#3c3c3c]',
        titleText: 'text-white',
        pillMuted: 'bg-[#252526] text-[#9cdcfe] border-[#3c3c3c]',
        pillSc: 'bg-[#252526] text-[#c586c0] border-[#3c3c3c]',
        pillMarks: 'bg-[#2d2518] text-[#dcdcaa] border-[#524322]',
        lockBadge: 'bg-[#252526] border-[#3c3c3c] text-[#9d9d9d]',
        sidebar: 'bg-[#252526] border-[#2b2b2b]',
        tabHeader: 'bg-[#252526] border-[#2b2b2b]',
        tabActive: 'border-[#007acc] text-white bg-[#1e1e1e]',
        tabInactive: 'border-transparent text-[#858585] hover:text-[#cccccc]',
        card: 'bg-[#1e1e1e] border-[#333333]',
        preBox: 'bg-[#141414] border-[#2b2b2b]',
        heading: 'text-white',
        muted: 'text-[#858585]',
        bodyText: 'text-[#cccccc]',
        proseMode: 'prose-invert text-[#cccccc]',
        hoverItem: 'hover:bg-[#2a2d2e] hover:text-white text-[#9d9d9d]',
        activeItem: 'bg-[#37373d] text-white border-[#007acc]',
        editorTabsBg: 'bg-[#252526] border-[#2b2b2b]',
        editorTabActive: 'bg-[#1e1e1e] text-white border-[#007acc]',
        editorTabInactive: 'bg-[#2d2d2d]/70 text-[#969696] hover:text-white border-transparent',
        dock: 'bg-[#1e1e1e] border-[#2b2b2b]',
        termCanvas: 'bg-[#141414] border-[#2b2b2b]',
        termText: 'text-[#cccccc]',
        inputBox: 'bg-[#252526] border-[#3c3c3c] text-white',
        saruBox: 'bg-[#252526] border-[#3c3c3c]'
      }
    : {
        root: 'bg-[#ffffff] text-[#1f2937]',
        titleBar: 'bg-[#f3f3f3] border-[#e2e8f0] text-[#1f2937]',
        titleSubBtn: 'bg-[#ffffff] hover:bg-[#e5e7eb] text-[#1f2937] border-[#d1d5db]',
        titleText: 'text-[#111827]',
        pillMuted: 'bg-[#ffffff] text-[#0369a1] border-[#cbd5e1]',
        pillSc: 'bg-[#ffffff] text-[#6d28d9] border-[#cbd5e1]',
        pillMarks: 'bg-[#fffbeb] text-[#b45309] border-[#fde68a]',
        lockBadge: 'bg-[#ffffff] border-[#cbd5e1] text-[#475569]',
        sidebar: 'bg-[#f3f3f3] border-[#e2e8f0]',
        tabHeader: 'bg-[#ececec] border-[#e2e8f0]',
        tabActive: 'border-[#007acc] text-[#111827] bg-[#ffffff]',
        tabInactive: 'border-transparent text-[#64748b] hover:text-[#111827]',
        card: 'bg-[#ffffff] border-[#e2e8f0] shadow-xs',
        preBox: 'bg-[#f8fafc] border-[#e2e8f0]',
        heading: 'text-[#111827]',
        muted: 'text-[#64748b]',
        bodyText: 'text-[#334155]',
        proseMode: 'text-[#334155]',
        hoverItem: 'hover:bg-[#e5e7eb] hover:text-[#111827] text-[#475569]',
        activeItem: 'bg-[#e0eef9] text-[#0f172a] border-[#007acc]',
        editorTabsBg: 'bg-[#ececec] border-[#e2e8f0]',
        editorTabActive: 'bg-[#ffffff] text-[#111827] border-[#007acc]',
        editorTabInactive: 'bg-[#e5e7eb]/70 text-[#64748b] hover:text-[#111827] border-transparent',
        dock: 'bg-[#f8fafc] border-[#e2e8f0]',
        termCanvas: 'bg-[#ffffff] border-[#cbd5e1]',
        termText: 'text-[#1e293b]',
        inputBox: 'bg-[#ffffff] border-[#cbd5e1] text-[#111827]',
        saruBox: 'bg-[#ffffff] border-[#cbd5e1]'
      };

  return (
    <div
      className={`vscode-ide-root h-screen w-screen overflow-hidden flex flex-col select-none ${ui.root}`}
      onCopyCapture={(e) => {
        if (!isLockedSubmitted) {
          e.preventDefault();
          e.stopPropagation();
          triggerPasteWarning('Copying inside SaRu IDE is disabled.');
        }
      }}
      onPasteCapture={(e) => {
        if (!isLockedSubmitted) {
          e.preventDefault();
          e.stopPropagation();
          triggerPasteWarning('Pasting into SaRu IDE is disabled — type everything yourself.');
        }
      }}
      onCutCapture={(e) => {
        if (!isLockedSubmitted) {
          e.preventDefault();
          e.stopPropagation();
          triggerPasteWarning('Cut is disabled inside SaRu IDE.');
        }
      }}
      onDropCapture={(e) => {
        if (!isLockedSubmitted) {
          e.preventDefault();
          e.stopPropagation();
          triggerPasteWarning('Drag & Drop into the editor is disabled.');
        }
      }}
    >
      {/* Proctored Full-Screen Entry / Exit Guard Overlay for Active Students */}
      {!isLockedSubmitted && user?.role === 'student' && (fullscreenPromptNeeded || exitingFullscreenWarning) && !isFullscreen && (
        <div className={`fixed inset-0 z-[70] flex items-center justify-center p-6 backdrop-blur-md ${
          isDarkIde ? 'bg-slate-950/92 text-white' : 'bg-slate-900/85 text-white'
        }`}>
          <div className="max-w-md w-full rounded-2xl border border-[#007acc]/50 bg-[#1e1e1e] p-6 shadow-2xl space-y-4 text-center">
            <div className="mx-auto w-12 h-12 rounded-xl bg-[#007acc]/20 border border-[#007acc]/40 flex items-center justify-center text-[#38bdf8]">
              <Maximize2 size={24} />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-lg font-extrabold text-white">Full-Screen Proctored SaRu IDE</h2>
              <p className="text-xs text-slate-200 leading-relaxed">
                SaRu IDE opens in <span className="font-bold text-white">Full-Screen Mode</span> by default.
              </p>
              <div className="mt-2 px-3 py-2 rounded-lg bg-amber-500/15 border border-amber-400/40 text-amber-200 text-xs font-semibold">
                Warning: Exiting full-screen mode will warn you and close your IDE back to the normal Student Panel.
              </div>
            </div>
            <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
              <button
                type="button"
                onClick={enterFullscreenMode}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#007acc] hover:bg-[#0062a3] text-white text-xs font-bold cursor-pointer shadow-lg"
              >
                <Maximize2 size={14} /> Enter Full-Screen &amp; Code
              </button>
              <button
                type="button"
                onClick={returnToStudentPanel}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-600 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold cursor-pointer"
              >
                <ArrowLeft size={13} /> Back to Panel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Anti-Paste Live Toast */}
      {pasteAlert && (
        <div className="fixed top-14 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-lg bg-rose-600 text-white text-xs font-bold shadow-2xl border border-rose-400 flex items-center gap-2 animate-bounce">
          <ShieldAlert size={15} />
          <span>{pasteAlert}</span>
        </div>
      )}

      {/* SaRu IDE Top Title Bar */}
      <div role="banner" className={`h-11 border-b px-3 flex items-center justify-between gap-2 shrink-0 ${ui.titleBar}`}>
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={async () => {
              if (!isLockedSubmitted && user?.role === 'student' && isFullscreen) {
                const res = await Swal.fire({
                  icon: 'warning',
                  title: 'Close SaRu IDE?',
                  text: 'Exiting full-screen will close SaRu IDE and return you to the normal Student Panel. Your code draft is saved locally.',
                  showCancelButton: true,
                  confirmButtonText: 'Close IDE & Return',
                  cancelButtonText: 'Stay in IDE',
                  confirmButtonColor: '#ef4444'
                });
                if (!res.isConfirmed) return;
              }
              returnToStudentPanel();
            }}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs font-semibold transition-colors cursor-pointer shrink-0 ${ui.titleSubBtn}`}
            title="Exit full-screen & return to Student Panel"
          >
            <ArrowLeft size={13} /> Tasks
          </button>
          <div className="flex items-center gap-2 min-w-0">
            <FileCode2 size={16} className="text-[#007acc] shrink-0" />
            <h1 className={`text-[13px] font-bold truncate ${ui.titleText}`}>{task?.title}</h1>
            <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
              codingSpec.difficulty === 'Hard'
                ? 'bg-rose-500/15 text-rose-500 border border-rose-500/30'
                : codingSpec.difficulty === 'Easy'
                  ? 'bg-emerald-500/15 text-emerald-500 border border-emerald-500/30'
                  : 'bg-amber-500/15 text-amber-500 border border-amber-500/30'
            }`}>
              {codingSpec.difficulty || 'Medium'}
            </span>
          </div>
          <div className="hidden lg:flex items-center gap-1.5 text-[11px] font-mono">
            <span className={`px-2 py-0.5 rounded border ${ui.pillMuted}`}>
              TC: {codingSpec.expectedTimeComplexity || 'O(N)'}
            </span>
            <span className={`px-2 py-0.5 rounded border ${ui.pillSc}`}>
              SC: {codingSpec.expectedSpaceComplexity || 'O(1)'}
            </span>
            <span className={`px-2 py-0.5 rounded border ${ui.pillMarks}`}>
              Max {task?.maxMarks || 10} Marks
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!isOnline && (
            <div
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-md border bg-rose-500/15 text-rose-500 border-rose-500/40 text-[11px] font-bold animate-pulse"
              title="No internet connection. Your edited code stays auto-saved in this tab — reconnect Wi-Fi before Running or Submitting."
            >
              <WifiOff size={12} className="shrink-0" />
              <span>Offline (Code Saved)</span>
            </div>
          )}
          {timerInfo && (
            <div
              title={timerInfo.title}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11px] font-mono font-bold tabular-nums ${
                timerInfo.isOverdue
                  ? 'bg-rose-500/15 text-rose-500 border-rose-500/40 animate-pulse'
                  : timerInfo.isUrgent
                    ? 'bg-amber-500/15 text-amber-500 border-amber-500/40'
                    : (isDarkIde
                        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                        : 'bg-emerald-50 text-emerald-700 border-emerald-300')
              }`}
            >
              <Clock size={12} className="shrink-0" />
              <span>{timerInfo.label}</span>
            </div>
          )}

          <div className={`hidden xl:flex items-center gap-1.5 px-2.5 py-1 rounded border text-[11px] font-mono ${ui.lockBadge}`}>
            <Lock size={11} className="text-rose-500" />
            <span>No Copy/Paste</span>
            <span className="opacity-40">|</span>
            <span className="text-emerald-500 font-semibold">{keystrokeCount} keys</span>
          </div>

          <button
            type="button"
            onClick={toggleVsIdeTheme}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11px] font-semibold transition-colors cursor-pointer ${ui.titleSubBtn}`}
            title={isDarkIde ? 'Switch to VS Code Light+ Theme' : 'Switch to VS Code Dark+ Theme'}
          >
            {isDarkIde ? <Sun size={13} className="text-amber-400" /> : <Moon size={13} className="text-indigo-600" />}
            <span>{isDarkIde ? 'Light' : 'Dark'}</span>
          </button>

          <span className={`px-2.5 py-1 rounded-md border text-[11px] font-semibold flex items-center gap-1.5 ${ui.titleSubBtn}`}>
            <FileCode2 size={13} className="text-[#007acc]" />
            Java 21
          </span>

          <button
            type="button"
            onClick={handleRunTests}
            disabled={runningTests || submitting}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-[#007acc] hover:bg-[#0062a3] text-white text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer"
          >
            {runningTests ? <Loader2 size={13} className="animate-spin" /> : <Play size={12} />}
            Run Tests
          </button>

          {!isLockedSubmitted ? (
            <button
              type="button"
              onClick={() => handleSubmitSolution()}
              disabled={submitting || runningTests}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-sm transition-colors disabled:opacity-50 cursor-pointer"
            >
              {submitting ? <Loader2 size={13} className="animate-spin" /> : <Send size={12} />}
              {submitting
                ? (submitProgress?.step === 'queueing'
                    ? 'Submitting...'
                    : submitProgress?.step === 'testing'
                      ? 'Testing (1/2)...'
                      : 'Grading (2/2)...')
                : 'Submit'}
            </button>
          ) : isQueuedEval ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-indigo-500/15 text-indigo-400 border border-indigo-500/30 text-xs font-bold">
              <Loader2 size={12} className="animate-spin" />
              Queued in SaRu IDE
            </span>
          ) : isEvalFailed ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-500/15 text-amber-400 border border-amber-500/30 text-xs font-bold">
              <Clock size={12} />
              Submitted • Eval Delayed
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-500/15 text-emerald-500 border border-emerald-500/30 text-xs font-bold">
              <Award size={13} />
              {existingGrade?.marksObtained ?? 0}/{task?.maxMarks || 10}
            </span>
          )}
        </div>
      </div>

      {/* Queued Background Evaluation Banner */}
      {isQueuedEval && (
        <div className={`px-4 py-2 border-b flex flex-wrap items-center justify-between gap-2 text-xs shrink-0 ${
          isDarkIde
            ? 'bg-indigo-950/60 border-indigo-500/35 text-indigo-100'
            : 'bg-indigo-50 border-indigo-200 text-indigo-950'
        }`}>
          <div className="flex items-center gap-2.5 flex-wrap">
            <Loader2 size={15} className="animate-spin text-indigo-500 shrink-0" />
            <span className="font-bold">
              Submitted On Time — Evaluating in SaRu IDE Background Queue
            </span>
            <span className={ui.muted}>
              {evalStatus === 'compiling'
                ? 'Currently compiling & running all test cases on the server...'
                : 'Your code is locked and queued. Marks, test results & Coins/XP will arrive via notification once finished.'}
            </span>
          </div>
          <span className="text-[11px] font-mono opacity-80">
            Safe to close &amp; continue other tasks
          </span>
        </div>
      )}

      {/* Background Evaluation Retry/Error Notice */}
      {isEvalFailed && (
        <div className={`px-4 py-2 border-b flex flex-wrap items-center justify-between gap-2 text-xs shrink-0 ${
          isDarkIde
            ? 'bg-amber-950/50 border-amber-500/35 text-amber-100'
            : 'bg-amber-50 border-amber-200 text-amber-950'
        }`}>
          <span className="font-bold">
            Submission Recorded • Background Compiler Delayed ({existingSubmission?.codingResult?.evaluationError || 'Retrying via SaRu IDE Worker'})
          </span>
          <span className={ui.muted}>Your submission time is preserved; SaRu IDE will retry automatically.</span>
        </div>
      )}

      {/* Graded Banner when Submitted */}
      {isLockedSubmitted && existingGrade && (
        <div className={`px-4 py-1.5 border-b flex flex-wrap items-center justify-between gap-2 text-xs shrink-0 ${
          isDarkIde
            ? 'bg-emerald-950/60 border-emerald-500/30 text-slate-200'
            : 'bg-emerald-50 border-emerald-200 text-slate-800'
        }`}>
          <div className="flex items-center gap-2.5 flex-wrap">
            <SaruAiAvatar size={18} />
            <span className={`font-bold ${isDarkIde ? 'text-emerald-300' : 'text-emerald-700'}`}>
              SaRu AI Auto-Grade: {existingGrade.marksObtained} / {task?.maxMarks || 10} Marks
            </span>
            <span className={ui.muted}>
              Passed {existingSubmission.codingResult?.passedTestCases || 0} / {existingSubmission.codingResult?.totalTestCases || 0} Test Cases
            </span>
            {Array.isArray(existingSubmission.codingResult?.testCaseDetails) &&
              existingSubmission.codingResult.testCaseDetails.some((tc) => tc && tc.isSample === false) && (() => {
                const hid = existingSubmission.codingResult.testCaseDetails.filter((tc) => tc && tc.isSample === false);
                const hPass = hid.filter((tc) => tc.passed).length;
                const hFail = hid.length - hPass;
                return (
                  <span className={`px-2 py-0.5 rounded border text-[11px] font-mono font-bold ${
                    hFail === 0
                      ? (isDarkIde ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300' : 'bg-emerald-100 border-emerald-300 text-emerald-800')
                      : (isDarkIde ? 'bg-amber-500/15 border-amber-500/35 text-amber-300' : 'bg-amber-100 border-amber-300 text-amber-800')
                  }`}>
                    Hidden: {hPass} Passed • {hFail} Failed
                  </span>
                );
              })()}
            {existingSubmission.coinsAwarded > 0 && (
              <span className="inline-flex items-center gap-1 text-amber-500 font-bold">
                +{existingSubmission.coinsAwarded} <GoldCoinIcon size={12} /> • +{existingSubmission.xpAwarded || 0} XP
              </span>
            )}
          </div>
          <span className={`text-[11px] truncate max-w-xl ${ui.muted}`} title={existingGrade.feedback}>
            {existingGrade.feedback?.split('\n')[0]}
          </span>
        </div>
      )}

      {/* Main Split Workspace */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Left Pane: Problem Description & VS Code File Explorer */}
        <aside className={`w-[340px] lg:w-[390px] shrink-0 border-r flex flex-col min-h-0 ${ui.sidebar}`}>
          <div className={`flex border-b shrink-0 ${ui.tabHeader}`}>
            <button
              type="button"
              onClick={() => setLeftTab('problem')}
              className={`flex-1 py-2 text-xs font-semibold flex items-center justify-center gap-1.5 border-t-2 transition-colors cursor-pointer ${
                leftTab === 'problem' ? ui.tabActive : ui.tabInactive
              }`}
            >
              <BookOpen size={13} /> Problem
            </button>
            <button
              type="button"
              onClick={() => setLeftTab('explorer')}
              className={`flex-1 py-2 text-xs font-semibold flex items-center justify-center gap-1.5 border-t-2 transition-colors cursor-pointer ${
                leftTab === 'explorer' ? ui.tabActive : ui.tabInactive
              }`}
            >
              <FolderOpen size={13} /> Explorer ({files.length})
            </button>
          </div>

          {leftTab === 'problem' ? (
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 text-sm sm:text-[15px] select-text">
              <div>
                <h2 className={`text-lg sm:text-xl font-extrabold leading-snug tracking-tight ${ui.heading}`}>{task?.title}</h2>
                {task?.dueDate && (
                  <p className={`text-xs mt-1.5 flex items-center gap-1.5 font-medium ${isDarkIde ? 'text-slate-300' : ui.muted}`}>
                    <Clock size={13} className="text-[#38bdf8]" />
                    Due: {new Date(task.dueDate).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
                  </p>
                )}
              </div>

              <div
                className={`prose max-w-none text-[15px] sm:text-base leading-relaxed font-medium ${
                  isDarkIde
                    ? 'prose-invert text-white [&_p]:text-white [&_li]:text-white [&_span]:text-white [&_strong]:text-white [&_code]:text-[#9cdcfe] [&_code]:bg-[#141414] [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:rounded [&_pre]:bg-[#141414] [&_pre]:text-slate-100'
                    : 'text-slate-900 [&_p]:text-slate-900 [&_li]:text-slate-900 [&_strong]:text-slate-950'
                }`}
                dangerouslySetInnerHTML={{ __html: sanitizeTaskHtml(task?.description || '<p>Solve the coding task below.</p>') }}
              />

              {codingSpec.constraints && (
                <div className={`p-3.5 rounded-lg border space-y-1.5 ${ui.card}`}>
                  <p className={`text-xs font-bold uppercase tracking-wider ${isDarkIde ? 'text-slate-300' : ui.muted}`}>Constraints</p>
                  <pre className={`font-mono text-[13.5px] font-semibold whitespace-pre-wrap ${isDarkIde ? 'text-amber-200' : 'text-amber-800'}`}>
                    {codingSpec.constraints}
                  </pre>
                </div>
              )}

              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <p className={`text-xs font-bold uppercase tracking-wider ${isDarkIde ? 'text-slate-300' : ui.muted}`}>
                    Sample Test Cases ({sampleCases.length})
                  </p>
                  {hiddenCount > 0 && (
                    <span className="text-[11px] font-semibold text-[#38bdf8] bg-[#007acc]/15 px-2.5 py-0.5 rounded border border-[#007acc]/35">
                      +{hiddenCount} Hidden Cases
                    </span>
                  )}
                </div>
                {sampleCases.map((tc, i) => (
                  <div key={i} className={`p-3.5 rounded-lg border space-y-2.5 font-mono text-[13px] ${ui.card}`}>
                    <p className={`font-sans text-sm font-bold ${ui.heading}`}>Example {i + 1}</p>
                    <div>
                      <span className={`font-sans text-xs font-semibold ${isDarkIde ? 'text-slate-300' : ui.muted}`}>Input</span>
                      <pre className={`mt-1 p-2.5 rounded border whitespace-pre-wrap font-semibold ${ui.preBox} ${isDarkIde ? 'text-white' : 'text-slate-900'}`}>
                        {tc.input || '(empty)'}
                      </pre>
                    </div>
                    <div>
                      <span className={`font-sans text-xs font-semibold ${isDarkIde ? 'text-slate-300' : ui.muted}`}>Expected Output</span>
                      <pre className={`mt-1 p-2.5 rounded border whitespace-pre-wrap font-semibold ${ui.preBox} ${isDarkIde ? 'text-emerald-200' : 'text-emerald-800'}`}>
                        {tc.expectedOutput}
                      </pre>
                    </div>
                    {tc.explanation && <p className={`font-sans text-xs sm:text-[13px] pt-0.5 ${isDarkIde ? 'text-slate-200' : ui.muted}`}>{tc.explanation}</p>}
                  </div>
                ))}
                {(() => {
                  const shapeNote = buildJavaGuideSnippet(sampleCases[0])?.inputShapeNote;
                  if (!shapeNote) return null;
                  return (
                    <div className={`px-3 py-2 rounded-lg border text-[11px] leading-snug ${
                      isDarkIde ? 'bg-amber-950/30 border-amber-500/35 text-amber-200' : 'bg-amber-50 border-amber-200 text-amber-900'
                    }`}>
                      <span className="font-bold">How to Read Input: </span>{shapeNote}
                    </div>
                  );
                })()}
              </div>

              {/* Student Guide: Print (STDOUT) vs Return — Closed by default at bottom */}
              {(() => {
                const guide = buildJavaGuideSnippet(sampleCases[0]);
                return (
                  <div className={`rounded-lg border overflow-hidden ${
                    isDarkIde ? 'bg-[#007acc]/10 border-[#007acc]/35' : 'bg-sky-50/80 border-sky-200'
                  }`}>
                    <button
                      type="button"
                      onClick={() => setShowJavaGuide((v) => !v)}
                      className={`w-full px-3 py-2 flex items-center justify-between text-left cursor-pointer ${
                        isDarkIde ? 'text-[#9cdcfe] hover:bg-[#007acc]/15' : 'text-sky-900 hover:bg-sky-100/70'
                      }`}
                    >
                      <span className="text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5">
                        <HelpCircle size={13} className="text-[#007acc] shrink-0" />
                        How to Write: Print (STDOUT), Not Return
                      </span>
                      {showJavaGuide ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                    </button>
                    {showJavaGuide && (
                      <div className={`px-3 pb-3 pt-1 space-y-2 text-[11px] leading-relaxed border-t ${
                        isDarkIde ? 'border-[#007acc]/25 text-slate-200' : 'border-sky-200 text-slate-700'
                      }`}>
                        <p>
                          Keep <code className="font-mono font-semibold text-[#007acc]">public static void main(String[] args)</code>. SRMS27 grades whatever your program{' '}
                          <span className="font-bold">prints to output</span> — do <span className="font-bold">not</span> try to <code className="font-mono">return</code> an answer from <code className="font-mono">main</code>.
                        </p>
                        <div className={`grid grid-cols-1 gap-1.5 font-mono text-[10.5px]`}>
                          <div className={`p-2 rounded border ${isDarkIde ? 'bg-[#181818] border-[#333333]' : 'bg-white border-sky-200'}`}>
                            <p className={`font-sans text-[10px] font-bold uppercase mb-1 ${isDarkIde ? 'text-emerald-400' : 'text-emerald-700'}`}>
                              Read STDIN &amp; Print Result
                            </p>
                            <pre className="whitespace-pre-wrap">{`Scanner sc = new Scanner(System.in);\n${guide.readExample}\n${guide.printExample}`}</pre>
                          </div>
                          <div className={`flex items-center justify-between gap-2 px-2 py-1 rounded border text-[10px] ${
                            isDarkIde ? 'bg-rose-950/35 border-rose-500/30 text-rose-300' : 'bg-rose-50 border-rose-200 text-rose-700'
                          }`}>
                            <span>Wrong: <code>return ans;</code> in <code>void main</code></span>
                            <span className={isDarkIde ? 'text-emerald-300 font-semibold' : 'text-emerald-700 font-semibold'}>
                              Right: <code>System.out.println(ans);</code>
                            </span>
                          </div>
                        </div>
                        <p className={`text-[10.5px] ${isDarkIde ? 'text-slate-300' : ui.muted}`}>
                          Emmet Shortcuts: <code className="font-mono font-semibold text-[#007acc]">sout</code> • <code className="font-mono">psvm</code> • <code className="font-mono">fori</code> • <code className="font-mono">sc</code> • <code className="font-mono">list</code> • <code className="font-mono">map</code> • <code className="font-mono">stack</code> • <code className="font-mono">sb</code> (type keyword + Tab).
                        </p>
                        <p className={`text-[10.5px] ${isDarkIde ? 'text-slate-300' : ui.muted}`}>
                          Tip: Print only the final answer (no <code className="font-mono">&quot;Enter a:&quot;</code> prompts). Bracketed/comma array inputs like <code className="font-mono">[1,2,3]</code> are automatically converted to space-separated tokens so <code className="font-mono">sc.nextInt()</code> / <code className="font-mono">while (sc.hasNextInt())</code> work directly.
                        </p>
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
          ) : (
            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              <div className="flex items-center justify-between px-1">
                <span className={`text-[10px] font-bold uppercase tracking-wider ${ui.muted}`}>JAVA WORKSPACE</span>
                {!isLockedSubmitted && (
                  <button
                    type="button"
                    onClick={() => setCreatingFile((v) => !v)}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#007acc]/15 hover:bg-[#007acc]/25 text-[#007acc] text-[11px] font-semibold cursor-pointer"
                  >
                    <Plus size={11} /> New File
                  </button>
                )}
              </div>

              {creatingFile && (
                <form onSubmit={handleCreateFile} className={`flex gap-1.5 p-1.5 rounded-md border border-[#007acc]/50 ${ui.card}`}>
                  <input
                    type="text"
                    autoFocus
                    value={newFilename}
                    onChange={(e) => setNewFilename(e.target.value)}
                    placeholder="e.g. Solution.java or Node.java"
                    className={`flex-1 bg-transparent text-xs font-mono focus:outline-none px-1 ${ui.heading}`}
                  />
                  <button type="submit" className="px-2 py-0.5 rounded bg-[#007acc] text-white text-[10px] font-semibold cursor-pointer">
                    Add
                  </button>
                </form>
              )}

              <div className="space-y-1">
                {files.map((f) => {
                  const isActive = f.filename === activeFile.filename;
                  return (
                    <div
                      key={f.filename}
                      onClick={() => setActiveFilename(f.filename)}
                      className={`group flex items-center justify-between px-2.5 py-1.5 rounded border text-xs font-mono cursor-pointer transition-colors ${
                        isActive ? ui.activeItem : `border-transparent ${ui.hoverItem}`
                      }`}
                    >
                      <span className="truncate flex items-center gap-2">
                        <FileCode2 size={13} className={isActive ? 'text-[#007acc]' : ui.muted} />
                        {f.filename}
                      </span>
                      {!isLockedSubmitted && files.length > 1 && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteFile(f.filename);
                          }}
                          className="opacity-0 group-hover:opacity-100 text-rose-500 p-0.5 cursor-pointer"
                          title="Delete file"
                        >
                          <Trash2 size={12} />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              {!isLockedSubmitted && (
                <button
                  type="button"
                  onClick={handleResetStarter}
                  className={`w-full mt-4 py-2 rounded-md border text-[11px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${ui.titleSubBtn}`}
                >
                  <RotateCcw size={12} /> Reset Current File Template
                </button>
              )}
            </div>
          )}
        </aside>

        {/* Right Area: Monaco Editor + Resizable/Docked Terminal & SaRu AI Panel */}
        <section className="flex-1 flex flex-col min-w-0 min-h-0">
          {/* Open Editor File Tabs */}
          <div className={`h-9 border-b flex items-center justify-between px-2 shrink-0 overflow-x-auto ${ui.editorTabsBg}`}>
            <div className="flex items-center h-full">
              {files.map((f) => {
                const isActive = f.filename === activeFile.filename;
                return (
                  <button
                    key={f.filename}
                    type="button"
                    onClick={() => setActiveFilename(f.filename)}
                    className={`h-full px-3.5 text-xs font-mono flex items-center gap-1.5 border-t-2 border-r transition-colors cursor-pointer ${
                      isDarkIde ? 'border-r-[#2b2b2b]' : 'border-r-[#e2e8f0]'
                    } ${isActive ? `${ui.editorTabActive} font-semibold` : ui.editorTabInactive}`}
                  >
                    <FileCode2 size={13} className={isActive ? 'text-[#007acc]' : ui.muted} />
                    {f.filename}
                  </button>
                );
              })}
              {!isLockedSubmitted && (
                <button
                  type="button"
                  onClick={() => {
                    setLeftTab('explorer');
                    setCreatingFile(true);
                  }}
                  className={`ml-1.5 p-1 rounded cursor-pointer ${ui.hoverItem}`}
                  title="New Java file"
                >
                  <Plus size={14} />
                </button>
              )}
            </div>
          </div>

          {/* Monaco Code Editor (isolated light/dark VS Code theme) */}
          <div className="flex-1 min-h-0 relative">
            <Editor
              height="100%"
              theme={isDarkIde ? 'vs-dark' : 'vs'}
              path={activeFile.filename}
              language={detectMonacoLanguage(activeFile.filename)}
              value={activeFile.content}
              onChange={handleEditorChange}
              onMount={handleEditorMount}
              options={{
                readOnly: isLockedSubmitted,
                fontSize: 14,
                fontFamily: '"JetBrains Mono", "Fira Code", Menlo, Monaco, Consolas, monospace',
                fontLigatures: true,
                minimap: { enabled: false },
                automaticLayout: true,
                scrollBeyondLastLine: false,
                wordWrap: 'on',
                tabSize: 4,
                contextmenu: false,
                dropIntoEditor: { enabled: false },
                quickSuggestions: { other: true, comments: false, strings: false },
                quickSuggestionsDelay: 40,
                suggestOnTriggerCharacters: true,
                tabCompletion: 'on',
                acceptSuggestionOnEnter: 'on',
                acceptSuggestionOnCommitCharacter: true,
                snippetSuggestions: 'top',
                suggestSelection: 'first',
                autoClosingBrackets: 'always',
                autoClosingQuotes: 'always',
                autoIndent: 'full',
                formatOnType: true
              }}
            />
          </div>

          {/* Bottom VS Code Integrated Dock: Test Cases / Terminal / SaRu AI Complexity */}
          <div className={`h-[245px] lg:h-[265px] border-t flex flex-col shrink-0 ${ui.dock}`}>
            <div className={`h-9 border-b px-3 flex items-center justify-between shrink-0 ${ui.tabHeader}`}>
              <div className="flex items-center gap-5 h-full">
                <button
                  type="button"
                  onClick={() => setBottomTab('testcases')}
                  className={`h-full text-xs font-semibold border-b-2 flex items-center gap-1.5 cursor-pointer ${
                    bottomTab === 'testcases'
                      ? `border-[#007acc] ${ui.heading}`
                      : `border-transparent ${ui.muted}`
                  }`}
                >
                  <CheckCircle2 size={13} className="text-emerald-500" />
                  Test Cases
                  {execReport && execReport.compiled && (
                    <span className={`px-1.5 py-0.2 rounded text-[10px] font-bold ${
                      execReport.passedCount === execReport.totalCount
                        ? 'bg-emerald-500/15 text-emerald-500'
                        : 'bg-rose-500/15 text-rose-500'
                    }`}>
                      {execReport.passedCount}/{execReport.totalCount}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setBottomTab('terminal')}
                  className={`h-full text-xs font-semibold border-b-2 flex items-center gap-1.5 cursor-pointer ${
                    bottomTab === 'terminal'
                      ? `border-[#007acc] ${ui.heading}`
                      : `border-transparent ${ui.muted}`
                  }`}
                >
                  <TerminalIcon size={13} className="text-[#007acc]" />
                  Terminal
                </button>

                <button
                  type="button"
                  onClick={() => setBottomTab('saru')}
                  className={`h-full text-xs font-semibold border-b-2 flex items-center gap-1.5 cursor-pointer ${
                    bottomTab === 'saru'
                      ? `border-[#007acc] ${ui.heading}`
                      : `border-transparent ${ui.muted}`
                  }`}
                >
                  <SaruAiAvatar size={15} />
                  SaRu AI Complexity
                  {saruAnalysis && (
                    <span className={`px-1.5 py-0.2 rounded text-[10px] font-mono font-bold ${
                      saruAnalysis.meetsExpectedTC && saruAnalysis.meetsExpectedSC
                        ? 'bg-emerald-500/15 text-emerald-500'
                        : 'bg-amber-500/15 text-amber-500'
                    }`}>
                      {saruAnalysis.timeComplexity} • {saruAnalysis.spaceComplexity}
                    </span>
                  )}
                </button>
              </div>

              {bottomTab === 'terminal' && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowStdinBox((v) => !v)}
                    className={`px-2 py-0.5 rounded text-[10px] font-semibold border cursor-pointer ${
                      showStdinBox ? 'bg-[#007acc] text-white border-[#007acc]' : ui.titleSubBtn
                    }`}
                  >
                    {showStdinBox ? 'Hide STDIN' : 'Custom STDIN'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExecuteTerminal('run')}
                    disabled={terminalBusy}
                    className="px-2.5 py-0.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    <Play size={10} /> Run
                  </button>
                  <button
                    type="button"
                    onClick={() => setTerminalHistory([])}
                    className={`px-2 py-0.5 rounded border text-[10px] font-semibold cursor-pointer ${ui.titleSubBtn}`}
                  >
                    Clear
                  </button>
                </div>
              )}
            </div>

            {/* Bottom Content Area */}
            <div className="flex-1 min-h-0 overflow-y-auto p-3 text-xs">
              {bottomTab === 'testcases' && (
                <div className="space-y-2.5">
                  {ideErrorBanner && (
                    <div
                      className={`p-3 rounded-lg border space-y-2 ${
                        ideErrorBanner.isUserCodeIssue
                          ? isDarkIde
                            ? 'bg-rose-950/45 border-rose-500/40 text-rose-200'
                            : 'bg-rose-50 border-rose-300 text-rose-900'
                          : isDarkIde
                            ? 'bg-amber-950/40 border-amber-500/40 text-amber-100'
                            : 'bg-amber-50 border-amber-300 text-amber-950'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 font-bold">
                          {ideErrorBanner.isUserCodeIssue ? <XCircle size={14} /> : <WifiOff size={14} />}
                          <span>{ideErrorBanner.title}</span>
                          {!ideErrorBanner.isUserCodeIssue && (
                            <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-500 border border-emerald-500/30 text-[10px] font-extrabold">
                              NOT YOUR CODE BUG
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 flex-wrap">
                          {!ideErrorBanner.isUserCodeIssue && !isLockedSubmitted && ideErrorBanner.action !== 'submit' && (
                            <button
                              type="button"
                              onClick={() => handleSubmitSolution('queue')}
                              className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer"
                            >
                              Submit to SaRu IDE Queue
                            </button>
                          )}
                          {ideErrorBanner.retryable && (
                            <button
                              type="button"
                              onClick={() => (ideErrorBanner.action === 'submit' ? handleSubmitSolution() : handleRunTests())}
                              className="px-2.5 py-1 rounded bg-[#007acc] hover:bg-[#0062a3] text-white text-[11px] font-bold cursor-pointer"
                            >
                              Retry {ideErrorBanner.action === 'submit' ? 'Submit' : 'Run Tests'}
                            </button>
                          )}
                        </div>
                      </div>
                      <p className="text-[11px] opacity-90 leading-relaxed">{ideErrorBanner.explanation}</p>
                      <ul className="space-y-0.5 text-[11px] list-disc pl-4 opacity-90">
                        {ideErrorBanner.steps.map((step, i) => (
                          <li key={i}>{step}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {execReport && !execReport.compiled ? (
                    <div className="space-y-2">
                      <div className={`p-3 rounded-lg border space-y-1 ${
                        isDarkIde ? 'bg-rose-950/50 border-rose-500/40' : 'bg-rose-50 border-rose-200'
                      }`}>
                        <p className={`font-bold flex items-center gap-1.5 ${isDarkIde ? 'text-rose-300' : 'text-rose-700'}`}>
                          <XCircle size={14} /> Compilation Error
                        </p>
                        <pre className={`font-mono text-[11px] whitespace-pre-wrap ${isDarkIde ? 'text-rose-200' : 'text-rose-800'}`}>
                          {execReport.compileError}
                        </pre>
                      </div>
                      {/unexpected return value|missing return statement/i.test(execReport.compileError || '') && (
                        <div className={`p-2.5 rounded-lg border text-[11px] space-y-1 ${
                          isDarkIde ? 'bg-amber-950/35 border-amber-500/40 text-amber-200' : 'bg-amber-50 border-amber-300 text-amber-900'
                        }`}>
                          <p className="font-bold">Print vs Return Tip (Java 21):</p>
                          <p>
                            Keep <code className="font-mono font-semibold">public static void main(String[] args)</code> with return type <code className="font-mono font-semibold">void</code>. Remove <code className="font-mono font-semibold">return ...;</code> and print your result using <code className="font-mono font-semibold">System.out.println(result);</code>.
                          </p>
                        </div>
                      )}
                    </div>
                  ) : (
                    (() => {
                      const isStreamingCases = Boolean(runProgress && (runningTests || submitProgress?.step === 'testing'));
                      const fallbackMeta = runProgress?.caseMeta?.length ? runProgress.caseMeta : allSpecCases;
                      const caseItems = isStreamingCases
                        ? Array.from({ length: runProgress.totalCount || fallbackMeta.length }, (_, idx) => activeResults[idx] || fallbackMeta[idx] || { index: idx + 1, isSample: false })
                        : (activeResults.length > 0 ? activeResults : sampleCases);
                      const hiddenResults = activeResults.filter((r) => r && r.isSample === false);
                      const hiddenPassedCount = hiddenResults.filter((r) => r.passed).length;
                      const hiddenFailedCount = hiddenResults.length - hiddenPassedCount;
                      let sampleCounter = 0;
                      let hiddenCounter = 0;
                      const labeledCases = caseItems.map((tc, idx) => {
                        const isSampleItem = tc?.isSample !== false;
                        const label = isSampleItem ? `Sample ${++sampleCounter}` : `Hidden ${++hiddenCounter}`;
                        return { tc, idx, isSampleItem, label };
                      });
                      const selectedLabeled = labeledCases[selectedCaseIdx] || null;
                      const isSelectedHidden = Boolean(currentCaseResult && currentCaseResult.isSample === false);

                      return (
                        <>
                          {submitting && submitProgress && (
                            <div className={`p-3 rounded-lg border space-y-2 ${
                              isDarkIde ? 'bg-emerald-950/35 border-emerald-500/45 text-emerald-100' : 'bg-emerald-50 border-emerald-300 text-emerald-950'
                            }`}>
                              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold">
                                <span className="flex items-center gap-1.5">
                                  <Loader2 size={14} className="animate-spin text-emerald-500" />
                                  Submitting Solution &amp; Auto-Grading via SaRu AI...
                                </span>
                                <span className="text-[10px] font-semibold opacity-85">
                                  Please wait — do not close this tab
                                </span>
                              </div>
                              <div className="space-y-1 text-[11px]">
                                {submitProgress.step === 'queueing' ? (
                                  <div className="flex items-center gap-2 font-semibold">
                                    <Loader2 size={12} className="animate-spin text-emerald-500 shrink-0" />
                                    <span>
                                      Locking submission &amp; queuing {submitProgress.totalCount} test cases for SaRu IDE background grading...
                                    </span>
                                  </div>
                                ) : (
                                  <>
                                    <div className="flex items-center gap-2">
                                      {submitProgress.step === 'testing' ? (
                                        <Loader2 size={12} className="animate-spin text-[#007acc] shrink-0" />
                                      ) : (
                                        <CheckCircle2 size={12} className="text-emerald-500 shrink-0" />
                                      )}
                                      <span className={submitProgress.step === 'testing' ? 'font-semibold' : 'opacity-90'}>
                                        {submitProgress.step === 'testing'
                                          ? `Step 1/2: Evaluating ${submitProgress.totalCount} test cases live on server (watch progress below)...`
                                          : `Step 1/2: Verified ${submitProgress.passedCount ?? submitProgress.totalCount}/${submitProgress.totalCount} test cases${submitProgress.usedCachedRun ? ' (fast-reused from recent Run)' : ''}`}
                                      </span>
                                    </div>
                                    <div className="flex items-center gap-2">
                                      {submitProgress.step === 'grading' ? (
                                        <Loader2 size={12} className="animate-spin text-emerald-500 shrink-0" />
                                      ) : (
                                        <Clock size={12} className={`${ui.muted} shrink-0`} />
                                      )}
                                      <span className={submitProgress.step === 'grading' ? 'font-semibold' : ui.muted}>
                                        Step 2/2: Calculating Time/Space Complexity, saving grade &amp; crediting Coins/XP...
                                      </span>
                                    </div>
                                  </>
                                )}
                              </div>
                            </div>
                          )}

                          {isStreamingCases && (
                            <div className={`p-2.5 rounded-lg border space-y-1.5 ${
                              isDarkIde ? 'bg-[#252526] border-[#007acc]/50 text-[#e2e8f0]' : 'bg-sky-50 border-sky-200 text-slate-800'
                            }`}>
                              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold">
                                <span className="flex items-center gap-1.5">
                                  <Loader2 size={13} className="animate-spin text-[#007acc]" />
                                  {runProgress.phase === 'queued'
                                    ? `Queued (#${runProgress.queuePosition || 1}) — waiting for available compiler slot...`
                                    : runProgress.phase === 'compiling'
                                      ? `Compiling Java 21 workspace & preparing ${runProgress.totalCount} test cases...`
                                      : `Running Test Case ${runProgress.activeCaseIndex || runProgress.completedCount} of ${runProgress.totalCount}...`}
                                </span>
                                <span className="font-mono text-[10.5px]">
                                  {runProgress.completedCount}/{runProgress.totalCount} done •{' '}
                                  <span className="text-emerald-500 font-bold">{runProgress.passedCount} passed</span>
                                  {runProgress.failedCount > 0 && (
                                    <> • <span className="text-rose-500 font-bold">{runProgress.failedCount} failed</span></>
                                  )}
                                </span>
                              </div>
                              <div className={`w-full h-1.5 rounded-full overflow-hidden ${isDarkIde ? 'bg-[#1e1e1e]' : 'bg-sky-100'}`}>
                                <div
                                  className={`h-full transition-all duration-200 ${runProgress.failedCount > 0 ? 'bg-amber-500' : 'bg-[#007acc]'}`}
                                  style={{ width: `${Math.min(100, Math.round(((runProgress.completedCount || 0) / Math.max(1, runProgress.totalCount || 1)) * 100))}%` }}
                                />
                              </div>
                            </div>
                          )}

                          {hiddenResults.length > 0 && !isStreamingCases && (
                            <div className={`flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg border ${
                              hiddenFailedCount === 0
                                ? (isDarkIde ? 'bg-emerald-950/30 border-emerald-500/35 text-emerald-300' : 'bg-emerald-50 border-emerald-200 text-emerald-800')
                                : (isDarkIde ? 'bg-amber-950/30 border-amber-500/35 text-amber-200' : 'bg-amber-50 border-amber-200 text-amber-900')
                            }`}>
                              <span className="font-semibold text-[11px] flex items-center gap-1.5">
                                {hiddenFailedCount === 0
                                  ? <CheckCircle2 size={13} className="text-emerald-500" />
                                  : <XCircle size={13} className="text-rose-500" />}
                                Hidden Test Cases Results
                              </span>
                              <div className="flex items-center gap-2 font-mono text-[11px] font-bold">
                                <span className="text-emerald-500">{hiddenPassedCount} Passed</span>
                                <span className="opacity-40">•</span>
                                <span className={hiddenFailedCount > 0 ? 'text-rose-500' : ui.muted}>
                                  {hiddenFailedCount} Failed
                                </span>
                              </div>
                            </div>
                          )}

                          <div className="flex flex-wrap items-center gap-2">
                            {labeledCases.map(({ idx, label }) => {
                              const caseResult = activeResults[idx];
                              const passed = caseResult?.passed;
                              const hasRun = Boolean(caseResult);
                              const isCaseActive = isStreamingCases && runProgress?.activeCaseIndex === idx + 1 && !hasRun;
                              const isCaseQueued = isStreamingCases && !hasRun && !isCaseActive;
                              return (
                                <button
                                  key={idx}
                                  type="button"
                                  onClick={() => setSelectedCaseIdx(idx)}
                                  className={`px-3 py-1 rounded-md font-mono text-[11px] font-semibold flex items-center gap-1.5 border cursor-pointer ${
                                    selectedCaseIdx === idx
                                      ? ui.activeItem
                                      : ui.card
                                  }`}
                                >
                                  {hasRun && (passed ? <CheckCircle2 size={12} className="text-emerald-500" /> : <XCircle size={12} className="text-rose-500" />)}
                                  {isCaseActive && <Loader2 size={11} className="animate-spin text-[#007acc]" />}
                                  {isCaseQueued && <Clock size={11} className={ui.muted} />}
                                  {label}
                                  {hasRun && caseResult?.runtimeMs !== undefined && (
                                    <span className={`text-[10px] ${ui.muted}`}>({caseResult.runtimeMs}ms)</span>
                                  )}
                                </button>
                              );
                            })}
                            {hiddenCount > 0 && hiddenResults.length === 0 && !isStreamingCases && (
                              <span className={`text-[11px] ml-auto ${ui.muted}`}>
                                +{hiddenCount} hidden test cases evaluated upon submission
                              </span>
                            )}
                          </div>

                          {isSelectedHidden && !isLockedSubmitted ? (
                            <div className={`p-3 rounded-lg border space-y-2 ${ui.card}`}>
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                  <span className={`text-xs font-bold font-mono ${ui.heading}`}>
                                    {selectedLabeled?.label || `Hidden Case ${selectedCaseIdx + 1}`}
                                  </span>
                                  <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                    currentCaseResult.passed
                                      ? 'bg-emerald-500/15 text-emerald-500 border border-emerald-500/30'
                                      : 'bg-rose-500/15 text-rose-500 border border-rose-500/30'
                                  }`}>
                                    {currentCaseResult.passed ? 'Passed' : 'Failed'} ({currentCaseResult.status})
                                  </span>
                                </div>
                                <span className={`text-[11px] font-mono ${ui.muted}`}>
                                  Runtime: {currentCaseResult.runtimeMs ?? 0}ms
                                </span>
                              </div>
                              <p className={`text-[11px] ${ui.muted}`}>
                                Hidden test case inputs and expected outputs stay locked while running — submit your solution to inspect what is inside each hidden test case.
                              </p>
                              {currentCaseResult.stderr && (
                                <pre className="p-2 rounded border border-rose-500/30 bg-rose-950/20 text-rose-400 font-mono text-[11px] whitespace-pre-wrap">
                                  {currentCaseResult.stderr}
                                </pre>
                              )}
                            </div>
                          ) : (currentCaseResult || currentSample) && (
                            <div className="space-y-2">
                              {isSelectedHidden && isLockedSubmitted && (
                                <div className="flex items-center justify-between text-[11px]">
                                  <span className={`font-mono font-bold ${ui.heading}`}>
                                    {selectedLabeled?.label || `Hidden Case ${selectedCaseIdx + 1}`} — Unlocked After Submission
                                  </span>
                                  <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                    currentCaseResult.passed
                                      ? 'bg-emerald-500/15 text-emerald-500 border border-emerald-500/30'
                                      : 'bg-rose-500/15 text-rose-500 border border-rose-500/30'
                                  }`}>
                                    {currentCaseResult.passed ? 'Passed' : 'Failed'} • {currentCaseResult.runtimeMs ?? 0}ms
                                  </span>
                                </div>
                              )}
                              <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 font-mono text-[11px]">
                                <div className={`p-2.5 rounded-lg border ${ui.card}`}>
                                  <p className={`text-[10px] font-sans font-bold uppercase mb-1 ${ui.muted}`}>Input</p>
                                  <pre className={`whitespace-pre-wrap ${ui.bodyText}`}>
                                    {(currentCaseResult?.input ?? currentSample?.input) || '(empty)'}
                                  </pre>
                                </div>
                                <div className={`p-2.5 rounded-lg border ${ui.card}`}>
                                  <p className={`text-[10px] font-sans font-bold uppercase mb-1 ${ui.muted}`}>Expected Output</p>
                                  <pre className={`whitespace-pre-wrap ${isDarkIde ? 'text-emerald-300' : 'text-emerald-700 font-semibold'}`}>
                                    {currentCaseResult?.expectedOutput ?? currentSample?.expectedOutput ?? ''}
                                  </pre>
                                </div>
                                <div className={`p-2.5 rounded-lg border ${ui.card}`}>
                                  <p className={`text-[10px] font-sans font-bold uppercase mb-1 ${ui.muted}`}>
                                    Your Output {currentCaseResult ? `(${currentCaseResult.status})` : ''}
                                  </p>
                                  {currentCaseResult?.stderr ? (
                                    <pre className="text-rose-500 whitespace-pre-wrap">{currentCaseResult.stderr}</pre>
                                  ) : (
                                    <div className="space-y-1.5">
                                      <pre className={`${
                                        currentCaseResult?.passed
                                          ? (isDarkIde ? 'text-emerald-300' : 'text-emerald-700 font-semibold')
                                          : (isDarkIde ? 'text-amber-300' : 'text-amber-700')
                                      } whitespace-pre-wrap`}>
                                        {currentCaseResult
                                          ? (currentCaseResult.actualOutput || (isSelectedHidden && isLockedSubmitted && currentCaseResult.passed ? currentCaseResult.expectedOutput || '(matched)' : '(no output)'))
                                          : 'Click "Run Tests" to execute'}
                                      </pre>
                                      {currentCaseResult && !currentCaseResult.actualOutput && !(isSelectedHidden && isLockedSubmitted && currentCaseResult.passed) && !/System\.out\.print/.test(activeFile?.content || '') && (
                                        <p className={`font-sans text-[10.5px] leading-snug p-1.5 rounded border ${
                                          isDarkIde ? 'bg-amber-950/40 border-amber-500/30 text-amber-200' : 'bg-amber-50 border-amber-200 text-amber-800'
                                        }`}>
                                          Nothing was printed. Call <code className="font-mono font-semibold">System.out.println(ans);</code> in <code className="font-mono">main()</code> — returning a value does not print output.
                                        </p>
                                      )}
                                    </div>
                                  )}
                                </div>
                              </div>
                            </div>
                          )}
                        </>
                      );
                    })()
                  )}
                </div>
              )}

              {bottomTab === 'terminal' && (
                <div className="h-full flex flex-col gap-2 font-mono text-[11px]">
                  {showStdinBox && (
                    <div className={`flex items-start gap-2 border rounded-md p-2 shrink-0 ${ui.card}`}>
                      <span className="text-[10px] font-bold text-[#007acc] uppercase pt-1">STDIN:</span>
                      <textarea
                        rows={2}
                        value={terminalStdin}
                        onChange={(e) => setTerminalStdin(e.target.value)}
                        placeholder="Enter program STDIN lines here before running..."
                        className={`flex-1 rounded p-1.5 text-[11px] focus:outline-none resize-none ${ui.preBox} ${ui.heading}`}
                      />
                    </div>
                  )}

                  <div className={`flex-1 overflow-y-auto rounded-lg border p-2.5 space-y-1 ${ui.termCanvas}`}>
                    {terminalHistory.map((item, i) => (
                      <pre
                        key={i}
                        className={`whitespace-pre-wrap break-words ${
                          item.type === 'cmd'
                            ? 'text-[#007acc] font-bold'
                            : item.type === 'stderr'
                              ? 'text-rose-500'
                              : item.type === 'info'
                                ? ui.muted
                                : (isDarkIde ? 'text-emerald-300' : 'text-emerald-700')
                        }`}
                      >
                        {item.text}
                      </pre>
                    ))}
                    <div ref={termEndRef} />
                  </div>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleExecuteTerminal();
                    }}
                    className={`flex items-center gap-2 border rounded-md px-2.5 py-1.5 shrink-0 ${ui.inputBox}`}
                  >
                    <span className="text-emerald-500 font-bold select-none">student@srsms:~/workspace$</span>
                    <input
                      type="text"
                      value={terminalCmd}
                      onChange={(e) => setTerminalCmd(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'ArrowUp' && cmdHistory.length > 0) {
                          e.preventDefault();
                          const nextIdx = Math.min(cmdHistory.length - 1, cmdHistIdx + 1);
                          setCmdHistIdx(nextIdx);
                          setTerminalCmd(cmdHistory[nextIdx] || '');
                        } else if (e.key === 'ArrowDown') {
                          e.preventDefault();
                          const nextIdx = Math.max(-1, cmdHistIdx - 1);
                          setCmdHistIdx(nextIdx);
                          setTerminalCmd(nextIdx === -1 ? '' : cmdHistory[nextIdx]);
                        }
                      }}
                      placeholder={`Type command (e.g. run, ls, javac ${activeFile.filename}, java Main) and press Enter...`}
                      className={`flex-1 bg-transparent focus:outline-none ${ui.heading}`}
                    />
                    {terminalBusy && <Loader2 size={13} className="animate-spin text-[#007acc]" />}
                  </form>
                </div>
              )}

              {bottomTab === 'saru' && (
                <div>
                  {!saruAnalysis ? (
                    <div className={`p-4 rounded-lg border flex items-center gap-3 ${ui.saruBox} ${ui.muted}`}>
                      <SaruAiAvatar size={28} />
                      <div>
                        <p className={`font-bold ${ui.heading}`}>SaRu AI Complexity &amp; Approach Coach</p>
                        <p className="text-[11px]">Run your code or execute a terminal run to compute live Time Complexity, Space Complexity, and Mentor optimal approach hints.</p>
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
                      <div className={`p-3 rounded-lg border space-y-1 ${ui.card}`}>
                        <div className="flex items-center justify-between">
                          <span className={`text-[10px] font-bold uppercase ${ui.muted}`}>Time Complexity</span>
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            saruAnalysis.meetsExpectedTC ? 'bg-emerald-500/15 text-emerald-500' : 'bg-amber-500/15 text-amber-500'
                          }`}>
                            {saruAnalysis.meetsExpectedTC ? 'Matches Target' : `Target: ${saruAnalysis.expectedTimeComplexity}`}
                          </span>
                        </div>
                        <p className="text-xl font-bold font-mono text-[#007acc]">{saruAnalysis.timeComplexity}</p>
                        <p className={`text-[11px] ${ui.muted}`}>{saruAnalysis.timeExplanation}</p>
                      </div>

                      <div className={`p-3 rounded-lg border space-y-1 ${ui.card}`}>
                        <div className="flex items-center justify-between">
                          <span className={`text-[10px] font-bold uppercase ${ui.muted}`}>Space Complexity</span>
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            saruAnalysis.meetsExpectedSC ? 'bg-emerald-500/15 text-emerald-500' : 'bg-amber-500/15 text-amber-500'
                          }`}>
                            {saruAnalysis.meetsExpectedSC ? 'Matches Target' : `Target: ${saruAnalysis.expectedSpaceComplexity}`}
                          </span>
                        </div>
                        <p className="text-xl font-bold font-mono text-violet-500">{saruAnalysis.spaceComplexity}</p>
                        <p className={`text-[11px] ${ui.muted}`}>{saruAnalysis.spaceExplanation}</p>
                      </div>

                      <div className={`p-3 rounded-lg border space-y-1.5 ${
                        isDarkIde ? 'bg-[#1a2234] border-[#2f4570]' : 'bg-sky-50 border-sky-200'
                      }`}>
                        <p className="text-[10px] font-bold uppercase text-[#007acc] flex items-center gap-1.5">
                          <Sparkles size={12} /> SaRu AI • Mentor Optimal Coaching
                        </p>
                        <p className={`text-xs leading-relaxed ${ui.bodyText}`}>{saruAnalysis.recommendation}</p>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* SaRu IDE Status Bar */}
          <footer className="h-6 bg-[#007acc] text-white px-3 flex items-center justify-between text-[11px] font-medium shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <span className="inline-flex items-center gap-1 font-semibold">
                <TerminalSquare size={12} /> SaRu IDE
              </span>
              <span className="opacity-85 hidden sm:inline">Java 21 (JDK 21)</span>
              <span className="opacity-85 truncate hidden md:inline">{activeFile.filename}</span>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <span className="opacity-90 hidden sm:inline">UTF-8 • Spaces: 4</span>
              <span className="opacity-90">{isDarkIde ? 'Dark+ Theme' : 'Light+ Theme'}</span>
              <span className="font-semibold">Emmet: Tab</span>
            </div>
          </footer>
        </section>
      </div>
      <DoubleCoinsCelebration
        celebration={doubleCoinsFx}
        onClose={() => doubleCoinsResolveRef.current?.()}
      />
    </div>
  );
};

export default StudentCodingIDE;
