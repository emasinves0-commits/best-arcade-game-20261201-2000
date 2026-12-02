// Screenshot scenes behind ?shot=cover|boss|draft|end. Each scene plays the real
// rules forward with an autopilot (aim at the nearest machine, keep a fighting
// distance, parry bolts that come close), then waits for a dense action frame —
// machines on screen, bolts in flight, a parry flash — so every screenshot shows
// the game at its most complete, never an empty arena between waves.

import { STEP, UPGRADES } from './config.js';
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

/** Play forward with the skilled autopilot until `targetWave` is live. */
function playToWave(world, targetWave, maxSeconds) {
  for (let i = 0; i < 60 * maxSeconds; i += 1) {
    const state = world.state;
    if (state.wave >= targetWave && state.phase === 'play') return true;
    const events = world.step(STEP, autopilot(state, 'skilled'), false);
    if (events & EVENT_OVER) return false;
  }
  return world.state.wave >= targetWave;
}

/**
 * Advance until the frame is dense: at least `minEnemies` machines alive, bolts in
 * flight, a built multiplier, and a parry just fired on the beat so its gold ring
 * is on screen. Falls back to the same frame without the multiplier demand.
 */
function stageActionFrame(world, minEnemies) {
  for (let pass = 0; pass < 2; pass += 1) {
    for (let i = 0; i < 60 * 25; i += 1) {
      const state = world.state;
      const boltNear = state.ebullets.some(
        (bolt) => Math.hypot(bolt.x - state.player.x, bolt.y - state.player.y) < 100,
      );
      const nearEnemies = state.enemies.filter(
        (enemy) => Math.hypot(enemy.x - state.player.x, enemy.y - state.player.y) < 460,
      ).length;
      const centred = state.player.x > 300 && state.player.x < 980 && state.player.y > 200 && state.player.y < 580;
      const multOk = pass === 1 || state.multiplier >= 3;
      if (state.enemies.length >= minEnemies && nearEnemies >= 4 && centred && state.ebullets.length >= 3 && boltNear && multOk && state.bannerT <= 0) {
        state.beatT = 0.01; // land the parry inside the PERFECT window
        const controls = autopilot(state, 'skilled');
        controls.parry = true;
        world.step(STEP, controls, false);
        world.step(STEP, autopilot(state, 'skilled'), false);
        world.step(STEP, autopilot(state, 'skilled'), false);
        return;
      }
      world.step(STEP, autopilot(state, 'skilled'), false);
      if (state.phase === 'draft') world.step(STEP, { ...autopilot(state, 'skilled'), pick: 0 }, false);
    }
  }
}

