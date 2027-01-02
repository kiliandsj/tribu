// Duels : deux noms, une question. On touche celui qui l'emporte, les deux valeurs s'affichent. Même contrat que flagBoard.
import { h } from '../ui.js';
import { duelOf } from '../shared/geo.js';
const round = v => { const p = 10 ** Math.max(0, Math.floor(Math.log10(v)) - 2); return Math.round(v / p) * p; };
export function amount(v, u) {
  if (u === 'lat' || u === 'lon') return `${Math.abs(v).toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}° ${u === 'lat' ? v < 0 ? 'sud' : 'nord' : v < 0 ? 'ouest' : 'est'}`;
  if (u === 'm') return `${v.toLocaleString('fr-FR')} m`; if (v < 100) return `${v.toLocaleString('fr-FR')} ${u}`; const r = round(v);
  const big = (n, w) => `${n.toLocaleString('fr-FR')} ${w}${n >= 2 ? 's' : ''} ${u === 'km²' ? 'de ' : 'd’'}${u}`; return r >= 1e9 ? big(r / 1e9, 'milliard') : r >= 1e6 ? big(r / 1e6, 'million') : `${r.toLocaleString('fr-FR')} ${u}`;
}
export function duelBoard(data, onPick) {
  const main = h('div.gmain.fmain.duel'), items = new Proxy({}, { get: (_, id) => typeof id === 'string' && id.includes(':') ? duelOf(data, id) : undefined }); let shown = '';
  const side = id => { let n = 0; for (const c of id) n = (n * 31 + c.charCodeAt(0)) % 9973; return n % 2; }; // même ordre pour tous dans l'Arène
  return {
    main, strip: false, items, flags: true, stop() {},
    ask(id, seed) {
      if (shown === id + seed) return; shown = id + seed; const d = items[id], deg = d.u === 'lat' || d.u === 'lon', top = Math.max(d.a[1], d.b[1]); let done = false; main.classList.remove('bilan');
      const card = (x, win) => { const bar = h('i.dbar'), val = h('span.dval', '\u00a0'), b = h('button.dcard', { onclick: () => { if (done) return; done = true; for (const c of cards) c.reveal(c.b === b); onPick(win ? id : null); } }, x[2] && h('img', { src: `/flags/monde/${x[2]}.svg`, alt: '' }), h('b', x[0]), val, !deg && h('span.dtrack', bar)); return { b, reveal(mine) { val.textContent = amount(x[1], d.u); if (!deg) bar.style.width = Math.max(3, x[1] / top * 100) + '%'; b.classList.add(win ? 'yes' : mine ? 'no' : 'off'); } }; };
      const cards = [card(d.a, true), card(d.b, false)]; if (side(id)) cards.reverse(); main.replaceChildren(cards[0].b, h('span.dor', 'ou'), cards[1].b);
    },
    bilan(ids, miss) { shown = ''; main.classList.add('bilan'); main.replaceChildren(h('div.dlist', [...ids].sort((a, b) => !!miss[b] - !!miss[a]).map(id => { const d = items[id]; return h('div', { class: miss[id] ? 'lost' : '' }, h('small', d.p), h('p', h('b', d.a[0]), ` ${amount(d.a[1], d.u)}`), h('p', `${d.b[0]} ${amount(d.b[1], d.u)}`)); }))); },
    begin() { shown = ''; main.classList.remove('bilan'); }, mark() {}, label() {}, clear() {}, wipe() {}, reset() {}, all() {}, none() {},
  };
}
