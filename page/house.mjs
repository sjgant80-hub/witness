// page/house.mjs — the house layer: the crystal and the fold-opener. It loads after the page's own module and changes
// nothing it does. Its faces are the seven sealed claims the page lists: cyan when held, red when failed.
import CRYSTAL from '../vendor/house/crystal.js';
import { reveal, light, bindScroll } from '../vendor/house/house.js';

const $ = (id) => document.getElementById(id);
const faces = [], labels = [];
for (const r of document.querySelectorAll('#claims-now .srow')) { faces.push(!r.classList.contains('red')); labels.push(r.dataset.claim + ' · ' + r.querySelector('b').textContent + ' · ' + r.querySelector('.tag').textContent); }
const crystal = CRYSTAL.mount($('crystal'), { energy: 0.9 });
if (crystal && faces.length) {
  crystal.setFaces(Array.from({ length: CRYSTAL.FACES }, (_, i) => (faces[i % faces.length] ? 1 : 3)));
  crystal.onHover((i) => { $('facet').textContent = labels[i % labels.length]; });
  bindScroll(crystal, 0.9);
}
const openTo = (id) => { const t = document.getElementById(id); if (!t) return false; for (let e = t; e; e = e.parentElement) if (e.tagName === 'DETAILS') e.open = true; t.scrollIntoView({ block: 'start' }); return true; };
document.addEventListener('click', (e) => { const a = e.target.closest && e.target.closest('a[href^="#"]'); if (!a) return; const id = decodeURIComponent(a.getAttribute('href').slice(1)); if (id && openTo(id)) { e.preventDefault(); history.replaceState(null, '', '#' + id); } });
if (location.hash) openTo(decodeURIComponent(location.hash.slice(1)));
reveal(document);
light(document);
