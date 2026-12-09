import { icons } from './icons.js';

const PUBLIC_NAV = [
  { key: 'home', label: 'Home', href: 'index.html', icon: icons.home },
  { key: 'airing', label: 'Anime Airing', href: 'pages/anime-airing.html', icon: icons.airing },
  { key: 'character-birthday', label: 'Character Birthday', href: 'pages/character-birthday.html', icon: icons.character },
  { key: 'seiyuu-birthday', label: 'Seiyuu Birthday', href: 'pages/seiyuu-birthday.html', icon: icons.seiyuu },
  { key: 'recommendations', label: 'Recommendations', href: 'pages/weekly-recommendations.html', icon: icons.rec },
  { key: 'database', label: 'Anime Database', href: 'pages/anime-database.html', icon: icons.database },
  { key: 'about', label: 'About Us', href: 'pages/about.html', icon: icons.about },
  { key: 'contact', label: 'Contact', href: 'pages/contact.html', icon: icons.contact },
];

export function renderPublicSidebar(activeKey = '') {
  const root = document.getElementById('sidebar-root');
  if (!root) return;
  const base = document.body.dataset.base || '.';
  const nav = PUBLIC_NAV.map((item) => {
    const href = `${base}/${item.href}`.replace(/\/\.\//g, '/');
    const active = item.key === activeKey ? ' is-active' : '';
    return `
      <a class="nav-item${active}" href="${href}" ${active ? 'aria-current="page"' : ''}>
        <span class="nav-icon" aria-hidden="true">${item.icon}</span>
        <span class="nav-label">${item.label}</span>
      </a>`;
  }).join('');

  root.innerHTML = `
    <aside class="sidebar" id="app-sidebar" aria-label="Public navigation">
      <a class="brand" href="${base}/index.html" aria-label="Update World Anime home">
        <span class="brand-mark"><img src="${base}/assets/images/logo.svg" alt="Update World Anime logo"></span>
        <span class="brand-text">
          <span class="brand-name">Update World Anime</span>
          <span class="brand-sub">Anime Hub</span>
        </span>
      </a>
      <nav class="sidebar-nav" aria-label="Primary">
        ${nav}
      </nav>
      <div class="sidebar-spacer"></div>
      <div class="sidebar-bottom">
        <a class="nav-item" href="${base}/pages/admin/login.html">
          <span class="nav-icon" aria-hidden="true">${icons.login}</span>
          <span class="nav-label">Admin Login</span>
        </a>
      </div>
    </aside>
    <div class="sidebar-overlay" id="sidebar-overlay" aria-hidden="true"></div>
  `;
}
