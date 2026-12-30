import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import axios from 'axios';
import {
  Timer,
  Play,
  Pause,
  Square,
  Volume2,
  VolumeX,
  Plus,
  Minus,
  RefreshCw,
  Loader2,
  Radio,
  Sparkles,
  History,
  Bell
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  TIMER_MILESTONES,
  TIMER_START_EVENT,
  announceTimerMilestone,
  unlockTimerAudio,
  formatTimerClock
} from '../../utils/timerVoiceAnnouncer';

const QUICK_PRESETS = [
  { label: '2m', sec: 120 },
  { label: '5m', sec: 300 },
  { label: '10m', sec: 600 },
  { label: '15m', sec: 900 },
  { label: '20m', sec: 1200 },
  { label: '30m', sec: 1800 },
  { label: '45m', sec: 2700 },
  { label: '60m', sec: 3600 }
];

const BADGE_MILESTONES = [300, 240, 180, 120, 60, 30, 10, 5, 1, 0];

const syncTimerFromServer = (t, serverOffsetMs = 0) => {
  const endsAtMs = t.endsAt ? new Date(t.endsAt).getTime() : 0;
  const now = Date.now();
  if (t.status === 'running') {
    const deadlineLocalMs = endsAtMs > 0
      ? endsAtMs - serverOffsetMs
      : now + Math.max(0, typeof t.remainingMs === 'number' ? t.remainingMs : 0);
    const remMs = Math.max(0, deadlineLocalMs - now);
    return {
      ...t,
      status: remMs <= 0 ? 'completed' : 'running',
      _endsAtMs: endsAtMs,
      _localDeadlineMs: deadlineLocalMs,
      _frozenRemainingMs: remMs
    };
  }
  if (t.status === 'paused') {
    return {
      ...t,
      _endsAtMs: endsAtMs,
      _localDeadlineMs: null,
      _frozenRemainingMs: Math.max(0, Number(t.remainingMsWhenPaused ?? t.remainingMs) || 0)
    };
  }
  return {
    ...t,
    _endsAtMs: endsAtMs,
    _localDeadlineMs: null,
    _frozenRemainingMs: 0
  };
};

const getRemainingMs = (t, nowMs) => {
  if (t.status === 'running' && typeof t._localDeadlineMs === 'number') {
    return Math.max(0, t._localDeadlineMs - nowMs);
  }
  if (t.status === 'paused') {
    return Math.max(0, Number(t._frozenRemainingMs) || 0);
  }
  return 0;
};

