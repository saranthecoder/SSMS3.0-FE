import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildStaggeredSchedule,
  advancePastBreakWindows,
  normalizeBreakWindows,
} from './taskScheduleHelper.js';

describe('taskScheduleHelper — break point schedule skipping', () => {
  it('skips allocation times falling inside a daily lunch break cleanly', () => {
    const res = buildStaggeredSchedule({
      count: 6,
      startIst: '2026-12-20T12:30',
      intervalMinutes: 15,
      deadlineOffsetMinutes: 15,
      breakPoints: [
        { id: 'lunch', label: 'Lunch Break', startTime: '13:00', endTime: '14:00', enabled: true },
      ],
    });

    assert.equal(res.slots.length, 6);
    assert.deepEqual(
      res.slots.map((s) => `${s.scheduledAt.slice(11)}->${s.dueDate.slice(11)}`),
      [
        '12:30->12:45',
        '12:45->13:00', // ends right when break starts -> allowed!
        '14:00->14:15', // 13:00..13:45 skipped straight to 14:00!
        '14:15->14:30',
        '14:30->14:45',
        '14:45->15:00',
      ]
    );
    assert.deepEqual(res.skippedBreakLabels, ['Lunch Break']);
  });

  it('chains multiple breaks including adjacent and disabled breaks properly', () => {
    const res = buildStaggeredSchedule({
      count: 6,
      startIst: '2026-12-20T10:45',
      intervalMinutes: 15,
      deadlineOffsetMinutes: 15,
      breakPoints: [
        { id: 'b1', label: 'Morning Tea', startTime: '11:00', endTime: '11:15', enabled: true },
        { id: 'b2', label: 'Extra Break', startTime: '11:15', endTime: '11:30', enabled: true },
        { id: 'b3', label: 'Disabled Break', startTime: '11:45', endTime: '12:00', enabled: false },
      ],
    });

    assert.deepEqual(
      res.slots.map((s) => s.scheduledAt.slice(11)),
      ['10:45', '11:30', '11:45', '12:00', '12:15', '12:30']
    );
    assert.deepEqual(res.skippedBreakLabels, ['Morning Tea', 'Extra Break']);
  });

  it('also pushes tasks out when avoidDeadlineOverlap is enabled', () => {
    const res = buildStaggeredSchedule({
      count: 4,
      startIst: '2026-12-20T12:30',
      intervalMinutes: 15,
      deadlineOffsetMinutes: 20,
      avoidDeadlineOverlap: true,
      breakPoints: [
        { id: 'lunch', label: 'Lunch', startTime: '13:00', endTime: '14:00', enabled: true },
      ],
    });

    // 12:30->12:50 fits; 12:45->13:05 overlaps 13:00 so jumps to 14:00
    assert.deepEqual(
      res.slots.map((s) => `${s.scheduledAt.slice(11)}->${s.dueDate.slice(11)}`),
      ['12:30->12:50', '14:00->14:20', '14:15->14:35', '14:30->14:50']
    );
  });

  it('handles day rollover and skips same break time on the following day', () => {
    const res = buildStaggeredSchedule({
      count: 4,
      startIst: '2026-12-20T23:30',
      intervalMinutes: 30,
      deadlineOffsetMinutes: 30,
      breakPoints: [
        { id: 'night', label: 'Night Quiet', startTime: '00:00', endTime: '01:00', enabled: true },
      ],
    });

    assert.deepEqual(
      res.slots.map((s) => s.scheduledAt),
      [
        '2026-12-20T23:30',
        '2026-12-21T01:00',
        '2026-12-21T01:30',
        '2026-12-21T02:00',
      ]
    );
  });

  it('handles overnight break windows wrapping across midnight', () => {
    const breaks = normalizeBreakWindows([
      { id: 'ovr', label: 'Overnight', startTime: '22:00', endTime: '08:00', enabled: true },
    ]);
    const t0130 = new Date('2026-12-21T01:30:00+05:30').getTime();
    const res = advancePastBreakWindows(t0130, 15 * 60000, breaks);
    assert.equal(
      res.unlockMs,
      new Date('2026-12-21T08:00:00+05:30').getTime()
    );
  });
});
