export const PET_EMOJIS = {
  Cat: '🐱',
  Dog: '🐶',
  Robot: '🤖',
  Panda: '🐼',
  Alien: '👾',
  Dragon: '🐲',
  Tiger: '🐯',
  Phoenix: '🦅',
  Owl: '🦉',
  'Owl Pet': '🦉',
  Chopper: '🦌',
  Groot: '🪴',
  Pochita: '🧡',
  ShadowWolf: '🐺',
  Kurama: '🦊',
  CyberUnicorn: '🦄'
};

export const BORDER_PREVIEW_CLASSES = {
  'bronze-glow': 'ring-2 ring-amber-700 shadow-lg shadow-amber-700/30',
  'silver-pulse': 'ring-2 ring-slate-300 animate-pulse shadow-lg shadow-slate-300/30',
  'gold-shimmer': 'ring-2 ring-yellow-400 shadow-lg shadow-yellow-400/40',
  'diamond-sparkle': 'ring-2 ring-cyan-400 shadow-lg shadow-cyan-400/50',
  'fire-ring': 'ring-2 ring-orange-500 animate-pulse shadow-lg shadow-orange-500/50',
  'galaxy-swirl': 'ring-2 ring-purple-500 shadow-lg shadow-purple-500/50',
  'lightning-arc': 'ring-2 ring-blue-400 animate-pulse shadow-lg shadow-blue-400/50',
  'rainbow-spin': 'ring-2 ring-pink-500 shadow-lg shadow-pink-500/40',
  'emerald-pulse': 'ring-2 ring-emerald-400 animate-pulse shadow-lg shadow-emerald-400/50',
  'ruby-fire': 'ring-2 ring-red-500 animate-pulse shadow-lg shadow-red-500/60',
  'nebula-cloud': 'ring-2 ring-indigo-400 shadow-lg shadow-indigo-500/60',
  'frozen-frost': 'ring-2 ring-cyan-300 animate-pulse shadow-lg shadow-cyan-300/60',
  'shadow-assassin': 'ring-4 ring-slate-900 dark:ring-purple-950 animate-pulse shadow-xl shadow-purple-900/70',
  'top-10-border': 'ring-2 ring-amber-300 shadow-lg shadow-amber-300/60',
  'placement-ready': 'ring-4 ring-emerald-500 animate-pulse shadow-lg shadow-emerald-500/50',
  'weekly-warrior-shield': 'ring-4 ring-emerald-400 shadow-lg shadow-emerald-400/50',
  'legend-league-crown': 'ring-4 ring-yellow-400 animate-pulse shadow-xl shadow-yellow-400/60',
  'solar-eclipse': 'ring-[3px] ring-amber-400 shadow-lg shadow-orange-500/55 animate-pulse',
  'prism-matrix': 'ring-[3px] ring-teal-400 shadow-lg shadow-cyan-500/55',
  'royal-lotus': 'ring-[3px] ring-rose-400 shadow-lg shadow-pink-500/55 animate-pulse',
  'phantom-flame': 'ring-4 ring-violet-500 shadow-xl shadow-fuchsia-500/60 animate-pulse',
  'void-obsidian': 'ring-4 ring-indigo-500 shadow-xl shadow-slate-900/75'
};

export const getBorderPreviewClass = (borderVal) =>
  BORDER_PREVIEW_CLASSES[borderVal] || 'ring-2 ring-slate-300 dark:ring-slate-600';

