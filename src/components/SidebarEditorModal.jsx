import { useState, useEffect, useMemo } from 'react';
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
  Sliders
} from 'lucide-react';
import { normalizeSidebarPreferences, reorderArrayItem } from '../utils/sidebarCustomization';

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
  const [orderedPathsBySection, setOrderedPathsBySection] = useState({});
  const [sectionOrder, setSectionOrder] = useState([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const normalized = normalizeSidebarPreferences(initialPreferences);
    const defaultSectionsOrder = (baseSections || []).map(s => s.label);
    const secIdxMap = new Map((normalized?.sectionOrder || []).map((l, i) => [l, i]));
    const mergedSectionOrder = [...defaultSectionsOrder].sort((a, b) => {
      const iA = secIdxMap.has(a) ? secIdxMap.get(a) : Number.MAX_SAFE_INTEGER;
      const iB = secIdxMap.has(b) ? secIdxMap.get(b) : Number.MAX_SAFE_INTEGER;
      if (iA !== iB) return iA - iB;
      return defaultSectionsOrder.indexOf(a) - defaultSectionsOrder.indexOf(b);
    });

    const mergedPathsBySec = {};
    for (const sec of baseSections || []) {
      const defaultPaths = (sec.links || []).map(l => l.path);
      const savedPaths = normalized?.orderedPathsBySection?.[sec.label] || [];
      const idxMap = new Map(savedPaths.map((p, i) => [p, i]));
      mergedPathsBySec[sec.label] = [...defaultPaths].sort((a, b) => {
        const iA = idxMap.has(a) ? idxMap.get(a) : Number.MAX_SAFE_INTEGER;
        const iB = idxMap.has(b) ? idxMap.get(b) : Number.MAX_SAFE_INTEGER;
        if (iA !== iB) return iA - iB;
        return defaultPaths.indexOf(a) - defaultPaths.indexOf(b);
      });
    }

    setPinnedPaths(normalized?.pinnedPaths || []);
    setHiddenPaths(normalized?.hiddenPaths || []);
    setCustomLabels(normalized?.customLabels || {});
    setOrderedPathsBySection(mergedPathsBySec);
    setSectionOrder(mergedSectionOrder);
    setSearchQuery('');
  }, [isOpen, baseSections, initialPreferences]);

  const linkByPath = useMemo(() => {
    const map = new Map();
    for (const sec of baseSections || []) {
      for (const link of sec.links || []) {
        if (link?.path) map.set(link.path, { ...link, sectionLabel: sec.label });
      }
    }
    return map;
  }, [baseSections]);

  if (!isOpen) return null;

  const totalLinks = linkByPath.size;
  const visibleCount = Math.max(0, totalLinks - hiddenPaths.length);
  const pinnedSet = new Set(pinnedPaths);
  const hiddenSet = new Set(hiddenPaths);
  const q = searchQuery.trim().toLowerCase();

  const togglePin = (path) => {
    setPinnedPaths(prev => (
      prev.includes(path) ? prev.filter(p => p !== path) : [...prev, path]
    ));
    // Pinned links are automatically visible
    setHiddenPaths(prev => prev.filter(p => p !== path));
  };

  const toggleHide = (path) => {
    if (hiddenSet.has(path)) {
      setHiddenPaths(prev => prev.filter(p => p !== path));
      return;
    }
    if (visibleCount <= 1) return; // Always keep at least 1 sidebar link visible
    setPinnedPaths(prev => prev.filter(p => p !== path));
    setHiddenPaths(prev => [...prev, path]);
  };

  const moveSection = (index, delta) => {
    setSectionOrder(prev => reorderArrayItem(prev, index, index + delta));
  };

  const moveLinkInSection = (secLabel, index, delta) => {
    setOrderedPathsBySection(prev => ({
      ...prev,
      [secLabel]: reorderArrayItem(prev[secLabel] || [], index, index + delta)
    }));
  };

  const movePinnedLink = (index, delta) => {
    setPinnedPaths(prev => reorderArrayItem(prev, index, index + delta));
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
    setOrderedPathsBySection(defaultPathsBySec);
    setSectionOrder(defaultSectionsOrder);
  };

  const handleSave = async () => {
    // Check whether configuration equals defaults
    const isDefaultSectionOrder = sectionOrder.every((s, i) => s === (baseSections[i]?.label));
    const cleanedOrderedBySec = {};
    for (const sec of baseSections || []) {
      const currentOrder = orderedPathsBySection[sec.label] || [];
      const defaultOrder = (sec.links || []).map(l => l.path);
      const changed = currentOrder.some((p, i) => p !== defaultOrder[i]);
      if (changed) cleanedOrderedBySec[sec.label] = currentOrder;
    }

    const payload = normalizeSidebarPreferences({
      pinnedPaths,
      hiddenPaths,
      customLabels,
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

  return (
    <div className="fixed inset-0 z-[10050] bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden text-xs">
        {/* Modal Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 bg-slate-50/70 dark:bg-slate-950/40">
          <div className="min-w-0">
            <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
              <Sliders size={17} className="text-theme-primary" />
              Customize {roleLabel} Sidebar Buttons
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Pin favorites to top, reorder buttons or sections, rename labels, or hide unused tabs.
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

        {/* Search & Quick Stats Bar */}
        <div className="px-5 py-3 border-b border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2.5">
          <div className="relative flex-1 min-w-[200px]">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search sidebar buttons..."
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
          {sectionOrder.map((secLabel, sIdx) => {
            const pathList = orderedPathsBySection[secLabel] || [];
            const filteredPaths = pathList.filter(p => {
              const link = linkByPath.get(p);
              if (!link) return false;
              if (!q) return true;
              const currentName = (customLabels[p] ?? link.name).toLowerCase();
              return currentName.includes(q) || link.name.toLowerCase().includes(q) || secLabel.toLowerCase().includes(q);
            });

            if (filteredPaths.length === 0) return null;

            const secVisibleCount = pathList.filter(p => !hiddenSet.has(p)).length;

            return (
              <div
                key={secLabel}
                className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/30 overflow-hidden"
              >
                <div className="px-3.5 py-2.5 bg-slate-100/70 dark:bg-slate-800/60 border-b border-slate-200/70 dark:border-slate-800 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-black uppercase tracking-wider text-slate-700 dark:text-slate-200">
                      {secLabel}
                    </span>
                    <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                      {secVisibleCount}/{pathList.length} shown
                    </span>
                  </div>
                  {!q && (
                    <div className="flex items-center gap-1">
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
                    </div>
                  )}
                </div>

                <div className="divide-y divide-slate-200/60 dark:divide-slate-800/70">
                  {filteredPaths.map((p) => {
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
                        className={`px-3.5 py-2.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 transition-opacity ${
                          isHidden ? 'opacity-50 bg-slate-100/60 dark:bg-slate-900/40' : 'bg-white dark:bg-slate-900/80'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 flex-1 min-w-[180px]">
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

                        <div className="flex items-center gap-1 shrink-0 ml-auto">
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
                                onClick={() => moveLinkInSection(secLabel, actualIdx, -1)}
                                className="p-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-800 dark:hover:text-white disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                                title="Move button up"
                              >
                                <ChevronUp size={13} />
                              </button>
                              <button
                                type="button"
                                disabled={actualIdx >= pathList.length - 1}
                                onClick={() => moveLinkInSection(secLabel, actualIdx, 1)}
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
