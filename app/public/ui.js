// Petites briques d'interface partagées par tous les modules.
// « condition && élément » vaut parfois false : le navigateur écrirait le mot « false » à l'écran, on l'ignore partout.
for (const k of ['append', 'replaceChildren']) { const native = Element.prototype[k]; Element.prototype[k] = function (...l) { return native.apply(this, l.filter(x => x !== null && x !== undefined && x !== false)); }; }
export function h(tag, props, ...kids) {
  if (props instanceof Node || typeof props !== 'object' || Array.isArray(props) || props === null) { if (props !== null && props !== undefined) kids.unshift(props); props = {}; }
  const [name, ...cls] = tag.split('.'), el = document.createElement(name || 'div');
  if (cls.length) el.className = cls.join(' ');
  if (name === 'button' && !props.type) el.type = 'button';
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'css') for (const [p, x] of Object.entries(v)) el.style.setProperty(p, x);
    else if (k === 'class') el.className += ' ' + v;
    else if (['value', 'checked', 'selected', 'disabled', 'textContent'].includes(k)) el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(9).filter(k => k !== null && k !== undefined && k !== false)); return el;
}
const P = {
  back: '<path d="M15 5l-7 7 7 7"/>', plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>', close: '<path d="M6 6l12 12M18 6L6 18"/>',
  gear: '<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.5"/><circle cx="8" cy="17" r="2.5"/>',
  undo: '<path d="M8 5L4 9l4 4"/><path d="M4 9h10a5 5 0 010 10H9"/>', erase: '<path d="M8 19l-4-4L14 5l6 6-8 8zM20 19H8M9 10l6 6"/>',
  pencil: '<path d="M5 19l1-4L16 5l3 3L9 18z"/>', bulb: '<path d="M9 17h6M10 20h4M8.5 14a5.5 5.5 0 117 0c-.7.6-1 1.400-1 3h-5c0-1.600-.3-2.400-1-3z"/>',
  pause: '<path d="M9 6v12M15 6v12"/>', play: '<path d="M8 5l11 7-11 7z"/>', full: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  target: '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="1.500"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>', home: '<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>',
  users: '<circle cx="9" cy="8" r="3.500"/><path d="M3 20c0-4 2.500-6 6-6s6 2 6 6M16 4.500a3.500 3.500 0 010 7M18 14.500c2 .8 3 2.600 3 5.500"/>',
  sums: '<path d="M4 7.500h7M7.500 4v7M14 7.500h6M4.800 14.800l5 5M9.800 14.800l-5 5M14 17.300h6"/><path d="M17 14.600v.01M17 20v.01" stroke-width="2.600"/>',
  scope: '<path d="M4 13L17 5.500l2.500 4.300L6.500 17.300zM9.500 15.500L7 21M11 15l4 6M19.500 9.800l1.700-1-2.500-4.300-1.700 1"/>', bulb: '<path d="M9 18h6M10 21h4M8.500 15A6 6 0 1115.500 15c-.6.500-.8 1-.8 1.700H9.300c0-.7-.2-1.200-.8-1.700z"/>',
  grid: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 9.300h16M4 14.700h16M9.300 4v16M14.700 4v16"/>',
  cake: '<path d="M4 20h16v-6a2 2 0 00-2-2H6a2 2 0 00-2 2zM4 16c2 1.500 3 1.500 4 0 1.500 1.500 2.500 1.500 4 0 1.500 1.500 2.500 1.500 4 0 1 1.500 2 1.500 4 0M12 12V8M12 5.500V4"/>',
  tree: '<rect x="8.500" y="3" width="7" height="5" rx="1.500"/><rect x="3" y="16" width="7" height="5" rx="1.500"/><rect x="14" y="16" width="7" height="5" rx="1.500"/><path d="M12 8v4M6.500 16v-4h11v4"/>',
  camera: '<path d="M4 8h4l1.500-3h5L16 8h4v11H4z"/><circle cx="12" cy="13" r="3.500"/>', dice: '<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M9 9h.01M15 9h.01M12 12h.01M9 15h.01M15 15h.01"/>', sun: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.600 5.600L7 7M17 17l1.400 1.400M18.400 5.600L17 7M7 17l-1.400 1.400"/>', moon: '<path d="M19.500 14.500A8 8 0 0 1 9.500 4.500a8 8 0 1 0 10 10z"/>', trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/>', link: '<path d="M10 14a4 4 0 006 0l3-3a4 4 0 00-6-6l-1 1M14 10a4 4 0 00-6 0l-3 3a4 4 0 006 6l1-1"/>', list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>', note: '<path d="M5 4h14v11l-5 5H5zM14 20v-5h5M8.500 9h7M8.500 13h3"/>', check: '<path d="M5 12.500l4.500 4.500L19 7.500"/>',
  flag: '<path d="M6 21V4M6 5h11l-2.500 4L17 13H6"/>', next: '<path d="M9 5l7 7-7 7"/>', down: '<path d="M5 9l7 7 7-7"/>', shuffle: '<path d="M4 7h3l10 10h3M4 17h3l3-3M14 10l3-3h3M17 4l3 3-3 3M17 14l3 3-3 3"/>', letters: '<rect x="3" y="8" width="8" height="9" rx="2"/><rect x="13" y="8" width="8" height="9" rx="2"/><path d="M5.500 14.500L7 10.500l1.500 4M16 10.500v4h2.500"/>',
  map: '<path d="M4 6l5-2 6 2 5-2v14l-5 2-6-2-5 2zM9 4v14M15 6v14"/>',
  trophy: '<path d="M8 4h8v6a4 4 0 01-8 0zM8 6H4c0 3 1.500 5 4 5M16 6h4c0 3-1.500 5-4 5M12 14v4M8 20h8"/>', flame: '<path d="M12 3c1 4 5.500 6 5.500 11a5.500 5.500 0 01-11 0c0-2.500 1.500-3.500 2-5.500 1.500.8 2 2 2 3C12 9.500 12.500 6.500 12 3z"/>',
  star: '<path d="M12 4l2.500 5.200 5.700.7-4.200 3.900 1.100 5.700L12 16.700 6.900 19.500 8 13.800 3.800 9.900l5.700-.7z"/>', bolt: '<path d="M13 3L6 13h5l-1 8 7-10h-5z"/>', crown: '<path d="M4 8l4 4 4-7 4 7 4-4-1.500 10h-13z"/>',
};
export const icon = n => { const t = document.createElement('template'); t.innerHTML = `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${P[n]}</svg>`; return t.content.firstChild; };
export const ibtn = (n, label, onclick, cls = '') => h('button.ib', { class: cls, 'aria-label': label, title: label, onclick }, icon(n));

