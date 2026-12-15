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
  Edit3
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import SaruAiAvatar from '../../components/SaruAiAvatar';
import GoldCoinIcon from '../../components/GoldCoinIcon';
import { sanitizeTaskHtml } from '../../utils/taskFormatter';

const LANG_OPTIONS = [
  { id: 'python', label: 'Python 3', monacoLang: 'python', ext: 'py', defaultFile: 'main.py' },
  { id: 'cpp', label: 'C++ 17 (STL)', monacoLang: 'cpp', ext: 'cpp', defaultFile: 'main.cpp' },
  { id: 'java', label: 'Java 21', monacoLang: 'java', ext: 'java', defaultFile: 'Main.java' },
  { id: 'c', label: 'C (GCC)', monacoLang: 'c', ext: 'c', defaultFile: 'main.c' },
  { id: 'javascript', label: 'JavaScript (Node)', monacoLang: 'javascript', ext: 'js', defaultFile: 'main.js' }
];

const DEFAULT_TEMPLATES = {
  python: 'import sys\n\ndef solve():\n    data = sys.stdin.read().strip().split()\n    # Write your code here (type directly — copy/paste is disabled)\n    \nif __name__ == "__main__":\n    solve()\n',
  cpp: '#include <bits/stdc++.h>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n    // Write your code here\n    return 0;\n}\n',
  java: 'import java.util.*;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        // Write your code here\n    }\n}\n',
  c: '#include <stdio.h>\n#include <stdlib.h>\n#include <string.h>\n\nint main() {\n    // Write your code here\n    return 0;\n}\n',
  javascript: 'const fs = require("fs");\n\nfunction solve() {\n  const input = fs.readFileSync(0, "utf8").trim();\n  // Write your code here\n}\n\nsolve();\n'
};

const detectMonacoLanguage = (filename = '') => {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.py')) return 'python';
  if (lower.endsWith('.cpp') || lower.endsWith('.cc') || lower.endsWith('.hpp') || lower.endsWith('.h')) return 'cpp';
  if (lower.endsWith('.c')) return 'c';
  if (lower.endsWith('.java')) return 'java';
  if (lower.endsWith('.js')) return 'javascript';
  if (lower.endsWith('.json')) return 'json';
  return 'plaintext';
};

