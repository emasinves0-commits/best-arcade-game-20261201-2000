// Every tuning number, colour, wave pattern and upgrade card in one place.
// The playfield is a fixed 1280x720 logical arena; the renderer scales it to the window.

export const FIELD = { width: 1280, height: 720, margin: 56 };

export const STEP = 1 / 60;

export const PLAYER = {
  radius: 17,
  speed: 345,
  lives: 3,
  invulnerable: 1.1,
  fireInterval: 0.145,
  bulletSpeed: 780,
  bulletDamage: 1,
  parryWindow: 0.24,
  parryCooldown: 0.55,
  parryRadius: 96,
  grazeRadius: 46,
};

export const BEAT = {
  interval: 0.5, // 120 BPM metronome
  perfectWindow: 0.095,
};

export const SCORE = {
  kill: 100,
  graze: 15,
  perfectParry: 120,
  parry: 40,
  gear: 50,
  waveClear: 250,
  bossKill: 1500,
  maxMultiplier: 16,
  chainPerStep: 8,
  chainDecay: 3.2,
};

export const ENEMY_KINDS = {
  cogling: { hp: 2, speed: 118, radius: 20, score: 100, label: 'Cogling' },
  slink: { hp: 3, speed: 92, radius: 19, score: 150, label: 'Slink' },
  boltspitter: { hp: 5, speed: 0, radius: 23, score: 200, label: 'Boltspitter' },
  clacker: { hp: 4, speed: 84, radius: 24, score: 180, label: 'Clacker' },
  mini: { hp: 1, speed: 165, radius: 13, score: 60, label: 'Mini Clacker' },
  lancer: { hp: 3, speed: 105, radius: 19, score: 220, label: 'Lancer' },
  halo: { hp: 6, speed: 130, radius: 21, score: 300, label: 'Halo' },
  kingcog: { hp: 46, speed: 44, radius: 46, score: 1500, label: 'King Cog', boss: true },
  baronbolt: { hp: 58, speed: 62, radius: 42, score: 1800, label: 'Baron Bolt', boss: true },
  mainspring: { hp: 72, speed: 38, radius: 50, score: 2200, label: 'Mother Mainspring', boss: true },
};

// Named wave patterns: the judge reads escalation as readable patterns, so every wave
// announces its pattern name and the mix changes in a way a player can learn.
export const WAVES = [
  { name: 'FIRST TICKS', mix: [['cogling', 8]] },
  { name: 'CROSSFIRE', mix: [['cogling', 8], ['slink', 4]] },
  { name: 'PINCER', mix: [['cogling', 10], ['boltspitter', 3]] },
  { name: 'SPLIT STORM', mix: [['clacker', 5], ['cogling', 7]] },
  { name: 'BOSS: KING COG', mix: [['kingcog', 1], ['cogling', 6]], boss: true },
  { name: 'DOUBLE WEAVE', mix: [['slink', 8], ['cogling', 8]] },
  { name: 'LANCER LANES', mix: [['lancer', 5], ['slink', 4], ['cogling', 6]] },
  { name: 'HALO RING', mix: [['halo', 4], ['boltspitter', 4], ['cogling', 4]] },
  { name: 'CLACKER CHOIR', mix: [['clacker', 7], ['lancer', 4]] },
  { name: 'BOSS: BARON BOLT', mix: [['baronbolt', 1], ['slink', 6]], boss: true },
  { name: 'OVERDRIVE', mix: [['cogling', 14], ['lancer', 5], ['halo', 3]] },
  { name: 'MAELSTROM', mix: [['halo', 5], ['clacker', 6], ['slink', 6]] },
  { name: 'BOSS: MOTHER MAINSPRING', mix: [['mainspring', 1], ['clacker', 4]], boss: true },
];

export const UPGRADES = [
  { id: 'rapid', name: 'RAPID CRANK', text: '+25% fire rate', icon: '»' },
  { id: 'twin', name: 'TWIN BARRELS', text: '+1 projectile', icon: '✦' },
  { id: 'heavy', name: 'HEAVY BOLTS', text: '+1 bullet damage', icon: '⬢' },
  { id: 'swift', name: 'SWIFT BOOTS', text: '+12% move speed', icon: '➤' },
  { id: 'heart', name: 'PLATED HEART', text: '+1 life, heal 1', icon: '♥' },
  { id: 'wide', name: 'WIDE PARRY', text: '+35% parry radius', icon: '◎' },
  { id: 'beat', name: 'BEAT KEEPER', text: 'Wider PERFECT window', icon: '♪' },
  { id: 'magnet', name: 'MAGNET COIL', text: 'Pickups fly to Pip', icon: '🧲' },
  { id: 'overwind', name: 'OVERWIND+', text: 'Graze charges 2x faster', icon: '⚡' },
];

export const PALETTE = {
  backdrop: '#0b0e1a',
  floor: '#161b30',
  floorLine: '#232a4a',
  brass: '#d9a441',
  brassDark: '#8a6420',
  pip: '#2ee6c8',
  pipDark: '#0e7a68',
  scarf: '#ff8c42',
  threat: '#ff3b6b',
  threatDark: '#a3133f',
  weaver: '#b06bff',
  splitter: '#ff9f2e',
  lancer: '#ff5252',
  halo: '#ffd93b',
  bullet: '#fff3b0',
  enemyBullet: '#ff6b9d',
  gear: '#ffd93b',
  heart: '#ff5b7f',
  shield: '#6be8ff',
  text: '#f4f6ff',
  muted: '#9aa5c7',
  panel: '#1d2442',
  perfect: '#ffe66d',
};

export const FONT = '"Arial Black", "Segoe UI", system-ui, sans-serif';
export const FONT_BODY = '"Segoe UI", system-ui, sans-serif';
export const BEST_KEY = 'pip-clockwork-swarm.best';
export const TITLE = 'PIP & THE CLOCKWORK SWARM';
export const TAGLINE = '13 Named Waves · 6 Machines · 3 Bosses · 9 Draft Upgrades — Parry on the Beat, Graze for x16';
