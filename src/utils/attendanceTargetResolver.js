/**
 * Cluster-scoped attendance target resolution helpers for AttendanceTracker.
 * Prevents higher hour requirements from another cluster (e.g. Cluster A's 3h WFH)
 * from overriding a student's own cluster workload (e.g. Cluster B's 1h WFH).
 */

const normalizeClusterKey = (clusterId) => {
  if (!clusterId || clusterId === 'batch' || clusterId === 'unassigned') return 'batch';
  return String(clusterId);
};

export const buildDateTargetMaps = (attendanceData = []) => {
  const clusterDateTargetsMap = {};
  const dateTargetsMap = {};

  for (const r of attendanceData || []) {
    if (!r || !r.date) continue;
    const cKey = `${r.date}:${normalizeClusterKey(r.clusterId)}`;
    const rOnsiteAlloc = Boolean(r.onsiteAllocated || (r.onsiteSeconds || 0) > 0);
    const rWfhAlloc = Boolean(r.wfhAllocated || (r.wfhSeconds || 0) > 0);

    if (!clusterDateTargetsMap[cKey]) {
      clusterDateTargetsMap[cKey] = {
        onsiteMinHours: r.onsiteMinHours || 2,
        wfhMinHours: r.wfhMinHours || 3,
        onsiteAllocated: rOnsiteAlloc,
        wfhAllocated: rWfhAlloc
      };
    } else {
      if (rOnsiteAlloc) clusterDateTargetsMap[cKey].onsiteAllocated = true;
      if (rWfhAlloc) clusterDateTargetsMap[cKey].wfhAllocated = true;
      if (r.onsiteMinHours && !clusterDateTargetsMap[cKey].onsiteMinHours) {
        clusterDateTargetsMap[cKey].onsiteMinHours = r.onsiteMinHours;
      }
      if (r.wfhMinHours && !clusterDateTargetsMap[cKey].wfhMinHours) {
        clusterDateTargetsMap[cKey].wfhMinHours = r.wfhMinHours;
      }
    }

    if (!dateTargetsMap[r.date]) {
      dateTargetsMap[r.date] = {
        onsiteMinHours: r.onsiteMinHours || 2,
        wfhMinHours: r.wfhMinHours || 3,
        onsiteAllocated: rOnsiteAlloc,
        wfhAllocated: rWfhAlloc
      };
    } else {
      if (rOnsiteAlloc) dateTargetsMap[r.date].onsiteAllocated = true;
      if (rWfhAlloc) dateTargetsMap[r.date].wfhAllocated = true;
      if (r.onsiteMinHours && r.onsiteMinHours > dateTargetsMap[r.date].onsiteMinHours) {
        dateTargetsMap[r.date].onsiteMinHours = r.onsiteMinHours;
      }
      if (r.wfhMinHours && r.wfhMinHours > dateTargetsMap[r.date].wfhMinHours) {
        dateTargetsMap[r.date].wfhMinHours = r.wfhMinHours;
      }
    }
  }

  return { clusterDateTargetsMap, dateTargetsMap };
};

export const resolveDateMetaForCluster = ({ dateStr, clusterId, clusterDateTargetsMap = {}, dateTargetsMap = {} }) => {
  const cKey = `${dateStr}:${normalizeClusterKey(clusterId)}`;
  const batchKey = `${dateStr}:batch`;
  return (
    clusterDateTargetsMap[cKey] ||
    clusterDateTargetsMap[batchKey] ||
    dateTargetsMap[dateStr] ||
    { onsiteMinHours: 2, wfhMinHours: 3, onsiteAllocated: true, wfhAllocated: false }
  );
};

export const computeDayWorkloadDetail = ({
  record,
  studentClusterId = null,
  dateStr,
  clusterDateTargetsMap = {},
  dateTargetsMap = {}
}) => {
  const effectiveCluster = record?.clusterId || studentClusterId || 'batch';
  const dateMeta = resolveDateMetaForCluster({
    dateStr,
    clusterId: effectiveCluster,
    clusterDateTargetsMap,
    dateTargetsMap
  });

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

  const hasExplicitOnsiteFlag = record.onsiteAllocated !== undefined;
  const hasExplicitWfhFlag = record.wfhAllocated !== undefined;
  const onsiteAlloc = hasExplicitOnsiteFlag
    ? Boolean(record.onsiteAllocated || (record.onsiteSeconds || 0) > 0)
    : Boolean(dateMeta.onsiteAllocated || (record.onsiteSeconds || 0) > 0);
  const wfhAlloc = hasExplicitWfhFlag
    ? Boolean(record.wfhAllocated || (record.wfhSeconds || 0) > 0)
    : Boolean(dateMeta.wfhAllocated || (record.wfhSeconds || 0) > 0);

  // Respect the student's cluster record target instead of Math.max across other clusters
  const onsiteMin = Number(record.onsiteMinHours) || Number(dateMeta.onsiteMinHours) || 2;
  const wfhMin = Number(record.wfhMinHours) || Number(dateMeta.wfhMinHours) || 3;
  const onsiteSecs = record.onsiteSeconds || 0;
  const wfhSecs = record.wfhSeconds || 0;

  const effOnsiteAlloc = onsiteAlloc || (!wfhAlloc && record.accessType !== 'wfh');
  const effWfhAlloc = wfhAlloc || (!onsiteAlloc && record.accessType === 'wfh');

  const onsiteMet = !effOnsiteAlloc || onsiteSecs >= (onsiteMin * 3600);
  const wfhMet = !effWfhAlloc || wfhSecs >= (wfhMin * 3600);
  const bothMet = onsiteMet && wfhMet;

  let status;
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
