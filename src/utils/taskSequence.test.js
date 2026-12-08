import test from 'node:test';
import assert from 'node:assert';
import {
  formatClusterCodeSuffix,
  buildSequentialTaskTitle,
  assignSequentialTitlesToRows,
  getNextNumberForRowStream,
  previewWeekAndDay
} from './taskSequence.js';

test('frontend taskSequence formats common and cluster titles accurately', () => {
  assert.strictEqual(formatClusterCodeSuffix(''), '');
  assert.strictEqual(formatClusterCodeSuffix('Cluster A'), 'C_A');
  assert.strictEqual(formatClusterCodeSuffix('Cluster B'), 'C_B');

  assert.strictEqual(buildSequentialTaskTitle({ week: 3, day: 2, taskNumber: 1, clusterName: '' }), 'W3D2T1');
  assert.strictEqual(buildSequentialTaskTitle({ week: 3, day: 2, taskNumber: 1, clusterName: 'Cluster A' }), 'W3D2T1C_A');
});

test('assignSequentialTitlesToRows assigns independent cluster sequences starting from dbNextNumbers', () => {
  const clusters = [
    { _id: 'cA', name: 'Cluster A' },
    { _id: 'cB', name: 'Cluster B' }
  ];
  const rows = [
    { _localId: '1', title: 'Old 1', clusterId: '' },
    { _localId: '2', title: 'Old 2', clusterId: 'cA' },
    { _localId: '3', title: 'Old 3', clusterId: '' },
    { _localId: '4', title: 'Old 4', clusterId: 'cA' },
    { _localId: '5', title: 'Old 5', clusterId: 'cB' }
  ];

  const updated = assignSequentialTitlesToRows({
    rows,
    week: 3,
    day: 2,
    dbNextNumbers: { common: 4, cA: 2, cB: 1 },
    clusters,
    defaultClusterId: ''
  });

  assert.deepStrictEqual(
    updated.map(r => r.title),
    ['W3D2T4', 'W3D2T2C_A', 'W3D2T5', 'W3D2T3C_A', 'W3D2T1C_B']
  );

  const nextCommon = getNextNumberForRowStream({
    rows: updated,
    streamKey: 'common',
    week: 3,
    day: 2,
    dbNextNumbers: { common: 4, cA: 2, cB: 1 },
    clusters
  });
  assert.strictEqual(nextCommon, 6);
});

test('previewWeekAndDay skips Sunday and rolls over to next week Day 1', () => {
  const cfg = { anchorWeek: 3, anchorDay: 2, anchorDateStr: '2026-12-08', daysPerWeek: 6, autoAdvanceDaily: true };
  assert.strictEqual(previewWeekAndDay(cfg, new Date('2026-12-08T07:00:00Z')).prefix, 'W3D2');
  assert.strictEqual(previewWeekAndDay(cfg, new Date('2026-12-14T07:00:00Z')).prefix, 'W4D1');
});
