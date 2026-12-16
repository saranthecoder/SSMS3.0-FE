import test from 'node:test';
import assert from 'node:assert/strict';
import { buildMobileCycleEntries, formatMobileCyclesSummary } from './mobileCollectionTimeline.js';

test('buildMobileCycleEntries preserves morning deposit, break release, and post-break re-deposit rounds', () => {
  const rec = {
    status: 'deposited',
    depositCount: 2,
    initialCheckInGranted: true,
    depositCycles: [
      {
        cycleNumber: 1,
        scannedAt: '2026-12-16T03:30:00.000Z',
        confirmedAt: '2026-12-16T03:32:00.000Z',
        confirmedBy: { name: 'Mentor A' },
        releasedAt: '2026-12-16T07:30:00.000Z',
        releasedBy: { name: 'Mentor A' },
        releaseReason: 'Lunch Break',
        checkInGranted: true
      },
      {
        cycleNumber: 2,
        scannedAt: '2026-12-16T08:30:00.000Z',
        confirmedAt: '2026-12-16T08:31:00.000Z',
        confirmedBy: { name: 'Mentor A' },
        releasedAt: null,
        checkInGranted: false
      }
    ]
  };

  const entries = buildMobileCycleEntries(rec);
  assert.equal(entries.length, 2);
  assert.equal(entries[0].cycleNumber, 1);
  assert.equal(entries[0].checkInGranted, true);
  assert.equal(entries[0].releaseReason, 'Lunch Break');
  assert.equal(entries[0].isActiveHold, false);

  assert.equal(entries[1].cycleNumber, 2);
  assert.equal(entries[1].isActiveHold, true);
  assert.equal(entries[1].checkInGranted, false);

  const summary = formatMobileCyclesSummary(rec, (v) => v);
  assert.ok(summary.includes('R1 |'));
  assert.ok(summary.includes('Taken 2026-12-16T07:30:00.000Z [Lunch Break]'));
  assert.ok(summary.includes('R2 |'));
  assert.ok(summary.includes('Held at Bench'));
});
