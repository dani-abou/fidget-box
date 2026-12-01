// Jelly Gates rules, free of the DOM so the level maker and tests share them.
//
// A board is a grid of floor ('.') and wall ('#') cells. Blocks are shapes of
// cells with a colour. Drag a block and it slides through free floor. When it
// touches a gate (a coloured gap in the wall) of its colour and fits through
// it, it leaves the board. Clear every block to win.
//
// Extras, each optional on a level:
//   block.ice   frozen: can't move until that many blocks have left
//   block.axis  'h' or 'v': only slides that way
//   block.layers layered: more colours underneath, outermost first. Each gate of
//               the showing colour peels one off; the last one needs its own gate
//   block.link  linked: jellies with the same link move as one piece. When one
//               of them goes out through its gate, the rest come apart
//   block.key / block.lock   a chained block (lock) moves once the block with
//               the same key has left
//   gate.ice    frozen gate: opens once that many blocks have left
//   crates      [{ cells, n }]: in the way until n blocks have left
export const DIRS = { up: [-1, 0], down: [1, 0], left: [0, -1], right: [0, 1] };

export function makeState(L) {
  return {
    L, out: 0, // blocks that have left
    blocks: L.blocks.map(({ inner, ...b }) => ({ ...b, cells: b.cells.map(c => [...c]), layers: [...(b.layers || (inner ? [inner] : []))] })),
  };
}

// ---- linked pieces: a group moves as one, anchored on the block you hold ----
/** The jellies that move with block i (itself first). */
export const group = (S, i) => { const b = S.blocks[i]; return b.link ? [i, ...S.blocks.map((x, j) => j).filter(j => j !== i && !S.blocks[j].gone && S.blocks[j].link === b.link)] : [i]; };
/** The group's cells relative to block i's top-left. */
export const groupCells = (S, i) => { const b = S.blocks[i]; return group(S, i).flatMap(j => { const m = S.blocks[j]; return m.cells.map(([dr, dc]) => [m.r - b.r + dr, m.c - b.c + dc]); }); };
/** 'h', 'v', 'x' (members disagree: it can't move) or undefined. */
const groupAxis = (S, i) => { const ax = new Set(group(S, i).map(j => S.blocks[j].axis).filter(Boolean)); return ax.size > 1 ? 'x' : [...ax][0]; };
/** Move block i, and everything linked to it, so i's top-left is (r, c). */
export function moveGroup(S, i, r, c) {
  const b = S.blocks[i], dr = r - b.r, dc = c - b.c;
  for (const j of group(S, i)) { S.blocks[j].r += dr; S.blocks[j].c += dc; }
}
export const groupLocked = (S, i) => group(S, i).some(j => locked(S, S.blocks[j]));

const cellsAt = (b, r = b.r, c = b.c) => b.cells.map(([dr, dc]) => [r + dr, c + dc]);
export const floorAt = (L, r, c) => r >= 0 && c >= 0 && r < L.h && c < L.w && L.floor[r][c] === '.';
export const crateUp = (S, cr) => S.out < cr.n;

/** Occupancy grid of everything that blocks movement, except block(s) `skip` (an index or a list). */
export function occupancy(S, skip) {
  const { L } = S, o = new Int16Array(L.w * L.h).fill(-1), skipSet = new Set([].concat(skip ?? []));
  for (let r = 0; r < L.h; r++) for (let c = 0; c < L.w; c++) if (L.floor[r][c] !== '.') o[r * L.w + c] = -2;
  for (const cr of L.crates || []) if (crateUp(S, cr)) for (const [r, c] of cr.cells) o[r * L.w + c] = -3;
  S.blocks.forEach((b, i) => { if (!skipSet.has(i) && !b.gone) for (const [r, c] of cellsAt(b)) o[r * L.w + c] = i; });
  return o;
}

export const locked = (S, b) => (b.ice && S.out < b.ice) || (b.lock && S.blocks.some(k => k.key === b.lock && !k.gone));
export const canMove = (S, i) => !S.blocks[i].gone && !locked(S, S.blocks[i]);

/** Every top-left the block can slide to from where it is: Map key r*W+c -> previous key (a BFS tree). */
export function reachable(S, i, occ = occupancy(S, group(S, i))) {
  const b = S.blocks[i], { L } = S, W = L.w, prev = new Map([[b.r * W + b.c, -1]]), q = [[b.r, b.c]], gc = groupCells(S, i), axis = groupAxis(S, i);
  const fits = (r, c) => gc.every(([dr, dc]) => { const rr = r + dr, cc = c + dc; return rr >= 0 && cc >= 0 && rr < L.h && cc < L.w && occ[rr * W + cc] === -1; });
  if (axis === 'x') return prev;
  for (let k = 0; k < q.length; k++) {
    const [r, c] = q[k];
    for (const [name, [dr, dc]] of Object.entries(DIRS)) {
      if (axis === 'h' && dr) continue;
      if (axis === 'v' && dc) continue;
      const nr = r + dr, nc = c + dc, key = nr * W + nc;
      if (!prev.has(key) && fits(nr, nc)) { prev.set(key, r * W + c); q.push([nr, nc]); }
    }
  }
  return prev;
}

