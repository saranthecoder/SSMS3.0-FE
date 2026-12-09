import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import Swal from 'sweetalert2';
import {
  Scale,
  Edit3,
  Save,
  X,
  Plus,
  Trash2,
  RotateCcw,
  ShieldAlert,
  Coins,
  CalendarX,
  FileCheck2,
  CheckCircle2,
  AlertTriangle,
  Ban,
  ArrowLeft
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useGlobalBatch } from '../context/GlobalBatchContext';
import Loader from '../components/Loader';

const SEVERITY_STYLES = {
  warning: {
    card: 'border-amber-200 dark:border-amber-800/60 bg-amber-50/40 dark:bg-amber-950/15',
    badge: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
    bullet: 'text-amber-600 dark:text-amber-400'
  },
  danger: {
    card: 'border-rose-200 dark:border-rose-800/60 bg-rose-50/40 dark:bg-rose-950/15',
    badge: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30',
    bullet: 'text-rose-600 dark:text-rose-400'
  },
  info: {
    card: 'border-indigo-200 dark:border-indigo-800/60 bg-indigo-50/40 dark:bg-indigo-950/15',
    badge: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30',
    bullet: 'text-indigo-600 dark:text-indigo-400'
  },
  success: {
    card: 'border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/40 dark:bg-emerald-950/15',
    badge: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
    bullet: 'text-emerald-600 dark:text-emerald-400'
  }
};

