import { renderAdminSidebar } from '../components/sidebar-admin.js';
import { renderAdminTopbar } from '../components/topbar-admin.js';
import { initShell } from '../app.js';
import { requireAdminAuth, API_BASE } from '../utils/auth.js';

const state = {
  tab: 'character', selectedId: null,
  lists: { character: [], seiyuu: [] },
  loading: false, error: false
};

function esc(s=''){ return String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;'); }
const $ = (id) => document.getElementById(id);

function getList(tab){ return state.lists[tab] || []; }

async function captionApiRequest(path, { method = 'GET', body } = {}) {
  let res;
  try {
    res = await fetch(API_BASE + path, {
      method,
      credentials: 'include',
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : {},
      body: body !== undefined ? JSON.stringify(body) : undefined
    });
  } catch (_) {
    const err = new Error('Tidak dapat terhubung ke server. Pastikan backend berjalan, lalu coba lagi.');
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

function adaptCaptionTemplate(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name || '',
    category: row.category || '',
    body: row.body || '',
    isDefault: Boolean(row.is_default),
    isActive: row.is_active == null ? true : Boolean(row.is_active),
    updatedAt: row.updated_at || ''
  };
}

async function loadTemplates(tab) {
  const json = await captionApiRequest(`/api/caption-templates?category=${encodeURIComponent(tab)}&limit=200`);
  const rows = Array.isArray(json.data) ? json.data : [];
  state.lists[tab] = rows.map(adaptCaptionTemplate).filter(Boolean);
  return state.lists[tab];
}

function redirectToLogin() {
  const base = document.body.dataset.base || '.';
  window.location.replace(`${base}/pages/admin/login.html`);
}

function sampleData(tab){
  if (tab === 'seiyuu') {
    return { '{seiyuu_name}':'Nama Seiyuu', '{birthday_date}':'Tanggal Lahir', '{notable_roles}':'Nama Karakter (Judul Anime)' };
  }
  return { '{character_name}':'Nama Karakter', '{anime_title}':'Judul Anime', '{birthday_date}':'Tanggal Lahir' };
}
function varsFor(tab){
  return tab === 'seiyuu'
    ? ['{seiyuu_name}', '{birthday_date}', '{notable_roles}']
    : ['{character_name}', '{anime_title}', '{birthday_date}'];
}

function renderList(){
  const wrap = $('saved-template-list');
  if (state.loading) { wrap.innerHTML = '<p class="empty-state">Loading…</p>'; return; }
  if (state.error) { wrap.innerHTML = '<p class="empty-state">Gagal memuat template. Periksa koneksi backend lalu refresh halaman.</p>'; return; }
  const list = getList(state.tab);
  if (!list.length) { wrap.innerHTML = '<p class="empty-state">No templates yet. Create one.</p>'; return; }
  wrap.innerHTML = list.map(t => `
    <div class="saved-item ${String(t.id) === String(state.selectedId) ? 'saved-active' : ''}" data-select="${esc(t.id)}">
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
  const t = list.find(x=>String(x.id)===String(id));
  if (!t) return;
  state.selectedId = t.id;
  $('caption-id').value = t.id;
  $('caption-name').value = t.name;
  $('caption-body').value = t.body;
  updatePreview();
  renderList();
}

function newTemplate(){
  state.selectedId = null;
  $('caption-id').value = '';
  $('caption-name').value = '';
  $('caption-body').value = defaultBody(state.tab);
  updatePreview();
  renderList();
  setFeedback('Membuat template baru. Isi nama dan caption lalu simpan.', '');
}

function defaultBody(tab){
  if (tab === 'seiyuu') return `Happy Birthday, {seiyuu_name}! 🎙️\n\nKnown for {notable_roles}. Let's celebrate on {birthday_date}!`;
  return `Happy Birthday, {character_name}! 🎉\n\nFrom {anime_title}, celebrating on {birthday_date}.`;
}

async function deleteTemplate(id){
  const list = getList(state.tab);
  const t = list.find(x=>String(x.id)===String(id));
  if (!t) return;
  if (!window.confirm(`Hapus template "${t.name}"?`)) return;
  try {
    await captionApiRequest(`/api/caption-templates/${encodeURIComponent(id)}`, { method: 'DELETE' });
  } catch (err) {
    if (err && err.status === 401) { redirectToLogin(); return; }
    setFeedback((err && err.message) || 'Gagal menghapus template.', 'is-error');
    return;
  }
  const wasSelected = String(state.selectedId) === String(id);
  await loadTemplates(state.tab).catch(() => {});
  const next = getList(state.tab);
  if (wasSelected) {
    const fallback = next.find(x => x.isDefault) || next[0];
    if (fallback) selectTemplate(fallback.id);
    else newTemplate();
  }
  renderList();
  setFeedback('Template dihapus.', 'is-success');
}

async function setDefault(id){
  try {
    await captionApiRequest(`/api/caption-templates/${encodeURIComponent(id)}`, { method: 'PUT', body: { is_default: true } });
  } catch (err) {
    if (err && err.status === 401) { redirectToLogin(); return; }
    setFeedback((err && err.message) || 'Gagal memperbarui template default.', 'is-error');
    return;
  }
  await loadTemplates(state.tab).catch(() => {});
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

async function handleSave(e){
  e.preventDefault();
  const name = $('caption-name').value.trim();
  const body = $('caption-body').value.trim();
  if (!name || !body) { setFeedback('Nama template dan caption body wajib diisi.', 'is-error'); return; }

  // Category comes from the active tab (create) or the edited template
  // itself (edit) — it is no longer chosen through a form field.
  const sourceTab = state.tab;
  const currentId = $('caption-id').value || '';
  const existing = currentId
    ? getList(sourceTab).find(x => String(x.id) === String(currentId))
    : null;
  const targetTab = existing ? existing.category : sourceTab;

  // Default status is only changed by an explicit Set Default action:
  // creations start non-default and edits preserve theirs.
  const payload = {
    name,
    category: targetTab,
    body,
    is_default: existing ? existing.isDefault : false
  };

  const submitBtn = document.querySelector('#caption-form [type="submit"]');
  if (submitBtn) submitBtn.disabled = true;
  try {
    let savedId = currentId;
    if (existing) {
      await captionApiRequest(`/api/caption-templates/${encodeURIComponent(currentId)}`, { method: 'PUT', body: payload });
    } else {
      const json = await captionApiRequest('/api/caption-templates', { method: 'POST', body: payload });
      savedId = json.data?.id ?? '';
    }
    await loadTemplates(targetTab).catch(() => {});
    if (sourceTab !== targetTab) await loadTemplates(sourceTab).catch(() => {});

    state.tab = targetTab;
    state.selectedId = savedId;
    syncTabUI();
    renderChips();
    renderList();
    if (savedId) selectTemplate(savedId);
    setFeedback('Template berhasil disimpan.', 'is-success');
  } catch (err) {
    if (err && err.status === 401) { redirectToLogin(); return; }
    setFeedback((err && err.message) || 'Gagal menyimpan template.', 'is-error');
  } finally {
    if (submitBtn) submitBtn.disabled = false;
  }
}

function syncTabUI(){
  document.querySelectorAll('#caption-tabs [data-tab]').forEach(b => b.classList.toggle('is-active', b.getAttribute('data-tab') === state.tab));
}

function wire(){
  document.querySelectorAll('#caption-tabs [data-tab]').forEach(btn => btn.addEventListener('click', async () => {
    state.tab = btn.getAttribute('data-tab');
    state.selectedId = null;
    syncTabUI();
    renderChips();
    state.loading = true;
    state.error = false;
    renderList();
    try {
      await loadTemplates(state.tab);
    } catch (err) {
      if (err && err.status === 401) { redirectToLogin(); return; }
      state.error = true;
      setFeedback((err && err.message) || 'Gagal memuat template.', 'is-error');
    } finally {
      state.loading = false;
    }
    renderList();
    if (state.error) return;
    const list = getList(state.tab);
    const initial = list.find(x => x.isDefault) || list[0];
    if (initial) selectTemplate(initial.id); else newTemplate();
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

async function init(){
  const session = await requireAdminAuth();
  if (!session) return;
  renderAdminSidebar('admin-caption');
  renderAdminTopbar({ showSearch: false });
  initShell();
  wire();
  renderChips();
  state.loading = true;
  renderList();
  try {
    await loadTemplates(state.tab);
  } catch (err) {
    if (err && err.status === 401) { redirectToLogin(); return; }
    state.error = true;
    setFeedback((err && err.message) || 'Gagal memuat template.', 'is-error');
  } finally {
    state.loading = false;
  }
  renderList();
  if (state.error) return;
  const list = getList(state.tab);
  const initial = list.find(x => x.isDefault) || list[0];
  if (initial) selectTemplate(initial.id); else newTemplate();
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
