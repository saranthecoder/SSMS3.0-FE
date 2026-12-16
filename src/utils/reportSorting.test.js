import test from 'node:test';
import assert from 'node:assert/strict';
import { filterValidTaskGrades, getGradeDisplayDate, getNextSortConfig, sortGradesLatestFirst, sortStudentReports } from './reportSorting.js';

const sampleReports = [
  {
    _id: 'r1',
    reportType: 'weekly',
    startDate: '2026-11-24',
    endDate: '2026-11-30',
    version: 1,
    status: 'generated',
    studentId: { name: 'Charlie', rollNumber: 'R03' },
    batchId: { batchName: 'Batch B' },
    dataSnapshot: {
      attendance: { attendancePercentage: 75 },
      tasks: { completed: 8, assigned: 10, completionPercentage: 80 },
      grades: { evaluatedAvailable: false, averagePercentage: null },
      mockDrives: { evaluatedAvailable: false, totalDrives: 1, attendedCount: 0, averagePercentage: null },
      workingHours: { onsite: { totalHours: 10 }, wfh: { totalHours: 5 } },
      leetcode: { totalSolved: 4, totalAssigned: 10 },
      consistency: { overallScore: 68 }
    }
  },
  {
    _id: 'r2',
    reportType: 'cumulative',
    startDate: '2026-11-24',
    endDate: '2026-12-02',
    version: 2,
    status: 'released',
    studentId: { name: 'Alice', rollNumber: 'R01' },
    batchId: { batchName: 'Batch A' },
    dataSnapshot: {
      attendance: { attendancePercentage: 100 },
      tasks: { completed: 10, assigned: 10, completionPercentage: 100 },
      grades: { evaluatedAvailable: true, averagePercentage: 95.5 },
      mockDrives: { evaluatedAvailable: true, totalMarksObtained: 450, totalMaxMarks: 500, averagePercentage: 90 },
      workingHours: { onsite: { totalHours: 20 }, wfh: { totalHours: 12 } },
      leetcode: { totalSolved: 10, totalAssigned: 10 },
      consistency: { overallScore: 96 }
    }
  },
  {
    _id: 'r3',
    reportType: 'monthly',
    startDate: '2026-11-01',
    endDate: '2026-11-30',
    version: 1,
    status: 'in_review',
    studentId: { name: 'Bob', rollNumber: 'R02' },
    batchId: { batchName: 'Batch A' },
    dataSnapshot: {
      attendance: { attendancePercentage: 88.9 },
      tasks: { completed: 9, assigned: 10, completionPercentage: 90 },
      grades: { evaluatedAvailable: true, averagePercentage: 82.0 },
      mockDrives: { evaluatedAvailable: true, totalMarksObtained: 350, totalMaxMarks: 500, averagePercentage: 70 },
      workingHours: { onsite: { totalHours: 14 }, wfh: { totalHours: 8 } },
      leetcode: { totalSolved: 7, totalAssigned: 10 },
      consistency: { overallScore: 84 }
    }
  }
];

test('getNextSortConfig chooses intuitive initial direction and toggles cleanly', () => {
  assert.deepEqual(getNextSortConfig({ key: '', direction: 'asc' }, 'score'), { key: 'score', direction: 'desc' });
  assert.deepEqual(getNextSortConfig({ key: 'score', direction: 'desc' }, 'score'), { key: 'score', direction: 'asc' });
  assert.deepEqual(getNextSortConfig({ key: 'score', direction: 'asc' }, 'student'), { key: 'student', direction: 'asc' });
  assert.deepEqual(getNextSortConfig({ key: 'student', direction: 'asc' }, 'student'), { key: 'student', direction: 'desc' });
});

test('sortStudentReports sorts text, numeric, grade (with Not Eval), hours, leetcode, and period columns', () => {
  assert.deepEqual(
    sortStudentReports(sampleReports, { key: 'student', direction: 'asc' }).map(r => r.studentId.name),
    ['Alice', 'Bob', 'Charlie']
  );

  assert.deepEqual(
    sortStudentReports(sampleReports, { key: 'attendance', direction: 'desc' }).map(r => r._id),
    ['r2', 'r3', 'r1']
  );

  assert.deepEqual(
    sortStudentReports(sampleReports, { key: 'grade', direction: 'desc' }).map(r => r._id),
    ['r2', 'r3', 'r1']
  );

  assert.deepEqual(
    sortStudentReports(sampleReports, { key: 'mockDrives', direction: 'desc' }).map(r => r._id),
    ['r2', 'r3', 'r1']
  );

  assert.deepEqual(
    sortStudentReports(sampleReports, { key: 'hours', direction: 'asc' }).map(r => r._id),
    ['r1', 'r3', 'r2']
  );

  assert.deepEqual(
    sortStudentReports(sampleReports, { key: 'leetcode', direction: 'desc' }).map(r => r._id),
    ['r2', 'r3', 'r1']
  );

  assert.deepEqual(
    sortStudentReports(sampleReports, { key: 'score', direction: 'desc' }).map(r => r._id),
    ['r2', 'r3', 'r1']
  );
});

test('sortGradesLatestFirst puts the newest task submission grade at the top', () => {
  const ordered = sortGradesLatestFirst([
    { _id: '1', createdAt: '2026-12-15T16:27:00.000Z', submissionId: { submittedAt: '2026-12-15T16:27:00.000Z' } },
    { _id: '2', createdAt: '2026-12-15T16:35:00.000Z', submissionId: { submittedAt: '2026-12-15T16:35:00.000Z' } },
    { _id: '3', createdAt: '2026-12-15T16:30:00.000Z', reviewedAt: '2026-12-15T16:40:00.000Z' }
  ]);

  assert.deepEqual(ordered.map((g) => g._id), ['3', '2', '1']);
  assert.equal(getGradeDisplayDate(ordered[0]), '2026-12-15T16:40:00.000Z');
  assert.equal(getGradeDisplayDate(ordered[1]), '2026-12-15T16:35:00.000Z');
});

test('filterValidTaskGrades drops orphaned grades whose task was deleted', () => {
  const valid = filterValidTaskGrades([
    { _id: 'keep', submissionId: { _id: 's1', taskId: { _id: 't1', title: 'Active Task' } } },
    { _id: 'orphanTask', submissionId: { _id: 's2', taskId: null } },
    { _id: 'orphanSub', submissionId: null }
  ]);
  assert.deepEqual(valid.map((g) => g._id), ['keep']);
});
