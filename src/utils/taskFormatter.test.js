import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  partitionStudentTasks,
  countSubmissionTextLines,
  validateSubmissionUrl,
  isTaskFromTodayIST,
  summarizeTodayTasksByCategory
} from './taskFormatter.js';

describe('taskFormatter partitionStudentTasks & validation helpers', () => {
  it('separates unsubmitted and resubmit tasks into incompleteTasks, and submitted/graded into completedTasks', () => {
    const tasks = [
      { _id: 't1', title: 'Unsubmitted Task', isLocked: false },
      { _id: 't2', title: 'Submitted Task', isLocked: false },
      { _id: 't3', title: 'Graded Task', isLocked: false },
      { _id: 't4', title: 'Resubmit Task', isLocked: false },
      { _id: 't5', title: 'Future Locked Task', isLocked: true }
    ];
    const submissions = [
      { _id: 's2', taskId: { _id: 't2', title: 'Submitted Task' }, status: 'submitted' },
      { _id: 's3', taskId: 't3', status: 'graded' },
      { _id: 's4', taskId: { _id: 't4', title: 'Resubmit Task' }, status: 'resubmit' }
    ];

    const { incompleteTasks, completedTasks, submissionByTaskId } = partitionStudentTasks(tasks, submissions);

    assert.deepEqual(incompleteTasks.map(t => t._id), ['t1', 't4']);
    assert.deepEqual(completedTasks.map(t => t._id), ['t2', 't3']);
    assert.equal(submissionByTaskId.get('t3').status, 'graded');
    assert.equal(submissionByTaskId.get('t1'), undefined);
  });

  it('partitions background-queued SaRu IDE coding submissions into completedTasks', () => {
    const tasks = [
      { _id: 'code1', title: 'Two Sum', taskType: 'coding', isLocked: false },
      { _id: 'code2', title: 'Reverse List', taskType: 'coding', isLocked: false }
    ];
    const submissions = [
      {
        _id: 'sc1',
        taskId: 'code1',
        submissionType: 'coding',
        status: 'submitted',
        codingResult: { evaluationStatus: 'queued' }
      }
    ];

    const { incompleteTasks, completedTasks, submissionByTaskId } = partitionStudentTasks(tasks, submissions);
    assert.deepEqual(completedTasks.map((t) => t._id), ['code1']);
    assert.deepEqual(incompleteTasks.map((t) => t._id), ['code2']);
    assert.equal(submissionByTaskId.get('code1')?.codingResult?.evaluationStatus, 'queued');
  });

  it('enforces text line counting and URL-only validation', () => {
    assert.equal(countSubmissionTextLines('<p>line1</p><p>line2</p>'), 2);
    assert.equal(validateSubmissionUrl('https://github.com/user/repo').valid, true);
    assert.equal(validateSubmissionUrl('public class Main { }').valid, false);
  });

  it('scopes today counts accurately per category for incomplete and completed tasks', () => {
    const todayIST = '2026-12-17';
    const tasks = [
      { _id: 'a1', workloadCategory: 'regular_classroom', scheduledAt: '2026-12-17T04:00:00.000Z', clusterId: { name: 'Cluster A', color: 'emerald' } },
      { _id: 'a2', workloadCategory: 'daily_wfh', scheduledAt: '2026-12-17T10:00:00.000Z' },
      { _id: 'a3', workloadCategory: 'daily_wfh', allocationMeta: { workloadCategory: 'daily_wfh', scheduledAt: '2026-12-17T11:00:00.000Z' } },
      { _id: 'old', workloadCategory: 'regular_classroom', scheduledAt: '2026-12-16T10:00:00.000Z' }
    ];
    const subMap = new Map([
      ['a1', { status: 'graded' }],
      ['a2', { status: 'submitted' }],
      ['old', { status: 'graded' }]
    ]);

    assert.equal(isTaskFromTodayIST(tasks[0], todayIST), true);
    assert.equal(isTaskFromTodayIST(tasks[3], todayIST), false);

    const summary = summarizeTodayTasksByCategory(tasks, subMap, todayIST);
    assert.deepEqual(summary.totals, {
      allocated: 3,
      completed: 2,
      pending: 1,
      completionPercentage: 67
    });
    assert.deepEqual(summary.categoryCounts.regular_classroom, { allocated: 1, completed: 1, pending: 0 });
    assert.deepEqual(summary.categoryCounts.daily_wfh, { allocated: 2, completed: 1, pending: 1 });
  });
});
