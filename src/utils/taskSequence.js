export const getISTDateStr = (date = new Date()) => {
  const istTime = new Date(new Date(date).toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));
  const year = istTime.getFullYear();
  const month = String(istTime.getMonth() + 1).padStart(2, '0');
  const day = String(istTime.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const addCalendarDays = (dateStr, delta) => {
  const d = new Date(`${dateStr}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
};

const getISTWeekday = (dateStr) => {
  const d = new Date(`${dateStr}T12:00:00+05:30`);
  return Number.isNaN(d.getTime()) ? null : d.getUTCDay();
};

const isTrainingDay = (dateStr, daysPerWeek = 6) => {
  const wd = getISTWeekday(dateStr);
  if (wd === null) return true;
  const dpw = Number(daysPerWeek) || 6;
  if (dpw >= 7) return true;
  if (dpw === 5) return wd !== 0 && wd !== 6;
  return wd !== 0;
};

export const countTrainingDayDelta = (fromDateStr, toDateStr, daysPerWeek = 6) => {
  if (!fromDateStr || !toDateStr || fromDateStr === toDateStr) return 0;
  const forward = toDateStr > fromDateStr;
  const step = forward ? 1 : -1;
  let cur = fromDateStr;
  let delta = 0;
  let guard = 0;
  while (cur !== toDateStr && guard < 3650) {
    cur = addCalendarDays(cur, step);
    if (isTrainingDay(cur, daysPerWeek)) delta += step;
    guard += 1;
  }
  return delta;
};

export const previewWeekAndDay = (config = {}, targetDate = new Date()) => {
  const daysPerWeek = [5, 6, 7].includes(Number(config?.daysPerWeek)) ? Number(config.daysPerWeek) : 6;
  const anchorWeek = Math.max(1, parseInt(config?.anchorWeek, 10) || 1);
  const anchorDay = Math.min(daysPerWeek, Math.max(1, parseInt(config?.anchorDay, 10) || 1));
  const autoAdvanceDaily = config?.autoAdvanceDaily !== false;
  const targetStr = getISTDateStr(targetDate);
  const anchorDateStr = (config?.anchorDateStr && /^\d{4}-\d{2}-\d{2}$/.test(config.anchorDateStr))
    ? config.anchorDateStr
    : targetStr;

  if (!autoAdvanceDaily || anchorDateStr === targetStr) {
    return { week: anchorWeek, day: anchorDay, prefix: `W${anchorWeek}D${anchorDay}` };
  }

  const delta = countTrainingDayDelta(anchorDateStr, targetStr, daysPerWeek);
  const zeroBased = Math.max(0, (anchorWeek - 1) * daysPerWeek + (anchorDay - 1) + delta);
  const week = Math.floor(zeroBased / daysPerWeek) + 1;
  const day = (zeroBased % daysPerWeek) + 1;
  return { week, day, prefix: `W${week}D${day}` };
};

export const formatClusterCodeSuffix = (clusterName = '') => {
  const raw = String(clusterName || '').trim();
  if (!raw) return '';
  const clusterMatch = raw.match(/^cluster\s*[-_:\s]*([a-z0-9_ ]+)$/i);
  const tokenRaw = clusterMatch ? clusterMatch[1] : raw;
  const cleanToken = tokenRaw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleanToken ? `C_${cleanToken}` : '';
};

export const buildSequentialTaskTitle = ({ week, day, taskNumber, clusterName = '' }) => {
  const w = Math.max(1, parseInt(week, 10) || 1);
  const d = Math.max(1, parseInt(day, 10) || 1);
  const t = Math.max(1, parseInt(taskNumber, 10) || 1);
  const suffix = formatClusterCodeSuffix(clusterName);
  return `W${w}D${d}T${t}${suffix}`;
};

export const parseSequentialTaskTitle = (title = '') => {
  const str = String(title || '').trim();
  const match = str.match(/^W(\d+)D(\d+)T(\d+)(?:\s*C_([A-Za-z0-9_]+))?(?:\s|[-:]|$)/i);
  if (!match) return null;
  return {
    week: Number(match[1]),
    day: Number(match[2]),
    taskNumber: Number(match[3]),
    clusterCode: match[4] ? `C_${match[4].toUpperCase()}` : ''
  };
};

export const resolveRowClusterMeta = (row, clusters = [], defaultClusterId = '') => {
  const byId = new Map((clusters || []).map(c => [String(c._id), c]));
  const byName = new Map((clusters || []).map(c => [String(c.name || '').trim().toLowerCase(), c]));

  if (row?.clusterId === 'common' || row?.clusterId === 'batch') {
    return { streamKey: 'common', clusterId: '', clusterName: '' };
  }
  if (row?.clusterId && byId.has(String(row.clusterId))) {
    const cl = byId.get(String(row.clusterId));
    return { streamKey: String(cl._id), clusterId: String(cl._id), clusterName: cl.name || '' };
  }
  if (row?.clusterName && String(row.clusterName).trim()) {
    const key = String(row.clusterName).trim().toLowerCase();
    if (key === 'all' || key === 'batch' || key === 'all clusters' || key === 'common') {
      return { streamKey: 'common', clusterId: '', clusterName: '' };
    }
    if (byName.has(key)) {
      const cl = byName.get(key);
      return { streamKey: String(cl._id), clusterId: String(cl._id), clusterName: cl.name || '' };
    }
    return { streamKey: `name:${key}`, clusterId: '', clusterName: String(row.clusterName).trim() };
  }
  if (defaultClusterId && byId.has(String(defaultClusterId))) {
    const cl = byId.get(String(defaultClusterId));
    return { streamKey: String(cl._id), clusterId: String(cl._id), clusterName: cl.name || '' };
  }
  return { streamKey: 'common', clusterId: '', clusterName: '' };
};

export const getNextNumberForRowStream = ({
  rows = [],
  streamKey = 'common',
  week,
  day,
  dbNextNumbers = {},
  clusters = [],
  defaultClusterId = ''
}) => {
  const w = Math.max(1, parseInt(week, 10) || 1);
  const d = Math.max(1, parseInt(day, 10) || 1);
  let maxVal = (Number(dbNextNumbers?.[streamKey]) || 1) - 1;

  for (const r of rows) {
    const meta = resolveRowClusterMeta(r, clusters, defaultClusterId);
    if (meta.streamKey !== streamKey) continue;
    const parsed = parseSequentialTaskTitle(r?.title || '');
    if (parsed && parsed.week === w && parsed.day === d && parsed.taskNumber > maxVal) {
      maxVal = parsed.taskNumber;
    }
  }
  return Math.max(1, maxVal + 1);
};

export const assignSequentialTitlesToRows = ({
  rows = [],
  week,
  day,
  dbNextNumbers = {},
  clusters = [],
  defaultClusterId = '',
  onlyEmpty = false
}) => {
  const w = Math.max(1, parseInt(week, 10) || 1);
  const d = Math.max(1, parseInt(day, 10) || 1);
  const counters = new Map();

  const getNextForStream = (streamKey) => {
    if (!counters.has(streamKey)) {
      counters.set(streamKey, Number(dbNextNumbers?.[streamKey]) || 1);
    }
    const val = counters.get(streamKey);
    counters.set(streamKey, val + 1);
    return val;
  };

  // Seed counters above manually kept rows when only filling empty rows
  if (onlyEmpty) {
    for (const r of rows) {
      if (!r?.title?.trim()) continue;
      const parsed = parseSequentialTaskTitle(r.title);
      if (parsed && parsed.week === w && parsed.day === d) {
        const meta = resolveRowClusterMeta(r, clusters, defaultClusterId);
        const curStart = counters.get(meta.streamKey) ?? (Number(dbNextNumbers?.[meta.streamKey]) || 1);
        if (parsed.taskNumber >= curStart) {
          counters.set(meta.streamKey, parsed.taskNumber + 1);
        }
      }
    }
  }

  return rows.map(row => {
    const meta = resolveRowClusterMeta(row, clusters, defaultClusterId);
    if (onlyEmpty && row.title && row.title.trim()) {
      return row;
    }
    const nextNum = getNextForStream(meta.streamKey);
    const seqTitle = buildSequentialTaskTitle({
      week: w,
      day: d,
      taskNumber: nextNum,
      clusterName: meta.clusterName
    });
    return {
      ...row,
      title: seqTitle
    };
  });
};
