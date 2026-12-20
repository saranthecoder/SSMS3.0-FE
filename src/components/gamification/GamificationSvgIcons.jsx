import {
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Code2,
  Compass,
  Crown,
  Flame,
  Gem,
  HelpCircle,
  KeyRound,
  Layers,
  Lightbulb,
  Lock,
  Medal,
  Puzzle,
  Shield,
  ShoppingBag,
  Sparkles,
  Star,
  Sword,
  Target,
  Ticket,
  Trophy,
  Users,
  Wallet,
  Zap
} from 'lucide-react';

const LEAGUE_PALETTES = {
  Bronze:      { a: '#f59e0b', b: '#b45309', c: '#78350f', edge: '#fde68a', glow: 'rgba(180,83,9,0.5)',   emblem: 'star' },
  Silver:      { a: '#f8fafc', b: '#94a3b8', c: '#475569', edge: '#ffffff', glow: 'rgba(148,163,184,0.52)', emblem: 'star' },
  Gold:        { a: '#fef08a', b: '#f59e0b', c: '#b45309', edge: '#fffbeb', glow: 'rgba(245,158,11,0.6)',  emblem: 'star' },
  Platinum:    { a: '#e0f2fe', b: '#67e8f9', c: '#0e7490', edge: '#f0f9ff', glow: 'rgba(34,211,238,0.55)', emblem: 'gem' },
  Diamond:     { a: '#bae6fd', b: '#38bdf8', c: '#1d4ed8', edge: '#e0f2fe', glow: 'rgba(56,189,248,0.62)', emblem: 'gem' },
  Master:      { a: '#ddd6fe', b: '#8b5cf6', c: '#4c1d95', edge: '#f5f3ff', glow: 'rgba(139,92,246,0.6)',  emblem: 'crown' },
  Grandmaster: { a: '#fecdd3', b: '#f43f5e', c: '#881337', edge: '#fff1f2', glow: 'rgba(244,63,94,0.6)',   emblem: 'bolt' },
  Legend:      { a: '#fef08a', b: '#f97316', c: '#9333ea', edge: '#fde047', glow: 'rgba(251,191,36,0.72)', emblem: 'crown' },
  Mythic:      { a: '#fbcfe8', b: '#ec4899', c: '#831843', edge: '#fde68a', glow: 'rgba(236,72,153,0.65)', emblem: 'winged_star' },
  Champion:    { a: '#a7f3d0', b: '#10b981', c: '#065f46', edge: '#fde047', glow: 'rgba(16,185,129,0.62)', emblem: 'winged_crown' },
  Celestial:   { a: '#c7d2fe', b: '#6366f1', c: '#0f172a', edge: '#67e8f9', glow: 'rgba(99,102,241,0.68)', emblem: 'orbital_crown' },
  Immortal:    { a: '#e9d5ff', b: '#9333ea', c: '#1e1b4b', edge: '#facc15', glow: 'rgba(168,85,247,0.74)', emblem: 'phoenix' },
  Titan:       { a: '#bae6fd', b: '#0284c7', c: '#0f172a', edge: '#fbbf24', glow: 'rgba(14,165,233,0.65)', emblem: 'bolt' },
  Vanguard:    { a: '#99f6e4', b: '#14b8a6', c: '#115e59', edge: '#fef08a', glow: 'rgba(20,184,166,0.62)', emblem: 'winged_gem' },
  Ascendant:   { a: '#bbf7d0', b: '#22c55e', c: '#14532d', edge: '#fef08a', glow: 'rgba(34,197,94,0.62)',  emblem: 'winged_star' },
  Ethereal:    { a: '#f5d0fe', b: '#c084fc', c: '#4c1d95', edge: '#e0f2fe', glow: 'rgba(192,132,252,0.68)', emblem: 'orbital_gem' },
  Sovereign:   { a: '#fecdd3', b: '#e11d48', c: '#4c0519', edge: '#facc15', glow: 'rgba(225,29,72,0.7)',   emblem: 'winged_crown' },
  Paragon:     { a: '#bfdbfe', b: '#2563eb', c: '#172554', edge: '#fde047', glow: 'rgba(59,130,246,0.68)', emblem: 'orbital_crown' },
  Eternal:     { a: '#f5d0fe', b: '#d946ef', c: '#3b0764', edge: '#fde047', glow: 'rgba(217,70,239,0.74)', emblem: 'phoenix' },
  Apex:        { a: '#fef9c3', b: '#9333ea', c: '#0f172a', edge: '#fde047', glow: 'rgba(250,204,21,0.82)', emblem: 'apex_nova' }
};

