import { useState, useEffect, useCallback, useMemo } from 'react';
import axios from 'axios';
import Swal from 'sweetalert2';
import {
  Sparkles,
  Palette,
  Plus,
  Play,
  Square,
  Edit3,
  Trash2,
  RefreshCw,
  Calendar,
  ShoppingBag,
  X,
  CheckCircle2,
  Loader2,
  Eye
} from 'lucide-react';
import GoldCoinIcon from './GoldCoinIcon';

const RARITY_BADGE = {
  Common: 'bg-slate-500/15 text-slate-600 dark:text-slate-300 border-slate-500/30',
  Rare: 'bg-sky-500/15 text-sky-600 dark:text-sky-300 border-sky-500/30',
  Epic: 'bg-violet-500/15 text-violet-600 dark:text-violet-300 border-violet-500/30',
  Legendary: 'bg-amber-500/15 text-amber-600 dark:text-amber-300 border-amber-500/30',
  Mythic: 'bg-fuchsia-500/15 text-fuchsia-600 dark:text-fuchsia-300 border-fuchsia-500/30'
};

const EMPTY_FORM = {
  name: '',
  monthLabel: 'Custom',
  festivalDateLabel: '',
  bannerLabel: '',
  description: '',
  rarity: 'Epic',
  primary: '#9333ea',
  accent: '#f59e0b',
  surfaceTint: '#faf5ff',
  startDate: '',
  endDate: '',
  postFestivalMode: 'paid',
  postFestivalPrice: 5000
};

const toInputDate = (val) => {
  if (!val) return '';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
};

