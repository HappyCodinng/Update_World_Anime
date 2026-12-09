import { renderPublicSidebar } from '../components/sidebar-public.js';
import { renderPublicTopbar } from '../components/topbar-public.js';
import { renderPublicFooter } from '../components/footer-public.js';
import { initShell } from '../app.js';

/* ---------- Dummy data (Fase 1: cukup untuk render Home) ---------- */
const AIRING_ANIME = [
  { title: 'Sousou no Frieren S2', studio: 'Studio Madhouse', genres: 'Adventure, Fantasy', episode: 'Ep 18', schedule: 'Fri, 22:00', status: 'Ongoing', poster: './assets/images/posters/placeholder-poster.svg' },
  { title: 'Jujutsu Kaisen Culling Game', studio: 'MAPPA', genres: 'Action, Supernatural', episode: 'Ep 10', schedule: 'Thu, 23:00', status: 'Ongoing', poster: './assets/images/posters/placeholder-poster.svg' },
  { title: 'One Piece', studio: 'Toei Animation', genres: 'Adventure, Action', episode: 'Ep 1124', schedule: 'Sun, 09:30', status: 'Ongoing', poster: './assets/images/posters/placeholder-poster.svg' },
  { title: 'Spy x Family Season 3', studio: 'Wit Studio', genres: 'Comedy, Action', episode: 'Ep 8', schedule: 'Sat, 23:00', status: 'Ongoing', poster: './assets/images/posters/placeholder-poster.svg' },
];

const UPCOMING_BIRTHDAYS = [
  { name: 'Levi Ackerman', anime: 'Attack on Titan', date: 'Dec 25', photo: './assets/images/characters/placeholder-person.svg' },
  { name: 'Hinata Hyuga', anime: 'Naruto', date: 'Dec 27', photo: './assets/images/characters/placeholder-person.svg' },
  { name: 'Satoru Gojo', anime: 'Jujutsu Kaisen', date: 'Dec 29', photo: './assets/images/characters/placeholder-person.svg' },
  { name: 'Nezuko Kamado', anime: 'Demon Slayer', date: 'Dec 28', photo: './assets/images/characters/placeholder-person.svg' },
];

function escapeHtml(str = '') {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function renderAiringCards() {
  const grid = document.getElementById('home-airing-grid');
  if (!grid) return;
  grid.innerHTML = AIRING_ANIME.map((a) => `
    <article class="anime-card">
      <div class="anime-poster-wrap">
        <span class="badge badge-primary">${escapeHtml(a.status)}</span>
        <img class="anime-poster" src="${escapeHtml(a.poster)}" alt="${escapeHtml(a.title)} poster" loading="lazy">
      </div>
      <div class="anime-card-body">
        <h3 class="anime-title" title="${escapeHtml(a.title)}">${escapeHtml(a.title)}</h3>
        <p class="anime-meta-line">${escapeHtml(a.studio)} • ${escapeHtml(a.genres)}</p>
        <div class="anime-footer">
          <span class="anime-episode">${escapeHtml(a.episode)}</span>
          <span class="anime-schedule">${escapeHtml(a.schedule)}</span>
        </div>
      </div>
    </article>
  `).join('');
}

function renderUpcomingBirthdays() {
  const list = document.getElementById('home-upcoming-birthdays');
  if (!list) return;
  list.innerHTML = UPCOMING_BIRTHDAYS.map((p) => `
    <li class="upcoming-item">
      <img class="upcoming-avatar" src="${escapeHtml(p.photo)}" alt="${escapeHtml(p.name)} photo" loading="lazy">
      <div class="upcoming-meta">
        <p class="upcoming-name">${escapeHtml(p.name)}</p>
        <p class="upcoming-anime">${escapeHtml(p.anime)}</p>
      </div>
      <span class="upcoming-date">${escapeHtml(p.date)}</span>
    </li>
  `).join('');
}

function init() {
  renderPublicSidebar('home');
  renderPublicTopbar({ searchPlaceholder: 'Search anime, characters, or seiyuu...' });
  renderPublicFooter();
  initShell();
  renderAiringCards();
  renderUpcomingBirthdays();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
