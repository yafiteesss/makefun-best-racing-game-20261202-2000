// Keyboard and mouse: WASD/arrows to drive, Space to drift, R to reset,
// P to pause, Enter to start. The mouse clicks the buttons render.js draws.
// Keys are read as a live set, so main.js can poll them every step.
const KEYS = new Set();
const KEYMAP = {
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  Space: 'drift',
  KeyR: 'reset',
  KeyP: 'pause',
  Enter: 'confirm',
};

export function installInput(canvas, onClick) {
  window.addEventListener('keydown', (event) => {
    const name = KEYMAP[event.code];
    if (name) {
      KEYS.add(name);
      if (name === 'drift' || name === 'confirm') event.preventDefault();
    }
  });
  window.addEventListener('keyup', (event) => {
    const name = KEYMAP[event.code];
    if (name) KEYS.delete(name);
  });
  window.addEventListener('blur', () => KEYS.clear());
  canvas.addEventListener('click', (event) => {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    onClick((event.clientX - rect.left) * scaleX, (event.clientY - rect.top) * scaleY);
  });
}

/** The driving input for this step: throttle -1..1, steer -1..1, drift. */
export function driveInput() {
  const throttle = (KEYS.has('up') ? 1 : 0) + (KEYS.has('down') ? -1 : 0);
  const steer = (KEYS.has('right') ? 1 : 0) + (KEYS.has('left') ? -1 : 0);
  return { throttle, steer, drift: KEYS.has('drift') };
}

/** True once for a key pressed since the last check (reset, pause, confirm). */
const consumed = new Set();
export function pressed(name) {
  if (KEYS.has(name) && !consumed.has(name)) {
    consumed.add(name);
    return true;
  }
  if (!KEYS.has(name)) consumed.delete(name);
  return false;
}
