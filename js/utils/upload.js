/* Shared client for the backend image upload endpoints (Cloudflare R2).
 *
 * POST   /api/uploads/image  — multipart fields: file (required), category
 * DELETE /api/uploads/image  — JSON: { key } or { url }
 *
 * Both require the admin HttpOnly cookie, so requests use
 * credentials: "include" and never send an Authorization header or a manual
 * Content-Type (the browser sets the multipart boundary). The JWT itself is
 * never read or stored by this code.
 *
 * Categories: anime-poster, character, seiyuu, poster-background, brand-logo
 * Accepted: JPEG/PNG/WebP up to 3 MB (enforced authoritatively by the backend).
 */

import { API_BASE } from './auth.js';

export const IMAGE_MAX_BYTES = 3 * 1024 * 1024;
export const IMAGE_ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

/** Returns a user-facing error message, or null when the file looks acceptable. */
export function validateImageFileClient(file) {
  if (!file) return 'Pilih file gambar terlebih dahulu.';
  if (!IMAGE_ACCEPTED_TYPES.includes(file.type)) {
    return 'Format tidak didukung. Gunakan gambar JPEG, PNG, atau WebP.';
  }
  if (file.size > IMAGE_MAX_BYTES) {
    return 'Ukuran file melebihi batas maksimum 3 MB.';
  }
  if (file.size === 0) return 'File gambar kosong.';
  return null;
}

async function parseResponse(res) {
  let json = null;
  try {
    json = await res.json();
  } catch (_) {}
  if (!res.ok) {
    const err = new Error((json && json.message) || `HTTP ${res.status}`);
    err.status = res.status;
    err.payload = json;
    throw err;
  }
  return json;
}

function networkError() {
  const err = new Error('Tidak dapat terhubung ke server. Pastikan backend berjalan, lalu coba lagi.');
  err.code = 'NETWORK_ERROR';
  return err;
}

/**
 * Uploads one image. Resolves with the backend data object:
 * { key, url, bucket, category, content_type, size, original_size, width, height }
 */
export async function uploadImage(file, category) {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('category', category);

  let res;
  try {
    res = await fetch(`${API_BASE}/api/uploads/image`, {
      method: 'POST',
      credentials: 'include',
      body: formData
    });
  } catch (_) {
    throw networkError();
  }
  const json = await parseResponse(res);
  return json.data;
}

/** Deletes one uploaded object by its object key or its public CDN URL. */
export async function deleteImage(keyOrUrl) {
  const value = String(keyOrUrl || '').trim();
  const body = /^https?:\/\//i.test(value) ? { url: value } : { key: value };

  let res;
  try {
    res = await fetch(`${API_BASE}/api/uploads/image`, {
      method: 'DELETE',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
  } catch (_) {
    throw networkError();
  }
  const json = await parseResponse(res);
  return json.data;
}
