// One-time helper: copies the PowerShell text out of the Electron engines into src-tauri/ps/
// so the Rust core runs exactly the same scripts. Run: node scripts/extract-ps.js
const Module = require('module'), fs = require('fs'), path = require('path');
const ref = path.join(__dirname, '..', 'reference-electron');
const orig = Module._load;
Module._load = function (req, parent, isMain) {
  if (req === 'electron') return { app: { getPath: () => '' }, ipcMain: { handle() {} }, shell: {}, screen: {}, dialog: {} };
  if (req === './security') return { single: (k, f) => f() };
  return orig.apply(this, arguments);
};
const tw = require(path.join(ref, 'tweaks.js'));
const ws = require(path.join(ref, 'winsettings.js'));
const out = path.join(__dirname, '..', 'src-tauri', 'ps');
const w = (n, s) => fs.writeFileSync(path.join(out, n), s.replace(/^\n/, ''), 'utf8');
w('tw_prelude.ps1', tw.PRELUDE);
for (const [k, v] of Object.entries(tw.JOBS)) w(`job_${k}.ps1`, v);
for (const [k, v] of Object.entries(ws.READ)) w(`read_${k}.ps1`, v);
const src = fs.readFileSync(path.join(ref, 'winsettings.js'), 'utf8');
// PRE and AUDIO_PRE are not exported: evaluate their template text the same way the file does
const PRE = eval('`' + /const PRE = `([\s\S]*?)`;/.exec(src)[1] + '`');
w('ws_pre.ps1', PRE);
w('ws_audio.ps1', `if (-not ('TwbAudio.Api' -as [type])) { Add-Type -TypeDefinition @'\n${ws.AUDIO_CS}\n'@ }\n`);
console.log(fs.readdirSync(out).join(' '));
