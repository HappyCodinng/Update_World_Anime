/* API client for the Generate Birthday workflow.
 *
 * All generator data (Character, Seiyuu, Caption Templates, Poster Templates)
 * comes from the existing backend REST API. GET endpoints are public, so they
 * are requested WITHOUT credentials. `credentials: "include"` is only used for
 * requests that actually require the HttpOnly auth cookie (none needed by the
 * read-only generator, but supported here for future mutation use).
 *
 * API base resolution (in order):
 *   1. window.UWA_API_BASE
 *   2. <meta name="uwa-api-base" content="...">
 *   3. document.body.dataset.apiBase
 *   4. http://<page-hostname>:3002 for local dev hosts (localhost/127.0.0.1/::1)
 *   5. https://api.updateworldanime.my.id (production fallback)
 */

function resolveBase() {
  if (typeof window !== "undefined") {
    if (window.UWA_API_BASE) return String(window.UWA_API_BASE).replace(/\/+$/, "");
    try {
      const meta = document.querySelector('meta[name="uwa-api-base"]');
      if (meta && meta.content) return meta.content.replace(/\/+$/, "");
    } catch (_) {}
    if (document.body && document.body.dataset && document.body.dataset.apiBase) {
      return String(document.body.dataset.apiBase).replace(/\/+$/, "");
    }
    const host = window.location.hostname;
    if (host === "localhost" || host === "127.0.0.1" || host === "::1") {
      return `http://${host}:3002`;
    }
  }
  return "https://api.updateworldanime.my.id";
}

export const API_BASE = resolveBase();

async function request(path, { method = "GET", query, body, auth = false } = {}) {
  let url = API_BASE + path;
  if (query) {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(query)) {
      if (v !== undefined && v !== null && v !== "") qs.set(k, v);
    }
    const s = qs.toString();
    if (s) url += "?" + s;
  }

  const opts = {
    method,
    headers: {},
    // Public GETs: omit credentials. Auth-required calls: include cookie.
    credentials: auth ? "include" : "omit"
  };
  if (body !== undefined) {
    opts.headers["Content-Type"] = "application/json";
    opts.body = JSON.stringify(body);
  }

  const res = await fetch(url, opts);
  let json = null;
  try {
    json = await res.json();
  } catch (_) {}

  if (!res.ok) {
    const message = (json && json.message) || `HTTP ${res.status}`;
    const err = new Error(message);
    err.status = res.status;
    err.payload = json;
    throw err;
  }
  return json;
}

export function getCharacters({ search, month, limit = 200, offset = 0 } = {}) {
  return request("/api/characters", { query: { search, month, limit, offset } });
}

export function getCharacter(id) {
  return request(`/api/characters/${encodeURIComponent(id)}`);
}

export function getSeiyuu({ search, gender, limit = 200, offset = 0, withCharacters = false } = {}) {
  return request("/api/seiyuu", {
    query: { search, gender, limit, offset, with_characters: withCharacters ? "1" : undefined }
  });
}

export function getSeiyuuDetail(id) {
  return request(`/api/seiyuu/${encodeURIComponent(id)}`);
}

export function getCaptionTemplates({ category, isActive = 1, search, limit = 200, offset = 0 } = {}) {
  return request("/api/caption-templates", {
    query: { category, is_active: isActive, search, limit, offset }
  });
}

export function getPosterTemplates({ category, isActive = 1, search, limit = 200, offset = 0 } = {}) {
  return request("/api/poster-templates", {
    query: { category, is_active: isActive, search, limit, offset }
  });
}
