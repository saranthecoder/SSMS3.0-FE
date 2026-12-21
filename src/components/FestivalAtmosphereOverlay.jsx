import { useMemo, useEffect, useRef, useState, useCallback, lazy, Suspense } from 'react';
import { resolveFestivalAtmosphere } from '../utils/festivalAtmosphereConfig';

const FestivalProp3D = lazy(() => import('./Festival3DModels'));

/* ─── Compact Hanging SVG Ornaments (No Emojis) ─── */
const StarOrnamentSvg = ({ size = 22, color = '#facc15' }) => (
  <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
    <path
      d="M18 2L22.2 12.6L33.5 13.4L24.8 20.6L27.6 31.6L18 25.5L8.4 31.6L11.2 20.6L2.5 13.4L13.8 12.6L18 2Z"
      fill={color}
      stroke="#fef9c3"
      strokeWidth="1.2"
      strokeLinejoin="round"
    />
    <circle cx="18" cy="17" r="3" fill="#fffbeb" opacity="0.85" />
  </svg>
);

const JingleBellsSvg = ({ size = 28 }) => (
  <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
    <g transform="rotate(-18 14 18)">
      <path d="M14 9C9.5 9 7 13 7 18V23L4.5 26.5H23.5L21 23V18C21 13 18.5 9 14 9Z" fill="#f59e0b" stroke="#fef08a" strokeWidth="0.9" />
      <circle cx="14" cy="28" r="2.2" fill="#78350f" />
    </g>
    <g transform="rotate(18 26 18)">
      <path d="M26 9C21.5 9 19 13 19 18V23L16.5 26.5H35.5L33 23V18C33 13 30.5 9 26 9Z" fill="#facc15" stroke="#fef08a" strokeWidth="0.9" />
      <circle cx="26" cy="28" r="2.2" fill="#78350f" />
    </g>
    <ellipse cx="14" cy="9" rx="4.2" ry="2" transform="rotate(-25 14 9)" fill="#15803d" />
    <ellipse cx="26" cy="9" rx="4.2" ry="2" transform="rotate(25 26 9)" fill="#15803d" />
    <circle cx="20" cy="9.2" r="2.6" fill="#dc2626" stroke="#fecaca" strokeWidth="0.7" />
  </svg>
);

const StockingSvg = ({ size = 25, accent = '#10b981' }) => (
  <svg width={size} height={size * 1.15} viewBox="0 0 36 42" fill="none" aria-hidden="true">
    <path d="M12 12H25V24.5C25 26.5 26.2 28 28.5 29C31.2 30.2 32.5 33 31.2 36C29.8 39.2 25.5 40 21.5 38.2L14 34.5C12.5 33.6 12 31.8 12 29.5V12Z" fill="#dc2626" stroke="#fecaca" strokeWidth="0.9" />
    <path d="M25.5 29.5C29 29.5 31.8 32.2 31 35.6C30.2 38.6 26.5 39.5 24 38.6C25 35.2 25.3 32.4 25.5 29.5Z" fill={accent} opacity="0.92" />
    <rect x="10" y="6" width="17" height="7" rx="3.5" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="0.8" />
  </svg>
);

const CandyCaneSvg = ({ size = 24 }) => (
  <svg width={size} height={size * 1.35} viewBox="0 0 28 38" fill="none" aria-hidden="true">
    {/* Classic curved J-shaped Candy Cane */}
    <path
      d="M8 12C8 6.5 12.2 3 16.5 3C20.8 3 23.5 6.5 23.5 11.5V31.5C23.5 33.4 21.9 35 20 35C18.1 35 16.5 33.4 16.5 31.5V12C16.5 10.1 15.6 9.5 14.8 9.5C13.8 9.5 13 10.3 13 12C13 13.4 11.9 14.5 10.5 14.5C9.1 14.5 8 13.4 8 12Z"
      fill="#ffffff"
      stroke="#fecaca"
      strokeWidth="0.9"
    />
    {/* Crisp red diagonal stripes */}
    <path d="M16.5 15L23.5 12.5M16.5 21L23.5 18.5M16.5 27L23.5 24.5M16.5 32.5L23.2 30" stroke="#dc2626" strokeWidth="2.8" strokeLinecap="round" />
    <path d="M14.5 3.6L19.5 6.5M9.2 8.2L13.6 10.2" stroke="#dc2626" strokeWidth="2.6" strokeLinecap="round" />
    {/* Little green & red ribbon bow */}
    <circle cx="20" cy="14" r="1.8" fill="#10b981" />
    <path d="M18.2 14L15.2 12.5M21.8 14L24.8 12.5" stroke="#10b981" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
);

