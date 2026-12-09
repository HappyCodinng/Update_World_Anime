import { renderPublicSidebar } from '../components/sidebar-public.js';
import { renderPublicTopbar } from '../components/topbar-public.js';
import { renderPublicFooter } from '../components/footer-public.js';
import { initShell } from '../app.js';

const ANIME = [
  { title: 'Sousou no Frieren S2', studio: 'Studio Madhouse', genres: 'Adventure, Fantasy', episode: 'Ep 18', schedule: 'Fri, 22:00', status: 'Ongoing', poster: '../assets/images/posters/placeholder-poster.svg' },
  { title: 'Jujutsu Kaisen Culling Game', studio: 'MAPPA', genres: 'Action, Supernatural', episode: 'Ep 10', schedule: 'Thu, 23:00', status: 'Ongoing', poster: '../assets/images/posters/placeholder-poster.svg' },
  { title: 'One Piece', studio: 'Toei Animation', genres: 'Adventure, Action', episode: 'Ep 1124', schedule: 'Sun, 09:30', status: 'Ongoing', poster: '../assets/images/posters/placeholder-poster.svg' },
  { title: 'Spy x Family Season 3', studio: 'Wit Studio', genres: 'Comedy, Action', episode: 'Ep 8', schedule: 'Sat, 23:00', status: 'Ongoing', poster: '../assets/images/posters/placeholder-poster.svg' },
  { title: 'Kaiju No. 8 Season 2', studio: 'Production I.G', genres: 'Action, Sci-Fi', episode: 'Ep 6', schedule: 'Sat, 22:30', status: 'Ongoing', poster: '../assets/images/posters/placeholder-poster.svg' },
  { title: 'Blue Box', studio: 'Telecom Animation Film', genres: 'Sports, Romance', episode: 'Ep 22', schedule: 'Thu, 20:00', status: 'Ongoing', poster: '../assets/images/posters/placeholder-poster.svg' },
  { title: 'Dandadan Season 2', studio: 'Science SARU', genres: 'Action, Comedy', episode: 'Ep 11', schedule: 'Fri, 00:00', status: 'Ongoing', poster: '../assets/images/posters/placeholder-poster.svg' },
  { title: 'My Hero Academia: Vigilantes', studio: 'Bones Film', genres: 'Action, Hero', episode: 'Ep 9', schedule: 'Mon, 22:00', status: 'Ongoing', poster: '../assets/images/posters/placeholder-poster.svg' },
];

function esc(s='') { return String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;'); }

function renderCards(items) {
  const grid = document.getElementById('airing-grid');
  if (!grid) return;
  grid.innerHTML = items.map((a) => `
    <article class="anime-card">
      <div class="anime-poster-wrap">
        <span class="badge badge-primary">${esc(a.status)}</span>
        <img class="anime-poster" src="${esc(a.poster)}" alt="${esc(a.title)} poster" loading="lazy">
      </div>
      <div class="anime-card-body">
        <h3 class="anime-title" title="${esc(a.title)}">${esc(a.title)}</h3>
        <p class="anime-meta-line">${esc(a.studio)} • ${esc(a.genres)}</p>
        <div class="anime-footer">
          <span class="anime-episode">${esc(a.episode)}</span>
          <span class="anime-schedule">${esc(a.schedule)}</span>
        </div>
      </div>
    </article>
  `).join('');
  const info = document.getElementById('pagination-info');
  if (info) info.textContent = `Showing 1-${items.length} of 24 anime`;
}

function wireFilters() {
  const search = document.getElementById('filter-search');
  const status = document.getElementById('filter-status');
  const genre = document.getElementById('filter-genre');
  const apply = () => {
    const q = (search?.value || '').toLowerCase().trim();
    const st = (status?.value || 'all').toLowerCase();
    const g = (genre?.value || 'all').toLowerCase();
    const filtered = ANIME.filter((a) => {
      const matchQ = !q || a.title.toLowerCase().includes(q) || a.studio.toLowerCase().includes(q);
      const matchS = st === 'all' || a.status.toLowerCase() === st;
      const matchG = g === 'all' || a.genres.toLowerCase().includes(g);
      return matchQ && matchS && matchG;
    });
    renderCards(filtered);
  };
  [search, status, genre].forEach(el => {
    if (!el) return;
    el.addEventListener('input', apply);
    el.addEventListener('change', apply);
  });
}

function wireAddButton() {
  const btn = document.getElementById('btn-add-anime');
  if (!btn) return;
  btn.addEventListener('click', () => {
    // Public page: direct admin to admin data management; keep action real (not fake).
    window.location.href = '../pages/admin/data-management.html';
  });
}

function init() {
  renderPublicSidebar('airing');
  renderPublicTopbar({ searchPlaceholder: 'Search anime, characters, or seiyuu...' });
  renderPublicFooter();
  initShell();
  renderCards(ANIME);
  wireFilters();
  wireAddButton();
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
