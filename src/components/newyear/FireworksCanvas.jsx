import { useEffect, useRef } from 'react';

const PALETTES = [
  ['#FFD700', '#FFF6CC', '#FFB84D'],       // Champagne Gold
  ['#FF4D8D', '#FF99C2', '#FFD700'],       // Festive Rose & Gold
  ['#A78BFA', '#6C35B5', '#FFFFFF'],       // Royal Violet & Starlight
  ['#38BDF8', '#BAE6FD', '#FFD700'],       // Electric Sky & Gold
  ['#FF8C32', '#FFD700', '#FFFFFF']        // Warm Amber & Gold
];

const INTENSITY_MAP = {
  low: { maxRockets: 2, particlesPerBurst: 24, spawnChance: 0.025, maxParticles: 240, trailFade: 0.24, targetFps: 30, maxDpr: 1 },
  medium: { maxRockets: 3, particlesPerBurst: 38, spawnChance: 0.04, maxParticles: 380, trailFade: 0.20, targetFps: 30, maxDpr: 1 },
  high: { maxRockets: 5, particlesPerBurst: 64, spawnChance: 0.06, maxParticles: 760, trailFade: 0.16, targetFps: 60, maxDpr: 1.5 },
  grand: { maxRockets: 8, particlesPerBurst: 88, spawnChance: 0.085, maxParticles: 1200, trailFade: 0.15, targetFps: 60, maxDpr: 1.5 }
};

