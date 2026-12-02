// Keyboard input: WASD / arrows to drive, Space for the handbrake, plus
// one-shot keys for reset, pause and mute that the race loop polls.

const held = new Set();
const pressed = new Set();

export function installInput() {
  window.addEventListener('keydown', (e) => {
    const key = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) e.preventDefault();
    if (!held.has(key)) pressed.add(key);
    held.add(key);
  });
  window.addEventListener('keyup', (e) => held.delete(e.key.toLowerCase()));
  window.addEventListener('blur', () => held.clear());
}

export function driveInput() {
  const up = held.has('w') || held.has('arrowup');
  const down = held.has('s') || held.has('arrowdown');
  const left = held.has('a') || held.has('arrowleft');
  const right = held.has('d') || held.has('arrowright');
  return {
    throttle: up ? 1 : down ? -1 : 0,
    steer: (right ? 1 : 0) - (left ? 1 : 0),
    handbrake: held.has(' '),
  };
}

// True once per physical press of `key`.
export function consumePress(key) {
  if (!pressed.has(key)) return false;
  pressed.delete(key);
  return true;
}

export function clearPresses() {
  pressed.clear();
}
