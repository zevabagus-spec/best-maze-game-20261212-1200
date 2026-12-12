// All drawing: the lantern-lit board, the filling map, and the compass.
// The board camera follows the player; walls are drawn as raised stone with a
// lit top edge so corridors read instantly, even shrunk into a thumbnail.
import { TILE, VIEW_W, VIEW_H, PALETTE } from "./config.js";

export function cameraFor(game) {
  const worldW = game.maze.cols * TILE;
  const worldH = game.maze.rows * TILE;
  const px = game.player.x * TILE;
  const py = game.player.y * TILE;
  return {
    x: Math.max(0, Math.min(px - VIEW_W / 2, Math.max(0, worldW - VIEW_W))),
    y: Math.max(0, Math.min(py - VIEW_H / 2, Math.max(0, worldH - VIEW_H))),
  };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawFloor(ctx, game, cam) {
  for (const cell of game.maze.cells) {
    const x = cell.x * TILE - cam.x;
    const y = cell.y * TILE - cam.y;
    if (x < -TILE || y < -TILE || x > VIEW_W || y > VIEW_H) continue;
    const charted = game.explored.has(cell.x + "," + cell.y);
    ctx.fillStyle = charted
      ? ((cell.x + cell.y) % 2 ? PALETTE.floorSeen : "#31456e")
      : ((cell.x + cell.y) % 2 ? PALETTE.floorA : PALETTE.floorB);
    ctx.fillRect(x, y, TILE, TILE);
    // faint flagstone speckle, stable per cell
    const seed = (cell.x * 73 + cell.y * 149) % 17;
    ctx.fillStyle = "rgba(255,255,255,0.05)";
    ctx.fillRect(x + 6 + seed, y + 8 + (seed * 3) % 24, 3, 3);
    ctx.fillRect(x + TILE - 12 - seed, y + TILE - 14 - (seed * 2) % 18, 2, 2);
  }
}

function drawWalls(ctx, game, cam) {
  const thick = 11;
  ctx.lineCap = "round";
  for (const cell of game.maze.cells) {
    const x = cell.x * TILE - cam.x;
    const y = cell.y * TILE - cam.y;
    if (x < -TILE || y < -TILE || x > VIEW_W + TILE || y > VIEW_H + TILE) continue;
    const segments = [];
    if (cell.n) segments.push([x, y, x + TILE, y]);
    if (cell.w) segments.push([x, y, x, y + TILE]);
    if (cell.x === game.maze.cols - 1 && cell.e) segments.push([x + TILE, y, x + TILE, y + TILE]);
    if (cell.y === game.maze.rows - 1 && cell.s) segments.push([x, y + TILE, x + TILE, y + TILE]);
    for (const [x1, y1, x2, y2] of segments) {
      ctx.strokeStyle = "rgba(0,0,0,0.45)";
      ctx.lineWidth = thick + 5;
      ctx.beginPath(); ctx.moveTo(x1, y1 + 4); ctx.lineTo(x2, y2 + 4); ctx.stroke();
      ctx.strokeStyle = PALETTE.wallFace;
      ctx.lineWidth = thick;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      ctx.strokeStyle = PALETTE.wallTop;
      ctx.lineWidth = thick - 5;
      ctx.beginPath(); ctx.moveTo(x1, y1 - 2); ctx.lineTo(x2, y2 - 2); ctx.stroke();
      ctx.strokeStyle = PALETTE.wallEdge;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x1, y1 - 5); ctx.lineTo(x2, y2 - 5); ctx.stroke();
    }
  }
}

