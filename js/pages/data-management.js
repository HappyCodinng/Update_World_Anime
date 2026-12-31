import { renderAdminSidebar } from '../components/sidebar-admin.js';
import { renderAdminTopbar } from '../components/topbar-admin.js';
import { initShell } from '../app.js';
import { requireAdminAuth, API_BASE } from '../utils/auth.js';
import { uploadImage, deleteImage, validateImageFileClient } from '../utils/upload.js';
import { getStore, setStore, uid } from '../data/store.js';
import { ANIME } from '../data/anime.js';
import { CHARACTERS } from '../data/characters.js';
import { SEIYUU } from '../data/seiyuu.js';
import { RECOMMENDATIONS } from '../data/recommendations.js';

const PAGE_SIZE = 6;
const state = {
  tab: 'anime', q: '', page: 1, editingId: null,
  // Anime tab is backed by the MySQL API (not localStorage).
  animeList: [], animeLoaded: false, genreList: [],
  pendingPosterFile: null, pendingPosterPreviewUrl: null,
  // Character tab is backed by the MySQL API (not localStorage).
  characterList: [], seiyuuList: [], recommendationList: [],
  pendingCharacterPhotoFile: null, pendingCharacterPhotoPreviewUrl: null
};

function esc(s=''){ return String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;'); }
function assetPath(p=''){ p=String(p||''); if(p.startsWith('../assets/')) return '../../' + p.slice('../'.length); if(p.startsWith('./assets/')) return '../../' + p.slice('./'.length); return p; }
function val(id){ return document.getElementById(id)?.value?.trim() || ''; }
function setVal(id, v){ const el=document.getElementById(id); if(el) el.value = v ?? ''; }

function seedData(){
  // Anime, Characters, Seiyuu and Recommendations are loaded from the MySQL
  // APIs; they are no longer seeded into localStorage by this page.
}

function getList(tab){
  if (tab === 'anime') return state.animeList;
  if (tab === 'characters') return state.characterList;
  if (tab === 'seiyuu') return state.seiyuuList;
  if (tab === 'recommendations') return state.recommendationList;
  return getStore(tab, []);
}
function saveList(tab, list){
  if (tab === 'anime') { state.animeList = list; return list; }
  if (tab === 'characters') { state.characterList = list; return list; }
  if (tab === 'seiyuu') { state.seiyuuList = list; return list; }
  if (tab === 'recommendations') { state.recommendationList = list; return list; }
  return setStore(tab, list);
}

// Legacy picker/recommendation helpers read anime titles from the API-backed
// list once loaded, falling back to any pre-existing local store contents.
function getAnimeSourceList(){
  return state.animeList.length ? state.animeList : getStore('anime', ANIME);
}

/* ---------- Anime API adapter (MySQL via backend REST) ---------- */

function adaptAnimeFromApi(row) {
  if (!row) return null;
  const scheduleParts = [row.airing_day, row.airing_time].filter(Boolean);
  return {
    id: row.id,
    title: row.title || '',
    titleEn: row.title_en || '',
    studio: row.studio || '',
    genres: (row.genres || []).map(g => (typeof g === 'string' ? g : g.name)),
    type: row.type || 'TV',
    season: row.season || 'Fall',
    year: row.release_year ?? '',
    status: row.status === 'Airing' ? 'Ongoing' : (row.status || 'Ongoing'),
    rating: row.rating != null ? Number(row.rating) : '',
    episode: row.episode_current != null ? `Ep ${row.episode_current}` : '',
    schedule: scheduleParts.join(', '),
    poster: row.poster_url || '',
    synopsis: row.synopsis || ''
  };
}

function parseEpisodeCurrent(text) {
  const m = String(text || '').match(/\d+/);
  return m ? Number(m[0]) : null;
}

function parseSchedule(text) {
  const s = String(text || '').trim();
  if (!s) return { day: null, time: null };
  const m = s.match(/^(.*?)[,\s]+(\d{1,2}:\d{2}(?::\d{2})?)$/);
  if (m) return { day: m[1].trim() || null, time: m[2] };
  return { day: s, time: null };
}

function buildAnimePayload(data, posterUrl) {
  const schedule = parseSchedule(data.schedule);
  return {
    title: data.title,
    title_en: data.titleEn || null,
    studio: data.studio || null,
    genres: data.genres,
    type: data.type || null,
    season: data.season || null,
    release_year: data.year ? Number(data.year) : null,
    status: data.status === 'Ongoing' ? 'Airing' : data.status,
    rating: data.rating === '' || data.rating == null ? null : Number(data.rating),
    episode_current: parseEpisodeCurrent(data.episode),
    airing_day: schedule.day,
    airing_time: schedule.time,
    synopsis: data.synopsis || null,
    poster_url: posterUrl || null
  };
}

async function adminApiRequest(path, { method = 'GET', body } = {}) {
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

async function loadAnimeList() {
  const json = await adminApiRequest('/api/anime?all=1&limit=200');
  const rows = Array.isArray(json.data) ? json.data : [];
  state.animeList = rows.map(adaptAnimeFromApi).filter(Boolean);
  state.animeLoaded = true;
  return state.animeList;
}

async function loadGenreList() {
  const json = await adminApiRequest('/api/genres');
  const rows = Array.isArray(json.data) ? json.data : [];
  state.genreList = rows.map(g => ({ id: g.id, name: g.name || '' })).filter(g => g.name);
  return state.genreList;
}

function redirectToLogin() {
  const base = document.body.dataset.base || '.';
  window.location.replace(`${base}/pages/admin/login.html`);
}

/* ---------- Character API adapter (MySQL via backend REST) ---------- */

const MONTH_NAMES_ID = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];

// Character birthdays are day + month only (no year shown), e.g. "03 Februari".
function formatCharacterBirthday(day, month) {
  const d = Number(day), m = Number(month);
  if (!d || !m || m < 1 || m > 12) return '';
  return `${String(d).padStart(2, '0')} ${MONTH_NAMES_ID[m - 1]}`;
}

function adaptCharacterFromApi(row) {
  if (!row) return null;
  const animeRows = Array.isArray(row.anime) ? row.anime : [];
  const seiyuuArr = Array.isArray(row.seiyuu) ? row.seiyuu : (row.seiyuu ? [row.seiyuu] : []);
  const seiyuuIds = Array.isArray(row.seiyuu_ids)
    ? row.seiyuu_ids.map((n) => parseInt(n, 10)).filter((n) => Number.isInteger(n) && n > 0)
    : (seiyuuArr.length
      ? seiyuuArr.map((s) => parseInt(s && s.id, 10)).filter((n) => Number.isInteger(n) && n > 0)
      : ((row.seiyuu_id ?? '') !== '' ? [parseInt(row.seiyuu_id, 10)].filter((n) => Number.isInteger(n) && n > 0) : []));
  const seiyuuNames = seiyuuArr.map((s) => (s && s.name ? String(s.name) : '')).filter(Boolean);
  const seiyuuLabel = seiyuuNames.join(', ');
  return {
    id: row.id,
    name: row.name || '',
    anime: animeRows.map(a => a.title).join(', '),
    animeIds: animeRows.map(a => a.id),
    seiyuuIds,
    seiyuuId: seiyuuIds[0] ?? (row.seiyuu_id ?? ''), // legacy compat
    seiyuu: seiyuuLabel,
    seiyuuNames,
    birthdayDay: row.birthday_day ?? '',
    birthdayMonth: row.birthday_month ?? '',
    birthdayYear: row.birthday_year ?? null,
    birthdayLabel: formatCharacterBirthday(row.birthday_day, row.birthday_month),
    popularity: row.popularity_level || 'Populer',
    photo: row.photo_url || ''
  };
}

async function loadCharacterList() {
  const json = await adminApiRequest('/api/characters?limit=200');
  const rows = Array.isArray(json.data) ? json.data : [];
  state.characterList = rows.map(adaptCharacterFromApi).filter(Boolean);
  return state.characterList;
}

const MONTH_NAMES_EN = ['January','February','March','April','May','June','July','August','September','October','November','December'];

function adaptSeiyuuFromApi(row) {
  if (!row) return null;
  const characters = (Array.isArray(row.characters) ? row.characters : []).map(c => ({
    id: c.id, name: c.name || '', nameJp: c.name_jp || '',
    popularity: c.popularity_level || '', photo: c.photo_url || ''
  }));
  return {
    id: row.id,
    name: row.name || '',
    nameJp: row.name_jp || '',
    birthdayDay: row.birthday_day ?? '',
    birthdayMonth: row.birthday_month ?? '',
    birthdayYear: row.birthday_year ?? null,
    birthdayLabel: (row.birthday_day && row.birthday_month)
      ? `${MONTH_NAMES_EN[row.birthday_month - 1] || ''} ${row.birthday_day}`.trim()
      : '',
    gender: row.gender || '',
    photo: row.photo_url || '',
    characters,
    characterCount: row.character_count ?? characters.length,
    roles: characters.map(c => c.name)
  };
}

async function loadSeiyuuList() {
  const json = await adminApiRequest('/api/seiyuu?with_characters=1&limit=200');
  const rows = Array.isArray(json.data) ? json.data : [];
  state.seiyuuList = rows.map(adaptSeiyuuFromApi).filter(Boolean);
  return state.seiyuuList;
}

// Syncs the Notable Roles picker to character<->seiyuu relations via the
// many-to-many endpoint (seiyuu_ids). Only characters explicitly
// selected/deselected here are touched; other seiyuu linked to the same
// character are preserved.
async function syncSeiyuuCharacterRoles(seiyuuId, desiredValues, original) {
  const sid = parseInt(seiyuuId, 10);
  if (!Number.isInteger(sid) || sid <= 0) return;

  // Refresh character list for resolution (read-only GET).
  await loadCharacterList().catch(() => {});

  const normalizeText = (raw) => String(raw || '').trim().toLowerCase();
  const normalizeName = (raw) => normalizeText(raw).replace(/\s*\([^)]*\)\s*$/, '').trim();
  const uniqIds = (ids) => [...new Set((ids || []).map((n) => parseInt(n, 10)).filter((n) => Number.isInteger(n) && n > 0))];
  const sameIdSet = (a, b) => {
    const aa = uniqIds(a).sort((x, y) => x - y);
    const bb = uniqIds(b).sort((x, y) => x - y);
    return aa.length === bb.length && aa.every((v, i) => v === bb[i]);
  };

  // Resolve selected roles to character IDs. Prefer stable character ID; fallback to legacy name.
  const desiredIds = new Set();
  const unresolved = [];
  for (const raw of desiredValues || []) {
    const val = String(raw ?? '').trim();
    if (!val) continue;

    // Preferred: stable numeric character ID.
    if (/^\d+$/.test(val)) {
      desiredIds.add(String(parseInt(val, 10)));
      continue;
    }

    // Legacy fallback (old name / "Name (Anime)" value). Try full label first, then unique name-only.
    const fullLabelMatches = state.characterList.filter((c) => {
      const label = `${c.name || ''}${c.anime ? ` (${c.anime})` : ''}`;
      return normalizeText(label) === normalizeText(val);
    });
    if (fullLabelMatches.length === 1) {
      desiredIds.add(String(fullLabelMatches[0].id));
      continue;
    }

    const wantedName = normalizeName(val);
    const nameMatches = wantedName
      ? state.characterList.filter((c) => normalizeName(c.name) === wantedName)
      : [];
    if (nameMatches.length === 1) {
      desiredIds.add(String(nameMatches[0].id));
      continue;
    }

    unresolved.push(val);
  }
  if (unresolved.length > 0) {
    throw new Error(`Sinkronisasi dibatalkan: karakter tidak dapat dicocokkan dengan aman (${unresolved.join(', ')}). Tidak ada relasi yang diubah.`);
  }

  // Source of truth for characters currently linked to this seiyuu: fresh backend detail.
  const seiyuuDetail = await adminApiRequest(`/api/seiyuu/${encodeURIComponent(sid)}`);
  const linkedRows = Array.isArray(seiyuuDetail?.data?.characters) ? seiyuuDetail.data.characters : null;
  if (linkedRows === null) {
    throw new Error('Sinkronisasi dibatalkan: data relasi seiyuu terbaru tidak dapat dibaca. Tidak ada relasi yang diubah.');
  }
  const originallyLinked = new Set(
    linkedRows.map(c => String(c && c.id)).filter(id => /^\d+$/.test(id))
  );

  const affectedIds = [...new Set([...desiredIds, ...originallyLinked])];
  const planned = [];

  // Preflight: one fresh GET per affected character, no PUTs yet.
  for (const id of affectedIds) {
    const detailJson = await adminApiRequest(`/api/characters/${encodeURIComponent(id)}`);
    const row = detailJson && detailJson.data ? detailJson.data : null;
    if (!row) {
      throw new Error(`Sinkronisasi dibatalkan: detail karakter (id ${id}) tidak dapat dibaca. Tidak ada relasi yang diubah.`);
    }
    const current = uniqIds(
      Array.isArray(row.seiyuu_ids)
        ? row.seiyuu_ids
        : (Array.isArray(row.seiyuu) ? row.seiyuu.map(s => s && s.id) : (row.seiyuu_id != null ? [row.seiyuu_id] : []))
    );

    const isDesired = desiredIds.has(String(id));
    const isOriginallyLinked = originallyLinked.has(String(id));
    let next = current;

    if (isDesired && !current.map(Number).includes(sid)) {
      next = uniqIds([...current, sid]); // merge, preserve other seiyuu
    } else if (!isDesired && isOriginallyLinked && current.map(Number).includes(sid)) {
      next = uniqIds(current.filter(x => Number(x) !== sid)); // remove only this seiyuu
    } else {
      continue; // no change needed
    }

    if (sameIdSet(current, next)) continue;
    planned.push({ id: String(id), next });
  }

  // Apply only after all reads/checks succeeded.
  for (const item of planned) {
    await adminApiRequest(`/api/characters/${encodeURIComponent(item.id)}`, {
      method: 'PUT',
      body: { seiyuu_ids: item.next }
    });
    const local = state.characterList.find(c => String(c.id) === String(item.id));
    if (local) {
      local.seiyuuIds = item.next;
      local.seiyuuId = item.next[0] ?? '';
    }
  }

  await loadCharacterList().catch(() => {});
}

