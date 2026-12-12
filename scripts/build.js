// "npm run build" / Build-Installer.bat: builds the signed installer, then files it in builds\<version>\.
// - signs with your private update key (%USERPROFILE%\.tauri\the-windows-book.key; never put it in the project)
// - tries again up to 2 times if the compiler crashes (this PC's CPU errors can crash rustc at random)
const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const root = path.join(__dirname, '..');
const key = process.env.TWB_UPDATE_KEY || path.join(os.homedir(), '.tauri', 'the-windows-book.key');
if (!fs.existsSync(key)) {
  console.error(`\nThe update signing key is missing: ${key}\nWithout it the book can't check that updates really come from you.`);
  process.exit(1);
}
const env = {
  ...process.env,
  RUST_MIN_STACK: '268435456',
  TAURI_SIGNING_PRIVATE_KEY: key,
  TAURI_SIGNING_PRIVATE_KEY_PASSWORD: process.env.TAURI_SIGNING_PRIVATE_KEY_PASSWORD || ''
};

// scripts/cpu-mask.txt (optional, this PC only): which CPU threads the compiler may use, as a hex mask.
// This PC's i9-14900KF logs hardware errors on P-cores 2 and 3 (threads 4–7), so its mask leaves them out.
const maskFile = path.join(__dirname, 'cpu-mask.txt');
const mask = fs.existsSync(maskFile) ? fs.readFileSync(maskFile, 'utf8').trim() : '';
const useMask = /^[0-9a-f]{1,16}$/i.test(mask);
if (useMask) console.log(`Building on CPU mask ${mask} (from scripts/cpu-mask.txt)`);

// CHANGELOG.md next to README.md, from the book's own changelog
spawnSync(process.execPath, [path.join(__dirname, 'changelog.js')], { stdio: 'inherit', cwd: root });

let ok = false;
for (let i = 1; i <= 3 && !ok; i++) {
  if (i > 1) console.log(`\nThe build failed — trying again (${i} of 3)…\n`);
  const r = useMask
    // start /affinity pins the build (and every compiler it starts); "exit !errorlevel!" passes its result back.
    // npx is a batch file: run it through its own "cmd /c" (and with no input) so no prompt is left waiting afterwards
    ? spawnSync('cmd.exe', ['/v:on', '/d', '/c', `start "" /b /wait /affinity ${mask} cmd /d /c npx tauri build & exit !errorlevel!`], { cwd: root, env, stdio: ['ignore', 'inherit', 'inherit'], windowsVerbatimArguments: true })
    : spawnSync('npx', ['tauri', 'build'], { cwd: root, env, stdio: 'inherit', shell: true });
  ok = r.status === 0;
}
if (!ok) { console.error('\nBUILD FAILED 3 times — see above.'); process.exit(1); }

const r = spawnSync(process.execPath, [path.join(__dirname, 'file-build.js')], { cwd: root, stdio: 'inherit' });
process.exit(r.status || 0);
