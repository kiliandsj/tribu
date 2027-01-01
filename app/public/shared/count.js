// Le compte est bon : opérations et points, communs au serveur et à l'interface.
export const SIGNS = { '+': '+', '-': '−', '*': '×', '/': '÷' }, FULL = 10;
// Renvoie le résultat, ou la raison du refus. Comme dans le jeu : des entiers positifs, rien d'autre.
export function calc(a, op, b) {
  const r = op === '+' ? a + b : op === '-' ? a - b : op === '*' ? a * b : a / b;
  return r < 0 ? 'Le résultat serait négatif' : r === 0 ? 'Le résultat serait zéro' : !Number.isInteger(r) ? 'La division ne tombe pas juste' : r > 999999 ? 'Nombre trop grand' : r;
}
// 10 points pour le compte exact, puis de moins en moins à mesure que l'on s'éloigne.
export const scoreOf = (v, target) => { const d = Math.abs(v - target); return d === 0 ? FULL : d <= 2 ? 7 : d <= 5 ? 5 : d <= 10 ? 3 : d <= 25 ? 1 : 0; };
