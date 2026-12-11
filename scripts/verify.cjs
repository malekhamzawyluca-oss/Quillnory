'use strict';

const assert = require('node:assert/strict');
const {execFileSync} = require('node:child_process');
const {createHash} = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const {version} = require('../app/package.json');

const root = path.resolve(__dirname, '..');
const name = 'Quillnory-' + version + '-windows-x64.zip';
const zip = path.join(root, 'dist', name);
const digest = createHash('sha256').update(fs.readFileSync(zip)).digest('hex');
assert.equal(fs.readFileSync(zip + '.sha256', 'utf8').trimEnd(), digest + '  ' + name,
  'Wrong archive name or SHA-256 checksum');
console.log('PASS  SHA-256 ' + digest);

const temp = fs.mkdtempSync(path.join(root, 'dist', 'verify-'));
try {
  execFileSync(path.join(process.env.SystemRoot, 'System32', 'tar.exe'),
    ['-xf', zip, '-C', temp], {stdio: 'inherit', windowsHide: true});
  const bundle = path.join(temp, 'Quillnory');
  const resources = path.join(bundle, 'resources');
  const app = path.join(resources, 'app');
  const exe = path.join(bundle, 'Quillnory.exe');
  for (const file of ['Quillnory.exe', 'LICENSE', 'LICENSES.chromium.html',
    'LICENSE-Quillnory.txt', 'START HERE.txt', 'resources/app/NOTICES.txt']) {
    assert.ok(fs.statSync(path.join(bundle, file)).size, 'Empty file in ZIP: ' + file);
  }
  for (const file of fs.readdirSync(path.join(root, 'app'), {recursive: true})) {
    const source = path.join(root, 'app', file);
    if (!fs.statSync(source).isFile()) continue;
    assert.ok(fs.readFileSync(source).equals(fs.readFileSync(path.join(app, file))),
      'Packaged file differs from source: ' + file);
  }
  console.log('PASS  Desktop files, generated assets and notices');

  // Use the desktop runtime and its own app files. Windows GUI processes may
  // return to PowerShell before $LASTEXITCODE has been set.
  const test = path.join(resources, 'tests', 'check.cjs');
  fs.mkdirSync(path.dirname(test));
  fs.copyFileSync(path.join(root, 'tests', 'check.cjs'), test);
  execFileSync(exe, [test], {
    cwd: bundle, stdio: 'inherit', windowsHide: true, timeout: 60000,
    env: {...process.env, ELECTRON_RUN_AS_NODE: '1'}
  });
  console.log('PASS  Packaged desktop runtime exited successfully');
} finally {
  fs.rmSync(temp, {recursive: true, force: true, maxRetries: 3});
}
