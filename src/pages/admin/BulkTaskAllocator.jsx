import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import Swal from 'sweetalert2';
import ReactQuill from 'react-quill-new';
import 'react-quill-new/dist/quill.snow.css';
import {
  FileSpreadsheet, CalendarClock, Play,
  Trash2, CheckCircle2, AlertTriangle, ArrowLeft, Plus, Sparkles,
  Edit3, UploadCloud, X, FileText, RefreshCw, CalendarRange
} from 'lucide-react';
import { useGlobalBatch } from '../../context/GlobalBatchContext';
import {
  assignSequentialTitlesToRows,
  buildSequentialTaskTitle,
  getNextNumberForRowStream,
  parseSequentialTaskTitle,
  resolveRowClusterMeta
} from '../../utils/taskSequence';

const formatDatetimeLocalIST = (input) => {
  if (!input) return '';
  if (input instanceof Date && !isNaN(input.getTime())) {
    const ist = new Date(input.getTime() + 5.5 * 60 * 60 * 1000);
    return ist.toISOString().slice(0, 16);
  }
  const parsed = new Date(String(input).trim());
  if (!isNaN(parsed.getTime())) {
    const ist = new Date(parsed.getTime() + 5.5 * 60 * 60 * 1000);
    return ist.toISOString().slice(0, 16);
  }
  return '';
};

const quillModules = {
  toolbar: [
    [{ 'header': [1, 2, 3, 4, 5, 6, false] }],
    [{ 'font': [] }],
    [{ 'size': ['small', false, 'large', 'huge'] }],
    ['bold', 'italic', 'underline', 'strike'],
    [{ 'color': [] }, { 'background': [] }],
    [{ 'script': 'sub'}, { 'script': 'super' }],
    [{ 'list': 'ordered'}, { 'list': 'bullet' }, { 'list': 'check' }],
    [{ 'indent': '-1' }, { 'indent': '+1' }],
    [{ 'align': [] }],
    ['blockquote', 'code-block'],
    ['link', 'image', 'video'],
    ['clean']
  ]
};

const stripHtml = (html) => {
  if (!html) return '';
  return String(html).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
};

