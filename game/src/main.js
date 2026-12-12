// Lantern Deep — game state and rules. Rendering lives in render.js, maze
// maths in maze.js; this file wires them to input, HUD and the clock.
import {
  TILE, PLAYER_SPEED, DASH_MULTIPLIER, DASH_DRAIN, DASH_REGEN,
  WISP_SPEED, WISP_TOUCH_PENALTY, CHART_RADIUS, FLARE_RADIUS,
  START_CHALK, START_FLARES, levelSpec,
} from "./config.js";
import { makeRandom, seedFromUrl } from "./random.js";
import {
  generateMaze, distancesFrom, findPath, farthestCell, deadEnds, openNeighbours,
} from "./maze.js";
import { createInput } from "./input.js";
import { drawBoard, drawMinimap, drawCompass, cameraFor } from "./render.js";
import * as sound from "./audio.js";
import { applyShotScene } from "./shots.js";

const board = document.getElementById("board");
const boardCtx = board.getContext("2d");
const minimapCtx = document.getElementById("minimap").getContext("2d");
const compassCtx = document.getElementById("compass").getContext("2d");
const el = (id) => document.getElementById(id);

const baseSeed = seedFromUrl();
let game = null;
let lastBumpAt = 0;
let toastTimer = 0;

function wallSegments(maze) {
  const segments = [];
  for (const cell of maze.cells) {
    if (cell.n) segments.push([cell.x, cell.y, cell.x + 1, cell.y]);
    if (cell.w) segments.push([cell.x, cell.y, cell.x, cell.y + 1]);
    if (cell.x === maze.cols - 1 && cell.e) segments.push([cell.x + 1, cell.y, cell.x + 1, cell.y + 1]);
    if (cell.y === maze.rows - 1 && cell.s) segments.push([cell.x, cell.y + 1, cell.x + 1, cell.y + 1]);
  }
  return segments;
}

function newGame(level, seed) {
  const spec = levelSpec(level);
  const rng = makeRandom(seed + level * 7919);
  const maze = generateMaze(spec.cols, spec.rows, spec.braid, rng);
  const start = maze.at(0, spec.rows - 1);
  const fromStart = distancesFrom(maze, start);
  const gate = farthestCell(fromStart);
  const fromGate = distancesFrom(maze, gate);
  // The key sits far from both start and gate, so the run is a real detour:
  // out to the key, then back across the maze to the way out.
  let key = start;
  let keyScore = -1;
  for (const cell of maze.cells) {
    if (cell === gate || cell === start) continue;
    const score = Math.min(fromStart.get(cell) || 0, fromGate.get(cell) || 0)
      + (fromStart.get(cell) || 0) * 0.35;
    if (score > keyScore) { keyScore = score; key = cell; }
  }
  // Half the gems reward exploring dead ends; half sit in open corridors so
  // a good route still sparkles. Both kinds are marked on the charted map.
  const deadEndSpots = rng.shuffle(deadEnds(maze).filter((c) => c !== start && c !== gate && c !== key));
  const corridorSpots = rng.shuffle(maze.cells.filter(
    (c) => c !== start && c !== gate && c !== key && (fromStart.get(c) || 0) > 4,
  ));
  const gems = new Set();
  for (const cell of deadEndSpots) {
    if (gems.size >= Math.ceil(spec.gems / 2)) break;
    gems.add(cell.x + "," + cell.y);
  }
  for (const cell of corridorSpots) {
    if (gems.size >= spec.gems) break;
    gems.add(cell.x + "," + cell.y);
  }
  while (gems.size < spec.gems) {
    const cell = rng.pick(maze.cells);
    if (cell !== start && cell !== gate && cell !== key) gems.add(cell.x + "," + cell.y);
  }
  const wispSpots = rng.shuffle(maze.cells.filter(
    (c) => (fromStart.get(c) || 0) > spec.cols * 0.55 && c !== gate,
  ));
  const wisps = wispSpots.slice(0, spec.wisps).map((cell) => ({
    x: cell.x + 0.5, y: cell.y + 0.5, path: [], repath: Math.random() * 0.6, wander: null,
  }));

  game = {
    level, seed, spec, maze, rng,
    segments: wallSegments(maze),
    startCell: start, gateCell: gate, keyCell: key,
    player: { x: start.x + 0.5, y: start.y + 0.5 },
    facing: { x: 1, y: 0 },
    moving: false,
    mode: "ready",
    time: 0, steps: 0, penalty: 0,
    gems, gemsTotal: gems.size, gemsTaken: 0,
    hasKey: false,
    explored: new Set(),
    chalk: new Set(), chalkLeft: START_CHALK,
    flaresLeft: START_FLARES, flareFx: 0, hurtFx: 0,
    stamina: 1,
    wisps, wispCooldown: 0,
    path: [], hoverCell: null,
    particles: [], floaters: [],
    lastCellKey: start.x + "," + start.y,
    chartedPercent: 0,
  };
  chartAround(game.player.x, game.player.y, CHART_RADIUS);
  el("seed-label").textContent = "Maze seed " + seed + " · level " + level;
  showBanner(
    "Lantern Deep",
    "Level " + level + ": a " + spec.cols + "×" + spec.rows + " maze. "
      + "Find the sun-key, grab the teal gems, dodge the pale wisps (+"
      + WISP_TOUCH_PENALTY + "s a touch), and escape through the golden gate. "
      + "Your map fills in as you explore.",
    "Enter the maze",
  );
  updateHud();
}

