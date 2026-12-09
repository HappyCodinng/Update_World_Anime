import { icons } from './icons.js';

const ADMIN_NAV = [
  { key: 'admin-dashboard', label: 'Admin Dashboard', href: 'pages/admin/index.html', icon: icons.dashboard },
  { key: 'admin-data', label: 'Data Management', href: 'pages/admin/data-management.html', icon: icons.data },
  { key: 'admin-caption', label: 'Caption Templates', href: 'pages/admin/caption-templates.html', icon: icons.caption },
  { key: 'admin-poster', label: 'Poster Templates', href: 'pages/admin/poster-templates.html', icon: icons.poster },
  { key: 'admin-generate', label: 'Generate Content', href: 'pages/admin/generate-birthday.html', icon: icons.generate },
];

export function renderAdminSidebar(activeKey = '') {
  const root = document.getElementById('sidebar-root');
  if (!root) return;
  const base = document.body.dataset.base || '.';
  const nav = ADMIN_NAV.map((item) => {
    const href = `${base}/${item.href}`.replace(/\/\.\//g, '/');
    const active = item.key === activeKey ? ' is-active' : '';
    return `
      <a class="nav-item${active}" href="${href}" ${active ? 'aria-current="page"' : ''}>
        <span class="nav-icon" aria-hidden="true">${item.icon}</span>
        <span class="nav-label">${item.label}</span>
      </a>`;
  }).join('');

  root.innerHTML = `
    <aside class="sidebar" id="app-sidebar" aria-label="Admin navigation">
      <a class="brand" href="${base}/pages/admin/index.html" aria-label="Content Studio dashboard">
        <span class="brand-mark"><img src="${base}/assets/images/logo.svg" alt="Update World Anime logo"></span>
        <span class="brand-text">
          <span class="brand-name">Content Studio</span>
          <span class="brand-sub">Admin Console</span>
        </span>
      </a>
      <nav class="sidebar-nav" aria-label="Admin primary">
        ${nav}
      </nav>
      <div class="sidebar-spacer"></div>
      <div class="sidebar-bottom">
        <a class="nav-item" href="${base}/index.html">
          <span class="nav-icon" aria-hidden="true">${icons.globe}</span>
          <span class="nav-label">Public Website</span>
        </a>
      </div>
    </aside>
    <div class="sidebar-overlay" id="sidebar-overlay" aria-hidden="true"></div>
  `;
}