function adaptRecommendationFromApi(row) {
  if (!row) return null;
  const anime = row.anime || {};
  const animeSource = state.animeList.find(a => String(a.id) === String(row.anime_id));
  return {
    id: row.id,
    animeId: row.anime_id,
    title: anime.title || animeSource?.title || '',
    genres: animeSource?.genres || [],
    year: anime.release_year ?? animeSource?.year ?? '',
    rating: anime.rating != null ? Number(anime.rating) : '',
    period: row.period_label || (row.start_date && row.end_date ? `${row.start_date} s/d ${row.end_date}` : ''),
    startDate: row.start_date || null,
    endDate: row.end_date || null,
    category: row.category || (row.is_featured ? 'Featured Pick' : 'Pick'),
    featured: Boolean(row.is_featured),
    poster: anime.poster_url || '',
    description: anime.synopsis || ''
  };
}

async function loadRecommendationList() {
  if (!state.animeLoaded) await loadAnimeList().catch(() => {});
  const json = await adminApiRequest('/api/recommendations?all=1&limit=200');
  const rows = Array.isArray(json.data) ? json.data : [];
  state.recommendationList = rows.map(adaptRecommendationFromApi).filter(Boolean);
  return state.recommendationList;
}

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
    search: (a,q) => (a.title||'').toLowerCase().includes(q) || (a.titleEn||'').toLowerCase().includes(q) || (a.genres||[]).join(' ').toLowerCase().includes(q) || (a.status||'').toLowerCase().includes(q),
    row: (a) => `
      <tr>
        <td><img class="table-thumb" src="${esc(assetPath(a.poster || '../../assets/images/posters/placeholder-poster.svg'))}" alt="${esc(a.title)} poster"></td>
        <td class="cell-title">
          <div>${esc(a.title)}</div>
          ${a.titleEn ? `<div class="cell-muted" style="font-size:12px;margin-top:2px;">${esc(a.titleEn)}</div>` : ''}
        </td>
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
      ${field('title','Anime Title','text', item.title || '', "e.g. Judul anime", true)}
      ${field('titleEn','Anime Title (English)','text', item.titleEn || '', 'e.g. Judul anime (English)')}
      ${field('studio','Studio','text', item.studio || '', 'e.g. Nama studio')}
      ${typeField(item.type || 'TV')}
      ${field('season','Season','select', item.season || 'Fall', '', false, ['Winter','Spring','Summer','Fall'])}
      ${field('year','Year','number', item.year || 2026, '2026', true)}
      ${field('status','Status','select', item.status || 'Ongoing', '', false, ['Ongoing','Upcoming','Finished'])}
      ${field('rating','Rating','number', item.rating ?? 8.0, '8.5')}
      ${field('episode','Episode','text', item.episode || '', 'Ep 1')}
      ${field('schedule','Schedule','text', item.schedule || '', 'Fri, 22:00')}
      <div class="form-group full">
        <label class="form-label" for="genres">Genre <span class="req">*</span></label>
        <div class="anime-picker" id="genrePicker" data-genre-picker>
          <input type="hidden" id="genres" value="${esc((item.genres||[]).join('\n'))}">
          <button type="button" class="anime-picker-trigger" aria-haspopup="listbox" aria-expanded="false">
            <span class="anime-picker-label picker-placeholder" id="genrePickerLabel">-- Pilih genre --</span>
            <span class="anime-picker-caret" aria-hidden="true">
              <svg viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg>
            </span>
          </button>
          <div class="anime-picker-panel">
            <div class="anime-picker-search">
              <input class="form-input anime-picker-search-input" type="search" placeholder="Cari genre..." autocomplete="off">
            </div>
            <div class="anime-picker-list" id="genrePickerList" role="listbox" aria-label="Daftar genre"></div>
          </div>
          <div id="genreChips" style="display:flex;gap:6px;flex-wrap:wrap;margin-top:0px;"></div>
        </div>
        <p class="form-hint">Pilih satu atau lebih genre, atau tambahkan genre baru dari pencarian.</p>
      </div>
      <div class="form-group full">
        <label class="form-label" for="posterFile">Poster (Upload Gambar)</label>
        <input class="form-input" id="posterFile" type="file" accept="image/jpeg,image/png,image/webp">
        <img id="posterPreview" class="table-thumb" alt="Poster preview" style="display:${item.poster ? 'block' : 'none'};margin-top:8px;" src="${esc(assetPath(item.poster || ''))}">
        <input type="hidden" id="poster" value="${esc(String(item.poster || ''))}">
        <p class="form-hint" id="posterFileHint">${item.poster ? 'Poster saat ini sudah tersimpan. Pilih file baru jika ingin mengganti.' : 'Pilih file gambar poster (JPG/PNG/WebP).'}</p>
      </div>
      ${textarea('synopsis','Synopsis', item.synopsis || '', 'Short synopsis...', true)}
    `,
    read: () => ({
      title: val('title'),
      titleEn: val('titleEn'),
      studio: val('studio'),
      genres: val('genres').split(/[,\n]+/).map(s=>s.trim().replace(/\s+/g, ' ')).filter(Boolean),
      type: val('type'), season: val('season'), year: Number(val('year')||0),
      status: val('status'),
      rating: Number(val('rating')||0),
      episode: val('episode'), schedule: val('schedule'),
      poster: state.pendingImageDataUrl || val('poster') || '../../assets/images/posters/placeholder-poster.svg',
      synopsis: val('synopsis')
    }),
    validate: (d) => d.title && d.genres.length && d.year && d.status
  },

  characters: {
    label: 'Character',
    storage: 'characters',
    columns: ['Photo', 'Name', 'Anime', 'Seiyuu', 'Birthday', 'Popularity', 'Actions'],
    search: (c,q) => c.name.toLowerCase().includes(q) || c.anime.toLowerCase().includes(q) || (c.seiyuu||'').toLowerCase().includes(q),
    row: (c) => `
      <tr>
        <td><img class="table-thumb" style="width:44px;height:44px;border-radius:999px;object-fit:cover;" src="${esc(assetPath(c.photo || '../../assets/images/characters/placeholder-person.svg'))}" alt="${esc(c.name)} photo"></td>
        <td class="cell-title">${esc(c.name)}</td>
        <td class="cell-muted">${esc(c.anime)}</td>
        <td class="cell-muted">${esc(c.seiyuu || '-')}</td>
        <td>${esc(c.birthdayLabel || monthDayLabel(c.birthday) || '-')}</td>
        <td>${esc(c.popularity || '-')}</td>
        <td class="td-actions"><div class="table-actions">
          <button class="icon-btn" type="button" data-edit="${esc(c.id)}" aria-label="Edit"><svg viewBox="0 0 24 24"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg></button>
          <button class="icon-btn danger" type="button" data-delete="${esc(c.id)}" aria-label="Delete"><svg viewBox="0 0 24 24"><path d="M3 6h18M8 6V4h8v2M7 6l1 14h8l1-14"/></svg></button>
        </div></td>
      </tr>`,
    fields: (item={}) => {
      const initialAnimeIds = Array.isArray(item.animeIds) && item.animeIds.length
        ? item.animeIds
        : (() => { const f = item.anime ? getAnimeSourceList().find(a => a.title === item.anime) : null; return f ? [f.id] : []; })();
      const initialSeiyuuIds = Array.isArray(item.seiyuuIds) ? item.seiyuuIds : [];
      const legacyParts = String(item.birthday || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
      const dayVal = item.birthdayDay ?? (legacyParts ? Number(legacyParts[3]) : '');
      const monthVal = item.birthdayMonth ?? (legacyParts ? Number(legacyParts[2]) : '');
      return `
      ${field('name','Character Name','text', item.name||'', 'e.g. Nama karakter', true)}
      <div class="form-group full">
        <label class="form-label" for="seiyuu">Seiyuu</label>
        <div class="anime-picker" id="characterSeiyuuPicker" data-seiyuu-multi>
          <input type="hidden" id="seiyuu" value="${esc(initialSeiyuuIds.join('\n'))}">
          <button type="button" class="anime-picker-trigger" aria-haspopup="listbox" aria-expanded="false">
            <span class="anime-picker-label picker-placeholder" id="characterSeiyuuLabel">-- Pilih Seiyuu --</span>
            <span class="anime-picker-caret" aria-hidden="true">
              <svg viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg>
            </span>
          </button>
          <div class="anime-picker-panel">
            <div class="anime-picker-search">
              <input class="form-input anime-picker-search-input" type="search" placeholder="Cari seiyuu..." autocomplete="off">
            </div>
            <div class="anime-picker-list" id="characterSeiyuuList" role="listbox" aria-label="Daftar seiyuu"></div>
          </div>
          <div id="characterSeiyuuChips" style="display:flex;gap:6px;flex-wrap:wrap;margin-top:0px;"></div>
        </div>
        <p class="form-hint">Pilih satu atau lebih seiyuu untuk karakter ini (opsional).</p>
      </div>
      <div class="form-group full">
        <label class="form-label" for="anime">Anime <span class="req">*</span></label>
        <div class="anime-picker" id="characterAnimePicker" data-anime-multi>
          <input type="hidden" id="anime" value="${esc(initialAnimeIds.join('\n'))}">
          <button type="button" class="anime-picker-trigger" aria-haspopup="listbox" aria-expanded="false">
            <span class="anime-picker-label picker-placeholder" id="characterAnimeLabel">-- Pilih Anime --</span>
            <span class="anime-picker-caret" aria-hidden="true">
              <svg viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg>
            </span>
          </button>
          <div class="anime-picker-panel">
            <div class="anime-picker-search">
              <input class="form-input anime-picker-search-input" type="search" placeholder="Cari anime..." autocomplete="off">
            </div>
            <div class="anime-picker-list" id="characterAnimeList" role="listbox" aria-label="Daftar anime"></div>
          </div>
          <div id="characterAnimeChips" style="display:flex;gap:6px;flex-wrap:wrap;margin-top:0px;"></div>
        </div>
        <p class="form-hint">Pilih satu atau lebih anime untuk karakter ini.</p>
      </div>
      <div class="form-group full">
        <div style="display:flex;gap:16px;flex-wrap:wrap;">
          <div class="form-group" style="flex:1 1 140px;">
            <label class="form-label" for="birthdayDay">Birthday Day</label>
            <input class="form-input" id="birthdayDay" type="number" min="1" max="31" step="1" value="${esc(String(dayVal ?? ''))}" placeholder="DD">
          </div>
          <div class="form-group" style="flex:1 1 140px;">
            <label class="form-label" for="birthdayMonth">Birthday Month</label>
            <select class="form-select" id="birthdayMonth">
              <option value="">-- Bulan --</option>
              ${MONTH_NAMES_ID.map((label, i) => `<option value="${i + 1}"${Number(monthVal) === i + 1 ? ' selected' : ''}>${label}</option>`).join('')}
            </select>
          </div>
          <div class="form-group" style="flex:1 1 140px;">
            <label class="form-label" for="popularity">Tingkat Kepopuleran</label>
            <select class="form-select" id="popularity">
              ${[...((item.popularity && !['Sangat Populer','Populer','Kurang Tersorot','Tidak Tersorot Sama Sekali'].includes(item.popularity)) ? [item.popularity] : []), 'Sangat Populer','Populer','Kurang Tersorot','Tidak Tersorot Sama Sekali'].map(o => `<option value="${esc(o)}"${String(o) === String(item.popularity || 'Populer') ? ' selected' : ''}>${esc(o)}</option>`).join('')}
            </select>
          </div>
        </div>
      </div>
      <div class="form-group full">
        <label class="form-label" for="photoFile">Foto (Upload Gambar)</label>
        <input class="form-input" id="photoFile" type="file" accept="image/jpeg,image/png,image/webp">
        <img id="photoPreview" class="table-thumb" alt="Foto preview" style="display:${item.photo ? 'block' : 'none'};margin-top:8px;" src="${esc(assetPath(item.photo || ''))}">
        <input type="hidden" id="photo" value="${esc(String(item.photo || ''))}">
        <p class="form-hint" id="photoFileHint">${item.photo ? 'Foto saat ini sudah tersimpan. Pilih file baru jika ingin mengganti.' : 'Pilih file gambar foto karakter (JPG/PNG/WebP).'}</p>
      </div>
    `;
    },
    read: () => {
      const day = parseInt(val('birthdayDay'), 10);
      const month = parseInt(val('birthdayMonth'), 10);
      const animeIds = [...new Set(val('anime').split(/[,\n]+/).map(s => parseInt(s.trim(), 10)).filter(n => Number.isInteger(n) && n > 0))];
      const seiyuuIds = [...new Set(val('seiyuu').split(/[,\n]+/).map(s => parseInt(s.trim(), 10)).filter(n => Number.isInteger(n) && n > 0))];
      return {
        name: val('name'),
        anime: state.animeList.find(a => String(a.id) === String(animeIds[0]))?.title || '',
        animeIds,
        seiyuuIds,
        seiyuu: state.seiyuuList.filter(s => seiyuuIds.includes(Number(s.id))).map(s => s.name).join(', '),
        birthdayDay: Number.isInteger(day) ? day : null,
        birthdayMonth: Number.isInteger(month) ? month : null,
        birthdayLabel: formatCharacterBirthday(day, month),
        popularity: val('popularity') || 'Populer',
        photo: val('photo') || ''
      };
    },
    validate: (d) => {
      if (!d.name || !d.animeIds?.length) return false;
      const { birthdayDay: day, birthdayMonth: month } = d;
      if (!day && !month) return true;
      if (!day || !month) return false;
      if (day < 1 || day > 31 || month < 1 || month > 12) return false;
      const maxDay = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
      return day <= maxDay;
    }
  },

  seiyuu: {
    label: 'Seiyuu',
    storage: 'seiyuu',
    columns: ['Photo', 'Name', 'Japanese Name', 'Birthday', 'Gender', 'Actions'],
    search: (s,q) => s.name.toLowerCase().includes(q) || (s.nameJp||'').includes(q) || (s.roles||[]).join(' ').toLowerCase().includes(q),
    row: (s) => `
      <tr>
        <td><img class="table-thumb" style="width:44px;height:44px;border-radius:12px;object-fit:cover;" src="${esc(assetPath(s.photo || '../../assets/images/seiyuu/placeholder-person.svg'))}" alt="${esc(s.name)} photo"></td>
        <td class="cell-title">
          <div>${esc(s.name)}</div>
          ${s.characterCount ? `<div class="cell-muted" style="font-size:12px;margin-top:2px;">${esc(s.characterCount)} Character</div>` : ''}
        </td>
        <td class="cell-muted">${esc(s.nameJp || '-')}</td>
        <td>${esc(s.birthdayLabel || monthDayLabel(s.birthday) || '-')}</td>
        <td>${esc(s.gender || '-')}</td>
        <td class="td-actions"><div class="table-actions">
          <button class="icon-btn" type="button" data-edit="${esc(s.id)}" aria-label="Edit"><svg viewBox="0 0 24 24"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg></button>
          <button class="icon-btn danger" type="button" data-delete="${esc(s.id)}" aria-label="Delete"><svg viewBox="0 0 24 24"><path d="M3 6h18M8 6V4h8v2M7 6l1 14h8l1-14"/></svg></button>
        </div></td>
      </tr>`,
    fields: (item={}) => {
      const legacyParts = String(item.birthday || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
      const dayVal = item.birthdayDay ?? (legacyParts ? Number(legacyParts[3]) : '');
      const monthVal = item.birthdayMonth ?? (legacyParts ? Number(legacyParts[2]) : '');
      const yearVal = item.birthdayYear ?? (legacyParts ? Number(legacyParts[1]) : '');
      return `
      ${field('name','Seiyuu Name','text', item.name||'', 'e.g. Yuki Kaji', true)}
      ${field('nameJp','Japanese Name','text', item.nameJp||'', 'e.g. 梶 裕貴')}
      <div class="form-group">
        <label class="form-label" for="birthdayDay">Birthday Day</label>
        <input class="form-input" id="birthdayDay" type="number" min="1" max="31" step="1" value="${esc(String(dayVal ?? ''))}" placeholder="DD">
      </div>
      <div class="form-group">
        <label class="form-label" for="birthdayMonth">Birthday Month</label>
        <select class="form-select" id="birthdayMonth">
          <option value="">-- Bulan --</option>
          ${MONTH_NAMES_ID.map((label, i) => `<option value="${i + 1}"${Number(monthVal) === i + 1 ? ' selected' : ''}>${label}</option>`).join('')}
        </select>
      </div>
      ${field('birthdayYear','Birthday Year','number', yearVal ?? '', 'YYYY (opsional)')}
      ${field('gender','Gender','select', item.gender || 'Male', '', false, ['Male','Female'])}
      <div class="form-group full">
        <label class="form-label" for="photoFile">Foto (Upload Gambar)</label>
        <input class="form-input" id="photoFile" type="file" accept="image/jpeg,image/png,image/webp">
        <img id="photoPreview" class="table-thumb" alt="Foto preview" style="display:${item.photo ? 'block' : 'none'};margin-top:8px;" src="${esc(assetPath(item.photo || ''))}">
        <input type="hidden" id="photo" value="${esc(String(item.photo || ''))}">
        <p class="form-hint" id="photoFileHint">${item.photo ? 'Foto saat ini sudah tersimpan. Pilih file baru jika ingin mengganti.' : 'Pilih file gambar foto seiyuu (JPG/PNG/WebP).'}</p>
      </div>
      <div class="form-group full">
        <label class="form-label">Notable Roles</label>
        <div id="roles-picker-list" class="roles-picker-list"></div>
        <button type="button" class="btn btn-secondary btn-sm" id="add-role-btn" style="margin-top:6px;">+ Tambah Role</button>
        <input type="hidden" id="roles" value="${esc(((Array.isArray(item.characters) && item.characters.length)
          ? item.characters.map(c => String(c.id ?? '')).filter(Boolean)
          : (Array.isArray(item.roles) ? item.roles : [])
        ).join('\n'))}">
        <p class="form-hint">Pilih karakter dari data character. Klik "Tambah Role" untuk menambah pilihan lagi.</p>
      </div>
    `;
    },
    read: () => {
      const day = parseInt(val('birthdayDay'), 10);
      const month = parseInt(val('birthdayMonth'), 10);
      const year = parseInt(val('birthdayYear'), 10);
      return {
        name: val('name'), nameJp: val('nameJp'),
        birthdayDay: Number.isInteger(day) ? day : null,
        birthdayMonth: Number.isInteger(month) ? month : null,
        birthdayYear: Number.isInteger(year) && year > 0 ? year : null,
        birthdayLabel: (day && month) ? `${MONTH_NAMES_EN[month - 1] || ''} ${day}`.trim() : '',
        gender: val('gender'),
        photo: val('photo') || '',
        roles: val('roles').split('\n').map(s=>s.trim()).filter(Boolean)
      };
    },
    validate: (d) => {
      if (!d.name) return false;
      const { birthdayDay: day, birthdayMonth: month, birthdayYear: year } = d;
      if (!day && !month && !year) return true;
      if (day && !month) return false;
      if (month && !day) return false;
      if (day && (day < 1 || day > 31)) return false;
      if (month && (month < 1 || month > 12)) return false;
      if (day && month) {
        const maxDay = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
        if (day > maxDay) return false;
      }
      if (year != null && (year < 1 || year > 65535)) return false;
      return true;
    }
  },

  recommendations: {
    label: 'Recommendation',
    storage: 'recommendations',
    columns: ['Poster', 'Title', 'Genre', 'Rating', 'Actions'],
    search: (r,q) => r.title.toLowerCase().includes(q) || (r.genres||[]).join(' ').toLowerCase().includes(q) || (r.category||'').toLowerCase().includes(q),
    row: (r) => `
      <tr>
        <td><img class="table-thumb" src="${esc(assetPath(r.poster || '../../assets/images/posters/placeholder-poster.svg'))}" alt="${esc(r.title)} poster"></td>
        <td class="cell-title">
          <div>${esc(r.title)}</div>
          ${r.period ? `<div class="cell-muted" style="font-size:12px;margin-top:2px;">${esc(r.period)}</div>` : ''}
        </td>
        <td class="cell-muted">${esc((r.genres||[]).join(', '))}</td>
        <td>${esc(String(r.rating || '-'))}</td>
        <td class="td-actions"><div class="table-actions">
          <button class="icon-btn" type="button" data-edit="${esc(r.id)}" aria-label="Edit"><svg viewBox="0 0 24 24"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg></button>
          <button class="icon-btn danger" type="button" data-delete="${esc(r.id)}" aria-label="Delete"><svg viewBox="0 0 24 24"><path d="M3 6h18M8 6V4h8v2M7 6l1 14h8l1-14"/></svg></button>
        </div></td>
      </tr>`,
    fields: (item={}) => {
      const animeList = getAnimeSourceList();
      const selectedAnimeId = item.animeId || (animeList.find(a => a.title === item.title)?.id || '');
      return `
        ${pickerFieldMarkup({
          hiddenId: 'animeId',
          source: 'animeId',
          labelText: 'Pilih Anime',
          required: true,
          placeholder: '-- Pilih Anime --',
          hint: 'Klik untuk memilih anime. Data judul, genre, poster, tahun, dan deskripsi diambil otomatis dari data anime.',
          selectedValue: selectedAnimeId,
          searchPlaceholder: 'Cari anime...',
          full: true
        })}
        ${field('period','Period','text', item.period || '', 'Winter 2026 Pick', true)}
        <div class="form-group">
          <label class="form-label" for="featured">Featured</label>
          <select class="form-select" id="featured">
            <option value="false" ${!item.featured ? 'selected' : ''}>No</option>
            <option value="true" ${item.featured ? 'selected' : ''}>Yes</option>
          </select>
        </div>
      `;
    },
    read: () => {
      const animeId = val('animeId');
      const animeList = getAnimeSourceList();
      const picked = animeList.find(a => String(a.id) === String(animeId));
      return {
        animeId: animeId || '',
        title: picked?.title || '',
        genres: Array.isArray(picked?.genres) ? picked.genres : [],
        year: Number(picked?.year || 0),
        rating: Number(picked?.rating || 0),
        category: (val('featured') === 'true') ? 'Featured Pick' : 'Pick',
        period: val('period').trim(),
        poster: picked?.poster || '',
        description: picked?.synopsis || '',
        featured: val('featured') === 'true'
      };
    },
    validate: (d) => !!d.animeId && !!d.title && !!d.period
  }
};

function getAnimeTypeOptions() {
  const defaults = ['TV', 'Movie', 'OVA', 'ONA', 'Special', 'Music'];
  const fromData = getAnimeSourceList().map(a => (a && a.type ? String(a.type).trim() : '')).filter(Boolean);
  const seen = new Set();
  const out = [];
  for (const t of [...defaults, ...fromData]) {
    const key = t.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(t);
  }
  return out;
}

function typeField(value) {
  const current = String(value || 'TV').trim() || 'TV';
  return `<div class="form-group">
    <label class="form-label" for="typePicker">Type</label>
    <div class="anime-picker" id="typePicker" data-type-picker>
      <input type="hidden" id="type" value="${esc(current)}">
      <button type="button" class="anime-picker-trigger" aria-haspopup="listbox" aria-expanded="false">
        <span class="anime-picker-label" id="typePickerLabel">${esc(current)}</span>
        <span class="anime-picker-caret" aria-hidden="true">
          <svg viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg>
        </span>
      </button>
      <div class="anime-picker-panel">
        <div class="anime-picker-search">
          <input class="form-input anime-picker-search-input" id="typePickerSearch" type="search" placeholder="Cari / ketik type baru..." autocomplete="off">
        </div>
        <div class="anime-picker-list" id="typePickerList" role="listbox" aria-label="Daftar type"></div>
      </div>
    </div>
    <p class="form-hint">Pilih dari daftar, atau ketik type baru lalu klik "Tambahkan".</p>
  </div>`;
}

function field(id,label,type,value,placeholder='',required=false,options=null,full=false){
  const req = required ? ' <span class="req">*</span>' : '';
  const wrapClass = full ? 'form-group full' : 'form-group';
  if (type === 'select') {
    const optionList = options || [];
    // Preserve a previously saved value that is not in the preset list, so
    // editing never silently resets it to the first option.
    const missing = value !== '' && value != null && !optionList.some(o => String(o) === String(value))
      ? [value]
      : [];
    const opts = [...missing, ...optionList].map(o => `<option value="${esc(o)}" ${String(o)===String(value)?'selected':''}>${esc(o)}</option>`).join('');
    return `<div class="${wrapClass}"><label class="form-label" for="${id}">${label}${req}</label><select class="form-select" id="${id}">${opts}</select></div>`;
  }
  const step = type === 'number' ? ' step="0.1"' : '';
  return `<div class="${wrapClass}"><label class="form-label" for="${id}">${label}${req}</label><input class="form-input" id="${id}" type="${type}" value="${esc(String(value ?? ''))}" placeholder="${esc(placeholder)}"${step}></div>`;
}
function textarea(id,label,value,placeholder='',full=false){
  return `<div class="form-group ${full?'full':''}"><label class="form-label" for="${id}">${label}</label><textarea class="form-textarea" id="${id}" placeholder="${esc(placeholder)}">${esc(String(value||''))}</textarea></div>`;
}

function getPickerOptions(source) {
  if (source === 'anime') {
    return getAnimeSourceList().map(a => ({ value: a.title, label: a.title }));
  }
  if (source === 'seiyuu') {
    const sourceList = state.seiyuuList.length ? state.seiyuuList : getStore('seiyuu', SEIYUU);
    return sourceList.map(s => ({ value: s.name, label: s.name }));
  }
  if (source === 'animeId') {
    return getAnimeSourceList().map(a => ({ value: a.id, label: a.title }));
  }
  if (source === 'characterRole') {
    const sourceList = state.characterList.length ? state.characterList : getStore('characters', CHARACTERS);
    return sourceList.map(c => ({
      value: String(c.id),
      label: `${c.name}${c.anime ? ` (${c.anime})` : ''}`
    }));
  }
  return [];
}

function pickerFieldMarkup({ hiddenId, source, labelText, required=false, placeholder='-- Pilih --', hint='', selectedValue='', searchPlaceholder='Cari...', full=false }) {
  const options = getPickerOptions(source);
  const selected = options.find(o => String(o.value) === String(selectedValue));
  const display = selected ? selected.label : (selectedValue || '');
  const labelClass = display ? '' : 'picker-placeholder';
  const displayText = display || placeholder;
  return `
    <div class="form-group ${full ? 'full' : ''}">
      <label class="form-label">${esc(labelText)} ${required ? '<span class="req">*</span>' : ''}</label>
      <div class="anime-picker" data-search-picker="${esc(source)}" data-placeholder="${esc(placeholder)}">
        <input type="hidden" id="${esc(hiddenId)}" value="${esc(selectedValue)}">
        <button type="button" class="anime-picker-trigger" aria-haspopup="listbox" aria-expanded="false">
          <span class="anime-picker-label ${labelClass}">${esc(displayText)}</span>
          <span class="anime-picker-caret" aria-hidden="true">
            <svg viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg>
          </span>
        </button>
        <div class="anime-picker-panel">
          <div class="anime-picker-search">
            <input class="form-input anime-picker-search-input" type="search" placeholder="${esc(searchPlaceholder)}" autocomplete="off">
          </div>
          <div class="anime-picker-list" role="listbox" aria-label="Daftar ${esc(labelText.toLowerCase())}"></div>
        </div>
      </div>
      ${hint ? `<p class="form-hint">${esc(hint)}</p>` : ''}
    </div>
  `;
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

function wireSearchPicker(picker) {
  if (!picker || picker.dataset.wired === 'true') return;
  picker.dataset.wired = 'true';

  const source = picker.getAttribute('data-search-picker') || '';
  const placeholder = picker.getAttribute('data-placeholder') || '-- Pilih --';
  const trigger = picker.querySelector('.anime-picker-trigger');
  const panel = picker.querySelector('.anime-picker-panel');
  const search = picker.querySelector('.anime-picker-search-input');
  const list = picker.querySelector('.anime-picker-list');
  const hidden = picker.querySelector('input[type="hidden"]');
  const label = picker.querySelector('.anime-picker-label');
  if (!trigger || !panel || !search || !list || !hidden || !label) return;

  const options = getPickerOptions(source);
  const currentVal = hidden.value || '';
  if (currentVal && !options.some(o => String(o.value) === String(currentVal))) {
    options.unshift({ value: currentVal, label: `${currentVal} (tersimpan)` });
  }

  const render = (keyword = '') => {
    const q = keyword.toLowerCase().trim();
    const current = hidden.value;
    const filtered = options.filter(o => !q || String(o.label).toLowerCase().includes(q) || String(o.value).toLowerCase().includes(q));
    if (!filtered.length) {
      list.innerHTML = `<div class="anime-picker-empty">Tidak ditemukan.</div>`;
      return;
    }
    list.innerHTML = filtered.map(o => `
      <button type="button" class="anime-picker-option ${String(o.value) === String(current) ? 'is-selected' : ''}" data-pick-value="${esc(o.value)}" role="option" aria-selected="${String(o.value) === String(current) ? 'true' : 'false'}">
        ${esc(o.label)}
      </button>
    `).join('');
  };

  const close = () => {
    picker.classList.remove('is-open');
    trigger.setAttribute('aria-expanded', 'false');
  };
  const open = () => {
    picker.classList.add('is-open');
    trigger.setAttribute('aria-expanded', 'true');
    render(search.value);
    setTimeout(() => search.focus(), 0);
  };
  const setValue = (val) => {
    const picked = options.find(o => String(o.value) === String(val));
    hidden.value = picked ? String(picked.value) : '';
    label.textContent = picked ? picked.label : placeholder;
    label.classList.toggle('picker-placeholder', !picked);
    hidden.dispatchEvent(new Event('change', { bubbles: true }));
    close();
    render(search.value);
  };

  trigger.addEventListener('click', () => {
    if (picker.classList.contains('is-open')) close();
    else open();
  });
  trigger.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'Enter') {
      e.preventDefault();
      if (!picker.classList.contains('is-open')) open();
    }
    if (e.key === 'Escape') close();
  });
  search.addEventListener('input', (e) => render(e.target.value));
  search.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      close();
      trigger.focus();
    }
  });
  list.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-pick-value]');
    if (!btn) return;
    setValue(btn.getAttribute('data-pick-value') || '');
  });

  const onDocPointerDown = (e) => {
    if (!picker.isConnected) {
      document.removeEventListener('pointerdown', onDocPointerDown);
      return;
    }
    if (!picker.contains(e.target)) close();
  };
  document.addEventListener('pointerdown', onDocPointerDown);

  render('');
}