const BulkTaskAllocator = () => {
  const navigate = useNavigate();
  const { selectedBatchId, selectedBatchName, batchesList } = useGlobalBatch();

  const effectiveBatchId = (selectedBatchId && selectedBatchId !== 'all')
    ? selectedBatchId
    : (batchesList[0]?._id || '');
  const effectiveBatchName = (selectedBatchId && selectedBatchId !== 'all')
    ? (selectedBatchName || batchesList.find(b => b._id === effectiveBatchId)?.batchName || 'Selected Batch')
    : (batchesList.find(b => b._id === effectiveBatchId)?.batchName || 'No Batch Selected');

  const [submitting, setSubmitting] = useState(false);
  const [tasks, setTasks] = useState([]);
  const [clusters, setClusters] = useState([]);
  const [defaultClusterId, setDefaultClusterId] = useState('');
  const [defaultCategory, setDefaultCategory] = useState('General');
  const [defaultMarks, setDefaultMarks] = useState(10);
  const [editingDescRow, setEditingDescRow] = useState(null);
  const [uploadingRowId, setUploadingRowId] = useState(null);
  const [seqInfo, setSeqInfo] = useState(null);
  const [seqWeek, setSeqWeek] = useState('');
  const [seqDay, setSeqDay] = useState('');

  useEffect(() => {
    if (!effectiveBatchId) {
      setClusters([]);
      setDefaultClusterId('');
      setSeqInfo(null);
      return;
    }
    axios.get(`/clusters?batchId=${effectiveBatchId}`)
      .then(res => setClusters(res.data?.clusters || []))
      .catch(() => setClusters([]));
  }, [effectiveBatchId]);

  useEffect(() => {
    if (!effectiveBatchId) return;
    let active = true;
    const params = new URLSearchParams({ batchId: effectiveBatchId });
    if (seqWeek) params.set('week', seqWeek);
    if (seqDay) params.set('day', seqDay);
    axios.get(`/tasks/sequence-info?${params.toString()}`)
      .then(res => {
        if (!active) return;
        const info = res.data;
        setSeqInfo(info);
        if (!seqWeek && info?.week) setSeqWeek(String(info.week));
        if (!seqDay && info?.day) setSeqDay(String(info.day));
      })
      .catch(() => {});
    return () => { active = false; };
  }, [effectiveBatchId, seqWeek, seqDay]);

  const activeWeekNum = Math.max(1, Number(seqWeek) || Number(seqInfo?.week) || 1);
  const activeDayNum = Math.max(1, Number(seqDay) || Number(seqInfo?.day) || 1);
  const dbNextNumbers = seqInfo?.nextNumbers || {};

  // Auto-stagger controls
  const [staggerStart, setStaggerStart] = useState(() => {
    const d = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
    return d.toISOString().slice(0, 16);
  });
  const [staggerIntervalMinutes, setStaggerIntervalMinutes] = useState(5);
  const [deadlineOffsetMinutes, setDeadlineOffsetMinutes] = useState(20);

  const handleAutoStagger = () => {
    if (tasks.length === 0) return;
    if (!staggerStart) {
      return Swal.fire('Select Start Time', 'Please pick a starting date & time.', 'warning');
    }

    const baseMs = new Date(`${staggerStart}:00+05:30`).getTime();
    const intervalMs = Number(staggerIntervalMinutes) * 60000;
    const deadlineMs = Number(deadlineOffsetMinutes) * 60000;

    setTasks(prev => prev.map((t, idx) => {
      const unlockMs = baseMs + idx * intervalMs;
      const dueMs = unlockMs + deadlineMs;
      return {
        ...t,
        scheduledAt: formatDatetimeLocalIST(new Date(unlockMs)),
        dueDate: formatDatetimeLocalIST(new Date(dueMs))
      };
    }));

    Swal.fire({
      icon: 'success',
      title: 'Schedules Staggered!',
      text: `${tasks.length} tasks scheduled sequentially every ${staggerIntervalMinutes} min.`,
      timer: 1500,
      showConfirmButton: false
    });
  };

  const updateTaskRow = (localId, field, value) => {
    setTasks(prev => {
      if (field === 'clusterId') {
        const otherRows = prev.filter(r => r._localId !== localId);
        return prev.map(t => {
          if (t._localId !== localId) return t;
          const updatedRow = { ...t, clusterId: value, clusterName: '' };
          if (!updatedRow.title.trim() || parseSequentialTaskTitle(updatedRow.title)) {
            const meta = resolveRowClusterMeta(updatedRow, clusters, defaultClusterId);
            const nextNum = getNextNumberForRowStream({
              rows: otherRows,
              streamKey: meta.streamKey,
              week: activeWeekNum,
              day: activeDayNum,
              dbNextNumbers,
              clusters,
              defaultClusterId
            });
            updatedRow.title = buildSequentialTaskTitle({
              week: activeWeekNum,
              day: activeDayNum,
              taskNumber: nextNum,
              clusterName: meta.clusterName
            });
          }
          return updatedRow;
        });
      }
      return prev.map(t => t._localId === localId ? { ...t, [field]: value } : t);
    });
  };

  const handleDefaultClusterChange = (nextClusterId) => {
    setDefaultClusterId(nextClusterId);
    setTasks(prev => {
      if (prev.length === 0) return prev;
      // Re-sequence rows that inherit the default cluster and currently use sequence/empty titles
      const normalized = prev.map(r => (r.clusterId ? r : { ...r, clusterName: '' }));
      const updated = assignSequentialTitlesToRows({
        rows: normalized,
        week: activeWeekNum,
        day: activeDayNum,
        dbNextNumbers,
        clusters,
        defaultClusterId: nextClusterId,
        onlyEmpty: false
      });
      return prev.map((orig, idx) => {
        if (orig.clusterId || (orig.title.trim() && !parseSequentialTaskTitle(orig.title))) {
          return orig;
        }
        return { ...orig, title: updated[idx].title };
      });
    });
  };

  const handleAutoSequenceAll = () => {
    if (tasks.length === 0) return;
    setTasks(prev => assignSequentialTitlesToRows({
      rows: prev,
      week: activeWeekNum,
      day: activeDayNum,
      dbNextNumbers,
      clusters,
      defaultClusterId,
      onlyEmpty: false
    }));
  };

  const handleDefaultCategoryChange = (nextCategory) => {
    setDefaultCategory(nextCategory);
    setTasks(prev => prev.map(t => ({ ...t, category: nextCategory })));
  };

  const handleDefaultMarksChange = (rawVal) => {
    setDefaultMarks(rawVal);
    const num = Number(rawVal);
    if (num > 0) {
      setTasks(prev => prev.map(t => ({ ...t, maxMarks: num })));
    }
  };

  const removeTaskRow = (localId) => {
    setTasks(prev => prev.filter(t => t._localId !== localId));
  };

  const handleRowFileUpload = async (localId, file) => {
    if (!file) return;
    setUploadingRowId(localId);
    try {
      const uploadData = new FormData();
      uploadData.append('file', file);
      const res = await axios.post('/upload', uploadData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      updateTaskRow(localId, 'fileUrl', res.data.url || '');
      Swal.fire({ icon: 'success', title: 'File Uploaded', text: file.name, timer: 1200, showConfirmButton: false });
    } catch (err) {
      Swal.fire('Upload Failed', err.response?.data?.message || 'Could not upload file.', 'error');
    } finally {
      setUploadingRowId(null);
    }
  };

  const addEmptyRow = () => {
    setTasks(prev => {
      const dummyRow = { clusterId: '', clusterName: '' };
      const meta = resolveRowClusterMeta(dummyRow, clusters, defaultClusterId);
      const nextNum = getNextNumberForRowStream({
        rows: prev,
        streamKey: meta.streamKey,
        week: activeWeekNum,
        day: activeDayNum,
        dbNextNumbers,
        clusters,
        defaultClusterId
      });
      const autoTitle = buildSequentialTaskTitle({
        week: activeWeekNum,
        day: activeDayNum,
        taskNumber: nextNum,
        clusterName: meta.clusterName
      });
      return [
        ...prev,
        {
          _localId: `row_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          title: autoTitle,
          description: '',
          category: defaultCategory,
          taskType: 'text',
          linkUrl: '',
          fileUrl: '',
          maxMarks: Number(defaultMarks) > 0 ? Number(defaultMarks) : 10,
          scheduledAt: staggerStart,
          dueDate: '',
          requiredLinks: '',
          clusterId: ''
        }
      ];
    });
  };

  const validationStats = useMemo(() => {
    let valid = 0;
    let invalid = 0;
    tasks.forEach(t => {
      if (t.title.trim() && t.dueDate) valid++;
      else invalid++;
    });
    return { valid, invalid };
  }, [tasks]);

  const handleBulkScheduleSubmit = async () => {
    if (!effectiveBatchId) {
      return Swal.fire('No Batch Selected', 'Please select a batch from the top global batch switcher.', 'warning');
    }
    if (tasks.length === 0) {
      return Swal.fire('No Tasks', 'Click Add Row to add at least one task first.', 'warning');
    }
    if (validationStats.invalid > 0) {
      return Swal.fire('Incomplete Rows', `${validationStats.invalid} row(s) are missing a Title or Deadline. Please fill or remove them.`, 'warning');
    }

    const confirmRes = await Swal.fire({
      title: `Schedule ${tasks.length} Tasks?`,
      text: `All ${tasks.length} tasks will be allocated to "${effectiveBatchName}" and automatically unlock one-by-one at their scheduled times.`,
      icon: 'question',
      showCancelButton: true,
      confirmButtonColor: '#4f46e5',
      confirmButtonText: `Yes, Schedule ${tasks.length} Tasks`
    });
    if (!confirmRes.isConfirmed) return;

    setSubmitting(true);
    try {
      const { data } = await axios.post('/tasks/bulk', {
        batchId: effectiveBatchId,
        clusterId: defaultClusterId || null,
        tasks
      });
      await Swal.fire({
        icon: 'success',
        title: 'Bulk Tasks Scheduled!',
        text: `${data.createdCount} task(s) scheduled successfully for "${effectiveBatchName}".`,
        confirmButtonColor: '#10b981'
      });
      navigate('/tasks');
    } catch (err) {
      Swal.fire('Scheduling Failed', err.response?.data?.message || 'Could not schedule tasks.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-3">
      {/* Compact Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <button
            onClick={() => navigate('/tasks')}
            className="p-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            title="Back to Task Management"
          >
            <ArrowLeft size={16} />
          </button>
          <h1 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
            <FileSpreadsheet className="text-indigo-500" size={20} />
            Bulk Task Allocator &amp; Scheduler
          </h1>
        </div>
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-xl bg-indigo-50/80 dark:bg-indigo-950/40 border border-indigo-200/80 dark:border-indigo-800/60 text-xs">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Batch:</span>
          <span className="font-extrabold text-indigo-700 dark:text-indigo-300 truncate max-w-[260px]">{effectiveBatchName}</span>
        </div>
      </div>

      {/* Compact Single Control Strip: Defaults + Stagger Schedule */}
      <div className="glass-panel p-3.5 rounded-2xl border border-slate-200 dark:border-slate-700/70">
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-12 gap-2.5 items-end text-xs">
          {clusters.length > 0 && (
            <div className="col-span-2 sm:col-span-2 lg:col-span-2">
              <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                Default Cluster
              </label>
              <select
                value={defaultClusterId}
                onChange={(e) => handleDefaultClusterChange(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-white cursor-pointer"
              >
                <option value="">All Clusters</option>
                {clusters.map(c => (
                  <option key={c._id} value={c._id}>{c.name} ({c.studentCount || 0})</option>
                ))}
              </select>
            </div>
          )}

          <div className="col-span-1 lg:col-span-1">
            <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
              Category
            </label>
            <select
              value={defaultCategory}
              onChange={(e) => handleDefaultCategoryChange(e.target.value)}
              className="w-full px-2 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-white cursor-pointer"
            >
              <option value="General">General</option>
              <option value="CW">CW</option>
              <option value="HW">HW</option>
              <option value="Project">Project</option>
            </select>
          </div>

          <div className="col-span-1 lg:col-span-1">
            <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
              Marks
            </label>
            <input
              type="number"
              min="1"
              value={defaultMarks}
              onChange={(e) => handleDefaultMarksChange(e.target.value)}
              onBlur={() => {
                if (!Number(defaultMarks) || Number(defaultMarks) < 1) {
                  handleDefaultMarksChange(10);
                }
              }}
              className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-white text-center"
            />
          </div>

          <div className={clusters.length > 0 ? 'col-span-2 sm:col-span-2 lg:col-span-3' : 'col-span-2 sm:col-span-2 lg:col-span-4'}>
            <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1 flex items-center gap-1">
              <CalendarClock size={11} className="text-indigo-500" /> First Unlocks At (IST)
            </label>
            <input
              type="datetime-local"
              value={staggerStart}
              onChange={(e) => setStaggerStart(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-bold text-slate-800 dark:text-white"
            />
          </div>

          <div className="col-span-1 lg:col-span-1">
            <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Every (m)</label>
            <input
              type="number"
              min="1"
              value={staggerIntervalMinutes}
              onChange={(e) => setStaggerIntervalMinutes(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 text-xs font-bold text-slate-800 dark:text-white text-center"
            />
          </div>

          <div className="col-span-1 lg:col-span-1">
            <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Due (m)</label>
            <input
              type="number"
              min="1"
              value={deadlineOffsetMinutes}
              onChange={(e) => setDeadlineOffsetMinutes(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 text-xs font-bold text-slate-800 dark:text-white text-center"
            />
          </div>

          <div className={clusters.length > 0 ? 'col-span-2 sm:col-span-4 lg:col-span-3' : 'col-span-2 sm:col-span-4 lg:col-span-4'}>
            <button
              onClick={handleAutoStagger}
              disabled={tasks.length === 0}
              className="w-full py-1.5 px-3 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 hover:bg-indigo-100 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-700 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40"
            >
              <Sparkles size={13} /> Apply Schedule
            </button>
          </div>
        </div>
      </div>

      {/* Step 2: Editable Preview Table */}
      <div className="glass-panel rounded-2xl border border-slate-200 dark:border-slate-700/70 overflow-hidden">
        <div className="px-4 py-3 bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-3">
            <h2 className="text-sm font-black text-slate-900 dark:text-white">
              Bulk Tasks Preview ({tasks.length})
            </h2>
            {tasks.length > 0 && (
              <div className="flex items-center gap-2 text-xs">
                <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 font-bold flex items-center gap-1">
                  <CheckCircle2 size={12} /> {validationStats.valid} Valid
                </span>
                {validationStats.invalid > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-600 dark:text-rose-300 font-bold flex items-center gap-1">
                    <AlertTriangle size={12} /> {validationStats.invalid} Incomplete
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Week & Day Sequence Setup Controls */}
            <div className="flex flex-wrap items-center gap-2 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs">
              <CalendarRange size={13} className="text-indigo-500 shrink-0" />
              <span className="font-bold text-slate-500 dark:text-slate-400">
                {seqInfo?.autoPrefix ? `Profile: ${seqInfo.autoPrefix}` : 'Seq:'}
              </span>
              <label className="inline-flex items-center gap-1 font-bold text-slate-700 dark:text-slate-200">
                <span>W</span>
                <input
                  type="number"
                  min="1"
                  value={seqWeek || activeWeekNum}
                  onChange={(e) => setSeqWeek(e.target.value)}
                  className="w-11 px-1 py-0.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-center font-mono text-xs"
                />
              </label>
              <label className="inline-flex items-center gap-1 font-bold text-slate-700 dark:text-slate-200">
                <span>D</span>
                <input
                  type="number"
                  min="1"
                  max="7"
                  value={seqDay || activeDayNum}
                  onChange={(e) => setSeqDay(e.target.value)}
                  className="w-11 px-1 py-0.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-center font-mono text-xs"
                />
              </label>
              {seqInfo?.autoPrefix && (`W${activeWeekNum}D${activeDayNum}` !== seqInfo.autoPrefix) && (
                <button
                  type="button"
                  onClick={() => {
                    setSeqWeek(String(seqInfo.autoWeek));
                    setSeqDay(String(seqInfo.autoDay));
                  }}
                  className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                >
                  Reset
                </button>
              )}
            </div>
            {tasks.length > 0 && (
              <button
                type="button"
                onClick={handleAutoSequenceAll}
                className="px-3 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 hover:bg-indigo-100 border border-indigo-200 dark:border-indigo-700 text-xs font-bold text-indigo-700 dark:text-indigo-300 flex items-center gap-1 cursor-pointer"
                title="Re-generate all row titles in W#D#T# sequence (with C_A/C_B suffix for clusters)"
              >
                <RefreshCw size={13} /> Auto-Sequence ({`W${activeWeekNum}D${activeDayNum}`})
              </button>
            )}
            <button
              onClick={addEmptyRow}
              className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1 cursor-pointer"
            >
              <Plus size={14} /> Add Row
            </button>
            <button
              onClick={handleBulkScheduleSubmit}
              disabled={submitting || tasks.length === 0 || validationStats.invalid > 0}
              className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-40 shadow-md"
            >
              <Play size={14} /> {submitting ? 'Scheduling...' : `Schedule All ${tasks.length} Tasks`}
            </button>
          </div>
        </div>

        {tasks.length === 0 ? (
          <div className="p-12 text-center text-xs text-slate-500">
            Click <b>Add Row</b> to start building your sequential bulk task schedule.
          </div>
        ) : (
          <div className="p-4 space-y-3">
            {[...tasks].reverse().map((t, revIdx) => {
              const seqNum = tasks.length - revIdx;
              return (
              <div
                key={t._localId}
                className="rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white/70 dark:bg-slate-900/60 p-4 space-y-3 hover:border-indigo-300 dark:hover:border-indigo-700/70 transition-colors"
              >
                {/* Row 1: Index, Title, Target Cluster, Category, Type, Marks, Remove */}
                <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                  <div className={clusters.length > 0 ? 'md:col-span-4' : 'md:col-span-6'}>
                    <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                      #{seqNum} Task Title *
                    </label>
                    <input
                      type="text"
                      value={t.title}
                      onChange={(e) => updateTaskRow(t._localId, 'title', e.target.value)}
                      placeholder={`e.g. W${activeWeekNum}D${activeDayNum}T1`}
                      className={`w-full px-3 py-2 rounded-xl border text-xs font-semibold bg-white dark:bg-slate-900 ${
                        !t.title.trim() ? 'border-rose-400' : 'border-slate-200 dark:border-slate-700'
                      }`}
                    />
                  </div>
                  {clusters.length > 0 && (
                    <div className="md:col-span-2">
                      <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Cluster</label>
                      <select
                        value={t.clusterId || (t.clusterName ? (clusters.find(c => c.name.trim().toLowerCase() === t.clusterName.trim().toLowerCase())?._id || '') : '')}
                        onChange={(e) => updateTaskRow(t._localId, 'clusterId', e.target.value)}
                        className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold cursor-pointer"
                      >
                        <option value="">
                          {defaultClusterId
                            ? `Default (${clusters.find(c => c._id === defaultClusterId)?.name || 'Cluster'})`
                            : 'Common (All)'}
                        </option>
                        {defaultClusterId && <option value="common">Common (All)</option>}
                        {clusters.map(c => (
                          <option key={c._id} value={c._id}>{c.name}</option>
                        ))}
                      </select>
                    </div>
                  )}
                  <div className="md:col-span-2">
                    <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Category</label>
                    <select
                      value={t.category}
                      onChange={(e) => updateTaskRow(t._localId, 'category', e.target.value)}
                      className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold"
                    >
                      <option value="General">General</option>
                      <option value="CW">CW</option>
                      <option value="HW">HW</option>
                      <option value="Project">Project</option>
                    </select>
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Format</label>
                    <select
                      value={t.taskType}
                      onChange={(e) => updateTaskRow(t._localId, 'taskType', e.target.value)}
                      className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold"
                    >
                      <option value="text">Text</option>
                      <option value="link">Link</option>
                      <option value="file">File</option>
                    </select>
                  </div>
                  <div className="md:col-span-1">
                    <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Marks</label>
                    <input
                      type="number"
                      min="1"
                      value={t.maxMarks}
                      onChange={(e) => updateTaskRow(t._localId, 'maxMarks', Number(e.target.value))}
                      className="w-full px-2 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-center"
                    />
                  </div>
                  <div className="md:col-span-1 flex justify-end">
                    <button
                      onClick={() => removeTaskRow(t._localId)}
                      className="p-2 rounded-xl text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 border border-transparent hover:border-rose-200 dark:hover:border-rose-800/50 cursor-pointer"
                      title="Remove task"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>

                {/* Row 2: Instructions/Link/File, Unlock Schedule, Deadline, Submission Links */}
                <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-start">
                  <div className="md:col-span-5">
                    <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                      {t.taskType === 'link' ? 'Link URL & Note' : t.taskType === 'file' ? 'Instruction File' : 'Task Instructions / Description'}
                    </label>
                    {t.taskType === 'text' && (
                      <div className="flex items-start gap-2">
                        <textarea
                          rows={2}
                          value={stripHtml(t.description)}
                          onChange={(e) => updateTaskRow(t._localId, 'description', e.target.value)}
                          placeholder="Enter task instructions / description..."
                          className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs resize-y min-h-[54px]"
                        />
                        <button
                          type="button"
                          onClick={() => setEditingDescRow({ _localId: t._localId, title: t.title || `Task #${seqNum}`, description: t.description || '' })}
                          className="shrink-0 px-2.5 py-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 hover:bg-indigo-100 text-indigo-600 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                          title="Open Rich Text Editor"
                        >
                          <Edit3 size={13} /> Rich
                        </button>
                      </div>
                    )}
                    {t.taskType === 'link' && (
                      <div className="space-y-1.5">
                        <input
                          type="url"
                          value={t.linkUrl || ''}
                          onChange={(e) => updateTaskRow(t._localId, 'linkUrl', e.target.value)}
                          placeholder="https://example.com/assignment"
                          className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                        />
                        <input
                          type="text"
                          value={stripHtml(t.description)}
                          onChange={(e) => updateTaskRow(t._localId, 'description', e.target.value)}
                          placeholder="Optional short instructions..."
                          className="w-full px-3 py-1.5 rounded-xl border border-slate-200/70 dark:border-slate-700/70 bg-white dark:bg-slate-900 text-[11px] text-slate-500"
                        />
                      </div>
                    )}
                    {t.taskType === 'file' && (
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={t.fileUrl || ''}
                          onChange={(e) => updateTaskRow(t._localId, 'fileUrl', e.target.value)}
                          placeholder="File URL or upload ->"
                          className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                        />
                        <label className="shrink-0 px-3 py-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 hover:bg-indigo-100 text-indigo-600 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 text-[11px] font-bold flex items-center gap-1 cursor-pointer">
                          <UploadCloud size={13} />
                          {uploadingRowId === t._localId ? '...' : 'Upload'}
                          <input
                            type="file"
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) handleRowFileUpload(t._localId, f);
                              e.target.value = '';
                            }}
                          />
                        </label>
                      </div>
                    )}
                  </div>

                  <div className="md:col-span-2">
                    <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Unlock (IST)</label>
                    <input
                      type="datetime-local"
                      value={t.scheduledAt}
                      onChange={(e) => updateTaskRow(t._localId, 'scheduledAt', e.target.value)}
                      className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    />
                  </div>

                  <div className="md:col-span-2">
                    <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Deadline (IST) *</label>
                    <input
                      type="datetime-local"
                      value={t.dueDate}
                      onChange={(e) => updateTaskRow(t._localId, 'dueDate', e.target.value)}
                      className={`w-full px-2.5 py-2 rounded-xl border text-xs bg-white dark:bg-slate-900 ${
                        !t.dueDate ? 'border-rose-400' : 'border-slate-200 dark:border-slate-700'
                      }`}
                    />
                  </div>

                  <div className="md:col-span-3">
                    <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Submission Links</label>
                    <input
                      type="text"
                      value={t.requiredLinks}
                      onChange={(e) => updateTaskRow(t._localId, 'requiredLinks', e.target.value)}
                      placeholder="GitHub Repo, Live Link..."
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    />
                  </div>
                </div>
              </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Rich Text Instructions Modal */}
      {editingDescRow && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-3xl w-full max-w-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileText size={18} className="text-indigo-500" />
                <div>
                  <h3 className="text-sm font-black text-slate-900 dark:text-white">Task Instructions (Rich Text)</h3>
                  <p className="text-[11px] text-slate-500 truncate max-w-md">{editingDescRow.title}</p>
                </div>
              </div>
              <button
                onClick={() => setEditingDescRow(null)}
                className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <div className="p-5 overflow-y-auto flex-1">
              <div className="bg-white dark:bg-slate-950 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700">
                <ReactQuill
                  theme="snow"
                  value={editingDescRow.description}
                  onChange={(val) => setEditingDescRow(prev => ({ ...prev, description: val }))}
                  modules={quillModules}
                  className="h-[340px] mb-14"
                />
              </div>
            </div>
            <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2 bg-slate-50 dark:bg-slate-800/50">
              <button
                onClick={() => setEditingDescRow(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  updateTaskRow(editingDescRow._localId, 'description', editingDescRow.description);
                  setEditingDescRow(null);
                }}
                className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black cursor-pointer"
              >
                Save Instructions
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default BulkTaskAllocator;
