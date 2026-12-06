/**
 * Aggregates mock drive scores into one row per student when viewing "All Mock Drives"
 * across multiple drives, preventing duplicate student rows in Monitoring Center.
 */
export const buildCombinedStudentMockRows = ({ scores = [], statusFilter = '' } = {}) => {
  const byStudent = new Map();

  for (const s of scores) {
    const stObj = s?.studentId && typeof s.studentId === 'object' ? s.studentId : null;
    const sid = (stObj?._id || s?.studentId || '').toString();
    const dId = (s?.mockDriveId?._id || s?.mockDriveId || '').toString();
    if (!sid || !dId) continue;

    if (!byStudent.has(sid)) {
      byStudent.set(sid, {
        studentId: stObj || { _id: sid },
        scoresByDriveId: {},
        attendedCount: 0,
        drivesCount: 0,
        combinedTotalMarks: 0,
        combinedMaxMarks: 0
      });
    }

    const entry = byStudent.get(sid);
    // Avoid double counting if duplicate score doc ever exists for same student+drive
    if (entry.scoresByDriveId[dId]) continue;

    entry.scoresByDriveId[dId] = s;
    entry.drivesCount += 1;

    const maxM = Number(s?.mockDriveId?.maxMarks || 0);
    if (maxM > 0) entry.combinedMaxMarks += maxM;

    if (s.attended) {
      entry.attendedCount += 1;
      entry.combinedTotalMarks += Number(s.totalMarks || 0);
    }
  }

  let list = Array.from(byStudent.values()).map(entry => {
    const attendedDrives = Object.values(entry.scoresByDriveId).filter(sc => sc.attended);
    const overallPct = entry.combinedMaxMarks > 0
      ? Math.round((entry.combinedTotalMarks / entry.combinedMaxMarks) * 10000) / 100
      : (attendedDrives.length > 0
          ? Math.round((attendedDrives.reduce((sum, sc) => sum + Number(sc.percentage || 0), 0) / attendedDrives.length) * 100) / 100
          : 0);

    return {
      ...entry,
      attended: entry.attendedCount > 0,
      overallPercentage: overallPct
    };
  });

  if (statusFilter === 'attended') {
    list = list.filter(r => r.attended);
  } else if (statusFilter === 'absent') {
    list = list.filter(r => !r.attended);
  }

  list.sort((a, b) => {
    if (b.overallPercentage !== a.overallPercentage) return b.overallPercentage - a.overallPercentage;
    if (b.combinedTotalMarks !== a.combinedTotalMarks) return b.combinedTotalMarks - a.combinedTotalMarks;
    return String(a.studentId?.name || '').localeCompare(String(b.studentId?.name || ''));
  });

  let currentRank = 1;
  let prevPct = null;
  const rankedRows = list.map((row, idx) => {
    if (prevPct !== null && row.overallPercentage !== prevPct) {
      currentRank = idx + 1;
    }
    prevPct = row.overallPercentage;
    return {
      ...row,
      rank: row.attended ? currentRank : '-'
    };
  });

  const attendedRows = rankedRows.filter(r => r.attended);
  const avgPercentage = attendedRows.length > 0
    ? Math.round(attendedRows.reduce((sum, r) => sum + r.overallPercentage, 0) / attendedRows.length)
    : 0;

  return {
    rows: rankedRows,
    totalStudents: rankedRows.length,
    totalAttended: attendedRows.length,
    avgPercentage
  };
};