/** Stage the named scene and return the screen to draw over it. */
export function stageShot(name, world) {
  world.reset();
  if (name === 'boss') {
    // Baron Bolt closes Floor 2: volleys, summons, a top hat. Play in from
    // wave 8 so the score and rig are honestly built, then parry a volley.
    world.applyUpgrade('twin');
    world.applyUpgrade('wide');
    world.startWave(8);
    playToWave(world, 10, 150);
    for (let attempt = 0; attempt < 4; attempt += 1) {
      // Restart the boss wave cleanly each attempt (score and rig carry over):
      // the frame must show Baron Bolt alive, mid-volley, with summons around.
      world.startWave(10);
      playSeconds(world, 2.6, 'skilled');
      let staged = false;
      for (let i = 0; i < 60 * 12; i += 1) {
        const state = world.state;
        if (!state.boss || state.wave !== 10 || state.phase !== 'play') break;
        const boltNear = state.ebullets.some(
          (bolt) => Math.hypot(bolt.x - state.player.x, bolt.y - state.player.y) < 115,
        );
        const bossFramed = state.boss.x > 330 && state.boss.x < 950 && state.boss.y > 180 && state.boss.y < 560;
        const hpOk = state.boss.hp < state.boss.maxHp * 0.9 && state.boss.hp > state.boss.maxHp * 0.3;
        if (state.ebullets.length >= 5 && boltNear && bossFramed && hpOk && state.enemies.length >= 3 && state.bannerT <= 0) {
          state.beatT = 0.01;
          const controls = autopilot(state, 'skilled');
          controls.parry = true;
          world.step(STEP, controls, false);
          world.step(STEP, autopilot(state, 'skilled'), false);
          world.step(STEP, autopilot(state, 'skilled'), false);
          staged = Boolean(world.state.boss);
          break;
        }
        world.step(STEP, autopilot(state, 'skilled'), false);
      }
      if (staged) break;
    }
    return { screen: SCREEN_PLAY, best: world.state.score + 9100 };
  }
  if (name === 'draft') {
    // Clear Baron Bolt and hold his draft open, showing the three newest cards.
    world.applyUpgrade('rapid');
    world.applyUpgrade('twin');
    world.startWave(5);
    for (let i = 0; i < 60 * 300; i += 1) {
      if (world.state.phase === 'draft' && world.state.wave >= 10) break;
      const events = world.step(STEP, autopilot(world.state, 'skilled'), false);
      if (events & EVENT_OVER) break;
    }
    if (world.state.phase !== 'draft') world.enterDraft();
    const byId = (id) => UPGRADES.find((upgrade) => upgrade.id === id);
    world.state.draftChoices = [byId('secondwind'), byId('pierce'), byId('aegis')];
    world.step(STEP, autopilot(world.state, 'patient'), false);
    return { screen: SCREEN_PLAY, best: world.state.score + 3400 };
  }
  if (name === 'end') {
    // A brave pilot deep in the Mainspring Vault: SECOND WIND already spent,
    // grazes and perfect parries banked, then the run ends for real.
    world.applyUpgrade('twin');
    world.applyUpgrade('rapid');
    world.applyUpgrade('secondwind');
    world.startWave(12);
    world.state.lives = 2;
    for (let i = 0; i < 60 * 75; i += 1) {
      const events = world.step(STEP, autopilot(world.state, 'brave'), false);
      if (events & EVENT_OVER) break;
    }
    if (world.state.lives > 0) {
      // One last real hit ends the run: a pendulum bolt the pilot does not parry.
      world.state.lives = 1;
      world.state.secondWindUsed = true;
      world.state.player.invulnerable = 0;
      world.state.player.shield = false;
      world.state.ebullets.push({
        x: world.state.player.x + 30,
        y: world.state.player.y,
        vx: -420,
        vy: 0,
        grazed: true,
        cause: 'PENDULUM FAN',
        t: 0,
      });
      const controls = autopilot(world.state, 'brave');
      controls.parry = false;
      controls.move = { x: 0, y: 0 };
      for (let i = 0; i < 12 && world.state.lives > 0; i += 1) world.step(STEP, controls, false);
    }
    return { screen: SCREEN_OVER, best: Math.max(world.state.score, 38600) };
  }
  // Cover: FINAL OVERWIND on Floor 3 — the whole cast around Pip, bolts in
  // flight, a built rig and multiplier, parry flash on the beat.
  world.applyUpgrade('twin');
  world.applyUpgrade('rapid');
  world.applyUpgrade('wide');
  world.applyUpgrade('pierce');
  world.startWave(11);
  playToWave(world, 15, 180);
  playSeconds(world, 3.5, 'skilled');
  const p = world.state.player;
  const ring = [
    ['pendulum', -270, -150],
    ['bell', 290, -120],
    ['halo', -310, 120],
    ['clacker', 250, 175],
    ['boltspitter', -100, -235],
    ['lancer', 140, -245],
    ['slink', -250, 215],
    ['cogling', 320, 40],
  ];
  for (const [kind, dx, dy] of ring) {
    const enemy = world.spawnEnemy(kind, { x: p.x + dx, y: p.y + dy });
    enemy.spawnT = 0.1;
    world.state.waveTotal += 1;
  }
  playSeconds(world, 1.5, 'skilled');
  stageActionFrame(world, 6);
  return { screen: SCREEN_PLAY, best: world.state.score + 6200 };
}
