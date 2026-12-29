import { renderAdminSidebar } from '../components/sidebar-admin.js';
import { renderAdminTopbar } from '../components/topbar-admin.js';
import { initShell } from '../app.js';
import { requireAdminAuth, API_BASE } from '../utils/auth.js';
import { uploadImage, deleteImage, validateImageFileClient } from '../utils/upload.js';
import { renderToCanvas, ensureFonts } from '../generate/posterRenderer.js';

const state = {
  tab: 'character', selectedId: null,
  lists: { character: [], seiyuu: [] },
  loading: false, error: false,
  backgroundUrl: '', logoUrl: '',
  pendingBackgroundKey: null, pendingLogoKey: null, pendingTiktokKey: null,
  draftDesign: null
};

function defaultPosterDesign() {
  return {
    background: { blur: 18, brightness: 0.72, overlay: 0.35, image: '', main: { x: 62, y: 40, w: 956, h: 1270, outlineColor: '#FFFFFF', outlineWidth: 3, radius: 6 } },
    logoUwa: { visible: true, x: 134, y: 36, w: 132, h: 132, image: '' },
    logoTiktok: { visible: true, x: 820, y: 36, w: 120, h: 120, color: '#FFFFFF', image: '' },
    brandText: { text: 'Update World Anime', fontFamily: 'Inter', fontSize: 26, fontWeight: 600, color: '#FFFFFF', letterSpacing: 0, visible: true },
    dateText: { fontFamily: 'Poppins', fontSize: 58, fontWeight: 700, color: '#FFFFFF', x: 540, y: 168, align: 'center', letterSpacing: 1, visible: true },
    happyBirthdayText: { text: 'HAPPY BIRTHDAY!!', fontFamily: 'Poppins', fontSize: 64, fontWeight: 800, color: '#FFFFFF', x: 540, y: 252, align: 'center', letterSpacing: 2, visible: true },
    photo: { x: 240, y: 364, w: 600, h: 606, fit: 'cover', borderColor: '#FFFFFF', borderWidth: 3, radius: 24, frameOffset: 18 },
    nameText: { fontFamily: 'Poppins', fontSize: 80, fontWeight: 700, color: '#FFFFFF', x: 540, y: 1092, align: 'center', letterSpacing: 1, visible: true },
    cvText: { label: 'CV :', fontFamily: 'Poppins', fontSize: 44, fontWeight: 700, color: '#FFFFFF', x: 540, y: 1196, align: 'center', letterSpacing: 1, visible: true },
    animeText: { label: 'Anime :', fontFamily: 'Inter', fontSize: 40, fontWeight: 600, color: '#FFFFFF', x: 62, y: 1262, align: 'left', letterSpacing: 0, visible: true },
    section2: { y: 1068, bgFrom: '#2E6E96', bgTo: '#A99B83', opacity: 0.96, dividerColor: '#EAF6EE', dividerWidth: 3, gradientDistance: 100 }
  };
}

function cloneDesign(design) {
  return JSON.parse(JSON.stringify(design));
}

function mergeDesign(saved) {
  // Element geometry/positions are fixed to the reference layout; only the
  // editable parts (background effect, logo images, photo fit/border, info
  // text styles, and section-2 colors) are taken from the saved template.
  const base = defaultPosterDesign();
  if (!saved || typeof saved !== 'object') return base;
  const pick = (obj, keys) => {
    const out = {};
    for (const k of keys) if (obj && obj[k] !== undefined) out[k] = obj[k];
    return out;
  };
  return {
    ...base,
    layout: saved.layout === 'seiyuu-roles' ? 'seiyuu-roles' : 'character',
    background: {
      ...base.background,
      ...pick(saved.background, ['blur', 'brightness', 'overlay', 'image'])
    },
    logoUwa: { ...base.logoUwa, ...pick(saved.logoUwa, ['image']) },
    logoTiktok: { ...base.logoTiktok, ...pick(saved.logoTiktok, ['image', 'color']) },
    photo: { ...base.photo, ...pick(saved.photo, ['fit', 'borderColor']) },
    nameText: { ...base.nameText, ...pick(saved.nameText, ['fontSize', 'color', 'x', 'y']) },
    cvText: { ...base.cvText, ...pick(saved.cvText, ['label', 'fontSize', 'color', 'x', 'y']) },
    animeText: { ...base.animeText, ...pick(saved.animeText, ['label', 'fontSize', 'color', 'x', 'y']) },
    section2: {
      ...base.section2,
      ...pick(saved.section2, ['bgFrom', 'bgTo', 'dividerColor', 'dividerWidth', 'opacity', 'gradientDistance'])
    }
  };
}