const ClassTimer = () => {
  const { user, batchesList, selectedBatchId, socket } = useAuth();
  const isAdmin = user?.role === 'admin';

  const [targetScope, setTargetScope] = useState(
    isAdmin ? (selectedBatchId && selectedBatchId !== 'all' ? selectedBatchId : 'all') : (selectedBatchId && selectedBatchId !== 'all' ? selectedBatchId : batchesList?.[0]?._id || '')
  );
  const [title, setTitle] = useState('Class Activity Timer');
  const [hours, setHours] = useState(0);
  const [minutes, setMinutes] = useState(10);
  const [seconds, setSeconds] = useState(0);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(true);

  const [timers, setTimers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [actionId, setActionId] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [toast, setToast] = useState(null);
  const serverOffsetRef = useRef(0);
  const bestRttRef = useRef(Infinity);
  const completedIdsRef = useRef(new Set());

  const notify = (text, ok = true) => {
    setToast({ text, ok, id: Date.now() });
    setTimeout(() => setToast(null), 3000);
  };

  useEffect(() => {
    if (!targetScope && !isAdmin && batchesList?.length > 0) {
      setTargetScope(batchesList[0]._id);
    }
  }, [targetScope, isAdmin, batchesList]);

  const upsertTimer = useCallback((raw) => {
    if (!raw?._id) return;
    // Never overwrite serverOffsetRef from socket payloads (change-stream delay skews clock!)
    const synced = syncTimerFromServer(raw, serverOffsetRef.current);
    if (synced.status === 'completed' || synced.status === 'stopped') {
      completedIdsRef.current.add(synced._id);
    } else if (synced.status === 'running' && getRemainingMs(synced, Date.now()) > 1000) {
      completedIdsRef.current.delete(synced._id);
    }
    setTimers((prev) => {
      const rest = prev.filter((item) => item._id !== synced._id);
      return [synced, ...rest].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    });
  }, []);

  const loadTimers = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const tStart = Date.now();
      const { data } = await axios.get('/class-timer/manage', {
        _forceRefresh: true,
        params: { _ts: tStart }
      });
      const tEnd = Date.now();
      if (typeof data?.serverNow === 'number') {
        const rtt = Math.max(0, tEnd - tStart);
        const sampleOffset = data.serverNow - Math.round((tStart + tEnd) / 2);
        if (
          bestRttRef.current === Infinity ||
          rtt <= bestRttRef.current * 1.35 ||
          Math.abs(sampleOffset - serverOffsetRef.current) > 2500
        ) {
          serverOffsetRef.current = sampleOffset;
          bestRttRef.current = Math.min(bestRttRef.current, rtt);
        }
      }
      const list = Array.isArray(data?.timers) ? data.timers : [];
      setTimers(
        list.map((raw) => {
          const synced = syncTimerFromServer(raw, serverOffsetRef.current);
          if (completedIdsRef.current.has(synced._id) && synced.status === 'running' && getRemainingMs(synced, Date.now()) <= 1500) {
            return { ...synced, status: 'completed', _localDeadlineMs: null, _frozenRemainingMs: 0 };
          }
          return synced;
        })
      );
    } catch {
      if (!silent) setTimers([]);
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTimers(false);
  }, [loadTimers]);

  useEffect(() => {
    if (!socket) return undefined;
    const onEvent = (payload) => {
      if (payload?._id) {
        upsertTimer(payload);
      } else {
        loadTimers(true);
      }
    };
    const onReconnect = () => loadTimers(true);
    socket.on('connect', onReconnect);
    socket.on('class-timer:updated', onEvent);
    socket.on('class-timer:stopped', onEvent);
    socket.on('class-timer:completed', onEvent);
    return () => {
      socket.off('connect', onReconnect);
      socket.off('class-timer:updated', onEvent);
      socket.off('class-timer:stopped', onEvent);
      socket.off('class-timer:completed', onEvent);
    };
  }, [socket, upsertTimer, loadTimers]);

  const activeTimers = useMemo(
    () => timers.filter((t) => t.status === 'running' || t.status === 'paused'),
    [timers]
  );
  const historyTimers = useMemo(
    () => timers.filter((t) => t.status !== 'running' && t.status !== 'paused').slice(0, 12),
    [timers]
  );

  // Smooth 1s-aligned tick for live countdown cards; pauses repaints when tab is hidden
  useEffect(() => {
    if (activeTimers.length === 0) return undefined;
    let lastSecKey = '';
    const id = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      const now = Date.now();
      const secKey = activeTimers.map((t) => `${t._id}:${Math.ceil(getRemainingMs(t, now) / 1000)}`).join('|');
      if (secKey !== lastSecKey) {
        lastSecKey = secKey;
        setNowMs(now);
      }
      const expiredIds = activeTimers
        .filter((t) => t.status === 'running' && getRemainingMs(t, now) <= 0)
        .map((t) => t._id);
      if (expiredIds.length > 0) {
        expiredIds.forEach((eid) => completedIdsRef.current.add(eid));
        setTimers((prev) =>
          prev.map((item) =>
            expiredIds.includes(item._id)
              ? { ...item, status: 'completed', _localDeadlineMs: null, _frozenRemainingMs: 0 }
              : item
          )
        );
        setTimeout(() => loadTimers(true), 800);
      }
    }, 350);
    return () => clearInterval(id);
  }, [activeTimers, loadTimers]);

  const totalSeconds = Math.max(0, Number(hours) * 3600 + Number(minutes) * 60 + Number(seconds));

  const applyPreset = (sec) => {
    setHours(Math.floor(sec / 3600));
    setMinutes(Math.floor((sec % 3600) / 60));
    setSeconds(sec % 60);
  };

  const handleTestVoice = () => {
    unlockTimerAudio();
    announceTimerMilestone(TIMER_START_EVENT, { voiceEnabled, soundEnabled });
    notify('Played smooth female voice preview: "SaRu Timer Started"');
  };

  const handleLaunch = async (e) => {
    e.preventDefault();
    if (totalSeconds < 1) {
      notify('Please set a duration of at least 1 second.', false);
      return;
    }
    if (!targetScope) {
      notify('Please select a target batch.', false);
      return;
    }
    unlockTimerAudio();
    setSubmitting(true);
    try {
      const payload = {
        title: title.trim() || 'Class Timer',
        scope: targetScope === 'all' ? 'all' : 'batch',
        batchId: targetScope === 'all' ? null : targetScope,
        durationSeconds: totalSeconds,
        voiceEnabled,
        soundEnabled
      };
      const { data } = await axios.post('/class-timer', payload);
      notify(data?.message || 'Live timer broadcast to students!', true);
      if (data?.timer) {
        // Mark any previous timers for same target as stopped locally right away
        setTimers((prev) =>
          prev.map((item) =>
            item.status === 'running' || item.status === 'paused'
              ? (data.timer.scope === 'all' && item.scope === 'all') ||
                (data.timer.scope === 'batch' && String(item.batchId) === String(data.timer.batchId))
                ? { ...item, status: 'stopped', _localDeadlineMs: null, _frozenRemainingMs: 0 }
                : item
              : item
          )
        );
        upsertTimer(data.timer);
      } else {
        loadTimers(true);
      }
    } catch (err) {
      notify(err?.response?.data?.message || 'Failed to launch timer.', false);
    } finally {
      setSubmitting(false);
    }
  };

  const runAction = async (id, action, body = {}) => {
    setActionId(`${id}:${action}`);
    try {
      const { data } = await axios.put(`/class-timer/${id}/${action}`, body);
      if (data?.timer) {
        upsertTimer(data.timer);
      } else {
        loadTimers(true);
      }
    } catch (err) {
      notify(err?.response?.data?.message || `Failed to ${action} timer.`, false);
    } finally {
      setActionId('');
    }
  };

  return (
    <div className="max-w-6xl mx-auto p-4 md:p-6 space-y-6 text-slate-100">
      {toast && (
        <div
          className={`fixed top-20 right-5 z-50 px-4 py-3 rounded-xl border text-xs font-bold shadow-xl backdrop-blur-md ${
            toast.ok
              ? 'bg-emerald-950/95 border-emerald-400/60 text-emerald-200'
              : 'bg-rose-950/95 border-rose-400/60 text-rose-200'
          }`}
        >
          {toast.text}
        </div>
      )}

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl md:text-2xl font-black tracking-tight flex items-center gap-2.5">
            <Timer className="w-6 h-6 text-amber-400" />
            Live Broadcast Class Timer
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Broadcast a draggable, resizable popup timer to student screens with automatic voice &amp; sound alerts.
          </p>
        </div>

        <button
          type="button"
          onClick={() => loadTimers(false)}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold cursor-pointer"
        >
          <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
          Refresh
        </button>
      </div>

      {/* Create & Launch Form */}
      <form
        onSubmit={handleLaunch}
        className="rounded-2xl bg-slate-900 border border-amber-500/30 p-5 space-y-4 shadow-xl"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-extrabold text-amber-300 uppercase tracking-wider flex items-center gap-1.5">
            <Sparkles size={14} /> Set &amp; Broadcast Timer
          </h2>
          <button
            type="button"
            onClick={handleTestVoice}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/40 text-sky-300 text-[11px] font-bold cursor-pointer"
          >
            <Bell size={12} /> Test Voice &amp; Sound
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-bold text-slate-400 mb-1">Timer Title</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={100}
              placeholder="e.g. Coding Challenge, Demo Time, Quiz..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-400 mb-1">Target Audience</label>
            <select
              value={targetScope}
              onChange={(e) => setTargetScope(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs font-semibold text-white focus:border-amber-400 focus:outline-none"
            >
              {isAdmin && <option value="all">🌐 All Students (Global Popup)</option>}
              {(batchesList || []).map((b) => (
                <option key={b._id} value={b._id}>
                  {b.batchName}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Presets + Custom Duration */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold text-slate-400 mr-1">Quick Presets:</span>
            {QUICK_PRESETS.map((p) => (
              <button
                key={p.sec}
                type="button"
                onClick={() => applyPreset(p.sec)}
                className={`px-3 py-1.5 rounded-lg border text-xs font-extrabold cursor-pointer transition-all ${
                  totalSeconds === p.sec
                    ? 'bg-amber-500 border-amber-300 text-slate-950'
                    : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-amber-400/50'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-3 sm:max-w-sm gap-2.5">
            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Hours</label>
              <input
                type="number"
                min={0}
                max={23}
                value={hours}
                onChange={(e) => setHours(Math.max(0, Math.min(23, Number(e.target.value) || 0)))}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-center font-mono text-sm font-black text-white focus:border-amber-400 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Minutes</label>
              <input
                type="number"
                min={0}
                max={59}
                value={minutes}
                onChange={(e) => setMinutes(Math.max(0, Math.min(59, Number(e.target.value) || 0)))}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-center font-mono text-sm font-black text-white focus:border-amber-400 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Seconds</label>
              <input
                type="number"
                min={0}
                max={59}
                value={seconds}
                onChange={(e) => setSeconds(Math.max(0, Math.min(59, Number(e.target.value) || 0)))}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-center font-mono text-sm font-black text-white focus:border-amber-400 focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Voice / SFX Toggles + Milestone Preview */}
        <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={voiceEnabled}
                onChange={(e) => setVoiceEnabled(e.target.checked)}
                className="accent-amber-400 w-4 h-4"
              />
              {voiceEnabled ? <Volume2 size={14} className="text-emerald-400" /> : <VolumeX size={14} className="text-slate-500" />}
              Voice Announcements
            </label>
            <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={soundEnabled}
                onChange={(e) => setSoundEnabled(e.target.checked)}
                className="accent-amber-400 w-4 h-4"
              />
              Sound Effects (Chimes, Ticks &amp; Stop Alarm)
            </label>
          </div>
          <p className="text-[11px] text-slate-400 leading-relaxed">
            Auto-announces (smooth female voice):{' '}
            <span className="font-mono font-bold text-amber-300">
              SaRu Timer Started • 5m • 4m • 3m • 2m • 1m • 30s • 10s • 9 • 8 • 7 • 6 • 5 • 4 • 3 • 2 • 1 • TIME UP!
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800">
          <span className="text-xs text-slate-400">
            Preview Duration:{' '}
            <b className="font-mono text-amber-300 text-sm">{formatTimerClock(totalSeconds * 1000)}</b>
          </span>
          <button
            type="submit"
            disabled={submitting || totalSeconds < 1 || !targetScope}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:brightness-110 disabled:opacity-40 text-slate-950 text-xs font-black shadow-lg cursor-pointer"
          >
            {submitting ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} className="fill-slate-950" />}
            Launch Live Timer Popup
          </button>
        </div>
      </form>

      {/* Active Live Timers */}
      <div className="space-y-3">
        <h2 className="text-xs font-black uppercase tracking-wider text-rose-300 flex items-center gap-1.5">
          <Radio size={13} /> Active Live Timers ({activeTimers.length})
        </h2>

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-10 text-slate-400 text-xs">
            <Loader2 size={16} className="animate-spin text-amber-400" /> Loading timers…
          </div>
        ) : activeTimers.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-800 p-6 text-center text-xs text-slate-500">
            No live timer running right now. Set a duration above and click &ldquo;Launch Live Timer Popup&rdquo;.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4">
            {activeTimers.map((t) => {
              const remMs = getRemainingMs(t, nowMs);
              const remSec = Math.ceil(remMs / 1000);
              const isPaused = t.status === 'paused';
              return (
                <div
                  key={t._id}
                  className={`rounded-2xl border p-5 space-y-4 ${
                    isPaused
                      ? 'bg-slate-900/90 border-indigo-400/50'
                      : remSec <= 60
                        ? 'bg-rose-950/30 border-rose-400/60 shadow-lg shadow-rose-500/15'
                        : 'bg-slate-900/90 border-amber-400/45 shadow-lg shadow-amber-500/10'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black uppercase border ${
                            isPaused
                              ? 'bg-indigo-500/20 border-indigo-400/45 text-indigo-300'
                              : 'bg-rose-500/20 border-rose-400/45 text-rose-300 animate-pulse'
                          }`}
                        >
                          {isPaused ? <Pause size={10} /> : <Radio size={10} />}
                          {isPaused ? 'Paused' : 'Live on Student Screens'}
                        </span>
                        <span className="text-base font-black text-white">{t.title}</span>
                      </div>
                      <p className="text-xs text-slate-400 mt-1">
                        Target: <b className="text-slate-200">{t.batchName || (t.scope === 'all' ? 'All Students' : 'Batch')}</b> •{' '}
                        {t.voiceEnabled ? 'Voice ON' : 'Voice OFF'} • {t.soundEnabled ? 'SFX ON' : 'SFX OFF'}
                      </p>
                    </div>

                    <div className="font-mono text-4xl md:text-5xl font-black tabular-nums text-amber-300">
                      {formatTimerClock(remMs)}
                    </div>
                  </div>

                  {/* Milestone progress strip */}
                  <div className="flex flex-wrap gap-1.5">
                    {BADGE_MILESTONES.map((sec) => {
                      const passed = remSec <= sec;
                      const label = sec === 0 ? 'TIME UP' : sec >= 60 ? `${sec / 60}m` : `${sec}s`;
                      return (
                        <span
                          key={sec}
                          className={`px-2 py-0.5 rounded-md text-[10px] font-mono font-bold border ${
                            passed
                              ? 'bg-amber-500/25 border-amber-400/60 text-amber-200'
                              : 'bg-slate-950 border-slate-800 text-slate-500'
                          }`}
                        >
                          {label}
                        </span>
                      );
                    })}
                  </div>

                  {/* Live Control Buttons */}
                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-800">
                    {isPaused ? (
                      <button
                        type="button"
                        disabled={actionId === `${t._id}:resume`}
                        onClick={() => runAction(t._id, 'resume')}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold cursor-pointer"
                      >
                        <Play size={13} /> Resume
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={actionId === `${t._id}:pause`}
                        onClick={() => runAction(t._id, 'pause')}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-extrabold cursor-pointer"
                      >
                        <Pause size={13} /> Pause
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => runAction(t._id, 'adjust', { deltaSeconds: 60 })}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-bold cursor-pointer"
                    >
                      <Plus size={12} /> 1 min
                    </button>
                    <button
                      type="button"
                      onClick={() => runAction(t._id, 'adjust', { deltaSeconds: 300 })}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-bold cursor-pointer"
                    >
                      <Plus size={12} /> 5 min
                    </button>
                    <button
                      type="button"
                      onClick={() => runAction(t._id, 'adjust', { deltaSeconds: -60 })}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-bold cursor-pointer"
                    >
                      <Minus size={12} /> 1 min
                    </button>

                    <button
                      type="button"
                      disabled={actionId === `${t._id}:stop`}
                      onClick={() => runAction(t._id, 'stop')}
                      className="ml-auto inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold cursor-pointer"
                    >
                      <Square size={12} className="fill-white" /> Stop &amp; Hide Popup
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* History */}
      {historyTimers.length > 0 && (
        <div className="space-y-2.5">
          <h2 className="text-xs font-black uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
            <History size={13} /> Recent Timers
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {historyTimers.map((t) => (
              <div
                key={t._id}
                className="rounded-xl bg-slate-900/70 border border-slate-800 px-4 py-3 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-white truncate">{t.title}</p>
                  <p className="text-[10px] text-slate-400">
                    {t.batchName || 'All Students'} • {new Date(t.createdAt).toLocaleString()}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-mono text-xs font-bold text-amber-300">
                    {formatTimerClock(t.durationSeconds * 1000)}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase ${
                      t.status === 'completed'
                        ? 'bg-emerald-500/15 text-emerald-300'
                        : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {t.status}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default ClassTimer;
