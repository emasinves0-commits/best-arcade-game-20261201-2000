// Keyboard + mouse input. Movement is a held vector read every frame (same-frame response);
// one-shot presses (parry, confirm, pause, draft picks) are queued so a press between
// frames is never lost. The mouse position is tracked in logical field coordinates.

export const ACTION_PARRY = 1;
export const ACTION_CONFIRM = 2;
export const ACTION_PAUSE = 4;
export const ACTION_RESTART = 8;

const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const PARRY = new Set(['Space', 'ShiftLeft', 'ShiftRight']);
const CONFIRM = new Set(['Enter', 'Space']);
const PAUSE = new Set(['KeyP', 'Escape']);

export function createInput(canvas, toField) {
  const held = { left: false, right: false, up: false, down: false };
  let actions = 0;
  let pick = -1;
  const mouse = { x: 640, y: 300, down: false, seen: false };

  window.addEventListener('keydown', (event) => {
    if (LEFT.has(event.code)) held.left = true;
    else if (RIGHT.has(event.code)) held.right = true;
    else if (UP.has(event.code)) held.up = true;
    else if (DOWN.has(event.code)) held.down = true;
    else if (PARRY.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PARRY | ACTION_CONFIRM;
    } else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (event.code === 'KeyR') {
      if (!event.repeat) actions |= ACTION_RESTART;
    } else if (event.code === 'Digit1') pick = 0;
    else if (event.code === 'Digit2') pick = 1;
    else if (event.code === 'Digit3') pick = 2;
    else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (LEFT.has(event.code)) held.left = false;
    else if (RIGHT.has(event.code)) held.right = false;
    else if (UP.has(event.code)) held.up = false;
    else if (DOWN.has(event.code)) held.down = false;
  });
  window.addEventListener('blur', () => {
    held.left = held.right = held.up = held.down = false;
    mouse.down = false;
  });

  function updateMouse(event) {
    const point = toField(event.clientX, event.clientY);
    mouse.x = point.x;
    mouse.y = point.y;
    mouse.seen = true;
  }
  canvas.addEventListener('pointermove', updateMouse);
  canvas.addEventListener('pointerdown', (event) => {
    updateMouse(event);
    if (event.button === 2) actions |= ACTION_PARRY;
    else {
      mouse.down = true;
      actions |= ACTION_CONFIRM;
    }
    event.preventDefault();
  });
  canvas.addEventListener('pointerup', () => {
    mouse.down = false;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  return {
    mouse,
    /** Held movement vector, normalised so diagonals are not faster. */
    moveVector() {
      let x = (held.right ? 1 : 0) - (held.left ? 1 : 0);
      let y = (held.down ? 1 : 0) - (held.up ? 1 : 0);
      const length = Math.hypot(x, y);
      if (length > 0) {
        x /= length;
        y /= length;
      }
      return { x, y };
    },
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    takePick() {
      const taken = pick;
      pick = -1;
      return taken;
    },
    clickPoint() {
      return mouse.seen ? { x: mouse.x, y: mouse.y } : null;
    },
  };
}
