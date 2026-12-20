/**
 * Declarative atmosphere, greeting, particle style & 3D model registry for all 28 SRMS Festival Themes.
 */

const BASE_DEFAULT = {
  cornerModel: 'diya',
  flyerModel: 'lantern',
  particleDir: 'fall',
  particleStyle: 'sparks',
  ornamentSet: 'classic',
  greeting: 'Festival Celebration',
  bulbColors: ['#facc15', '#a855f7', '#f43f5e', '#38bdf8', '#fbbf24', '#10b981'],
  cursorColors: ['#ffffff', '#fef08a', '#e9d5ff', '#f59e0b'],
  primary: '#9333ea',
  accent: '#facc15'
};

export const FESTIVAL_ATMOSPHERE_MAP = {
  // January
  'new-year-s-spark': {
    cornerModel: 'sparkler', flyerModel: 'star', particleDir: 'fall', particleStyle: 'confetti', ornamentSet: 'classic',
    greeting: 'Happy New Year',
    bulbColors: ['#6366f1', '#facc15', '#ffffff', '#38bdf8', '#fbbf24', '#a855f7'],
    cursorColors: ['#fef08a', '#ffffff', '#818cf8', '#facc15'],
    primary: '#6366f1', accent: '#facc15'
  },
  'lohri-bonfire-glow': {
    cornerModel: 'bonfire', flyerModel: 'lantern', particleDir: 'rise', particleStyle: 'sparks', ornamentSet: 'harvest',
    greeting: 'Happy Lohri',
    bulbColors: ['#f97316', '#facc15', '#ef4444', '#fbbf24', '#fb923c', '#fde047'],
    cursorColors: ['#fef08a', '#fb923c', '#ef4444', '#ffffff'],
    primary: '#ea580c', accent: '#fbbf24'
  },
  'makar-sankranti-kite': {
    cornerModel: 'kite', flyerModel: 'kite', particleDir: 'fall', particleStyle: 'confetti', ornamentSet: 'harvest',
    greeting: 'Happy Makar Sankranti',
    bulbColors: ['#0284c7', '#f59e0b', '#ef4444', '#10b981', '#facc15', '#38bdf8'],
    cursorColors: ['#38bdf8', '#fde047', '#ffffff', '#fb923c'],
    primary: '#0284c7', accent: '#f59e0b'
  },
  'pongal-harvest-gold': {
    cornerModel: 'pot', flyerModel: 'sun', particleDir: 'rise', particleStyle: 'confetti', ornamentSet: 'harvest',
    greeting: 'Happy Pongal',
    bulbColors: ['#d97706', '#10b981', '#facc15', '#f59e0b', '#34d399', '#fef08a'],
    cursorColors: ['#fef08a', '#34d399', '#f59e0b', '#ffffff'],
    primary: '#d97706', accent: '#10b981'
  },
  'republic-tricolor-pride': {
    cornerModel: 'chakra', flyerModel: 'dove', particleDir: 'fall', particleStyle: 'confetti', ornamentSet: 'tricolor',
    greeting: 'Happy Republic Day',
    bulbColors: ['#f97316', '#ffffff', '#16a34a', '#38bdf8', '#fb923c', '#22c55e'],
    cursorColors: ['#fb923c', '#ffffff', '#22c55e', '#60a5fa'],
    primary: '#f97316', accent: '#16a34a'
  },

  // February
  'vasant-panchami-gold': {
    cornerModel: 'lotus', flyerModel: 'dove', particleDir: 'fall', particleStyle: 'petals', ornamentSet: 'spring',
    greeting: 'Happy Vasant Panchami',
    bulbColors: ['#eab308', '#fef08a', '#ffffff', '#facc15', '#fde047', '#f59e0b'],
    cursorColors: ['#fef08a', '#ffffff', '#eab308', '#fde68a'],
    primary: '#eab308', accent: '#fef08a'
  },

  // March
  'maha-shivaratri-cosmic': {
    cornerModel: 'moon', flyerModel: 'moon', particleDir: 'rise', particleStyle: 'celestial', ornamentSet: 'moon',
    greeting: 'Har Har Mahadev',
    bulbColors: ['#4f46e5', '#38bdf8', '#a855f7', '#e0f2fe', '#818cf8', '#22d3ee'],
    cursorColors: ['#38bdf8', '#c4b5fd', '#ffffff', '#818cf8'],
    primary: '#4f46e5', accent: '#38bdf8'
  },
  'eid-ul-fitr-crescent': {
    cornerModel: 'lantern', flyerModel: 'moon', particleDir: 'fall', particleStyle: 'celestial', ornamentSet: 'eid',
    greeting: 'Eid Mubarak',
    bulbColors: ['#059669', '#fbbf24', '#34d399', '#fef08a', '#10b981', '#f59e0b'],
    cursorColors: ['#34d399', '#fef08a', '#ffffff', '#fbbf24'],
    primary: '#059669', accent: '#fbbf24'
  },
  'holi-color-splash': {
    cornerModel: 'colorbowls', flyerModel: 'star', particleDir: 'fall', particleStyle: 'gulal', ornamentSet: 'holi',
    greeting: 'Happy Holi',
    bulbColors: ['#ec4899', '#22d3ee', '#facc15', '#a855f7', '#10b981', '#f97316'],
    cursorColors: ['#ec4899', '#22d3ee', '#facc15', '#a855f7', '#4ade80'],
    primary: '#ec4899', accent: '#22d3ee'
  },
  'good-friday-grace': {
    cornerModel: 'diya', flyerModel: 'dove', particleDir: 'fall', particleStyle: 'celestial', ornamentSet: 'moon',
    greeting: 'Blessed Good Friday',
    bulbColors: ['#6d28d9', '#cbd5e1', '#ffffff', '#a78bfa', '#e2e8f0', '#94a3b8'],
    cursorColors: ['#e2e8f0', '#c4b5fd', '#ffffff', '#cbd5e1'],
    primary: '#6d28d9', accent: '#cbd5e1'
  },
  'easter-spring-bloom': {
    cornerModel: 'egg', flyerModel: 'dove', particleDir: 'fall', particleStyle: 'petals', ornamentSet: 'spring',
    greeting: 'Happy Easter',
    bulbColors: ['#14b8a6', '#f472b6', '#fde047', '#38bdf8', '#a78bfa', '#ffffff'],
    cursorColors: ['#f472b6', '#5eead4', '#fef08a', '#ffffff'],
    primary: '#14b8a6', accent: '#f472b6'
  },

  // April
  'chaitra-navratri-royal': {
    cornerModel: 'pot', flyerModel: 'bell', particleDir: 'fall', particleStyle: 'petals', ornamentSet: 'diwali',
    greeting: 'Shubh Navratri',
    bulbColors: ['#e11d48', '#f59e0b', '#facc15', '#fb7185', '#fde047', '#f97316'],
    cursorColors: ['#fb7185', '#fde047', '#ffffff', '#f59e0b'],
    primary: '#e11d48', accent: '#f59e0b'
  },
  'baisakhi-golden-field': {
    cornerModel: 'pot', flyerModel: 'sun', particleDir: 'rise', particleStyle: 'confetti', ornamentSet: 'harvest',
    greeting: 'Happy Baisakhi',
    bulbColors: ['#ca8a04', '#2563eb', '#facc15', '#60a5fa', '#fef08a', '#f59e0b'],
    cursorColors: ['#fef08a', '#60a5fa', '#facc15', '#ffffff'],
    primary: '#ca8a04', accent: '#2563eb'
  },
  'ram-navami-saffron': {
    cornerModel: 'diya', flyerModel: 'arrow', particleDir: 'fall', particleStyle: 'petals', ornamentSet: 'diwali',
    greeting: 'Happy Ram Navami',
    bulbColors: ['#ea580c', '#fde047', '#f59e0b', '#fb923c', '#facc15', '#ffffff'],
    cursorColors: ['#fde047', '#fb923c', '#ffffff', '#f59e0b'],
    primary: '#ea580c', accent: '#fde047'
  },
  'mahavir-jayanti-peace': {
    cornerModel: 'lotus', flyerModel: 'star', particleDir: 'fall', particleStyle: 'petals', ornamentSet: 'spring',
    greeting: 'Happy Mahavir Jayanti',
    bulbColors: ['#0d9488', '#fef08a', '#5eead4', '#facc15', '#ffffff', '#14b8a6'],
    cursorColors: ['#fef08a', '#5eead4', '#ffffff', '#fde68a'],
    primary: '#0d9488', accent: '#fef08a'
  },

  // May
  'buddha-purnima-serenity': {
    cornerModel: 'lotus', flyerModel: 'moon', particleDir: 'fall', particleStyle: 'petals', ornamentSet: 'spring',
    greeting: 'Happy Buddha Purnima',
    bulbColors: ['#d97706', '#38bdf8', '#fde047', '#e0f2fe', '#f59e0b', '#ffffff'],
    cursorColors: ['#fde047', '#7dd3fc', '#ffffff', '#fbbf24'],
    primary: '#d97706', accent: '#38bdf8'
  },

  // July
  'rath-yatra-crimson': {
    cornerModel: 'chakra', flyerModel: 'lantern', particleDir: 'fall', particleStyle: 'sparks', ornamentSet: 'diwali',
    greeting: 'Happy Rath Yatra',
    bulbColors: ['#dc2626', '#facc15', '#f59e0b', '#ef4444', '#fef08a', '#fb923c'],
    cursorColors: ['#fef08a', '#f87171', '#facc15', '#ffffff'],
    primary: '#dc2626', accent: '#facc15'
  },
  'guru-purnima-aura': {
    cornerModel: 'moon', flyerModel: 'star', particleDir: 'rise', particleStyle: 'celestial', ornamentSet: 'moon',
    greeting: 'Happy Guru Purnima',
    bulbColors: ['#7c3aed', '#fbbf24', '#c4b5fd', '#fde047', '#a855f7', '#ffffff'],
    cursorColors: ['#c4b5fd', '#fde047', '#ffffff', '#a855f7'],
    primary: '#7c3aed', accent: '#fbbf24'
  },

  // August
  'independence-glory': {
    cornerModel: 'chakra', flyerModel: 'dove', particleDir: 'fall', particleStyle: 'confetti', ornamentSet: 'tricolor',
    greeting: 'Happy Independence Day',
    bulbColors: ['#16a34a', '#ffffff', '#f97316', '#22c55e', '#fb923c', '#38bdf8'],
    cursorColors: ['#4ade80', '#ffffff', '#fb923c', '#60a5fa'],
    primary: '#16a34a', accent: '#f97316'
  },
  'raksha-bandhan-silk': {
    cornerModel: 'sparkler', flyerModel: 'star', particleDir: 'fall', particleStyle: 'petals', ornamentSet: 'diwali',
    greeting: 'Happy Raksha Bandhan',
    bulbColors: ['#db2777', '#f59e0b', '#f472b6', '#fde047', '#ec4899', '#ffffff'],
    cursorColors: ['#f472b6', '#fde047', '#ffffff', '#f59e0b'],
    primary: '#db2777', accent: '#f59e0b'
  },
  'janmashtami-peacock': {
    cornerModel: 'peacock', flyerModel: 'star', particleDir: 'fall', particleStyle: 'celestial', ornamentSet: 'moon',
    greeting: 'Happy Janmashtami',
    bulbColors: ['#0284c7', '#a855f7', '#10b981', '#facc15', '#38bdf8', '#c084fc'],
    cursorColors: ['#38bdf8', '#c084fc', '#34d399', '#fef08a'],
    primary: '#0284c7', accent: '#a855f7'
  },

  // October
  'sharad-navratri-garba': {
    cornerModel: 'pot', flyerModel: 'lantern', particleDir: 'fall', particleStyle: 'gulal', ornamentSet: 'holi',
    greeting: 'Shubh Sharad Navratri',
    bulbColors: ['#c026d3', '#f59e0b', '#ec4899', '#fde047', '#a855f7', '#fb923c'],
    cursorColors: ['#e879f9', '#fde047', '#ffffff', '#f472b6'],
    primary: '#c026d3', accent: '#f59e0b'
  },
  'dussehra-victory-gold': {
    cornerModel: 'arrow', flyerModel: 'arrow', particleDir: 'rise', particleStyle: 'sparks', ornamentSet: 'diwali',
    greeting: 'Happy Dussehra',
    bulbColors: ['#b91c1c', '#f59e0b', '#facc15', '#ef4444', '#fde047', '#fb923c'],
    cursorColors: ['#fde047', '#f87171', '#f59e0b', '#ffffff'],
    primary: '#b91c1c', accent: '#f59e0b'
  },
  'karwa-chauth-moon': {
    cornerModel: 'diya', flyerModel: 'moon', particleDir: 'fall', particleStyle: 'celestial', ornamentSet: 'moon',
    greeting: 'Happy Karwa Chauth',
    bulbColors: ['#be123c', '#fde047', '#fb7185', '#f8fafc', '#f43f5e', '#facc15'],
    cursorColors: ['#fb7185', '#fef08a', '#ffffff', '#f1f5f9'],
    primary: '#be123c', accent: '#fde047'
  },
  'diwali-purple-gold': {
    cornerModel: 'diya', flyerModel: 'lantern', particleDir: 'rise', particleStyle: 'sparks', ornamentSet: 'diwali',
    greeting: 'Happy Diwali',
    bulbColors: ['#9333ea', '#facc15', '#c084fc', '#fbbf24', '#f59e0b', '#fde047'],
    cursorColors: ['#fde047', '#c084fc', '#ffffff', '#f59e0b'],
    primary: '#9333ea', accent: '#facc15'
  },

  // November
  'chhath-puja-sunrise': {
    cornerModel: 'diya', flyerModel: 'sun', particleDir: 'rise', particleStyle: 'sparks', ornamentSet: 'diwali',
    greeting: 'Happy Chhath Puja',
    bulbColors: ['#f59e0b', '#e11d48', '#facc15', '#fb923c', '#fb7185', '#fde047'],
    cursorColors: ['#fde047', '#fb923c', '#fb7185', '#ffffff'],
    primary: '#f59e0b', accent: '#e11d48'
  },
  'guru-nanak-radiant': {
    cornerModel: 'lantern', flyerModel: 'star', particleDir: 'rise', particleStyle: 'sparks', ornamentSet: 'eid',
    greeting: 'Gurpurab Mubarak',
    bulbColors: ['#0369a1', '#fbbf24', '#38bdf8', '#fde047', '#0ea5e9', '#f59e0b'],
    cursorColors: ['#fde047', '#38bdf8', '#ffffff', '#fbbf24'],
    primary: '#0369a1', accent: '#fbbf24'
  },

  // December
  'christmas-ruby-frost': {
    cornerModel: 'christmas-tree', flyerModel: 'santa-sleigh', particleDir: 'fall', particleStyle: 'snow', ornamentSet: 'christmas',
    greeting: 'Merry Christmas',
    bulbColors: ['#ef4444', '#10b981', '#facc15', '#f43f5e', '#38bdf8', '#fbbf24'],
    cursorColors: ['#ffffff', '#e0f2fe', '#fef08a', '#fecaca'],
    primary: '#dc2626', accent: '#10b981'
  }
};

export const resolveFestivalAtmosphere = (slug = '') => {
  const key = String(slug || '').trim().toLowerCase();
  if (!key) return null;
  if (FESTIVAL_ATMOSPHERE_MAP[key]) return { ...FESTIVAL_ATMOSPHERE_MAP[key], slug: key };
  if (key.includes('christmas') || key.includes('xmas')) {
    return { ...FESTIVAL_ATMOSPHERE_MAP['christmas-ruby-frost'], slug: key };
  }
  if (key.includes('diwali') || key.includes('deepavali')) {
    return { ...FESTIVAL_ATMOSPHERE_MAP['diwali-purple-gold'], slug: key };
  }
  if (key.includes('holi')) {
    return { ...FESTIVAL_ATMOSPHERE_MAP['holi-color-splash'], slug: key };
  }
  if (key.includes('eid')) {
    return { ...FESTIVAL_ATMOSPHERE_MAP['eid-ul-fitr-crescent'], slug: key };
  }
  if (key.includes('kite') || key.includes('sankranti')) {
    return { ...FESTIVAL_ATMOSPHERE_MAP['makar-sankranti-kite'], slug: key };
  }
  return { ...BASE_DEFAULT, slug: key };
};
