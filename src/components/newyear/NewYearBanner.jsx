import { useState, useEffect } from 'react';
import { Sparkles, Settings2, Play } from 'lucide-react';
import ConfettiEffect from './ConfettiEffect';
import { NewYear2027Model3D } from './NewYear3DModels';
import { useNewYearTheme } from './NewYearThemeContext';

const STUDENT_MOTIVATION = [
  'Learn Something New Every Day.',
  'Practice More. Achieve More.',
  'Stay Consistent.',
  'Build Your Future.',
  'Make Your Dreams a Reality.'
];

const NEW_YEAR_2027_IST_MS = new Date('2027-01-01T00:00:00+05:30').getTime();

const getCountdownParts = (nowMs = Date.now()) => {
  const diff = Math.max(0, NEW_YEAR_2027_IST_MS - nowMs);
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
  const minutes = Math.floor((diff / (1000 * 60)) % 60);
  const seconds = Math.floor((diff / 1000) % 60);
  return { diff, days, hours, minutes, seconds };
};

const pad2 = (n) => String(n).padStart(2, '0');

const CountdownTo2027 = ({ onReachedZero = null }) => {
  const [parts, setParts] = useState(() => getCountdownParts());

  useEffect(() => {
    let celebrated = false;
    const tick = () => {
      const next = getCountdownParts();
      setParts(next);
      if (next.diff === 0 && !celebrated) {
        celebrated = true;
        if (onReachedZero) onReachedZero();
      }
    };
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [onReachedZero]);

  if (parts.diff <= 0) {
    return null;
  }

  const units = [
    { val: pad2(parts.days), label: 'DAYS' },
    { val: pad2(parts.hours), label: 'HRS' },
    { val: pad2(parts.minutes), label: 'MIN' },
    { val: pad2(parts.seconds), label: 'SEC', pulse: true }
  ];

  return (
    <div className="inline-flex items-center gap-1.5 sm:gap-2">
      {units.map((u, idx) => (
        <div key={u.label} className="inline-flex items-center gap-1.5 sm:gap-2">
          <div
            className={`min-w-[52px] sm:min-w-[58px] px-2 py-2 rounded-xl bg-[#080D24]/80 border text-center tabular-nums backdrop-blur-sm ${
              u.pulse
                ? 'border-[#FFD700]/70 shadow-[0_0_16px_rgba(255,215,0,0.3)]'
                : 'border-[#FFD700]/28 shadow-inner'
            }`}
          >
            <div className={`text-base sm:text-lg font-black leading-none tracking-tight ${u.pulse ? 'text-[#FFD700]' : 'text-white'}`}>
              {u.val}
            </div>
            <div className="text-[9px] font-bold tracking-[0.14em] text-amber-200/70 mt-1 leading-none">
              {u.label}
            </div>
          </div>
          {idx < units.length - 1 && (
            <span className="text-sm font-black text-[#FFD700]/70 -mt-1">:</span>
          )}
        </div>
      ))}
    </div>
  );
};

/**
 * Compact silky 60fps mechanical slot-reel 2026 -> 2027 pill for the banner header.
 * Uses clean overflow-hidden vertical track with GPU translate3d.
 */
const InlineRollingYear = ({ reducedMotion = false }) => {
  const [show2027, setShow2027] = useState(reducedMotion);

  useEffect(() => {
    if (reducedMotion) return undefined;
    let mounted = true;
    const timers = [];

    const runCycle = () => {
      if (!mounted) return;
      setShow2027(false);
      timers.push(setTimeout(() => { if (mounted) setShow2027(true); }, 1400));
      timers.push(setTimeout(runCycle, 5600));
    };
    runCycle();

    return () => {
      mounted = false;
      timers.forEach(clearTimeout);
    };
  }, [reducedMotion]);

  return (
    <div
      className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#080D24]/75 border border-[#FFD700]/40 shadow-[0_0_16px_rgba(255,215,0,0.18)] select-none"
      aria-label={show2027 ? '2027' : '2026'}
    >
      <span className="text-[9px] font-extrabold uppercase tracking-[0.16em] text-amber-200/70">
        YEAR
      </span>
      <span className="inline-flex items-center font-black leading-none tracking-tight text-sm sm:text-base">
        <span className="text-[#FFD700]">202</span>
        <span
          className="relative inline-block overflow-hidden align-top"
          style={{ height: '1.1em', width: '0.66em' }}
        >
          <span
            className="flex flex-col items-center"
            style={{
              transform: show2027 ? 'translate3d(0, -50%, 0)' : 'translate3d(0, 0, 0)',
              transition: reducedMotion ? 'none' : 'transform 0.85s cubic-bezier(0.22, 1, 0.36, 1)'
            }}
          >
            <span
              className="flex items-center justify-center text-[#FF4D8D]"
              style={{
                height: '1.1em',
                opacity: show2027 ? 0.25 : 1,
                transition: reducedMotion ? 'none' : 'opacity 0.5s ease'
              }}
            >
              6
            </span>
            <span
              className="flex items-center justify-center text-[#FFD700] drop-shadow-[0_0_8px_rgba(255,215,0,0.8)]"
              style={{
                height: '1.1em',
                opacity: show2027 ? 1 : 0.25,
                transition: reducedMotion ? 'none' : 'opacity 0.5s ease'
              }}
            >
              7
            </span>
          </span>
        </span>
      </span>
    </div>
  );
};

const NewYearBanner = ({ role = 'student', className = '' }) => {
  const { config, isActive, replayTransition, triggerCrackersBurst, openSettings, prefersReducedMotion, isTabActive, showOverlay } = useNewYearTheme();
  const [bursting, setBursting] = useState(false);

  if (!isActive) return null;

  const isStaff = role === 'admin' || role === 'mentor';
  const isAdmin = role === 'admin';
  const paused = !isTabActive || showOverlay || prefersReducedMotion;

  const handleCelebrate = () => {
    setBursting(true);
    triggerCrackersBurst();
    replayTransition();
    setTimeout(() => setBursting(false), 550);
  };

  return (
    <div
      className={`relative overflow-hidden rounded-3xl border border-[#FFD700]/40 px-5 py-4 sm:px-7 sm:py-5 text-white shadow-2xl ${className}`}
      style={{
        background: 'linear-gradient(130deg, #080D24 0%, #211046 48%, #4F238F 100%)',
        boxShadow: '0 18px 42px -14px rgba(108, 53, 181, 0.62), 0 0 28px rgba(255, 215, 0, 0.14), inset 0 1px 0 rgba(255, 215, 0, 0.28)'
      }}
    >
      {/* Subtle decorative ambient glows */}
      <div className="pointer-events-none absolute -top-16 right-[14%] w-64 h-64 rounded-full bg-[#FFD700]/16 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-16 left-[8%] w-56 h-56 rounded-full bg-[#FF4D8D]/18 blur-3xl" />
      <div className="pointer-events-none absolute top-0 inset-x-0 h-[1px] bg-gradient-to-r from-transparent via-[#FFD700]/60 to-transparent" />

      {/* Confetti accents (pure CSS) */}
      <ConfettiEffect
        enabled={Boolean(config.confetti && !prefersReducedMotion)}
        intensity="low"
      />

      <div className="relative z-10 flex flex-col gap-4">
        {/* Top Row: Eyebrow Badge on Left, Compact Rolling 2026→2027 Chip on Right */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#FFD700]/15">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="ny-badge-pill inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-[#FFD700]/65 text-[#FFD700] text-[10px] font-black tracking-[0.14em] uppercase">
              <Sparkles size={11} className="ny-sparkle-icon" />
              GOODBYE 2026 • WELCOME 2027
            </span>
            {!isStaff && (
              <span className="text-[11px] font-extrabold text-[#FFD700]/95 tracking-wide">
                2027 – Your Year to Shine!
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <InlineRollingYear reducedMotion={Boolean(prefersReducedMotion || !config.yearTransition)} />
            {isAdmin && (
              <button
                type="button"
                onClick={openSettings}
                title="New Year 2027 Theme Settings"
                className="p-1.5 rounded-full bg-[#080D24]/75 hover:bg-white/15 border border-[#FFD700]/35 text-amber-200 hover:text-[#FFD700] transition-colors cursor-pointer"
              >
                <Settings2 size={14} />
              </button>
            )}
          </div>
        </div>

        {/* Main Hero Grid: Perfectly Aligned Content (Left) + Interactive 3D Stage (Right) */}
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_auto] items-center gap-5 lg:gap-7">
          {/* Left Column: Title, Subtitle, Countdown & CTA */}
          <div className="flex flex-col items-start gap-3 min-w-0">
            <div className="space-y-1.5">
              <h2 className="text-xl sm:text-2xl xl:text-[28px] font-black tracking-tight leading-tight flex flex-wrap items-center gap-2">
                <span
                  className="bg-clip-text text-transparent"
                  style={{
                    backgroundImage: 'linear-gradient(90deg, #FFD700 0%, #FFF7CC 48%, #FF9F43 100%)',
                    WebkitBackgroundClip: 'text',
                    backgroundClip: 'text',
                    color: 'transparent',
                    WebkitTextFillColor: 'transparent'
                  }}
                >
                  {isStaff
                    ? "WELCOME TO 2027 – LET'S BUILD SUCCESS TOGETHER!"
                    : 'WELCOME TO 2027'}
                </span>
                {!isStaff && (
                  <span className="inline-block leading-none" role="img" aria-label="celebration">
                    🎉
                  </span>
                )}
              </h2>

              <p className="text-xs sm:text-sm text-indigo-100/85 max-w-xl leading-relaxed">
                A new year brings new opportunities, new challenges, and new achievements.
              </p>
            </div>

            {/* Countdown + Celebrate CTA cleanly aligned on one baseline */}
            <div className="flex flex-wrap items-center gap-3 sm:gap-4 pt-1">
              <CountdownTo2027 onReachedZero={triggerCrackersBurst} />

              <button
                type="button"
                onClick={handleCelebrate}
                className={`ny-gold-btn h-[48px] px-5 rounded-xl text-xs sm:text-[13px] font-black inline-flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
                  bursting ? 'scale-105' : 'hover:scale-[1.03] hover:brightness-105'
                }`}
                title="Play GOODBYE 2026 → 2027 animation & burst crackers"
              >
                <Play size={13} fill="currentColor" />
                Celebrate 2027
              </button>
            </div>
          </div>

          {/* Right Column: Interactive 3D "2027" Showcase Stage */}
          <div className="hidden lg:flex flex-col items-center justify-center w-[360px] shrink-0">
            <div
              className="relative w-full rounded-2xl border border-[#FFD700]/25 px-3 pt-2.5 pb-2 flex flex-col items-center justify-center overflow-hidden"
              style={{
                background: 'linear-gradient(180deg, rgba(16, 10, 42, 0.55) 0%, rgba(8, 13, 36, 0.72) 100%)',
                boxShadow: 'inset 0 1px 0 rgba(255, 215, 0, 0.18), 0 10px 28px -12px rgba(0, 0, 0, 0.65)'
              }}
            >
              {/* Soft golden spotlight behind digits */}
              <div className="pointer-events-none absolute inset-x-10 bottom-3 h-10 rounded-full bg-[#FFD700]/18 blur-2xl" />
              <NewYear2027Model3D
                width={336}
                height={118}
                paused={paused}
                onClickBurst={triggerCrackersBurst}
                className="relative z-10 block max-w-full"
              />
              <span className="relative z-10 text-[9px] font-bold tracking-[0.16em] uppercase text-amber-200/55 mt-0.5 select-none">
                Move cursor to tilt • Click for fireworks
              </span>
            </div>
          </div>
        </div>

        {/* Bottom Motivation Strip (Student Only) — Clean Full-Width Single Row on Desktop */}
        {!isStaff && (
          <div className="flex flex-wrap items-center justify-center lg:justify-between gap-2 pt-3 border-t border-[#FFD700]/15">
            {STUDENT_MOTIVATION.map((line) => (
              <span
                key={line}
                className="px-3 py-1.5 rounded-full bg-white/[0.06] hover:bg-white/[0.11] border border-[#FFD700]/22 text-[11px] font-semibold text-amber-100/95 whitespace-nowrap backdrop-blur-sm transition-colors"
              >
                ✨ {line}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default NewYearBanner;
