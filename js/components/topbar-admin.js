import { icons } from './icons.js';
import { getAdminSession } from '../utils/auth.js';

export function renderAdminTopbar(options = {}) {
  const root = document.getElementById('topbar-root');
  if (!root) return;
  const placeholder = options.searchPlaceholder || 'Search admin records...';
  const showSearch = options.showSearch !== false;
  const session = getAdminSession();
  const name = session?.name || 'Admin';
  const role = session?.role || 'Administrator';
  const initials = name.split(' ').filter(Boolean).slice(0,2).map(p => p[0]).join('').toUpperCase() || 'AD';

  root.innerHTML = `
    <header class="topbar" aria-label="Admin top bar">
      <button class="mobile-menu-toggle" id="mobile-menu-toggle" aria-label="Open menu" aria-controls="app-sidebar" aria-expanded="false">
        ${icons.menu}
      </button>
      <div class="topbar-left">
        ${showSearch ? `
        <label class="search-bar" aria-label="Search admin records">
          <span class="search-icon" aria-hidden="true">${icons.search}</span>
          <input class="search-input" id="admin-search-input" type="search" placeholder="${placeholder}" autocomplete="off">
        </label>` : ''}
      </div>
      <div class="topbar-right">
        <button class="btn btn-ghost btn-sm" id="theme-toggle" type="button" aria-pressed="true" title="Theme indicator">
          <span class="theme-dot" aria-hidden="true" style="width:8px;height:8px;border-radius:999px;background:var(--color-primary);display:inline-block;"></span>
          <span class="theme-label">Dark Emerald</span>
        </button>
        <div class="admin-account" aria-label="Admin account">
          <span class="admin-avatar" aria-hidden="true">${initials}</span>
          <span class="admin-meta">
            <span class="name">${name}</span>
            <span class="role">${role}</span>
          </span>
        </div>
      </div>
    </header>
  `;
}
