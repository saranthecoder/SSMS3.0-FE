import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDateTargetMaps,
  resolveDateMetaForCluster,
  computeDayWorkloadDetail
} from './attendanceTargetResolver.js';

describe('attendanceTargetResolver cluster isolation', () => {
  it('evaluates Cluster B student (1h WFH target) independently of Cluster A (3h WFH target) on the same date', () => {
    const attendanceData = [
      {
        studentId: 'studentA',
        date: '2026-12-07',
        clusterId: 'clusterA',
        onsiteAllocated: true,
        wfhAllocated: true,
        onsiteMinHours: 5,
        wfhMinHours: 3,
        onsiteSeconds: 19000,
        wfhSeconds: 10900,
        status: 'Present'
      },
      {
        studentId: 'nandini',
        date: '2026-12-07',
        clusterId: 'clusterB',
        onsiteAllocated: true,
        wfhAllocated: true,
        onsiteMinHours: 5,
        wfhMinHours: 1,
        onsiteSeconds: 20816, // 5h 46m
        wfhSeconds: 7962,    // 2h 12m
        status: 'Present'
      }
    ];

    const { clusterDateTargetsMap, dateTargetsMap } = buildDateTargetMaps(attendanceData);
    const detail = computeDayWorkloadDetail({
      record: attendanceData[1],
      studentClusterId: 'clusterB',
      dateStr: '2026-12-07',
      clusterDateTargetsMap,
      dateTargetsMap
    });

    assert.equal(detail.onsiteMinHours, 5);
    assert.equal(detail.wfhMinHours, 1);
    assert.equal(detail.onsiteMet, true);
    assert.equal(detail.wfhMet, true);
    assert.equal(detail.bothMet, true);
    assert.equal(detail.status, 'Present');
  });

  it('uses cluster-specific targets even when a student has no attendance record for that date', () => {
    const attendanceData = [
      {
        studentId: 'a1',
        date: '2026-12-07',
        clusterId: 'clusterA',
        onsiteAllocated: true,
        wfhAllocated: true,
        onsiteMinHours: 5,
        wfhMinHours: 3
      },
      {
        studentId: 'b1',
        date: '2026-12-07',
        clusterId: 'clusterB',
        onsiteAllocated: true,
        wfhAllocated: true,
        onsiteMinHours: 5,
        wfhMinHours: 1
      }
    ];

    const { clusterDateTargetsMap, dateTargetsMap } = buildDateTargetMaps(attendanceData);
    const metaB = resolveDateMetaForCluster({
      dateStr: '2026-12-07',
      clusterId: 'clusterB',
      clusterDateTargetsMap,
      dateTargetsMap
    });
    assert.equal(metaB.wfhMinHours, 1);

    const missingDetail = computeDayWorkloadDetail({
      record: null,
      studentClusterId: 'clusterB',
      dateStr: '2026-12-07',
      clusterDateTargetsMap,
      dateTargetsMap
    });
    assert.equal(missingDetail.wfhMinHours, 1);
    assert.equal(missingDetail.status, 'Absent');
  });
});
