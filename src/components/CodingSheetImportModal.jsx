import { useState, useEffect } from 'react';
import axios from 'axios';
import Swal from 'sweetalert2';
import {
  Code2,
  X,
  Download,
  Copy,
  Check,
  Link2,
  ClipboardPaste,
  FileSpreadsheet,
  UploadCloud,
  Sparkles,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
  CheckCircle2,
  Send,
  FileEdit,
  Clock,
  Cpu,
  Plus,
  Trash2
} from 'lucide-react';
import { buildSequentialTaskTitle } from '../utils/taskSequence';
import {
  CODING_SHEET_COLUMNS,
  buildCodingSheetTsvHeader,
  buildCodingSheetTsvSample,
  downloadCodingSheetExcelTemplate,
  downloadCodingSheetTemplate,
  formatDatetimeLocalIST
} from '../utils/codingSheetTemplate';

const CodingSheetImportModal = ({
  isOpen,
  onClose,
  mode = 'create',
  batchId = '',
  batchName = '',
  clusterId = '',
  clusterName = '',
  seqWeek = 1,
  seqDay = 1,
  nextSeqNumber = 1,
  defaultCategory = 'CW',
  defaultMaxMarks = 20,
  defaultIsOptional = false,
  defaultWorkloadCategory = 'auto',
  defaultScheduledAt = '',
  defaultDueDate = '',
  onLoadSingleTask,
  onBulkAssigned,
  onImportToBulkRows
}) => {
  const [sourceTab, setSourceTab] = useState('gsheet'); // 'gsheet' | 'paste' | 'file'
  const [sheetUrl, setSheetUrl] = useState('');
  const [rawText, setRawText] = useState('');
  const [uploadedFileName, setUploadedFileName] = useState('');
  const [parsing, setParsing] = useState(false);
  const [assigning, setAssigning] = useState(false);

  const [showTemplate, setShowTemplate] = useState(true);
  const [copiedKey, setCopiedKey] = useState('');

  const [parsedItems, setParsedItems] = useState([]);
  const [warnings, setWarnings] = useState([]);
  const [expandedRowId, setExpandedRowId] = useState('');

  // Bulk schedule & sequence options for direct assign ('create') or bulk import ('bulk')
  const [useSeqTitles, setUseSeqTitles] = useState(true);
  const [startAt, setStartAt] = useState(() => defaultScheduledAt || formatDatetimeLocalIST(new Date()));
  const [gapMinutes, setGapMinutes] = useState(5);
  const [durationMinutes, setDurationMinutes] = useState(45);
  const [markOptional, setMarkOptional] = useState(Boolean(defaultIsOptional));

  useEffect(() => {
    if (!isOpen) return;
    setStartAt(defaultScheduledAt || formatDatetimeLocalIST(new Date()));
    setMarkOptional(Boolean(defaultIsOptional));
    if (defaultDueDate && defaultScheduledAt) {
      const startMs = new Date(`${defaultScheduledAt}:00+05:30`).getTime();
      const dueMs = new Date(`${defaultDueDate}:00+05:30`).getTime();
      if (!Number.isNaN(startMs) && !Number.isNaN(dueMs) && dueMs > startMs) {
        const diffMins = Math.max(5, Math.round((dueMs - startMs) / 60000));
        setDurationMinutes(diffMins);
      }
    }
  }, [isOpen, defaultScheduledAt, defaultDueDate, defaultIsOptional]);

  if (!isOpen) return null;

  const handleCopy = async (text, key) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? '' : prev)), 2000);
    } catch {
      Swal.fire('Copy Failed', 'Clipboard permission was denied by browser.', 'warning');
    }
  };

  const applyParsedResponse = (data) => {
    const list = Array.isArray(data?.tasks) ? data.tasks : [];
    const warns = Array.isArray(data?.warnings) ? data.warnings : [];
    setWarnings(warns);
    if (list.length === 0) {
      setParsedItems([]);
      Swal.fire(
        'No Coding Problems Found',
        warns[0] || 'Check that your sheet has a Title / Description header row matching the template.',
        'warning'
      );
      return;
    }
    const mapped = list.map((item, idx) => ({
      _id: `parsed_${Date.now()}_${idx}`,
      selected: true,
      originalTitle: item.title || `Coding Problem ${idx + 1}`,
      title: item.title || `Coding Problem ${idx + 1}`,
      description: item.description || '',
      category: item.category || defaultCategory || 'CW',
      maxMarks: Number(item.maxMarks) > 0 ? Number(item.maxMarks) : Number(defaultMaxMarks) || 20,
      scheduledAt: item.scheduledAt || '',
      dueDate: item.dueDate || '',
      isOptional: Boolean(item.isOptional ?? defaultIsOptional),
      workloadCategory: item.workloadCategory || defaultWorkloadCategory || 'auto',
      codingSpec: item.codingSpec || {
        difficulty: 'Medium',
        allowedLanguages: ['java'],
        defaultLanguage: 'java',
        expectedTimeComplexity: 'O(N)',
        expectedSpaceComplexity: 'O(1)',
        optimalApproach: '',
        constraints: '',
        timeLimitMs: 5000,
        starterFiles: [],
        testCases: []
      }
    }));
    setParsedItems(mapped);
    setShowTemplate(false);
    setExpandedRowId(mapped[0]._id);
  };

  const runParseRequest = async (payload) => {
    setParsing(true);
    try {
      const { data } = await axios.post('/tasks/parse-coding-gsheet', payload);
      applyParsedResponse(data);
    } catch (err) {
      Swal.fire(
        'Parse Failed',
        err.response?.data?.message || 'Unable to parse coding sheet.',
        'error'
      );
    } finally {
      setParsing(false);
    }
  };

  const handleParseSubmit = async (e) => {
    e.preventDefault();
    if (sourceTab === 'gsheet') {
      if (!sheetUrl.trim()) {
        return Swal.fire('Missing Sheet Link', 'Paste a public/shared Google Sheet URL first.', 'warning');
      }
      await runParseRequest({ sheetUrl: sheetUrl.trim() });
    } else {
      if (!rawText.trim()) {
        return Swal.fire('Nothing to Parse', 'Paste table rows copied from Google Sheets / CSV, or upload a file.', 'warning');
      }
      await runParseRequest({ rawText: rawText.trim() });
    }
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadedFileName(file.name);
    try {
      const lower = file.name.toLowerCase();
      let textForBackend = '';
      if (lower.endsWith('.csv') || lower.endsWith('.tsv') || lower.endsWith('.txt')) {
        textForBackend = await file.text();
      } else {
        const [XLSX, buffer] = await Promise.all([
          import('xlsx'),
          file.arrayBuffer()
        ]);
        const workbook = XLSX.read(buffer, { type: 'array' });
        const sheetNames = workbook.SheetNames || [];
        if (sheetNames.length === 0) {
          return Swal.fire('Empty Workbook', 'No sheets were found inside the uploaded Excel file.', 'warning');
        }
        const codingHeaderSet = new Set([
          'title', 'problemtitle', 'questiontitle', 'tasktitle',
          'description', 'problem', 'problemstatement', 'question', 'prompt', 'statement'
        ]);
        const matchedSheet = sheetNames.find((name) => {
          const rows = XLSX.utils.sheet_to_json(workbook.Sheets[name], { header: 1, defval: '' });
          return rows.slice(0, 10).some((row) =>
            (row || []).some((cell) => codingHeaderSet.has(String(cell || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '')))
          );
        }) || sheetNames[0];
        textForBackend = XLSX.utils.sheet_to_csv(workbook.Sheets[matchedSheet]);
      }
      setRawText(textForBackend);
      await runParseRequest({ rawText: textForBackend });
    } catch (err) {
      Swal.fire('File Read Error', err.message || 'Could not read spreadsheet file.', 'error');
    } finally {
      e.target.value = '';
    }
  };

  const handleLoadSamplePaste = () => {
    setSourceTab('paste');
    setRawText(buildCodingSheetTsvSample({ includeHeader: true }));
  };

  const updateItemField = (id, field, value) => {
    setParsedItems((prev) => prev.map((it) => (it._id === id ? { ...it, [field]: value } : it)));
  };

  const updateItemSpecField = (id, specField, value) => {
    setParsedItems((prev) =>
      prev.map((it) =>
        it._id === id ? { ...it, codingSpec: { ...it.codingSpec, [specField]: value } } : it
      )
    );
  };

  const updateItemTestCase = (id, tcIdx, field, value) => {
    setParsedItems((prev) =>
      prev.map((it) => {
        if (it._id !== id) return it;
        const cases = Array.isArray(it.codingSpec?.testCases) ? [...it.codingSpec.testCases] : [];
        if (!cases[tcIdx]) return it;
        cases[tcIdx] = { ...cases[tcIdx], [field]: value };
        return { ...it, codingSpec: { ...it.codingSpec, testCases: cases } };
      })
    );
  };

  const addItemTestCase = (id, isSample = true) => {
    setParsedItems((prev) =>
      prev.map((it) => {
        if (it._id !== id) return it;
        const cases = Array.isArray(it.codingSpec?.testCases) ? [...it.codingSpec.testCases] : [];
        cases.push({ input: '', expectedOutput: '', isSample, explanation: '' });
        return { ...it, codingSpec: { ...it.codingSpec, testCases: cases } };
      })
    );
  };

  const deleteItemTestCase = (id, tcIdx) => {
    setParsedItems((prev) =>
      prev.map((it) => {
        if (it._id !== id) return it;
        const cases = (it.codingSpec?.testCases || []).filter((_, idx) => idx !== tcIdx);
        return { ...it, codingSpec: { ...it.codingSpec, testCases: cases } };
      })
    );
  };

  const selectedItems = [];
  for (let i = 0; i < parsedItems.length; i += 1) {
    if (parsedItems[i].selected) selectedItems.push(parsedItems[i]);
  }

  const getEffectiveTitle = (item, selectedIndex) => {
    if (!useSeqTitles) return item.title;
    const seqCode = buildSequentialTaskTitle({
      week: Math.max(1, Number(seqWeek) || 1),
      day: Math.max(1, Number(seqDay) || 1),
      taskNumber: Math.max(1, Number(nextSeqNumber) || 1) + selectedIndex,
      clusterName
    });
    const suffix = (item.title || item.originalTitle || '').trim();
    if (!suffix || /^W\d+D\d+T\d+/i.test(suffix)) return seqCode;
    return `${seqCode} — ${suffix}`;
  };

  const computeScheduleDates = (selectedIndex, item) => {
    if (item.scheduledAt && item.dueDate) {
      return {
        scheduledAt: new Date(item.scheduledAt).toISOString(),
        dueDate: new Date(item.dueDate).toISOString()
      };
    }
    const baseStr = startAt || formatDatetimeLocalIST(new Date());
    const baseMs = new Date(`${baseStr}:00+05:30`).getTime();
    const safeBase = Number.isNaN(baseMs) ? Date.now() : baseMs;
    const unlockMs = safeBase + selectedIndex * Math.max(0, Number(gapMinutes) || 0) * 60000;
    const dueMs = unlockMs + Math.max(5, Number(durationMinutes) || 45) * 60000;
    return {
      scheduledAt: new Date(unlockMs).toISOString(),
      dueDate: new Date(dueMs).toISOString(),
      scheduledAtLocal: formatDatetimeLocalIST(new Date(unlockMs)),
      dueDateLocal: formatDatetimeLocalIST(new Date(dueMs))
    };
  };

  const handleLoadIntoSingleForm = (item) => {
    if (!onLoadSingleTask) return;
    onLoadSingleTask({
      title: item.title,
      description: item.description,
      category: item.category,
      maxMarks: item.maxMarks,
      scheduledAt: item.scheduledAt ? formatDatetimeLocalIST(item.scheduledAt) : '',
      dueDate: item.dueDate ? formatDatetimeLocalIST(item.dueDate) : '',
      codingSpec: item.codingSpec
    });
    onClose();
  };

  const handleImportToBulk = () => {
    if (selectedItems.length === 0) {
      return Swal.fire('Nothing Selected', 'Select at least one parsed coding question to import.', 'warning');
    }
    if (!onImportToBulkRows) return;
    const enriched = selectedItems.map((item, idx) => {
      const sched = computeScheduleDates(idx, item);
      return {
        ...item,
        title: useSeqTitles ? getEffectiveTitle(item, idx) : item.title,
        scheduledAt: sched.scheduledAtLocal || formatDatetimeLocalIST(sched.scheduledAt),
        dueDate: sched.dueDateLocal || formatDatetimeLocalIST(sched.dueDate),
        isOptional: Boolean(markOptional || item.isOptional)
      };
    });
    onImportToBulkRows(enriched, { useSeqTitles });
    onClose();
  };

  const handleDirectBulkAssign = async (targetStatus = 'published') => {
    if (!batchId) {
      return Swal.fire('Missing Batch', 'Select a batch on the Task Allocation form first.', 'warning');
    }
    if (selectedItems.length === 0) {
      return Swal.fire('Nothing Selected', 'Select at least one parsed coding problem.', 'warning');
    }

    const noCases = selectedItems.filter((it) => !it.codingSpec?.testCases?.length);
    if (targetStatus === 'published' && noCases.length > 0) {
      return Swal.fire(
        'Missing Test Cases',
        `${noCases.length} selected problem(s) have 0 test cases (${noCases.map((x) => x.title).join(', ')}). Fix the sheet or uncheck those rows before publishing.`,
        'warning'
      );
    }

    const isDraft = targetStatus === 'draft';
    const confirm = await Swal.fire({
      title: isDraft
        ? `Save ${selectedItems.length} Coding Problem(s) as Draft?`
        : `Assign ${selectedItems.length} SaRu IDE Task(s)?`,
      text: isDraft
        ? `Saved privately in Drafts for "${batchName || 'Selected Batch'}".`
        : `Allocating ${selectedItems.length} SaRu IDE questions with test cases, TC/SC targets & staggered deadlines to "${batchName || 'Selected Batch'}"${clusterName ? ` (${clusterName})` : ''}.`,
      icon: 'question',
      showCancelButton: true,
      confirmButtonColor: isDraft ? '#475569' : '#4f46e5',
      confirmButtonText: isDraft ? `Save ${selectedItems.length} Drafts` : `Assign ${selectedItems.length} Tasks`
    });
    if (!confirm.isConfirmed) return;

    setAssigning(true);
    try {
      const payloadTasks = selectedItems.map((item, idx) => {
        const sched = computeScheduleDates(idx, item);
        return {
          title: getEffectiveTitle(item, idx),
          description: item.description || `<p>${item.title}</p>`,
          category: item.category || defaultCategory || 'CW',
          taskType: 'coding',
          maxMarks: Number(item.maxMarks) > 0 ? Number(item.maxMarks) : 20,
          scheduledAt: sched.scheduledAt,
          dueDate: sched.dueDate,
          workloadCategory: item.workloadCategory || defaultWorkloadCategory || 'auto',
          isOptional: Boolean(markOptional || item.isOptional),
          codingSpec: item.codingSpec
        };
      });

      const { data } = await axios.post('/tasks/bulk', {
        batchId,
        clusterId: clusterId || null,
        status: targetStatus,
        defaultIsOptional: markOptional,
        tasks: payloadTasks
      });

      localStorage.setItem('task_management_refresh', Date.now().toString());
      if (onBulkAssigned) {
        onBulkAssigned({
          status: targetStatus,
          createdCount: data?.createdCount || payloadTasks.length,
          saruAutoAllocation: data?.saruAutoAllocation
        });
      }
      onClose();
    } catch (err) {
      Swal.fire(
        'Bulk Assignment Failed',
        err.response?.data?.message || 'Could not assign parsed coding questions.',
        'error'
      );
    } finally {
      setAssigning(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5">
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 bg-gradient-to-r from-indigo-50/70 via-white to-violet-50/70 dark:from-slate-900 dark:via-slate-900 dark:to-indigo-950/30">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 rounded-xl bg-indigo-600 text-white shadow-sm shrink-0">
              <Code2 size={18} />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white truncate">
                SaRu IDE Bulk Sheet Importer &amp; Template Guide
              </h3>
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                Parse questions, sample &amp; hidden test cases, Expected TC / SC &amp; Optimal Approach from Google Sheets, paste, or CSV/Excel.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
          >
            <X size={18} />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 text-xs">
          {/* Source Selector Tabs + Template Toggle */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setSourceTab('gsheet')}
                className={`px-3 py-1.5 rounded-lg font-bold flex items-center gap-1.5 cursor-pointer transition-all ${
                  sourceTab === 'gsheet'
                    ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-sm'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                }`}
              >
                <Link2 size={13} /> Google Sheet URL
              </button>
              <button
                type="button"
                onClick={() => setSourceTab('paste')}
                className={`px-3 py-1.5 rounded-lg font-bold flex items-center gap-1.5 cursor-pointer transition-all ${
                  sourceTab === 'paste'
                    ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-sm'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                }`}
              >
                <ClipboardPaste size={13} /> Paste Rows (TSV / CSV)
              </button>
              <button
                type="button"
                onClick={() => setSourceTab('file')}
                className={`px-3 py-1.5 rounded-lg font-bold flex items-center gap-1.5 cursor-pointer transition-all ${
                  sourceTab === 'file'
                    ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-sm'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                }`}
              >
                <FileSpreadsheet size={13} /> Upload .CSV / .XLSX
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowTemplate((prev) => !prev)}
              className="px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <FileSpreadsheet size={13} />
              <span>Template Format Guide</span>
              {showTemplate ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
            </button>
          </div>

          {/* Template Format Section */}
          {showTemplate && (
            <div className="rounded-2xl border border-indigo-200/80 dark:border-indigo-800/60 bg-indigo-50/40 dark:bg-indigo-950/20 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="font-black text-indigo-950 dark:text-indigo-200 text-xs sm:text-sm">
                    Google Sheet &amp; CSV Template Format
                  </h4>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400">
                    Copy headers straight into Google Sheets row 1, or download the 3-question Excel (.xlsx) / CSV template (array inputs start with size <code>n</code> then elements).
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleCopy(buildCodingSheetTsvHeader(), 'headers')}
                    className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold text-slate-700 dark:text-slate-200 hover:border-indigo-400 flex items-center gap-1 cursor-pointer"
                  >
                    {copiedKey === 'headers' ? <Check size={12} className="text-emerald-500" /> : <Copy size={12} />}
                    Copy Headers (Google Sheet)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopy(buildCodingSheetTsvSample({ includeHeader: true }), 'sample')}
                    className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold text-slate-700 dark:text-slate-200 hover:border-indigo-400 flex items-center gap-1 cursor-pointer"
                  >
                    {copiedKey === 'sample' ? <Check size={12} className="text-emerald-500" /> : <Copy size={12} />}
                    Copy Sample Sheet
                  </button>
                  <button
                    type="button"
                    onClick={handleLoadSamplePaste}
                    className="px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Sparkles size={12} /> Try Sample in Paste Tab
                  </button>
                  <button
                    type="button"
                    onClick={downloadCodingSheetExcelTemplate}
                    className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Download size={12} /> Download Sample .XLSX
                  </button>
                  <button
                    type="button"
                    onClick={downloadCodingSheetTemplate}
                    className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold text-slate-700 dark:text-slate-200 hover:border-emerald-400 flex items-center gap-1 cursor-pointer"
                  >
                    <Download size={12} /> Download .CSV
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto max-h-52 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
                <table className="w-full text-left border-collapse text-[11px]">
                  <thead className="bg-slate-50 dark:bg-slate-800/80 sticky top-0 text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    <tr>
                      <th className="px-3 py-2 border-b border-slate-200 dark:border-slate-700">Column Header</th>
                      <th className="px-3 py-2 border-b border-slate-200 dark:border-slate-700">Accepted Aliases</th>
                      <th className="px-3 py-2 border-b border-slate-200 dark:border-slate-700">Format &amp; Example</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {CODING_SHEET_COLUMNS.map((col) => (
                      <tr key={col.key} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <td className="px-3 py-1.5 font-mono font-bold text-indigo-700 dark:text-indigo-300 whitespace-nowrap">
                          {col.key}
                          {col.required && (
                            <span className="ml-1 text-[9px] font-sans uppercase px-1.5 py-0.5 rounded bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300">
                              Req
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-1.5 text-slate-500 dark:text-slate-400 font-mono">{col.aliases}</td>
                        <td className="px-3 py-1.5 text-slate-700 dark:text-slate-200">
                          <div>{col.description}</div>
                          <code className="text-[10px] text-emerald-700 dark:text-emerald-300 break-all">
                            {col.example}
                          </code>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="p-2.5 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-300 flex flex-wrap gap-x-4 gap-y-1">
                <span>
                  <strong>Test Cases Syntax:</strong> <code>input =&gt; expected ;; nextInput =&gt; nextExpected</code>
                </span>
                <span>
                  <strong>Array Structure (Size + Elements):</strong> Put <code>n</code> on line 1, then elements on line 2 (e.g. <code>5\n1 2 3 4 5 =&gt; 3.00</code>) so students can read <code>int n = sc.nextInt(); int[] arr = new int[n];</code> one by one.
                </span>
                <span>
                  <strong>Multi-line cells:</strong> Use <code>\n</code> or <code>Input: ... Output: ...</code> separated by <code>---</code>
                </span>
                <span>
                  <strong>JSON or Numbered cols:</strong> <code>SampleInput1 / SampleOutput1 / HiddenInput1 / HiddenOutput1</code> also work.
                </span>
              </div>
            </div>
          )}

          {/* Input Source Controls */}
          <form onSubmit={handleParseSubmit} className="space-y-3">
            {sourceTab === 'gsheet' && (
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="url"
                  value={sheetUrl}
                  onChange={(e) => setSheetUrl(e.target.value)}
                  placeholder="https://docs.google.com/spreadsheets/d/... (Share: Anyone with link can view)"
                  className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-medium text-slate-900 dark:text-white"
                />
                <button
                  type="submit"
                  disabled={parsing}
                  className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-black cursor-pointer disabled:opacity-50 shrink-0"
                >
                  {parsing ? 'Fetching & Parsing...' : 'Fetch & Parse Google Sheet'}
                </button>
              </div>
            )}

            {sourceTab === 'paste' && (
              <div className="space-y-2">
                <textarea
                  rows={5}
                  value={rawText}
                  onChange={(e) => setRawText(e.target.value)}
                  placeholder="Select cells in Google Sheets or Excel (including the header row) -> Ctrl/Cmd+C -> Paste here..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-[11px] text-slate-900 dark:text-white"
                />
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={parsing}
                    className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-black cursor-pointer disabled:opacity-50"
                  >
                    {parsing ? 'Parsing Rows...' : 'Parse Pasted Table'}
                  </button>
                </div>
              </div>
            )}

            {sourceTab === 'file' && (
              <label className="flex flex-col items-center justify-center p-5 border-2 border-dashed border-indigo-300 dark:border-indigo-700/70 rounded-2xl bg-indigo-50/30 dark:bg-indigo-950/15 hover:bg-indigo-50/60 cursor-pointer transition-colors">
                <UploadCloud size={26} className="text-indigo-500 mb-1.5" />
                <span className="font-black text-slate-800 dark:text-slate-100">
                  {parsing ? 'Reading & Parsing Spreadsheet...' : 'Click to upload Coding Sheet (.csv, .tsv, .xlsx, .xls)'}
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {uploadedFileName ? `Last loaded: ${uploadedFileName}` : 'Uses the same column headers as the Google Sheet template'}
                </span>
                <input
                  type="file"
                  accept=".csv,.tsv,.xlsx,.xls"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
            )}
          </form>

          {/* Parser Warnings */}
          {warnings.length > 0 && (
            <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 space-y-1">
              <div className="font-extrabold flex items-center gap-1.5">
                <AlertTriangle size={14} /> Parser Notes ({warnings.length})
              </div>
              {warnings.slice(0, 4).map((w, i) => (
                <div key={i} className="text-[11px]">• {w}</div>
              ))}
            </div>
          )}

          {/* Parsed Questions Preview */}
          {parsedItems.length > 0 && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex items-center gap-2">
                  <CheckCircle2 size={16} className="text-emerald-500" />
                  <h4 className="font-black text-slate-900 dark:text-white text-sm">
                    Parsed SaRu IDE Problems ({selectedItems.length}/{parsedItems.length} selected)
                  </h4>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 font-bold text-slate-700 dark:text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={useSeqTitles}
                      onChange={(e) => setUseSeqTitles(e.target.checked)}
                      className="rounded text-indigo-600"
                    />
                    Auto-Prefix Titles (W{Math.max(1, Number(seqWeek) || 1)}D{Math.max(1, Number(seqDay) || 1)}T#)
                  </label>
                  <button
                    type="button"
                    onClick={() => setParsedItems((prev) => prev.map((it) => ({ ...it, selected: true })))}
                    className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 font-bold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    Select All
                  </button>
                  <button
                    type="button"
                    onClick={() => setParsedItems((prev) => prev.map((it) => ({ ...it, selected: false })))}
                    className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 font-bold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
              </div>

              {/* Stagger Schedule Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                <div className="col-span-2 sm:col-span-1">
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                    First Unlocks (IST)
                  </label>
                  <input
                    type="datetime-local"
                    value={startAt}
                    onChange={(e) => setStartAt(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-[11px]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                    Stagger Gap (mins)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={gapMinutes}
                    onChange={(e) => setGapMinutes(Number(e.target.value))}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-bold text-center"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                    Solve Window (mins)
                  </label>
                  <input
                    type="number"
                    min="5"
                    value={durationMinutes}
                    onChange={(e) => setDurationMinutes(Number(e.target.value))}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-bold text-center"
                  />
                </div>
                <label className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-bold cursor-pointer self-end h-[34px]">
                  <input
                    type="checkbox"
                    checked={markOptional}
                    onChange={(e) => setMarkOptional(e.target.checked)}
                    className="rounded text-amber-600"
                  />
                  <span className="truncate">Optional Task</span>
                </label>
              </div>

              {/* Parsed Problem Cards */}
              <div className="space-y-2.5">
                {parsedItems.map((item) => {
                  const testCases = item.codingSpec?.testCases || [];
                  const sampleCount = testCases.filter((tc) => tc.isSample).length;
                  const hiddenCount = testCases.length - sampleCount;
                  const isExpanded = expandedRowId === item._id;
                  const selectedIdx = item.selected ? selectedItems.findIndex((s) => s._id === item._id) : -1;

                  return (
                    <div
                      key={item._id}
                      className={`rounded-xl border p-3 transition-all ${
                        item.selected
                          ? 'border-indigo-300 dark:border-indigo-700 bg-white dark:bg-slate-900 shadow-sm'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 opacity-65'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 flex-1 min-w-[220px]">
                          <input
                            type="checkbox"
                            checked={item.selected}
                            onChange={(e) => updateItemField(item._id, 'selected', e.target.checked)}
                            className="w-4 h-4 rounded text-indigo-600 cursor-pointer shrink-0"
                          />
                          <div className="flex-1 min-w-0">
                            <input
                              type="text"
                              value={item.title}
                              onChange={(e) => updateItemField(item._id, 'title', e.target.value)}
                              className="w-full font-black text-slate-900 dark:text-white bg-transparent border-b border-transparent focus:border-indigo-400 outline-none text-xs sm:text-sm"
                            />
                            {useSeqTitles && selectedIdx >= 0 && (
                              <div className="text-[10px] font-mono text-indigo-600 dark:text-indigo-400">
                                Will publish as: {getEffectiveTitle(item, selectedIdx)}
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 font-bold text-[10px]">
                            {item.codingSpec?.difficulty || 'Medium'}
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 font-mono font-bold text-[10px] flex items-center gap-1">
                            <Clock size={10} /> TC: {item.codingSpec?.expectedTimeComplexity || 'O(N)'}
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-violet-50 dark:bg-violet-950/50 text-violet-700 dark:text-violet-300 font-mono font-bold text-[10px] flex items-center gap-1">
                            <Cpu size={10} /> SC: {item.codingSpec?.expectedSpaceComplexity || 'O(1)'}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                              testCases.length > 0
                                ? 'bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300'
                                : 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                            }`}
                          >
                            {sampleCount} Sample / {hiddenCount} Hidden
                          </span>
                          {mode === 'create' && onLoadSingleTask && (
                            <button
                              type="button"
                              onClick={() => handleLoadIntoSingleForm(item)}
                              className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300 font-bold text-[10px] cursor-pointer"
                            >
                              Load Into Form
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setExpandedRowId(isExpanded ? '' : item._id)}
                            className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"
                            title="Inspect description, TC/SC & test cases"
                          >
                            {isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                          </button>
                        </div>
                      </div>

                      {isExpanded && (
                        <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
                          {/* Row 1: Meta & Targets */}
                          <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                            <div>
                              <label className="block text-[10px] font-bold text-slate-400 mb-0.5">Difficulty</label>
                              <select
                                value={item.codingSpec?.difficulty || 'Medium'}
                                onChange={(e) => updateItemSpecField(item._id, 'difficulty', e.target.value)}
                                className="w-full px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-bold text-[11px]"
                              >
                                <option value="Easy">Easy</option>
                                <option value="Medium">Medium</option>
                                <option value="Hard">Hard</option>
                              </select>
                            </div>
                            <div>
                              <label className="block text-[10px] font-bold text-slate-400 mb-0.5">Expected TC</label>
                              <input
                                type="text"
                                value={item.codingSpec?.expectedTimeComplexity || ''}
                                onChange={(e) => updateItemSpecField(item._id, 'expectedTimeComplexity', e.target.value)}
                                className="w-full px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-[11px]"
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] font-bold text-slate-400 mb-0.5">Expected SC</label>
                              <input
                                type="text"
                                value={item.codingSpec?.expectedSpaceComplexity || ''}
                                onChange={(e) => updateItemSpecField(item._id, 'expectedSpaceComplexity', e.target.value)}
                                className="w-full px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-[11px]"
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] font-bold text-slate-400 mb-0.5">Max Marks</label>
                              <input
                                type="number"
                                min="1"
                                value={item.maxMarks}
                                onChange={(e) => updateItemField(item._id, 'maxMarks', Number(e.target.value) || 10)}
                                className="w-full px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-bold text-[11px]"
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] font-bold text-slate-400 mb-0.5">Category</label>
                              <select
                                value={item.category}
                                onChange={(e) => updateItemField(item._id, 'category', e.target.value)}
                                className="w-full px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-bold text-[11px]"
                              >
                                <option value="General">General</option>
                                <option value="CW">CW</option>
                                <option value="HW">HW</option>
                                <option value="Project">Project</option>
                              </select>
                            </div>
                            <label className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-bold text-[11px] cursor-pointer self-end h-[28px]">
                              <input
                                type="checkbox"
                                checked={Boolean(item.isOptional)}
                                onChange={(e) => updateItemField(item._id, 'isOptional', e.target.checked)}
                                className="rounded text-amber-600"
                              />
                              <span className="truncate">Optional</span>
                            </label>
                          </div>

                          {/* Row 2: Editable Problem Statement, Constraints & Optimal Approach */}
                          <div className="space-y-2 bg-slate-50 dark:bg-slate-800/40 p-2.5 rounded-xl border border-slate-200/70 dark:border-slate-700/60">
                            <div>
                              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-0.5">Problem Description</label>
                              <textarea
                                rows={2}
                                value={item.description}
                                onChange={(e) => updateItemField(item._id, 'description', e.target.value)}
                                placeholder="Enter full problem instructions..."
                                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-[11px] text-slate-800 dark:text-slate-200"
                              />
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              <div>
                                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-0.5">Constraints</label>
                                <textarea
                                  rows={2}
                                  value={item.codingSpec?.constraints || ''}
                                  onChange={(e) => updateItemSpecField(item._id, 'constraints', e.target.value)}
                                  placeholder="e.g. 1 <= n <= 10^5"
                                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-[11px]"
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] font-bold uppercase text-indigo-600 dark:text-indigo-400 mb-0.5">SaRu Optimal Approach Hint</label>
                                <textarea
                                  rows={2}
                                  value={item.codingSpec?.optimalApproach || ''}
                                  onChange={(e) => updateItemSpecField(item._id, 'optimalApproach', e.target.value)}
                                  placeholder="Optimal solution hint shown by SaRu AI after run/submit..."
                                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-[11px]"
                                />
                              </div>
                            </div>
                          </div>

                          {/* Row 3: Full Interactive Test Case Editor (Edit In/Out, Sample <-> Hidden, Add & Delete) */}
                          <div className="space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                                Test Cases ({testCases.length} total • {sampleCount} Sample / {hiddenCount} Hidden)
                              </span>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => addItemTestCase(item._id, true)}
                                  className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 border border-emerald-200 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300 text-[10px] font-black flex items-center gap-1 cursor-pointer"
                                >
                                  <Plus size={11} /> Add Sample Case
                                </button>
                                <button
                                  type="button"
                                  onClick={() => addItemTestCase(item._id, false)}
                                  className="px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 border border-amber-200 dark:border-amber-700 text-amber-700 dark:text-amber-300 text-[10px] font-black flex items-center gap-1 cursor-pointer"
                                >
                                  <Plus size={11} /> Add Hidden Case
                                </button>
                              </div>
                            </div>

                            {testCases.length === 0 ? (
                              <div className="p-4 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-center text-[11px] text-slate-400">
                                No test cases yet — click <b>+ Add Sample Case</b> or <b>+ Add Hidden Case</b> above.
                              </div>
                            ) : (
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                {testCases.map((tc, idx) => (
                                  <div
                                    key={idx}
                                    className={`p-2.5 rounded-xl border font-mono text-[10px] space-y-1.5 ${
                                      tc.isSample
                                        ? 'border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/30 dark:bg-emerald-950/15'
                                        : 'border-amber-200 dark:border-amber-800/70 bg-amber-50/25 dark:bg-amber-950/15'
                                    }`}
                                  >
                                    <div className="flex items-center justify-between gap-2 font-sans">
                                      <span className="font-black text-slate-700 dark:text-slate-200 text-[11px]">Case #{idx + 1}</span>
                                      <div className="flex items-center gap-1.5">
                                        <button
                                          type="button"
                                          onClick={() => updateItemTestCase(item._id, idx, 'isSample', !tc.isSample)}
                                          title="Click to switch between Sample and Hidden"
                                          className={`px-2 py-0.5 rounded-full text-[10px] font-black border cursor-pointer transition-colors ${
                                            tc.isSample
                                              ? 'bg-emerald-600 text-white border-emerald-600'
                                              : 'bg-amber-500 text-white border-amber-500'
                                          }`}
                                        >
                                          {tc.isSample ? 'Sample (Click → Hidden)' : 'Hidden (Click → Sample)'}
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => deleteItemTestCase(item._id, idx)}
                                          title="Delete test case"
                                          className="p-1 rounded-md text-rose-500 hover:bg-rose-100 dark:hover:bg-rose-950/50 cursor-pointer"
                                        >
                                          <Trash2 size={12} />
                                        </button>
                                      </div>
                                    </div>
                                    <div className="grid grid-cols-2 gap-1.5">
                                      <div>
                                        <label className="block font-sans text-[9.5px] font-bold text-slate-400 mb-0.5">Input (STDIN)</label>
                                        <textarea
                                          rows={2}
                                          value={tc.input || ''}
                                          onChange={(e) => updateItemTestCase(item._id, idx, 'input', e.target.value)}
                                          placeholder="(empty input)"
                                          className="w-full p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200 font-mono text-[10px]"
                                        />
                                      </div>
                                      <div>
                                        <label className="block font-sans text-[9.5px] font-bold text-slate-400 mb-0.5">Expected Output</label>
                                        <textarea
                                          rows={2}
                                          value={tc.expectedOutput || ''}
                                          onChange={(e) => updateItemTestCase(item._id, idx, 'expectedOutput', e.target.value)}
                                          placeholder="Expected stdout..."
                                          className="w-full p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-indigo-700 dark:text-indigo-300 font-mono text-[10px]"
                                        />
                                      </div>
                                    </div>
                                    {tc.isSample && (
                                      <input
                                        type="text"
                                        value={tc.explanation || ''}
                                        onChange={(e) => updateItemTestCase(item._id, idx, 'explanation', e.target.value)}
                                        placeholder="Optional sample explanation..."
                                        className="w-full px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-sans text-[10px] text-slate-600 dark:text-slate-300"
                                      />
                                    )}
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
            {batchName ? `Target Batch: ${batchName}` : 'Parsed problems keep TC/SC & Test Cases intact.'}
            {clusterName ? ` • ${clusterName} (Assign Cluster B from SaRu AI Workload)` : ''}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              Close
            </button>

            {mode === 'bulk' && parsedItems.length > 0 && (
              <button
                type="button"
                onClick={handleImportToBulk}
                disabled={selectedItems.length === 0}
                className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
              >
                <CheckCircle2 size={14} /> Add {selectedItems.length} to Bulk Builder
              </button>
            )}

            {mode === 'create' && parsedItems.length > 0 && (
              <>
                <button
                  type="button"
                  disabled={assigning || selectedItems.length === 0}
                  onClick={() => handleDirectBulkAssign('draft')}
                  className="px-4 py-2 rounded-xl bg-slate-700 hover:bg-slate-600 text-white font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                >
                  <FileEdit size={14} /> Save {selectedItems.length} Drafts
                </button>
                <button
                  type="button"
                  disabled={assigning || selectedItems.length === 0}
                  onClick={() => handleDirectBulkAssign('published')}
                  className="px-5 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white font-black flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-40"
                >
                  <Send size={14} />
                  {assigning ? 'Assigning...' : `Assign All ${selectedItems.length} Coding Tasks`}
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default CodingSheetImportModal;