const BaubleSvg = ({ size = 20, color = '#dc2626' }) => (
  <svg width={size} height={size * 1.2} viewBox="0 0 28 34" fill="none" aria-hidden="true">
    <rect x="11" y="4" width="6" height="4" rx="1" fill="#facc15" />
    <circle cx="14" cy="20" r="11" fill={color} stroke="rgba(255,255,255,0.45)" strokeWidth="0.8" />
    <path d="M4.5 20H23.5" stroke="#fde047" strokeWidth="1.5" strokeDasharray="3 2" opacity="0.85" />
    <ellipse cx="10.2" cy="15.5" rx="2.5" ry="3.8" transform="rotate(-24 10.2 15.5)" fill="#ffffff" opacity="0.45" />
  </svg>
);

const LanternOrnamentSvg = ({ size = 24, primary = '#9333ea', accent = '#facc15' }) => (
  <svg width={size} height={size * 1.25} viewBox="0 0 32 40" fill="none" aria-hidden="true">
    <path d="M10 9H22L25 18L22 29H10L7 18L10 9Z" fill={primary} stroke={accent} strokeWidth="1.2" />
    <ellipse cx="16" cy="19" rx="4.5" ry="6" fill="#fef08a" opacity="0.9" />
    <rect x="11" y="6" width="10" height="3" rx="1" fill={accent} />
    <rect x="11" y="29" width="10" height="3" rx="1" fill={accent} />
    <path d="M16 32V38" stroke={accent} strokeWidth="2" strokeLinecap="round" />
  </svg>
);

const MoonOrnamentSvg = ({ size = 22, color = '#fbbf24' }) => (
  <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
    <path d="M21 5C14.5 5.5 9.5 10.8 9.5 17.3C9.5 23.8 14.8 29 21.3 29C23.5 29 25.5 28.4 27.3 27.3C25.2 28.3 22.8 28.6 20.4 28C14.6 26.5 11.2 20.5 12.7 14.7C13.8 10.5 17 7.3 21 5Z" fill={color} stroke="#fef9c3" strokeWidth="1" />
    <circle cx="22.5" cy="11.5" r="2.1" fill="#fef08a" />
  </svg>
);

const KiteOrnamentSvg = ({ size = 24, primary = '#0284c7', accent = '#f59e0b' }) => (
  <svg width={size} height={size * 1.25} viewBox="0 0 32 40" fill="none" aria-hidden="true">
    <path d="M16 3L27 15L16 27L5 15L16 3Z" fill={primary} stroke="#fef08a" strokeWidth="1" />
    <path d="M16 3V27M5 15H27" stroke="#fef08a" strokeWidth="1" />
    <path d="M16 27L12 35L20 35L16 27Z" fill={accent} />
  </svg>
);

const DiyaOrnamentSvg = ({ size = 24, primary = '#9333ea', accent = '#facc15' }) => (
  <svg width={size} height={size} viewBox="0 0 34 34" fill="none" aria-hidden="true">
    <path d="M17 6C13.5 11.5 13 15 17 17.5C21 15 20.5 11.5 17 6Z" fill="#facc15" stroke="#fffbeb" strokeWidth="0.8" />
    <path d="M5 18C5 24.5 10.4 28 17 28C23.6 28 29 24.5 29 18H5Z" fill={primary} stroke={accent} strokeWidth="1.2" />
  </svg>
);

