// Moteur de sudoku partagé par le serveur (génération, vérification) et le navigateur (indices).
// Une grille est une chaîne de 81 caractères, « 0 » pour une case vide.
export const LEVELS = [
  { id: 'facile', name: 'Facile', desc: 'Candidats uniques, beaucoup d’indices' },
  { id: 'moyen', name: 'Moyen', desc: 'Paires et candidats verrouillés' },
  { id: 'difficile', name: 'Difficile', desc: 'Triplets et X-Wing' },
  { id: 'expert', name: 'Expert', desc: 'Swordfish, XY-Wing et XYZ-Wing' },
];
export const ROW = [], COL = [], BOX = [], UNITS = [], PEERS = [];
for (let i = 0; i < 81; i++) {
  ROW[i] = (i / 9) | 0; COL[i] = i % 9; BOX[i] = ((ROW[i] / 3) | 0) * 3 + ((COL[i] / 3) | 0);
}
for (let k = 0; k < 9; k++) UNITS.push([...Array(81).keys()].filter(i => ROW[i] === k));
for (let k = 0; k < 9; k++) UNITS.push([...Array(81).keys()].filter(i => COL[i] === k));
for (let k = 0; k < 9; k++) UNITS.push([...Array(81).keys()].filter(i => BOX[i] === k));
for (let i = 0; i < 81; i++) PEERS[i] = [...Array(81).keys()].filter(j => j !== i && (ROW[i] === ROW[j] || COL[i] === COL[j] || BOX[i] === BOX[j]));
const POP = new Uint8Array(512), LOW = new Uint8Array(512);
for (let m = 1; m < 512; m++) { POP[m] = POP[m >> 1] + (m & 1); LOW[m] = 31 - Math.clz32(m & -m); }
const ALL = 511;
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const parse = s => Array.from(s, Number);

// Recherche exhaustive : s'arrête à `limit` solutions. Sert à garantir l'unicité.
function search(grid, limit, random) {
  const g = grid.slice(), R = new Array(9).fill(ALL), C = new Array(9).fill(ALL), B = new Array(9).fill(ALL);
  for (let i = 0; i < 81; i++) if (g[i]) {
    const b = 1 << (g[i] - 1);
    if (!(R[ROW[i]] & C[COL[i]] & B[BOX[i]] & b)) return { count: 0, first: null };
    R[ROW[i]] ^= b; C[COL[i]] ^= b; B[BOX[i]] ^= b;
  }
  let count = 0, first = null;
  (function rec() {
    let best = -1, bm = 0, bn = 10;
    for (let i = 0; i < 81; i++) if (!g[i]) {
      const m = R[ROW[i]] & C[COL[i]] & B[BOX[i]], n = POP[m];
      if (n < bn) { best = i; bm = m; bn = n; if (n < 2) break; }
    }
    if (best < 0) { count++; first ??= g.slice(); return; }
    const opts = []; while (bm) { opts.push(LOW[bm]); bm &= bm - 1; }
    if (random) shuffle(opts);
    for (const d of opts) {
      const b = 1 << d;
      g[best] = d + 1; R[ROW[best]] ^= b; C[COL[best]] ^= b; B[BOX[best]] ^= b;
      rec();
      g[best] = 0; R[ROW[best]] ^= b; C[COL[best]] ^= b; B[BOX[best]] ^= b;
      if (count >= limit) return;
    }
  })();
  return { count, first };
}
export const countSolutions = s => search(parse(s), 2, false).count;
export const solve = s => { const r = search(parse(s), 1, false).first; return r && r.join(''); };

// ---- Solveur « humain » : applique les techniques de la plus simple à la plus dure ----
function start(s) {
  const g = parse(s), c = new Int16Array(81).fill(ALL);
  for (let i = 0; i < 81; i++) if (g[i]) c[i] = 0;
  for (let i = 0; i < 81; i++) if (g[i]) for (const p of PEERS[i]) c[p] &= ~(1 << (g[i] - 1));
  return { g, c };
}
function place(st, i, d) { st.g[i] = d; st.c[i] = 0; for (const p of PEERS[i]) st.c[p] &= ~(1 << (d - 1)); }
const combos = (arr, k) => {
  const out = [], cur = [];
  (function rec(s) { if (cur.length === k) { out.push(cur.slice()); return; } for (let i = s; i < arr.length; i++) { cur.push(arr[i]); rec(i + 1); cur.pop(); } })(0);
  return out;
};
const strip = (c, cells, mask) => { let hit = false; for (const i of cells) if (c[i] & mask) { c[i] &= ~mask; hit = true; } return hit; };

