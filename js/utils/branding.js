/* Site branding (website logo & favicon) from GET /api/settings/branding.
 * When custom URLs are configured by an admin, every logo image that
 * pointed at the bundled assets/images/logo.svg is swapped to the custom
 * logo, and the favicon link is created/updated. Falls back silently to
 * the bundled logo when no custom branding is configured. */
import { API_BASE } from './auth.js';

let cachePromise = null;

export function fetchBranding() {
  if (!cachePromise) {
    cachePromise = fetch(`${API_BASE}/api/settings/branding`, { credentials: 'include' })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => (json && json.data) || {})
      .catch(() => ({}));
  }
  return cachePromise;
}

export function resetBrandingCache() {
  cachePromise = null;
}

function faviconType(url) {
  const clean = String(url).split('?')[0].toLowerCase();
  if (clean.endsWith('.svg')) return 'image/svg+xml';
  if (clean.endsWith('.webp')) return 'image/webp';
  if (clean.endsWith('.png')) return 'image/png';
  if (clean.endsWith('.ico')) return 'image/x-icon';
  if (clean.endsWith('.jpg') || clean.endsWith('.jpeg')) return 'image/jpeg';
  return '';
}

export async function applyBranding() {
  const branding = await fetchBranding();
  const logoUrl = branding.logo_url || '';

  if (logoUrl) {
    document.querySelectorAll('img').forEach((img) => {
      try {
        if (new URL(img.src).pathname.endsWith('assets/images/logo.svg')) {
          img.src = logoUrl;
        }
      } catch (_) {}
    });
  }

  const base = (document.body && document.body.dataset && document.body.dataset.base) || '';
  const faviconUrl = branding.favicon_url || `${base ? `${base}/` : ''}assets/images/logo.svg`;
  let link = document.querySelector('link[rel="icon"]');
  if (!link) {
    link = document.createElement('link');
    link.rel = 'icon';
    document.head.appendChild(link);
  }
  link.href = faviconUrl;
  const type = faviconType(faviconUrl);
  if (type) link.type = type;
  return branding;
}
