import { icons } from './icons.js';
import { API_BASE } from '../utils/auth.js';

export function renderPublicTopbar(options = {}) {
  const root = document.getElementById('topbar-root');
  if (!root) return;
  const base = document.body.dataset.base || '.';
  const placeholder = options.searchPlaceholder || 'Search anime, characters, or seiyuu...';
  const showSearch = options.showSearch !== false;
  root.innerHTML = `
    <header class="topbar" aria-label="Top bar">
      <button class="mobile-menu-toggle" id="mobile-menu-toggle" aria-label="Open menu" aria-controls="app-sidebar" aria-expanded="false">
        ${icons.menu}
      </button>
      <div class="topbar-left">
        ${showSearch ? `
        <label class="search-bar" aria-label="Global search">
          <span class="search-icon" aria-hidden="true">${icons.search}</span>
          <input class="search-input" id="global-search-input" type="search" placeholder="${placeholder}" autocomplete="off">
        </label>` : ''}
      </div>
      <div class="topbar-right">
        <button class="btn btn-ghost btn-sm" id="theme-toggle" type="button" aria-pressed="true" title="Theme indicator">
          <span class="theme-dot" aria-hidden="true" style="width:8px;height:8px;border-radius:999px;background:var(--color-primary);display:inline-block;"></span>
          <span class="theme-label">Dark Emerald</span>
        </button>
        <a class="btn btn-secondary btn-sm" href="${base}/pages/admin/login.html">
          ${icons.login}
          <span>Admin Portal</span>
        </a>
      </div>
    </header>
  `;
  if (showSearch) wireGlobalSearch(root, base);
}

function escSearchText(s = '') {
  return String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
}

/* Global search: live suggestions grouped by category (anime / character /
 * seiyuu) from the public APIs, and Enter navigation to the matching
 * listing page with the keyword preserved in the ?q= URL parameter. */
