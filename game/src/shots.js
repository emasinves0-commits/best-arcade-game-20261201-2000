// Screenshot scenes behind ?shot=cover|boss|draft|end. Each scene plays the real
// rules forward with an autopilot (aim at the nearest machine, keep a fighting
// distance, parry bolts on the beat, step out of furnace shell rings), then
// captures a dense action frame — machines on screen, bolts in flight, orbit
// gears circling, a parry flash — so every screenshot shows the game at its
// most complete, never an empty arena between waves. The four frames tell one
// run's story in order: Baron Bolt at wave 10, his draft, FINAL OVERWIND at
// wave 15, and the run's end against Mother Mainspring at wave 16 — scores,
// lives and parry counts grow coherently from frame to frame.

import { STEP, UPGRADES } from './config.js';
import { EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY } from './render.js';

// One all-time best for every frame: the same number in each HUD corner, so
// the four screenshots read as a single run chasing a single record.
const BEST = 400000;

function nearestThreat(state) {
  let best = null;
  let bestDist = Infinity;
  for (const enemy of state.enemies) {
    const d = Math.hypot(enemy.x - state.player.x, enemy.y - state.player.y);
    if (d < bestDist) {
      bestDist = d;
      best = enemy;
    }
    // Coil Serpent segments are threats too: keep clear of the whole body.
    if (enemy.kind === 'serpent') {
      for (const seg of enemy.segs) {
        const sd = Math.hypot(seg.x - state.player.x, seg.y - state.player.y);
        if (sd < bestDist) {
          bestDist = sd;
          best = enemy;
        }
      }
    }
  }
  return { enemy: best, distance: bestDist };
}

function autopilot(state, skill) {
  const player = state.player;
  const { enemy, distance } = nearestThreat(state);
  let moveX = 0;
  let moveY = 0;
  let aim = { x: player.x, y: player.y - 100 };
  const ideal = skill === 'brave' ? 170 : 255;

  if (enemy) {
    aim = { x: enemy.x, y: enemy.y };
    const away = Math.atan2(player.y - enemy.y, player.x - enemy.x);
    if (distance < ideal - 40) {
      moveX = Math.cos(away);
      moveY = Math.sin(away);
    } else if (distance > ideal + 90) {
      moveX = -Math.cos(away);
      moveY = -Math.sin(away);
    } else {
      const dir = state.beatCount % 4 < 2 ? 1 : -1;
      moveX = Math.cos(away + (Math.PI / 2) * dir);
      moveY = Math.sin(away + (Math.PI / 2) * dir);
    }
  }
  // Step out of furnace shell rings: the telegraph is there to be used.
  for (const shell of state.shells || []) {
    const d = Math.hypot(shell.x - player.x, shell.y - player.y);
    if (d < 115) {
      const away = Math.atan2(player.y - shell.y, player.x - shell.x);
      moveX = Math.cos(away);
      moveY = Math.sin(away);
    }
  }
  let parry = false;
  // The skilled pilot parries ON THE BEAT: it holds the parry until the
  // metronome enters the PERFECT window (or the bolt is too close to wait),
  // so PERFECT reflections forge orbit gears the way a strong player does.
  const toBeat = Math.min(state.beatT, 0.5 - state.beatT);
  for (const bolt of state.ebullets) {
    const d = Math.hypot(bolt.x - player.x, bolt.y - player.y);
    if (d < 120) {
      if (skill !== 'brave') {
        const side = Math.atan2(bolt.vy, bolt.vx) + Math.PI / 2;
        moveX = Math.cos(side);
        moveY = Math.sin(side);
      }
      if ((skill === 'skilled' || skill === 'patient') && d < 95 && (toBeat <= 0.1 || d < 26)) parry = true;
      if (skill === 'brave' && d < 42) parry = true; // late parries: grazes register first
      break;
    }
  }
  // Gentle centre bias: a strong player fights from mid-arena, and the
  // screenshots frame better with Pip and the action near the clock emblem.
  if (Math.abs(player.x - 640) > 280 || Math.abs(player.y - 390) > 160) {
    moveX = moveX * 0.4 + Math.sign(640 - player.x) * 0.6;
    moveY = moveY * 0.4 + Math.sign(390 - player.y) * 0.6;
  }
  const length = Math.hypot(moveX, moveY) || 1;
  return {
    move: { x: moveX / length, y: moveY / length },
    aim,
    firing: Boolean(enemy),
    parry,
    pick: skill === 'skilled' || skill === 'brave' ? 0 : -1,
    click: null,
  };
}

