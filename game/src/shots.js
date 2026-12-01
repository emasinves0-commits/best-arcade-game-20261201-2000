// Screenshot scenes behind ?shot=cover|boss|draft|end. Each scene plays the real
// rules forward with an autopilot (aim at the nearest machine, keep a fighting
// distance, parry bolts that come close), then waits for a dense action frame —
// machines on screen, bolts in flight, a parry flash — so every screenshot shows
// the game at its most complete, never an empty arena between waves.

import { STEP } from './config.js';
import { EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY } from './render.js';

function nearestEnemy(state) {
  let best = null;
  let bestDist = Infinity;
  for (const enemy of state.enemies) {
    const d = Math.hypot(enemy.x - state.player.x, enemy.y - state.player.y);
    if (d < bestDist) {
      bestDist = d;
      best = enemy;
    }
  }
  return { enemy: best, distance: bestDist };
}

function autopilot(state, skill) {
  const player = state.player;
  const { enemy, distance } = nearestEnemy(state);
  let moveX = 0;
  let moveY = 0;
  let aim = { x: player.x, y: player.y - 100 };
  const ideal = skill === 'brave' ? 165 : 230;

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
  let parry = false;
  for (const bolt of state.ebullets) {
    const d = Math.hypot(bolt.x - player.x, bolt.y - player.y);
    if (d < 120) {
      if (skill !== 'brave') {
        const side = Math.atan2(bolt.vy, bolt.vx) + Math.PI / 2;
        moveX = Math.cos(side);
        moveY = Math.sin(side);
      }
      if ((skill === 'skilled' || skill === 'patient') && d < 92) parry = true;
      if (skill === 'brave' && d < 42) parry = true; // late parries: grazes register first
      break;
    }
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

function playSeconds(world, seconds, skill) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const events = world.step(STEP, autopilot(world.state, skill), false);
    if (events & EVENT_OVER) return true;
  }
  return world.state.lives <= 0;
}

/**
 * Advance until the frame is dense: at least `minEnemies` machines alive, bolts in
 * flight, and a parry just fired on the beat so its gold ring is on screen.
 */
function stageActionFrame(world, minEnemies) {
  for (let i = 0; i < 60 * 25; i += 1) {
    const state = world.state;
    const boltNear = state.ebullets.some(
      (bolt) => Math.hypot(bolt.x - state.player.x, bolt.y - state.player.y) < 96,
    );
    const nearEnemies = state.enemies.filter(
      (enemy) => Math.hypot(enemy.x - state.player.x, enemy.y - state.player.y) < 440,
    ).length;
    const centred = state.player.x > 320 && state.player.x < 960 && state.player.y > 210 && state.player.y < 570;
    if (state.enemies.length >= minEnemies && nearEnemies >= 3 && centred && state.ebullets.length >= 2 && boltNear && state.bannerT <= 0) {
      state.beatT = 0.01; // land the parry inside the PERFECT window
      const controls = autopilot(state, 'skilled');
      controls.parry = true;
      world.step(STEP, controls, false);
      world.step(STEP, autopilot(state, 'skilled'), false);
      return;
    }
    world.step(STEP, autopilot(state, 'skilled'), false);
    if (state.phase === 'draft') world.step(STEP, { ...autopilot(state, 'skilled'), pick: 0 }, false);
  }
}

/** Stage the named scene and return the screen to draw over it. */
export function stageShot(name, world) {
  world.reset();
  if (name === 'boss') {
    world.applyUpgrade('wide');
    // Stay inside the boss wave: approach, then parry a radial burst on the beat.
    for (let attempt = 0; attempt < 3; attempt += 1) {
      world.startWave(5);
      playSeconds(world, attempt === 0 ? 4.5 : 2.5, 'skilled');
      let staged = false;
      for (let i = 0; i < 60 * 9; i += 1) {
        const state = world.state;
        if (!state.boss || state.wave !== 5) break;
        const boltNear = state.ebullets.some(
          (bolt) => Math.hypot(bolt.x - state.player.x, bolt.y - state.player.y) < 110,
        );
        if (state.ebullets.length >= 4 && boltNear && state.bannerT <= 0 && state.boss.hp < state.boss.maxHp) {
          state.beatT = 0.01;
          const controls = autopilot(state, 'skilled');
          controls.parry = true;
          world.step(STEP, controls, false);
          world.step(STEP, autopilot(state, 'skilled'), false);
          staged = true;
          break;
        }
        world.step(STEP, autopilot(state, 'skilled'), false);
      }
      if (staged) break;
    }
    return { screen: SCREEN_PLAY, best: 18400 };
  }
  if (name === 'draft') {
    // Build a rig through the early waves, then hold the wave-5 draft open.
    for (let i = 0; i < 60 * 240; i += 1) {
      if (world.state.phase === 'draft' && world.state.wave >= 5) break;
      world.step(STEP, autopilot(world.state, 'skilled'), false);
    }
    if (world.state.phase !== 'draft') world.enterDraft();
    world.step(STEP, autopilot(world.state, 'patient'), false);
    return { screen: SCREEN_PLAY, best: 9200 };
  }
  if (name === 'end') {
    // A brave pilot: parries well but fights too close, and falls deep in the run.
    world.applyUpgrade('twin');
    world.startWave(10);
    world.state.lives = 2;
    for (let i = 0; i < 60 * 45; i += 1) {
      const events = world.step(STEP, autopilot(world.state, 'brave'), false);
      if (events & EVENT_OVER) break;
    }
    if (world.state.lives > 0) {
      // One last real hit ends the run: a lancer bolt the pilot does not parry.
      world.state.lives = 1;
      world.state.player.invulnerable = 0;
      world.state.player.shield = false;
      world.state.ebullets.push({
        x: world.state.player.x + 30,
        y: world.state.player.y,
        vx: -420,
        vy: 0,
        grazed: true,
        cause: 'LANCER DASH',
        t: 0,
      });
      const controls = autopilot(world.state, 'brave');
      controls.parry = false;
      controls.move = { x: 0, y: 0 };
      for (let i = 0; i < 12 && world.state.lives > 0; i += 1) world.step(STEP, controls, false);
    }
    return { screen: SCREEN_OVER, best: Math.max(12400, world.state.score) };
  }
  // Cover: HALO RING with a built rig — halos and turrets fill the screen with bolts.
  world.applyUpgrade('twin');
  world.applyUpgrade('rapid');
  world.applyUpgrade('wide');
  world.startWave(8);
  playSeconds(world, 4, 'skilled');
  // Ring Pip with a readable spread of machines so the cover shows the whole cast.
  const p = world.state.player;
  const ring = [
    ['halo', -260, -140],
    ['clacker', 280, -110],
    ['lancer', -300, 130],
    ['slink', 240, 170],
    ['boltspitter', -90, -230],
    ['cogling', 130, -240],
  ];
  for (const [kind, dx, dy] of ring) {
    const enemy = world.spawnEnemy(kind, { x: p.x + dx, y: p.y + dy });
    enemy.spawnT = 0.1;
    world.state.waveTotal += 1;
  }
  playSeconds(world, 1.4, 'skilled');
  stageActionFrame(world, 5);
  return { screen: SCREEN_PLAY, best: 21400 };
}