function wireSearchPickers() {
  document.querySelectorAll('[data-search-picker]').forEach(picker => wireSearchPicker(picker));
}

/* Anime genre multi-select: searchable, chips for selected genres, and a
 * "+ Tambahkan ..." option that creates a new genre via POST /api/genres.
 * Removing a chip only changes this anime's selection (the submitted
 * genres array); genre master records are never deleted or renamed here. */
function wireGenrePicker() {
  const picker = document.getElementById('genrePicker');
  if (!picker || picker.dataset.wired === 'true') return;
  picker.dataset.wired = 'true';

  const trigger = picker.querySelector('.anime-picker-trigger');
  const search = picker.querySelector('.anime-picker-search-input');
  const list = document.getElementById('genrePickerList');
  const hidden = document.getElementById('genres');
  const label = document.getElementById('genrePickerLabel');
  const chipsBox = document.getElementById('genreChips');
  if (!trigger || !search || !list || !hidden || !label || !chipsBox) return;

  const normalize = (s) => String(s || '').trim().replace(/\s+/g, ' ');
  const sameName = (a, b) => normalize(a).toLowerCase() === normalize(b).toLowerCase();

  let selected = [];
  for (const raw of hidden.value.split(/[,\n]+/)) {
    const name = normalize(raw);
    if (name && !selected.some((s) => sameName(s, name))) selected.push(name);
  }

  const findGenre = (name) => state.genreList.find((g) => sameName(g.name, name)) || null;

  function sync() {
    hidden.value = selected.join('\n');
    label.textContent = selected.length ? `${selected.length} genre dipilih` : '-- Pilih genre --';
    label.classList.toggle('picker-placeholder', !selected.length);
    chipsBox.style.marginTop = selected.length ? '8px' : '0px';
    chipsBox.innerHTML = selected.map((name) => `
      <span class="badge badge-primary" style="display:inline-flex;gap:6px;align-items:center;">
        ${esc(name)}
        <button type="button" data-remove-genre="${esc(name)}" aria-label="Hapus genre ${esc(name)}" style="background:none;border:none;color:inherit;cursor:pointer;padding:0;line-height:1;">&times;</button>
      </span>`).join('');
  }

  function selectGenre(name) {
    const canonical = findGenre(name)?.name || normalize(name);
    if (canonical && !selected.some((s) => sameName(s, canonical))) selected.push(canonical);
    sync();
  }

  function toggleGenre(name) {
    const idx = selected.findIndex((s) => sameName(s, name));
    if (idx >= 0) selected.splice(idx, 1);
    else selectGenre(name);
    sync();
  }

  function renderList(keyword = '') {
    const q = normalize(keyword);
    const filtered = state.genreList.filter((g) => !q || g.name.toLowerCase().includes(q.toLowerCase()));
    const exactExists = q && (state.genreList.some((g) => sameName(g.name, q)) || selected.some((s) => sameName(s, q)));

    let html = '';
    if (q && !exactExists) {
      html += `<button type="button" class="anime-picker-option" data-create-genre="${esc(q)}">+ Tambahkan "${esc(q)}"</button>`;
    }
    html += filtered.map((g) => {
      const isSelected = selected.some((s) => sameName(s, g.name));
      return `<button type="button" class="anime-picker-option${isSelected ? ' is-selected' : ''}" data-genre-value="${esc(g.name)}" role="option" aria-selected="${isSelected ? 'true' : 'false'}">${esc(g.name)}</button>`;
    }).join('');
    if (!html) html = `<div class="anime-picker-empty">${state.genreList.length ? 'Tidak ditemukan.' : 'Belum ada genre. Ketik nama untuk menambahkan.'}</div>`;
    list.innerHTML = html;
  }

  async function createGenre(name) {
    const normalized = normalize(name);
    if (!normalized) return;
    const existing = findGenre(normalized);
    if (existing) {
      selectGenre(existing.name);
      renderList(search.value);
      return;
    }
    try {
      const json = await adminApiRequest('/api/genres', { method: 'POST', body: { name: normalized } });
      const created = json.data;
      if (created && created.name) {
        state.genreList = [...state.genreList, { id: created.id, name: created.name }]
          .sort((a, b) => a.name.localeCompare(b.name));
        selectGenre(created.name);
      }
    } catch (err) {
      if (err && err.status === 409) {
        // Already exists (possibly created concurrently): reuse that record.
        await loadGenreList().catch(() => {});
        const found = findGenre(normalized);
        if (found) selectGenre(found.name);
      } else if (err && err.status === 401) {
        redirectToLogin();
        return;
      } else {
        window.alert((err && err.message) || 'Gagal menambahkan genre baru.');
        return;
      }
    }
    search.value = '';
    renderList('');
  }

  const close = () => {
    picker.classList.remove('is-open');
    trigger.setAttribute('aria-expanded', 'false');
  };
  const open = () => {
    picker.classList.add('is-open');
    trigger.setAttribute('aria-expanded', 'true');
    renderList(search.value);
    setTimeout(() => search.focus(), 0);
  };

  trigger.addEventListener('click', () => {
    if (picker.classList.contains('is-open')) close();
    else open();
  });
  search.addEventListener('input', (e) => renderList(e.target.value));
  search.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      close();
      trigger.focus();
    }
  });
  list.addEventListener('click', (e) => {
    const createBtn = e.target.closest('[data-create-genre]');
    if (createBtn) {
      createGenre(createBtn.getAttribute('data-create-genre') || '');
      return;
    }
    const optBtn = e.target.closest('[data-genre-value]');
    if (optBtn) {
      toggleGenre(optBtn.getAttribute('data-genre-value') || '');
      renderList(search.value);
    }
  });
  chipsBox.addEventListener('click', (e) => {
    const removeBtn = e.target.closest('[data-remove-genre]');
    if (!removeBtn) return;
    toggleGenre(removeBtn.getAttribute('data-remove-genre') || '');
    renderList(search.value);
  });

  const onDocPointerDown = (e) => {
    if (!picker.isConnected) {
      document.removeEventListener('pointerdown', onDocPointerDown);
      return;
    }
    if (!picker.contains(e.target)) close();
  };
  document.addEventListener('pointerdown', onDocPointerDown);

  sync();
  renderList('');
  if (!state.genreList.length) {
    loadGenreList().then(() => renderList(search.value)).catch(() => {});
  }
}

