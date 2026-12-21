import { useState, useEffect, useMemo, useRef } from 'react';
import axios from 'axios';
import Swal from 'sweetalert2';
import {
  FileBarChart2, Play, Send, Download, Eye, RefreshCw, Sliders,
  Users, CheckCircle2, AlertTriangle, FileSpreadsheet, FileText, Ban, Award,
  Loader2, XCircle, ArrowUpDown, ArrowUp, ArrowDown, History, X, Trash2
} from 'lucide-react';
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend
} from 'recharts';
import { useAuth } from '../../context/AuthContext';
import { useGlobalBatch } from '../../context/GlobalBatchContext';
import Loader from '../../components/Loader';
import ClusterBadge from '../../components/ClusterBadge';
import PerformanceReportViewer from '../../components/PerformanceReportViewer';
import ClusterWorkloadReportsPanel from '../../components/ClusterWorkloadReportsPanel';
import { sortStudentReports, getNextSortConfig } from '../../utils/reportSorting';
import {
  exportStudentReportPDF,
  exportBatchSummaryPDF,
  exportBatchReportsExcel
} from '../../utils/reportExporter';

const PerformanceReports = () => {
  const { user, socket } = useAuth();
  const { selectedBatchId, batchesList } = useGlobalBatch();
  const isAdmin = user?.role === 'admin';

  const todayStr = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().split('T')[0];
  const currentMonth = todayStr.slice(0, 7);

  const [activeBatchId, setActiveBatchId] = useState(
    (selectedBatchId && selectedBatchId !== 'all') ? selectedBatchId : (batchesList[0]?._id || '')
  );
  const [reportType, setReportType] = useState('weekly'); // weekly | monthly | cumulative
  const [month, setMonth] = useState(currentMonth);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [cumulativeEndDate, setCumulativeEndDate] = useState(todayStr);

  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [releasing, setReleasing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [opProgress, setOpProgress] = useState({
    active: false,
    mode: 'generate', // 'generate' | 'release'
    title: '',
    subtitle: '',
    total: 0,
    completed: 0,
    primaryStatLabel: 'Generated',
    primaryStatCount: 0,
    secondaryStatLabel: 'Existing',
    secondaryStatCount: 0,
    currentName: '',
    currentRoll: '',
    recentEntries: []
  });
  const activeJobIdRef = useRef(null);
  const finalJobFromSocketRef = useRef(null);
  const [reports, setReports] = useState([]);
  const [availablePeriods, setAvailablePeriods] = useState([]);
  const [selectedPeriodKey, setSelectedPeriodKey] = useState('');
  const [historyModal, setHistoryModal] = useState({ open: false, loading: false, studentName: '', versions: [] });
  const [clusters, setClusters] = useState([]);
  const [clusterFilter, setClusterFilter] = useState('all');
  const [batchAnalytics, setBatchAnalytics] = useState(null);
  const [selectedIds, setSelectedIds] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortConfig, setSortConfig] = useState({ key: '', direction: 'asc' });
  const [activeReport, setActiveReport] = useState(null);
  const [loadingReportDetails, setLoadingReportDetails] = useState(false);
  const [clusterGenScope, setClusterGenScope] = useState('all');
  const fullReportCacheRef = useRef(new Map());

  // Admin-only states
  const [viewMode, setViewMode] = useState('batch'); // batch | admin-overview | weights
  const [adminOverview, setAdminOverview] = useState(null);
  const [weights, setWeights] = useState({
    attendance: 20,
    taskCompletion: 25,
    grades: 25,
    leetcode: 15,
    workingConsistency: 15
  });

  useEffect(() => {
    if (selectedBatchId && selectedBatchId !== 'all') {
      setActiveBatchId(selectedBatchId);
    } else if (!activeBatchId && batchesList.length > 0) {
      setActiveBatchId(batchesList[0]._id);
    }
  }, [selectedBatchId, batchesList]);

  const fetchBatchReports = async ({ refresh = false, periodOverride = undefined } = {}) => {
    if (!activeBatchId) return;
    const requestedPeriod = periodOverride !== undefined ? periodOverride : selectedPeriodKey;
    fullReportCacheRef.current.clear();
    setReports([]);
    setBatchAnalytics(null);
    setLoading(true);

    try {
      const params = new URLSearchParams();
      if (reportType) params.set('reportType', reportType);
      if (requestedPeriod) params.set('periodKey', requestedPeriod);
      if (refresh) params.set('refresh', '1');
      const [repRes, clusterRes] = await Promise.all([
        axios.get(`/reports/batch/${activeBatchId}?${params.toString()}`),
        axios.get(`/clusters?batchId=${activeBatchId}`).catch(() => ({ data: { clusters: [] } }))
      ]);
      const data = repRes.data;
      setClusters(clusterRes.data?.clusters || []);
      const nextReports = Array.isArray(data?.reports) ? data.reports : [];
      const nextAnalytics = data?.batchAnalytics || null;
      const nextPeriods = Array.isArray(data?.availablePeriods) ? data.availablePeriods : [];
      const nextEffectivePeriod = requestedPeriod === 'all'
        ? 'all'
        : (data?.effectivePeriodKey || '');
      setReports(nextReports);
      setBatchAnalytics(nextAnalytics);
      setAvailablePeriods(nextPeriods);
      setSelectedPeriodKey(nextEffectivePeriod);
      setSelectedIds([]);
    } catch (err) {
      console.error('Failed to fetch batch reports:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleOpenVersionHistory = async (rep) => {
    const sId = rep?.studentId?._id || rep?.studentId;
    if (!sId || !activeBatchId) return;
    const studentName = rep.studentId?.name || rep.dataSnapshot?.student?.name || 'Student';
    setHistoryModal({ open: true, loading: true, studentName, versions: [] });
    try {
      const params = reportType ? `?reportType=${reportType}` : '';
      const { data } = await axios.get(`/reports/batch/${activeBatchId}/student/${sId}/history${params}`);
      setHistoryModal({
        open: true,
        loading: false,
        studentName,
        versions: Array.isArray(data?.versions) ? data.versions : []
      });
    } catch (err) {
      setHistoryModal({ open: true, loading: false, studentName, versions: [] });
      console.error('Failed to fetch student report version history:', err);
    }
  };

  const handleOpenReportViewer = async (rep) => {
    if (!rep?._id) return;
    setActiveReport(rep);
    if (!Array.isArray(rep?.dataSnapshot?.tasks?.details)) {
      setLoadingReportDetails(true);
      try {
        const { data } = await axios.get(`/reports/${rep._id}`);
        if (data?._id) {
          setActiveReport(curr => (curr?._id === data._id ? data : curr));
        }
      } catch (err) {
        Swal.fire('Load Failed', err.response?.data?.message || 'Could not load full report details. Please try again.', 'error');
      } finally {
        setLoadingReportDetails(false);
      }
    } else {
      setLoadingReportDetails(false);
    }
  };

  const handleExportSinglePDF = async (rep) => {
    if (rep?._id && !Array.isArray(rep?.dataSnapshot?.tasks?.details)) {
      try {
        const { data } = await axios.get(`/reports/${rep._id}`);
        if (data?._id) {
          return exportStudentReportPDF(data);
        }
      } catch {}
    }
    return exportStudentReportPDF(rep);
  };

  const fetchAdminExtras = async () => {
    if (!isAdmin) return;
    try {
      const [ovRes, cfgRes] = await Promise.all([
        axios.get('/reports/admin/overview'),
        axios.get('/reports/config')
      ]);
      setAdminOverview(ovRes.data);
      if (cfgRes.data?.weights) setWeights(cfgRes.data.weights);
    } catch (err) {
      console.error('Failed to load admin overview:', err);
    }
  };

  useEffect(() => {
    setClusterFilter('all');
    setClusterGenScope('all');
  }, [activeBatchId]);

  useEffect(() => {
    if (activeBatchId && viewMode === 'batch') {
      setSelectedPeriodKey('');
      fetchBatchReports({ periodOverride: '' });
    }
  }, [activeBatchId, reportType, viewMode]);

  useEffect(() => {
    if (isAdmin && (viewMode === 'admin-overview' || viewMode === 'weights')) {
      fetchAdminExtras();
    }
  }, [isAdmin, viewMode]);

  useEffect(() => {
    if (!socket) return;
    const handleGenProgress = (evt) => {
      if (!evt || !activeJobIdRef.current || evt.jobId !== activeJobIdRef.current) return;
      setOpProgress(prev => ({
        ...prev,
        active: true,
        mode: 'generate',
        title: 'Generating Student Reports',
        subtitle: prev.subtitle,
        total: evt.totalStudents ?? prev.total,
        completed: evt.processedStudents ?? prev.completed,
        primaryStatLabel: 'Generated',
        primaryStatCount: evt.createdCount ?? prev.primaryStatCount,
        secondaryStatLabel: 'Existing',
        secondaryStatCount: evt.reusedCount ?? prev.secondaryStatCount,
        currentName: evt.currentStudentName ?? prev.currentName,
        currentRoll: evt.currentStudentRoll ?? prev.currentRoll,
        recentEntries: Array.isArray(evt.recentEntries) ? evt.recentEntries : prev.recentEntries
      }));
      if (evt.status === 'completed' || evt.status === 'failed') {
        finalJobFromSocketRef.current = evt;
      }
    };
    socket.on('report-gen-progress', handleGenProgress);
    return () => {
      socket.off('report-gen-progress', handleGenProgress);
    };
  }, [socket]);

  const handleGenerateReports = async (regenerate = false) => {
    if (!activeBatchId) {
      return Swal.fire('Select Batch', 'Please select a batch first.', 'warning');
    }
    if (reportType === 'weekly' && startDate && endDate && startDate > endDate) {
      return Swal.fire('Invalid Dates', 'Week Start date cannot be after Week End date.', 'warning');
    }

    const periodLabel = reportType === 'monthly'
      ? `Month ${month}`
      : reportType === 'weekly'
        ? (startDate || endDate ? `${startDate || 'Auto Mon'} to ${endDate || 'Auto +6d'}` : 'Current Week (Mon–Sun)')
        : `Batch Start until ${cumulativeEndDate || todayStr}`;

    const confirmRes = await Swal.fire({
      title: regenerate ? 'Regenerate New Report Version?' : `Generate ${reportType.toUpperCase()} Reports?`,
      text: regenerate
        ? `This will create a new version snapshot (${periodLabel}) using the latest database records. Older versions stay stored safely without being erased.`
        : `This will compute ${reportType} performance snapshots (${periodLabel}) for all students in the selected batch.`,
      icon: 'question',
      showCancelButton: true,
      confirmButtonColor: '#4f46e5',
      confirmButtonText: 'Yes, Generate'
    });
    if (!confirmRes.isConfirmed) return;

    const opStartTime = Date.now();
    const getElapsedLabel = () => {
      const secs = Math.max(0, Math.round((Date.now() - opStartTime) / 1000));
      return secs >= 60 ? `${Math.floor(secs / 60)}m ${secs % 60}s` : `${secs}s`;
    };

    setGenerating(true);
    setOpProgress({
      active: true,
      mode: 'generate',
      title: regenerate ? 'Regenerating Student Reports' : 'Generating Student Reports',
      subtitle: `${currentBatchName} • ${periodLabel}`,
      total: 0,
      completed: 0,
      primaryStatLabel: 'Generated',
      primaryStatCount: 0,
      secondaryStatLabel: 'Existing',
      secondaryStatCount: 0,
      currentName: 'Loading active batch student list...',
      currentRoll: '',
      statusNote: 'Fetching only currently approved students from this batch...',
      elapsedText: '0s',
      recentEntries: []
    });

    try {
      const params = {};
      if (clusterGenScope && clusterGenScope !== 'all') params.clusterId = clusterGenScope;
      const listRes = await axios.get(`/reports/batch/${activeBatchId}/students`, { params });
      const students = Array.isArray(listRes.data?.students) ? listRes.data.students : [];

      if (students.length === 0) {
        setOpProgress(prev => ({ ...prev, active: false }));
        return Swal.fire('No Students', 'No approved students found in the selected batch/cluster.', 'info');
      }

      setOpProgress(prev => ({
        ...prev,
        total: students.length,
        currentName: students[0].name,
        currentRoll: students[0].rollNumber || ''
      }));

      let createdCount = 0;
      let reusedCount = 0;
      let failedCount = 0;
      let generatedPeriodKey = '';
      let finalPeriodStart = '';
      let finalPeriodEnd = '';
      const recentEntries = [];

      // Strictly generate & store ONE student at a time to avoid MongoDB timeouts / 503s
      for (let i = 0; i < students.length; i++) {
        const student = students[i];
        setOpProgress(prev => ({
          ...prev,
          total: students.length,
          completed: i,
          primaryStatCount: createdCount,
          secondaryStatCount: reusedCount,
          currentName: student.name || 'Student',
          currentRoll: student.rollNumber || '',
          statusNote: i === 0
            ? `First student loads & caches batch tasks, workloads, and mock drives — subsequent students will be much faster. (${getElapsedLabel()})`
            : `Analyzing attendance, tasks, grades, LeetCode & mock drives for ${student.name || 'student'}...`,
          elapsedText: getElapsedLabel(),
          recentEntries: [...recentEntries]
        }));

        const payload = {
          batchId: activeBatchId,
          reportType,
          regenerate,
          asyncJob: false,
          studentIds: [student._id]
        };
        if (reportType === 'monthly') payload.month = month;
        if (reportType === 'weekly') {
          if (startDate) payload.startDate = startDate;
          if (endDate) payload.endDate = endDate;
        }
        if (reportType === 'cumulative') {
          payload.endDate = cumulativeEndDate || todayStr;
        }

        let action = 'generated';
        let note = '';
        let succeeded = false;
        for (let attempt = 1; attempt <= 2; attempt++) {
          try {
            const { data } = await axios.post('/reports/generate', payload);
            if (!generatedPeriodKey && data?.period?.periodKey) {
              generatedPeriodKey = data.period.periodKey;
              finalPeriodStart = data.period.startDate || '';
              finalPeriodEnd = data.period.endDate || '';
            }
            const firstReport = Array.isArray(data?.reports) ? data.reports[0] : null;
            if (!regenerate && firstReport && firstReport.version === 1 && (Date.now() - new Date(firstReport.generatedAt || 0).getTime()) > 15000) {
              reusedCount++;
              action = 'existing';
            } else if (!regenerate && data?.count === 0) {
              reusedCount++;
              action = 'existing';
            } else {
              createdCount++;
              action = 'generated';
            }
            succeeded = true;
            break;
          } catch (singleErr) {
            const errText = singleErr?.response?.data?.message || singleErr?.message || 'Database timeout';
            if (attempt === 1) {
              setOpProgress(prev => ({
                ...prev,
                statusNote: `Database busy for ${student.name || 'student'} (${errText}). Retrying attempt 2 of 2...`,
                elapsedText: getElapsedLabel()
              }));
              await new Promise(r => setTimeout(r, 900));
              continue;
            }
            failedCount++;
            action = 'failed';
            note = errText;
            console.warn(`Failed report for ${student.name}:`, errText);
          }
        }

        recentEntries.unshift({
          name: student.name || 'Student',
          rollNumber: student.rollNumber || '',
          action,
          note
        });
        if (recentEntries.length > 6) recentEntries.length = 6;

        setOpProgress(prev => ({
          ...prev,
          total: students.length,
          completed: i + 1,
          primaryStatCount: createdCount,
          secondaryStatCount: reusedCount,
          currentName: student.name || 'Student',
          currentRoll: student.rollNumber || '',
          statusNote: action === 'failed'
            ? `Skipped ${student.name || 'student'}: ${note || 'Database timeout'}`
            : action === 'existing'
              ? `Already generated for ${student.name || 'student'} — kept existing report.`
              : `Saved snapshot for ${student.name || 'student'} to database.`,
          elapsedText: getElapsedLabel(),
          recentEntries: [...recentEntries]
        }));

        // Small breathing pause so Atlas pool stays healthy for other requests
        if (succeeded && i < students.length - 1) {
          await new Promise(r => setTimeout(r, 150));
        }
      }

      setOpProgress(prev => ({ ...prev, active: false }));
      await fetchBatchReports({ refresh: true, periodOverride: generatedPeriodKey });
      Swal.fire({
        icon: failedCount > 0 && createdCount === 0 && reusedCount === 0 ? 'error' : 'success',
        title: failedCount > 0 ? 'Reports Finished (with some skipped)' : 'Reports Generated',
        text: `Processed ${students.length} student(s) one by one (${createdCount} generated, ${reusedCount} existing${failedCount > 0 ? `, ${failedCount} failed` : ''})${finalPeriodStart ? ` for ${finalPeriodStart} to ${finalPeriodEnd}` : ''}.`,
        timer: 2800,
        showConfirmButton: false
      });
    } catch (err) {
      activeJobIdRef.current = null;
      setOpProgress(prev => ({ ...prev, active: false }));
      Swal.fire('Generation Failed', err.response?.data?.message || err.message || 'Could not generate reports', 'error');
    } finally {
      activeJobIdRef.current = null;
      setGenerating(false);
    }
  };

  const handleReleaseReports = async (targetReportIds = null) => {
    const ids = targetReportIds || selectedIds;
    if ((!ids || ids.length === 0) && !activeBatchId) return;

    const targetReportObjects = (ids && ids.length > 0)
      ? ids
          .map(id => reports.find(r => r._id === id) || { _id: id, studentId: { name: 'Student' } })
          .filter(r => r.status !== 'revoked')
      : reports.filter(r => r.status !== 'released' && r.status !== 'revoked');

    if (targetReportObjects.length === 0) {
      return Swal.fire('Nothing to Release', 'All matched reports are already released.', 'info');
    }

    const confirmRes = await Swal.fire({
      title: `Release ${targetReportObjects.length} Report(s)?`,
      text: 'Each student will be notified one-by-one and gain access in My Performance Reports.',
      icon: 'question',
      showCancelButton: true,
      confirmButtonColor: '#10b981',
      confirmButtonText: 'Yes, Release'
    });
    if (!confirmRes.isConfirmed) return;

    setReleasing(true);
    setOpProgress({
      active: true,
      mode: 'release',
      title: 'Releasing Student Reports',
      subtitle: `${currentBatchName} • ${reportType.toUpperCase()} Reports`,
      total: targetReportObjects.length,
      completed: 0,
      primaryStatLabel: 'Released',
      primaryStatCount: 0,
      secondaryStatLabel: 'Failed',
      secondaryStatCount: 0,
      currentName: '',
      currentRoll: '',
      recentEntries: []
    });

    let releasedOk = 0;
    let failedCount = 0;
    let lastError = '';
    const recentEntries = [];

    try {
      for (let i = 0; i < targetReportObjects.length; i++) {
        const rep = targetReportObjects[i];
        const studentName = rep.studentId?.name || rep.dataSnapshot?.student?.name || 'Student';
        const studentRoll = rep.studentId?.rollNumber || rep.dataSnapshot?.student?.rollNumber || '';

        setOpProgress(prev => ({
          ...prev,
          currentName: studentName,
          currentRoll: studentRoll
        }));

        let ok = false;
        let attempt = 0;
        while (!ok && attempt <= 1) {
          try {
            await axios.post('/reports/release', { reportIds: [rep._id] });
            ok = true;
            releasedOk++;
            setReports(prev => prev.map(r => r._id === rep._id ? { ...r, status: 'released' } : r));
          } catch (err) {
            const st = err.response?.status;
            attempt++;
            if ((!st || st === 429 || st >= 500) && attempt <= 1) {
              await new Promise(resolve => setTimeout(resolve, 600));
              continue;
            }
            failedCount++;
            lastError = err.response?.data?.message || err.message || 'Release failed';
            break;
          }
        }

        recentEntries.unshift({
          name: studentName,
          rollNumber: studentRoll,
          action: ok ? 'released' : 'failed'
        });
        if (recentEntries.length > 6) recentEntries.length = 6;

        setOpProgress(prev => ({
          ...prev,
          completed: i + 1,
          primaryStatCount: releasedOk,
          secondaryStatCount: failedCount,
          recentEntries: [...recentEntries]
        }));

        if (i + 1 < targetReportObjects.length) {
          await new Promise(resolve => setTimeout(resolve, 40));
        }
      }

      setOpProgress(prev => ({ ...prev, active: false }));
      await fetchBatchReports({ refresh: true });

      if (failedCount > 0 && releasedOk === 0) {
        Swal.fire('Release Failed', lastError || 'Failed to release reports', 'error');
      } else if (failedCount > 0) {
        Swal.fire('Partially Released', `Released ${releasedOk} of ${targetReportObjects.length} report(s). ${failedCount} failed: ${lastError}`, 'warning');
      } else {
        Swal.fire({
          icon: 'success',
          title: 'Released!',
          text: `${releasedOk} report(s) released to students.`,
          timer: 2000,
          showConfirmButton: false
        });
      }
    } finally {
      setOpProgress(prev => ({ ...prev, active: false }));
      setReleasing(false);
    }
  };

  const handleRevokeReport = async (reportId) => {
    const { value: reason } = await Swal.fire({
      title: 'Revoke Released Report?',
      input: 'text',
      inputPlaceholder: 'Reason for revoking...',
      showCancelButton: true,
      confirmButtonColor: '#ef4444',
      confirmButtonText: 'Revoke'
    });
    if (reason === undefined) return;
    try {
      await axios.post(`/reports/${reportId}/revoke`, { reason });
      Swal.fire({ icon: 'success', title: 'Report Revoked', timer: 1500, showConfirmButton: false });
      fetchBatchReports({ refresh: true });
    } catch (err) {
      Swal.fire('Error', err.response?.data?.message || 'Failed to revoke report', 'error');
    }
  };

  const handleDeleteReports = async (targetReportsOrIds) => {
    const list = (Array.isArray(targetReportsOrIds) ? targetReportsOrIds : [targetReportsOrIds]).filter(Boolean);
    if (list.length === 0) return;

    const targetIds = [...new Set(list.map(item => typeof item === 'string' ? item : item._id).filter(Boolean))];
    if (targetIds.length === 0) return;

    const reportLookup = new Map([
      ...reports.map(r => [r._id, r]),
      ...(historyModal.versions || []).map(v => [v._id, v]),
      ...(activeReport?._id ? [[activeReport._id, activeReport]] : [])
    ]);
    const matchedDocs = targetIds.map(id => reportLookup.get(id)).filter(Boolean);
    const releasedCount = matchedDocs.filter(r => r.status === 'released').length;

    const singleName = matchedDocs.length === 1
      ? `${matchedDocs[0].studentId?.name || matchedDocs[0].dataSnapshot?.student?.name || 'this student'} (v${matchedDocs[0].version || 1})`
      : `${targetIds.length} report(s)`;

    const releasedNotice = releasedCount > 0
      ? `${releasedCount} released report(s) will also be removed from the student's portal.`
      : 'Older stored versions of a student will stay intact unless included.';

    const confirmRes = await Swal.fire({
      title: `Delete ${singleName}?`,
      text: `This permanently deletes the selected report(s). ${releasedNotice}`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#ef4444',
      confirmButtonText: targetIds.length === 1 ? 'Yes, Delete Report' : `Yes, Delete (${targetIds.length})`
    });
    if (!confirmRes.isConfirmed) return;

    setDeleting(true);
    try {
      const res = targetIds.length === 1
        ? await axios.delete(`/reports/${targetIds[0]}`)
        : await axios.post('/reports/bulk-delete', { reportIds: targetIds });

      const deletedSet = new Set(res.data?.deletedIds || targetIds);
      deletedSet.forEach(id => fullReportCacheRef.current.delete(id));

      setReports(prev => prev.filter(r => !deletedSet.has(r._id)));
      setSelectedIds(prev => prev.filter(id => !deletedSet.has(id)));
      setHistoryModal(prev => prev.open
        ? { ...prev, versions: prev.versions.filter(v => !deletedSet.has(v._id)) }
        : prev
      );
      if (activeReport && deletedSet.has(activeReport._id)) {
        setActiveReport(null);
        setLoadingReportDetails(false);
      }

      await fetchBatchReports({ refresh: true });

      Swal.fire({
        icon: 'success',
        title: 'Deleted!',
        text: `${res.data?.deletedCount ?? deletedSet.size} report(s) deleted.`,
        timer: 1800,
        showConfirmButton: false
      });
    } catch (err) {
      Swal.fire('Delete Failed', err.response?.data?.message || 'Failed to delete report(s)', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handleSaveWeights = async (e) => {
    e.preventDefault();
    const total = Number(weights.attendance) + Number(weights.taskCompletion) + Number(weights.grades) + Number(weights.leetcode) + Number(weights.workingConsistency);
    if (total !== 100) {
      return Swal.fire('Invalid Weights', `Weights must sum to 100% (currently ${total}%).`, 'warning');
    }
    try {
      await axios.put('/reports/config', { weights });
      Swal.fire({ icon: 'success', title: 'Scoring Weights Saved', timer: 1500, showConfirmButton: false });
    } catch (err) {
      Swal.fire('Error', err.response?.data?.message || 'Failed to update weights', 'error');
    }
  };

  const filteredReports = useMemo(() => {
    const filtered = reports.filter(r => {
      const q = searchTerm.trim().toLowerCase();
      const name = (r.studentId?.name || r.dataSnapshot?.student?.name || '').toLowerCase();
      const roll = (r.studentId?.rollNumber || r.dataSnapshot?.student?.rollNumber || '').toLowerCase();
      if (q && !name.includes(q) && !roll.includes(q)) return false;
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (clusterFilter === 'unassigned') {
        if (r.clusterId || r.dataSnapshot?.student?.clusterId) return false;
      } else if (clusterFilter !== 'all') {
        const repCId = (r.clusterId?._id || r.clusterId || r.dataSnapshot?.student?.clusterId || '').toString();
        if (repCId !== clusterFilter) return false;
      }
      return true;
    });
    return sortStudentReports(filtered, sortConfig);
  }, [reports, searchTerm, statusFilter, clusterFilter, sortConfig]);

  const currentBatchName = batchesList.find(b => b._id === activeBatchId)?.batchName || 'Selected Batch';

  const computeReportListSummary = (list = []) => {
    const n = list.length;
    const avg = (arr) => (n > 0 ? Number((arr.reduce((a, b) => a + b, 0) / n).toFixed(1)) : 0);
    const graded = list.filter(r => r.dataSnapshot?.grades?.evaluatedAvailable);
    const mockEval = list.filter(r => r.dataSnapshot?.mockDrives?.evaluatedAvailable);

    return {
      totalReports: n,
      releasedCount: list.filter(r => r.status === 'released').length,
      viewedCount: list.filter(r => Boolean(r.viewedByStudentAt)).length,
      avgAttendancePct: avg(list.map(r => r.dataSnapshot?.attendance?.attendancePercentage || 0)),
      avgTaskCompletionPct: avg(list.map(r => r.dataSnapshot?.tasks?.completionPercentage || 0)),
      avgGradePct: graded.length > 0
        ? Number((graded.reduce((s, r) => s + (r.dataSnapshot?.grades?.averagePercentage || 0), 0) / graded.length).toFixed(1))
        : null,
      avgMockDrivePct: mockEval.length > 0
        ? Number((mockEval.reduce((s, r) => s + (r.dataSnapshot?.mockDrives?.averagePercentage || 0), 0) / mockEval.length).toFixed(1))
        : null,
      avgOnsiteHours: avg(list.map(r => r.dataSnapshot?.workingHours?.onsite?.totalHours || 0)),
      avgWfhHours: avg(list.map(r => r.dataSnapshot?.workingHours?.wfh?.totalHours || 0)),
      avgConsistencyScore: avg(list.map(r => r.dataSnapshot?.consistency?.overallScore || 0)),
      studentsNeedingAttention: list
        .filter(r =>
          (r.dataSnapshot?.attendance?.attendancePercentage || 0) < 75 ||
          (r.dataSnapshot?.tasks?.overdue || 0) > 0 ||
          r.dataSnapshot?.grades?.trendLabel === 'Declining'
        )
        .map(r => ({
          reportId: r._id,
          name: r.studentId?.name || r.dataSnapshot?.student?.name,
          rollNumber: r.studentId?.rollNumber || r.dataSnapshot?.student?.rollNumber,
          attendancePct: r.dataSnapshot?.attendance?.attendancePercentage || 0,
          overdueTasks: r.dataSnapshot?.tasks?.overdue || 0,
          gradeTrend: r.dataSnapshot?.grades?.trendLabel || 'N/A'
        }))
    };
  };

  const clusterReportGroups = useMemo(() => {
    if (!Array.isArray(clusters) || clusters.length === 0) return [];
    const byCluster = new Map();
    clusters.forEach(c => {
      byCluster.set(String(c._id), {
        clusterKey: String(c._id),
        name: c.name,
        color: c.color || 'indigo',
        reports: []
      });
    });
    const unassignedReports = [];
    reports.forEach(r => {
      const repCId = (r.clusterId?._id || r.clusterId || r.dataSnapshot?.student?.clusterId || '').toString();
      if (repCId && byCluster.has(repCId)) {
        byCluster.get(repCId).reports.push(r);
      } else {
        unassignedReports.push(r);
      }
    });

    const groups = Array.from(byCluster.values()).map(g => ({
      ...g,
      summary: computeReportListSummary(g.reports),
      pendingIds: g.reports.filter(r => r.status !== 'released' && r.status !== 'revoked').map(r => r._id)
    }));

    if (unassignedReports.length > 0) {
      groups.push({
        clusterKey: 'unassigned',
        name: 'Unassigned',
        color: 'slate',
        reports: unassignedReports,
        summary: computeReportListSummary(unassignedReports),
        pendingIds: unassignedReports.filter(r => r.status !== 'released' && r.status !== 'revoked').map(r => r._id)
      });
    }
    return groups;
  }, [clusters, reports]);

  const displayedAnalytics = useMemo(() => {
    if (clusterFilter !== 'all') {
      return computeReportListSummary(filteredReports);
    }
    return batchAnalytics;
  }, [clusterFilter, filteredReports, batchAnalytics]);

  const activeScopeName = useMemo(() => {
    if (clusterFilter === 'all') return currentBatchName;
    if (clusterFilter === 'unassigned') return `${currentBatchName} - Unassigned`;
    const found = clusters.find(c => String(c._id) === clusterFilter);
    return found ? `${currentBatchName} - ${found.name}` : currentBatchName;
  }, [clusterFilter, clusters, currentBatchName]);

  const chartData = useMemo(() => {
    return filteredReports.slice(0, 15).map(r => ({
      name: (r.studentId?.name || 'Student').split(' ')[0],
      consistency: r.dataSnapshot?.consistency?.overallScore ?? 0,
      attendance: r.dataSnapshot?.attendance?.attendancePercentage ?? 0,
      tasks: r.dataSnapshot?.tasks?.completionPercentage ?? 0
    }));
  }, [filteredReports]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-black text-slate-900 dark:text-white flex items-center gap-2.5">
              <FileBarChart2 className="text-indigo-500" size={26} />
              Student Performance Reports &amp; Batch Analytics
            </h1>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-black uppercase tracking-wide bg-gradient-to-r from-indigo-500/15 to-purple-500/15 text-indigo-600 dark:text-indigo-300 border border-indigo-400/35">
              Report by SaRu AI
            </span>
          </div>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Generate, review, add mentor feedback, export, and release Weekly, Monthly, and Cumulative student reports.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700 self-start">
          {[
            { id: 'batch', label: 'Batch Reports' },
            { id: 'cluster-analytics', label: 'Cluster Analytics' },
            ...(isAdmin ? [
              { id: 'admin-overview', label: 'Cross-Batch Audit' },
              { id: 'weights', label: 'Scoring Weights' }
            ] : [])
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setViewMode(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-all ${
                viewMode === tab.id
                  ? 'bg-white dark:bg-indigo-600 text-indigo-600 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {viewMode === 'cluster-analytics' ? (
        <ClusterWorkloadReportsPanel initialBatchId={activeBatchId || 'all'} isAdmin={isAdmin} />
      ) : viewMode === 'weights' && isAdmin ? (
        <form onSubmit={handleSaveWeights} className="glass-panel p-6 rounded-3xl border border-slate-200 dark:border-slate-700 max-w-2xl space-y-4">
          <h2 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
            <Sliders size={18} className="text-indigo-500" /> Configurable Consistency Score Weights (Must sum to 100%)
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            {[
              { key: 'attendance', label: 'Attendance Weight (%)' },
              { key: 'taskCompletion', label: 'Task Completion Weight (%)' },
              { key: 'grades', label: 'Assessments & Grades Weight (%)' },
              { key: 'leetcode', label: 'LeetCode Activity Weight (%)' },
              { key: 'workingConsistency', label: 'Working Consistency Weight (%)' }
            ].map(item => (
              <div key={item.key}>
                <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">{item.label}</label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  value={weights[item.key]}
                  onChange={(e) => setWeights(prev => ({ ...prev, [item.key]: Number(e.target.value) }))}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-bold text-slate-900 dark:text-white"
                />
              </div>
            ))}
          </div>
          <p className="text-xs text-slate-500">
            Note: When a student has insufficient data for any component (e.g., 0 graded assessments), that component is excluded and remaining weights are normalized automatically.
          </p>
          <button type="submit" className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold cursor-pointer">
            Save Global Scoring Weights
          </button>
        </form>
      ) : viewMode === 'admin-overview' && isAdmin ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="glass-panel p-4 rounded-2xl border border-slate-200 dark:border-slate-700">
              <p className="text-xs font-bold text-slate-400 uppercase">Total Stored Reports</p>
              <p className="text-2xl font-black text-slate-900 dark:text-white mt-1">{adminOverview?.totalReports ?? 0}</p>
            </div>
            <div className="glass-panel p-4 rounded-2xl border border-slate-200 dark:border-slate-700">
              <p className="text-xs font-bold text-emerald-500 uppercase">Released to Students</p>
              <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1">{adminOverview?.releasedTotal ?? 0}</p>
            </div>
            <div className="glass-panel p-4 rounded-2xl border border-slate-200 dark:border-slate-700">
              <p className="text-xs font-bold text-amber-500 uppercase">Pending Release</p>
              <p className="text-2xl font-black text-amber-600 dark:text-amber-400 mt-1">{adminOverview?.unreleasedTotal ?? 0}</p>
            </div>
          </div>

          <div className="glass-panel rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden">
            <div className="px-5 py-3.5 bg-slate-100 dark:bg-slate-800 font-black text-xs uppercase text-slate-700 dark:text-slate-200">
              Cross-Batch Comparison &amp; Mentor Release Audit
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 uppercase text-[10px]">
                  <tr>
                    <th className="py-3 px-4">Batch</th>
                    <th className="py-3 px-4">Mentor</th>
                    <th className="py-3 px-4 text-center">Total Reports</th>
                    <th className="py-3 px-4 text-center">Released</th>
                    <th className="py-3 px-4 text-center">Unreleased</th>
                    <th className="py-3 px-4 text-center">Avg Attendance</th>
                    <th className="py-3 px-4 text-center">Avg Tasks</th>
                    <th className="py-3 px-4 text-center">Avg Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {(adminOverview?.batchComparison || []).map(b => (
                    <tr key={b.batchId} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                      <td className="py-3 px-4 font-bold text-slate-900 dark:text-white">{b.batchName}</td>
                      <td className="py-3 px-4">{b.mentorName}</td>
                      <td className="py-3 px-4 text-center font-bold">{b.totalReports}</td>
                      <td className="py-3 px-4 text-center font-bold text-emerald-600">{b.releasedCount}</td>
                      <td className="py-3 px-4 text-center font-bold text-amber-600">{b.unreleasedCount}</td>
                      <td className="py-3 px-4 text-center">{b.avgAttendancePct}%</td>
                      <td className="py-3 px-4 text-center">{b.avgTaskPct}%</td>
                      <td className="py-3 px-4 text-center font-black text-indigo-600">{b.avgConsistencyScore}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* Generator Control Bar */}
          <div className="glass-panel p-5 rounded-3xl border border-slate-200 dark:border-slate-700/70 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-5 gap-3 text-xs">
              <div>
                <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">Target Batch</label>
                <select
                  value={activeBatchId}
                  onChange={(e) => setActiveBatchId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-bold text-slate-800 dark:text-white"
                >
                  {batchesList.map(b => (
                    <option key={b._id} value={b._id}>{b.batchName}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">Target Cluster</label>
                <select
                  value={clusterGenScope}
                  onChange={(e) => setClusterGenScope(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-bold text-slate-800 dark:text-white"
                >
                  <option value="all">All Clusters (Entire Batch)</option>
                  {clusters.map(c => (
                    <option key={c._id} value={c._id}>{c.name} ({c.studentCount || 0})</option>
                  ))}
                  <option value="unassigned">Unassigned Only</option>
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">Report Type</label>
                <select
                  value={reportType}
                  onChange={(e) => setReportType(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-bold text-slate-800 dark:text-white"
                >
                  <option value="weekly">Weekly Report (Mon–Sun)</option>
                  <option value="monthly">Monthly Report</option>
                  <option value="cumulative">Overall Cumulative (Joining → End Date)</option>
                </select>
              </div>

              {reportType === 'monthly' ? (
                <div>
                  <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">Select Month</label>
                  <input
                    type="month"
                    value={month}
                    onChange={(e) => setMonth(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-bold text-slate-800 dark:text-white"
                  />
                </div>
              ) : reportType === 'weekly' ? (
                <>
                  <div>
                    <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">Week Start (Optional)</label>
                    <input
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-bold text-slate-800 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">Week End (Optional)</label>
                    <input
                      type="date"
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-bold text-slate-800 dark:text-white"
                    />
                  </div>
                </>
              ) : (
                <div>
                  <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">Cumulative End Date (Until Now)</label>
                  <input
                    type="date"
                    value={cumulativeEndDate}
                    max={todayStr}
                    onChange={(e) => setCumulativeEndDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-bold text-slate-800 dark:text-white"
                  />
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => handleGenerateReports(false)}
                  disabled={generating || !activeBatchId}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Play size={14} /> {generating ? 'Generating...' : 'Generate Reports'}
                </button>
                <button
                  onClick={() => handleGenerateReports(true)}
                  disabled={generating || !activeBatchId}
                  className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw size={14} /> Regenerate New Version
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {selectedIds.length > 0 && (
                  <>
                    <button
                      onClick={() => handleReleaseReports(selectedIds)}
                      disabled={releasing || generating || deleting}
                      className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <Send size={14} /> {releasing ? 'Releasing...' : `Release Selected (${selectedIds.length})`}
                    </button>
                    <button
                      onClick={() => handleDeleteReports(selectedIds)}
                      disabled={deleting || releasing || generating}
                      className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 size={14} /> {deleting ? 'Deleting...' : `Delete Selected (${selectedIds.length})`}
                    </button>
                  </>
                )}
                {reports.some(r => r.status !== 'released' && r.status !== 'revoked') && (
                  <button
                    onClick={() => handleReleaseReports(null)}
                    disabled={releasing || generating}
                    className="px-3.5 py-2 rounded-xl bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/25 text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <CheckCircle2 size={14} /> {releasing ? 'Releasing...' : 'Release All Pending'}
                  </button>
                )}
                {filteredReports.length > 0 && (
                  <>
                    <button
                      onClick={() => exportBatchSummaryPDF(activeScopeName, reportType, filteredReports, displayedAnalytics || {})}
                      className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <FileText size={14} /> {clusterFilter !== 'all' ? 'Cluster PDF' : 'Batch PDF'}
                    </button>
                    <button
                      onClick={() => exportBatchReportsExcel(activeScopeName, reportType, filteredReports, 'xlsx')}
                      className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <FileSpreadsheet size={14} /> Excel
                    </button>
                    <button
                      onClick={() => exportBatchReportsExcel(activeScopeName, reportType, filteredReports, 'csv')}
                      className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Download size={14} /> CSV
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Batch & Cluster Analytics Summary */}
          {displayedAnalytics && reports.length > 0 && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-9 gap-3">
                {[
                  { label: 'Reports', val: displayedAnalytics.totalReports },
                  { label: 'Released', val: `${displayedAnalytics.releasedCount}/${displayedAnalytics.totalReports}` },
                  { label: 'Viewed', val: displayedAnalytics.viewedCount },
                  { label: 'Avg Attendance', val: `${displayedAnalytics.avgAttendancePct}%` },
                  { label: 'Avg Tasks', val: `${displayedAnalytics.avgTaskCompletionPct}%` },
                  { label: 'Avg Grade', val: displayedAnalytics.avgGradePct !== null ? `${displayedAnalytics.avgGradePct}%` : 'N/A' },
                  { label: 'Avg Mock Drive', val: displayedAnalytics.avgMockDrivePct !== null && displayedAnalytics.avgMockDrivePct !== undefined ? `${displayedAnalytics.avgMockDrivePct}%` : 'N/A' },
                  { label: 'Avg OS / WFH', val: `${displayedAnalytics.avgOnsiteHours}h / ${displayedAnalytics.avgWfhHours}h` },
                  { label: 'Avg Score', val: `${displayedAnalytics.avgConsistencyScore}%` }
                ].map((k, idx) => (
                  <div key={idx} className="glass-panel p-3 rounded-2xl border border-slate-200 dark:border-slate-700/60">
                    <p className="text-[10px] font-bold uppercase text-slate-400">{k.label}</p>
                    <p className="text-base font-black text-slate-900 dark:text-white mt-0.5">{k.val}</p>
                  </div>
                ))}
              </div>

              {/* Cluster-Wise Reports Comparison Cards */}
              {clusterReportGroups.length > 0 && (
                <div className="glass-panel p-4 rounded-2xl border border-slate-200 dark:border-slate-700/60 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs font-black uppercase text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                      <Users size={14} className="text-indigo-500" /> Cluster-Wise Performance Reports
                    </h3>
                    {clusterFilter !== 'all' && (
                      <button
                        onClick={() => setClusterFilter('all')}
                        className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                      >
                        Show All Clusters
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {clusterReportGroups.map(grp => {
                      const isActiveCluster = clusterFilter === grp.clusterKey;
                      return (
                        <div
                          key={grp.clusterKey}
                          className={`p-4 rounded-2xl border transition-all space-y-3 ${
                            isActiveCluster
                              ? 'bg-indigo-50/70 dark:bg-indigo-950/30 border-indigo-400 dark:border-indigo-600 shadow-sm'
                              : 'bg-white/70 dark:bg-slate-900/40 border-slate-200 dark:border-slate-700/60'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <ClusterBadge name={grp.name} color={grp.color} size="sm" />
                              <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                                {grp.summary.totalReports} student(s)
                              </span>
                            </div>
                            <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-300">
                              {grp.summary.releasedCount}/{grp.summary.totalReports} Released
                            </span>
                          </div>

                          <div className="grid grid-cols-3 gap-2 text-[11px]">
                            <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-800/70">
                              <span className="text-[9px] uppercase font-bold text-slate-400 block">Avg Score</span>
                              <span className="font-black text-indigo-600 dark:text-indigo-400">{grp.summary.avgConsistencyScore}%</span>
                            </div>
                            <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-800/70">
                              <span className="text-[9px] uppercase font-bold text-slate-400 block">Attendance</span>
                              <span className="font-black text-emerald-600 dark:text-emerald-400">{grp.summary.avgAttendancePct}%</span>
                            </div>
                            <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-800/70">
                              <span className="text-[9px] uppercase font-bold text-slate-400 block">Mock Drive</span>
                              <span className="font-black text-violet-600 dark:text-violet-400">
                                {grp.summary.avgMockDrivePct !== null ? `${grp.summary.avgMockDrivePct}%` : 'N/A'}
                              </span>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-100 dark:border-slate-800 text-[11px]">
                            <button
                              onClick={() => setClusterFilter(isActiveCluster ? 'all' : grp.clusterKey)}
                              className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer ${
                                isActiveCluster
                                  ? 'bg-indigo-600 text-white'
                                  : 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-300 hover:bg-indigo-100'
                              }`}
                            >
                              {isActiveCluster ? 'Showing Cluster' : 'View Cluster'}
                            </button>
                            {grp.reports.length > 0 && (
                              <>
                                <button
                                  onClick={() => exportBatchSummaryPDF(`${currentBatchName} - ${grp.name}`, reportType, grp.reports, grp.summary)}
                                  className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold hover:bg-slate-200 cursor-pointer flex items-center gap-1"
                                >
                                  <FileText size={11} /> PDF
                                </button>
                                <button
                                  onClick={() => exportBatchReportsExcel(`${currentBatchName}_${grp.name}`, reportType, grp.reports, 'xlsx')}
                                  className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold hover:bg-slate-200 cursor-pointer flex items-center gap-1"
                                >
                                  <FileSpreadsheet size={11} /> Excel
                                </button>
                              </>
                            )}
                            {grp.pendingIds.length > 0 && (
                              <button
                                onClick={() => handleReleaseReports(grp.pendingIds)}
                                disabled={releasing || generating}
                                className="ml-auto px-2 py-1 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-bold hover:bg-emerald-500/25 cursor-pointer disabled:opacity-50"
                              >
                                Release ({grp.pendingIds.length})
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                <div className="lg:col-span-2 glass-panel p-4 rounded-2xl border border-slate-200 dark:border-slate-700/60">
                  <h3 className="text-xs font-black uppercase text-slate-700 dark:text-slate-200 mb-3">
                    {clusterFilter !== 'all' ? `${activeScopeName} Performance Comparison` : 'Batch Performance Comparison (Consistency, Attendance, Tasks)'}
                  </h3>
                  <div className="h-56">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={chartData}>
                        <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                        <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                        <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} />
                        <Tooltip />
                        <Legend wrapperStyle={{ fontSize: 11 }} />
                        <Bar dataKey="consistency" name="Score %" fill="#6366f1" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="attendance" name="Attendance %" fill="#10b981" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="tasks" name="Tasks %" fill="#0ea5e9" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="glass-panel p-4 rounded-2xl border border-slate-200 dark:border-slate-700/60 space-y-3 overflow-y-auto max-h-72">
                  <h3 className="text-xs font-black uppercase text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
                    <AlertTriangle size={14} /> Students Needing Attention ({displayedAnalytics.studentsNeedingAttention?.length || 0})
                  </h3>
                  {displayedAnalytics.studentsNeedingAttention?.length > 0 ? (
                    <div className="space-y-2 text-xs">
                      {displayedAnalytics.studentsNeedingAttention.map(s => (
                        <div key={s.reportId} className="p-2.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/40">
                          <p className="font-bold text-slate-900 dark:text-white">{s.name} ({s.rollNumber})</p>
                          <p className="text-[11px] text-slate-600 dark:text-slate-300">
                            Att: {s.attendancePct}% • Overdue: {s.overdueTasks} • Grade Trend: {s.gradeTrend}
                          </p>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-400">No students flagged in this period.</p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Filter & Reports Table */}
          <div className="glass-panel rounded-2xl border border-slate-200 dark:border-slate-700/60 overflow-hidden">
            <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <input
                type="text"
                placeholder="Search student name or roll number..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs w-64"
              />
              <div className="flex flex-wrap items-center gap-2">
                {availablePeriods.length > 0 && (
                  <select
                    value={selectedPeriodKey || availablePeriods[0]?.periodKey || ''}
                    onChange={(e) => {
                      const nextKey = e.target.value;
                      setSelectedPeriodKey(nextKey);
                      fetchBatchReports({ refresh: true, periodOverride: nextKey });
                    }}
                    className="px-3 py-1.5 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-200 text-xs font-bold cursor-pointer"
                    title="Switch between preserved report periods without erasing older snapshots"
                  >
                    {availablePeriods.map(p => (
                      <option key={p.periodKey} value={p.periodKey}>
                        {p.reportType === 'cumulative' ? `Until ${p.endDate}` : `${p.startDate} → ${p.endDate}`} ({p.studentCount} • {p.releasedCount} released{p.maxVersion > 1 ? ` • max v${p.maxVersion}` : ''})
                      </option>
                    ))}
                    <option value="all">All Saved Periods ({availablePeriods.length})</option>
                  </select>
                )}
                {sortConfig.key && (
                  <button
                    onClick={() => setSortConfig({ key: '', direction: 'asc' })}
                    className="px-2.5 py-1.5 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-300 text-[11px] font-bold cursor-pointer"
                  >
                    Clear Sort ({sortConfig.key} {sortConfig.direction === 'asc' ? '↑' : '↓'})
                  </button>
                )}
                {clusters.length > 0 && (
                  <select
                    value={clusterFilter}
                    onChange={(e) => setClusterFilter(e.target.value)}
                    className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold"
                  >
                    <option value="all">All Clusters</option>
                    {clusters.map(c => (
                      <option key={c._id} value={c._id}>{c.name}</option>
                    ))}
                    <option value="unassigned">Unassigned</option>
                  </select>
                )}
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold"
                >
                  <option value="all">All Statuses</option>
                  <option value="generated">Generated</option>
                  <option value="in_review">In Review</option>
                  <option value="released">Released</option>
                  <option value="revoked">Revoked</option>
                </select>
              </div>
            </div>

            {loading ? (
              <div className="p-12"><Loader /></div>
            ) : filteredReports.length === 0 ? (
              <div className="p-12 text-center text-xs text-slate-500">
                No {reportType} reports generated yet for this batch. Click <b>Generate Reports</b> above to build snapshots.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 dark:bg-slate-800 text-slate-500 uppercase text-[10px]">
                    <tr>
                      <th className="py-3 px-3">
                        <input
                          type="checkbox"
                          checked={selectedIds.length === filteredReports.length && filteredReports.length > 0}
                          onChange={(e) => setSelectedIds(e.target.checked ? filteredReports.map(r => r._id) : [])}
                        />
                      </th>
                      <th className="py-3 px-2 text-center w-12">S.No.</th>
                      {[
                        { key: 'student', label: 'Student', align: 'text-left' },
                        { key: 'period', label: 'Period', align: 'text-left' },
                        { key: 'attendance', label: 'Attendance', align: 'text-center' },
                        { key: 'tasks', label: 'Tasks', align: 'text-center' },
                        { key: 'grade', label: 'Grade', align: 'text-center' },
                        { key: 'mockDrives', label: 'Mock Drives', align: 'text-center' },
                        { key: 'hours', label: 'OS / WFH', align: 'text-center' },
                        { key: 'leetcode', label: 'LeetCode', align: 'text-center' },
                        { key: 'score', label: 'Score', align: 'text-center' },
                        { key: 'status', label: 'Status', align: 'text-center' }
                      ].map(col => {
                        const isActive = sortConfig.key === col.key;
                        return (
                          <th
                            key={col.key}
                            onClick={() => setSortConfig(prev => getNextSortConfig(prev, col.key))}
                            className={`py-3 px-3 cursor-pointer select-none hover:text-indigo-600 dark:hover:text-indigo-300 transition-colors ${col.align}`}
                            title={`Sort by ${col.label}`}
                          >
                            <span className={`inline-flex items-center gap-1 ${col.align === 'text-center' ? 'justify-center' : ''}`}>
                              {col.label}
                              {isActive ? (
                                sortConfig.direction === 'asc'
                                  ? <ArrowUp size={11} className="text-indigo-500 shrink-0" />
                                  : <ArrowDown size={11} className="text-indigo-500 shrink-0" />
                              ) : (
                                <ArrowUpDown size={11} className="opacity-45 shrink-0" />
                              )}
                            </span>
                          </th>
                        );
                      })}
                      <th className="py-3 px-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredReports.map((r, idx) => {
                      const s = r.dataSnapshot || {};
                      return (
                        <tr key={r._id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                          <td className="py-2.5 px-3">
                            <input
                              type="checkbox"
                              checked={selectedIds.includes(r._id)}
                              onChange={(e) => setSelectedIds(prev => e.target.checked ? [...prev, r._id] : prev.filter(id => id !== r._id))}
                            />
                          </td>
                          <td className="py-2.5 px-2 text-center font-mono font-bold text-slate-400">
                            {idx + 1}
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <p className="font-bold text-slate-900 dark:text-white">{r.studentId?.name || s.student?.name}</p>
                              {(r.clusterNameSnapshot || s.student?.clusterName) && (
                                <ClusterBadge name={r.clusterNameSnapshot || s.student?.clusterName} />
                              )}
                            </div>
                            <p className="text-[10px] text-slate-400 font-mono">{r.studentId?.rollNumber || s.student?.rollNumber}</p>
                          </td>
                          <td className="py-2.5 px-3 text-[11px]">
                            {r.startDate} → {r.endDate} <span className="text-slate-400">(v{r.version})</span>
                          </td>
                          <td className="py-2.5 px-3 text-center font-bold">{s.attendance?.attendancePercentage ?? 0}%</td>
                          <td className="py-2.5 px-3 text-center">{s.tasks?.completed ?? 0}/{s.tasks?.assigned ?? 0}</td>
                          <td className="py-2.5 px-3 text-center font-bold">
                            {s.grades?.evaluatedAvailable ? `${s.grades.averagePercentage}%` : 'Not Eval'}
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            {s.mockDrives?.evaluatedAvailable ? (
                              <div>
                                <span className="font-bold text-slate-900 dark:text-white">
                                  {s.mockDrives.totalMarksObtained}/{s.mockDrives.totalMaxMarks}
                                </span>
                                <span className="block text-[10px] font-bold text-indigo-600 dark:text-indigo-400">
                                  {s.mockDrives.averagePercentage}% ({s.mockDrives.attendedCount}/{s.mockDrives.totalDrives})
                                </span>
                              </div>
                            ) : s.mockDrives?.totalDrives > 0 ? (
                              <span className="text-[11px] font-bold text-rose-500">
                                Absent (0/{s.mockDrives.totalDrives})
                              </span>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            {s.workingHours?.onsite?.totalHours ?? 0}h / {s.workingHours?.wfh?.totalHours ?? 0}h
                          </td>
                          <td className="py-2.5 px-3 text-center">{s.leetcode?.totalSolved ?? 0}/{s.leetcode?.totalAssigned ?? 0}</td>
                          <td className="py-2.5 px-3 text-center font-black text-indigo-600 dark:text-indigo-400">
                            {s.consistency?.overallScore ?? 0}%
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                              r.status === 'released'
                                ? 'bg-emerald-500/15 text-emerald-600'
                                : r.status === 'revoked'
                                  ? 'bg-rose-500/15 text-rose-600'
                                  : 'bg-amber-500/15 text-amber-600'
                            }`}>
                              {r.status}
                            </span>
                            {r.viewedByStudentAt && (
                              <span className="block text-[9px] text-emerald-500 mt-0.5">Viewed</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                onClick={() => handleOpenReportViewer(r)}
                                className="px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-300 font-bold hover:bg-indigo-100 cursor-pointer flex items-center gap-1"
                              >
                                <Eye size={12} /> Review
                              </button>
                              <button
                                onClick={() => handleOpenVersionHistory(r)}
                                className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer flex items-center gap-1"
                                title="View All Stored Versions & Older Periods"
                              >
                                <History size={12} /> {r.versionCount > 1 ? `v${r.version} (${r.versionCount})` : `v${r.version || 1}`}
                              </button>
                              {r.status !== 'released' && r.status !== 'revoked' && (
                                <button
                                  onClick={() => handleReleaseReports([r._id])}
                                  className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-300 font-bold hover:bg-emerald-100 cursor-pointer"
                                >
                                  Release
                                </button>
                              )}
                              {isAdmin && r.status === 'released' && (
                                <button
                                  onClick={() => handleRevokeReport(r._id)}
                                  className="p-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 hover:bg-rose-100 cursor-pointer"
                                  title="Revoke Report"
                                >
                                  <Ban size={12} />
                                </button>
                              )}
                              <button
                                onClick={() => handleExportSinglePDF(r)}
                                className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 cursor-pointer"
                                title="Export PDF"
                              >
                                <Download size={12} />
                              </button>
                              <button
                                onClick={() => handleDeleteReports([r])}
                                disabled={deleting}
                                className="p-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-900/60 cursor-pointer disabled:opacity-50"
                                title="Delete Report"
                              >
                                <Trash2 size={12} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {opProgress.active && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-3xl max-w-lg w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-3">
              <div className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
                opProgress.mode === 'release'
                  ? 'bg-emerald-500/15 text-emerald-500'
                  : 'bg-indigo-500/15 text-indigo-500'
              }`}>
                <Loader2 size={24} className="animate-spin" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-base font-black text-slate-900 dark:text-white truncate">{opProgress.title}</h3>
                  <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wide bg-gradient-to-r from-indigo-500/15 to-purple-500/15 text-indigo-600 dark:text-indigo-300 border border-indigo-400/35">
                    Report by SaRu AI
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{opProgress.subtitle}</p>
              </div>
              <span className={`px-3 py-1 rounded-full text-xs font-black shrink-0 ${
                opProgress.mode === 'release'
                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                  : 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-300'
              }`}>
                {opProgress.total > 0
                  ? `${opProgress.completed} / ${opProgress.total} (${Math.round((opProgress.completed / opProgress.total) * 100)}%)`
                  : 'Preparing...'}
              </span>
            </div>

            {/* Animated Progress Bar */}
            <div className="w-full h-3 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden border border-slate-200 dark:border-slate-700">
              <div
                className={`h-full transition-all duration-200 rounded-full ${
                  opProgress.mode === 'release'
                    ? 'bg-gradient-to-r from-emerald-500 to-teal-500'
                    : 'bg-gradient-to-r from-indigo-500 to-purple-500'
                }`}
                style={{
                  width: opProgress.total > 0
                    ? `${Math.min(100, Math.round((opProgress.completed / opProgress.total) * 100))}%`
                    : '20%'
                }}
              />
            </div>

            {/* Active Student Indicator */}
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700/70 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  {opProgress.mode === 'release' ? 'Currently Releasing' : 'Currently Processing'}
                </p>
                <p className="text-sm font-black text-slate-900 dark:text-white truncate mt-0.5">
                  {opProgress.currentName || 'Initializing...'}
                </p>
                {opProgress.currentRoll && (
                  <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">{opProgress.currentRoll}</p>
                )}
              </div>
              <div className="flex items-center gap-3 text-xs shrink-0">
                <div className="text-right">
                  <p className="text-[10px] font-bold text-slate-400 uppercase">{opProgress.primaryStatLabel}</p>
                  <p className="font-black text-emerald-600 dark:text-emerald-400">{opProgress.primaryStatCount}</p>
                </div>
                <div className="text-right">
                  <p className="text-[10px] font-bold text-slate-400 uppercase">{opProgress.secondaryStatLabel}</p>
                  <p className={`font-black ${opProgress.mode === 'release' ? 'text-rose-500' : 'text-amber-500'}`}>
                    {opProgress.secondaryStatCount}
                  </p>
                </div>
              </div>
            </div>

            {opProgress.statusNote && (
              <div className="px-3.5 py-2.5 rounded-xl bg-indigo-50/80 dark:bg-indigo-950/35 border border-indigo-200/70 dark:border-indigo-800/50 flex items-start justify-between gap-3">
                <p className="text-[11px] font-medium text-indigo-700 dark:text-indigo-200 leading-snug">
                  {opProgress.statusNote}
                </p>
                {opProgress.elapsedText && (
                  <span className="text-[10px] font-black font-mono text-indigo-500 dark:text-indigo-300 shrink-0">
                    {opProgress.elapsedText}
                  </span>
                )}
              </div>
            )}

            {/* Live Student Log */}
            {opProgress.recentEntries.length > 0 && (
              <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                {opProgress.recentEntries.map((entry, idx) => (
                  <div
                    key={`${entry.name}_${idx}`}
                    className="flex items-center justify-between gap-2 text-xs px-3 py-1.5 rounded-xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {entry.action === 'failed' ? (
                        <XCircle size={13} className="text-rose-500 shrink-0" />
                      ) : (
                        <CheckCircle2 size={13} className="text-emerald-500 shrink-0" />
                      )}
                      <span className="font-bold text-slate-800 dark:text-slate-200 truncate">{entry.name}</span>
                      {entry.rollNumber && (
                        <span className="text-[10px] font-mono text-slate-400 shrink-0">{entry.rollNumber}</span>
                      )}
                    </div>
                    <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full shrink-0 ${
                      entry.action === 'failed'
                        ? 'bg-rose-500/15 text-rose-600'
                        : entry.action === 'existing'
                          ? 'bg-amber-500/15 text-amber-600'
                          : 'bg-emerald-500/15 text-emerald-600'
                    }`}>
                      {entry.action}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {historyModal.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-3xl max-w-3xl w-full max-h-[85vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-black flex items-center gap-2">
                  <History size={18} className="text-indigo-400" />
                  Stored Report Versions — {historyModal.studentName}
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  All generated {reportType} versions and archived periods remain preserved safely in the database.
                </p>
              </div>
              <button
                onClick={() => setHistoryModal({ open: false, loading: false, studentName: '', versions: [] })}
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-slate-300 hover:text-white cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-2.5 custom-scrollbar">
              {historyModal.loading ? (
                <div className="py-10"><Loader /></div>
              ) : historyModal.versions.length === 0 ? (
                <p className="text-xs text-center text-slate-500 py-8">No stored report versions found.</p>
              ) : (
                historyModal.versions.map(v => {
                  const snap = v.dataSnapshot || {};
                  const md = snap.mockDrives || {};
                  return (
                    <div
                      key={v._id}
                      className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-700/70 bg-slate-50/70 dark:bg-slate-800/40 flex flex-wrap items-center justify-between gap-3 text-xs"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-indigo-500/15 text-indigo-600 dark:text-indigo-300">
                            v{v.version || 1}
                          </span>
                          <span className="font-bold text-slate-900 dark:text-white">
                            {v.startDate} → {v.endDate}
                          </span>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                            v.status === 'released'
                              ? 'bg-emerald-500/15 text-emerald-600'
                              : v.status === 'revoked'
                                ? 'bg-rose-500/15 text-rose-600'
                                : 'bg-amber-500/15 text-amber-600'
                          }`}>
                            {v.status}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Generated: {v.generatedAt ? new Date(v.generatedAt).toLocaleString('en-GB') : '—'} • Score: <strong className="text-slate-800 dark:text-slate-200">{snap.consistency?.overallScore ?? 0}%</strong>
                          {md.totalDrives > 0 && (
                            <> • Mock Drives: <strong className="text-indigo-600 dark:text-indigo-300">{md.totalMarksObtained ?? 0}/{md.totalMaxMarks ?? md.periodTotalMaxMarks ?? 0}</strong></>
                          )}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => {
                            setHistoryModal({ open: false, loading: false, studentName: '', versions: [] });
                            handleOpenReportViewer(v);
                          }}
                          className="px-2.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Eye size={12} /> Open
                        </button>
                        <button
                          onClick={() => handleExportSinglePDF(v)}
                          className="p-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 cursor-pointer"
                          title="Export This Version PDF"
                        >
                          <Download size={13} />
                        </button>
                        <button
                          onClick={() => handleDeleteReports([v])}
                          disabled={deleting}
                          className="p-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/60 text-rose-600 dark:text-rose-400 hover:bg-rose-100 cursor-pointer disabled:opacity-50"
                          title="Delete This Version"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {activeReport && (
        <PerformanceReportViewer
          report={activeReport}
          onClose={() => {
            setActiveReport(null);
            setLoadingReportDetails(false);
          }}
          canEditFeedback={true}
          loadingDetails={loadingReportDetails}
          onFeedbackSaved={(updated) => {
            if (updated?._id) fullReportCacheRef.current.set(updated._id, updated);
            setActiveReport(updated);
            fetchBatchReports({ refresh: true });
          }}
          onReleaseReport={(id) => {
            setActiveReport(null);
            setLoadingReportDetails(false);
            handleReleaseReports([id]);
          }}
          onDeleteReport={(rep) => handleDeleteReports([rep])}
        />
      )}
    </div>
  );
};

export default PerformanceReports;
