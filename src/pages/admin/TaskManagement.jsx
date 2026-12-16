import { useState, useEffect, useRef } from 'react';
import { useNavigate, useSearchParams, useLocation } from 'react-router-dom';
import axios from 'axios';
import Swal from 'sweetalert2';
import { BookOpen, Plus, FileText as FileTextIcon, Edit, Trash2, Link as LinkIcon, RefreshCw, Search, RotateCcw, CheckCircle, Clock, Calendar, Award, Tag, X, ExternalLink, Download, Eye, Coins, FileSpreadsheet, Copy, FileEdit, Sparkles, Users, CheckSquare, Square, Loader2 } from 'lucide-react';
import SkeletonLoader from '../../components/SkeletonLoader';
import ClusterBadge from '../../components/ClusterBadge';
import SaruAiAvatar from '../../components/SaruAiAvatar';
import { useAuth } from '../../context/AuthContext';
import { useGlobalBatch } from '../../context/GlobalBatchContext';
import { sanitizeTaskHtml } from '../../utils/taskFormatter';

// Live real-time Countdown Timer for Modal & Cards
const TaskCountdownTimer = ({ dueDate }) => {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);

  if (!dueDate) return null;
  const dueTime = new Date(dueDate).getTime();
  const diffMs = dueTime - now;

  if (diffMs <= 0) {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-bold bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
        <Clock size={12} className="text-rose-500" />
        <span>Deadline Expired</span>
      </span>
    );
  }

  const days = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diffMs % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
  const minutes = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));
  const seconds = Math.floor((diffMs % (1000 * 60)) / 1000);

  return (
    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-black bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 shadow-2xs font-mono">
      <Clock size={12} className="text-emerald-500 animate-pulse" />
      <span>
        {days > 0 ? `${days}d ` : ''}
        {String(hours).padStart(2, '0')}:{String(minutes).padStart(2, '0')}:{String(seconds).padStart(2, '0')} left
      </span>
    </span>
  );
};

const formatDateTime = (dateString) => {
  if (!dateString) return 'N/A';
  const d = new Date(dateString);
  if (isNaN(d.getTime())) return 'N/A';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  let hours = d.getHours();
  const minutes = String(d.getMinutes()).padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12;
  hours = hours ? hours : 12;
  const timeStr = `${String(hours).padStart(2, '0')}:${minutes} ${ampm}`;
  return `${dd}/${mm}/${yyyy}, ${timeStr}`;
};

