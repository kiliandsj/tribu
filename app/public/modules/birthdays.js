import { h, api, form, field, input, select, dateInput, sheet, confirmSheet, icon, ibtn, inDays, dayText, MONTHS, empty } from '../ui.js';
import { avatar, portrait } from '../photo.js';
import { svg, cakeArt, moment, sky, snow, crest } from '../scene.js';
const full = b => [b.first, b.last].filter(Boolean).join(' ');
const ageText = b => b.age ? `${b.age} ${b.age > 1 ? 'ans' : 'an'}` : '';
const SHORT = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'], CARD = 126, H = 430;
const season = m => m === 11 || m < 2 ? 'winter' : m < 5 ? 'spring' : m < 8 ? 'summer' : 'autumn';

// La guirlande de l'année : douze mois à partir d'aujourd'hui. Un mois vide reste étroit, un mois chargé s'élargit.
function garland(list, open, room) {
  const now = new Date(), M = now.getMonth(), D = now.getDate(), SIDE = room >= 1000 ? 88 : 0, LEAD = 214 + SIDE;
  const months = Array.from({ length: 13 }, (_, i) => ({ m: (M + i) % 12, i, days: new Date(now.getFullYear(), M + i + 1, 0).getDate(), who: [] }));
  for (const b of list) { const k = (b.m - 1 - M + 12) % 12; months[k === 0 && b.d < D ? 12 : k].who.push(b); }
  if (!months[12].who.length) months.pop();
  if (!months[0].who.length && months[0].days - D < 7) months.shift(); // fin de mois sans date : on commence au mois suivant
  const need = p => Math.max(p.i === 0 && !p.who.length ? 104 : 140, p.who.length * CARD + 34);
  const spare = Math.max(0, room - LEAD - months.reduce((s, p) => s + need(p), 0)) / months.length; // écran large et peu de dates : on étire
  let x = LEAD; for (const p of months) { p.x = x; p.w = need(p) + spare; x += p.w; }
  const W = Math.ceil(x + 24), hang = [];
  for (const p of months) { // à sa date, puis on écarte les portraits qui se toucheraient
    const lo = p.x + CARD / 2 + 8, hi = p.x + p.w - CARD / 2 - 8, from = p.i === 0 ? D : 1, to = p.i === 12 ? D : p.days; p.who.sort((a, b) => a.d - b.d);
    const at = p.who.map(b => lo + (hi - lo) * Math.min(1, Math.max(0, (b.d - from) / Math.max(1, to - from))));
    for (let i = 1; i < at.length; i++) at[i] = Math.max(at[i], at[i - 1] + CARD); for (let i = at.length - 1, cap = hi; i >= 0; i--) { at[i] = Math.min(at[i], cap); cap = at[i] - CARD; }
    p.who.forEach((b, i) => hang.push({ b, x: at[i], p }));
  }
  const rope = (p, t) => 34 + 4 * Math.min(46, 16 + p.w * .07) * t * (1 - t), f = n => n.toFixed(1);
  const wave = (y, amp, len, ph) => { let d = `M0 ${H}V${y}`; for (let a = 0; a <= W + 40; a += 40) d += `L${a} ${f(y + Math.sin(a / len + ph) * amp)}`; return d + `V${H}Z`; };
  const stops = months.map(p => `<stop class="g-${season(p.m)}" offset="${f((p.x + p.w / 2) / W * 100)}%"/>`).join('');
  const lands = months.map((p, n) => {
    const sag = Math.min(46, 16 + p.w * .07), s = season(p.m), flags = Math.max(3, Math.round(p.w / 30));
    const tree = (tx, k) => { const ty = 318 + Math.sin(tx / 170 + 1) * 12; return `<g class="s-${s}" transform="translate(${f(tx)} ${f(ty)}) scale(${k})">${s === 'winter' ? '<circle class="snowcap" cx="-14" cy="-54" r="19"/><circle class="snowcap" cx="13" cy="-58" r="21"/><circle class="snowcap" cx="0" cy="-77" r="19"/>' : ''}<path class="trunk" d="M-5 8Q-3 -20 -4 -44H4Q3 -20 6 8Z"/><circle class="leaf0" cx="-14" cy="-49" r="19"/><circle class="leaf1" cx="13" cy="-53" r="21"/><circle class="leaf2" cx="0" cy="-72" r="19"/></g>`; };
    return { back: tree(p.x + 30 + (n * 53) % 40, .8 + (n * 7 % 4) * .1) + (p.w > 240 ? tree(p.x + p.w - 60 - (n * 31) % 50, .7) : ''),
      front: `<path class="rope" d="M${f(p.x)} 34Q${f(p.x + p.w / 2)} ${f(34 + 2 * sag)} ${f(p.x + p.w)} 34"/>${Array.from({ length: flags }, (_, i) => { const t = (i + .5) / flags, a = p.x + p.w * t, y = rope(p, t) - 1; return `<path class="flag${(i + n) % 4}" d="M${f(a - 8)} ${f(y)}H${f(a + 8)}L${f(a)} ${f(y + 17)}Z"/>`; }).join('')}<path class="pole" d="M${f(p.x)} 28V${f(330 + Math.sin(p.x / 170 + 1) * 12)}"/>`,
      name: `<text class="mname" x="${f(p.x + p.w / 2)}" y="376">${p.w < 136 ? SHORT[p.m] : MONTHS[p.m]}</text>` };
  });
  const cards = hang.map(({ b, x: cx, p }, i) => { const y = rope(p, (cx - p.x) / p.w), drop = 16 + (i * 29 + b.id * 11) % 34, next = b.days === list[0].days; return { string: `<path class="string" d="M${f(cx)} ${f(y)}V${f(y + drop + 8)}"/>`, el: h('button.lantern', { class: next ? 'next' : '', css: { left: cx + 'px', top: y + drop + 'px', '--w': (i * 7 % 10) / -3 + 's' }, 'aria-label': `${full(b)}, ${dayText(b.d, b.m)}, ${inDays(b.days)}`, onclick: () => open(b) }, avatar(b), h('span.plate', h('b', b.first), h('span', `${b.d === 1 ? '1er' : b.d} ${SHORT[b.m - 1]}`), next && ageText(b) && h('em', ageText(b)), h('small', next ? inDays(b.days) : ageText(b) || inDays(b.days)))) }; });
  const last = lands.length && months.at(-1), end = f(last.x + last.w), n = list[0], same = list.filter(b => b.days === n.days);
  const art = svg(`<svg class="strip" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true"><defs><linearGradient id="yr" gradientUnits="userSpaceOnUse" x1="0" x2="${W}" y1="0" y2="0">${stops}</linearGradient></defs><g class="soil"><path fill="url(#yr)" opacity=".55" d="${wave(290, 16, 210, 0)}"/><path fill="url(#yr)" d="${wave(318, 12, 170, 1)}"/></g><path class="pole" d="M${SIDE + 102} 200V336"/>${lands.map(l => l.back).join('')}${lands.map(l => l.front).join('')}<path class="pole" d="M${end} 28V326"/>${cards.map(c => c.string).join('')}${lands.map(l => l.name).join('')}</svg>`);
  const strip = h('div.track2', { css: { width: W + 'px' } }, art, h('div.today', { css: { left: SIDE + 16 + 'px' } }, h('small', 'Aujourd’hui'), h('b', `${D === 1 ? '1er' : D} ${MONTHS[M]}`), h('p', n.days === 0 ? `On fête ${same.map(b => b.first).join(' et ')}` : [h('strong', n.days), ` ${n.days > 1 ? 'jours' : 'jour'} avant ${same.length > 2 ? `${same[0].first} et ${same.length - 1} autres` : same.map(b => b.first).join(' et ')}`])), cards.map(c => c.el));
  const view = h('div.roll', { tabindex: 0, role: 'region', 'aria-label': 'Guirlande des anniversaires, à faire défiler' }, strip), go = d => view.scrollBy({ left: d * view.clientWidth * .8, behavior: 'smooth' });
  const prev = ibtn('back', 'Mois précédents', () => go(-1), 'nav l'), nxt = ibtn('back', 'Mois suivants', () => go(1), 'nav r'), edges = () => { prev.hidden = view.scrollLeft < 8; nxt.hidden = view.scrollLeft + view.clientWidth > view.scrollWidth - 8; };
  view.addEventListener('scroll', edges, { passive: true }); requestAnimationFrame(edges);
  let grab = null; // glisser à la souris ; au doigt, le défilement est natif
  view.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' && !e.button) grab = { x: e.clientX, s: view.scrollLeft, moved: false }; });
  view.addEventListener('pointermove', e => { if (!grab) return; const d = e.clientX - grab.x; if (Math.abs(d) > 5) grab.moved = true; if (grab.moved) view.scrollLeft = grab.s - d; });
  view.addEventListener('pointerup', () => { const g = grab; grab = null; if (g?.moved) view.addEventListener('click', e => { e.stopPropagation(); e.preventDefault(); }, { capture: true, once: true }); }); view.addEventListener('pointerleave', () => { grab = null; });
  return { el: h('div.garland', view, prev, nxt), view };
}
async function render(host, _, ctx) {
  let all = [], gid = 0, q = '', roll = null; const at = moment(), groups = ctx.me.groups, body = h('div.bd'), stage = h('div.stage2');
  const edit = b => {
    const f = input({ required: true, maxlength: 60, value: b?.first || '' }), l = input({ maxlength: 60, value: b?.last || '' }), d = dateInput('Date de naissance', b || {}, 'Année facultative : elle sert à afficher l’âge.');
    const g = select(groups.map(g => [g.id, g.name]), gid || groups[0]?.id);
    const s = sheet(b ? full(b) : 'Nouvel anniversaire', b && portrait(b, true, async () => { s.close(); await load(); edit(all.find(x => x.id === b.id)); }), form([field('Prénom', f), field('Nom', l), d.el, !b && groups.length > 1 && field('Groupe', g, 'Seuls ses membres verront cette date.')], b ? 'Enregistrer' : 'Ajouter', async () => {
      await api(b ? 'PUT' : 'POST', '/birthdays' + (b ? '/' + b.id : ''), { first: f.value, last: l.value, birth: d.get(), group: g.value }); s.close(); await load();
    }), b && !b.tree && h('div.actions', h('button.btn.danger', { onclick: () => { s.close(); confirmSheet('Supprimer cet anniversaire ?', `${full(b)} disparaîtra pour tout le groupe.`, 'Supprimer', async () => { await api('DELETE', '/birthdays/' + b.id); await load(); }); } }, 'Supprimer')),
      b?.tree && h('p.muted', 'Cette personne figure aussi dans l’arbre généalogique.'));
  };
  const show = b => b.edit ? edit(b) : sheet(full(b), portrait(b), h('p', `${dayText(b.d, b.m)}${b.y ? ' ' + b.y : ''}, ${inDays(b.days)}${b.age ? ` (${ageText(b)})` : ''}.`), h('p.muted', 'Seule la personne qui a ajouté cette date peut la modifier.'));
  function draw() {
    const list = all.filter(b => (!gid || b.group === gid) && full(b).toLocaleLowerCase('fr').includes(q));
    const months = []; for (const b of list) { if (months.at(-1)?.[0].m !== b.m) months.push([]); months.at(-1).push(b); }
    const left = roll?.scrollLeft || 0; if (!q) { if (list.length) { const g = garland(list, show, host.clientWidth); roll = g.view; stage.replaceChildren(g.el); roll.scrollLeft = left; } else { roll = null; stage.replaceChildren(); } }
    body.replaceChildren(...(!list.length ? [empty(all.length ? 'Aucun résultat' : 'La guirlande est vide', all.length ? 'Essaie un autre nom ou un autre groupe.' : 'Ajoute le premier anniversaire : il sera visible par ton groupe.')] : [
      h('div.months', months.map(m => h('section', h('h2.sec', MONTHS[m[0].m - 1].replace(/^./, c => c.toUpperCase())), h('div.list', m.map(b => h('button.item', { onclick: () => show(b) }, avatar(b), h('span.grow', h('b', full(b)), h('small', [dayText(b.d, b.m), ageText(b), groups.length > 1 && groups.find(g => g.id === b.group)?.name].filter(Boolean).join(', '))), h('small', inDays(b.days))))))))].filter(Boolean)));
  }
  const load = async () => { all = await api('GET', '/birthdays'); draw(); };
  const chips = groups.length > 1 && h('div.chips', [{ id: 0, name: 'Tous' }, ...groups].map(g => h('button.chip', { 'aria-pressed': String(g.id === gid), onclick: e => { gid = g.id; for (const c of chips.children) c.setAttribute('aria-pressed', String(c === e.currentTarget)); draw(); } }, g.name)));
  const find = input({ type: 'search', placeholder: 'Rechercher un prénom ou un nom', 'aria-label': 'Rechercher', oninput: e => { q = e.target.value.trim().toLocaleLowerCase('fr'); draw(); } });
  const top = ctx.page('Anniversaires', { cls: `bdpage scene ${at.phase} ${at.season}`, wide: true, actions: [groups.length > 0 && h('button.btn.main', { onclick: () => edit() }, icon('plus'), 'Ajouter')] }, chips, stage, h('section.under', crest(1), h('div.inner', !groups.length && empty('Aucun groupe', 'Il faut appartenir à un groupe pour partager des dates.'), find, groups.length > 0 && body)));
  top.prepend(sky(at), ...(at.season === 'winter' ? [snow()] : [])); host.append(top);
  await load(); find.hidden = all.length <= 7;
  let hw = host.clientWidth; const ro = new ResizeObserver(() => { if (host.clientWidth !== hw) { hw = host.clientWidth; draw(); } }); ro.observe(host);
  const again = () => load().catch(() => {}), off = [ctx.on('people', again), ctx.on('resume', again)]; return () => { off.forEach(f => f()); ro.disconnect(); };
}
export default {
  id: 'birthdays', path: 'anniversaires', name: 'Anniversaires', icon: 'cake', color: 'rose', render,
  place(list) {
    const n = list?.[0], next = list?.[1];
    return { art: cakeArt(n ? n.days : null, n?.days === 0), text: !n ? 'Ajoute une première date' : n.days === 0 ? `On fête ${n.first} aujourd’hui` : `${n.first} ${inDays(n.days)}`, more: next && `puis ${next.first}, ${dayText(next.d, next.m)}` };
  },
};
