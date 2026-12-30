// Voice & Web Audio SFX announcer for live Classroom Broadcast Timer
// Milestones: 5m, 4m, 3m, 2m, 1m, 30s, 10s, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0 (Stop)

export const TIMER_MILESTONES = [
  { sec: 300, label: 'LAST 5 MIN', speech: 'Last 5 minutes', sfx: 'chime' },
  { sec: 240, label: 'LAST 4 MIN', speech: 'Last 4 minutes', sfx: 'chime' },
  { sec: 180, label: 'LAST 3 MIN', speech: 'Last 3 minutes', sfx: 'chime' },
  { sec: 120, label: 'LAST 2 MIN', speech: 'Last 2 minutes', sfx: 'chime' },
  { sec: 60,  label: 'LAST 1 MIN', speech: 'Last 1 minute', sfx: 'warn' },
  { sec: 30,  label: '30 SEC LEFT', speech: 'Last 30 seconds', sfx: 'doubleBeep' },
  { sec: 10,  label: '10 SEC LEFT', speech: '10 seconds', sfx: 'urgentBeep' },
  { sec: 9,   label: '9', speech: '9', sfx: 'tick', fast: true },
  { sec: 8,   label: '8', speech: '8', sfx: 'tick', fast: true },
  { sec: 7,   label: '7', speech: '7', sfx: 'tick', fast: true },
  { sec: 6,   label: '6', speech: '6', sfx: 'tick', fast: true },
  { sec: 5,   label: '5', speech: '5', sfx: 'urgentTick', fast: true },
  { sec: 4,   label: '4', speech: '4', sfx: 'urgentTick', fast: true },
  { sec: 3,   label: '3', speech: '3', sfx: 'urgentTick', fast: true },
  { sec: 2,   label: '2', speech: '2', sfx: 'urgentTick', fast: true },
  { sec: 1,   label: '1', speech: '1', sfx: 'urgentTick', fast: true },
  { sec: 0,   label: 'TIME UP!', speech: 'Time up!', sfx: 'stopAlarm' }
];

export const TIMER_START_EVENT = {
  sec: -1,
  label: 'SaRu Timer Started',
  speech: 'Saru Timer Started',
  sfx: 'startChime'
};

let sharedAudioCtx = null;
let cachedVoices = [];

const refreshVoices = () => {
  try {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
    const list = window.speechSynthesis.getVoices() || [];
    if (list.length > 0) cachedVoices = list;
    return cachedVoices;
  } catch {
    return [];
  }
};

if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  refreshVoices();
  try {
    window.speechSynthesis.addEventListener('voiceschanged', refreshVoices);
  } catch {
    window.speechSynthesis.onvoiceschanged = refreshVoices;
  }
}

const pickSmoothFemaleVoice = () => {
  const voices = refreshVoices();
  if (!voices.length) return null;

  const isExcludedMaleOrNovelty = (name = '') =>
    /\b(male|david|mark|george|daniel|alex|fred|rishi|thomas|oliver|ryan|guy|eric|christopher|andrew|brian|roger|albert|bahh|bells|boing|bubbles|cellos|deranged|good news|bad news|hysterical|jester|organ|pipe organ|superstar|trinoids|whisper|wobble|zarvox|ralph|bruce|junior|reed|eddy|grandpa|rocko|sandy|shelley)\b/i.test(name);

  const enVoices = voices.filter((v) => /^en/i.test(v.lang) && !isExcludedMaleOrNovelty(v.name));
  const pool = enVoices.length ? enVoices : voices.filter((v) => !isExcludedMaleOrNovelty(v.name));

  // Tier 1: Ultra-smooth Natural / Neural / Google female voices
  const tier1 = [
    /aria.*online|aria.*natural/i,
    /jenny.*online|jenny.*natural/i,
    /sonia.*online|sonia.*natural/i,
    /neerja.*online|neerja.*natural/i,
    /google uk english female/i,
    /google us english/i,
    /ava.*(premium|enhanced)/i,
    /zoe.*(premium|enhanced)/i,
    /samantha.*(premium|enhanced)/i,
    /serena.*(premium|enhanced)/i,
    /allison.*(premium|enhanced)/i
  ];
  for (const rx of tier1) {
    const match = pool.find((v) => rx.test(v.name));
    if (match) return match;
  }

  // Tier 2: Crisp built-in macOS / Windows / Android female voices
  const tier2 = [
    /\b(samantha|ava|zoe|karen|moira|tessa|veena|serena|allison|susan|zira|heera|neerja|sonia|libby|natasha|clara|aria|jenny|female|woman)\b/i
  ];
  for (const rx of tier2) {
    const match = pool.find((v) => rx.test(v.name));
    if (match) return match;
  }

  return pool[0] || voices[0] || null;
};

const getAudioCtx = () => {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
};

export const unlockTimerAudio = () => {
  try {
    const ctx = getAudioCtx();
    if (!ctx) return false;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx.state === 'running';
  } catch {
    return false;
  }
};