export async function api(method, path, body) {
  let r;
  try { r = await fetch('/api' + path, { method, headers: { 'Content-Type': 'application/json', 'X-Tribu': '1' }, body: body && JSON.stringify(body) }); }
  catch { throw Object.assign(new Error('Pas de connexion au serveur.'), { offline: true }); }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) { if (r.status === 401 && !/login|link|setup/.test(path)) dispatchEvent(new Event('tribu-out')); throw Object.assign(new Error(d.error || 'Le serveur ne répond pas correctement.'), { status: r.status, offline: r.status >= 502 }); }
  return d;
}
export function toast(msg, { action, onaction, ms = 4500, bad } = {}) {
  const t = h('div.toast', { class: bad ? 'bad' : '' }, h('span', msg), action && h('button', { onclick: () => { t.remove(); onaction(); } }, action), ms > 9000 && ibtn('close', 'Fermer', () => t.remove()));
  document.getElementById('toasts').append(t); setTimeout(() => t.remove(), ms); return t;
}
export const oops = e => toast(e.message, { bad: true });
// Désactive le bouton pendant l'appel, affiche l'erreur éventuelle.
export const act = fn => async ev => { const b = ev?.currentTarget; if (b?.disabled) return; if (b) b.disabled = true; try { await fn(ev); } catch (e) { oops(e); } finally { if (b) b.disabled = false; } };

