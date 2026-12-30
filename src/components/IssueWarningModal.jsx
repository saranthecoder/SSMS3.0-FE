import { useState, useMemo, useEffect, useRef } from 'react';
import axios from 'axios';
import Swal from 'sweetalert2';
import {
  X, Search, FileWarning, AlertTriangle, Check, Ban, Coins, Users, Sparkles
} from 'lucide-react';
import ClusterBadge from './ClusterBadge';

const VIOLATION_CATEGORIES = [
  'General Conduct',
  'Task Delinquency',
  'Attendance / Punctuality',
  'Deadline Violation',
  'Classroom Indiscipline',
  'Dress Code / ID'
];

const QUICK_REASONS = [
  'Late / incomplete daily task submission',
  'Disruptive behavior during class or lab session',
  'Absent / left early without prior mentor permission',
  'Missed LeetCode / coding challenge deadline',
  'Did not follow classroom discipline or ID code'
];

const IssueWarningModal = ({
  isOpen,
  onClose,
  students = [],
  batchId = null,
  preselectedStudentId = '',
  modalMode = 'warning', // 'warning' | 'fine' | 'block'
  maxWarningsBeforeBlock = 5,
  coinPenaltyPercent = 50,
  onSuccess
}) => {
  const isFineMode = modalMode === 'fine';
  const isBlockMode = modalMode === 'block';
  const effectiveBlockPct = 90;
  const searchInputRef = useRef(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [clusterFilter, setClusterFilter] = useState('all');
  const [selectedIds, setSelectedIds] = useState([]);
  const [category, setCategory] = useState(isFineMode ? 'Monetary Fine' : 'General Conduct');
  const [reason, setReason] = useState('');
  const [fineMode, setFineMode] = useState('fixed'); // 'fixed' | 'percent'
  const [fineValue, setFineValue] = useState('1000');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setSearchQuery('');
      setClusterFilter('all');
      setCategory(modalMode === 'fine' ? 'Monetary Fine' : 'General Conduct');
      setReason('');
      setFineMode('fixed');
      setFineValue('1000');
      setSelectedIds(preselectedStudentId ? [preselectedStudentId] : []);
      setTimeout(() => {
        searchInputRef.current?.focus();
      }, 60);
    }
  }, [isOpen, preselectedStudentId, modalMode]);

  const clusterOptions = useMemo(() => {
    const map = new Map();
    students.forEach(s => {
      if (s.clusterId && s.clusterName) {
        map.set(s.clusterId, s.clusterName);
      }
    });
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [students]);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...students]
      .sort((a, b) => (a.name || '').localeCompare(b.name || ''))
      .filter(s => {
        if (isBlockMode && s.isBlocked) return false;
        if (clusterFilter === 'unassigned' && s.clusterId) return false;
        if (clusterFilter !== 'all' && clusterFilter !== 'unassigned' && s.clusterId !== clusterFilter) return false;
        if (!q) return true;
        return (
          (s.name || '').toLowerCase().includes(q) ||
          (s.rollNumber || '').toLowerCase().includes(q) ||
          (s.email || '').toLowerCase().includes(q) ||
          (s.clusterName || '').toLowerCase().includes(q)
        );
      });
  }, [students, searchQuery, clusterFilter, isBlockMode]);

  const selectedStudents = useMemo(() => {
    const set = new Set(selectedIds);
    return students.filter(s => set.has(s._id));
  }, [students, selectedIds]);

  const toggleStudent = (id) => {
    setSelectedIds(prev => (
      prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
    ));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (selectedIds.length === 0) {
      Swal.fire('Select Student', 'Please search and select at least one student.', 'warning');
      return;
    }
    if (!reason.trim()) {
      Swal.fire('Reason Required', 'Please pick a preset or enter the reason.', 'warning');
      return;
    }
    const parsedFineVal = Number(fineValue);
    if (isFineMode && (!Number.isFinite(parsedFineVal) || parsedFineVal <= 0)) {
      Swal.fire('Invalid Amount', 'Please enter a valid positive coin fine amount or percentage.', 'warning');
      return;
    }

    setSubmitting(true);
    let successCount = 0;
    let blockedCount = 0;
    let totalFineDeducted = 0;
    const errors = [];

    for (const sId of selectedIds) {
      try {
        if (isFineMode) {
          const { data } = await axios.post('/disciplinary/monetary-fine', {
            studentId: sId,
            batchId: batchId && batchId !== 'all' ? batchId : null,
            category,
            reason: reason.trim(),
            fineMode,
            fineValue: parsedFineVal
          });
          successCount += 1;
          totalFineDeducted += Number(data?.fine?.coinsDeducted || 0);
        } else if (isBlockMode) {
          const { data } = await axios.post('/disciplinary/block-student', {
            studentId: sId,
            batchId: batchId && batchId !== 'all' ? batchId : null,
            reason: reason.trim()
          });
          successCount += 1;
          blockedCount += 1;
          totalFineDeducted += Number(data?.penalty?.coinsDeducted || 0);
        } else {
          const { data } = await axios.post('/disciplinary/warnings', {
            studentId: sId,
            batchId: batchId && batchId !== 'all' ? batchId : null,
            category,
            reason: reason.trim()
          });
          successCount += 1;
          if (data?.student?.isBlocked) blockedCount += 1;
        }
      } catch (err) {
        errors.push(err.response?.data?.message || 'Failed for a student');
      }
    }

    setSubmitting(false);

    if (successCount > 0) {
      if (isFineMode) {
        Swal.fire({
          icon: 'success',
          title: `Monetary Fine Applied (${successCount} Student${successCount > 1 ? 's' : ''})`,
          text: `${totalFineDeducted.toLocaleString()} Coins deducted and deposited to SR Bank Treasury (no warning card issued).`,
          confirmButtonColor: '#10b981'
        });
      } else if (isBlockMode) {
        Swal.fire({
          icon: 'warning',
          title: `Blocked ${successCount} Student Panel${successCount > 1 ? 's' : ''}`,
          text: `${totalFineDeducted.toLocaleString()} Coins deducted (-${effectiveBlockPct}% per student, deposited to SR Bank Treasury). Panels stay locked until explanation letters are submitted and approved in Unlock Letters.`,
          confirmButtonColor: '#dc2626'
        });
      } else {
        Swal.fire({
          icon: blockedCount > 0 ? 'warning' : 'success',
          title: `Issued ${successCount} Warning Card${successCount > 1 ? 's' : ''}`,
          text: blockedCount > 0
            ? `${successCount} warning card(s) issued (-${coinPenaltyPercent}% coins). ${blockedCount} student panel(s) auto-blocked upon reaching ${maxWarningsBeforeBlock} warnings.`
            : `${successCount} warning card(s) issued and ${coinPenaltyPercent}% coins removed.`,
          confirmButtonColor: '#10b981'
        });
      }
      onSuccess?.();
      onClose?.();
    } else {
      Swal.fire('Failed', errors[0] || 'Could not process disciplinary action.', 'error');
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[92vh] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-3xl shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/50 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className={`w-10 h-10 rounded-2xl border flex items-center justify-center ${
              isBlockMode
                ? 'bg-red-600/15 text-red-600 dark:text-red-400 border-red-500/35'
                : isFineMode
                  ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30'
                  : 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30'
            }`}>
              {isBlockMode ? <Ban size={20} /> : isFineMode ? <Coins size={20} /> : <FileWarning size={20} />}
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white flex items-center gap-2 flex-wrap">
                {isBlockMode
                  ? `Block Student Panel (-${effectiveBlockPct}% Coins)`
                  : isFineMode
                    ? 'Monetary Fine (Money-Only Penalty)'
                    : `Issue Warning Card (-${coinPenaltyPercent}% Coins)`}
                {isFineMode && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                    No Warning Card • No Block
                  </span>
                )}
                {isBlockMode && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-red-500/15 text-red-600 dark:text-red-300 border border-red-500/30">
                    Requires Letter Approval
                  </span>
                )}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {isBlockMode
                  ? `Select one or more students to lock their panels immediately and deduct ${effectiveBlockPct}% coins until they submit an approved letter.`
                  : isFineMode
                    ? 'Deducts coins into SR Bank Treasury without adding a warning card or blocking student panels.'
                    : 'Search by name or roll number, pick one or more students, select category & issue.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
          {/* STEP 1: Search & Select Student(s) */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-black uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                <Users size={14} className="text-amber-500" />
                <span>1. Find &amp; Select Student(s) *</span>
              </label>
              <span className="text-[11px] font-bold text-slate-500">
                {selectedIds.length} selected • {filteredStudents.length} shown
              </span>
            </div>

            {/* Selected Pills Strip */}
            {selectedStudents.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 p-2.5 rounded-2xl bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-800/50">
                {selectedStudents.map(s => {
                  const willBlock = !isFineMode && ((s.activeWarningCount || 0) + 1 >= maxWarningsBeforeBlock);
                  return (
                    <span
                      key={s._id}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[11px] font-bold border ${
                        willBlock
                          ? 'bg-rose-600 text-white border-rose-700'
                          : 'bg-white dark:bg-slate-800 text-slate-800 dark:text-white border-amber-300 dark:border-amber-700'
                      }`}
                    >
                      <span>{s.name}</span>
                      <span className="font-mono opacity-75">({s.rollNumber || 'No Roll'})</span>
                      {willBlock && <Ban size={11} />}
                      <button
                        type="button"
                        onClick={() => toggleStudent(s._id)}
                        className="ml-0.5 hover:opacity-70 cursor-pointer"
                        title="Remove"
                      >
                        <X size={12} />
                      </button>
                    </span>
                  );
                })}
                {selectedStudents.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setSelectedIds([])}
                    className="ml-auto text-[11px] font-bold text-rose-600 dark:text-rose-400 hover:underline px-2 cursor-pointer"
                  >
                    Clear All
                  </button>
                )}
              </div>
            )}

            {/* Instant Search + Cluster Filter Pills */}
            <div className="space-y-2">
              <div className="relative">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Type student name, roll number (e.g. 24HR1A...), or email..."
                  className="w-full bg-slate-50 dark:bg-slate-800/90 border border-slate-300 dark:border-slate-700 rounded-2xl py-2.5 pl-10 pr-9 text-xs sm:text-sm font-medium text-slate-900 dark:text-white focus:outline-none focus:border-amber-500"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>

              {clusterOptions.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setClusterFilter('all')}
                    className={`px-2.5 py-1 rounded-xl text-[11px] font-bold transition-colors cursor-pointer ${
                      clusterFilter === 'all'
                        ? 'bg-amber-500 text-slate-950 shadow-sm'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
                    }`}
                  >
                    All Clusters
                  </button>
                  {clusterOptions.map(c => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setClusterFilter(c.id)}
                      className={`px-2.5 py-1 rounded-xl text-[11px] font-bold transition-colors cursor-pointer ${
                        clusterFilter === c.id
                          ? 'bg-indigo-600 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
                      }`}
                    >
                      {c.name}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Scrollable Searchable Student Cards List */}
            <div className="max-h-56 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded-2xl divide-y divide-slate-100 dark:divide-slate-800/70 bg-slate-50/40 dark:bg-slate-950/30">
              {filteredStudents.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400">
                  No students match &ldquo;{searchQuery}&rdquo;.
                </div>
              ) : (
                filteredStudents.map(s => {
                  const isSelected = selectedIds.includes(s._id);
                  const coins = Math.max(0, Math.floor(Number(s.coins) || 0));
                  const numericFine = Math.max(0, Number(fineValue) || 0);
                  const deducted = isFineMode
                    ? (fineMode === 'percent'
                        ? Math.floor((coins * Math.min(100, numericFine)) / 100)
                        : Math.min(coins, Math.floor(numericFine)))
                    : isBlockMode
                      ? Math.floor((coins * effectiveBlockPct) / 100)
                      : Math.floor((coins * coinPenaltyPercent) / 100);
                  const warns = s.activeWarningCount || 0;
                  const nextWarn = warns + 1;
                  const willBlock = isBlockMode || (!isFineMode && (nextWarn >= maxWarningsBeforeBlock));

                  return (
                    <button
                      key={s._id}
                      type="button"
                      onClick={() => toggleStudent(s._id)}
                      className={`w-full text-left px-3.5 py-2.5 flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-amber-50 dark:bg-amber-950/35'
                          : 'hover:bg-white dark:hover:bg-slate-800/60'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className={`w-5 h-5 rounded-lg flex items-center justify-center border shrink-0 transition-colors ${
                          isSelected
                            ? 'bg-amber-500 border-amber-600 text-white'
                            : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-600'
                        }`}>
                          {isSelected && <Check size={13} strokeWidth={3} />}
                        </div>

                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                              {s.name}
                            </span>
                            <span className="px-1.5 py-0.5 rounded-md text-[10px] font-mono font-bold bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                              {s.rollNumber || 'NO ROLL'}
                            </span>
                            {s.clusterName && (
                              <ClusterBadge name={s.clusterName} color={s.clusterColor} />
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            <span className="inline-flex items-center gap-1">
                              <Coins size={11} className="text-amber-500" />
                              {coins.toLocaleString()} → <strong className="text-rose-600 dark:text-rose-400">{(coins - deducted).toLocaleString()}</strong> (-{deducted.toLocaleString()})
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-col items-end gap-1 shrink-0">
                        {isBlockMode ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-red-600 text-white inline-flex items-center gap-0.5">
                            <Ban size={10} /> -{effectiveBlockPct}% &amp; Block
                          </span>
                        ) : isFineMode ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-500/15 text-rose-700 dark:text-rose-300">
                            Fine Only (No Card)
                          </span>
                        ) : (
                          <>
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                              willBlock
                                ? 'bg-rose-600 text-white'
                                : warns > 0
                                ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                                : 'bg-slate-200/80 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                            }`}>
                              W#{warns} → #{nextWarn}
                            </span>
                            {willBlock && (
                              <span className="text-[9px] font-black uppercase tracking-wider text-rose-600 dark:text-rose-400 flex items-center gap-0.5">
                                <AlertTriangle size={10} /> Blocks Panel
                              </span>
                            )}
                          </>
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* FINE AMOUNT SECTION (Fine Mode Only) */}
          {isFineMode && (
            <div className="p-4 rounded-2xl bg-rose-50/70 dark:bg-rose-950/25 border border-rose-200 dark:border-rose-800/50 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-black uppercase tracking-wider text-rose-700 dark:text-rose-300">
                  Fine Penalty Amount *
                </label>
                <div className="inline-flex rounded-xl bg-white dark:bg-slate-900 border border-rose-200 dark:border-slate-700 p-0.5 text-[11px] font-bold">
                  <button
                    type="button"
                    onClick={() => { setFineMode('fixed'); setFineValue('1000'); }}
                    className={`px-2.5 py-1 rounded-lg ${fineMode === 'fixed' ? 'bg-rose-600 text-white' : 'text-slate-500'}`}
                  >
                    Fixed Coins
                  </button>
                  <button
                    type="button"
                    onClick={() => { setFineMode('percent'); setFineValue('25'); }}
                    className={`px-2.5 py-1 rounded-lg ${fineMode === 'percent' ? 'bg-rose-600 text-white' : 'text-slate-500'}`}
                  >
                    % of Wallet
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {(fineMode === 'fixed' ? [500, 1000, 2500, 5000] : [10, 25, 50, 75]).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setFineValue(String(preset))}
                    className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border transition-all cursor-pointer ${
                      Number(fineValue) === preset
                        ? 'bg-rose-600 text-white border-rose-700'
                        : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {fineMode === 'fixed' ? `${preset.toLocaleString()} Coins` : `${preset}%`}
                  </button>
                ))}
                <input
                  type="number"
                  min="1"
                  max={fineMode === 'percent' ? '100' : undefined}
                  value={fineValue}
                  onChange={(e) => setFineValue(e.target.value)}
                  placeholder={fineMode === 'fixed' ? 'Custom coins' : 'Custom %'}
                  className="flex-1 min-w-[120px] rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-bold text-slate-900 dark:text-white"
                />
              </div>
            </div>
          )}

          {/* STEP 2: Violation Category Pills */}
          {!isBlockMode && (
          <div className="space-y-2">
            <label className="block text-xs font-black uppercase tracking-wider text-slate-600 dark:text-slate-300">
              2. Violation Category
            </label>
            <div className="flex flex-wrap gap-2">
              {VIOLATION_CATEGORIES.map(cat => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                    category === cat
                      ? 'bg-amber-500 text-white border-amber-600 shadow-sm'
                      : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-amber-400'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>
          )}

          {/* STEP 3: Quick Templates & Reason */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-black uppercase tracking-wider text-slate-600 dark:text-slate-300">
                3. Reason / Remark *
              </label>
              <span className="text-[11px] text-slate-400 flex items-center gap-1">
                <Sparkles size={11} className="text-amber-500" /> Quick presets below
              </span>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {QUICK_REASONS.map(preset => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setReason(preset)}
                  className={`px-2.5 py-1 rounded-xl text-[11px] font-semibold border transition-colors cursor-pointer ${
                    reason === preset
                      ? 'bg-indigo-600 text-white border-indigo-700'
                      : 'bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  + {preset}
                </button>
              ))}
            </div>

            <textarea
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Write or customize the warning reason..."
              className="w-full rounded-2xl bg-slate-50 dark:bg-slate-800/90 border border-slate-300 dark:border-slate-700 p-3 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:border-amber-500"
              required
            />
          </div>
        </form>

        {/* Sticky Footer */}
        <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/50 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {selectedIds.length > 0 ? (
              isBlockMode ? (
                <span>
                  Will <strong className="text-red-600 dark:text-red-400">block panel &amp; deduct {effectiveBlockPct}% coins</strong> from{' '}
                  <strong>{selectedIds.length}</strong> selected student{selectedIds.length > 1 ? 's' : ''} (requires letter approval).
                </span>
              ) : isFineMode ? (
                <span>
                  Will fine <strong className="text-rose-600 dark:text-rose-400">{fineMode === 'fixed' ? `${Number(fineValue || 0).toLocaleString()} Coins` : `${fineValue || 0}% coins`}</strong> from{' '}
                  <strong>{selectedIds.length}</strong> student{selectedIds.length > 1 ? 's' : ''} (no warning card).
                </span>
              ) : (
                <span>
                  Will deduct <strong className="text-rose-600 dark:text-rose-400">{coinPenaltyPercent}% coins</strong> from{' '}
                  <strong>{selectedIds.length}</strong> selected student{selectedIds.length > 1 ? 's' : ''}.
                </span>
              )
            ) : (
              <span>Pick one or more students above to continue.</span>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-2xl text-xs font-bold bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-300 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSubmit}
              disabled={submitting || selectedIds.length === 0 || !reason.trim()}
              className={`px-5 py-2.5 rounded-2xl text-xs font-black disabled:opacity-50 text-white shadow-md transition-all cursor-pointer ${
                isBlockMode
                  ? 'bg-red-600 hover:bg-red-700 shadow-red-600/25'
                  : isFineMode
                    ? 'bg-rose-600 hover:bg-rose-700 shadow-rose-600/25'
                    : 'bg-amber-500 hover:bg-amber-600 shadow-amber-500/25'
              }`}
            >
              {submitting
                ? 'Applying...'
                : isBlockMode
                  ? `Block Panel${selectedIds.length > 1 ? ` (${selectedIds.length})` : ''} (-${effectiveBlockPct}%)`
                  : isFineMode
                    ? `Apply Monetary Fine${selectedIds.length > 1 ? ` (${selectedIds.length})` : ''}`
                    : `Issue Warning Card${selectedIds.length > 1 ? ` (${selectedIds.length})` : ''}`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default IssueWarningModal;
