// The game's rules and state, with no drawing and no browser in it: Pip the brass fox,
// ten machine kinds and three bosses across three tower floors, twin-stick shooting,
// beat-timed parries that forge orbiting gears, graze scoring, 16 named waves and
// the between-wave upgrade draft. step() advances one fixed step and returns what
// happened as bit flags so the caller can play sound and announce.

import { BEAT, ENEMY_KINDS, FIELD, FLOORS, floorForWave, PLAYER, SCORE, UPGRADES, WAVES } from './config.js';
import { pick, range } from './random.js';

export const EVENT_SHOOT = 1;
export const EVENT_PARRY = 2;
export const EVENT_PERFECT = 4;
export const EVENT_GRAZE = 8;
export const EVENT_KILL = 16;
export const EVENT_HIT = 32;
export const EVENT_OVER = 64;
export const EVENT_BEAT = 128;
export const EVENT_PICKUP = 256;
export const EVENT_WAVE_CLEAR = 512;
export const EVENT_DRAFT_PICK = 1024;

const ARENA = {
  left: FIELD.margin,
  right: FIELD.width - FIELD.margin,
  top: FIELD.margin + 34,
  bottom: FIELD.height - FIELD.margin,
};

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function createWorld(random) {
  const player = {
    x: FIELD.width / 2,
    y: FIELD.height / 2 + 60,
    vx: 0,
    vy: 0,
    kx: 0,
    ky: 0,
    angle: -Math.PI / 2,
    radius: PLAYER.radius,
    invulnerable: 0,
    parryT: 0,
    parryCd: 0,
    parryPerfect: false,
    parryForged: false,
    fireCd: 0,
    shield: false,
    walkCycle: 0,
  };

  const state = {
    player,
    enemies: [],
    bullets: [],
    ebullets: [],
    pickups: [],
    particles: [],
    floaters: [],
    score: 0,
    lives: PLAYER.lives,
    maxLives: PLAYER.lives,
    wave: 1,
    waveName: WAVES[0].name,
    floor: 0,
    secondWindUsed: false,
    phase: 'play', // 'play' | 'draft'
    bannerT: 0,
    bannerText: '',
    chain: 0,
    chainT: 0,
    multiplier: 1,
    overwind: 0,
    orbitGears: 0,
    orbitAngle: 0,
    orbitPeak: 0,
    shells: [],
    beatT: 0,
    beatCount: 0,
    elapsed: 0,
    kills: 0,
    grazes: 0,
    parries: 0,
    perfects: 0,
    lastHitCause: '',
    shake: 0,
    flashT: 0,
    nearest: null,
    boss: null,
    draftChoices: [],
    spawnQueue: [],
    spawnT: 0,
    upgrades: {},
    waveKills: 0,
    waveTotal: 0,
  };

  function upgradeCount(id) {
    return state.upgrades[id] || 0;
  }

  function fireInterval() {
    return PLAYER.fireInterval * 0.8 ** upgradeCount('rapid');
  }

  function parryRadius() {
    return PLAYER.parryRadius * 1.35 ** upgradeCount('wide');
  }

  function perfectWindow() {
    return BEAT.perfectWindow + 0.035 * upgradeCount('beat');
  }

  function addScore(base, x, y, label) {
    const points = Math.round(base * state.multiplier);
    state.score += points;
    if (label) addFloater(x, y, `${label} +${points}`, '#ffe66d', 19);
    return points;
  }

  function bumpChain(amount) {
    state.chain += amount;
    state.chainT = SCORE.chainDecay;
    state.multiplier = Math.min(SCORE.maxMultiplier, 1 + Math.floor(state.chain / SCORE.chainPerStep));
  }

  function addFloater(x, y, text, color, size) {
    // Stagger floaters that would land on top of each other: score text must stay
    // readable one line at a time, never a stack of overlapping words.
    let fy = y;
    for (const other of state.floaters) {
      if (Math.abs(other.x - x) < 200 && Math.abs(other.y - fy) < 38) fy = other.y - 38;
    }
    state.floaters.push({ x, y: fy, text, color, size: size || 17, t: 0, life: 0.95 });
    if (state.floaters.length > 14) state.floaters.shift();
  }

  function burst(x, y, color, count, speed) {
    for (let i = 0; i < count; i += 1) {
      const angle = random() * Math.PI * 2;
      const velocity = speed * (0.3 + random() * 0.7);
      state.particles.push({
        x,
        y,
        vx: Math.cos(angle) * velocity,
        vy: Math.sin(angle) * velocity,
        t: 0,
        life: 0.35 + random() * 0.4,
        color,
        size: 2 + random() * 3.5,
      });
    }
    if (state.particles.length > 320) state.particles.splice(0, state.particles.length - 320);
  }

  function spawnPoint() {
    const side = Math.floor(random() * 4);
    if (side === 0) return { x: range(random, ARENA.left, ARENA.right), y: ARENA.top + 6 };
    if (side === 1) return { x: range(random, ARENA.left, ARENA.right), y: ARENA.bottom - 6 };
    if (side === 2) return { x: ARENA.left + 6, y: range(random, ARENA.top, ARENA.bottom) };
    return { x: ARENA.right - 6, y: range(random, ARENA.top, ARENA.bottom) };
  }

  function spawnEnemy(kind, at) {
    const base = ENEMY_KINDS[kind];
    const cycle = Math.floor((state.wave - 1) / WAVES.length);
    const point = at || spawnPoint();
    const enemy = {
      kind,
      x: point.x,
      y: point.y,
      vx: 0,
      vy: 0,
      hp: Math.round(base.hp * (1 + cycle * 0.45)),
      maxHp: Math.round(base.hp * (1 + cycle * 0.45)),
      radius: base.radius,
      speed: base.speed * (1 + cycle * 0.08) * range(random, 0.9, 1.1),
      t: random() * 10,
      shootT: range(random, 0.8, 1.8),
      dashState: 'chase',
      dashT: 0,
      dashAngle: 0,
      orbitDir: random() < 0.5 ? -1 : 1,
      flashT: 0,
      spawnT: 0.45,
      boss: Boolean(base.boss),
      phase: 0,
      orbitCd: 0,
      lobT: range(random, 1.6, 2.6),
      segs: [],
    };
    // Coil Serpent: four trailing coils follow the head, each a real hitbox.
    // They start already strung out behind the head (away from Pip), so the
    // segmented silhouette reads from the first frame it appears.
    if (kind === 'serpent') {
      const behind = Math.atan2(point.y - player.y, point.x - player.x);
      for (let i = 0; i < 4; i += 1) {
        enemy.segs.push({ x: point.x + Math.cos(behind) * (i + 1) * 30, y: point.y + Math.sin(behind) * (i + 1) * 30 });
      }
    }
    state.enemies.push(enemy);
    if (enemy.boss) state.boss = enemy;
    burst(enemy.x, enemy.y, '#ff3b6b', 8, 130);
    return enemy;
  }

  function startWave(waveNumber) {
    state.wave = waveNumber;
    const pattern = WAVES[(waveNumber - 1) % WAVES.length];
    state.waveName = pattern.name;
    const newFloor = floorForWave(waveNumber);
    const floorChanged = newFloor !== state.floor;
    state.floor = newFloor;
    state.phase = 'play';
    state.bannerT = floorChanged ? 2.4 : 1.7;
    state.bannerText = floorChanged
      ? `FLOOR ${newFloor + 1} — ${FLOORS[newFloor].name} · WAVE ${waveNumber}`
      : `WAVE ${waveNumber} — ${pattern.name}`;
    state.spawnQueue = [];
    for (const [kind, count] of pattern.mix) {
      for (let i = 0; i < count; i += 1) state.spawnQueue.push(kind);
    }
    // Boss first so its entrance reads, the rest shuffled.
    state.spawnQueue.sort((a, b) => (ENEMY_KINDS[b].boss ? 1 : 0) - (ENEMY_KINDS[a].boss ? 1 : 0));
    const tail = state.spawnQueue.filter((kind) => !ENEMY_KINDS[kind].boss);
    for (let i = tail.length - 1; i > 0; i -= 1) {
      const j = Math.floor(random() * (i + 1));
      [tail[i], tail[j]] = [tail[j], tail[i]];
    }
    state.spawnQueue = [...state.spawnQueue.filter((kind) => ENEMY_KINDS[kind].boss), ...tail];
    state.waveTotal = state.spawnQueue.length;
    state.waveKills = 0;
    state.spawnT = 0.9;
    state.boss = null;
  }

  function enterDraft() {
    state.phase = 'draft';
    const pool = [...UPGRADES];
    state.draftChoices = [];
    for (let i = 0; i < 3 && pool.length > 0; i += 1) {
      const chosen = pick(random, pool);
      state.draftChoices.push(chosen);
      pool.splice(pool.indexOf(chosen), 1);
    }
  }

  function applyUpgrade(id) {
    state.upgrades[id] = upgradeCount(id) + 1;
    if (id === 'heart') {
      state.maxLives = Math.min(6, state.maxLives + 1);
      state.lives = Math.min(state.maxLives, state.lives + 1);
    }
  }

  function reset() {
    player.x = FIELD.width / 2;
    player.y = FIELD.height / 2 + 60;
    player.vx = 0;
    player.vy = 0;
    player.invulnerable = 0;
    player.parryT = 0;
    player.parryCd = 0;
    player.fireCd = 0;
    player.shield = false;
    state.enemies.length = 0;
    state.bullets.length = 0;
    state.ebullets.length = 0;
    state.pickups.length = 0;
    state.particles.length = 0;
    state.floaters.length = 0;
    state.score = 0;
    state.lives = PLAYER.lives;
    state.maxLives = PLAYER.lives;
    state.chain = 0;
    state.chainT = 0;
    state.multiplier = 1;
    state.overwind = 0;
    state.orbitGears = 0;
    state.orbitAngle = 0;
    state.orbitPeak = 0;
    state.shells.length = 0;
    state.beatT = 0;
    state.beatCount = 0;
    state.elapsed = 0;
    state.kills = 0;
    state.grazes = 0;
    state.parries = 0;
    state.perfects = 0;
    state.lastHitCause = '';
    state.shake = 0;
    state.flashT = 0;
    state.upgrades = {};
    state.secondWindUsed = false;
    state.floor = 0;
    startWave(1);
  }

  function firePlayerBullets() {
    const barrels = 1 + upgradeCount('twin');
    const damage = PLAYER.bulletDamage + upgradeCount('heavy');
    for (let i = 0; i < barrels; i += 1) {
      const spread = barrels === 1 ? 0 : (i - (barrels - 1) / 2) * 0.09;
      const angle = player.angle + spread;
      state.bullets.push({
        x: player.x + Math.cos(angle) * 24,
        y: player.y + Math.sin(angle) * 24,
        vx: Math.cos(angle) * PLAYER.bulletSpeed,
        vy: Math.sin(angle) * PLAYER.bulletSpeed,
        damage,
        homing: false,
        pierce: upgradeCount('pierce'),
        hitSet: new Set(),
        t: 0,
      });
    }
  }

  function enemyShoot(enemy, angle, speed, cause) {
    state.ebullets.push({
      x: enemy.x + Math.cos(angle) * (enemy.radius + 6),
      y: enemy.y + Math.sin(angle) * (enemy.radius + 6),
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      grazed: false,
      cause,
      t: 0,
    });
  }

  function hurtPlayer(cause, fromX, fromY) {
    if (player.invulnerable > 0) return 0;
    state.lastHitCause = cause;
    const angle = Math.atan2(player.y - fromY, player.x - fromX);
    player.kx = Math.cos(angle) * 320;
    player.ky = Math.sin(angle) * 320;
    state.shake = 0.35;
    state.flashT = 0.22;
    burst(player.x, player.y, '#ff3b6b', 16, 220);
    if (player.shield) {
      player.shield = false;
      player.invulnerable = 1.2;
      addFloater(player.x, player.y - 34, 'SHIELD BLOCKED IT', '#6be8ff', 19);
      return EVENT_HIT;
    }
    state.lives -= 1;
    player.invulnerable = PLAYER.invulnerable;
    state.chain = 0;
    state.multiplier = 1;
    // A hit knocks one orbit gear loose: the gears are power you must protect.
    if (state.orbitGears > 0) {
      state.orbitGears -= 1;
      burst(player.x, player.y, '#ffd93b', 10, 200);
      addFloater(player.x, player.y - 52, 'ORBIT GEAR LOST', '#ffd93b', 16);
    }
    addFloater(player.x, player.y - 34, cause, '#ff5b7f', 20);
    if (state.lives <= 0) {
      // SECOND WIND: the draft upgrade that turns a death into a comeback —
      // revive at 1 life, clear the bolts around Pip, brief invulnerability.
      if (upgradeCount('secondwind') > 0 && !state.secondWindUsed) {
        state.secondWindUsed = true;
        state.lives = 1;
        player.invulnerable = 2.5;
        for (let i = state.ebullets.length - 1; i >= 0; i -= 1) {
          const bolt = state.ebullets[i];
          if (dist(player.x, player.y, bolt.x, bolt.y) <= 280) state.ebullets.splice(i, 1);
        }
        burst(player.x, player.y, '#6be8ff', 36, 320);
        addFloater(player.x, player.y - 52, 'SECOND WIND!', '#6be8ff', 24);
        return EVENT_HIT;
      }
      return EVENT_HIT | EVENT_OVER;
    }
    return EVENT_HIT;
  }

  function killEnemy(enemy) {
    state.kills += 1;
    state.waveKills += 1;
    bumpChain(enemy.boss ? 6 : 1);
    addScore(enemy.boss ? SCORE.bossKill : ENEMY_KINDS[enemy.kind].score, enemy.x, enemy.y - enemy.radius, enemy.boss ? 'BOSS DOWN' : '');
    burst(enemy.x, enemy.y, enemy.boss ? '#ffe66d' : enemy.kind === 'furnace' ? '#ff9a3d' : enemy.kind === 'serpent' ? '#57e6a3' : '#ff3b6b', enemy.boss ? 42 : enemy.kind === 'furnace' ? 30 : 14, enemy.boss ? 320 : 210);
    if (enemy.kind === 'serpent') {
      for (const seg of enemy.segs) burst(seg.x, seg.y, '#57e6a3', 5, 140);
    }
    if (enemy.kind === 'clacker') {
      for (let i = 0; i < 2; i += 1) {
        const mini = spawnEnemy('mini', { x: enemy.x + range(random, -16, 16), y: enemy.y + range(random, -16, 16) });
        mini.spawnT = 0.15;
        state.waveTotal += 1;
      }
    }
    const roll = random();
    if (enemy.boss || roll < 0.34) {
      state.pickups.push({ kind: 'gear', x: enemy.x, y: enemy.y, vx: range(random, -40, 40), vy: range(random, -40, 40), t: 0 });
    } else if (roll < 0.4 && state.lives < state.maxLives) {
      state.pickups.push({ kind: 'heart', x: enemy.x, y: enemy.y, vx: 0, vy: 0, t: 0 });
    } else if (roll < 0.47 && !player.shield) {
      state.pickups.push({ kind: 'shield', x: enemy.x, y: enemy.y, vx: 0, vy: 0, t: 0 });
    }
    if (enemy.boss) state.boss = null;
    return EVENT_KILL;
  }

  function damageEnemy(enemy, damage) {
    enemy.hp -= damage;
    enemy.flashT = 0.08;
    if (enemy.hp <= 0) return killEnemy(enemy);
    return 0;
  }

  function nearestEnemy(x, y) {
    let best = null;
    let bestDist = Infinity;
    for (const enemy of state.enemies) {
      const d = dist(x, y, enemy.x, enemy.y);
      if (d < bestDist) {
        bestDist = d;
        best = enemy;
      }
    }
    return best;
  }

  function orbitCap() {
    return 3 + 2 * upgradeCount('orbit');
  }

  function tryParry() {
    if (player.parryCd > 0) return 0;
    player.parryT = PLAYER.parryWindow;
    player.parryCd = PLAYER.parryCooldown;
    player.parryForged = false;
    const toBeat = Math.min(state.beatT, BEAT.interval - state.beatT);
    player.parryPerfect = toBeat <= perfectWindow();
    state.parries += 1;
    if (player.parryPerfect) {
      state.perfects += 1;
      // BEAT AEGIS: a PERFECT parry also raises Pip's shield.
      if (upgradeCount('aegis') > 0) player.shield = true;
      addFloater(player.x, player.y - 44, 'PERFECT PARRY!', '#ffe66d', 23);
      return EVENT_PARRY | EVENT_PERFECT;
    }
    return EVENT_PARRY;
  }

  function resolveParryField() {
    let events = 0;
    const radius = parryRadius();
    for (let i = state.ebullets.length - 1; i >= 0; i -= 1) {
      const bolt = state.ebullets[i];
      if (dist(player.x, player.y, bolt.x, bolt.y) > radius) continue;
      state.ebullets.splice(i, 1);
      const target = nearestEnemy(player.x, player.y);
      const angle = target ? Math.atan2(target.y - player.y, target.x - player.x) : player.angle;
      state.bullets.push({
        x: bolt.x,
        y: bolt.y,
        vx: Math.cos(angle) * (PLAYER.bulletSpeed + 160),
        vy: Math.sin(angle) * (PLAYER.bulletSpeed + 160),
        damage: player.parryPerfect ? 4 : 2,
        homing: player.parryPerfect,
        pierce: 0,
        hitSet: new Set(),
        t: 0,
      });
      bumpChain(player.parryPerfect ? 3 : 1);
      addScore(player.parryPerfect ? SCORE.perfectParry : SCORE.parry, bolt.x, bolt.y - 12, player.parryPerfect ? 'PERFECT' : 'PARRIED');
      burst(bolt.x, bolt.y, '#ffe66d', 7, 170);
      state.overwind = Math.min(1, state.overwind + 0.08);
      // A PERFECT reflection forges an orbit gear: beat mastery you can see
      // circling Pip, shredding machines it touches. One gear per parry.
      if (player.parryPerfect && !player.parryForged && state.orbitGears < orbitCap()) {
        player.parryForged = true;
        state.orbitGears += 1;
        state.orbitPeak = Math.max(state.orbitPeak, state.orbitGears);
        burst(player.x, player.y, '#ffd93b', 12, 180);
        addFloater(player.x, player.y - 66, `ORBIT GEAR x${state.orbitGears}`, '#ffd93b', 16);
      }
      events |= EVENT_PARRY;
    }
    if (state.overwind >= 1 && player.parryT > 0) {
      state.overwind = 0;
      let cleared = 0;
      for (let i = state.ebullets.length - 1; i >= 0; i -= 1) {
        const bolt = state.ebullets[i];
        if (dist(player.x, player.y, bolt.x, bolt.y) <= 240) {
          state.ebullets.splice(i, 1);
          cleared += 1;
        }
      }
      if (cleared > 0) {
        addScore(40 * cleared, player.x, player.y - 48, 'OVERWIND PULSE');
        burst(player.x, player.y, '#6be8ff', 30, 300);
      }
      // OVERWIND NOVA: the pulse also shreds machines caught in its radius.
      if (upgradeCount('nova') > 0) {
        for (let j = state.enemies.length - 1; j >= 0; j -= 1) {
          const enemy = state.enemies[j];
          if (dist(player.x, player.y, enemy.x, enemy.y) <= 240) {
            events |= damageEnemy(enemy, 3);
            if (enemy.hp <= 0) state.enemies.splice(j, 1);
          }
        }
        burst(player.x, player.y, '#ff9a3d', 26, 340);
      }
    }
    return events;
  }

  function updateEnemy(enemy, dt) {
    enemy.t += dt;
    if (enemy.flashT > 0) enemy.flashT -= dt;
    if (enemy.orbitCd > 0) enemy.orbitCd -= dt;
    if (enemy.spawnT > 0) {
      enemy.spawnT -= dt;
      return;
    }
    const toPlayer = Math.atan2(player.y - enemy.y, player.x - enemy.x);
    const distance = dist(enemy.x, enemy.y, player.x, player.y);

    if (enemy.kind === 'cogling' || enemy.kind === 'mini') {
      enemy.vx = Math.cos(toPlayer) * enemy.speed;
      enemy.vy = Math.sin(toPlayer) * enemy.speed;
    } else if (enemy.kind === 'slink') {
      const weave = Math.sin(enemy.t * 3.4) * 0.85;
      enemy.vx = Math.cos(toPlayer + weave) * enemy.speed;
      enemy.vy = Math.sin(toPlayer + weave) * enemy.speed;
      enemy.shootT -= dt;
      if (enemy.shootT <= 0 && distance < 620) {
        enemyShoot(enemy, toPlayer, 265, 'SLINK BOLT');
        enemy.shootT = range(random, 1.9, 2.6);
      }
    } else if (enemy.kind === 'boltspitter') {
      enemy.vx = 0;
      enemy.vy = 0;
      enemy.shootT -= dt;
      if (enemy.shootT <= 0) {
        enemyShoot(enemy, toPlayer, 300, 'BOLTSPITTER BOLT');
        enemy.shootT = range(random, 1.35, 1.8);
      }
    } else if (enemy.kind === 'clacker') {
      enemy.vx = Math.cos(toPlayer) * enemy.speed;
      enemy.vy = Math.sin(toPlayer) * enemy.speed;
    } else if (enemy.kind === 'lancer') {
      enemy.dashT -= dt;
      if (enemy.dashState === 'chase') {
        enemy.vx = Math.cos(toPlayer) * enemy.speed;
        enemy.vy = Math.sin(toPlayer) * enemy.speed;
        if (distance < 340 && enemy.dashT <= 0) {
          enemy.dashState = 'aim';
          enemy.dashT = 0.7;
          enemy.dashAngle = toPlayer;
        }
      } else if (enemy.dashState === 'aim') {
        enemy.vx = 0;
        enemy.vy = 0;
        enemy.dashAngle = toPlayer;
        if (enemy.dashT <= 0) {
          enemy.dashState = 'dash';
          enemy.dashT = 0.42;
        }
      } else if (enemy.dashState === 'dash') {
        enemy.vx = Math.cos(enemy.dashAngle) * 560;
        enemy.vy = Math.sin(enemy.dashAngle) * 560;
        if (enemy.dashT <= 0) {
          enemy.dashState = 'chase';
          enemy.dashT = range(random, 1.2, 2);
        }
      }
    } else if (enemy.kind === 'halo') {
      const orbitAngle = Math.atan2(enemy.y - player.y, enemy.x - player.x) + enemy.orbitDir * dt * 0.9;
      const targetX = player.x + Math.cos(orbitAngle) * 185;
      const targetY = player.y + Math.sin(orbitAngle) * 185;
      enemy.vx = (targetX - enemy.x) * 2.2;
      enemy.vy = (targetY - enemy.y) * 2.2;
      enemy.shootT -= dt;
      if (enemy.shootT <= 0) {
        enemyShoot(enemy, toPlayer, 240, 'HALO BOLT');
        enemy.shootT = range(random, 1.7, 2.3);
      }
    } else if (enemy.kind === 'pendulum') {
      // Pendulum: sweeps in wide readable arcs across Pip's path — the swing is
      // the threat, telegraphed by its arc, and every third swing fans 3 bolts.
      const swing = Math.sin(enemy.t * 2.1) * 1.05;
      enemy.vx = Math.cos(toPlayer + swing) * enemy.speed;
      enemy.vy = Math.sin(toPlayer + swing) * enemy.speed;
      enemy.shootT -= dt;
      if (enemy.shootT <= 0 && distance < 560) {
        for (let i = -1; i <= 1; i += 1) enemyShoot(enemy, toPlayer + i * 0.22, 250, 'PENDULUM FAN');
        enemy.shootT = range(random, 2.4, 3.1);
      }
    } else if (enemy.kind === 'bell') {
      // Sentry Bell: drifts slowly, then TOLLS — a ring of 6 bolts with a visible
      // wind-up, so the safe gaps in the ring are the skill.
      enemy.vx = Math.cos(toPlayer) * enemy.speed;
      enemy.vy = Math.sin(toPlayer) * enemy.speed;
      enemy.shootT -= dt;
      if (enemy.shootT <= 0) {
        const offset = enemy.t * 1.7;
        for (let i = 0; i < 6; i += 1) enemyShoot(enemy, offset + (i * Math.PI) / 3, 205, 'BELL TOLL');
        burst(enemy.x, enemy.y, '#c9a7ff', 10, 150);
        enemy.shootT = range(random, 2.2, 2.8);
      }
    } else if (enemy.kind === 'serpent') {
      // Coil Serpent: the head slithers toward Pip in wide sine arcs and four
      // coils trail behind it — the whole body is the threat, and every coil
      // can be shot. Cutting across its path is the readable risk.
      const slither = Math.sin(enemy.t * 3.1) * 0.75;
      enemy.vx = Math.cos(toPlayer + slither) * enemy.speed;
      enemy.vy = Math.sin(toPlayer + slither) * enemy.speed;
    } else if (enemy.kind === 'furnace') {
      // Furnace: a slow iron brute that lobs shells at where Pip is heading.
      // The target circle is telegraphed on the floor, so stepping out of the
      // ring is the skill — and the ring is what the eye must catch.
      enemy.vx = Math.cos(toPlayer) * enemy.speed;
      enemy.vy = Math.sin(toPlayer) * enemy.speed;
      enemy.lobT -= dt;
      if (enemy.lobT <= 0 && distance < 720) {
        const lead = 0.55;
        state.shells.push({
          sx: enemy.x,
          sy: enemy.y - enemy.radius,
          x: clamp(player.x + player.vx * lead, ARENA.left + 40, ARENA.right - 40),
          y: clamp(player.y + player.vy * lead, ARENA.top + 40, ARENA.bottom - 40),
          t: 0.95,
          dur: 0.95,
        });
        enemy.lobT = range(random, 2.3, 3.0);
      }
    } else if (enemy.boss) {
      updateBoss(enemy, dt, toPlayer, distance);
    }

    enemy.x = clamp(enemy.x + enemy.vx * dt, ARENA.left + enemy.radius, ARENA.right - enemy.radius);
    enemy.y = clamp(enemy.y + enemy.vy * dt, ARENA.top + enemy.radius, ARENA.bottom - enemy.radius);

    // Serpent coils chase the segment ahead of them at a fixed spacing.
    if (enemy.kind === 'serpent') {
      let aheadX = enemy.x;
      let aheadY = enemy.y;
      for (const seg of enemy.segs) {
        const dx = seg.x - aheadX;
        const dy = seg.y - aheadY;
        const d = Math.hypot(dx, dy) || 1;
        const spacing = 30;
        seg.x = aheadX + (dx / d) * spacing;
        seg.y = aheadY + (dy / d) * spacing;
        aheadX = seg.x;
        aheadY = seg.y;
      }
    }
  }

  function updateBoss(enemy, dt, toPlayer, distance) {
    const hpFrac = enemy.hp / enemy.maxHp;
    enemy.phase = hpFrac > 0.66 ? 0 : hpFrac > 0.33 ? 1 : 2;
    const strafe = Math.sin(enemy.t * 0.7) * 0.6;
    if (distance > 250) {
      enemy.vx = Math.cos(toPlayer + strafe) * enemy.speed;
      enemy.vy = Math.sin(toPlayer + strafe) * enemy.speed;
    } else {
      enemy.vx = Math.cos(toPlayer + Math.PI / 2) * enemy.speed * 0.7;
      enemy.vy = Math.sin(toPlayer + Math.PI / 2) * enemy.speed * 0.7;
    }
    enemy.shootT -= dt;
    if (enemy.shootT > 0) return;
    if (enemy.kind === 'kingcog') {
      const bolts = 8 + enemy.phase * 4;
      for (let i = 0; i < bolts; i += 1) {
        enemyShoot(enemy, (i / bolts) * Math.PI * 2 + enemy.t, 215, 'KING COG BURST');
      }
      enemy.shootT = 1.9 - enemy.phase * 0.25;
    } else if (enemy.kind === 'baronbolt') {
      for (let i = -1; i <= 1; i += 1) enemyShoot(enemy, toPlayer + i * 0.16, 330, 'BARON BOLT VOLLEY');
      if (enemy.phase >= 1 && state.enemies.length < 9) spawnEnemy('cogling');
      enemy.shootT = 1.45 - enemy.phase * 0.15;
    } else if (enemy.kind === 'mainspring') {
      for (let i = 0; i < 3; i += 1) {
        enemyShoot(enemy, enemy.t * 2.4 + (i * Math.PI * 2) / 3, 230, 'MAINSPRING SPIRAL');
      }
      if (enemy.phase === 2 && random() < 0.4) spawnEnemy('mini');
      enemy.shootT = 0.62;
    }
  }

  function step(dt, controls, harmless) {
    let events = 0;
    state.elapsed += dt;
    if (state.bannerT > 0) state.bannerT -= dt;
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt);
    if (state.flashT > 0) state.flashT -= dt;

    state.beatT += dt;
    if (state.beatT >= BEAT.interval) {
      state.beatT -= BEAT.interval;
      state.beatCount += 1;
      events |= EVENT_BEAT;
    }

    if (state.chainT > 0) {
      state.chainT -= dt;
      if (state.chainT <= 0) {
        state.chain = 0;
        state.multiplier = 1;
      }
    }

    // Draft phase: the world holds still except for particles and the pick.
    if (state.phase === 'draft') {
      updateParticles(dt);
      updateFloaters(dt);
      let pickIndex = controls.pick;
      if (pickIndex < 0 && controls.click) {
        pickIndex = draftIndexAt(controls.click.x, controls.click.y);
      }
      if (pickIndex >= 0 && state.draftChoices[pickIndex]) {
        const chosen = state.draftChoices[pickIndex];
        applyUpgrade(chosen.id);
        addFloater(player.x, player.y - 44, chosen.name, '#6be8ff', 22);
        events |= EVENT_DRAFT_PICK;
        startWave(state.wave + 1);
      }
      return events;
    }

    // Player movement answers in the same frame it is read.
    const speed = PLAYER.speed * 1.12 ** upgradeCount('swift');
    player.kx *= 0.86;
    player.ky *= 0.86;
    player.vx = controls.move.x * speed + player.kx;
    player.vy = controls.move.y * speed + player.ky;
    player.x = clamp(player.x + player.vx * dt, ARENA.left + player.radius, ARENA.right - player.radius);
    player.y = clamp(player.y + player.vy * dt, ARENA.top + player.radius, ARENA.bottom - player.radius);
    if (controls.move.x !== 0 || controls.move.y !== 0) player.walkCycle += dt * 11;
    if (controls.aim) player.angle = Math.atan2(controls.aim.y - player.y, controls.aim.x - player.x);
    if (player.invulnerable > 0) player.invulnerable -= dt;
    if (player.parryCd > 0) player.parryCd -= dt;
    if (player.parryT > 0) player.parryT -= dt;

    if (controls.parry && !harmless) events |= tryParry();
    if (player.parryT > 0 && !harmless) events |= resolveParryField();

    player.fireCd -= dt;
    if (controls.firing && player.fireCd <= 0 && !harmless) {
      firePlayerBullets();
      player.fireCd = fireInterval();
      events |= EVENT_SHOOT;
    }

    // Spawning.
    if (!harmless && state.spawnQueue.length > 0) {
      state.spawnT -= dt;
      if (state.spawnT <= 0) {
        const kind = state.spawnQueue.shift();
        spawnEnemy(kind);
        // Later waves arrive in pairs so the arena stays dense under a built rig.
        if (state.wave >= 4 && state.spawnQueue.length > 0 && random() < 0.5) {
          spawnEnemy(state.spawnQueue.shift());
        }
        const interval = Math.max(0.14, 0.52 - state.wave * 0.022);
        state.spawnT = ENEMY_KINDS[kind].boss ? 1.6 : interval;
      }
    }

    for (const enemy of state.enemies) updateEnemy(enemy, dt);
    state.nearest = nearestEnemy(player.x, player.y);

    // Orbit gears: forged by PERFECT parries, they circle Pip and shred any
    // machine they touch. Standing close enough to use them is the risk the
    // score pays for; a hit knocks one loose (see hurtPlayer).
    if (!harmless && state.orbitGears > 0) {
      state.orbitAngle += dt * 2.6;
      const gearDamage = 1 + upgradeCount('orbit');
      for (let j = state.enemies.length - 1; j >= 0; j -= 1) {
        const enemy = state.enemies[j];
        if (enemy.spawnT > 0 || enemy.orbitCd > 0) continue;
        for (let g = 0; g < state.orbitGears; g += 1) {
          const angle = state.orbitAngle + (g * Math.PI * 2) / state.orbitGears;
          const gx = player.x + Math.cos(angle) * 58;
          const gy = player.y + Math.sin(angle) * 58;
          if (dist(gx, gy, enemy.x, enemy.y) <= enemy.radius + 16) {
            enemy.orbitCd = 0.4;
            events |= damageEnemy(enemy, gearDamage);
            burst(gx, gy, '#ffd93b', 5, 150);
            if (enemy.hp <= 0) state.enemies.splice(j, 1);
            break;
          }
        }
      }
    }

    // Furnace shells: telegraphed target circles that burst where they land.
    if (!harmless) {
      for (let i = state.shells.length - 1; i >= 0; i -= 1) {
        const shell = state.shells[i];
        shell.t -= dt;
        if (shell.t > 0) continue;
        state.shells.splice(i, 1);
        burst(shell.x, shell.y, '#ff9a3d', 22, 280);
        state.shake = Math.max(state.shake, 0.18);
        if (dist(shell.x, shell.y, player.x, player.y) <= 74) {
          events |= hurtPlayer('FURNACE SHELL', shell.x, shell.y);
          if (events & EVENT_OVER) return events;
        }
      }
    }

    // Player bullets.
    for (let i = state.bullets.length - 1; i >= 0; i -= 1) {
      const bullet = state.bullets[i];
      bullet.t += dt;
      if (bullet.homing) {
        const target = nearestEnemy(bullet.x, bullet.y);
        if (target) {
          const want = Math.atan2(target.y - bullet.y, target.x - bullet.x);
          const current = Math.atan2(bullet.vy, bullet.vx);
          let turn = want - current;
          while (turn > Math.PI) turn -= Math.PI * 2;
          while (turn < -Math.PI) turn += Math.PI * 2;
          const next = current + clamp(turn, -7 * dt, 7 * dt);
          const speedNow = Math.hypot(bullet.vx, bullet.vy);
          bullet.vx = Math.cos(next) * speedNow;
          bullet.vy = Math.sin(next) * speedNow;
        }
      }
      bullet.x += bullet.vx * dt;
      bullet.y += bullet.vy * dt;
      if (bullet.x < ARENA.left - 30 || bullet.x > ARENA.right + 30 || bullet.y < ARENA.top - 30 || bullet.y > ARENA.bottom + 30 || bullet.t > 2.4) {
        state.bullets.splice(i, 1);
        continue;
      }
      for (let j = state.enemies.length - 1; j >= 0; j -= 1) {
        const enemy = state.enemies[j];
        if (enemy.spawnT > 0.25) continue;
        if (bullet.hitSet && bullet.hitSet.has(enemy)) continue;
        // A Coil Serpent can be shot in any coil, not only the head.
        const segHit = enemy.kind === 'serpent' && enemy.segs.some((seg) => dist(bullet.x, bullet.y, seg.x, seg.y) <= 22);
        if (segHit || dist(bullet.x, bullet.y, enemy.x, enemy.y) <= enemy.radius + 6) {
          const wasHp = enemy.hp;
          events |= damageEnemy(enemy, bullet.damage);
          if (enemy.hp <= 0 && wasHp > 0) state.enemies.splice(j, 1);
          // PIERCING BOLTS: the bolt punches through and keeps flying.
          if (bullet.pierce > 0) {
            bullet.pierce -= 1;
            if (bullet.hitSet) bullet.hitSet.add(enemy);
            burst(bullet.x, bullet.y, '#fff3b0', 4, 130);
          } else {
            state.bullets.splice(i, 1);
          }
          break;
        }
      }
    }

    // Enemy bolts: hit, graze, or pass.
    if (!harmless) {
      for (let i = state.ebullets.length - 1; i >= 0; i -= 1) {
        const bolt = state.ebullets[i];
        bolt.t += dt;
        bolt.x += bolt.vx * dt;
        bolt.y += bolt.vy * dt;
        if (bolt.x < ARENA.left - 24 || bolt.x > ARENA.right + 24 || bolt.y < ARENA.top - 24 || bolt.y > ARENA.bottom + 24 || bolt.t > 6) {
          state.ebullets.splice(i, 1);
          continue;
        }
        const d = dist(bolt.x, bolt.y, player.x, player.y);
        if (player.parryT > 0 && d <= parryRadius()) continue; // resolved by the parry field
        if (d <= player.radius + 5) {
          state.ebullets.splice(i, 1);
          events |= hurtPlayer(bolt.cause, bolt.x - bolt.vx * 0.05, bolt.y - bolt.vy * 0.05);
          if (events & EVENT_OVER) return events;
          continue;
        }
        if (!bolt.grazed && d <= PLAYER.grazeRadius && player.invulnerable <= 0) {
          bolt.grazed = true;
          state.grazes += 1;
          bumpChain(1);
          burst(bolt.x, bolt.y, '#6be8ff', 5, 120);
          addScore(SCORE.graze, player.x, player.y - 30, 'GRAZE');
          state.overwind = Math.min(1, state.overwind + 0.09 * (upgradeCount('overwind') ? 2 : 1));
          events |= EVENT_GRAZE;
        }
      }

      // Contact damage.
      for (const enemy of state.enemies) {
        if (enemy.spawnT > 0) continue;
        const segTouch = enemy.kind === 'serpent' && enemy.segs.some((seg) => dist(seg.x, seg.y, player.x, player.y) <= 16 + player.radius - 2);
        if (segTouch || dist(enemy.x, enemy.y, player.x, player.y) <= enemy.radius + player.radius - 2) {
          const cause = enemy.kind === 'lancer' && enemy.dashState === 'dash' ? 'LANCER DASH' : `${ENEMY_KINDS[enemy.kind].label.toUpperCase()} RAM`;
          events |= hurtPlayer(cause, enemy.x, enemy.y);
          if (events & EVENT_OVER) return events;
        }
      }
    }

    // Pickups.
    for (let i = state.pickups.length - 1; i >= 0; i -= 1) {
      const pickup = state.pickups[i];
      pickup.t += dt;
      const d = dist(pickup.x, pickup.y, player.x, player.y);
      if (upgradeCount('magnet') > 0 && d < 280 && !harmless) {
        pickup.vx += ((player.x - pickup.x) / Math.max(1, d)) * 900 * dt;
        pickup.vy += ((player.y - pickup.y) / Math.max(1, d)) * 900 * dt;
      }
      pickup.vx *= 0.92;
      pickup.vy *= 0.92;
      pickup.x += pickup.vx * dt;
      pickup.y += pickup.vy * dt;
      if (pickup.t > 9) {
        state.pickups.splice(i, 1);
        continue;
      }
      if (!harmless && d <= player.radius + 15) {
        state.pickups.splice(i, 1);
        if (pickup.kind === 'gear') addScore(SCORE.gear, pickup.x, pickup.y - 14, 'GEAR');
        else if (pickup.kind === 'heart') {
          state.lives = Math.min(state.maxLives, state.lives + 1);
          addFloater(pickup.x, pickup.y - 14, '+1 LIFE', '#ff5b7f', 20);
        } else if (pickup.kind === 'shield') {
          player.shield = true;
          addFloater(pickup.x, pickup.y - 14, 'SHIELD UP', '#6be8ff', 20);
        }
        events |= EVENT_PICKUP;
      }
    }

    updateParticles(dt);
    updateFloaters(dt);

    // Wave clear -> draft.
    if (!harmless && state.phase === 'play' && state.spawnQueue.length === 0 && state.enemies.length === 0) {
      addScore(SCORE.waveClear, FIELD.width / 2, FIELD.height / 2 - 90, `WAVE ${state.wave} CLEAR`);
      events |= EVENT_WAVE_CLEAR;
      enterDraft();
    }
    return events;
  }

  function updateParticles(dt) {
    for (let i = state.particles.length - 1; i >= 0; i -= 1) {
      const particle = state.particles[i];
      particle.t += dt;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.vx *= 0.94;
      particle.vy *= 0.94;
      if (particle.t >= particle.life) state.particles.splice(i, 1);
    }
  }

  function updateFloaters(dt) {
    for (let i = state.floaters.length - 1; i >= 0; i -= 1) {
      const floater = state.floaters[i];
      floater.t += dt;
      floater.y -= 42 * dt;
      if (floater.t >= floater.life) state.floaters.splice(i, 1);
    }
  }

  // Draft card geometry, shared with the renderer so clicks land on the drawn cards.
  function draftCardRect(index) {
    const width = 300;
    const height = 210;
    const gap = 26;
    const total = width * 3 + gap * 2;
    const x = (FIELD.width - total) / 2 + index * (width + gap);
    const y = FIELD.height / 2 - height / 2 + 30;
    return { x, y, width, height };
  }

  function draftIndexAt(x, y) {
    for (let i = 0; i < 3; i += 1) {
      const rect = draftCardRect(i);
      if (x >= rect.x && x <= rect.x + rect.width && y >= rect.y && y <= rect.y + rect.height) return i;
    }
    return -1;
  }

  /** Title-screen backdrop: a few machines wander the arena, harmless. */
  function stageTitleBackdrop() {
    reset();
    state.spawnQueue.length = 0;
    for (const kind of ['cogling', 'slink', 'clacker', 'halo', 'lancer', 'pendulum', 'bell', 'serpent', 'furnace', 'cogling']) {
      const enemy = spawnEnemy(kind);
      enemy.spawnT = 0;
    }
  }

  reset();
  return { state, reset, startWave, enterDraft, applyUpgrade, step, draftCardRect, stageTitleBackdrop, upgradeCount, spawnEnemy };
}
