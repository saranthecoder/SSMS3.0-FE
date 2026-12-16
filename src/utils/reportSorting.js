const TEXT_SORT_KEYS = new Set(['student', 'batchType', 'status']);

/**
 * Compute next column sort config when a user clicks a column header.
 * Text columns default to ascending first; numeric/date columns default to descending first.
 */
export const getNextSortConfig = (currentConfig, key) => {
  if (!key) return { key: '', direction: 'asc' };
  if (currentConfig?.key === key) {
    return {
      key,
      direction: currentConfig.direction === 'asc' ? 'desc' : 'asc'
    };
  }
  return {
    key,
    direction: TEXT_SORT_KEYS.has(key) ? 'asc' : 'desc'
  };
};

const getStudentName = (r) =>
  String(r?.studentId?.name || r?.dataSnapshot?.student?.name || '').trim().toLowerCase();

const getReportSortValue = (r, key) => {
  const s = r?.dataSnapshot || {};
  switch (key) {
    case 'student':
      return `${getStudentName(r)}_${String(r?.studentId?.rollNumber || s.student?.rollNumber || '').toLowerCase()}`;
    case 'batchType':
      return `${String(r?.batchId?.batchName || s.batch?.batchName || '').toLowerCase()}_${String(r?.reportType || '').toLowerCase()}_${String(r?.version || 0).padStart(4, '0')}`;
    case 'period':
      return `${String(r?.endDate || '')}_${String(r?.startDate || '')}_${String(r?.version || 0).padStart(4, '0')}`;
    case 'attendance':
      return Number(s.attendance?.attendancePercentage ?? 0);
    case 'tasks': {
      const assigned = Number(s.tasks?.assigned ?? 0);
      const completed = Number(s.tasks?.completed ?? 0);
      const pct = s.tasks?.completionPercentage !== undefined
        ? Number(s.tasks.completionPercentage)
        : (assigned > 0 ? (completed / assigned) * 100 : 0);
      return [pct, completed];
    }
    case 'grade':
      return s.grades?.evaluatedAvailable ? Number(s.grades?.averagePercentage ?? 0) : -1;
    case 'mockDrives':
      return s.mockDrives?.evaluatedAvailable
        ? [Number(s.mockDrives?.averagePercentage ?? 0), Number(s.mockDrives?.totalMarksObtained ?? 0)]
        : [-1, -1];
    case 'hours':
      return Number(s.workingHours?.onsite?.totalHours ?? 0) + Number(s.workingHours?.wfh?.totalHours ?? 0);
    case 'leetcode': {
      const assigned = Number(s.leetcode?.totalAssigned ?? 0);
      const solved = Number(s.leetcode?.totalSolved ?? 0);
      const ratio = assigned > 0 ? solved / assigned : solved;
      return [ratio, solved];
    }
    case 'score':
      return Number(s.consistency?.overallScore ?? 0);
    case 'status':
      return String(r?.status || '').toLowerCase();
    default:
      return null;
  }
};

const compareValues = (aVal, bVal) => {
  if (Array.isArray(aVal) && Array.isArray(bVal)) {
    for (let i = 0; i < Math.max(aVal.length, bVal.length); i++) {
      const cmp = compareValues(aVal[i] ?? 0, bVal[i] ?? 0);
      if (cmp !== 0) return cmp;
    }
    return 0;
  }
  if (typeof aVal === 'number' && typeof bVal === 'number') {
    return aVal - bVal;
  }
  return String(aVal ?? '').localeCompare(String(bVal ?? ''), undefined, { numeric: true, sensitivity: 'base' });
};

/**
 * Deterministically sort an array of StudentReport records by column key and direction.
 */
export const sortStudentReports = (reports = [], sortConfig = { key: '', direction: 'asc' }) => {
  if (!Array.isArray(reports) || reports.length === 0 || !sortConfig?.key) {
    return Array.isArray(reports) ? reports : [];
  }
  const factor = sortConfig.direction === 'desc' ? -1 : 1;
  return [...reports].sort((a, b) => {
    const cmp = compareValues(getReportSortValue(a, sortConfig.key), getReportSortValue(b, sortConfig.key));
    if (cmp !== 0) return cmp * factor;
    return getStudentName(a).localeCompare(getStudentName(b), undefined, { numeric: true, sensitivity: 'base' });
  });
};

const toValidMs = (value) => {
  if (!value) return 0;
  const ms = new Date(value).getTime();
  return Number.isFinite(ms) ? ms : 0;
};

export const filterValidTaskGrades = (grades = []) => {
  if (!Array.isArray(grades)) return [];
  return grades.filter((grade) => Boolean(grade?.submissionId && grade.submissionId.taskId));
};

/**
 * Pick the effective graded/submitted date to show and sort by on student grade cards.
 */
export const getGradeDisplayDate = (grade) => (
  grade?.reviewedAt || grade?.updatedAt || grade?.submissionId?.submittedAt || grade?.createdAt || ''
);

/**
 * Sort student task submission grades with the latest submission/grade at the top.
 */
export const sortGradesLatestFirst = (grades = []) => {
  if (!Array.isArray(grades)) return [];
  return [...grades].sort((a, b) => {
    const aMs = Math.max(
      toValidMs(a?.submissionId?.submittedAt),
      toValidMs(a?.reviewedAt),
      toValidMs(a?.updatedAt),
      toValidMs(a?.createdAt)
    );
    const bMs = Math.max(
      toValidMs(b?.submissionId?.submittedAt),
      toValidMs(b?.reviewedAt),
      toValidMs(b?.updatedAt),
      toValidMs(b?.createdAt)
    );
    if (bMs !== aMs) return bMs - aMs;
    return String(b?._id || '').localeCompare(String(a?._id || ''));
  });
};