function chartAround(cx, cy, radius) {
  const r = Math.ceil(radius);
  for (let y = Math.floor(cy) - r; y <= Math.floor(cy) + r; y += 1) {
    for (let x = Math.floor(cx) - r; x <= Math.floor(cx) + r; x += 1) {
      if (x < 0 || y < 0 || x >= game.maze.cols || y >= game.maze.rows) continue;
      if (Math.hypot(x + 0.5 - cx, y + 0.5 - cy) <= radius + 0.4) {
        game.explored.add(x + "," + y);
      }
    }
  }
  game.chartedPercent = Math.round((game.explored.size / game.maze.cells.length) * 100);
}

function collides(x, y) {
  const radius = 0.3;
  for (const [x1, y1, x2, y2] of game.segments) {
    if (Math.abs(x1 - x) > 1.4 && Math.abs(x2 - x) > 1.4) continue;
    if (Math.abs(y1 - y) > 1.4 && Math.abs(y2 - y) > 1.4) continue;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy)));
    if (Math.hypot(x - (x1 + t * dx), y - (y1 + t * dy)) < radius) return true;
  }
  return false;
}

function burst(x, y, color, count) {
  for (let i = 0; i < count; i += 1) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 0.6 + Math.random() * 1.8;
    game.particles.push({
      x, y,
      vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 0.7,
      life: 0.7 + Math.random() * 0.5, size: 2 + Math.random() * 3, color,
    });
  }
}

function floater(x, y, text, color) {
  game.floaters.push({ x, y, text, color, life: 1.4 });
}

function toast(text) {
  const node = el("toast");
  node.textContent = text;
  node.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { node.hidden = true; }, 2600);
}

function showBanner(title, text, button) {
  el("banner-title").textContent = title;
  el("banner-text").textContent = text;
  el("banner-button").textContent = button;
  el("banner").hidden = false;
}

function hideBanner() {
  el("banner").hidden = true;
}

export function formatTime(seconds) {
  const mins = Math.floor(seconds / 60);
  const secs = seconds - mins * 60;
  return mins + ":" + secs.toFixed(1).padStart(4, "0");
}

function score() {
  return Math.max(0, Math.round(
    game.gemsTaken * 150
    + game.explored.size * 2
    + (game.hasKey ? 250 : 0)
    - game.time * 2
    - game.steps,
  ));
}

