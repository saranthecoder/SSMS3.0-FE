import { useEffect, useState } from 'react';
import { PartyPopper, Sparkles, Rocket, Trophy } from 'lucide-react';
import { NewYear2027Letters3D } from './NewYear3DModels';

const INSPIRATION_QUOTES = [
  {
    text: 'Write it on your heart that every day is the best day in the year.',
    author: 'Ralph Waldo Emerson'
  },
  {
    text: 'Your future is created by what you do today, not tomorrow. Make 2027 extraordinary.',
    author: 'SSMS New Year Wish'
  },
  {
    text: 'Dream big, stay consistent, and watch 2027 become your biggest breakthrough year.',
    author: 'Welcome 2027'
  },
  {
    text: 'Success is the sum of small efforts, repeated day in and day out.',
    author: 'Robert Collier'
  },
  {
    text: 'Every challenge in 2026 shaped you. Every opportunity in 2027 awaits you.',
    author: 'Rise & Shine 2027'
  },
  {
    text: 'Learn boldly, build fearlessly, and let your hard work speak louder than words.',
    author: 'Happy New Year'
  }
];

const MILESTONES = [
  { label: 'Learn Something New Daily', Icon: Sparkles },
  { label: 'Build With Purpose', Icon: Rocket },
  { label: 'Achieve Beyond Limits', Icon: Trophy }
];

/**
 * Grand cinematic GOODBYE 2026 -> 2027 transition:
 * - Smooth vertical slot-reel rolls "6" out and glides "7" in
 * - Once 2027 locks in, reveals interactive sculpted 3D metallic "2027" LETTERS
 * - Crisp Lucide SVG icons everywhere (zero raw emojis!)
 */
