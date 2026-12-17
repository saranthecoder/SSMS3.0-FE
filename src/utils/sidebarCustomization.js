const MAX_LABEL_LEN = 50;

export const getSidebarStorageKey = (user) => {
  if (!user) return 'ssms_sidebar_prefs_guest';
  const idPart = user._id || 'anon';
  const rolePart = user.role || 'student';
  return `ssms_sidebar_prefs_${rolePart}_${idPart}`;
};

export const loadLocalSidebarPreferences = (user) => {
  try {
    if (typeof window === 'undefined') return null;
    const raw = window.localStorage.getItem(getSidebarStorageKey(user));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
};

export const saveLocalSidebarPreferences = (user, preferences) => {
  try {
    if (typeof window === 'undefined') return;
    const key = getSidebarStorageKey(user);
    if (!preferences) {
      window.localStorage.removeItem(key);
    } else {
      window.localStorage.setItem(key, JSON.stringify(preferences));
    }
  } catch {
    // Ignore storage quota / private mode failures
  }
};

export const reorderArrayItem = (arr, fromIndex, toIndex) => {
  const list = Array.isArray(arr) ? [...arr] : [];
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= list.length ||
    toIndex >= list.length ||
    fromIndex === toIndex
  ) {
    return list;
  }
  const [moved] = list.splice(fromIndex, 1);
  list.splice(toIndex, 0, moved);
  return list;
};

export const normalizeSidebarPreferences = (raw) => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;

  const pinnedPaths = Array.isArray(raw.pinnedPaths)
    ? Array.from(new Set(raw.pinnedPaths.filter(p => typeof p === 'string' && p.startsWith('/'))))
    : [];
  const pinnedSet = new Set(pinnedPaths);

  const hiddenPaths = Array.isArray(raw.hiddenPaths)
    ? Array.from(new Set(raw.hiddenPaths.filter(p => typeof p === 'string' && p.startsWith('/') && !pinnedSet.has(p))))
    : [];

  const customLabels = {};
  if (raw.customLabels && typeof raw.customLabels === 'object' && !Array.isArray(raw.customLabels)) {
    for (const [pathKey, labelVal] of Object.entries(raw.customLabels)) {
      if (typeof pathKey !== 'string' || !pathKey.startsWith('/') || typeof labelVal !== 'string') continue;
      const clean = labelVal.replace(/\s+/g, ' ').trim().slice(0, MAX_LABEL_LEN);
      if (clean) customLabels[pathKey] = clean;
    }
  }

  const orderedPathsBySection = {};
  if (raw.orderedPathsBySection && typeof raw.orderedPathsBySection === 'object' && !Array.isArray(raw.orderedPathsBySection)) {
    for (const [sec, paths] of Object.entries(raw.orderedPathsBySection)) {
      if (typeof sec !== 'string' || !Array.isArray(paths)) continue;
      const cleanPaths = Array.from(new Set(paths.filter(p => typeof p === 'string' && p.startsWith('/'))));
      if (cleanPaths.length > 0) orderedPathsBySection[sec] = cleanPaths;
    }
  }

  const sectionOrder = Array.isArray(raw.sectionOrder)
    ? Array.from(new Set(raw.sectionOrder.filter(s => typeof s === 'string' && s.trim())))
    : [];

  const isEmpty =
    pinnedPaths.length === 0 &&
    hiddenPaths.length === 0 &&
    Object.keys(customLabels).length === 0 &&
    Object.keys(orderedPathsBySection).length === 0 &&
    sectionOrder.length === 0;

  if (isEmpty) return null;

  return {
    pinnedPaths,
    hiddenPaths,
    customLabels,
    orderedPathsBySection,
    sectionOrder
  };
};

/**
 * Applies user sidebar customizations (Quick Access pins, hidden buttons, custom labels,
 * per-section button order, and section order) on top of default role sections.
 */
export const applySidebarCustomization = (baseSections = [], rawPreferences = null) => {
  const safeBase = Array.isArray(baseSections) ? baseSections : [];
  const prefs = normalizeSidebarPreferences(rawPreferences);
  if (!prefs) return safeBase;

  const linkByPath = new Map();
  for (const sec of safeBase) {
    for (const link of sec.links || []) {
      if (link?.path && !linkByPath.has(link.path)) {
        linkByPath.set(link.path, link);
      }
    }
  }

  const applyLabel = (link) => {
    const customName = prefs.customLabels[link.path];
    return customName
      ? { ...link, originalName: link.name, name: customName }
      : link;
  };

  // Order sections cleanly, appending any newly released sections at the end
  const secOrderIdx = new Map(prefs.sectionOrder.map((label, idx) => [label, idx]));
  const orderedSections = [...safeBase].sort((a, b) => {
    const idxA = secOrderIdx.has(a.label) ? secOrderIdx.get(a.label) : Number.MAX_SAFE_INTEGER;
    const idxB = secOrderIdx.has(b.label) ? secOrderIdx.get(b.label) : Number.MAX_SAFE_INTEGER;
    if (idxA !== idxB) return idxA - idxB;
    return safeBase.indexOf(a) - safeBase.indexOf(b);
  });

  const hiddenSet = new Set(prefs.hiddenPaths);

  const builtSections = orderedSections
    .map(section => {
      const baseLinks = section.links || [];
      const customPathOrder = prefs.orderedPathsBySection[section.label];
      let orderedLinks = baseLinks;
      if (Array.isArray(customPathOrder) && customPathOrder.length > 0) {
        const orderIdx = new Map(customPathOrder.map((p, i) => [p, i]));
        orderedLinks = [...baseLinks].sort((a, b) => {
          const iA = orderIdx.has(a.path) ? orderIdx.get(a.path) : Number.MAX_SAFE_INTEGER;
          const iB = orderIdx.has(b.path) ? orderIdx.get(b.path) : Number.MAX_SAFE_INTEGER;
          if (iA !== iB) return iA - iB;
          return baseLinks.indexOf(a) - baseLinks.indexOf(b);
        });
      }

      const visibleLinks = orderedLinks
        .filter(link => !hiddenSet.has(link.path))
        .map(applyLabel);

      if (visibleLinks.length === 0) return null;
      return {
        ...section,
        links: visibleLinks
      };
    })
    .filter(Boolean);

  // Safety guard: never leave sidebar completely empty
  if (builtSections.length === 0 && safeBase[0]?.links?.length > 0) {
    builtSections.push({
      ...safeBase[0],
      links: [applyLabel(safeBase[0].links[0])]
    });
  }

  // Build pinned Quick Access section at the top if any pinned paths match valid links
  const pinnedLinks = prefs.pinnedPaths
    .map(p => linkByPath.get(p))
    .filter(Boolean)
    .map(link => ({ ...applyLabel(link), isPinnedQuickLink: true }));

  if (pinnedLinks.length > 0) {
    return [
      {
        label: 'Quick Access',
        isPinnedSection: true,
        links: pinnedLinks
      },
      ...builtSections
    ];
  }

  return builtSections;
};