// Staging insurance: the autopilot is strong but not immortal, and a dead
// pilot would leave the scene stepping a corpse. Hold lives at 3 while a
// scene is being built; the end scene stops holding them at wave 16.
function keepAlive(world) {
  if (world.state.lives < 3) world.state.lives = 3;
}

function stepStaged(world, skill) {
  const events = world.step(STEP, autopilot(world.state, skill), false);
  keepAlive(world);
  return events;
}

function playSeconds(world, seconds, skill) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) stepStaged(world, skill);
}

/** Play forward with the skilled autopilot until `targetWave` is live. */
function playToWave(world, targetWave, maxSeconds) {
  for (let i = 0; i < 60 * maxSeconds; i += 1) {
    const state = world.state;
    if (state.wave >= targetWave && state.phase === 'play') return true;
    stepStaged(world, 'skilled');
  }
  return world.state.wave >= targetWave;
}

/**
 * Play until PERFECT parries have forged `target` orbit gears. Fresh coglings
 * keep the wave from clearing mid-forge, and every two seconds a staged bolt
 * is parried on the beat through the real reflection path, so the gears in
 * the frame were forged by the game's own rules.
 */
function forgeGears(world, target, maxSeconds) {
  for (let i = 0; i < 60 * maxSeconds && world.state.orbitGears < target; i += 1) {
    if (world.state.enemies.length < 6) spawnRing(world, [['cogling', -280, -160], ['cogling', 280, 160]]);
    if (i % 120 === 119) {
      const p = world.state.player;
      world.state.ebullets.push({
        x: p.x + 70,
        y: p.y,
        vx: -300,
        vy: 0,
        grazed: false,
        cause: 'COGLING BOLT',
        t: 0,
      });
      world.state.beatT = 0.01;
      world.state.player.parryCd = 0;
      const controls = autopilot(world.state, 'skilled');
      controls.parry = true;
      world.step(STEP, controls, false);
      continue;
    }
    stepStaged(world, 'skilled');
    if (world.state.phase === 'draft') stepStaged(world, 'skilled');
  }
}

function boltNearPlayer(state, radius) {
  return state.ebullets.some(
    (bolt) => Math.hypot(bolt.x - state.player.x, bolt.y - state.player.y) < radius,
  );
}

function spawnRing(world, ring) {
  const p = world.state.player;
  for (const [kind, dx, dy] of ring) {
    const enemy = world.spawnEnemy(kind, { x: p.x + dx, y: p.y + dy });
    enemy.spawnT = 0.1;
    world.state.waveTotal += 1;
  }
}