/* Anime type single-select: searchable list of known types (defaults + types
 * already present in anime records). Typing a name that doesn't exist offers
 * "+ Tambahkan ..." which selects that value; it is persisted to the database
 * when the anime record is saved (anime.type column, no separate types table). */
function wireTypePicker() {
  const picker = document.getElementById('typePicker');
  if (!picker || picker.dataset.wired === 'true') return;
  picker.dataset.wired = 'true';

  const trigger = picker.querySelector('.anime-picker-trigger');
  const search = picker.querySelector('.anime-picker-search-input');
  const list = document.getElementById('typePickerList');
  const hidden = document.getElementById('type');
  const label = document.getElementById('typePickerLabel');
  if (!trigger || !search || !list || !hidden || !label) return;

  const normalize = (s) => String(s || '').trim().replace(/\s+/g, ' ');
  const sameName = (a, b) => normalize(a).toLowerCase() === normalize(b).toLowerCase();

  let options = getAnimeTypeOptions();
  let selected = normalize(hidden.value) || 'TV';

  function sync() {
    hidden.value = selected;
    label.textContent = selected || '-- Pilih type --';
    label.classList.toggle('picker-placeholder', !selected);
  }

  function selectType(name) {
    const n = normalize(name);
    if (!n) return;
    // Prefer canonical casing from known options when it matches.
    const canonical = options.find(o => sameName(o, n)) || n;
    selected = canonical;
    // Remember newly typed types in this session's suggestion list.
    if (!options.some(o => sameName(o, canonical))) options = [...options, canonical];
    sync();
  }

  function renderList(keyword = '') {
    const q = normalize(keyword);
    const filtered = options.filter(o => !q || o.toLowerCase().includes(q.toLowerCase()));
    const exactExists = q && options.some(o => sameName(o, q));

    let html = '';
    if (q && !exactExists) {
      html += `<button type="button" class="anime-picker-option" data-create-type="${esc(q)}">+ Tambahkan "${esc(q)}"</button>`;
    }
    html += filtered.map(o => {
      const isSelected = sameName(o, selected);
      return `<button type="button" class="anime-picker-option${isSelected ? ' is-selected' : ''}" data-type-value="${esc(o)}" role="option" aria-selected="${isSelected ? 'true' : 'false'}">${esc(o)}</button>`;
    }).join('');
    if (!html) html = `<div class="anime-picker-empty">Belum ada type. Ketik nama untuk menambahkan.</div>`;
    list.innerHTML = html;
  }

  const close = () => {
    picker.classList.remove('is-open');
    trigger.setAttribute('aria-expanded', 'false');
  };
  const open = () => {
    options = getAnimeTypeOptions();
    // Keep current selection available even if it came from elsewhere.
    if (selected && !options.some(o => sameName(o, selected))) options = [...options, selected];
    picker.classList.add('is-open');
    trigger.setAttribute('aria-expanded', 'true');
    renderList(search.value);
    setTimeout(() => search.focus(), 0);
  };

  trigger.addEventListener('click', () => {
    if (picker.classList.contains('is-open')) close();
    else open();
  });
  search.addEventListener('input', (e) => renderList(e.target.value));
  search.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      close();
      trigger.focus();
    }
    if (e.key === 'Enter') {
      const q = normalize(search.value);
      if (!q) return;
      e.preventDefault();
      selectType(q);
      search.value = '';
      renderList('');
      close();
      trigger.focus();
    }
  });
  list.addEventListener('click', (e) => {
    const createBtn = e.target.closest('[data-create-type]');
    if (createBtn) {
      selectType(createBtn.getAttribute('data-create-type') || '');
      search.value = '';
      renderList('');
      close();
      trigger.focus();
      return;
    }
    const optBtn = e.target.closest('[data-type-value]');
    if (optBtn) {
      selectType(optBtn.getAttribute('data-type-value') || '');
      search.value = '';
      renderList('');
      close();
      trigger.focus();
    }
  });

  const onDocPointerDown = (e) => {
    if (!picker.isConnected) {
      document.removeEventListener('pointerdown', onDocPointerDown);
      return;
    }
    if (!picker.contains(e.target)) close();
  };
  document.addEventListener('pointerdown', onDocPointerDown);

  // If the hidden value was empty, default to TV.
  if (!selected) selected = 'TV';
  sync();
  renderList('');
}

