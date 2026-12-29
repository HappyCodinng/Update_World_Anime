import { renderPublicSidebar } from '../components/sidebar-public.js';
import { renderPublicTopbar } from '../components/topbar-public.js';
import { renderPublicFooter } from '../components/footer-public.js';
import { initShell } from '../app.js';
import { API_BASE } from '../utils/auth.js';

/* ---------- Anime Sedang Tayang (dari API) ---------- */
let AIRING_ANIME = [];
const airingLoadState = { loading: false, error: false };

/* ---------- Birthdays (dari API characters, sama seperti halaman Character Birthday) ---------- */
let BIRTHDAY_CHARACTERS = [];
const birthdayLoadState = { loading: false, error: false };
const MONTHS_ID = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];

function isValidBirthdayParts(day, month) {
  const d = Number(day), m = Number(month);
  if (!Number.isInteger(d) || !Number.isInteger(m)) return false;
  if (m < 1 || m > 12 || d < 1) return false;
  return d <= [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
}

function formatBirthdayID(day, month) {
  if (!isValidBirthdayParts(day, month)) return '';
  return `${String(Number(day)).padStart(2, '0')} ${MONTHS_ID[Number(month) - 1]}`;
}

function nextBirthdayDate(day, month, from = new Date()) {
  const today = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  let candidate = new Date(from.getFullYear(), Number(month) - 1, Number(day));
  if (candidate < today) candidate = new Date(from.getFullYear() + 1, Number(month) - 1, Number(day));
  return candidate;
}

function adaptBirthdayCharacter(row) {
  return {
    id: row.id,
    name: row.name || '',
    anime: (row.anime || []).map(a => a.title).filter(Boolean).join(', '),
    photo: homeAssetPath(row.photo_url || './assets/images/characters/placeholder-person.svg'),
    birthdayDay: row.birthday_day ?? null,
    birthdayMonth: row.birthday_month ?? null,
    popularity: row.popularity_level || ''
  };
}

let birthdayLoadPromise = null;

function loadHomeBirthdays() {
  if (birthdayLoadPromise) return birthdayLoadPromise;
  birthdayLoadPromise = (async () => {
    birthdayLoadState.loading = true;
    renderBirthdayToday();
    renderUpcomingBirthdays();
    try {
      const res = await fetch(`${API_BASE}/api/characters?limit=200`, { credentials: 'omit' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      const rows = Array.isArray(json.data) ? json.data : [];
      BIRTHDAY_CHARACTERS = rows.map(adaptBirthdayCharacter);
    } catch (_) {
      birthdayLoadState.error = true;
      BIRTHDAY_CHARACTERS = [];
    } finally {
      birthdayLoadState.loading = false;
    }
    renderBirthdayToday();
    renderUpcomingBirthdays();
  })();
  return birthdayLoadPromise;
}

function renderBirthdayToday() {
  const photo = document.getElementById('home-birthday-photo');
  const name = document.getElementById('home-birthday-name');
  const anime = document.getElementById('home-birthday-anime');
  const date = document.getElementById('home-birthday-date');
  if (!name || !anime || !date) return;
  if (birthdayLoadState.loading) {
    name.textContent = 'Loading…';
    anime.textContent = '';
    date.textContent = '';
    return;
  }
  if (birthdayLoadState.error) {
    name.textContent = 'Gagal memuat data';
    anime.textContent = 'Periksa koneksi backend lalu refresh halaman.';
    date.textContent = '';
    return;
  }
  const today = new Date();
  const pick = BIRTHDAY_CHARACTERS.find(c => isValidBirthdayParts(c.birthdayDay, c.birthdayMonth)
    && Number(c.birthdayMonth) === today.getMonth() + 1
    && Number(c.birthdayDay) === today.getDate());
  if (!pick) {
    if (photo) photo.src = './assets/images/characters/placeholder-person.svg';
    name.textContent = 'Tidak ada ulang tahun hari ini';
    anime.textContent = 'Data belum tersedia';
    date.textContent = '';
    return;
  }
  if (photo) { photo.src = pick.photo; photo.alt = pick.name + ' photo'; }
  name.textContent = pick.name;
  anime.textContent = pick.anime;
  date.textContent = formatBirthdayID(pick.birthdayDay, pick.birthdayMonth);
}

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
  if (airingLoadState.loading) {
    grid.innerHTML = '<p class="empty-state">Loading…</p>';
    return;
  }
  if (airingLoadState.error) {
    grid.innerHTML = '<p class="empty-state">Gagal memuat data anime. Periksa koneksi backend lalu refresh halaman.</p>';
    return;
  }
  if (!AIRING_ANIME.length) {
    grid.innerHTML = '<p class="empty-state">Belum ada anime yang sedang tayang.</p>';
    return;
  }
  grid.innerHTML = AIRING_ANIME.slice(0, 4).map((a) => `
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
        <button class="btn btn-ghost btn-sm" type="button" data-detail="${escapeHtml(a.id)}" style="margin-top:10px;">Details</button>
      </div>
    </article>
  `).join('');
  grid.querySelectorAll('[data-detail]').forEach(btn => btn.addEventListener('click', () => {
    window.location.href = `./pages/anime-database.html?anime=${encodeURIComponent(btn.getAttribute('data-detail') || '')}`;
  }));
}

async function loadHomeAiring() {
  airingLoadState.loading = true;
  renderAiringCards();
  try {
    const res = await fetch(`${API_BASE}/api/anime?status=Airing&limit=200`, { credentials: 'omit' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    const rows = Array.isArray(json.data) ? json.data : [];
    AIRING_ANIME = rows.map((row) => {
      const timeMatch = String(row.airing_time || '').match(/^(\d{1,2}:\d{2})/);
      const scheduleParts = [row.airing_day, timeMatch ? timeMatch[1] : ''].filter(Boolean);
      return {
        id: row.id,
        title: row.title || '',
        studio: row.studio || '',
        genres: (row.genres || []).map(g => (typeof g === 'string' ? g : g.name)).join(', '),
        status: row.status || 'Airing',
        poster: homeAssetPath(row.poster_url || './assets/images/posters/placeholder-poster.svg'),
        episode: row.episode_current != null ? `Ep ${row.episode_current}` : '',
        schedule: scheduleParts.join(', ')
      };
    });
  } catch (_) {
    airingLoadState.error = true;
    AIRING_ANIME = [];
  } finally {
    airingLoadState.loading = false;
  }
  renderAiringCards();
}

function renderUpcomingBirthdays() {
  const list = document.getElementById('home-upcoming-birthdays');
  if (!list) return;
  if (birthdayLoadState.loading) {
    list.innerHTML = '<li class="empty-state">Loading…</li>';
    return;
  }
  if (birthdayLoadState.error) {
    list.innerHTML = '<li class="empty-state">Gagal memuat data ulang tahun.</li>';
    return;
  }
  const items = BIRTHDAY_CHARACTERS
    .filter((c) => isValidBirthdayParts(c.birthdayDay, c.birthdayMonth))
    .map((c) => ({ ...c, nextDate: nextBirthdayDate(c.birthdayDay, c.birthdayMonth) }))
    .sort((a, b) => (a.nextDate - b.nextDate) || a.name.localeCompare(b.name))
    .slice(0, 5);
  if (!items.length) {
    list.innerHTML = '<li class="empty-state">Belum ada data ulang tahun.</li>';
    return;
  }
  list.innerHTML = items.map((p) => `
    <li class="upcoming-item">
      <img class="upcoming-avatar" src="${escapeHtml(p.photo)}" alt="${escapeHtml(p.name)} photo" loading="lazy">
      <div class="upcoming-meta">
        <p class="upcoming-name">${escapeHtml(p.name)}</p>
        <p class="upcoming-anime">${escapeHtml(p.anime)}</p>
      </div>
      <span class="upcoming-date">${escapeHtml(formatBirthdayID(p.birthdayDay, p.birthdayMonth))}</span>
    </li>
  `).join('');
}

function homeAssetPath(p = '') {
  p = String(p || '');
  if (p.startsWith('../assets/')) return './' + p.slice('../'.length);
  if (p.startsWith('../../assets/')) return './' + p.slice('../../'.length);
  return p;
}

/* ---------- Hero manga collage: airing covers + birthday character photos ---------- */
function preloadImage(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(true);
    img.onerror = () => resolve(false);
    img.src = src;
  });
}

function startCollageSide(layers, urls, intervalMs, ambientLayers = []) {
  if (!layers.length || !urls.length) return;
  const setSrc = (idx, src) => {
    layers[idx].src = src;
    if (ambientLayers[idx]) ambientLayers[idx].src = src;
  };
  const setVisible = (idx, visible) => {
    layers[idx].classList.toggle('is-visible', visible);
    if (ambientLayers[idx]) ambientLayers[idx].classList.toggle('is-visible', visible);
  };
  layers.forEach((layer, i) => setVisible(i, i === 0));
  setSrc(0, urls[0]);
  if (urls.length < 2 || layers.length < 2) return;
  setSrc(1, urls[1]);
  let active = 0;
  let nextIndex = 2 % urls.length;
  setInterval(() => {
    setVisible(1 - active, true);
    setVisible(active, false);
    active = 1 - active;
    setSrc(1 - active, urls[nextIndex]);
    nextIndex = (nextIndex + 1) % urls.length;
  }, intervalMs);
}

async function loadHeroCollage() {
  const animeLayers = [...document.querySelectorAll('[data-hero-anime]')];
  const animeAmbientLayers = [...document.querySelectorAll('[data-hero-anime-ambient]')];
  const characterLayers = [...document.querySelectorAll('[data-hero-character]')];
  const characterAmbientLayers = [...document.querySelectorAll('[data-hero-character-ambient]')];
  if (!animeLayers.length && !characterLayers.length) return;

  // Character side priority (same data/logic as the Birthday sections):
  // 1) characters whose birthday is today (local date), else
  // 2) upcoming birthdays ordered by nearest next occurrence.
  // Both lists come from the shared loadHomeBirthdays() fetch. If neither
  // list has valid data, characterUrls stays empty and the existing forest
  // fallback image remains on that side.
  await loadHomeBirthdays().catch(() => {});

  const animeResult = await fetch(`${API_BASE}/api/anime?status=Airing&limit=200`, { credentials: 'omit' })
    .then(async (res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json();
    })
    .catch(() => null);

  const animeUrls = animeResult
    ? (animeResult.data || [])
        .filter((row) => row.status === 'Airing' && row.poster_url)
        .map((row) => homeAssetPath(row.poster_url))
    : [];

  const validCharacters = BIRTHDAY_CHARACTERS.filter(
    (c) => isValidBirthdayParts(c.birthdayDay, c.birthdayMonth) && c.photo
  );
  const now = new Date();
  const todayCharacters = validCharacters.filter(
    (c) => Number(c.birthdayMonth) === now.getMonth() + 1 && Number(c.birthdayDay) === now.getDate()
  );
  const characterPool = todayCharacters.length
    ? todayCharacters
    : [...validCharacters].sort((a, b) =>
        (nextBirthdayDate(a.birthdayDay, a.birthdayMonth, now) - nextBirthdayDate(b.birthdayDay, b.birthdayMonth, now))
        || a.name.localeCompare(b.name));
  const characterUrls = characterPool.map((c) => c.photo);

  await Promise.allSettled([...animeUrls, ...characterUrls].map(preloadImage));
  startCollageSide(animeLayers, animeUrls, 4500, animeAmbientLayers);
  startCollageSide(characterLayers, characterUrls, 5500, characterAmbientLayers);
}

async function loadHomeFeatured() {
  const setText = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
  try {
    const res = await fetch(`${API_BASE}/api/recommendations?limit=20`, { credentials: 'omit' });
    if (!res.ok) return;
    const json = await res.json();
    const rows = Array.isArray(json.data) ? json.data : [];
    const rec = rows.find((r) => r.is_featured) || rows[0];
    if (!rec) return; // keep the static empty state

    const anime = rec.anime || {};
    let genreNames = [];
    try {
      const detailRes = await fetch(`${API_BASE}/api/anime/${encodeURIComponent(rec.anime_id)}`, { credentials: 'omit' });
      if (detailRes.ok) {
        const detail = await detailRes.json();
        genreNames = (detail.data?.genres || []).map((g) => g.name);
      }
    } catch (_) {}

    const poster = document.getElementById('home-featured-poster');
    if (poster) {
      poster.src = homeAssetPath(anime.poster_url || './assets/images/posters/placeholder-poster.svg');
      poster.alt = `${anime.title || 'Anime'} poster`;
    }
    setText('home-featured-title', anime.title || '');
    setText('home-featured-rating', anime.rating != null ? String(anime.rating) : '');
    setText('home-featured-genre', genreNames[0] || '');
    setText('home-featured-period', rec.period_label || rec.category || '');
    setText('home-featured-desc', anime.synopsis || 'Data belum tersedia.');
    const link = document.getElementById('home-featured-link');
    if (link) link.href = `./pages/weekly-recommendations.html#rec-${rec.id}`;
  } catch (_) {
    // Keep the static empty state when the API is unreachable.
  }
}

function init() {
  renderPublicSidebar('home');
  renderPublicTopbar({ searchPlaceholder: 'Search anime, characters, or seiyuu...' });
  renderPublicFooter();
  initShell();
  loadHomeBirthdays();
  loadHomeAiring();
  loadHeroCollage();
  loadHomeFeatured();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