export const EFFECT_VISUALS = {
  sparkles: {
    ringClass: 'ring-2 ring-amber-400 shadow-[0_0_16px_rgba(251,191,36,0.45)] animate-pulse',
    gradient: 'from-amber-400 via-yellow-300 to-orange-400',
    icon: '✨'
  },
  'fire-aura': {
    ringClass: 'ring-2 ring-orange-500 shadow-[0_0_18px_rgba(249,115,22,0.55)] animate-pulse',
    gradient: 'from-orange-500 via-red-500 to-amber-400',
    icon: '🔥'
  },
  'lightning-aura': {
    ringClass: 'ring-2 ring-sky-400 shadow-[0_0_18px_rgba(56,189,248,0.55)] animate-pulse',
    gradient: 'from-sky-400 via-cyan-300 to-indigo-500',
    icon: '⚡'
  },
  'galaxy-aura': {
    ringClass: 'ring-2 ring-purple-500 shadow-[0_0_18px_rgba(168,85,247,0.55)] animate-pulse',
    gradient: 'from-indigo-500 via-purple-500 to-pink-500',
    icon: '🌌'
  },
  heartbeat: {
    ringClass: 'ring-2 ring-rose-500 shadow-[0_0_18px_rgba(244,63,94,0.55)] animate-pulse',
    gradient: 'from-rose-500 via-pink-500 to-red-400',
    icon: '💓'
  },
  snowstorm: {
    ringClass: 'ring-2 ring-cyan-300 shadow-[0_0_16px_rgba(103,232,249,0.5)] animate-pulse',
    gradient: 'from-cyan-300 via-sky-200 to-blue-400',
    icon: '❄️'
  },
  'cyber-grid': {
    ringClass: 'ring-2 ring-emerald-400 shadow-[0_0_18px_rgba(52,211,153,0.55)] animate-pulse',
    gradient: 'from-emerald-400 via-teal-400 to-cyan-500',
    icon: '💠'
  },
  'warrior-flame': {
    ringClass: 'ring-2 ring-emerald-500 shadow-[0_0_18px_rgba(16,185,129,0.55)] animate-pulse',
    gradient: 'from-emerald-500 via-lime-400 to-teal-500',
    icon: '🐉'
  },
  'legend-crown-aura': {
    ringClass: 'ring-2 ring-yellow-400 shadow-[0_0_20px_rgba(250,204,21,0.65)] animate-pulse',
    gradient: 'from-yellow-400 via-amber-400 to-orange-500',
    icon: '👑'
  },
  'perfect-attendance-aura': {
    ringClass: 'ring-2 ring-teal-400 shadow-[0_0_18px_rgba(45,212,191,0.55)] animate-pulse',
    gradient: 'from-teal-400 via-emerald-400 to-cyan-400',
    icon: '🛡️'
  },
  'cherry-blossom': {
    ringClass: 'ring-2 ring-pink-400 shadow-[0_0_18px_rgba(244,114,182,0.55)] animate-pulse',
    gradient: 'from-pink-400 via-rose-300 to-fuchsia-400',
    icon: '🌸'
  },
  'aurora-veil': {
    ringClass: 'ring-2 ring-teal-400 shadow-[0_0_20px_rgba(20,184,166,0.55)] animate-pulse',
    gradient: 'from-teal-400 via-cyan-400 to-violet-500',
    icon: '🌠'
  },
  'blood-moon': {
    ringClass: 'ring-2 ring-red-600 shadow-[0_0_20px_rgba(220,38,38,0.65)] animate-pulse',
    gradient: 'from-red-600 via-rose-600 to-purple-800',
    icon: '🌑'
  },
  'super-saiyan': {
    ringClass: 'ring-2 ring-yellow-300 shadow-[0_0_22px_rgba(253,224,71,0.75)] animate-pulse',
    gradient: 'from-yellow-300 via-amber-400 to-orange-500',
    icon: '⚡'
  },
  'domain-expansion': {
    ringClass: 'ring-2 ring-violet-500 shadow-[0_0_22px_rgba(139,92,246,0.7)] animate-pulse',
    gradient: 'from-indigo-600 via-violet-600 to-fuchsia-600',
    icon: '🌀'
  }
};

export const getEffectRingClass = (effectVal) => EFFECT_VISUALS[effectVal]?.ringClass || '';

export const TITLE_EFFECT_CLASSES = {
  'Hokage Coder': 'bg-gradient-to-r from-orange-500 to-amber-500 text-white shadow-sm shadow-orange-500/30 border-orange-300/60',
  'Pirate King': 'bg-gradient-to-r from-rose-600 to-amber-500 text-white shadow-sm shadow-rose-500/30 border-rose-300/60',
  'Ultra Instinct': 'bg-gradient-to-r from-slate-200 via-sky-200 to-indigo-200 text-slate-900 shadow-sm shadow-sky-400/40 border-sky-300 animate-pulse',
  'Shadow Monarch': 'bg-gradient-to-r from-indigo-900 via-purple-800 to-slate-900 text-fuchsia-200 shadow-sm shadow-purple-500/40 border-purple-400/60 animate-pulse',
  'Limitless Six Eyes': 'bg-gradient-to-r from-cyan-500 via-sky-500 to-indigo-600 text-white shadow-sm shadow-cyan-400/50 border-cyan-200/70',
  'Grandmaster Architect': 'bg-gradient-to-r from-amber-500 via-yellow-500 to-orange-600 text-white shadow-sm shadow-amber-500/40 border-yellow-200/70',
  'Coding Titan': 'bg-gradient-to-r from-red-600 to-amber-600 text-white shadow-sm border-amber-300/60',
  'Attendance Sovereign': 'bg-gradient-to-r from-teal-500 to-emerald-600 text-white shadow-sm border-teal-200/60',
  'Legend': 'bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white shadow-sm border-fuchsia-300/60',
  'System Architect': 'bg-gradient-to-r from-indigo-600 to-blue-600 text-white shadow-sm border-blue-300/60',
  'Quiz Master': 'bg-gradient-to-r from-emerald-500 to-cyan-600 text-white shadow-sm border-cyan-300/60'
};

export const getTitleEffectClass = (title) =>
  TITLE_EFFECT_CLASSES[title] || 'bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 border-amber-300/60 dark:border-amber-700/50';
