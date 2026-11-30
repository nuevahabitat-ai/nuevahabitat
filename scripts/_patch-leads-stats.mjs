import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const panel = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'admin-panel.html');
let h = fs.readFileSync(panel, 'utf8');
if (!h.includes('admin-leads-stats.js')) {
  h = h.replace(
    '<script src="js/admin-leads-notify.js"></script>\n',
    '<script src="js/admin-leads-notify.js"></script>\n<script src="js/admin-leads-stats.js"></script>\n',
  );
}
if (!h.includes('renderLeadStats()')) {
  h = h.replace(
    '  renderLeadsCounts();\n  if (!list.length)',
    '  renderLeadsCounts();\n  if (typeof renderLeadStats === \'function\') renderLeadStats();\n  if (!list.length)',
  );
}
// Re-render stats when segment/canal/tipo filters change
if (!h.includes('renderLeadStats();') || h.split('renderLeadStats();').length < 3) {
  h = h.replace(
    /(_leadFilterSegment = [^;]+;[\s\S]*?renderLeadsView\(\);)/,
    (m) => (m.includes('renderLeadStats') ? m : m.replace('renderLeadsView();', 'renderLeadsView();\n    if (typeof renderLeadStats === \'function\') renderLeadStats();')),
  );
}
fs.writeFileSync(panel, h);
console.log('leads stats patch', h.includes('admin-leads-stats.js'), h.includes('renderLeadStats'));