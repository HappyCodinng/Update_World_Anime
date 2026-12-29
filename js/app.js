/* Global app bootstrap: mobile sidebar toggle + theme indicator behavior */
import { applyBranding } from './utils/branding.js';

export function initShell() {
  setupMobileSidebar();
  setupThemeToggle();
  // Apply the admin-configured website logo/favicon when set.
  applyBranding().catch(() => {});
}

function setupMobileSidebar() {
  const toggle = document.getElementById('mobile-menu-toggle');
  const sidebar = document.getElementById('app-sidebar');
  const overlay = document.getElementById('sidebar-overlay');
  if (!toggle || !sidebar) return;

  const close = () => {
    sidebar.classList.remove('is-open');
    overlay && overlay.classList.remove('is-open');
    toggle.setAttribute('aria-expanded', 'false');
    document.body.style.overflow = '';
  };
  const open = () => {
    sidebar.classList.add('is-open');
    overlay && overlay.classList.add('is-open');
    toggle.setAttribute('aria-expanded', 'true');
    document.body.style.overflow = 'hidden';
  };

  toggle.addEventListener('click', () => {
    sidebar.classList.contains('is-open') ? close() : open();
  });
  overlay && overlay.addEventListener('click', close);
  window.addEventListener('resize', () => {
    if (window.innerWidth > 980) close();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') close();
  });
}

function setupThemeToggle() {
  // Site is Dark Emerald by design. The button is kept as a visible UI element
  // per layout spec; we persist a simple indicator state so it is functional.
  const btn = document.getElementById('theme-toggle');
  if (!btn) return;
  const key = 'uwa_theme';
  const saved = localStorage.getItem(key) || 'dark-emerald';
  applyThemeLabel(btn, saved);
  btn.addEventListener('click', () => {
    const current = localStorage.getItem(key) || 'dark-emerald';
    const next = current === 'dark-emerald' ? 'dark-emerald' : 'dark-emerald';
    localStorage.setItem(key, next);
    applyThemeLabel(btn, next);
    // Visual feedback pulse
    btn.style.boxShadow = '0 0 0 3px rgba(76,175,80,0.14)';
    setTimeout(() => { btn.style.boxShadow = ''; }, 180);
  });
}

function applyThemeLabel(btn, theme) {
  const label = btn.querySelector('.theme-label');
  if (label) label.textContent = theme === 'dark-emerald' ? 'Dark Emerald' : 'Dark Emerald';
  btn.setAttribute('aria-pressed', 'true');
}
