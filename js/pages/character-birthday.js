import { renderPublicSidebar } from '../components/sidebar-public.js';
import { renderPublicTopbar } from '../components/topbar-public.js';
import { renderPublicFooter } from '../components/footer-public.js';
import { initShell } from '../app.js';
import { API_BASE } from '../utils/auth.js';

const PAGE_SIZE = 6;
let CHARACTERS = [];
const loadState = { loading: false, error: false };
let state = { q: '', month: 'all', date: 'all', page: 1 };

function esc(s=''){ return String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;'); }
function pad(n){ return String(n).padStart(2,'0'); }
function parseMonthDay(labelOrIso){
  // iso: YYYY-MM-DD
  const m = String(labelOrIso).match(/(\d{4})-(\d{2})-(\d{2})/);
  if (m) return { month: Number(m[2]), day: Number(m[3]) };
  return { month: 0, day: 0 };
}

const MONTHS_ID = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];

// Character birthdays display as DD MMMM without a year.
function birthdayLabelID(c) {
  let day = c?.birthdayDay ?? c?.birthday_day;
  let month = c?.birthdayMonth ?? c?.birthday_month;
  if (day == null || month == null) {
    const parsed = parseMonthDay(c?.birthday);
    day = parsed.day || day;
    month = parsed.month || month;
  }
  if (day && month && month >= 1 && month <= 12) {
    return `${String(day).padStart(2, '0')} ${MONTHS_ID[month - 1]}`;
  }
  return c?.birthdayLabel || '';
}

function normalizePhoto(p) {
  p = String(p || '');
  if (p.startsWith('../../assets/')) return '../' + p.slice('../../'.length);
  return p || '../assets/images/characters/placeholder-person.svg';
}

function birthdayParts(c) {
  let day = c?.birthdayDay ?? c?.birthday_day;
  let month = c?.birthdayMonth ?? c?.birthday_month;
  if (day == null || month == null) {
    const parsed = parseMonthDay(c?.birthday);
    day = parsed.day || day;
    month = parsed.month || month;
  }
  return { day: Number(day) || 0, month: Number(month) || 0 };
}

function adaptCharacter(row) {
  const seiyuuList = Array.isArray(row.seiyuu) ? row.seiyuu : (row.seiyuu ? [row.seiyuu] : []);
  const seiyuuNames = seiyuuList
    .map((s) => (s && s.name ? String(s.name) : ''))
    .filter(Boolean);
  return {
    id: row.id,
    name: row.name || '',
    anime: (row.anime || []).map(a => a.title).filter(Boolean).join(', '),
    seiyuu: seiyuuNames.join(', '),
    birthdayDay: row.birthday_day ?? null,
    birthdayMonth: row.birthday_month ?? null,
    popularity: row.popularity_level || '',
    photo: normalizePhoto(row.photo_url)
  };
}

