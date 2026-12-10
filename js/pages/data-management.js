import { renderAdminSidebar } from '../components/sidebar-admin.js';
import { renderAdminTopbar } from '../components/topbar-admin.js';
import { initShell } from '../app.js';
import { requireAdminAuth } from '../utils/auth.js';
import { getStore, setStore, uid, pushActivity } from '../data/store.js';
import { ANIME } from '../data/anime.js';
import { CHARACTERS } from '../data/characters.js';
import { SEIYUU } from '../data/seiyuu.js';
import { RECOMMENDATIONS } from '../data/recommendations.js';

const PAGE_SIZE = 6;
const state = { tab: 'anime', q: '', page: 1, editingId: null };

function esc(s=''){ return String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;'); }
function assetPath(p=''){ p=String(p||''); if(p.startsWith('../assets/')) return '../../' + p.slice('../'.length); if(p.startsWith('./assets/')) return '../../' + p.slice('./'.length); return p; }
function val(id){ return document.getElementById(id)?.value?.trim() || ''; }
function setVal(id, v){ const el=document.getElementById(id); if(el) el.value = v ?? ''; }

function seedData(){
  getStore('anime', ANIME);
  getStore('characters', CHARACTERS);
  getStore('seiyuu', SEIYUU);
  getStore('recommendations', RECOMMENDATIONS);
}

function getList(tab){ return getStore(tab, []); }
function saveList(tab, list){ setStore(tab, list); }

function getTabFromUrl(){
  const p = new URLSearchParams(window.location.search);
  const t = p.get('tab');
  return ['anime','characters','seiyuu','recommendations'].includes(t) ? t : 'anime';
}

function monthDayLabel(iso){
  if (!iso) return '';
  const d = new Date(iso + 'T00:00:00');
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
}

const CONFIG = {
  anime: {
    label: 'Anime',
    storage: 'anime',
    columns: ['Poster', 'Anime Title', 'Genre', 'Season / Year', 'Status', 'Actions'],
    search: (a,q) => a.title.toLowerCase().includes(q) || (a.genres||[]).join(' ').toLowerCase().includes(q) || (a.status||'').toLowerCase().includes(q),
    row: (a) => `
      <tr>
        <td><img class="table-thumb" src="${esc(assetPath(a.poster || '../../assets/images/posters/placeholder-poster.svg'))}" alt="${esc(a.title)} poster"></td>
        <td class="cell-title">${esc(a.title)}</td>
        <td class="cell-muted">${esc((a.genres||[]).join(', '))}</td>
        <td class="cell-muted">${esc([a.season,a.year].filter(Boolean).join(' / ') || '-')}</td>
        <td><span class="status-pill ${(a.status||'').toLowerCase()}">${esc(a.status || '-')}</span></td>
        <td class="td-actions">
          <div class="table-actions">
            <button class="icon-btn" type="button" data-edit="${esc(a.id)}" aria-label="Edit"><svg viewBox="0 0 24 24"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg></button>
            <button class="icon-btn danger" type="button" data-delete="${esc(a.id)}" aria-label="Delete"><svg viewBox="0 0 24 24"><path d="M3 6h18M8 6V4h8v2M7 6l1 14h8l1-14"/></svg></button>
          </div>
        </td>
      </tr>`,
    fields: (item={}) => `
      ${field('title','Anime Title','text', item.title || '', 'e.g. Frieren: Beyond Journey\'s End', true)}
      ${field('studio','Studio','text', item.studio || '', 'e.g. Studio Madhouse')}
      ${field('genres','Genre (comma separated)','text', (item.genres||[]).join(', '), 'Action, Fantasy', true)}
      ${field('type','Type','select', item.type || 'TV', '', false, ['TV','Movie','OVA'])}
      ${field('season','Season','select', item.season || 'Fall', '', false, ['Winter','Spring','Summer','Fall'])}
      ${field('year','Year','number', item.year || 2026, '2026', true)}
      ${field('status','Status','select', item.status || 'Ongoing', '', false, ['Ongoing','Upcoming','Finished'])}
      ${field('rating','Rating','number', item.rating ?? 8.0, '8.5')}
      ${field('episode','Episode','text', item.episode || '', 'Ep 1')}
      ${field('schedule','Schedule','text', item.schedule || '', 'Fri, 22:00')}
      ${field('poster','Poster URL/Path','text', item.poster || '../../assets/images/posters/placeholder-poster.svg', 'path or URL', false, null, true)}
      ${textarea('synopsis','Synopsis', item.synopsis || '', 'Short synopsis...', true)}
    `,
    read: () => ({
      title: val('title'), studio: val('studio'),
      genres: val('genres').split(',').map(s=>s.trim()).filter(Boolean),
      type: val('type'), season: val('season'), year: Number(val('year')||0),
      status: val('status'), rating: Number(val('rating')||0),
      episode: val('episode'), schedule: val('schedule'),
      poster: assetPath(val('poster')) || '../../assets/images/posters/placeholder-poster.svg',
      synopsis: val('synopsis')
    }),
    validate: (d) => d.title && d.genres.length && d.year && d.status
  },

  characters: {
    label: 'Character',
    storage: 'characters',
    columns: ['Photo', 'Name', 'Anime', 'Birthday', 'Popularity', 'Actions'],
    search: (c,q) => c.name.toLowerCase().includes(q) || c.anime.toLowerCase().includes(q),
    row: (c) => `
      <tr>
        <td><img class="table-thumb" style="width:44px;height:44px;border-radius:999px;object-fit:cover;" src="${esc(assetPath(c.photo || '../../assets/images/characters/placeholder-person.svg'))}" alt="${esc(c.name)} photo"></td>
        <td class="cell-title">${esc(c.name)}</td>
        <td class="cell-muted">${esc(c.anime)}</td>
        <td>${esc(c.birthdayLabel || monthDayLabel(c.birthday) || '-')}</td>
        <td>${esc(c.popularity || '-')}</td>
        <td class="td-actions"><div class="table-actions">
          <button class="icon-btn" type="button" data-edit="${esc(c.id)}" aria-label="Edit"><svg viewBox="0 0 24 24"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg></button>
          <button class="icon-btn danger" type="button" data-delete="${esc(c.id)}" aria-label="Delete"><svg viewBox="0 0 24 24"><path d="M3 6h18M8 6V4h8v2M7 6l1 14h8l1-14"/></svg></button>
        </div></td>
      </tr>`,
    fields: (item={}) => `
      ${field('name','Character Name','text', item.name||'', 'e.g. Megumi Fushiguro', true)}
      ${field('anime','Anime','text', item.anime||'', 'e.g. Jujutsu Kaisen', true)}
      ${field('birthday','Birthday (date)','date', item.birthday||'', '', true)}
      ${field('popularity','Tingkat Kepopuleran','select', item.popularity || 'Populer', '', false, ['Sangat Populer','Populer','Kurang Tersorot','Tidak Tersorot Sama Sekali'])}
      ${field('photo','Photo URL/Path','text', item.photo || '../../assets/images/characters/placeholder-person.svg', 'path or URL', false, null, true)}
    `,
    read: () => ({
      name: val('name'), anime: val('anime'), birthday: val('birthday'),
      birthdayLabel: monthDayLabel(val('birthday')),
      popularity: val('popularity') || 'Populer',
      photo: assetPath(val('photo')) || '../../assets/images/characters/placeholder-person.svg'
    }),
    validate: (d) => d.name && d.anime && d.birthday
  },

  seiyuu: {
    label: 'Seiyuu',
    storage: 'seiyuu',
    columns: ['Photo', 'Name', 'Japanese Name', 'Birthday', 'Gender', 'Actions'],
    search: (s,q) => s.name.toLowerCase().includes(q) || (s.nameJp||'').includes(q) || (s.roles||[]).join(' ').toLowerCase().includes(q),
    row: (s) => `
      <tr>
        <td><img class="table-thumb" style="width:44px;height:44px;border-radius:12px;object-fit:cover;" src="${esc(assetPath(s.photo || '../../assets/images/seiyuu/placeholder-person.svg'))}" alt="${esc(s.name)} photo"></td>
        <td class="cell-title">${esc(s.name)}</td>
        <td class="cell-muted">${esc(s.nameJp || '-')}</td>
        <td>${esc(s.birthdayLabel || monthDayLabel(s.birthday) || '-')}</td>
        <td>${esc(s.gender || '-')}</td>
        <td class="td-actions"><div class="table-actions">
          <button class="icon-btn" type="button" data-edit="${esc(s.id)}" aria-label="Edit"><svg viewBox="0 0 24 24"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg></button>
          <button class="icon-btn danger" type="button" data-delete="${esc(s.id)}" aria-label="Delete"><svg viewBox="0 0 24 24"><path d="M3 6h18M8 6V4h8v2M7 6l1 14h8l1-14"/></svg></button>
        </div></td>
      </tr>`,
    fields: (item={}) => `
      ${field('name','Seiyuu Name','text', item.name||'', 'e.g. Yuki Kaji', true)}
      ${field('nameJp','Japanese Name','text', item.nameJp||'', 'e.g. 梶 裕貴')}
      ${field('birthday','Birthday (date)','date', item.birthday||'', '', true)}
      ${field('gender','Gender','select', item.gender || 'Male', '', false, ['Male','Female'])}
      ${field('photo','Photo URL/Path','text', item.photo || '../../assets/images/seiyuu/placeholder-person.svg', 'path or URL', false, null, true)}
      ${textarea('roles','Notable Roles (one per line)', (item.roles||[]).join('\n'), 'Eren Yeager (Attack on Titan)', true)}
    `,
    read: () => ({
      name: val('name'), nameJp: val('nameJp'), birthday: val('birthday'),
      birthdayLabel: monthDayLabel(val('birthday')), gender: val('gender'),
      photo: assetPath(val('photo')) || '../../assets/images/seiyuu/placeholder-person.svg',
      roles: val('roles').split('\n').map(s=>s.trim()).filter(Boolean)
    }),
    validate: (d) => d.name && d.birthday && d.roles.length
  },

  recommendations: {
    label: 'Recommendation',
    storage: 'recommendations',
    columns: ['Poster', 'Title', 'Genre', 'Year', 'Rating', 'Actions'],
    search: (r,q) => r.title.toLowerCase().includes(q) || (r.genres||[]).join(' ').toLowerCase().includes(q) || (r.category||'').toLowerCase().includes(q),
    row: (r) => `
      <tr>
        <td><img class="table-thumb" src="${esc(assetPath(r.poster || '../../assets/images/posters/placeholder-poster.svg'))}" alt="${esc(r.title)} poster"></td>
        <td class="cell-title">${esc(r.title)}</td>
        <td class="cell-muted">${esc((r.genres||[]).join(', '))}</td>
        <td>${esc(String(r.year || '-'))}</td>
        <td>${esc(String(r.rating || '-'))}</td>
        <td class="td-actions"><div class="table-actions">
          <button class="icon-btn" type="button" data-edit="${esc(r.id)}" aria-label="Edit"><svg viewBox="0 0 24 24"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg></button>
          <button class="icon-btn danger" type="button" data-delete="${esc(r.id)}" aria-label="Delete"><svg viewBox="0 0 24 24"><path d="M3 6h18M8 6V4h8v2M7 6l1 14h8l1-14"/></svg></button>
        </div></td>
      </tr>`,
    fields: (item={}) => `
      ${field('title','Anime Title','text', item.title||'', 'e.g. Mushishi', true)}
      ${field('genres','Genre (comma separated)','text', (item.genres||[]).join(', '), 'Slice of Life, Supernatural', true)}
      ${field('year','Year','number', item.year || 2024, '2024', true)}
      ${field('rating','Rating','number', item.rating ?? 8.0, '8.5')}
      ${field('category','Category Label','text', item.category || 'Pick', 'Featured Pick')}
      ${field('period','Period','text', item.period || 'Weekly Pick', 'Winter 2026 Pick')}
      ${field('poster','Poster URL/Path','text', item.poster || '../../assets/images/posters/placeholder-poster.svg', 'path or URL', false, null, true)}
      ${textarea('description','Description', item.description || '', 'Short recommendation description...', true)}
      <div class="form-group"><label class="form-label" for="featured">Featured</label>
        <select class="form-select" id="featured"><option value="false" ${!item.featured?'selected':''}>No</option><option value="true" ${item.featured?'selected':''}>Yes</option></select>
      </div>
    `,
    read: () => ({
      title: val('title'), genres: val('genres').split(',').map(s=>s.trim()).filter(Boolean),
      year: Number(val('year')||0), rating: Number(val('rating')||0),
      category: val('category') || 'Pick', period: val('period') || 'Weekly Pick',
      poster: assetPath(val('poster')) || '../../assets/images/posters/placeholder-poster.svg',
      description: val('description'), featured: val('featured') === 'true'
    }),
    validate: (d) => d.title && d.genres.length && d.year && d.description
  }
};

function field(id,label,type,value,placeholder='',required=false,options=null,full=false){
  const req = required ? ' <span class="req">*</span>' : '';
  const wrapClass = full ? 'form-group full' : 'form-group';
  if (type === 'select') {
    const opts = (options||[]).map(o => `<option value="${esc(o)}" ${String(o)===String(value)?'selected':''}>${esc(o)}</option>`).join('');
    return `<div class="${wrapClass}"><label class="form-label" for="${id}">${label}${req}</label><select class="form-select" id="${id}">${opts}</select></div>`;
  }
  const step = type === 'number' ? ' step="0.1"' : '';
  return `<div class="${wrapClass}"><label class="form-label" for="${id}">${label}${req}</label><input class="form-input" id="${id}" type="${type}" value="${esc(String(value ?? ''))}" placeholder="${esc(placeholder)}"${step}></div>`;
}
function textarea(id,label,value,placeholder='',full=false){
  return `<div class="form-group ${full?'full':''}"><label class="form-label" for="${id}">${label}</label><textarea class="form-textarea" id="${id}" placeholder="${esc(placeholder)}">${esc(String(value||''))}</textarea></div>`;
}

function getFiltered(){
  const cfg = CONFIG[state.tab];
  const q = state.q.toLowerCase().trim();
  const list = getList(cfg.storage);
  return list.filter(item => !q || cfg.search(item, q));
}

function renderTable(){
  const cfg = CONFIG[state.tab];
  const head = document.getElementById('dm-table-head');
  const body = document.getElementById('dm-table-body');
  const info = document.getElementById('dm-page-info');
  const pager = document.getElementById('dm-pagination');
  const rows = getFiltered();
  const total = rows.length;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  if (state.page > totalPages) state.page = totalPages;
  const start = (state.page - 1) * PAGE_SIZE;
  const pageRows = rows.slice(start, start + PAGE_SIZE);

  head.innerHTML = `<tr>${cfg.columns.map((c,i)=>`<th class="${c==='Actions'?'th-actions':''}">${esc(c)}</th>`).join('')}</tr>`;
  body.innerHTML = pageRows.map(cfg.row).join('') || `<tr><td colspan="${cfg.columns.length}" class="empty-state">No data found.</td></tr>`;

  const from = total === 0 ? 0 : start + 1;
  const to = Math.min(start + PAGE_SIZE, total);
  info.textContent = `Showing ${from}-${to} of ${total} entries`;

  const btn = (label, page, opts={}) => `<button class="page-btn${opts.active?' is-active':''}" type="button" data-page="${page}" ${opts.aria?`aria-label="${opts.aria}"`:''} ${opts.disabled?'disabled':''}>${label}</button>`;
  let html = '';
  html += btn('<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8"><path d="m15 18-6-6 6-6"/></svg>', state.page-1, {disabled: state.page<=1, aria:'Previous page'});
  for(let p=1;p<=totalPages;p++) html += btn(String(p), p, {active:p===state.page});
  html += btn('<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8"><path d="m9 6 6 6-6 6"/></svg>', state.page+1, {disabled: state.page>=totalPages, aria:'Next page'});
  pager.innerHTML = html;
  pager.querySelectorAll('[data-page]').forEach(b => b.addEventListener('click', () => {
    const p = Number(b.getAttribute('data-page')); if(!Number.isFinite(p)||p<1||p>totalPages) return; state.page=p; renderTable();
  }));

  body.querySelectorAll('[data-edit]').forEach(b => b.addEventListener('click', () => openModal(b.getAttribute('data-edit'))));
  body.querySelectorAll('[data-delete]').forEach(b => b.addEventListener('click', () => handleDelete(b.getAttribute('data-delete'))));
}

function openModal(editId=null){
  const cfg = CONFIG[state.tab];
  state.editingId = editId;
  const list = getList(cfg.storage);
  const item = editId ? list.find(x=>x.id===editId) : null;
  document.getElementById('dm-modal-title').textContent = editId ? `Edit ${cfg.label}` : `Add New ${cfg.label}`;
  document.getElementById('dm-modal-sub').textContent = editId ? 'Update the selected record.' : 'Fill in the details below.';
  document.getElementById('dm-id').value = editId || '';
  document.getElementById('dm-form-fields').innerHTML = cfg.fields(item || {});
  setFeedback('', '');
  document.getElementById('dm-modal').classList.add('is-open');
  document.getElementById('dm-modal').setAttribute('aria-hidden','false');
  document.body.style.overflow = 'hidden';
}
function closeModal(){
  document.getElementById('dm-modal').classList.remove('is-open');
  document.getElementById('dm-modal').setAttribute('aria-hidden','true');
  document.body.style.overflow = '';
  state.editingId = null;
}
function setFeedback(msg, type=''){
  const el = document.getElementById('dm-form-feedback');
  el.textContent = msg;
  el.className = `form-feedback ${type}`.trim();
}

function handleDelete(id){
  const cfg = CONFIG[state.tab];
  const list = getList(cfg.storage);
  const item = list.find(x=>x.id===id);
  if (!item) return;
  const name = item.title || item.name || 'this record';
  const ok = window.confirm(`Hapus "${name}"? Tindakan ini tidak bisa dibatalkan.`);
  if (!ok) return;
  saveList(cfg.storage, list.filter(x=>x.id!==id));
  pushActivity(`${cfg.label} "${name}" was deleted.`);
  renderTable();
}

function handleSave(e){
  e.preventDefault();
  const cfg = CONFIG[state.tab];
  const data = cfg.read();
  if (!cfg.validate(data)) {
    setFeedback('Mohon lengkapi field wajib sebelum menyimpan.', 'is-error');
    return;
  }
  const list = getList(cfg.storage);
  if (state.editingId) {
    const idx = list.findIndex(x=>x.id===state.editingId);
    if (idx >= 0) list[idx] = { ...list[idx], ...data };
    pushActivity(`${cfg.label} "${data.title || data.name}" was updated.`);
  } else {
    list.unshift({ id: uid(cfg.storage.slice(0,3)), ...data });
    pushActivity(`${cfg.label} "${data.title || data.name}" was added.`);
  }
  // Special rule: only one featured recommendation
  if (state.tab === 'recommendations' && data.featured) {
    for (const r of list) { if (r.id !== (state.editingId || list[0].id)) r.featured = false; }
    const keepId = state.editingId || list[0].id;
    const target = list.find(x=>x.id===keepId); if (target) target.featured = true;
  }
  saveList(cfg.storage, list);
  closeModal();
  renderTable();
}

function wire(){
  document.querySelectorAll('#dm-tabs [data-tab]').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#dm-tabs [data-tab]').forEach(b=>b.classList.remove('is-active'));
      btn.classList.add('is-active');
      state.tab = btn.getAttribute('data-tab');
      state.page = 1;
      state.q = '';
      document.getElementById('dm-search-input').value = '';
      renderTable();
    });
  });
  document.getElementById('dm-search-input')?.addEventListener('input', (e)=>{ state.q=e.target.value; state.page=1; renderTable(); });
  document.getElementById('btn-add-data')?.addEventListener('click', ()=> openModal(null));
  document.getElementById('dm-modal-close')?.addEventListener('click', closeModal);
  document.getElementById('dm-cancel')?.addEventListener('click', closeModal);
  document.getElementById('dm-modal')?.addEventListener('click', (e)=>{ if(e.target.id==='dm-modal') closeModal(); });
  document.addEventListener('keydown', (e)=>{ if(e.key==='Escape') closeModal(); });
  document.getElementById('dm-form')?.addEventListener('submit', handleSave);
}

function init(){
  const session = requireAdminAuth();
  if (!session) return;
  seedData();
  state.tab = getTabFromUrl();
  renderAdminSidebar('admin-data');
  renderAdminTopbar({ showSearch: true, searchPlaceholder: 'Search admin records...' });
  initShell();
  // activate correct tab button
  document.querySelectorAll('#dm-tabs [data-tab]').forEach(b => b.classList.toggle('is-active', b.getAttribute('data-tab') === state.tab));
  wire();
  renderTable();
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();