function updateHud() {
  el("hud-level").textContent = game.level;
  el("hud-time").textContent = formatTime(game.time + game.penalty);
  el("hud-steps").textContent = game.steps;
  el("hud-gems").textContent = game.gemsTaken + "/" + game.gemsTotal;
  el("hud-score").textContent = score();
  el("map-percent").textContent = game.chartedPercent + "% charted";
  el("tool-chalk").textContent = "x" + game.chalkLeft;
  el("tool-flare").textContent = "x" + game.flaresLeft;
  el("dash-fill").style.width = Math.round(game.stamina * 100) + "%";
  const keyState = el("key-state");
  if (game.hasKey) {
    keyState.classList.add("open");
    el("key-text").textContent = "Sun-key held — the golden gate is open!";
    el("objective").textContent = "Escape through the golden gate before the wisps tax your clock.";
    el("compass-text").textContent = "The needle points to the golden gate.";
  } else {
    keyState.classList.remove("open");
    el("key-text").textContent = "Gate locked — key not found";
    el("objective").textContent = "Take the sun-key, then escape through the golden gate.";
    el("compass-text").textContent = "The needle points to the key.";
  }
}

function playerCell() {
  return game.maze.at(
    Math.max(0, Math.min(game.maze.cols - 1, Math.floor(game.player.x))),
    Math.max(0, Math.min(game.maze.rows - 1, Math.floor(game.player.y))),
  );
}

function onEnterCell(cell) {
  game.steps += 1;
  chartAround(game.player.x, game.player.y, CHART_RADIUS);
  const key = cell.x + "," + cell.y;
  if (game.gems.has(key)) {
    game.gems.delete(key);
    game.gemsTaken += 1;
    burst(cell.x + 0.5, cell.y + 0.5, "#37e0c8", 16);
    floater(cell.x + 0.5, cell.y + 0.2, "+150 gem", "#7ff5e2");
    sound.playGem();
    toast("Gem " + game.gemsTaken + " of " + game.gemsTotal);
  }
  if (!game.hasKey && cell === game.keyCell) {
    game.hasKey = true;
    burst(cell.x + 0.5, cell.y + 0.5, "#ffc94d", 30);
    floater(cell.x + 0.5, cell.y + 0.1, "SUN-KEY!", "#ffe9b0");
    sound.playKey();
    toast("Sun-key taken — the golden gate is open!");
  }
  if (cell === game.gateCell) {
    if (game.hasKey) winLevel();
    else {
      toast("Locked. The gate needs the sun-key.");
      sound.playBump();
    }
  }
}

function winLevel() {
  game.mode = "won";
  const total = game.time + game.penalty;
  burst(game.gateCell.x + 0.5, game.gateCell.y + 0.5, "#ffc94d", 46);
  burst(game.gateCell.x + 0.5, game.gateCell.y + 0.5, "#37e0c8", 30);
  sound.playWin();
  let bestLine = "";
  try {
    const storeKey = "lantern-deep-best-" + game.level;
    const previous = Number(localStorage.getItem(storeKey));
    if (!previous || total < previous) {
      localStorage.setItem(storeKey, String(total));
      bestLine = " New best for level " + game.level + "!";
    }
    el("best").textContent = "Best escape (level " + game.level + "): "
      + formatTime(Math.min(previous || total, total));
  } catch (err) {
    bestLine = "";
  }
  showBanner(
    "You escaped!",
    "Level " + game.level + " cleared in " + formatTime(total) + " with "
      + game.steps + " steps, " + game.gemsTaken + "/" + game.gemsTotal
      + " gems and " + game.chartedPercent + "% of the map charted. Score "
      + (score() + 1000) + "." + bestLine
      + " The next maze is bigger, dimmer, and better patrolled.",
    "Deeper — level " + (game.level + 1),
  );
}