/** The colour that a gate would take from this block right now (its outer layer first). */
export const showing = b => b.color;

/**
 * Can block i leave through gate g from where it stands? It must be the gate's
 * colour, the gate must be open, it must lie right against it with its whole
 * width inside the gap, and it must be able to slide straight out.
 */
export function fitsGate(S, i, g, occ = occupancy(S, i), extra = null) {
  const b = S.blocks[i], { L } = S;
  if (b.gone || showing(b) !== g.color || (g.ice && S.out < g.ice)) return false;
  if (b.axis === 'h' && (g.side === 'up' || g.side === 'down')) return false;
  if (b.axis === 'v' && (g.side === 'left' || g.side === 'right')) return false;
  const cells = cellsAt(b), vert = g.side === 'up' || g.side === 'down';
  const span = cells.map(([r, c]) => (vert ? c : r)), lo = Math.min(...span), hi = Math.max(...span);
  if (lo < g.from || hi >= g.from + g.len) return false;
  const along = cells.map(([r, c]) => (vert ? r : c));
  const edge = g.side === 'up' || g.side === 'left' ? Math.min(...along) : Math.max(...along);
  if (edge !== g.line) return false;
  // slide straight out: every cell it passes on the way must be free floor, or the gap itself and beyond
  const [dr, dc] = DIRS[g.side];
  for (let k = 1; k <= (vert ? L.h : L.w); k++) for (const [r, c] of cells) {
    const rr = r + dr * k, cc = c + dc * k;
    const past = g.side === 'up' ? rr < g.line : g.side === 'down' ? rr > g.line : g.side === 'left' ? cc < g.line : cc > g.line;
    if (past) continue; // through the gap: the wall there is open
    if (rr < 0 || cc < 0 || rr >= L.h || cc >= L.w || occ[rr * L.w + cc] !== -1 || extra?.has(rr * L.w + cc)) return false;
  }
  return true;
}

/** The first gate block i can use where it stands, or null. */
export function gateFor(S, i) {
  const occ = occupancy(S, i);
  return (S.L.gates || []).find(g => fitsGate(S, i, g, occ)) || null;
}

/** For the group held by block i where it stands: a member and the gate it can use, or null. */
export function groupGate(S, i, occ = occupancy(S, group(S, i))) {
  const G = group(S, i), W = S.L.w;
  for (const m of G) {
    const extra = new Set(); for (const j of G) if (j !== m) for (const [r, c] of cellsAt(S.blocks[j])) extra.add(r * W + c);
    const g = (S.L.gates || []).find(gg => fitsGate(S, m, gg, occ, extra));
    if (g) return { g, m };
  }
  return null;
}
/** Block i leaves the board (gate, rocket or fuse). Whatever it was linked to comes apart. */
export function remove(S, i) {
  const b = S.blocks[i]; b.gone = true; S.out++;
  if (b.link) { const id = b.link; for (const x of S.blocks) if (x.link === id) delete x.link; }
}
/** Block i goes through a gate: a layered block loses its outer colour and stays; others leave. */
export function passGate(S, i) {
  const b = S.blocks[i];
  if (b.layers?.length) { b.color = b.layers.shift(); return 'peeled'; }
  remove(S, i); return 'out';
}

export const won = S => S.blocks.every(b => b.gone);

/** Block cells as absolute coordinates (for drawing). */
export const absCells = b => cellsAt(b);

/** Forward check: is there an order that clears the board? (DFS over "move one jelly out", memoised.) */
export function solvable(L, budget = 20000) {
  const seen = new Set(); let steps = 0;
  const key = S => S.blocks.map(b => b.gone ? 'x' : `${b.r},${b.c},${b.color},${b.layers?.length || 0},${b.link || ''}`).join('|');
  const go = S => {
    if (won(S)) return true;
    if (++steps > budget) return false;
    const k = key(S); if (seen.has(k)) return false; seen.add(k);
    for (let i = 0; i < S.blocks.length; i++) {
      const b = S.blocks[i]; if (b.gone || !isAnchor(S, i) || groupLocked(S, i)) continue;
      const e = explore(S, i);
      if (e.exit) {
        const snap = JSON.stringify(S.blocks), out = S.out;
        moveGroup(S, i, e.exit[0], e.exit[1]); passGate(S, e.member);
        if (go(S)) return true;
        S.blocks = JSON.parse(snap); S.out = out;
      }
    }
    return false;
  };
  return go(makeState(L));
}


