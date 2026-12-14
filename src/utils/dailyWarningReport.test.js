import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getISTDateStrFromDate,
  filterWarningsByISTDate,
  groupDailyWarningsByStudent,
  buildDailyWarningWhatsAppText
} from './dailyWarningReport.js';

test('getISTDateStrFromDate and filterWarningsByISTDate resolve IST day boundaries accurately', () => {
  const lateUtcTimestamp = '2026-12-09T19:00:00.000Z'; // 2026-12-10 00:30 IST
  assert.equal(getISTDateStrFromDate(lateUtcTimestamp), '2026-12-10');

  const warnings = [
    { _id: 'w1', studentId: 's1', studentName: 'Ananya', createdAt: '2026-12-09T18:00:00.000Z' },
    { _id: 'w2', studentId: 's2', studentName: 'K.Dinesh', createdAt: '2026-12-09T19:00:00.000Z' },
    { _id: 'w3', studentId: 's3', studentName: 'S.Fazil', createdAt: '2026-12-10T04:00:00.000Z' }
  ];

  const dec10 = filterWarningsByISTDate(warnings, '2026-12-10');
  assert.deepEqual(dec10.map(w => w._id), ['w2', 'w3']);

  const filteredCluster = filterWarningsByISTDate(warnings, '2026-12-10', {
    clusterId: 'cA',
    studentClusterMap: {
      s2: { clusterId: 'cA', clusterName: 'Cluster A' },
      s3: { clusterId: 'cB', clusterName: 'Cluster B' }
    }
  });
  assert.deepEqual(filteredCluster.map(w => w._id), ['w2']);
});

test('groupDailyWarningsByStudent combines repeat warnings on same day cleanly without duplicate entries', () => {
  const grouped = groupDailyWarningsByStudent([
    {
      _id: 'w1',
      studentId: 's1',
      studentName: 'C.H.Lohith Reddy',
      studentRollNumber: '24HR1A0528',
      cardNumber: 1,
      reason: 'Late to class',
      coinsDeducted: 8077,
      triggeredBlock: false,
      issuedByName: 'Saran Velmurugan',
      createdAt: '2026-12-10T04:05:00.000Z'
    },
    {
      _id: 'w2',
      studentId: 's1',
      studentName: 'C.H.Lohith Reddy',
      studentRollNumber: '24HR1A0528',
      cardNumber: 2,
      reason: 'Late /\nincomplete daily task submission',
      coinsDeducted: 4249,
      triggeredBlock: false,
      issuedByName: 'Saran Velmurugan',
      createdAt: '2026-12-10T04:12:00.000Z'
    }
  ], { s1: { clusterId: 'cA', clusterName: 'Cluster A' } });

  assert.equal(grouped.length, 1);
  assert.equal(grouped[0].maxCardNumber, 2);
  assert.equal(grouped[0].totalCoinsDeducted, 12326);
  assert.deepEqual(grouped[0].reasons, ['Late to class', 'Late / incomplete daily task submission']);
});

test('buildDailyWarningWhatsAppText produces clean tiered WhatsApp report and NIL state', () => {
  const emptyMsg = buildDailyWarningWhatsAppText({
    warnings: [],
    targetDateStr: '2026-12-10',
    batchLabel: 'Mother Theresa 3'
  });
  assert.match(emptyMsg, /\*DAILY WARNING REPORT\*/);
  assert.match(emptyMsg, /Date: 10 Dec 2026/);
  assert.match(emptyMsg, /All Clear/);

  const reportMsg = buildDailyWarningWhatsAppText({
    warnings: [
      {
        _id: 'w1',
        studentId: 's1',
        studentName: 'C.H.Lohith Reddy',
        studentRollNumber: '24HR1A0528',
        cardNumber: 1,
        reason: 'Late to class',
        coinsDeducted: 8077,
        triggeredBlock: false,
        issuedByName: 'Saran Velmurugan',
        createdAt: '2026-12-10T04:05:00.000Z'
      },
      {
        _id: 'w2',
        studentId: 's1',
        studentName: 'C.H.Lohith Reddy',
        studentRollNumber: '24HR1A0528',
        cardNumber: 2,
        reason: 'Late task submission',
        coinsDeducted: 4249,
        triggeredBlock: false,
        issuedByName: 'Saran Velmurugan',
        createdAt: '2026-12-10T04:12:00.000Z'
      },
      {
        _id: 'w3',
        studentId: 's2',
        studentName: 'GS Vishnu',
        studentRollNumber: '24HR1A0218',
        cardNumber: 3,
        reason: 'Lab misconduct',
        coinsDeducted: 5000,
        triggeredBlock: true,
        issuedByName: 'Saran Velmurugan',
        createdAt: '2026-12-10T04:15:00.000Z'
      },
      {
        _id: 'w4',
        studentId: 's3',
        studentName: 'A Keerthi',
        studentRollNumber: '24HR1A0502',
        cardNumber: 1,
        reason: 'Late to class',
        coinsDeducted: 27055,
        triggeredBlock: false,
        issuedByName: 'Saran Velmurugan',
        createdAt: '2026-12-10T04:05:00.000Z'
      },
      {
        _id: 'w5',
        studentId: 's4',
        studentName: 'G.Hemasree',
        studentRollNumber: '24HR1A0565',
        cardNumber: 1,
        reason: 'Late to class',
        coinsDeducted: 26512,
        triggeredBlock: false,
        issuedByName: 'Saran Velmurugan',
        createdAt: '2026-12-10T04:05:00.000Z'
      }
    ],
    targetDateStr: '2026-12-10',
    batchLabel: 'Mother Theresa 3',
    maxWarningsLimit: 3,
    studentClusterMap: {
      s1: { clusterId: 'cA', clusterName: 'Cluster A' },
      s2: { clusterId: 'cA', clusterName: 'Cluster A' },
      s3: { clusterId: 'cB', clusterName: 'Cluster B' },
      s4: { clusterId: 'cB', clusterName: 'Cluster B' }
    }
  });

  assert.match(reportMsg, /Students: 4\nWarnings Today: 5\nBlocked Panels: 1/);
  assert.match(reportMsg, /Issued By: Saran Velmurugan/);
  assert.match(reportMsg, /\*3\/3 WARNINGS \(PANEL BLOCKED\)\*/);
  assert.match(reportMsg, /\*2\/3 WARNINGS \(AT RISK\)\*/);
  assert.match(reportMsg, /\*1\/3 WARNING\*/);
  assert.match(reportMsg, /2\. \*C\.H\.Lohith Reddy\* \(24HR1A0528, Cluster A\)\n {3}- Late to class\n {3}- Late task submission/);
  assert.match(reportMsg, /3\. \*A Keerthi\* \(24HR1A0502, Cluster B\)\n {3}- Late to class\n\n4\. \*G\.Hemasree\*/);
});
