import { useMemo } from 'react';

const COLORS = ['#FFD700', '#FFF6CC', '#FF8C32', '#FF4D8D', '#A78BFA', '#FFFFFF', '#38BDF8'];

const ConfettiEffect = ({ enabled = true, intensity = 'medium', className = '' }) => {
  const count = intensity === 'grand' ? 76 : intensity === 'high' ? 48 : intensity === 'low' ? 14 : 26;

  const pieces = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => {
        const shape = i % 5 === 0 ? 'circle' : i % 7 === 0 ? 'ribbon' : 'rect';
        return {
          id: i,
          left: `${((i * 37 + (i % 5) * 11) % 100)}%`,
          width: shape === 'ribbon' ? '4px' : shape === 'circle' ? `${6 + (i % 3) * 2}px` : `${5 + (i % 4) * 2}px`,
          height: shape === 'ribbon' ? `${18 + (i % 3) * 6}px` : shape === 'circle' ? `${6 + (i % 3) * 2}px` : `${8 + (i % 3) * 4}px`,
          borderRadius: shape === 'circle' ? '9999px' : '2px',
          color: COLORS[i % COLORS.length],
          delay: `${((i * 0.37) % 6.5).toFixed(2)}s`,
          duration: `${(4.2 + (i % 5) * 0.85).toFixed(2)}s`,
          drift: `${((i % 2 === 0 ? 1 : -1) * (20 + (i % 5) * 14))}px`
        };
      }),
    [count]
  );

  if (!enabled) return null;

  return (
    <div aria-hidden="true" className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`}>
      {pieces.map((p) => (
        <span
          key={p.id}
          className="ny-confetti-piece"
          style={{
            left: p.left,
            width: p.width,
            height: p.height,
            borderRadius: p.borderRadius,
            backgroundColor: p.color,
            boxShadow: p.color === '#FFD700' || p.color === '#FFF6CC' ? `0 0 6px ${p.color}99` : 'none',
            animationDelay: p.delay,
            animationDuration: p.duration,
            '--ny-drift': p.drift
          }}
        />
      ))}
    </div>
  );
};

export default ConfettiEffect;