const renderHangingOrnament = (cfg, slot) => {
  const { ornamentSet, primary, accent } = cfg;
  if (ornamentSet === 'christmas') {
    if (slot === 0) return <StockingSvg size={25} accent="#10b981" />;
    if (slot === 1) return <StarOrnamentSvg size={24} color="#facc15" />;
    if (slot === 2) return <CandyCaneSvg size={22} />;
    if (slot === 3) return <JingleBellsSvg size={28} />;
    if (slot === 4) return <StarOrnamentSvg size={22} color="#fde047" />;
    if (slot === 5) return <CandyCaneSvg size={22} />;
    if (slot === 6) return <StockingSvg size={24} accent="#f59e0b" />;
    if (slot === 7) return <JingleBellsSvg size={26} />;
    return <BaubleSvg size={20} color="#dc2626" />;
  }
  if (ornamentSet === 'diwali') {
    if (slot % 3 === 0) return <DiyaOrnamentSvg size={24} primary={primary} accent={accent} />;
    if (slot % 3 === 1) return <LanternOrnamentSvg size={23} primary={primary} accent={accent} />;
    return <StarOrnamentSvg size={21} color={accent} />;
  }
  if (ornamentSet === 'eid' || ornamentSet === 'moon') {
    if (slot % 3 === 0) return <MoonOrnamentSvg size={22} color={accent} />;
    if (slot % 3 === 1) return <LanternOrnamentSvg size={22} primary={primary} accent={accent} />;
    return <StarOrnamentSvg size={20} color={accent} />;
  }
  if (ornamentSet === 'harvest') {
    if (slot % 3 === 0) return <KiteOrnamentSvg size={23} primary={primary} accent={accent} />;
    if (slot % 3 === 1) return <StarOrnamentSvg size={21} color={accent} />;
    return <BaubleSvg size={19} color={primary} />;
  }
  if (ornamentSet === 'holi' || ornamentSet === 'tricolor' || ornamentSet === 'spring') {
    const color = slot % 2 === 0 ? primary : accent;
    if (slot % 3 === 0) return <BaubleSvg size={20} color={color} />;
    if (slot % 3 === 1) return <StarOrnamentSvg size={21} color={color} />;
    return <LanternOrnamentSvg size={21} primary={primary} accent={accent} />;
  }
  return slot % 2 === 0
    ? <LanternOrnamentSvg size={21} primary={primary} accent={accent} />
    : <StarOrnamentSvg size={21} color={accent} />;
};

/**
 * Universal Festival Atmosphere Overlay for all 28 SRMS Festival Themes.
 * Renders glossy garland lights, hanging theme ornaments, lazy-loaded Three.js 3D models
 * (small 96x122 corners + flying upper-sky hero), falling/rising particles, and interactive
 * mouse-cursor trail with zero React re-renders.
 */
const getParticleVisualStyle = (style, p) => {
  const base = {
    left: `${p.left}%`,
    opacity: p.opacity,
    animationDuration: `${p.duration}s`,
    animationDelay: `${p.delay}s`,
    '--snow-drift': `${p.drift}px`
  };
  if (style === 'petals') {
    return {
      ...base,
      width: `${p.size * 1.4}px`,
      height: `${p.size * 0.85}px`,
      borderRadius: '80% 10% 80% 10%',
      background: `linear-gradient(135deg, ${p.color}, #ffffffaa)`,
      boxShadow: `0 0 8px ${p.color}99`
    };
  }
  if (style === 'gulal') {
    return {
      ...base,
      width: `${p.size * 2.1}px`,
      height: `${p.size * 2.1}px`,
      borderRadius: '9999px',
      opacity: Math.min(0.45, p.opacity * 0.65),
      background: `radial-gradient(circle, ${p.color}cc 0%, ${p.color}44 55%, transparent 100%)`,
      filter: 'blur(1px)'
    };
  }
  if (style === 'confetti') {
    return {
      ...base,
      width: `${p.size * 0.72}px`,
      height: `${p.size * 1.55}px`,
      borderRadius: '2px',
      background: p.color,
      boxShadow: `0 0 6px ${p.color}88`
    };
  }
  if (style === 'sparks') {
    return {
      ...base,
      width: `${p.size * 0.85}px`,
      height: `${p.size * 0.85}px`,
      borderRadius: '2px',
      background: `linear-gradient(135deg, #ffffff 0%, ${p.color} 70%)`,
      boxShadow: `0 0 10px ${p.color}, 0 0 16px ${p.color}88`
    };
  }
  if (style === 'celestial') {
    return {
      ...base,
      width: `${p.size * 1.1}px`,
      height: `${p.size * 1.1}px`,
      borderRadius: '9999px',
      background: `radial-gradient(circle, #ffffff 0%, ${p.color} 45%, transparent 100%)`,
      boxShadow: `0 0 12px ${p.color}, 0 0 18px ${p.color}99`
    };
  }
  // snow
  return {
    ...base,
    width: `${p.size}px`,
    height: `${p.size}px`,
    borderRadius: '9999px',
    background: `radial-gradient(circle, #ffffff 0%, ${p.color} 65%, transparent 100%)`,
    boxShadow: `0 0 9px ${p.color}`
  };
};

