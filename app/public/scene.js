// Le paysage de l'accueil : ciel selon l'heure et la saison, une colline par service.
import { h } from './ui.js';
export const svg = (s, cls = '') => { const t = document.createElement('template'); t.innerHTML = s; const e = t.content.firstElementChild; if (cls) e.classList.add(...cls.split(' ')); return e; };
export const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

export function moment(now = new Date()) {
  const day = Math.floor((now - new Date(now.getFullYear(), 0, 0)) / 864e5), summer = now.getTimezoneOffset() < new Date(now.getFullYear(), 0, 1).getTimezoneOffset();
  const half = 6 + 2 * Math.cos((day - 172) / 365 * 2 * Math.PI), noon = summer ? 14.1 : 13.1, rise = noon - half, set = noon + half, t = now.getHours() + now.getMinutes() / 60;
  const phase = t < rise - .7 || t > set + .8 ? 'night' : t < rise + 1 ? 'dawn' : t > set - 1 ? 'dusk' : 'day', m = now.getMonth(), d = now.getDate();
  const season = m === 11 || m < 2 ? 'winter' : m < 5 ? 'spring' : m < 8 ? 'summer' : 'autumn';
  // Course de l'astre : 0 = lever, 1 = coucher (soleil le jour, lune la nuit).
  const night = 24 - 2 * half, run = phase === 'night' || t < rise || t > set ? ((t - set + 24) % 24) / night : (t - rise) / (2 * half);
  return { phase, season, run: Math.min(1, Math.max(0, run)), party: (m === 11 && d === 31 && t > 17) || (m === 0 && d === 1), newYear: m === 0 && d === 1, hour: t };
}
const rnd = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
export function sky(at) {
  const r = rnd(77), sun = at.phase !== 'night';
  const stars = Array.from({ length: 46 }, () => `<circle class="star" cx="${(r() * 400).toFixed(1)}" cy="${(r() * 190).toFixed(1)}" r="${(.5 + r() * 1.1).toFixed(2)}"/>`).join('');
  const orb = h('div.orb', { css: { left: 62 + at.run * 20 + '%', '--h': 1 - Math.sin(at.run * Math.PI) } }, svg(`<svg viewBox="-50 -50 100 100"><circle class="halo" r="48"/>${sun ? '<circle class="sun" r="27"/>' : '<path class="moon" d="M8 -25a26 26 0 1 0 17 33a21 21 0 0 1 -17 -33z"/>'}</svg>`));
  const cloud = (cx, cy, s, c) => `<g class="cloud ${c}"><path transform="translate(${cx} ${cy}) scale(${s})" d="M0 20a13 13 0 0 1 9-24a20 20 0 0 1 37-5a15 15 0 0 1 24 10a10 10 0 0 1-1 19z"/></g>`;
  const burst = (cx, cy, n, R, c) => `<g class="burst ${c}">${Array.from({ length: n }, (_, i) => { const a = i / n * 2 * Math.PI; return `<path d="M${(cx + Math.cos(a) * R * .35).toFixed(1)} ${(cy + Math.sin(a) * R * .35).toFixed(1)}L${(cx + Math.cos(a) * R).toFixed(1)} ${(cy + Math.sin(a) * R).toFixed(1)}"/>`; }).join('')}</g>`;
  return h('div.skybox', { 'aria-hidden': 'true' }, svg(`<svg class="skyart" viewBox="0 0 400 230" preserveAspectRatio="xMidYMin slice" aria-hidden="true">${stars}${cloud(38, 64, .9, 'c1')}${cloud(270, 96, .7, 'c2')}${cloud(150, 30, .55, 'c3')}</svg>`), orb, at.party && svg(`<svg class="fire" viewBox="0 0 300 160">${burst(60, 92, 12, 30, 'b1')}${burst(236, 60, 14, 38, 'b2')}${burst(150, 40, 10, 22, 'b3')}</svg>`));
}
export const snow = () => h('div.snow', { 'aria-hidden': 'true' }, Array.from({ length: 22 }, (_, i) => h('i', { css: { left: (i * 37) % 100 + '%', '--t': 9 + (i * 7) % 9 + 's', '--w': -((i * 5) % 16) + 's', '--z': 3 + i % 4 + 'px' } })));
const CRESTS = ['M0 60V34C60 6 130 4 200 22S330 54 400 24V60Z', 'M0 60V20C70 44 130 52 210 30S340 2 400 30V60Z', 'M0 60V38C50 14 120 10 190 30S320 50 400 14V60Z'];
export const crest = i => svg(`<svg class="crest" viewBox="0 0 400 60" preserveAspectRatio="none" aria-hidden="true"><path d="${CRESTS[i % 3]}"/></svg>`);

