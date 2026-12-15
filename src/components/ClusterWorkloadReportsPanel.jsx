import { useState, useEffect, useCallback, useMemo } from 'react';
import axios from 'axios';
import Swal from 'sweetalert2';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend
} from 'recharts';
import {
  Layers,
  Users,
  CheckCircle2,
  Sun,
  Sparkles,
  Home,
  Search,
  RefreshCw,
  TrendingUp,
  TrendingDown,
  Minus,
  Loader2,
  ShieldCheck
} from 'lucide-react';
import ClusterBadge from './ClusterBadge';

const getISTDateStr = (date = new Date()) => {
  const istTime = new Date(date.toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));
  const y = istTime.getFullYear();
  const m = String(istTime.getMonth() + 1).padStart(2, '0');
  const d = String(istTime.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const getPresetRange = (daysBack) => {
  const end = getISTDateStr();
  const start = getISTDateStr(new Date(new Date(`${end}T00:00:00+05:30`).getTime() - daysBack * 24 * 60 * 60 * 1000));
  return { startDate: start, endDate: end };
};

const ClusterWorkloadReportsPanel = ({ initialBatchId = 'all', isAdmin = false }) => {
  const initialRange = useMemo(() => getPresetRange(27), []);
  const [batchId, setBatchId] = useState(initialBatchId || 'all');
  const [clusterFilter, setClusterFilter] = useState('all');
  const [startDate, setStartDate] = useState(initialRange.startDate);
  const [endDate, setEndDate] = useState(initialRange.endDate);
  const [searchTerm, setSearchTerm] = useState('');

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [reportData, setReportData] = useState(null);

  const fetchAnalytics = useCallback(async (isBg = false) => {
    try {
      if (isBg) setRefreshing(true);
      else setLoading(true);
      const { data } = await axios.get('/reports/cluster-analytics', {
        params: {
          batchId,
          clusterFilter,
          startDate,
          endDate
        }
      });
      setReportData(data);
    } catch (err) {
      Swal.fire('Analytics Error', err.response?.data?.message || 'Failed to load cluster workload analytics.', 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [batchId, clusterFilter, startDate, endDate]);

  useEffect(() => {
    fetchAnalytics(false);
  }, [fetchAnalytics]);

  const applyPreset = (daysBack) => {
    const p = getPresetRange(daysBack);
    setStartDate(p.startDate);
    setEndDate(p.endDate);
  };

  const filteredStudents = useMemo(() => {
    const list = Array.isArray(reportData?.mentorReports?.studentReports)
      ? reportData.mentorReports.studentReports
      : [];
    const q = searchTerm.trim().toLowerCase();
    if (!q) return list;
    return list.filter(s =>
      String(s.name || '').toLowerCase().includes(q) ||
      String(s.rollNumber || '').toLowerCase().includes(q) ||
      String(s.email || '').toLowerCase().includes(q)
    );
  }, [reportData, searchTerm]);

  if (loading && !reportData) {
    return (
      <div className="p-12 flex items-center justify-center gap-2 text-xs font-bold text-slate-500">
        <Loader2 size={20} className="animate-spin text-indigo-500" />
        Computing cluster workload analytics &amp; fair completion metrics...
      </div>
    );
  }

  const adminRep = reportData?.adminReports || {};
  const dist = adminRep.clusterDistribution || {};
  const pctDist = adminRep.workloadPercentDistribution || {};
  const compByCluster = adminRep.completionByCluster || {};
  const part = adminRep.participationMetrics || {};
  const weeklyChartData = Array.isArray(adminRep.weeklyWorkloadAllocation) ? adminRep.weeklyWorkloadAllocation : [];
  const batchesList = Array.isArray(reportData?.batches) ? reportData.batches : [];

  const clusterComparisonChart = [
    {
      name: 'Cluster A (Structured)',
      'Normalized Completion %': compByCluster.clusterA?.avgApprovedCompletionPct || 0,
      'Avg Assessment %': compByCluster.clusterA?.avgAssessmentPct || 0
    },
    {
      name: 'Cluster B (Flexible)',
      'Normalized Completion %': compByCluster.clusterB?.avgApprovedCompletionPct || 0,
      'Avg Assessment %': compByCluster.clusterB?.avgAssessmentPct || 0
    }
  ];

  return (
    <div className="space-y-6">
      {/* Filter Controls */}
      <div className="glass-panel p-4 rounded-3xl border border-slate-200 dark:border-slate-700 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end text-xs">
          <div className="lg:col-span-3 space-y-1">
            <label className="text-[10px] font-black uppercase tracking-wider text-slate-400">Batch Scope</label>
            <select
              value={batchId}
              onChange={(e) => setBatchId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-bold cursor-pointer"
            >
              <option value="all">All Accessible Batches ({batchesList.length})</option>
              {batchesList.map(b => (
                <option key={b._id} value={b._id}>{b.batchName}</option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2 space-y-1">
            <label className="text-[10px] font-black uppercase tracking-wider text-slate-400">Cluster Filter</label>
            <select
              value={clusterFilter}
              onChange={(e) => setClusterFilter(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-bold cursor-pointer"
            >
              <option value="all">All Clusters</option>
              <option value="A">Cluster A (Structured)</option>
              <option value="B">Cluster B (Flexible)</option>
              <option value="unassigned">Unassigned</option>
            </select>
          </div>

          <div className="lg:col-span-2 space-y-1">
            <label className="text-[10px] font-black uppercase tracking-wider text-slate-400">Start Date (IST)</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-bold"
            />
          </div>

          <div className="lg:col-span-2 space-y-1">
            <label className="text-[10px] font-black uppercase tracking-wider text-slate-400">End Date (IST)</label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-bold"
            />
          </div>

          <div className="lg:col-span-3 flex flex-wrap items-center gap-1.5">
            <button type="button" onClick={() => applyPreset(6)} className="px-2.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 font-bold text-[11px] cursor-pointer">
              7D
            </button>
            <button type="button" onClick={() => applyPreset(13)} className="px-2.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 font-bold text-[11px] cursor-pointer">
              14D
            </button>
            <button type="button" onClick={() => applyPreset(27)} className="px-2.5 py-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-black text-[11px] cursor-pointer">
              28D
            </button>
            <button
              type="button"
              onClick={() => fetchAnalytics(true)}
              disabled={refreshing}
              className="ml-auto inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-600 text-white font-bold text-[11px] cursor-pointer"
            >
              <RefreshCw size={13} className={refreshing ? 'animate-spin' : ''} /> Refresh
            </button>
          </div>
        </div>

        {/* Fair Normalized Evaluation Banner */}
        <div className="p-2.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-900/50 text-[11px] text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
          <ShieldCheck size={15} className="text-emerald-600 shrink-0" />
          <span>
            <strong>Fair Normalized Workload Evaluation:</strong> Completion % is measured strictly against each student&apos;s approved workload target (e.g., 18/20 in Cluster A = 90% and 9/10 in Cluster B @ 50% = 90%). Raw Cluster A vs Cluster B counts are never treated as unequal deficits.
          </span>
        </div>
      </div>

      {/* Admin Analytics Cards */}
      <div className="space-y-4">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-xs font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
            <Layers size={14} className="text-indigo-500" />
            {isAdmin ? 'Admin Cluster Distribution & Category Participation' : 'Batch Cluster Distribution & Participation Overview'}
          </h2>
          <span className="text-[11px] text-slate-400">
            Range: {reportData?.dateRange?.startDateStr} → {reportData?.dateRange?.endDateStr}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          {/* Cluster Distribution */}
          <div className="glass-panel p-4 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-2">
            <div className="text-[10px] font-black uppercase text-slate-400 flex items-center gap-1">
              <Users size={12} className="text-indigo-500" /> Cluster Student Distribution ({dist.totalStudents || 0})
            </div>
            <div className="grid grid-cols-3 gap-2 text-center pt-1">
              <div className="p-2 rounded-xl bg-indigo-500/10">
                <div className="text-lg font-black text-indigo-600 dark:text-indigo-400">{dist.clusterA || 0}</div>
                <div className="text-[10px] font-bold text-slate-500">Cluster A</div>
              </div>
              <div className="p-2 rounded-xl bg-emerald-500/10">
                <div className="text-lg font-black text-emerald-600 dark:text-emerald-400">{dist.clusterB || 0}</div>
                <div className="text-[10px] font-bold text-slate-500">Cluster B</div>
              </div>
              <div className="p-2 rounded-xl bg-slate-200/60 dark:bg-slate-800">
                <div className="text-lg font-black text-slate-600 dark:text-slate-300">{dist.unassigned || 0}</div>
                <div className="text-[10px] font-bold text-slate-500">Unassigned</div>
              </div>
            </div>
          </div>

          {/* Workload Percentage Distribution */}
          <div className="glass-panel p-4 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-2">
            <div className="text-[10px] font-black uppercase text-slate-400">Cluster B Workload % Distribution</div>
            <div className="grid grid-cols-4 gap-1.5 text-center pt-1">
              {[100, 75, 50, 25].map(pct => (
                <div key={pct} className="p-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700">
                  <div className="text-base font-black text-slate-900 dark:text-white">{pctDist[pct] || 0}</div>
                  <div className="text-[10px] font-bold text-slate-500">{pct}%</div>
                </div>
              ))}
            </div>
          </div>

          {/* Completion % by Cluster (Fair Normalized) */}
          <div className="glass-panel p-4 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-2">
            <div className="text-[10px] font-black uppercase text-slate-400 flex items-center gap-1">
              <CheckCircle2 size={12} className="text-emerald-500" /> Approved Completion % by Cluster
            </div>
            <div className="grid grid-cols-2 gap-2 pt-1">
              <div className="p-2 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30">
                <div className="text-lg font-black text-indigo-600 dark:text-indigo-400">
                  {compByCluster.clusterA?.avgApprovedCompletionPct || 0}%
                </div>
                <div className="text-[10px] text-slate-500">
                  Cluster A ({compByCluster.clusterA?.totalCompletedTasks || 0}/{compByCluster.clusterA?.totalAllocatedTasks || 0})
                </div>
              </div>
              <div className="p-2 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30">
                <div className="text-lg font-black text-emerald-600 dark:text-emerald-400">
                  {compByCluster.clusterB?.avgApprovedCompletionPct || 0}%
                </div>
                <div className="text-[10px] text-slate-500">
                  Cluster B ({compByCluster.clusterB?.totalCompletedTasks || 0}/{compByCluster.clusterB?.totalAllocatedTasks || 0})
                </div>
              </div>
            </div>
          </div>

          {/* Sunday, Festival & WFH Participation */}
          <div className="glass-panel p-4 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-2">
            <div className="text-[10px] font-black uppercase text-slate-400">Category Participation &amp; Completion</div>
            <div className="space-y-1.5 text-[11px] font-bold">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1 text-amber-600 dark:text-amber-400"><Sun size={11} /> Sunday</span>
                <span>{part.sunday?.completionRatePct || 0}% ({part.sunday?.completedTasks || 0}/{part.sunday?.allocatedTasks || 0}) &bull; {part.sunday?.eligibleStudents || 0} elig.</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1 text-purple-600 dark:text-purple-400"><Sparkles size={11} /> Festival</span>
                <span>{part.festival?.completionRatePct || 0}% ({part.festival?.completedTasks || 0}/{part.festival?.allocatedTasks || 0}) &bull; {part.festival?.eligibleStudents || 0} elig.</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1 text-sky-600 dark:text-sky-400"><Home size={11} /> Daily WFH</span>
                <span>{part.wfh?.completionRatePct || 0}% ({part.wfh?.completedTasks || 0}/{part.wfh?.allocatedTasks || 0}) &bull; {part.wfh?.eligibleStudents || 0} elig.</span>
              </div>
            </div>
          </div>
        </div>

        {/* Analytics Charts Row */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="glass-panel p-4 rounded-3xl border border-slate-200 dark:border-slate-700">
            <h3 className="text-xs font-black text-slate-800 dark:text-white mb-3">
              Weekly Workload Allocation (Cluster A Published vs Cluster B Personalized)
            </h3>
            <div className="h-56">
              {weeklyChartData.length === 0 ? (
                <div className="h-full flex items-center justify-center text-xs text-slate-400 font-bold">
                  No weekly workload publications or allocations recorded in this date range.
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={weeklyChartData}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                    <XAxis dataKey="weekStartDate" tick={{ fontSize: 10 }} />
                    <YAxis tick={{ fontSize: 10 }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Bar dataKey="clusterAPublishedTasks" name="Cluster A Published Tasks" fill="#6366f1" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="clusterBAllocatedAssignments" name="Cluster B Task Assignments" fill="#10b981" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          <div className="glass-panel p-4 rounded-3xl border border-slate-200 dark:border-slate-700">
            <h3 className="text-xs font-black text-slate-800 dark:text-white mb-3">
              Fair Normalized Completion % &amp; Assessment Avg by Cluster
            </h3>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={clusterComparisonChart}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Bar dataKey="Normalized Completion %" fill="#10b981" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="Avg Assessment %" fill="#8b5cf6" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>

      {/* Mentor Report: Student Performance Relative to Approved Workload */}
      <div className="glass-panel rounded-3xl border border-slate-200 dark:border-slate-700 overflow-hidden">
        <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div>
            <h2 className="text-sm font-black text-slate-900 dark:text-white">
              Mentor Student Workload Performance Report ({filteredStudents.length})
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Individual completion % calculated strictly relative to each student&apos;s approved cluster target &amp; exclusions.
            </p>
          </div>
          <div className="relative">
            <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search student or ID..."
              className="pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs w-56"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-700 text-[10px] font-black uppercase tracking-wider text-slate-500">
                <th className="py-3 px-3">Student Name &amp; ID</th>
                <th className="py-3 px-3">Cluster</th>
                <th className="py-3 px-3 text-center">Approved %</th>
                <th className="py-3 px-3 text-center">Allocated</th>
                <th className="py-3 px-3 text-center">Completed</th>
                <th className="py-3 px-3 text-center">Pending</th>
                <th className="py-3 px-3 text-center">Overdue</th>
                <th className="py-3 px-3 text-center">Workload Completion %</th>
                <th className="py-3 px-3 text-center">Assessment Scores</th>
                <th className="py-3 px-3">Weekly Performance Trend</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
              {filteredStudents.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-12 text-center text-slate-400">
                    No student workload records found for the selected batch &amp; date range.
                  </td>
                </tr>
              ) : (
                filteredStudents.map(row => (
                  <tr key={`${row.batchId}_${row.studentId}`} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                    <td className="py-3 px-3">
                      <div className="font-extrabold text-slate-900 dark:text-white">{row.name}</div>
                      <div className="text-[10px] text-slate-400">{row.rollNumber || row.studentId} &bull; {row.batchName}</div>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <ClusterBadge name={row.cluster?.name || 'Unassigned'} color={row.cluster?.tier === 'B' ? 'emerald' : 'indigo'} />
                    </td>
                    <td className="py-3 px-3 text-center">
                      <span className="px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 font-black text-[10px]">
                        {row.approvedPercent}%
                      </span>
                    </td>
                    <td className="py-3 px-3 text-center font-black text-slate-800 dark:text-white">{row.allocatedTasks}</td>
                    <td className="py-3 px-3 text-center font-black text-emerald-600">{row.completedTasks}</td>
                    <td className="py-3 px-3 text-center font-black text-amber-600">{row.pendingTasks}</td>
                    <td className="py-3 px-3 text-center font-black text-rose-600">{row.overdueTasks}</td>
                    <td className="py-3 px-3 text-center">
                      {row.approvedCompletionPct !== null ? (
                        <span className={`px-2.5 py-0.5 rounded-full font-black text-[11px] ${
                          row.approvedCompletionPct >= 80
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : row.approvedCompletionPct >= 50
                            ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                            : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                        }`}>
                          {row.approvedCompletionPct}%
                        </span>
                      ) : (
                        <span className="text-slate-400 text-[11px]">No target</span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-center">
                      <div className="font-black text-slate-900 dark:text-white">
                        {row.assessmentScores?.overallAssessmentPct !== null && row.assessmentScores?.overallAssessmentPct !== undefined
                          ? `${row.assessmentScores.overallAssessmentPct}%`
                          : '—'}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {row.assessmentScores?.taskMaxMarks > 0
                          ? `Tasks: ${row.assessmentScores.taskMarksObtained}/${row.assessmentScores.taskMaxMarks}`
                          : 'No grades'}
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex flex-wrap items-center gap-1">
                        {(row.weeklyPerformanceTrend || []).map(w => (
                          <span key={w.weekKey} className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-bold">
                            {w.weekLabel.slice(5)}: {w.approvedCompletionPct}%
                          </span>
                        ))}
                        {row.trendDirection === 'up' && (
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-black text-emerald-600">
                            <TrendingUp size={11} /> +{row.trendDeltaPct}%
                          </span>
                        )}
                        {row.trendDirection === 'down' && (
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-black text-rose-600">
                            <TrendingDown size={11} /> {row.trendDeltaPct}%
                          </span>
                        )}
                        {row.trendDirection === 'stable' && (row.weeklyPerformanceTrend || []).length >= 2 && (
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-slate-400">
                            <Minus size={11} /> 0%
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default ClusterWorkloadReportsPanel;
