// Boot and the one loop: input is read every frame, the world advances in fixed
// 1/60 s steps, and the renderer paints what is there. Screens: title, play,
// paused, game over. Restarts are instant — R or Space on the game-over screen
// drops straight back into wave 1 in the same frame.
//
// ?seed=N fixes the waves. ?shot=cover|boss|draft|end stages that scene, paints
// it twice and sets window.__shotReady for the screenshot tool.

import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_BEAT, EVENT_GRAZE, EVENT_HIT, EVENT_KILL, EVENT_OVER, EVENT_PARRY, EVENT_PERFECT, EVENT_PICKUP, EVENT_SHOOT, EVENT_WAVE_CLEAR } from './world.js';
import { ACTION_CONFIRM, ACTION_PARRY, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off: the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, world);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, renderer.toField);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let lastClick = null;

  world.stageTitleBackdrop();

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    audio.unlock();
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce(`Playing. Wave 1. ${world.state.lives} lives.`);
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    audio.gameOver();
    announce(`Game over. Final score ${world.state.score}. Wave ${world.state.wave}. Press R to play again.`);
  }

  function playEvents(events) {
    if (events & EVENT_SHOOT) audio.shoot();
    if (events & EVENT_PERFECT) audio.perfectParry();
    else if (events & EVENT_PARRY) audio.parry();
    if (events & EVENT_GRAZE) audio.graze();
    if (events & EVENT_KILL) audio.kill();
    if (events & EVENT_PICKUP) audio.pickup();
    if (events & EVENT_HIT) audio.hit();
    if (events & EVENT_BEAT && screen === SCREEN_PLAY) audio.beat(world.state.beatCount % 4 === 0);
    if (events & EVENT_WAVE_CLEAR) {
      audio.waveClear();
      announce(`Wave ${world.state.wave} clear. Draft an upgrade.`);
    }
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM) audio.unlock();
    if (screen === SCREEN_TITLE && actions & ACTION_CONFIRM) startGame();
    else if (screen === SCREEN_OVER && actions & (ACTION_RESTART | ACTION_CONFIRM)) startGame();
    else if (screen === SCREEN_PLAY && actions & ACTION_PAUSE) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (screen === SCREEN_PAUSED && actions & (ACTION_PAUSE | ACTION_CONFIRM)) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
    return actions;
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const actions = handleActions();

    if (screen === SCREEN_TITLE) {
      // Harmless backdrop: machines wander, nothing scores, nothing hurts.
      world.step(STEP, { move: { x: 0, y: 0 }, aim: null, firing: false, parry: false, pick: -1, click: null }, true);
      renderer.draw(world.state, screen, best, world);
      return;
    }
    if (screen !== SCREEN_PLAY) {
      accumulator = 0;
      renderer.draw(world.state, screen, best, world);
      return;
    }

    const click = input.clickPoint();
    const clickChanged = click && (!lastClick || click.x !== lastClick.x || click.y !== lastClick.y);
    lastClick = click;
    let firstStep = true;
    while (accumulator >= STEP && screen === SCREEN_PLAY) {
      const controls = {
        move: input.moveVector(),
        aim: input.mouse.seen ? { x: input.mouse.x, y: input.mouse.y } : null,
        firing: input.mouse.down,
        parry: firstStep && Boolean(actions & ACTION_PARRY),
        pick: firstStep ? input.takePick() : -1,
        click: firstStep && clickChanged && input.mouse.down ? click : null,
      };
      firstStep = false;
      const events = world.step(STEP, controls, false);
      playEvents(events);
      if (events & EVENT_HIT && !(events & EVENT_OVER)) {
        announce(`Hit by ${world.state.lastHitCause}. ${world.state.lives} ${world.state.lives === 1 ? 'life' : 'lives'} left.`);
      }
      if (events & EVENT_OVER) {
        endGame();
        break;
      }
      accumulator -= STEP;
    }
    renderer.draw(world.state, screen, best, world);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Pip and the Clockwork Swarm. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
