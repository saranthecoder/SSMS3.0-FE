import { useState, useEffect, useMemo, useRef } from 'react';
import {
  X,
  Star,
  Eye,
  EyeOff,
  ChevronUp,
  ChevronDown,
  RotateCcw,
  Save,
  Search,
  Loader2,
  Sliders,
  FolderPlus,
  Trash2,
  Pencil,
  ArrowRightLeft,
  GripVertical,
  Plus,
  Check
} from 'lucide-react';
import { normalizeSidebarPreferences, reorderArrayItem } from '../utils/sidebarCustomization';

const MAX_CUSTOM_SECTIONS = 10;

const SidebarEditorModal = ({
  isOpen,
  onClose,
  baseSections = [],
  initialPreferences = null,
  roleLabel = 'Panel',
  onSave
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [pinnedPaths, setPinnedPaths] = useState([]);
  const [hiddenPaths, setHiddenPaths] = useState([]);
  const [customLabels, setCustomLabels] = useState({});
  const [customSections, setCustomSections] = useState([]);
  const [customSectionNames, setCustomSectionNames] = useState({});
  const [sectionAssignments, setSectionAssignments] = useState({});
  const [orderedPathsBySection, setOrderedPathsBySection] = useState({});
  const [sectionOrder, setSectionOrder] = useState([]);
  const [newSectionName, setNewSectionName] = useState('');
  const [sectionFeedback, setSectionFeedback] = useState('');
  const [activeAddPickerSec, setActiveAddPickerSec] = useState(null);
  const [draggedLink, setDraggedLink] = useState(null); // { path, fromSecKey }
  const [dragOverSecKey, setDragOverSecKey] = useState(null);
  const [saving, setSaving] = useState(false);

  const wasOpenRef = useRef(false);
  const latestPropsRef = useRef({ baseSections, initialPreferences });
  latestPropsRef.current = { baseSections, initialPreferences };

  const linkByPath = useMemo(() => {
    const map = new Map();
    for (const sec of baseSections || []) {
      for (const link of sec.links || []) {
        if (link?.path && !map.has(link.path)) {
          map.set(link.path, { ...link, sectionLabel: sec.label });
        }
      }
    }
    return map;
  }, [baseSections]);

  // Initialize editor state ONLY when the modal transitions from closed -> open,
  // so background re-renders in Layout.jsx (polling, timers, sockets) never wipe unsaved edits/new sections.
  useEffect(() => {
    if (!isOpen) {
      wasOpenRef.current = false;
      return;
    }
    if (wasOpenRef.current) return;
    wasOpenRef.current = true;

    const { baseSections: initBase, initialPreferences: initPrefs } = latestPropsRef.current;
    const normalized = normalizeSidebarPreferences(initPrefs);
    const defaultSections = (initBase || []).map(s => s.label).filter(Boolean);
    const baseKeySet = new Set(defaultSections);
    const savedCustomSections = (normalized?.customSections || []).filter(k => !baseKeySet.has(k));
    const allKeys = [...defaultSections, ...savedCustomSections];
    const validKeySet = new Set(allKeys);

    const secIdxMap = new Map((normalized?.sectionOrder || []).map((l, i) => [l, i]));
    const mergedSectionOrder = [...allKeys].sort((a, b) => {
      const iA = secIdxMap.has(a) ? secIdxMap.get(a) : Number.MAX_SAFE_INTEGER;
      const iB = secIdxMap.has(b) ? secIdxMap.get(b) : Number.MAX_SAFE_INTEGER;
      if (iA !== iB) return iA - iB;
      return allKeys.indexOf(a) - allKeys.indexOf(b);
    });

    const nextAssignments = {};
    const groupedDefaults = new Map(allKeys.map(k => [k, []]));
    for (const sec of initBase || []) {
      for (const link of sec.links || []) {
        if (!link?.path) continue;
        const rawTarget = normalized?.sectionAssignments?.[link.path];
        const target = rawTarget && validKeySet.has(rawTarget) ? rawTarget : sec.label;
        if (target !== sec.label) {
          nextAssignments[link.path] = target;
        }
        if (!groupedDefaults.has(target)) groupedDefaults.set(target, []);
        groupedDefaults.get(target).push(link.path);
      }
    }

    const mergedPathsBySec = {};
    for (const key of allKeys) {
      const assignedPaths = groupedDefaults.get(key) || [];
      const savedOrder = normalized?.orderedPathsBySection?.[key] || [];
      const idxMap = new Map(savedOrder.map((p, i) => [p, i]));
      mergedPathsBySec[key] = [...assignedPaths].sort((a, b) => {
        const iA = idxMap.has(a) ? idxMap.get(a) : Number.MAX_SAFE_INTEGER;
        const iB = idxMap.has(b) ? idxMap.get(b) : Number.MAX_SAFE_INTEGER;
        if (iA !== iB) return iA - iB;
        return assignedPaths.indexOf(a) - assignedPaths.indexOf(b);
      });
    }

    setPinnedPaths(normalized?.pinnedPaths || []);
    setHiddenPaths(normalized?.hiddenPaths || []);
    setCustomLabels(normalized?.customLabels || {});
    setCustomSections(savedCustomSections);
    setCustomSectionNames(normalized?.customSectionNames || {});
    setSectionAssignments(nextAssignments);
    setOrderedPathsBySection(mergedPathsBySec);
    setSectionOrder(mergedSectionOrder);
    setSearchQuery('');
    setNewSectionName('');
    setSectionFeedback('');
    setActiveAddPickerSec(null);
    setDraggedLink(null);
    setDragOverSecKey(null);
  }, [isOpen]);

  const pathCurrentSectionMap = useMemo(() => {
    const map = new Map();
    for (const secKey of sectionOrder) {
      for (const p of orderedPathsBySection[secKey] || []) {
        map.set(p, secKey);
      }
    }
    return map;
  }, [sectionOrder, orderedPathsBySection]);

  if (!isOpen) return null;

  const totalLinks = linkByPath.size;
  const visibleCount = Math.max(0, totalLinks - hiddenPaths.length);
  const pinnedSet = new Set(pinnedPaths);
  const hiddenSet = new Set(hiddenPaths);
  const q = searchQuery.trim().toLowerCase();

  const getSectionDisplayName = (secKey) => customSectionNames[secKey] || secKey;

  const togglePin = (path) => {
    setPinnedPaths(prev => (
      prev.includes(path) ? prev.filter(p => p !== path) : [...prev, path]
    ));
    setHiddenPaths(prev => prev.filter(p => p !== path));
  };

  const toggleHide = (path) => {
    if (hiddenSet.has(path)) {
      setHiddenPaths(prev => prev.filter(p => p !== path));
      return;
    }
    if (visibleCount <= 1) return;
    setPinnedPaths(prev => prev.filter(p => p !== path));
    setHiddenPaths(prev => [...prev, path]);
  };

  const moveSection = (index, delta) => {
    setSectionOrder(prev => reorderArrayItem(prev, index, index + delta));
  };

  const moveLinkInSection = (secKey, index, delta) => {
    setOrderedPathsBySection(prev => ({
      ...prev,
      [secKey]: reorderArrayItem(prev[secKey] || [], index, index + delta)
    }));
  };

  const movePinnedLink = (index, delta) => {
    setPinnedPaths(prev => reorderArrayItem(prev, index, index + delta));
  };

  const handleCreateSection = () => {
    const cleanName = newSectionName.replace(/\s+/g, ' ').trim().slice(0, 40);
    if (!cleanName) {
      setSectionFeedback('Enter a section name first.');
      return;
    }
    if (customSections.length >= MAX_CUSTOM_SECTIONS) {
      setSectionFeedback(`Maximum ${MAX_CUSTOM_SECTIONS} custom sections reached.`);
      return;
    }

    const existingNames = new Set(sectionOrder.map(k => getSectionDisplayName(k).toLowerCase()));
    if (existingNames.has(cleanName.toLowerCase())) {
      setSectionFeedback(`A section named "${cleanName}" already exists.`);
      return;
    }

    const slug = cleanName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 18) || 'section';
    const newKey = `custom_${slug}_${Date.now().toString(36).slice(-4)}`.slice(0, 40);

    setCustomSections(prev => [...prev, newKey]);
    setCustomSectionNames(prev => ({ ...prev, [newKey]: cleanName }));
    setOrderedPathsBySection(prev => ({ ...prev, [newKey]: [] }));
    setSectionOrder(prev => [newKey, ...prev]);
    setNewSectionName('');
    setSectionFeedback('');
    setSearchQuery('');
    setActiveAddPickerSec(newKey);
  };

  const handleRenameSection = (secKey, nextName) => {
    const sliced = nextName.slice(0, 40);
    const isCustom = secKey.startsWith('custom_');
    setCustomSectionNames(prev => {
      const next = { ...prev };
      if (!isCustom && (!sliced.trim() || sliced.trim() === secKey)) {
        delete next[secKey];
      } else if (isCustom && !sliced.trim()) {
        next[secKey] = 'Custom Section';
      } else {
        next[secKey] = sliced;
      }
      return next;
    });
  };

  const clearSectionRename = (secKey) => {
    setCustomSectionNames(prev => {
      const next = { ...prev };
      delete next[secKey];
      return next;
    });
  };

  const handleDeleteCustomSection = (secKey) => {
    if (!secKey.startsWith('custom_')) return;
    const pathsToRestore = orderedPathsBySection[secKey] || [];

    if (activeAddPickerSec === secKey) setActiveAddPickerSec(null);
    setCustomSections(prev => prev.filter(k => k !== secKey));
    setSectionOrder(prev => prev.filter(k => k !== secKey));
    setCustomSectionNames(prev => {
      const next = { ...prev };
      delete next[secKey];
      return next;
    });
    setSectionAssignments(prev => {
      const next = { ...prev };
      for (const p of pathsToRestore) {
        delete next[p];
      }
      return next;
    });
    setOrderedPathsBySection(prev => {
      const next = { ...prev };
      delete next[secKey];
      for (const p of pathsToRestore) {
        const origSec = linkByPath.get(p)?.sectionLabel;
        if (origSec) {
          const list = next[origSec] || [];
          if (!list.includes(p)) {
            next[origSec] = [...list, p];
          }
        }
      }
      return next;
    });
  };

  const handleShiftLinkToSection = (path, fromSecKey, toSecKey) => {
    const resolvedFrom = fromSecKey || pathCurrentSectionMap.get(path);
    if (!toSecKey || !resolvedFrom || resolvedFrom === toSecKey) return;
    const defaultSec = linkByPath.get(path)?.sectionLabel;

    setOrderedPathsBySection(prev => {
      const next = { ...prev };
      next[resolvedFrom] = (next[resolvedFrom] || []).filter(p => p !== path);
      const destList = (next[toSecKey] || []).filter(p => p !== path);
      next[toSecKey] = [...destList, path];
      return next;
    });

    setSectionAssignments(prev => {
      const next = { ...prev };
      if (toSecKey === defaultSec) {
        delete next[path];
      } else {
        next[path] = toSecKey;
      }
      return next;
    });
    // Also auto-unhide a button when explicitly moved into a section so it shows immediately!
    setHiddenPaths(prev => prev.filter(p => p !== path));
  };

  const handleLabelChange = (path, nextVal) => {
    const orig = linkByPath.get(path)?.name || '';
    const cleaned = nextVal.slice(0, 50);
    setCustomLabels(prev => {
      const next = { ...prev };
      if (!cleaned.trim() || cleaned.trim() === orig) {
        delete next[path];
      } else {
        next[path] = cleaned;
      }
      return next;
    });
  };

  const clearCustomLabel = (path) => {
    setCustomLabels(prev => {
      const next = { ...prev };
      delete next[path];
      return next;
    });
  };

  const handleResetDefaults = () => {
    const defaultSectionsOrder = (baseSections || []).map(s => s.label);
    const defaultPathsBySec = {};
    for (const sec of baseSections || []) {
      defaultPathsBySec[sec.label] = (sec.links || []).map(l => l.path);
    }
    setPinnedPaths([]);
    setHiddenPaths([]);
    setCustomLabels({});
    setCustomSections([]);
    setCustomSectionNames({});
    setSectionAssignments({});
    setOrderedPathsBySection(defaultPathsBySec);
    setSectionOrder(defaultSectionsOrder);
    setNewSectionName('');
    setSectionFeedback('');
    setActiveAddPickerSec(null);
  };

  const handleSave = async () => {
    const defaultSectionKeys = (baseSections || []).map(s => s.label);
    const isDefaultSectionOrder =
      customSections.length === 0 &&
      sectionOrder.length === defaultSectionKeys.length &&
      sectionOrder.every((s, i) => s === defaultSectionKeys[i]);

    const cleanedOrderedBySec = {};
    for (const secKey of sectionOrder) {
      const currentOrder = orderedPathsBySection[secKey] || [];
      if (currentOrder.length === 0) continue;
      if (secKey.startsWith('custom_')) {
        cleanedOrderedBySec[secKey] = currentOrder;
        continue;
      }
      const baseSec = (baseSections || []).find(s => s.label === secKey);
      const defaultOrder = (baseSec?.links || []).map(l => l.path);
      const differs =
        currentOrder.length !== defaultOrder.length ||
        currentOrder.some((p, i) => p !== defaultOrder[i]);
      if (differs) cleanedOrderedBySec[secKey] = currentOrder;
    }

    const payload = normalizeSidebarPreferences({
      pinnedPaths,
      hiddenPaths,
      customLabels,
      customSections,
      customSectionNames,
      sectionAssignments,
      orderedPathsBySection: cleanedOrderedBySec,
      sectionOrder: isDefaultSectionOrder ? [] : sectionOrder
    });

    setSaving(true);
    try {
      await onSave?.(payload);
      onClose?.();
    } finally {
      setSaving(false);
    }
  };

  const validPinned = pinnedPaths.filter(p => linkByPath.has(p));
  const allKnownLinks = Array.from(linkByPath.values());

  return (
    <div className="fixed inset-0 z-[10050] bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden text-xs">
        {/* Modal Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 bg-slate-50/70 dark:bg-slate-950/40">
          <div className="min-w-0">
            <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
              <Sliders size={17} className="text-theme-primary" />
              Customize {roleLabel} Sidebar Buttons
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Create or rename sections, drag or use Move to shift buttons between sections, pin favorites, or hide tabs.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        {/* Search, New Section & Quick Stats Bar */}
        <div className="px-5 py-3 border-b border-slate-200/80 dark:border-slate-800 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="relative flex-1 min-w-[200px]">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search sidebar buttons or sections..."
                className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-theme-primary/40"
              />
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold text-[11px]">
                {visibleCount}/{totalLinks} Shown
              </span>
              {validPinned.length > 0 && (
                <span className="px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60 font-bold text-[11px]">
                  {validPinned.length} Pinned
                </span>
              )}
              <button
                type="button"
                onClick={handleResetDefaults}
                className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 font-bold inline-flex items-center gap-1 cursor-pointer text-[11px]"
              >
                <RotateCcw size={12} />
                Reset Default
              </button>
            </div>
          </div>

          {/* Create New Section Row */}
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 pt-0.5">
            <div className="relative flex-1 min-w-[200px]">
              <FolderPlus size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-indigo-500" />
              <input
                type="text"
                value={newSectionName}
                onChange={(e) => {
                  setNewSectionName(e.target.value);
                  if (sectionFeedback) setSectionFeedback('');
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleCreateSection();
                  }
                }}
                maxLength={40}
                placeholder="New section name (e.g. Daily Tools)..."
                className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-indigo-200/70 dark:border-indigo-800/50 bg-indigo-50/40 dark:bg-indigo-950/20 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
              />
            </div>
            <button
              type="button"
              onClick={handleCreateSection}
              disabled={!newSectionName.trim() || customSections.length >= MAX_CUSTOM_SECTIONS}
              className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white font-black inline-flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed shrink-0 text-[11px]"
            >
              <FolderPlus size={13} />
              Create Section
            </button>
          </div>
          {sectionFeedback && (
            <p className="text-[11px] font-bold text-rose-500 dark:text-rose-400 px-1">
              {sectionFeedback}
            </p>
          )}
        </div>

        {/* Scrollable Customization Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 custom-scrollbar">
          {/* Pinned Quick Access Preview */}
          {validPinned.length > 0 && !q && (
            <div className="p-3.5 rounded-2xl bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200/80 dark:border-amber-800/50 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-black uppercase tracking-wider text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
                  <Star size={12} className="fill-amber-500 text-amber-500" />
                  Quick Access (Pinned at Top)
                </span>
                <span className="text-[10px] text-amber-700/80 dark:text-amber-300/80 font-semibold">
                  Order pinned buttons
                </span>
              </div>
              <div className="space-y-1.5">
                {validPinned.map((p, idx) => {
                  const item = linkByPath.get(p);
                  if (!item) return null;
                  const label = customLabels[p] ?? item.name;
                  return (
                    <div key={p} className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-amber-200/70 dark:border-amber-900/40">
                      <div className="flex items-center gap-2 min-w-0 font-bold text-slate-800 dark:text-slate-100 truncate">
                        <span className="text-amber-500 shrink-0">{item.icon}</span>
                        <span className="truncate">{label}</span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => movePinnedLink(idx, -1)}
                          className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                          title="Move up"
                        >
                          <ChevronUp size={13} />
                        </button>
                        <button
                          type="button"
                          disabled={idx === validPinned.length - 1}
                          onClick={() => movePinnedLink(idx, 1)}
                          className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                          title="Move down"
                        >
                          <ChevronDown size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => togglePin(p)}
                          className="px-2 py-0.5 rounded-lg text-[10px] font-bold text-amber-700 dark:text-amber-300 bg-amber-100 dark:bg-amber-950/60 hover:bg-amber-200 cursor-pointer"
                        >
                          Unpin
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Sections & Links */}
          {sectionOrder.map((secKey, sIdx) => {
            const pathList = orderedPathsBySection[secKey] || [];
            const secDisplayName = getSectionDisplayName(secKey);
            const isCustomSec = secKey.startsWith('custom_');
            const isSecRenamed = !isCustomSec && Boolean(customSectionNames[secKey] && customSectionNames[secKey].trim() !== secKey);
            const isPickerOpen = activeAddPickerSec === secKey;
            const isDragTarget = dragOverSecKey === secKey && draggedLink?.fromSecKey !== secKey;

            const filteredPaths = pathList.filter(p => {
              const link = linkByPath.get(p);
              if (!link) return false;
              if (!q) return true;
              const currentName = (customLabels[p] ?? link.name).toLowerCase();
              return (
                currentName.includes(q) ||
                link.name.toLowerCase().includes(q) ||
                secDisplayName.toLowerCase().includes(q) ||
                secKey.toLowerCase().includes(q)
              );
            });

            if (q && filteredPaths.length === 0 && !secDisplayName.toLowerCase().includes(q)) return null;

            const secVisibleCount = pathList.filter(p => !hiddenSet.has(p)).length;

            return (
              <div
                key={secKey}
                onDragOver={(e) => {
                  if (!draggedLink || draggedLink.fromSecKey === secKey) return;
                  e.preventDefault();
                  if (dragOverSecKey !== secKey) setDragOverSecKey(secKey);
                }}
                onDragLeave={() => {
                  if (dragOverSecKey === secKey) setDragOverSecKey(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (draggedLink && draggedLink.fromSecKey !== secKey) {
                    handleShiftLinkToSection(draggedLink.path, draggedLink.fromSecKey, secKey);
                  }
                  setDraggedLink(null);
                  setDragOverSecKey(null);
                }}
                className={`rounded-2xl border overflow-hidden transition-all ${
                  isDragTarget
                    ? 'border-emerald-400 ring-2 ring-emerald-500/50 bg-emerald-500/10'
                    : isCustomSec
                    ? 'border-indigo-400/60 dark:border-indigo-600/60 bg-indigo-50/20 dark:bg-indigo-950/15'
                    : 'border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/30'
                }`}
              >
                {/* Section Header with Editable Name, Move Buttons Here, Order & Delete */}
                <div className="px-3.5 py-2.5 bg-slate-100/70 dark:bg-slate-800/60 border-b border-slate-200/70 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-1 min-w-[180px]">
                    <Pencil size={12} className="text-slate-400 shrink-0" />
                    <input
                      type="text"
                      value={secDisplayName}
                      onChange={(e) => handleRenameSection(secKey, e.target.value)}
                      maxLength={40}
                      aria-label={`Rename section ${secDisplayName}`}
                      className="px-2 py-0.5 rounded-lg border border-transparent hover:border-slate-300 dark:hover:border-slate-600 focus:border-indigo-500 bg-transparent focus:bg-white dark:focus:bg-slate-900 text-[11px] font-black uppercase tracking-wider text-slate-800 dark:text-slate-100 focus:outline-none min-w-[110px] max-w-[200px]"
                    />
                    {isCustomSec && (
                      <span className="px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 text-[9px] font-black uppercase shrink-0">
                        New
                      </span>
                    )}
                    {isSecRenamed && (
                      <button
                        type="button"
                        onClick={() => clearSectionRename(secKey)}
                        className="text-[10px] font-bold text-indigo-500 hover:underline cursor-pointer shrink-0"
                        title={`Reset to "${secKey}"`}
                      >
                        Reset
                      </button>
                    )}
                    <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 shrink-0">
                      {pathList.length === 0 ? 'Empty' : `${secVisibleCount}/${pathList.length} shown`}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {sectionOrder.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setActiveAddPickerSec(isPickerOpen ? null : secKey)}
                        className={`px-2.5 py-1 rounded-lg border text-[10px] font-black inline-flex items-center gap-1 cursor-pointer transition-colors ${
                          isPickerOpen
                            ? 'bg-indigo-600 border-indigo-500 text-white'
                            : 'bg-indigo-500/15 border-indigo-400/40 text-indigo-600 dark:text-indigo-300 hover:bg-indigo-500/25'
                        }`}
                        title="Pick any buttons from other sections to move into this section"
                      >
                        <Plus size={11} />
                        {isPickerOpen ? 'Done Picking' : 'Move Buttons Here'}
                      </button>
                    )}

                    {!q && (
                      <>
                        <button
                          type="button"
                          disabled={sIdx === 0}
                          onClick={() => moveSection(sIdx, -1)}
                          className="p-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-800 dark:hover:text-white disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                          title="Move section up"
                        >
                          <ChevronUp size={12} />
                        </button>
                        <button
                          type="button"
                          disabled={sIdx === sectionOrder.length - 1}
                          onClick={() => moveSection(sIdx, 1)}
                          className="p-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-800 dark:hover:text-white disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                          title="Move section down"
                        >
                          <ChevronDown size={12} />
                        </button>
                      </>
                    )}
                    {isCustomSec && (
                      <button
                        type="button"
                        onClick={() => handleDeleteCustomSection(secKey)}
                        className="p-1 rounded-lg bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-800/60 text-rose-500 hover:bg-rose-500 hover:text-white cursor-pointer transition-colors"
                        title="Delete custom section (moves its buttons back to defaults)"
                      >
                        <Trash2 size={12} />
                      </button>
                    )}
                  </div>
                </div>

                {/* Inline Multi-Button Picker inside the target section */}
                {isPickerOpen && (
                  <div className="p-3 bg-indigo-50/70 dark:bg-indigo-950/35 border-b border-indigo-200/70 dark:border-indigo-800/60 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-black text-indigo-800 dark:text-indigo-200">
                        Tap any button below to move it into &ldquo;{secDisplayName}&rdquo;:
                      </span>
                      <button
                        type="button"
                        onClick={() => setActiveAddPickerSec(null)}
                        className="text-[10px] font-bold text-indigo-600 dark:text-indigo-300 hover:underline cursor-pointer"
                      >
                        Close
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1.5 max-h-44 overflow-y-auto pr-1 custom-scrollbar">
                      {allKnownLinks.map((lnk) => {
                        const currentSecKey = pathCurrentSectionMap.get(lnk.path) || lnk.sectionLabel;
                        const inThisSec = currentSecKey === secKey;
                        const btnLabel = customLabels[lnk.path] ?? lnk.name;
                        return (
                          <button
                            key={lnk.path}
                            type="button"
                            disabled={inThisSec}
                            onClick={() => handleShiftLinkToSection(lnk.path, currentSecKey, secKey)}
                            className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1.5 transition-colors ${
                              inThisSec
                                ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-700 dark:text-emerald-300 cursor-default'
                                : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-indigo-500 hover:bg-indigo-500/10 cursor-pointer'
                            }`}
                          >
                            {inThisSec ? <Check size={11} /> : <Plus size={11} className="text-indigo-500" />}
                            <span>{btnLabel}</span>
                            {!inThisSec && (
                              <span className="text-[9px] text-slate-400 font-semibold">
                                ({getSectionDisplayName(currentSecKey)})
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Section Buttons */}
                <div className="divide-y divide-slate-200/60 dark:divide-slate-800/70">
                  {filteredPaths.length === 0 ? (
                    <div className="px-3.5 py-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                      <span className="italic">
                        No buttons in &ldquo;{secDisplayName}&rdquo; yet — drag any button here or tap Move Buttons Here.
                      </span>
                      {sectionOrder.length > 1 && !isPickerOpen && (
                        <button
                          type="button"
                          onClick={() => setActiveAddPickerSec(secKey)}
                          className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-[10px] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Plus size={11} /> Add Buttons Here
                        </button>
                      )}
                    </div>
                  ) : filteredPaths.map((p) => {
                    const link = linkByPath.get(p);
                    if (!link) return null;
                    const actualIdx = pathList.indexOf(p);
                    const isHidden = hiddenSet.has(p);
                    const isPinned = pinnedSet.has(p);
                    const currentLabel = customLabels[p] ?? link.name;
                    const isRenamed = Boolean(customLabels[p] && customLabels[p].trim() !== link.name);

                    return (
                      <div
                        key={p}
                        draggable={sectionOrder.length > 1}
                        onDragStart={(e) => {
                          setDraggedLink({ path: p, fromSecKey: secKey });
                          if (e.dataTransfer) {
                            e.dataTransfer.effectAllowed = 'move';
                            e.dataTransfer.setData('text/plain', p);
                          }
                        }}
                        onDragEnd={() => {
                          setDraggedLink(null);
                          setDragOverSecKey(null);
                        }}
                        className={`px-3.5 py-2.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 transition-opacity ${
                          isHidden ? 'opacity-50 bg-slate-100/60 dark:bg-slate-900/40' : 'bg-white dark:bg-slate-900/80'
                        }`}
                      >
                        <div className="flex items-center gap-2 flex-1 min-w-[150px]">
                          {sectionOrder.length > 1 && (
                            <span
                              className="text-slate-400 hover:text-indigo-500 cursor-grab active:cursor-grabbing shrink-0"
                              title="Drag to another section"
                            >
                              <GripVertical size={14} />
                            </span>
                          )}
                          <span className="text-slate-400 dark:text-slate-500 shrink-0">{link.icon}</span>
                          <div className="flex-1 min-w-0">
                            <input
                              type="text"
                              value={currentLabel}
                              onChange={(e) => handleLabelChange(p, e.target.value)}
                              maxLength={50}
                              aria-label={`Rename ${link.name}`}
                              className="w-full px-2.5 py-1 rounded-lg border border-transparent hover:border-slate-200 dark:hover:border-slate-700 focus:border-theme-primary bg-transparent focus:bg-slate-50 dark:focus:bg-slate-800 text-slate-800 dark:text-slate-100 font-bold text-xs focus:outline-none"
                            />
                            {isRenamed && (
                              <div className="px-2.5 flex items-center gap-1.5 text-[10px] text-slate-400">
                                <span>Default: {link.name}</span>
                                <button
                                  type="button"
                                  onClick={() => clearCustomLabel(p)}
                                  className="text-indigo-500 hover:underline font-semibold cursor-pointer"
                                >
                                  Reset name
                                </button>
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 shrink-0 ml-auto">
                          {/* Obvious Move-to-Section Picker */}
                          {sectionOrder.length > 1 && (
                            <label
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-indigo-500/10 dark:bg-indigo-950/50 border border-indigo-400/40 dark:border-indigo-700/60 text-indigo-700 dark:text-indigo-300 cursor-pointer"
                              title="Move button to another section"
                            >
                              <ArrowRightLeft size={11} className="shrink-0" />
                              <span className="text-[10px] font-black uppercase tracking-tight">Move:</span>
                              <select
                                value={secKey}
                                onChange={(e) => handleShiftLinkToSection(p, secKey, e.target.value)}
                                aria-label={`Move ${currentLabel} to section`}
                                className="bg-transparent text-[10px] font-black text-slate-900 dark:text-white focus:outline-none cursor-pointer max-w-[115px]"
                              >
                                {sectionOrder.map(targetKey => (
                                  <option key={targetKey} value={targetKey} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">
                                    {getSectionDisplayName(targetKey)}
                                  </option>
                                ))}
                              </select>
                            </label>
                          )}

                          <button
                            type="button"
                            onClick={() => togglePin(p)}
                            className={`p-1.5 rounded-lg border cursor-pointer transition-colors ${
                              isPinned
                                ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-300 dark:border-amber-700 text-amber-500'
                                : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-400 hover:text-amber-500'
                            }`}
                            title={isPinned ? 'Unpin from top' : 'Pin to Quick Access top'}
                          >
                            <Star size={13} className={isPinned ? 'fill-amber-500' : ''} />
                          </button>

                          {!q && (
                            <>
                              <button
                                type="button"
                                disabled={actualIdx <= 0}
                                onClick={() => moveLinkInSection(secKey, actualIdx, -1)}
                                className="p-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-800 dark:hover:text-white disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                                title="Move button up"
                              >
                                <ChevronUp size={13} />
                              </button>
                              <button
                                type="button"
                                disabled={actualIdx >= pathList.length - 1}
                                onClick={() => moveLinkInSection(secKey, actualIdx, 1)}
                                className="p-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-800 dark:hover:text-white disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                                title="Move button down"
                              >
                                <ChevronDown size={13} />
                              </button>
                            </>
                          )}

                          <button
                            type="button"
                            disabled={!isHidden && visibleCount <= 1}
                            onClick={() => toggleHide(p)}
                            className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed transition-colors ${
                              isHidden
                                ? 'bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-500'
                                : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300'
                            }`}
                            title={isHidden ? 'Show button in sidebar' : 'Hide button from sidebar'}
                          >
                            {isHidden ? <EyeOff size={12} /> : <Eye size={12} />}
                            {isHidden ? 'Hidden' : 'Shown'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2 bg-slate-50/70 dark:bg-slate-950/40">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold cursor-pointer hover:bg-slate-200 dark:hover:bg-slate-700"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="px-4 py-2 rounded-xl bg-theme-primary hover:opacity-90 disabled:opacity-50 text-white font-black inline-flex items-center gap-1.5 cursor-pointer shadow-sm"
          >
            {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
            Save Sidebar
          </button>
        </div>
      </div>
    </div>
  );
};

export default SidebarEditorModal;