const RulesRegulations = () => {
  const { user, socket } = useAuth();
  const { selectedBatchId, selectedBatchName } = useGlobalBatch();

  const isStaff = user?.role === 'mentor' || user?.role === 'admin';
  const isStudent = user?.role === 'student';

  const [policy, setPolicy] = useState(null);
  const [hasBatchOverride, setHasBatchOverride] = useState(false);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [applyToBatchOnly, setApplyToBatchOnly] = useState(false);
  const [draft, setDraft] = useState(null);

  const fetchPolicy = useCallback(async () => {
    setLoading(true);
    try {
      const batchQuery = selectedBatchId && selectedBatchId !== 'all' ? `?batchId=${selectedBatchId}` : '';
      const { data } = await axios.get(`/disciplinary/rules${batchQuery}`);
      setPolicy(data.policy);
      setHasBatchOverride(Boolean(data.hasBatchOverride));
      setApplyToBatchOnly(Boolean(data.hasBatchOverride));
    } catch (err) {
      console.error('Error loading disciplinary rules:', err);
      Swal.fire('Load Error', err.response?.data?.message || 'Failed to load Rules & Regulations.', 'error');
    } finally {
      setLoading(false);
    }
  }, [selectedBatchId]);

  useEffect(() => {
    fetchPolicy();
  }, [fetchPolicy]);

  useEffect(() => {
    if (!socket) return;
    const handlePolicyUpdated = (payload) => {
      if (payload?.policy) {
        setPolicy(payload.policy);
      } else {
        fetchPolicy();
      }
    };
    socket.on('disciplinary-rules-updated', handlePolicyUpdated);
    return () => socket.off('disciplinary-rules-updated', handlePolicyUpdated);
  }, [socket, fetchPolicy]);

  const startEdit = () => {
    if (!policy) return;
    setDraft({
      title: policy.title || '',
      subtitle: policy.subtitle || '',
      maxWarningsBeforeBlock: policy.maxWarningsBeforeBlock ?? 3,
      coinPenaltyPercent: policy.coinPenaltyPercent ?? 50,
      autoBlockOnUnapprovedAbsence: policy.autoBlockOnUnapprovedAbsence !== false,
      requireLetterApprovalToUnblock: policy.requireLetterApprovalToUnblock !== false,
      customNotice: policy.customNotice || '',
      sections: (policy.sections || []).map(sec => ({
        title: sec.title || '',
        badge: sec.badge || 'Policy',
        severity: sec.severity || 'info',
        summary: sec.summary || '',
        clauses: Array.isArray(sec.clauses) ? [...sec.clauses] : []
      }))
    });
    setEditing(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!draft) return;
    setSaving(true);
    try {
      const { data } = await axios.put('/disciplinary/rules', {
        ...draft,
        applyToBatchOnly: Boolean(applyToBatchOnly && selectedBatchId && selectedBatchId !== 'all'),
        batchId: selectedBatchId && selectedBatchId !== 'all' ? selectedBatchId : null
      });
      setPolicy(data.policy);
      setHasBatchOverride(Boolean(applyToBatchOnly && selectedBatchId && selectedBatchId !== 'all'));
      setEditing(false);
      Swal.fire({
        icon: 'success',
        title: 'Rules Published!',
        text: data.message,
        timer: 2200,
        showConfirmButton: false
      });
    } catch (err) {
      Swal.fire('Save Failed', err.response?.data?.message || 'Could not update Rules & Regulations.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    const confirm = await Swal.fire({
      icon: 'warning',
      title: 'Reset Rules & Regulations?',
      text: hasBatchOverride
        ? `Clear custom rules for ${selectedBatchName} and revert to institutional defaults?`
        : 'Restore default Disciplinary Act rules and thresholds?',
      showCancelButton: true,
      confirmButtonColor: '#ef4444',
      confirmButtonText: 'Yes, Reset'
    });
    if (!confirm.isConfirmed) return;

    setSaving(true);
    try {
      const { data } = await axios.post('/disciplinary/rules/reset', {
        batchOnly: Boolean(hasBatchOverride),
        batchId: selectedBatchId && selectedBatchId !== 'all' ? selectedBatchId : null
      });
      setPolicy(data.policy);
      setHasBatchOverride(false);
      setEditing(false);
      Swal.fire('Reset Complete', data.message, 'success');
    } catch (err) {
      Swal.fire('Reset Failed', err.response?.data?.message || 'Could not reset rules.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const updateSectionField = (idx, field, val) => {
    setDraft(prev => ({
      ...prev,
      sections: prev.sections.map((s, i) => (i === idx ? { ...s, [field]: val } : s))
    }));
  };

  const updateClause = (secIdx, clauseIdx, val) => {
    setDraft(prev => ({
      ...prev,
      sections: prev.sections.map((s, i) =>
        i === secIdx
          ? { ...s, clauses: s.clauses.map((c, ci) => (ci === clauseIdx ? val : c)) }
          : s
      )
    }));
  };

  const addClause = (secIdx) => {
    setDraft(prev => ({
      ...prev,
      sections: prev.sections.map((s, i) =>
        i === secIdx ? { ...s, clauses: [...s.clauses, ''] } : s
      )
    }));
  };

  const removeClause = (secIdx, clauseIdx) => {
    setDraft(prev => ({
      ...prev,
      sections: prev.sections.map((s, i) =>
        i === secIdx ? { ...s, clauses: s.clauses.filter((_, ci) => ci !== clauseIdx) } : s
      )
    }));
  };

  const addSection = () => {
    setDraft(prev => ({
      ...prev,
      sections: [
        ...prev.sections,
        {
          title: `${prev.sections.length + 1}. New Policy Section`,
          badge: 'Rule',
          severity: 'info',
          summary: '',
          clauses: ['Describe the rule requirement clearly.']
        }
      ]
    }));
  };

  const removeSection = (idx) => {
    setDraft(prev => ({
      ...prev,
      sections: prev.sections.filter((_, i) => i !== idx)
    }));
  };

  if (loading || !policy) {
    return <Loader text="Loading Rules & Regulations..." />;
  }

  const maxWarnings = policy.maxWarningsBeforeBlock ?? 3;
  const coinPct = policy.coinPenaltyPercent ?? 50;
  const activeWarnings = user?.activeWarningCount || 0;

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-12 animate-in fade-in duration-300">
      {/* Header */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1.5">
          {isStudent && user?.isBlocked && (
            <Link
              to="/student"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-rose-600 dark:text-rose-400 hover:underline mb-1"
            >
              <ArrowLeft size={14} /> Back to Letter Submission Portal
            </Link>
          )}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center border border-indigo-500/20">
              <Scale size={20} />
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
              {policy.title}
            </h1>
            {hasBatchOverride && (
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 border border-indigo-500/30">
                Batch Custom Rules
              </span>
            )}
          </div>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 font-medium max-w-3xl">
            {policy.subtitle}
          </p>
          <p className="text-[11px] text-slate-400">
            Last updated by <span className="font-bold text-slate-600 dark:text-slate-300">{policy.updatedByName || 'System'}</span>
            {policy.updatedAt ? ` • ${new Date(policy.updatedAt).toLocaleString()}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {!user?.isBlocked && (
            <Link
              to={isStaff ? '/access-logs' : '/student/disciplinary'}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
            >
              <ShieldAlert size={15} />
              <span>{isStaff ? 'Manage Warnings & Appeals' : 'My Disciplinary Standing'}</span>
            </Link>
          )}

          {isStaff && !editing && (
            <button
              type="button"
              onClick={startEdit}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-black bg-indigo-600 hover:bg-indigo-700 text-white shadow-md shadow-indigo-600/20 transition-all cursor-pointer"
            >
              <Edit3 size={15} />
              <span>Edit Rules & Regulations</span>
            </button>
          )}
        </div>
      </div>

      {/* Student Live Standing Strip */}
      {isStudent && !editing && (
        <div className={`p-5 rounded-3xl border shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
          user?.isBlocked
            ? 'bg-rose-50 dark:bg-rose-950/30 border-rose-300 dark:border-rose-800/60'
            : activeWarnings > 0
            ? 'bg-amber-50 dark:bg-amber-950/25 border-amber-200 dark:border-amber-800/60'
            : 'bg-emerald-50 dark:bg-emerald-950/25 border-emerald-200 dark:border-emerald-800/60'
        }`}>
          <div className="flex items-center gap-3.5">
            <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${
              user?.isBlocked
                ? 'bg-rose-500/20 text-rose-600'
                : activeWarnings > 0
                ? 'bg-amber-500/20 text-amber-600'
                : 'bg-emerald-500/20 text-emerald-600'
            }`}>
              {user?.isBlocked ? <Ban size={24} /> : activeWarnings > 0 ? <AlertTriangle size={24} /> : <CheckCircle2 size={24} />}
            </div>
            <div>
              <p className="text-sm font-black text-slate-900 dark:text-white">
                Your Current Standing: {user?.isBlocked ? 'Panel Blocked' : activeWarnings > 0 ? `${activeWarnings} Active Warning Card(s)` : 'Good Standing'}
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Wallet: <strong>{user?.coins ?? 0} Coins</strong> • Warning Limit: <strong>{activeWarnings} / {maxWarnings}</strong> before automatic block
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {Array.from({ length: maxWarnings + 1 }).map((_, idx) => {
              const cardNo = idx + 1;
              const isBlockSlot = cardNo > maxWarnings;
              const filled = idx < activeWarnings;
              return (
                <div
                  key={cardNo}
                  className={`px-2.5 py-1.5 rounded-xl text-[10px] font-black border ${
                    filled
                      ? isBlockSlot
                        ? 'bg-rose-600 text-white border-rose-700'
                        : 'bg-amber-500 text-white border-amber-600'
                      : isBlockSlot
                      ? 'bg-rose-50 dark:bg-rose-950/30 text-rose-500 border-rose-200 dark:border-rose-800/50'
                      : 'bg-white dark:bg-slate-800 text-slate-400 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {isBlockSlot ? `W${cardNo} (Block)` : `W${cardNo}`}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Core Policy KPI Highlights */}
      {!editing && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 shadow-xs space-y-1.5">
            <div className="flex items-center justify-between text-amber-500">
              <span className="text-[11px] font-black uppercase tracking-wider">Warning Card Block Limit</span>
              <ShieldAlert size={18} />
            </div>
            <p className="text-2xl font-black text-slate-900 dark:text-white">&gt; {maxWarnings} Cards</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Panel auto-blocks when a student exceeds {maxWarnings} active warning cards.
            </p>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 shadow-xs space-y-1.5">
            <div className="flex items-center justify-between text-rose-500">
              <span className="text-[11px] font-black uppercase tracking-wider">Warning Coin Penalty</span>
              <Coins size={18} />
            </div>
            <p className="text-2xl font-black text-rose-600 dark:text-rose-400">-{coinPct}% Coins</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Deducted immediately from the student account upon every warning card issued.
            </p>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 shadow-xs space-y-1.5">
            <div className="flex items-center justify-between text-rose-500">
              <span className="text-[11px] font-black uppercase tracking-wider">Unapproved Absence</span>
              <CalendarX size={18} />
            </div>
            <p className="text-lg font-black text-slate-900 dark:text-white">
              {policy.autoBlockOnUnapprovedAbsence ? 'Auto-Block Enabled' : 'Manual Review'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Absent on previous working day without approved leave blocks the student panel.
            </p>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 shadow-xs space-y-1.5">
            <div className="flex items-center justify-between text-emerald-500">
              <span className="text-[11px] font-black uppercase tracking-wider">Panel Restoration</span>
              <FileCheck2 size={18} />
            </div>
            <p className="text-lg font-black text-slate-900 dark:text-white">
              {policy.requireLetterApprovalToUnblock ? 'Letter + Mentor Approval' : 'Mentor Release'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Blocked student must upload PDF letter & receive mentor approval to reopen.
            </p>
          </div>
        </div>
      )}

      {/* VIEW MODE vs MENTOR EDIT MODE */}
      {editing && draft ? (
        <form onSubmit={handleSave} className="bg-white dark:bg-slate-900 border border-indigo-300 dark:border-indigo-800/70 rounded-3xl p-6 shadow-xl space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
            <div>
              <h2 className="text-lg font-black text-slate-900 dark:text-white">Edit Disciplinary Rules & Regulations</h2>
              <p className="text-xs text-slate-500">Changes saved here reflect immediately in the Student Panel.</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleReset}
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 hover:bg-rose-100 cursor-pointer"
              >
                <RotateCcw size={14} /> Reset Defaults
              </button>
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 cursor-pointer"
              >
                <X size={14} /> Cancel
              </button>
            </div>
          </div>

          {/* General & Threshold Settings */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Page Title</label>
              <input
                type="text"
                value={draft.title}
                onChange={(e) => setDraft(d => ({ ...d, title: e.target.value }))}
                className="w-full rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs sm:text-sm text-slate-900 dark:text-white"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Subtitle</label>
              <input
                type="text"
                value={draft.subtitle}
                onChange={(e) => setDraft(d => ({ ...d, subtitle: e.target.value }))}
                className="w-full rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs sm:text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Max Active Warning Cards Before Auto-Block (blocks when exceeding this count)
              </label>
              <input
                type="number"
                min={1}
                max={10}
                value={draft.maxWarningsBeforeBlock}
                onChange={(e) => setDraft(d => ({ ...d, maxWarningsBeforeBlock: Number(e.target.value) }))}
                className="w-full rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs sm:text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Coins Removed Per Warning (%)
              </label>
              <input
                type="number"
                min={0}
                max={100}
                value={draft.coinPenaltyPercent}
                onChange={(e) => setDraft(d => ({ ...d, coinPenaltyPercent: Number(e.target.value) }))}
                className="w-full rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs sm:text-sm text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-6 p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/60">
            <label className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.autoBlockOnUnapprovedAbsence}
                onChange={(e) => setDraft(d => ({ ...d, autoBlockOnUnapprovedAbsence: e.target.checked }))}
                className="w-4 h-4 accent-indigo-600 rounded"
              />
              <span>Auto-block panel if absent previous day without approved leave</span>
            </label>
            <label className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.requireLetterApprovalToUnblock}
                onChange={(e) => setDraft(d => ({ ...d, requireLetterApprovalToUnblock: e.target.checked }))}
                className="w-4 h-4 accent-indigo-600 rounded"
              />
              <span>Require PDF explanation letter & mentor approval to open blocked panel</span>
            </label>
          </div>

          {/* Editable Policy Sections */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-slate-900 dark:text-white uppercase tracking-wider">Policy Sections & Clauses</h3>
              <button
                type="button"
                onClick={addSection}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 cursor-pointer"
              >
                <Plus size={14} /> Add Section
              </button>
            </div>

            {draft.sections.map((sec, secIdx) => (
              <div key={secIdx} className="p-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 flex-1">
                    <input
                      type="text"
                      value={sec.title}
                      onChange={(e) => updateSectionField(secIdx, 'title', e.target.value)}
                      placeholder="Section Title"
                      className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-bold text-slate-900 dark:text-white"
                      required
                    />
                    <input
                      type="text"
                      value={sec.badge}
                      onChange={(e) => updateSectionField(secIdx, 'badge', e.target.value)}
                      placeholder="Badge label"
                      className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs text-slate-900 dark:text-white"
                    />
                    <select
                      value={sec.severity}
                      onChange={(e) => updateSectionField(secIdx, 'severity', e.target.value)}
                      className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-bold text-slate-900 dark:text-white"
                    >
                      <option value="warning">Warning (Amber)</option>
                      <option value="danger">Critical / Block (Rose)</option>
                      <option value="info">Protocol (Indigo)</option>
                      <option value="success">Standing (Emerald)</option>
                    </select>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeSection(secIdx)}
                    className="p-2 rounded-xl text-rose-500 hover:bg-rose-100 dark:hover:bg-rose-950/50 cursor-pointer"
                    title="Delete Section"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>

                <textarea
                  rows={2}
                  value={sec.summary}
                  onChange={(e) => updateSectionField(secIdx, 'summary', e.target.value)}
                  placeholder="Section summary..."
                  className="w-full rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs text-slate-800 dark:text-white"
                />

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-slate-500 uppercase">Rule Clauses</span>
                    <button
                      type="button"
                      onClick={() => addClause(secIdx)}
                      className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                    >
                      + Add Clause
                    </button>
                  </div>
                  {sec.clauses.map((clause, cIdx) => (
                    <div key={cIdx} className="flex items-center gap-2">
                      <input
                        type="text"
                        value={clause}
                        onChange={(e) => updateClause(secIdx, cIdx, e.target.value)}
                        placeholder={`Clause ${cIdx + 1}`}
                        className="flex-1 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs text-slate-800 dark:text-white"
                      />
                      <button
                        type="button"
                        onClick={() => removeClause(secIdx, cIdx)}
                        className="p-1.5 text-slate-400 hover:text-rose-500 cursor-pointer"
                        title="Remove Clause"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Footer Institutional Notice</label>
            <input
              type="text"
              value={draft.customNotice}
              onChange={(e) => setDraft(d => ({ ...d, customNotice: e.target.value }))}
              className="w-full rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs text-slate-900 dark:text-white"
            />
          </div>

          {selectedBatchId && selectedBatchId !== 'all' && (
            <label className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={applyToBatchOnly}
                onChange={(e) => setApplyToBatchOnly(e.target.checked)}
                className="w-4 h-4 accent-indigo-600 rounded"
              />
              <span>Apply custom rules only to batch: <strong>{selectedBatchName}</strong> (uncheck to publish across all batches)</span>
            </label>
          )}

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="px-4 py-2.5 rounded-2xl text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl text-xs font-black bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white shadow-md shadow-indigo-600/20 cursor-pointer"
            >
              <Save size={15} />
              <span>{saving ? 'Publishing...' : 'Save & Publish Rules'}</span>
            </button>
          </div>
        </form>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {(policy.sections || []).map((section, idx) => {
              const style = SEVERITY_STYLES[section.severity] || SEVERITY_STYLES.info;
              return (
                <div
                  key={section._id || idx}
                  className={`rounded-3xl border p-5 sm:p-6 shadow-xs space-y-3 ${style.card}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="text-base font-black text-slate-900 dark:text-white">{section.title}</h2>
                    {section.badge && (
                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider border shrink-0 ${style.badge}`}>
                        {section.badge}
                      </span>
                    )}
                  </div>
                  {section.summary && (
                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed font-medium">
                      {section.summary}
                    </p>
                  )}
                  <ul className="space-y-2 pt-1">
                    {(section.clauses || []).map((clause, cIdx) => (
                      <li key={cIdx} className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                        <span className={`font-black mt-0.5 ${style.bullet}`}>•</span>
                        <span>{clause}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>

          {policy.customNotice && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 text-xs font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-2.5">
              <Scale size={16} className="text-indigo-500 shrink-0" />
              <span>{policy.customNotice}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default RulesRegulations;
