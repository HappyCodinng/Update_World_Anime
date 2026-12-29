import { renderPublicSidebar } from '../components/sidebar-public.js';
import { renderPublicTopbar } from '../components/topbar-public.js';
import { renderPublicFooter } from '../components/footer-public.js';
import { initShell } from '../app.js';
import { API_BASE } from '../utils/auth.js';

const PAGE_SIZE = 4;
let SEIYUU = [];
const loadState = { loading: false, error: false };
let state = { q: '', month: 'all', date: 'all', gender: 'all', page: 1 };

function esc(s=''){ return String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;'); }
function parseMonthDay(iso){ const m=String(iso).match(/(\d{4})-(\d{2})-(\d{2})/); return m?{month:+m[2],day:+m[3]}:{month:0,day:0}; }

const MONTHS_EN = ['January','February','March','April','May','June','July','August','September','October','November','December'];

function birthdayParts(s) {
  let day = s?.birthdayDay ?? s?.birthday_day;
  let month = s?.birthdayMonth ?? s?.birthday_month;
  if (day == null || month == null) {
    const parsed = parseMonthDay(s?.birthday);
    day = parsed.day || day;
    month = parsed.month || month;
  }
  return { day: Number(day) || 0, month: Number(month) || 0 };
}

function normalizePhoto(p) {
  p = String(p || '');
  if (p.startsWith('../../assets/')) return '../' + p.slice('../../'.length);
  return p || '../assets/images/seiyuu/placeholder-person.svg';
}

function adaptSeiyuu(row) {
  const day = row.birthday_day != null ? Number(row.birthday_day) : null;
  const month = row.birthday_month != null ? Number(row.birthday_month) : null;
  return {
    id: row.id,
    name: row.name || '',
    nameJp: row.name_jp || '',
    birthdayDay: day,
    birthdayMonth: month,
    birthdayLabel: (day && month && month >= 1 && month <= 12) ? `${MONTHS_EN[month - 1]} ${day}` : '',
    gender: row.gender || '',
    photo: normalizePhoto(row.photo_url),
    roles: (row.characters || []).map(c => c.name).filter(Boolean)
  };
}

async function loadSeiyuu() {
  const res = await fetch(`${API_BASE}/api/seiyuu?limit=200&with_characters=1`, { credentials: 'omit' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();
  const rows = Array.isArray(json.data) ? json.data : [];
  const mapped = rows.map(adaptSeiyuu);
  // Enrich roles with anime titles when available: "Name (Anime Title)".
  await Promise.all(mapped.map(async (s) => {
    const enriched = await Promise.all((s.roles || []).map(async (roleName, idx) => {
      const ch = (rows.find(r => r.id === s.id)?.characters || [])[idx];
      if (!ch) return roleName;
      try {
        const detailRes = await fetch(`${API_BASE}/api/characters/${encodeURIComponent(ch.id)}`, { credentials: 'omit' });
        if (!detailRes.ok) return roleName;
        const detail = await detailRes.json();
        const titles = (detail.data?.anime || []).map(a => a.title).filter(Boolean);
        return titles.length ? `${roleName} (${titles.join(', ')})` : roleName;
      } catch (_) { return roleName; }
    }));
    s.roles = enriched;
  }));
  SEIYUU = mapped;
}

function getFiltered(){
  const q = state.q.toLowerCase().trim();
  return SEIYUU.filter(s => {
    const {month, day} = birthdayParts(s);
    const matchQ = !q || s.name.toLowerCase().includes(q) || (s.nameJp||'').includes(q) || (s.roles||[]).some(r=>r.toLowerCase().includes(q));
    const matchM = state.month === 'all' || month === Number(state.month);
    const matchD = state.date === 'all' || day === Number(state.date);
    const matchG = state.gender === 'all' || s.gender === state.gender;
    return matchQ && matchM && matchD && matchG;
  });
}

function renderGrid(){
  const grid = document.getElementById('seiyuu-grid');
  const empty = document.getElementById('seiyuu-empty');
  if (!grid) return;
  const pageInfo = document.getElementById('seiyuu-page-info');
  if (loadState.loading) {
    grid.innerHTML = '<p class="empty-state">Loading…</p>';
    if (empty) empty.style.display = 'none';
    if (pageInfo) pageInfo.textContent = 'Loading…';
    renderPagination(1);
    return;
  }
  if (loadState.error) {
    grid.innerHTML = '';
    if (empty) {
      empty.textContent = 'Gagal memuat data seiyuu. Periksa koneksi backend lalu refresh halaman.';
      empty.style.display = 'block';
    }
    if (pageInfo) pageInfo.textContent = 'Gagal memuat data';
    renderPagination(1);
    return;
  }
  if (empty) empty.textContent = 'No seiyuu match the current filters.';
  const items = getFiltered();
  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  if (state.page > totalPages) state.page = totalPages;
  const start = (state.page - 1) * PAGE_SIZE;
  const pageItems = items.slice(start, start + PAGE_SIZE);

  grid.innerHTML = pageItems.map(s => `
    <article class="seiyuu-card">
      <img class="seiyuu-photo" src="${esc(s.photo)}" alt="${esc(s.name)} photo" loading="lazy">
      <div class="seiyuu-info">
        <h3 class="seiyuu-name">${esc(s.name)}</h3>
        <p class="seiyuu-name-jp">${esc(s.nameJp || '')}</p>
        <p class="seiyuu-birthday">
          <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>
          <span>${esc(s.birthdayLabel)}</span>
        </p>
        <p class="roles-label">Notable Roles</p>
        <ul class="roles-list">
          ${(s.roles || []).map(r => `<li>${esc(r)}</li>`).join('')}
        </ul>
      </div>
    </article>
  `).join('');

  if (empty) empty.style.display = total === 0 ? 'block' : 'none';
  const info = pageInfo;
  if (info) {
    const from = total === 0 ? 0 : start + 1;
    const to = Math.min(start + PAGE_SIZE, total);
    info.textContent = `Showing ${from}-${to} of ${total} seiyuu`;
  }
  renderPagination(totalPages);
}

function renderPagination(totalPages){
  const wrap = document.getElementById('seiyuu-pagination');
  if (!wrap) return;
  const btn = (label, page, opts={}) => {
    const dis = opts.disabled ? ' disabled' : '';
    const active = opts.active ? ' is-active' : '';
    const aria = opts.aria ? ` aria-label="${opts.aria}"` : '';
    return `<button class="page-btn${active}" type="button" data-page="${page}"${aria}${dis}>${label}</button>`;
  };
  let html = '';
  html += btn('<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8"><path d="m15 18-6-6 6-6"/></svg>', state.page - 1, {disabled: state.page <= 1, aria: 'Previous page'});
  for (let p=1; p<=totalPages; p++) html += btn(String(p), p, {active: p===state.page});
  html += btn('<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8"><path d="m9 6 6 6-6 6"/></svg>', state.page + 1, {disabled: state.page >= totalPages, aria: 'Next page'});
  wrap.innerHTML = html;
  wrap.querySelectorAll('[data-page]').forEach(b => b.addEventListener('click', () => {
    const p = Number(b.getAttribute('data-page'));
    if (!Number.isFinite(p) || p < 1 || p > totalPages) return;
    state.page = p;
    renderGrid();
  }));
}

function populateDateOptions(){
  const sel = document.getElementById('seiyuu-date');
  if (!sel) return;
  sel.innerHTML = '<option value="all">All Dates</option>';
  for (let d=1; d<=31; d++) { const o=document.createElement('option'); o.value=String(d); o.textContent=String(d); sel.appendChild(o); }
}

function wireFilters(){
  const search = document.getElementById('seiyuu-search');
  const month = document.getElementById('seiyuu-month');
  const date = document.getElementById('seiyuu-date');
  const gender = document.getElementById('seiyuu-gender');
  const reset = document.getElementById('seiyuu-reset');
  const apply = ()=>{ state.page = 1; renderGrid(); };
  search?.addEventListener('input', e=>{ state.q = e.target.value; apply(); });
  month?.addEventListener('change', e=>{ state.month = e.target.value; apply(); });
  date?.addEventListener('change', e=>{ state.date = e.target.value; apply(); });
  gender?.addEventListener('change', e=>{ state.gender = e.target.value; apply(); });
  reset?.addEventListener('click', ()=>{
    state = { q:'', month:'all', date:'all', gender:'all', page:1 };
    if (search) search.value=''; if (month) month.value='all'; if (date) date.value='all'; if (gender) gender.value='all';
    renderGrid();
  });
}

async function init(){
  renderPublicSidebar('seiyuu-birthday');
  renderPublicTopbar({ searchPlaceholder: 'Search anime, characters, or seiyuu...' });
  renderPublicFooter();
  initShell();
  const initialQuery = new URLSearchParams(window.location.search).get('q') || '';
  if (initialQuery) {
    state.q = initialQuery;
    const searchInput = document.getElementById('seiyuu-search');
    if (searchInput) searchInput.value = initialQuery;
  }
  populateDateOptions();
  wireFilters();
  loadState.loading = true;
  renderGrid();
  try {
    await loadSeiyuu();
  } catch (_) {
    loadState.error = true;
    SEIYUU = [];
  } finally {
    loadState.loading = false;
  }
  renderGrid();
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
