import { useState, useEffect, useCallback, useMemo } from 'react';
import { X, Sparkles, RotateCcw, PartyPopper } from 'lucide-react';
import FireworksCanvas from './FireworksCanvas';
import ConfettiEffect from './ConfettiEffect';
import YearTransition from './YearTransition';
import { useNewYearTheme } from './NewYearThemeContext';

const NewYearOverlay = () => {
  const { config, showOverlay, closeOverlay, prefersReducedMotion, isTabActive } = useNewYearTheme();
  const [burstTrigger, setBurstTrigger] = useState(0);
  const [showButton, setShowButton] = useState(false);
  const [replayKey, setReplayKey] = useState(0);

  // Lightweight CSS starfield dots (computed once)
  const stars = useMemo(
    () =>
      Array.from({ length: 42 }, (_, i) => ({
        id: i,
        left: `${((i * 53 + (i % 7) * 13) % 100)}%`,
        top: `${((i * 31 + (i % 5) * 17) % 100)}%`,
        size: i % 6 === 0 ? 3 : i % 3 === 0 ? 2 : 1.5,
        delay: `${((i * 0.29) % 4).toFixed(2)}s`,
        duration: `${(2.2 + (i % 4) * 0.7).toFixed(2)}s`
      })),
    []
  );

  const handleReveal2027 = useCallback(() => {
    setBurstTrigger((n) => n + 1);
    setShowButton(true);
    // Second huge celebratory salvo right after reveal
    setTimeout(() => setBurstTrigger((n) => n + 1), 950);
  }, []);

  useEffect(() => {
    if (!showOverlay) {
      setShowButton(false);
      return undefined;
    }
    const onKey = (e) => {
      if (e.key === 'Escape') closeOverlay();
    };
    window.addEventListener('keydown', onKey);
    const fallbackBtn = setTimeout(() => setShowButton(true), 2900);
    return () => {
      window.removeEventListener('keydown', onKey);
      clearTimeout(fallbackBtn);
    };
  }, [showOverlay, closeOverlay]);

  if (!showOverlay) return null;

  const handleMoreFireworks = () => {
    setBurstTrigger((n) => n + 1);
  };

  const handleReplay = () => {
    setShowButton(false);
    setReplayKey((k) => k + 1);
  };

  const handleCelebrateClick = () => {
    setBurstTrigger((n) => n + 1);
    setTimeout(() => {
      closeOverlay();
    }, 360);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="New Year 2027 Grand Celebration"
      className="fixed inset-0 z-[9999] flex flex-col items-center justify-center overflow-hidden"
      style={{
        background: 'radial-gradient(circle at 50% 34%, #2E135C 0%, #110B2E 45%, #050714 100%)'
      }}
    >
      {/* Twinkling Starfield */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        {stars.map((s) => (
          <span
            key={s.id}
            className="ny-fairy-bulb absolute rounded-full bg-[#FFF7D6]"
            style={{
              left: s.left,
              top: s.top,
              width: `${s.size}px`,
              height: `${s.size}px`,
              boxShadow: '0 0 6px rgba(255, 215, 0, 0.7)',
              animationDelay: s.delay,
              animationDuration: s.duration
            }}
          />
        ))}
      </div>

      {/* Subtle Rotating Golden Gala Sunburst Behind Center */}
      {!prefersReducedMotion && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[110vmax] h-[110vmax] opacity-[0.11] ny-sunburst-spin"
          style={{
            background:
              'repeating-conic-gradient(from 0deg, rgba(255,215,0,0.55) 0deg 6deg, transparent 6deg 20deg)'
          }}
        />
      )}

      {/* Ambient Color Glow Orbs */}
      <div className="pointer-events-none absolute -top-24 left-[18%] w-[460px] h-[460px] rounded-full bg-[#6C35B5]/38 blur-[120px]" />
      <div className="pointer-events-none absolute -bottom-24 right-[16%] w-[460px] h-[460px] rounded-full bg-[#FF4D8D]/26 blur-[130px]" />
      <div className="pointer-events-none absolute top-[22%] right-[12%] w-80 h-80 rounded-full bg-[#FFD700]/16 blur-[110px]" />
      <div className="pointer-events-none absolute bottom-[18%] left-[12%] w-80 h-80 rounded-full bg-[#38BDF8]/14 blur-[110px]" />

      {/* Top Subtle Gala Border Line */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 h-[2px]"
        style={{
          background: 'linear-gradient(90deg, transparent 0%, #FFD700 30%, #FFF6CC 50%, #FFD700 70%, transparent 100%)',
          boxShadow: '0 0 18px rgba(255, 215, 0, 0.7)'
        }}
      />

      {/* Grand Multi-Layered Fireworks & Rich Confetti/Ribbons */}
      <FireworksCanvas
        enabled={Boolean(config.fireworks && !prefersReducedMotion)}
        intensity="grand"
        paused={!isTabActive}
        burstTrigger={burstTrigger}
      />
      <ConfettiEffect
        enabled={Boolean(config.confetti && !prefersReducedMotion)}
        intensity="grand"
      />

      {/* Top-Right Controls: Replay + Close */}
      <div className="absolute top-5 right-5 z-20 flex items-center gap-2">
        <button
          type="button"
          onClick={handleReplay}
          title="Replay 2026 → 2027 Animation"
          className="p-2.5 rounded-full bg-white/10 hover:bg-white/20 border border-[#FFD700]/30 text-amber-100 transition-colors cursor-pointer backdrop-blur-md"
        >
          <RotateCcw size={18} />
        </button>
        <button
          type="button"
          onClick={closeOverlay}
          aria-label="Close New Year Celebration"
          className="p-2.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 text-white transition-colors cursor-pointer backdrop-blur-md"
        >
          <X size={20} />
        </button>
      </div>

      {/* Center Stage Content */}
      <div className="relative z-10 flex flex-col items-center justify-center gap-5 max-w-3xl w-full px-5 sm:px-8 py-6 overflow-y-auto max-h-screen">
        <YearTransition
          key={replayKey}
          reducedMotion={Boolean(prefersReducedMotion || !config.yearTransition)}
          onReveal2027={handleReveal2027}
          onBurst={handleMoreFireworks}
        />

        {showButton && (
          <div className="ny-fade-up flex flex-wrap items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={handleMoreFireworks}
              className="px-5 py-3 rounded-2xl bg-white/10 hover:bg-white/18 border border-[#FFD700]/45 text-[#FFE066] font-extrabold text-sm transition-all hover:scale-105 active:scale-95 flex items-center gap-2 cursor-pointer backdrop-blur-md shadow-[0_0_20px_rgba(255,215,0,0.16)]"
            >
              <PartyPopper size={16} className="text-[#FFD700]" />
              Celebrate more
            </button>

            <button
              type="button"
              onClick={handleCelebrateClick}
              className="ny-gold-btn px-7 py-3 rounded-2xl font-black text-sm sm:text-base hover:brightness-110 transition-all hover:scale-105 active:scale-95 flex items-center gap-2 cursor-pointer"
            >
              <Sparkles size={18} />
              Let&apos;s Celebrate!
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default NewYearOverlay;
