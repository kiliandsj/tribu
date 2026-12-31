// Portraits : affichage, recadrage dans le navigateur, envoi.
import { h, api, act, sheet, toast } from './ui.js';
export const avatar = (p, cls = '') => h('span.pic', { class: `${cls} tone${p.id % 6}` }, p.photo ? h('img', { src: `/api/people/${p.id}/photo/${p.photo}`, alt: '', loading: 'lazy', draggable: 'false' }) : [...(p.first || '?')][0].toUpperCase());
// Décode l'image ; si la voie rapide échoue ou se bloque, on passe par une balise <img>.
async function load(file) {
  const quick = createImageBitmap(file, { imageOrientation: 'from-image' }), late = new Promise((_, no) => setTimeout(() => no(new Error('délai')), 6000));
  try { return await Promise.race([quick, late]); } catch { /* anciens navigateurs, formats particuliers */ }
  const u = URL.createObjectURL(file); try { const i = new Image(); i.src = u; await i.decode(); return i; } finally { setTimeout(() => URL.revokeObjectURL(u), 1000); }
}
function crop(p, img, done) {
  const S = 480, c = h('canvas.crop', { width: S, height: S, 'aria-label': 'Aperçu du portrait, à déplacer' }), g = c.getContext('2d'), base = S / Math.min(img.width, img.height); let k = 1, x = 0, y = 0, last = null;
  const draw = () => { const w = img.width * base * k, ht = img.height * base * k, mx = (w - S) / 2, my = (ht - S) / 2; x = Math.min(mx, Math.max(-mx, x)); y = Math.min(my, Math.max(-my, y)); g.fillStyle = '#fff'; g.fillRect(0, 0, S, S); g.imageSmoothingQuality = 'high'; g.drawImage(img, S / 2 - w / 2 + x, S / 2 - ht / 2 + y, w, ht); };
  c.addEventListener('pointerdown', e => { c.setPointerCapture(e.pointerId); last = [e.clientX, e.clientY]; });
  c.addEventListener('pointermove', e => { if (!last) return; const r = S / c.clientWidth; x += (e.clientX - last[0]) * r; y += (e.clientY - last[1]) * r; last = [e.clientX, e.clientY]; draw(); });
  for (const t of ['pointerup', 'pointercancel']) c.addEventListener(t, () => { last = null; });
  const s = sheet(`Photo de ${p.first}`, h('div.cropbox', c), h('label.field', h('span', 'Zoom'), h('input', { type: 'range', min: 1, max: 4, step: .01, value: 1, oninput: e => { const n = +e.target.value; x *= n / k; y *= n / k; k = n; draw(); } })), h('p.muted', 'Fais glisser la photo pour cadrer le visage.'),
    h('div.row.end', h('button.btn', { onclick: () => s.close() }, 'Annuler'), h('button.btn.main', { onclick: act(async () => { const r = await api('PUT', `/people/${p.id}/photo`, { image: c.toDataURL('image/jpeg', .84) }); s.close(); await done(r.photo); }) }, 'Utiliser cette photo')));
  draw();
}
export function portrait(p, edit, done) {
  if (!edit) return h('div.portrait', avatar(p, 'xl'));
  const name = p.photo ? 'Changer la photo' : 'Ajouter une photo', btn = h('button.btn', { onclick: () => { file.value = ''; file.click(); } }, name);
  // Le champ doit rester dans la page : Safari oublie un champ détaché pendant que le sélecteur est ouvert, et le choix se perd.
  const file = h('input.offscreen', { type: 'file', accept: 'image/*', tabindex: -1, 'aria-hidden': 'true', onchange: async () => {
    const f = file.files[0]; if (!f || btn.disabled) return; btn.disabled = true; btn.textContent = 'Ouverture de la photo…';
    try { const img = await load(f); if (btn.isConnected) crop(p, img, done); } catch { toast('Cette image ne peut pas être lue. Essaie un JPEG ou un PNG.', { bad: true }); } finally { btn.disabled = false; btn.textContent = name; }
  } });
  return h('div.portrait', avatar(p, 'xl'), file, h('div', btn, p.photo && h('button.link', { onclick: act(async () => { await api('DELETE', `/people/${p.id}/photo`); await done(null); }) }, 'Retirer')));
}
