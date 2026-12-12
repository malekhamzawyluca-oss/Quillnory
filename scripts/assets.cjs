const fs = require('node:fs');
const asset='app/assets/';
function assets(){
  const files=[
    ['@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2','dm.woff2'],
    ['markdown-it/dist/markdown-it.min.js','markdown.js'],
    ['pdfjs-dist/build/pdf.min.mjs','pdf.mjs'],
    ['pdfjs-dist/build/pdf.worker.min.mjs','pdf.worker.mjs']
  ];
  for(const [src,out] of files)fs.copyFileSync('node_modules/'+src,asset+out);
  fs.cpSync('node_modules/pdfjs-dist/standard_fonts',asset+'standard_fonts',{recursive:true});
  fs.cpSync('node_modules/pdfjs-dist/cmaps',asset+'cmaps',{recursive:true});
  const icons='panel-left plus search blocks layers settings-2 monitor chevron-right chevron-down message-circle-dashed ellipsis minus square x arrow-down paperclip sliders-horizontal arrow-up file-text arrow-up-right list-checks code-xml shield-check check copy columns-2 braces file-code-2 file-search-2 book-open clock-3 cpu circle-help circle-check rotate-ccw refresh-cw trash-2 pencil-line square-pen pencil download message-square app-window-maximize copy-check check-check triangle-alert undo-2 sparkles corner-down-left arrow-left arrow-right maximize-2 minimize-2 files list-ordered wand-sparkles badge-check folder-open database eye eye-off circle-pause book-marked settings cable file-stack text search-check align-left circle-stop laptop hard-drive monitor-check circle-plus notebook-pen lock-keyhole history quote lightbulb feather circle-dashed archive tag list-filter bug code file-braces wrench chevrons-up-down notebook-tabs scan-text list-todo book-open-check notebook workflow command chevrons-right play clipboard-check clipboard-list circle-arrow-right bookmark zap graduation-cap square-check-big git-compare-arrows file-diff list-restart list-check scroll-text clipboard-copy pin layout-dashboard panel-right calculator toggle-right shapes layout-list rocket book-copy keyboard link circle-dot circle repeat-2 rotate-cw'.split(' ');
  const paths={};
  for(const name of icons){
    const src='node_modules/lucide-static/icons/'+name+'.svg';
    if(!fs.existsSync(src))continue;
    paths[name]=fs.readFileSync(src,'utf-8').split(/<svg[^>]*>/)[1].split('</svg>')[0].trim();
  }
  fs.writeFileSync(asset+'icons.js','const glyphs='+JSON.stringify(paths)+';\n');
  const credits=['Quillnory '+require('../app/package.json').version+'\n\nThe local Ollama discovery, cloud-model filter and start-on-demand logic adapt local_provider.py from Kairo for Windows. Its scoped correction workflow inspired the memory editor. Ollama and model weights are separate installations with their own terms.\n\nThe Electron distribution includes its LICENSE and LICENSES.chromium.html beside the executable.'];
  credits.push('Kairo for Windows / Quillnory\n'+fs.readFileSync('licenses/Kairo-MIT.txt','utf8'));
  for(const dep of ['lucide-static','@fontsource-variable/dm-sans','markdown-it','entities','mdurl','uc.micro','linkify-it','punycode.js','argparse','pdfjs-dist']){
    const dir='node_modules/'+dep+'/';
    const license=fs.readdirSync(dir).find(s=>/^licen[cs]e/i.test(s));
    if(!license)throw Error('Missing license for '+dep);
    credits.push(dep+' '+JSON.parse(fs.readFileSync(dir+'package.json')).version+'\n'+fs.readFileSync(dir+license,'utf8'));
  }
  for(const file of ['standard_fonts/LICENSE_FOXIT','standard_fonts/LICENSE_LIBERATION','cmaps/LICENSE']){
    credits.push('PDF.js '+file+'\n'+fs.readFileSync('node_modules/pdfjs-dist/'+file,'utf8'));
  }
  fs.writeFileSync('app/NOTICES.txt',credits.join('\n\n=================================\n\n'));
}

assets();
