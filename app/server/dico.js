// Formes complémentaires du dictionnaire (conjugaisons, pluriels, féminins) et noms propres, communs aux deux jeux de mots.
import { readFileSync } from 'node:fs';
import { plain } from '../public/shared/word.js';
const [forms, names] = readFileSync(new URL('./data/formes.txt', import.meta.url), 'utf8').trim().split('\n');
export const FORMS = new Map(forms.split(' ').map(w => [plain(w), w])), PROPER = new Set(names.split(' '));
export const unknown = w => PROPER.has(w) ? 'Les noms propres ne comptent pas' : 'Mot absent du dictionnaire';
