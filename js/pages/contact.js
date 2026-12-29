import { renderPublicSidebar } from '../components/sidebar-public.js';
import { renderPublicTopbar } from '../components/topbar-public.js';
import { renderPublicFooter } from '../components/footer-public.js';
import { initShell } from '../app.js';

// WhatsApp Click-to-Chat destination (international format, no '+', spaces,
// or dashes). Change this single value if the number ever needs replacing.
const WHATSAPP_NUMBER = '6289654235708';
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

    const whatsappMessage = [
      'Halo Min!',
      '',
      'Saya ingin menghubungi Anda melalui website.',
      '',
      `Name: ${name}`,
      `Email: ${email}`,
      `Subject: ${subject}`,
      '',
      'Message:',
      message,
      '',
      'Terima kasih.'
    ].join('\n');
    const whatsappUrl = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(whatsappMessage)}`;
    const opened = window.open(whatsappUrl, '_blank', 'noopener');
    if (!opened) {
      setFeedback('Popup WhatsApp diblokir browser. Izinkan popup lalu coba lagi.', 'is-error');
      return;
    }
    form.reset();
    setFeedback('Membuka WhatsApp… Tekan tombol Send di WhatsApp untuk mengirim pesan.', 'is-success');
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