/**
 * Where block i can go: like reachable(), but a spot where it would leave (or
 * peel) through a gate is an end: dragging there sends it out. Returns
 * { spots: [[r, c]...] (not counting where it is), exit: [r, c] | null }.
 */
export function explore(S, i, occ = occupancy(S, group(S, i))) {
  const b = S.blocks[i], W = S.L.w, r0 = b.r, c0 = b.c, prev = new Map([[r0 * W + c0, -1]]), q = [[r0, c0]], spots = [];
  const gc = groupCells(S, i), axis = groupAxis(S, i);
  let exit = null, member = -1;
  const fitsHere = (r, c) => { moveGroup(S, i, r, c); const hit = groupGate(S, i, occ); moveGroup(S, i, r0, c0); return hit; };
  const free = (r, c) => gc.every(([dr, dc]) => { const rr = r + dr, cc = c + dc; return rr >= 0 && cc >= 0 && rr < S.L.h && cc < W && occ[rr * W + cc] === -1; });
  const here = fitsHere(r0, c0); if (here) return { spots, exit: [r0, c0], member: here.m, prev };
  if (axis === 'x') return { spots, exit, member, prev };
  for (let k = 0; k < q.length; k++) {
    const [r, c] = q[k];
    for (const [dr, dc] of Object.values(DIRS)) {
      if ((axis === 'h' && dr) || (axis === 'v' && dc)) continue;
      const nr = r + dr, nc = c + dc, key = nr * W + nc;
      if (prev.has(key) || !free(nr, nc)) continue;
      prev.set(key, r * W + c);
      const hit = fitsHere(nr, nc);
      if (hit) { if (!exit) { exit = [nr, nc]; member = hit.m; } continue; }
      spots.push([nr, nc]); q.push([nr, nc]);
    }
  }
  return { spots, exit, member, prev };
}
/** One block per piece does the moving in the solvers: the lowest index of its group. */
const isAnchor = (S, i) => group(S, i).every(j => j >= i);

const cloneS = S => ({ L: S.L, out: S.out, blocks: S.blocks.map(b => ({ ...b, layers: [...(b.layers || [])] })) });
/** Send out (or peel) every jelly that can reach a gate; that never hurts. Returns how many went. */
function settle(S) {
  let n = 0;
  for (let again = true; again;) {
    again = false;
    for (let i = 0; i < S.blocks.length; i++) {
      const b = S.blocks[i]; if (b.gone || !isAnchor(S, i) || groupLocked(S, i)) continue;
      const { exit, member } = explore(S, i);
      if (exit) { moveGroup(S, i, exit[0], exit[1]); passGate(S, member); n++; again = true; }
    }
  }
  return n;
}
/**
 * Full solver: the fewest shuffles (moves that don't send a jelly out) that clear
 * the board, letting jellies out whenever they can reach a gate. -1 if unsolvable,
 * null if it gave up after `limit` positions.
 */
export function shufflesToSolve(L, limit = 60000) {
  const start = cloneS(makeState(L)); settle(start);
  const key = S => S.out + '|' + S.blocks.map(b => (b.gone ? 'x' : `${b.r},${b.c},${b.color},${b.layers?.length || 0},${b.link || ''}`)).join(';');
  const seen = new Set([key(start)]); let frontier = [start];
  for (let d = 0; frontier.length; d++) {
    const next = [];
    for (const S of frontier) {
      if (won(S)) return d;
      for (let i = 0; i < S.blocks.length; i++) {
        const b = S.blocks[i]; if (b.gone || !isAnchor(S, i) || groupLocked(S, i)) continue;
        for (const [r, c] of explore(S, i).spots) {
          const T = cloneS(S); moveGroup(T, i, r, c); settle(T);
          const k = key(T); if (seen.has(k)) continue; seen.add(k);
          if (seen.size > limit) return null;
          next.push(T);
        }
      }
    }
    frontier = next;
  }
  return -1;
}

/** Is there a float position (r, c) for block i where it overlaps only free floor? (smooth dragging) */
export function freeAt(S, i, r, c, occ = occupancy(S, group(S, i)), gc = groupCells(S, i)) {
  const W = S.L.w, e = 1e-6;
  for (const [dr, dc] of gc) {
    const y = r + dr, x = c + dc;
    for (let rr = Math.floor(y + e); rr <= Math.floor(y + 1 - e); rr++) for (let cc = Math.floor(x + e); cc <= Math.floor(x + 1 - e); cc++) {
      if (rr < 0 || cc < 0 || rr >= S.L.h || cc >= W || occ[rr * W + cc] !== -1) return false;
    }
  }
  return true;
}
