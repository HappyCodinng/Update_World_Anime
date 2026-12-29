/* Simple localStorage-backed store for admin CRUD.
   - Seeds from default data on first use.
   - This is a browser-side simulation (not secure server storage). */

const PREFIX = 'uwa_';

// One-time purge of legacy dummy/example data seeded by earlier builds.
// Only UWA app-data keys are removed (never the whole localStorage, theme,
// or auth state); the flag prevents re-purging data added afterwards.
const LEGACY_DUMMY_KEYS = [
  'anime',
  'characters',
  'seiyuu',
  'recommendations',
  'poster_templates_character',
  'poster_templates_seiyuu',
  'caption_templates_character',
  'caption_templates_seiyuu',
  'activity',
  'contact_messages'
];
const DUMMY_PURGE_FLAG = 'uwa_dummy_purge_v1';

function purgeLegacyDummyData() {
  try {
    if (localStorage.getItem(DUMMY_PURGE_FLAG)) return;
    for (const key of LEGACY_DUMMY_KEYS) {
      localStorage.removeItem(PREFIX + key);
    }
    localStorage.setItem(DUMMY_PURGE_FLAG, '1');
  } catch (_) {}
}

purgeLegacyDummyData();

function read(key, fallback) {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    if (!raw) return structuredClone(fallback);
    return JSON.parse(raw);
  } catch {
    return structuredClone(fallback);
  }
}

function write(key, value) {
  localStorage.setItem(PREFIX + key, JSON.stringify(value));
}

export function getStore(key, fallback) {
  const existing = localStorage.getItem(PREFIX + key);
  if (!existing) {
    write(key, fallback);
    return structuredClone(fallback);
  }
  return read(key, fallback);
}

export function setStore(key, value) {
  write(key, value);
  return value;
}

export function uid(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function nowLabel() {
  const d = new Date();
  return d.toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export function pushActivity(text) {
  const list = getStore('activity', []);
  list.unshift({ id: uid('act'), text, at: new Date().toISOString() });
  setStore('activity', list.slice(0, 20));
  return list;
}

export function getActivity() {
  return getStore('activity', []);
}

export function timeAgo(iso) {
  const d = new Date(iso);
  const diff = Math.max(0, Date.now() - d.getTime());
  const min = Math.floor(diff / 60000);
  if (min < 1) return 'Just now';
  if (min < 60) return `${min} min ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr} hour${hr > 1 ? 's' : ''} ago`;
  const day = Math.floor(hr / 24);
  return `${day} day${day > 1 ? 's' : ''} ago`;
}
