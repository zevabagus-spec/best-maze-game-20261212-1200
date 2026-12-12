// Lantern Deep tuning: one place for every number the game balances on.
export const TILE = 50;               // world pixels per maze cell
export const VIEW_W = 880;            // board canvas size (matches index.html)
export const VIEW_H = 620;
export const PLAYER_SPEED = 4.6;      // cells per second
export const DASH_MULTIPLIER = 1.85;
export const DASH_DRAIN = 0.55;       // stamina per second while dashing
export const DASH_REGEN = 0.28;
export const WISP_SPEED = 1.55;       // cells per second, slower than the player
export const WISP_TOUCH_PENALTY = 5;  // seconds added to the clock
export const LANTERN_RADIUS = 4.6;    // cells of clear sight around the player
export const CHART_RADIUS = 2;        // cells charted onto the map around the player
export const FLARE_RADIUS = 5;        // cells a flare charts at once
export const START_CHALK = 12;
export const START_FLARES = 3;

// Each level grows the maze, adds a wisp and braids in more loops, so deeper
// runs are harder for a reason: longer routes, more patrols, dimmer light.
export function levelSpec(level) {
  const n = Math.max(1, level);
  return {
    cols: Math.min(15 + n * 2, 35),
    rows: Math.min(11 + n * 2, 27),
    wisps: Math.min(1 + Math.floor(n / 2), 6),
    gems: 5 + n,
    braid: Math.min(0.06 + n * 0.02, 0.22),
    lantern: Math.max(LANTERN_RADIUS - (n - 1) * 0.25, 3.1),
  };
}

export const PALETTE = {
  floorA: "#22304f",
  floorB: "#1d2a46",
  floorSeen: "#2b3d63",
  wallTop: "#5b74a8",
  wallFace: "#33476e",
  wallEdge: "#7e97c4",
  gold: "#ffc94d",
  gate: "#ff8a3d",
  teal: "#37e0c8",
  chalk: "#f6ecd4",
  wisp: "#cfe6ff",
};
