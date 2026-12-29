import { X, Sparkles } from 'lucide-react';
import { useNewYearTheme } from './NewYearThemeContext';

const NewYearWelcomeModal = () => {
  const { showWelcome, closeWelcome, replayTransition } = useNewYearTheme();

  if (!showWelcome) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Happy New Year 2027"
      className="fixed inset-0 z-[9990] flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm"
      onClick={closeWelcome}
    >
      <div
        className="ny-fade-up relative max-w-md w-full rounded-3xl border border-[#FFD700]/45 p-7 text-center text-white overflow-hidden shadow-2xl"
        style={{
          background: 'linear-gradient(150deg, #080D24 0%, #25104A 58%, #6C35B5 100%)',
          boxShadow: '0 24px 60px rgba(0, 0, 0, 0.65), 0 0 40px rgba(255, 215, 0, 0.22)'
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="pointer-events-none absolute -top-16 left-1/2 -translate-x-1/2 w-60 h-60 rounded-full bg-[#FFD700]/20 blur-3xl" />

        <button
          type="button"
          onClick={closeWelcome}
          aria-label="Close Welcome Popup"
          className="absolute top-4 right-4 p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white/85 cursor-pointer"
        >
          <X size={16} />
        </button>

        <div className="relative z-10 space-y-4">
          <div className="text-4xl">🎉</div>
          <h2 className="text-xl sm:text-2xl font-black tracking-tight text-transparent bg-clip-text bg-gradient-to-r from-[#FFD700] via-white to-[#FF8C32]">
            🎉 HAPPY NEW YEAR 2027! 🎉
          </h2>
          <p className="text-sm text-indigo-100/90 leading-relaxed">
            Welcome to another year of learning, innovation, growth, and success.
          </p>
          <p className="text-xs font-bold text-amber-200">
            Let&apos;s make 2027 a year of extraordinary achievements!
          </p>

          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
            <button
              type="button"
              onClick={replayTransition}
              className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#FFD700] to-[#FF8C32] hover:brightness-110 text-[#080D24] text-sm font-black shadow-lg shadow-amber-500/30 inline-flex items-center gap-1.5 cursor-pointer transition-transform hover:scale-105"
            >
              <Sparkles size={16} />
              Celebrate 2027
            </button>
            <button
              type="button"
              onClick={closeWelcome}
              className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-bold text-white cursor-pointer"
            >
              Maybe Later
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default NewYearWelcomeModal;
