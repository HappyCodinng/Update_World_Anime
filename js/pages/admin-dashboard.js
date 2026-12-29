import { renderAdminSidebar } from '../components/sidebar-admin.js';
import { renderAdminTopbar } from '../components/topbar-admin.js';
import { initShell } from '../app.js';
import { requireAdminAuth, API_BASE } from '../utils/auth.js';
import { uploadImage, deleteImage, validateImageFileClient } from '../utils/upload.js';
import { fetchBranding, applyBranding, resetBrandingCache } from '../utils/branding.js';
import { timeAgo } from '../data/store.js';

const PAGE_SIZE = 5;
const state = {
  tab: 'anime', q: '', page: 1,
  animeList: [], characterList: [], recommendationList: [], activityList: [],
  stats: { anime: null, characters: null, seiyuu: null, recommendations: null },
  errors: {}
};

function esc(s=''){ return String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;'); }
function assetPath(p=''){ p=String(p||''); if(p.startsWith('../assets/')) return '../../' + p.slice('../'.length); if(p.startsWith('./assets/')) return '../../' + p.slice('./'.length); return p; }

async function dashboardFetch(path) {
  let res;
  try {
    res = await fetch(API_BASE + path, { credentials: 'include' });
  } catch (_) {
    const err = new Error('Tidak dapat terhubung ke server.');
    err.code = 'NETWORK_ERROR';
    throw err;
  }
  let json = null;
  try { json = await res.json(); } catch (_) {}
  if (!res.ok) {
    const err = new Error((json && json.message) || `HTTP ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return json;
}

function sortRecent(rows) {
  return [...rows].sort((a, b) => {
    const byDate = new Date(b.created_at || 0) - new Date(a.created_at || 0);
    if (byDate !== 0) return byDate;
    return Number(b.id || 0) - Number(a.id || 0);
  });
}

function adaptAnime(row) {
  const scheduleParts = [row.airing_day, row.airing_time].filter(Boolean);
  return {
    id: row.id,
    title: row.title || '',
    genres: (row.genres || []).map(g => (typeof g === 'string' ? g : g.name)),
    status: row.status || '',
    schedule: scheduleParts.join(', '),
    poster: row.poster_url || '',
    created_at: row.created_at
  };
}

const MONTHS_ID = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];

function adaptCharacter(row) {
  const hasBirthday = row.birthday_day != null && row.birthday_month != null;
  return {
    id: row.id,
    name: row.name || '',
    anime: (row.anime || []).map(a => a.title).join(', '),
    seiyuu: row.seiyuu?.name || '',
    birthdayLabel: hasBirthday ? `${String(row.birthday_day).padStart(2, '0')} ${MONTHS_ID[row.birthday_month - 1] || ''}`.trim() : '',
    popularity: row.popularity_level || '',
    created_at: row.created_at
  };
}

function adaptRecommendation(row) {
  const anime = row.anime || {};
  const source = state.animeList.find(a => String(a.id) === String(row.anime_id));
  return {
    id: row.id,
    title: anime.title || source?.title || '',
    genres: source?.genres || [],
    year: anime.release_year ?? source?.year ?? '',
    rating: anime.rating != null ? Number(anime.rating) : '',
    created_at: row.created_at
  };
}

function setLoadingState() {
  for (const id of ['stat-total-anime', 'stat-total-characters', 'stat-total-seiyuu', 'stat-total-recommendations']) {
    const el = document.getElementById(id);
    if (el) el.textContent = '…';
  }
  const list = document.getElementById('activity-list');
  if (list) list.innerHTML = '<li class="empty-state">Loading…</li>';
  const body = document.getElementById('dash-table-body');
  if (body) body.innerHTML = '<tr><td colspan="5" class="empty-state">Loading…</td></tr>';
}

function renderDashboardError() {
  const el = document.getElementById('dash-error');
  if (!el) return;
  const failed = Object.values(state.errors).filter(Boolean);
  if (failed.length) {
    el.textContent = `Gagal memuat: ${failed.join(', ')}. Periksa koneksi backend lalu refresh halaman.`;
    el.style.display = 'block';
  } else {
    el.textContent = '';
    el.style.display = 'none';
  }
}

async function loadDashboardData() {
  state.errors = {};
  setLoadingState();
  renderDashboardError();

  const [animeRes, charRes, seiyuuRes, recRes, actRes] = await Promise.allSettled([
    dashboardFetch('/api/anime?all=1'),
    dashboardFetch('/api/characters?limit=200'),
    dashboardFetch('/api/seiyuu?limit=1'),
    dashboardFetch('/api/recommendations?all=1&limit=200'),
    dashboardFetch('/api/activity-logs?limit=5')
  ]);

  if (animeRes.status === 'fulfilled') {
    const rows = Array.isArray(animeRes.value.data) ? animeRes.value.data : [];
    state.animeList = sortRecent(rows.map(adaptAnime));
    state.stats.anime = rows.length;
  } else {
    state.errors.anime = 'data anime';
    state.stats.anime = null;
    state.animeList = [];
    if (animeRes.reason && animeRes.reason.status === 401) { window.location.replace(`${document.body.dataset.base || '.'}/pages/admin/login.html`); return; }
  }

  if (charRes.status === 'fulfilled') {
    const rows = Array.isArray(charRes.value.data) ? charRes.value.data : [];
    state.characterList = sortRecent(rows.map(adaptCharacter));
    state.stats.characters = typeof charRes.value.total === 'number' ? charRes.value.total : rows.length;
  } else {
    state.errors.characters = 'data karakter';
    state.stats.characters = null;
    state.characterList = [];
    if (charRes.reason && charRes.reason.status === 401) { window.location.replace(`${document.body.dataset.base || '.'}/pages/admin/login.html`); return; }
  }

  if (seiyuuRes.status === 'fulfilled') {
    state.stats.seiyuu = typeof seiyuuRes.value.total === 'number' ? seiyuuRes.value.total : (seiyuuRes.value.data || []).length;
  } else {
    state.errors.seiyuu = 'jumlah seiyuu';
    state.stats.seiyuu = null;
  }

  if (recRes.status === 'fulfilled') {
    const rows = Array.isArray(recRes.value.data) ? recRes.value.data : [];
    state.recommendationList = sortRecent(rows.map(adaptRecommendation));
    state.stats.recommendations = typeof recRes.value.total === 'number' ? recRes.value.total : rows.length;
  } else {
    state.errors.recommendations = 'data rekomendasi';
    state.stats.recommendations = null;
    state.recommendationList = [];
    if (recRes.reason && recRes.reason.status === 401) { window.location.replace(`${document.body.dataset.base || '.'}/pages/admin/login.html`); return; }
  }

  if (actRes.status === 'fulfilled') {
    state.activityList = Array.isArray(actRes.value.data) ? actRes.value.data : [];
  } else {
    state.errors.activity = 'aktivitas terbaru';
    state.activityList = [];
  }

  renderDashboardError();
  renderStats();
  renderActivity();
  renderTable();
}

function renderStats(){
  const setStat = (id, value) => {
    const el = document.getElementById(id);
    if (el) el.textContent = value == null ? '—' : String(value);
  };
  setStat('stat-total-anime', state.stats.anime);
  setStat('stat-total-characters', state.stats.characters);
  setStat('stat-total-seiyuu', state.stats.seiyuu);
  setStat('stat-total-recommendations', state.stats.recommendations);
}

function renderActivity(){
  const list = document.getElementById('activity-list');
  if (!list) return;
  if (state.errors.activity) {
    list.innerHTML = '<li class="empty-state">Gagal memuat aktivitas terbaru.</li>';
    return;
  }
  const items = state.activityList.slice(0, 5);
  list.innerHTML = items.map(item => `
    <li class="activity-item">
      <span class="activity-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 3"/></svg>
      </span>
      <div class="activity-main">
        <p class="activity-text">${esc(item.description || item.action || '')}</p>
      </div>
      <span class="activity-time">${esc(timeAgo(item.created_at))}</span>
    </li>
  `).join('') || '<li class="empty-state">No recent activity yet.</li>';
}

function getTableConfig(){
  const q = state.q.toLowerCase().trim();
  if (state.tab === 'characters') {
    const rows = state.characterList.filter(c => !q || c.name.toLowerCase().includes(q) || c.anime.toLowerCase().includes(q) || (c.seiyuu || '').toLowerCase().includes(q));
    return {
      columns: ['Name', 'Anime', 'Seiyuu', 'Birthday', 'Popularity'],
      rows,
      render: (c) => `
        <tr>
          <td class="cell-title">${esc(c.name)}</td>
          <td class="cell-muted">${esc(c.anime)}</td>
          <td class="cell-muted">${esc(c.seiyuu || '-')}</td>
          <td>${esc(c.birthdayLabel || c.birthday || '-')}</td>
          <td>${esc(c.popularity || '-')}</td>
        </tr>`
    };
  }
  if (state.tab === 'recommendations') {
    const rows = state.recommendationList.filter(r => !q || r.title.toLowerCase().includes(q) || (r.genres||[]).join(' ').toLowerCase().includes(q));
    return {
      columns: ['Title', 'Genre', 'Tahun Rilis', 'Rating'],
      rows,
      render: (r) => `
        <tr>
          <td class="cell-title">${esc(r.title)}</td>
          <td class="cell-muted">${esc((r.genres||[]).join(', '))}</td>
          <td>${esc(String(r.year || '-'))}</td>
          <td>${esc(String(r.rating || '-'))}</td>
        </tr>`
    };
  }
  // anime
  const rows = state.animeList.filter(a => !q || a.title.toLowerCase().includes(q) || (a.genres||[]).join(' ').toLowerCase().includes(q) || (a.status||'').toLowerCase().includes(q));
  return {
    columns: ['Poster', 'Title', 'Genre', 'Status', 'Schedule'],
    rows,
    render: (a) => `
      <tr>
        <td><img class="table-thumb" src="${esc(assetPath(a.poster || '../../assets/images/posters/placeholder-poster.svg'))}" alt="${esc(a.title)} poster"></td>
        <td class="cell-title">${esc(a.title)}</td>
        <td class="cell-muted">${esc((a.genres||[]).join(', '))}</td>
        <td><span class="status-pill ${(a.status||'').toLowerCase()}">${esc(a.status || '-')}</span></td>
        <td class="cell-muted">${esc(a.schedule || '-') }</td>
      </tr>`
  };
}

function renderTable(){
  const head = document.getElementById('dash-table-head');
  const body = document.getElementById('dash-table-body');
  const info = document.getElementById('dash-table-info');
  const pager = document.getElementById('dash-table-pagination');
  if (!head || !body) return;
  const cfg = getTableConfig();
  head.innerHTML = `<tr>${cfg.columns.map(c => `<th>${esc(c)}</th>`).join('')}</tr>`;
  if (state.errors[state.tab]) {
    body.innerHTML = `<tr><td colspan="${cfg.columns.length}" class="empty-state">Gagal memuat data. Periksa koneksi backend lalu refresh halaman.</td></tr>`;
    if (info) info.textContent = 'Gagal memuat data';
    if (pager) pager.innerHTML = '';
    return;
  }
  const total = cfg.rows.length;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  if (state.page > totalPages) state.page = totalPages;
  const start = (state.page - 1) * PAGE_SIZE;
  const pageRows = cfg.rows.slice(start, start + PAGE_SIZE);
  body.innerHTML = pageRows.map(cfg.render).join('') || `<tr><td colspan="${cfg.columns.length}" class="empty-state">No data found.</td></tr>`;
  const from = total === 0 ? 0 : start + 1;
  const to = Math.min(start + PAGE_SIZE, total);
  if (info) info.textContent = `Showing ${from}-${to} of ${total} entries`;

  if (pager) {
    const btn = (label, page, opts={}) => `<button class="page-btn${opts.active?' is-active':''}" type="button" data-page="${page}" ${opts.aria?`aria-label="${opts.aria}"`:''} ${opts.disabled?'disabled':''}>${label}</button>`;
    let html = '';
    html += btn('<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8"><path d="m15 18-6-6 6-6"/></svg>', state.page-1, {disabled: state.page<=1, aria:'Previous page'});
    for(let p=1;p<=totalPages;p++) html += btn(String(p), p, {active:p===state.page});
    html += btn('<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8"><path d="m9 6 6 6-6 6"/></svg>', state.page+1, {disabled: state.page>=totalPages, aria:'Next page'});
    pager.innerHTML = html;
    pager.querySelectorAll('[data-page]').forEach(b => b.addEventListener('click', () => {
      const p = Number(b.getAttribute('data-page'));
      if (!Number.isFinite(p) || p < 1 || p > totalPages) return;
      state.page = p; renderTable();
    }));
  }
}

function wireTable(){
  document.querySelectorAll('#dash-tabs [data-tab]').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#dash-tabs [data-tab]').forEach(b=>b.classList.remove('is-active'));
      btn.classList.add('is-active');
      state.tab = btn.getAttribute('data-tab');
      state.page = 1;
      renderTable();
    });
  });
  const search = document.getElementById('dash-table-search');
  search?.addEventListener('input', (e)=>{ state.q = e.target.value; state.page = 1; renderTable(); });
}

function setBrandingFeedback(msg, type = '') {
  const el = document.getElementById('branding-feedback');
  if (!el) return;
  el.textContent = msg;
  el.className = `form-feedback branding-feedback ${type}`.trim();
}

function defaultLogoSrc() {
  const base = document.body.dataset.base || '../..';
  return `${base}/assets/images/logo.svg`;
}

async function loadBrandingPreviews() {
  const branding = await fetchBranding().catch(() => ({}));
  const logoImg = document.getElementById('branding-logo-preview');
  const faviconImg = document.getElementById('branding-favicon-preview');
  if (logoImg) logoImg.src = branding.logo_url || defaultLogoSrc();
  if (faviconImg) faviconImg.src = branding.favicon_url || branding.logo_url || defaultLogoSrc();
}

async function saveBrandingField(kind, url) {
  const body = kind === 'logo' ? { logo_url: url } : { favicon_url: url };
  const res = await fetch(API_BASE + '/api/settings/branding', {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  let json = null;
  try { json = await res.json(); } catch (_) {}
  if (!res.ok) {
    const err = new Error((json && json.message) || `HTTP ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return json;
}

function wireBranding() {
  const wireKind = (btnId, inputId, kind, label) => {
    const btn = document.getElementById(btnId);
    const input = document.getElementById(inputId);
    if (!btn || !input) return;
    btn.addEventListener('click', () => input.click());
    input.addEventListener('change', async () => {
      const file = input.files && input.files[0];
      input.value = '';
      if (!file) return;
      const invalid = validateImageFileClient(file);
      if (invalid) { setBrandingFeedback(invalid, 'is-error'); return; }
      setBrandingFeedback(`Mengunggah ${label.toLowerCase()}…`);
      let uploaded = null;
      try {
        uploaded = await uploadImage(file, 'brand-logo');
        await saveBrandingField(kind, uploaded.url);
      } catch (err) {
        // Compensate: remove the just-uploaded object when saving fails.
        if (uploaded && uploaded.key) {
          try { await deleteImage(uploaded.key); } catch (_) {}
        }
        if (err && err.status === 401) { window.location.replace(`${document.body.dataset.base || '.'}/pages/admin/login.html`); return; }
        setBrandingFeedback((err && err.message) || `Gagal mengubah ${label.toLowerCase()}.`, 'is-error');
        return;
      }
      resetBrandingCache();
      await applyBranding().catch(() => {});
      await loadBrandingPreviews();
      setBrandingFeedback(`${label} berhasil diubah.`, 'is-success');
    });
  };
  wireKind('qa-change-logo', 'qa-logo-file', 'logo', 'Logo Website');
  wireKind('qa-change-favicon', 'qa-favicon-file', 'favicon', 'Favicon');
  loadBrandingPreviews();
}

function wireNewEntry(){
  document.getElementById('btn-new-entry')?.addEventListener('click', () => {
    window.location.href = './data-management.html';
  });
}

function renderAdminFooter(){
  const root = document.getElementById('admin-footer-root');
  if (!root) return;
  const base = document.body.dataset.base || '../..';
  const year = new Date().getFullYear();
  root.innerHTML = `
    <footer class="admin-footer" aria-label="Footer">
      <div class="admin-footer-grid">
        <div class="admin-footer-brand">
          <span class="brand-mark"><img src="${base}/assets/images/logo.svg" alt="Update World Anime logo"></span>
          <div>
            <div class="admin-footer-title">Update World Anime</div>
            <p class="admin-footer-desc">Admin console for managing anime content, birthdays, and community updates.</p>
          </div>
        </div>

        <div class="admin-footer-col">
          <h4>Community</h4>
          <div class="footer-socials" aria-label="Social media">
            <a class="social-link" href="https://www.tiktok.com/@update_world_anime?is_from_webapp=1&amp;sender_device=pc" target="_blank" rel="noopener noreferrer" aria-label="TikTok" title="TikTok"><svg viewBox="0 0 24 24"><path d="M14 3v10.2a3.7 3.7 0 1 1-3-3.6V6.4a6.9 6.9 0 1 0 6.2 6.8V8a8.3 8.3 0 0 0 3.8 1.2V6a5.1 5.1 0 0 1-3.8-3H14Z" fill="currentColor" stroke="none"/></svg></a>
            <a class="social-link" href="https://whatsapp.com/channel/0029VatuFgXKmCPJcSdJL01r" target="_blank" rel="noopener noreferrer" aria-label="WhatsApp Channel" title="WhatsApp Channel"><svg viewBox="0 0 24 24"><path d="M20 11.5a8 8 0 0 1-11.9 6.9L4 19l.7-4A8 8 0 1 1 20 11.5Z"/><path d="M8.5 9.2c.2-.5.4-.5.7-.5h.6c.2 0 .4 0 .6.4l.8 1.9c.1.2.1.4 0 .6l-.3.5c-.1.2-.3.4-.1.7.2.3.8 1.3 1.9 2 .9.6 1.6.8 1.9.6l.6-.7c.2-.2.4-.2.6-.1l2 .9c.2.1.4.3.4.5 0 .3 0 .9-.3 1.3-.3.4-1 .8-2 .8-.9 0-2-.2-3.8-1.2-2.2-1.2-3.6-3.9-3.7-4.1-.1-.2-.9-1.2-.9-2.3 0-1.1.5-1.8.8-2.1Z" fill="currentColor" stroke="none"/></svg></a>
            <a class="social-link" href="https://discord.gg/pU7WCVV6q" target="_blank" rel="noopener noreferrer" aria-label="Discord Server" title="Discord"><svg viewBox="0 0 24 24"><path d="M8.5 7.5A9 9 0 0 1 12 6.8c1.2 0 2.4.2 3.5.7l.5-.8a10.5 10.5 0 0 1 2.8 1.4c1.1 1.7 1.8 3.8 2 6.2a10.2 10.2 0 0 1-3.8 2.2l-1-1.7c.5-.2 1-.5 1.4-.8-.4.2-1.2.6-2.2.9-1 .3-2.1.4-3.2.4s-2.2-.1-3.2-.4c-1-.3-1.8-.7-2.2-.9.4.3.9.6 1.4.8l-1 1.7A10.2 10.2 0 0 1 3.2 14c.2-2.4.9-4.5 2-6.2A10.5 10.5 0 0 1 8 6.4l.5 1.1Z"/><path d="M9.5 12.5a1.2 1.2 0 1 0 0 .1Zm5 0a1.2 1.2 0 1 0 0 .1Z" fill="currentColor" stroke="none"/></svg></a>
          </div>
          <p class="admin-footer-copy">© ${year} Update World Anime.<br>Admin Console.</p>
        </div>
      </div>
    </footer>`;
}

async function init(){
  const session = await requireAdminAuth();
  if (!session) return;
  renderAdminSidebar('admin-dashboard');
  renderAdminTopbar({ showSearch: true, searchPlaceholder: 'Search admin records...' });
  renderAdminFooter();
  initShell();
  renderStats();
  renderActivity();
  wireTable();
  wireNewEntry();
  wireBranding();
  await loadDashboardData();
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();


