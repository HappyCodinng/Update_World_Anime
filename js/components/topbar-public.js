import { icons } from './icons.js';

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
}
