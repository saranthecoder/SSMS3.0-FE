const MAX_LABEL_LEN = 50;
const MAX_SECTION_LEN = 40;
const MAX_CUSTOM_SECTIONS = 10;

export const isValidSidebarPath = (p) => {
  if (typeof p !== 'string') return false;
  const trimmed = p.trim();
  return trimmed.startsWith('/') || /^#[a-zA-Z0-9_-]+$/.test(trimmed);
};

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
    ? Array.from(new Set(raw.pinnedPaths.filter(p => isValidSidebarPath(p))))
    : [];
  const pinnedSet = new Set(pinnedPaths);

  const hiddenPaths = Array.isArray(raw.hiddenPaths)
    ? Array.from(new Set(raw.hiddenPaths.filter(p => isValidSidebarPath(p) && !pinnedSet.has(p))))
    : [];

  const customLabels = {};
  if (raw.customLabels && typeof raw.customLabels === 'object' && !Array.isArray(raw.customLabels)) {
    for (const [pathKey, labelVal] of Object.entries(raw.customLabels)) {
      if (!isValidSidebarPath(pathKey) || typeof labelVal !== 'string') continue;
      const clean = labelVal.replace(/\s+/g, ' ').trim().slice(0, MAX_LABEL_LEN);
      if (clean) customLabels[pathKey] = clean;
    }
  }

  const customSections = Array.isArray(raw.customSections)
    ? Array.from(
        new Set(
          raw.customSections
            .filter(s => typeof s === 'string' && s.trim().startsWith('custom_'))
            .map(s => s.trim().slice(0, MAX_SECTION_LEN))
        )
      ).slice(0, MAX_CUSTOM_SECTIONS)
    : [];

  const customSectionNames = {};
  if (raw.customSectionNames && typeof raw.customSectionNames === 'object' && !Array.isArray(raw.customSectionNames)) {
    for (const [secKey, nameVal] of Object.entries(raw.customSectionNames)) {
      if (typeof secKey !== 'string' || typeof nameVal !== 'string') continue;
      const cleanSec = secKey.trim().slice(0, MAX_SECTION_LEN);
      const cleanName = nameVal.replace(/\s+/g, ' ').trim().slice(0, MAX_SECTION_LEN);
      if (cleanSec && cleanName) customSectionNames[cleanSec] = cleanName;
    }
  }

  const sectionAssignments = {};
  if (raw.sectionAssignments && typeof raw.sectionAssignments === 'object' && !Array.isArray(raw.sectionAssignments)) {
    for (const [pathKey, secKey] of Object.entries(raw.sectionAssignments)) {
      if (!isValidSidebarPath(pathKey) || typeof secKey !== 'string') continue;
      const cleanSec = secKey.trim().slice(0, MAX_SECTION_LEN);
      if (cleanSec) sectionAssignments[pathKey] = cleanSec;
    }
  }

  const orderedPathsBySection = {};
  if (raw.orderedPathsBySection && typeof raw.orderedPathsBySection === 'object' && !Array.isArray(raw.orderedPathsBySection)) {
    for (const [sec, paths] of Object.entries(raw.orderedPathsBySection)) {
      if (typeof sec !== 'string' || !Array.isArray(paths)) continue;
      const cleanSec = sec.trim().slice(0, MAX_SECTION_LEN);
      if (!cleanSec) continue;
      const cleanPaths = Array.from(new Set(paths.filter(p => isValidSidebarPath(p))));
      if (cleanPaths.length > 0) orderedPathsBySection[cleanSec] = cleanPaths;
    }
  }

  const sectionOrder = Array.isArray(raw.sectionOrder)
    ? Array.from(new Set(raw.sectionOrder.filter(s => typeof s === 'string' && s.trim()).map(s => s.trim().slice(0, MAX_SECTION_LEN))))
    : [];

  const isEmpty =
    pinnedPaths.length === 0 &&
    hiddenPaths.length === 0 &&
    Object.keys(customLabels).length === 0 &&
    customSections.length === 0 &&
    Object.keys(customSectionNames).length === 0 &&
    Object.keys(sectionAssignments).length === 0 &&
    Object.keys(orderedPathsBySection).length === 0 &&
    sectionOrder.length === 0;

  if (isEmpty) return null;

  return {
    pinnedPaths,
    hiddenPaths,
    customLabels,
    customSections,
    customSectionNames,
    sectionAssignments,
    orderedPathsBySection,
    sectionOrder
  };
};

