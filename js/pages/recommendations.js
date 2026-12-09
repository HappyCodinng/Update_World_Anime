import { renderPublicSidebar } from '../components/sidebar-public.js';
import { renderPublicTopbar } from '../components/topbar-public.js';
import { renderPublicFooter } from '../components/footer-public.js';
import { initShell } from '../app.js';
import { RECOMMENDATIONS } from '../data/recommendations.js';

const PAGE_SIZE = 4;
let state = { q: '', genre: 'all', year: 'all', page: 1 };

function esc(s=''){ return String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;'); }

function getFiltered(){
  const q = state.q.toLowerCase().trim();
  return RECOMMENDATIONS.filter(r => {
    const matchQ = !q || r.title.toLowerCase().includes(q) || r.description.toLowerCase().includes(q);
    const matchG = state.genre === 'all' || (r.genres||[]).includes(state.genre);
    const matchY = state.year === 'all' || String(r.year) === String(state.year);
    return matchQ && matchG && matchY;
  });
}

function renderFeatured(){
  const featured = RECOMMENDATIONS.find(r => r.featured) || RECOMMENDATIONS[0];
  if (!featured) return;
  const set = (id, val, attr) => { const el=document.getElementById(id); if(!el) return; if(attr){ el[attr]=val; } else { el.textContent=val; } };
  set('featured-poster', featured.poster, 'src');
  const poster = document.getElementById('featured-poster');
  if (poster) poster.alt = featured.title + ' poster';
  set('featured-title', featured.title);
  set('featured-rating', String(featured.rating));
  set('featured-genre', (featured.genres||[]).join(', '));
  set('featured-period', featured.period || '');
  set('featured-desc', featured.description);
  const link = document.getElementById('featured-link');
  if (link) {
    link.href = '#';
    link.addEventListener('click', (e) => {
      e.preventDefault();
      openDetail(featured);
    });
  }
}

function renderGrid(){
  const grid = document.getElementById('rec-grid');
  const empty = document.getElementById('rec-empty');
  if (!grid) return;
  const items = getFiltered().filter(r => !r.featured); // featured shown above
  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  if (state.page > totalPages) state.page = totalPages;
  const start = (state.page - 1) * PAGE_SIZE;
  const pageItems = items.slice(start, start + PAGE_SIZE);

  grid.innerHTML = pageItems.map(r => `
    <article class="rec-card" id="rec-${esc(r.id)}">
      <div class="rec-poster-wrap">
        <div class="rec-poster-top">
          <span class="badge badge-muted">${esc(r.category || 'Pick')}</span>
          <span class="rec-rating" aria-label="Rating ${esc(String(r.rating))}">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2 2.9 5.9 6.5.9-4.7 4.6 1.1 6.5-5.8-3.1-5.8 3.1 1.1-6.5L2.6 8.8l6.5-.9L12 2Z"/></svg>
            ${esc(String(r.rating))}
          </span>
        </div>
        <img class="rec-poster" src="${esc(r.poster)}" alt="${esc(r.title)} poster" loading="lazy">
      </div>
      <div class="rec-body">
        <h3 class="rec-title">${esc(r.title)}</h3>
        <p class="rec-genre">${esc((r.genres||[]).join(' • '))}</p>
        <p class="rec-desc">${esc(r.description)}</p>
        <button class="btn btn-ghost btn-sm" type="button" data-detail="${esc(r.id)}">View Details</button>
      </div>
    </article>
  `).join('');

  if (empty) empty.style.display = total === 0 ? 'block' : 'none';
  const info = document.getElementById('rec-page-info');
  if (info) {
    const from = total === 0 ? 0 : start + 1;
    const to = Math.min(start + PAGE_SIZE, total);
    info.textContent = `Showing ${from}-${to} of ${total} recommendations`;
  }
  renderPagination(totalPages);
  grid.querySelectorAll('[data-detail]').forEach(btn => btn.addEventListener('click', () => {
    const id = btn.getAttribute('data-detail');
    const item = RECOMMENDATIONS.find(x => x.id === id);
    if (item) openDetail(item);
  }));
}

function renderPagination(totalPages){
  const wrap = document.getElementById('rec-pagination');
  if (!wrap) return;
  const btn = (label, page, opts={}) => `<button class="page-btn${opts.active?' is-active':''}" type="button" data-page="${page}" ${opts.aria?`aria-label="${opts.aria}"`:''} ${opts.disabled?'disabled':''}>${label}</button>`;
  let html = '';
  html += btn('<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8"><path d="m15 18-6-6 6-6"/></svg>', state.page-1, {disabled: state.page<=1, aria:'Previous page'});
  for(let p=1;p<=totalPages;p++) html += btn(String(p), p, {active:p===state.page});
  html += btn('<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8"><path d="m9 6 6 6-6 6"/></svg>', state.page+1, {disabled: state.page>=totalPages, aria:'Next page'});
  wrap.innerHTML = html;
  wrap.querySelectorAll('[data-page]').forEach(b=>b.addEventListener('click', ()=>{
    const p=Number(b.getAttribute('data-page')); if(!Number.isFinite(p)||p<1||p>totalPages) return; state.page=p; renderGrid();
  }));
}

function ensureModal(){
  if (document.getElementById('rec-modal')) return;
  const modal = document.createElement('div');
  modal.id = 'rec-modal';
  modal.className = 'modal-overlay';
  modal.innerHTML = `
    <div class="modal-dialog card" role="dialog" aria-modal="true" aria-labelledby="rec-modal-title">
      <div class="modal-header">
        <div>
          <p class="label-sm text-primary" id="rec-modal-label">RECOMMENDATION</p>
          <h3 class="headline-sm" id="rec-modal-title" style="margin-top:6px;color:#F1F8F4;">Title</h3>
        </div>
        <button class="icon-btn" type="button" id="rec-modal-close" aria-label="Close">
          <svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg>
        </button>
      </div>
      <div class="modal-body rec-modal-body">
        <img id="rec-modal-poster" src="" alt="" class="rec-modal-poster">
        <div class="rec-modal-info">
          <p class="meta-row" id="rec-modal-meta"></p>
          <p class="body-md text-muted" id="rec-modal-desc" style="margin-top:12px;"></p>
        </div>
      </div>
    </div>`;
  document.body.appendChild(modal);
  modal.addEventListener('click', (e)=>{ if(e.target===modal) closeModal(); });
  modal.querySelector('#rec-modal-close').addEventListener('click', closeModal);
  document.addEventListener('keydown', (e)=>{ if(e.key==='Escape') closeModal(); });
}
function openDetail(item){
  ensureModal();
  const modal = document.getElementById('rec-modal');
  document.getElementById('rec-modal-title').textContent = item.title;
  document.getElementById('rec-modal-label').textContent = (item.category || 'RECOMMENDATION').toUpperCase();
  document.getElementById('rec-modal-desc').textContent = item.description;
  document.getElementById('rec-modal-meta').innerHTML = `<span class="badge badge-primary">${esc(String(item.rating))} ★</span><span>${esc((item.genres||[]).join(', '))}</span><span class="dot-sep">${esc(String(item.year))}</span>`;
  const poster = document.getElementById('rec-modal-poster');
  poster.src = item.poster; poster.alt = item.title + ' poster';
  modal.classList.add('is-open');
  document.body.style.overflow = 'hidden';
}
function closeModal(){
  const modal = document.getElementById('rec-modal');
  if (modal) modal.classList.remove('is-open');
  document.body.style.overflow = '';
}

function wireFilters(){
  const search = document.getElementById('rec-search');
  const genre = document.getElementById('rec-genre');
  const year = document.getElementById('rec-year');
  const apply = ()=>{ state.page=1; renderGrid(); };
  search?.addEventListener('input', e=>{ state.q=e.target.value; apply(); });
  genre?.addEventListener('change', e=>{ state.genre=e.target.value; apply(); });
  year?.addEventListener('change', e=>{ state.year=e.target.value; apply(); });
}

function init(){
  renderPublicSidebar('recommendations');
  renderPublicTopbar({ searchPlaceholder: 'Search anime, characters, or seiyuu...' });
  renderPublicFooter();
  initShell();
  renderFeatured();
  wireFilters();
  renderGrid();
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