export function sheet(title, ...content) {
  const d = h('dialog.sheet', { 'aria-label': title, onclick: e => { if (e.target === d) d.close(); }, onclose: () => d.remove() },
    h('div.sheet-in', h('header', h('h2', title), ibtn('close', 'Fermer', () => d.close())), ...content));
  document.body.append(d); d.showModal(); return d;
}
export const confirmSheet = (title, text, label, fn) => { const d = sheet(title, h('p', text), h('div.row.end', h('button.btn', { onclick: () => d.close() }, 'Annuler'), h('button.btn.danger', { onclick: act(async () => { await fn(); d.close(); }) }, label))); return d; };
export const field = (label, input, help) => h('label.field', h('span', label), input, help && h('small', help));
export const input = (o = {}) => h('input', { type: 'text', autocomplete: 'off', ...o });
export const select = (opts, value, o = {}) => h('select', o, opts.map(([v, t]) => h('option', { value: v, selected: String(v) === String(value ?? '') }, t)));
export function form(kids, label, fn) {
  const b = h('button.btn.main', { type: 'submit' }, label), err = h('p.err', { role: 'alert' });
  return h('form', { onsubmit: async e => { e.preventDefault(); if (b.disabled) return; b.disabled = true; err.textContent = ''; try { await fn(); } catch (x) { err.textContent = x.message; } finally { b.disabled = false; } } }, ...kids, err, h('div.row.end', b));
}
export const check = (label, checked, onchange, o = {}) => h('label.check', h('input', { type: 'checkbox', checked, onchange, ...o }), h('span', label));
// Classement long : les premiers et soi-même, le reste au toucher.
export function fold(ol, n = 5) {
  const hide = [...ol.children].filter((x, i) => i >= n && !x.classList.contains('me')); if (hide.length < 2) return ol; hide.forEach(x => { x.hidden = true; });
  const b = h('button.link.more', { onclick: () => { hide.forEach(x => { x.hidden = false; }); b.remove(); } }, `Voir les ${ol.children.length}`); return h('div.folded', ol, b);
}
export const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
export function dateInput(label, v = {}, yearHelp) {
  const d = select([['', 'Jour'], ...Array.from({ length: 31 }, (_, i) => [i + 1, i + 1])], v.d, { 'aria-label': label + ' : jour' });
  const m = select([['', 'Mois'], ...MONTHS.map((x, i) => [i + 1, x])], v.m, { 'aria-label': label + ' : mois' });
  const y = input({ inputmode: 'numeric', maxlength: 4, placeholder: 'Année', value: v.y ?? '', 'aria-label': label + ' : année' });
  return { el: h('div.field', h('span', label), h('div.date', d, m, y), yearHelp && h('small', yearHelp)), get: () => ({ d: d.value, m: m.value, y: y.value.trim() }) };
}
export const dayText = (d, m) => `${d === 1 ? '1er' : d} ${MONTHS[m - 1]}`;
export const dateText = ({ d, m, y }) => [d && m ? dayText(d, m) : m ? MONTHS[m - 1] : '', y].filter(Boolean).join(' ');
export const inDays = n => n === 0 ? 'aujourd’hui' : n === 1 ? 'demain' : `dans ${n} jours`;
export const clock = s => { s = Math.max(0, Math.floor(s)); const p = n => String(n).padStart(2, '0'), H = Math.floor(s / 3600); return (H ? H + ':' : '') + p(Math.floor(s / 60) % 60) + ':' + p(s % 60); };
export const plural = (n, a, b = a + 's') => `${n} ${n > 1 ? b : a}`;
export const empty = (title, text, ...a) => h('div.empty', h('h2', title), h('p', text), ...a);
