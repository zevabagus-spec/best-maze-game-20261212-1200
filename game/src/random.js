// A tiny seeded random source, so a seed in the URL always builds the same maze.
export function makeRandom(seed) {
  let state = (seed >>> 0) || 1;
  const next = () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    state >>>= 0;
    return state / 4294967296;
  };
  return {
    next,
    int(limit) {
      return Math.floor(next() * limit);
    },
    pick(list) {
      return list[Math.floor(next() * list.length)];
    },
    shuffle(list) {
      const copy = list.slice();
      for (let i = copy.length - 1; i > 0; i -= 1) {
        const j = Math.floor(next() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy;
    },
  };
}

export function seedFromUrl() {
  const params = new URLSearchParams(location.search);
  const raw = Number(params.get("seed"));
  if (Number.isFinite(raw) && raw > 0) return Math.floor(raw);
  return Math.floor(Math.random() * 900000) + 1000;
}