function getDesignValue(path) {
  return String(path).split('.').reduce((acc, key) => (acc && typeof acc === 'object' ? acc[key] : undefined), state.draftDesign);
}

function setDesignValue(path, value) {
  const parts = String(path).split('.');
  let target = state.draftDesign;
  for (let i = 0; i < parts.length - 1; i++) {
    if (!target[parts[i]] || typeof target[parts[i]] !== 'object') target[parts[i]] = {};
    target = target[parts[i]];
  }
  target[parts[parts.length - 1]] = value;
}

function fillDesignInputs() {
  document.querySelectorAll('[data-design]').forEach((input) => {
    const value = getDesignValue(input.getAttribute('data-design'));
    if (input.type === 'checkbox') input.checked = Boolean(value);
    else if (value !== undefined && value !== null) input.value = String(value);
  });
  updatePositionDisplays();
}

function bindDesignInputs() {
  document.querySelectorAll('[data-design]').forEach((input) => {
    const path = input.getAttribute('data-design');
    const handler = () => {
      let value;
      if (input.type === 'checkbox') value = input.checked;
      else if (input.type === 'number' || input.type === 'range' || path.endsWith('fontWeight')) {
        value = Number(input.value);
        // Clamp to the input's allowed range so oversized values can never
        // break the poster layout.
        const min = Number(input.min);
        const max = Number(input.max);
        if (Number.isFinite(min) && value < min) value = min;
        if (Number.isFinite(max) && value > max) value = max;
        if (String(value) !== input.value) input.value = String(value);
      }
      else value = input.value;
      setDesignValue(path, value);
      applyPreview();
    };
    input.addEventListener('input', handler);
    input.addEventListener('change', handler);
  });
}

// Per-pixel position nudging for the detail texts (name / CV / anime).
function updatePositionDisplays() {
  if (!state.draftDesign) return;
  document.querySelectorAll('[data-pos-display]').forEach((el) => {
    const section = el.getAttribute('data-pos-display');
    const cfg = state.draftDesign[section] || {};
    el.textContent = `${Math.round(Number(cfg.x) || 0)}, ${Math.round(Number(cfg.y) || 0)}`;
  });
}

function nudgeDesign(section, dx, dy) {
  if (!state.draftDesign || !state.draftDesign[section]) return;
  const cfg = state.draftDesign[section];
  const clamp = (v, max) => Math.min(max, Math.max(0, Math.round(Number(v) || 0)));
  setDesignValue(`${section}.x`, clamp((Number(cfg.x) || 0) + dx, 1080));
  setDesignValue(`${section}.y`, clamp((Number(cfg.y) || 0) + dy, 1350));
  updatePositionDisplays();
  applyPreview();
}

function bindNudgeInputs() {
  document.querySelectorAll('[data-nudge]').forEach((btn) => {
    const section = btn.getAttribute('data-section');
    const dx = Number(btn.getAttribute('data-dx')) || 0;
    const dy = Number(btn.getAttribute('data-dy')) || 0;
    let holdTimer = null;
    let repeatTimer = null;
    const stop = () => {
      if (holdTimer) { clearTimeout(holdTimer); holdTimer = null; }
      if (repeatTimer) { clearInterval(repeatTimer); repeatTimer = null; }
    };
    btn.addEventListener('click', () => nudgeDesign(section, dx, dy));
    // Press-and-hold keeps nudging 1px at a time for larger adjustments.
    btn.addEventListener('pointerdown', () => {
      stop();
      holdTimer = setTimeout(() => {
        repeatTimer = setInterval(() => nudgeDesign(section, dx, dy), 50);
      }, 400);
    });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach((evt) => btn.addEventListener(evt, stop));
  });
}

