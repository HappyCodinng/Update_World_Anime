import { renderPublicSidebar } from '../components/sidebar-public.js';
import { renderPublicTopbar } from '../components/topbar-public.js';
import { renderPublicFooter } from '../components/footer-public.js';
import { initShell } from '../app.js';
import { ANIME } from '../data/anime.js';

const PAGE_SIZE = 8;
let state = { q:'', genre:'all', type:'all', status:'all', sort:'title-asc', page:1 };

function esc(s=''){ return String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;'); }

function getFiltered(){
  const q = state.q.toLowerCase().trim();
  let items = ANIME.filter(a => {
    const matchQ = !q || a.title.toLowerCase().includes(q) || a.studio.toLowerCase().includes(q);
    const matchG = state.genre === 'all' || (a.genres||[]).includes(state.genre);
    const matchT = state.type === 'all' || a.type === state.type;
    const matchS = state.status === 'all' || a.status === state.status;
    return matchQ && matchG && matchT && matchS;
  });
  items.sort((a,b) => {
    switch(state.sort){
      case 'title-desc': return b.title.localeCompare(a.title);
      case 'rating-desc': return (b.rating||0) - (a.rating||0);
      case 'year-desc': return (b.year||0) - (a.year||0);
      case 'title-asc':
      default: return a.title.localeCompare(b.title);
    }
  });
  return items;
}

function renderGrid(){
  const grid = document.getElementById('db-grid');
  const empty = document.getElementById('db-empty');
  if (!grid) return;
  const items = getFiltered();
  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  if (state.page > totalPages) state.page = totalPages;
  const start = (state.page - 1) * PAGE_SIZE;
  const pageItems = items.slice(start, start + PAGE_SIZE);

  grid.innerHTML = pageItems.map(a => {
    const statusClass = (a.status || '').toLowerCase();
    return `
    <article class="db-card">
      <div class="db-poster-wrap">
        <div class="db-poster-top">
          <span class="badge badge-muted">${esc(a.type || 'TV')}</span>
          <span class="db-rating" aria-label="Rating ${esc(String(a.rating))}">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2 2.9 5.9 6.5.9-4.7 4.6 1.1 6.5-5.8-3.1-5.8 3.1 1.1-6.5L2.6 8.8l6.5-.9L12 2Z"/></svg>
            ${esc(String(a.rating))}
          </span>
        </div>
        <img class="db-poster" src="${esc(a.poster)}" alt="${esc(a.title)} poster" loading="lazy">
      </div>
      <div class="db-body">
        <h3 class="db-title" title="${esc(a.title)}">${esc(a.title)}</h3>
        <p class="db-year">${esc(String(a.year))} • ${esc((a.genres||[]).slice(0,2).join(', '))}</p>
        <div class="db-status-row">
          <span class="status-pill ${esc(statusClass)}">${esc(a.status)}</span>
          <button class="btn btn-ghost btn-sm db-details-btn" type="button" data-detail="${esc(a.id)}">Details</button>
        </div>
      </div>
    </article>`;
  }).join('');

  if (empty) empty.style.display = total === 0 ? 'block' : 'none';
  const info = document.getElementById('db-page-info');
  if (info) {
    const from = total === 0 ? 0 : start + 1;
    const to = Math.min(start + PAGE_SIZE, total);
    info.textContent = `Showing ${from}-${to} of ${total} anime`;
  }
  renderPagination(totalPages);

  grid.querySelectorAll('[data-detail]').forEach(btn => btn.addEventListener('click', () => {
    const item = ANIME.find(x => x.id === btn.getAttribute('data-detail'));
    if (item) openDetail(item);
  }));
}

function renderPagination(totalPages){
  const wrap = document.getElementById('db-pagination');
  if (!wrap) return;
  const btn = (label, page, opts={}) => `<button class="page-btn${opts.active?' is-active':''}" type="button" data-page="${page}" ${opts.aria?`aria-label="${opts.aria}"`:''} ${opts.disabled?'disabled':''}>${label}</button>`;
  let html = '';
  html += btn('<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8"><path d="m15 18-6-6 6-6"/></svg>', state.page-1, {disabled: state.page<=1, aria:'Previous page'});
  for(let p=1;p<=totalPages;p++) html += btn(String(p), p, {active:p===state.page});
  html += btn('<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8"><path d="m9 6 6 6-6 6"/></svg>', state.page+1, {disabled: state.page>=totalPages, aria:'Next page'});
  wrap.innerHTML = html;
  wrap.querySelectorAll('[data-page]').forEach(b=>b.addEventListener('click', ()=>{ const p=Number(b.getAttribute('data-page')); if(!Number.isFinite(p)||p<1||p>totalPages) return; state.page=p; renderGrid(); window.scrollTo({top:0,behavior:'smooth'}); }));
}

function ensureModal(){
  if (document.getElementById('db-modal')) return;
  const modal = document.createElement('div');
  modal.id = 'db-modal';
  modal.className = 'modal-overlay';
  modal.innerHTML = `
    <div class="modal-dialog card" role="dialog" aria-modal="true" aria-labelledby="db-modal-title">
      <div class="modal-header">
        <div>
          <p class="label-sm text-primary" id="db-modal-label">ANIME DETAILS</p>
          <h3 class="headline-sm" id="db-modal-title" style="margin-top:6px;color:#F1F8F4;">Title</h3>
        </div>
        <button class="icon-btn" type="button" id="db-modal-close" aria-label="Close">
          <svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg>
        </button>
      </div>
      <div class="modal-body rec-modal-body">
        <img id="db-modal-poster" src="" alt="" class="rec-modal-poster">
        <div class="rec-modal-info">
          <p class="meta-row" id="db-modal-meta" style="margin-bottom:10px;"></p>
          <p class="body-md" id="db-modal-sub" style="color:#D7E6DD; margin-bottom:10px;"></p>
          <p class="body-md text-muted" id="db-modal-desc"></p>
        </div>
      </div>
    </div>`;
  document.body.appendChild(modal);
  modal.addEventListener('click', (e)=>{ if(e.target===modal) closeModal(); });
  modal.querySelector('#db-modal-close').addEventListener('click', closeModal);
  document.addEventListener('keydown', (e)=>{ if(e.key==='Escape') closeModal(); });
}
function openDetail(item){
  ensureModal();
  document.getElementById('db-modal-title').textContent = item.title;
  document.getElementById('db-modal-meta').innerHTML = `<span class="badge badge-primary">${esc(String(item.rating))} ★</span><span class="badge badge-muted">${esc(item.type)}</span><span class="status-pill ${(item.status||'').toLowerCase()}">${esc(item.status)}</span>`;
  document.getElementById('db-modal-sub').textContent = `${item.year} • ${(item.genres||[]).join(', ')} • ${item.studio}`;
  document.getElementById('db-modal-desc').textContent = item.synopsis || 'No synopsis available.';
  const poster = document.getElementById('db-modal-poster');
  poster.src = item.poster; poster.alt = item.title + ' poster';
  document.getElementById('db-modal').classList.add('is-open');
  document.body.style.overflow = 'hidden';
}
function closeModal(){ const m=document.getElementById('db-modal'); if(m) m.classList.remove('is-open'); document.body.style.overflow=''; }

function wireFilters(){
  const search = document.getElementById('db-search');
  const genre = document.getElementById('db-genre');
  const type = document.getElementById('db-type');
  const status = document.getElementById('db-status');
  const sort = document.getElementById('db-sort');
  const apply = ()=>{ state.page=1; renderGrid(); };
  search?.addEventListener('input', e=>{ state.q=e.target.value; apply(); });
  genre?.addEventListener('change', e=>{ state.genre=e.target.value; apply(); });
  type?.addEventListener('change', e=>{ state.type=e.target.value; apply(); });
  status?.addEventListener('change', e=>{ state.status=e.target.value; apply(); });
  sort?.addEventListener('change', e=>{ state.sort=e.target.value; apply(); });
}

function init(){
  renderPublicSidebar('database');
  renderPublicTopbar({ searchPlaceholder: 'Search anime, characters, or seiyuu...' });
  renderPublicFooter();
  initShell();
  wireFilters();
  renderGrid();
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
