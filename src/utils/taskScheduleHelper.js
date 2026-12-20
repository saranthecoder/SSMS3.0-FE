const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export const formatDatetimeLocalFromMsIST = (utcMs) => {
  if (!Number.isFinite(utcMs)) return '';
  const ist = new Date(utcMs + IST_OFFSET_MS);
  return ist.toISOString().slice(0, 16);
};

export const parseIstDatetimeLocalToMs = (datetimeLocalStr) => {
  if (!datetimeLocalStr) return NaN;
  const trimmed = String(datetimeLocalStr).trim();
  if (!trimmed) return NaN;
  const withSeconds = trimmed.length === 16 ? `${trimmed}:00` : trimmed;
  return new Date(`${withSeconds}+05:30`).getTime();
};

export const parseTimeToMinutes = (hhmm) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || '').trim());
  if (!m) return null;
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  if (!Number.isInteger(hh) || !Number.isInteger(mm) || hh < 0 || hh > 23 || mm < 0 || mm > 59) {
    return null;
  }
  return hh * 60 + mm;
};

export const formatTime12h = (hhmm) => {
  const mins = parseTimeToMinutes(hhmm);
  if (mins === null) return String(hhmm || '');
  const h24 = Math.floor(mins / 60);
  const mm = mins % 60;
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${String(h12).padStart(2, '0')}:${String(mm).padStart(2, '0')} ${period}`;
};

export const formatIstClockFromMs = (utcMs) => {
  if (!Number.isFinite(utcMs)) return '';
  const ist = new Date(utcMs + IST_OFFSET_MS);
  const h24 = ist.getUTCHours();
  const mm = ist.getUTCMinutes();
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${String(h12).padStart(2, '0')}:${String(mm).padStart(2, '0')} ${period}`;
};

/**
 * Normalizes break points into sorted valid daily windows in IST minutes [startMin, endMin).
 * Windows with startMin === endMin or invalid times are ignored.
 * Supports overnight ranges (e.g. 23:00 -> 06:00) by splitting at midnight if needed.
 */
export const normalizeBreakWindows = (breakPoints = []) => {
  if (!Array.isArray(breakPoints)) return [];
  const raw = [];
  for (const bp of breakPoints) {
    if (!bp || bp.enabled === false) continue;
    const startMin = parseTimeToMinutes(bp.startTime);
    const endMin = parseTimeToMinutes(bp.endTime);
    if (startMin === null || endMin === null || startMin === endMin) continue;
    raw.push({
      id: bp.id || `${bp.startTime}-${bp.endTime}`,
      label: String(bp.label || 'Break').trim() || 'Break',
      startTime: bp.startTime,
      endTime: bp.endTime,
      startMin,
      endMin,
    });
  }
  return raw;
};

/**
 * Given a UTC timestamp `unlockMs` and task deadline duration `deadlineMs`,
 * advances `unlockMs` past any enabled daily break window `[startMin, endMin)`.
 * Returns { unlockMs, hitBreaks: Array<label> }.
 */
export const advancePastBreakWindows = (
  initialUnlockMs,
  deadlineMs,
  normalizedBreaks = [],
  { avoidDeadlineOverlap = false } = {}
) => {
  if (!Number.isFinite(initialUnlockMs) || normalizedBreaks.length === 0) {
    return { unlockMs: initialUnlockMs, hitBreaks: [] };
  }

  let cursorMs = initialUnlockMs;
  const hitBreaks = [];
  const maxHops = Math.max(12, normalizedBreaks.length * 4);

  for (let hop = 0; hop < maxHops; hop++) {
    // Compute midnight (00:00 IST) in UTC ms for the IST day containing cursorMs
    const istDate = new Date(cursorMs + IST_OFFSET_MS);
    const dayMidnightUtcMs =
      Date.UTC(istDate.getUTCFullYear(), istDate.getUTCMonth(), istDate.getUTCDate()) - IST_OFFSET_MS;

    let jumpedToMs = null;
    let jumpedLabel = '';

    // Check yesterday (for cross-midnight tail), today, and tomorrow (for dueMs crossing midnight)
    for (let dayDelta = -1; dayDelta <= 1; dayDelta++) {
      const baseDayMs = dayMidnightUtcMs + dayDelta * DAY_MS;

      for (const bw of normalizedBreaks) {
        const bStartMs = baseDayMs + bw.startMin * 60000;
        const bEndMs =
          bw.endMin > bw.startMin
            ? baseDayMs + bw.endMin * 60000
            : baseDayMs + (bw.endMin + 1440) * 60000;

        const effectiveDueMs = cursorMs + deadlineMs;
        const unlockInsideBreak = cursorMs >= bStartMs && cursorMs < bEndMs;
        const deadlineHitsBreak =
          avoidDeadlineOverlap &&
          deadlineMs > 0 &&
          cursorMs < bEndMs &&
          effectiveDueMs > bStartMs;

        if (unlockInsideBreak || deadlineHitsBreak) {
          if (bEndMs > cursorMs && (jumpedToMs === null || bEndMs > jumpedToMs)) {
            jumpedToMs = bEndMs;
            jumpedLabel = bw.label;
          }
        }
      }
    }

    if (jumpedToMs === null || jumpedToMs <= cursorMs) {
      break;
    }

    cursorMs = jumpedToMs;
    if (jumpedLabel && !hitBreaks.includes(jumpedLabel)) {
      hitBreaks.push(jumpedLabel);
    }
  }

  return { unlockMs: cursorMs, hitBreaks };
};

/**
 * Computes sequential staggered unlock & deadline timestamps across `count` tasks,
 * skipping any active break point windows in IST.
 */
export const buildStaggeredSchedule = ({
  count,
  startIst,
  intervalMinutes,
  deadlineOffsetMinutes,
  breakPoints = [],
  avoidDeadlineOverlap = false,
}) => {
  const n = Math.max(0, Number(count) || 0);
  const baseMs = parseIstDatetimeLocalToMs(startIst);
  if (n === 0 || Number.isNaN(baseMs)) {
    return { slots: [], skippedBreakLabels: [] };
  }

  const intervalMs = Math.max(1, Number(intervalMinutes) || 1) * 60000;
  const deadlineMs = Math.max(1, Number(deadlineOffsetMinutes) || 1) * 60000;
  const normalizedBreaks = normalizeBreakWindows(breakPoints);

  const slots = [];
  const skippedLabelsSet = new Set();

  let currentUnlockMs = baseMs;

  for (let idx = 0; idx < n; idx++) {
    const resolved = advancePastBreakWindows(currentUnlockMs, deadlineMs, normalizedBreaks, {
      avoidDeadlineOverlap,
    });
    const unlockMs = resolved.unlockMs;
    const dueMs = unlockMs + deadlineMs;
    resolved.hitBreaks.forEach((lbl) => skippedLabelsSet.add(lbl));

    slots.push({
      unlockMs,
      dueMs,
      scheduledAt: formatDatetimeLocalFromMsIST(unlockMs),
      dueDate: formatDatetimeLocalFromMsIST(dueMs),
      skippedBreaks: resolved.hitBreaks,
    });

    currentUnlockMs = unlockMs + intervalMs;
  }

  return {
    slots,
    skippedBreakLabels: Array.from(skippedLabelsSet),
  };
};