const StudentCodingIDE = () => {
  const { taskId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();

  const [loading, setLoading] = useState(true);
  const [task, setTask] = useState(null);
  const [existingSubmission, setExistingSubmission] = useState(null);
  const [existingGrade, setExistingGrade] = useState(null);

  // IDE Workspace State
  const [language, setLanguage] = useState('python');
  const [files, setFiles] = useState([{ filename: 'main.py', content: DEFAULT_TEMPLATES.python }]);
  const [activeFilename, setActiveFilename] = useState('main.py');
  const [creatingFile, setCreatingFile] = useState(false);
  const [newFilename, setNewFilename] = useState('');
  const [leftTab, setLeftTab] = useState('problem'); // 'problem' | 'explorer'
  const [bottomTab, setBottomTab] = useState('testcases'); // 'testcases' | 'terminal' | 'saru'

  // Anti-Copy-Paste & Telemetry
  const [pasteAlert, setPasteAlert] = useState('');
  const [keystrokeCount, setKeystrokeCount] = useState(0);
  const [pasteBlockedCount, setPasteBlockedCount] = useState(0);
  const [runCount, setRunCount] = useState(0);
  const editorRef = useRef(null);
  const skipPasteDetectionRef = useRef(false);

  // Execution, Test Cases & SaRu AI State
  const [runningTests, setRunningTests] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [execReport, setExecReport] = useState(null);
  const [selectedCaseIdx, setSelectedCaseIdx] = useState(0);
  const [saruAnalysis, setSaruAnalysis] = useState(null);

  // Inbuilt Terminal State
  const [terminalCmd, setTerminalCmd] = useState('');
  const [terminalStdin, setTerminalStdin] = useState('');
  const [showStdinBox, setShowStdinBox] = useState(false);
  const [terminalBusy, setTerminalBusy] = useState(false);
  const [terminalHistory, setTerminalHistory] = useState([
    { type: 'info', text: 'SRSMS Sandboxed VS Code Terminal ready. Type "help", "ls", "run", or language commands (python3 / g++ / javac / node).' }
  ]);
  const [cmdHistory, setCmdHistory] = useState([]);
  const [cmdHistIdx, setCmdHistIdx] = useState(-1);
  const termEndRef = useRef(null);

  const storageKey = `srsms_ide_${user?._id || 'user'}_${taskId}`;
  const isLockedSubmitted = existingSubmission && existingSubmission.status !== 'resubmit';

  const triggerPasteWarning = useCallback((reason = 'Copy/Paste & Drop are disabled inside the Coding IDE — type everything yourself.') => {
    setPasteBlockedCount((c) => c + 1);
    setPasteAlert(reason);
    setTimeout(() => setPasteAlert(''), 3200);
  }, []);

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
            const submittedFiles = detailRes.data?.codingResult?.files;
            if (Array.isArray(submittedFiles) && submittedFiles.length > 0) {
              skipPasteDetectionRef.current = true;
              setFiles(submittedFiles);
              setActiveFilename(detailRes.data.codingResult.entryFile || submittedFiles[0].filename);
              setLanguage(detailRes.data.codingResult.language || 'python');
              if (detailRes.data.codingResult.saruComplexity) {
                setSaruAnalysis(detailRes.data.codingResult.saruComplexity);
              }
              return;
            }
          } catch {
            setExistingSubmission(mySub);
          }
        }

        const spec = t?.codingSpec || {};
        const defLang = spec.defaultLanguage || (spec.allowedLanguages?.[0]) || 'python';
        const starter = Array.isArray(spec.starterFiles) && spec.starterFiles.length > 0
          ? spec.starterFiles.map((f) => ({ filename: f.filename, content: f.content || '' }))
          : [{
              filename: LANG_OPTIONS.find((l) => l.id === defLang)?.defaultFile || 'main.py',
              content: DEFAULT_TEMPLATES[defLang] || DEFAULT_TEMPLATES.python
            }];

        // Restore local draft if any
        try {
          const savedRaw = localStorage.getItem(storageKey);
          if (savedRaw) {
            const saved = JSON.parse(savedRaw);
            if (Array.isArray(saved.files) && saved.files.length > 0) {
              skipPasteDetectionRef.current = true;
              setFiles(saved.files);
              setActiveFilename(saved.activeFilename || saved.files[0].filename);
              setLanguage(saved.language || defLang);
              setKeystrokeCount(Number(saved.keystrokeCount) || 0);
              if (saved.customSampleStdin !== undefined) setTerminalStdin(saved.customSampleStdin);
              return;
            }
          }
        } catch { /* ignore storage error */ }

        skipPasteDetectionRef.current = true;
        setLanguage(defLang);
        setFiles(starter);
        setActiveFilename(starter[0].filename);
        if (spec.testCases?.[0]?.input) {
          setTerminalStdin(spec.testCases[0].input);
        }
      } catch (err) {
        Swal.fire('Unable to Open Coding IDE', err.response?.data?.message || 'Task unavailable.', 'error');
        navigate('/student/tasks');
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

  const activeFile = useMemo(
    () => files.find((f) => f.filename === activeFilename) || files[0] || { filename: 'main.py', content: '' },
    [files, activeFilename]
  );

  const allowedLanguageOpts = useMemo(() => {
    const allowed = task?.codingSpec?.allowedLanguages;
    if (!Array.isArray(allowed) || allowed.length === 0) return LANG_OPTIONS;
    const filtered = LANG_OPTIONS.filter((l) => allowed.includes(l.id));
    return filtered.length > 0 ? filtered : LANG_OPTIONS;
  }, [task]);

  const handleLanguageChange = (nextLang) => {
    if (isLockedSubmitted) return;
    setLanguage(nextLang);
    const meta = LANG_OPTIONS.find((l) => l.id === nextLang);
    if (!meta) return;
    const hasLangFile = files.find((f) => f.filename.endsWith(`.${meta.ext}`));
    if (hasLangFile) {
      setActiveFilename(hasLangFile.filename);
    } else {
      skipPasteDetectionRef.current = true;
      const newFile = { filename: meta.defaultFile, content: DEFAULT_TEMPLATES[nextLang] || '' };
      setFiles((prev) => [...prev, newFile]);
      setActiveFilename(newFile.filename);
      setTimeout(() => { skipPasteDetectionRef.current = false; }, 100);
    }
  };

  const handleCreateFile = (e) => {
    e.preventDefault();
    const raw = newFilename.trim().replace(/[^a-zA-Z0-9._-]/g, '');
    if (!raw || raw.length > 60) {
      return Swal.fire('Invalid Filename', 'Use letters, numbers, ".", "_", or "-".', 'warning');
    }
    if (files.some((f) => f.filename.toLowerCase() === raw.toLowerCase())) {
      return Swal.fire('Duplicate File', `A file named "${raw}" already exists.`, 'warning');
    }
    skipPasteDetectionRef.current = true;
    setFiles((prev) => [...prev, { filename: raw, content: '' }]);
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
      title: 'Reset to Starter Template?',
      text: 'This replaces your current active file content with the default template.',
      showCancelButton: true,
      confirmButtonText: 'Reset File'
    });
    if (!res.isConfirmed) return;
    const content = DEFAULT_TEMPLATES[language] || '';
    skipPasteDetectionRef.current = true;
    setFiles((prev) => prev.map((f) => (f.filename === activeFile.filename ? { ...f, content } : f)));
    setTimeout(() => { skipPasteDetectionRef.current = false; }, 100);
  };

  const handleEditorMount = (editor, monaco) => {
    editorRef.current = editor;

    // Block Ctrl/Cmd + V, Ctrl/Cmd + C, Ctrl/Cmd + X, Shift + Insert inside Monaco
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyV, () => {
      triggerPasteWarning('Paste (Ctrl/Cmd+V) is disabled in SRSMS Coding IDE.');
    });
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyC, () => {
      triggerPasteWarning('Copy (Ctrl/Cmd+C) is disabled in SRSMS Coding IDE.');
    });
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyX, () => {
      triggerPasteWarning('Cut (Ctrl/Cmd+X) is disabled in SRSMS Coding IDE.');
    });
    editor.addCommand(monaco.KeyMod.Shift | monaco.KeyCode.Insert, () => {
      triggerPasteWarning('Paste shortcut is disabled in SRSMS Coding IDE.');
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

  const handleRunTests = async () => {
    try {
      setRunningTests(true);
      setBottomTab('testcases');
      setRunCount((r) => r + 1);
      const { data } = await axios.post('/code/run', {
        taskId,
        files,
        language,
        entryFile: activeFile.filename,
        mode: 'sample'
      });
      setExecReport(data);
      setSelectedCaseIdx(0);
      if (data.saruComplexity) setSaruAnalysis(data.saruComplexity);
    } catch (err) {
      Swal.fire('Run Error', err.response?.data?.message || 'Unable to execute code.', 'error');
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
      setTerminalBusy(true);
      setBottomTab('terminal');
      setRunCount((r) => r + 1);
      const { data } = await axios.post('/code/terminal', {
        taskId,
        files,
        language,
        entryFile: activeFile.filename,
        command: cmdToRun,
        stdin: terminalStdin
      });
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
      setTerminalHistory((prev) => [...prev, { type: 'stderr', text: err.response?.data?.message || 'Terminal command failed.' }]);
    } finally {
      setTerminalBusy(false);
    }
  };

  const handleSubmitSolution = async () => {
    if (isLockedSubmitted || submitting) return;
    const confirm = await Swal.fire({
      icon: 'question',
      title: 'Submit & Auto-Grade via SaRu AI?',
      html: `<div class="text-left text-xs space-y-1.5">
        <p>Your code will be compiled and tested against <b>all Sample &amp; Hidden Test Cases</b> on the server.</p>
        <p><b>SaRu AI</b> will automatically calculate your Time &amp; Space Complexity and award marks proportionally to passed test cases (minus any late penalty).</p>
      </div>`,
      showCancelButton: true,
      confirmButtonText: 'Run All Tests & Submit',
      confirmButtonColor: '#10b981'
    });
    if (!confirm.isConfirmed) return;

    try {
      setSubmitting(true);
      const { data } = await axios.post('/submissions/coding', {
        taskId,
        files,
        language,
        entryFile: activeFile.filename,
        antiCheat: { keystrokeCount, pasteBlockedCount, runCount }
      });

      try { localStorage.removeItem(storageKey); } catch { /* ignore storage error */ }
      setExistingSubmission(data.submission);
      setExistingGrade(data.grade);
      if (data.execRes) setExecReport(data.execRes);
      if (data.saruComplexity) setSaruAnalysis(data.saruComplexity);
      setBottomTab('saru');

      await Swal.fire({
        icon: data.autoGrade?.passedCount === data.autoGrade?.totalCount ? 'success' : 'info',
        title: `SaRu AI Auto-Graded: ${data.autoGrade?.finalMarks} / ${data.autoGrade?.maxMarks} Marks`,
        html: `<div class="text-left text-xs space-y-1.5">
          <p><b>Test Cases Passed:</b> ${data.autoGrade?.passedCount} / ${data.autoGrade?.totalCount} (${data.autoGrade?.passPercent}%)</p>
          <p><b>Estimated Complexity:</b> TC ${data.saruComplexity?.timeComplexity} • SC ${data.saruComplexity?.spaceComplexity}</p>
          <p><b>Rewards Earned:</b> +${data.coinsAwarded || 0} Coins &amp; +${data.xpAwarded || 0} XP</p>
        </div>`
      });
    } catch (err) {
      if (err.response?.data?.compileError) {
        setExecReport({ compiled: false, compileError: err.response.data.compileError, results: [] });
        setBottomTab('testcases');
      }
      Swal.fire('Submission Blocked', err.response?.data?.message || 'Unable to submit solution.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0f111a] flex flex-col items-center justify-center text-slate-300 gap-3">
        <Loader2 size={32} className="animate-spin text-indigo-400" />
        <p className="text-sm font-bold">Booting SRSMS Integrated Coding IDE...</p>
      </div>
    );
  }

  const codingSpec = task?.codingSpec || {};
  const sampleCases = Array.isArray(codingSpec.testCases) ? codingSpec.testCases : [];
  const hiddenCount = codingSpec.hiddenCount || 0;
  const activeResults = execReport?.results || [];
  const currentCaseResult = activeResults[selectedCaseIdx] || null;
  const currentSample = sampleCases[selectedCaseIdx] || null;

  return (
    <div
      className="h-screen w-screen overflow-hidden flex flex-col bg-[#0d1017] text-slate-200 select-none"
      onCopyCapture={(e) => {
        if (!isLockedSubmitted) {
          e.preventDefault();
          e.stopPropagation();
          triggerPasteWarning('Copying inside the Coding IDE is disabled.');
        }
      }}
      onPasteCapture={(e) => {
        if (!isLockedSubmitted) {
          e.preventDefault();
          e.stopPropagation();
          triggerPasteWarning('Pasting into the Coding IDE is disabled — type everything yourself.');
        }
      }}
      onCutCapture={(e) => {
        if (!isLockedSubmitted) {
          e.preventDefault();
          e.stopPropagation();
          triggerPasteWarning('Cut is disabled inside the Coding IDE.');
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
      {/* Anti-Paste Live Toast */}
      {pasteAlert && (
        <div className="fixed top-14 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-xl bg-rose-600/95 text-white text-xs font-extrabold shadow-2xl border border-rose-400 flex items-center gap-2 animate-bounce">
          <ShieldAlert size={15} />
          <span>{pasteAlert}</span>
        </div>
      )}

      {/* VS Code Top Title Bar */}
      <header className="h-12 bg-[#161b26] border-b border-slate-800 px-3 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            onClick={() => navigate(location.state?.from || '/student/tasks')}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 transition-colors cursor-pointer shrink-0"
          >
            <ArrowLeft size={14} /> Tasks
          </button>
          <div className="flex items-center gap-2 min-w-0">
            <FileCode2 size={17} className="text-indigo-400 shrink-0" />
            <h1 className="text-sm font-extrabold text-white truncate">{task?.title}</h1>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
              codingSpec.difficulty === 'Hard'
                ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                : codingSpec.difficulty === 'Easy'
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                  : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
            }`}>
              {codingSpec.difficulty || 'Medium'}
            </span>
          </div>
          <div className="hidden lg:flex items-center gap-1.5 text-[10px] font-mono">
            <span className="px-2 py-0.5 rounded bg-slate-800 text-cyan-300 border border-slate-700">
              Target TC: {codingSpec.expectedTimeComplexity || 'O(N)'}
            </span>
            <span className="px-2 py-0.5 rounded bg-slate-800 text-violet-300 border border-slate-700">
              Target SC: {codingSpec.expectedSpaceComplexity || 'O(1)'}
            </span>
            <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30">
              Max {task?.maxMarks || 10} Marks
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-800 text-[10px] font-mono text-slate-400">
            <Lock size={11} className="text-rose-400" />
            <span>No Copy/Paste</span>
            <span className="text-slate-600">|</span>
            <span className="text-emerald-400">{keystrokeCount} keys</span>
          </div>

          <select
            value={language}
            disabled={isLockedSubmitted}
            onChange={(e) => handleLanguageChange(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-xs font-bold text-white cursor-pointer disabled:opacity-60"
          >
            {allowedLanguageOpts.map((l) => (
              <option key={l.id} value={l.id}>{l.label}</option>
            ))}
          </select>

          <button
            onClick={handleRunTests}
            disabled={runningTests || submitting}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-extrabold transition-colors disabled:opacity-50 cursor-pointer"
          >
            {runningTests ? <Loader2 size={13} className="animate-spin" /> : <Play size={13} />}
            Run Tests
          </button>

          {!isLockedSubmitted ? (
            <button
              onClick={handleSubmitSolution}
              disabled={submitting || runningTests}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black shadow-lg shadow-emerald-600/20 transition-colors disabled:opacity-50 cursor-pointer"
            >
              {submitting ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
              {submitting ? 'Auto-Grading...' : 'Submit & Auto-Grade'}
            </button>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-xs font-black">
              <Award size={14} />
              Graded: {existingGrade?.marksObtained ?? 0}/{task?.maxMarks || 10}
            </span>
          )}
        </div>
      </header>

      {/* Graded Banner when Submitted */}
      {isLockedSubmitted && existingGrade && (
        <div className="px-4 py-2 bg-gradient-to-r from-emerald-950/90 via-slate-900 to-indigo-950/90 border-b border-emerald-500/30 flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
          <div className="flex items-center gap-2.5 flex-wrap">
            <SaruAiAvatar size={20} />
            <span className="font-black text-emerald-300">
              SaRu AI Auto-Grade: {existingGrade.marksObtained} / {task?.maxMarks || 10} Marks
            </span>
            <span className="text-slate-300">
              Passed {existingSubmission.codingResult?.passedTestCases || 0} / {existingSubmission.codingResult?.totalTestCases || 0} Test Cases
            </span>
            {existingSubmission.coinsAwarded > 0 && (
              <span className="inline-flex items-center gap-1 text-amber-300 font-bold">
                +{existingSubmission.coinsAwarded} <GoldCoinIcon size={12} /> • +{existingSubmission.xpAwarded || 0} XP
              </span>
            )}
          </div>
          <span className="text-[11px] text-slate-400 truncate max-w-xl" title={existingGrade.feedback}>
            {existingGrade.feedback?.split('\n')[0]}
          </span>
        </div>
      )}

      {/* Main Split Workspace */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Left Pane: Problem Description & VS Code File Explorer */}
        <aside className="w-[340px] lg:w-[380px] shrink-0 bg-[#11151f] border-r border-slate-800 flex flex-col min-h-0">
          <div className="flex border-b border-slate-800 bg-[#151a26] shrink-0">
            <button
              onClick={() => setLeftTab('problem')}
              className={`flex-1 py-2 text-xs font-extrabold flex items-center justify-center gap-1.5 border-b-2 transition-colors cursor-pointer ${
                leftTab === 'problem'
                  ? 'border-indigo-400 text-white bg-[#11151f]'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <BookOpen size={13} /> Problem
            </button>
            <button
              onClick={() => setLeftTab('explorer')}
              className={`flex-1 py-2 text-xs font-extrabold flex items-center justify-center gap-1.5 border-b-2 transition-colors cursor-pointer ${
                leftTab === 'explorer'
                  ? 'border-indigo-400 text-white bg-[#11151f]'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <FolderOpen size={13} /> Explorer ({files.length})
            </button>
          </div>

          {leftTab === 'problem' ? (
            <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs select-text">
              <div>
                <h2 className="text-base font-black text-white">{task?.title}</h2>
                {task?.dueDate && (
                  <p className="text-[11px] text-slate-400 mt-1 flex items-center gap-1">
                    <Clock size={12} className="text-indigo-400" />
                    Due: {new Date(task.dueDate).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
                  </p>
                )}
              </div>

              <div
                className="prose prose-invert prose-sm max-w-none text-slate-300 leading-relaxed"
                dangerouslySetInnerHTML={{ __html: sanitizeTaskHtml(task?.description || '<p>Solve the coding task below.</p>') }}
              />

              {codingSpec.constraints && (
                <div className="p-3 rounded-xl bg-slate-900/90 border border-slate-800 space-y-1">
                  <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">Constraints</p>
                  <pre className="font-mono text-[11px] text-amber-200 whitespace-pre-wrap">{codingSpec.constraints}</pre>
                </div>
              )}

              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] font-black uppercase tracking-wider text-slate-400">
                    Sample Test Cases ({sampleCases.length})
                  </p>
                  {hiddenCount > 0 && (
                    <span className="text-[10px] font-bold text-indigo-300 bg-indigo-500/15 px-2 py-0.5 rounded-full border border-indigo-500/30">
                      +{hiddenCount} Hidden Evaluation Cases
                    </span>
                  )}
                </div>
                {sampleCases.map((tc, i) => (
                  <div key={i} className="p-3 rounded-xl bg-slate-900/90 border border-slate-800 space-y-1.5 font-mono text-[11px]">
                    <p className="font-sans font-extrabold text-slate-300">Example {i + 1}</p>
                    <div>
                      <span className="text-slate-500">Input:</span>
                      <pre className="mt-0.5 p-1.5 rounded bg-black/40 text-slate-200 whitespace-pre-wrap">{tc.input || '(empty)'}</pre>
                    </div>
                    <div>
                      <span className="text-slate-500">Expected Output:</span>
                      <pre className="mt-0.5 p-1.5 rounded bg-black/40 text-emerald-300 whitespace-pre-wrap">{tc.expectedOutput}</pre>
                    </div>
                    {tc.explanation && <p className="font-sans text-slate-400 pt-1">{tc.explanation}</p>}
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              <div className="flex items-center justify-between px-1">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">WORKSPACE FILES</span>
                {!isLockedSubmitted && (
                  <button
                    type="button"
                    onClick={() => setCreatingFile((v) => !v)}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-indigo-600/20 hover:bg-indigo-600/40 text-indigo-300 text-[10px] font-bold cursor-pointer"
                  >
                    <Plus size={11} /> New File
                  </button>
                )}
              </div>

              {creatingFile && (
                <form onSubmit={handleCreateFile} className="flex gap-1.5 p-1.5 rounded-lg bg-slate-900 border border-indigo-500/40">
                  <input
                    type="text"
                    autoFocus
                    value={newFilename}
                    onChange={(e) => setNewFilename(e.target.value)}
                    placeholder="e.g. helper.py or utils.cpp"
                    className="flex-1 bg-transparent text-xs font-mono text-white focus:outline-none px-1"
                  />
                  <button type="submit" className="px-2 py-0.5 rounded bg-indigo-600 text-white text-[10px] font-bold cursor-pointer">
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
                      className={`group flex items-center justify-between px-2.5 py-2 rounded-lg text-xs font-mono cursor-pointer transition-colors ${
                        isActive
                          ? 'bg-indigo-600/25 text-white border border-indigo-500/40'
                          : 'text-slate-400 hover:bg-slate-800/70 hover:text-slate-200'
                      }`}
                    >
                      <span className="truncate flex items-center gap-2">
                        <FileCode2 size={13} className={isActive ? 'text-indigo-400' : 'text-slate-500'} />
                        {f.filename}
                      </span>
                      {!isLockedSubmitted && files.length > 1 && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteFile(f.filename);
                          }}
                          className="opacity-0 group-hover:opacity-100 text-slate-500 hover:text-rose-400 p-0.5 cursor-pointer"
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
                  className="w-full mt-4 py-2 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 text-[11px] font-bold text-slate-300 flex items-center justify-center gap-1.5 cursor-pointer"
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
          <div className="h-9 bg-[#151924] border-b border-slate-800 flex items-center justify-between px-2 shrink-0 overflow-x-auto">
            <div className="flex items-center gap-1">
              {files.map((f) => {
                const isActive = f.filename === activeFile.filename;
                return (
                  <button
                    key={f.filename}
                    onClick={() => setActiveFilename(f.filename)}
                    className={`px-3 py-1.5 text-xs font-mono flex items-center gap-1.5 border-t-2 transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-[#0d1017] text-white border-indigo-400 font-bold'
                        : 'text-slate-400 hover:text-slate-200 border-transparent'
                    }`}
                  >
                    <FileCode2 size={12} className={isActive ? 'text-indigo-400' : 'text-slate-500'} />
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
                  className="ml-1 p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
                  title="New workspace file"
                >
                  <Plus size={13} />
                </button>
              )}
            </div>
            <span className="text-[10px] font-mono text-slate-500 px-2 hidden sm:inline">
              UTF-8 • {detectMonacoLanguage(activeFile.filename).toUpperCase()} • Auto-Saved
            </span>
          </div>

          {/* Monaco Code Editor */}
          <div className="flex-1 min-h-0 relative">
            <Editor
              height="100%"
              theme="vs-dark"
              path={activeFile.filename}
              language={detectMonacoLanguage(activeFile.filename)}
              value={activeFile.content}
              onChange={handleEditorChange}
              onMount={handleEditorMount}
              options={{
                readOnly: isLockedSubmitted,
                fontSize: 14,
                minimap: { enabled: false },
                automaticLayout: true,
                scrollBeyondLastLine: false,
                wordWrap: 'on',
                tabSize: 4,
                contextmenu: false,
                dropIntoEditor: { enabled: false },
                quickSuggestions: true,
                suggestOnTriggerCharacters: true
              }}
            />
          </div>

          {/* Bottom VS Code Integrated Dock: Test Cases / Terminal / SaRu AI Complexity */}
          <div className="h-[250px] lg:h-[270px] bg-[#11151f] border-t border-slate-800 flex flex-col shrink-0">
            <div className="h-9 bg-[#151924] border-b border-slate-800 px-3 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-4">
                <button
                  onClick={() => setBottomTab('testcases')}
                  className={`py-2 text-xs font-extrabold border-b-2 flex items-center gap-1.5 cursor-pointer ${
                    bottomTab === 'testcases'
                      ? 'border-indigo-400 text-white'
                      : 'border-transparent text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <CheckCircle2 size={13} className="text-emerald-400" />
                  Test Cases
                  {execReport && execReport.compiled && (
                    <span className={`px-1.5 py-0.2 rounded text-[10px] font-black ${
                      execReport.passedCount === execReport.totalCount
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-rose-500/20 text-rose-300'
                    }`}>
                      {execReport.passedCount}/{execReport.totalCount}
                    </span>
                  )}
                </button>

                <button
                  onClick={() => setBottomTab('terminal')}
                  className={`py-2 text-xs font-extrabold border-b-2 flex items-center gap-1.5 cursor-pointer ${
                    bottomTab === 'terminal'
                      ? 'border-indigo-400 text-white'
                      : 'border-transparent text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <TerminalIcon size={13} className="text-cyan-400" />
                  Terminal
                </button>

                <button
                  onClick={() => setBottomTab('saru')}
                  className={`py-2 text-xs font-extrabold border-b-2 flex items-center gap-1.5 cursor-pointer ${
                    bottomTab === 'saru'
                      ? 'border-indigo-400 text-white'
                      : 'border-transparent text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <SaruAiAvatar size={15} />
                  SaRu AI Complexity
                  {saruAnalysis && (
                    <span className={`px-1.5 py-0.2 rounded text-[10px] font-mono font-bold ${
                      saruAnalysis.meetsExpectedTC && saruAnalysis.meetsExpectedSC
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-amber-500/20 text-amber-300'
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
                    className={`px-2 py-0.5 rounded text-[10px] font-bold border cursor-pointer ${
                      showStdinBox ? 'bg-indigo-600 text-white border-indigo-500' : 'bg-slate-800 text-slate-300 border-slate-700'
                    }`}
                  >
                    {showStdinBox ? 'Hide STDIN' : 'Custom STDIN'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExecuteTerminal('run')}
                    disabled={terminalBusy}
                    className="px-2.5 py-0.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-extrabold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    <Play size={10} /> Run
                  </button>
                  <button
                    type="button"
                    onClick={() => setTerminalHistory([])}
                    className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 text-[10px] font-bold cursor-pointer"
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
                  {execReport && !execReport.compiled ? (
                    <div className="p-3 rounded-xl bg-rose-950/60 border border-rose-500/40 space-y-1">
                      <p className="font-extrabold text-rose-300 flex items-center gap-1.5">
                        <XCircle size={14} /> Compilation Error
                      </p>
                      <pre className="font-mono text-[11px] text-rose-200 whitespace-pre-wrap">{execReport.compileError}</pre>
                    </div>
                  ) : (
                    <>
                      <div className="flex flex-wrap items-center gap-2">
                        {(activeResults.length > 0 ? activeResults : sampleCases).map((tc, idx) => {
                          const passed = activeResults[idx]?.passed;
                          const hasRun = Boolean(activeResults[idx]);
                          return (
                            <button
                              key={idx}
                              onClick={() => setSelectedCaseIdx(idx)}
                              className={`px-3 py-1 rounded-lg font-mono text-[11px] font-bold flex items-center gap-1.5 border cursor-pointer ${
                                selectedCaseIdx === idx
                                  ? 'bg-slate-800 text-white border-indigo-400'
                                  : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
                              }`}
                            >
                              {hasRun && (passed ? <CheckCircle2 size={12} className="text-emerald-400" /> : <XCircle size={12} className="text-rose-400" />)}
                              Case {idx + 1}
                              {hasRun && activeResults[idx]?.runtimeMs !== undefined && (
                                <span className="text-[9px] text-slate-400">({activeResults[idx].runtimeMs}ms)</span>
                              )}
                            </button>
                          );
                        })}
                        {hiddenCount > 0 && (
                          <span className="text-[11px] text-slate-400 ml-auto">
                            +{hiddenCount} hidden test cases evaluated upon submission
                          </span>
                        )}
                      </div>

                      {(currentCaseResult || currentSample) && (
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 font-mono text-[11px]">
                          <div className="p-2.5 rounded-xl bg-slate-900 border border-slate-800">
                            <p className="text-[10px] font-sans font-bold text-slate-400 mb-1">INPUT</p>
                            <pre className="text-slate-200 whitespace-pre-wrap">{(currentCaseResult?.input ?? currentSample?.input) || '(empty)'}</pre>
                          </div>
                          <div className="p-2.5 rounded-xl bg-slate-900 border border-slate-800">
                            <p className="text-[10px] font-sans font-bold text-slate-400 mb-1">EXPECTED OUTPUT</p>
                            <pre className="text-emerald-300 whitespace-pre-wrap">{currentCaseResult?.expectedOutput ?? currentSample?.expectedOutput ?? ''}</pre>
                          </div>
                          <div className="p-2.5 rounded-xl bg-slate-900 border border-slate-800">
                            <p className="text-[10px] font-sans font-bold text-slate-400 mb-1">
                              YOUR OUTPUT {currentCaseResult ? `(${currentCaseResult.status})` : ''}
                            </p>
                            {currentCaseResult?.stderr ? (
                              <pre className="text-rose-300 whitespace-pre-wrap">{currentCaseResult.stderr}</pre>
                            ) : (
                              <pre className={`${currentCaseResult?.passed ? 'text-emerald-300' : 'text-amber-200'} whitespace-pre-wrap`}>
                                {currentCaseResult ? (currentCaseResult.actualOutput || '(no output)') : 'Click "Run Tests" to see output'}
                              </pre>
                            )}
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

              {bottomTab === 'terminal' && (
                <div className="h-full flex flex-col gap-2 font-mono text-[11px]">
                  {showStdinBox && (
                    <div className="flex items-start gap-2 bg-slate-900 border border-slate-700 rounded-lg p-2 shrink-0">
                      <span className="text-[10px] font-bold text-indigo-300 uppercase pt-1">STDIN:</span>
                      <textarea
                        rows={2}
                        value={terminalStdin}
                        onChange={(e) => setTerminalStdin(e.target.value)}
                        placeholder="Enter program STDIN lines here before running..."
                        className="flex-1 bg-black/40 text-slate-100 rounded p-1.5 text-[11px] focus:outline-none resize-none"
                      />
                    </div>
                  )}

                  <div className="flex-1 overflow-y-auto bg-black/50 rounded-xl border border-slate-800 p-2.5 space-y-1">
                    {terminalHistory.map((item, i) => (
                      <pre
                        key={i}
                        className={`whitespace-pre-wrap break-words ${
                          item.type === 'cmd'
                            ? 'text-cyan-300 font-bold'
                            : item.type === 'stderr'
                              ? 'text-rose-400'
                              : item.type === 'info'
                                ? 'text-slate-500 italic'
                                : 'text-emerald-200'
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
                    className="flex items-center gap-2 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 shrink-0"
                  >
                    <span className="text-emerald-400 font-bold select-none">student@srsms:~/workspace$</span>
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
                      placeholder={`Type command (e.g. run, ls, python3 ${activeFile.filename}) and press Enter...`}
                      className="flex-1 bg-transparent text-white focus:outline-none"
                    />
                    {terminalBusy && <Loader2 size={13} className="animate-spin text-indigo-400" />}
                  </form>
                </div>
              )}

              {bottomTab === 'saru' && (
                <div>
                  {!saruAnalysis ? (
                    <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 flex items-center gap-3 text-slate-400">
                      <SaruAiAvatar size={28} />
                      <div>
                        <p className="font-bold text-slate-200">SaRu AI Complexity &amp; Approach Coach</p>
                        <p className="text-[11px]">Run your code or execute a terminal run to compute live Time Complexity, Space Complexity, and Mentor optimal approach hints.</p>
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
                      <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-black uppercase text-slate-400">Time Complexity</span>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                            saruAnalysis.meetsExpectedTC ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'
                          }`}>
                            {saruAnalysis.meetsExpectedTC ? 'Matches Target' : `Target: ${saruAnalysis.expectedTimeComplexity}`}
                          </span>
                        </div>
                        <p className="text-xl font-black font-mono text-cyan-300">{saruAnalysis.timeComplexity}</p>
                        <p className="text-[11px] text-slate-400">{saruAnalysis.timeExplanation}</p>
                      </div>

                      <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-black uppercase text-slate-400">Space Complexity</span>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                            saruAnalysis.meetsExpectedSC ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'
                          }`}>
                            {saruAnalysis.meetsExpectedSC ? 'Matches Target' : `Target: ${saruAnalysis.expectedSpaceComplexity}`}
                          </span>
                        </div>
                        <p className="text-xl font-black font-mono text-violet-300">{saruAnalysis.spaceComplexity}</p>
                        <p className="text-[11px] text-slate-400">{saruAnalysis.spaceExplanation}</p>
                      </div>

                      <div className="p-3 rounded-xl bg-gradient-to-br from-indigo-950/70 to-slate-900 border border-indigo-500/35 space-y-1.5">
                        <p className="text-[10px] font-black uppercase text-indigo-300 flex items-center gap-1.5">
                          <Sparkles size={12} /> SaRu AI • Mentor Optimal Coaching
                        </p>
                        <p className="text-xs text-slate-200 leading-relaxed">{saruAnalysis.recommendation}</p>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};

export default StudentCodingIDE;
