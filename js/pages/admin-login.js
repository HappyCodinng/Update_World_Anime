import { getCurrentAdmin, loginAdmin } from '../utils/auth.js';
import { applyBranding } from '../utils/branding.js';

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
    setFeedback('Fitur reset password belum tersedia. Hubungi administrator untuk bantuan akses akun.', '');
  });
}

function initForm() {
  const form = qs('admin-login-form');
  if (!form) return;
  let submitting = false;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (submitting) return;

    const identity = (qs('login-identity')?.value || '').trim();
    const passwordInput = qs('login-password');
    const password = passwordInput?.value || '';
    const submitBtn = form.querySelector('[type="submit"]');

    if (!identity || !password) {
      setFeedback('Email/Username dan password wajib diisi.', 'is-error');
      return;
    }

    submitting = true;
    if (submitBtn) submitBtn.disabled = true;
    try {
      // Backend sets the JWT as an HttpOnly cookie; the token itself is
      // never returned to or stored by this script.
      await loginAdmin(identity, password);

      // Verify the cookie-backed session before entering the dashboard.
      const admin = await getCurrentAdmin();
      if (!admin) {
        throw new Error('Login berhasil, tetapi sesi tidak dapat diverifikasi. Silakan coba lagi.');
      }

      setFeedback('Login berhasil. Mengalihkan ke Admin Console...', 'is-success');
      setTimeout(redirectToDashboard, 450);
    } catch (err) {
      setFeedback((err && err.message) || 'Login gagal. Periksa kembali email/username dan password Anda.', 'is-error');
    } finally {
      submitting = false;
      if (submitBtn) submitBtn.disabled = false;
      if (passwordInput) passwordInput.value = '';
    }
  });
}

async function init() {
  applyBranding().catch(() => {});
  // If a valid cookie-backed session already exists, go straight to dashboard.
  const existing = await getCurrentAdmin();
  if (existing) {
    redirectToDashboard();
    return;
  }
  initPasswordToggle();
  initForgotPassword();
  initForm();
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
