import { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import axios from 'axios';
import Swal from 'sweetalert2';
import ReactQuill from 'react-quill-new';
import 'react-quill-new/dist/quill.snow.css';
import {
  FileSpreadsheet, CalendarClock, Play,
  Trash2, CheckCircle2, AlertTriangle, ArrowLeft, Plus, Sparkles,
  Edit3, UploadCloud, X, FileText, RefreshCw, CalendarRange, Copy, FileEdit, Search, Code2, Loader2, Coffee
} from 'lucide-react';
import CodingSheetImportModal from '../../components/CodingSheetImportModal';
import { formatDatetimeLocalIST } from '../../utils/codingSheetTemplate';
import {
  buildStaggeredSchedule,
  formatIstClockFromMs,
  formatTime12h
} from '../../utils/taskScheduleHelper';
import { useGlobalBatch } from '../../context/GlobalBatchContext';
import {
  assignSequentialTitlesToRows,
  buildSequentialTaskTitle,
  getNextNumberForRowStream,
  parseSequentialTaskTitle,
  resolveRowClusterMeta
} from '../../utils/taskSequence';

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
  return String(html)
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
};

const BulkTaskAllocator = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { selectedBatchId, selectedBatchName, batchesList } = useGlobalBatch();

  const effectiveBatchId = (selectedBatchId && selectedBatchId !== 'all')
    ? selectedBatchId
    : (batchesList[0]?._id || '');
  const effectiveBatchName = (selectedBatchId && selectedBatchId !== 'all')
    ? (selectedBatchName || batchesList.find(b => b._id === effectiveBatchId)?.batchName || 'Selected Batch')
    : (batchesList.find(b => b._id === effectiveBatchId)?.batchName || 'No Batch Selected');

  const [submitting, setSubmitting] = useState(false);
  const [submitMode, setSubmitMode] = useState(null); // 'published' | 'draft' | null
  const [tasks, setTasks] = useState(() => {
    const preloaded = location.state?.preloadTasks;
    if (!Array.isArray(preloaded) || preloaded.length === 0) return [];
    return preloaded.map((d, idx) => ({
      _localId: `draft_${d._id}_${idx}`,
      existingTaskId: d._id,
      isDraftRow: d.status === 'draft',
      title: d.title || '',
      description: d.description || '',
      category: d.category || 'General',
      taskType: d.taskType || 'text',
      linkUrl: d.linkUrl || '',
      fileUrl: d.fileUrl || '',
      maxMarks: Number(d.maxMarks) > 0 ? Number(d.maxMarks) : 10,
      scheduledAt: formatDatetimeLocalIST(d.scheduledAt),
      dueDate: formatDatetimeLocalIST(d.dueDate),
      requiredLinks: Array.isArray(d.requiredLinks) ? d.requiredLinks.map(l => l.label || l).filter(Boolean).join(', ') : '',
      clusterId: d.clusterId?._id || d.clusterId || 'common',
      workloadCategory: d.workloadCategory || 'auto',
      isOptional: Boolean(d.isOptional),
      codingSpec: d.codingSpec || null
    }));
  });
  const [clusters, setClusters] = useState([]);
  const [defaultClusterId, setDefaultClusterId] = useState('');
  const [defaultCategory, setDefaultCategory] = useState('General');
  const [defaultMarks, setDefaultMarks] = useState(10);
  const [defaultIsOptional, setDefaultIsOptional] = useState(false);
  const [editingDescRow, setEditingDescRow] = useState(null);
  const [uploadingRowId, setUploadingRowId] = useState(null);
  const [seqInfo, setSeqInfo] = useState(null);
  const [seqWeek, setSeqWeek] = useState('');
  const [seqDay, setSeqDay] = useState('');
  const [cloneModalOpen, setCloneModalOpen] = useState(false);
  const [cloneLoading, setCloneLoading] = useState(false);
  const [existingTasksList, setExistingTasksList] = useState([]);
  const [selectedCloneIds, setSelectedCloneIds] = useState([]);
  const [cloneSearch, setCloneSearch] = useState('');
  const [cloneSourceClusterFilter, setCloneSourceClusterFilter] = useState('all');
  const [cloneCategoryFilter, setCloneCategoryFilter] = useState('all');
  const [cloneStatusFilter, setCloneStatusFilter] = useState('all');
  const [cloneOpenedAtMs, setCloneOpenedAtMs] = useState(0);
  const [cloneTargetClusterId, setCloneTargetClusterId] = useState('__default__');
  const [codingSheetModalOpen, setCodingSheetModalOpen] = useState(false);
  const [editingCodingRow, setEditingCodingRow] = useState(null);

  useEffect(() => {
    if (!effectiveBatchId) {
      setClusters([]);
      setDefaultClusterId('');
      setSeqInfo(null);
      return;
    }
    axios.get(`/clusters?batchId=${effectiveBatchId}`)
      .then(res => {
        const list = res.data?.clusters || [];
        setClusters(list);
        const clusterA = list.find(c => c.workloadType === 'A' || /cluster\s*a/i.test(c.name || ''));
        if (clusterA) {
          setDefaultClusterId(clusterA._id);
          setTasks(prev => prev.map(r => ({ ...r, clusterId: clusterA._id, clusterName: clusterA.name })));
        }
      })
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
  const [breakPoints, setBreakPoints] = useState(() => {
    try {
      const saved = localStorage.getItem('ssms_bulk_task_breakpoints_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore storage read failures
    }
    return [];
  });
  const [avoidDeadlineOverlap, setAvoidDeadlineOverlap] = useState(false);
  const breakIdCounterRef = useRef(0);

  useEffect(() => {
    try {
      localStorage.setItem('ssms_bulk_task_breakpoints_v1', JSON.stringify(breakPoints));
    } catch {
      // ignore storage write failures
    }
  }, [breakPoints]);

  const addBreakPoint = (preset = null) => {
    breakIdCounterRef.current += 1;
    const id = `bp_${breakIdCounterRef.current}_${breakPoints.length + 1}`;
    const nextBp = preset
      ? { id, label: preset.label, startTime: preset.startTime, endTime: preset.endTime, enabled: true }
      : { id, label: `Break ${breakPoints.length + 1}`, startTime: '13:00', endTime: '14:00', enabled: true };
    setBreakPoints(prev => [...prev, nextBp]);
  };

  const updateBreakPoint = (id, patch) => {
    setBreakPoints(prev => prev.map(bp => (bp.id === id ? { ...bp, ...patch } : bp)));
  };

  const removeBreakPoint = (id) => {
    setBreakPoints(prev => prev.filter(bp => bp.id !== id));
  };

  const schedulePreview = useMemo(() => {
    return buildStaggeredSchedule({
      count: tasks.length,
      startIst: staggerStart,
      intervalMinutes: staggerIntervalMinutes,
      deadlineOffsetMinutes,
      breakPoints,
      avoidDeadlineOverlap,
    });
  }, [tasks.length, staggerStart, staggerIntervalMinutes, deadlineOffsetMinutes, breakPoints, avoidDeadlineOverlap]);

  const handleAutoStagger = () => {
    if (tasks.length === 0) return;
    if (!staggerStart) {
      return Swal.fire('Select Start Time', 'Please pick a starting date & time.', 'warning');
    }

    const { slots, skippedBreakLabels } = buildStaggeredSchedule({
      count: tasks.length,
      startIst: staggerStart,
      intervalMinutes: staggerIntervalMinutes,
      deadlineOffsetMinutes,
      breakPoints,
      avoidDeadlineOverlap,
    });

    if (slots.length !== tasks.length) {
      return Swal.fire('Invalid Start Time', 'Please pick a valid starting date & time.', 'warning');
    }

    setTasks(prev => prev.map((t, idx) => ({
      ...t,
      scheduledAt: slots[idx].scheduledAt,
      dueDate: slots[idx].dueDate
    })));

    const skipSummary = skippedBreakLabels.length > 0
      ? ` Skipped break${skippedBreakLabels.length > 1 ? 's' : ''}: ${skippedBreakLabels.join(', ')}.`
      : '';

    Swal.fire({
      icon: 'success',
      title: 'Schedules Staggered!',
      text: `${tasks.length} tasks scheduled sequentially every ${staggerIntervalMinutes} min.${skipSummary}`,
      timer: 1800,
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

  const handleDefaultOptionalChange = (checked) => {
    setDefaultIsOptional(checked);
    setTasks(prev => prev.map(t => ({ ...t, isOptional: checked })));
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
          clusterId: '',
          workloadCategory: 'auto',
          isOptional: defaultIsOptional
        }
      ];
    });
  };

  const cloneRow = (sourceRow) => {
    setTasks(prev => {
      const meta = resolveRowClusterMeta(sourceRow, clusters, defaultClusterId);
      const nextNum = getNextNumberForRowStream({
        rows: prev,
        streamKey: meta.streamKey,
        week: activeWeekNum,
        day: activeDayNum,
        dbNextNumbers,
        clusters,
        defaultClusterId
      });
      const nextTitle = buildSequentialTaskTitle({
        week: activeWeekNum,
        day: activeDayNum,
        taskNumber: nextNum,
        clusterName: meta.clusterName
      });
      return [
        ...prev,
        {
          ...sourceRow,
          _localId: `row_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          existingTaskId: undefined,
          isDraftRow: false,
          title: nextTitle
        }
      ];
    });
  };

  const handleOpenCloneModal = async () => {
    if (!effectiveBatchId) {
      return Swal.fire('No Batch Selected', 'Please select a batch first.', 'warning');
    }
    setCloneModalOpen(true);
    setSelectedCloneIds([]);
    setCloneSearch('');
    setCloneSourceClusterFilter('all');
    setCloneCategoryFilter('all');
    setCloneStatusFilter('all');
    setCloneOpenedAtMs(Date.now());
    setCloneTargetClusterId('__default__');
    setCloneLoading(true);
    try {
      const { data } = await axios.get(`/tasks?batchId=${effectiveBatchId}`);
      setExistingTasksList(Array.isArray(data) ? data : []);
    } catch {
      Swal.fire('Error', 'Could not load existing batch tasks.', 'error');
      setCloneModalOpen(false);
    } finally {
      setCloneLoading(false);
    }
  };

  const filteredCloneTasks = useMemo(() => {
    const q = cloneSearch.trim().toLowerCase();
    return existingTasksList.filter(t => {
      if (q) {
        const titleHit = (t.title || '').toLowerCase().includes(q);
        const descHit = stripHtml(t.description || '').toLowerCase().includes(q);
        if (!titleHit && !descHit) return false;
      }

      const taskCid = String(t.clusterId?._id || t.clusterId || '');
      if (cloneSourceClusterFilter === 'common') {
        if (taskCid) return false;
      } else if (cloneSourceClusterFilter !== 'all') {
        if (taskCid !== cloneSourceClusterFilter) return false;
      }

      if (cloneCategoryFilter !== 'all') {
        if ((t.category || 'General') !== cloneCategoryFilter) return false;
      }

      if (cloneStatusFilter !== 'all') {
        const isDraft = t.status === 'draft';
        const isScheduled = !isDraft && t.scheduledAt && new Date(t.scheduledAt).getTime() > cloneOpenedAtMs;
        const isLive = !isDraft && !isScheduled;
        if (cloneStatusFilter === 'draft' && !isDraft) return false;
        if (cloneStatusFilter === 'scheduled' && !isScheduled) return false;
        if (cloneStatusFilter === 'live' && !isLive) return false;
      }

      return true;
    });
  }, [existingTasksList, cloneSearch, cloneSourceClusterFilter, cloneCategoryFilter, cloneStatusFilter, cloneOpenedAtMs]);

  const handleConfirmCloneImport = () => {
    const selected = existingTasksList.filter(t => selectedCloneIds.includes(t._id));
    if (selected.length === 0) return;

    setTasks(prev => {
      let running = [...prev];
      const newRows = selected.map((src, idx) => {
        const targetRowClusterId = cloneTargetClusterId === '__keep__'
          ? (src.clusterId?._id || src.clusterId || 'common')
          : (cloneTargetClusterId === '__default__' ? '' : cloneTargetClusterId);

        const draftRow = { clusterId: targetRowClusterId, clusterName: '' };
        const meta = resolveRowClusterMeta(draftRow, clusters, defaultClusterId);
        const nextNum = getNextNumberForRowStream({
          rows: running,
          streamKey: meta.streamKey,
          week: activeWeekNum,
          day: activeDayNum,
          dbNextNumbers,
          clusters,
          defaultClusterId
        });
        const nextTitle = buildSequentialTaskTitle({
          week: activeWeekNum,
          day: activeDayNum,
          taskNumber: nextNum,
          clusterName: meta.clusterName
        });

        const cleanDesc = (typeof src.description === 'string' && src.description.replace(/<[^>]*>/g, '').trim().toLowerCase() === 'locked until scheduled release')
          ? ''
          : (src.description || '');

        const built = {
          _localId: `clone_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
          title: nextTitle,
          description: cleanDesc,
          category: src.category || defaultCategory,
          taskType: src.taskType || 'text',
          linkUrl: src.linkUrl || '',
          fileUrl: src.fileUrl || '',
          maxMarks: Number(src.maxMarks) > 0 ? Number(src.maxMarks) : (Number(defaultMarks) > 0 ? Number(defaultMarks) : 10),
          scheduledAt: staggerStart,
          dueDate: formatDatetimeLocalIST(src.dueDate),
          requiredLinks: Array.isArray(src.requiredLinks) ? src.requiredLinks.map(l => l.label || l).filter(Boolean).join(', ') : '',
          clusterId: targetRowClusterId,
          isOptional: Boolean(src.isOptional),
          codingSpec: src.codingSpec || null
        };
        running.push(built);
        return built;
      });
      return [...prev, ...newRows];
    });

    setCloneModalOpen(false);
    Swal.fire({
      icon: 'success',
      title: `Cloned ${selected.length} Task(s)`,
      text: 'Added to builder with sequential titles. Adjust schedules/deadlines or save as Draft.',
      timer: 1800,
      showConfirmButton: false
    });
  };

  const handleImportCodingRows = (parsedTasks) => {
    if (!Array.isArray(parsedTasks) || parsedTasks.length === 0) return;
    setTasks((prev) => {
      const cleaned = prev.filter((r) => !(
        !r.existingTaskId &&
        !stripHtml(r.description) &&
        !r.dueDate &&
        r.taskType === 'text'
      ));
      const newRows = parsedTasks.map((pt, idx) => ({
        _localId: `gs_coding_${Date.now()}_${idx}`,
        title: pt.title || `Coding Problem ${idx + 1}`,
        description: pt.description || '',
        category: pt.category || defaultCategory,
        taskType: 'coding',
        linkUrl: '',
        fileUrl: '',
        maxMarks: Number(pt.maxMarks) > 0 ? Number(pt.maxMarks) : (Number(defaultMarks) || 10),
        scheduledAt: pt.scheduledAt || staggerStart,
        dueDate: pt.dueDate || '',
        requiredLinks: '',
        clusterId: '',
        workloadCategory: pt.workloadCategory || 'auto',
        isOptional: Boolean(pt.isOptional ?? defaultIsOptional),
        codingSpec: pt.codingSpec || {
          difficulty: 'Medium',
          allowedLanguages: ['java'],
          defaultLanguage: 'java',
          expectedTimeComplexity: 'O(N)',
          expectedSpaceComplexity: 'O(1)',
          optimalApproach: '',
          constraints: '',
          testCases: []
        }
      }));
      return [...cleaned, ...newRows];
    });
    Swal.fire({
      icon: 'success',
      title: `Added ${parsedTasks.length} Coding Problem(s)`,
      text: 'Test cases, TC/SC targets, and staggered schedules are ready. Review and click Schedule All Tasks.',
      confirmButtonColor: '#4f46e5'
    });
  };

  const validationStats = useMemo(() => {
    let valid = 0;
    let invalid = 0;
    let missingTitle = 0;
    tasks.forEach(t => {
      if (!t.title.trim()) missingTitle++;
      if (t.title.trim() && t.dueDate) valid++;
      else invalid++;
    });
    return { valid, invalid, missingTitle };
  }, [tasks]);

  const handleBulkSubmit = async (targetStatus = 'published') => {
    if (!effectiveBatchId) {
      return Swal.fire('No Batch Selected', 'Please select a batch from the top global batch switcher.', 'warning');
    }
    if (tasks.length === 0) {
      return Swal.fire('No Tasks', 'Click Add Row or Clone Existing Tasks first.', 'warning');
    }
    const isDraftSave = targetStatus === 'draft';
    if (isDraftSave && validationStats.missingTitle > 0) {
      return Swal.fire('Missing Titles', `${validationStats.missingTitle} row(s) need a Task Title to save as draft.`, 'warning');
    }
    if (!isDraftSave && validationStats.invalid > 0) {
      return Swal.fire('Incomplete Rows', `${validationStats.invalid} row(s) are missing a Title or Deadline. Fill them or save as Drafts.`, 'warning');
    }

    const confirmRes = await Swal.fire({
      title: isDraftSave ? `Save ${tasks.length} Task(s) as Draft?` : `Schedule ${tasks.length} Tasks?`,
      text: isDraftSave
        ? `Saved privately in Drafts for "${effectiveBatchName}" — students won't see them until allocated.`
        : `All ${tasks.length} tasks will be allocated to "${effectiveBatchName}" and automatically unlock at their scheduled times.`,
      icon: 'question',
      showCancelButton: true,
      confirmButtonColor: isDraftSave ? '#475569' : '#4f46e5',
      confirmButtonText: isDraftSave ? `Yes, Save ${tasks.length} Drafts` : `Yes, Schedule ${tasks.length} Tasks`
    });
    if (!confirmRes.isConfirmed) return;

    setSubmitting(true);
    setSubmitMode(targetStatus);
    try {
      const { data } = await axios.post('/tasks/bulk', {
        batchId: effectiveBatchId,
        clusterId: defaultClusterId || null,
        status: targetStatus,
        defaultIsOptional,
        tasks
      });
      const auto = data?.saruAutoAllocation;
      const autoText = !isDraftSave && auto?.triggered
        ? ` SaRu AI auto-split & assigned ${auto.totalTasksAllocated || 0} task(s) across ${auto.totalClusterBStudents || 0} Cluster B student(s).`
        : '';
      await Swal.fire({
        icon: 'success',
        title: isDraftSave ? 'Saved as Drafts!' : 'Bulk Tasks Scheduled!',
        text: isDraftSave
          ? `${data.createdCount} draft task(s) saved for "${effectiveBatchName}".`
          : `${data.createdCount} task(s) scheduled successfully for "${effectiveBatchName}".${autoText}`,
        confirmButtonColor: '#10b981'
      });
      localStorage.setItem('task_management_refresh', Date.now().toString());
      navigate(isDraftSave ? '/tasks?tab=drafts' : '/tasks');
    } catch (err) {
      Swal.fire(isDraftSave ? 'Draft Save Failed' : 'Scheduling Failed', err.response?.data?.message || 'Could not save tasks.', 'error');
    } finally {
      setSubmitting(false);
      setSubmitMode(null);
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
          {clusters.length > 0 && (() => {
            const clusterA = clusters.find(c => c.workloadType === 'A' || /cluster\s*a/i.test(c.name || ''));
            const selectableClusters = clusterA ? [clusterA] : clusters;
            return (
              <div className="col-span-2 sm:col-span-2 lg:col-span-2">
                <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                  Target Cluster {clusterA ? '(Cluster A Only)' : ''}
                </label>
                <select
                  value={clusterA ? clusterA._id : defaultClusterId}
                  onChange={(e) => handleDefaultClusterChange(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-white cursor-pointer"
                >
                  {!clusterA && <option value="">All Clusters</option>}
                  {selectableClusters.map(c => (
                    <option key={c._id} value={c._id}>
                      {c.name} ({c.studentCount || 0})
                    </option>
                  ))}
                </select>
              </div>
            );
          })()}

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

        {/* Break Points Row: Skip allocation times during breaks (IST) */}
        <div className="mt-3 pt-3 border-t border-slate-200/80 dark:border-slate-700/70 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-amber-700 dark:text-amber-300">
                <Coffee size={13} className="text-amber-500" />
                Break Points (Skip Allocation Time)
              </span>

              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { label: 'Morning Break', startTime: '11:00', endTime: '11:15' },
                  { label: 'Lunch Break', startTime: '13:00', endTime: '14:00' },
                  { label: 'Tea Break', startTime: '16:15', endTime: '16:30' },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => addBreakPoint(preset)}
                    className="px-2 py-0.5 rounded-lg bg-amber-50/90 hover:bg-amber-100 dark:bg-amber-950/40 dark:hover:bg-amber-900/50 text-amber-800 dark:text-amber-200 border border-amber-200/80 dark:border-amber-800/60 text-[10px] font-bold cursor-pointer transition-colors"
                    title={`Add ${preset.label} (${formatTime12h(preset.startTime)} – ${formatTime12h(preset.endTime)})`}
                  >
                    + {preset.label} ({formatTime12h(preset.startTime).replace(':00 ', '')}–{formatTime12h(preset.endTime).replace(':00 ', '')})
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => addBreakPoint()}
                  className="px-2.5 py-0.5 rounded-lg bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-[10px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus size={11} /> Add Break Point
                </button>
              </div>
            </div>

            {breakPoints.length > 0 && (
              <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={avoidDeadlineOverlap}
                  onChange={(e) => setAvoidDeadlineOverlap(e.target.checked)}
                  className="rounded accent-amber-600 cursor-pointer"
                />
                <span>Also skip if deadline enters break</span>
              </label>
            )}
          </div>

          {breakPoints.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              {breakPoints.map((bp) => (
                <div
                  key={bp.id}
                  className={`inline-flex flex-wrap items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs transition-opacity ${
                    bp.enabled !== false
                      ? 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800/70'
                      : 'bg-slate-100/80 dark:bg-slate-900/50 border-slate-200 dark:border-slate-800 opacity-60'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={bp.enabled !== false}
                    onChange={(e) => updateBreakPoint(bp.id, { enabled: e.target.checked })}
                    title="Enable or pause this break window"
                    className="rounded accent-amber-600 cursor-pointer"
                  />
                  <input
                    type="text"
                    value={bp.label}
                    onChange={(e) => updateBreakPoint(bp.id, { label: e.target.value })}
                    placeholder="Break label"
                    className="w-24 px-1.5 py-0.5 rounded-lg border border-amber-200/80 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-bold text-slate-800 dark:text-white"
                  />
                  <input
                    type="time"
                    value={bp.startTime}
                    onChange={(e) => updateBreakPoint(bp.id, { startTime: e.target.value })}
                    aria-label={`${bp.label} start time`}
                    className="px-1.5 py-0.5 rounded-lg border border-amber-200/80 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-mono font-bold text-slate-800 dark:text-white"
                  />
                  <span className="text-[10px] font-bold text-slate-400">to</span>
                  <input
                    type="time"
                    value={bp.endTime}
                    onChange={(e) => updateBreakPoint(bp.id, { endTime: e.target.value })}
                    aria-label={`${bp.label} end time`}
                    className="px-1.5 py-0.5 rounded-lg border border-amber-200/80 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-mono font-bold text-slate-800 dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={() => removeBreakPoint(bp.id)}
                    title="Remove break point"
                    className="p-0.5 rounded-md text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                  >
                    <X size={13} />
                  </button>
                </div>
              ))}
            </div>
          )}

          {tasks.length > 0 && schedulePreview.slots.length > 0 && (
            <div className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-2">
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                Projected Span ({tasks.length} tasks):{' '}
                <span className="font-mono text-indigo-600 dark:text-indigo-400">
                  {formatIstClockFromMs(schedulePreview.slots[0].unlockMs)} →{' '}
                  {formatIstClockFromMs(schedulePreview.slots[schedulePreview.slots.length - 1].dueMs)} IST
                </span>
              </span>
              {schedulePreview.skippedBreakLabels.length > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-amber-100/80 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200 font-bold text-[10px]">
                  Skips on Apply: {schedulePreview.skippedBreakLabels.join(', ')}
                </span>
              )}
            </div>
          )}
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
            <label
              className={`px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer select-none transition-colors ${
                defaultIsOptional
                  ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700 text-amber-700 dark:text-amber-300'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
              title="Mark all tasks in this batch as Optional so they don't count as pending in Check-In Permissions"
            >
              <input
                type="checkbox"
                checked={defaultIsOptional}
                onChange={(e) => handleDefaultOptionalChange(e.target.checked)}
                className="w-3.5 h-3.5 rounded border-slate-300 text-amber-600 focus:ring-amber-500 cursor-pointer"
              />
              <span>All Optional</span>
            </label>
            <button
              type="button"
              onClick={() => setCodingSheetModalOpen(true)}
              className="px-3 py-1.5 rounded-xl bg-violet-50 dark:bg-violet-950/50 hover:bg-violet-100 border border-violet-200 dark:border-violet-700 text-xs font-bold text-violet-700 dark:text-violet-300 flex items-center gap-1 cursor-pointer"
              title="Bulk parse Coding Questions, Test Cases & Expected TC/SC from Google Sheet"
            >
              <Code2 size={13} /> Import Coding Sheet
            </button>
            <button
              type="button"
              onClick={handleOpenCloneModal}
              className="px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 border border-emerald-200 dark:border-emerald-700 text-xs font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1 cursor-pointer"
              title="Import and clone existing tasks into this bulk builder"
            >
              <Copy size={13} /> Clone Existing
            </button>
            <button
              onClick={addEmptyRow}
              className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1 cursor-pointer"
            >
              <Plus size={14} /> Add Row
            </button>
            <button
              type="button"
              onClick={() => handleBulkSubmit('draft')}
              disabled={submitting || tasks.length === 0 || validationStats.missingTitle > 0}
              className="px-3.5 py-2 rounded-xl bg-slate-700 hover:bg-slate-600 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed shadow-sm"
              title="Save all tasks as drafts to allocate later (no deadline required yet)"
            >
              {submitting && submitMode === 'draft' ? <Loader2 size={13} className="animate-spin" /> : <FileEdit size={13} />}
              {submitting && submitMode === 'draft' ? 'Saving Drafts...' : `Save Drafts (${tasks.length})`}
            </button>
            <button
              onClick={() => handleBulkSubmit('published')}
              disabled={submitting || tasks.length === 0 || validationStats.invalid > 0}
              className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed shadow-md"
            >
              {submitting && submitMode === 'published' ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />}
              {submitting && submitMode === 'published' ? 'Scheduling Tasks...' : `Schedule All ${tasks.length} Tasks`}
            </button>
          </div>
        </div>

        {submitting && (
          <div className="px-4 py-2.5 bg-indigo-50/90 dark:bg-indigo-950/50 border-b border-indigo-200/80 dark:border-indigo-800/70 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-xs font-bold text-indigo-700 dark:text-indigo-300">
              <Loader2 size={15} className="animate-spin text-indigo-600 dark:text-indigo-400 shrink-0" />
              <span>
                {submitMode === 'draft'
                  ? `Saving ${tasks.length} draft task(s) for "${effectiveBatchName}"...`
                  : `Scheduling ${tasks.length} task(s) & auto-allocating Cluster B workloads for "${effectiveBatchName}"...`}
              </span>
            </div>
            <span className="text-[11px] font-semibold text-indigo-500 dark:text-indigo-400 animate-pulse shrink-0">
              Please wait...
            </span>
          </div>
        )}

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
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <label className="block text-[10px] font-bold uppercase text-slate-400">
                        #{seqNum} Task Title *
                      </label>
                      <label
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black cursor-pointer select-none border transition-colors ${
                          t.isOptional
                            ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-400/50'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:text-slate-700'
                        }`}
                        title="Optional tasks do not reflect as pending tasks in Check-In Permissions"
                      >
                        <input
                          type="checkbox"
                          checked={Boolean(t.isOptional)}
                          onChange={(e) => updateTaskRow(t._localId, 'isOptional', e.target.checked)}
                          className="w-3 h-3 rounded border-slate-300 text-amber-600 focus:ring-amber-500 cursor-pointer"
                        />
                        <span>Optional</span>
                      </label>
                    </div>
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
                  {clusters.length > 0 && (() => {
                    const clusterA = clusters.find(c => c.workloadType === 'A' || /cluster\s*a/i.test(c.name || ''));
                    const selectableClusters = clusterA ? [clusterA] : clusters;
                    return (
                      <div className="md:col-span-2">
                        <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Cluster</label>
                        <select
                          value={clusterA ? clusterA._id : (t.clusterId || (t.clusterName ? (clusters.find(c => c.name.trim().toLowerCase() === t.clusterName.trim().toLowerCase())?._id || '') : ''))}
                          onChange={(e) => updateTaskRow(t._localId, 'clusterId', e.target.value)}
                          className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold cursor-pointer"
                        >
                          {!clusterA && (
                            <option value="">
                              {defaultClusterId
                                ? `Default (${clusters.find(c => c._id === defaultClusterId)?.name || 'Cluster'})`
                                : 'Common (All)'}
                            </option>
                          )}
                          {!clusterA && defaultClusterId && <option value="common">Common (All)</option>}
                          {selectableClusters.map(c => (
                            <option key={c._id} value={c._id}>{c.name}</option>
                          ))}
                        </select>
                      </div>
                    );
                  })()}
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
                      <option value="coding">SaRu IDE</option>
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
                  <div className="md:col-span-1 flex items-center justify-end gap-1">
                    <button
                      type="button"
                      onClick={() => cloneRow(t)}
                      className="p-2 rounded-xl text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 border border-transparent hover:border-emerald-200 dark:hover:border-emerald-800/50 cursor-pointer"
                      title="Clone this task row"
                    >
                      <Copy size={15} />
                    </button>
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
                  <div className="md:col-span-3">
                    <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                      {t.taskType === 'link' ? 'Link URL & Note' : t.taskType === 'file' ? 'Instruction File' : t.taskType === 'coding' ? 'Problem & Coding Spec' : 'Task Instructions / Description'}
                    </label>
                    {t.taskType === 'coding' && (
                      <div className="space-y-1.5">
                        <textarea
                          rows={2}
                          value={stripHtml(t.description)}
                          onChange={(e) => updateTaskRow(t._localId, 'description', e.target.value)}
                          placeholder="Problem statement..."
                          className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs resize-y min-h-[50px]"
                        />
                        <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                          <span className="px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 font-mono font-bold">
                            TC: {t.codingSpec?.expectedTimeComplexity || 'O(N)'} • SC: {t.codingSpec?.expectedSpaceComplexity || 'O(1)'}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-bold">
                            {t.codingSpec?.testCases?.length || 0} Cases
                          </span>
                          <button
                            type="button"
                            onClick={() => setEditingCodingRow({
                              _localId: t._localId,
                              title: t.title,
                              codingSpec: t.codingSpec || {
                                difficulty: 'Medium',
                                allowedLanguages: ['java'],
                                defaultLanguage: 'java',
                                expectedTimeComplexity: 'O(N)',
                                expectedSpaceComplexity: 'O(1)',
                                optimalApproach: '',
                                constraints: '',
                                testCases: [{ input: '', expectedOutput: '', isSample: true, explanation: '', weight: 1 }]
                              }
                            })}
                            className="px-2 py-0.5 rounded bg-indigo-600 text-white font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <Code2 size={11} /> Test Cases &amp; TC/SC
                          </button>
                        </div>
                      </div>
                    )}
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
                    <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Workload (SaRu AI)</label>
                    <select
                      value={t.workloadCategory || 'auto'}
                      onChange={(e) => updateTaskRow(t._localId, 'workloadCategory', e.target.value)}
                      className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold"
                    >
                      <option value="auto">Auto (Infer)</option>
                      <option value="regular_classroom">Classroom</option>
                      <option value="daily_wfh">Daily WFH</option>
                      <option value="sunday_workload">Sunday</option>
                      <option value="festival_holiday">Festival</option>
                    </select>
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

      {/* Clone Existing Tasks Modal */}
      {cloneModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-3xl w-full max-w-3xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Copy size={18} className="text-emerald-500" />
                <div>
                  <h3 className="text-sm font-black text-slate-900 dark:text-white">Clone Existing Tasks into Builder</h3>
                  <p className="text-[11px] text-slate-500">Select one or more tasks from {effectiveBatchName} to clone with fresh W{activeWeekNum}D{activeDayNum} sequence titles</p>
                </div>
              </div>
              <button
                onClick={() => setCloneModalOpen(false)}
                className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="px-5 py-3 border-b border-slate-100 dark:border-slate-800 space-y-2.5 bg-slate-50/70 dark:bg-slate-800/40">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1 min-w-[200px]">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={cloneSearch}
                    onChange={(e) => setCloneSearch(e.target.value)}
                    placeholder="Search tasks by title or description..."
                    className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium"
                  />
                </div>
                {clusters.length > 0 && (
                  <select
                    value={cloneSourceClusterFilter}
                    onChange={(e) => setCloneSourceClusterFilter(e.target.value)}
                    className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold cursor-pointer"
                    title="Filter existing tasks by Source Cluster"
                  >
                    <option value="all">Filter Source: All Clusters</option>
                    <option value="common">Source: Common Only</option>
                    {clusters.map(c => (
                      <option key={c._id} value={String(c._id)}>Source: {c.name}</option>
                    ))}
                  </select>
                )}
                <select
                  value={cloneCategoryFilter}
                  onChange={(e) => setCloneCategoryFilter(e.target.value)}
                  className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold cursor-pointer"
                  title="Filter existing tasks by Category"
                >
                  <option value="all">All Categories</option>
                  <option value="CW">CW</option>
                  <option value="HW">HW</option>
                  <option value="General">General</option>
                  <option value="Project">Project</option>
                </select>
                <select
                  value={cloneStatusFilter}
                  onChange={(e) => setCloneStatusFilter(e.target.value)}
                  className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold cursor-pointer"
                  title="Filter existing tasks by Status"
                >
                  <option value="all">All Statuses</option>
                  <option value="live">Live</option>
                  <option value="scheduled">Scheduled</option>
                  <option value="draft">Draft</option>
                </select>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={filteredCloneTasks.length === 0}
                    onClick={() => {
                      const visibleIds = filteredCloneTasks.map(t => t._id);
                      const allChecked = visibleIds.length > 0 && visibleIds.every(id => selectedCloneIds.includes(id));
                      if (allChecked) {
                        setSelectedCloneIds(prev => prev.filter(id => !visibleIds.includes(id)));
                      } else {
                        setSelectedCloneIds(prev => [...new Set([...prev, ...visibleIds])]);
                      }
                    }}
                    className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 cursor-pointer disabled:opacity-40"
                  >
                    {filteredCloneTasks.length > 0 && filteredCloneTasks.every(t => selectedCloneIds.includes(t._id))
                      ? `Deselect Visible (${filteredCloneTasks.length})`
                      : `Select All Visible (${filteredCloneTasks.length})`}
                  </button>
                  <span className="text-[11px] text-slate-500">Showing {filteredCloneTasks.length} of {existingTasksList.length} tasks</span>
                </div>

                {clusters.length > 0 && (() => {
                  const clusterA = clusters.find(c => c.workloadType === 'A' || /cluster\s*a/i.test(c.name || ''));
                  const cloneOptions = clusterA ? [clusterA] : clusters;
                  return (
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Clone Into:</span>
                      <select
                        value={clusterA ? clusterA._id : cloneTargetClusterId}
                        onChange={(e) => setCloneTargetClusterId(e.target.value)}
                        className="px-2.5 py-1 rounded-xl border border-emerald-300 dark:border-emerald-700/60 bg-emerald-50/70 dark:bg-emerald-950/30 text-xs font-bold text-emerald-800 dark:text-emerald-200 cursor-pointer"
                      >
                        {!clusterA && <option value="__default__">Active Default ({defaultClusterId ? clusters.find(c => c._id === defaultClusterId)?.name : 'All Clusters'})</option>}
                        {!clusterA && <option value="__keep__">Keep Each Original Cluster</option>}
                        {!clusterA && <option value="common">Common (All Clusters)</option>}
                        {cloneOptions.map(c => (
                          <option key={c._id} value={c._id}>{c.name}{clusterA ? ' (Only)' : ''}</option>
                        ))}
                      </select>
                    </div>
                  );
                })()}
              </div>
            </div>

            <div className="p-4 overflow-y-auto flex-1 space-y-2">
              {cloneLoading ? (
                <div className="py-10 text-center text-xs text-slate-500">Loading existing tasks...</div>
              ) : filteredCloneTasks.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500">No matching tasks found for the active filters.</div>
              ) : (
                filteredCloneTasks.map(t => {
                  const checked = selectedCloneIds.includes(t._id);
                  const clName = t.clusterId?.name || t.clusterNameSnapshot || 'Common';
                  return (
                    <label
                      key={t._id}
                      className={`flex items-center justify-between gap-3 p-3 rounded-2xl border cursor-pointer transition-colors text-xs ${
                        checked
                          ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-400'
                          : 'bg-white dark:bg-slate-800/40 border-slate-200 dark:border-slate-700/70 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => setSelectedCloneIds(prev => checked ? prev.filter(id => id !== t._id) : [...prev, t._id])}
                          className="rounded text-emerald-600 h-4 w-4 shrink-0 cursor-pointer"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold text-slate-900 dark:text-white">{t.title}</span>
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-500/10 text-indigo-600 dark:text-indigo-300">{clName}</span>
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-500/10 text-slate-600 dark:text-slate-300">{t.category || 'General'} • {t.maxMarks || 10}m</span>
                            {t.status === 'draft' && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300">Draft</span>
                            )}
                          </div>
                          {t.description && (
                            <p className="text-[11px] text-slate-500 truncate mt-0.5">{stripHtml(t.description)}</p>
                          )}
                        </div>
                      </div>
                    </label>
                  );
                })
              )}
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-800/50">
              <span className="text-xs font-bold text-slate-600 dark:text-slate-300">{selectedCloneIds.length} selected</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCloneModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={selectedCloneIds.length === 0}
                  onClick={handleConfirmCloneImport}
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black cursor-pointer disabled:opacity-40"
                >
                  Clone Selected ({selectedCloneIds.length})
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Import Coding Questions Google Sheet / Template Modal */}
      {(() => {
        const activeCluster = clusters.find(c => String(c._id) === String(defaultClusterId));
        const streamKey = defaultClusterId || 'common';
        const baseSeqNum = getNextNumberForRowStream({
          rows: tasks.filter(r => r.existingTaskId || stripHtml(r.description) || r.dueDate || r.taskType !== 'text'),
          streamKey,
          week: activeWeekNum,
          day: activeDayNum,
          dbNextNumbers,
          clusters,
          defaultClusterId
        });
        return (
          <CodingSheetImportModal
            isOpen={codingSheetModalOpen}
            onClose={() => setCodingSheetModalOpen(false)}
            mode="bulk"
            batchId={effectiveBatchId}
            batchName={effectiveBatchName}
            clusterId={defaultClusterId}
            clusterName={activeCluster?.name || ''}
            seqWeek={activeWeekNum}
            seqDay={activeDayNum}
            nextSeqNumber={baseSeqNum}
            defaultCategory={defaultCategory === 'General' ? 'CW' : defaultCategory}
            defaultMaxMarks={defaultMarks || 20}
            defaultIsOptional={defaultIsOptional}
            defaultScheduledAt={staggerStart}
            onImportToBulkRows={handleImportCodingRows}
          />
        );
      })()}

      {/* Edit Row Coding Spec & Test Cases Modal */}
      {editingCodingRow && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl w-full max-w-2xl max-h-[88vh] flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                <Code2 size={16} className="text-indigo-500" />
                Coding Config — {editingCodingRow.title || 'Coding Task'}
              </h3>
              <button onClick={() => setEditingCodingRow(null)} className="text-slate-400 hover:text-slate-600 cursor-pointer"><X size={18} /></button>
            </div>
            <div className="flex-1 overflow-y-auto p-5 space-y-3 text-xs">
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block font-bold text-slate-500 mb-1">Difficulty</label>
                  <select
                    value={editingCodingRow.codingSpec.difficulty || 'Medium'}
                    onChange={(e) => setEditingCodingRow(prev => ({ ...prev, codingSpec: { ...prev.codingSpec, difficulty: e.target.value } }))}
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-bold"
                  >
                    <option value="Easy">Easy</option>
                    <option value="Medium">Medium</option>
                    <option value="Hard">Hard</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-500 mb-1">Expected TC</label>
                  <input
                    type="text"
                    value={editingCodingRow.codingSpec.expectedTimeComplexity || ''}
                    onChange={(e) => setEditingCodingRow(prev => ({ ...prev, codingSpec: { ...prev.codingSpec, expectedTimeComplexity: e.target.value } }))}
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-500 mb-1">Expected SC</label>
                  <input
                    type="text"
                    value={editingCodingRow.codingSpec.expectedSpaceComplexity || ''}
                    onChange={(e) => setEditingCodingRow(prev => ({ ...prev, codingSpec: { ...prev.codingSpec, expectedSpaceComplexity: e.target.value } }))}
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono font-bold"
                  />
                </div>
              </div>
              <div>
                <label className="block font-bold text-slate-500 mb-1">Mentor Optimal Approach (Suggested by SaRu AI)</label>
                <textarea
                  rows={2}
                  value={editingCodingRow.codingSpec.optimalApproach || ''}
                  onChange={(e) => setEditingCodingRow(prev => ({ ...prev, codingSpec: { ...prev.codingSpec, optimalApproach: e.target.value } }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-extrabold text-slate-700 dark:text-slate-200">
                    Test Cases ({editingCodingRow.codingSpec.testCases?.length || 0})
                  </span>
                  <button
                    type="button"
                    onClick={() => setEditingCodingRow(prev => ({
                      ...prev,
                      codingSpec: {
                        ...prev.codingSpec,
                        testCases: [...(prev.codingSpec.testCases || []), { input: '', expectedOutput: '', isSample: false, explanation: '', weight: 1 }]
                      }
                    }))}
                    className="px-2.5 py-1 rounded-lg bg-indigo-600 text-white font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Plus size={12} /> Add Case
                  </button>
                </div>
                {(editingCodingRow.codingSpec.testCases || []).map((tc, i) => (
                  <div key={i} className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-bold">Case #{i + 1}</span>
                      <div className="flex items-center gap-3">
                        <label className="inline-flex items-center gap-1 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={tc.isSample !== false}
                            onChange={(e) => {
                              const next = [...editingCodingRow.codingSpec.testCases];
                              next[i] = { ...next[i], isSample: e.target.checked };
                              setEditingCodingRow(prev => ({ ...prev, codingSpec: { ...prev.codingSpec, testCases: next } }));
                            }}
                          />
                          Sample
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            const next = editingCodingRow.codingSpec.testCases.filter((_, idx) => idx !== i);
                            setEditingCodingRow(prev => ({ ...prev, codingSpec: { ...prev.codingSpec, testCases: next } }));
                          }}
                          className="text-rose-500 cursor-pointer"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <textarea
                        rows={2}
                        value={tc.input}
                        onChange={(e) => {
                          const next = [...editingCodingRow.codingSpec.testCases];
                          next[i] = { ...next[i], input: e.target.value };
                          setEditingCodingRow(prev => ({ ...prev, codingSpec: { ...prev.codingSpec, testCases: next } }));
                        }}
                        placeholder="STDIN"
                        className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-[11px]"
                      />
                      <textarea
                        rows={2}
                        value={tc.expectedOutput}
                        onChange={(e) => {
                          const next = [...editingCodingRow.codingSpec.testCases];
                          next[i] = { ...next[i], expectedOutput: e.target.value };
                          setEditingCodingRow(prev => ({ ...prev, codingSpec: { ...prev.codingSpec, testCases: next } }));
                        }}
                        placeholder="Expected Output"
                        className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-[11px]"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2 bg-slate-50 dark:bg-slate-800/50">
              <button type="button" onClick={() => setEditingCodingRow(null)} className="px-4 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold cursor-pointer">
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  updateTaskRow(editingCodingRow._localId, 'codingSpec', editingCodingRow.codingSpec);
                  setEditingCodingRow(null);
                }}
                className="px-5 py-1.5 rounded-xl bg-indigo-600 text-white text-xs font-black cursor-pointer"
              >
                Save Coding Spec
              </button>
            </div>
          </div>
        </div>
      )}

      {submitting && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl border border-indigo-200/80 dark:border-indigo-700/70 bg-white dark:bg-slate-900 shadow-2xl p-6 text-center space-y-4">
            <div className="mx-auto w-14 h-14 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 flex items-center justify-center">
              <Loader2 size={28} className="animate-spin text-indigo-600 dark:text-indigo-400" />
            </div>
            <div className="space-y-1">
              <h3 className="text-base font-black text-slate-900 dark:text-white">
                {submitMode === 'draft'
                  ? `Saving ${tasks.length} Draft Task${tasks.length === 1 ? '' : 's'}...`
                  : `Scheduling ${tasks.length} Task${tasks.length === 1 ? '' : 's'}...`}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                {submitMode === 'draft'
                  ? `Saving tasks privately into Drafts for "${effectiveBatchName}".`
                  : `Creating schedules, setting deadlines, and running SaRu AI Cluster B workload split for "${effectiveBatchName}".`}
              </p>
            </div>
            <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div className="h-full w-2/3 rounded-full bg-indigo-600 dark:bg-indigo-500 animate-pulse" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default BulkTaskAllocator;
