export function getAdminSession() {
  try {
    const raw = localStorage.getItem('uwa_admin_session');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setAdminSession(session) {
  localStorage.setItem('uwa_admin_session', JSON.stringify(session));
}

export function clearAdminSession() {
  localStorage.removeItem('uwa_admin_session');
}

export function requireAdminAuth() {
  const session = getAdminSession();
  if (!session) {
    const base = document.body.dataset.base || '.';
    window.location.replace(`${base}/pages/admin/login.html`);
    return null;
  }
  return session;
}

export function logoutAdmin() {
  clearAdminSession();
  const base = document.body.dataset.base || '.';
  window.location.href = `${base}/pages/admin/login.html`;
}
