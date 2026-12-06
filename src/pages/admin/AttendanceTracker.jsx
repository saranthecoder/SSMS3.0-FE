import { useState, useEffect, useMemo } from 'react';
import axios from 'axios';
import Loader from '../../components/Loader';
import SkeletonLoader from '../../components/SkeletonLoader';
import ClusterBadge from '../../components/ClusterBadge';
import { Check, Clock, X, XCircle, Filter, ArrowUpDown, ArrowUp, ArrowDown, RefreshCw, Calendar, AlertTriangle } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

const AttendanceTracker = () => {
  const { user, selectedBatchId, batchesList, socket } = useAuth();
  const [loading, setLoading] = useState(true);
  const [students, setStudents] = useState([]);
  const [clusters, setClusters] = useState([]);
  const [attendanceData, setAttendanceData] = useState([]);
  const [fetchError, setFetchError] = useState(false);
  
  const activeBatchId = selectedBatchId !== 'all' ? selectedBatchId : (batchesList[0]?._id || '');

  // Row Filters (Top bar)
  const [filterName, setFilterName] = useState('');
  const [filterRoll, setFilterRoll] = useState('');
  const [filterCluster, setFilterCluster] = useState('all'); // all | unassigned | clusterId
  const [filterStatus, setFilterStatus] = useState('all'); // all, Absent, Present, In Progress, Leave
  const [filterDate, setFilterDate] = useState('');

  // Sorting
  const [sortConfig, setSortConfig] = useState({ key: 'name', direction: 'asc' });

  const fetchAttendanceData = async (attempt = 0) => {
    if (!activeBatchId) return;
    if (attempt === 0) {
      setLoading(true);
      setFetchError(false);
    }
    try {
      const [studentsRes, attendanceRes] = await Promise.all([
        axios.get(`/tasks/tracker/${activeBatchId}`), // Fetch students using the tracker endpoint
        axios.get(`/attendance/summary?batchId=${activeBatchId}`)
      ]);
      
      const allStudents = studentsRes.data.students || [];
      setClusters(studentsRes.data.clusters || []);
      if (user?.role === 'student') {
        setStudents(allStudents.filter(s => s._id === user._id));
      } else {
        setStudents(allStudents);
      }
      setAttendanceData(attendanceRes.data || []);
      setFetchError(false);
      setLoading(false);
    } catch (error) {
      console.error('Failed to fetch attendance tracker data', error);
      if (attempt < 2) {
        setTimeout(() => fetchAttendanceData(attempt + 1), 1200);
      } else {
        setFetchError(true);
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    if (activeBatchId) {
      fetchAttendanceData();
      setFilterName('');
      setFilterRoll('');
      setFilterStatus('all');
      setFilterDate('');
    } else {
      setLoading(false);
    }
  }, [activeBatchId]);

  useEffect(() => {
    if (!socket || !activeBatchId) return;
    const handleAttendanceUpdated = () => {
      fetchAttendanceData();
    };
    socket.on('attendance_updated', handleAttendanceUpdated);
    return () => {
      socket.off('attendance_updated', handleAttendanceUpdated);
    };
  }, [socket, activeBatchId]);

  // Pre-calculate attendance lookup map for fast O(1) rendering
  const attendanceMap = useMemo(() => {
    const map = {};
    attendanceData.forEach(record => {
      if (record.studentId && record.date) {
        const studentId = record.studentId.toString();
        if (!map[studentId]) {
          map[studentId] = {};
        }
        map[studentId][record.date] = record;
      }
    });
    return map;
  }, [attendanceData]);

  const formatShortDuration = (seconds) => {
    const s = Math.max(0, Math.floor(seconds || 0));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    if (h > 0 && m > 0) return `${h}h ${m}m`;
    if (h > 0) return `${h}h`;
    return `${m}m`;
  };

  // Determine each date's target On-Site / WFH min workload from logs on that date
  const dateTargetsMap = useMemo(() => {
    const map = {};
    attendanceData.forEach(r => {
      if (!r.date) return;
      if (!map[r.date]) {
        map[r.date] = {
          onsiteMinHours: r.onsiteMinHours || 2,
          wfhMinHours: r.wfhMinHours || 3,
          onsiteAllocated: Boolean(r.onsiteAllocated || r.onsiteSeconds > 0),
          wfhAllocated: Boolean(r.wfhAllocated || r.wfhSeconds > 0)
        };
      } else {
        if (r.onsiteAllocated) map[r.date].onsiteAllocated = true;
        if (r.wfhAllocated) map[r.date].wfhAllocated = true;
        if (r.onsiteMinHours && r.onsiteMinHours > map[r.date].onsiteMinHours) map[r.date].onsiteMinHours = r.onsiteMinHours;
        if (r.wfhMinHours && r.wfhMinHours > map[r.date].wfhMinHours) map[r.date].wfhMinHours = r.wfhMinHours;
      }
    });
    return map;
  }, [attendanceData]);

  // Compute detailed On-Site & WFH workload completion + overall day status
  const getDayWorkloadDetail = (studentId, dateStr) => {
    const record = attendanceMap[studentId]?.[dateStr];
    const dateMeta = dateTargetsMap[dateStr] || { onsiteMinHours: 2, wfhMinHours: 3, onsiteAllocated: true, wfhAllocated: false };

    if (!record) {
      return {
        hasRecord: false,
        status: 'Absent',
        onsiteAllocated: dateMeta.onsiteAllocated,
        wfhAllocated: dateMeta.wfhAllocated,
        onsiteSeconds: 0,
        wfhSeconds: 0,
        onsiteMinHours: dateMeta.onsiteMinHours,
        wfhMinHours: dateMeta.wfhMinHours,
        onsiteMet: !dateMeta.onsiteAllocated,
        wfhMet: !dateMeta.wfhAllocated,
        bothMet: false
      };
    }

    const onsiteAlloc = Boolean(record.onsiteAllocated || dateMeta.onsiteAllocated || (record.onsiteSeconds || 0) > 0);
    const wfhAlloc = Boolean(record.wfhAllocated || dateMeta.wfhAllocated || (record.wfhSeconds || 0) > 0);
    const onsiteMin = Math.max(record.onsiteMinHours || 0, dateMeta.onsiteMinHours || 0) || 2;
    const wfhMin = Math.max(record.wfhMinHours || 0, dateMeta.wfhMinHours || 0) || 3;
    const onsiteSecs = record.onsiteSeconds || 0;
    const wfhSecs = record.wfhSeconds || 0;

    // Fallback for legacy logs where neither allocation flag is explicitly stored
    const effOnsiteAlloc = onsiteAlloc || (!wfhAlloc && record.accessType !== 'wfh');
    const effWfhAlloc = wfhAlloc || (!onsiteAlloc && record.accessType === 'wfh');

    const onsiteMet = !effOnsiteAlloc || onsiteSecs >= (onsiteMin * 3600);
    const wfhMet = !effWfhAlloc || wfhSecs >= (wfhMin * 3600);
    const bothMet = onsiteMet && wfhMet;

    let status = 'Absent';
    const onsiteMax = record.onsiteMaxHours || record.maxValidHours || 10;
    const wfhMax = record.wfhMaxHours || record.maxValidHours || 10;
    const isOvertime = (onsiteSecs / 3600) > onsiteMax || (wfhSecs / 3600) > wfhMax;

    if (record.manualOverride && !record.isActive && record.status && record.status !== 'In Progress') {
      status = record.status;
    } else if (record.status === 'Leave' || (record.isLeave && (record.leaveHours || 0) === 0)) {
      status = 'Leave';
    } else if (record.status === 'Invalid' || isOvertime) {
      status = 'Invalid';
    } else if (bothMet && (onsiteSecs > 0 || wfhSecs > 0 || (record.leaveHours || 0) > 0)) {
      status = 'Present';
    } else if (record.isActive) {
      status = 'In Progress';
    } else if (record.status === 'Present' && bothMet) {
      status = 'Present';
    } else {
      status = 'Absent';
    }

    return {
      hasRecord: true,
      status,
      manualOverride: Boolean(record.manualOverride),
      onsiteAllocated: effOnsiteAlloc,
      wfhAllocated: effWfhAlloc,
      onsiteSeconds: onsiteSecs,
      wfhSeconds: wfhSecs,
      onsiteMinHours: onsiteMin,
      wfhMinHours: wfhMin,
      onsiteMet,
      wfhMet,
      bothMet,
      isActive: Boolean(record.isActive)
    };
  };

  // Helper to determine cell attendance status
  const getCellAttendanceStatus = (studentId, dateStr) => {
    return getDayWorkloadDetail(studentId, dateStr).status;
  };

  // Today's date string in YYYY-MM-DD format (to exclude from % calc) using local timezone
  const todayStr = useMemo(() => {
    return new Date(new Date().getTime() - (new Date().getTimezoneOffset() * 60000)).toISOString().split('T')[0];
  }, []);

  // Determine all unique attendance dates (excludes future dates to prevent grid glitches)
  const uniqueAttendanceDates = useMemo(() => {
    const datesSet = new Set();
    const currentBatch = batchesList.find(b => b._id === activeBatchId);
    const batchStartStr = currentBatch?.startDate 
      ? new Date(currentBatch.startDate).toISOString().split('T')[0] 
      : null;

    attendanceData.forEach(log => {
      if (log.date && log.date <= todayStr) {
        if (!batchStartStr || log.date >= batchStartStr) {
          datesSet.add(log.date);
        }
      }
    });
    return Array.from(datesSet).sort(); // Sort in ascending order
  }, [attendanceData, todayStr, batchesList, activeBatchId]);

  // Pre-calculate overall attendance count & % per date (Present only if min workload completed)
  const dateOverallSummaryMap = useMemo(() => {
    const summary = {};
    uniqueAttendanceDates.forEach(date => {
      let present = 0;
      students.forEach(s => {
        if (getCellAttendanceStatus(s._id, date) === 'Present') present++;
      });
      const total = students.length;
      const pct = total > 0 ? Math.round((present / total) * 100) : 0;
      summary[date] = { present, total, pct };
    });
    return summary;
  }, [uniqueAttendanceDates, students, attendanceMap, dateTargetsMap]);

  // Overall Attendance % calculation (excludes today)
  const getAttendanceOverallPercentage = (studentId) => {
    const pastDates = uniqueAttendanceDates.filter(d => d !== todayStr);
    if (pastDates.length === 0) return 0;
    
    let presentCount = 0;
    let leaveCount = 0;
    
    pastDates.forEach(date => {
      const status = getCellAttendanceStatus(studentId, date);
      if (status === 'Present') {
        presentCount++;
      } else if (status === 'Leave') {
        leaveCount++;
      }
    });
    
    const denominator = pastDates.length - leaveCount;
    if (denominator > 0) {
      return Math.round((presentCount / denominator) * 100);
    } else if (pastDates.length > 0) {
      return Math.round((presentCount / pastDates.length) * 100);
    }
    return 0;
  };

  // Determine target date to evaluate filter against (defaults to latest tracked date or today)
  const targetDateForFilter = useMemo(() => {
    if (filterDate) return filterDate;
    if (uniqueAttendanceDates.length > 0) {
      return uniqueAttendanceDates[uniqueAttendanceDates.length - 1];
    }
    return todayStr;
  }, [filterDate, uniqueAttendanceDates, todayStr]);

  // Status counts for target date
  const statusCounts = useMemo(() => {
    let absent = 0, present = 0, inProgress = 0, leave = 0;
    students.forEach(s => {
      const st = getCellAttendanceStatus(s._id, targetDateForFilter);
      if (st === 'Absent') absent++;
      else if (st === 'Present') present++;
      else if (st === 'In Progress') inProgress++;
      else if (st === 'Leave') leave++;
    });
    return { absent, present, inProgress, leave, total: students.length };
  }, [students, targetDateForFilter, attendanceMap]);

  // Apply row filters and sorting
  const filteredAndSortedStudents = useMemo(() => {
    let result = [...students];

    // Filter
    result = result.filter(student => {
      if (filterName && !student.name.toLowerCase().includes(filterName.toLowerCase())) {
        return false;
      }
      if (filterRoll && !student.rollNumber.toLowerCase().includes(filterRoll.toLowerCase())) {
        return false;
      }
      if (filterCluster === 'unassigned') {
        if (student.clusterId) return false;
      } else if (filterCluster !== 'all') {
        if ((student.clusterId || '') !== filterCluster) return false;
      }
      if (filterStatus !== 'all') {
        const st = getCellAttendanceStatus(student._id, targetDateForFilter);
        if (filterStatus === 'Absent' && st !== 'Absent') return false;
        if (filterStatus === 'Present' && st !== 'Present') return false;
        if (filterStatus === 'In Progress' && st !== 'In Progress') return false;
        if (filterStatus === 'Leave' && st !== 'Leave') return false;
      }
      return true;
    });

    // Sort
    if (sortConfig.key) {
      result.sort((a, b) => {
        let aVal = a[sortConfig.key];
        let bVal = b[sortConfig.key];

        if (sortConfig.key === 'overallPercentage') {
          aVal = getAttendanceOverallPercentage(a._id);
          bVal = getAttendanceOverallPercentage(b._id);
        } else if (sortConfig.key === 'absent-first') {
          const statusOrder = { 'Absent': 0, 'In Progress': 1, 'Invalid': 2, 'Leave': 3, 'Present': 4 };
          aVal = statusOrder[getCellAttendanceStatus(a._id, targetDateForFilter)] ?? 99;
          bVal = statusOrder[getCellAttendanceStatus(b._id, targetDateForFilter)] ?? 99;
          if (aVal !== bVal) return aVal - bVal;
          return a.name.localeCompare(b.name);
        } else if (sortConfig.key === 'present-first') {
          const statusOrder = { 'Present': 0, 'Leave': 1, 'In Progress': 2, 'Invalid': 3, 'Absent': 4 };
          aVal = statusOrder[getCellAttendanceStatus(a._id, targetDateForFilter)] ?? 99;
          bVal = statusOrder[getCellAttendanceStatus(b._id, targetDateForFilter)] ?? 99;
          if (aVal !== bVal) return aVal - bVal;
          return a.name.localeCompare(b.name);
        } else if (uniqueAttendanceDates.includes(sortConfig.key) || sortConfig.key === 'status-target') {
          const date = sortConfig.key === 'status-target' ? targetDateForFilter : sortConfig.key;
          const statusOrder = { 'Absent': 0, 'In Progress': 1, 'Invalid': 2, 'Leave': 3, 'Present': 4 };
          const statusA = getCellAttendanceStatus(a._id, date);
          const statusB = getCellAttendanceStatus(b._id, date);
          aVal = statusOrder[statusA] ?? 99;
          bVal = statusOrder[statusB] ?? 99;
        } else {
          aVal = aVal || '';
          bVal = bVal || '';
        }

        if (aVal < bVal) return sortConfig.direction === 'asc' ? -1 : 1;
        if (aVal > bVal) return sortConfig.direction === 'asc' ? 1 : -1;
        return a.name.localeCompare(b.name);
      });
    }

    return result;
  }, [students, filterName, filterRoll, filterCluster, filterStatus, targetDateForFilter, sortConfig, attendanceData, uniqueAttendanceDates]);

  const handleSort = (key) => {
    let direction = 'asc';
    if (sortConfig.key === key && sortConfig.direction === 'asc') {
      direction = 'desc';
    }
    setSortConfig({ key, direction });
  };

  const clearAllFilters = () => {
    setFilterName('');
    setFilterRoll('');
    setFilterCluster('all');
    setFilterStatus('all');
    setFilterDate('');
    setSortConfig({ key: 'name', direction: 'asc' });
  };

  const renderSortIcon = (key) => {
    if (sortConfig.key !== key) return <ArrowUpDown size={14} className="text-slate-400 opacity-50 hover:opacity-100 transition-opacity" />;
    if (sortConfig.direction === 'asc') return <ArrowUp size={14} className="text-indigo-500" />;
    return <ArrowDown size={14} className="text-indigo-500" />;
  };

  if (loading && !activeBatchId) return <SkeletonLoader type="table" />;

  const isStudent = user?.role === 'student';

  // Student-specific stats (excludes In Progress today from % calculation, but includes finalized today statuses in card totals)
  const studentStats = isStudent && students.length > 0 ? (() => {
    const sid = students[0]._id;
    let present = 0, absent = 0, leave = 0, inProg = 0, invalid = 0;
    const pastDates = uniqueAttendanceDates.filter(d => d !== todayStr);
    pastDates.forEach(date => {
      const status = getCellAttendanceStatus(sid, date);
      if (status === 'Present') present++;
      else if (status === 'Leave') leave++;
      else if (status === 'In Progress') inProg++;
      else if (status === 'Invalid') invalid++;
      else absent++;
    });
    // Today's status: reflect finalized Present/Leave/Invalid in totals so hero cards match Day-by-Day cards
    const todayStatus = uniqueAttendanceDates.includes(todayStr) ? getCellAttendanceStatus(sid, todayStr) : null;
    if (todayStatus === 'Present') present++;
    else if (todayStatus === 'Leave') leave++;
    else if (todayStatus === 'Invalid') invalid++;
    else if (todayStatus === 'In Progress') inProg++;

    const total = uniqueAttendanceDates.length;
    const finalizedTodayCount = (todayStatus === 'Present' || todayStatus === 'Invalid') ? 1 : 0;
    const denom = (pastDates.length - (leave - (todayStatus === 'Leave' ? 1 : 0))) + finalizedTodayCount;
    const pct = denom > 0 ? Math.round((present / denom) * 100) : 0;
    return { present, absent, leave, inProg, invalid, total, pct, todayStatus };
  })() : null;

  // --- STUDENT VIEW ---
  if (isStudent) {
    return (
      <div className="space-y-6 max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pb-12">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-extrabold text-slate-900 dark:text-white">My Attendance</h1>
            <p className="text-slate-500 dark:text-slate-400 text-sm mt-1 font-medium">Track your daily attendance across batches</p>
          </div>
          <div className="flex items-center gap-3">
            <div className="px-3.5 py-2 bg-indigo-50/80 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 rounded-xl text-xs font-bold border border-indigo-200 dark:border-indigo-800/60 flex items-center gap-1.5 whitespace-nowrap shadow-xs">
              <span>Scope:</span>
              <span className="text-slate-800 dark:text-white font-extrabold">{batchesList.find(b => b._id === activeBatchId)?.batchName || 'Active Batch'}</span>
            </div>
            <button
              onClick={fetchAttendanceData}
              disabled={loading}
              className="p-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors shadow-sm cursor-pointer"
              title="Refresh"
            >
              <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
            </button>
          </div>
        </div>

        {loading && activeBatchId ? (
          <SkeletonLoader type="table" />
        ) : fetchError ? (
          <div className="p-8 text-center space-y-3 bg-white dark:bg-slate-800 rounded-2xl border border-rose-200 dark:border-rose-800/50">
            <p className="text-sm font-bold text-rose-500">Unable to load attendance data right now.</p>
            <button onClick={() => fetchAttendanceData(0)} className="px-4 py-2 bg-indigo-600 text-white text-xs font-bold rounded-xl cursor-pointer">
              Retry Now
            </button>
          </div>
        ) : students.length === 0 ? (
          <div className="p-12 text-center text-slate-500 font-medium bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700">No attendance data found for this batch.</div>
        ) : (
          <>
            {/* Stats Hero Card */}
            <div className="bg-gradient-to-br from-violet-500 to-purple-700 rounded-3xl p-6 md:p-8 text-white relative overflow-hidden border-t border-white/30 shadow-xl shadow-purple-500/20">
              <div className="absolute top-0 right-0 w-48 h-48 bg-white/10 rounded-full blur-3xl -mr-16 -mt-16 pointer-events-none"></div>
              <div className="absolute bottom-0 left-0 w-32 h-32 bg-black/10 rounded-full blur-2xl -ml-10 -mb-10 pointer-events-none"></div>

              <div className="relative z-10 flex flex-col md:flex-row items-center gap-8">
                {/* Circular Progress */}
                <div className="flex flex-col items-center gap-2 shrink-0">
                  <div className="relative w-36 h-36">
                    <svg viewBox="0 0 36 36" className="w-full h-full -rotate-90">
                      <circle cx="18" cy="18" r="15.915" fill="none" stroke="rgba(255,255,255,0.15)" strokeWidth="2.5" />
                      <circle cx="18" cy="18" r="15.915" fill="none" stroke="white" strokeWidth="2.5" strokeDasharray={`${studentStats?.pct || 0} ${100 - (studentStats?.pct || 0)}`} strokeLinecap="round" className="transition-all duration-1000" style={{ filter: 'drop-shadow(0 0 8px rgba(255,255,255,0.5))' }} />
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center">
                      <span className="text-4xl font-black text-white leading-none drop-shadow-lg">{studentStats?.pct || 0}%</span>
                      <span className="text-[10px] font-bold text-purple-200 uppercase tracking-widest mt-1">Overall</span>
                    </div>
                  </div>
                  <p className="text-xs font-semibold text-purple-200">{studentStats?.total || 0} Total Days Tracked</p>
                </div>

                {/* Stat Cards */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 flex-1 w-full">
                  <div className="bg-white/15 backdrop-blur-sm rounded-2xl p-4 text-center border border-white/20 hover:bg-white/20 transition-colors">
                    <div className="w-9 h-9 mx-auto rounded-xl bg-emerald-500 flex items-center justify-center mb-2 shadow-lg shadow-emerald-500/30">
                      <Check size={16} className="text-white" strokeWidth={3} />
                    </div>
                    <p className="text-2xl font-black leading-none">{studentStats?.present || 0}</p>
                    <p className="text-[10px] font-bold text-emerald-200 uppercase tracking-wider mt-1">Present</p>
                  </div>
                  <div className="bg-white/15 backdrop-blur-sm rounded-2xl p-4 text-center border border-white/20 hover:bg-white/20 transition-colors">
                    <div className="w-9 h-9 mx-auto rounded-xl bg-rose-500 flex items-center justify-center mb-2 shadow-lg shadow-rose-500/30">
                      <X size={16} className="text-white" strokeWidth={3} />
                    </div>
                    <p className="text-2xl font-black leading-none">{studentStats?.absent || 0}</p>
                    <p className="text-[10px] font-bold text-rose-200 uppercase tracking-wider mt-1">Absent</p>
                  </div>
                  <div className="bg-white/15 backdrop-blur-sm rounded-2xl p-4 text-center border border-white/20 hover:bg-white/20 transition-colors">
                    <div className="w-9 h-9 mx-auto rounded-xl bg-indigo-500 flex items-center justify-center mb-2 shadow-lg shadow-indigo-500/30">
                      <Calendar size={16} className="text-white" strokeWidth={3} />
                    </div>
                    <p className="text-2xl font-black leading-none">{studentStats?.leave || 0}</p>
                    <p className="text-[10px] font-bold text-indigo-200 uppercase tracking-wider mt-1">Leave</p>
                  </div>
                  <div className="bg-white/15 backdrop-blur-sm rounded-2xl p-4 text-center border border-white/20 hover:bg-white/20 transition-colors">
                    <div className="w-9 h-9 mx-auto rounded-xl bg-amber-400 flex items-center justify-center mb-2 shadow-lg shadow-amber-400/30">
                      <AlertTriangle size={16} className="text-white" strokeWidth={3} />
                    </div>
                    <p className="text-2xl font-black leading-none">{studentStats?.invalid || 0}</p>
                    <p className="text-[10px] font-bold text-amber-200 uppercase tracking-wider mt-1">Invalid</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Date Cards Grid */}
            <div>
              <h2 className="text-lg font-bold text-slate-800 dark:text-white mb-4">Day-by-Day Attendance</h2>
              {uniqueAttendanceDates.length === 0 ? (
                <div className="p-8 text-center text-slate-500 font-medium bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 border-dashed">No attendance logs found for this batch.</div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-7 gap-3">
                  {uniqueAttendanceDates.map(date => {
                    const detail = getDayWorkloadDetail(students[0]._id, date);
                    const status = detail.status;
                    let bgColor = 'bg-rose-500/10 border-rose-500/30';
                    let iconBg = 'bg-rose-500';
                    let Icon = X;
                    let label = 'Absent';
                    let textColor = 'text-rose-600 dark:text-rose-400';

                    if (status === 'Present') {
                      bgColor = 'bg-emerald-500/10 border-emerald-500/30';
                      iconBg = 'bg-emerald-500';
                      Icon = Check;
                      label = 'Present';
                      textColor = 'text-emerald-600 dark:text-emerald-400';
                    } else if (status === 'Leave') {
                      bgColor = 'bg-indigo-500/10 border-indigo-500/30';
                      iconBg = 'bg-indigo-500';
                      Icon = Calendar;
                      label = 'Leave';
                      textColor = 'text-indigo-600 dark:text-indigo-400';
                    } else if (status === 'Invalid') {
                      bgColor = 'bg-amber-400/10 border-amber-400/30';
                      iconBg = 'bg-amber-400';
                      Icon = AlertTriangle;
                      label = 'Invalid';
                      textColor = 'text-amber-600 dark:text-amber-400';
                    } else if (status === 'In Progress') {
                      bgColor = 'bg-blue-500/10 border-blue-500/30';
                      iconBg = 'bg-blue-500';
                      Icon = RefreshCw;
                      label = 'In Progress';
                      textColor = 'text-blue-600 dark:text-blue-400';
                    }

                    const d = new Date(date);
                    const dayName = d.toLocaleDateString('en-US', { weekday: 'short' });
                    const dayNum = d.getDate();
                    const month = d.toLocaleDateString('en-US', { month: 'short' });

                    return (
                      <div key={date} className={`${bgColor} border rounded-2xl p-4 flex flex-col items-center gap-2 hover:scale-[1.03] transition-all`}>
                        <p className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">{dayName}</p>
                        <p className="text-xl font-black text-slate-800 dark:text-white leading-none">{dayNum}</p>
                        <p className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 uppercase">{month}</p>
                        <div className={`w-8 h-8 rounded-lg ${iconBg} flex items-center justify-center shadow-md mt-1`}>
                          {status === 'In Progress' ? (
                            <Icon size={14} className="text-white animate-spin" />
                          ) : (
                            <Icon size={14} className="text-white" strokeWidth={3} />
                          )}
                        </div>
                        <p className={`text-[10px] font-bold ${textColor} uppercase tracking-wider`}>{label}</p>
                        {detail.manualOverride && status === 'Present' && (
                          <span className="text-[9px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                            Mentor Approved
                          </span>
                        )}
                        <div className="w-full space-y-1 pt-1 border-t border-slate-200/50 dark:border-slate-700/50 text-[10px] font-semibold">
                          {detail.onsiteAllocated && (
                            <div className={`flex items-center justify-between ${detail.onsiteMet ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                              <span>OS: {formatShortDuration(detail.onsiteSeconds)}/{detail.onsiteMinHours}h</span>
                              {detail.onsiteMet ? <Check size={10} strokeWidth={3} /> : <X size={10} strokeWidth={3} />}
                            </div>
                          )}
                          {detail.wfhAllocated && (
                            <div className={`flex items-center justify-between ${detail.wfhMet ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                              <span>WFH: {formatShortDuration(detail.wfhSeconds)}/{detail.wfhMinHours}h</span>
                              {detail.wfhMet ? <Check size={10} strokeWidth={3} /> : <X size={10} strokeWidth={3} />}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    );
  }

  // --- ADMIN VIEW (original table) ---
  return (
    <div className="space-y-6 max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8">
      {/* Header & Legend */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-slate-900 dark:text-white">Batch Attendance Tracker</h1>
          
          <div className="mt-3 flex flex-wrap items-center gap-5 text-sm font-medium text-slate-600 dark:text-slate-300">
             <div className="flex items-center gap-2">
               <div className="w-5 h-5 bg-emerald-500 rounded flex items-center justify-center shadow-sm"><Check size={12} className="text-white" strokeWidth={3} /></div> Present
             </div>
             <div className="flex items-center gap-2">
               <div className="w-5 h-5 bg-indigo-500 rounded flex items-center justify-center shadow-sm"><Calendar size={12} className="text-white" strokeWidth={3} /></div> Approved Leave
             </div>
             <div className="flex items-center gap-2">
               <div className="w-5 h-5 bg-blue-500 rounded flex items-center justify-center shadow-sm"><RefreshCw size={12} className="text-white animate-spin" strokeWidth={3} /></div> In Progress
             </div>
             <div className="flex items-center gap-2">
               <div className="w-5 h-5 bg-amber-400 rounded flex items-center justify-center shadow-sm"><AlertTriangle size={12} className="text-white" strokeWidth={3} /></div> Invalid (&gt;10h)
             </div>
             <div className="flex items-center gap-2">
               <div className="w-5 h-5 bg-rose-500 rounded flex items-center justify-center shadow-sm"><X size={12} className="text-white" strokeWidth={3} /></div> Absent
             </div>
          </div>
        </div>
      </div>

      {/* Advanced Filter Bar */}
      <div className="bg-white dark:bg-slate-800 p-2.5 rounded-xl shadow-sm border border-slate-200 dark:border-slate-700/50 flex flex-nowrap items-center justify-between gap-3 text-sm">
        
        {/* Scrollable Left Side (Inputs) */}
        <div className="flex flex-nowrap items-center gap-3 overflow-x-auto custom-scrollbar flex-1 pb-1 -mb-1">
          {/* Search Inputs */}
          <div className="flex-none flex items-center gap-3">
            <input 
              type="text" 
              placeholder="Search student name..." 
              value={filterName}
              onChange={(e) => setFilterName(e.target.value)}
              className="input-field w-[180px] py-1.5 px-3 text-sm bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700"
            />
            <input 
              type="text" 
              placeholder="Search roll number..." 
              value={filterRoll}
              onChange={(e) => setFilterRoll(e.target.value)}
              className="input-field w-[140px] py-1.5 px-3 text-sm bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700"
            />
          </div>

          <div className="w-px h-6 bg-slate-200 dark:bg-slate-700 flex-none hidden lg:block"></div>

          {/* Status Filter & Absentee Quick Filter */}
          <div className="flex-none flex items-center gap-2">
            {clusters.length > 0 && (
              <select
                value={filterCluster}
                onChange={(e) => setFilterCluster(e.target.value)}
                className="px-3 py-1.5 text-xs font-bold rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer"
                title="Filter by Cluster"
              >
                <option value="all">All Clusters</option>
                {clusters.map(c => (
                  <option key={c._id} value={c._id}>{c.name}</option>
                ))}
                <option value="unassigned">Unassigned</option>
              </select>
            )}
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="px-3 py-1.5 text-xs font-bold rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer"
            >
              <option value="all">All Statuses ({statusCounts.total})</option>
              <option value="Absent">Absent Only ({statusCounts.absent})</option>
              <option value="Present">Present Only ({statusCounts.present})</option>
              <option value="In Progress">In Progress ({statusCounts.inProgress})</option>
              <option value="Leave">Approved Leave ({statusCounts.leave})</option>
            </select>

            {/* Quick 1-Click Absent Toggle Pill */}
            <button
              type="button"
              onClick={() => setFilterStatus(prev => prev === 'Absent' ? 'all' : 'Absent')}
              className={`px-3 py-1.5 text-xs font-extrabold rounded-lg flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                filterStatus === 'Absent'
                  ? 'bg-rose-500 text-white shadow-xs'
                  : 'bg-rose-50 dark:bg-rose-950/30 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-900/40 hover:bg-rose-100'
              }`}
              title="Show only absent students"
            >
              <XCircle size={13} />
              <span>Absentees ({statusCounts.absent})</span>
            </button>

            {/* Sort Dropdown */}
            <select
              value={sortConfig.key}
              onChange={(e) => setSortConfig({ key: e.target.value, direction: 'asc' })}
              className="px-3 py-1.5 text-xs font-bold rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer"
            >
              <option value="name">Sort: Name (A-Z)</option>
              <option value="absent-first">Sort: Absent First</option>
              <option value="present-first">Sort: Present First</option>
              <option value="rollNumber">Sort: Roll Number</option>
              <option value="overallPercentage">Sort: Overall %</option>
            </select>

            {/* If multiple dates, date selector for filter target */}
            {uniqueAttendanceDates.length > 1 && (
              <select
                value={targetDateForFilter}
                onChange={(e) => setFilterDate(e.target.value)}
                className="px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer"
                title="Select date for status evaluation"
              >
                {uniqueAttendanceDates.map(d => (
                  <option key={d} value={d}>
                    Date: {new Date(d).toLocaleDateString('en-GB')}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="w-px h-6 bg-slate-200 dark:bg-slate-700 flex-none hidden lg:block"></div>

          {/* Active Batch Badge */}
          <div className="flex flex-nowrap items-center gap-2.5 flex-none">
            <div className="px-3 py-1.5 bg-indigo-50/80 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 rounded-lg text-xs font-bold border border-indigo-200 dark:border-indigo-800/60 flex items-center gap-1.5 whitespace-nowrap">
              <span>Scope:</span>
              <span className="text-slate-800 dark:text-white font-extrabold">{batchesList.find(b => b._id === activeBatchId)?.batchName || 'Active Batch'}</span>
            </div>
          </div>
        </div>

        {/* Fixed Right Side (Buttons) */}
        <div className="flex items-center gap-2.5 flex-none border-l border-slate-200 dark:border-slate-700 pl-3">
          <button
            onClick={fetchAttendanceData}
            disabled={loading}
            className="px-3 py-1.5 flex items-center gap-1.5 font-medium text-sm text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800 rounded-lg hover:bg-slate-100 transition-colors border border-slate-200 dark:border-slate-700 whitespace-nowrap cursor-pointer"
            title="Refresh Data"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh
          </button>

          <button 
            onClick={clearAllFilters}
            className="px-3 py-1.5 flex items-center gap-1.5 font-medium text-sm text-rose-600 bg-rose-50 dark:bg-rose-900/20 rounded-lg hover:bg-rose-100 transition-colors border border-rose-100 dark:border-rose-800/50 whitespace-nowrap"
            title="Reset All Filters"
          >
            <XCircle size={14} /> Reset
          </button>
        </div>
      </div>

      {/* Tracker Table */}
      <div className="glass-panel p-0 overflow-hidden border border-slate-200 dark:border-slate-700/50 rounded-xl relative shadow-sm">
        {loading && activeBatchId ? (
          <SkeletonLoader type="table" />
        ) : fetchError ? (
          <div className="p-8 text-center space-y-3 bg-white dark:bg-slate-800 rounded-2xl border border-rose-200 dark:border-rose-800/50">
            <p className="text-sm font-bold text-rose-500">Unable to load attendance data right now.</p>
            <button onClick={() => fetchAttendanceData(0)} className="px-4 py-2 bg-indigo-600 text-white text-xs font-bold rounded-xl cursor-pointer">
              Retry Now
            </button>
          </div>
        ) : students.length === 0 ? (
          <div className="p-12 text-center text-slate-500 font-medium">No students found in this batch.</div>
        ) : (
          <div className="overflow-x-auto overflow-y-auto max-h-[65vh] custom-scrollbar">
            <table className="w-full text-sm text-left border-collapse">
              <thead className="text-xs uppercase bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 sticky top-0 z-50">
                <tr>
                  <th scope="col" className="px-4 py-4 border-b border-r dark:border-slate-700 sticky left-0 bg-slate-100 dark:bg-slate-800 z-50 min-w-[60px] text-center shadow-[2px_0_5px_-2px_rgba(0,0,0,0.1)]">
                    S.No
                  </th>
                  <th 
                    scope="col" 
                    className="px-6 py-4 border-b border-r dark:border-slate-700 sticky left-[60px] bg-slate-100 dark:bg-slate-800 z-50 min-w-[200px] shadow-[2px_0_5px_-2px_rgba(0,0,0,0.1)] cursor-pointer hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors group select-none"
                    onClick={() => handleSort('name')}
                  >
                    <div className="flex items-center justify-between">
                      Student Name
                      {renderSortIcon('name')}
                    </div>
                  </th>
                  <th 
                    scope="col" 
                    className="px-6 py-4 border-b border-r dark:border-slate-700 sticky left-[260px] bg-slate-100 dark:bg-slate-800 z-50 min-w-[150px] shadow-[2px_0_5px_-2px_rgba(0,0,0,0.1)] cursor-pointer hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors group select-none"
                    onClick={() => handleSort('rollNumber')}
                  >
                    <div className="flex items-center justify-between">
                      Roll Number
                      {renderSortIcon('rollNumber')}
                    </div>
                  </th>
                  {uniqueAttendanceDates.map(date => {
                    const dateMeta = dateTargetsMap[date];
                    const daySummary = dateOverallSummaryMap[date];
                    return (
                      <th 
                        key={date} 
                        className="px-3 py-3 border-b border-r dark:border-slate-700 text-center font-bold min-w-[180px] bg-indigo-50 dark:bg-indigo-900/20 text-indigo-800 dark:text-indigo-300 cursor-pointer hover:bg-indigo-100 dark:hover:bg-indigo-900/40 transition-colors group select-none"
                        onClick={() => handleSort(date)}
                        title={`Sort by ${new Date(date).toLocaleDateString('en-GB')} status (Absent First)`}
                      >
                        <div className="flex flex-col items-center gap-1">
                          <div className="flex items-center justify-center gap-1.5 text-xs font-black">
                            <span>{new Date(date).toLocaleDateString('en-GB')}</span>
                            {renderSortIcon(date)}
                          </div>
                          {dateMeta && (
                            <div className="text-[10px] font-bold flex items-center gap-1 flex-wrap justify-center">
                              {dateMeta.onsiteAllocated && (
                                <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                                  OS &ge;{dateMeta.onsiteMinHours}h
                                </span>
                              )}
                              {dateMeta.wfhAllocated && (
                                <span className="px-1.5 py-0.5 rounded bg-blue-500/15 text-blue-700 dark:text-blue-300">
                                  WFH &ge;{dateMeta.wfhMinHours}h
                                </span>
                              )}
                            </div>
                          )}
                          {daySummary && (
                            <div className="text-[10px] font-extrabold text-indigo-700 dark:text-indigo-300 bg-white/80 dark:bg-slate-800/80 px-2 py-0.5 rounded-full border border-indigo-200/70 dark:border-indigo-700/60">
                              {daySummary.present}/{daySummary.total} Present ({daySummary.pct}%)
                            </div>
                          )}
                        </div>
                      </th>
                    );
                  })}
                  {uniqueAttendanceDates.length === 0 && <th className="px-4 py-4 border-b border-slate-200 dark:border-slate-700">No Logs Found</th>}
                  
                  {/* OVERALL % HEADER */}
                  <th 
                    scope="col" 
                    className="px-6 py-4 border-b border-l dark:border-slate-700 text-center min-w-[130px] bg-indigo-100 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 font-bold sticky right-0 z-50 shadow-[-2px_0_5px_-2px_rgba(0,0,0,0.1)] cursor-pointer hover:bg-indigo-200 dark:hover:bg-indigo-900 transition-colors group select-none"
                    onClick={() => handleSort('overallPercentage')}
                  >
                    <div className="flex items-center justify-center gap-1.5">
                      Overall %
                      {renderSortIcon('overallPercentage')}
                    </div>
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredAndSortedStudents.length === 0 ? (
                  <tr>
                    <td colSpan={uniqueAttendanceDates.length === 0 ? 5 : 4 + uniqueAttendanceDates.length} className="px-6 py-8 text-center text-slate-500 bg-white dark:bg-slate-900 font-medium">
                      No students match the current search.
                    </td>
                  </tr>
                ) : (
                  filteredAndSortedStudents.map((student, idx) => {
                    const rowBgClass = idx % 2 === 0 ? 'bg-white dark:bg-slate-900' : 'bg-slate-50 dark:bg-slate-800';
                    
                    return (
                      <tr key={student._id} className={`group ${rowBgClass} hover:bg-indigo-50 dark:hover:bg-indigo-900/30 transition-colors`}>
                        <td className={`px-4 py-3 border-b border-r dark:border-slate-700 font-bold text-center text-slate-500 dark:text-slate-400 sticky left-0 z-40 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.1)] ${rowBgClass} group-hover:bg-indigo-50 dark:group-hover:bg-indigo-900/30 transition-colors`}>
                          {idx + 1}
                        </td>
                        <td className={`px-6 py-3 border-b border-r dark:border-slate-700 font-medium text-slate-900 dark:text-white sticky left-[60px] z-40 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.1)] ${rowBgClass} group-hover:bg-indigo-50 dark:group-hover:bg-indigo-900/30 transition-colors`}>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span>{student.name}</span>
                            {student.clusterName && (
                              <ClusterBadge name={student.clusterName} color={student.clusterColor} />
                            )}
                          </div>
                        </td>
                        <td className={`px-6 py-3 border-b border-r dark:border-slate-700 text-slate-600 dark:text-slate-400 sticky left-[260px] z-40 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.1)] ${rowBgClass} group-hover:bg-indigo-50 dark:group-hover:bg-indigo-900/30 transition-colors`}>
                          {student.rollNumber}
                        </td>
                        {uniqueAttendanceDates.map(date => {
                          const detail = getDayWorkloadDetail(student._id, date);
                          const status = detail.status;
                          let Icon = X;

                          if (status === 'Present') {
                            Icon = Check;
                          } else if (status === 'Leave') {
                            Icon = Calendar;
                          } else if (status === 'Invalid') {
                            Icon = AlertTriangle;
                          } else if (status === 'In Progress') {
                            Icon = RefreshCw;
                          }

                          const statusBadgeClass = status === 'Present'
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                            : status === 'Leave'
                              ? 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30'
                              : status === 'Invalid'
                                ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30'
                                : status === 'In Progress'
                                  ? 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30'
                                  : 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30';

                          return (
                            <td key={date} className="px-2.5 py-2.5 border-b border-r dark:border-slate-700 text-left align-middle">
                              <div className="flex flex-col gap-1.5 min-w-[160px]">
                                {/* Top: Overall Day Attendance + Both Met Badge */}
                                <div className="flex items-center justify-between gap-1">
                                  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wide border ${statusBadgeClass}`}>
                                    {status === 'In Progress' ? <Icon size={10} className="animate-spin" /> : <Icon size={10} strokeWidth={3} />}
                                    <span>{status === 'Leave' ? 'Approved Leave' : status}</span>
                                  </span>

                                  {detail.onsiteAllocated && detail.wfhAllocated && (
                                    <span className={`text-[9px] font-extrabold px-1.5 py-0.5 rounded ${
                                      detail.bothMet
                                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                        : 'bg-slate-200/80 dark:bg-slate-700/80 text-slate-600 dark:text-slate-300'
                                    }`}>
                                      {detail.bothMet ? 'Both Met' : 'Incomplete'}
                                    </span>
                                  )}
                                </div>

                                {/* Detailed On-Site & WFH Workload Breakdown */}
                                <div className="space-y-1 text-[10px] font-semibold">
                                  {detail.onsiteAllocated && (
                                    <div className={`flex items-center justify-between gap-2 px-1.5 py-0.5 rounded ${
                                      detail.onsiteMet
                                        ? 'bg-emerald-50/80 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                                        : 'bg-rose-50/80 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300'
                                    }`}>
                                      <span>OS: {formatShortDuration(detail.onsiteSeconds)} / {detail.onsiteMinHours}h</span>
                                      {detail.onsiteMet ? <Check size={11} strokeWidth={3} /> : <X size={11} strokeWidth={3} />}
                                    </div>
                                  )}
                                  {detail.wfhAllocated && (
                                    <div className={`flex items-center justify-between gap-2 px-1.5 py-0.5 rounded ${
                                      detail.wfhMet
                                        ? 'bg-emerald-50/80 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                                        : 'bg-rose-50/80 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300'
                                    }`}>
                                      <span>WFH: {formatShortDuration(detail.wfhSeconds)} / {detail.wfhMinHours}h</span>
                                      {detail.wfhMet ? <Check size={11} strokeWidth={3} /> : <X size={11} strokeWidth={3} />}
                                    </div>
                                  )}
                                </div>
                              </div>
                            </td>
                          );
                        })}
                        {uniqueAttendanceDates.length === 0 && <td className="px-4 py-3 border-b border-slate-200 dark:border-slate-700 text-slate-500"></td>}
                        
                        {/* OVERALL % CELL */}
                        <td className={`px-6 py-3 border-b border-l dark:border-slate-700 text-center font-bold text-slate-800 dark:text-slate-200 sticky right-0 z-40 shadow-[-2px_0_5px_-2px_rgba(0,0,0,0.1)] ${rowBgClass} group-hover:bg-indigo-50 dark:group-hover:bg-indigo-900/30 transition-colors`}>
                          {getAttendanceOverallPercentage(student._id)}%
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default AttendanceTracker;