export const isTimerAudioBlocked = () => {
  try {
    return sharedAudioCtx ? sharedAudioCtx.state === 'suspended' : false;
  } catch {
    return false;
  }
};

const playTone = (ctx, freq, startOffset, duration, volume = 0.2, type = 'sine', endFreq = null) => {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  const t0 = ctx.currentTime + startOffset;
  osc.frequency.setValueAtTime(freq, t0);
  if (endFreq) {
    osc.frequency.exponentialRampToValueAtTime(endFreq, t0 + duration);
  }
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.linearRampToValueAtTime(volume, t0 + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + duration + 0.02);
};

export const playTimerSfx = (sfxType = 'chime') => {
  try {
    const ctx = getAudioCtx();
    if (!ctx) return;

    switch (sfxType) {
      case 'startChime':
        // Warm ascending welcome chord for "SaRu Timer Started"
        playTone(ctx, 523.25, 0, 0.28, 0.18, 'sine');
        playTone(ctx, 659.25, 0.12, 0.30, 0.20, 'sine');
        playTone(ctx, 783.99, 0.24, 0.42, 0.22, 'sine');
        playTone(ctx, 1046.5, 0.36, 0.55, 0.20, 'sine');
        break;
      case 'chime':
        // Warm two-tone notification bell
        playTone(ctx, 659.25, 0, 0.24, 0.22, 'sine');
        playTone(ctx, 880, 0.14, 0.36, 0.24, 'sine');
        break;
      case 'warn':
        // Distinct 1-minute three-note alert
        playTone(ctx, 587.33, 0, 0.16, 0.22, 'triangle');
        playTone(ctx, 783.99, 0.14, 0.16, 0.24, 'triangle');
        playTone(ctx, 1046.5, 0.28, 0.34, 0.25, 'sine');
        break;
      case 'doubleBeep':
        // 30-second double beep
        playTone(ctx, 987.77, 0, 0.12, 0.24, 'triangle');
        playTone(ctx, 987.77, 0.16, 0.16, 0.24, 'triangle');
        break;
      case 'urgentBeep':
        // 10-second rising ping
        playTone(ctx, 784, 0, 0.12, 0.25, 'triangle');
        playTone(ctx, 1174.66, 0.12, 0.24, 0.26, 'sine');
        break;
      case 'tick':
        // Crisp clock tick for 9..6
        playTone(ctx, 880, 0, 0.08, 0.16, 'triangle');
        break;
      case 'urgentTick':
        // Higher urgent tick for 5..1
        playTone(ctx, 1174.66, 0, 0.11, 0.22, 'triangle', 1318.5);
        break;
      case 'stopAlarm':
        // Dramatic finish alarm / chime
        playTone(ctx, 523.25, 0, 0.22, 0.28, 'sawtooth');
        playTone(ctx, 783.99, 0.02, 0.24, 0.22, 'triangle');
        playTone(ctx, 1046.5, 0.22, 0.26, 0.28, 'triangle');
        playTone(ctx, 1046.5, 0.50, 0.26, 0.28, 'triangle');
        playTone(ctx, 1318.5, 0.78, 0.65, 0.30, 'sine');
        break;
      default:
        playTone(ctx, 880, 0, 0.2, 0.2, 'sine');
    }
  } catch {}
};

export const speakTimerText = (text, { fast = false } = {}) => {
  try {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const synth = window.speechSynthesis;
    if (synth.speaking || synth.pending) {
      synth.cancel();
    }
    const utter = new SpeechSynthesisUtterance(String(text));
    const voice = pickSmoothFemaleVoice();
    if (voice) {
      utter.voice = voice;
      utter.lang = voice.lang || 'en-US';
    } else {
      utter.lang = 'en-US';
    }
    // Smooth, warm, natural female cadence; snappier for 9..1 so digits never clip each other
    utter.rate = fast ? 1.18 : 0.94;
    utter.pitch = /time up|stop/i.test(text) ? 1.08 : 1.06;
    utter.volume = 1.0;

    synth.speak(utter);
  } catch {}
};

export const announceTimerMilestone = (milestone, { voiceEnabled = true, soundEnabled = true } = {}) => {
  if (!milestone) return;
  try { window.dispatchEvent(new Event('ssms-focus-safe-pulse')); } catch {}
  if (soundEnabled) {
    playTimerSfx(milestone.sfx);
  }
  if (voiceEnabled) {
    // Let chime open gently before the smooth female voice speaks; zero lag on rapid 9..1 countdown
    const delayMs = milestone.fast
      ? 0
      : milestone.sfx === 'startChime'
        ? 320
        : milestone.sfx === 'stopAlarm'
          ? 80
          : 180;
    setTimeout(() => {
      speakTimerText(milestone.speech, { fast: Boolean(milestone.fast) });
    }, delayMs);
  }
};

export const formatTimerClock = (ms) => {
  const totalSec = Math.max(0, Math.ceil(Number(ms || 0) / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
};
