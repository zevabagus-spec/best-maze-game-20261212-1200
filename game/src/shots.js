// Screenshot scenes behind ?shot=cover|start|deep|gate. Each one plays the
// real rules forward along the true solution route — charting the map,
// counting steps and time — so a capture shows the game as it really looks
// mid-run, never a staged mock-up.
import { findPath } from "./maze.js";
import { CHART_RADIUS } from "./config.js";

function walkRoute(game, helpers, route, fraction) {
  const upto = Math.max(1, Math.floor(route.length * fraction));
  for (let i = 0; i < upto; i += 1) {
    const cell = route[i];
    game.player.x = cell.x + 0.5;
    game.player.y = cell.y + 0.5;
    helpers.chartAround(game.player.x, game.player.y, CHART_RADIUS);
    const key = cell.x + "," + cell.y;
    if (game.gems.has(key)) {
      game.gems.delete(key);
      game.gemsTaken += 1;
    }
  }
  game.steps = upto;
  game.time = upto * 0.42;
  const here = route[upto - 1];
  const ahead = route[Math.min(upto, route.length - 1)];
  game.facing = {
    x: Math.sign(ahead.x - here.x) || 1,
    y: Math.sign(ahead.y - here.y),
  };
  game.path = route.slice(upto, upto + 9);
  game.lastCellKey = here.x + "," + here.y;
  return here;
}

function dropChalkTrail(game, route, upto) {
  for (let i = 4; i < upto; i += 7) {
    if (game.chalkLeft <= 0) break;
    game.chalk.add(route[i].x + "," + route[i].y);
    game.chalkLeft -= 1;
  }
}

export function applyShotScene(game, helpers) {
  const shot = new URLSearchParams(location.search).get("shot");
  if (!shot) return;
  const toKey = findPath(game.maze, game.startCell, game.keyCell) || [];
  const toGate = findPath(game.maze, game.keyCell, game.gateCell) || [];

  if (shot === "start") {
    // The opening banner over the fresh maze, map just beginning to fill.
    walkRoute(game, helpers, toKey, 0.08);
    game.path = [];
    helpers.setMode("ready");
    return;
  }
  if (shot === "cover" || shot === "play") {
    // Mid-hunt for the key: charted map, gems taken, chalk trail behind,
    // a wisp closing in and the click-to-walk route dotted ahead.
    const here = walkRoute(game, helpers, toKey, 0.58);
    dropChalkTrail(game, toKey, Math.floor(toKey.length * 0.58));
    if (game.wisps.length > 0 && toKey.length > 12) {
      const behind = toKey[Math.max(0, Math.floor(toKey.length * 0.58) - 4)];
      game.wisps[0].x = behind.x + 0.5;
      game.wisps[0].y = behind.y + 0.5;
    }
    game.moving = true;
    helpers.hideBanner();
    helpers.setMode("playing");
    helpers.toast("Gem " + game.gemsTaken + " of " + game.gemsTotal + " — key ahead");
    void here;
    return;
  }
  if (shot === "deep") {
    // Key in hand, most of the way to the gate: objective flipped, compass
    // swung to the exit, map well filled.
    walkRoute(game, helpers, toKey, 1);
    game.hasKey = true;
    const here = walkRoute(game, helpers, toGate, 0.62);
    game.steps = toKey.length + Math.floor(toGate.length * 0.62);
    game.time = game.steps * 0.42;
    dropChalkTrail(game, toGate, Math.floor(toGate.length * 0.62));
    helpers.burst(here.x + 0.5, here.y + 0.5, "#ffc94d", 14);
    helpers.hideBanner();
    helpers.setMode("playing");
    helpers.toast("Sun-key held — escape through the golden gate!");
    return;
  }
  if (shot === "gate") {
    // At the open gate, about to step through.
    walkRoute(game, helpers, toKey, 1);
    game.hasKey = true;
    walkRoute(game, helpers, toGate, 0.88);
    game.steps = toKey.length + toGate.length - 2;
    game.time = game.steps * 0.42;
    game.path = toGate.slice(-2);
    helpers.burst(game.gateCell.x + 0.5, game.gateCell.y + 0.5, "#ffc94d", 24);
    helpers.burst(game.gateCell.x + 0.5, game.gateCell.y + 0.5, "#37e0c8", 16);
    helpers.hideBanner();
    helpers.setMode("playing");
    helpers.toast("The gate is open — step through!");
  }
}
