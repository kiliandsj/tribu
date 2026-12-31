// Mot caché : règles communes au serveur et à l'interface.
export const LENGTHS = [5, 6, 7, 8], TRIES = 6, HINTS = 2;
export const plain = s => String(s).toLowerCase().replace(/œ/g, 'oe').replace(/æ/g, 'ae').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
// 2 : bien placée, 1 : présente ailleurs, 0 : absente (ou déjà comptée).
export function marks(guess, word) {
  const out = new Array(word.length).fill(0), left = {};
  for (let i = 0; i < word.length; i++) if (guess[i] === word[i]) out[i] = 2; else left[word[i]] = (left[word[i]] || 0) + 1;
  for (let i = 0; i < word.length; i++) if (!out[i] && left[guess[i]]) { out[i] = 1; left[guess[i]]--; }
  return out.join('');
}