const GIFT_PALETTES = [
  { box: '#dc2626', shade: '#991b1b', lid: '#ef4444', ribbon: '#facc15' }, // Ruby & Gold
  { box: '#059669', shade: '#065f46', lid: '#10b981', ribbon: '#fde047' }, // Pine & Gold
  { box: '#f59e0b', shade: '#b45309', lid: '#fbbf24', ribbon: '#dc2626' }, // Gold & Crimson
  { box: '#2563eb', shade: '#1e3a8a', lid: '#3b82f6', ribbon: '#f8fafc' }  // Frost Blue & Silver
];

const DroppedGiftBoxSvg = ({ palette, size = 40 }) => (
  <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
    {/* Glossy Gift Body */}
    <rect x="8" y="20" width="32" height="22" rx="4" fill={palette.box} />
    <rect x="8" y="20" width="32" height="22" rx="4" fill="url(#giftShade)" opacity="0.28" />
    {/* Vertical Ribbon */}
    <rect x="21" y="20" width="6" height="22" fill={palette.ribbon} />
    {/* Horizontal Ribbon */}
    <rect x="8" y="28" width="32" height="4.5" fill={palette.ribbon} />
    {/* Lid */}
    <rect x="5" y="13" width="38" height="9" rx="3" fill={palette.lid} stroke="rgba(255,255,255,0.45)" strokeWidth="0.8" />
    <rect x="21" y="13" width="6" height="9" fill={palette.ribbon} />
    {/* 3D Bow Loops */}
    <path d="M24 13C19 5 11 6 12 11C13 14 19 13.5 24 13Z" fill={palette.ribbon} stroke="rgba(255,255,255,0.5)" strokeWidth="0.8" />
    <path d="M24 13C29 5 37 6 36 11C35 14 29 13.5 24 13Z" fill={palette.ribbon} stroke="rgba(255,255,255,0.5)" strokeWidth="0.8" />
    <circle cx="24" cy="13" r="3.2" fill={palette.ribbon} stroke="rgba(255,255,255,0.65)" strokeWidth="0.8" />
    {/* Top-left glossy highlight */}
    <rect x="10" y="22" width="5" height="14" rx="2.5" fill="#ffffff" opacity="0.22" />
    <defs>
      <linearGradient id="giftShade" x1="8" y1="20" x2="40" y2="42" gradientUnits="userSpaceOnUse">
        <stop stopColor="#ffffff" stopOpacity="0.25" />
        <stop offset="1" stopColor={palette.shade} stopOpacity="0.9" />
      </linearGradient>
    </defs>
  </svg>
);