const TaskManagement = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const { socket } = useAuth();
  const { selectedBatchId, selectedBatchName, batchesList } = useGlobalBatch();
  const [tasks, setTasks] = useState([]);
  const [clusterBLoads, setClusterBLoads] = useState([]);
  const [batches, setBatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const hasLoadedRef = useRef(false);
  const [selectedTaskForView, setSelectedTaskForView] = useState(null);
  
  // Filter States
  const [searchTerm, setSearchTerm] = useState('');
  const [filterCategory, setFilterCategory] = useState('All');
  const [filterCluster, setFilterCluster] = useState('All');
  const [filterClusterBPercent, setFilterClusterBPercent] = useState('none'); // 'none' | 'all' | '100' | '75' | '50' | '25'
  const [clusters, setClusters] = useState([]);
  const [taskViewTab, setTaskViewTab] = useState(
    searchParams.get('tab') === 'drafts' ? 'drafts' : (searchParams.get('tab') === 'scheduled' ? 'scheduled' : 'live')
  ); // 'live' | 'scheduled' | 'drafts'
  const [selectedTaskKeys, setSelectedTaskKeys] = useState([]);
  const [deletingBulk, setDeletingBulk] = useState(false);
  const [clearingClusterBLoads, setClearingClusterBLoads] = useState(false);

  useEffect(() => {
    setSelectedTaskKeys([]);
  }, [taskViewTab, selectedBatchId, filterClusterBPercent]);

  const fetchData = async ({ silent = false } = {}) => {
    try {
      if (silent || hasLoadedRef.current) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      const queryParam = (selectedBatchId && selectedBatchId !== 'all') ? `?batchId=${selectedBatchId}` : '';
      const activeClusterBatchId = (selectedBatchId && selectedBatchId !== 'all') ? selectedBatchId : '';
      const [tasksRes, clusterBRes, batchesRes, clustersRes] = await Promise.all([
        axios.get(`/tasks${queryParam}`),
        axios.get(`/tasks/cluster-b-loads${queryParam}`).catch(() => ({ data: { loads: [] } })),
        batchesList?.length > 0 ? Promise.resolve({ data: batchesList }) : axios.get('/batches'),
        activeClusterBatchId ? axios.get(`/clusters?batchId=${activeClusterBatchId}`).catch(() => ({ data: { clusters: [] } })) : Promise.resolve({ data: { clusters: [] } })
      ]);
      setTasks(tasksRes.data);
      setClusterBLoads(Array.isArray(clusterBRes.data?.loads) ? clusterBRes.data.loads : []);
      setBatches(batchesRes.data);
      setClusters(clustersRes.data?.clusters || []);
      hasLoadedRef.current = true;
    } catch (error) {
      console.error('Error fetching data:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => { 
    fetchData(); 
  }, [selectedBatchId]);

  useEffect(() => {
    if (!socket) return;
    let debounceTimer = null;
    const triggerSilentSync = () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        fetchData({ silent: true });
      }, 600);
    };
    const events = ['daily-workload-updated', 'weekly_workload_published', 'clusters_updated'];
    events.forEach((ev) => socket.on(ev, triggerSilentSync));
    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      events.forEach((ev) => socket.off(ev, triggerSilentSync));
    };
  }, [socket, selectedBatchId]);

  // Auto-open preview modal if navigating from a notification referencing a task
  useEffect(() => {
    const targetTaskId = searchParams.get('taskId') || location.state?.taskId;
    const targetTaskTitle = (searchParams.get('taskTitle') || location.state?.taskTitle || '').trim().toLowerCase();
    
    if ((targetTaskId || targetTaskTitle) && tasks.length > 0) {
      const match = tasks.find(t => 
        (targetTaskId && t._id === targetTaskId) || 
        (targetTaskTitle && t.title?.toLowerCase() === targetTaskTitle) ||
        (targetTaskTitle && t.title?.toLowerCase().includes(targetTaskTitle))
      );
      if (match) {
        setSelectedTaskForView(match);
      }
    }
  }, [tasks, searchParams, location.state]);

  // Tab synchronization: Auto-refresh when localStorage change notification triggers
  useEffect(() => {
    const handleSyncRefresh = (e) => {
      if (e.key === 'task_management_refresh') {
        fetchData();
      }
    };
    window.addEventListener('storage', handleSyncRefresh);
    return () => window.removeEventListener('storage', handleSyncRefresh);
  }, []);

  const openCreateModal = () => {
    navigate('/tasks/create');
  };

  const handleEdit = (task) => {
    const targetId = task.sourceTaskId || task._id;
    const payloadTask = task.isClusterBLoad
      ? { ...task, _id: targetId, title: task.baseTitle || task.title }
      : task;
    navigate(`/tasks/edit/${targetId}`, { state: { task: payloadTask } });
  };

  const handleClone = (task) => {
    const targetId = task.sourceTaskId || task._id;
    const payloadTask = task.isClusterBLoad
      ? { ...task, _id: targetId, title: task.baseTitle || task.title }
      : task;
    navigate(`/tasks/create?cloneFrom=${targetId}`, { state: { cloneTask: payloadTask } });
  };

  const handlePublishDraft = async (task) => {
    if (!task.dueDate) {
      await Swal.fire({
        title: 'Deadline Needed Before Publishing',
        text: 'This draft does not have a deadline yet. Opening the editor so you can set a deadline and allocate it.',
        icon: 'info',
        confirmButtonText: 'Open Draft'
      });
      return handleEdit(task);
    }

    const result = await Swal.fire({
      title: 'Allocate Draft Task?',
      text: task.scheduledAt && new Date(task.scheduledAt) > new Date()
        ? `"${task.title}" will be moved to Scheduled tasks and unlock at its scheduled time.`
        : `"${task.title}" will be published immediately and students will be notified.`,
      icon: 'question',
      showCancelButton: true,
      confirmButtonColor: '#10b981',
      cancelButtonColor: '#64748b',
      confirmButtonText: 'Yes, Allocate Now'
    });
    if (!result.isConfirmed) return;

    try {
      await axios.put(`/tasks/${task._id}`, { status: 'published' });
      fetchData();
      localStorage.setItem('task_management_refresh', Date.now().toString());
      Swal.fire({
        title: 'Allocated!',
        text: 'Draft task has been published.',
        icon: 'success',
        timer: 1500,
        showConfirmButton: false
      });
    } catch (error) {
      Swal.fire('Error', error.response?.data?.message || 'Could not publish draft task.', 'error');
    }
  };

  const handleDelete = async (taskId) => {
    const result = await Swal.fire({
      title: 'Delete Task?',
      text: "You won't be able to revert this!",
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#ef4444',
      cancelButtonColor: '#64748b',
      confirmButtonText: 'Yes, delete it!'
    });

    if (result.isConfirmed) {
      try {
        await axios.delete(`/tasks/${taskId}`);
        setSelectedTaskKeys(prev => prev.filter(k => k !== taskId));
        fetchData();
        Swal.fire('Deleted!', 'Task has been deleted.', 'success');
      } catch (error) {
        Swal.fire('Error', error.response?.data?.message || 'Could not delete task.', 'error');
      }
    }
  };

  const handleToggleSelectTask = (taskKey) => {
    setSelectedTaskKeys(prev => (
      prev.includes(taskKey) ? prev.filter(k => k !== taskKey) : [...prev, taskKey]
    ));
  };

  const handleBulkDeleteSelected = async (overrideKeys = null) => {
    const keysToDelete = Array.isArray(overrideKeys) ? overrideKeys : selectedTaskKeys;
    const itemPool = isClusterBFilterActive ? clusterBLoads : tasks;
    const pickedItems = itemPool.filter(item => keysToDelete.includes(item._id));

    if (pickedItems.length === 0) {
      Swal.fire('No Selection', 'Select at least one task or Cluster B load first.', 'info');
      return;
    }

    const normalTaskIds = pickedItems.filter(i => !i.isClusterBLoad).map(i => i._id);
    const clusterBItems = pickedItems
      .filter(i => i.isClusterBLoad)
      .map(i => ({
        sourceTaskId: i.sourceTaskId,
        approvedWorkloadPercent: i.approvedWorkloadPercent,
        batchId: i.batchId?._id || i.batchId || null
      }));

    const confirm = await Swal.fire({
      title: `Delete ${pickedItems.length} Selected Item(s)?`,
      text: clusterBItems.length > 0 && normalTaskIds.length === 0
        ? `This removes ${clusterBItems.length} SaRu AI Cluster B load group(s) from assigned Cluster B students.`
        : 'Selected tasks and any linked Cluster B allocations will be permanently deleted.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#ef4444',
      cancelButtonColor: '#64748b',
      confirmButtonText: `Yes, Delete (${pickedItems.length})`
    });

    if (!confirm.isConfirmed) return;

    setDeletingBulk(true);
    try {
      const { data } = await axios.post('/tasks/bulk-delete', {
        taskIds: normalTaskIds,
        clusterBLoadItems: clusterBItems
      });
      setSelectedTaskKeys([]);
      await fetchData();
      localStorage.setItem('task_management_refresh', Date.now().toString());
      Swal.fire({
        icon: 'success',
        title: 'Deleted!',
        text: data?.message || `Deleted ${pickedItems.length} selected item(s).`,
        timer: 1800,
        showConfirmButton: false
      });
    } catch (error) {
      Swal.fire('Delete Error', error.response?.data?.message || 'Could not delete selected items.', 'error');
    } finally {
      setDeletingBulk(false);
    }
  };

  const handleClearAllClusterBLoads = async () => {
    const specificPct = ['100', '75', '50', '25'].includes(String(filterClusterBPercent))
      ? Number(filterClusterBPercent)
      : null;

    const confirm = await Swal.fire({
      title: specificPct
        ? `Delete All ${specificPct}% Cluster B Loads?`
        : 'Delete All Cluster B Loads Assigned by SaRu AI?',
      text: specificPct
        ? `This clears all ${specificPct}% Cluster B task allocations in the selected scope without deleting Cluster A source tasks.`
        : 'This clears all Cluster B loads assigned by SaRu AI in the selected scope without deleting Cluster A source tasks.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#ef4444',
      cancelButtonColor: '#64748b',
      confirmButtonText: 'Yes, Delete Cluster B Loads'
    });

    if (!confirm.isConfirmed) return;

    setClearingClusterBLoads(true);
    try {
      const { data } = await axios.post('/workload-publications/clear-cluster-b-loads', {
        batchId: selectedBatchId || 'all',
        approvedWorkloadPercent: specificPct,
        scope: 'all'
      });
      setSelectedTaskKeys([]);
      await fetchData();
      localStorage.setItem('task_management_refresh', Date.now().toString());
      Swal.fire({
        icon: 'success',
        title: 'Cluster B Loads Deleted',
        text: data?.message || 'All selected Cluster B loads cleared.',
        timer: 1800,
        showConfirmButton: false
      });
    } catch (error) {
      Swal.fire('Clear Error', error.response?.data?.message || 'Failed to delete Cluster B loads.', 'error');
    } finally {
      setClearingClusterBLoads(false);
    }
  };

  const handleAssignNow = async (task) => {
    const result = await Swal.fire({
      title: 'Assign Task Now?',
      text: 'This will publish the task immediately, making it visible to all students of the batch.',
      icon: 'question',
      showCancelButton: true,
      confirmButtonColor: '#10b981',
      cancelButtonColor: '#64748b',
      confirmButtonText: 'Yes, assign now!'
    });

    if (result.isConfirmed) {
      try {
        await axios.put(`/tasks/${task._id}`, {
          scheduledAt: null
        });
        fetchData();
        
        // Trigger cross-tab local storage update notification
        localStorage.setItem('task_management_refresh', Date.now().toString());

        Swal.fire({
          title: 'Assigned!',
          text: 'Task has been assigned immediately.',
          icon: 'success',
          timer: 1500,
          showConfirmButton: false
        });
      } catch (error) {
        Swal.fire('Error', error.response?.data?.message || 'Could not assign task.', 'error');
      }
    }
  };

  const handleViewTaskText = (task) => {
    setSelectedTaskForView(task);
  };

  const isClusterBOption = (clusterObj) => {
    if (!clusterObj) return false;
    return clusterObj.workloadType === 'flexible' || /\bcluster[\s_-]*b\b/i.test(clusterObj.name || '');
  };

  const selectedClusterObj = clusters.find(c => String(c._id) === String(filterCluster));
  const isClusterBFilterActive = filterClusterBPercent !== 'none' || isClusterBOption(selectedClusterObj);
  const hasClusterBOption = clusters.some(isClusterBOption) || clusterBLoads.length > 0;

  const handleClusterSelectChange = (nextClusterVal) => {
    setFilterCluster(nextClusterVal);
    const chosen = clusters.find(c => String(c._id) === String(nextClusterVal));
    if (isClusterBOption(chosen)) {
      if (filterClusterBPercent === 'none') {
        setFilterClusterBPercent('all');
      }
    } else if (nextClusterVal !== 'All') {
      setFilterClusterBPercent('none');
    }
  };

  const handleResetFilters = () => {
    setSearchTerm('');
    setFilterCategory('All');
    setFilterCluster('All');
    setFilterClusterBPercent('none');
  };

  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);

  const baseClusterBMatches = clusterBLoads.filter(task => {
    const titleText = `${task.title || ''} ${task.baseTitle || ''}`;
    const descText = task.description || '';
    const matchesSearch =
      titleText.toLowerCase().includes(searchTerm.toLowerCase()) ||
      descText.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesCategory = filterCategory === 'All' || task.category === filterCategory;
    return matchesSearch && matchesCategory;
  });

  const matchingTasks = isClusterBFilterActive
    ? baseClusterBMatches.filter(task => (
        filterClusterBPercent === 'none' ||
        filterClusterBPercent === 'all' ||
        String(task.approvedWorkloadPercent) === String(filterClusterBPercent)
      ))
    : tasks.filter(task => {
        const titleText = task.title || '';
        const descText = task.description || '';
        const matchesSearch =
          titleText.toLowerCase().includes(searchTerm.toLowerCase()) ||
          descText.toLowerCase().includes(searchTerm.toLowerCase());
        const matchesCategory = filterCategory === 'All' || task.category === filterCategory;
        const taskClusterId = task.clusterId?._id || task.clusterId || '';
        const matchesCluster =
          filterCluster === 'All' ||
          (filterCluster === 'batch' ? !taskClusterId : taskClusterId === filterCluster);
        return matchesSearch && matchesCategory && matchesCluster;
      });

  const clusterBTierCountsForActiveTab = [100, 75, 50, 25].reduce((acc, pct) => {
    const tierItems = baseClusterBMatches.filter(item => Number(item.approvedWorkloadPercent) === pct);
    const tabItems = taskViewTab === 'scheduled'
      ? tierItems.filter(item => item.scheduledAt && new Date(item.scheduledAt).getTime() > nowMs)
      : tierItems.filter(item => !item.scheduledAt || new Date(item.scheduledAt).getTime() <= nowMs);
    acc[pct] = tabItems.length;
    acc.all += tabItems.length;
    return acc;
  }, { all: 0, 100: 0, 75: 0, 50: 0, 25: 0 });

  const draftTasks = matchingTasks
    .filter(task => task.status === 'draft')
    .sort((a, b) => new Date(b.updatedAt || b.createdAt).getTime() - new Date(a.updatedAt || a.createdAt).getTime());

  const liveTasks = matchingTasks
    .filter(task => task.status !== 'draft' && (!task.scheduledAt || new Date(task.scheduledAt).getTime() <= nowMs))
    .sort((a, b) => {
      const aEff = (a.scheduledAt ? new Date(a.scheduledAt).getTime() : 0) || new Date(a.createdAt).getTime();
      const bEff = (b.scheduledAt ? new Date(b.scheduledAt).getTime() : 0) || new Date(b.createdAt).getTime();
      if (bEff !== aEff) return bEff - aEff;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });

  const scheduledTasks = matchingTasks
    .filter(task => task.status !== 'draft' && task.scheduledAt && new Date(task.scheduledAt).getTime() > nowMs)
    .sort((a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime());

  const displayedTasks = taskViewTab === 'drafts'
    ? draftTasks
    : (taskViewTab === 'scheduled' ? scheduledTasks : liveTasks);

  const formatDescriptionPreview = (html) => {
    if (!html) return 'Text instructions provided for this task.';
    return html
      .replace(/<[^>]*>/g, ' ')
      .replace(/&nbsp;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/\s+/g, ' ')
      .trim();
  };

  if (loading) return <SkeletonLoader type="card-grid" />;

  return (
    <div className="space-y-4 max-w-7xl mx-auto pb-12">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-3 min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">Task Management</h1>
          {/* Inline Live vs Scheduled vs Drafts Switcher */}
          <div className="grid grid-cols-3 sm:inline-flex items-center gap-1 bg-white dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700/60 shadow-2xs w-full sm:w-auto">
            <button
              onClick={() => setTaskViewTab('live')}
              className={`flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                taskViewTab === 'live'
                  ? 'bg-emerald-600 text-white shadow-2xs'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700/60'
              }`}
            >
              <CheckCircle size={13} />
              <span>Live</span>
              <span className={`px-1.5 py-0.5 rounded-full text-[11px] font-extrabold leading-none ${
                taskViewTab === 'live' ? 'bg-white/20 text-white' : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
              }`}>
                {liveTasks.length}
              </span>
            </button>

            <button
              onClick={() => setTaskViewTab('scheduled')}
              className={`flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                taskViewTab === 'scheduled'
                  ? 'bg-amber-500 text-white shadow-2xs'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700/60'
              }`}
            >
              <Clock size={13} />
              <span>Scheduled</span>
              <span className={`px-1.5 py-0.5 rounded-full text-[11px] font-extrabold leading-none ${
                taskViewTab === 'scheduled' ? 'bg-white/20 text-white' : 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
              }`}>
                {scheduledTasks.length}
              </span>
            </button>

            <button
              onClick={() => setTaskViewTab('drafts')}
              className={`flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                taskViewTab === 'drafts'
                  ? 'bg-slate-700 text-white shadow-2xs'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700/60'
              }`}
            >
              <FileEdit size={13} />
              <span>Drafts</span>
              <span className={`px-1.5 py-0.5 rounded-full text-[11px] font-extrabold leading-none ${
                taskViewTab === 'drafts' ? 'bg-white/20 text-white' : 'bg-slate-500/15 text-slate-600 dark:text-slate-300'
              }`}>
                {draftTasks.length}
              </span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-row items-center gap-2 sm:gap-2.5 w-full lg:w-auto">
          {taskViewTab === 'drafts' && draftTasks.length > 0 && (
            <button
              onClick={() => navigate('/tasks/bulk', { state: { preloadTasks: draftTasks, mode: 'drafts' } })}
              className="bg-slate-800 hover:bg-slate-700 text-white font-bold py-2 px-3 sm:px-4 text-xs sm:text-sm rounded-xl flex items-center justify-center gap-1.5 shadow-md transition-all hover:-translate-y-0.5 whitespace-nowrap cursor-pointer"
            >
              <Calendar size={15} /> <span>Schedule All Drafts ({draftTasks.length})</span>
            </button>
          )}
          <button
            onClick={() => navigate('/tasks/bulk')}
            className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-2 px-3 sm:px-4 text-xs sm:text-sm rounded-xl flex items-center justify-center gap-1.5 sm:gap-2 shadow-md shadow-emerald-500/20 transition-all hover:-translate-y-0.5 whitespace-nowrap cursor-pointer"
          >
            <FileSpreadsheet size={15} /> <span className="truncate">Bulk Allocator</span>
          </button>
          <button 
            onClick={openCreateModal} 
            className="bg-gradient-to-r from-indigo-500 to-blue-600 hover:from-indigo-600 hover:to-blue-700 text-white font-bold py-2 px-3 sm:px-5 text-xs sm:text-sm rounded-xl flex items-center justify-center gap-1.5 sm:gap-2 shadow-md shadow-indigo-500/25 transition-all hover:-translate-y-0.5 whitespace-nowrap cursor-pointer"
          >
            <Plus size={15} /> <span>Assign Task</span>
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-2.5 bg-white dark:bg-slate-800 p-3 rounded-xl border border-slate-200 dark:border-slate-700/50 shadow-sm">
        <div className="relative w-full sm:w-auto sm:flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
          <input 
            type="text" 
            placeholder="Search task title or description..."
            className="input-field pl-9 py-1.5 text-sm w-full"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>

        <button
          onClick={() => fetchData({ silent: true })}
          disabled={loading || refreshing}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors shrink-0 cursor-pointer text-xs font-bold"
          title="Refresh Data"
        >
          <RefreshCw size={15} className={(loading || refreshing) ? 'animate-spin text-indigo-500' : ''} />
          {refreshing && <span>Syncing...</span>}
        </button>

        <div className="px-3 py-1.5 bg-indigo-50/80 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 rounded-lg text-xs font-bold border border-indigo-200 dark:border-indigo-800/60 flex items-center gap-1.5 max-w-full min-w-0">
          <span className="shrink-0">Scope:</span>
          <span className="text-slate-800 dark:text-white font-extrabold truncate">{selectedBatchName || (batchesList.find(b => b._id === selectedBatchId)?.batchName || 'Active Batch')}</span>
        </div>

        <select 
          className="input-field py-1.5 text-sm w-full sm:w-auto min-w-[140px]"
          value={filterCategory}
          onChange={(e) => setFilterCategory(e.target.value)}
        >
          <option value="All">All Categories</option>
          <option value="General">General</option>
          <option value="HW">HW</option>
          <option value="CW">CW</option>
          <option value="Project">Project</option>
        </select>

        {clusters.length > 0 && (
          <select
            className="input-field py-1.5 text-sm w-full sm:w-auto min-w-[140px]"
            value={filterCluster}
            onChange={(e) => handleClusterSelectChange(e.target.value)}
          >
            <option value="All">All Clusters</option>
            <option value="batch">Entire Batch (Shared)</option>
            {clusters.map(c => (
              <option key={c._id} value={c._id}>{c.name}</option>
            ))}
          </select>
        )}

        {hasClusterBOption && taskViewTab !== 'drafts' && (
          <select
            className="input-field py-1.5 text-sm w-full sm:w-auto min-w-[165px] font-semibold text-indigo-700 dark:text-indigo-300"
            value={isClusterBFilterActive ? (filterClusterBPercent === 'none' ? 'all' : filterClusterBPercent) : 'none'}
            onChange={(e) => {
              const val = e.target.value;
              setFilterClusterBPercent(val);
              if (val === 'none' && isClusterBOption(selectedClusterObj)) {
                setFilterCluster('All');
              }
            }}
            title="Inspect Cluster B % workloads assigned by SaRu AI"
          >
            <option value="none">Cluster A / Source Tasks</option>
            <option value="all">Cluster B: All % Loads</option>
            <option value="100">Cluster B: 100% Load</option>
            <option value="75">Cluster B: 75% Load</option>
            <option value="50">Cluster B: 50% Load</option>
            <option value="25">Cluster B: 25% Load</option>
          </select>
        )}

        <button 
          onClick={handleResetFilters}
          className="px-3 py-1.5 flex items-center justify-center gap-1.5 font-medium text-sm text-rose-600 bg-rose-50 dark:bg-rose-900/20 rounded-lg hover:bg-rose-100 transition-colors border border-rose-100 dark:border-rose-800/50 whitespace-nowrap cursor-pointer w-full sm:w-auto sm:ml-auto"
          title="Reset Filters"
        >
          <RotateCcw size={14} /> Reset
        </button>
      </div>

      {/* Quick Cluster B % Load View Switcher (highlighted inside Scheduled & Live) */}
      {hasClusterBOption && taskViewTab !== 'drafts' && (
        <div className="flex flex-wrap items-center justify-between gap-2.5 bg-gradient-to-r from-indigo-50/80 via-white to-emerald-50/70 dark:from-indigo-950/30 dark:via-slate-800/90 dark:to-emerald-950/20 px-3.5 py-2.5 rounded-xl border border-indigo-200/70 dark:border-indigo-800/50 shadow-2xs">
          <div className="flex items-center gap-2 text-xs font-extrabold text-indigo-700 dark:text-indigo-300">
            <SaruAiAvatar size={18} />
            <span>
              {taskViewTab === 'scheduled' ? 'Scheduled View Mode:' : 'Cluster Load View:'}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { key: 'none', label: 'Cluster A / Source', count: null },
              { key: 'all', label: 'Cluster B (All %)', count: clusterBTierCountsForActiveTab.all },
              { key: '100', label: '100% Load', count: clusterBTierCountsForActiveTab[100] },
              { key: '75', label: '75% Load', count: clusterBTierCountsForActiveTab[75] },
              { key: '50', label: '50% Load', count: clusterBTierCountsForActiveTab[50] },
              { key: '25', label: '25% Load', count: clusterBTierCountsForActiveTab[25] }
            ].map(opt => {
              const activeKey = isClusterBFilterActive
                ? (filterClusterBPercent === 'none' ? 'all' : filterClusterBPercent)
                : 'none';
              const isActive = activeKey === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => {
                    setFilterClusterBPercent(opt.key);
                    if (opt.key === 'none' && isClusterBOption(selectedClusterObj)) {
                      setFilterCluster('All');
                    }
                  }}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer border ${
                    isActive
                      ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                      : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-indigo-300 dark:hover:border-indigo-700'
                  }`}
                >
                  <span>{opt.label}</span>
                  {opt.count !== null && (
                    <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-black leading-none ${
                      isActive ? 'bg-white/20 text-white' : 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400'
                    }`}>
                      {opt.count}
                    </span>
                  )}
                </button>
              );
            })}
            {clusterBLoads.length > 0 && (
              <button
                type="button"
                disabled={clearingClusterBLoads}
                onClick={handleClearAllClusterBLoads}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold bg-rose-50 hover:bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300 border border-rose-200 dark:border-rose-800/60 transition-colors cursor-pointer disabled:opacity-50"
                title="Delete SaRu AI assigned Cluster B loads"
              >
                {clearingClusterBLoads ? <Loader2 size={12} className="animate-spin" /> : <Trash2 size={12} />}
                <span>
                  {['100', '75', '50', '25'].includes(String(filterClusterBPercent))
                    ? `Delete All ${filterClusterBPercent}% Loads`
                    : 'Delete All Cluster B Loads'}
                </span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Multi-Select & Bulk Delete Action Bar */}
      {displayedTasks.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2.5 bg-white dark:bg-slate-800/80 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700/70 shadow-2xs">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                const visibleIds = displayedTasks.map(t => t._id);
                const allSelected = visibleIds.length > 0 && visibleIds.every(id => selectedTaskKeys.includes(id));
                setSelectedTaskKeys(allSelected ? [] : visibleIds);
              }}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-700/70 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
            >
              {displayedTasks.length > 0 && displayedTasks.every(t => selectedTaskKeys.includes(t._id))
                ? <CheckSquare size={14} className="text-indigo-600 dark:text-indigo-400" />
                : <Square size={14} className="text-slate-400" />}
              <span>
                {displayedTasks.length > 0 && displayedTasks.every(t => selectedTaskKeys.includes(t._id))
                  ? `Deselect All (${displayedTasks.length})`
                  : `Select All (${displayedTasks.length})`}
              </span>
            </button>
            {selectedTaskKeys.length > 0 && (
              <span className="text-xs font-extrabold text-indigo-600 dark:text-indigo-400">
                {selectedTaskKeys.length} selected
              </span>
            )}
          </div>

          {selectedTaskKeys.length > 0 && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedTaskKeys([])}
                className="px-2.5 py-1.5 rounded-lg text-xs font-bold text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200 cursor-pointer"
              >
                Clear
              </button>
              <button
                type="button"
                disabled={deletingBulk}
                onClick={() => handleBulkDeleteSelected()}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-extrabold shadow-xs cursor-pointer"
              >
                {deletingBulk ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
                <span>Delete Selected ({selectedTaskKeys.length})</span>
              </button>
            </div>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
        {displayedTasks.length === 0 ? (
          <div className="col-span-full glass-panel p-12 text-center text-slate-500 dark:text-slate-400">
            <CheckCircle className="w-16 h-16 mx-auto mb-4 text-emerald-400 opacity-50" />
            <p className="text-xl font-bold text-slate-800 dark:text-slate-200">
              {taskViewTab === 'drafts'
                ? 'No draft tasks saved'
                : (taskViewTab === 'scheduled' ? 'No scheduled tasks' : 'No live tasks found')}
            </p>
            <p className="text-sm mt-1 font-medium">
              {taskViewTab === 'drafts'
                ? 'Save tasks as Draft from Assign Task or Bulk Allocator to edit and allocate them later.'
                : taskViewTab === 'scheduled'
                  ? 'All upcoming tasks have already been released or none are scheduled.'
                  : 'Try adjusting your filters or switch to Scheduled / Draft Tasks.'}
            </p>
          </div>
        ) : (
          displayedTasks.map(task => {
            const isDraft = task.status === 'draft';
            const isOverdue = !isDraft && task.dueDate && new Date() > new Date(task.dueDate);
            const isScheduled = !isDraft && task.scheduledAt && new Date(task.scheduledAt) > new Date();
            const isSelected = selectedTaskKeys.includes(task._id);
            return (
              <div 
                key={task._id} 
                className={`rounded-2xl bg-white dark:bg-slate-800/90 border p-5 sm:p-6 shadow-xs hover:shadow-md transition-all flex flex-col justify-between border-l-4 ${
                  isSelected
                    ? 'border-indigo-500 ring-2 ring-indigo-500/30 bg-indigo-50/20 dark:bg-indigo-950/20'
                    : 'border-slate-200/90 dark:border-slate-700/80'
                } ${
                  isDraft ? 'border-l-slate-400' : isScheduled ? 'border-l-amber-500' : isOverdue ? 'border-l-rose-500' : 'border-l-indigo-500'
                }`}
              >
                <div>
                  {/* Top Meta & Action Bar */}
                  <div className="flex items-center justify-between gap-2 mb-3 pb-2.5 border-b border-slate-100 dark:border-slate-700/50">
                    <div className="flex items-center gap-2 flex-wrap min-w-0">
                      <button
                        type="button"
                        onClick={() => handleToggleSelectTask(task._id)}
                        className="p-0.5 rounded text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer shrink-0"
                        title={isSelected ? 'Deselect' : 'Select'}
                      >
                        {isSelected ? <CheckSquare size={16} className="text-indigo-600 dark:text-indigo-400" /> : <Square size={16} />}
                      </button>
                      {task.batchId?.batchName && (
                        <span 
                          className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200/60 dark:border-indigo-800/50 truncate max-w-[220px]" 
                          title={task.batchId.batchName}
                        >
                          {task.batchId.batchName}
                        </span>
                      )}
                      {(task.clusterId?.name || task.clusterNameSnapshot) && (
                        <ClusterBadge
                          name={task.clusterId?.name || task.clusterNameSnapshot}
                          color={task.clusterId?.color || (task.isClusterBLoad ? 'emerald' : 'indigo')}
                        />
                      )}
                      {task.isClusterBLoad && (
                        <>
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-indigo-600 text-white shadow-2xs">
                            <SaruAiAvatar size={13} /> {task.approvedWorkloadPercent}% Load
                          </span>
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800/60">
                            <Users size={10} /> {task.studentCount || 0}
                          </span>
                        </>
                      )}
                      {isDraft && (
                        <span className="bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200 text-[10px] font-extrabold px-2 py-0.5 rounded-full uppercase tracking-wider border border-slate-300 dark:border-slate-600">
                          Draft
                        </span>
                      )}
                      {task.isOptional && (
                        <span
                          className="bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 text-[10px] font-extrabold px-2 py-0.5 rounded-full uppercase tracking-wider border border-amber-300/70 dark:border-amber-800/60"
                          title="Optional task — excluded from Check-In Permissions pending tasks"
                        >
                          Optional
                        </span>
                      )}
                      {isOverdue && (
                        <span className="bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 text-[10px] font-extrabold px-2 py-0.5 rounded-full uppercase tracking-wider border border-rose-200 dark:border-rose-800/50">
                          Overdue
                        </span>
                      )}
                      {isScheduled && (
                        <span className="bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 text-[10px] font-extrabold px-2 py-0.5 rounded-full uppercase tracking-wider border border-amber-200 dark:border-amber-800/50">
                          Scheduled
                        </span>
                      )}
                    </div>

                    {/* Quick Actions */}
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        onClick={() => handleClone(task)}
                        className="p-1.5 text-slate-500 hover:text-emerald-600 dark:text-slate-400 dark:hover:text-emerald-400 rounded-lg transition-colors hover:bg-emerald-50 dark:hover:bg-slate-700 border border-slate-200/60 dark:border-slate-700 cursor-pointer"
                        title={task.isClusterBLoad ? 'Clone Source Task' : 'Clone Task'}
                      >
                        <Copy size={14} />
                      </button>
                      <button 
                        onClick={() => handleEdit(task)} 
                        className="p-1.5 text-slate-500 hover:text-indigo-600 dark:text-slate-400 dark:hover:text-indigo-400 rounded-lg transition-colors hover:bg-indigo-50 dark:hover:bg-slate-700 border border-slate-200/60 dark:border-slate-700 cursor-pointer" 
                        title={task.isClusterBLoad ? 'Edit Source Cluster A Task' : 'Edit Task'}
                      >
                        <Edit size={14} />
                      </button>
                      <button 
                        onClick={() => (task.isClusterBLoad ? handleBulkDeleteSelected([task._id]) : handleDelete(task._id))} 
                        className="p-1.5 text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 rounded-lg transition-colors hover:bg-rose-50 dark:hover:bg-slate-700 border border-slate-200/60 dark:border-slate-700 cursor-pointer" 
                        title={task.isClusterBLoad ? 'Delete Cluster B Load Group' : 'Delete Task'}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>

                  {/* Task Title (Full Width) */}
                  <h3 className="font-bold text-base sm:text-lg text-slate-900 dark:text-white leading-snug mb-1 break-words">
                    {task.title}
                  </h3>
                  {task.isClusterBLoad && task.baseTitle && (
                    <p className="text-[11px] font-semibold text-slate-400 dark:text-slate-500 mb-3">
                      SaRu AI split from Cluster A task: <span className="font-mono text-slate-600 dark:text-slate-300">{task.baseTitle}</span>
                    </p>
                  )}
                  {!task.isClusterBLoad && <div className="mb-2.5" />}

                  {/* Instructions / Resource Access */}
                  {task.taskType === 'file' && task.fileUrl ? (
                    <div className="mb-4 p-3 bg-slate-50/80 dark:bg-slate-900/50 rounded-xl border border-slate-200/60 dark:border-slate-700/50 space-y-2">
                      <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Attached instructions file:</p>
                      <a 
                        href={task.fileUrl.startsWith('http') ? task.fileUrl : `${import.meta.env.VITE_API_URL}${task.fileUrl}`} 
                        target="_blank" 
                        rel="noreferrer" 
                        className="inline-flex items-center gap-2 text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-1.5 text-xs rounded-lg font-bold hover:bg-emerald-100 dark:hover:bg-emerald-900/40 transition-colors border border-emerald-200 dark:border-emerald-800/50 cursor-pointer shadow-2xs"
                      >
                        <FileTextIcon size={14} /> Download Instructions
                      </a>
                    </div>
                  ) : task.taskType === 'link' ? (
                    <div className="mb-4 p-3 bg-slate-50/80 dark:bg-slate-900/50 rounded-xl border border-slate-200/60 dark:border-slate-700/50 space-y-2">
                      <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Task external reference:</p>
                      <a 
                        href={task.linkUrl} 
                        target="_blank" 
                        rel="noreferrer" 
                        className="inline-flex items-center gap-2 text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/40 px-3 py-1.5 text-xs rounded-lg font-bold hover:bg-indigo-100 dark:hover:bg-indigo-900/40 transition-colors border border-indigo-200 dark:border-indigo-800/50 cursor-pointer shadow-2xs"
                      >
                        <LinkIcon size={14} /> Open Task Link
                      </a>
                    </div>
                  ) : (
                    <div className="mb-4 p-3 bg-slate-50/80 dark:bg-slate-900/50 rounded-xl border border-slate-200/60 dark:border-slate-700/50 space-y-2">
                      <p className="text-xs font-medium text-slate-500 dark:text-slate-400 line-clamp-2">
                        {formatDescriptionPreview(task.description)}
                      </p>
                      <button 
                        onClick={() => handleViewTaskText(task)}
                        className="inline-flex items-center gap-2 text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/40 px-3 py-1.5 text-xs rounded-lg font-bold hover:bg-indigo-100 dark:hover:bg-indigo-900/40 transition-colors border border-indigo-200 dark:border-indigo-800/50 cursor-pointer shadow-2xs"
                      >
                        <FileTextIcon size={14} /> View Task Details
                      </button>
                    </div>
                  )}

                  {/* Draft Controls Box */}
                  {isDraft && (
                    <div className="mb-4 p-3.5 bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700 rounded-xl space-y-2.5">
                      <div className="flex items-start gap-2 text-slate-700 dark:text-slate-300">
                        <FileEdit size={15} className="mt-0.5 shrink-0 text-slate-500" />
                        <div className="flex-1 text-xs">
                          <span className="font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-400 block">Draft Task</span>
                          <span className="font-medium text-slate-500 dark:text-slate-400 block mt-0.5">
                            Saved privately — not visible to students until allocated.
                          </span>
                        </div>
                      </div>

                      <div className="flex gap-2 pt-1">
                        <button
                          onClick={() => handlePublishDraft(task)}
                          className="flex-1 py-1.5 px-3 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg shadow-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <CheckCircle size={13} />
                          Allocate Now
                        </button>
                        <button
                          onClick={() => handleEdit(task)}
                          className="flex-1 py-1.5 px-3 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 text-xs font-bold rounded-lg shadow-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Edit size={13} />
                          Edit Draft
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Scheduled Release Box */}
                  {isScheduled && (
                    <div className="mb-4 p-3.5 bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200/70 dark:border-amber-900/40 rounded-xl space-y-2.5">
                      <div className="flex items-start gap-2 text-amber-800 dark:text-amber-300">
                        <Clock size={15} className="mt-0.5 shrink-0 text-amber-600 dark:text-amber-400" />
                        <div className="flex-1 text-xs">
                          <span className="font-extrabold uppercase tracking-wider text-amber-600 dark:text-amber-500 block">Scheduled Release</span>
                          <span className="font-semibold block mt-0.5">
                            {new Date(task.scheduledAt).toLocaleString('en-US', {
                              weekday: 'short',
                              month: 'short',
                              day: 'numeric',
                              year: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit'
                            })}
                          </span>
                        </div>
                      </div>
                      
                      {task.isClusterBLoad ? (
                        <div className="flex gap-2 pt-1">
                          <button
                            onClick={() => handleViewTaskText(task)}
                            className="flex-1 py-1.5 px-3 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-lg shadow-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <Users size={13} />
                            View {task.studentCount || 0} Student(s) ({task.approvedWorkloadPercent}%)
                          </button>
                          <button
                            onClick={() => handleEdit(task)}
                            className="py-1.5 px-3 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 text-xs font-bold rounded-lg shadow-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <Edit size={13} />
                            Edit Source
                          </button>
                        </div>
                      ) : (
                        <div className="flex gap-2 pt-1">
                          <button
                            onClick={() => handleAssignNow(task)}
                            className="flex-1 py-1.5 px-3 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg shadow-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <CheckCircle size={13} />
                            Assign Now
                          </button>
                          <button
                            onClick={() => handleEdit(task)}
                            className="flex-1 py-1.5 px-3 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 text-xs font-bold rounded-lg shadow-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <Edit size={13} />
                            Edit Schedule
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Footer Metadata Badges */}
                <div className="pt-3.5 mt-2 border-t border-slate-100 dark:border-slate-700/60 flex items-center justify-between gap-2 flex-wrap text-xs">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="inline-flex items-center gap-1 font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 px-2.5 py-1 rounded-lg border border-emerald-200/60 dark:border-emerald-800/40">
                      <Award size={12} /> {task.maxMarks} Marks
                    </span>
                    <span className="inline-flex items-center gap-1 font-bold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/50 px-2.5 py-1 rounded-lg border border-indigo-200/60 dark:border-indigo-800/40">
                      <Tag size={12} /> {task.category || 'General'}
                    </span>
                  </div>
                  <span className={`inline-flex items-center gap-1.5 font-bold px-2.5 py-1 rounded-lg border ${
                    isOverdue 
                      ? 'text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/50 border-rose-200/60 dark:border-rose-800/40' 
                      : 'text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 border-amber-200/60 dark:border-amber-800/40'
                  }`}>
                    <Clock size={12} /> Due: {task.dueDate ? formatDateTime(task.dueDate) : 'Not set'}
                  </span>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Student View Mode - Task Details Modal */}
      {selectedTaskForView && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-[9999] p-4 sm:p-6 overflow-y-auto animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 rounded-3xl shadow-2xl w-full max-w-4xl overflow-hidden border border-slate-200 dark:border-slate-800 my-auto flex flex-col max-h-[90vh]">
            
            {/* Header with Student View Mode Badge */}
            <div className="p-5 sm:p-6 border-b border-slate-100 dark:border-slate-800 flex justify-between items-start gap-4 bg-gradient-to-r from-slate-50 via-white to-indigo-50/30 dark:from-slate-900 dark:via-slate-900 dark:to-indigo-950/40">
              <div className="space-y-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 flex items-center gap-1">
                    <Eye size={12} /> Student View Mode
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                    {selectedTaskForView.batchId?.batchName || 'Active Batch'}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                    {selectedTaskForView.category || 'General'}
                  </span>
                </div>
                <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white leading-tight">
                  {selectedTaskForView.title}
                </h2>
              </div>
              <button 
                onClick={() => setSelectedTaskForView(null)} 
                className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-colors cursor-pointer"
                title="Close"
              >
                <X size={20} />
              </button>
            </div>

            {/* Meta Highlights Banner (matching student layout) */}
            <div className="px-6 py-3.5 bg-slate-100/70 dark:bg-slate-800/60 border-b border-slate-200/60 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-3 flex-wrap">
                <div className="flex items-center gap-1.5 font-bold text-slate-700 dark:text-slate-300">
                  <Calendar size={14} className="text-indigo-500" />
                  <span>Deadline: <strong className="text-slate-900 dark:text-white font-mono">{formatDateTime(selectedTaskForView.dueDate)}</strong></span>
                </div>
                <div className="h-4 w-px bg-slate-300 dark:bg-slate-700 hidden sm:block" />
                <div className="flex items-center gap-1.5 font-bold text-slate-700 dark:text-slate-300">
                  <Award size={14} className="text-amber-500" />
                  <span>Marks: <strong className="text-emerald-600 dark:text-emerald-400">{selectedTaskForView.maxMarks}</strong></span>
                </div>
                <div className="h-4 w-px bg-slate-300 dark:bg-slate-700 hidden sm:block" />
                <div className="flex items-center gap-1.5 font-bold text-amber-600 dark:text-amber-400 bg-amber-500/10 dark:bg-amber-950/40 px-2.5 py-0.5 rounded-lg border border-amber-500/20 dark:border-amber-500/30">
                  <Coins size={14} className="text-amber-500" />
                  <span>Student Reward: <strong className="font-mono text-amber-500 dark:text-amber-300">+{(Number(selectedTaskForView.maxMarks) || 0) * 10} Coins</strong></span>
                </div>
              </div>
              <TaskCountdownTimer dueDate={selectedTaskForView.dueDate} />
            </div>

            {/* Scrollable Content Body */}
            <div className="flex-1 overflow-y-auto overflow-x-hidden min-w-0 p-6 sm:p-8 space-y-6 bg-white dark:bg-slate-900">
              
              {/* Attached External Links / Files if any */}
              {selectedTaskForView.taskType === 'file' && selectedTaskForView.fileUrl && (
                <div className="p-4 bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/50 rounded-2xl flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                      <FileTextIcon size={20} />
                    </div>
                    <div>
                      <p className="text-xs font-bold text-slate-700 dark:text-slate-200">Attached Task Instructions File</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">Students download this file to complete the assignment</p>
                    </div>
                  </div>
                  <a
                    href={selectedTaskForView.fileUrl.startsWith('http') ? selectedTaskForView.fileUrl : `${import.meta.env.VITE_API_URL}${selectedTaskForView.fileUrl}`}
                    target="_blank"
                    rel="noreferrer"
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-xs transition-colors flex items-center gap-1.5 shrink-0"
                  >
                    <Download size={14} /> Download File
                  </a>
                </div>
              )}

              {selectedTaskForView.taskType === 'link' && selectedTaskForView.linkUrl && (
                <div className="p-4 bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200/80 dark:border-indigo-800/50 rounded-2xl flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                      <LinkIcon size={20} />
                    </div>
                    <div>
                      <p className="text-xs font-bold text-slate-700 dark:text-slate-200">External Resource / Task Link</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-md">{selectedTaskForView.linkUrl}</p>
                    </div>
                  </div>
                  <a
                    href={selectedTaskForView.linkUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl shadow-xs transition-colors flex items-center gap-1.5 shrink-0"
                  >
                    <ExternalLink size={14} /> Open Link
                  </a>
                </div>
              )}

              {/* Task Instructions */}
              <div className="space-y-3 min-w-0 w-full">
                <h4 className="text-xs font-black uppercase tracking-wider text-indigo-600 dark:text-indigo-400 flex items-center gap-2">
                  <FileTextIcon size={14} /> Task Instructions & Details
                </h4>
                <div className="bg-slate-50/90 dark:bg-slate-950/80 p-6 sm:p-8 rounded-2xl border border-slate-200 dark:border-slate-800/80 shadow-inner min-w-0 w-full overflow-hidden">
                  <div 
                    className="prose dark:prose-invert max-w-none text-slate-900 dark:text-slate-100 font-medium text-sm sm:text-base leading-relaxed ql-editor !p-0 task-content-viewer min-w-0 w-full break-words"
                    dangerouslySetInnerHTML={{ __html: sanitizeTaskHtml(selectedTaskForView.description) || '<p class="text-slate-400 italic">No instructions provided.</p>' }}
                  />
                </div>
              </div>

              {/* Requested Student Submission Fields / Links */}
              {selectedTaskForView.requiredLinks && selectedTaskForView.requiredLinks.length > 0 && (
                <div className="space-y-3 pt-2">
                  <h4 className="text-xs font-black uppercase tracking-wider text-slate-400 dark:text-slate-500">
                    Requested Student Submission Inputs
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {selectedTaskForView.requiredLinks.map((reqLink, idx) => (
                      <div key={idx} className="p-3 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60 rounded-xl flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-800 dark:text-slate-200">{reqLink.label}</span>
                        <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full ${reqLink.isMandatory ? 'bg-rose-500/10 text-rose-600 border border-rose-500/20' : 'bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-300'}`}>
                          {reqLink.isMandatory ? 'Mandatory' : 'Optional'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Assigned Cluster B Students & Personalized Slots */}
              {selectedTaskForView.isClusterBLoad && Array.isArray(selectedTaskForView.assignedStudents) && (
                <div className="space-y-3 pt-2">
                  <h4 className="text-xs font-black uppercase tracking-wider text-indigo-600 dark:text-indigo-400 flex items-center gap-2">
                    <Users size={14} /> Assigned Cluster B Students ({selectedTaskForView.approvedWorkloadPercent}% Load • {selectedTaskForView.assignedStudents.length})
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {selectedTaskForView.assignedStudents.map((stu, idx) => (
                      <div key={stu._id || idx} className="p-3 bg-indigo-50/60 dark:bg-indigo-950/30 border border-indigo-200/70 dark:border-indigo-800/50 rounded-xl flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <div className="font-bold text-slate-800 dark:text-slate-100 truncate">{stu.name}</div>
                          {stu.rollNumber && <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">{stu.rollNumber}</div>}
                        </div>
                        <div className="text-right text-[10px] font-semibold text-indigo-700 dark:text-indigo-300 shrink-0">
                          <div>{stu.scheduledAt ? `Start: ${formatDateTime(stu.scheduledAt)}` : 'Immediate'}</div>
                          <div>{stu.dueDate ? `Due: ${formatDateTime(stu.dueDate)}` : ''}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="p-4 sm:p-5 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex items-center justify-between">
              <span className="text-xs text-slate-400 dark:text-slate-500 font-medium hidden sm:inline">
                Previewing exactly what students see when opening this task
              </span>
              <div className="flex items-center gap-2 ml-auto">
                <button
                  onClick={() => {
                    const taskToEdit = selectedTaskForView;
                    setSelectedTaskForView(null);
                    handleEdit(taskToEdit);
                  }}
                  className="px-4 py-2 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-xs font-bold rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <Edit size={14} /> Edit Task
                </button>
                <button
                  onClick={() => setSelectedTaskForView(null)}
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold rounded-xl transition-colors shadow-xs cursor-pointer"
                >
                  Close Preview
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default TaskManagement;
