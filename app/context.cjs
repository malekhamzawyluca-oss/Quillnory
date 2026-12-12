'use strict';

const {key,label} = require('./evidence.js');
const bytes = Buffer.byteLength;
const stopWords = new Set('the a can but for and there with what that this now are has have could how files file documents document compare differences between from lines details using cite give each about these which does both please should when where their which notes sources summarize'.split(' '));

function termsOf(query) {
  return [...new Set(query.normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{M}\p{N}_-]{1,70}/gu)||[])]
    .filter(t=>!stopWords.has(t)).slice(0,32);
}

// Choose relevant lines before nearby context, then spread spare room across
// the text. Preserve source line numbers even across omitted passages.
function sourceText(file, query, budget=14400, index=0, count=1) {
  const lines = file.text.split('\n'), terms = termsOf(query);
  let cost=0;
  const ranked=[];
  for (let i=0;i<lines.length;i++) {
    const line=lines[i];
    if (!line.trim()) continue;
    const prefix='['+key(index,i+1,count)+'] ';
    cost+=bytes(prefix)+bytes(line)+1;
    ranked.push({i,prefix,line,score:0,offset:0});
  }
  if (cost<=budget) return {excerpt:ranked.map(v=>v.prefix+v.line).join('\n'), partial:false,
    lines:ranked.map(v=>v.i+1),sent:new Map(ranked.map(v=>[v.i+1,v.line]))};
  if (terms.length) {
    const freq = new Uint32Array(terms.length);
    for (const row of ranked) {
      const lower=row.line.normalize('NFKC').toLowerCase();
      for (let j=0;j<terms.length;j++) {
        const pos=lower.indexOf(terms[j]);
        if (pos<0) continue;
        if (!row.hits) row.hits=[];
        row.hits.push([j,pos]);
        freq[j]++;
      }
    }
    for (const row of ranked) {
      let best=0;
      for (const [j,pos] of row.hits||[]) {
        const weight=1+Math.log((1+ranked.length)/(1+freq[j]));
        row.score+=weight;
        if (weight>best) {row.offset=pos;best=weight}
      }
      row.score/=1+Math.min(row.line.length/3000,.4);
    }
  }
  const included=new Map(), sent=new Map();
  let left=budget;
  function add(row) {
    if (!row || included.has(row.i) || left<24) return;
    const limit=Math.min(1800,left-bytes(row.prefix)-1);
    let value=row.line;
    let visible=value;
    if (bytes(value)>limit) {
      const start=Math.max(0,row.offset-Math.min(300,Math.floor(limit/7)));
      visible=Buffer.from(value.slice(start,start+limit)).subarray(0,limit-6).toString().replace(/\uFFFD$/,'');
      value=(start?'…':'')+visible+(start+visible.length<row.line.length?'…':'');
    }
    const s=row.prefix+value;
    if (bytes(s)+1>left) return;
    included.set(row.i,s);
    sent.set(row.i+1,visible);
    left-=bytes(s)+1;
  }
  const best=ranked.filter(v=>v.score>0).sort((a,b)=>b.score-a.score).slice(0,40);
  best.slice(0,4).forEach(add);
  add(ranked[0]);
  add(ranked.at(-1));
  const byIndex=new Map(ranked.map(v=>[v.i,v]));
  for(const row of best) {
    if(left<24)break;
    add(row);add(byIndex.get(row.i-1));add(byIndex.get(row.i+1));
  }
  for(let i=1;i<=14&&left>24;i++)add(ranked[Math.floor(i*ranked.length/15)]);
  for(const row of ranked) {if(left<24) break;add(row)}
  const shown=[...included.keys()].sort((a,b)=>a-b);
  return {excerpt:shown.map(i=>included.get(i)).join('\n'),partial:true,lines:shown.map(i=>i+1),sent};
}

function material(files,query) {
  if (!files.length) return {text:'',sourceLines:[],partial:false};
  // Divide the input fairly, redistributing unused space from shorter files.
  let remaining=14400;
  const parts=Array(files.length);
  const order=files.map((f,i)=>({i,size:bytes(f.text)})).sort((a,b)=>a.size-b.size);
  for (let rank=0;rank<order.length;rank++) {
    const i=order[rank].i;
    const budget=Math.floor(remaining/(order.length-rank));
    parts[i]=sourceText(files[i],query,budget,i,files.length);
    remaining-=bytes(parts[i].excerpt);
  }
  return {
    text:parts.map((p,i)=>'Source '+label(i)+' '+JSON.stringify(files[i].name)+'\n'+p.excerpt).join('\n\n'),
    sourceLines:parts.map(p=>p.lines), partial:parts.some(p=>p.partial),sent:parts.map(p=>p.sent)
  };
}
module.exports={sourceText,material};
