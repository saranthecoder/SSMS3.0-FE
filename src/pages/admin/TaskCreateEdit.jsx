import { useState, useEffect } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import axios from 'axios';
import Swal from 'sweetalert2';
import ReactQuill from 'react-quill-new';
import 'react-quill-new/dist/quill.snow.css';
import { BookOpen, Loader2, UploadCloud, FileText as FileTextIcon, Link as LinkIcon, Save, X, ArrowLeft, RefreshCw, CalendarRange, Copy, FileEdit } from 'lucide-react';
import Loader from '../../components/Loader';
import { useAuth } from '../../context/AuthContext';
import { useGlobalBatch } from '../../context/GlobalBatchContext';
import { buildSequentialTaskTitle } from '../../utils/taskSequence';

const formatLocalISO = (dateStr) => {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return '';
  const offset = d.getTimezoneOffset();
  const localTime = new Date(d.getTime() - (offset * 60 * 1000));
  return localTime.toISOString().slice(0, 16);
};

const formatLocalDate = (dateStr) => {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return '';
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const TaskCreateEdit = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const isEditMode = !!id;
  const cloneFromId = new URLSearchParams(location.search).get('cloneFrom');
  const { selectedBatchId } = useGlobalBatch();

  const [batches, setBatches] = useState([]);
  const [clusters, setClusters] = useState([]);
  const [cloneableTasks, setCloneableTasks] = useState([]);
  const [selectedCloneId, setSelectedCloneId] = useState(cloneFromId || '');
  const [clonedFromTitle, setClonedFromTitle] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [formData, setFormData] = useState({
    title: '', 
    description: '', 
    dueDate: '', 
    maxMarks: 10, 
    batchId: '',
    clusterId: '',
    taskType: 'text',
    category: 'General',
    scheduledAt: '',
    linkUrl: '',
    status: 'published'
  });
  const [selectedFile, setSelectedFile] = useState(null);
  const [requiredLinks, setRequiredLinks] = useState([]);
  const [seqInfo, setSeqInfo] = useState(null);
  const [seqOverride, setSeqOverride] = useState({ week: '', day: '' });
  const [titleManuallyEdited, setTitleManuallyEdited] = useState(false);

  const addRequiredLink = () => {
    setRequiredLinks([...requiredLinks, { label: '', isMandatory: true }]);
  };

  const removeRequiredLink = (index) => {
    setRequiredLinks(requiredLinks.filter((_, i) => i !== index));
  };

  const handleLinkChange = (index, field, value) => {
    const updated = [...requiredLinks];
    updated[index][field] = value;
    setRequiredLinks(updated);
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
      [{ 'direction': 'rtl' }],
      [{ 'align': [] }],
      ['blockquote', 'code-block'],
      ['link', 'image', 'video'],
      ['clean']
    ]
  };

  useEffect(() => {
    const fetchBatchesAndTask = async () => {
      try {
        setLoading(true);
        const batchesRes = await axios.get('/batches');
        setBatches(batchesRes.data);

        if (isEditMode) {
          const taskRes = await axios.get(`/tasks/${id}`);
          const fetched = taskRes.data;
          const stateTask = location.state?.task;
          const isPlaceholder = (d) => typeof d === 'string' && d.replace(/<[^>]*>/g, '').trim().toLowerCase() === 'locked until scheduled release';
          const task = (fetched?.isLocked || isPlaceholder(fetched?.description)) && stateTask && !isPlaceholder(stateTask.description)
            ? { ...fetched, ...stateTask }
            : fetched;
          const safeDesc = isPlaceholder(task.description) ? '' : (task.description || '');
          setFormData({
            title: task.title,
            description: safeDesc,
            dueDate: task.dueDate ? formatLocalISO(task.dueDate) : '',
            maxMarks: task.maxMarks,
            batchId: task.batchId?._id || task.batchId,
            clusterId: task.clusterId?._id || task.clusterId || '',
            taskType: task.taskType || 'text',
            linkUrl: task.linkUrl || '',
            category: task.category || 'General',
            scheduledAt: task.scheduledAt ? formatLocalISO(task.scheduledAt) : '',
            fileUrl: task.fileUrl || '',
            status: task.status || 'published'
          });
          setRequiredLinks(task.requiredLinks || []);
        } else {
          if (cloneFromId) {
            const stateClone = location.state?.cloneTask;
            const sourceTask = stateClone || (await axios.get(`/tasks/${cloneFromId}`)).data;
            if (sourceTask) {
              const isPlaceholder = (d) => typeof d === 'string' && d.replace(/<[^>]*>/g, '').trim().toLowerCase() === 'locked until scheduled release';
              const safeDesc = isPlaceholder(sourceTask.description) ? '' : (sourceTask.description || '');
              setClonedFromTitle(sourceTask.title || '');
              setFormData(f => ({
                ...f,
                description: safeDesc,
                dueDate: sourceTask.dueDate ? formatLocalISO(sourceTask.dueDate) : '',
                maxMarks: sourceTask.maxMarks || 10,
                batchId: sourceTask.batchId?._id || sourceTask.batchId || f.batchId,
                clusterId: sourceTask.clusterId?._id || sourceTask.clusterId || '',
                taskType: sourceTask.taskType || 'text',
                linkUrl: sourceTask.linkUrl || '',
                category: sourceTask.category || 'General',
                scheduledAt: '',
                fileUrl: sourceTask.fileUrl || '',
                status: 'published'
              }));
              setRequiredLinks(Array.isArray(sourceTask.requiredLinks) ? sourceTask.requiredLinks.map(l => ({ label: l.label, isMandatory: l.isMandatory !== false })) : []);
              setTitleManuallyEdited(false);
            }
          } else if (batchesRes.data.length > 0) {
            const defaultBatchId = (selectedBatchId && selectedBatchId !== 'all')
              ? selectedBatchId
              : batchesRes.data[0]._id;
            setFormData(f => ({ ...f, batchId: defaultBatchId }));
          }
        }
      } catch (error) {
        console.error('Failed to fetch task allocation resources:', error);
        Swal.fire('Error', 'Could not load required resource data.', 'error');
      } finally {
        setLoading(false);
      }
    };

    fetchBatchesAndTask();
  }, [id, isEditMode, selectedBatchId, cloneFromId]);

  useEffect(() => {
    if (!formData.batchId) {
      setClusters([]);
      setCloneableTasks([]);
      return;
    }
    axios.get(`/clusters?batchId=${formData.batchId}`)
      .then(res => setClusters(res.data?.clusters || []))
      .catch(() => setClusters([]));
    if (!isEditMode) {
      axios.get(`/tasks?batchId=${formData.batchId}`)
        .then(res => setCloneableTasks(Array.isArray(res.data) ? res.data : []))
        .catch(() => setCloneableTasks([]));
    }
  }, [formData.batchId, isEditMode]);

  const applyClonedTaskToForm = (sourceTask) => {
    if (!sourceTask) return;
    const isPlaceholder = (d) => typeof d === 'string' && d.replace(/<[^>]*>/g, '').trim().toLowerCase() === 'locked until scheduled release';
    const safeDesc = isPlaceholder(sourceTask.description) ? '' : (sourceTask.description || '');
    setClonedFromTitle(sourceTask.title || '');
    setSelectedCloneId(sourceTask._id || '');
    setTitleManuallyEdited(false);
    setFormData(prev => ({
      ...prev,
      description: safeDesc,
      dueDate: sourceTask.dueDate ? formatLocalISO(sourceTask.dueDate) : prev.dueDate,
      maxMarks: sourceTask.maxMarks || 10,
      clusterId: sourceTask.clusterId?._id || sourceTask.clusterId || '',
      taskType: sourceTask.taskType || 'text',
      linkUrl: sourceTask.linkUrl || '',
      category: sourceTask.category || 'General',
      scheduledAt: '',
      fileUrl: sourceTask.fileUrl || ''
    }));
    setRequiredLinks(Array.isArray(sourceTask.requiredLinks) ? sourceTask.requiredLinks.map(l => ({ label: l.label, isMandatory: l.isMandatory !== false })) : []);
  };

  useEffect(() => {
    if (isEditMode || !formData.batchId) return;
    let active = true;
    const params = new URLSearchParams({ batchId: formData.batchId });
    if (seqOverride.week) params.set('week', seqOverride.week);
    if (seqOverride.day) params.set('day', seqOverride.day);
    axios.get(`/tasks/sequence-info?${params.toString()}`)
      .then(res => {
        if (!active) return;
        const info = res.data;
        setSeqInfo(info);
        if (!seqOverride.week && !seqOverride.day && info) {
          setSeqOverride({ week: String(info.week || 1), day: String(info.day || 1) });
        }
      })
      .catch(() => {});
    return () => { active = false; };
  }, [isEditMode, formData.batchId, seqOverride.week, seqOverride.day]);

  const suggestedSeqTitle = (() => {
    if (!seqInfo) return '';
    const w = seqOverride.week || seqInfo.week || 1;
    const d = seqOverride.day || seqInfo.day || 1;
    const streamKey = formData.clusterId || 'common';
    const nextNum = seqInfo.nextNumbers?.[streamKey] || 1;
    const selectedCluster = clusters.find(c => String(c._id) === String(formData.clusterId));
    return buildSequentialTaskTitle({
      week: w,
      day: d,
      taskNumber: nextNum,
      clusterName: selectedCluster?.name || ''
    });
  })();

  useEffect(() => {
    if (isEditMode || !suggestedSeqTitle) return;
    if (!titleManuallyEdited) {
      setFormData(prev => (prev.title === suggestedSeqTitle ? prev : { ...prev, title: suggestedSeqTitle }));
    }
  }, [isEditMode, suggestedSeqTitle, titleManuallyEdited]);

  const handleFileChange = (e) => {
    setSelectedFile(e.target.files[0]);
  };

  const saveTaskWithStatus = async (targetStatus = 'published') => {
    if (!formData.title.trim()) {
      return Swal.fire('Missing Title', 'Please enter a task title.', 'warning');
    }
    if (!formData.batchId) {
      return Swal.fire('Missing Batch', 'Please select a target batch.', 'warning');
    }
    if (targetStatus !== 'draft' && !formData.dueDate) {
      return Swal.fire('Deadline Required', 'Please set a deadline before assigning this task (or click Save as Draft to allocate later).', 'warning');
    }
    if (formData.taskType === 'link' && !formData.linkUrl?.trim()) {
      return Swal.fire('Missing Link', 'Please provide the task instructions link URL.', 'warning');
    }

    setSaving(true);
    try {
      let fileUrl = formData.fileUrl || null;

      // 1. Upload file if taskType is 'file' and a new file is selected
      if (formData.taskType === 'file' && selectedFile) {
        const uploadData = new FormData();
        uploadData.append('file', selectedFile);
        
        const uploadRes = await axios.post('/upload', uploadData, {
          headers: { 'Content-Type': 'multipart/form-data' }
        });
        fileUrl = uploadRes.data.url;
      }

      // 2. Save/Update task with timezone-safe ISO dates
      let isoDueDate = null;
      if (formData.dueDate) {
        const d = new Date(formData.dueDate);
        isoDueDate = !isNaN(d.getTime()) ? d.toISOString() : formData.dueDate;
      }

      let isoScheduledAt = null;
      if (formData.scheduledAt) {
        const d = new Date(formData.scheduledAt);
        isoScheduledAt = !isNaN(d.getTime()) ? d.toISOString() : null;
      }

      const payload = {
        ...formData,
        status: targetStatus,
        dueDate: isoDueDate,
        scheduledAt: isoScheduledAt,
        fileUrl,
        requiredLinks
      };

      const isDraftSave = targetStatus === 'draft';

      if (isEditMode) {
        await axios.put(`/tasks/${id}`, payload);
        Swal.fire({
          title: isDraftSave ? 'Draft Saved!' : 'Updated!',
          text: isDraftSave ? 'Saved to Drafts (not visible to students yet).' : 'Task has been saved and published.',
          icon: 'success',
          timer: 1500,
          showConfirmButton: false
        });
      } else {
        await axios.post('/tasks', payload);
        Swal.fire({
          title: isDraftSave ? 'Saved as Draft!' : 'Assigned!',
          text: isDraftSave
            ? 'Task saved to Drafts so you can allocate it later.'
            : 'Task has been created and assigned successfully.',
          icon: 'success',
          timer: 1500,
          showConfirmButton: false
        });
      }

      // Trigger cross-tab local storage update notification
      localStorage.setItem('task_management_refresh', Date.now().toString());

      // Redirect back to task list
      setTimeout(() => {
        navigate(isDraftSave ? '/tasks?tab=drafts' : '/tasks');
      }, 900);
    } catch (error) {
      console.error('Error saving task:', error);
      Swal.fire('Error', error.response?.data?.message || 'Could not save the task.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    await saveTaskWithStatus('published');
  };

  const handleCancel = () => {
    navigate('/tasks');
  };

  if (loading) return <div className="p-12"><Loader /></div>;

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      {/* Back button header */}
      <div className="flex items-center gap-3 mb-6">
        <button 
          onClick={handleCancel}
          className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors text-slate-500 dark:text-slate-400 cursor-pointer"
        >
          <ArrowLeft size={20} />
        </button>
        <div className="flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-2xl font-black text-slate-900 dark:text-white">
              {isEditMode
                ? (formData.status === 'draft' ? 'Edit Draft Task' : 'Edit Task Details')
                : (clonedFromTitle ? `Clone Task (From ${clonedFromTitle})` : 'Assign New Task')}
            </h1>
            {isEditMode && formData.status === 'draft' && (
              <span className="px-2.5 py-0.5 rounded-full text-xs font-black uppercase bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200">
                Draft
              </span>
            )}
          </div>
          <p className="text-sm text-slate-500 dark:text-slate-400 font-medium">
            {isEditMode
              ? 'Modify instructions, deadline, or allocate draft to students'
              : 'Create assignments, clone from an existing task, or save as a draft to allocate later'}
          </p>
        </div>
      </div>

      <div className="glass-panel p-6 sm:p-8 border border-slate-200 dark:border-slate-700/50 rounded-2xl shadow-sm bg-white dark:bg-slate-900">
        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Quick Clone From Existing Task Bar (Create Mode) */}
          {!isEditMode && cloneableTasks.length > 0 && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/25 border border-indigo-200/70 dark:border-indigo-800/50">
              <div className="flex items-center gap-2 text-xs font-bold text-indigo-700 dark:text-indigo-300 shrink-0">
                <Copy size={14} />
                <span>Clone From Existing Task (Optional):</span>
              </div>
              <select
                value={selectedCloneId}
                onChange={(e) => {
                  const chosen = cloneableTasks.find(t => t._id === e.target.value);
                  if (chosen) {
                    applyClonedTaskToForm(chosen);
                  } else {
                    setSelectedCloneId('');
                    setClonedFromTitle('');
                  }
                }}
                className="flex-1 sm:max-w-md px-3 py-2 rounded-xl border border-indigo-200 dark:border-indigo-700/70 bg-white dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-white cursor-pointer"
              >
                <option value="">-- Select an existing task to clone --</option>
                {cloneableTasks.slice(0, 80).map(t => (
                  <option key={t._id} value={t._id}>
                    {t.title} {t.status === 'draft' ? '[Draft]' : ''} {t.clusterNameSnapshot ? `(${t.clusterNameSnapshot})` : ''}
                  </option>
                ))}
              </select>
            </div>
          )}
          {/* Title */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
              <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300">Task Title</label>
              {!isEditMode && seqInfo && (
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 font-bold border border-indigo-200/70 dark:border-indigo-800/50">
                    <CalendarRange size={12} /> Profile: {seqInfo.autoPrefix}
                  </span>
                  <label className="inline-flex items-center gap-1 font-bold text-slate-600 dark:text-slate-300">
                    <span>W</span>
                    <input
                      type="number"
                      min="1"
                      value={seqOverride.week}
                      onChange={(e) => {
                        setTitleManuallyEdited(false);
                        setSeqOverride(prev => ({ ...prev, week: e.target.value }));
                      }}
                      className="w-12 px-1.5 py-0.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-center font-mono text-xs"
                    />
                  </label>
                  <label className="inline-flex items-center gap-1 font-bold text-slate-600 dark:text-slate-300">
                    <span>D</span>
                    <input
                      type="number"
                      min="1"
                      max="7"
                      value={seqOverride.day}
                      onChange={(e) => {
                        setTitleManuallyEdited(false);
                        setSeqOverride(prev => ({ ...prev, day: e.target.value }));
                      }}
                      className="w-12 px-1.5 py-0.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-center font-mono text-xs"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setTitleManuallyEdited(false);
                      if (suggestedSeqTitle) {
                        setFormData(prev => ({ ...prev, title: suggestedSeqTitle }));
                      }
                    }}
                    className="px-2 py-0.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-bold flex items-center gap-1 cursor-pointer"
                    title="Apply sequential title based on Week, Day & Cluster"
                  >
                    <RefreshCw size={11} /> Use {suggestedSeqTitle || 'Seq'}
                  </button>
                </div>
              )}
            </div>
            <input 
              required 
              type="text" 
              className="input-field py-2.5 px-4 text-base rounded-xl font-medium shadow-sm bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700" 
              placeholder="e.g. W3D2T1 or W3D2T1C_A"
              value={formData.title} 
              onChange={e => {
                setTitleManuallyEdited(true);
                setFormData({...formData, title: e.target.value});
              }} 
            />
          </div>

          {/* Format Selector */}
          <div>
            <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">Instructions Format</label>
            <div className="flex bg-slate-100 dark:bg-slate-800/80 p-1.5 rounded-xl border border-slate-200/50 dark:border-slate-700/30">
              <button 
                type="button"
                className={`flex-1 py-2 text-sm font-bold rounded-lg transition-all ${formData.taskType === 'text' ? 'bg-white dark:bg-slate-700 shadow text-slate-900 dark:text-white' : 'text-slate-500 hover:text-slate-700 dark:text-slate-400'}`}
                onClick={() => setFormData({...formData, taskType: 'text'})}
              >
                Text Instructions
              </button>
              <button 
                type="button"
                className={`flex-1 py-2 text-sm font-bold rounded-lg transition-all ${formData.taskType === 'file' ? 'bg-white dark:bg-slate-700 shadow text-slate-900 dark:text-white' : 'text-slate-500 hover:text-slate-700 dark:text-slate-400'}`}
                onClick={() => setFormData({...formData, taskType: 'file'})}
              >
                File Upload
              </button>
              <button 
                type="button"
                className={`flex-1 py-2 text-sm font-bold rounded-lg transition-all ${formData.taskType === 'link' ? 'bg-white dark:bg-slate-700 shadow text-slate-900 dark:text-white' : 'text-slate-500 hover:text-slate-700 dark:text-slate-400'}`}
                onClick={() => setFormData({...formData, taskType: 'link'})}
              >
                Link URL
              </button>
            </div>
          </div>

          {/* Text Editor */}
          {formData.taskType === 'text' && (
            <div>
              <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Task Instructions (Rich Text)</label>
              <div className="bg-white dark:bg-slate-900 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 shadow-inner">
                <ReactQuill 
                  theme="snow" 
                  value={formData.description} 
                  onChange={(val) => setFormData({...formData, description: val})} 
                  modules={quillModules} 
                  className="h-[550px] mb-16" 
                />
              </div>
            </div>
          )}

          {/* File Upload */}
          {formData.taskType === 'file' && (
            <div>
              <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Upload Task Instruction File</label>
              <div className="mt-1 flex justify-center px-6 pt-8 pb-8 border-2 border-slate-300 dark:border-slate-700 border-dashed rounded-xl bg-slate-50/50 dark:bg-slate-800/10">
                <div className="space-y-2 text-center">
                  <UploadCloud className="mx-auto h-12 w-12 text-indigo-500" />
                  <div className="flex text-sm text-slate-600 dark:text-slate-400 justify-center">
                    <label className="relative cursor-pointer bg-transparent rounded-md font-bold text-indigo-600 hover:text-indigo-500 focus-within:outline-none">
                      <span>Choose file</span>
                      <input type="file" className="sr-only" onChange={handleFileChange} />
                    </label>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                    {selectedFile ? selectedFile.name : (formData.fileUrl ? 'File already uploaded. Choose another to overwrite.' : 'Any document or archive up to 50MB')}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Link URL */}
          {formData.taskType === 'link' && (
            <div>
              <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Task Instructions Link URL</label>
              <div className="relative">
                <LinkIcon className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                <input 
                  required 
                  type="url" 
                  className="input-field pl-11 py-2.5 px-4 rounded-xl" 
                  placeholder="https://example.com/assignment-docs" 
                  value={formData.linkUrl || ''} 
                  onChange={e => setFormData({...formData, linkUrl: e.target.value})} 
                />
              </div>
            </div>
          )}

          {/* Due Date & Max Marks */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5 flex items-center justify-between">
                <span>Deadline (Date & Time) *</span>
                <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400">Live Countdown Enabled</span>
              </label>
              <input 
                required 
                type="datetime-local" 
                className="input-field py-2.5 px-4 rounded-xl bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 font-mono text-xs sm:text-sm text-slate-900 dark:text-white" 
                value={formData.dueDate} 
                onChange={e => setFormData({...formData, dueDate: e.target.value})} 
              />
              <p className="text-[11px] text-slate-400 mt-1">
                Students will see an active countdown with seconds. SaRu AI grading deducts 1 mark for each hour of delay.
              </p>
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Max Marks</label>
              <input 
                required 
                type="number" 
                className="input-field py-2.5 px-4 rounded-xl bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700" 
                value={formData.maxMarks} 
                onChange={e => setFormData({...formData, maxMarks: Number(e.target.value)})} 
              />
            </div>
          </div>

          {/* Select Batch, Target Cluster & Task Category */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Select Batch Target</label>
              <select 
                className="input-field py-2.5 px-4 rounded-xl bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 font-medium" 
                required 
                value={formData.batchId} 
                onChange={e => setFormData({...formData, batchId: e.target.value, clusterId: ''})}
              >
                {batches.map(b => <option key={b._id} value={b._id}>{b.batchName}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Target Cluster</label>
              <select 
                className="input-field py-2.5 px-4 rounded-xl bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 font-medium" 
                value={formData.clusterId || ''} 
                onChange={e => setFormData({...formData, clusterId: e.target.value})}
              >
                <option value="">Entire Batch (All Clusters)</option>
                {clusters.map(c => (
                  <option key={c._id} value={c._id}>{c.name} ({c.studentCount || 0} students)</option>
                ))}
              </select>
              <p className="text-[11px] text-slate-400 mt-1">
                Assign to all students in the batch or strictly to one cluster sector.
              </p>
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Task Category (CW/HW)</label>
              <select 
                className="input-field py-2.5 px-4 rounded-xl bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 font-medium" 
                required 
                value={formData.category} 
                onChange={e => setFormData({...formData, category: e.target.value})}
              >
                <option value="General">General</option>
                <option value="CW">Classwork (CW)</option>
                <option value="HW">Homework (HW)</option>
                <option value="Project">Project</option>
              </select>
            </div>
          </div>

          {/* Required Submission Links */}
          <div className="bg-slate-50 dark:bg-slate-800/40 p-5 rounded-2xl border border-slate-200/50 dark:border-slate-700/50 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200">
                  Multiple Links Submissions
                </label>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 block mt-0.5">
                  Request one or more links from students (e.g. GitHub repo, live URL, loom video)
                </span>
              </div>
              <button
                type="button"
                onClick={addRequiredLink}
                className="bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/40 dark:hover:bg-indigo-900/50 text-indigo-600 dark:text-indigo-400 border border-indigo-200/20 px-3.5 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer"
              >
                + Add Link Requirement
              </button>
            </div>

            {requiredLinks.length > 0 && (
              <div className="space-y-3 pt-2">
                {requiredLinks.map((link, idx) => (
                  <div key={idx} className="flex flex-col sm:flex-row gap-3 items-center bg-white dark:bg-slate-900 p-3.5 rounded-xl border border-slate-100 dark:border-slate-800 shadow-sm">
                    <div className="flex-1 w-full">
                      <input
                        required
                        type="text"
                        placeholder="Link Label (e.g. GitHub Repository)"
                        className="input-field py-2 px-3 text-sm rounded-lg"
                        value={link.label}
                        onChange={(e) => handleLinkChange(idx, 'label', e.target.value)}
                      />
                    </div>
                    <div className="w-full sm:w-[150px] shrink-0">
                      <select
                        className="input-field py-2 px-3 text-sm rounded-lg font-bold"
                        value={link.isMandatory ? 'true' : 'false'}
                        onChange={(e) => handleLinkChange(idx, 'isMandatory', e.target.value === 'true')}
                      >
                        <option value="true">Mandatory</option>
                        <option value="false">Optional</option>
                      </select>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeRequiredLink(idx)}
                      className="p-2 hover:bg-rose-50 dark:hover:bg-rose-950/20 text-rose-500 rounded-lg transition-all cursor-pointer border border-transparent"
                    >
                      <X size={16} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Scheduled Release */}
          <div>
            <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Schedule Release (Optional)</label>
            <input 
              type="datetime-local" 
              className="input-field py-2.5 px-4 rounded-xl bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700" 
              value={formData.scheduledAt || ''} 
              onChange={e => setFormData({...formData, scheduledAt: e.target.value})} 
            />
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1.5 font-medium">
              Leave empty to release immediately. If set, students will not see this task until the scheduled date-time.
            </p>
          </div>

          {/* Submit Actions */}
          <div className="pt-6 flex flex-col sm:flex-row gap-3 border-t border-slate-100 dark:border-slate-800">
            <button 
              type="button" 
              onClick={handleCancel} 
              className="sm:w-36 py-3 px-4 rounded-xl font-bold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-slate-800 transition-all text-sm cursor-pointer border border-transparent"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => saveTaskWithStatus('draft')}
              className="flex-1 py-3 px-4 rounded-xl font-bold text-slate-800 dark:text-slate-100 bg-slate-200/80 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-600 transition-all text-sm cursor-pointer flex justify-center items-center gap-2 disabled:opacity-50"
            >
              {saving ? <Loader2 size={16} className="animate-spin" /> : <FileEdit size={16} />}
              {isEditMode && formData.status === 'draft' ? 'Update Draft' : 'Save as Draft'}
            </button>
            <button 
              type="submit" 
              disabled={saving} 
              className="flex-1 bg-gradient-to-r from-indigo-500 to-blue-600 hover:from-indigo-600 hover:to-blue-700 text-white font-bold py-3 px-4 rounded-xl flex justify-center items-center gap-2 text-sm shadow-md shadow-indigo-500/20 hover:scale-[1.01] transition-all cursor-pointer disabled:opacity-50"
            >
              {saving ? <Loader2 size={18} className="animate-spin" /> : <Save size={18} />}
              {saving
                ? 'Saving...'
                : isEditMode
                  ? (formData.status === 'draft' ? 'Allocate / Publish Task' : 'Update Task')
                  : 'Assign Task'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default TaskCreateEdit;
