import { renderPublicSidebar } from '../components/sidebar-public.js';
import { renderPublicTopbar } from '../components/topbar-public.js';
import { renderPublicFooter } from '../components/footer-public.js';
import { initShell } from '../app.js';
import { SEIYUU } from '../data/seiyuu.js';

const PAGE_SIZE = 4;
let state = { q: '', month: 'all', date: 'all', gender: 'all', page: 1 };

function esc(s=''){ return String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;'); }
function parseMonthDay(iso){ const m=String(iso).match(/(\d{4})-(\d{2})-(\d{2})/); return m?{month:+m[2],day:+m[3]}:{month:0,day:0}; }

function getFiltered(){
  const q = state.q.toLowerCase().trim();
  return SEIYUU.filter(s => {
    const {month, day} = parseMonthDay(s.birthday);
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
  const info = document.getElementById('seiyuu-page-info');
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

function wireActions(){
  document.getElementById('btn-add-seiyuu')?.addEventListener('click', ()=>{ window.location.href = '../pages/admin/data-management.html'; });
}

function init(){
  renderPublicSidebar('seiyuu-birthday');
  renderPublicTopbar({ searchPlaceholder: 'Search anime, characters, or seiyuu...' });
  renderPublicFooter();
  initShell();
  populateDateOptions();
  wireFilters();
  wireActions();
  renderGrid();
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
