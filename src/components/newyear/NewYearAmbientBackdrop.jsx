import FireworksCanvas from './FireworksCanvas';
import ConfettiEffect from './ConfettiEffect';
import { useNewYearTheme } from './NewYearThemeContext';

// Luxury champagne-gold New Year gala palette (cohesive with Midnight Navy, Royal Purple & Gold)
const FAIRY_COLORS = ['#FFF6D1', '#FFE066', '#FFD700', '#FFB84D', '#FFFFFF', '#FFD700'];

/**
 * Delicate catenary champagne-gold fairy light string hugging the very top edge (0–12px)
 * so it frames the entire viewport like a luxury gala ceiling WITHOUT covering header text or buttons.
 */
const TopFairyLights = () => {
  const scallops = 10;
  const bulbsPerScallop = 4;
  const bulbs = [];

  for (let s = 0; s < scallops; s++) {
    const startX = (s / scallops) * 100;
    const widthX = 100 / scallops;
    for (let b = 0; b < bulbsPerScallop; b++) {
      const t = (b + 0.5) / bulbsPerScallop; // 0.125 .. 0.875 along curve
      const leftPct = startX + t * widthX;
      // Parabolic catenary curve: 2px at ends, dipping gently to 9px in middle
      const yPx = 1.5 + 4 * t * (1 - t) * 8;
      const idx = s * bulbsPerScallop + b;
      const color = FAIRY_COLORS[idx % FAIRY_COLORS.length];
      const isStar = idx % 5 === 0;
      bulbs.push({ idx, leftPct, yPx, color, isStar });
    }
  }

  // Build smooth scalloped SVG path across full width
  const segW = 1200 / scallops;
  const pathD = Array.from({ length: scallops }, (_, s) => {
    const x0 = s * segW;
    const cx = x0 + segW / 2;
    const x1 = x0 + segW;
    return `${s === 0 ? `M${x0},1.5` : ''} Q${cx},17.5 ${x1},1.5`;
  }).join(' ');

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-x-0 top-0 h-6 z-[70] overflow-hidden">
      {/* Whisper-soft warm golden ceiling glow */}
      <div
        className="absolute inset-x-0 top-0 h-5"
        style={{
          background: 'linear-gradient(180deg, rgba(255, 215, 0, 0.16) 0%, rgba(255, 184, 77, 0.05) 60%, transparent 100%)'
        }}
      />

      {/* Ultra-thin champagne-gold draped wire */}
      <svg className="w-full h-3.5 absolute top-0 left-0" viewBox="0 0 1200 18" preserveAspectRatio="none">
        <path
          d={pathD}
          fill="none"
          stroke="rgba(255, 224, 102, 0.42)"
          strokeWidth="1"
        />
      </svg>

      {/* Delicate pearl micro-LED bulbs sitting directly along the wire */}
      {bulbs.map((b) => (
        <span
          key={b.idx}
          className="ny-fairy-bulb absolute rounded-full -translate-x-1/2 -translate-y-1/2"
          style={{
            left: `${b.leftPct}%`,
            top: `${b.yPx}px`,
            width: b.isStar ? '5px' : '3.5px',
            height: b.isStar ? '5px' : '3.5px',
            backgroundColor: b.color,
            boxShadow: b.isStar
              ? `0 0 5px #FFFDF0, 0 0 10px ${b.color}, 0 0 16px rgba(255, 215, 0, 0.7)`
              : `0 0 4px ${b.color}, 0 0 9px rgba(255, 215, 0, 0.55)`,
            animationDelay: `${((b.idx * 0.17) % 3.2).toFixed(2)}s`,
            animationDuration: `${(2.0 + (b.idx % 4) * 0.45).toFixed(2)}s`
          }}
        />
      ))}
    </div>
  );
};

/**
 * Sleek luxury vertical micro-LED fairy strand hugging the outer left/right edges.
 * No bulky zig-zag wires or protruding sticks — just an elegant champagne-gold glow rail
 * with softly twinkling pearl bokeh points.
 */
