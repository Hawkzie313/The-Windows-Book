// After "tauri build": files the new installer in builds\<version>\ with
//   - its signature INSIDE the .exe (at the end; Windows and the installer ignore it), so only the .exe
//     has to be shared — the book (0.4.9+) only installs installers signed with your key
//   - a .sig of the finished .exe — for books older than 0.4.9 and for GitHub (latest.json)
//   - latest.json           — what the book reads from GitHub to find a new version (made when updateRepo is set)
//   - build-info.txt        — date, size, SHA-256 and how to publish it
// Run by scripts/build.js ("npm run build", Build-Installer.bat). Can also be run on its own.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const root = path.join(__dirname, '..');
const { spawnSync } = require('child_process');
const os = require('os');
const { version, productName } = JSON.parse(fs.readFileSync(path.join(root, 'src-tauri', 'tauri.conf.json'), 'utf8'));
const name = `${productName}_${version}_x64-setup.exe`;
const nsis = path.join(root, 'src-tauri', 'target', 'release', 'bundle', 'nsis');
const src = path.join(nsis, name);
if (!fs.existsSync(src)) { console.error(`No installer found: ${src}`); process.exit(1); }
const sigSrc = src + '.sig';
if (!fs.existsSync(sigSrc) || fs.statSync(sigSrc).mtimeMs + 60000 < fs.statSync(src).mtimeMs) {
  console.error('The installer was not signed (no fresh .sig). Build with "npm run build", which signs it.'); process.exit(1);
}

const dir = path.join(root, 'builds', version);
const dest = path.join(dir, name);
const again = fs.existsSync(dest);
fs.mkdirSync(dir, { recursive: true });
// [installer][its signature][u32 length][TWBSIG01]
const inner = fs.readFileSync(sigSrc, 'utf8').trim();
const sigBytes = Buffer.from(inner, 'utf8');
const len = Buffer.alloc(4); len.writeUInt32LE(sigBytes.length);
fs.writeFileSync(dest, Buffer.concat([fs.readFileSync(src), sigBytes, len, Buffer.from('TWBSIG01', 'ascii')]));
// sign the finished .exe as well (older books and GitHub check the whole file against a .sig)
const key = process.env.TWB_UPDATE_KEY || path.join(os.homedir(), '.tauri', 'the-windows-book.key');
if (fs.existsSync(dest + '.sig')) fs.rmSync(dest + '.sig');
const env = { ...process.env };
for (const k of Object.keys(env)) if (k.startsWith('TAURI_SIGNING')) delete env[k];
const sr = spawnSync(process.execPath, [require.resolve('@tauri-apps/cli/tauri.js', { paths: [root] }), 'signer', 'sign',
  '--private-key-path', key, '--password', process.env.TAURI_SIGNING_PRIVATE_KEY_PASSWORD || '', '--app-version', version, dest],
  { cwd: root, env, stdio: ['ignore', 'ignore', 'inherit'] });
if (sr.status !== 0 || !fs.existsSync(dest + '.sig')) { console.error('Could not sign the finished installer (.sig).'); process.exit(1); }
const sig = fs.readFileSync(dest + '.sig', 'utf8').trim();

// release notes = this version's entry in the About changelog (menu10.js)
let notes = '';
try {
  const m10 = fs.readFileSync(path.join(root, 'src', 'menu10.js'), 'utf8');
  const i = m10.indexOf(`{ v: '${version}'`);
  if (i >= 0) {
    const block = m10.slice(i, m10.indexOf('] }', i));
    const title = (block.match(/title: '((?:[^'\\]|\\.)*)'/) || [])[1] || '';
    const items = [...block.slice(block.indexOf('items:')).matchAll(/'((?:[^'\\]|\\.)*)'/g)].map((x) => '• ' + x[1].replace(/\\'/g, "'"));
    notes = [title, ...items].filter(Boolean).join('\n');
  }
} catch {}

// latest.json for GitHub. GitHub turns spaces in file names into dots when you upload.
let repo = '';
try { repo = JSON.parse(fs.readFileSync(path.join(root, 'windowsbook.config.json'), 'utf8')).updateRepo || ''; } catch {}
const ghName = name.replace(/ /g, '.');
const latest = path.join(dir, 'latest.json');
if (/^[\w.-]{1,60}\/[\w.-]{1,100}$/.test(repo)) {
  fs.writeFileSync(latest, JSON.stringify({
    version, notes, pub_date: new Date().toISOString(),
    platforms: { 'windows-x86_64': { signature: sig, url: `https://github.com/${repo}/releases/download/v${version}/${ghName}` } }
  }, null, 2));
} else if (fs.existsSync(latest)) fs.rmSync(latest);

const data = fs.readFileSync(dest);
const sha = crypto.createHash('sha256').update(data).digest('hex').toUpperCase();
fs.writeFileSync(path.join(dir, 'build-info.txt'), [
  `${productName} ${version}`,
  `Built:   ${fs.statSync(src).mtime.toLocaleString('en-GB')}`,
  `File:    ${name}`,
  `Size:    ${(data.length / 1048576).toFixed(2)} MB`,
  `SHA-256: ${sha}`,
  '',
  'Share or update with just the .exe: its signature is inside it (books 0.4.9 and newer).',
  'Books older than 0.4.9 also need the .sig next to the .exe, once, to update to this version.',
  repo ? `Publish on GitHub: make a release with the tag v${version} in ${repo} and upload all three:\n  ${name}\n  ${name}.sig\n  latest.json\nEvery installed book then finds it by itself.`
       : 'GitHub: set "updateRepo" in windowsbook.config.json and build again. Then latest.json is made here too.',
  ''
].join('\r\n'));

console.log(`\n${again ? 'Replaced' : 'Saved'}: builds\\${version}\\${name} (+ .sig${repo ? ', latest.json' : ''})`);
