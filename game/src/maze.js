// Maze generation and route-finding. Cells hold four wall flags; a recursive
// backtracker carves a perfect maze, then braiding knocks out extra walls so
// loops exist and a wrong turn is a detour, not always a dead end.
export const DIRS = [
  { dx: 0, dy: -1, wall: "n", opposite: "s" },
  { dx: 1, dy: 0, wall: "e", opposite: "w" },
  { dx: 0, dy: 1, wall: "s", opposite: "n" },
  { dx: -1, dy: 0, wall: "w", opposite: "e" },
];

export function generateMaze(cols, rows, braid, rng) {
  const cells = [];
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      cells.push({ x, y, n: true, e: true, s: true, w: true, visited: false });
    }
  }
  const at = (x, y) => (x < 0 || y < 0 || x >= cols || y >= rows ? null : cells[y * cols + x]);
  const stack = [at(0, 0)];
  stack[0].visited = true;
  while (stack.length > 0) {
    const cell = stack[stack.length - 1];
    const options = DIRS.filter((d) => {
      const next = at(cell.x + d.dx, cell.y + d.dy);
      return next && !next.visited;
    });
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const dir = rng.pick(options);
    const next = at(cell.x + dir.dx, cell.y + dir.dy);
    cell[dir.wall] = false;
    next[dir.opposite] = false;
    next.visited = true;
    stack.push(next);
  }
  // Braid: remove a share of remaining interior walls to create loops.
  for (const cell of cells) {
    for (const dir of DIRS) {
      const next = at(cell.x + dir.dx, cell.y + dir.dy);
      if (next && cell[dir.wall] && rng.next() < braid) {
        cell[dir.wall] = false;
        next[dir.opposite] = false;
      }
    }
  }
  return { cols, rows, cells, at };
}

export function openNeighbours(maze, cell) {
  const result = [];
  for (const dir of DIRS) {
    if (!cell[dir.wall]) {
      const next = maze.at(cell.x + dir.dx, cell.y + dir.dy);
      if (next) result.push(next);
    }
  }
  return result;
}

// Breadth-first distances from one cell; used to place the key and gate far
// apart, to walk click-to-move routes, and to steer the wisps.
export function distancesFrom(maze, start) {
  const dist = new Map();
  const queue = [start];
  dist.set(start, 0);
  for (let head = 0; head < queue.length; head += 1) {
    const cell = queue[head];
    for (const next of openNeighbours(maze, cell)) {
      if (!dist.has(next)) {
        dist.set(next, dist.get(cell) + 1);
        queue.push(next);
      }
    }
  }
  return dist;
}

export function findPath(maze, start, goal) {
  if (start === goal) return [start];
  const cameFrom = new Map([[start, null]]);
  const queue = [start];
  for (let head = 0; head < queue.length; head += 1) {
    const cell = queue[head];
    for (const next of openNeighbours(maze, cell)) {
      if (cameFrom.has(next)) continue;
      cameFrom.set(next, cell);
      if (next === goal) {
        const path = [goal];
        let cursor = cell;
        while (cursor) {
          path.unshift(cursor);
          cursor = cameFrom.get(cursor);
        }
        return path;
      }
      queue.push(next);
    }
  }
  return null;
}

export function farthestCell(distances) {
  let best = null;
  let bestDist = -1;
  for (const [cell, dist] of distances) {
    if (dist > bestDist) {
      best = cell;
      bestDist = dist;
    }
  }
  return best;
}

export function deadEnds(maze) {
  return maze.cells.filter((cell) => openNeighbours(maze, cell).length === 1);
}
