import { renderAdminSidebar } from '../components/sidebar-admin.js';
import { renderAdminTopbar } from '../components/topbar-admin.js';
import { initShell } from '../app.js';
import { requireAdminAuth } from '../utils/auth.js';
import { getStore, pushActivity } from '../data/store.js';
import { CHARACTERS } from '../data/characters.js';
import { SEIYUU } from '../data/seiyuu.js';
import { DEFAULT_TEMPLATES, DEFAULT_POSTER_TEMPLATES } from '../data/templates.js';

const state = { tab: 'character' };
const $ = (id) => document.getElementById(id);

function esc(s=''){ return String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;'); }
function assetPath(p=''){ p=String(p||''); if(p.startsWith('../assets/')) return '../../' + p.slice('../'.length); if(p.startsWith('./assets/')) return '../../' + p.slice('./'.length); return p; }
function getCharacters(){ return getStore('characters', CHARACTERS); }
function getSeiyuu(){ return getStore('seiyuu', SEIYUU); }
function getCaptionTemplates(tab){ return getStore(`caption_templates_${tab}`, DEFAULT_TEMPLATES[tab] || []); }
function getPosterTemplates(tab){ return getStore(`poster_templates_${tab}`, DEFAULT_POSTER_TEMPLATES[tab] || []); }

function setFeedback(msg, type=''){ const el=$('generate-feedback'); el.textContent=msg; el.className=`form-feedback ${type}`.trim(); }
function setStatus(text){ $('preview-status-text').textContent = text; }

function populate(){
  const source = $('source-select');
  const caption = $('caption-select');
  const poster = $('poster-select');

  if (state.tab === 'seiyuu') {
    $('source-label').textContent = 'Select Seiyuu from Database';
    $('source-select-label').textContent = 'Seiyuu';
    source.innerHTML = getSeiyuu().map(s => `<option value="${esc(s.id)}">${esc(s.name)} (${esc(s.birthdayLabel || '')})</option>`).join('');
  } else {
    $('source-label').textContent = 'Select Character from Database';
    $('source-select-label').textContent = 'Character';
    source.innerHTML = getCharacters().map(c => `<option value="${esc(c.id)}">${esc(c.name)} — ${esc(c.anime)}</option>`).join('');
  }

  const caps = getCaptionTemplates(state.tab);
  caption.innerHTML = caps.map(t => `<option value="${esc(t.id)}">${esc(t.name)}${t.isDefault ? ' (Default)' : ''}</option>`).join('') || '<option value="">No caption template</option>';
  const capDefault = caps.find(t=>t.isDefault); if (capDefault) caption.value = capDefault.id;

  const pts = getPosterTemplates(state.tab);
  poster.innerHTML = pts.map(t => `<option value="${esc(t.id)}">${esc(t.name)}${t.isDefault ? ' (Default)' : ''}</option>`).join('') || '<option value="">No poster template</option>';
  const ptDefault = pts.find(t=>t.isDefault); if (ptDefault) poster.value = ptDefault.id;
}

function getSelectedSource(){
  const id = $('source-select').value;
  if (state.tab === 'seiyuu') return getSeiyuu().find(x=>x.id===id) || null;
  return getCharacters().find(x=>x.id===id) || null;
}
function getSelectedCaption(){
  const id = $('caption-select').value;
  return getCaptionTemplates(state.tab).find(x=>x.id===id) || null;
}
function getSelectedPoster(){
  const id = $('poster-select').value;
  return getPosterTemplates(state.tab).find(x=>x.id===id) || null;
}

function applyPosterConfig(cfg={}){
  const poster = $('gen-poster');
  poster.dataset.pos = (cfg.portraitPosition === 'Left') ? 'left' : 'center';
  poster.dataset.accent = (cfg.textColor === 'Gold') ? 'gold' : 'emerald';
  const decor = cfg.decorations || 'Soft Glow';
  poster.dataset.style = (decor === 'Minimal Lines' || decor === 'None') ? 'minimal' : 'glow';
  poster.dataset.bg = (cfg.background === 'Dark Solid') ? 'solid' : 'gradient';
  const name = $('gen-name');
  name.style.fontWeight = (cfg.typography === 'Poppins SemiBold') ? '600' : '700';
  if (cfg.textColor === 'Gold') { name.style.color='#FFF6DB'; $('gen-date').style.color='#F2D98A'; }
  else if (cfg.textColor === 'White') { name.style.color='#FFFFFF'; $('gen-date').style.color='#E3EFE8'; }
  else { name.style.color='#F3FAF6'; $('gen-date').style.color='#A9DDB4'; }
}

function buildCaption(source, template){
  if (!template) return '';
  let out = template.body || '';
  if (state.tab === 'seiyuu') {
    out = out.replaceAll('{seiyuu_name}', source?.name || '');
    out = out.replaceAll('{birthday_date}', source?.birthdayLabel || '');
    out = out.replaceAll('{notable_roles}', (source?.roles || []).slice(0,2).join(', '));
  } else {
    out = out.replaceAll('{character_name}', source?.name || '');
    out = out.replaceAll('{anime_title}', source?.anime || '');
    out = out.replaceAll('{birthday_date}', source?.birthdayLabel || '');
  }
  return out;
}

function generate(){
  const source = getSelectedSource();
  const captionTpl = getSelectedCaption();
  const posterTpl = getSelectedPoster();
  if (!source) { setFeedback('Pilih sumber data terlebih dahulu.', 'is-error'); return; }
  if (!captionTpl) { setFeedback('Template caption belum tersedia. Buat dulu di Caption Templates.', 'is-error'); return; }

  // poster config
  if (posterTpl?.config) applyPosterConfig(posterTpl.config);

  // populate poster content
  $('gen-photo').src = source.photo || (state.tab === 'seiyuu' ? '../../assets/images/seiyuu/placeholder-person.svg' : '../../assets/images/characters/placeholder-person.svg');
  $('gen-photo').alt = (source.name || 'Portrait') + ' photo';
  $('gen-name').textContent = source.name || '-';
  $('gen-sub').textContent = state.tab === 'seiyuu' ? 'Voice Actor' : (source.anime || '-');
  $('gen-date').textContent = source.birthdayLabel || '-';

  // caption
  $('gen-caption').value = buildCaption(source, captionTpl);

  setStatus('Ready to export');
  setFeedback('Konten berhasil digenerate (preview lokal).', 'is-success');
  pushActivity(`Birthday content generated for "${source.name}".`);
}

async function copyCaption(){
  const text = $('gen-caption').value.trim();
  if (!text) { setFeedback('Belum ada caption untuk dicopy.', 'is-error'); return; }
  try {
    await navigator.clipboard.writeText(text);
    setFeedback('Caption berhasil dicopy ke clipboard.', 'is-success');
  } catch {
    // fallback
    $('gen-caption').select();
    document.execCommand('copy');
    setFeedback('Caption berhasil dicopy (fallback).', 'is-success');
  }
}

function downloadPoster(){
  // Real, working download (client-side) by rendering the poster preview to canvas.
  const node = $('gen-poster');
  const name = $('gen-name').textContent || 'birthday';
  const sub = $('gen-sub').textContent || '';
  const date = $('gen-date').textContent || '';
  const w = 1080, h = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');

  // background
  const isSolid = node.dataset.bg === 'solid';
  if (isSolid) {
    ctx.fillStyle = '#13271c'; ctx.fillRect(0,0,w,h);
  } else {
    const g = ctx.createLinearGradient(0,0,0,h);
    g.addColorStop(0,'#1a3d2a'); g.addColorStop(0.55,'#102219'); g.addColorStop(1,'#0b1712');
    ctx.fillStyle = g; ctx.fillRect(0,0,w,h);
    const rg = ctx.createRadialGradient(w/2, h*0.28, 40, w/2, h*0.28, 420);
    rg.addColorStop(0,'rgba(76,175,80,0.28)'); rg.addColorStop(1,'rgba(76,175,80,0)');
    ctx.fillStyle = rg; ctx.fillRect(0,0,w,h);
  }

  // text
  ctx.textAlign = 'center';
  ctx.fillStyle = '#BFE6C5';
  ctx.font = '700 28px Inter, Arial, sans-serif';
  ctx.fillText('UPDATE WORLD ANIME', w/2, 120);

  // photo circle
  const cx = w/2, cy = 430, r = 210;
  ctx.save();
  ctx.beginPath(); ctx.arc(cx,cy,r+10,0,Math.PI*2); ctx.closePath();
  const ring = ctx.createLinearGradient(0,cy-r,0,cy+r);
  ring.addColorStop(0,'#7ED286'); ring.addColorStop(1,'#2f7d4b');
  ctx.fillStyle = ring; ctx.fill();
  ctx.beginPath(); ctx.arc(cx,cy,r,0,Math.PI*2); ctx.closePath(); ctx.clip();
  // draw photo
  const img = $('gen-photo');
  try {
    ctx.drawImage(img, cx-r, cy-r, r*2, r*2);
  } catch {
    ctx.fillStyle = '#20392b'; ctx.fillRect(cx-r, cy-r, r*2, r*2);
  }
  ctx.restore();

  // badge
  ctx.fillStyle = 'rgba(76,175,80,0.18)';
  roundRect(ctx, w/2-170, 700, 340, 64, 32); ctx.fill();
  ctx.strokeStyle = 'rgba(76,175,80,0.28)'; ctx.stroke();
  ctx.fillStyle = '#CFF0D3'; ctx.font = '700 24px Inter, Arial, sans-serif';
  ctx.fillText('HAPPY BIRTHDAY', w/2, 742);

  // name/sub/date
  ctx.fillStyle = '#F3FAF6';
  ctx.font = '700 72px Poppins, Arial, sans-serif';
  wrapText(ctx, name, w/2, 860, 900, 84);
  ctx.fillStyle = '#D7E6DD';
  ctx.font = '400 34px Inter, Arial, sans-serif';
  ctx.fillText(sub, w/2, 980);
  ctx.fillStyle = '#A9DDB4';
  ctx.font = '600 30px Inter, Arial, sans-serif';
  ctx.fillText(date, w/2, 1035);

  // footer
  ctx.textAlign = 'left';
  ctx.fillStyle = '#DCEAE2'; ctx.font = '600 24px Inter, Arial, sans-serif';
  ctx.fillText('Update World Anime', 110, 1260);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#8FA79A'; ctx.font = '400 22px Inter, Arial, sans-serif';
  ctx.fillText('updateworldanime.com', w-110, 1260);

  const a = document.createElement('a');
  a.download = `birthday-${name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/(^-|-$)/g,'')}.png`;
  a.href = canvas.toDataURL('image/png');
  a.click();
  setFeedback('Poster PNG berhasil diunduh (hasil render canvas).', 'is-success');
}

function roundRect(ctx, x, y, w, h, r){
  ctx.beginPath();
  ctx.moveTo(x+r, y);
  ctx.arcTo(x+w, y, x+w, y+h, r);
  ctx.arcTo(x+w, y+h, x, y+h, r);
  ctx.arcTo(x, y+h, x, y, r);
  ctx.arcTo(x, y, x+w, y, r);
  ctx.closePath();
}
function wrapText(ctx, text, x, y, maxWidth, lineHeight){
  const words = String(text).split(' ');
  let line = '';
  let lines = [];
  for (let n=0;n<words.length;n++){
    const test = line + words[n] + ' ';
    if (ctx.measureText(test).width > maxWidth && n > 0) { lines.push(line.trim()); line = words[n] + ' '; }
    else line = test;
  }
  lines.push(line.trim());
  lines = lines.slice(0,2);
  lines.forEach((l,i)=>ctx.fillText(l, x, y + i*lineHeight));
}

function wire(){
  document.querySelectorAll('#generate-tabs [data-tab]').forEach(btn => btn.addEventListener('click', () => {
    state.tab = btn.getAttribute('data-tab');
    document.querySelectorAll('#generate-tabs [data-tab]').forEach(b=>b.classList.toggle('is-active', b===btn));
    populate();
    generate();
  }));
  $('btn-generate').addEventListener('click', generate);
  $('btn-regenerate').addEventListener('click', generate);
  $('btn-copy-caption').addEventListener('click', copyCaption);
  $('btn-download-poster').addEventListener('click', downloadPoster);
  $('source-select').addEventListener('change', generate);
  $('caption-select').addEventListener('change', generate);
  $('poster-select').addEventListener('change', generate);
}

function init(){
  const session = requireAdminAuth();
  if (!session) return;
  renderAdminSidebar('admin-generate');
  renderAdminTopbar({ showSearch: false });
  initShell();
  wire();
  populate();
  generate();
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();


