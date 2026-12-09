import { getAdminSession, setAdminSession } from '../utils/auth.js';

const DEMO_USER = {
  username: 'admin',
  email: 'admin@updateworldanime.com',
  password: 'admin123',
  name: 'Admin',
  role: 'Administrator'
};

function qs(id) { return document.getElementById(id); }

function setFeedback(message, type = '') {
  const el = qs('login-feedback');
  if (!el) return;
  el.textContent = message;
  el.className = `form-feedback ${type}`.trim();
}

function redirectToDashboard() {
  const base = document.body.dataset.base || '../..';
  window.location.href = `${base}/pages/admin/index.html`;
}

function initPasswordToggle() {
  const btn = qs('toggle-password');
  const input = qs('login-password');
  if (!btn || !input) return;
  btn.addEventListener('click', () => {
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    btn.setAttribute('aria-pressed', String(show));
    btn.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
    const eye = btn.querySelector('.icon-eye');
    const eyeOff = btn.querySelector('.icon-eye-off');
    if (eye) eye.style.display = show ? 'none' : 'block';
    if (eyeOff) eyeOff.style.display = show ? 'block' : 'none';
  });
}

function initForgotPassword() {
  const link = qs('forgot-password-link');
  if (!link) return;
  link.addEventListener('click', (e) => {
    e.preventDefault();
    setFeedback('Fitur reset password akan tersedia saat backend/auth nyata sudah terhubung. Untuk demo, gunakan akun admin / admin123.', '');
  });
}

function initForm() {
  const form = qs('admin-login-form');
  if (!form) return;
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const identity = (qs('login-identity')?.value || '').trim();
    const password = (qs('login-password')?.value || '').trim();
    const remember = !!qs('remember-me')?.checked;

    if (!identity || !password) {
      setFeedback('Email/Username dan password wajib diisi.', 'is-error');
      return;
    }

    const idLower = identity.toLowerCase();
    const validIdentity = idLower === DEMO_USER.username || idLower === DEMO_USER.email;
    const validPassword = password === DEMO_USER.password;

    if (!validIdentity || !validPassword) {
      setFeedback('Kredensial tidak valid. Coba username: admin dan password: admin123 (demo).', 'is-error');
      return;
    }

    const session = {
      name: DEMO_USER.name,
      role: DEMO_USER.role,
      username: DEMO_USER.username,
      email: DEMO_USER.email,
      remember,
      loggedInAt: new Date().toISOString()
    };
    // Simulasi login: session disimpan di localStorage (berfungsi di browser).
    // Keamanan nyata (hash password, server session/JWT) akan ditambahkan saat backend ada.
    setAdminSession(session);
    setFeedback('Login berhasil. Mengalihkan ke Admin Console...', 'is-success');
    setTimeout(redirectToDashboard, 450);
  });
}

function init() {
  // If already logged in, go straight to dashboard.
  const existing = getAdminSession();
  if (existing) {
    redirectToDashboard();
    return;
  }
  initPasswordToggle();
  initForgotPassword();
  initForm();
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