function movePlayer(dt) {
  const dir = input.direction();
  let vx = 0;
  let vy = 0;
  if (dir.dx !== 0 || dir.dy !== 0) {
    game.path = [];
    const length = Math.hypot(dir.dx, dir.dy);
    vx = dir.dx / length;
    vy = dir.dy / length;
  } else if (game.path.length > 0) {
    const target = game.path[0];
    const tx = target.x + 0.5 - game.player.x;
    const ty = target.y + 0.5 - game.player.y;
    const dist = Math.hypot(tx, ty);
    if (dist < 0.08) {
      game.path.shift();
    } else {
      vx = tx / dist;
      vy = ty / dist;
    }
  }
  game.moving = vx !== 0 || vy !== 0;
  if (!game.moving) {
    game.stamina = Math.min(1, game.stamina + DASH_REGEN * dt);
    return;
  }
  game.facing = { x: vx, y: vy };
  const dashing = input.dashing() && game.stamina > 0.02;
  if (dashing) game.stamina = Math.max(0, game.stamina - DASH_DRAIN * dt);
  else game.stamina = Math.min(1, game.stamina + DASH_REGEN * dt);
  const speed = PLAYER_SPEED * (dashing ? DASH_MULTIPLIER : 1);
  const nextX = game.player.x + vx * speed * dt;
  const nextY = game.player.y + vy * speed * dt;
  let blocked = false;
  if (!collides(nextX, game.player.y)) game.player.x = nextX;
  else blocked = true;
  if (!collides(game.player.x, nextY)) game.player.y = nextY;
  else blocked = true;
  if (blocked && performance.now() - lastBumpAt > 260) {
    lastBumpAt = performance.now();
    sound.playBump();
  }
  const cell = playerCell();
  const key = cell.x + "," + cell.y;
  if (key !== game.lastCellKey) {
    game.lastCellKey = key;
    sound.playStep();
    onEnterCell(cell);
  }
}

function moveWisps(dt) {
  game.wispCooldown = Math.max(0, game.wispCooldown - dt);
  for (const wisp of game.wisps) {
    wisp.repath -= dt;
    if (wisp.repath <= 0) {
      wisp.repath = 0.7;
      const wispCell = game.maze.at(
        Math.max(0, Math.min(game.maze.cols - 1, Math.floor(wisp.x))),
        Math.max(0, Math.min(game.maze.rows - 1, Math.floor(wisp.y))),
      );
      const distToPlayer = Math.hypot(wisp.x - game.player.x, wisp.y - game.player.y);
      if (distToPlayer < 7) {
        // Hunt: route through corridors toward the player.
        wisp.path = (findPath(game.maze, wispCell, playerCell()) || []).slice(1);
      } else {
        // Drift: wander to a random reachable neighbour chain.
        let cursor = wispCell;
        const route = [];
        for (let i = 0; i < 5; i += 1) {
          const options = openNeighbours(game.maze, cursor);
          if (options.length === 0) break;
          cursor = game.rng.pick(options);
          route.push(cursor);
        }
        wisp.path = route;
      }
    }
    if (wisp.path.length > 0) {
      const target = wisp.path[0];
      const tx = target.x + 0.5 - wisp.x;
      const ty = target.y + 0.5 - wisp.y;
      const dist = Math.hypot(tx, ty);
      if (dist < 0.07) wisp.path.shift();
      else {
        wisp.x += (tx / dist) * WISP_SPEED * dt;
        wisp.y += (ty / dist) * WISP_SPEED * dt;
      }
    }
    const touch = Math.hypot(wisp.x - game.player.x, wisp.y - game.player.y);
    if (touch < 0.55 && game.wispCooldown === 0 && game.mode === "playing") {
      game.wispCooldown = 2.2;
      game.penalty += WISP_TOUCH_PENALTY;
      game.hurtFx = 1;
      floater(game.player.x, game.player.y - 0.7, "+" + WISP_TOUCH_PENALTY + "s wisp!", "#ffb3a0");
      burst(game.player.x, game.player.y, "#cfe6ff", 18);
      sound.playWisp();
      toast("A wisp brushed you: +" + WISP_TOUCH_PENALTY + " seconds");
      // The wisp recoils to a far corridor so one touch is one penalty.
      const far = game.maze.cells.filter(
        (c) => Math.hypot(c.x - game.player.x, c.y - game.player.y) > 8,
      );
      if (far.length > 0) {
        const spot = game.rng.pick(far);
        wisp.x = spot.x + 0.5;
        wisp.y = spot.y + 0.5;
        wisp.path = [];
      }
    }
  }
}

function updateFx(dt) {
  game.flareFx = Math.max(0, game.flareFx - dt);
  game.hurtFx = Math.max(0, game.hurtFx - dt * 1.6);
  for (const p of game.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 2.2 * dt;
    p.life -= dt;
  }
  game.particles = game.particles.filter((p) => p.life > 0);
  for (const f of game.floaters) {
    f.y -= dt * 0.55;
    f.life -= dt;
  }
  game.floaters = game.floaters.filter((f) => f.life > 0);
}

