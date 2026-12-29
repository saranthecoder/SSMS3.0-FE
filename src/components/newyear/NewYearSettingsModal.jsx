import { X, Sparkles, Play, RotateCcw } from 'lucide-react';
import { useNewYearTheme } from './NewYearThemeContext';
import { useAuth } from '../../context/AuthContext';

const ToggleRow = ({ label, desc, checked, onChange }) => (
  <label className="flex items-center justify-between gap-3 py-2 border-b border-slate-800/80 last:border-b-0 cursor-pointer">
    <div className="min-w-0">
      <div className="text-xs font-bold text-white">{label}</div>
      {desc && <div className="text-[11px] text-slate-400">{desc}</div>}
    </div>
    <input
      type="checkbox"
      checked={Boolean(checked)}
      onChange={(e) => onChange(e.target.checked)}
      className="w-4 h-4 accent-[#FFD700] cursor-pointer shrink-0"
    />
  </label>
);

const NewYearSettingsModal = () => {
  const { user } = useAuth();
  const {
    config,
    isActive,
    showSettings,
    closeSettings,
    updateConfig,
    replayTransition,
    resetSeenForUser
  } = useNewYearTheme();

  if (!showSettings) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="New Year 2027 Theme Settings"
      className="fixed inset-0 z-[9995] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
      onClick={closeSettings}
    >
      <div
        className="max-w-md w-full rounded-2xl bg-[#080D24] border border-[#FFD700]/40 text-white shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 bg-gradient-to-r from-[#25104A] to-[#080D24] border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles size={16} className="text-[#FFD700]" />
            <h3 className="text-sm font-extrabold">New Year 2027 Theme Controls</h3>
          </div>
          <button
            type="button"
            onClick={closeSettings}
            className="p-1 rounded-lg hover:bg-white/10 text-slate-300 cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className={`px-3 py-2 rounded-xl text-xs font-bold border ${isActive ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300' : 'bg-slate-800/70 border-slate-700 text-slate-300'}`}>
            Status: {isActive ? 'ACTIVE (2027 Celebration Live)' : 'INACTIVE (Disabled or outside date window)'}
          </div>

          <div className="rounded-xl bg-slate-950/60 border border-slate-800 px-3.5 py-1.5">
            <ToggleRow label="Enable New Year 2027 Theme" desc="Master switch for banners, badge & effects" checked={config.enabled} onChange={(v) => updateConfig({ enabled: v })} />
            <ToggleRow label="Fireworks Canvas" desc="Background rockets & sparkle bursts" checked={config.fireworks} onChange={(v) => updateConfig({ fireworks: v })} />
            <ToggleRow label="Falling Confetti" desc="Lightweight CSS confetti particles" checked={config.confetti} onChange={(v) => updateConfig({ confetti: v })} />
            <ToggleRow label="Welcome Popup" desc="One-time greeting per user" checked={config.welcomePopup} onChange={(v) => updateConfig({ welcomePopup: v })} />
            <ToggleRow label="2026 → 2027 Digit Transition" desc="3D rolling animation for 6 → 7" checked={config.yearTransition} onChange={(v) => updateConfig({ yearTransition: v })} />
            <ToggleRow label="Live Panel Fireworks & Lights" desc="Ambient crackers, string lights & confetti across entire panel" checked={config.ambientPanelEffects !== false} onChange={(v) => updateConfig({ ambientPanelEffects: v })} />
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <label className="space-y-1">
              <span className="text-[11px] font-bold text-slate-400">Start Date</span>
              <input
                type="date"
                value={config.startDate}
                onChange={(e) => updateConfig({ startDate: e.target.value })}
                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] font-bold text-slate-400">End Date</span>
              <input
                type="date"
                value={config.endDate}
                onChange={(e) => updateConfig({ endDate: e.target.value })}
                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-white"
              />
            </label>
          </div>

          <div className="space-y-1.5">
            <span className="text-[11px] font-bold text-slate-400">Animation Intensity</span>
            <div className="grid grid-cols-3 gap-2">
              {['low', 'medium', 'high'].map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => updateConfig({ intensity: lvl })}
                  className={`py-1.5 rounded-lg text-xs font-bold capitalize border cursor-pointer ${
                    config.intensity === lvl
                      ? 'bg-[#FFD700] text-[#080D24] border-[#FFD700]'
                      : 'bg-slate-950 text-slate-300 border-slate-700 hover:border-slate-500'
                  }`}
                >
                  {lvl}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800">
            <button
              type="button"
              onClick={() => resetSeenForUser(user?._id)}
              className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw size={13} />
              Reset Popup
            </button>
            <button
              type="button"
              onClick={() => { closeSettings(); replayTransition(); }}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#FFD700] to-[#FF8C32] text-[#080D24] text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Play size={13} fill="currentColor" />
              Replay 2026 → 2027
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default NewYearSettingsModal;
