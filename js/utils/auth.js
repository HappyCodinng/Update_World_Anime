/* Admin authentication via the backend HttpOnly cookie (uwa_token).
 *
 * The JWT lives only in the HttpOnly cookie set by the backend: it is never
 * stored in, read from, or exposed to JavaScript/localStorage. Session state
 * is always verified against the backend (GET /api/auth/me), with
 * credentials: "include" so the browser sends the cookie cross-origin.
 *
 * API base resolution (same order as js/generate/api.js):
 *   1. window.UWA_API_BASE
 *   2. <meta name="uwa-api-base" content="...">
 *   3. document.body.dataset.apiBase
 *   4. http://<page-hostname>:3002 for local dev hosts (localhost/127.0.0.1/::1),
 *      so the HttpOnly cookie stays same-site when the page is opened via
 *      either form
 *   5. https://api.updateworldanime.my.id (production fallback)
 */

const LEGACY_SESSION_KEY = 'uwa_admin_session'; // demo-era key, cleaned up on use

// In-memory cache of the last verified admin profile (from /api/auth/me).
// Display-only convenience (e.g. topbar name/role); never persisted and never
// treated as proof of authentication on its own.
let cachedAdmin = null;

function resolveApiBase() {
  if (typeof window !== 'undefined') {
    if (window.UWA_API_BASE) return String(window.UWA_API_BASE).replace(/\/+$/, '');
    try {
      const meta = document.querySelector('meta[name="uwa-api-base"]');
      if (meta && meta.content) return meta.content.replace(/\/+$/, '');
    } catch (_) {}
    if (document.body && document.body.dataset && document.body.dataset.apiBase) {
      return String(document.body.dataset.apiBase).replace(/\/+$/, '');
    }
    // Local dev: keep the API on the same host as the page. Opening the
    // site via 127.0.0.1 while the API stays on localhost makes the
    // SameSite=Lax session cookie cross-site, so it is never sent and
    // session verification fails after a successful login.
    const host = window.location.hostname;
    if (host === 'localhost' || host === '127.0.0.1' || host === '::1') {
      return `http://${host}:3002`;
    }
  }
  return 'https://api.updateworldanime.my.id';
}

export const API_BASE = resolveApiBase();

function clearLegacyAdminSession() {
  try {
    localStorage.removeItem(LEGACY_SESSION_KEY);
  } catch (_) {}
}

async function apiRequest(path, { method = 'GET', body } = {}) {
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
  try {
    json = await res.json();
  } catch (_) {}

  if (!res.ok) {
    const err = new Error((json && json.message) || `HTTP ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return json;
}

function adminFromPayload(payload) {
  if (!payload) return null;
  // POST /api/auth/login -> { data: { admin } }
  // GET  /api/auth/me    -> { data: admin }
  return payload.data?.admin || payload.data || null;
}

export async function loginAdmin(identity, password) {
  clearLegacyAdminSession();
  const json = await apiRequest('/api/auth/login', {
    method: 'POST',
    body: { username: identity, password }
  });
  cachedAdmin = adminFromPayload(json);
  return cachedAdmin;
}

export async function getCurrentAdmin() {
  clearLegacyAdminSession();
  try {
    const json = await apiRequest('/api/auth/me');
    cachedAdmin = adminFromPayload(json);
    return cachedAdmin;
  } catch (_) {
    cachedAdmin = null;
    return null;
  }
}

export async function requireAdminAuth() {
  const admin = await getCurrentAdmin();
  if (!admin) {
    const base = document.body.dataset.base || '.';
    window.location.replace(`${base}/pages/admin/login.html`);
    return null;
  }
  return admin;
}

/**
 * Calls POST /api/auth/logout so the backend revokes the token (jti denylist)
 * and clears the HttpOnly cookie. Resolves only when the backend confirms the
 * logout; throws otherwise, leaving the local session state untouched so
 * callers can surface the failure instead of assuming the user is logged out.
 *
 * Options:
 *   redirect (default true) — navigate to the admin login page on success.
 *   Pass { redirect: false } when the caller controls where to go next
 *   (e.g. the "Public Website" button navigates to the public site itself).
 */
export async function logoutAdmin({ redirect = true } = {}) {
  clearLegacyAdminSession();
  await apiRequest('/api/auth/logout', { method: 'POST' });

  cachedAdmin = null;
  clearLegacyAdminSession();
  if (redirect) {
    const base = document.body.dataset.base || '.';
    window.location.href = `${base}/pages/admin/login.html`;
  }
  return true;
}

/* Backward-compatible helpers (memory cache only — nothing is persisted). */
export function getAdminSession() {
  return cachedAdmin;
}

export function setAdminSession(admin) {
  cachedAdmin = admin || null;
}

export function clearAdminSession() {
  cachedAdmin = null;
  clearLegacyAdminSession();
}
