import { useState, useEffect } from 'react';
import axios from 'axios';
import Swal from 'sweetalert2';
import { Calendar, PartyPopper, Plus, Trash2, X, Loader2 } from 'lucide-react';

/**
 * Simple Mentor modal to add or remove Festival / Public Holiday dates for a batch.
 * Students in Cluster B with "No Festival Workload" automatically receive 0 tasks & 0 check-in hours on marked dates.
 */
const FestivalDatesModal = ({
  isOpen,
  onClose,
  batchId,
  batchName = '',
  initialFestivals = [],
  onChanged
}) => {
  const [festivals, setFestivals] = useState(initialFestivals);
  const [todayDateStr, setTodayDateStr] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deletingDate, setDeletingDate] = useState('');
  const [dateStr, setDateStr] = useState('');
  const [name, setName] = useState('');

  useEffect(() => {
    if (!isOpen || !batchId || batchId === 'all') return;
    let active = true;
    const loadFestivals = async () => {
      setLoading(true);
      try {
        const { data } = await axios.get(`/checkin-access/festivals/${batchId}`);
        if (!active) return;
        setFestivals(Array.isArray(data?.festivalDates) ? data.festivalDates : []);
        setTodayDateStr(data?.todayDateStr || '');
        if (!dateStr && data?.todayDateStr) {
          setDateStr(data.todayDateStr);
        }
      } catch (err) {
        if (active) {
          console.error('Failed to load batch festivals:', err);
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    loadFestivals();
    return () => { active = false; };
  }, [isOpen, batchId]);

  if (!isOpen) return null;

  const handleAddFestival = async (e) => {
    e.preventDefault();
    if (!dateStr) {
      Swal.fire('Missing Date', 'Please pick a festival date.', 'warning');
      return;
    }
    setSaving(true);
    try {
      const { data } = await axios.post(`/checkin-access/festivals/${batchId}`, {
        dateStr,
        name: name.trim() || 'Festival Holiday'
      });
      const updated = Array.isArray(data?.festivalDates) ? data.festivalDates : [];
      setFestivals(updated);
      setName('');
      Swal.fire({
        toast: true,
        position: 'top-end',
        icon: 'success',
        title: `Marked ${dateStr} as Festival Holiday`,
        timer: 2200,
        showConfirmButton: false
      });
      if (typeof onChanged === 'function') {
        onChanged(updated, data?.todayFestival || null);
      }
    } catch (err) {
      Swal.fire('Error', err.response?.data?.message || 'Failed to save festival date.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteFestival = async (targetDate) => {
    setDeletingDate(targetDate);
    try {
      const { data } = await axios.delete(`/checkin-access/festivals/${batchId}/${targetDate}`);
      const updated = Array.isArray(data?.festivalDates) ? data.festivalDates : [];
      setFestivals(updated);
      Swal.fire({
        toast: true,
        position: 'top-end',
        icon: 'info',
        title: `Removed festival on ${targetDate}`,
        timer: 2000,
        showConfirmButton: false
      });
      if (typeof onChanged === 'function') {
        onChanged(updated, data?.todayFestival || null);
      }
    } catch (err) {
      Swal.fire('Error', err.response?.data?.message || 'Failed to delete festival date.', 'error');
    } finally {
      setDeletingDate('');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4" onClick={onClose}>
      <div
        className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 bg-gradient-to-r from-purple-600 to-fuchsia-600 text-white">
          <div className="flex items-center gap-2.5 min-w-0">
            <PartyPopper size={20} className="shrink-0" />
            <div className="min-w-0">
              <h3 className="text-sm font-black truncate">Festival & Public Holidays</h3>
              <p className="text-[11px] text-purple-100 truncate">
                {batchName || 'Selected Batch'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/20 text-white cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <p className="text-xs text-slate-600 dark:text-slate-300 bg-purple-50 dark:bg-purple-950/30 border border-purple-200/80 dark:border-purple-800/40 rounded-xl px-3 py-2">
            Cluster B students who enabled <strong>No Festival Workload</strong> will automatically get <strong>0 Check-In hours</strong> and <strong>0 tasks</strong> on these dates. Cluster A stays regular.
          </p>

          {(!batchId || batchId === 'all') ? (
            <div className="text-center py-6 text-xs text-slate-500 font-semibold">
              Please select a specific batch first to manage its festival dates.
            </div>
          ) : (
            <>
              {/* Add Festival Form */}
              <form onSubmit={handleAddFestival} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
                <div className="sm:col-span-4 space-y-1">
                  <label className="text-[10px] font-black uppercase tracking-wider text-slate-500">Date</label>
                  <input
                    type="date"
                    value={dateStr}
                    onChange={(e) => setDateStr(e.target.value)}
                    required
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-800 dark:text-white outline-none focus:border-purple-500"
                  />
                </div>
                <div className="sm:col-span-5 space-y-1">
                  <label className="text-[10px] font-black uppercase tracking-wider text-slate-500">Festival Name</label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g., Diwali, Christmas"
                    maxLength={60}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-white outline-none focus:border-purple-500"
                  />
                </div>
                <div className="sm:col-span-3">
                  <button
                    type="submit"
                    disabled={saving}
                    className="w-full py-2 px-3 rounded-xl bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {saving ? <Loader2 size={13} className="animate-spin" /> : <Plus size={14} />}
                    <span>Mark</span>
                  </button>
                </div>
              </form>

              {/* Saved Festivals List */}
              <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
                <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-slate-400">
                  <span>Marked Festival Dates ({festivals.length})</span>
                  {todayDateStr && <span>Today: {todayDateStr}</span>}
                </div>

                {loading ? (
                  <div className="py-6 flex items-center justify-center text-xs text-slate-400 gap-2">
                    <Loader2 size={14} className="animate-spin" /> Loading festival dates...
                  </div>
                ) : festivals.length === 0 ? (
                  <div className="py-6 text-center rounded-xl border border-dashed border-slate-200 dark:border-slate-700 text-xs text-slate-400">
                    No festival holidays added yet for this batch.
                  </div>
                ) : (
                  festivals.map((fest) => {
                    const isToday = fest.dateStr === todayDateStr;
                    return (
                      <div
                        key={fest.dateStr}
                        className={`flex items-center justify-between gap-3 px-3 py-2 rounded-xl border text-xs ${
                          isToday
                            ? 'bg-purple-50 dark:bg-purple-950/30 border-purple-300 dark:border-purple-700/60'
                            : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200/80 dark:border-slate-700/60'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Calendar size={14} className={isToday ? 'text-purple-600 shrink-0' : 'text-slate-400 shrink-0'} />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-bold text-slate-800 dark:text-white">{fest.dateStr}</span>
                              {isToday && (
                                <span className="px-1.5 py-0.5 rounded bg-purple-600 text-white text-[9px] font-black uppercase">
                                  Today
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-slate-600 dark:text-slate-300 font-semibold truncate">
                              {fest.name || 'Festival Holiday'}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={deletingDate === fest.dateStr}
                          onClick={() => handleDeleteFestival(fest.dateStr)}
                          className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10 disabled:opacity-50 cursor-pointer shrink-0"
                          title="Remove festival date"
                        >
                          {deletingDate === fest.dateStr ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default FestivalDatesModal;