const FireworksCanvas = ({
  enabled = true,
  intensity = 'medium',
  paused = false,
  burstTrigger = 0,
  className = ''
}) => {
  const canvasRef = useRef(null);
  const rocketsRef = useRef([]);
  const particlesRef = useRef([]);
  const flashesRef = useRef([]);
  const spawnBurstRef = useRef(null);

  useEffect(() => {
    if (!enabled) return undefined;
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const cfg = INTENSITY_MAP[intensity] || INTENSITY_MAP.medium;
    const isGrand = intensity === 'grand';
    let rafId = null;
    let width = 0;
    let height = 0;

    const resize = () => {
      const parent = canvas.parentElement;
      const dpr = Math.min(window.devicePixelRatio || 1, cfg.maxDpr || 1.5);
      width = parent ? parent.clientWidth : window.innerWidth;
      height = parent ? parent.clientHeight : window.innerHeight;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const createBurst = (x, y, paletteIdx = null, scale = 1) => {
      const pal = PALETTES[paletteIdx ?? Math.floor(Math.random() * PALETTES.length)];
      const patternRoll = Math.random();
      const count = Math.floor(cfg.particlesPerBurst * scale);

      // Radiant core flash ring
      flashesRef.current.push({
        x,
        y,
        r: 4,
        maxR: (isGrand ? 115 : 70) * scale,
        alpha: isGrand ? 0.55 : 0.35,
        color: pal[0]
      });

      // Outer chrysanthemum / starburst ring
      for (let i = 0; i < count; i += 1) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.14;
        const speedBase = patternRoll < 0.3
          ? (i % 2 === 0 ? 4.8 : 2.9)   // double-ring peony
          : patternRoll < 0.55
            ? 3.8 + Math.abs(Math.sin(angle * 5)) * 2.1 // starburst petals
            : 2.2 + Math.random() * 4.4; // classic chrysanthemum
        const speed = speedBase * scale;

        particlesRef.current.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          alpha: 1,
          decay: (0.0085 + Math.random() * 0.01) / Math.max(0.85, scale * 0.9),
          color: pal[i % pal.length],
          size: (1.5 + Math.random() * 2.4) * (isGrand ? 1.1 : 1),
          glitter: Math.random() > 0.42,
          willow: patternRoll >= 0.55 && patternRoll < 0.72
        });
      }

      // Inner bright core cluster on grand celebrations
      if (isGrand) {
        const innerCount = Math.floor(22 * scale);
        for (let i = 0; i < innerCount; i += 1) {
          const a = (Math.PI * 2 * i) / innerCount;
          const sp = 0.8 + Math.random() * 1.9;
          particlesRef.current.push({
            x,
            y,
            vx: Math.cos(a) * sp,
            vy: Math.sin(a) * sp,
            alpha: 1,
            decay: 0.018 + Math.random() * 0.01,
            color: '#FFFBEB',
            size: 2.2 + Math.random() * 1.4,
            glitter: true,
            willow: false
          });
        }
      }

      if (particlesRef.current.length > cfg.maxParticles) {
        particlesRef.current.splice(0, particlesRef.current.length - cfg.maxParticles);
      }
    };

    const launchRocket = (targetX = null, targetYFactor = null) => {
      const x = targetX ?? (width * 0.08 + Math.random() * width * 0.84);
      rocketsRef.current.push({
        x,
        y: height + 12,
        vx: (Math.random() - 0.5) * 1.5,
        vy: -(isGrand ? 8.8 + Math.random() * 4.2 : 7.2 + Math.random() * 3.8),
        targetY: height * (targetYFactor ?? (0.1 + Math.random() * 0.42)),
        paletteIdx: Math.floor(Math.random() * PALETTES.length)
      });
    };

    spawnBurstRef.current = (count = isGrand ? 7 : 4) => {
      for (let i = 0; i < count; i += 1) {
        setTimeout(() => {
          const bx = width * (0.1 + Math.random() * 0.8);
          const by = height * (0.12 + Math.random() * 0.42);
          createBurst(bx, by, i % PALETTES.length, isGrand ? 1.15 + Math.random() * 0.35 : 1);
          if (isGrand && i % 2 === 0) launchRocket(width * (0.15 + Math.random() * 0.7));
        }, i * (isGrand ? 140 : 90));
      }
    };

    // Grand opening salvo
    if (isGrand) {
      [0.16, 0.34, 0.66, 0.84].forEach((fx, idx) => {
        setTimeout(() => launchRocket(width * fx, 0.16 + (idx % 2) * 0.12), idx * 180);
      });
    } else {
      launchRocket(width * 0.28);
      launchRocket(width * 0.72);
    }

    const frameIntervalMs = 1000 / (cfg.targetFps || 60);
    let lastFrameTs = 0;

    const frame = (ts = 0) => {
      rafId = requestAnimationFrame(frame);
      if (paused || document.hidden) return;
      if (ts && lastFrameTs && ts - lastFrameTs < frameIntervalMs) return;
      lastFrameTs = ts;

      // Fade previous frame transparently so background gradients & starfield glow through!
      ctx.save();
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = `rgba(0, 0, 0, ${cfg.trailFade})`;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();

      if (rocketsRef.current.length < cfg.maxRockets && Math.random() < cfg.spawnChance) {
        launchRocket();
      }

      // Render burst shockwave glows
      const nextFlashes = [];
      for (const f of flashesRef.current) {
        f.r += (f.maxR - f.r) * 0.16;
        f.alpha *= 0.88;
        if (f.alpha > 0.02) {
          const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r);
          g.addColorStop(0, f.color);
          g.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.globalAlpha = f.alpha;
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
          ctx.fill();
          nextFlashes.push(f);
        }
      }
      ctx.globalAlpha = 1;
      flashesRef.current = nextFlashes;

      // Update & render ascending rockets
      const nextRockets = [];
      for (const r of rocketsRef.current) {
        r.x += r.vx;
        r.y += r.vy;
        r.vy += 0.055;

        const pal = PALETTES[r.paletteIdx];
        ctx.beginPath();
        ctx.arc(r.x, r.y, isGrand ? 2.8 : 2.2, 0, Math.PI * 2);
        ctx.fillStyle = '#FFFBEB';
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(r.x, r.y);
        ctx.lineTo(r.x - r.vx * 4.5, r.y - r.vy * 4.5);
        ctx.strokeStyle = pal[0];
        ctx.lineWidth = isGrand ? 2.2 : 1.6;
        ctx.stroke();

        if (r.y <= r.targetY || r.vy >= -0.4) {
          createBurst(r.x, r.y, r.paletteIdx, isGrand ? 1.05 + Math.random() * 0.3 : 1);
        } else {
          nextRockets.push(r);
        }
      }
      rocketsRef.current = nextRockets;

      // Update & render sparkle particles
      const nextParticles = [];
      for (const p of particlesRef.current) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += p.willow ? 0.09 : 0.058;
        p.vx *= p.willow ? 0.972 : 0.986;
        p.alpha -= p.decay;

        if (p.alpha > 0.02) {
          ctx.globalAlpha = p.glitter ? p.alpha * (0.48 + Math.random() * 0.52) : p.alpha;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fillStyle = p.color;
          ctx.fill();
          nextParticles.push(p);
        }
      }
      ctx.globalAlpha = 1;
      particlesRef.current = nextParticles;
    };

    rafId = requestAnimationFrame(frame);

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      rocketsRef.current = [];
      particlesRef.current = [];
      flashesRef.current = [];
      spawnBurstRef.current = null;
    };
  }, [enabled, intensity, paused]);

  useEffect(() => {
    if (burstTrigger > 0 && spawnBurstRef.current) {
      spawnBurstRef.current(intensity === 'grand' ? 8 : 4);
    }
  }, [burstTrigger, intensity]);

  if (!enabled) return null;
  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 w-full h-full ${className}`}
    />
  );
};

export default FireworksCanvas;
