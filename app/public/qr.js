// QR code sans dépendance : octets, correction M, versions 1 à 6 (106 caractères). Renvoie une grille de 0 et de 1.
const SPEC = [null, [16, 10, 1], [28, 16, 1], [44, 26, 1], [32, 18, 2], [43, 24, 2], [27, 16, 4]]; // octets par bloc, octets de correction, blocs
const EXP = [], LOG = []; for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x = x << 1 ^ (x & 128 ? 0x11d : 0); } const mul = (a, b) => a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0;
function parity(data, n) { let g = [1]; for (let i = 0; i < n; i++) { const r = Array(g.length + 1).fill(0); g.forEach((c, k) => { r[k] ^= c; r[k + 1] ^= mul(c, EXP[i]); }); g = r; } const m = [...data, ...Array(n).fill(0)]; for (let i = 0; i < data.length; i++) { const c = m[i]; if (c) g.forEach((x, k) => { m[i + k] ^= mul(x, c); }); } return m.slice(data.length); }
const MASKS = [(r, c) => (r + c) % 2, r => r % 2, (r, c) => c % 3, (r, c) => (r + c) % 3, (r, c) => ((r >> 1) + Math.floor(c / 3)) % 2, (r, c) => r * c % 2 + r * c % 3, (r, c) => (r * c % 2 + r * c % 3) % 2, (r, c) => ((r + c) % 2 + r * c % 3) % 2];
function weigh(m) { // pénalités de la norme : suites, pavés, faux repères, équilibre
  const n = m.length; let p = 0, dark = 0; const lines = [...m.map(r => r.join('')), ...m.map((_, c) => m.map(r => r[c]).join(''))];
  for (const l of lines) { for (const s of l.match(/0{5,}|1{5,}/g) || []) p += s.length - 2; for (let i = 0; i <= n - 11; i++) { const s = l.slice(i, i + 11); if (s === '10111010000' || s === '00001011101') p += 40; } }
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) { dark += m[r][c]; if (r && c && m[r][c] === m[r - 1][c] && m[r][c] === m[r][c - 1] && m[r][c] === m[r - 1][c - 1]) p += 3; }
  return p + Math.floor(Math.abs(dark * 20 / (n * n) - 10)) * 10;
}
export function qr(text) {
  const bytes = [...new TextEncoder().encode(text)], v = SPEC.findIndex(s => s && s[0] * s[2] >= bytes.length + 2); if (v < 0) throw new Error('Adresse trop longue pour un QR code.');
  const [size, ec, blocks] = SPEC[v], n = 17 + 4 * v, total = size * blocks; let bits = '0100' + bytes.length.toString(2).padStart(8, '0') + bytes.map(b => b.toString(2).padStart(8, '0')).join('') + '0000';
  const data = (bits.match(/.{8}/g) || []).map(b => parseInt(b, 2)); for (let i = 0; data.length < total; i++) data.push(i % 2 ? 17 : 236);
  const D = Array.from({ length: blocks }, (_, i) => data.slice(i * size, (i + 1) * size)), E = D.map(d => parity(d, ec)), out = []; for (let i = 0; i < size; i++) D.forEach(d => out.push(d[i])); for (let i = 0; i < ec; i++) E.forEach(e => out.push(e[i]));
  const m = Array.from({ length: n }, () => Array(n).fill(null)), put = (r, c, x) => { if (r >= 0 && c >= 0 && r < n && c < n) m[r][c] = x; };
  for (const [r, c] of [[0, 0], [0, n - 7], [n - 7, 0]]) for (let i = -1; i < 8; i++) for (let j = -1; j < 8; j++) { const k = Math.max(Math.abs(i - 3), Math.abs(j - 3)); put(r + i, c + j, k < 2 || k === 3 ? 1 : 0); }
  if (v > 1) for (let i = -2; i < 3; i++) for (let j = -2; j < 3; j++) put(n - 7 + i, n - 7 + j, Math.max(Math.abs(i), Math.abs(j)) === 1 ? 0 : 1);
  for (let i = 8; i < n - 8; i++) m[6][i] = m[i][6] = 1 - i % 2;
  const format = k => { let x = k << 10; for (let i = 4; i >= 0; i--) if (x >> (i + 10) & 1) x ^= 0x537 << i; return (k << 10 | x) ^ 0x5412; }; // correction M : bits 00
  const sign = (g, k) => { const f = format(k); for (let i = 0; i < 15; i++) { const b = f >> i & 1; if (i < 6) g[i][8] = b; else if (i < 8) g[i + 1][8] = b; else g[n - 15 + i][8] = b; if (i < 8) g[8][n - 1 - i] = b; else if (i < 9) g[8][7] = b; else g[8][14 - i] = b; } g[n - 8][8] = 1; };
  sign(m, 0); const free = m.map(r => r.map(x => x === null)); bits = out.map(b => b.toString(2).padStart(8, '0')).join('');
  for (let c = n - 1, i = 0, up = true; c > 0; c -= 2, up = !up) { if (c === 6) c--; for (let k = 0; k < n; k++) for (const j of [c, c - 1]) { const r = up ? n - 1 - k : k; if (free[r][j]) m[r][j] = +(bits[i++] || 0); } }
  return MASKS.map((f, k) => { const g = m.map((r, y) => r.map((x, c) => free[y][c] && !f(y, c) ? x ^ 1 : x)); sign(g, k); return [weigh(g), g]; }).sort((a, b) => a[0] - b[0])[0][1];
}
export const qrPath = g => g.flatMap((r, y) => r.map((x, c) => x ? `M${c} ${y}h1v1h-1z` : '')).join('');