/**
 * Applies user sidebar customizations (Quick Access pins, hidden buttons, custom labels,
 * custom sections, renamed sections, cross-section button shifts, per-section button order, and section order).
 */
export const applySidebarCustomization = (baseSections = [], rawPreferences = null) => {
  const safeBase = Array.isArray(baseSections) ? baseSections : [];
  const prefs = normalizeSidebarPreferences(rawPreferences);
  if (!prefs) return safeBase;

  const baseSectionByKey = new Map();
  const baseKeys = [];
  const linkByPath = new Map();
  const allBaseLinksOrdered = [];

  for (const sec of safeBase) {
    if (!sec?.label) continue;
    baseKeys.push(sec.label);
    baseSectionByKey.set(sec.label, sec);
    for (const link of sec.links || []) {
      if (link?.path && !linkByPath.has(link.path)) {
        const entry = { link, defaultSection: sec.label };
        linkByPath.set(link.path, entry);
        allBaseLinksOrdered.push(entry);
      }
    }
  }

  const baseKeySet = new Set(baseKeys);
  const customKeys = prefs.customSections.filter(k => !baseKeySet.has(k));
  const allSectionKeys = [...baseKeys, ...customKeys];
  const validSectionSet = new Set(allSectionKeys);

  // Group every link into its assigned section (or default section if not shifted)
  const linksByTargetSection = new Map(allSectionKeys.map(k => [k, []]));
  for (const { link, defaultSection } of allBaseLinksOrdered) {
    const assigned = prefs.sectionAssignments[link.path];
    const targetKey = assigned && validSectionSet.has(assigned) ? assigned : defaultSection;
    if (!linksByTargetSection.has(targetKey)) {
      linksByTargetSection.set(targetKey, []);
    }
    linksByTargetSection.get(targetKey).push(link);
  }

  const applyLabel = (link) => {
    const customName = prefs.customLabels[link.path];
    return customName
      ? { ...link, originalName: link.name, name: customName }
      : link;
  };

  // Order all sections (base + custom), appending newly added sections cleanly
  const secOrderIdx = new Map(prefs.sectionOrder.map((key, idx) => [key, idx]));
  const orderedSectionKeys = [...allSectionKeys].sort((a, b) => {
    const idxA = secOrderIdx.has(a) ? secOrderIdx.get(a) : Number.MAX_SAFE_INTEGER;
    const idxB = secOrderIdx.has(b) ? secOrderIdx.get(b) : Number.MAX_SAFE_INTEGER;
    if (idxA !== idxB) return idxA - idxB;
    return allSectionKeys.indexOf(a) - allSectionKeys.indexOf(b);
  });

  const hiddenSet = new Set(prefs.hiddenPaths);

  const builtSections = orderedSectionKeys
    .map(secKey => {
      const assignedLinks = linksByTargetSection.get(secKey) || [];
      const customPathOrder = prefs.orderedPathsBySection[secKey];
      let orderedLinks = assignedLinks;
      if (Array.isArray(customPathOrder) && customPathOrder.length > 0) {
        const orderIdx = new Map(customPathOrder.map((p, i) => [p, i]));
        orderedLinks = [...assignedLinks].sort((a, b) => {
          const iA = orderIdx.has(a.path) ? orderIdx.get(a.path) : Number.MAX_SAFE_INTEGER;
          const iB = orderIdx.has(b.path) ? orderIdx.get(b.path) : Number.MAX_SAFE_INTEGER;
          if (iA !== iB) return iA - iB;
          return assignedLinks.indexOf(a) - assignedLinks.indexOf(b);
        });
      }

      const visibleLinks = orderedLinks
        .filter(link => !hiddenSet.has(link.path))
        .map(applyLabel);

      if (visibleLinks.length === 0) return null;
      const baseMeta = baseSectionByKey.get(secKey) || {};
      const displayLabel = prefs.customSectionNames[secKey] || secKey;
      return {
        ...baseMeta,
        sectionKey: secKey,
        originalLabel: secKey,
        label: displayLabel,
        links: visibleLinks
      };
    })
    .filter(Boolean);

  // Safety guard: never leave sidebar completely empty
  if (builtSections.length === 0 && safeBase[0]?.links?.length > 0) {
    builtSections.push({
      ...safeBase[0],
      label: prefs.customSectionNames[safeBase[0].label] || safeBase[0].label,
      links: [applyLabel(safeBase[0].links[0])]
    });
  }

  // Build pinned Quick Access section at the top if any pinned paths match valid links
  const pinnedLinks = prefs.pinnedPaths
    .map(p => linkByPath.get(p)?.link)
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