async function loadCharacters() {
  const res = await fetch(`${API_BASE}/api/characters?limit=200`, { credentials: 'omit' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();
  const rows = Array.isArray(json.data) ? json.data : [];
  CHARACTERS = rows.map(adaptCharacter);
}

function getFiltered(){
  const q = state.q.toLowerCase().trim();
  return CHARACTERS.filter(c => {
    const {month, day} = birthdayParts(c);
    const matchQ = !q || c.name.toLowerCase().includes(q) || c.anime.toLowerCase().includes(q);
    const matchM = state.month === 'all' || month === Number(state.month);
    const matchD = state.date === 'all' || day === Number(state.date);
    return matchQ && matchM && matchD;
  });
}

function renderHighlight(){
  if (loadState.loading || loadState.error) {
    const name = document.getElementById('highlight-name');
    const anime = document.getElementById('highlight-anime');
    const date = document.getElementById('highlight-date');
    const popularity = document.getElementById('highlight-popularity');
    if (name) name.textContent = loadState.loading ? 'Loading…' : 'Gagal memuat data';
    if (anime) anime.textContent = loadState.loading ? '' : 'Periksa koneksi backend lalu refresh halaman.';
    if (date) date.textContent = '';
    if (popularity) popularity.textContent = '';
    return;
  }
  // Pick today's birthday if any; otherwise pick the first character.
  const today = new Date();
  const tm = today.getMonth() + 1;
  const td = today.getDate();
  let pick = CHARACTERS.find(c => { const d=birthdayParts(c); return d.month===tm && d.day===td; });
  if (!pick) pick = CHARACTERS[0];
  if (!pick) {
    const name = document.getElementById('highlight-name');
    const anime = document.getElementById('highlight-anime');
    const date = document.getElementById('highlight-date');
    const popularity = document.getElementById('highlight-popularity');
    if (name) name.textContent = 'Belum ada data karakter';
    if (anime) anime.textContent = 'Data belum tersedia';
    if (date) date.textContent = '';
    if (popularity) popularity.textContent = '';
    return;
  }
  const photo = document.getElementById('highlight-photo');
  const name = document.getElementById('highlight-name');
  const anime = document.getElementById('highlight-anime');
  const date = document.getElementById('highlight-date');
  const popularity = document.getElementById('highlight-popularity');
  if (photo) { photo.src = pick.photo; photo.alt = pick.name + ' photo'; }
  if (name) name.textContent = pick.name;
  if (anime) anime.textContent = pick.anime;
  if (date) date.textContent = birthdayLabelID(pick);
  if (popularity) popularity.textContent = pick.popularity || 'Tidak Tersorot Sama Sekali';
}

function renderGrid(){
  const grid = document.getElementById('character-grid');
  const empty = document.getElementById('character-empty');
  if (!grid) return;
  const info = document.getElementById('character-page-info');
  if (loadState.loading) {
    grid.innerHTML = '<p class="empty-state">Loading…</p>';
    if (empty) empty.style.display = 'none';
    if (info) info.textContent = 'Loading…';
    renderPagination(1);
    return;
  }
  if (loadState.error) {
    grid.innerHTML = '';
    if (empty) {
      empty.textContent = 'Gagal memuat data karakter. Periksa koneksi backend lalu refresh halaman.';
      empty.style.display = 'block';
    }
    if (info) info.textContent = 'Gagal memuat data';
    renderPagination(1);
    return;
  }
  if (empty) empty.textContent = 'No characters match the current filters.';
  const items = getFiltered();
  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  if (state.page > totalPages) state.page = totalPages;
  const start = (state.page - 1) * PAGE_SIZE;
  const pageItems = items.slice(start, start + PAGE_SIZE);

  grid.innerHTML = pageItems.map(c => `
    <article class="char-card">
      <img class="char-photo" src="${esc(c.photo)}" alt="${esc(c.name)} photo" loading="lazy">
      <div class="char-info">
        <h3 class="char-name" title="${esc(c.name)}">${esc(c.name)}</h3>
        <p class="char-anime" title="${esc(c.anime)}">${esc(c.anime)}</p>
        <p class="char-birthday">
          <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>
          <span>${esc(birthdayLabelID(c))}</span>
        </p>
        <p class="char-popularity"><span class="char-popularity-label">Popularitas:</span> ${esc(c.popularity || 'Tidak Tersorot Sama Sekali')}</p>
      </div>
    </article>
  `).join('');

  if (empty) empty.style.display = total === 0 ? 'block' : 'none';
  if (info) {
    const from = total === 0 ? 0 : start + 1;
    const to = Math.min(start + PAGE_SIZE, total);
    info.textContent = `Showing ${from}-${to} of ${total} characters`;
  }
  renderPagination(totalPages);
}

function renderPagination(totalPages){
  const wrap = document.getElementById('character-pagination');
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
  const sel = document.getElementById('char-date');
  if (!sel) return;
  // keep first option
  sel.innerHTML = '<option value="all">All Dates</option>';
  for (let d=1; d<=31; d++) {
    const opt = document.createElement('option');
    opt.value = String(d);
    opt.textContent = String(d);
    sel.appendChild(opt);
  }
}

function wireFilters(){
  const search = document.getElementById('char-search');
  const month = document.getElementById('char-month');
  const date = document.getElementById('char-date');
  const reset = document.getElementById('char-reset');
  const apply = () => { state.page = 1; renderGrid(); };
  search?.addEventListener('input', (e)=>{ state.q = e.target.value; apply(); });
  month?.addEventListener('change', (e)=>{ state.month = e.target.value; apply(); });
  date?.addEventListener('change', (e)=>{ state.date = e.target.value; apply(); });
  reset?.addEventListener('click', ()=>{
    state = { q:'', month:'all', date:'all', page:1 };
    if (search) search.value = '';
    if (month) month.value = 'all';
    if (date) date.value = 'all';
    renderGrid();
  });
}

async function init(){
  renderPublicSidebar('character-birthday');
  renderPublicTopbar({ searchPlaceholder: 'Search anime, characters, or seiyuu...' });
  renderPublicFooter();
  initShell();
  const initialQuery = new URLSearchParams(window.location.search).get('q') || '';
  if (initialQuery) {
    state.q = initialQuery;
    const searchInput = document.getElementById('char-search');
    if (searchInput) searchInput.value = initialQuery;
  }
  populateDateOptions();
  wireFilters();
  loadState.loading = true;
  renderHighlight();
  renderGrid();
  try {
    await loadCharacters();
  } catch (_) {
    loadState.error = true;
    CHARACTERS = [];
  } finally {
    loadState.loading = false;
  }
  renderHighlight();
  renderGrid();
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
