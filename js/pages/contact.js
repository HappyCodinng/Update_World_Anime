import { renderPublicSidebar } from '../components/sidebar-public.js';
import { renderPublicTopbar } from '../components/topbar-public.js';
import { renderPublicFooter } from '../components/footer-public.js';
import { initShell } from '../app.js';

const STORAGE_KEY = 'uwa_contact_messages';

function getMessages(){
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]'); } catch { return []; }
}
function saveMessage(msg){
  const list = getMessages();
  list.unshift(msg);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
}
function isEmail(v){ return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v); }
function setFeedback(text, type=''){
  const el = document.getElementById('contact-feedback');
  if (!el) return;
  el.textContent = text;
  el.className = `form-feedback ${type}`.trim();
}

function initForm(){
  const form = document.getElementById('contact-form');
  if (!form) return;
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = document.getElementById('contact-name')?.value.trim() || '';
    const email = document.getElementById('contact-email')?.value.trim() || '';
    const subject = document.getElementById('contact-subject')?.value.trim() || '';
    const message = document.getElementById('contact-message')?.value.trim() || '';

    if (!name || !email || !subject || !message) {
      setFeedback('Semua field wajib diisi.', 'is-error');
      return;
    }
    if (!isEmail(email)) {
      setFeedback('Format email tidak valid.', 'is-error');
      return;
    }
    if (message.length < 10) {
      setFeedback('Pesan terlalu singkat. Mohon isi minimal 10 karakter.', 'is-error');
      return;
    }

    // Simulasi pengiriman: disimpan ke localStorage agar fitur benar-benar berfungsi.
    // Pengiriman email/server-side akan dibuat saat backend tersedia.
    saveMessage({ id: 'msg_' + Date.now(), name, email, subject, message, createdAt: new Date().toISOString(), isRead: false });
    form.reset();
    setFeedback('Pesan berhasil dikirim (disimpan secara lokal). Terima kasih! Untuk pengiriman email sungguhan, fitur ini akan dihubungkan ke backend.', 'is-success');
  });
}

function init() {
  renderPublicSidebar('contact');
  renderPublicTopbar({ searchPlaceholder: 'Search anime, characters, or seiyuu...' });
  renderPublicFooter();
  initShell();
  initForm();
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