const EdgeFairyLights = ({ side = 'left' }) => {
  const count = 22;
  const bulbs = Array.from({ length: count }, (_, i) => {
    const color = FAIRY_COLORS[(i + (side === 'right' ? 3 : 0)) % FAIRY_COLORS.length];
    const topPct = 3 + i * (94 / (count - 1));
    const isStar = i % 4 === 1;
    const offsetPx = 3 + (i % 3) * 1.5; // gentle organic shimmer along the outer edge
    return { i, color, topPct, isStar, offsetPx };
  });

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none fixed inset-y-0 ${side === 'left' ? 'left-0' : 'right-0'} w-4 z-[70] overflow-hidden`}
    >
      {/* Soft vertical edge aura */}
      <div
        className="absolute inset-y-0 w-3"
        style={{
          [side]: 0,
          background:
            side === 'left'
              ? 'linear-gradient(90deg, rgba(255, 215, 0, 0.14) 0%, transparent 100%)'
              : 'linear-gradient(270deg, rgba(255, 215, 0, 0.14) 0%, transparent 100%)'
        }}
      />

      {/* Razor-thin vertical gold filament */}
      <div
        className="absolute inset-y-0 w-[1px]"
        style={{
          [side]: '4px',
          background: 'linear-gradient(180deg, rgba(255,215,0,0.45) 0%, rgba(255,215,0,0.18) 25%, rgba(255,215,0,0.34) 50%, rgba(255,215,0,0.18) 75%, rgba(255,215,0,0.45) 100%)'
        }}
      />

      {/* Tiny warm-gold pearl fairy bulbs */}
      {bulbs.map((b) => (
        <span
          key={b.i}
          className="ny-fairy-bulb absolute rounded-full -translate-y-1/2"
          style={{
            top: `${b.topPct}%`,
            [side]: `${b.offsetPx}px`,
            width: b.isStar ? '4.5px' : '3px',
            height: b.isStar ? '4.5px' : '3px',
            backgroundColor: b.color,
            boxShadow: b.isStar
              ? `0 0 5px #FFFDF0, 0 0 11px ${b.color}, 0 0 16px rgba(255, 215, 0, 0.65)`
              : `0 0 4px ${b.color}, 0 0 8px rgba(255, 215, 0, 0.5)`,
            animationDelay: `${((b.i * 0.23 + (side === 'right' ? 0.6 : 0)) % 3.4).toFixed(2)}s`,
            animationDuration: `${(2.2 + (b.i % 4) * 0.5).toFixed(2)}s`
          }}
        />
      ))}
    </div>
  );
};

const NewYearAmbientBackdrop = () => {
  const { config, isActive, prefersReducedMotion, isTabActive, showOverlay, ambientBurst } = useNewYearTheme();

  if (!isActive || config.ambientPanelEffects === false) return null;
  const paused = !isTabActive || showOverlay || prefersReducedMotion;

  return (
    <>
      {/* Background atmosphere layer (behind dashboard cards) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-[1] overflow-hidden"
      >
        <div className="ny-orb-float absolute -top-24 left-[12%] w-[480px] h-[480px] rounded-full bg-[#6C35B5]/24 blur-[130px]" />
        <div className="ny-orb-float absolute bottom-[6%] right-[8%] w-[440px] h-[440px] rounded-full bg-[#FF4D8D]/14 blur-[135px]" style={{ animationDelay: '-4s' }} />
        <div className="ny-orb-float absolute top-[38%] left-[48%] w-[360px] h-[360px] rounded-full bg-[#FFD700]/10 blur-[120px]" style={{ animationDelay: '-7s' }} />

        <FireworksCanvas
          enabled={Boolean(config.fireworks && !prefersReducedMotion)}
          intensity={config.intensity === 'high' ? 'medium' : 'low'}
          paused={paused}
          burstTrigger={ambientBurst}
          className="opacity-65"
        />

        <ConfettiEffect
          enabled={Boolean(config.confetti && !prefersReducedMotion)}
          intensity="low"
          className="opacity-45"
        />
      </div>

      {/* Luxury Champagne-Gold Fairy Light Frame — Top, Left, and Right */}
      <TopFairyLights />
      <EdgeFairyLights side="left" />
      <EdgeFairyLights side="right" />
    </>
  );
};

export default NewYearAmbientBackdrop;
