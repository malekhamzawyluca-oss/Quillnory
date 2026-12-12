'use strict';

// A small decimal expression grammar. Values remain rational until display.
// No JavaScript evaluation, file access, variables or function calls.
function calculate(expression) {
  if(typeof expression!=='string'||!expression.trim())throw Error('Type an expression first.');
  if(expression.length>600)throw Error('Use an expression up to 600 characters.');
  const text=expression.trim().replace(/^=/,'').replaceAll('×','*').replaceAll('÷','/').replaceAll('−','-');
  const parts=text.match(/\d+(?:\.\d*)?|\.\d+|\S/gu)||[];
  if(parts.length>180)throw Error('Try a shorter calculation.');
  let pos=0;
  function reduce(n,d=1n){
    if(!d)throw Error('Division by zero is undefined.');
    if(d<0n){n=-n;d=-d}
    if(n.toString().length>900||d.toString().length>900)throw Error('That value is too large to display.');
    let a=n<0n?-n:n,b=d;
    while(b)[a,b]=[b,a%b];
    return [n/a,d/a];
  }
  function atom(){
    const token=parts[pos++];
    if(token==='('){
      const value=sum();
      if(parts[pos++]!==')')throw Error('Add a closing parenthesis.');
      return value;
    }
    if(!token||!/^[\d.]+$/.test(token)||token==='.')throw Error('Use numbers, parentheses and + − × ÷ ^ operators.');
    if(token.length>80)throw Error('Use up to 80 characters per number.');
    const [whole,fraction='']=token.split('.');
    return reduce(BigInt(whole+fraction),10n**BigInt(fraction.length));
  }
  function power(){
    if(parts[pos]==='+'||parts[pos]==='-'){
      const minus=parts[pos++]==='-';
      const [n,d]=power();return [minus?-n:n,d];
    }
    const [a,b]=atom();
    if(parts[pos]!=='^')return [a,b];
    pos++;
    const [x,y]=power();
    if(y!==1n||x>30n||x< -30n)throw Error('Use whole-number powers from −30 to 30.');
    if(!x&&!a)throw Error('Zero to the power zero is undefined here.');
    return x<0n?reduce(b**(-x),a**(-x)):reduce(a**x,b**x);
  }
  function product(){
    let [a,b]=power();
    while(parts[pos]==='*'||parts[pos]==='/'){
      const divide=parts[pos++]==='/';
      const [c,d]=power();
      [a,b]=divide?reduce(a*d,b*c):reduce(a*c,b*d);
    }
    return [a,b];
  }
  function sum(){
    let [a,b]=product();
    while(parts[pos]==='+'||parts[pos]==='-'){
      const add=parts[pos++]==='+';
      const [c,d]=product();
      [a,b]=reduce(a*d+(add?b*c:-b*c),b*d);
    }
    return [a,b];
  }
  const [n,d]=sum();
  if(pos!==parts.length)throw Error('Check the operators and parentheses.');
  const sign=n<0n?'-':'',magnitude=n<0n?-n:n;
  const scale=10n**12n, exact=(magnitude*scale)%d===0n;
  const digits=((magnitude*scale+d/2n)/d).toString().padStart(13,'0');
  const decimal=(digits.slice(0,-12)+'.'+digits.slice(-12)).replace(/\.?0+$/,'');
  const answer=(decimal==='0'?'':sign)+decimal;
  return exact?{answer,note:'Exact result'}:
    {answer:n+' / '+d,note:'Approximately '+answer+' · exact fraction below'};
}
if(typeof module!=='undefined')module.exports={calculate};
