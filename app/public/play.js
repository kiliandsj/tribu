// Commun aux jeux plein écran : mode jour ou nuit, plein écran, écran maintenu allumé.
import { h, icon, ibtn } from './ui.js';
// Mode jour ou nuit du jeu : celui de l'appareil au départ, puis le dernier choix, mémorisé sur l'appareil.
export function daylight(ctx) {
  const system = matchMedia('(prefers-color-scheme: dark)'), metas = [...document.querySelectorAll('meta[name=theme-color]')], before = metas.map(m => m.content), b = h('button.ib', { onclick: () => { ctx.store.set('day', !day()); paint(); } });
  const day = () => ctx.store.get('day') ?? !system.matches;
  function paint() { const d = day(), label = d ? 'Passer en mode nuit' : 'Passer en mode jour'; document.body.classList.toggle('day', d); document.body.classList.toggle('dark', !d); document.documentElement.style.background = d ? '#dde5ef' : '#12143a'; b.replaceChildren(icon(d ? 'moon' : 'sun')); b.title = label; b.setAttribute('aria-label', label); metas.forEach(m => { m.content = d ? '#dde5ef' : '#12143a'; }); }
  paint(); system.addEventListener('change', paint);
  return { button: b, off: () => { system.removeEventListener('change', paint); metas.forEach((m, i) => { m.content = before[i]; }); document.documentElement.style.background = ''; } };
}
export function fullscreen(ctx) {
  const light = daylight(ctx);
  const b = document.documentElement.requestFullscreen && !matchMedia('(display-mode: standalone)').matches && ibtn('full', 'Plein écran', () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => {}));
  let lock; const awake = async () => { try { if (!document.hidden) lock = await navigator.wakeLock?.request('screen'); } catch { /* non disponible */ } }; awake(); document.addEventListener('visibilitychange', awake);
  document.body.classList.add('immersive');
  return { button: [light.button, b], off: () => { light.off(); document.removeEventListener('visibilitychange', awake); lock?.release().catch(() => {}); if (document.fullscreenElement) document.exitFullscreen(); } };
}

