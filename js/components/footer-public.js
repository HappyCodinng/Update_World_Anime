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
          <h3 class="footer-col-title">Quick Links</h3>
          <nav class="footer-links" aria-label="Quick links">
            <a href="${base}/index.html">Home</a>
            <a href="${base}/pages/anime-airing.html">Anime Airing</a>
            <a href="${base}/pages/weekly-recommendations.html">Recommendations</a>
            <a href="${base}/pages/anime-database.html">Anime Database</a>
            <a href="${base}/pages/about.html">About Us</a>
          </nav>
        </div>
        <div class="footer-col">
          <h3 class="footer-col-title">Community</h3>
          <div class="footer-socials" aria-label="Social media">
            <a class="social-link" href="#" aria-label="Instagram" title="Instagram">${icons.instagram}</a>
            <a class="social-link" href="#" aria-label="X / Twitter" title="X">${icons.x}</a>
            <a class="social-link" href="#" aria-label="YouTube" title="YouTube">${icons.youtube}</a>
          </div>
          <p class="footer-copy">© ${year} Update World Anime.<br>Built for anime fans.</p>
        </div>
      </div>
    </footer>
  `;
}