function $(id){ return document.getElementById(id); }
function esc(s=''){ return String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;'); }

function getList(tab){ return state.lists[tab] || []; }

async function posterApiRequest(path, { method = 'GET', body } = {}) {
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

function adaptPosterTemplate(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name || '',
    category: row.category || '',
    config: row.config || {},
    backgroundUrl: row.background_url || '',
    brandLogoUrl: row.brand_logo_url || '',
    isDefault: Boolean(row.is_default),
    isActive: row.is_active == null ? true : Boolean(row.is_active),
    updatedAt: row.updated_at || ''
  };
}

async function loadTemplates(tab) {
  const json = await posterApiRequest(`/api/poster-templates?category=${encodeURIComponent(tab)}&limit=200`);
  const rows = Array.isArray(json.data) ? json.data : [];
  state.lists[tab] = rows.map(adaptPosterTemplate).filter(Boolean);
  return state.lists[tab];
}

function redirectToLogin() {
  const base = document.body.dataset.base || '.';
  window.location.replace(`${base}/pages/admin/login.html`);
}

function currentTemplate(){
  const list = getList(state.tab);
  return list.find(x=>String(x.id)===String(state.selectedId)) || list.find(x=>x.isDefault) || list[0] || null;
}

function renderTabsActiveLabel(){
  const t = currentTemplate();
  $('active-template-label').textContent = t ? t.name : 'No template';
}

function renderSavedTemplates(){
  const wrap = $('saved-templates-list');
  if (!wrap) return;
  const list = getList(state.tab);
  const count = $('saved-templates-count');
  if (count) count.textContent = `${list.length} template`;
  const subtitle = $('saved-templates-subtitle');
  if (subtitle) subtitle.textContent = state.tab === 'seiyuu' ? 'Poster Seiyuu yang tersimpan.' : 'Poster Character yang tersimpan.';
  if (!list.length) {
    wrap.innerHTML = '<p class="text-muted">Belum ada template tersimpan untuk kategori ini. Ubah pengaturan lalu klik Save Template untuk membuat yang baru.</p>';
    return;
  }
  const loaded = currentTemplate();
  const activeId = loaded ? String(loaded.id) : '';
  wrap.innerHTML = list.map((t) => {
    const selected = String(t.id) === activeId;
    const updated = t.updatedAt ? new Date(t.updatedAt).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }) : '-';
    return `<div class="saved-template-item${selected ? ' is-selected' : ''}">
      <div class="saved-template-head">
        <span class="saved-template-name">${esc(t.name || 'Tanpa nama')}</span>
        ${t.isDefault ? '<span class="badge badge-primary">Default</span>' : ''}
      </div>
      <p class="saved-template-meta">Terakhir diubah: ${esc(updated)}</p>
      <div class="saved-template-actions">
        <button type="button" class="btn btn-primary" data-load-template="${t.id}"${selected ? ' disabled' : ''}>${selected ? 'Sedang Dimuat' : 'Muat'}</button>
        <button type="button" class="btn btn-ghost" data-rename-template="${t.id}">Rename</button>
        <button type="button" class="btn btn-ghost" data-default-template="${t.id}"${t.isDefault ? ' disabled' : ''}>${t.isDefault ? 'Default Aktif' : 'Jadikan Default'}</button>
        <button type="button" class="btn btn-ghost" data-delete-template="${t.id}">Hapus</button>
      </div>
    </div>`;
  }).join('');
}

function loadTemplateToForm(t){
  if (!t) return;
  state.selectedId = t.id;
  state.backgroundUrl = t.backgroundUrl || '';
  state.logoUrl = t.brandLogoUrl || '';
  state.pendingBackgroundKey = null;
  state.pendingLogoKey = null;
  state.pendingTiktokKey = null;
  state.draftDesign = mergeDesign(t.config?.design);
  fillDesignInputs();
  renderTabsActiveLabel();
  renderSavedTemplates();
  applyPreview();
}

let posterPreviewSeq = 0;

