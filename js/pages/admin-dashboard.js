import { renderAdminSidebar } from '../components/sidebar-admin.js';
import { renderAdminTopbar } from '../components/topbar-admin.js';
import { initShell } from '../app.js';
import { requireAdminAuth } from '../utils/auth.js';
import { getStore, getActivity, timeAgo } from '../data/store.js';
import { ANIME } from '../data/anime.js';
import { CHARACTERS } from '../data/characters.js';
import { RECOMMENDATIONS } from '../data/recommendations.js';

const PAGE_SIZE = 5;
const state = { tab: 'anime', q: '', page: 1 };

function esc(s=''){ return String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;'); }
function assetPath(p=''){ p=String(p||''); if(p.startsWith('../assets/')) return '../../' + p.slice('../'.length); if(p.startsWith('./assets/')) return '../../' + p.slice('./'.length); return p; }

function getAnime(){ return getStore('anime', ANIME); }
function getCharacters(){ return getStore('characters', CHARACTERS); }
function getRecommendations(){ return getStore('recommendations', RECOMMENDATIONS); }
function getMessages(){ return getStore('contact_messages', []); }

function seedActivityIfNeeded(){
  const existing = getActivity();
  if (existing.length) return existing;
  const defaults = [
    { text: 'Anime record "Sousou no Frieren S2" was updated.', at: new Date(Date.now() - 15*60000).toISOString() },
    { text: 'New character "Megumi Fushiguro" was added.', at: new Date(Date.now() - 2*3600000).toISOString() },
    { text: 'Weekly recommendation list was refreshed.', at: new Date(Date.now() - 5*3600000).toISOString() },
    { text: 'Caption template "Warm Birthday Wish" was saved.', at: new Date(Date.now() - 24*3600000).toISOString() },
  ];
  localStorage.setItem('uwa_activity', JSON.stringify(defaults.map((d,i)=>({id:'seed_'+i, ...d}))));
  return getActivity();
}

function renderStats(){
  document.getElementById('stat-total-anime').textContent = String(getAnime().length);
  document.getElementById('stat-total-characters').textContent = String(getCharacters().length);
  document.getElementById('stat-total-recs').textContent = String(getRecommendations().length);
  document.getElementById('stat-total-messages').textContent = String(getMessages().length);
}

function renderActivity(){
  const list = document.getElementById('activity-list');
  if (!list) return;
  const items = seedActivityIfNeeded().slice(0,5);
  list.innerHTML = items.map(item => `
    <li class="activity-item">
      <span class="activity-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 3"/></svg>
      </span>
      <div class="activity-main">
        <p class="activity-text">${esc(item.text)}</p>
      </div>
      <span class="activity-time">${esc(timeAgo(item.at))}</span>
    </li>
  `).join('') || '<li class="empty-state">No recent activity yet.</li>';
}

function getTableConfig(){
  const q = state.q.toLowerCase().trim();
  if (state.tab === 'characters') {
    const rows = getCharacters().filter(c => !q || c.name.toLowerCase().includes(q) || c.anime.toLowerCase().includes(q));
    return {
      columns: ['Name', 'Anime', 'Birthday', 'Wishes'],
      rows,
      render: (c) => `
        <tr>
          <td class="cell-title">${esc(c.name)}</td>
          <td class="cell-muted">${esc(c.anime)}</td>
          <td>${esc(c.birthdayLabel || c.birthday || '-')}</td>
          <td>${esc(String(c.wishes ?? '-'))}</td>
        </tr>`
    };
  }
  if (state.tab === 'recommendations') {
    const rows = getRecommendations().filter(r => !q || r.title.toLowerCase().includes(q) || (r.genres||[]).join(' ').toLowerCase().includes(q));
    return {
      columns: ['Title', 'Genre', 'Year', 'Rating'],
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
  const rows = getAnime().filter(a => !q || a.title.toLowerCase().includes(q) || (a.genres||[]).join(' ').toLowerCase().includes(q) || (a.status||'').toLowerCase().includes(q));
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
          <h4>Quick Links</h4>
          <nav class="admin-footer-links" aria-label="Admin quick links">
            <a href="${base}/index.html">Public Home</a>
            <a href="${base}/pages/anime-database.html">Anime Database</a>
            <a href="${base}/pages/weekly-recommendations.html">Recommendations</a>
            <a href="${base}/pages/contact.html">Contact</a>
          </nav>
        </div>
        <div class="admin-footer-col">
          <h4>Community</h4>
          <div class="footer-socials" aria-label="Social media">
            <a class="social-link" href="#" aria-label="Instagram" title="Instagram"><svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4.2"/><circle cx="17.3" cy="6.7" r="1"/></svg></a>
            <a class="social-link" href="#" aria-label="X" title="X"><svg viewBox="0 0 24 24"><path d="M4 4l16 16M20 4 4 20"/></svg></a>
            <a class="social-link" href="#" aria-label="YouTube" title="YouTube"><svg viewBox="0 0 24 24"><path d="M22.5 7.2a2.7 2.7 0 0 0-1.9-1.9C18.9 4.8 12 4.8 12 4.8s-6.9 0-8.6.5A2.7 2.7 0 0 0 1.5 7.2 28 28 0 0 0 1 12a28 28 0 0 0 .5 4.8 2.7 2.7 0 0 0 1.9 1.9c1.7.5 8.6.5 8.6.5s6.9 0 8.6-.5a2.7 2.7 0 0 0 1.9-1.9A28 28 0 0 0 23 12a28 28 0 0 0-.5-4.8Z"/><path d="m9.8 15.3 5.7-3.3-5.7-3.3v6.6Z" fill="currentColor" stroke="none"/></svg></a>
          </div>
          <p class="admin-footer-copy">© ${year} Update World Anime.<br>Admin Console.</p>
        </div>
      </div>
    </footer>`;
}

function init(){
  const session = requireAdminAuth();
  if (!session) return;
  renderAdminSidebar('admin-dashboard');
  renderAdminTopbar({ showSearch: true, searchPlaceholder: 'Search admin records...' });
  renderAdminFooter();
  initShell();
  renderStats();
  renderActivity();
  wireTable();
  wireNewEntry();
  renderTable();
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();


