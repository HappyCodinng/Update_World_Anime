import { icons } from './icons.js';

export function renderPublicFooter() {
  const root = document.getElementById('footer-root');
  if (!root) return;
  const base = document.body.dataset.base || '.';
  const year = new Date().getFullYear();
  root.innerHTML = `
    <footer class="site-footer" aria-label="Footer">
      <div class="footer-grid">
        <div class="footer-brand-col">
          <div class="footer-brand">
            <span class="brand-mark"><img src="${base}/assets/images/logo.svg" alt="Update World Anime logo"></span>
            <div>
              <div class="footer-brand-title">Update World Anime</div>
              <p class="footer-desc">Your calm destination for anime updates, birthdays, and community recommendations.</p>
            </div>
          </div>
        </div>

        <div class="footer-col">
          <h3 class="footer-col-title">Community</h3>
          <div class="footer-socials" aria-label="Social media">
            <a class="social-link" href="https://www.tiktok.com/@update_world_anime?is_from_webapp=1&amp;sender_device=pc" target="_blank" rel="noopener noreferrer" aria-label="TikTok" title="TikTok">${icons.tiktok}</a>
            <a class="social-link" href="https://whatsapp.com/channel/0029VatuFgXKmCPJcSdJL01r" target="_blank" rel="noopener noreferrer" aria-label="WhatsApp Channel" title="WhatsApp Channel">${icons.whatsapp}</a>
            <a class="social-link" href="https://discord.gg/pU7WCVV6q" target="_blank" rel="noopener noreferrer" aria-label="Discord Server" title="Discord">${icons.discord}</a>
          </div>
          <p class="footer-copy">© ${year} Update World Anime.<br>Built for anime fans.</p>
        </div>
      </div>
    </footer>
  `;
}