// The editor preview is rendered with the exact same canvas renderer used by
// Generate Birthday, so the design shown here always matches the generated poster.
async function applyPreview(){
  const canvas = $('poster-canvas');
  if (!canvas) return;
  $('poster-size-label').textContent = '1080 x 1350 px';

  const design = cloneDesign(state.draftDesign || defaultPosterDesign());
  design.background.image = state.backgroundUrl || '';
  design.logoUwa.image = state.logoUrl || '../../assets/images/logo.svg';

  const isSeiyuu = state.tab === 'seiyuu';
  // The Seiyuu tab always previews (and saves) the notable-roles layout.
  if (isSeiyuu) design.layout = 'seiyuu-roles';
  const previewRoleCount = Math.max(0, Math.min(16, Number($('preview-roles-count')?.value) || 0));
  const previewRoles = Array.from({ length: previewRoleCount }, (_, i) => ({
    name: `Character ${i + 1}`,
    anime_name: `Anime ${i + 1}`,
    photo_url: '../../assets/images/characters/placeholder-person.svg'
  }));
  const data = isSeiyuu
    ? { name: 'Nama Seiyuu', birthday: 'January 1', seiyuu_name: 'Nama Seiyuu', notable_roles: 'Nama Karakter (Judul Anime)', anime_name: 'Judul Anime', roles: previewRoles }
    : { name: 'Nama Karakter', birthday: '01 Januari', seiyuu_name: 'Nama Seiyuu', notable_roles: '', anime_name: 'Judul Anime' };

  const seq = ++posterPreviewSeq;
  try {
    await ensureFonts();
    if (seq !== posterPreviewSeq) return;
    await renderToCanvas(canvas, { design }, {
      data,
      photoUrl: isSeiyuu
        ? '../../assets/images/seiyuu/placeholder-person.svg'
        : '../../assets/images/characters/placeholder-person.svg',
      brandLogoUrl: state.logoUrl || '../../assets/images/logo.svg',
      backgroundUrl: state.backgroundUrl || '',
      dpr: 2
    });
  } catch (e) {
    console.error('Poster preview render failed:', e);
  }
}

