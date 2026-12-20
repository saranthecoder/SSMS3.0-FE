/**
 * Normalizes task rich text descriptions to ensure high readability
 * across both light and dark mode themes, preventing low-contrast
 * text collisions caused by inline styles copied from external editors.
 */
export const sanitizeTaskHtml = (html) => {
  if (!html) return '';
  return html
    // Replace non-breaking spaces with normal spaces to allow natural responsive line breaks
    .replace(/&nbsp;/g, ' ')
    .replace(/\u00A0/g, ' ')
    // Replace black/near-black inline font colors with inherit so they follow theme text
    .replace(/color\s*:\s*(?:#000000|#000|#111111|#111|#1a1a1a|#222222|#222|#2d3748|#2c3e50|#333333|#333|#444444|#444|#1f2937|#111827|#0f172a|black|rgb\(\s*0\s*,\s*0\s*,\s*0\s*\)|rgb\(\s*15\s*,\s*23\s*,\s*42\s*\)|rgb\(\s*17\s*,\s*24\s*,\s*39\s*\)|rgb\(\s*31\s*,\s*41\s*,\s*55\s*\)|rgb\(\s*34\s*,\s*34\s*,\s*34\s*\)|rgb\(\s*51\s*,\s*51\s*,\s*51\s*\)|rgb\(\s*55\s*,\s*65\s*,\s*81\s*\)|rgb\(\s*68\s*,\s*68\s*,\s*68\s*\)|rgb\(\s*75\s*,\s*85\s*,\s*99\s*\))/gi, 'color: inherit')
    // Remove hardcoded white background highlights copied into rich text
    .replace(/background-color\s*:\s*(?:#ffffff|#fff|white|rgb\(\s*255\s*,\s*255\s*,\s*255\s*\))/gi, 'background-color: transparent')
    // Convert dark/murky greens to luminous emerald (#34d399) with bold weight
    .replace(/color\s*:\s*(?:#008000|#166534|#15803d|#2e7d32|#27ae60|rgb\(\s*0\s*,\s*128\s*,\s*0\s*\)|rgb\(\s*22\s*,\s*101\s*,\s*52\s*\)|rgb\(\s*21\s*,\s*128\s*,\s*61\s*\)|rgb\(\s*39\s*,\s*174\s*,\s*96\s*\)|rgb\(\s*46\s*,\s*125\s*,\s*50\s*\)|rgb\(\s*24\s*,\s*128\s*,\s*56\s*\))/gi, 'color: #34d399; font-weight: 600');
};

export const MAX_TEXT_SUBMISSION_LINES = 100;

/**
 * Counts logical text/code lines in a plain-text or rich-text (ReactQuill HTML) submission.
 */
export const countSubmissionTextLines = (rawContent) => {
  if (!rawContent || typeof rawContent !== 'string') return 0;

  let text = rawContent.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

  // Empty Quill paragraphs like <p><br></p> represent a single blank line
  text = text.replace(/<(?:p|div|li|h[1-6]|blockquote)[^>]*>\s*<br\s*\/?>\s*<\/(?:p|div|li|h[1-6]|blockquote)>/gi, '\n');

  // Convert explicit breaks and closing block tags to newlines
  text = text
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(?:p|div|li|h[1-6]|tr|blockquote|pre)>/gi, '\n');

  // Strip remaining HTML tags and decode common entities
  text = text
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\u00A0/g, ' ')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");

  const trimmedEnd = text.replace(/\n+$/g, '');
  if (!trimmedEnd.trim()) return 0;

  return trimmedEnd.split('\n').length;
};

export const MAX_URL_LENGTH = 2048;

/**
 * Validates that a link field contains strictly a single HTTP/HTTPS URL and not pasted code or plain text.
 */
export const validateSubmissionUrl = (rawUrl, fieldLabel = 'Submission Link') => {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    return {
      valid: false,
      message: `"${fieldLabel}" is required. Please enter a valid URL starting with https:// or http://.`
    };
  }

  const trimmed = rawUrl.trim();
  if (trimmed.length > MAX_URL_LENGTH) {
    return {
      valid: false,
      message: `"${fieldLabel}" is too long (max ${MAX_URL_LENGTH} characters).`
    };
  }

  if (/\s/.test(trimmed) || /[{}<>`]/.test(trimmed)) {
    return {
      valid: false,
      message: `Only a valid URL link is allowed in "${fieldLabel}" (code, spaces, and multi-line text are not permitted).`
    };
  }

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      valid: false,
      message: `Enter a complete, valid URL starting with https:// or http:// (do not paste code).`
    };
  }

  if (!['http:', 'https:'].includes(parsed.protocol)) {
    return {
      valid: false,
      message: `"${fieldLabel}" must start with https:// or http://.`
    };
  }

  const host = (parsed.hostname || '').toLowerCase();
  const isValidDomain = /^(?:[a-z0-9-]+\.)+[a-z]{2,}$/.test(host) || /^(?:\d{1,3}\.){3}\d{1,3}$/.test(host);
  if (!isValidDomain) {
    return {
      valid: false,
      message: `"${fieldLabel}" must contain a valid domain URL (e.g. https://github.com/... or https://drive.google.com/...).`
    };
  }

  return { valid: true, url: trimmed };
};

/**
 * Partition unlocked student tasks into `incompleteTasks` (unsubmitted or resubmit-requested)
 * and `completedTasks` (submitted or graded), along with an O(1) lookup Map by taskId.
 */
export const partitionStudentTasks = (tasks = [], submissions = []) => {
  const submissionByTaskId = new Map();
  for (const sub of submissions || []) {
    const tId = sub?.taskId?._id || sub?.taskId;
    if (!tId) continue;
    const key = String(tId);
    if (!submissionByTaskId.has(key)) {
      submissionByTaskId.set(key, sub);
    }
  }

  const incompleteTasks = [];
  const completedTasks = [];

  for (const task of tasks || []) {
    if (!task || task.isLocked) continue;
    const sub = submissionByTaskId.get(String(task._id));
    const isCompleted = Boolean(sub && sub.status !== 'resubmit');
    if (isCompleted) {
      completedTasks.push(task);
    } else {
      incompleteTasks.push(task);
    }
  }

  return {
    incompleteTasks,
    completedTasks,
    submissionByTaskId
  };
};

export const getISTDateStr = (date = new Date()) => {
  const istTime = new Date(date.toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));
  const y = istTime.getFullYear();
  const m = String(istTime.getMonth() + 1).padStart(2, '0');
  const d = String(istTime.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

export const isSundayIST = (dateStr = getISTDateStr()) => {
  if (!dateStr) return false;
  const d = new Date(`${String(dateStr).trim()}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.getUTCDay() === 0;
};

/**
 * Resolves whether a cached backend special-day payload applies to TODAY in IST.
 * Prevents stale Sunday/Festival flags from spilling over past midnight.
 */
export const resolveActiveSpecialDay = (payload = null, todayStr = getISTDateStr()) => {
  const payloadMatchesToday = Boolean(payload?.specialDateStr && payload.specialDateStr === todayStr);
  const isFestival = Boolean(
    payloadMatchesToday && (payload?.isFestivalSpecial || payload?.specialType === 'festival')
  );
  if (isFestival) {
    return {
      isSpecial: true,
      isFestival: true,
      isSunday: false,
      specialType: 'festival',
      theme: 'purple-gold',
      multiplier: Number(payload?.bonusMultiplier || 3),
      festivalName: payload?.festivalName || 'Festival Holiday'
    };
  }
  if (isSundayIST(todayStr)) {
    return {
      isSpecial: true,
      isFestival: false,
      isSunday: true,
      specialType: 'sunday',
      theme: 'gold',
      multiplier: 2,
      festivalName: null
    };
  }
  return {
    isSpecial: false,
    isFestival: false,
    isSunday: false,
    specialType: 'none',
    theme: null,
    multiplier: 1,
    festivalName: null
  };
};

export const isTaskFromTodayIST = (task, todayIST = getISTDateStr()) => {
  if (!task) return false;
  const effectiveRelease = task.allocationMeta?.scheduledAt || task.scheduledAt || task.createdAt;
  if (!effectiveRelease) return false;
  const parsed = new Date(effectiveRelease);
  if (Number.isNaN(parsed.getTime())) return false;
  return getISTDateStr(parsed) === todayIST;
};

/**
 * Summarizes today's unlocked tasks (Cluster A and Cluster B) by workloadCategory
 * and completion status (`allocated`, `completed`, `pending`).
 */
export const summarizeTodayTasksByCategory = (activeTasks = [], submissionByTaskId = null, todayIST = getISTDateStr()) => {
  const categoryCounts = {
    regular_classroom: { allocated: 0, completed: 0, pending: 0 },
    daily_wfh: { allocated: 0, completed: 0, pending: 0 },
    sunday_workload: { allocated: 0, completed: 0, pending: 0 },
    festival_holiday: { allocated: 0, completed: 0, pending: 0 }
  };

  let allocated = 0;
  let completed = 0;
  let pending = 0;
  let detectedClusterA = null;

  for (const task of activeTasks || []) {
    if (!task || task.isLocked) continue;
    if (!detectedClusterA && !task.allocationMeta && (task.clusterId?.name || task.clusterNameSnapshot)) {
      const rawName = String(task.clusterId?.name || task.clusterNameSnapshot || '');
      if (/cluster\s*a/i.test(rawName)) {
        detectedClusterA = { name: rawName, color: task.clusterId?.color || 'emerald' };
      }
    }

    if (!isTaskFromTodayIST(task, todayIST)) continue;

    const catKey = task.allocationMeta?.workloadCategory || task.workloadCategory || 'regular_classroom';
    const bucket = categoryCounts[catKey] || categoryCounts.regular_classroom;
    const sub = submissionByTaskId instanceof Map ? submissionByTaskId.get(String(task._id)) : null;
    const isDone = Boolean(sub && sub.status !== 'resubmit');

    allocated += 1;
    bucket.allocated += 1;
    if (isDone) {
      completed += 1;
      bucket.completed += 1;
    } else {
      pending += 1;
      bucket.pending += 1;
    }
  }

  return {
    cluster: detectedClusterA || { name: 'Cluster A', color: 'emerald' },
    categoryCounts,
    totals: {
      allocated,
      completed,
      pending,
      completionPercentage: allocated > 0 ? Math.round((completed / allocated) * 100) : 0
    }
  };
};
