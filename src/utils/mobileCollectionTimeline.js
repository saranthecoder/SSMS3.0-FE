/**
 * Normalize a MobileCollectionRecord's taking and depositing cycles for UI and CSV display.
 * Falls back cleanly for legacy single-round records that predate `depositCycles`.
 */
export const buildMobileCycleEntries = (record) => {
  if (!record || typeof record !== 'object') return [];

  const cycles = Array.isArray(record.depositCycles) ? record.depositCycles : [];
  if (cycles.length > 0) {
    return cycles.map((cycle, index) => {
      const confirmedAt = cycle?.confirmedAt || null;
      const releasedAt = cycle?.releasedAt || null;
      const isLast = index === cycles.length - 1;
      return {
        cycleNumber: Number(cycle?.cycleNumber || index + 1),
        scannedAt: cycle?.scannedAt || null,
        confirmedAt,
        confirmedByName: cycle?.confirmedBy?.name || '',
        releasedAt,
        releasedByName: cycle?.releasedBy?.name || '',
        releaseReason: cycle?.releaseReason || '',
        checkInGranted: Boolean(cycle?.checkInGranted),
        isActiveHold: Boolean(confirmedAt && !releasedAt && isLast && record.status === 'deposited')
      };
    });
  }

  if (record.confirmedAt || record.returnedAt) {
    return [{
      cycleNumber: Math.max(1, Number(record.depositCount || 1)),
      scannedAt: record.scannedAt || null,
      confirmedAt: record.confirmedAt || null,
      confirmedByName: record.confirmedBy?.name || '',
      releasedAt: record.returnedAt || null,
      releasedByName: record.returnedBy?.name || '',
      releaseReason: record.status === 'released_for_break' ? 'Break Release' : '',
      checkInGranted: Boolean(record.initialCheckInGranted),
      isActiveHold: Boolean(record.confirmedAt && !record.returnedAt && record.status === 'deposited')
    }];
  }

  return [];
};

/**
 * Format all deposit & taking cycles of a record into a single summary string for CSV export.
 */
export const formatMobileCyclesSummary = (record, formatDateTimeFn) => {
  const entries = buildMobileCycleEntries(record);
  if (entries.length === 0) return '';
  const fmt = typeof formatDateTimeFn === 'function' ? formatDateTimeFn : (v) => String(v || '—');
  return entries.map((c) => {
    const parts = [`R${c.cycleNumber}`];
    if (c.scannedAt) parts.push(`Scan ${fmt(c.scannedAt)}`);
    if (c.confirmedAt) parts.push(`Deposited ${fmt(c.confirmedAt)}${c.confirmedByName ? ` (${c.confirmedByName})` : ''}`);
    if (c.releasedAt) parts.push(`Taken ${fmt(c.releasedAt)}${c.releaseReason ? ` [${c.releaseReason}]` : ''}`);
    else if (c.isActiveHold) parts.push('Held at Bench');
    return parts.join(' | ');
  }).join(' ; ');
};