/* Character -> Anime multi-select: searchable list of anime with chips for
 * the current selection. Selection is stored as newline-joined anime IDs in
 * the hidden #anime input and submitted as the anime_ids array. */
function wireCharacterSeiyuuPicker() {
  const picker = document.getElementById('characterSeiyuuPicker');
  if (!picker || picker.dataset.wired === 'true') return;
  picker.dataset.wired = 'true';

  const trigger = picker.querySelector('.anime-picker-trigger');
  const search = picker.querySelector('.anime-picker-search-input');
  const list = document.getElementById('characterSeiyuuList');
  const hidden = document.getElementById('seiyuu');
  const label = document.getElementById('characterSeiyuuLabel');
  const chipsBox = document.getElementById('characterSeiyuuChips');
  if (!trigger || !search || !list || !hidden || !label || !chipsBox) return;

  const nameOf = (id) => state.seiyuuList.find(s => String(s.id) === String(id))?.name || `Seiyuu #${id}`;
  let selected = [...new Set(hidden.value.split(/[,\n]+/).map(s => parseInt(s.trim(), 10)).filter(n => Number.isInteger(n) && n > 0))];

  function sync() {
    hidden.value = selected.join('\n');
    label.textContent = selected.length ? `${selected.length} seiyuu dipilih` : '-- Pilih Seiyuu --';
    label.classList.toggle('picker-placeholder', !selected.length);
    chipsBox.style.marginTop = selected.length ? '8px' : '0px';
    chipsBox.innerHTML = selected.map((id) => `
      <span class="badge badge-primary" style="display:inline-flex;gap:6px;align-items:center;">
        ${esc(nameOf(id))}
        <button type="button" data-remove-seiyuu="${esc(id)}" aria-label="Hapus seiyuu ${esc(nameOf(id))}" style="background:none;border:none;color:inherit;cursor:pointer;padding:0;line-height:1;">&times;</button>
      </span>`).join('');
  }

  function toggle(id) {
    const numId = Number(id);
    if (!Number.isInteger(numId) || numId <= 0) return;
    const idx = selected.findIndex((x) => String(x) === String(numId));
    if (idx >= 0) selected.splice(idx, 1);
    else selected.push(numId);
    sync();
  }

  function renderList(keyword = '') {
    const q = String(keyword || '').trim().toLowerCase();
    const filtered = state.seiyuuList.filter(s => !q || (s.name || '').toLowerCase().includes(q) || (s.nameJp || '').toLowerCase().includes(q));
    if (!filtered.length) {
      list.innerHTML = `<div class="anime-picker-empty">${state.seiyuuList.length ? 'Tidak ditemukan.' : 'Belum ada seiyuu. Tambahkan seiyuu terlebih dahulu.'}</div>`;
      return;
    }
    list.innerHTML = filtered.map((s) => {
      const isSelected = selected.some((x) => String(x) === String(s.id));
      return `<button type="button" class="anime-picker-option${isSelected ? ' is-selected' : ''}" data-seiyuu-value="${esc(s.id)}" role="option" aria-selected="${isSelected ? 'true' : 'false'}">${esc(s.name)}${s.nameJp ? ` <span class="cell-muted" style="font-size:12px;">(${esc(s.nameJp)})</span>` : ''}</button>`;
    }).join('');
  }

  const close = () => {
    picker.classList.remove('is-open');
    trigger.setAttribute('aria-expanded', 'false');
  };
  const open = () => {
    picker.classList.add('is-open');
    trigger.setAttribute('aria-expanded', 'true');
    renderList(search.value);
    setTimeout(() => search.focus(), 0);
  };

  trigger.addEventListener('click', () => {
    if (picker.classList.contains('is-open')) close();
    else open();
  });
  search.addEventListener('input', (e) => renderList(e.target.value));
  search.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      close();
      trigger.focus();
    }
  });
  list.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-seiyuu-value]');
    if (!btn) return;
    toggle(btn.getAttribute('data-seiyuu-value'));
    renderList(search.value);
  });
  chipsBox.addEventListener('click', (e) => {
    const removeBtn = e.target.closest('[data-remove-seiyuu]');
    if (!removeBtn) return;
    toggle(removeBtn.getAttribute('data-remove-seiyuu'));
    renderList(search.value);
  });

  const onDocPointerDown = (e) => {
    if (!picker.isConnected) {
      document.removeEventListener('pointerdown', onDocPointerDown);
      return;
    }
    if (!picker.contains(e.target)) close();
  };
  document.addEventListener('pointerdown', onDocPointerDown);

  sync();
  renderList('');
  if (!state.seiyuuList.length) {
    loadSeiyuuList().then(() => { sync(); renderList(search.value); }).catch(() => {});
  }
}

