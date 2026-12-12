'use strict';
// These transformations run on pasted text only. No model output is executable.
function tidy(input,prefs) {
  const lines=input.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
  let items=lines;
  if(prefs.dedupe){
    const seen=new Set();
    items=lines.filter(s=>{const key=s.normalize('NFKC').toLowerCase();if(seen.has(key))return false;seen.add(key);return true});
  }
  if(prefs.order!=='original') items.sort(new Intl.Collator('en',{numeric:true,sensitivity:'base'}).compare);
  if(prefs.order==='za') items.reverse();
  return {answer:items.map((s,i)=>(prefs.format==='numbered'?(i+1)+'. ':prefs.format==='bullets'?'• ':'')+s).join('\n'),
    note:lines.length+' lines → '+items.length+' items · '+(lines.length-items.length)+' duplicates removed'};
}
function compare(left,right) {
  const a=left.replaceAll('\r\n','\n').split('\n'), b=right.replaceAll('\r\n','\n').split('\n');
  if(a.length>1000||b.length>1000) throw Error('Compare up to 1,000 lines per side.');
  const table=Array.from({length:a.length+1},()=>new Uint16Array(b.length+1));
  for(let i=a.length-1;i>=0;i--) for(let j=b.length-1;j>=0;j--)
    table[i][j]=a[i]===b[j]?1+table[i+1][j+1]:Math.max(table[i+1][j],table[i][j+1]);
  let i=0,j=0,minus=0,plus=0;const out=[];
  while(i<a.length||j<b.length) {
    if(i<a.length && a[i]===b[j]){out.push('  '+a[i++]);j++}
    else if(i<a.length && (j===b.length||table[i+1][j]>=table[i][j+1])){out.push('− '+a[i++]);minus++}
    else {out.push('+ '+b[j++]);plus++}
  }
  return {answer:out.join('\n'),note:plus||minus?plus+' added · '+minus+' removed':'The two texts match'};
}
function format(input){
  try{
    // Preserve original numeric spellings (including large IDs), repeated keys and string escapes.
    JSON.parse(input);
    let out='',depth=0,quoted=false,escaped=false,last='';
    for(const ch of input){
      if(quoted){out+=ch;if(escaped)escaped=false;else if(ch==='\\')escaped=true;else if(ch==='"')quoted=false;continue}
      if(/\s/.test(ch))continue;
      if('}]'.includes(ch)) depth--;
      if(depth>60) throw Error('The JSON is nested more than 60 levels deep.');
      if((/[[{,]/.test(last)&&!'}]'.includes(ch))||('}]'.includes(ch)&&!'{['.includes(last))) out+='\n'+'  '.repeat(depth);
      if('{['.includes(ch)) depth++;
      if(ch==='"')quoted=true;
      out+=ch===':'?': ':ch;last=ch;
    }
    return {answer:out,note:'Valid JSON · two-space indent'};
  }catch(e){return {answer:e.message,note:'Check your JSON',invalid:true}}
}
const {calculate}=require('./calculator.js');
const names={calc:'Calculator',list:'Clean a list',diff:'Compare text',json:'Format JSON'};
function transform(tool,input,other,prefs) {
  if(!Object.hasOwn(names,tool)) throw Error('Choose a local tool.');
  if(typeof input!=='string'||!input.trim()||typeof other!=='string')throw Error('Paste some text first.');
  if(input.length>50000||other.length>50000)throw Error('Use up to 50,000 characters per input.');
  const result=tool==='calc'?calculate(input):tool==='list'?tidy(input,prefs):tool==='diff'?compare(input,other):format(input);
  return {...result,name:names[tool],tool};
}
module.exports={transform,names};
