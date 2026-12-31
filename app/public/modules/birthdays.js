import { h, api, form, field, input, select, dateInput, sheet, confirmSheet, icon, inDays, dayText, MONTHS, empty, act } from '../ui.js';
const full = b => [b.first, b.last].filter(Boolean).join(' ');
const ageText = b => b.age ? `${b.age} ${b.age > 1 ? 'ans' : 'an'}` : '';

async function render(host, _, ctx) {
  let all = [], gid = 0, q = ''; const groups = ctx.me.groups, body = h('div');
  const edit = b => {
    const f = input({ required: true, maxlength: 60, value: b?.first || '' }), l = input({ maxlength: 60, value: b?.last || '' }), d = dateInput('Date de naissance', b || {}, 'Année facultative : elle sert à afficher l’âge.');
    const g = select(groups.map(g => [g.id, g.name]), gid || groups[0]?.id);
    const s = sheet(b ? full(b) : 'Nouvel anniversaire', form([field('Prénom', f), field('Nom', l), d.el, !b && groups.length > 1 && field('Groupe', g, 'Seuls ses membres verront cette date.')], b ? 'Enregistrer' : 'Ajouter', async () => {
      await api(b ? 'PUT' : 'POST', '/birthdays' + (b ? '/' + b.id : ''), { first: f.value, last: l.value, birth: d.get(), group: g.value }); s.close(); await load();
    }), b && !b.tree && h('div.actions', h('button.btn.danger', { onclick: () => { s.close(); confirmSheet('Supprimer cet anniversaire ?', `${full(b)} disparaîtra pour tout le groupe.`, 'Supprimer', async () => { await api('DELETE', '/birthdays/' + b.id); await load(); }); } }, 'Supprimer')),
      b?.tree && h('p.muted', 'Cette personne figure aussi dans l’arbre généalogique.'));
  };
  const show = b => b.edit ? edit(b) : sheet(full(b), h('p', `${dayText(b.d, b.m)}${b.y ? ' ' + b.y : ''}, ${inDays(b.days)}${b.age ? ` (${ageText(b)})` : ''}.`), h('p.muted', 'Seule la personne qui a ajouté cette date peut la modifier.'));
  function draw() {
    const list = all.filter(b => (!gid || b.group === gid) && full(b).toLocaleLowerCase('fr').includes(q)), next = list[0], same = next ? list.filter(b => b.days === next.days) : [];
    const months = []; for (const b of list) { if (months.at(-1)?.[0].m !== b.m) months.push([]); months.at(-1).push(b); }
    body.replaceChildren(!list.length ? empty(all.length ? 'Aucun résultat' : 'Aucun anniversaire', all.length ? 'Essaie un autre nom ou un autre groupe.' : 'Ajoute le premier : il sera visible par ton groupe.') : h('div',
      !q && h('section.next', h('span.big', next.days === 0 ? 'Auj.' : next.days), h('div', h('p', next.days === 0 ? 'On fête' : next.days === 1 ? 'jour avant de fêter' : 'jours avant de fêter'), h('h2', same.map(b => b.first).join(', ')), h('p', [dayText(next.d, next.m), same.length === 1 && ageText(next)].filter(Boolean).join(', ')))),
      months.map(m => [h('h2.sec', MONTHS[m[0].m - 1].replace(/^./, c => c.toUpperCase())), h('div.list', m.map(b => h('button.item', { onclick: () => show(b) }, h('span.day', b.d), h('span.grow', h('b', full(b)), h('small', [ageText(b), groups.length > 1 && groups.find(g => g.id === b.group)?.name].filter(Boolean).join(', '))), h('small', inDays(b.days)))))])));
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
  tile(list, ctx) {
    const [n, ...rest] = list || [];
    return h('a.tile', { href: '#/anniversaires' }, h('h2', 'Anniversaires'), n ? [h('div.count', h('span.big', n.days === 0 ? 'Auj.' : n.days), h('span', n.days === 0 ? 'on fête' : n.days === 1 ? 'jour avant' : 'jours avant', h('b', n.first), ageText(n))), h('ul', rest.slice(0, 3).map(b => h('li', h('span', b.first), h('span', dayText(b.d, b.m)))))] : h('p', 'Ajoute une première date.'));
  },
};