function confirmBanner() {
  if (game.mode === "ready") {
    game.mode = "playing";
    hideBanner();
    sound.playClick();
  } else if (game.mode === "won") {
    newGame(game.level + 1, baseSeed);
    game.mode = "playing";
    hideBanner();
    sound.playClick();
  } else if (game.mode === "paused") {
    game.mode = "playing";
    hideBanner();
  }
}

const input = createInput(board, {
  onChalk() {
    if (game.mode !== "playing") return;
    const cell = playerCell();
    const key = cell.x + "," + cell.y;
    if (game.chalk.has(key)) {
      game.chalk.delete(key);
      game.chalkLeft += 1;
    } else if (game.chalkLeft > 0) {
      game.chalk.add(key);
      game.chalkLeft -= 1;
      sound.playChalk();
      floater(cell.x + 0.5, cell.y + 0.1, "chalk", "#f6ecd4");
    } else {
      toast("No chalk left");
    }
    updateHud();
  },
  onFlare() {
    if (game.mode !== "playing") return;
    if (game.flaresLeft <= 0) {
      toast("No flares left");
      return;
    }
    game.flaresLeft -= 1;
    game.flareFx = 1.6;
    chartAround(game.player.x, game.player.y, FLARE_RADIUS);
    burst(game.player.x, game.player.y, "#ffe9a8", 26);
    sound.playFlare();
    toast("Flare! Map charted to " + game.chartedPercent + "%");
    updateHud();
  },
  onRestart() {
    const level = game.level;
    newGame(level, baseSeed + Math.floor(Math.random() * 100000));
    game.mode = "playing";
    hideBanner();
    toast("A fresh maze, level " + level);
  },
  onPause() {
    if (game.mode === "playing") {
      game.mode = "paused";
      showBanner("Paused", "The lantern waits. Time so far: "
        + formatTime(game.time + game.penalty) + ", " + game.steps + " steps.", "Keep going");
    } else if (game.mode === "paused") {
      confirmBanner();
    }
  },
  onMute() {
    sound.setMuted(!sound.isMuted());
    toast(sound.isMuted() ? "Sound off" : "Sound on");
  },
  onConfirm() {
    confirmBanner();
  },
  onCanvasClick(px, py) {
    if (game.mode !== "playing") return;
    const cam = cameraFor(game);
    const cell = game.maze.at(Math.floor((px + cam.x) / TILE), Math.floor((py + cam.y) / TILE));
    if (!cell) return;
    const route = findPath(game.maze, playerCell(), cell);
    if (route && route.length > 1) {
      game.path = route.slice(1);
      sound.playClick();
    }
  },
});
el("banner-button").addEventListener("click", confirmBanner);

let previous = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - previous) / 1000);
  previous = now;
  const time = now / 1000;
  if (game.mode === "playing") {
    game.time += dt;
    movePlayer(dt);
    moveWisps(dt);
    chartAround(game.player.x, game.player.y, CHART_RADIUS);
  }
  updateFx(dt);
  const mouse = input.mouse();
  if (mouse && game.mode === "playing") {
    const cam = cameraFor(game);
    game.hoverCell = game.maze.at(
      Math.floor((mouse.x + cam.x) / TILE),
      Math.floor((mouse.y + cam.y) / TILE),
    );
  } else {
    game.hoverCell = null;
  }
  drawBoard(boardCtx, game, time);
  drawMinimap(minimapCtx, game, time);
  drawCompass(compassCtx, game);
  updateHud();
  requestAnimationFrame(frame);
}

newGame(1, baseSeed);
try {
  const best = Number(localStorage.getItem("lantern-deep-best-1"));
  if (best) el("best").textContent = "Best escape (level 1): " + formatTime(best);
} catch (err) {
  // Storage can be unavailable (private mode); the game plays the same.
}
applyShotScene(game, {
  chartAround,
  hideBanner,
  showBanner,
  toast,
  burst,
  formatTime,
  setMode(mode) { game.mode = mode; },
  refresh: updateHud,
});
updateHud();
requestAnimationFrame(frame);
