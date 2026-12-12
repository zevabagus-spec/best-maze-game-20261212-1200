// Keyboard and mouse state. main.js polls held keys each frame for smooth
// movement; one-shot actions (chalk, flare, pause...) arrive via callbacks.
const MOVE_KEYS = {
  ArrowUp: "up", KeyW: "up",
  ArrowDown: "down", KeyS: "down",
  ArrowLeft: "left", KeyA: "left",
  ArrowRight: "right", KeyD: "right",
};

export function createInput(canvas, handlers) {
  const held = new Set();
  let mouse = null; // {x, y} in canvas pixels, for hover highlight

  window.addEventListener("keydown", (event) => {
    if (MOVE_KEYS[event.code] || event.code === "Space") event.preventDefault();
    if (event.code === "ShiftLeft" || event.code === "ShiftRight") held.add("dash");
    if (event.repeat) return;
    if (MOVE_KEYS[event.code]) held.add(MOVE_KEYS[event.code]);
    if (event.code === "Space") handlers.onChalk();
    if (event.code === "KeyF") handlers.onFlare();
    if (event.code === "KeyR") handlers.onRestart();
    if (event.code === "KeyP" || event.code === "Escape") handlers.onPause();
    if (event.code === "KeyM") handlers.onMute();
    if (event.code === "Enter") handlers.onConfirm();
  });
  window.addEventListener("keyup", (event) => {
    if (MOVE_KEYS[event.code]) held.delete(MOVE_KEYS[event.code]);
    if (event.code === "ShiftLeft" || event.code === "ShiftRight") held.delete("dash");
  });
  window.addEventListener("blur", () => held.clear());

  canvas.addEventListener("mousemove", (event) => {
    const rect = canvas.getBoundingClientRect();
    mouse = {
      x: (event.clientX - rect.left) * (canvas.width / rect.width),
      y: (event.clientY - rect.top) * (canvas.height / rect.height),
    };
  });
  canvas.addEventListener("mouseleave", () => { mouse = null; });
  canvas.addEventListener("click", (event) => {
    const rect = canvas.getBoundingClientRect();
    handlers.onCanvasClick(
      (event.clientX - rect.left) * (canvas.width / rect.width),
      (event.clientY - rect.top) * (canvas.height / rect.height),
    );
  });

  return {
    direction() {
      let dx = 0;
      let dy = 0;
      if (held.has("left")) dx -= 1;
      if (held.has("right")) dx += 1;
      if (held.has("up")) dy -= 1;
      if (held.has("down")) dy += 1;
      return { dx, dy };
    },
    dashing() {
      return held.has("dash");
    },
    mouse() {
      return mouse;
    },
  };
}
