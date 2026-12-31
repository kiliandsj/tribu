import { h, api, form, field, input, select, dateInput, sheet, confirmSheet, icon, inDays, dayText, MONTHS, empty } from '../ui.js';
import { avatar, portrait } from '../photo.js';
import { svg, cakeArt } from '../scene.js';
const full = b => [b.first, b.last].filter(Boolean).join(' ');
const ageText = b => b.age ? `${b.age} ${b.age > 1 ? 'ans' : 'an'}` : '';
const DAY = 864e5, SHORT = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

// La roue de l'année : aujourd'hui en haut, la suite dans le sens des aiguilles d'une montre.
function wheel(list, open) {
  const now = new Date(), y0 = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()), P = (a, r) => [200 + Math.sin(a) * r, 200 - Math.cos(a) * r], A = days => days / 365.25 * 2 * Math.PI;
  let s = '';
  for (let i = -1; i < 12; i++) {
    const from = Date.UTC(now.getFullYear(), now.getMonth() + i + (i < 0 ? 12 : 0), 1), to = Date.UTC(now.getFullYear(), now.getMonth() + i + (i < 0 ? 12 : 0) + 1, 1); let a = A((from - y0) / DAY), b = A((to - y0) / DAY); const m = new Date(from).getUTCMonth();
    if (i < 0) continue; if (i === 0) { /* le mois en cours est coupé par aujourd'hui : on le dessine d'un seul tenant */ }
    const g = .012, [x1, y1] = P(a + g, 183), [x2, y2] = P(b - g, 183), mid = ((a + b) / 2 + 4 * Math.PI) % (2 * Math.PI), low = mid > Math.PI / 2 && mid < 1.5 * Math.PI, r = low ? 188 : 178, [t1, u1] = P(low ? b : a, r), [t2, u2] = P(low ? a : b, r);
    s += `<path class="mo q${Math.floor(((m + 1) % 12) / 3)}" d="M${x1} ${y1}A183 183 0 0 1 ${x2} ${y2}"/><path id="mo${m}" class="np" d="M${t1} ${u1}A${r} ${r} 0 0 ${low ? 0 : 1} ${t2} ${u2}"/><text class="mt"><textPath href="#mo${m}" startOffset="50%">${SHORT[m]}</textPath></text>`;
  }
  const placed = [], pins = list.map(b => { const a = A(b.days); let p; search: for (const near of [44, 30]) for (const [r, o] of [[141, 0], [98, 0], [141, .2], [98, .3], [141, -.2], [98, -.3], [141, .45], [98, .6]]) { p = P(a + o, r); if (!placed.some(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < near)) break search; } const free = !placed.some(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < 24); if (free) placed.push(p); const [ex, ey] = P(a, 166); s += `<path class="ray" d="M${p[0]} ${p[1]}L${ex} ${ey}"/>`; return free && h('button.pin', { css: { left: p[0] / 4 + '%', top: p[1] / 4 + '%' }, 'aria-label': `${full(b)}, ${dayText(b.d, b.m)}, ${inDays(b.days)}`, class: b.days === 0 ? 'now' : '', onclick: () => open(b) }, avatar(b)); });
  const n = list[0], same = list.filter(b => b.days === n.days);
  return h('section.wheel', svg(`<svg viewBox="0 0 400 400" aria-hidden="true"><circle class="disc" cx="200" cy="200" r="168"/>${s}<path class="hand" d="M200 14l-11-20h22z"/></svg>`), h('div.hub', h('b', n.days === 0 ? 'Auj.' : n.days), h('span', n.days === 0 ? 'on fête' : n.days === 1 ? 'jour avant' : 'jours avant'), h('strong', same.length > 2 ? `${same[0].first} et ${same.length - 1} autres` : same.map(b => b.first).join(' et '))), pins);
}
async function render(host, _, ctx) {
  let all = [], gid = 0, q = ''; const groups = ctx.me.groups, body = h('div.bd');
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
    body.replaceChildren(...(!list.length ? [empty(all.length ? 'Aucun résultat' : 'La roue est vide', all.length ? 'Essaie un autre nom ou un autre groupe.' : 'Ajoute le premier anniversaire : il sera visible par ton groupe.')] : [!q && wheel(list, show),
      h('div.months', months.map(m => h('section', h('h2.sec', MONTHS[m[0].m - 1].replace(/^./, c => c.toUpperCase())), h('div.list', m.map(b => h('button.item', { onclick: () => show(b) }, avatar(b), h('span.grow', h('b', full(b)), h('small', [dayText(b.d, b.m), ageText(b), groups.length > 1 && groups.find(g => g.id === b.group)?.name].filter(Boolean).join(', '))), h('small', inDays(b.days))))))))].filter(Boolean)));
  }
  const load = async () => { all = await api('GET', '/birthdays'); draw(); };
  const chips = groups.length > 1 && h('div.chips', [{ id: 0, name: 'Tous' }, ...groups].map(g => h('button.chip', { 'aria-pressed': String(g.id === gid), onclick: e => { gid = g.id; for (const c of chips.children) c.setAttribute('aria-pressed', String(c === e.currentTarget)); draw(); } }, g.name)));
  await load();
  host.append(ctx.page('Anniversaires', { actions: [groups.length > 0 && h('button.btn.main', { onclick: () => edit() }, icon('plus'), 'Ajouter')] },
    !groups.length && empty('Aucun groupe', 'Il faut appartenir à un groupe pour partager des dates.'), chips, all.length > 7 && input({ type: 'search', placeholder: 'Rechercher un prénom ou un nom', 'aria-label': 'Rechercher', oninput: e => { q = e.target.value.trim().toLocaleLowerCase('fr'); draw(); } }), groups.length > 0 && body));
  const again = () => load().catch(() => {}), off = [ctx.on('people', again), ctx.on('resume', again)]; return () => off.forEach(f => f());
}
export default {
  id: 'birthdays', path: 'anniversaires', name: 'Anniversaires', icon: 'cake', color: 'rose', render,
  place(list) {
    const n = list?.[0], next = list?.[1];
    return { art: cakeArt(n ? n.days : null, n?.days === 0), text: !n ? 'Ajoute une première date' : n.days === 0 ? `On fête ${n.first} aujourd’hui` : `${n.first} ${inDays(n.days)}`, more: next && `puis ${next.first}, ${dayText(next.d, next.m)}` };
  },
};