function drawGem(ctx, x, y, time, index) {
  const bob = Math.sin(time * 3 + index) * 3;
  const glow = ctx.createRadialGradient(x, y + bob, 2, x, y + bob, 22);
  glow.addColorStop(0, "rgba(55,224,200,0.55)");
  glow.addColorStop(1, "rgba(55,224,200,0)");
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(x, y + bob, 22, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = PALETTE.teal;
  ctx.beginPath();
  ctx.moveTo(x, y - 11 + bob);
  ctx.lineTo(x + 8, y + bob);
  ctx.lineTo(x, y + 12 + bob);
  ctx.lineTo(x - 8, y + bob);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  ctx.beginPath();
  ctx.moveTo(x, y - 11 + bob);
  ctx.lineTo(x + 8, y + bob);
  ctx.lineTo(x, y + bob);
  ctx.closePath(); ctx.fill();
}

function drawKey(ctx, x, y, time) {
  const bob = Math.sin(time * 2.4) * 3;
  const glow = ctx.createRadialGradient(x, y + bob, 2, x, y + bob, 34);
  glow.addColorStop(0, "rgba(255,201,77,0.75)");
  glow.addColorStop(1, "rgba(255,201,77,0)");
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(x, y + bob, 34, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.arc(x - 8, y + bob, 8, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x - 1, y + bob);
  ctx.lineTo(x + 17, y + bob);
  ctx.moveTo(x + 11, y + bob);
  ctx.lineTo(x + 11, y + 8 + bob);
  ctx.moveTo(x + 17, y + bob);
  ctx.lineTo(x + 17, y + 10 + bob);
  ctx.stroke();
  ctx.fillStyle = "#ffe9b0";
  ctx.font = "800 11px 'Segoe UI', Arial, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("SUN-KEY", x, y + 30 + bob);
}

function drawGate(ctx, game, x, y, time) {
  const open = game.hasKey;
  const pulse = 0.65 + Math.sin(time * 3.2) * 0.2;
  const beam = ctx.createLinearGradient(x, y - 130, x, y + 20);
  beam.addColorStop(0, "rgba(255,170,60,0)");
  beam.addColorStop(1, `rgba(255,170,60,${0.34 * pulse})`);
  ctx.fillStyle = beam;
  ctx.fillRect(x - 17, y - 130, 34, 150);
  const glow = ctx.createRadialGradient(x, y, 4, x, y, 52);
  glow.addColorStop(0, open ? "rgba(120,255,220,0.8)" : "rgba(255,150,60,0.75)");
  glow.addColorStop(1, "rgba(255,150,60,0)");
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(x, y, 52, 0, Math.PI * 2); ctx.fill();
  // stone arch
  ctx.fillStyle = "#6b7fae";
  roundRect(ctx, x - 20, y - 22, 9, 42, 4); ctx.fill();
  roundRect(ctx, x + 11, y - 22, 9, 42, 4); ctx.fill();
  roundRect(ctx, x - 22, y - 30, 44, 12, 6); ctx.fill();
  ctx.fillStyle = open ? "#b8fff0" : "#ffd9a0";
  roundRect(ctx, x - 11, y - 18, 22, 38, 9); ctx.fill();
  if (!open) {
    ctx.strokeStyle = "#8a5a1d";
    ctx.lineWidth = 3;
    for (let i = -1; i <= 1; i += 1) {
      ctx.beginPath(); ctx.moveTo(x + i * 7, y - 16); ctx.lineTo(x + i * 7, y + 18); ctx.stroke();
    }
    ctx.fillStyle = "#5c3a0e";
    ctx.beginPath(); ctx.arc(x, y + 2, 6, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = "#fff2cf";
  ctx.font = "900 13px 'Segoe UI', Arial, sans-serif";
  ctx.textAlign = "center";
  ctx.shadowColor = "rgba(0,0,0,0.8)";
  ctx.shadowBlur = 5;
  ctx.fillText(open ? "EXIT OPEN!" : "EXIT — LOCKED", x, y - 40);
  ctx.shadowBlur = 0;
}

function drawPlayer(ctx, x, y, game, time) {
  const bob = game.moving ? Math.abs(Math.sin(time * 11)) * 3 : Math.sin(time * 2) * 1;
  ctx.fillStyle = "rgba(0,0,0,0.4)";
  ctx.beginPath(); ctx.ellipse(x, y + 16, 14, 5, 0, 0, Math.PI * 2); ctx.fill();
  // cloak
  ctx.fillStyle = "#12836f";
  ctx.beginPath();
  ctx.moveTo(x, y - 18 - bob);
  ctx.quadraticCurveTo(x + 15, y - 4 - bob, x + 12, y + 15 - bob);
  ctx.lineTo(x - 12, y + 15 - bob);
  ctx.quadraticCurveTo(x - 15, y - 4 - bob, x, y - 18 - bob);
  ctx.fill();
  ctx.fillStyle = "#1fbfa5";
  ctx.beginPath();
  ctx.moveTo(x, y - 18 - bob);
  ctx.quadraticCurveTo(x + 9, y - 6 - bob, x + 7, y + 15 - bob);
  ctx.lineTo(x - 2, y + 15 - bob);
  ctx.quadraticCurveTo(x - 4, y - 6 - bob, x, y - 18 - bob);
  ctx.fill();
  // hood + face
  ctx.fillStyle = "#0d5c4e";
  ctx.beginPath(); ctx.arc(x, y - 15 - bob, 10, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#ffd9b3";
  ctx.beginPath(); ctx.arc(x, y - 13 - bob, 6.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#24304a";
  const lookX = game.facing.x * 2;
  const lookY = game.facing.y * 1.5;
  ctx.beginPath(); ctx.arc(x - 2.5 + lookX, y - 14 - bob + lookY, 1.4, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(x + 2.5 + lookX, y - 14 - bob + lookY, 1.4, 0, Math.PI * 2); ctx.fill();
  // lantern in hand
  const lx = x + 15 + game.facing.x * 3;
  const ly = y + 2 - bob + Math.sin(time * 5) * 1.5;
  const glow = ctx.createRadialGradient(lx, ly, 2, lx, ly, 30);
  glow.addColorStop(0, "rgba(255,220,130,0.95)");
  glow.addColorStop(1, "rgba(255,190,70,0)");
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(lx, ly, 30, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#3a2c12";
  roundRect(ctx, lx - 5, ly - 7, 10, 14, 3); ctx.fill();
  ctx.fillStyle = "#ffe9a8";
  roundRect(ctx, lx - 3, ly - 4, 6, 8, 2); ctx.fill();
}

function drawWisp(ctx, x, y, time, index) {
  const sway = Math.sin(time * 3.4 + index * 1.7) * 3;
  const glow = ctx.createRadialGradient(x, y, 2, x, y, 30);
  glow.addColorStop(0, "rgba(190,220,255,0.65)");
  glow.addColorStop(1, "rgba(160,200,255,0)");
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(x, y, 30, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "rgba(225,240,255,0.92)";
  ctx.beginPath();
  ctx.arc(x + sway * 0.3, y - 6, 11, Math.PI, 0);
  ctx.quadraticCurveTo(x + 11, y + 8, x + 6, y + 14 + sway * 0.4);
  ctx.quadraticCurveTo(x + 2, y + 8, x - 2, y + 15 - sway * 0.4);
  ctx.quadraticCurveTo(x - 6, y + 8, x - 11, y + 13 + sway * 0.3);
  ctx.quadraticCurveTo(x - 11, y + 4, x - 11, y - 6);
  ctx.fill();
  ctx.fillStyle = "#27406e";
  ctx.beginPath(); ctx.arc(x - 4, y - 7, 2.2, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(x + 4, y - 7, 2.2, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(x, y - 1, 2.4, 3.2, 0, 0, Math.PI * 2); ctx.fill();
}

export function drawBoard(ctx, game, time) {
  const cam = cameraFor(game);
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = "#0d1526";
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  drawFloor(ctx, game, cam);

  // chalk marks
  ctx.strokeStyle = PALETTE.chalk;
  ctx.lineWidth = 3.5;
  ctx.lineCap = "round";
  for (const mark of game.chalk) {
    const [mx, my] = mark.split(",").map(Number);
    const x = (mx + 0.5) * TILE - cam.x;
    const y = (my + 0.5) * TILE - cam.y;
    ctx.beginPath();
    ctx.moveTo(x - 8, y - 8); ctx.lineTo(x + 8, y + 8);
    ctx.moveTo(x + 8, y - 8); ctx.lineTo(x - 8, y + 8);
    ctx.stroke();
  }

  // click-to-walk route
  if (game.path.length > 0) {
    ctx.fillStyle = "rgba(255,233,176,0.85)";
    game.path.forEach((cell, i) => {
      if (i % 1 !== 0) return;
      const x = (cell.x + 0.5) * TILE - cam.x;
      const y = (cell.y + 0.5) * TILE - cam.y;
      ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fill();
    });
  }
  if (game.hoverCell) {
    const x = game.hoverCell.x * TILE - cam.x;
    const y = game.hoverCell.y * TILE - cam.y;
    ctx.strokeStyle = "rgba(255,233,176,0.8)";
    ctx.lineWidth = 2.5;
    roundRect(ctx, x + 3, y + 3, TILE - 6, TILE - 6, 7);
    ctx.stroke();
  }

  let gemIndex = 0;
  for (const gem of game.gems) {
    const [gx, gy] = gem.split(",").map(Number);
    drawGem(ctx, (gx + 0.5) * TILE - cam.x, (gy + 0.5) * TILE - cam.y, time, gemIndex);
    gemIndex += 1;
  }
  drawWalls(ctx, game, cam);

  // Key and gate draw over the walls so their labels and glow are never
  // clipped by a wall segment — the way out must always read clearly.
  if (!game.hasKey) {
    drawKey(ctx, (game.keyCell.x + 0.5) * TILE - cam.x, (game.keyCell.y + 0.5) * TILE - cam.y, time);
  }
  drawGate(ctx, game, (game.gateCell.x + 0.5) * TILE - cam.x, (game.gateCell.y + 0.5) * TILE - cam.y, time);

  game.wisps.forEach((wisp, i) => {
    drawWisp(ctx, wisp.x * TILE - cam.x, wisp.y * TILE - cam.y, time, i);
  });
  drawPlayer(ctx, game.player.x * TILE - cam.x, game.player.y * TILE - cam.y, game, time);

  // particles + floating score text
  for (const p of game.particles) {
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x * TILE - cam.x, p.y * TILE - cam.y, p.size, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.font = "900 17px 'Segoe UI', Arial, sans-serif";
  ctx.textAlign = "center";
  for (const f of game.floaters) {
    ctx.globalAlpha = Math.max(0, Math.min(1, f.life));
    ctx.fillStyle = f.color;
    ctx.shadowColor = "rgba(0,0,0,0.85)";
    ctx.shadowBlur = 5;
    ctx.fillText(f.text, f.x * TILE - cam.x, f.y * TILE - cam.y);
  }
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;

  // lantern darkness: clear around the player, dim (never black) beyond,
  // so the maze stays readable while the light still feels earned.
  const px = game.player.x * TILE - cam.x;
  const py = game.player.y * TILE - cam.y;
  const radius = game.spec.lantern * TILE * (game.flareFx > 0 ? 1.9 : 1);
  const dark = ctx.createRadialGradient(px, py, radius * 0.35, px, py, radius * 1.55);
  dark.addColorStop(0, "rgba(4,8,18,0)");
  dark.addColorStop(0.62, "rgba(4,8,18,0.16)");
  dark.addColorStop(1, "rgba(4,8,18,0.58)");
  ctx.fillStyle = dark;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const warm = ctx.createRadialGradient(px, py, 8, px, py, radius * 0.8);
  warm.addColorStop(0, "rgba(255,205,110,0.20)");
  warm.addColorStop(1, "rgba(255,205,110,0)");
  ctx.fillStyle = warm;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  if (game.hurtFx > 0) {
    ctx.fillStyle = `rgba(190,40,50,${game.hurtFx * 0.22})`;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
}

export function drawMinimap(ctx, game, time) {
  const size = 264;
  const cell = Math.min(size / game.maze.cols, size / game.maze.rows);
  const ox = (size - cell * game.maze.cols) / 2;
  const oy = (size - cell * game.maze.rows) / 2;
  ctx.clearRect(0, 0, size, size);
  ctx.fillStyle = "#0a1120";
  ctx.fillRect(0, 0, size, size);
  for (const c of game.maze.cells) {
    const charted = game.explored.has(c.x + "," + c.y);
    ctx.fillStyle = charted ? "#46639c" : "#141f38";
    ctx.fillRect(ox + c.x * cell, oy + c.y * cell, cell, cell);
  }
  // walls of charted cells — the map visibly fills in as you explore
  ctx.strokeStyle = "#a9c0e8";
  ctx.lineWidth = Math.max(1.4, cell * 0.16);
  ctx.beginPath();
  for (const c of game.maze.cells) {
    if (!game.explored.has(c.x + "," + c.y)) continue;
    const x = ox + c.x * cell;
    const y = oy + c.y * cell;
    if (c.n) { ctx.moveTo(x, y); ctx.lineTo(x + cell, y); }
    if (c.w) { ctx.moveTo(x, y); ctx.lineTo(x, y + cell); }
    if (c.e) { ctx.moveTo(x + cell, y); ctx.lineTo(x + cell, y + cell); }
    if (c.s) { ctx.moveTo(x, y + cell); ctx.lineTo(x + cell, y + cell); }
  }
  ctx.stroke();
  const dot = (cx, cy, color, r, alpha) => {
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(ox + (cx + 0.5) * cell, oy + (cy + 0.5) * cell, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  };
  for (const gem of game.gems) {
    const [gx, gy] = gem.split(",").map(Number);
    if (game.explored.has(gem)) dot(gx, gy, PALETTE.teal, Math.max(2, cell * 0.22), 1);
  }
  for (const mark of game.chalk) {
    const [mx, my] = mark.split(",").map(Number);
    dot(mx, my, PALETTE.chalk, Math.max(1.6, cell * 0.18), 0.9);
  }
  // gate and key are marked from the start — the way out is worth finding,
  // and a dim marker says "somewhere out there" until you chart it.
  const gateCharted = game.explored.has(game.gateCell.x + "," + game.gateCell.y);
  dot(game.gateCell.x, game.gateCell.y, PALETTE.gate, Math.max(3.4, cell * 0.4), gateCharted ? 1 : 0.55);
  if (!game.hasKey) {
    const keyCharted = game.explored.has(game.keyCell.x + "," + game.keyCell.y);
    dot(game.keyCell.x, game.keyCell.y, PALETTE.gold, Math.max(3, cell * 0.34), keyCharted ? 1 : 0.55);
  }
  const pulse = 1 + Math.sin(time * 5) * 0.18;
  dot(Math.floor(game.player.x), Math.floor(game.player.y), "#ffffff", Math.max(3.4, cell * 0.38) * pulse, 1);
  ctx.strokeStyle = "#2c3d63";
  ctx.lineWidth = 2;
  ctx.strokeRect(ox - 3, oy - 3, cell * game.maze.cols + 6, cell * game.maze.rows + 6);
}

export function drawCompass(ctx, game) {
  const target = game.hasKey ? game.gateCell : game.keyCell;
  const angle = Math.atan2(
    target.y + 0.5 - game.player.y,
    target.x + 0.5 - game.player.x,
  );
  ctx.clearRect(0, 0, 54, 54);
  ctx.fillStyle = "#101a30";
  ctx.beginPath(); ctx.arc(27, 27, 25, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#46587e";
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(27, 27, 25, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = "#b9a888";
  ctx.font = "800 10px Arial, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("N", 27, 13);
  ctx.save();
  ctx.translate(27, 27);
  ctx.rotate(angle);
  ctx.fillStyle = game.hasKey ? PALETTE.gate : PALETTE.gold;
  ctx.beginPath();
  ctx.moveTo(18, 0); ctx.lineTo(-6, -6); ctx.lineTo(-2, 0); ctx.lineTo(-6, 6);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.fillStyle = "#fff";
  ctx.beginPath(); ctx.arc(27, 27, 3, 0, Math.PI * 2); ctx.fill();
}
