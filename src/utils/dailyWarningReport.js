const IST_TIMEZONE = 'Asia/Kolkata';

const istYmdFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: IST_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit'
});

const istDisplayDateFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: IST_TIMEZONE,
  day: '2-digit',
  month: 'short',
  year: 'numeric'
});

const istTimeFormatter = new Intl.DateTimeFormat('en-IN', {
  timeZone: IST_TIMEZONE,
  hour: '2-digit',
  minute: '2-digit',
  hour12: true
});

/**
 * Return the YYYY-MM-DD calendar date in IST for a Date/ISO timestamp.
 */
export const getISTDateStrFromDate = (dateInput = new Date()) => {
  const date = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(date.getTime())) return '';
  return istYmdFormatter.format(date);
};

/**
 * Format YYYY-MM-DD for display headers (e.g. "10 Dec 2026").
 */
export const formatISTReportDate = (dateStr) => {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr || '';
  return istDisplayDateFormatter.format(new Date(`${dateStr}T12:00:00Z`));
};

/**
 * Normalize whitespace/newlines into a single line so pasted WhatsApp rows never break awkwardly.
 */
export const normalizeSingleLineText = (value = '') =>
  String(value || '')
    .replace(/\s+/g, ' ')
    .trim();

/**
 * Filter warning cards issued on a target IST YYYY-MM-DD date, sorted chronologically.
 */
export const filterWarningsByISTDate = (
  warnings = [],
  targetDateStr = getISTDateStrFromDate(),
  { clusterId = 'all', studentClusterMap = {} } = {}
) => {
  const safeDate = targetDateStr || getISTDateStrFromDate();
  return (Array.isArray(warnings) ? warnings : [])
    .filter((w) => {
      if (!w?.createdAt) return false;
      if (getISTDateStrFromDate(w.createdAt) !== safeDate) return false;
      if (clusterId && clusterId !== 'all') {
        const sId = typeof w.studentId === 'object' && w.studentId !== null ? w.studentId._id : w.studentId;
        const clusterInfo = studentClusterMap[String(sId || '')];
        if (!clusterInfo || clusterInfo.clusterId !== clusterId) return false;
      }
      return true;
    })
    .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
};

/**
 * Group multiple warnings issued to the same student on the same day into one clean student summary.
 */
export const groupDailyWarningsByStudent = (warnings = [], studentClusterMap = {}) => {
  const byStudent = new Map();

  for (const w of Array.isArray(warnings) ? warnings : []) {
    const sId = typeof w.studentId === 'object' && w.studentId !== null ? w.studentId._id : w.studentId;
    const key = String(sId || w.studentRollNumber || w.studentName || w._id || '');
    const clusterName = studentClusterMap[String(sId || '')]?.clusterName || '';
    const cardNo = Math.max(1, Number(w.cardNumber) || 1);
    const reason = normalizeSingleLineText(w.reason || w.category || 'Disciplinary notice');
    const coins = Number(w.coinsDeducted) || 0;
    const issuer = normalizeSingleLineText(w.issuedByName || 'Mentor');

    if (!byStudent.has(key)) {
      byStudent.set(key, {
        key,
        studentName: normalizeSingleLineText(w.studentName || 'Student'),
        rollNumber: normalizeSingleLineText(w.studentRollNumber || ''),
        clusterName,
        batchName: normalizeSingleLineText(w.batchName || ''),
        maxCardNumber: cardNo,
        triggeredBlock: Boolean(w.triggeredBlock),
        totalCoinsDeducted: coins,
        reasons: reason ? [reason] : [],
        categories: w.category ? [normalizeSingleLineText(w.category)] : [],
        issuers: issuer ? [issuer] : [],
        entries: [w]
      });
    } else {
      const existing = byStudent.get(key);
      existing.maxCardNumber = Math.max(existing.maxCardNumber, cardNo);
      existing.triggeredBlock = existing.triggeredBlock || Boolean(w.triggeredBlock);
      existing.totalCoinsDeducted += coins;
      if (reason && !existing.reasons.includes(reason)) {
        existing.reasons.push(reason);
      }
      if (w.category) {
        const cat = normalizeSingleLineText(w.category);
        if (cat && !existing.categories.includes(cat)) existing.categories.push(cat);
      }
      if (issuer && !existing.issuers.includes(issuer)) {
        existing.issuers.push(issuer);
      }
      existing.entries.push(w);
    }
  }

  return Array.from(byStudent.values()).sort((a, b) => {
    if (a.triggeredBlock !== b.triggeredBlock) return a.triggeredBlock ? -1 : 1;
    if (b.maxCardNumber !== a.maxCardNumber) return b.maxCardNumber - a.maxCardNumber;
    return a.studentName.localeCompare(b.studentName);
  });
};

/**
 * Build a clean WhatsApp-ready text block of today's warning card records
 * grouped by student and warning level so higher authorities can scan it immediately.
 */
