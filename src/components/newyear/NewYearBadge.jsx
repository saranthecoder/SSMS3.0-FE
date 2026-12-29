import { Sparkles } from 'lucide-react';
import { useNewYearTheme } from './NewYearThemeContext';

const NewYearBadge = ({ compact = false, className = '' }) => {
  const { isActive, replayTransition } = useNewYearTheme();
  if (!isActive) return null;

  return (
    <button
      type="button"
      onClick={replayTransition}
      title="Replay 2026 → 2027 New Year Celebration!"
      className={`ny-badge-pill inline-flex items-center gap-1 rounded-full border border-[#FFD700]/60 text-[#FFD700] font-black shadow-[0_0_14px_rgba(255,215,0,0.3)] hover:scale-105 active:scale-95 transition-transform cursor-pointer shrink-0 whitespace-nowrap ${
        compact ? 'px-2 py-0.5 text-[10px]' : 'px-2.5 py-1 text-[11px]'
      } ${className}`}
    >
      <Sparkles size={compact ? 11 : 12} className="ny-sparkle-icon text-[#FFD700] shrink-0" />
      <span className="tracking-wider">2027</span>
    </button>
  );
};

export default NewYearBadge;
