import { renderAdminSidebar } from '../components/sidebar-admin.js';
import { renderAdminTopbar } from '../components/topbar-admin.js';
import { initShell } from '../app.js';
import { requireAdminAuth } from '../utils/auth.js';
import { getStore, setStore, uid, pushActivity } from '../data/store.js';
import { DEFAULT_TEMPLATES } from '../data/templates.js';

const state = { tab: 'character', selectedId: null };

function esc(s=''){ return String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;'); }
const $ = (id) => document.getElementById(id);

function storageKey(tab){ return `caption_templates_${tab}`; }
function getList(tab){ return getStore(storageKey(tab), DEFAULT_TEMPLATES[tab] || []); }
function saveList(tab, list){ setStore(storageKey(tab), list); }

function sampleData(tab){
  if (tab === 'seiyuu') {
    return { '{seiyuu_name}':'Kana Hanazawa', '{birthday_date}':'February 25', '{notable_roles}':'Mitsuri Kanroji (Demon Slayer), Akane Tsunemori (Psycho-Pass)' };
  }
  return { '{character_name}':'Megumi Fushiguro', '{anime_title}':'Jujutsu Kaisen', '{birthday_date}':'December 22' };
}
function varsFor(tab){
  return tab === 'seiyuu'
    ? ['{seiyuu_name}', '{birthday_date}', '{notable_roles}']
    : ['{character_name}', '{anime_title}', '{birthday_date}'];
}

function renderList(){
  const wrap = $('saved-template-list');
  const list = getList(state.tab);
  if (!list.length) { wrap.innerHTML = '<p class="empty-state">No templates yet. Create one.</p>'; return; }
  wrap.innerHTML = list.map(t => `
    <div class="saved-item ${t.id === state.selectedId ? 'saved-active' : ''}" data-select="${esc(t.id)}">
      <div>
        <p class="saved-name">${esc(t.name)}</p>
        <p class="saved-meta">
          <span>Updated ${esc(formatDate(t.updatedAt))}</span>
          ${t.isDefault ? '<span class="badge badge-primary">Default</span>' : ''}
        </p>
      </div>
      <div class="saved-actions">
        <button class="icon-btn" type="button" data-edit="${esc(t.id)}" aria-label="Edit"><svg viewBox="0 0 24 24"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg></button>
        <button class="icon-btn danger" type="button" data-delete="${esc(t.id)}" aria-label="Delete"><svg viewBox="0 0 24 24"><path d="M3 6h18M8 6V4h8v2M7 6l1 14h8l1-14"/></svg></button>
        ${!t.isDefault ? `<button class="btn btn-ghost btn-sm" type="button" data-default="${esc(t.id)}">Set Default</button>` : ''}
      </div>
    </div>
  `).join('');

  wrap.querySelectorAll('[data-edit],[data-select]').forEach(el => {
    el.addEventListener('click', (e) => {
      if (e.target.closest('[data-delete]') || e.target.closest('[data-default]')) return;
      const id = el.getAttribute('data-edit') || el.getAttribute('data-select');
      selectTemplate(id);
    });
  });
  wrap.querySelectorAll('[data-delete]').forEach(btn => btn.addEventListener('click', (e) => { e.stopPropagation(); deleteTemplate(btn.getAttribute('data-delete')); }));
  wrap.querySelectorAll('[data-default]').forEach(btn => btn.addEventListener('click', (e) => { e.stopPropagation(); setDefault(btn.getAttribute('data-default')); }));
}

function formatDate(iso){
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function selectTemplate(id){
  const list = getList(state.tab);
  const t = list.find(x=>x.id===id);
  if (!t) return;
  state.selectedId = t.id;
  $('caption-id').value = t.id;
  $('caption-name').value = t.name;
  $('caption-category').value = t.category;
  $('caption-body').value = t.body;
  updatePreview();
  renderList();
}

function newTemplate(){
  state.selectedId = null;
  $('caption-id').value = '';
  $('caption-name').value = '';
  $('caption-category').value = state.tab;
  $('caption-body').value = defaultBody(state.tab);
  updatePreview();
  renderList();
  setFeedback('Membuat template baru. Isi nama dan caption lalu simpan.', '');
}

function defaultBody(tab){
  if (tab === 'seiyuu') return `Happy Birthday, {seiyuu_name}! 🎙️\n\nKnown for {notable_roles}. Let's celebrate on {birthday_date}!`;
  return `Happy Birthday, {character_name}! 🎉\n\nFrom {anime_title}, celebrating on {birthday_date}.`;
}

function deleteTemplate(id){
  const list = getList(state.tab);
  const t = list.find(x=>x.id===id);
  if (!t) return;
  if (!window.confirm(`Hapus template "${t.name}"?`)) return;
  let next = list.filter(x=>x.id!==id);
  if (t.isDefault && next.length) next[0].isDefault = true;
  saveList(state.tab, next);
  pushActivity(`Caption template "${t.name}" was deleted.`);
  if (state.selectedId === id) {
    state.selectedId = next[0]?.id || null;
    if (next[0]) selectTemplate(next[0].id); else newTemplate();
  }
  renderList();
  setFeedback('Template dihapus.', 'is-success');
}

function setDefault(id){
  const list = getList(state.tab).map(t => ({...t, isDefault: t.id === id}));
  saveList(state.tab, list);
  const t = list.find(x=>x.id===id);
  pushActivity(`Caption template "${t?.name || 'Template'}" set as default.`);
  renderList();
  setFeedback('Template default diperbarui.', 'is-success');
}

function renderChips(){
  const wrap = $('variable-chips');
  wrap.innerHTML = varsFor(state.tab).map(v => `<button type="button" class="var-chip" data-var="${esc(v)}">${esc(v)}</button>`).join('');
  wrap.querySelectorAll('[data-var]').forEach(btn => btn.addEventListener('click', () => insertVariable(btn.getAttribute('data-var'))));
}

function insertVariable(token){
  const ta = $('caption-body');
  const start = ta.selectionStart ?? ta.value.length;
  const end = ta.selectionEnd ?? ta.value.length;
  ta.value = ta.value.slice(0,start) + token + ta.value.slice(end);
  const pos = start + token.length;
  ta.focus();
  ta.setSelectionRange(pos, pos);
  updatePreview();
}

function updatePreview(){
  const body = $('caption-body').value || '';
  const map = sampleData(state.tab);
  let out = body;
  Object.entries(map).forEach(([k,v]) => { out = out.replaceAll(k, v); });
  $('caption-preview').textContent = out || 'Preview akan muncul di sini...';
}

function setFeedback(msg, type=''){
  const el = $('caption-feedback');
  el.textContent = msg;
  el.className = `form-feedback ${type}`.trim();
}

function handleSave(e){
  e.preventDefault();
  const name = $('caption-name').value.trim();
  const category = $('caption-category').value;
  const body = $('caption-body').value.trim();
  if (!name || !body) { setFeedback('Nama template dan caption body wajib diisi.', 'is-error'); return; }

  // If category changed, move to that category list
  const targetTab = category;
  const sourceTab = state.tab;
  const id = $('caption-id').value || uid('tpl');

  // Remove from source if moved
  if (sourceTab !== targetTab && $('caption-id').value) {
    const sourceList = getList(sourceTab).filter(x=>x.id!==id);
    if (!sourceList.some(x=>x.isDefault) && sourceList.length) sourceList[0].isDefault = true;
    saveList(sourceTab, sourceList);
  }

  const list = getList(targetTab);
  const existing = list.find(x=>x.id===id);
  if (existing) {
    existing.name = name; existing.category = targetTab; existing.body = body; existing.updatedAt = new Date().toISOString();
    pushActivity(`Caption template "${name}" was updated.`);
  } else {
    const isFirst = list.length === 0;
    list.unshift({ id, name, category: targetTab, body, isDefault: isFirst, updatedAt: new Date().toISOString() });
    pushActivity(`Caption template "${name}" was added.`);
  }
  // ensure single default
  if (!list.some(x=>x.isDefault) && list.length) list[0].isDefault = true;
  saveList(targetTab, list);

  // switch to target tab
  state.tab = targetTab;
  state.selectedId = id;
  syncTabUI();
  renderChips();
  renderList();
  selectTemplate(id);
  setFeedback('Template berhasil disimpan (localStorage).', 'is-success');
}

function syncTabUI(){
  document.querySelectorAll('#caption-tabs [data-tab]').forEach(b => b.classList.toggle('is-active', b.getAttribute('data-tab') === state.tab));
}

function wire(){
  document.querySelectorAll('#caption-tabs [data-tab]').forEach(btn => btn.addEventListener('click', () => {
    state.tab = btn.getAttribute('data-tab');
    state.selectedId = null;
    syncTabUI();
    renderChips();
    renderList();
    const list = getList(state.tab);
    if (list.length) selectTemplate(list[0].id); else newTemplate();
  }));

  $('btn-new-template').addEventListener('click', newTemplate);
  $('btn-set-default').addEventListener('click', () => {
    const id = $('caption-id').value;
    if (!id) { setFeedback('Simpan template dulu sebelum menjadikannya default.', 'is-error'); return; }
    setDefault(id);
  });
  $('caption-form').addEventListener('submit', handleSave);
  $('caption-body').addEventListener('input', updatePreview);
  $('caption-name').addEventListener('input', () => {/* no-op, keeps form feeling live */});
}

function init(){
  const session = requireAdminAuth();
  if (!session) return;
  renderAdminSidebar('admin-caption');
  renderAdminTopbar({ showSearch: false });
  initShell();
  wire();
  renderChips();
  renderList();
  const list = getList(state.tab);
  if (list.length) selectTemplate(list[0].id); else newTemplate();
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