function wireCharacterAnimePicker() {
  const picker = document.getElementById('characterAnimePicker');
  if (!picker || picker.dataset.wired === 'true') return;
  picker.dataset.wired = 'true';

  const trigger = picker.querySelector('.anime-picker-trigger');
  const search = picker.querySelector('.anime-picker-search-input');
  const list = document.getElementById('characterAnimeList');
  const hidden = document.getElementById('anime');
  const label = document.getElementById('characterAnimeLabel');
  const chipsBox = document.getElementById('characterAnimeChips');
  if (!trigger || !search || !list || !hidden || !label || !chipsBox) return;

  const titleOf = (id) => state.animeList.find(a => String(a.id) === String(id))?.title || `Anime #${id}`;
  let selected = [...new Set(hidden.value.split(/[,\n]+/).map(s => parseInt(s.trim(), 10)).filter(n => Number.isInteger(n) && n > 0))];

  function sync() {
    hidden.value = selected.join('\n');
    label.textContent = selected.length ? `${selected.length} anime dipilih` : '-- Pilih Anime --';
    label.classList.toggle('picker-placeholder', !selected.length);
    chipsBox.style.marginTop = selected.length ? '8px' : '0px';
    chipsBox.innerHTML = selected.map((id) => `
      <span class="badge badge-primary" style="display:inline-flex;gap:6px;align-items:center;">
        ${esc(titleOf(id))}
        <button type="button" data-remove-anime="${esc(id)}" aria-label="Hapus anime ${esc(titleOf(id))}" style="background:none;border:none;color:inherit;cursor:pointer;padding:0;line-height:1;">&times;</button>
      </span>`).join('');
  }

  function toggle(id) {
    const numId = Number(id);
    if (!Number.isInteger(numId) || numId <= 0) return;
    const idx = selected.findIndex((x) => String(x) === String(numId));
    if (idx >= 0) selected.splice(idx, 1);
    else selected.push(numId);
    sync();
  }

  function renderList(keyword = '') {
    const q = String(keyword || '').trim().toLowerCase();
    const filtered = state.animeList.filter(a => !q || (a.title || '').toLowerCase().includes(q));
    if (!filtered.length) {
      list.innerHTML = `<div class="anime-picker-empty">${state.animeList.length ? 'Tidak ditemukan.' : 'Belum ada anime. Tambahkan anime terlebih dahulu.'}</div>`;
      return;
    }
    list.innerHTML = filtered.map((a) => {
      const isSelected = selected.some((x) => String(x) === String(a.id));
      return `<button type="button" class="anime-picker-option${isSelected ? ' is-selected' : ''}" data-anime-value="${esc(a.id)}" role="option" aria-selected="${isSelected ? 'true' : 'false'}">${esc(a.title)}</button>`;
    }).join('');
  }

  const close = () => {
    picker.classList.remove('is-open');
    trigger.setAttribute('aria-expanded', 'false');
  };
  const open = () => {
    picker.classList.add('is-open');
    trigger.setAttribute('aria-expanded', 'true');
    renderList(search.value);
    setTimeout(() => search.focus(), 0);
  };

  trigger.addEventListener('click', () => {
    if (picker.classList.contains('is-open')) close();
    else open();
  });
  search.addEventListener('input', (e) => renderList(e.target.value));
  search.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      close();
      trigger.focus();
    }
  });
  list.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-anime-value]');
    if (!btn) return;
    toggle(btn.getAttribute('data-anime-value'));
    renderList(search.value);
  });
  chipsBox.addEventListener('click', (e) => {
    const removeBtn = e.target.closest('[data-remove-anime]');
    if (!removeBtn) return;
    toggle(removeBtn.getAttribute('data-remove-anime'));
    renderList(search.value);
  });

  const onDocPointerDown = (e) => {
    if (!picker.isConnected) {
      document.removeEventListener('pointerdown', onDocPointerDown);
      return;
    }
    if (!picker.contains(e.target)) close();
  };
  document.addEventListener('pointerdown', onDocPointerDown);

  sync();
  renderList('');
  if (!state.animeList.length) {
    loadAnimeList().then(() => { sync(); renderList(search.value); }).catch(() => {});
  }
}

function roleRowMarkup(value='') {
  const options = getPickerOptions('characterRole');
  const raw = String(value ?? '').trim();
  const selected = options.find(o => String(o.value) === raw)
    || options.find(o => o.label.toLowerCase() === raw.toLowerCase());
  const display = selected
    ? selected.label
    : (raw
      ? (/^\d+$/.test(raw) ? `ID ${raw} (tersimpan / tidak ditemukan)` : `${raw} (tersimpan)`)
      : '-- Pilih Character --');
  const isPlaceholder = !raw;
  // Store canonical ID when a legacy value matched an option.
  const storedValue = selected ? String(selected.value) : raw;
  return `
    <div class="role-picker-row" style="display:flex;gap:8px;align-items:flex-start;margin-bottom:8px;">
      <div style="flex:1;min-width:0;">
        <div class="anime-picker" data-search-picker="characterRole" data-placeholder="-- Pilih Character --">
          <input type="hidden" class="role-picker-value" value="${esc(storedValue)}">
          <button type="button" class="anime-picker-trigger" aria-haspopup="listbox" aria-expanded="false">
            <span class="anime-picker-label ${isPlaceholder ? 'picker-placeholder' : ''}">${esc(display)}</span>
            <span class="anime-picker-caret" aria-hidden="true">
              <svg viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg>
            </span>
          </button>
          <div class="anime-picker-panel">
            <div class="anime-picker-search">
              <input class="form-input anime-picker-search-input" type="search" placeholder="Cari character..." autocomplete="off">
            </div>
            <div class="anime-picker-list" role="listbox" aria-label="Daftar character"></div>
          </div>
        </div>
      </div>
      <button type="button" class="icon-btn danger role-remove-btn" aria-label="Hapus role" title="Hapus" style="margin-top:4px;">
        <svg viewBox="0 0 24 24"><path d="M5 12h14"/></svg>
      </button>
    </div>`;
}

function wireRolesPicker() {
  const list = document.getElementById('roles-picker-list');
  const addBtn = document.getElementById('add-role-btn');
  const hidden = document.getElementById('roles');
  if (!list || !addBtn || !hidden) return;

  const sync = () => {
    const values = [...list.querySelectorAll('.role-picker-value')]
      .map(s => s.value.trim())
      .filter(Boolean);
    hidden.value = values.join('\n');
  };

  const addRow = (value='') => {
    const wrap = document.createElement('div');
    wrap.innerHTML = roleRowMarkup(value).trim();
    const row = wrap.firstElementChild;
    const picker = row.querySelector('[data-search-picker="characterRole"]');
    const valueInput = row.querySelector('.role-picker-value');

    if (picker) wireSearchPicker(picker);
    if (valueInput) {
      valueInput.addEventListener('change', () => {
        sync();
        ensureTrailingEmpty();
      });
    }

    row.querySelector('.role-remove-btn').addEventListener('click', () => {
      row.remove();
      if (!list.querySelector('.role-picker-row')) addRow('');
      ensureTrailingEmpty();
      sync();
    });
    list.appendChild(row);
  };

  const ensureTrailingEmpty = () => {
    const values = [...list.querySelectorAll('.role-picker-value')];
    const hasEmpty = values.some(s => !s.value.trim());
    if (!hasEmpty) addRow('');
  };

  const initial = (hidden.value || '').split('\n').map(s => s.trim()).filter(Boolean);
  if (initial.length) {
    initial.forEach(v => addRow(v));
    ensureTrailingEmpty();
  } else {
    addRow('');
  }
  addBtn.addEventListener('click', () => { addRow(''); });
  sync();
}

function revokePosterPreviewUrl() {
  if (state.pendingPosterPreviewUrl) {
    URL.revokeObjectURL(state.pendingPosterPreviewUrl);
    state.pendingPosterPreviewUrl = null;
  }
}

function resetPendingPoster() {
  revokePosterPreviewUrl();
  state.pendingPosterFile = null;
}

function refreshPosterPreview() {
  const preview = document.getElementById('posterPreview');
  if (!preview) return;
  if (state.pendingPosterPreviewUrl) {
    preview.src = state.pendingPosterPreviewUrl;
    preview.style.display = 'block';
    return;
  }
  const saved = val('poster');
  if (saved) {
    preview.src = assetPath(saved);
    preview.style.display = 'block';
  } else {
    preview.src = '';
    preview.style.display = 'none';
  }
}