function wireGlobalSearch(root, base) {
  const input = root.querySelector('#global-search-input');
  if (!input) return;
  const anchor = input.closest('.search-bar') || input.parentElement;
  if (!anchor) return;
  anchor.style.position = 'relative';

  const dropdown = document.createElement('div');
  dropdown.className = 'global-search-results';
  dropdown.style.cssText = 'position:absolute;top:calc(100% + 6px);left:0;right:0;min-width:280px;background:#13271c;border:1px solid #2a4a38;border-radius:12px;box-shadow:0 14px 30px rgba(0,0,0,0.35);z-index:60;padding:8px;display:none;max-height:360px;overflow:auto;';
  anchor.appendChild(dropdown);

  let debounceTimer = null;
  let lastQuery = '';
  let lastGroups = null;
  let requestSeq = 0;

  const gotoAnimeSearch = (q) => { window.location.href = `${base}/pages/anime-database.html?q=${encodeURIComponent(q)}`; };
  const gotoAnimeDetail = (id) => { window.location.href = `${base}/pages/anime-database.html?anime=${encodeURIComponent(id)}`; };
  const gotoCharacterSearch = (q) => { window.location.href = `${base}/pages/character-birthday.html?q=${encodeURIComponent(q)}`; };
  const gotoSeiyuuSearch = (q) => { window.location.href = `${base}/pages/seiyuu-birthday.html?q=${encodeURIComponent(q)}`; };

  async function fetchSuggestions(q) {
    const enc = encodeURIComponent(q);
    const [animeRes, charRes, seiyuuRes] = await Promise.allSettled([
      fetch(`${API_BASE}/api/anime?search=${enc}&limit=5`, { credentials: 'omit' }).then(r => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`)))),
      fetch(`${API_BASE}/api/characters?search=${enc}&limit=5`, { credentials: 'omit' }).then(r => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`)))),
      fetch(`${API_BASE}/api/seiyuu?search=${enc}&limit=5`, { credentials: 'omit' }).then(r => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
    ]);
    return {
      anime: animeRes.status === 'fulfilled' ? (animeRes.value.data || []) : [],
      characters: charRes.status === 'fulfilled' ? (charRes.value.data || []) : [],
      seiyuu: seiyuuRes.status === 'fulfilled' ? (seiyuuRes.value.data || []) : []
    };
  }

  const itemStyle = 'display:block;width:100%;text-align:left;padding:8px 10px;background:transparent;border:none;border-radius:8px;color:#DCEAE2;cursor:pointer;font:inherit;';
  const headStyle = 'font-size:11px;letter-spacing:1.2px;color:#A9DDB4;padding:6px 10px 4px;font-weight:600;';

  function renderSuggestions(q, groups) {
    const total = groups.anime.length + groups.characters.length + groups.seiyuu.length;
    if (!total) {
      dropdown.innerHTML = `<div style="padding:10px;font-size:13px;color:#AFC2B7;">Tidak ada hasil untuk "${escSearchText(q)}".</div>`;
    } else {
      let html = '';
      if (groups.anime.length) {
        html += `<div style="${headStyle}">ANIME</div>` + groups.anime.map(a =>
          `<button type="button" style="${itemStyle}" data-gs-kind="anime" data-gs-id="${escSearchText(a.id)}">${escSearchText(a.title)}</button>`).join('');
      }
      if (groups.characters.length) {
        html += `<div style="${headStyle}">CHARACTER</div>` + groups.characters.map(c => {
          const animeTitles = (c.anime || []).map(x => x.title).filter(Boolean).join(', ');
          return `<button type="button" style="${itemStyle}" data-gs-kind="character" data-gs-name="${escSearchText(c.name)}">${escSearchText(c.name)}${animeTitles ? `<span style="color:#AFC2B7;font-size:12px;"> — ${escSearchText(animeTitles)}</span>` : ''}</button>`;
        }).join('');
      }
      if (groups.seiyuu.length) {
        html += `<div style="${headStyle}">SEIYUU</div>` + groups.seiyuu.map(s =>
          `<button type="button" style="${itemStyle}" data-gs-kind="seiyuu" data-gs-name="${escSearchText(s.name)}">${escSearchText(s.name)}${s.name_jp ? `<span style="color:#AFC2B7;font-size:12px;"> — ${escSearchText(s.name_jp)}</span>` : ''}</button>`).join('');
      }
      dropdown.innerHTML = html;
    }
    dropdown.style.display = 'block';
  }

  function hide() { dropdown.style.display = 'none'; }

  dropdown.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-gs-kind]');
    if (!btn) return;
    const kind = btn.getAttribute('data-gs-kind');
    if (kind === 'anime') gotoAnimeDetail(btn.getAttribute('data-gs-id') || '');
    else if (kind === 'character') gotoCharacterSearch(btn.getAttribute('data-gs-name') || '');
    else if (kind === 'seiyuu') gotoSeiyuuSearch(btn.getAttribute('data-gs-name') || '');
  });

  input.addEventListener('input', () => {
    const q = input.value.trim();
    clearTimeout(debounceTimer);
    if (!q) { hide(); lastQuery = ''; lastGroups = null; return; }
    const seq = ++requestSeq;
    debounceTimer = setTimeout(async () => {
      const groups = await fetchSuggestions(q);
      if (seq !== requestSeq) return;
      lastQuery = q;
      lastGroups = groups;
      renderSuggestions(q, groups);
    }, 250);
  });

  input.addEventListener('keydown', async (e) => {
    if (e.key === 'Escape') { hide(); return; }
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const q = input.value.trim();
    if (!q) return;
    const groups = (lastQuery === q && lastGroups) ? lastGroups : await fetchSuggestions(q);
    if (groups.anime.length) gotoAnimeSearch(q);
    else if (groups.characters.length) gotoCharacterSearch(q);
    else if (groups.seiyuu.length) gotoSeiyuuSearch(q);
    else gotoAnimeSearch(q);
  });

  const onDocPointerDown = (e) => {
    if (!anchor.isConnected) {
      document.removeEventListener('pointerdown', onDocPointerDown);
      return;
    }
    if (!anchor.contains(e.target)) hide();
  };
  document.addEventListener('pointerdown', onDocPointerDown);
}
