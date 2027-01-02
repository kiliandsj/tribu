// Drapeaux et capitales : la question, les noms au choix ou à écrire, et le bilan. Même contrat que la carte de geo.js (mark, label, wipe...).
import { h } from '../ui.js';
import { plain } from '../shared/word.js';
const src = (data, layer, id) => layer === 'ffr' ? `/flags/france/${id}.${data.ffr[id].e || 'svg'}` : `/flags/monde/${id}.${data.flag[id].e || 'svg'}`;
export const flagImg = (data, layer, id) => h('img.flagpic', { src: src(data, layer, id), alt: '', loading: 'lazy' });
// Tirage reproductible : dans l'Arène, tout le monde voit les mêmes noms dans le même ordre.
const dice = seed => { let s = 7; for (const c of String(seed)) s = (s * 31 + c.charCodeAt(0)) % 2147483647; return n => (s = s * 48271 % 2147483647) % n; };
const mix = (l, rnd) => { const a = [...l]; for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
export function options(items, id, mode, seed, pool = Object.keys(items)) { // pool : les autres noms viennent du même thème
  const rnd = dice(id + seed), it = items[id], twin = it.t || [], rest = mix((pool.length > 9 ? pool : Object.keys(items)).filter(k => k !== id && !twin.includes(k)), rnd), like = (it.s || []).filter(k => items[k]), out = [];
  const take = (l, n) => { for (const k of l) { if (n <= 0) break; if (!out.includes(k) && !(items[k].t || []).some(x => out.includes(x))) { out.push(k); n--; } } };
  if (mode === 'facile') take(rest.filter(k => !like.includes(k)), 3); else { take(mix(like, rnd), 3); take(rest.filter(k => items[k].c === it.c), 2); take(rest, 5 - out.length); }
  return mix([id, ...out], rnd);
}
// Nom écrit à la main : d'abord un nom exact, sinon le plus proche à une ou deux fautes près.
const flat = s => plain(s).replace(/œ/g, 'oe').replace(/[^a-z]+/g, ' ').trim().replace(/^(les|la|le|l) /, '').replace(/^(republique|iles|ile) (de |du |d )?/, '').replace(/ /g, '');
const ALSO = { us: ['USA', 'Amérique', 'États-Unis d’Amérique'], gb: ['Grande-Bretagne', 'UK'], nl: ['Hollande'], mm: ['Myanmar'], cd: ['RDC', 'Congo Kinshasa', 'RD Congo'], cg: ['Congo Brazzaville'], cf: ['Centrafrique'], by: ['Bélarus'], ae: ['Émirats', 'EAU'], tl: ['Timor'], mk: ['Macédoine'], cv: ['Cabo Verde'], cz: ['République tchèque'], sz: ['Swaziland'], ba: ['Bosnie'], va: ['Saint-Siège', 'Cité du Vatican'], sv: ['El Salvador'], tt: ['Trinité'], pg: ['Papouasie'], st: ['Sao Tomé'], kn: ['Saint-Christophe'], vc: ['Saint-Vincent'], ag: ['Antigua'], lan: ['Occitanie', 'Midi-Pyrénées'], rou: ['Catalogne', 'Pyrénées-Orientales'], guy: ['Guyane française'], idf: ['Paris'], ncl: ['Kanaky'], spm: ['Saint-Pierre'], pol: ['Tahiti', 'Polynésie'], wal: ['Wallis'], taf: ['TAAF'], fla: ['Flandres', 'Nord'], bas: ['Euskadi'], bog: ['Bourgogne-Franche-Comté'], pro: ['Provence-Alpes-Côte d’Azur', 'PACA'], cha: ['Champagne-Ardenne'] };
const TOWNS = { us: ['Washington DC'], cn: ['Beijing'], ua: ['Kyiv'], va: ['Vatican'], lk: ['Kotte', 'Sri Jayawardenapura Kotte', 'Sri Jayewardenepura'], gq: ['Oyala', 'Djibloho'], ge: ['Tiflis'], in: ['Delhi', 'Nouvelle Delhi'], kw: ['Koweit City'], pa: ['Panama City'], mx: ['Mexico City'], ad: ['Andorre'], ki: ['Tarawa', 'Bairiki'], lb: ['Beirut'], dj: ['Djibouti-ville'], gt: ['Guatemala City'], ga: ['Libreville'], sm: ['San Marino'], tl: ['Dilly'], nr: ['Yaren District'], mt: ['Valletta'], bn: ['Bandar'], fm: ['Kolonia Palikir'], cl: ['Santiago du Chili'], xk: ['Prishtina'], tg: ['Lome'], mm: ['Nay Pyi Taw'], et: ['Addis Abeba'] };
const gap = (a, b) => { let p = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const q = [i]; for (let j = 1; j <= b.length; j++) q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] !== b[j - 1])); p = q; } return p[b.length]; };
export function read(items, text) {
  const t = flat(text); if (!t) return null; let best = null, d = 9; const also = Object.values(items)[0].p ? TOWNS : ALSO;
  for (const id in items) for (const n of [items[id].n, ...(also[id] || [])]) { const f = flat(n); if (f === t) return id; const e = gap(t, f); if (e < d && e <= (f.length > 8 ? 2 : f.length > 4 ? 1 : 0)) { d = e; best = id; } }
  return best;
}
export function flagBoard(data, quiz, pool, onPick, mode = 'normal') {
  const layer = quiz.layer, cap = layer === 'cap', items = data[layer], img = h('img.bigflag', { alt: cap ? '' : 'Drapeau à reconnaître' }), zone = h('div.fchoice', { class: mode === 'facile' ? 'four' : '' }), main = h('div.gmain.fmain', { class: cap ? 'caps' : '' }, h('div.fbox', img), zone), typed = mode === 'expert', url = id => src(data, layer, id); let shown = '', btns = {};
  const input = typed && h('input', { type: 'text', 'aria-label': 'Ta réponse', placeholder: cap ? 'Nom de la capitale' : layer === 'flag' ? 'Nom du pays' : 'Nom du territoire', autocomplete: 'off', autocapitalize: 'words', spellcheck: false, enterkeyhint: 'done' }), note = h('p.help', { role: 'status' });
  const form = typed && h('form.ftype', { onsubmit: e => { e.preventDefault(); if (!input.value.trim()) return; const id = read(items, input.value); if (!id) { note.textContent = 'Nom inconnu, cet essai ne compte pas.'; return; } note.textContent = ''; input.select(); onPick(id); } }, input, h('div.row', h('button.btn', { type: 'button', onclick: () => onPick(null) }, 'Passer'), h('button.btn.main', { type: 'submit' }, 'Valider')), note);
  // Les images suivantes arrivent pendant qu'on réfléchit ; elles restent ensuite sur l'appareil.
  let stop = false; (async () => { for (const id of pool) { if (stop) return; await new Promise(r => { const i = new Image(); i.onload = i.onerror = r; i.src = url(id); }); } })();
  return {
    main, strip: false, items, flags: true, stop: () => { stop = true; },
    ask(id, seed) { const k = id + seed; if (shown === k) return; shown = k; main.classList.remove('bilan'); img.src = url(id); if (typed) { input.value = ''; note.textContent = ''; zone.replaceChildren(form); if (matchMedia('(pointer:fine)').matches) input.focus(); return; } btns = {}; zone.replaceChildren(...options(items, id, mode, seed, quiz.area ? pool : undefined).map(o => btns[o] = h('button.fopt', { onclick: () => onPick(o) }, items[o].n))); },
    mark(id, c, on = true) { const b = btns[id]; if (!b) return; if (c === 'bad') { if (on) { b.classList.add('no'); b.disabled = true; } } else if (c !== 'blink') b.classList.toggle(c === 'k3' ? 'was' : 'yes', on); },
    bilan(ids, miss) { stop = true; shown = ''; const l = [...ids].sort((a, b) => !!miss[b] - !!miss[a] || items[a].n.localeCompare(items[b].n, 'fr')); main.classList.add('bilan'); main.replaceChildren(h('div.fgrid', l.map(id => h('figure', { class: miss[id] ? miss[id] > 2 ? 'lost' : 'late' : '' }, h('img', { src: url(id), alt: '', loading: 'lazy' }), h('figcaption', items[id].n, cap && h('small', items[id].p)))))); },
    begin() { main.classList.remove('bilan'); main.replaceChildren(h('div.fbox', img), zone); shown = ''; },
    label() {}, clear() {}, wipe() {}, reset() {}, all() {}, none() {},
  };
}