function wirePosterUpload(input, hint) {
  input.addEventListener('change', () => {
    const file = input.files && input.files[0];
    if (!file) {
      resetPendingPoster();
      refreshPosterPreview();
      if (hint) hint.textContent = val('poster') ? 'Poster saat ini sudah tersimpan. Pilih file baru jika ingin mengganti.' : 'Pilih file gambar poster (JPG/PNG/WebP).';
      return;
    }
    const invalid = validateImageFileClient(file);
    if (invalid) {
      setFeedback(invalid, 'is-error');
      input.value = '';
      resetPendingPoster();
      refreshPosterPreview();
      return;
    }
    revokePosterPreviewUrl();
    state.pendingPosterFile = file;
    state.pendingPosterPreviewUrl = URL.createObjectURL(file);
    refreshPosterPreview();
    if (hint) hint.textContent = `File dipilih: ${file.name}`;
  });
}

function revokeCharacterPhotoPreviewUrl() {
  if (state.pendingCharacterPhotoPreviewUrl) {
    URL.revokeObjectURL(state.pendingCharacterPhotoPreviewUrl);
    state.pendingCharacterPhotoPreviewUrl = null;
  }
}

function resetPendingCharacterPhoto() {
  revokeCharacterPhotoPreviewUrl();
  state.pendingCharacterPhotoFile = null;
}

function refreshCharacterPhotoPreview() {
  const preview = document.getElementById('photoPreview');
  if (!preview) return;
  if (state.pendingCharacterPhotoPreviewUrl) {
    preview.src = state.pendingCharacterPhotoPreviewUrl;
    preview.style.display = 'block';
    return;
  }
  const saved = val('photo');
  if (saved) {
    preview.src = assetPath(saved);
    preview.style.display = 'block';
  } else {
    preview.src = '';
    preview.style.display = 'none';
  }
}

function wireCharacterPhotoUpload(input, hint) {
  input.addEventListener('change', () => {
    const file = input.files && input.files[0];
    if (!file) {
      resetPendingCharacterPhoto();
      refreshCharacterPhotoPreview();
      if (hint) hint.textContent = val('photo') ? 'Foto saat ini sudah tersimpan. Pilih file baru jika ingin mengganti.' : (state.tab === 'seiyuu' ? 'Pilih file gambar foto seiyuu (JPG/PNG/WebP).' : 'Pilih file gambar foto karakter (JPG/PNG/WebP).');
      return;
    }
    const invalid = validateImageFileClient(file);
    if (invalid) {
      setFeedback(invalid, 'is-error');
      input.value = '';
      resetPendingCharacterPhoto();
      refreshCharacterPhotoPreview();
      return;
    }
    revokeCharacterPhotoPreviewUrl();
    state.pendingCharacterPhotoFile = file;
    state.pendingCharacterPhotoPreviewUrl = URL.createObjectURL(file);
    refreshCharacterPhotoPreview();
    if (hint) hint.textContent = `File dipilih: ${file.name}`;
  });
}

function wireImageUpload(fileId, hintId) {
  const input = document.getElementById(fileId);
  const hint = document.getElementById(hintId);
  if (!input) return;
  if (fileId === 'posterFile') {
    wirePosterUpload(input, hint);
    return;
  }
  if (fileId === 'photoFile' && (state.tab === 'characters' || state.tab === 'seiyuu')) {
    wireCharacterPhotoUpload(input, hint);
    return;
  }
  input.addEventListener('change', () => {
    const file = input.files && input.files[0];
    if (!file) {
      state.pendingImageDataUrl = '';
      return;
    }
    if (!file.type.startsWith('image/')) {
      setFeedback('File harus berupa gambar.', 'error');
      input.value = '';
      state.pendingImageDataUrl = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      state.pendingImageDataUrl = String(reader.result || '');
      if (hint) hint.textContent = `File dipilih: ${file.name}`;
    };
    reader.onerror = () => {
      state.pendingImageDataUrl = '';
      setFeedback('Gagal membaca file gambar.', 'error');
    };
    reader.readAsDataURL(file);
  });
}

function wireAnimeFormRules() {
  const statusEl = document.getElementById('status');
  const episodeEl = document.getElementById('episode');
  const ratingEl = document.getElementById('rating');
  const scheduleEl = document.getElementById('schedule');
  if (!statusEl || !episodeEl || !ratingEl || !scheduleEl) return;

  const apply = (fromUser = false) => {
    const status = (statusEl.value || '').toLowerCase();
    const disableEpisode = status === 'upcoming';
    const disableRating = status === 'upcoming' || status === 'ongoing';
    const disableSchedule = status === 'upcoming' || status === 'finished';

    episodeEl.disabled = disableEpisode;
    ratingEl.disabled = disableRating;
    scheduleEl.disabled = disableSchedule;

    if (fromUser) {
      if (disableEpisode) episodeEl.value = '';
      if (disableRating) ratingEl.value = '';
      if (disableSchedule) scheduleEl.value = '';
    }

    [episodeEl, ratingEl, scheduleEl].forEach(el => {
      el.style.opacity = el.disabled ? '0.55' : '';
      el.style.cursor = el.disabled ? 'not-allowed' : '';
    });
  };

  statusEl.addEventListener('change', () => apply(true));
  apply(false);
}

