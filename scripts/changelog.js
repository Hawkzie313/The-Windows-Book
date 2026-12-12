// Writes CHANGELOG.md (next to README.md) from the changelog in the book itself (src/menu10.js), newest first.
// Runs at the start of every "npm run build"; also: node scripts/changelog.js
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const src = fs.readFileSync(path.join(root, 'src', 'menu10.js'), 'utf8');
const start = src.indexOf('const CHANGELOG = [');
const end = src.indexOf('\n  ];', start);
if (start < 0 || end < 0) { console.error('CHANGELOG not found in src/menu10.js'); process.exit(1); }
// the list is plain data (strings, numbers): read it without running the page's code
const list = new Function(`return ${src.slice(start + 'const CHANGELOG = '.length, end + 4)}`)();

const lines = ['# The Windows Book — Changelog', '', 'Every version from the newest to the first. The same list is in the book under About.', ''];
for (const r of list) {
  lines.push(`## ${r.v}${r.title ? ` — ${r.title}` : ''}`, '');
  if (r.date) lines.push(`*${r.date}*`, '');
  for (const it of r.items || []) lines.push(`- ${it}`);
  lines.push('');
}
fs.writeFileSync(path.join(root, 'CHANGELOG.md'), lines.join('\n'));
console.log(`CHANGELOG.md: ${list.length} versions`);