const FestivalThemeStudio = () => {
  const [themes, setThemes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [monthFilter, setMonthFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTheme, setEditingTheme] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const fetchThemes = useCallback(async () => {
    try {
      setLoading(true);
      const { data } = await axios.get('/festival-themes');
      setThemes(Array.isArray(data?.themes) ? data.themes : []);
    } catch (err) {
      Swal.fire('Error', err.response?.data?.message || 'Failed to load festival themes.', 'error');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchThemes();
  }, [fetchThemes]);

  const months = useMemo(() => {
    const uniq = new Set(['All']);
    for (const t of themes) {
      if (t.monthLabel) uniq.add(t.monthLabel);
    }
    return Array.from(uniq);
  }, [themes]);

  const filteredThemes = useMemo(() => {
    return themes.filter((t) => {
      if (monthFilter !== 'All' && t.monthLabel !== monthFilter) return false;
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      return true;
    });
  }, [themes, monthFilter, statusFilter]);

  const counts = useMemo(() => {
    let active = 0;
    let ended = 0;
    let draft = 0;
    for (const t of themes) {
      if (t.status === 'active') active += 1;
      else if (t.status === 'ended') ended += 1;
      else draft += 1;
    }
    return { total: themes.length, active, ended, draft };
  }, [themes]);

  const openCreateModal = () => {
    setEditingTheme(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEditModal = (t) => {
    setEditingTheme(t);
    setForm({
      name: t.name || '',
      monthLabel: t.monthLabel || 'Custom',
      festivalDateLabel: t.festivalDateLabel || '',
      bannerLabel: t.bannerLabel || '',
      description: t.description || '',
      rarity: t.rarity || 'Epic',
      primary: t.palette?.primary || '#9333ea',
      accent: t.palette?.accent || '#f59e0b',
      surfaceTint: t.palette?.surfaceTint || '#faf5ff',
      startDate: toInputDate(t.startDate),
      endDate: toInputDate(t.endDate),
      postFestivalMode: t.postFestivalMode || 'paid',
      postFestivalPrice: t.postFestivalMode === 'free' ? 0 : (t.postFestivalPrice ?? 5000)
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) {
      Swal.fire('Required', 'Please enter a festival theme name.', 'warning');
      return;
    }
    try {
      setSaving(true);
      const payload = {
        name: form.name.trim(),
        monthLabel: form.monthLabel,
        festivalDateLabel: form.festivalDateLabel,
        bannerLabel: form.bannerLabel.trim() || form.name.trim(),
        description: form.description.trim(),
        rarity: form.rarity,
        palette: {
          primary: form.primary,
          accent: form.accent,
          surfaceTint: form.surfaceTint
        },
        startDate: form.startDate ? `${form.startDate}T00:00:00+05:30` : null,
        endDate: form.endDate ? `${form.endDate}T23:59:59+05:30` : null,
        postFestivalMode: form.postFestivalMode,
        postFestivalPrice: form.postFestivalMode === 'free' ? 0 : Math.max(0, Number(form.postFestivalPrice) || 0)
      };

      if (editingTheme?._id) {
        await axios.put(`/festival-themes/${editingTheme._id}`, payload);
      } else {
        await axios.post('/festival-themes', payload);
      }
      setModalOpen(false);
      await fetchThemes();
      Swal.fire({
        icon: 'success',
        title: editingTheme ? 'Theme Updated' : 'Theme Created',
        timer: 1400,
        showConfirmButton: false
      });
    } catch (err) {
      Swal.fire('Save Failed', err.response?.data?.message || 'Unable to save festival theme.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSeedPresets = async () => {
    try {
      setBusyId('seed');
      const { data } = await axios.post('/festival-themes/seed-presets', {});
      setThemes(Array.isArray(data?.themes) ? data.themes : themes);
      Swal.fire('Presets Ready', data?.message || 'All 28 festival themes are ready.', 'success');
    } catch (err) {
      Swal.fire('Error', err.response?.data?.message || 'Failed to seed festival presets.', 'error');
    } finally {
      setBusyId('');
    }
  };

  const handleViewSamplePanel = (theme) => {
    const slug = encodeURIComponent(theme.slug || theme._id || 'festival-preview');
    const qs = new URLSearchParams({
      name: theme.name || '',
      primary: theme.palette?.primary || '#9333ea',
      accent: theme.palette?.accent || '#f59e0b',
      tint: theme.palette?.surfaceTint || '#faf5ff',
      month: theme.monthLabel || '',
      day: theme.festivalDateLabel || '',
      banner: theme.bannerLabel || '',
      desc: theme.description || '',
      rarity: theme.rarity || 'Epic',
      status: theme.status || 'draft',
      mode: theme.postFestivalMode || 'paid',
      price: String(theme.postFestivalPrice ?? 0)
    }).toString();
    window.open(`/admin/theme-preview/${slug}?${qs}`, '_blank', 'noopener,noreferrer');
  };

  const handleRelease = async (theme) => {
    const res = await Swal.fire({
      title: `Release "${theme.name}"?`,
      html: `
        <div class="text-sm text-left space-y-2">
          <p>This theme will become <b>FREE globally for all students &amp; mentors</b> for <b>7 days</b>.</p>
          <p>After the Festival Week ends, it will automatically move to <b>Shop → Themes</b> as:
            <b>${theme.postFestivalMode === 'free' ? 'FREE (0 Coins)' : `${Number(theme.postFestivalPrice || 0).toLocaleString()} Coins`}</b>.
          </p>
        </div>
      `,
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: 'Release Now (7 Days)',
      confirmButtonColor: theme.palette?.primary || '#9333ea'
    });
    if (!res.isConfirmed) return;

    try {
      setBusyId(theme._id);
      const { data } = await axios.post(`/festival-themes/${theme._id}/release`, {
        durationDays: 7,
        postFestivalMode: theme.postFestivalMode,
        postFestivalPrice: theme.postFestivalPrice
      });
      await fetchThemes();
      Swal.fire('Festival Week Live!', data?.message || `${theme.name} is now active.`, 'success');
    } catch (err) {
      Swal.fire('Error', err.response?.data?.message || 'Unable to release theme.', 'error');
    } finally {
      setBusyId('');
    }
  };

  const handleEndToStore = async (theme) => {
    const res = await Swal.fire({
      title: `End "${theme.name}" Week?`,
      input: 'select',
      inputOptions: {
        paid: `Move to Theme Store as PAID (${Number(theme.postFestivalPrice || 5000).toLocaleString()} Coins)`,
        free: 'Move to Theme Store as FREE (0 Coins)'
      },
      inputValue: theme.postFestivalMode || 'paid',
      showCancelButton: true,
      confirmButtonText: 'End & Publish to Store'
    });
    if (!res.isConfirmed) return;

    const chosenMode = res.value || 'paid';
    let price = chosenMode === 'free' ? 0 : (theme.postFestivalPrice || 5000);
    if (chosenMode === 'paid') {
      const pricePrompt = await Swal.fire({
        title: 'Set Theme Store Price (Coins)',
        input: 'number',
        inputValue: price,
        inputAttributes: { min: 0, step: 100 },
        showCancelButton: true,
        confirmButtonText: 'Confirm & Publish'
      });
      if (!pricePrompt.isConfirmed) return;
      price = Math.max(0, Number(pricePrompt.value) || 0);
    }

    try {
      setBusyId(theme._id);
      const { data } = await axios.post(`/festival-themes/${theme._id}/end`, {
        postFestivalMode: chosenMode,
        postFestivalPrice: price
      });
      await fetchThemes();
      Swal.fire('Published to Theme Store', data?.message || 'Moved to Shop → Themes.', 'success');
    } catch (err) {
      Swal.fire('Error', err.response?.data?.message || 'Unable to end festival theme.', 'error');
    } finally {
      setBusyId('');
    }
  };

  const handleDelete = async (theme) => {
    const res = await Swal.fire({
      title: `Delete "${theme.name}"?`,
      text: 'This removes the draft from Festival Theme Studio.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#ef4444',
      confirmButtonText: 'Delete'
    });
    if (!res.isConfirmed) return;
    try {
      setBusyId(theme._id);
      await axios.delete(`/festival-themes/${theme._id}`);
      await fetchThemes();
    } catch (err) {
      Swal.fire('Error', err.response?.data?.message || 'Failed to delete theme.', 'error');
    } finally {
      setBusyId('');
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Toolbar */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
            <Sparkles size={20} className="text-fuchsia-500" /> Festival Theme Studio
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            28 ready-to-release Indian &amp; global festival themes. Release for a <strong>Festival Week (free globally)</strong> — afterwards each theme automatically moves into <strong>Shop → Themes</strong> as Paid or Free.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleSeedPresets}
            disabled={busyId === 'seed'}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 cursor-pointer disabled:opacity-60"
          >
            {busyId === 'seed' ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
            Sync 28 Presets
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-purple-600 to-fuchsia-600 text-white text-xs font-black shadow-md hover:brightness-105 cursor-pointer"
          >
            <Plus size={14} /> New Festival Theme
          </button>
        </div>
      </div>

      {/* KPI & Filter Strip */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: 'all', label: `All (${counts.total})` },
            { id: 'active', label: `Live (${counts.active})` },
            { id: 'draft', label: `Ready (${counts.draft})` },
            { id: 'ended', label: `In Store (${counts.ended})` }
          ].map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setStatusFilter(s.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                statusFilter === s.id
                  ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>

        <select
          value={monthFilter}
          onChange={(e) => setMonthFilter(e.target.value)}
          className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-700 dark:text-slate-200"
        >
          {months.map((m) => (
            <option key={m} value={m}>{m === 'All' ? 'All Months' : m}</option>
          ))}
        </select>
      </div>

      {/* Themes Grid */}
      {loading ? (
        <div className="py-16 flex flex-col items-center justify-center gap-2 text-slate-500">
          <Loader2 size={28} className="animate-spin text-purple-500" />
          <span className="text-xs font-bold">Loading Festival Theme Studio...</span>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredThemes.map((t) => {
            const isLive = t.status === 'active';
            const isEnded = t.status === 'ended';
            const primary = t.palette?.primary || '#9333ea';
            const accent = t.palette?.accent || '#f59e0b';
            return (
              <div
                key={t._id}
                className={`rounded-3xl border overflow-hidden bg-white dark:bg-slate-900 shadow-sm flex flex-col justify-between transition-all ${
                  isLive
                    ? 'border-amber-400 ring-2 ring-amber-400/50 shadow-lg'
                    : 'border-slate-200 dark:border-slate-800 hover:shadow-md'
                }`}
              >
                {/* Theme Swatch Banner */}
                <div
                  className="h-20 p-4 flex items-start justify-between relative"
                  style={{ background: `linear-gradient(135deg, ${primary} 0%, ${accent} 100%)` }}
                >
                  <span className="px-2.5 py-0.5 rounded-full bg-black/40 backdrop-blur-sm text-white text-[10px] font-black uppercase tracking-wider">
                    {t.monthLabel || 'Custom'}{t.festivalDateLabel ? ` • ${t.festivalDateLabel}` : ''}
                  </span>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase border bg-white/90 text-slate-900`}>
                    {isLive ? 'LIVE NOW' : isEnded ? 'IN STORE' : t.rarity}
                  </span>
                </div>

                {/* Body */}
                <div className="p-4 flex-1 flex flex-col gap-3">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-black text-slate-900 dark:text-white truncate">{t.name}</h3>
                      <span className={`px-2 py-0.5 rounded-full border text-[9px] font-black uppercase shrink-0 ${RARITY_BADGE[t.rarity] || RARITY_BADGE.Epic}`}>
                        {t.rarity}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">{t.description}</p>
                  </div>

                  {/* Swatch Dots + Post-Festival Price */}
                  <div className="flex items-center justify-between gap-2 text-xs bg-slate-50 dark:bg-slate-800/50 rounded-xl px-3 py-2 border border-slate-100 dark:border-slate-800">
                    <div className="flex items-center gap-1.5">
                      <span className="w-4 h-4 rounded-full border border-white shadow-sm" style={{ backgroundColor: primary }} title={`Primary: ${primary}`} />
                      <span className="w-4 h-4 rounded-full border border-white shadow-sm" style={{ backgroundColor: accent }} title={`Accent: ${accent}`} />
                      <span className="text-[10px] font-mono text-slate-500">{primary}</span>
                    </div>
                    <span className="inline-flex items-center gap-1 font-black text-[11px] text-amber-600 dark:text-amber-400">
                      <ShoppingBag size={12} />
                      {t.postFestivalMode === 'free' ? 'FREE' : (
                        <>{Number(t.postFestivalPrice || 0).toLocaleString()} <GoldCoinIcon size={12} /></>
                      )}
                    </span>
                  </div>

                  {/* Schedule Info */}
                  {(t.startDate || t.endDate) && (
                    <p className="text-[10px] font-semibold text-slate-400 flex items-center gap-1.5">
                      <Calendar size={11} />
                      {toInputDate(t.startDate) || '—'} → {toInputDate(t.endDate) || '—'} (IST)
                    </p>
                  )}

                  {/* Actions */}
                  <div className="flex items-center gap-1.5 pt-1 mt-auto">
                    {isLive ? (
                      <button
                        type="button"
                        onClick={() => handleEndToStore(t)}
                        disabled={busyId === t._id}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black cursor-pointer disabled:opacity-60"
                      >
                        <Square size={12} /> End &amp; Store
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleRelease(t)}
                        disabled={busyId === t._id}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-white text-xs font-black shadow-sm hover:brightness-105 cursor-pointer disabled:opacity-60"
                        style={{ background: `linear-gradient(135deg, ${primary}, ${accent})` }}
                      >
                        {busyId === t._id ? <Loader2 size={12} className="animate-spin" /> : <Play size={12} />}
                        {isEnded ? 'Re-Release' : 'Release Week'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleViewSamplePanel(t)}
                      className="inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-xl border border-indigo-200 dark:border-indigo-500/40 bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-500/25 text-xs font-black cursor-pointer shrink-0 transition-colors"
                      title="View sample student panel in a new tab"
                    >
                      <Eye size={13} /> View
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditModal(t)}
                      className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-indigo-500 cursor-pointer shrink-0"
                      title="Edit theme colors, dates & price"
                    >
                      <Edit3 size={14} />
                    </button>
                    {!isLive && (
                      <button
                        type="button"
                        onClick={() => handleDelete(t)}
                        className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-rose-500 cursor-pointer shrink-0"
                        title="Delete theme"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm" onClick={() => setModalOpen(false)}>
          <form
            onSubmit={handleSave}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
                <Palette size={18} className="text-purple-500" />
                {editingTheme ? 'Edit Festival Theme' : 'Create Festival Theme'}
              </h3>
              <button type="button" onClick={() => setModalOpen(false)} className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer">
                <X size={18} />
              </button>
            </div>

            {/* Live Preview Card */}
            <div
              className="rounded-2xl p-4 text-white shadow-lg flex items-center justify-between"
              style={{ background: `linear-gradient(135deg, ${form.primary} 0%, ${form.accent} 100%)` }}
            >
              <div>
                <p className="text-[10px] font-black uppercase tracking-wider opacity-90">Live Preview</p>
                <p className="text-base font-black">{form.name || 'Festival Theme Name'}</p>
                <p className="text-[11px] opacity-90">{form.bannerLabel || 'Festival Week Banner'}</p>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-white/25 backdrop-blur-sm text-[10px] font-black uppercase">
                {form.postFestivalMode === 'free' ? 'Free After' : `${Number(form.postFestivalPrice || 0).toLocaleString()} Coins`}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] font-bold text-slate-500">Theme Name *</label>
                <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" required />
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-500">Rarity</label>
                <select value={form.rarity} onChange={(e) => setForm({ ...form, rarity: e.target.value })} className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm">
                  {['Common', 'Rare', 'Epic', 'Legendary', 'Mythic'].map((r) => <option key={r} value={r}>{r}</option>)}
                </select>
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-500">Month</label>
                <input value={form.monthLabel} onChange={(e) => setForm({ ...form, monthLabel: e.target.value })} className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-500">Festival Date Label</label>
                <input value={form.festivalDateLabel} onChange={(e) => setForm({ ...form, festivalDateLabel: e.target.value })} placeholder="e.g. Oct 29" className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
              </div>
            </div>

            <div>
              <label className="text-[11px] font-bold text-slate-500">Banner Label</label>
              <input value={form.bannerLabel} onChange={(e) => setForm({ ...form, bannerLabel: e.target.value })} placeholder="e.g. Diwali Festival of Lights Week" className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
            </div>

            <div>
              <label className="text-[11px] font-bold text-slate-500">Description</label>
              <textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={2} className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
            </div>

            {/* Color Pickers */}
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="text-[11px] font-bold text-slate-500">Primary</label>
                <input type="color" value={form.primary} onChange={(e) => setForm({ ...form, primary: e.target.value })} className="w-full h-10 mt-1 rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer" />
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-500">Accent</label>
                <input type="color" value={form.accent} onChange={(e) => setForm({ ...form, accent: e.target.value })} className="w-full h-10 mt-1 rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer" />
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-500">Tint</label>
                <input type="color" value={form.surfaceTint} onChange={(e) => setForm({ ...form, surfaceTint: e.target.value })} className="w-full h-10 mt-1 rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer" />
              </div>
            </div>

            {/* Schedule Window */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] font-bold text-slate-500">Start Date (IST)</label>
                <input type="date" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-500">End Date (IST)</label>
                <input type="date" value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
              </div>
            </div>

            {/* After Festival Week Mode */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-700 p-3.5 space-y-2.5 bg-slate-50/70 dark:bg-slate-800/40">
              <p className="text-xs font-black text-slate-700 dark:text-slate-200">After Festival Week Ends</p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setForm({ ...form, postFestivalMode: 'paid' })}
                  className={`flex-1 py-2 rounded-xl text-xs font-bold border cursor-pointer ${form.postFestivalMode === 'paid' ? 'bg-amber-500 text-slate-950 border-amber-500' : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'}`}
                >
                  Paid in Theme Store
                </button>
                <button
                  type="button"
                  onClick={() => setForm({ ...form, postFestivalMode: 'free', postFestivalPrice: 0 })}
                  className={`flex-1 py-2 rounded-xl text-xs font-bold border cursor-pointer ${form.postFestivalMode === 'free' ? 'bg-emerald-500 text-white border-emerald-500' : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'}`}
                >
                  Free for Everyone
                </button>
              </div>
              {form.postFestivalMode === 'paid' && (
                <div>
                  <label className="text-[11px] font-bold text-slate-500">Store Price (Coins)</label>
                  <input
                    type="number"
                    min="0"
                    step="100"
                    value={form.postFestivalPrice}
                    onChange={(e) => setForm({ ...form, postFestivalPrice: e.target.value })}
                    className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-bold"
                  />
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer">
                Cancel
              </button>
              <button type="submit" disabled={saving} className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-gradient-to-r from-purple-600 to-fuchsia-600 text-white text-xs font-black cursor-pointer disabled:opacity-60">
                {saving ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
                {editingTheme ? 'Save Changes' : 'Create Theme'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default FestivalThemeStudio;
