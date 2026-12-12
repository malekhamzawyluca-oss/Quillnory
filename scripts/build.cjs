'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const resedit = require('resedit');
const appInfo = require('../app/package.json');

if (process.platform !== 'win32' || process.arch !== 'x64') {
  throw new Error('Build the portable Windows release using x64 Node on Windows.');
}

const runtime = path.dirname(require('electron'));
const dist = path.resolve('dist');
fs.mkdirSync(dist, { recursive: true });
const staging = fs.mkdtempSync(path.join(dist, 'stage-'));
const bundle = path.join(staging, 'Quillnory');

function writeExecutable() {
  const exe = resedit.NtExecutable.from(fs.readFileSync(path.join(runtime, 'electron.exe')));
  const resources = resedit.NtExecutableResource.from(exe);
  const icon = resedit.Data.IconFile.from(fs.readFileSync('app/assets/quillnory.ico'));
  resedit.Resource.IconGroupEntry.replaceIconsForResource(
    resources.entries, 1, 1033, icon.icons.map(item => item.data)
  );
  const version = resedit.Resource.VersionInfo.fromEntries(resources.entries)[0];
  const [major, minor, patch] = appInfo.version.split('-')[0].split('.').map(Number);
  version.setFileVersion(major, minor, patch, 0, 1033);
  version.setProductVersion(major, minor, patch, 0, 1033);
  version.setStringValues({ lang: 1033, codepage: 1200 }, {
    CompanyName: 'Quillnory contributors', ProductName: 'Quillnory', FileDescription: 'Quillnory',
    OriginalFilename: 'Quillnory.exe', InternalName: 'Quillnory',
    LegalCopyright: 'Quillnory contributors 2026. Includes Electron, Copyright (c) GitHub, Inc.'
  });
  version.outputToResourceEntries(resources.entries);
  resources.outputResource(exe);
  fs.writeFileSync(path.join(bundle, 'Quillnory.exe'), Buffer.from(exe.generate()));
}

try {
  fs.mkdirSync(bundle);
  for (const file of fs.readdirSync(runtime)) {
    if (file === 'resources' || file === 'electron.exe') continue;
    fs.cpSync(path.join(runtime, file), path.join(bundle, file), { recursive: true });
  }
  writeExecutable();
  const appDest = path.join(bundle, 'resources', 'app');
  fs.mkdirSync(appDest, { recursive: true });
  // Only the shipped application and public assets belong in the binary release.
  const appFiles = ['package.json','main.cjs','preload.cjs','core.cjs','tools.cjs',
    'index.html','quillnory.css','quillnory.js','art.js','document-search.js','source.js','chat.js','prompts.js','NOTICES.txt',
    'context.cjs','calculator.js','evidence.js','routines.cjs','workflows.js','desk.css'];
  const assets = ['quillnory.ico','mark.svg','icons.js','dm.woff2','markdown.js',
    'pdf.mjs','pdf.worker.mjs','standard_fonts','cmaps'];
  for (const file of appFiles) fs.copyFileSync(path.join('app',file), path.join(appDest,file));
  for (const file of assets) fs.cpSync(path.join('app','assets',file), path.join(appDest,'assets',file), {recursive:true});
  fs.copyFileSync('LICENSE', path.join(bundle,'LICENSE-Quillnory.txt'));
  fs.copyFileSync('docs/QUICKSTART.txt', path.join(bundle,'START HERE.txt'));

  const zipName = 'Quillnory-'+appInfo.version+'-windows-x64.zip';
  const temporaryZip = path.join(staging, zipName);
  execFileSync(path.join(process.env.SystemRoot,'System32','tar.exe'),
    ['-a','-cf',temporaryZip,'-C',staging,'Quillnory'], {stdio:'inherit'});
  const output = path.join(dist,zipName);
  fs.copyFileSync(temporaryZip,output);
  const hash = crypto.createHash('sha256').update(fs.readFileSync(output)).digest('hex');
  fs.writeFileSync(output+'.sha256', hash+'  '+zipName+'\n');
  console.log(output);
} finally {
  // This is the unique temporary directory allocated by this build.
  fs.rmSync(staging,{recursive:true,force:true});
}