function setFeedback(msg, type='', opts = {}){
  const el = $('poster-feedback');
  if (el) {
    el.textContent = msg;
    el.className = `form-feedback ${type}`.trim();
  }
  // Mirror the message into the prominent status banner under the page
  // header so save/default confirmations are visible where the buttons are.
  const status = $('poster-status');
  if (status) {
    status.textContent = msg;
    status.className = `poster-status ${type}`.trim();
    status.hidden = !msg;
    if (msg && opts.scroll) status.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
}

function collectConfig(){
  const design = cloneDesign(state.draftDesign || defaultPosterDesign());
  design.background.image = state.backgroundUrl || '';
  design.logoUwa.image = state.logoUrl || '../../assets/images/logo.svg';
  design.layout = state.tab === 'seiyuu' ? 'seiyuu-roles' : 'character';
  return {
    dimensions: '1080 x 1350',
    shape: 'Portrait 4:5',
    portraitPosition: 'Center',
    textColor: 'Emerald Light',
    typography: 'Poppins Bold',
    decorations: 'Soft Glow',
    background: state.backgroundUrl ? 'Custom Background' : 'Forest Gradient',
    brandLogo: 'Bottom Right',
    design
  };
}

async function saveTemplate(){
  const list = getList(state.tab);
  const existing = state.selectedId
    ? list.find(x => String(x.id) === String(state.selectedId))
    : null;
  // Category follows the active tab on create and the template's own
  // category on edit; it is never chosen through the form.
  const category = existing ? existing.category : state.tab;
  const payload = {
    name: existing ? existing.name : 'Custom Template',
    category,
    config_json: collectConfig(),
    background_url: state.backgroundUrl || null,
    brand_logo_url: state.logoUrl || '../../assets/images/logo.svg',
    is_default: existing ? existing.isDefault : false,
    is_active: existing ? existing.isActive : true
  };

  const saveBtn = $('btn-save-template');
  if (saveBtn) saveBtn.disabled = true;
  try {
    let savedId = state.selectedId;
    if (existing) {
      await posterApiRequest(`/api/poster-templates/${encodeURIComponent(existing.id)}`, { method: 'PUT', body: payload });
    } else {
      const json = await posterApiRequest('/api/poster-templates', { method: 'POST', body: payload });
      savedId = json.data?.id ?? null;
    }
    await loadTemplates(category).catch(() => {});
    state.pendingBackgroundKey = null;
    state.pendingLogoKey = null;
    state.pendingTiktokKey = null;
    state.selectedId = savedId;
    const saved = getList(category).find(x => String(x.id) === String(savedId));
    if (saved) loadTemplateToForm(saved);
    else { renderTabsActiveLabel(); renderSavedTemplates(); }
    setFeedback(`Template "${payload.name}" berhasil disimpan.`, 'is-success', { scroll: true });
  } catch (err) {
    // Compensate only objects uploaded during this form session.
    for (const pendingKey of [state.pendingBackgroundKey, state.pendingLogoKey, state.pendingTiktokKey]) {
      if (pendingKey) {
        try { await deleteImage(pendingKey); } catch (_) {}
      }
    }
    state.pendingBackgroundKey = null;
    state.pendingLogoKey = null;
    state.pendingTiktokKey = null;
    if (err && err.status === 401) { redirectToLogin(); return; }
    setFeedback((err && err.message) || 'Gagal menyimpan template poster.', 'is-error', { scroll: true });
  } finally {
    if (saveBtn) saveBtn.disabled = false;
  }
}

async function setDefaultTemplate(templateId){
  const targetId = templateId ?? state.selectedId;
  if (!targetId) { setFeedback('Pilih template tersimpan dulu sebelum menjadikannya default.', 'is-error', { scroll: true }); return; }
  const current = getList(state.tab).find(x => String(x.id) === String(targetId));
  const templateName = current ? current.name : 'Template';
  const categoryLabel = state.tab === 'seiyuu' ? 'Seiyuu' : 'Character';
  try {
    await posterApiRequest(`/api/poster-templates/${encodeURIComponent(targetId)}`, { method: 'PUT', body: { is_default: true } });
  } catch (err) {
    if (err && err.status === 401) { redirectToLogin(); return; }
    setFeedback((err && err.message) || 'Gagal memperbarui template default.', 'is-error', { scroll: true });
    return;
  }
  await loadTemplates(state.tab).catch(() => {});
  renderTabsActiveLabel();
  renderSavedTemplates();
  setFeedback(`Template "${templateName}" sekarang menjadi default untuk ${categoryLabel}.`, 'is-success', { scroll: true });
}

async function renameTemplate(templateId){
  const t = getList(state.tab).find(x => String(x.id) === String(templateId));
  if (!t) return;
  const input = window.prompt(`Nama baru untuk template "${t.name}":`, t.name);
  if (input === null) return;
  const newName = input.trim();
  if (!newName) {
    setFeedback('Nama template tidak boleh kosong.', 'is-error', { scroll: true });
    return;
  }
  if (newName === t.name) return;
  try {
    await posterApiRequest(`/api/poster-templates/${encodeURIComponent(t.id)}`, { method: 'PUT', body: { name: newName } });
  } catch (err) {
    if (err && err.status === 401) { redirectToLogin(); return; }
    setFeedback((err && err.message) || 'Gagal mengubah nama template.', 'is-error', { scroll: true });
    return;
  }
  await loadTemplates(state.tab).catch(() => {});
  renderTabsActiveLabel();
  renderSavedTemplates();
  setFeedback(`Nama template berhasil diubah menjadi "${newName}".`, 'is-success', { scroll: true });
}

async function deleteTemplate(templateId){
  const targetId = templateId ?? state.selectedId;
  if (!targetId) { setFeedback('Pilih template tersimpan dulu sebelum menghapus.', 'is-error'); return; }
  const t = getList(state.tab).find(x => String(x.id) === String(targetId));
  if (!t) return;
  if (!window.confirm(`Hapus template "${t.name}"?`)) return;
  try {
    await posterApiRequest(`/api/poster-templates/${encodeURIComponent(t.id)}`, { method: 'DELETE' });
  } catch (err) {
    if (err && err.status === 401) { redirectToLogin(); return; }
    setFeedback((err && err.message) || 'Gagal menghapus template poster.', 'is-error');
    return;
  }
  const wasLoaded = String(state.selectedId) === String(t.id);
  await loadTemplates(state.tab).catch(() => {});
  if (wasLoaded) {
    state.selectedId = null;
    state.backgroundUrl = '';
    state.logoUrl = '';
    state.pendingBackgroundKey = null;
    state.pendingLogoKey = null;
    const next = currentTemplate();
    if (next) loadTemplateToForm(next);
    else { renderTabsActiveLabel(); renderSavedTemplates(); applyPreview(); }
  } else {
    renderSavedTemplates();
  }
  setFeedback(`Template "${t.name}" berhasil dihapus.`, 'is-success', { scroll: true });
}

async function loadCurrentTab() {
  state.loading = true;
  state.error = false;
  const label = $('active-template-label');
  if (label) label.textContent = 'Loading…';
  try {
    await loadTemplates(state.tab);
  } catch (err) {
    if (err && err.status === 401) { redirectToLogin(); return false; }
    state.error = true;
    setFeedback((err && err.message) || 'Gagal memuat template poster.', 'is-error');
  } finally {
    state.loading = false;
  }
  const list = getList(state.tab);
  const t = list.find(x=>x.isDefault) || list[0];
  if (t && !state.error) loadTemplateToForm(t);
  else {
    state.selectedId = null;
    state.backgroundUrl = '';
    state.logoUrl = '';
    state.pendingBackgroundKey = null;
    state.pendingLogoKey = null;
    state.pendingTiktokKey = null;
    state.draftDesign = defaultPosterDesign();
    fillDesignInputs();
    renderTabsActiveLabel();
    renderSavedTemplates();
    applyPreview();
  }
  return true;
}

// Show only the controls that apply to the active tab's layout:
// the Seiyuu notable-roles layout does not use the CV/Anime detail
// texts, the section-2 band, or the photo frame color.
function applyTabControlVisibility(){
  const seiyuu = state.tab === 'seiyuu';
  document.querySelectorAll('.ctl-character-only').forEach((el) => { el.hidden = seiyuu; });
  document.querySelectorAll('.ctl-seiyuu-only').forEach((el) => { el.hidden = !seiyuu; });
}

function wire(){
  applyTabControlVisibility();
  document.querySelectorAll('#poster-tabs [data-tab]').forEach(btn => btn.addEventListener('click', async () => {
    state.tab = btn.getAttribute('data-tab');
    state.selectedId = null;
    document.querySelectorAll('#poster-tabs [data-tab]').forEach(b=>b.classList.toggle('is-active', b===btn));
    setFeedback('', '');
    applyTabControlVisibility();
    await loadCurrentTab();
  }));

  $('btn-save-template').addEventListener('click', saveTemplate);
  $('btn-set-default').addEventListener('click', () => setDefaultTemplate());
  $('btn-delete-template')?.addEventListener('click', () => deleteTemplate());

  $('saved-templates-list')?.addEventListener('click', async (e) => {
    const loadBtn = e.target.closest('[data-load-template]');
    const renameBtn = e.target.closest('[data-rename-template]');
    const defaultBtn = e.target.closest('[data-default-template]');
    const deleteBtn = e.target.closest('[data-delete-template]');
    if (loadBtn) {
      const t = getList(state.tab).find(x => String(x.id) === String(loadBtn.getAttribute('data-load-template')));
      if (t) loadTemplateToForm(t);
    } else if (renameBtn) {
      await renameTemplate(renameBtn.getAttribute('data-rename-template'));
    } else if (defaultBtn) {
      await setDefaultTemplate(defaultBtn.getAttribute('data-default-template'));
    } else if (deleteBtn) {
      await deleteTemplate(deleteBtn.getAttribute('data-delete-template'));
    }
  });

  // Asset uploads: Background and Brand Logo go to Cloudflare R2 right away;
  // the returned CDN URL is previewed immediately and persisted on Save.
  const backgroundInput = $('poster-background-file');
  const logoInput = $('poster-logo-file');

  $('asset-background').addEventListener('click', () => backgroundInput?.click());
  $('asset-logo').addEventListener('click', () => logoInput?.click());

  backgroundInput?.addEventListener('change', async () => {
    const file = backgroundInput.files && backgroundInput.files[0];
    backgroundInput.value = '';
    if (!file) return;
    const invalid = validateImageFileClient(file);
    if (invalid) { setFeedback(invalid, 'is-error'); return; }
    try {
      const uploaded = await uploadImage(file, 'poster-background');
      const previousPendingKey = state.pendingBackgroundKey;
      state.backgroundUrl = uploaded.url;
      state.pendingBackgroundKey = uploaded.key;
      if (previousPendingKey && previousPendingKey !== uploaded.key) {
        try { await deleteImage(previousPendingKey); } catch (_) {}
      }
      $('asset-hint').textContent = 'Background kustom dipilih dan diunggah ke Cloudflare R2.';
      applyPreview();
      setFeedback('Background berhasil diunggah.', 'is-success');
    } catch (err) {
      if (err && err.status === 401) { redirectToLogin(); return; }
      setFeedback((err && err.message) || 'Gagal mengunggah background.', 'is-error');
    }
  });

  logoInput?.addEventListener('change', async () => {
    const file = logoInput.files && logoInput.files[0];
    logoInput.value = '';
    if (!file) return;
    const invalid = validateImageFileClient(file);
    if (invalid) { setFeedback(invalid, 'is-error'); return; }
    try {
      const uploaded = await uploadImage(file, 'brand-logo');
      const previousPendingKey = state.pendingLogoKey;
      state.logoUrl = uploaded.url;
      state.pendingLogoKey = uploaded.key;
      if (previousPendingKey && previousPendingKey !== uploaded.key) {
        try { await deleteImage(previousPendingKey); } catch (_) {}
      }
      $('asset-hint').textContent = 'Brand logo kustom dipilih dan diunggah ke Cloudflare R2.';
      applyPreview();
      setFeedback('Brand logo berhasil diunggah.', 'is-success');
    } catch (err) {
      if (err && err.status === 401) { redirectToLogin(); return; }
      setFeedback((err && err.message) || 'Gagal mengunggah brand logo.', 'is-error');
    }
  });
  const tiktokInput = $('poster-tiktok-file');
  $('asset-tiktok')?.addEventListener('click', () => tiktokInput?.click());
  tiktokInput?.addEventListener('change', async () => {
    const file = tiktokInput.files && tiktokInput.files[0];
    tiktokInput.value = '';
    if (!file) return;
    const invalid = validateImageFileClient(file);
    if (invalid) { setFeedback(invalid, 'is-error'); return; }
    try {
      const uploaded = await uploadImage(file, 'brand-logo');
      const previousPendingKey = state.pendingTiktokKey;
      if (!state.draftDesign) state.draftDesign = defaultPosterDesign();
      state.draftDesign.logoTiktok.image = uploaded.url;
      state.pendingTiktokKey = uploaded.key;
      if (previousPendingKey && previousPendingKey !== uploaded.key) {
        try { await deleteImage(previousPendingKey); } catch (_) {}
      }
      fillDesignInputs();
      $('asset-hint').textContent = 'Logo TikTok berhasil diunggah ke Cloudflare R2.';
      applyPreview();
      setFeedback('Logo TikTok berhasil diunggah.', 'is-success');
    } catch (err) {
      if (err && err.status === 401) { redirectToLogin(); return; }
      setFeedback((err && err.message) || 'Gagal mengunggah logo TikTok.', 'is-error');
    }
  });

  bindDesignInputs();
  bindNudgeInputs();
  $('preview-roles-count')?.addEventListener('change', applyPreview);
}

async function init(){
  const session = await requireAdminAuth();
  if (!session) return;
  renderAdminSidebar('admin-poster');
  renderAdminTopbar({ showSearch: false });
  initShell();
  wire();
  await loadCurrentTab();
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
