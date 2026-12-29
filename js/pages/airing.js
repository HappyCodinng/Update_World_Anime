import { renderPublicSidebar } from '../components/sidebar-public.js';
import { renderPublicTopbar } from '../components/topbar-public.js';
import { renderPublicFooter } from '../components/footer-public.js';
import { initShell } from '../app.js';
import { API_BASE } from '../utils/auth.js';

let ANIME = [];
const loadState = { loading: false, error: false };

function esc(s='') { return String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;'); }

function normalizePoster(p) {
  p = String(p || '');
  if (p.startsWith('../../assets/')) return '../' + p.slice('../../'.length);
  return p || '../assets/images/posters/placeholder-poster.svg';
}

function formatTime(t) {
  const m = String(t || '').match(/^(\d{1,2}:\d{2})/);
  return m ? m[1] : String(t || '');
}

function adaptAiring(row) {
  const scheduleParts = [row.airing_day, formatTime(row.airing_time)].filter(Boolean);
  return {
    id: row.id,
    title: row.title || '',
    studio: row.studio || '',
    genres: (row.genres || []).map(g => (typeof g === 'string' ? g : g.name)).join(', '),
    status: row.status || 'Airing',
    rating: row.rating != null ? Number(row.rating) : '',
    year: row.release_year ?? '',
    poster: normalizePoster(row.poster_url),
    episode: row.episode_current != null ? `Ep ${row.episode_current}` : '',
    schedule: scheduleParts.join(', ')
  };
}

async function loadAiring() {
  const res = await fetch(`${API_BASE}/api/anime?status=Airing&limit=200`, { credentials: 'omit' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();
  const rows = Array.isArray(json.data) ? json.data : [];
  ANIME = rows.map(adaptAiring);
}

function renderCards(items) {
  const grid = document.getElementById('airing-grid');
  if (!grid) return;
  const info = document.getElementById('pagination-info');
  if (loadState.loading) {
    grid.innerHTML = '<p class="empty-state">Loading…</p>';
    if (info) info.textContent = 'Loading…';
    return;
  }
  if (loadState.error) {
    grid.innerHTML = '<p class="empty-state">Gagal memuat data anime. Periksa koneksi backend lalu refresh halaman.</p>';
    if (info) info.textContent = 'Gagal memuat data';
    return;
  }
  if (!items.length) {
    grid.innerHTML = '<p class="empty-state">Belum ada anime yang sedang tayang.</p>';
    if (info) info.textContent = 'Showing 0-0 of 0 anime';
    return;
  }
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
        <button class="btn btn-ghost btn-sm" type="button" data-detail="${esc(a.id)}" style="margin-top:10px;">Details</button>
      </div>
    </article>
  `).join('');
  if (info) info.textContent = `Showing 1-${items.length} of ${items.length} anime`;
  grid.querySelectorAll('[data-detail]').forEach(btn => btn.addEventListener('click', () => {
    window.location.href = `./anime-database.html?anime=${encodeURIComponent(btn.getAttribute('data-detail') || '')}`;
  }));
}

async function init() {
  renderPublicSidebar('airing');
  renderPublicTopbar({ showSearch: false });
  renderPublicFooter();
  initShell();
  loadState.loading = true;
  renderCards([]);
  try {
    await loadAiring();
  } catch (_) {
    loadState.error = true;
    ANIME = [];
  } finally {
    loadState.loading = false;
  }
  renderCards(ANIME);
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
