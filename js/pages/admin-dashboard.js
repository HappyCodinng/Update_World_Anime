import { renderAdminSidebar } from '../components/sidebar-admin.js';
import { renderAdminTopbar } from '../components/topbar-admin.js';
 { initShell } from '../app.js';
import { requireAdminAuth } from '../utils/auth.js';

function init() {
  const session = requireAdminAuth();
  if (!session) return;
  renderAdminSidebar('admin-dashboard');
  renderAdminTopbar({ showSearch: true, searchPlaceholder: 'Search admin records...' });
  renderPublicFooter();
  initShell();
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
