import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCombinedStudentMockRows } from './mockDriveGrouping.js';

test('buildCombinedStudentMockRows merges multiple drives into one row per student without duplicates', () => {
  const scores = [
    {
      _id: 's1',
      studentId: { _id: 'st1', name: 'Alice', rollNumber: 'R01' },
      mockDriveId: { _id: 'd1', title: 'Test 1', maxMarks: 60 },
      totalMarks: 60,
      percentage: 100,
      attended: true
    },
    {
      _id: 's2',
      studentId: { _id: 'st1', name: 'Alice', rollNumber: 'R01' },
      mockDriveId: { _id: 'd2', title: 'Test 2', maxMarks: 30 },
      totalMarks: 27,
      percentage: 90,
      attended: true
    },
    {
      _id: 's3',
      studentId: { _id: 'st2', name: 'Bob', rollNumber: 'R02' },
      mockDriveId: { _id: 'd1', title: 'Test 1', maxMarks: 60 },
      totalMarks: 30,
      percentage: 50,
      attended: true
    },
    {
      _id: 's4',
      studentId: { _id: 'st2', name: 'Bob', rollNumber: 'R02' },
      mockDriveId: { _id: 'd2', title: 'Test 2', maxMarks: 30 },
      totalMarks: 0,
      percentage: 0,
      attended: false
    }
  ];

  const result = buildCombinedStudentMockRows({ scores });
  assert.equal(result.totalStudents, 2);
  assert.equal(result.totalAttended, 2);
  assert.equal(result.rows[0].studentId.name, 'Alice');
  assert.equal(result.rows[0].rank, 1);
  assert.equal(result.rows[0].attendedCount, 2);
  assert.equal(result.rows[0].combinedTotalMarks, 87);
  assert.equal(result.rows[0].combinedMaxMarks, 90);
  assert.equal(result.rows[0].overallPercentage, 96.67);

  assert.equal(result.rows[1].studentId.name, 'Bob');
  assert.equal(result.rows[1].rank, 2);
  assert.equal(result.rows[1].attendedCount, 1);
  assert.equal(result.rows[1].combinedTotalMarks, 30);
});
