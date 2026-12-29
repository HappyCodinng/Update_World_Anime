import { icons } from './icons.js';
import { getAdminSession, logoutAdmin } from '../utils/auth.js';

export function renderAdminTopbar(options = {}) {
  const root = document.getElementById('topbar-root');
  if (!root) return;
  const placeholder = options.searchPlaceholder || 'Search admin records...';
  const showSearch = options.showSearch !== false;
  const session = getAdminSession();
  const name = session?.name || 'Admin';
  const role = session?.role || 'Administrator';
  const initials = name.split(' ').filter(Boolean).slice(0,2).map(p => p[0]).join('').toUpperCase() || 'AD';
  const base = document.body.dataset.base || '.';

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
        <a class="btn btn-ghost btn-sm" id="admin-public-website-link" href="${base}/index.html" title="Buka website publik" aria-label="Ke website publik">
          <span class="btn-icon" aria-hidden="true">${icons.globe}</span>
          <span data-public-label>Public Website</span>
        </a>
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

  wirePublicWebsiteLink(root, `${base}/index.html`);
}

// Leaving for the public site ends the admin session first: the backend
// logout is awaited, and navigation only happens after it succeeds. On
// failure the user stays on the admin page with an explicit error, because
// the HttpOnly cookie/session may still be active.
function wirePublicWebsiteLink(root, publicUrl) {
  const link = root.querySelector('#admin-public-website-link');
  if (!link) return;
  const label = link.querySelector('[data-public-label]');
  let loggingOut = false;

  link.addEventListener('click', async (e) => {
    e.preventDefault();
    if (loggingOut) return;
    loggingOut = true;

    const originalLabel = label ? label.textContent : '';
    if (label) label.textContent = 'Logging out...';
    link.setAttribute('aria-busy', 'true');

    try {
      await logoutAdmin({ redirect: false });
      window.location.href = publicUrl;
    } catch (err) {
      if (label) label.textContent = originalLabel;
      link.removeAttribute('aria-busy');
      loggingOut = false;
      window.alert('Gagal logout dari server. Sesi admin masih aktif — periksa koneksi backend lalu coba lagi.');
    }
  });
}
