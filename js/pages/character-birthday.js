import { renderPublicSidebar } from '../components/sidebar-public.js';
import { renderPublicTopbar } from '../components/topbar-public.js';
import { renderPublicFooter } from '../components/footer-public.js';
import { initShell } from '../app.js';
import { CHARACTERS } from '../data/characters.js';

const PAGE_SIZE = 6;
let state = { q: '', month: 'all', date: 'all', page: 1 };

function esc(s=''){ return String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;'); }
function pad(n){ return String(n).padStart(2,'0'); }
function parseMonthDay(labelOrIso){
  // iso: YYYY-MM-DD
  const m = String(labelOrIso).match(/(\d{4})-(\d{2})-(\d{2})/);
  if (m) return { month: Number(m[2]), day: Number(m[3]) };
  return { month: 0, day: 0 };
}

function getFiltered(){
  const q = state.q.toLowerCase().trim();
  return CHARACTERS.filter(c => {
    const {month, day} = parseMonthDay(c.birthday);
    const matchQ = !q || c.name.toLowerCase().includes(q) || c.anime.toLowerCase().includes(q);
    const matchM = state.month === 'all' || month === Number(state.month);
    const matchD = state.date === 'all' || day === Number(state.date);
    return matchQ && matchM && matchD;
  });
}

function renderHighlight(){
  // Pick today's birthday if any; otherwise pick Megumi (c1) as featured highlight.
  const today = new Date();
  const tm = today.getMonth() + 1;
  const td = today.getDate();
  let pick = CHARACTERS.find(c => { const d=parseMonthDay(c.birthday); return d.month===tm && d.day===td; });
  if (!pick) pick = CHARACTERS.find(c => c.id === 'c1') || CHARACTERS[0];
  if (!pick) return;
  const photo = document.getElementById('highlight-photo');
  const name = document.getElementById('highlight-name');
  const anime = document.getElementById('highlight-anime');
  const date = document.getElementById('highlight-date');
  const popularity = document.getElementById('highlight-popularity');
  if (photo) { photo.src = pick.photo; photo.alt = pick.name + ' photo'; }
  if (name) name.textContent = pick.name;
  if (anime) anime.textContent = pick.anime;
  if (date) date.textContent = pick.birthdayLabel;
  if (popularity) popularity.textContent = pick.popularity || 'Tidak Tersorot Sama Sekali';
}

function renderGrid(){
  const grid = document.getElementById('character-grid');
  const empty = document.getElementById('character-empty');
  if (!grid) return;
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
          <span>${esc(c.birthdayLabel)}</span>
        </p>
        <p class="char-popularity"><span class="char-popularity-label">Popularitas:</span> ${esc(c.popularity || 'Tidak Tersorot Sama Sekali')}</p>
      </div>
    </article>
  `).join('');

  if (empty) empty.style.display = total === 0 ? 'block' : 'none';
  const info = document.getElementById('character-page-info');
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

function wireActions(){
  document.getElementById('btn-add-character')?.addEventListener('click', () => {
    window.location.href = '../pages/admin/data-management.html';
  });
}

function init(){
  renderPublicSidebar('character-birthday');
  renderPublicTopbar({ searchPlaceholder: 'Search anime, characters, or seiyuu...' });
  renderPublicFooter();
  initShell();
  populateDateOptions();
  renderHighlight();
  wireFilters();
  wireActions();
  renderGrid();
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