// ---- Illustrations des lieux ----
export function treeArt(faces, season) {
  const blobs = [[66, 96, 44], [174, 92, 46], [120, 62, 54], [120, 112, 46], [40, 124, 28], [204, 120, 28]], snowy = season === 'winter';
  const spots = [[104, 38, 17], [150, 58, 16], [64, 84, 17], [184, 92, 17], [122, 88, 17], [88, 124, 15], [156, 126, 15]];
  const f = (faces || []).map((p, i) => { const [x, y, r] = spots[i]; return `<g class="medal"><circle class="ring" cx="${x}" cy="${y}" r="${r + 2.5}"/>${p.photo ? `<clipPath id="md${i}"><circle cx="${x}" cy="${y}" r="${r}"/></clipPath><image href="/api/people/${p.id}/photo/${p.photo}" x="${x - r}" y="${y - r}" width="${2 * r}" height="${2 * r}" clip-path="url(#md${i})"/>` : `<circle class="tone${p.id % 6}" cx="${x}" cy="${y}" r="${r}"/><text x="${x}" y="${y + 5}">${esc([...p.first][0].toUpperCase())}</text>`}</g>`; }).join('');
  return svg(`<svg class="art tree-art s-${season}" viewBox="0 0 240 240" aria-hidden="true">${snowy ? blobs.map(([x, y, r]) => `<circle class="snowcap" cx="${x}" cy="${y - 6}" r="${r}"/>`).join('') : ''}
  ${blobs.map(([x, y, r], i) => `<circle class="leaf${i % 3}" cx="${x}" cy="${y}" r="${r}"/>`).join('')}
  <path class="trunk" d="M100 240C110 205 112 182 107 158C92 150 74 142 60 126L67 119C82 131 98 136 109 138C112 122 112 108 109 92L121 90C122 106 123 118 126 134C140 130 156 120 168 106L175 113C163 132 145 146 132 158C130 184 134 208 146 240Z"/>${f}</svg>`);
}
export function cakeArt(days, today) {
  const flags = Array.from({ length: 9 }, (_, i) => { const t = (i + .5) / 9, x = 18 + 204 * t, y = 34 + 4 * 44 * t * (1 - t); return `<path class="flag${i % 4}" d="M${x - 9} ${y - 1}L${x + 9} ${y - 1}L${x} ${y + 19}Z"/>`; }).join('');
  const candle = (x, i) => `<rect class="candle${i % 2}" x="${x - 3}" y="78" width="6" height="22" rx="2"/><path class="flame" d="M${x} 62c6 7 5 14 0 14s-6-7 0-14z"/>`;
  return svg(`<svg class="art cake-art" viewBox="0 0 240 240" aria-hidden="true"><path class="pole" d="M18 240V30M222 240V30"/><path class="rope" d="M18 34Q120 122 222 34"/>${flags}
  <path class="cloth" d="M36 186H204L212 236H28Z"/><path class="cloth2" d="M36 186H204L206 200Q195 210 184 200T162 200T140 200T118 200T96 200T74 200T52 200T34 200Z"/>
  <ellipse class="plate" cx="120" cy="184" rx="66" ry="7"/><rect class="cake1" x="68" y="128" width="104" height="56" rx="9"/><path class="icing" d="M68 146V137a9 9 0 0 1 9-9H163a9 9 0 0 1 9 9V146q-9 12-17.300 0q-8.700 12-17.300 0q-8.700 12-17.400 0q-8.700 12-17.300 0q-8.700 12-17.400 0q-8.700 12-17.300 0z"/><rect class="cake2" x="88" y="100" width="64" height="28" rx="8"/>
  ${[102, 120, 138].map(candle).join('')}<text class="cakenum" x="120" y="180">${days === null ? '?' : today ? '★' : days}</text></svg>`);
}
export function towerArt(progress, flag) {
  const lit = Math.round((progress || 0) * 9), order = [4, 0, 8, 2, 6, 1, 7, 3, 5], digits = [5, 3, 7, 6, 1, 9, 8, 4, 2];
  const w = digits.map((d, i) => { const x = 74 + (i % 3) * 33, y = 96 + Math.floor(i / 3) * 33, on = order.indexOf(i) < lit; return `<rect class="win${on ? ' lit' : ''}" x="${x}" y="${y}" width="26" height="26" rx="5"/><text class="${on ? 'lit' : ''}" x="${x + 13}" y="${y + 19}">${d}</text>`; }).join('');
  return svg(`<svg class="art tower-art" viewBox="0 0 240 240" aria-hidden="true">${flag ? '<g class="banner"><path class="mast" d="M120 34V4"/><path class="flagb" d="M120 5q12-6 22 0t22 0v17q-12 6-22 0t-22 0z"/></g>' : ''}<path class="wall2" d="M186 132h26a6 6 0 0 1 6 6V240H186Z"/><path class="roof2" d="M182 134L202 108L224 134Z"/><rect class="win lit" x="196" y="152" width="13" height="18" rx="4"/>
  <path class="wall" d="M60 84H186V240H60Z"/><path class="roof" d="M46 88L72 40Q75 34 82 34H164Q171 34 174 40L200 88Z"/><path class="tiles" d="M64 62H182M56 76H190M88 34L78 62M122 34V62M158 34L168 62M98 62L94 88M148 62L152 88"/>${w}<path class="door" d="M108 240V215a15 15 0 0 1 30 0V240Z"/><circle class="knob" cx="131" cy="226" r="2"/></svg>`);
}
// La grande roue de l'espace Jeux.
export function wheelArt(n, flag) {
  const cabins = Array.from({ length: 8 }, (_, i) => { const a = i / 8 * 2 * Math.PI, x = 120 + Math.cos(a) * 78, y = 104 + Math.sin(a) * 78; return `<path class="spoke" d="M120 104L${x.toFixed(1)} ${y.toFixed(1)}"/><circle class="cabin c${i % 4}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="16"/><circle class="port${i % 2 ? '' : ' lit'}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="7"/>`; }).join('');
  return svg(`<svg class="art wheel-art" viewBox="0 0 240 240" aria-hidden="true"><path class="legs" d="M120 104L74 240M120 104L166 240M92 188H148"/><g class="turn"><circle class="rim" cx="120" cy="104" r="78"/><circle class="rim2" cx="120" cy="104" r="52"/>${cabins}</g><circle class="hubc" cx="120" cy="104" r="15"/><path class="hubs" d="M120 95l2.700 5.900 6.400.7-4.800 4.300 1.400 6.300-5.700-3.200-5.700 3.200 1.400-6.300-4.800-4.300 6.400-.7z"/><path class="booth" d="M176 206H222V240H176Z"/><path class="awn" d="M170 206L178 188H220L228 206Z"/><path class="awn2" d="M181 206L187 188H196L193 206ZM205 206L203 188H212L217 206Z"/>${flag ? '<g class="banner b2w"><path class="mast" d="M199 188V150"/><path class="flagb" d="M199 151q10-5 19 0t19 0v15q-10 5-19 0t-19 0z"/></g>' : ''}</svg>`);
}
// La tour des échecs ; le fanion se lève une fois le problème du jour résolu.
export function rookArt(done) {
  const checks = Array.from({ length: 12 }, (_, i) => { const c = i % 4, r = i >> 2; return (c + r) % 2 ? `<path class="chk" d="M${76 + c * 22} ${120 + r * 22}h22v22h-22z"/>` : ''; }).join('');
  return svg(`<svg class="art rook-art" viewBox="0 0 240 240" aria-hidden="true">${done ? '<g class="banner"><path class="mast" d="M120 42V6"/><path class="flagb" d="M120 7q12-6 22 0t22 0v17q-12 6-22 0t-22 0z"/></g>' : ''}<path class="stone" d="M56 40H82V56H107V40H133V56H158V40H184V84L170 100H70L56 84Z"/><path class="stone2" d="M56 78H184V84L170 100H70L56 84Z"/><path class="stone" d="M74 100H166L172 214H68Z"/>${checks}<path class="stone2" d="M54 214H186V240H54Z"/><path class="door" d="M104 240V210a16 16 0 0 1 32 0V240Z"/><rect class="win lit" x="112" y="66" width="16" height="13" rx="4"/></svg>`);
}
// La librairie du mot caché : l'enseigne s'allume une fois le mot du jour trouvé.
export function shopArt(done) {
  const tiles = ['M', 'O', 'T'].map((c, i) => `<rect class="win${done ? ' lit' : ''}" x="${66 + i * 38}" y="58" width="32" height="32" rx="7"/><text class="${done ? 'lit' : ''}" x="${82 + i * 38}" y="82">${done ? c : '?'}</text>`).join('');
  const books = (x, y) => [[0, 9, 34, 0], [10, 7, 28, 1], [18, 10, 38, 2], [29, 8, 30, 3]].map(([d, w, t, c]) => `<rect class="bk${c}" x="${x + d}" y="${y - t}" width="${w}" height="${t}" rx="1.500"/>`).join('');
  return svg(`<svg class="art shop-art" viewBox="0 0 240 240" aria-hidden="true">${done ? '<g class="banner"><path class="mast" d="M120 38V4"/><path class="flagb" d="M120 5q12-6 22 0t22 0v17q-12 6-22 0t-22 0z"/></g>' : ''}<path class="wall" d="M44 48H196V240H44Z"/><path class="tealr" d="M36 36H204V50H36Z"/>${tiles}
  <path class="aw0" d="M34 106H206L214 136H26Z"/>${[0, 1, 2, 3, 4, 5].map(i => `<path class="aw${i % 2}" d="M${26 + i * 31.33} 134h31.330v6a15.660 14 0 0 1-31.330 0z"/>`).join('')}${[1, 3, 5].map(i => `<path class="aw1" d="M${34 + i * 28.67} 106h28.670l2.700 30h-31.330z"/>`).join('')}
  <rect class="win lit" x="58" y="162" width="54" height="50" rx="5"/>${books(65, 212)}<path class="wall2" d="M52 212H118V222H52Z"/><path class="door" d="M136 240V176a20 20 0 0 1 40 0V240Z"/><rect class="win lit" x="146" y="172" width="20" height="24" rx="8"/><circle class="knob" cx="169" cy="212" r="2.500"/></svg>`);
}
// L'observatoire de géographie : un grand globe sur son socle.
export const globeArt = () => svg(`<svg class="art globe-art" viewBox="0 0 240 240" aria-hidden="true"><path class="gb-arm" d="M176 24A92 92 0 0 1 132 190"/><path class="gb-arm" d="M178 22L166 36M130 192V206"/><clipPath id="gb"><circle cx="112" cy="106" r="74"/></clipPath><circle class="gb-sea" cx="112" cy="106" r="74"/><g clip-path="url(#gb)"><path class="gb-land" d="M92 38q22-10 34 4l14 2-4 14-18 6 2 10-16 4-14-10-12 2-2-16zM96 88l22-6 30 8 12 16-12 14-4 24-16 24-12-10-2-22-20-10-8-20zM34 76l18 4 6 18-10 20-14 6zM164 58l26 6v34l-18-6-10-16zM162 132l18-4 8 18-20 8z"/><path class="gb-grid" d="M112 30v152M38 106h148M58 54q54 26 108 0M58 158q54-26 108 0M112 32q-50 74 0 148M112 32q50 74 0 148"/></g><path class="stone2" d="M84 204H176L186 224H74Z"/><path class="stone" d="M60 222H200V240H60Z"/></svg>`);
// L'horloge du mot le plus long : le fanion se lève en cas de défi, les lettres s'allument une fois le tirage du jour joué.
export const clockArt = (done, flag) => svg(`<svg class="art clock-art" viewBox="0 0 240 240" aria-hidden="true">${flag ? '<g class="banner"><path class="mast" d="M120 30V0"/><path class="flagb" d="M120 1q12-6 22 0t22 0v17q-12 6-22 0t-22 0z"/></g>' : ''}<path class="roofp" d="M120 18L172 66H68Z"/><path class="wall" d="M78 66H162V240H78Z"/><path class="wall2" d="M70 64H170V74H70ZM74 142H166V150H74Z"/><circle class="ck-r" cx="120" cy="108" r="30"/><circle class="ck-f" cx="120" cy="108" r="24"/><path class="ck-h" d="M120 108V91M120 108L132 114"/><circle class="ck-h" cx="120" cy="108" r="2"/>${['L', 'O', 'N', 'G'].map((c, i) => `<rect class="win${done ? ' lit' : ''}" x="${87 + (i % 2) * 36}" y="${156 + (i >> 1) * 34}" width="30" height="30" rx="7"/><text class="${done ? 'lit' : ''}" x="${102 + (i % 2) * 36}" y="${179 + (i >> 1) * 34}">${c}</text>`).join('')}<path class="wall2" d="M62 228H178V240H62Z"/></svg>`);
// L'Arène : un amphithéâtre vu de face, éclairé quand on y est attendu.
export function arenaArt(lit) {
  const at = (t, y) => [280 + 236 * Math.sin(t), y + 34 * Math.cos(t)], arch = (n, y, hh, k) => Array.from({ length: n }, (_, i) => { const t = (i - (n - 1) / 2) * (2.5 / (n - 1)), c = Math.cos(t); if (k && Math.abs(t) < .16) return ''; const [x, yy] = at(t, y), w = 13 * c + 1.5; return `<path class="ar-in" d="M${(x - w).toFixed(1)} ${(yy + hh).toFixed(1)}V${yy.toFixed(1)}a${w.toFixed(1)} ${w.toFixed(1)} 0 0 1 ${(2 * w).toFixed(1)} 0V${(yy + hh).toFixed(1)}z"/>`; }).join('');
  const band = (y, h2, cls) => `<path class="${cls}" d="M40 ${y}A240 34 0 0 0 520 ${y}V${y + h2}A240 34 0 0 1 40 ${y + h2}Z"/>`, flag = (x, y) => `<path class="ar-mast" d="M${x} ${y}V${y - 40}"/><path class="ar-flag" d="M${x} ${y - 40}q9-5 17 0t17 0v14q-9 5-17 0t-17 0z"/>`;
  return svg(`<svg class="art arena-art${lit ? ' lit' : ''}" viewBox="0 -14 560 246" aria-hidden="true"><linearGradient id="arb" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#ffe9a8" stop-opacity=".55"/><stop offset="1" stop-color="#ffe9a8" stop-opacity="0"/></linearGradient><path class="ar-beam" fill="url(#arb)" d="M268 66L40-130H190L300 66ZM292 66L520-130H370L260 66Z"/>${[70, 175, 385, 490].map((x, i) => flag(x, [52, 34, 34, 52][i])).join('')}<ellipse class="ar-top" cx="280" cy="60" rx="240" ry="34"/><ellipse class="ar-s1" cx="280" cy="63" rx="212" ry="27"/><ellipse class="ar-s2" cx="280" cy="67" rx="176" ry="20"/><ellipse class="ar-sand" cx="280" cy="71" rx="134" ry="13"/>
  ${band(60, 56, 'ar-w1')}${arch(17, 78, 24)}${band(116, 7, 'ar-b')}${band(123, 60, 'ar-w2')}${arch(15, 146, 28, true)}${band(181, 7, 'ar-b')}<path class="ar-gate" d="M246 228V176a34 34 0 0 1 68 0V228Z"/><path class="ar-in door2" d="M255 224V178a25 25 0 0 1 50 0V224Z"/></svg>`);
}
export const plotArt = () => svg(`<svg class="art plot-art" viewBox="0 0 240 240" aria-hidden="true"><path class="pole" d="M62 240V120M178 240V120"/><path class="plank" d="M50 176H190M50 206H190"/><path class="crane" d="M120 240V64M92 78H206M120 64L190 78M196 78V112"/><path class="hook" d="M196 112a7 7 0 1 1-7 7"/><path class="crate" d="M92 214H148V240H92Z"/></svg>`);
// Petites tours des niveaux de sudoku : une de plus en plus haute.
export const levelArt = n => svg(`<svg class="lvl" viewBox="0 -4 64 100" aria-hidden="true"><path class="roof" d="M8 ${80 - n * 16}L32 ${62 - n * 16}L56 ${80 - n * 16}Z"/><path class="wall" d="M13 ${80 - n * 16}H51V96H13Z"/>${Array.from({ length: n }, (_, i) => `<rect class="win lit" x="20" y="${84 - (i + 1) * 16 + 3}" width="9" height="9" rx="2"/><rect class="win lit" x="35" y="${84 - (i + 1) * 16 + 3}" width="9" height="9" rx="2"/>`).join('')}<path class="door" d="M28 96V89a4 4 0 0 1 8 0V96Z"/></svg>`);