export const buildDailyWarningWhatsAppText = ({
  warnings = [],
  targetDateStr = getISTDateStrFromDate(),
  batchLabel = 'All Assigned Batches',
  clusterLabel = '',
  maxWarningsLimit = 3,
  studentClusterMap = {},
  includeBatchPerRow = false,
  formatMode = 'compact'
} = {}) => {
  const dateDisplay = formatISTReportDate(targetDateStr);
  const safeMax = Math.max(1, Number(maxWarningsLimit) || 3);
  const list = Array.isArray(warnings) ? warnings : [];
  const totalBlocked = list.filter((w) => Boolean(w.triggeredBlock)).length;
  const totalCoins = list.reduce((sum, w) => sum + (Number(w.coinsDeducted) || 0), 0);

  if (list.length === 0) {
    return [
      '*DAILY WARNING REPORT*',
      `Date: ${dateDisplay}`,
      `Batch: ${batchLabel}`,
      ...(clusterLabel ? [`Cluster: ${clusterLabel}`] : []),
      'Status: All Clear (No warning cards issued today)'
    ].join('\n');
  }

  const groupedStudents = groupDailyWarningsByStudent(list, studentClusterMap);
  const uniqueIssuers = Array.from(
    new Set(list.map((w) => normalizeSingleLineText(w.issuedByName || '')).filter(Boolean))
  );
  const blockedStudentCount = groupedStudents.filter(
    (s) => s.triggeredBlock || s.maxCardNumber >= safeMax
  ).length;

  const lines = [
    '*DAILY WARNING REPORT*',
    `Date: ${dateDisplay}`,
    `Batch: ${batchLabel}`,
    ...(clusterLabel ? [`Cluster: ${clusterLabel}`] : []),
    `Students: ${groupedStudents.length}`,
    `Warnings Today: ${list.length}`,
    `Blocked Panels: ${blockedStudentCount || totalBlocked}`
  ];

  if (formatMode === 'detailed' && totalCoins > 0) {
    lines.push(`Coins Deducted: -${totalCoins.toLocaleString()}`);
  }

  if (uniqueIssuers.length === 1) {
    lines.push(`Issued By: ${uniqueIssuers[0]}`);
  } else if (uniqueIssuers.length > 1) {
    lines.push(`Issued By: ${uniqueIssuers.join(', ')}`);
  }

  if (formatMode === 'detailed') {
    lines.push('');
    groupedStudents.forEach((st, idx) => {
      const meta = [st.rollNumber, st.clusterName, includeBatchPerRow ? st.batchName : '']
        .filter(Boolean)
        .join(', ');
      const metaStr = meta ? ` (${meta})` : '';
      const statusTag = (st.triggeredBlock || st.maxCardNumber >= safeMax)
        ? `W${st.maxCardNumber}/${safeMax} - BLOCKED`
        : `W${st.maxCardNumber}/${safeMax}`;
      const times = Array.from(
        new Set(
          st.entries
            .map((e) => (e.createdAt ? istTimeFormatter.format(new Date(e.createdAt)) : ''))
            .filter(Boolean)
        )
      );

      lines.push(`${idx + 1}. *${st.studentName}*${metaStr}`);
      lines.push(`   Status: ${statusTag}`);
      st.reasons.forEach((r) => lines.push(`   - ${r}`));
      if (st.totalCoinsDeducted > 0) {
        lines.push(`   Coins Deducted: -${st.totalCoinsDeducted.toLocaleString()}`);
      }
      if (times.length > 0) {
        lines.push(`   Time: ${times.join(', ')}`);
      }
      if (uniqueIssuers.length > 1 && st.issuers.length > 0) {
        lines.push(`   By: ${st.issuers.join(', ')}`);
      }
      if (idx < groupedStudents.length - 1) {
        lines.push('');
      }
    });
    return lines.join('\n');
  }

  // Group into clear severity tiers, each student & reason on its own clean line
  const tierOrder = [];
  const tiers = new Map();

  for (const st of groupedStudents) {
    const isBlockedTier = st.triggeredBlock || st.maxCardNumber >= safeMax;
    const tierKey = isBlockedTier ? 'blocked' : `warn_${st.maxCardNumber}`;
    if (!tiers.has(tierKey)) {
      let tierTitle;
      if (isBlockedTier) {
        tierTitle = `*${safeMax}/${safeMax} WARNINGS (PANEL BLOCKED)*`;
      } else if (st.maxCardNumber === safeMax - 1 && safeMax >= 2) {
        tierTitle = `*${st.maxCardNumber}/${safeMax} WARNINGS (AT RISK)*`;
      } else {
        tierTitle = `*${st.maxCardNumber}/${safeMax} WARNING${st.maxCardNumber > 1 ? 'S' : ''}*`;
      }
      tiers.set(tierKey, { title: tierTitle, items: [] });
      tierOrder.push(tierKey);
    }
    tiers.get(tierKey).items.push(st);
  }

  let runningNo = 1;
  for (const tierKey of tierOrder) {
    const group = tiers.get(tierKey);
    lines.push('');
    lines.push(group.title);
    group.items.forEach((st, itemIdx) => {
      const meta = [st.rollNumber, st.clusterName, includeBatchPerRow ? st.batchName : '']
        .filter(Boolean)
        .join(', ');
      const metaStr = meta ? ` (${meta})` : '';
      lines.push(`${runningNo}. *${st.studentName}*${metaStr}`);
      for (const reasonLine of st.reasons) {
        lines.push(`   - ${reasonLine}`);
      }
      if (itemIdx < group.items.length - 1) {
        lines.push('');
      }
      runningNo += 1;
    });
  }

  return lines.join('\n');
};