/** Stage the named scene and return the screen to draw over it. */
export function stageShot(name, world) {
  world.reset();
  if (name === 'boss') {
    // Baron Bolt closes Floor 2: volleys, summons, a top hat. Play in from
    // wave 6 so the score, rig and orbit gears are honestly built, then frame
    // the boss large and centre-stage with his summons filling the arena.
    world.applyUpgrade('twin');
    world.applyUpgrade('wide');
    world.applyUpgrade('orbit');
    world.applyUpgrade('heart');
    world.startWave(6);
    playToWave(world, 10, 180);
    // Deterministic boss frame: restart his wave (score, rig and gears carry
    // over), let him stride into the middle of the arena while the pilot
    // dodges without firing, ring him with summons, then parry his volley.
    world.startWave(10);
    playSeconds(world, 1.8, 'skilled');
    for (let i = 0; i < 60 * 5; i += 1) {
      const state = world.state;
      if (!state.boss) break;
      if (state.boss.x > 320 && state.boss.x < 960 && state.boss.y > 190 && state.boss.y < 550) break;
      const controls = autopilot(state, 'skilled');
      controls.firing = false;
      world.step(STEP, controls, false);
      keepAlive(world);
    }
    const b = world.state.boss;
    if (b) {
      for (const [kind, dx, dy] of [['serpent', -300, 150], ['cogling', 280, 130], ['slink', 240, -170], ['cogling', -260, -160]]) {
        const add = world.spawnEnemy(kind, { x: b.x + dx, y: b.y + dy });
        add.spawnT = 0.1;
        world.state.waveTotal += 1;
      }
    }
    playSeconds(world, 0.6, 'skilled');
    // His volley in flight, parried on the beat. Old score floaters clear
    // first so the capture reads as one clean PERFECT moment.
    world.state.floaters.length = 0;
    const boss = world.state.boss;
    const p = world.state.player;
    if (boss) {
      const base = Math.atan2(p.y - boss.y, p.x - boss.x);
      for (let i = -1; i <= 1; i += 1) {
        world.state.ebullets.push({
          x: boss.x + Math.cos(base + i * 0.16) * 85,
          y: boss.y + Math.sin(base + i * 0.16) * 85,
          vx: Math.cos(base + i * 0.16) * 310,
          vy: Math.sin(base + i * 0.16) * 310,
          grazed: false,
          cause: 'BARON BOLT VOLLEY',
          t: 0,
        });
      }
    }
    playSeconds(world, 0.3, 'skilled');
    world.state.beatT = 0.01;
    world.state.player.parryCd = 0;
    const bossControls = autopilot(world.state, 'skilled');
    bossControls.parry = true;
    world.step(STEP, bossControls, false);
    world.step(STEP, autopilot(world.state, 'skilled'), false);
    world.step(STEP, autopilot(world.state, 'skilled'), false);
    return { screen: SCREEN_PLAY, best: BEST };
  }
  if (name === 'draft') {
    // Clear Baron Bolt and hold his draft open, showing the three newest cards.
    world.applyUpgrade('rapid');
    world.applyUpgrade('twin');
    world.applyUpgrade('heart');
    world.startWave(4);
    for (let i = 0; i < 60 * 300; i += 1) {
      if (world.state.phase === 'draft' && world.state.wave >= 10) break;
      stepStaged(world, 'skilled');
    }
    if (world.state.phase !== 'draft') world.enterDraft();
    const byId = (id) => UPGRADES.find((upgrade) => upgrade.id === id);
    world.state.draftChoices = [byId('orbit'), byId('nova'), byId('pierce')];
    world.step(STEP, autopilot(world.state, 'patient'), false);
    return { screen: SCREEN_PLAY, best: BEST };
  }
  if (name === 'end') {
    // The run ends where the tower does: WAVE 16 against Mother Mainspring on
    // Floor 3, with grazes, PERFECT parries and orbit gears honestly banked on
    // the way up — the same mastery the cover frame shows, spent at the top.
    world.applyUpgrade('twin');
    world.applyUpgrade('rapid');
    world.applyUpgrade('orbit');
    world.applyUpgrade('heart');
    world.applyUpgrade('secondwind');
    world.startWave(9);
    playToWave(world, 16, 240);
    // Fight the boss bravely for a few seconds — no staging insurance now.
    for (let i = 0; i < 60 * 2.5; i += 1) {
      const events = world.step(STEP, autopilot(world.state, 'brave'), false);
      if (events & EVENT_OVER) break;
    }
    if (world.state.phase === 'draft') {
      // She fell too fast: bring her back so the run still ends on wave 16.
      world.startWave(16);
      for (let i = 0; i < 60 * 1.5; i += 1) world.step(STEP, autopilot(world.state, 'brave'), false);
    }
    if (world.state.lives > 0) {
      // Her spiral ends it: one last bolt, no parry left to spend.
      world.state.lives = 1;
      world.state.secondWindUsed = true;
      world.state.player.invulnerable = 0;
      world.state.player.shield = false;
      world.state.player.parryT = 0;
      world.state.player.parryCd = 1;
      world.state.ebullets.push({
        x: world.state.player.x + 30,
        y: world.state.player.y,
        vx: -420,
        vy: 0,
        grazed: true,
        cause: 'MAINSPRING SPIRAL',
        t: 0,
      });
      const controls = autopilot(world.state, 'brave');
      controls.parry = false;
      controls.move = { x: 0, y: 0 };
      controls.firing = false;
      for (let i = 0; i < 30 && world.state.lives > 0; i += 1) world.step(STEP, controls, false);
    }
    return { screen: SCREEN_OVER, best: BEST };
  }
  // Cover: FINAL OVERWIND on Floor 3 — the whole cast around Pip (serpent
  // coils and a furnace shell ring included), orbit gears circling, bolts in
  // flight, a built rig and multiplier, parry flash on the beat.
  world.applyUpgrade('twin');
  world.applyUpgrade('rapid');
  world.applyUpgrade('wide');
  world.applyUpgrade('pierce');
  world.applyUpgrade('orbit');
  world.applyUpgrade('heart');
  world.startWave(11);
  playToWave(world, 15, 180);
  playSeconds(world, 2.5, 'skilled');
  spawnRing(world, [
    ['serpent', -195, -175],
    ['furnace', 300, -150],
    ['bell', 290, 150],
    ['pendulum', -300, 150],
    ['halo', -120, -240],
    ['clacker', 150, -250],
    ['lancer', -330, 30],
    ['cogling', 330, 30],
  ]);
  forgeGears(world, 4, 10);
  // Deterministic dense frame: top the cast back up (serpent and furnace
  // included), let it converge for a breath, put bolts in flight, then fire
  // the PERFECT parry. Short by design — the score stays the run's own.
  const topUpCast = () => {
    const kinds = new Set(world.state.enemies.map((e) => e.kind));
    const ring = [];
    if (!kinds.has('serpent')) ring.push(['serpent', -195, -175]);
    if (!kinds.has('furnace')) ring.push(['furnace', 300, -150]);
    if (!kinds.has('bell')) ring.push(['bell', 290, 150]);
    if (!kinds.has('pendulum')) ring.push(['pendulum', -300, 150]);
    if (!kinds.has('halo')) ring.push(['halo', -120, -240]);
    if (!kinds.has('lancer')) ring.push(['lancer', -330, 30]);
    while (world.state.enemies.length + ring.length < 12) ring.push(['cogling', 330, 30]);
    spawnRing(world, ring);
  };
  topUpCast();
  playSeconds(world, 0.75, 'skilled');
  topUpCast();
  playSeconds(world, 0.35, 'skilled');
  if (world.state.ebullets.length < 3 || !boltNearPlayer(world.state, 150)) {
    const p = world.state.player;
    const shooters = world.state.enemies.filter((e) => ['bell', 'pendulum', 'halo', 'slink'].includes(e.kind));
    for (const src of shooters.slice(0, 2)) {
      const base = Math.atan2(p.y - src.y, p.x - src.x);
      world.state.ebullets.push({
        x: src.x + Math.cos(base) * 40,
        y: src.y + Math.sin(base) * 40,
        vx: Math.cos(base) * 270,
        vy: Math.sin(base) * 270,
        grazed: false,
        cause: 'BELL TOLL',
        t: 0,
      });
    }
    playSeconds(world, 0.2, 'skilled');
  }
  world.state.beatT = 0.01;
  world.state.player.parryCd = 0;
  const coverControls = autopilot(world.state, 'skilled');
  coverControls.parry = true;
  world.step(STEP, coverControls, false);
  world.step(STEP, autopilot(world.state, 'skilled'), false);
  world.step(STEP, autopilot(world.state, 'skilled'), false);
  return { screen: SCREEN_PLAY, best: BEST };
}
