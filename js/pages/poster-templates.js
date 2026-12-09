import { renderAdminSidebar } from '../components/sidebar-admin.js';
import { renderAdminTopbar } from '../components/topbar-admin.js';
import { initShell } from '../app.js';
import { requireAdminAuth } from '../utils/auth.js';
import { getStore, setStore, uid, pushActivity } from '../data/store.js';
import { DEFAULT_POSTER_TEMPLATES } from '../data/templates.js';

const state = { tab: 'character', selectedId: null };

function $(id){ return document.getElementById(id); }
function esc(s=''){ return String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;'); }

function key(tab){ return `poster_templates_${tab}`; }
function getList(tab){ return getStore(key(tab), DEFAULT_POSTER_TEMPLATES[tab] || []); }
function saveList(tab, list){ setStore(key(tab), list); }

function currentTemplate(){
  const list = getList(state.tab);
  return list.find(x=>x.id===state.selectedId) || list.find(x=>x.isDefault) || list[0] || null;
}

function renderTabsActiveLabel(){
  const t = currentTemplate();
  $('active-template-label').textContent = t ? t.name : 'No template';
}

function loadTemplateToForm(t){
  if (!t) return;
  state.selectedId = t.id;
  const c = t.config || {};
  $('poster-dimensions').value = c.dimensions || '1080 x 1350';
  $('poster-shape').value = c.shape || 'Portrait 4:5';
  $('poster-position').value = c.portraitPosition || 'Center';
  $('poster-accent').value = c.textColor || 'Emerald Light';
  $('poster-typography').value = c.typography || 'Poppins Bold';
  $('poster-decor').value = c.decorations || 'Soft Glow';
  renderTabsActiveLabel();
  applyPreview();
}

function applyPreview(){
  const accent = $('poster-accent').value;
  const pos = $('poster-position').value;
  const decor = $('poster-decor').value;
  const dims = $('poster-dimensions').value;
  const canvas = $('poster-canvas');
  canvas.dataset.accent = accent === 'Gold' ? 'gold' : 'emerald';
  canvas.dataset.pos = pos === 'Left' ? 'left' : 'center';
  canvas.dataset.style = decor === 'Minimal Lines' ? 'minimal' : (decor === 'None' ? 'minimal' : 'glow');
  // simple background toggle via asset button state
  $('poster-size-label').textContent = dims;

  // text color tweak
  const name = $('poster-preview-name');
  const badge = $('poster-badge');
  const date = $('poster-preview-date');
  if (accent === 'Gold') { name.style.color = '#FFF6DB'; badge.style.color='#F7E3A6'; date.style.color='#F2D98A'; }
  else if (accent === 'White') { name.style.color = '#FFFFFF'; badge.style.color='#F1F8F4'; date.style.color='#E3EFE8'; }
  else { name.style.color = '#F3FAF6'; badge.style.color='#CFF0D3'; date.style.color='#A9DDB4'; }

  name.style.fontWeight = $('poster-typography').value === 'Poppins SemiBold' ? '600' : '700';

  // swap preview content based on tab
  if (state.tab === 'seiyuu') {
    $('poster-preview-photo').src = '../../assets/images/seiyuu/placeholder-person.svg';
    $('poster-preview-name').textContent = 'Kana Hanazawa';
    $('poster-preview-anime').textContent = 'Voice Actor';
    $('poster-preview-date').textContent = 'February 25';
  } else {
    $('poster-preview-photo').src = '../../assets/images/characters/placeholder-person.svg';
    $('poster-preview-name').textContent = 'Megumi Fushiguro';
    $('poster-preview-anime').textContent = 'Jujutsu Kaisen';
    $('poster-preview-date').textContent = 'December 22';
  }
}

function setFeedback(msg, type=''){
  const el = $('poster-feedback');
  el.textContent = msg;
  el.className = `form-feedback ${type}`.trim();
}

function collectConfig(){
  return {
    dimensions: $('poster-dimensions').value,
    shape: $('poster-shape').value,
    portraitPosition: $('poster-position').value,
    textColor: $('poster-accent').value,
    typography: $('poster-typography').value,
    decorations: $('poster-decor').value,
    background: $('poster-canvas').dataset.bg === 'solid' ? 'Dark Solid' : 'Forest Gradient',
    brandLogo: 'Bottom Right'
  };
}

function saveTemplate(){
  const list = getList(state.tab);
  let t = list.find(x=>x.id===state.selectedId);
  if (!t) {
    t = { id: uid('ptpl'), name: 'Custom Template', category: state.tab, isDefault: list.length===0, updatedAt: new Date().toISOString(), config: collectConfig() };
    list.unshift(t);
    state.selectedId = t.id;
  } else {
    t.config = collectConfig();
    t.updatedAt = new Date().toISOString();
  }
  if (!list.some(x=>x.isDefault) && list.length) list[0].isDefault = true;
  saveList(state.tab, list);
  renderTabsActiveLabel();
  pushActivity(`Poster template "${t.name}" was saved.`);
  setFeedback('Template poster berhasil disimpan (localStorage).', 'is-success');
}

function setDefaultTemplate(){
  const list = getList(state.tab);
  if (!list.length) return;
  const id = state.selectedId || list[0].id;
  list.forEach(t => t.isDefault = (t.id === id));
  saveList(state.tab, list);
  const t = list.find(x=>x.id===id);
  renderTabsActiveLabel();
  pushActivity(`Poster template "${t?.name || 'Template'}" set as default.`);
  setFeedback('Template default diperbarui.', 'is-success');
}

function wire(){
  document.querySelectorAll('#poster-tabs [data-tab]').forEach(btn => btn.addEventListener('click', () => {
    state.tab = btn.getAttribute('data-tab');
    document.querySelectorAll('#poster-tabs [data-tab]').forEach(b=>b.classList.toggle('is-active', b===btn));
    const list = getList(state.tab);
    const t = list.find(x=>x.isDefault) || list[0];
    if (t) loadTemplateToForm(t); else { state.selectedId=null; renderTabsActiveLabel(); applyPreview(); }
    setFeedback('', '');
  }));

  ['poster-dimensions','poster-shape','poster-position','poster-accent','poster-typography','poster-decor'].forEach(id => {
    $(id).addEventListener('change', applyPreview);
  });

  $('btn-save-template').addEventListener('click', saveTemplate);
  $('btn-set-default').addEventListener('click', setDefaultTemplate);

  // Asset buttons (simulasi pilihan preset, bukan upload palsu)
  $('asset-background').addEventListener('click', () => {
    const canvas = $('poster-canvas');
    canvas.dataset.bg = canvas.dataset.bg === 'solid' ? 'gradient' : 'solid';
    $('asset-hint').textContent = canvas.dataset.bg === 'solid' ? 'Background preset: Dark Solid (simulasi). Upload file nyata saat backend tersedia.' : 'Background preset: Forest Gradient (simulasi). Upload file nyata saat backend tersedia.';
    applyPreview();
  });
  $('asset-decor').addEventListener('click', () => {
    const decor = $('poster-decor');
    decor.value = decor.value === 'Soft Glow' ? 'Minimal Lines' : (decor.value === 'Minimal Lines' ? 'None' : 'Soft Glow');
    $('asset-hint').textContent = `Dekorasi dipilih: ${decor.value} (simulasi preset).`;
    applyPreview();
  });
  $('asset-logo').addEventListener('click', () => {
    $('asset-hint').textContent = 'Brand logo aktif: Update World Anime (default). Penggantian logo file akan ditambahkan saat backend/upload tersedia.';
    setFeedback('Brand logo default sedang digunakan.', '');
  });
}

function init(){
  const session = requireAdminAuth();
  if (!session) return;
  renderAdminSidebar('admin-poster');
  renderAdminTopbar({ showSearch: false });
  initShell();
  wire();
  const list = getList(state.tab);
  const t = list.find(x=>x.isDefault) || list[0];
  if (t) loadTemplateToForm(t); else applyPreview();
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