function openModal(editId=null){
  const cfg = CONFIG[state.tab];
  state.editingId = editId;
  state.pendingImageDataUrl = '';
  const list = getList(cfg.storage);
  const item = editId ? list.find(x=>String(x.id)===String(editId)) : null;
  document.getElementById('dm-modal-title').textContent = editId ? `Edit ${cfg.label}` : `Add New ${cfg.label}`;
  document.getElementById('dm-modal-sub').textContent = editId ? 'Update the selected record.' : 'Fill in the details below.';
  document.getElementById('dm-id').value = editId || '';
  document.getElementById('dm-form-fields').innerHTML = cfg.fields(item || {});
  wireSearchPickers();
  wireGenrePicker();
  wireTypePicker();
  wireCharacterSeiyuuPicker();
  wireCharacterAnimePicker();
  wireImageUpload('posterFile', 'posterFileHint');
  wireImageUpload('photoFile', 'photoFileHint');
  resetPendingPoster();
  refreshPosterPreview();
  resetPendingCharacterPhoto();
  refreshCharacterPhotoPreview();
  wireAnimeFormRules();
  wireRolesPicker();
  setFeedback('', '');
  document.getElementById('dm-modal').classList.add('is-open');
  document.getElementById('dm-modal').setAttribute('aria-hidden','false');
  document.body.style.overflow = 'hidden';
}
function closeModal(){
  resetPendingPoster();
  resetPendingCharacterPhoto();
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

async function handleDelete(id){
  const cfg = CONFIG[state.tab];
  const list = getList(cfg.storage);
  const item = list.find(x=>String(x.id)===String(id));
  if (!item) return;
  const name = item.title || item.name || 'this record';
  const ok = window.confirm(`Hapus "${name}"? Tindakan ini tidak bisa dibatalkan.`);
  if (!ok) return;

  if (state.tab === 'anime') {
    try {
      await adminApiRequest(`/api/anime/${encodeURIComponent(id)}`, { method: 'DELETE' });
    } catch (err) {
      if (err && err.status === 401) { redirectToLogin(); return; }
      window.alert((err && err.message) || 'Gagal menghapus anime.');
      return;
    }
    // The poster object in R2 is intentionally not deleted here.
    state.animeList = state.animeList.filter(x=>String(x.id)!==String(id));
        renderTable();
    return;
  }

  if (state.tab === 'characters') {
    try {
      await adminApiRequest(`/api/characters/${encodeURIComponent(id)}`, { method: 'DELETE' });
    } catch (err) {
      if (err && err.status === 401) { redirectToLogin(); return; }
      window.alert((err && err.message) || 'Gagal menghapus karakter.');
      return;
    }
    // The photo object in R2 is intentionally not deleted here.
    state.characterList = state.characterList.filter(x=>String(x.id)!==String(id));
        renderTable();
    return;
  }

  if (state.tab === 'seiyuu') {
    try {
      await adminApiRequest(`/api/seiyuu/${encodeURIComponent(id)}`, { method: 'DELETE' });
    } catch (err) {
      if (err && err.status === 401) { redirectToLogin(); return; }
      const msg = String((err && err.message) || 'Gagal menghapus seiyuu.').replace(/\s*Tambahkan \?force=true.*$/, '');
      window.alert(msg);
      return;
    }
    // The photo object in R2 is intentionally not deleted here.
    state.seiyuuList = state.seiyuuList.filter(x=>String(x.id)!==String(id));
        renderTable();
    return;
  }

  if (state.tab === 'recommendations') {
    try {
      await adminApiRequest(`/api/recommendations/${encodeURIComponent(id)}`, { method: 'DELETE' });
    } catch (err) {
      if (err && err.status === 401) { redirectToLogin(); return; }
      window.alert((err && err.message) || 'Gagal menghapus rekomendasi.');
      return;
    }
    // Only the recommendation row is removed; the anime itself is untouched.
    state.recommendationList = state.recommendationList.filter(x=>String(x.id)!==String(id));
        renderTable();
    return;
  }

  saveList(cfg.storage, list.filter(x=>x.id!==id));
    renderTable();
}

async function handleSave(e){
  e.preventDefault();
  const cfg = CONFIG[state.tab];
  const data = cfg.read();
  if (!cfg.validate(data)) {
    setFeedback('Mohon lengkapi field wajib sebelum menyimpan.', 'is-error');
    return;
  }

  if (state.tab === 'anime') {
    const submitBtn = document.querySelector('#dm-form [type="submit"]');
    if (submitBtn) submitBtn.disabled = true;
    let uploaded = null;
    try {
      let posterUrl = val('poster') || null;
      const file = state.pendingPosterFile;
      if (file) {
        const invalid = validateImageFileClient(file);
        if (invalid) {
          setFeedback(invalid, 'is-error');
          return;
        }
        uploaded = await uploadImage(file, 'anime-poster');
        posterUrl = uploaded.url;
      }

      const payload = buildAnimePayload(data, posterUrl);
      let savedRow = null;
      if (state.editingId) {
        const json = await adminApiRequest(`/api/anime/${encodeURIComponent(state.editingId)}`, { method: 'PUT', body: payload });
        savedRow = adaptAnimeFromApi(json.data);
        const idx = state.animeList.findIndex(x=>String(x.id)===String(state.editingId));
        if (idx >= 0 && savedRow) state.animeList[idx] = savedRow;
        else if (savedRow) state.animeList.unshift(savedRow);
              } else {
        const json = await adminApiRequest('/api/anime', { method: 'POST', body: payload });
        savedRow = adaptAnimeFromApi(json.data);
        if (savedRow) state.animeList.unshift(savedRow);
              }
      closeModal();
      renderTable();
    } catch (err) {
      // Compensate: remove the just-uploaded object so it is not orphaned.
      if (uploaded) {
        try { await deleteImage(uploaded.key); } catch (_) {}
      }
      if (err && err.status === 401) { redirectToLogin(); return; }
      setFeedback((err && err.message) || 'Gagal menyimpan anime.', 'is-error');
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
    return;
  }
  if (state.tab === 'characters') {
    const submitBtn = document.querySelector('#dm-form [type="submit"]');
    if (submitBtn) submitBtn.disabled = true;
    let uploaded = null;
    try {
      // Resolve picker selections to database IDs before uploading anything.
      if (!state.animeLoaded) await loadAnimeList();
      if (!state.seiyuuList.length) await loadSeiyuuList();

      const original = state.editingId
        ? state.characterList.find(x => String(x.id) === String(state.editingId))
        : null;

      // The anime multi-select already carries database IDs.
      const animeIds = [...new Set((data.animeIds || []).filter(n => Number.isInteger(n) && n > 0))];
      if (!animeIds.length) {
        setFeedback('Pilih minimal satu anime.', 'is-error');
        return;
      }

      // Seiyuu multi-select carries database IDs (many-to-many).
      const uniqIntIds = (ids) => [...new Set((ids || []).map((n) => parseInt(n, 10)).filter((n) => Number.isInteger(n) && n > 0))];
      const sameIntIdSet = (a, b) => {
        const aa = uniqIntIds(a).sort((x, y) => x - y);
        const bb = uniqIntIds(b).sort((x, y) => x - y);
        return aa.length === bb.length && aa.every((v, i) => v === bb[i]);
      };
      const seiyuuIds = uniqIntIds(data.seiyuuIds || []);
      if (seiyuuIds.length > 0) {
        const known = new Set(state.seiyuuList.map(s => Number(s.id)));
        const missing = seiyuuIds.filter(id => !known.has(Number(id)));
        if (missing.length > 0) {
          setFeedback('Ada seiyuu yang dipilih tidak ditemukan. Muat ulang daftar lalu coba lagi.', 'is-error');
          return;
        }
      }
      const isEdit = Boolean(state.editingId);
      const originalSeiyuuIds = isEdit && original && Array.isArray(original.seiyuuIds) ? uniqIntIds(original.seiyuuIds) : [];
      const seiyuuChanged = !isEdit || !sameIntIdSet(seiyuuIds, originalSeiyuuIds);

      let photoUrl = val('photo') || null;
      const file = state.pendingCharacterPhotoFile;
      if (file) {
        const invalid = validateImageFileClient(file);
        if (invalid) {
          setFeedback(invalid, 'is-error');
          return;
        }
        uploaded = await uploadImage(file, 'character');
        photoUrl = uploaded.url;
      }

      // Birthdays are day + month only. A previously stored year (if any) is
      // preserved as-is; no year is ever invented for records that have none.
      const payload = {
        name: data.name,
        birthday_day: data.birthdayDay || null,
        birthday_month: data.birthdayMonth || null,
        birthday_year: original && original.birthdayYear != null ? original.birthdayYear : null,
        popularity_level: data.popularity || null,
        photo_url: photoUrl,
        anime_ids: animeIds
      };
      // New character: always send seiyuu_ids (including [] when none selected).
      // Edit character: send seiyuu_ids only when the Seiyuu selection actually changed.
      if (!isEdit || seiyuuChanged) {
        payload.seiyuu_ids = seiyuuIds;
      }

      let savedRow = null;
      if (state.editingId) {
        const json = await adminApiRequest(`/api/characters/${encodeURIComponent(state.editingId)}`, { method: 'PUT', body: payload });
        savedRow = adaptCharacterFromApi(json.data);
        const idx = state.characterList.findIndex(x => String(x.id) === String(state.editingId));
        if (idx >= 0 && savedRow) state.characterList[idx] = savedRow;
        else if (savedRow) state.characterList.unshift(savedRow);
              } else {
        const json = await adminApiRequest('/api/characters', { method: 'POST', body: payload });
        savedRow = adaptCharacterFromApi(json.data);
        if (savedRow) state.characterList.unshift(savedRow);
              }
      closeModal();
      renderTable();
    } catch (err) {
      if (uploaded) {
        try { await deleteImage(uploaded.key); } catch (_) {}
      }
      if (err && err.status === 401) { redirectToLogin(); return; }
      setFeedback((err && err.message) || 'Gagal menyimpan karakter.', 'is-error');
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
    return;
  }

  if (state.tab === 'seiyuu') {
    const submitBtn = document.querySelector('#dm-form [type="submit"]');
    if (submitBtn) submitBtn.disabled = true;
    let uploaded = null;
    try {
      const original = state.editingId
        ? state.seiyuuList.find(x => String(x.id) === String(state.editingId))
        : null;

      let photoUrl = val('photo') || null;
      const file = state.pendingCharacterPhotoFile;
      if (file) {
        const invalid = validateImageFileClient(file);
        if (invalid) {
          setFeedback(invalid, 'is-error');
          return;
        }
        uploaded = await uploadImage(file, 'seiyuu');
        photoUrl = uploaded.url;
      }

      const payload = {
        name: data.name,
        name_jp: data.nameJp || null,
        birthday_day: data.birthdayDay || null,
        birthday_month: data.birthdayMonth || null,
        birthday_year: data.birthdayYear || null,
        gender: data.gender || null,
        photo_url: photoUrl
      };

      let savedRow = null;
      let savedId = state.editingId;
      if (state.editingId) {
        const json = await adminApiRequest(`/api/seiyuu/${encodeURIComponent(state.editingId)}`, { method: 'PUT', body: payload });
        savedRow = adaptSeiyuuFromApi(json.data);
        const idx = state.seiyuuList.findIndex(x => String(x.id) === String(state.editingId));
        if (idx >= 0 && savedRow) state.seiyuuList[idx] = savedRow;
        else if (savedRow) state.seiyuuList.unshift(savedRow);
              } else {
        const json = await adminApiRequest('/api/seiyuu', { method: 'POST', body: payload });
        savedRow = adaptSeiyuuFromApi(json.data);
        savedId = savedRow ? savedRow.id : null;
        if (savedRow) state.seiyuuList.unshift(savedRow);
              }

      // Sync Notable Roles to characters.seiyuu_id (existing relations of
      // this seiyuu are preserved unless the picker selection changes them).
      if (savedId) {
        try {
          await syncSeiyuuCharacterRoles(savedId, data.roles, original);
          const refreshed = await adminApiRequest(`/api/seiyuu/${encodeURIComponent(savedId)}`).catch(() => null);
          const refreshedRow = refreshed ? adaptSeiyuuFromApi(refreshed.data) : null;
          if (refreshedRow) {
            const idx = state.seiyuuList.findIndex(x => String(x.id) === String(savedId));
            if (idx >= 0) state.seiyuuList[idx] = refreshedRow;
          }
        } catch (syncErr) {
          if (syncErr && syncErr.status === 401) { redirectToLogin(); return; }
          setFeedback(`Seiyuu tersimpan, tetapi gagal memperbarui relasi karakter: ${(syncErr && syncErr.message) || 'unknown error'}`, 'is-error');
          renderTable();
          return;
        }
      }

      closeModal();
      renderTable();
    } catch (err) {
      if (uploaded) {
        try { await deleteImage(uploaded.key); } catch (_) {}
      }
      if (err && err.status === 401) { redirectToLogin(); return; }
      setFeedback((err && err.message) || 'Gagal menyimpan seiyuu.', 'is-error');
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
    return;
  }

  if (state.tab === 'recommendations') {
    const submitBtn = document.querySelector('#dm-form [type="submit"]');
    if (submitBtn) submitBtn.disabled = true;
    try {
      const payload = {
        anime_id: Number(data.animeId),
        period_label: data.period,
        category: data.category,
        is_featured: data.featured
      };
      let savedRow = null;
      if (state.editingId) {
        const json = await adminApiRequest(`/api/recommendations/${encodeURIComponent(state.editingId)}`, { method: 'PUT', body: payload });
        savedRow = adaptRecommendationFromApi(json.data);
        const idx = state.recommendationList.findIndex(x => String(x.id) === String(state.editingId));
        if (idx >= 0 && savedRow) state.recommendationList[idx] = savedRow;
        else if (savedRow) state.recommendationList.unshift(savedRow);
              } else {
        const json = await adminApiRequest('/api/recommendations', { method: 'POST', body: payload });
        savedRow = adaptRecommendationFromApi(json.data);
        if (savedRow) state.recommendationList.unshift(savedRow);
              }
      closeModal();
      renderTable();
    } catch (err) {
      if (err && err.status === 401) { redirectToLogin(); return; }
      setFeedback((err && err.message) || 'Gagal menyimpan rekomendasi.', 'is-error');
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
    return;
  }

  const list = getList(cfg.storage);
  if (state.editingId) {
    const idx = list.findIndex(x=>String(x.id)===String(state.editingId));
    if (idx >= 0) list[idx] = { ...list[idx], ...data };
      } else {
    list.unshift({ id: uid(cfg.storage.slice(0,3)), ...data });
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
    btn.addEventListener('click', async () => {
      document.querySelectorAll('#dm-tabs [data-tab]').forEach(b=>b.classList.remove('is-active'));
      btn.classList.add('is-active');
      state.tab = btn.getAttribute('data-tab');
      state.page = 1;
      state.q = '';
      document.getElementById('dm-search-input').value = '';
      if (state.tab === 'anime') {
        try {
          await loadAnimeList();
        } catch (err) {
          if (err && err.status === 401) { redirectToLogin(); return; }
          window.alert((err && err.message) || 'Gagal memuat data anime.');
        }
      } else if (state.tab === 'characters') {
        try {
          await loadCharacterList();
          await loadAnimeList();
          await loadSeiyuuList();
        } catch (err) {
          if (err && err.status === 401) { redirectToLogin(); return; }
          window.alert((err && err.message) || 'Gagal memuat data karakter.');
        }
      } else if (state.tab === 'seiyuu') {
        try {
          await loadSeiyuuList();
          await loadCharacterList();
        } catch (err) {
          if (err && err.status === 401) { redirectToLogin(); return; }
          window.alert((err && err.message) || 'Gagal memuat data seiyuu.');
        }
      } else if (state.tab === 'recommendations') {
        try {
          await loadAnimeList();
          await loadRecommendationList();
        } catch (err) {
          if (err && err.status === 401) { redirectToLogin(); return; }
          window.alert((err && err.message) || 'Gagal memuat data rekomendasi.');
        }
      }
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

async function init(){
  const session = await requireAdminAuth();
  if (!session) return;
  seedData();
  state.tab = getTabFromUrl();
  if (state.tab === 'anime') {
    try {
      await loadAnimeList();
    } catch (err) {
      if (err && err.status === 401) { redirectToLogin(); return; }
      window.alert((err && err.message) || 'Gagal memuat data anime.');
    }
  } else if (state.tab === 'characters') {
    try {
      await loadCharacterList();
      await loadAnimeList();
      await loadSeiyuuList();
    } catch (err) {
      if (err && err.status === 401) { redirectToLogin(); return; }
      window.alert((err && err.message) || 'Gagal memuat data karakter.');
    }
  } else if (state.tab === 'seiyuu') {
    try {
      await loadSeiyuuList();
      await loadCharacterList();
    } catch (err) {
      if (err && err.status === 401) { redirectToLogin(); return; }
      window.alert((err && err.message) || 'Gagal memuat data seiyuu.');
    }
  } else if (state.tab === 'recommendations') {
    try {
      await loadAnimeList();
      await loadRecommendationList();
    } catch (err) {
      if (err && err.status === 401) { redirectToLogin(); return; }
      window.alert((err && err.message) || 'Gagal memuat data rekomendasi.');
    }
  }
  renderAdminSidebar('admin-data');
  renderAdminTopbar({ showSearch: true, searchPlaceholder: 'Search admin records...' });
  initShell();
  // activate correct tab button
  document.querySelectorAll('#dm-tabs [data-tab]').forEach(b => b.classList.toggle('is-active', b.getAttribute('data-tab') === state.tab));
  wire();
  renderTable();
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();