const YearTransition = ({ reducedMotion = false, onReveal2027 = null, onBurst = null }) => {
  const [phase, setPhase] = useState(reducedMotion ? 'celebrate' : 'goodbye');
  const [quoteIdx, setQuoteIdx] = useState(0);

  useEffect(() => {
    if (reducedMotion) {
      if (onReveal2027) onReveal2027();
      return undefined;
    }

    const t1 = setTimeout(() => {
      setPhase('flip');
    }, 1350);

    const t2 = setTimeout(() => {
      setPhase('celebrate');
      if (onReveal2027) onReveal2027();
    }, 2350);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [reducedMotion, onReveal2027]);

  useEffect(() => {
    if (phase !== 'celebrate') return undefined;
    const iv = setInterval(() => {
      setQuoteIdx((idx) => (idx + 1) % INSPIRATION_QUOTES.length);
    }, 4600);
    return () => clearInterval(iv);
  }, [phase]);

  const show2027 = phase === 'flip' || phase === 'celebrate';
  const activeQuote = INSPIRATION_QUOTES[quoteIdx];

  return (
    <div className="relative text-center select-none px-4 flex flex-col items-center w-full">
      {/* Golden expanding shockwave ring right as 2027 locks in */}
      {phase === 'celebrate' && !reducedMotion && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-[32%] left-1/2 -translate-x-1/2 -translate-y-1/2 w-56 h-56 sm:w-80 sm:h-80 rounded-full border-2 border-[#FFD700]/65 ny-shockwave"
        />
      )}

      {/* Top phase eyebrow pill (pure SVG icons, zero emojis) */}
      <div className="min-h-[38px] mb-2 flex items-center justify-center">
        {phase === 'goodbye' && (
          <span className="ny-fade-up inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/5 border border-amber-300/35 text-[11px] sm:text-xs font-black tracking-[0.28em] uppercase text-amber-200/95 backdrop-blur-md">
            <Sparkles size={13} className="text-[#FFD700]" />
            FAREWELL 2026
            <Sparkles size={13} className="text-[#FFD700]" />
          </span>
        )}
        {phase === 'flip' && (
          <span className="ny-fade-out inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/5 border border-orange-300/40 text-[11px] sm:text-xs font-black tracking-[0.28em] uppercase text-orange-200 backdrop-blur-md">
            <Sparkles size={13} className="text-[#FF8C32]" />
            COUNTING DOWN
            <Sparkles size={13} className="text-[#FF8C32]" />
          </span>
        )}
        {phase === 'celebrate' && (
          <span className="ny-fade-up inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#FFD700]/12 border border-[#FFD700]/55 text-[11px] sm:text-xs font-black tracking-[0.26em] uppercase text-[#FFE066] shadow-[0_0_24px_rgba(255,215,0,0.3)] backdrop-blur-md">
            <PartyPopper size={14} className="text-[#FFD700]" />
            WELCOME TO A NEW ERA
            <Sparkles size={13} className="text-[#FFD700]" />
          </span>
        )}
      </div>

      {/* Main 202[6 -> 7] Reel -> Interactive 3D Sculpted Gold "2027" Letters */}
      <div className="relative flex items-center justify-center min-h-[145px] sm:min-h-[195px] w-full">
        {/* Soft warm golden halo directly behind the giant digits */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -inset-x-8 -inset-y-4 rounded-full blur-3xl transition-opacity duration-700"
          style={{
            background: phase === 'celebrate'
              ? 'radial-gradient(circle, rgba(255,215,0,0.28) 0%, rgba(168,85,247,0.18) 55%, transparent 80%)'
              : 'radial-gradient(circle, rgba(255,140,50,0.22) 0%, transparent 72%)'
          }}
        />

        {phase === 'celebrate' && !reducedMotion ? (
          <div className="ny-fade-up relative z-10 flex flex-col items-center">
            <NewYear2027Letters3D
              width={660}
              height={190}
              paused={false}
              onClickBurst={onBurst}
            />
            <span className="text-[10px] font-bold tracking-[0.2em] uppercase text-amber-200/60 -mt-1 select-none">
              Move cursor to interact • Click 2027 to celebrate more
            </span>
          </div>
        ) : (
          <div
            className="relative z-10 flex items-center justify-center font-black leading-none tracking-tight"
            style={{
              fontSize: 'clamp(4.8rem, 15.5vw, 10.6rem)',
              filter: 'drop-shadow(0 0 24px rgba(255, 215, 0, 0.45))'
            }}
            aria-label={show2027 ? '2027' : '2026'}
          >
            <span className="text-white">2</span>
            <span className="text-[#FFF3B0]">0</span>
            <span className="text-[#FFD700]">2</span>
            <span
              className="relative inline-block overflow-hidden align-top"
              style={{ height: '1.08em', width: '0.68em' }}
            >
              <span
                className="flex flex-col items-center"
                style={{
                  transform: show2027 ? 'translate3d(0, -50%, 0)' : 'translate3d(0, 0, 0)',
                  transition: reducedMotion ? 'none' : 'transform 1.05s cubic-bezier(0.22, 1, 0.36, 1)'
                }}
              >
                <span
                  className="flex items-center justify-center text-[#FF4D8D]"
                  style={{
                    height: '1.08em',
                    opacity: show2027 ? 0.12 : 1,
                    transform: show2027 ? 'scale(0.84)' : 'scale(1)',
                    transition: reducedMotion ? 'none' : 'opacity 0.65s ease, transform 0.85s ease'
                  }}
                >
                  6
                </span>
                <span
                  className="flex items-center justify-center text-[#FFD700]"
                  style={{
                    height: '1.08em',
                    opacity: show2027 ? 1 : 0.12,
                    transform: phase === 'celebrate' ? 'scale(1.06)' : 'scale(0.95)',
                    transition: reducedMotion ? 'none' : 'opacity 0.65s ease, transform 0.85s cubic-bezier(0.22, 1, 0.36, 1)'
                  }}
                >
                  7
                </span>
              </span>
            </span>
          </div>
        )}
      </div>

      {/* Grand Celebration Headline + Inspirational Quote Card */}
      <div className="mt-2 sm:mt-3 flex flex-col items-center justify-center gap-3.5 w-full max-w-2xl">
        {phase === 'celebrate' ? (
          <>
            <h2 className="ny-fade-up text-2xl sm:text-3xl md:text-4xl font-black tracking-tight flex items-center justify-center">
              <span
                className="bg-clip-text text-transparent"
                style={{
                  backgroundImage: 'linear-gradient(90deg, #FFD700 0%, #FFFFFF 50%, #FF9F43 100%)',
                  WebkitBackgroundClip: 'text',
                  backgroundClip: 'text',
                  color: 'transparent',
                  WebkitTextFillColor: 'transparent'
                }}
              >
                HAPPY NEW YEAR 2027!
              </span>
            </h2>

            {/* Frosted Glass Rotating Inspirational Quote Card */}
            <div
              key={quoteIdx}
              className="ny-fade-up w-full rounded-2xl border border-[#FFD700]/30 bg-[#080D24]/58 backdrop-blur-md px-5 py-4 sm:px-7 shadow-[0_12px_36px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,215,0,0.2)]"
            >
              <p className="text-sm sm:text-base md:text-[17px] font-semibold italic text-amber-50/95 leading-relaxed">
                <span className="text-[#FFD700] text-xl font-serif leading-none mr-1">&ldquo;</span>
                {activeQuote.text}
                <span className="text-[#FFD700] text-xl font-serif leading-none ml-1">&rdquo;</span>
              </p>
              <p className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-[#FFD700]/85 mt-2">
                — {activeQuote.author}
              </p>
            </div>

            {/* Clickable Quote Dots */}
            <div className="flex items-center justify-center gap-1.5" role="tablist" aria-label="New Year quotes">
              {INSPIRATION_QUOTES.map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setQuoteIdx(idx)}
                  aria-label={`Show quote ${idx + 1}`}
                  className={`h-1.5 rounded-full transition-all cursor-pointer ${
                    idx === quoteIdx
                      ? 'w-6 bg-[#FFD700] shadow-[0_0_8px_rgba(255,215,0,0.8)]'
                      : 'w-1.5 bg-white/30 hover:bg-white/55'
                  }`}
                />
              ))}
            </div>

            {/* Milestone Pills (Crisp Lucide SVG icons, zero emojis) */}
            <div className="ny-fade-up flex flex-wrap items-center justify-center gap-2 pt-0.5">
              {MILESTONES.map(({ label, Icon }) => (
                <span
                  key={label}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/[0.07] border border-[#FFD700]/28 text-[11px] font-bold text-amber-100/95 backdrop-blur-sm"
                >
                  <Icon size={12} className="text-[#FFD700] shrink-0" />
                  {label}
                </span>
              ))}
            </div>
          </>
        ) : (
          <p className="text-xs sm:text-sm font-semibold text-indigo-200/75 tracking-[0.24em] uppercase mt-2">
            Launching the 2027 grand celebration…
          </p>
        )}
      </div>
    </div>
  );
};

export default YearTransition;