function findSingle({ g, c }) {
  for (let u = 26; u >= 0; u--) for (let d = 0; d < 9; d++) {
    let n = 0, at = -1;
    for (const i of UNITS[u]) if (c[i] >> d & 1) { n++; at = i; if (n > 1) break; }
    if (n === 1) return { cell: at, value: d + 1, how: 'hidden', unit: u };
  }
  for (let i = 0; i < 81; i++) if (!g[i] && POP[c[i]] === 1) return { cell: i, value: LOW[c[i]] + 1, how: 'naked' };
  return null;
}
function locked({ c }) {
  for (let u = 0; u < 27; u++) for (let d = 0; d < 9; d++) {
    const cells = UNITS[u].filter(i => c[i] >> d & 1);
    if (cells.length < 2 || cells.length > 3) continue;
    const kinds = u >= 18 ? [[ROW, 0], [COL, 9]] : [[BOX, 18]];
    for (const [K, off] of kinds) if (cells.every(i => K[i] === K[cells[0]])
      && strip(c, UNITS[off + K[cells[0]]].filter(i => !cells.includes(i)), 1 << d)) return true;
  }
  return false;
}
const naked = k => ({ c }) => {
  for (const U of UNITS) {
    const cells = U.filter(i => c[i] && POP[c[i]] <= k);
    if (cells.length < k) continue;
    for (const s of combos(cells, k)) {
      const m = s.reduce((a, i) => a | c[i], 0);
      if (POP[m] === k && strip(c, U.filter(i => !s.includes(i)), m)) return true;
    }
  }
  return false;
};
const hidden = k => ({ c }) => {
  for (const U of UNITS) {
    const pos = []; for (let d = 0; d < 9; d++) { let m = 0; U.forEach((i, n) => { if (c[i] >> d & 1) m |= 1 << n; }); if (m && POP[m] <= k) pos.push([d, m]); }
    for (const s of combos(pos, k)) {
      const m = s.reduce((a, [, x]) => a | x, 0);
      if (POP[m] !== k) continue;
      const keep = s.reduce((a, [d]) => a | 1 << d, 0);
      if (strip(c, U.filter((_, n) => m >> n & 1), ALL & ~keep)) return true;
    }
  }
  return false;
};
const fish = k => ({ c }) => {
  for (let d = 0; d < 9; d++) for (const [A, B, offA, offB] of [[ROW, COL, 0, 9], [COL, ROW, 9, 0]]) {
    const lines = [];
    for (let l = 0; l < 9; l++) { let m = 0; for (const i of UNITS[offA + l]) if (c[i] >> d & 1) m |= 1 << B[i]; if (POP[m] >= 2 && POP[m] <= k) lines.push([l, m]); }
    for (const s of combos(lines, k)) {
      const m = s.reduce((a, [, x]) => a | x, 0);
      if (POP[m] !== k) continue;
      const own = s.map(x => x[0]); let hit = false;
      for (let x = 0; x < 9; x++) if (m >> x & 1) hit = strip(c, UNITS[offB + x].filter(i => !own.includes(A[i])), 1 << d) || hit;
      if (hit) return true;
    }
  }
  return false;
};
const wing = xyz => ({ c }) => {
  for (let p = 0; p < 81; p++) {
    if (POP[c[p]] !== (xyz ? 3 : 2)) continue;
    const near = PEERS[p].filter(i => POP[c[i]] === 2 && (xyz ? (c[i] & ~c[p]) === 0 : POP[c[i] & c[p]] === 1));
    for (const [a, b] of combos(near, 2)) {
      const z = c[a] & c[b];
      if (POP[z] !== 1 || (xyz ? (c[a] | c[b]) !== c[p] : (z & c[p]) || (c[a] | c[b] | c[p]) !== (c[p] | z) || c[a] === c[b])) continue;
      const seen = PEERS[a].filter(i => i !== p && PEERS[b].includes(i) && (!xyz || PEERS[p].includes(i)));
      if (strip(c, seen, z)) return true;
    }
  }
  return false;
};
const TECHNIQUES = [
  [2, 'candidats verrouillés', locked], [2, 'paire nue', naked(2)], [2, 'paire cachée', hidden(2)],
  [3, 'triplet nu', naked(3)], [3, 'X-Wing', fish(2)], [3, 'triplet caché', hidden(3)],
  [4, 'Swordfish', fish(3)], [4, 'XY-Wing', wing(false)], [4, 'XYZ-Wing', wing(true)],
];
function eliminate(st) { for (const [tier, name, fn] of TECHNIQUES) if (fn(st)) return { tier, name }; return null; }

// Renvoie le palier (1 à 4) de la technique la plus dure nécessaire, ou 0 si ces techniques ne suffisent pas.
export function rate(s) {
  const st = start(s); let tier = 1, left = st.g.filter(v => !v).length;
  while (left) {
    const one = findSingle(st);
    if (one) { place(st, one.cell, one.value); left--; continue; }
    const e = eliminate(st); if (!e) return 0;
    tier = Math.max(tier, e.tier);
  }
  return tier;
}
// Prochain coup logique à partir d'une grille juste.
export function hint(s) {
  const st = start(s); const used = [];
  for (;;) {
    const one = findSingle(st);
    if (one) return { ...one, used };
    const e = eliminate(st); if (!e) return null;
    if (!used.includes(e.name)) used.push(e.name);
  }
}
export function generate(levelId) {
  const tier = LEVELS.findIndex(l => l.id === levelId) + 1;
  if (!tier) throw new Error('niveau inconnu');
  for (;;) {
    const sol = search(new Array(81).fill(0), 1, true).first, g = sol.slice();
    let clues = 81; const floor = tier === 1 ? 36 + Math.floor(Math.random() * 5) : 22;
    for (const i of shuffle([...Array(41).keys()])) {
      const j = 80 - i, a = g[i], b = g[j], n = i === j ? 1 : 2;
      if (clues - n < floor) continue;
      g[i] = g[j] = 0;
      if (search(g, 2, false).count === 1) clues -= n; else { g[i] = a; g[j] = b; }
    }
    const puzzle = g.join('');
    if (rate(puzzle) === tier) return { puzzle, solution: sol.join('') };
  }
}
