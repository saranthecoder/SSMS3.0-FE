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
  const scallops = 8;
  const bulbsPerScallop = 3;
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
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 top-0 h-6 z-[70] overflow-hidden"
      style={{ contain: 'layout style paint' }}
    >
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
            boxShadow: `0 0 ${b.isStar ? '8px' : '5px'} ${b.color}`,
            animationDelay: `${((b.idx * 0.21) % 3.2).toFixed(2)}s`,
            animationDuration: `${(2.4 + (b.idx % 3) * 0.6).toFixed(2)}s`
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
  const count = 14;
  const bulbs = Array.from({ length: count }, (_, i) => {
    const color = FAIRY_COLORS[(i + (side === 'right' ? 3 : 0)) % FAIRY_COLORS.length];
    const topPct = 3 + i * (94 / (count - 1));
    const isStar = i % 4 === 1;
    const offsetPx = 3 + (i % 3) * 1.5;
    return { i, color, topPct, isStar, offsetPx };
  });

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none fixed inset-y-0 ${side === 'left' ? 'left-0' : 'right-0'} w-4 z-[70] overflow-hidden`}
      style={{ contain: 'layout style paint' }}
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
            boxShadow: `0 0 ${b.isStar ? '7px' : '5px'} ${b.color}`,
            animationDelay: `${((b.i * 0.27 + (side === 'right' ? 0.6 : 0)) % 3.4).toFixed(2)}s`,
            animationDuration: `${(2.6 + (b.i % 3) * 0.6).toFixed(2)}s`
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
      {/* Background atmosphere layer — pure radial gradients (zero heavy Gaussian blur filters!) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-[1] overflow-hidden"
        style={{
          contain: 'strict',
          background:
            'radial-gradient(480px circle at 18% 8%, rgba(108, 53, 181, 0.22) 0%, transparent 70%), radial-gradient(440px circle at 88% 88%, rgba(255, 77, 141, 0.14) 0%, transparent 70%), radial-gradient(360px circle at 52% 45%, rgba(255, 215, 0, 0.09) 0%, transparent 70%)'
        }}
      >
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
          className="opacity-40"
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
