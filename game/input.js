// input.js — keyboard + mouse. Translates raw events into game intents via
// callbacks supplied by main.js; owns no game rules itself.

export function attachInput(canvas, view, handlers) {
  const toGame = (event) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * view.w,
      y: ((event.clientY - rect.top) / rect.height) * view.h,
    };
  };

  canvas.addEventListener('pointermove', (event) => {
    const p = toGame(event);
    handlers.onAim(p.x, p.y);
  });
  canvas.addEventListener('pointerdown', (event) => {
    const p = toGame(event);
    handlers.onPress(p.x, p.y);
  });
  window.addEventListener('pointerup', () => handlers.onRelease());

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    const key = event.key.toLowerCase();
    if (key === ' ' || key === 'spacebar') { event.preventDefault(); handlers.onPress(-1, -1); }
    else if (key === 'a' || key === 'arrowleft') handlers.onCurl(-1);
    else if (key === 'd' || key === 'arrowright') handlers.onCurl(1);
    else if (key === 'x' || key === 'tab') { event.preventDefault(); handlers.onToggleMode(); }
    else if (key === 's' || key === 'arrowdown') handlers.onSweep(true);
    else if (key === 'r') handlers.onRestart();
    else if (key === 'enter') handlers.onConfirm();
  });
  window.addEventListener('keyup', (event) => {
    const key = event.key.toLowerCase();
    if (key === ' ' || key === 'spacebar') handlers.onRelease();
    else if (key === 's' || key === 'arrowdown') handlers.onSweep(false);
  });
}
