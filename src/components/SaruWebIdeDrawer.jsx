import { useState, useEffect, useRef, useCallback } from 'react';
import axios from 'axios';
import Editor from '@monaco-editor/react';
import {
  Play,
  X,
  RotateCcw,
  Trash2,
  Copy,
  Check,
  Terminal,
  Code2,
  Loader2,
  Maximize2,
  Minimize2,
  CornerDownLeft,
  Square,
  FileText,
  Radio,
  Save,
  RefreshCw,
  ShieldAlert
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { registerIdeSnippets } from '../utils/monacoLanguageSnippets';

const LANGUAGES = [
  {
    id: 'java',
    label: 'Java',
    monaco: 'java',
    fileName: 'Main.java',
    starter: `import java.util.*;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        System.out.print("Enter your name: ");
        String name = sc.nextLine();
        System.out.print("Enter your age: ");
        int age = sc.nextInt();
        System.out.println("\\nHello " + name + ", age " + age + "!");
        sc.close();
    }
}
`
  },
  {
    id: 'python',
    label: 'Python',
    monaco: 'python',
    fileName: 'main.py',
    starter: `name = input("Enter your name: ")
age = input("Enter your age: ")
print(f"Hello {name}, age {age}!")
`
  },
  {
    id: 'cpp',
    label: 'C++',
    monaco: 'cpp',
    fileName: 'main.cpp',
    starter: `#include <bits/stdc++.h>
using namespace std;

int main() {
    cout << "Hello from SaRu IDE Web!\\n";
    return 0;
}
`
  },
  {
    id: 'c',
    label: 'C',
    monaco: 'c',
    fileName: 'main.c',
    starter: `#include <stdio.h>

int main() {
    printf("Hello from SaRu IDE Web!\\n");
    return 0;
}
`
  },
  {
    id: 'javascript',
    label: 'JavaScript',
    monaco: 'javascript',
    fileName: 'main.js',
    starter: `console.log('Hello from SaRu IDE Web!');
`
  }
];

const STORAGE_PREFIX = 'ssms_saru_web_ide_v1_';
const WIDTH_STORAGE_KEY = 'ssms_saru_web_ide_width_v1';
const MIN_WIDTH = 420;
const DEFAULT_WIDTH = 720;
const MAX_INTERACTIVE_STEPS = 25;

const readStoredCode = (langId) => {
  const meta = LANGUAGES.find((l) => l.id === langId) || LANGUAGES[0];
  try {
    const saved = localStorage.getItem(`${STORAGE_PREFIX}${meta.id}`);
    if (saved !== null) return saved;
  } catch {}
  return meta.starter;
};

const readStoredLang = () => {
  try {
    const saved = localStorage.getItem(`${STORAGE_PREFIX}lang`);
    if (LANGUAGES.some((l) => l.id === saved)) return saved;
  } catch {}
  return 'java';
};

const readStoredWidth = () => {
  try {
    const n = Number(localStorage.getItem(WIDTH_STORAGE_KEY));
    if (Number.isFinite(n) && n >= MIN_WIDTH) return n;
  } catch {}
  return DEFAULT_WIDTH;
};

const isWaitingForStdinError = (stderr = '') =>
  /NoSuchElementException|No line found|EOFError|EOF when reading a line|ran out of input|unexpected end of input/i.test(
    String(stderr || '')
  );

const cleanStderr = (raw = '') =>
  String(raw || '')
    .replace(/\n?\[How to Read Input\][\s\S]*$/i, '')
    .replace(/\n?\[Tip\][\s\S]*$/i, '')
    .trim();

const normalizeClipboardText = (val = '') => String(val || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');

/**
 * Right-side slide-out Practice IDE Drawer ("SaRu IDE Web").
 * - Mentor/Admin: Clean Live Text Broadcaster ONLY (no coding editor/terminal).
 * - Student: Toggleable Dynamic Text Column (with internal loader + live Socket.IO sync),
 *   Monaco Editor (Emmet snippets, built-ins, INTERNAL-ONLY copy/paste), and Interactive Terminal.
 */
const SaruWebIdeDrawer = ({ isOpen, onClose }) => {
  const { user, socket, batchesList, selectedBatchId } = useAuth();
  const isStaff = user?.role === 'admin' || user?.role === 'mentor';

  const [lang, setLang] = useState(readStoredLang);
  const [code, setCode] = useState(() => readStoredCode(readStoredLang()));
  const [running, setRunning] = useState(false);
  const [awaitingInput, setAwaitingInput] = useState(false);
  const [inputDraft, setInputDraft] = useState('');
  const [termEntries, setTermEntries] = useState([]);
  const [copied, setCopied] = useState(false);
  const [width, setWidth] = useState(readStoredWidth);
  const [isWide, setIsWide] = useState(false);
  const [lastExit, setLastExit] = useState(null);
  const [pasteBlockedMsg, setPasteBlockedMsg] = useState('');

  // Dynamic Live Text Column (Mentor -> Students real-time sync)
  const [showTextCol, setShowTextCol] = useState(true);
  const [loadingBoard, setLoadingBoard] = useState(false);
  const [boardBatchId, setBoardBatchId] = useState(
    selectedBatchId && selectedBatchId !== 'all'
      ? selectedBatchId
      : (user?.role === 'admin' ? 'all' : (batchesList?.[0]?._id || ''))
  );
  const [boardTitle, setBoardTitle] = useState('Live Question / Notes');
  const [boardContent, setBoardContent] = useState('');
  const [boardMeta, setBoardMeta] = useState({ updatedByName: '', updatedAt: null });
  const [savingBoard, setSavingBoard] = useState(false);
  const [boardSavedMsg, setBoardSavedMsg] = useState('');

  const dragRef = useRef(null);
  const editorRef = useRef(null);
  const editorWrapRef = useRef(null);
  const internalClipboardRef = useRef(null); // Strict internal-only copy/paste store
  const pasteWarnTimerRef = useRef(null);
  const termInputRef = useRef(null);
  const termScrollRef = useRef(null);
  const autoSaveTimerRef = useRef(null);
  const sessionRef = useRef({
    runId: 0,
    stdinLines: [],
    prevStdoutLen: 0,
    stepCount: 0,
    codeSnapshot: '',
    langMeta: LANGUAGES[0]
  });

  const langMeta = LANGUAGES.find((l) => l.id === lang) || LANGUAGES[0];

  useEffect(() => {
    if (isStaff && !boardBatchId && batchesList?.length > 0) {
      setBoardBatchId(user?.role === 'admin' ? 'all' : batchesList[0]._id);
    }
  }, [isStaff, boardBatchId, batchesList, user?.role]);

  // Load Dynamic Text Column from backend with internal loader indicator
  const loadLiveBoard = useCallback(async ({ silent = false } = {}) => {
    try {
      if (!silent) setLoadingBoard(true);
      const params = isStaff && boardBatchId ? { batchId: boardBatchId } : {};
      const { data } = await axios.get('/code/live-board', {
        params,
        _skipOutagePopup: true,
        _forceRefresh: true
      });
      const b = data?.board;
      if (b) {
        setBoardTitle(b.title || 'Live Question / Notes');
        setBoardContent(String(b.content || ''));
        setBoardMeta({ updatedByName: b.updatedByName || 'Mentor', updatedAt: b.updatedAt || null });
      } else {
        setBoardTitle('Live Question / Notes');
        setBoardContent('');
        setBoardMeta({ updatedByName: '', updatedAt: null });
      }
    } catch {
      // keep previous content on transient flicker
    } finally {
      if (!silent) setLoadingBoard(false);
    }
  }, [isStaff, boardBatchId]);

  useEffect(() => {
    if (!isOpen) return undefined;
    loadLiveBoard({ silent: false });
    if (isStaff) return undefined;
    // Periodic silent fallback check for students in case socket reconnected/missed event
    const iv = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      loadLiveBoard({ silent: true });
    }, 20000);
    return () => clearInterval(iv);
  }, [isOpen, isStaff, loadLiveBoard]);

  // Strict INTERNAL-ONLY copy/paste guard for students inside the Monaco editor
  const showPasteBlockedWarning = useCallback((msg) => {
    setPasteBlockedMsg(msg);
    clearTimeout(pasteWarnTimerRef.current);
    pasteWarnTimerRef.current = setTimeout(() => setPasteBlockedMsg(''), 3000);
  }, []);

  useEffect(() => {
    if (!isOpen || isStaff) return undefined;
    const container = editorWrapRef.current;
    if (!container) return undefined;

    const recordInternalSelection = () => {
      try {
        const editor = editorRef.current;
        if (!editor) return;
        const model = editor.getModel();
        const selection = editor.getSelection();
        if (model && selection && !selection.isEmpty()) {
          internalClipboardRef.current = normalizeClipboardText(model.getValueInRange(selection));
        }
      } catch {}
    };

    const handleCopyOrCut = () => {
      recordInternalSelection();
    };

    const handlePasteCapture = (e) => {
      const incoming = normalizeClipboardText(e.clipboardData?.getData('text/plain') || '');
      if (!incoming) return;
      const allowed = internalClipboardRef.current;
      // Allow ONLY if exact text was copied/cut from INSIDE this IDE editor
      if (allowed !== null && incoming === allowed) {
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
      showPasteBlockedWarning('External paste blocked — copy/paste is allowed only inside the IDE.');
    };

    const handleDropCapture = (e) => {
      const dropped = normalizeClipboardText(e.dataTransfer?.getData('text/plain') || '');
      if (!dropped) return;
      if (internalClipboardRef.current === null || dropped !== internalClipboardRef.current) {
        e.preventDefault();
        e.stopPropagation();
        showPasteBlockedWarning('External drag & drop blocked — only internal IDE text is allowed.');
      }
    };

    container.addEventListener('copy', handleCopyOrCut, true);
    container.addEventListener('cut', handleCopyOrCut, true);
    container.addEventListener('paste', handlePasteCapture, true);
    container.addEventListener('drop', handleDropCapture, true);
    return () => {
      container.removeEventListener('copy', handleCopyOrCut, true);
      container.removeEventListener('cut', handleCopyOrCut, true);
      container.removeEventListener('paste', handlePasteCapture, true);
      container.removeEventListener('drop', handleDropCapture, true);
      clearTimeout(pasteWarnTimerRef.current);
    };
  }, [isOpen, isStaff, showPasteBlockedWarning]);

  // Real-time Socket.IO updates whenever mentor edits the dynamic text!
  useEffect(() => {
    if (!isOpen || !socket) return undefined;
    const onBoardUpdated = (payload) => {
      if (!payload) return;
      if (isStaff && boardBatchId && boardBatchId !== 'all' && payload.batchId && String(payload.batchId) !== String(boardBatchId)) {
        return;
      }
      if (isStaff && boardBatchId === 'all' && payload.scope !== 'all') {
        return;
      }
      setBoardTitle(payload.title || 'Live Question / Notes');
      setBoardContent(String(payload.content || ''));
      setBoardMeta({ updatedByName: payload.updatedByName || 'Mentor', updatedAt: payload.updatedAt || new Date().toISOString() });
      if (!isStaff && String(payload.content || '').trim()) {
        setShowTextCol(true);
      }
    };
    const onReconnect = () => loadLiveBoard();
    socket.on('ide-live-board:updated', onBoardUpdated);
    socket.on('connect', onReconnect);
    return () => {
      socket.off('ide-live-board:updated', onBoardUpdated);
      socket.off('connect', onReconnect);
    };
  }, [isOpen, socket, isStaff, boardBatchId, loadLiveBoard]);

  const saveLiveBoard = useCallback(async (nextTitle, nextContent, { silent = false } = {}) => {
    if (!isStaff) return;
    setSavingBoard(true);
    try {
      const { data } = await axios.put('/code/live-board', {
        batchId: boardBatchId || (user?.role === 'admin' ? 'all' : null),
        title: nextTitle,
        content: nextContent
      });
      if (data?.board) {
        setBoardMeta({ updatedByName: data.board.updatedByName || 'Mentor', updatedAt: data.board.updatedAt });
      }
      if (!silent) {
        setBoardSavedMsg('Live!');
        setTimeout(() => setBoardSavedMsg(''), 1800);
      }
    } catch {
      if (!silent) {
        setBoardSavedMsg('Failed');
        setTimeout(() => setBoardSavedMsg(''), 2000);
      }
    } finally {
      setSavingBoard(false);
    }
  }, [isStaff, boardBatchId, user?.role]);

  // Auto-broadcast dynamic text 600ms after mentor stops typing
  const scheduleAutoBroadcast = (nextTitle, nextContent) => {
    if (!isStaff) return;
    clearTimeout(autoSaveTimerRef.current);
    autoSaveTimerRef.current = setTimeout(() => {
      saveLiveBoard(nextTitle, nextContent, { silent: false });
    }, 600);
  };

  useEffect(() => () => clearTimeout(autoSaveTimerRef.current), []);

  // Auto-scroll terminal to bottom
  useEffect(() => {
    const el = termScrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [termEntries, awaitingInput, running]);

  // Auto-focus inline input when waiting for stdin
  useEffect(() => {
    if (awaitingInput) {
      setTimeout(() => termInputRef.current?.focus(), 30);
    }
  }, [awaitingInput]);

  const handleLanguageChange = (nextLang) => {
    setLang(nextLang);
    try {
      localStorage.setItem(`${STORAGE_PREFIX}lang`, nextLang);
    } catch {}
    setCode(readStoredCode(nextLang));
    setAwaitingInput(false);
    setInputDraft('');
    setTermEntries([]);
    setLastExit(null);
    sessionRef.current.runId += 1;
  };

  const handleCodeChange = (val) => {
    const next = val ?? '';
    setCode(next);
    try {
      localStorage.setItem(`${STORAGE_PREFIX}${lang}`, next);
    } catch {}
  };

  const handleReset = () => {
    setCode(langMeta.starter);
    try {
      localStorage.setItem(`${STORAGE_PREFIX}${lang}`, langMeta.starter);
    } catch {}
    setAwaitingInput(false);
    setInputDraft('');
    setTermEntries([]);
    setLastExit(null);
    sessionRef.current.runId += 1;
  };

  const handleClearTerminal = () => {
    setAwaitingInput(false);
    setInputDraft('');
    setTermEntries([]);
    setLastExit(null);
    sessionRef.current.runId += 1;
  };

  const handleStopProgram = () => {
    sessionRef.current.runId += 1;
    setRunning(false);
    setAwaitingInput(false);
    setInputDraft('');
    setTermEntries((prev) => [...prev, { kind: 'meta', text: '^C  Process terminated by user\n' }]);
  };

  const handleCopyTerminal = () => {
    const text = termEntries.map((e) => e.text).join('');
    if (!text) return;
    navigator.clipboard?.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    }).catch(() => {});
  };

  const executeStep = useCallback(async ({ runId, codeSnapshot, meta, stdinLines, prevStdoutLen, stepCount }) => {
    setRunning(true);
    setAwaitingInput(false);
    try {
      const customStdin = stdinLines.length > 0 ? `${stdinLines.join('\n')}\n` : '';
      const { data } = await axios.post('/code/run', {
        files: [{ filename: meta.fileName, content: codeSnapshot }],
        language: meta.id,
        entryFile: meta.fileName,
        mode: 'custom',
        customStdin
      });

      if (sessionRef.current.runId !== runId) return;

      const first = Array.isArray(data?.results) ? data.results[0] : null;
      const compiled = data?.compiled !== false && !data?.compileError;
      const fullStdout = String(first?.actualOutput ?? '');
      const rawStderr = String(first?.stderr || '');
      const exitCode = Number(first?.exitCode ?? (compiled ? 0 : 1));
      const runtimeMs = Number(first?.runtimeMs ?? data?.totalRuntimeMs ?? 0);

      const deltaStdout =
        prevStdoutLen > 0 && fullStdout.length >= prevStdoutLen
          ? fullStdout.slice(prevStdoutLen)
          : fullStdout;

      sessionRef.current.prevStdoutLen = fullStdout.length;

      if (!compiled) {
        setTermEntries((prev) => [
          ...prev,
          ...(deltaStdout ? [{ kind: 'out', text: deltaStdout }] : []),
          { kind: 'err', text: `${cleanStderr(data?.compileError || rawStderr || 'Compilation failed.')}\n` },
          { kind: 'meta', text: `[Compile failed • ${runtimeMs}ms]\n` }
        ]);
        setLastExit({ ok: false, exitCode: 1, runtimeMs });
        return;
      }

      if (exitCode !== 0 && isWaitingForStdinError(rawStderr) && stepCount < MAX_INTERACTIVE_STEPS) {
        if (deltaStdout) {
          setTermEntries((prev) => [...prev, { kind: 'out', text: deltaStdout }]);
        }
        setAwaitingInput(true);
        return;
      }

      const cleanedErr = cleanStderr(rawStderr);
      const ok = exitCode === 0 && !cleanedErr;
      setTermEntries((prev) => [
        ...prev,
        ...(deltaStdout ? [{ kind: 'out', text: deltaStdout.endsWith('\n') ? deltaStdout : `${deltaStdout}\n` }] : []),
        ...(cleanedErr ? [{ kind: 'err', text: `${cleanedErr}\n` }] : []),
        { kind: 'meta', text: `[Process exited with code ${exitCode} • ${runtimeMs}ms]\n` }
      ]);
      setLastExit({ ok, exitCode, runtimeMs });
    } catch (err) {
      if (sessionRef.current.runId !== runId) return;
      setTermEntries((prev) => [
        ...prev,
        { kind: 'err', text: `${err?.response?.data?.message || err?.message || 'Unable to execute code right now.'}\n` },
        { kind: 'meta', text: '[Execution failed]\n' }
      ]);
      setLastExit({ ok: false, exitCode: 1, runtimeMs: 0 });
    } finally {
      if (sessionRef.current.runId === runId) {
        setRunning(false);
      }
    }
  }, []);

  const handleRun = useCallback(() => {
    const runId = sessionRef.current.runId + 1;
    const cmdText =
      langMeta.id === 'java'
        ? `javac ${langMeta.fileName} && java Main`
        : langMeta.id === 'python'
          ? `python3 ${langMeta.fileName}`
          : langMeta.id === 'cpp'
            ? `g++ ${langMeta.fileName} && ./a.out`
            : langMeta.id === 'c'
              ? `gcc ${langMeta.fileName} && ./a.out`
              : `node ${langMeta.fileName}`;

    sessionRef.current = {
      runId,
      stdinLines: [],
      prevStdoutLen: 0,
      stepCount: 0,
      codeSnapshot: code,
      langMeta
    };
    setLastExit(null);
    setInputDraft('');
    setTermEntries([{ kind: 'cmd', text: `$ ${cmdText}\n` }]);
    executeStep({
      runId,
      codeSnapshot: code,
      meta: langMeta,
      stdinLines: [],
      prevStdoutLen: 0,
      stepCount: 0
    });
  }, [code, langMeta, executeStep]);

  const handleSubmitTerminalInput = (e) => {
    e.preventDefault();
    if (!awaitingInput || running) return;
    const value = inputDraft;
    setInputDraft('');

    const cur = sessionRef.current;
    const nextLines = [...cur.stdinLines, value];
    const nextStep = cur.stepCount + 1;
    cur.stdinLines = nextLines;
    cur.stepCount = nextStep;

    setTermEntries((prev) => [...prev, { kind: 'in', text: `${value}\n` }]);
    executeStep({
      runId: cur.runId,
      codeSnapshot: cur.codeSnapshot,
      meta: cur.langMeta,
      stdinLines: nextLines,
      prevStdoutLen: cur.prevStdoutLen,
      stepCount: nextStep
    });
  };

  const runRef = useRef(handleRun);
  runRef.current = handleRun;

  // Left-edge drag resize
  const onResizeStart = (e) => {
    e.preventDefault();
    dragRef.current = { startX: e.clientX, startW: width };
    const onMove = (ev) => {
      if (!dragRef.current) return;
      const maxW = Math.max(MIN_WIDTH, Math.floor(window.innerWidth * 0.92));
      const nextW = Math.min(maxW, Math.max(MIN_WIDTH, dragRef.current.startW + (dragRef.current.startX - ev.clientX)));
      setIsWide(false);
      setWidth(nextW);
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      if (dragRef.current) {
        dragRef.current = null;
        setWidth((latest) => {
          try {
            localStorage.setItem(WIDTH_STORAGE_KEY, String(Math.round(latest)));
          } catch {}
          return latest;
        });
      }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  useEffect(() => {
    if (!isOpen) return undefined;
    const onEsc = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const computedWidth =
    typeof window !== 'undefined' && window.innerWidth < 768
      ? '100vw'
      : isStaff
        ? 'min(440px, 92vw)'
        : isWide
          ? 'min(90vw, 1280px)'
          : `${Math.min(width, typeof window !== 'undefined' ? window.innerWidth - 50 : width)}px`;

  // MENTOR / ADMIN VIEW: Clean Live Dynamic Text Broadcaster ONLY (no coding IDE / terminal)
  if (isStaff) {
    return (
      <aside
        data-focus-safe="true"
        style={{ width: computedWidth }}
        className="fixed top-0 right-0 bottom-0 z-[9980] flex flex-col bg-[#0b101b] border-l border-amber-400/45 shadow-[-18px_0_55px_rgba(0,0,0,0.72)] text-slate-100"
        aria-label="Live IDE Dynamic Text Broadcaster"
      >
        <div className="px-4 py-3 bg-slate-950/95 border-b border-slate-800 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-amber-500 to-orange-500 flex items-center justify-center shadow shrink-0 text-slate-950">
              <FileText size={16} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-black tracking-tight text-white truncate">IDE Live Text</h2>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 text-[9px] font-black uppercase">
                  <Radio size={9} className="animate-pulse" /> Dynamic
                </span>
              </div>
              <p className="text-[10px] text-slate-400 truncate">
                Changes sync live inside every student&apos;s SaRu IDE Web
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => loadLiveBoard({ silent: false })}
              title="Reload latest saved text"
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
            >
              <RefreshCw size={14} className={loadingBoard ? 'animate-spin text-amber-300' : ''} />
            </button>
            <button
              type="button"
              onClick={onClose}
              title="Close Live Text panel"
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-600/80 text-slate-200 cursor-pointer"
            >
              <X size={15} />
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 p-4 flex flex-col gap-3 overflow-hidden relative">
          {loadingBoard && (
            <div className="absolute inset-0 z-10 bg-[#0b101b]/80 backdrop-blur-xs flex items-center justify-center gap-2 text-xs font-bold text-amber-300">
              <Loader2 size={16} className="animate-spin" /> Loading latest text…
            </div>
          )}

          <div>
            <label className="block text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1">
              Target Batch
            </label>
            <select
              value={boardBatchId}
              onChange={(e) => setBoardBatchId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs font-bold text-slate-100 focus:border-amber-400 focus:outline-none"
            >
              {user?.role === 'admin' && <option value="all">All Batches (Global)</option>}
              {(batchesList || []).map((b) => (
                <option key={b._id} value={b._id}>
                  {b.batchName}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1">
              Heading / Title
            </label>
            <input
              type="text"
              value={boardTitle}
              maxLength={140}
              onChange={(e) => {
                const v = e.target.value;
                setBoardTitle(v);
                scheduleAutoBroadcast(v, boardContent);
              }}
              placeholder="e.g. Today's Coding Question"
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm font-extrabold text-amber-200 placeholder-slate-500 focus:border-amber-400 focus:outline-none"
            />
          </div>

          <div className="flex-1 min-h-0 flex flex-col">
            <div className="flex items-center justify-between mb-1">
              <label className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                Dynamic Question / Instructions / Notes
              </label>
              <span className="text-[10px] font-mono text-slate-500">{boardContent.length}/10000</span>
            </div>
            <textarea
              value={boardContent}
              maxLength={10000}
              onChange={(e) => {
                const v = e.target.value;
                setBoardContent(v);
                scheduleAutoBroadcast(boardTitle, v);
              }}
              placeholder="Type your question, constraints, sample input/output, or hints here. Updates automatically on every student's IDE in real time!"
              className="flex-1 min-h-[160px] w-full p-3.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-slate-100 placeholder-slate-500 leading-relaxed focus:border-amber-400 focus:outline-none resize-none"
            />
          </div>

          <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-800 shrink-0">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setBoardContent('');
                  clearTimeout(autoSaveTimerRef.current);
                  saveLiveBoard(boardTitle, '');
                }}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-slate-800 hover:bg-rose-600/30 border border-slate-700 text-slate-300 hover:text-rose-200 text-xs font-bold cursor-pointer"
              >
                <Trash2 size={12} /> Clear
              </button>
              {boardSavedMsg && (
                <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300">
                  {boardSavedMsg}
                </span>
              )}
            </div>
            <button
              type="button"
              disabled={savingBoard}
              onClick={() => {
                clearTimeout(autoSaveTimerRef.current);
                saveLiveBoard(boardTitle, boardContent);
              }}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:brightness-110 disabled:opacity-50 text-slate-950 text-xs font-black shadow-lg cursor-pointer"
            >
              {savingBoard ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}
              Broadcast Live
            </button>
          </div>
        </div>
      </aside>
    );
  }

  return (
    <aside
      data-focus-safe="true"
      style={{ width: computedWidth }}
      className="fixed top-0 right-0 bottom-0 z-[9980] flex flex-col bg-[#0d1117] border-l border-indigo-500/40 shadow-[-18px_0_55px_rgba(0,0,0,0.72)] text-slate-100"
      aria-label="SaRu IDE Web Scratchpad"
    >
      {/* Left-edge drag resize handle */}
      <div
        onPointerDown={onResizeStart}
        title="Drag to resize IDE width"
        className="hidden md:block absolute left-0 top-0 bottom-0 w-1.5 cursor-ew-resize hover:bg-indigo-400/50 transition-colors z-20"
      />

      {/* Header */}
      <div className="px-4 py-2.5 bg-slate-950/95 border-b border-slate-800 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center shadow shrink-0">
            <Code2 size={16} className="text-white" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-black tracking-tight text-white truncate">SaRu IDE Web</h2>
              <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full bg-indigo-500/15 border border-indigo-400/35 text-indigo-300 text-[9px] font-black uppercase">
                {isStaff ? 'Mentor Live Board' : 'Practice Only'}
              </span>
            </div>
            <p className="text-[10px] text-slate-400 truncate">
              Emmet snippets • Built-ins • Interactive Terminal • Ctrl/Cmd + Enter
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowTextCol((v) => !v)}
            title="Toggle Live Dynamic Text Column"
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer transition-colors ${
              showTextCol
                ? 'bg-amber-500/20 border-amber-400/45 text-amber-200'
                : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
            }`}
          >
            <FileText size={12} />
            <span className="hidden sm:inline">Live Text</span>
          </button>
          <button
            type="button"
            onClick={() => setIsWide((w) => !w)}
            title={isWide ? 'Restore width' : 'Expand IDE'}
            className="hidden md:inline-flex p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
          >
            {isWide ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
          </button>
          <button
            type="button"
            onClick={onClose}
            title="Close SaRu IDE Web"
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-600/80 text-slate-200 cursor-pointer"
          >
            <X size={15} />
          </button>
        </div>
      </div>

      {/* Main Split: Dynamic Live Text Column (Left) + Code Editor & Terminal (Right) */}
      <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
        {/* Dynamic Live Text Column */}
        {showTextCol && (
          <div className="w-full md:w-[240px] lg:w-[270px] max-h-[34%] md:max-h-none border-b md:border-b-0 md:border-r border-slate-800 bg-[#0b101b] flex flex-col shrink-0">
            <div className="px-3 py-2 bg-slate-900/90 border-b border-slate-800 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <Radio size={11} className="text-emerald-400 animate-pulse shrink-0" />
                <span className="text-[10px] font-black uppercase tracking-wider text-amber-300 truncate">
                  Dynamic Text
                </span>
              </div>
              {isStaff && boardSavedMsg && (
                <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 shrink-0">
                  {boardSavedMsg}
                </span>
              )}
              {!isStaff && (
                <div className="flex items-center gap-1.5 shrink-0">
                  {boardMeta.updatedByName && (
                    <span className="text-[9px] font-bold text-slate-400 truncate max-w-[90px]">
                      {boardMeta.updatedByName}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => loadLiveBoard({ silent: false })}
                    title="Check latest question / text from mentor"
                    className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-amber-300 cursor-pointer"
                  >
                    <RefreshCw size={11} className={loadingBoard ? 'animate-spin text-amber-300' : ''} />
                  </button>
                </div>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-2 relative">
              {loadingBoard ? (
                <div className="py-8 flex flex-col items-center justify-center gap-2 text-center">
                  <Loader2 size={18} className="animate-spin text-amber-400" />
                  <p className="text-[11px] font-bold text-amber-200/90">
                    Checking latest question…
                  </p>
                </div>
              ) : (
                <>
                  <h3 className="text-xs font-black text-amber-300 leading-snug">
                    {boardTitle || 'Live Question / Notes'}
                  </h3>
                  {boardContent.trim() ? (
                    <p className="text-xs text-slate-200 leading-relaxed whitespace-pre-wrap break-words font-sans">
                      {boardContent}
                    </p>
                  ) : (
                    <p className="text-[11px] italic text-slate-500">
                      Waiting for your mentor to share live questions, instructions, or notes here…
                    </p>
                  )}
                  {boardMeta.updatedAt && (
                    <p className="text-[9px] text-slate-500 pt-2 border-t border-slate-800/80">
                      Updated {new Date(boardMeta.updatedAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                    </p>
                  )}
                </>
              )}
            </div>
          </div>
        )}

        {/* Right Side: Toolbar + Monaco + Interactive Terminal */}
        <div className="flex-1 min-w-0 min-h-0 flex flex-col">
          {/* Toolbar */}
          <div className="px-3.5 py-2 bg-slate-900/90 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2">
              <select
                value={lang}
                onChange={(e) => handleLanguageChange(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs font-bold text-slate-100 focus:border-indigo-400 focus:outline-none cursor-pointer"
              >
                {LANGUAGES.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.label} ({l.fileName})
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={handleReset}
                title="Reset starter code"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-bold text-slate-300 cursor-pointer"
              >
                <RotateCcw size={12} /> Reset
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              {(awaitingInput || running) && (
                <button
                  type="button"
                  onClick={handleStopProgram}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-600/90 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer"
                  title="Stop running program"
                >
                  <Square size={11} className="fill-white" /> Stop
                </button>
              )}
              <button
                type="button"
                onClick={handleRun}
                disabled={running}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-black shadow cursor-pointer"
              >
                {running ? <Loader2 size={13} className="animate-spin" /> : <Play size={13} className="fill-white" />}
                {running ? 'Running…' : 'Run Code'}
              </button>
            </div>
          </div>

          {/* External Paste Blocked Warning Banner */}
          {pasteBlockedMsg && (
            <div className="px-3.5 py-1.5 bg-rose-950/90 border-b border-rose-500/45 text-rose-200 text-[11px] font-bold flex items-center gap-1.5 shrink-0">
              <ShieldAlert size={13} className="text-rose-400 shrink-0" />
              <span>{pasteBlockedMsg}</span>
            </div>
          )}

          {/* Monaco Code Editor with Emmet-style Snippets + Built-ins + Internal-Only Copy/Paste */}
          <div ref={editorWrapRef} className="flex-1 min-h-[180px] relative overflow-hidden">
            <Editor
              height="100%"
              language={langMeta.monaco}
              theme="vs-dark"
              value={code}
              onChange={handleCodeChange}
              beforeMount={(monaco) => {
                LANGUAGES.forEach((l) => registerIdeSnippets(monaco, l.monaco));
              }}
              onMount={(editor, monaco) => {
                editorRef.current = editor;
                LANGUAGES.forEach((l) => registerIdeSnippets(monaco, l.monaco));
                editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => {
                  runRef.current?.();
                });
              }}
              options={{
                fontSize: 13.5,
                minimap: { enabled: false },
                scrollBeyondLastLine: false,
                automaticLayout: true,
                tabSize: 4,
                wordWrap: 'on',
                padding: { top: 10, bottom: 10 },
                quickSuggestions: { other: true, comments: false, strings: true },
                suggestOnTriggerCharacters: true,
                tabCompletion: 'on',
                snippetSuggestions: 'top',
                acceptSuggestionOnEnter: 'on',
                autoClosingBrackets: 'always',
                autoClosingQuotes: 'always',
                autoIndent: 'full',
                formatOnType: true,
                formatOnPaste: true,
                bracketPairColorization: { enabled: true },
                parameterHints: { enabled: true }
              }}
            />
          </div>

          {/* Interactive Integrated Terminal */}
          <div className="h-[36%] min-h-[185px] max-h-[340px] border-t border-slate-700 bg-[#05070c] flex flex-col shrink-0">
            <div className="px-3.5 py-1.5 bg-[#0f141e] border-b border-slate-800 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <Terminal size={13} className="text-emerald-400 shrink-0" />
                <span className="text-[11px] font-black uppercase tracking-wider text-slate-200">Terminal</span>
                {awaitingInput ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/50 text-amber-300 text-[9px] font-black uppercase animate-pulse">
                    Waiting for Input…
                  </span>
                ) : running ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sky-500/20 border border-sky-400/40 text-sky-300 text-[9px] font-black uppercase">
                    Running
                  </span>
                ) : lastExit ? (
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-black uppercase border ${
                      lastExit.ok
                        ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
                        : 'bg-rose-500/15 border-rose-400/40 text-rose-300'
                    }`}
                  >
                    {lastExit.ok ? `Exit 0 • ${lastExit.runtimeMs}ms` : `Exit ${lastExit.exitCode} • ${lastExit.runtimeMs}ms`}
                  </span>
                ) : null}
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={handleCopyTerminal}
                  title="Copy terminal output"
                  className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
                >
                  {copied ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
                </button>
                <button
                  type="button"
                  onClick={handleClearTerminal}
                  title="Clear terminal"
                  className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-rose-300 cursor-pointer"
                >
                  <Trash2 size={12} />
                </button>
              </div>
            </div>

            <div
              ref={termScrollRef}
              onClick={() => {
                if (awaitingInput) termInputRef.current?.focus();
              }}
              className="flex-1 overflow-y-auto px-3.5 py-2.5 font-mono text-[12.5px] leading-relaxed cursor-text"
            >
              {termEntries.length === 0 ? (
                <div className="text-slate-500 text-xs">
                  <span className="text-emerald-500/90">$</span> Type{' '}
                  <span className="text-amber-300 font-bold">psvm</span>,{' '}
                  <span className="text-amber-300 font-bold">sout</span>,{' '}
                  <span className="text-amber-300 font-bold">fori</span> +{' '}
                  <span className="text-slate-300">Tab</span> for snippets, then click{' '}
                  <span className="text-emerald-400 font-bold">Run Code</span>.
                </div>
              ) : (
                <div className="whitespace-pre-wrap break-words">
                  {termEntries.map((entry, idx) => (
                    <span
                      key={idx}
                      className={
                        entry.kind === 'cmd'
                          ? 'text-sky-400 font-bold'
                          : entry.kind === 'in'
                            ? 'text-amber-300 font-semibold'
                            : entry.kind === 'err'
                              ? 'text-rose-400'
                              : entry.kind === 'meta'
                                ? 'text-slate-500 text-[11px]'
                                : 'text-emerald-100'
                      }
                    >
                      {entry.text}
                    </span>
                  ))}

                  {awaitingInput && !running && (
                    <form onSubmit={handleSubmitTerminalInput} className="inline-flex items-center gap-1.5 min-w-[180px] w-full mt-0.5">
                      <span className="text-amber-400 font-black select-none">›</span>
                      <input
                        ref={termInputRef}
                        type="text"
                        value={inputDraft}
                        onChange={(e) => setInputDraft(e.target.value)}
                        placeholder="Type input and press Enter…"
                        autoComplete="off"
                        spellCheck={false}
                        className="flex-1 bg-transparent border-b border-amber-400/50 focus:border-amber-300 focus:outline-none text-amber-200 font-mono text-[12.5px] caret-amber-300 py-0.5"
                      />
                      <button
                        type="submit"
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/40 text-amber-200 text-[10px] font-sans font-bold cursor-pointer shrink-0"
                      >
                        <CornerDownLeft size={10} /> Enter
                      </button>
                    </form>
                  )}

                  {running && (
                    <span className="inline-flex items-center gap-1.5 text-sky-300/90 text-xs mt-1">
                      <Loader2 size={12} className="animate-spin" /> executing…
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
};

export default SaruWebIdeDrawer;
