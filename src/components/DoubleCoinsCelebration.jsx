import { Sparkles } from 'lucide-react';
import GoldCoinIcon from './GoldCoinIcon';

const DOUBLE_COIN_PARTICLES = Array.from({ length: 24 }, (_, i) => ({
  id: i,
  left: `${3 + ((i * 19) % 94)}%`,
  delay: `${((i % 7) * 0.12).toFixed(2)}s`,
  duration: `${(2.0 + (i % 5) * 0.26).toFixed(2)}s`,
  drift: `${(i % 2 === 0 ? 1 : -1) * (18 + ((i * 11) % 44))}px`,
  size: 26 + ((i % 4) * 5)
}));

/**
 * Full-screen celebratory Double Coins rain + shining 2x banner overlay used on Sundays
 * for student check-in rewards and task completion bonuses.
 */
const DoubleCoinsCelebration = ({ celebration, onClose }) => {
  if (!celebration) return null;

  const isFestivalTheme = celebration.theme === 'purple-gold' || celebration.specialType === 'festival' || Number(celebration.multiplier) >= 3;
  const multiplier = Number(celebration.multiplier || (isFestivalTheme ? 3 : 2));
  const badgeLabel = celebration.badgeLabel || (
    isFestivalTheme
      ? `Festival Special${celebration.festivalName ? ` • ${celebration.festivalName}` : ''} • ${multiplier}x Bonus`
      : `Sunday Special • ${multiplier}x Bonus`
  );
  const heading = celebration.heading || (isFestivalTheme ? 'TRIPLE COINS!' : 'DOUBLE COINS!');
  const headlineText = celebration.headlineText || `+${Number(celebration.coinsAwarded || 0).toLocaleString()} Coins Credited (${multiplier}x)`;
  const subtext = celebration.subtext || (
    isFestivalTheme
      ? `Festival Special ${multiplier}x Purple Gold bonus has been added to your account!`
      : `Sunday Special ${multiplier}x Coins bonus has been added to your account!`
  );
  const buttonLabel = celebration.buttonLabel || "Awesome! Let's Go";

  return (
    <div
      onClick={() => onClose?.()}
      className="fixed inset-0 z-[2000] flex items-center justify-center p-4 bg-slate-950/45 backdrop-blur-[2px] cursor-pointer overflow-hidden"
    >
      {/* Falling Coins Rain */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden [perspective:900px]">
        {DOUBLE_COIN_PARTICLES.map((p) => (
          <div
            key={p.id}
            className={`absolute -top-12 animate-double-coin-drop ${
              isFestivalTheme
                ? 'drop-shadow-[0_4px_12px_rgba(168,85,247,0.65)]'
                : 'drop-shadow-[0_4px_10px_rgba(245,158,11,0.55)]'
            }`}
            style={{
              left: p.left,
              '--coin-delay': p.delay,
              '--coin-dur': p.duration,
              '--coin-drift': p.drift
            }}
          >
            <GoldCoinIcon size={p.size} />
          </div>
        ))}
      </div>

      {/* Center Shining Coins Banner (Gold for Sunday 2x, Purple Gold for Festival 3x) */}
      <div
        onClick={(e) => e.stopPropagation()}
        className={`animate-double-coin-pop relative z-10 max-w-sm w-full rounded-3xl border-2 p-6 text-center shadow-2xl ${
          isFestivalTheme
            ? 'festival-shine-card border-amber-300/90 bg-gradient-to-br from-purple-50 via-fuchsia-50 to-amber-50 dark:from-purple-950 dark:via-slate-900 dark:to-amber-950/75'
            : 'sunday-shine-card border-amber-300 bg-gradient-to-br from-amber-50 via-yellow-50 to-orange-100 dark:from-slate-900 dark:via-amber-950/85 dark:to-slate-900'
        }`}
      >
        <div className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-black uppercase tracking-wider shadow-sm mb-4 ${
          isFestivalTheme
            ? 'festival-shine-pill bg-gradient-to-r from-purple-600 via-fuchsia-500 to-amber-400 text-white'
            : 'sunday-shine-pill bg-gradient-to-r from-amber-500 via-yellow-400 to-orange-500 text-slate-950'
        }`}>
          <Sparkles size={12} /> {badgeLabel}
        </div>

        <div className="flex items-center justify-center -space-x-3 mb-3">
          <div className={`w-14 h-14 rounded-2xl border flex items-center justify-center shadow-md -rotate-6 ${
            isFestivalTheme ? 'bg-purple-500/20 border-purple-400/50' : 'bg-amber-400/20 border-amber-400/50'
          }`}>
            <GoldCoinIcon size={40} />
          </div>
          <div className={`w-16 h-16 rounded-2xl border-2 flex items-center justify-center shadow-lg z-10 scale-105 ${
            isFestivalTheme
              ? 'bg-gradient-to-br from-purple-600 via-fuchsia-600 to-amber-400 border-amber-200'
              : 'bg-gradient-to-br from-amber-400 to-orange-500 border-yellow-200'
          }`}>
            <span className={`text-xl font-black tracking-tight ${isFestivalTheme ? 'text-white' : 'text-slate-950'}`}>
              {multiplier}×
            </span>
          </div>
          <div className={`w-14 h-14 rounded-2xl border flex items-center justify-center shadow-md rotate-6 ${
            isFestivalTheme ? 'bg-amber-400/25 border-amber-300/60' : 'bg-amber-400/20 border-amber-400/50'
          }`}>
            <GoldCoinIcon size={40} />
          </div>
        </div>

        <h3 className={`text-2xl font-black bg-clip-text text-transparent tracking-tight ${
          isFestivalTheme
            ? 'bg-gradient-to-r from-purple-700 via-fuchsia-600 to-amber-500 dark:from-purple-300 dark:via-amber-300 dark:to-yellow-200'
            : 'bg-gradient-to-r from-amber-600 via-orange-500 to-amber-600 dark:from-yellow-300 dark:via-amber-300 dark:to-orange-300'
        }`}>
          {heading}
        </h3>
        <p className={`mt-1.5 text-sm font-bold ${isFestivalTheme ? 'text-purple-950 dark:text-amber-100' : 'text-slate-700 dark:text-amber-100'}`}>
          {headlineText}
        </p>
        <p className={`mt-1 text-xs font-medium ${isFestivalTheme ? 'text-purple-700/80 dark:text-purple-200/80' : 'text-slate-500 dark:text-amber-200/75'}`}>
          {subtext}
        </p>

        <button
          type="button"
          onClick={() => onClose?.()}
          className={`mt-4 w-full py-2.5 rounded-xl text-xs font-black uppercase tracking-wider shadow-md cursor-pointer transition-all hover:brightness-105 ${
            isFestivalTheme
              ? 'bg-gradient-to-r from-purple-600 via-fuchsia-500 to-amber-400 text-white'
              : 'bg-gradient-to-r from-amber-500 via-yellow-400 to-orange-500 text-slate-950'
          }`}
        >
          {buttonLabel}
        </button>
      </div>
    </div>
  );
};

export default DoubleCoinsCelebration;