const FestivalAtmosphereOverlay = ({ slug = '' }) => {
  const cfg = useMemo(() => resolveFestivalAtmosphere(slug), [slug]);
  const isChristmas = String(slug || '').toLowerCase().includes('christmas');
  const trailLayerRef = useRef(null);
  const [droppedGifts, setDroppedGifts] = useState([]);
  const giftIdRef = useRef(0);

  const handleSantaClick = useCallback((e) => {
    if (!isChristmas) return;
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    const x = rect.width ? rect.left + rect.width * 0.42 : e.clientX;
    const y = rect.height ? rect.top + rect.height * 0.68 : e.clientY;
    const id = ++giftIdRef.current;
    const palette = GIFT_PALETTES[id % GIFT_PALETTES.length];
    const drift = (Math.random() - 0.5) * 90;
    const spin = (Math.random() > 0.5 ? 1 : -1) * (18 + Math.floor(Math.random() * 24));
    const size = 34 + Math.floor(Math.random() * 14);

    setDroppedGifts((prev) => [...prev.slice(-10), { id, x, y, palette, drift, spin, size }]);
    window.setTimeout(() => {
      setDroppedGifts((prev) => prev.filter((g) => g.id !== id));
    }, 3200);
  }, [isChristmas]);

  const particles = useMemo(() => {
    if (!cfg) return [];
    return Array.from({ length: 28 }, (_, i) => {
      const seed = (i * 37 + 13) % 100;
      const left = ((i * 19 + seed * 0.7) % 98) + 1;
      const size = 4 + (i % 4) * 2.2;
      const duration = 8 + (i % 7) * 2.2;
      const delay = -((i * 1.37) % 14);
      const drift = (i % 2 === 0 ? 1 : -1) * (16 + (i % 5) * 9);
      const opacity = 0.45 + (i % 4) * 0.14;
      const color = cfg.cursorColors[i % cfg.cursorColors.length];
      return { id: i, left, size, duration, delay, drift, opacity, color };
    });
  }, [cfg]);

  const bulbs = useMemo(() => {
    if (!cfg) return [];
    return Array.from({ length: 24 }, (_, i) => ({
      id: i,
      color: cfg.bulbColors[i % cfg.bulbColors.length],
      delay: (i * 0.28) % 2.4
    }));
  }, [cfg]);

  // Interactive mouse-cursor-moving particle trail (direct DOM nodes for 60fps smoothness)
  useEffect(() => {
    if (!cfg || typeof window === 'undefined') return undefined;
    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return undefined;

    let lastSpawn = 0;
    const glyphs = ['✦', '•', '✧'];
    const colors = cfg.cursorColors;

    const onMove = (e) => {
      const now = performance.now();
      if (now - lastSpawn < 38) return;
      lastSpawn = now;

      const container = trailLayerRef.current;
      if (!container) return;

      for (let k = 0; k < 2; k += 1) {
        if (container.childElementCount > 44) {
          container.firstElementChild?.remove();
        }
        const el = document.createElement('span');
        const isDot = Math.random() > 0.5;
        const size = isDot ? 4 + Math.random() * 5 : 10 + Math.random() * 10;
        const offsetX = (Math.random() - 0.5) * 26;
        const offsetY = (Math.random() - 0.5) * 18;
        const driftX = (Math.random() - 0.5) * 56;
        const verticalTravel = cfg.particleDir === 'rise'
          ? -(42 + Math.random() * 64)
          : (46 + Math.random() * 68);
        const rot = (Math.random() - 0.5) * 220;
        const color = colors[Math.floor(Math.random() * colors.length)];

        el.className = 'cursor-snow-particle';
        el.style.left = `${e.clientX + offsetX}px`;
        el.style.top = `${e.clientY + offsetY}px`;
        el.style.setProperty('--cs-dx', `${driftX}px`);
        el.style.setProperty('--cs-dy', `${verticalTravel}px`);
        el.style.setProperty('--cs-rot', `${rot}deg`);

        if (isDot) {
          el.style.width = `${size}px`;
          el.style.height = `${size}px`;
          el.style.borderRadius = '9999px';
          el.style.background = `radial-gradient(circle, #ffffff 0%, ${color} 70%, transparent 100%)`;
          el.style.boxShadow = `0 0 8px ${color}`;
        } else {
          el.textContent = glyphs[Math.floor(Math.random() * glyphs.length)];
          el.style.fontSize = `${size}px`;
          el.style.color = color;
          el.style.textShadow = `0 0 8px ${color}`;
          el.style.lineHeight = '1';
        }

        container.appendChild(el);
        window.setTimeout(() => el.remove(), 1100);
      }
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, [cfg]);

  if (!cfg) return null;

  const isRising = cfg.particleDir === 'rise';
  const slots = [
    { left: '4%', h: 'h-4', sway: 'christmas-sway-slow', hide: '' },
    { left: '14%', h: 'h-7', sway: 'christmas-sway-alt', hide: '' },
    { left: '24%', h: 'h-5', sway: 'christmas-sway-slow', hide: '' },
    { left: '36%', h: 'h-6', sway: 'christmas-sway-alt', hide: 'hidden md:flex' },
    { left: '49%', h: 'h-4', sway: 'christmas-sway-slow', hide: 'hidden md:flex' },
    { left: '62%', h: 'h-6', sway: 'christmas-sway-alt', hide: 'hidden sm:flex' },
    { left: '74%', h: 'h-5', sway: 'christmas-sway-slow', hide: '' },
    { left: '85%', h: 'h-7', sway: 'christmas-sway-alt', hide: 'hidden sm:flex' },
    { left: '95%', h: 'h-5', sway: 'christmas-sway-slow', hide: '' }
  ];

  return (
    <div className="festival-atmosphere-overlay pointer-events-none fixed inset-0 z-[55] overflow-hidden" aria-hidden="true">
      {/* Top Twinkling Holiday Lights Garland */}
      <div className="christmas-garland-strip" style={{ borderTopColor: `${cfg.primary}99` }}>
        {bulbs.map((b) => (
          <span
            key={b.id}
            className="christmas-bulb"
            style={{
              backgroundColor: b.color,
              boxShadow: `0 0 10px ${b.color}, 0 0 18px ${b.color}88`,
              animationDelay: `${b.delay}s`
            }}
          />
        ))}
      </div>

      {/* Hanging Theme Ornaments */}
      <div className="christmas-ornament-row">
        {slots.map((s, idx) => (
          <div
            key={s.left}
            className={`christmas-ornament ${s.sway} ${s.hide}`}
            style={{ left: s.left }}
          >
            <span className={`christmas-cord ${s.h}`} />
            {renderHangingOrnament(cfg, idx)}
          </div>
        ))}
      </div>

      {/* Flying Upper-Sky 3D Hero Prop */}
      <div
        className={`christmas-santa-flyer ${isChristmas ? 'christmas-santa-flyer--interactive' : ''}`}
        onClick={isChristmas ? handleSantaClick : undefined}
        title={isChristmas ? 'Click Santa to drop a gift box!' : undefined}
        role={isChristmas ? 'button' : undefined}
        tabIndex={isChristmas ? 0 : undefined}
        onKeyDown={isChristmas ? (e) => { if (e.key === 'Enter' || e.key === ' ') handleSantaClick(e); } : undefined}
      >
        <Suspense fallback={null}>
          <FestivalProp3D
            modelType={cfg.flyerModel}
            primary={cfg.primary}
            accent={cfg.accent}
            bulbColors={cfg.bulbColors}
            width={isChristmas ? 270 : 120}
            height={isChristmas ? 118 : 104}
          />
        </Suspense>
      </div>

      {/* Dropped Gift Boxes from Santa */}
      {isChristmas && droppedGifts.map((g) => (
        <div
          key={g.id}
          className="santa-dropped-gift"
          style={{
            left: `${g.x}px`,
            top: `${g.y}px`,
            '--gift-drift': `${g.drift}px`,
            '--gift-spin': `${g.spin}deg`
          }}
        >
          <span className="santa-gift-spark" />
          <DroppedGiftBoxSvg palette={g.palette} size={g.size} />
        </div>
      ))}

      {/* Festival-Matched Ambient Particles (snow / sparks / petals / gulal / confetti / celestial) */}
      {particles.map((p) => (
        <span
          key={p.id}
          className={`christmas-snowflake ${isRising ? 'festival-particle--rise' : ''}`}
          style={getParticleVisualStyle(cfg.particleStyle, p)}
        />
      ))}

      {/* Small Non-Overlapping Corner 3D Models */}
      <div className="hidden lg:block fixed bottom-1 left-1 z-[34] drop-shadow-[0_10px_22px_rgba(0,0,0,0.45)]">
        <Suspense fallback={null}>
          <FestivalProp3D
            modelType={cfg.cornerModel}
            primary={cfg.primary}
            accent={cfg.accent}
            bulbColors={cfg.bulbColors}
            width={96}
            height={122}
          />
        </Suspense>
      </div>
      <div className="hidden lg:block fixed bottom-1 right-1 z-[34] drop-shadow-[0_10px_22px_rgba(0,0,0,0.45)]">
        <Suspense fallback={null}>
          <FestivalProp3D
            modelType={cfg.cornerModel}
            primary={cfg.primary}
            accent={cfg.accent}
            bulbColors={cfg.bulbColors}
            width={96}
            height={122}
          />
        </Suspense>
      </div>

      {/* Theme-Colored Bottom Horizon Rim Glow (Snow rim for Christmas; Palette glow for all others) */}
      {isChristmas ? (
        <div className="christmas-snow-ground" />
      ) : (
        <div
          className="festival-horizon-glow"
          style={{
            background: `linear-gradient(180deg, transparent 0%, ${cfg.primary}22 55%, ${cfg.accent}38 100%)`
          }}
        />
      )}

      {/* Interactive Cursor-Moving Particle Trail */}
      <div ref={trailLayerRef} className="fixed inset-0 pointer-events-none z-[70] overflow-hidden" />
    </div>
  );
};

export default FestivalAtmosphereOverlay;