/**
 * Rich 3D beveled animated League crest SVG (20 tiers: Bronze through Apex).
 */
export const LeagueSvgIcon = ({ league = 'Bronze', size = 36, animated = true, className = '' }) => {
  const pal = LEAGUE_PALETTES[league] || LEAGUE_PALETTES.Bronze;
  const gid = `lg-${String(league).toLowerCase().replace(/[^a-z0-9]/g, '')}`;
  const hasWings = ['winged_star', 'winged_crown', 'winged_gem', 'phoenix', 'apex_nova'].includes(pal.emblem);
  const hasHalo = ['orbital_crown', 'orbital_gem', 'apex_nova'].includes(pal.emblem);

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      className={`${animated ? 'gami-float-3d' : ''} shrink-0 ${className}`}
      style={{ filter: `drop-shadow(0 5px 10px ${pal.glow})` }}
      aria-label={`${league} League`}
    >
      <defs>
        <linearGradient id={`${gid}-body`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={pal.a} />
          <stop offset="48%" stopColor={pal.b} />
          <stop offset="100%" stopColor={pal.c} />
        </linearGradient>
        <linearGradient id={`${gid}-rim`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={pal.edge} />
          <stop offset="50%" stopColor={pal.a} />
          <stop offset="100%" stopColor={pal.c} />
        </linearGradient>
        <radialGradient id={`${gid}-core`} cx="50%" cy="38%" r="55%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.65" />
          <stop offset="55%" stopColor={pal.a} stopOpacity="0.18" />
          <stop offset="100%" stopColor={pal.c} stopOpacity="0.28" />
        </radialGradient>
        <linearGradient id={`${gid}-sheen`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.55" />
          <stop offset="42%" stopColor="#ffffff" stopOpacity="0.06" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* Orbital Halo Ring (Celestial / Ethereal / Paragon / Apex) */}
      {hasHalo && (
        <ellipse
          cx="32"
          cy="31"
          rx="29"
          ry="11"
          fill="none"
          stroke={pal.edge}
          strokeWidth="2.1"
          opacity="0.78"
          transform="rotate(-16 32 31)"
        />
      )}

      {/* 3D Swept Wings (Mythic / Champion / Vanguard / Ascendant / Immortal / Sovereign / Eternal / Apex) */}
      {hasWings && (
        <g opacity="0.95">
          <path d="M14 21 L2 14 L5 26 L12 31 L4 35 L13 40 Z" fill={`url(#${gid}-rim)`} stroke={pal.c} strokeWidth="0.9" strokeLinejoin="round" />
          <path d="M50 21 L62 14 L59 26 L52 31 L60 35 L51 40 Z" fill={`url(#${gid}-rim)`} stroke={pal.c} strokeWidth="0.9" strokeLinejoin="round" />
        </g>
      )}

      {/* 3D Extruded Bottom Wall */}
      <path
        d="M32 7 L54 15 V33 C54 46 43 56 32 61 C21 56 10 46 10 33 V15 Z"
        fill={pal.c}
        transform="translate(0 2.5)"
        opacity="0.88"
      />
      {/* Outer Beveled Metallic Rim */}
      <path
        d="M32 5 L54 14 V32 C54 45 43 55 32 60 C21 55 10 45 10 32 V14 Z"
        fill={`url(#${gid}-rim)`}
        stroke={pal.edge}
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      {/* Recessed Inner Shield Body */}
      <path
        d="M32 9 L49.5 16.5 V31.5 C49.5 42.5 41 50.8 32 55 C23 50.8 14.5 42.5 14.5 31.5 V16.5 Z"
        fill={`url(#${gid}-body)`}
        stroke={pal.c}
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      {/* Radial 3D Core Glow */}
      <path
        d="M32 9 L49.5 16.5 V31.5 C49.5 42.5 41 50.8 32 55 C23 50.8 14.5 42.5 14.5 31.5 V16.5 Z"
        fill={`url(#${gid}-core)`}
      />
      {/* Diagonal Glossy Specular Facet */}
      <path
        d="M32 9 L14.5 16.5 V31.5 C14.5 41.5 22 49.5 32 54 Z"
        fill={`url(#${gid}-sheen)`}
      />

      {/* Inner Faceted 3D Emblem */}
      {pal.emblem === 'apex_nova' ? (
        <g>
          <path d="M32 13 L36 25 L48 29 L36 33 L32 45 L28 33 L16 29 L28 25 Z" fill="#fffbeb" stroke={pal.edge} strokeWidth="1.2" strokeLinejoin="round" />
          <path d="M22 23 L24 14 L29 19 L32 11 L35 19 L40 14 L42 23 Z" fill={pal.edge} stroke={pal.c} strokeWidth="1" strokeLinejoin="round" />
        </g>
      ) : pal.emblem === 'phoenix' ? (
        <path d="M32 14 C37 22 44 26 42 36 C39 32 36 31 34 36 C34 40 32 45 32 46 C32 45 30 40 30 36 C28 31 25 32 22 36 C20 26 27 22 32 14 Z" fill="#fef08a" stroke={pal.c} strokeWidth="1.3" strokeLinejoin="round" />
      ) : pal.emblem.includes('crown') ? (
        <path d="M19 39 L21 23 L28 30 L32 18 L36 30 L43 23 L45 39 Z" fill="#fffbeb" stroke={pal.c} strokeWidth="1.5" strokeLinejoin="round" />
      ) : pal.emblem.includes('gem') ? (
        <path d="M32 16 L45 28 L32 48 L19 28 Z" fill="#f0f9ff" opacity="0.95" stroke={pal.c} strokeWidth="1.4" strokeLinejoin="round" />
      ) : pal.emblem === 'bolt' ? (
        <path d="M35 15 L21 34 H31 L29 49 L43 30 H33 Z" fill="#fff1f2" stroke={pal.c} strokeWidth="1.3" strokeLinejoin="round" />
      ) : (
        <path d="M32 17 L35.8 25.2 L44.8 26.2 L38 32.5 L39.8 41.3 L32 36.8 L24.2 41.3 L26 32.5 L19.2 26.2 L28.2 25.2 Z" fill="#fffbeb" opacity="0.95" stroke={pal.c} strokeWidth="1.2" strokeLinejoin="round" />
      )}
      {/* Top Rim Spark */}
      <circle cx="24" cy="14" r="1.4" fill="#ffffff" opacity="0.85" />
    </svg>
  );
};

const CHEST_PALETTES = {
  Bronze:    { lid: '#d97706', body: '#92400e', trim: '#fbbf24', side: '#78350f', glow: 'rgba(217,119,6,0.45)' },
  Silver:    { lid: '#94a3b8', body: '#475569', trim: '#e2e8f0', side: '#334155', glow: 'rgba(148,163,184,0.48)' },
  Gold:      { lid: '#fbbf24', body: '#d97706', trim: '#fef08a', side: '#b45309', glow: 'rgba(245,158,11,0.58)' },
  Diamond:   { lid: '#22d3ee', body: '#0284c7', trim: '#e0f2fe', side: '#0369a1', glow: 'rgba(34,211,238,0.62)' },
  Legendary: { lid: '#c084fc', body: '#9333ea', trim: '#fde047', side: '#581c87', glow: 'rgba(168,85,247,0.65)' }
};

/**
 * 3D isometric Mystery Box / Treasure Chest SVG with animated wobble & glossy sheen.
 */
export const ChestSvgIcon = ({ type = 'Bronze', size = 44, animated = false, opening = false, className = '' }) => {
  const pal = CHEST_PALETTES[type] || CHEST_PALETTES.Bronze;
  const gid = `ch-${String(type).toLowerCase()}`;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      className={`${opening ? 'gami-chest-open' : animated ? 'gami-float-3d' : ''} shrink-0 ${className}`}
      style={{ filter: `drop-shadow(0 6px 12px ${pal.glow})` }}
      aria-label={`${type} Mystery Box`}
    >
      <defs>
        <linearGradient id={`${gid}-lid`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={pal.trim} stopOpacity="0.9" />
          <stop offset="35%" stopColor={pal.lid} />
          <stop offset="100%" stopColor={pal.side} />
        </linearGradient>
        <linearGradient id={`${gid}-body`} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor={pal.body} />
          <stop offset="100%" stopColor={pal.side} />
        </linearGradient>
      </defs>
      {/* Floor shadow */}
      <ellipse cx="32" cy="56" rx="22" ry="4.5" fill="rgba(15,23,42,0.28)" />
      {/* Front & side 3D box body */}
      <path d="M12 28 L32 37 L32 54 L12 45 Z" fill={`url(#${gid}-body)`} />
      <path d="M52 28 L32 37 L32 54 L52 45 Z" fill={pal.side} />
      {/* Lid top & rim */}
      <path d="M10 22 L32 12 L54 22 L32 32 Z" fill={`url(#${gid}-lid)`} stroke={pal.trim} strokeWidth="1.2" />
      <path d="M10 22 L32 32 L32 38 L10 28 Z" fill={pal.lid} />
      <path d="M54 22 L32 32 L32 38 L54 28 Z" fill={pal.body} />
      {/* Trim straps */}
      <path d="M19 18 L41 28 L41 50 L37 52 L37 30 L15 20 Z" fill={pal.trim} opacity="0.28" />
      <path d="M22 27.5 L26 29.3 L26 51.3 L22 49.5 Z" fill={pal.trim} opacity="0.92" />
      <path d="M38 29.3 L42 27.5 L42 49.5 L38 51.3 Z" fill={pal.trim} opacity="0.82" />
      {/* Center 3D clasp lock */}
      <rect x="27.5" y="30" width="9" height="10" rx="2.5" fill={pal.trim} stroke={pal.side} strokeWidth="1.2" />
      <circle cx="32" cy="34.5" r="1.7" fill={pal.side} />
      <rect x="31.2" y="35" width="1.6" height="2.8" rx="0.6" fill={pal.side} />
      {/* Top specular highlight */}
      <path d="M16 22 L32 15 L40 18.5 L24 25.5 Z" fill="#ffffff" opacity="0.28" />
    </svg>
  );
};

/**
 * 3D floating gift box SVG replacing emoji gifts.
 */
export const GiftBox3DSvg = ({ size = 40, animated = true, className = '' }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 64 64"
    className={`${animated ? 'gami-float-3d' : ''} shrink-0 ${className}`}
    style={{ filter: 'drop-shadow(0 5px 10px rgba(245,158,11,0.45))' }}
    aria-label="Gift Reward"
  >
    <defs>
      <linearGradient id="g3d-box" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#fbbf24" />
        <stop offset="100%" stopColor="#ea580c" />
      </linearGradient>
      <linearGradient id="g3d-ribbon" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#fef08a" />
        <stop offset="100%" stopColor="#f59e0b" />
      </linearGradient>
    </defs>
    <ellipse cx="32" cy="56" rx="20" ry="4" fill="rgba(15,23,42,0.22)" />
    <rect x="13" y="27" width="38" height="27" rx="5" fill="url(#g3d-box)" />
    <rect x="10" y="20" width="44" height="10" rx="3.5" fill="#fb923c" stroke="#fef08a" strokeWidth="1" />
    <rect x="28.5" y="20" width="7" height="34" fill="url(#g3d-ribbon)" />
    <path d="M32 20 C24 10 15 13 18 20 Z" fill="#fef08a" stroke="#f59e0b" strokeWidth="1.2" />
    <path d="M32 20 C40 10 49 13 46 20 Z" fill="#fde047" stroke="#f59e0b" strokeWidth="1.2" />
    <circle cx="32" cy="20" r="3.4" fill="#fffbeb" stroke="#d97706" strokeWidth="1.2" />
  </svg>
);

/**
 * 3D animated flame SVG for streak indicators.
 */
export const FlameStreakSvg = ({ size = 40, active = true, className = '' }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 64 64"
    className={`${active ? 'gami-flame-flicker' : 'opacity-45 grayscale'} shrink-0 ${className}`}
    style={{ filter: active ? 'drop-shadow(0 6px 12px rgba(249,115,22,0.52))' : 'none' }}
    aria-label="Streak Flame"
  >
    <defs>
      <linearGradient id="fl-outer" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#fde047" />
        <stop offset="45%" stopColor="#f97316" />
        <stop offset="100%" stopColor="#dc2626" />
      </linearGradient>
      <linearGradient id="fl-inner" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#fefce8" />
        <stop offset="100%" stopColor="#fbbf24" />
      </linearGradient>
    </defs>
    <path d="M33 6 C35 16 48 22 48 37 C48 48 40 57 32 57 C22 57 15 48 15 37 C15 28 21 21 26 16 C25 22 28 26 30 24 C29 17 30 11 33 6 Z" fill="url(#fl-outer)" />
    <path d="M32 28 C37 33 40 38 40 43 C40 49 36.5 53 32 53 C27.5 53 24 49 24 43 C24 38 27 34 32 28 Z" fill="url(#fl-inner)" />
  </svg>
);

/**
 * 3D rotating wheel emblem SVG replacing slot machine emoji.
 */
export const SpinWheelEmblemSvg = ({ size = 40, animated = true, className = '' }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 64 64"
    className={`${animated ? 'gami-spin-slow' : ''} shrink-0 ${className}`}
    style={{ filter: 'drop-shadow(0 5px 10px rgba(139,92,246,0.48))' }}
    aria-label="Spin Wheel"
  >
    <circle cx="32" cy="32" r="27" fill="#1e1b4b" stroke="#fbbf24" strokeWidth="3" />
    <path d="M32 32 L32 8 A24 24 0 0 1 56 32 Z" fill="#8b5cf6" />
    <path d="M32 32 L56 32 A24 24 0 0 1 32 56 Z" fill="#3b82f6" />
    <path d="M32 32 L32 56 A24 24 0 0 1 8 32 Z" fill="#f59e0b" />
    <path d="M32 32 L8 32 A24 24 0 0 1 32 8 Z" fill="#ec4899" />
    <circle cx="32" cy="32" r="8" fill="#0f172a" stroke="#fef08a" strokeWidth="2.5" />
    <circle cx="32" cy="32" r="3" fill="#fde047" />
  </svg>
);

/**
 * Crisp 3D badge for daily login / attendance / targets.
 */
export const Calendar3DSvg = ({ size = 38, className = '' }) => (
  <svg width={size} height={size} viewBox="0 0 64 64" className={`gami-float-3d shrink-0 ${className}`} style={{ filter: 'drop-shadow(0 5px 10px rgba(59,130,246,0.35))' }}>
    <rect x="10" y="14" width="44" height="40" rx="8" fill="#ffffff" stroke="#cbd5e1" strokeWidth="2" />
    <path d="M10 22 C10 17.6 13.6 14 18 14 H46 C50.4 14 54 17.6 54 22 V27 H10 Z" fill="#6366f1" />
    <rect x="20" y="9" width="5" height="10" rx="2.5" fill="#e2e8f0" stroke="#6366f1" strokeWidth="1.5" />
    <rect x="39" y="9" width="5" height="10" rx="2.5" fill="#e2e8f0" stroke="#6366f1" strokeWidth="1.5" />
    <circle cx="24" cy="37" r="3.2" fill="#818cf8" />
    <circle cx="32" cy="37" r="3.2" fill="#10b981" />
    <circle cx="40" cy="37" r="3.2" fill="#818cf8" />
    <circle cx="24" cy="45" r="3.2" fill="#cbd5e1" />
    <circle cx="32" cy="45" r="3.2" fill="#cbd5e1" />
  </svg>
);

export const Clock3DSvg = ({ size = 38, className = '' }) => (
  <svg width={size} height={size} viewBox="0 0 64 64" className={`gami-float-3d shrink-0 ${className}`} style={{ filter: 'drop-shadow(0 5px 10px rgba(16,185,129,0.4))' }}>
    <circle cx="32" cy="33" r="24" fill="#0f766e" />
    <circle cx="32" cy="31" r="23" fill="#ecfdf5" stroke="#10b981" strokeWidth="3.5" />
    <path d="M32 17 V31 L42 36" fill="none" stroke="#059669" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="32" cy="31" r="3" fill="#047857" />
  </svg>
);

export const XpBoltSvg = ({ size = 14, className = '' }) => (
  <Zap size={size} className={`inline-block shrink-0 text-violet-500 fill-violet-500/30 ${className}`} />
);

const RARITY_MEDAL_STYLES = {
  Common:    { outer: 'from-slate-200 to-slate-400', inner: 'bg-slate-800', icon: 'text-slate-200', ring: 'ring-slate-300/60' },
  Rare:      { outer: 'from-sky-300 to-blue-600', inner: 'bg-blue-950', icon: 'text-sky-300', ring: 'ring-sky-400/70' },
  Epic:      { outer: 'from-violet-300 to-purple-700', inner: 'bg-purple-950', icon: 'text-violet-200', ring: 'ring-purple-400/80' },
  Legendary: { outer: 'from-yellow-200 via-amber-400 to-orange-600', inner: 'bg-amber-950', icon: 'text-yellow-300', ring: 'ring-amber-400/90' },
  Mythic:    { outer: 'from-fuchsia-300 via-rose-400 to-indigo-600', inner: 'bg-slate-950', icon: 'text-fuchsia-200', ring: 'ring-fuchsia-400/90' }
};

const pickAchievementIcon = (iconKey = '', category = '', name = '') => {
  const key = String(iconKey || name || '').toLowerCase();
  if (key.includes('secret_locked')) return HelpCircle;
  if (key.includes('secret')) return KeyRound;
  if (key.includes('login_first')) return Star;
  if (key.includes('login')) return Calendar;
  if (key.includes('puzzle')) return Puzzle;
  if (key.includes('century') || key.includes('code_warrior')) return Sword;
  if (key.includes('titan')) return Shield;
  if (key.includes('code_first')) return Lightbulb;
  if (key.includes('streak_rookie') || key.includes('legend')) return Flame;
  if (key.includes('streak_master_100')) return Code2;
  if (key.includes('streak')) return Zap;
  if (key.includes('att_7')) return Clock;
  if (key.includes('att_30')) return ClipboardCheck;
  if (key.includes('wealth_10000') || key.includes('treasure')) return Gem;
  if (key.includes('wealth')) return Wallet;
  if (key.includes('level')) return Sparkles;
  if (key.includes('shop')) return ShoppingBag;
  if (key.includes('mentor')) return Users;
  if (key.includes('league_diamond')) return Gem;
  if (key.includes('league_legend')) return Crown;
  if (key.includes('league')) return Medal;
  if (category === 'coding') return Code2;
  if (category === 'attendance') return Calendar;
  if (category === 'wealth') return Wallet;
  if (category === 'streak') return Flame;
  if (category === 'league') return Trophy;
  return Award;
};

const renderAchievementGlyph = (iconKey, category, name, size, className) => {
  const Icon = iconKey === 'secret_locked' ? HelpCircle : pickAchievementIcon(iconKey, category, name);
  return <Icon size={size} className={className} />;
};

/**
 * 3D circular medallion achievement icon (zero emojis).
 */
export const AchievementBadgeSvg = ({ iconKey = '', category = '', name = '', rarity = 'Common', unlocked = false, size = 48 }) => {
  const glyphSize = Math.round(size * 0.46);
  if (!unlocked) {
    return (
      <div
        className="mx-auto rounded-2xl bg-slate-200/70 dark:bg-slate-800/80 border border-slate-300/60 dark:border-slate-700 flex items-center justify-center relative"
        style={{ width: size, height: size }}
      >
        {renderAchievementGlyph(iconKey, category, name, glyphSize, 'text-slate-400 dark:text-slate-500')}
        <Lock size={11} className="absolute -bottom-1 -right-1 text-slate-500 bg-white dark:bg-slate-900 rounded-full p-0.5" />
      </div>
    );
  }
  const st = RARITY_MEDAL_STYLES[rarity] || RARITY_MEDAL_STYLES.Common;
  return (
    <div
      className={`mx-auto rounded-2xl bg-gradient-to-br ${st.outer} p-[2.5px] ring-2 ${st.ring} shadow-lg gami-card-float`}
      style={{ width: size, height: size }}
    >
      <div className={`w-full h-full rounded-[13px] ${st.inner} flex items-center justify-center relative overflow-hidden`}>
        <div className="absolute inset-0 bg-gradient-to-tr from-transparent via-white/15 to-white/30 pointer-events-none" />
        {renderAchievementGlyph(iconKey, category, name, glyphSize, `${st.icon} relative z-10`)}
      </div>
    </div>
  );
};

export const QuestIconBadge = ({ questKey = '', size = 36 }) => {
  const meta = {
    daily_attendance: { Icon: CheckCircle2, bg: 'from-emerald-400 to-teal-600' },
    daily_task:       { Icon: ClipboardCheck, bg: 'from-indigo-400 to-blue-600' },
    daily_leetcode:   { Icon: Code2, bg: 'from-amber-400 to-orange-600' },
    daily_spin:       { Icon: Ticket, bg: 'from-pink-400 to-rose-600' },
    daily_quiz:       { Icon: BookOpen, bg: 'from-violet-400 to-purple-600' },
    daily_combo:      { Icon: Crown, bg: 'from-yellow-300 via-amber-400 to-orange-500' }
  }[questKey] || { Icon: Target, bg: 'from-indigo-400 to-violet-600' };
  const Icon = meta.Icon;
  return (
    <div
      className={`rounded-xl bg-gradient-to-br ${meta.bg} flex items-center justify-center text-white shadow-md shrink-0`}
      style={{ width: size, height: size }}
    >
      <Icon size={Math.round(size * 0.5)} />
    </div>
  );
};

export const EffectSvgIcon = ({ effectKey = '', size = 22, className = '' }) => {
  const map = {
    sparkles: Sparkles,
    'fire-aura': Flame,
    'lightning-aura': Zap,
    'galaxy-aura': Compass,
    heartbeat: Sparkles,
    snowstorm: Star,
    'cyber-grid': Layers,
    'warrior-flame': Flame,
    'legend-crown-aura': Crown,
    'perfect-attendance-aura': Shield,
    'cherry-blossom': Sparkles,
    'aurora-veil': Sparkles,
    'blood-moon': Star,
    'super-saiyan': Zap,
    'domain-expansion': Layers
  };
  const Icon = map[effectKey] || Sparkles;
  return <Icon size={size} className={className} />;
};
