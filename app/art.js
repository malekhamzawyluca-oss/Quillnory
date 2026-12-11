'use strict';
// A closed, twisting ribbon. Project its threads individually, from the far side forward.
(()=>{
  const canvas=document.getElementById('silk'),ctx=canvas.getContext('2d');
  const tau=2*Math.PI;
  function draw(phase){
    const w=canvas.width,h=canvas.height;
    ctx.clearRect(0,0,w,h);
    ctx.save();ctx.translate(w/2,h/2);ctx.scale(3.45,3.45);ctx.rotate(-.26);
    const N=184,M=106,sections=[];
    for(let i=0;i<=N;i++){
      const u=i*tau/N,cu=Math.cos(u),su=Math.sin(u);
      const twist=1.5*u+.35+.23*Math.sin(phase);
      const r=68+10*Math.sin(3*u+phase*.35),z=32*Math.sin(2*u-.4+phase*.18);
      const cx=r*cu*1.1,cy=r*.67*su;
      const ct=Math.cos(twist),st=Math.sin(twist);
      const pts=[];
      for(let j=0;j<=M;j++){
        const angle=j*tau/M,radial=32*ct*Math.cos(angle)-10*st*Math.sin(angle);
        const depth=32*st*Math.cos(angle)+10*ct*Math.sin(angle);
        const x=cx+radial*cu,y=cy+radial*su*.74+(z+depth)*.57;
        pts.push([x,y,z+depth]);
      }
      sections.push({u,pts,z});
    }
    for(const s of sections.slice(0,N).map((s,i)=>({...s,next:sections[i+1]})).sort((a,b)=>a.z-b.z)){
      const t=s.u;
      for(let j=0;j<M;j++){
        const a=s.pts[j],b=s.next.pts[j],c=s.next.pts[j+1],d=s.pts[j+1];
        const v=j*tau/M;
        const hue=227+23*Math.sin(2*t+.6)+9*Math.cos(v+t)+4*Math.sin(phase);
        const light=54+10*Math.sin(3*t+v+.4)+12*Math.cos(v-1.2)+6*Math.sin(t*2)+4*(a[2]/60);
        ctx.beginPath();ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1]);ctx.lineTo(c[0],c[1]);ctx.lineTo(d[0],d[1]);ctx.closePath();
        ctx.fillStyle='hsla('+hue+',95%,'+light+'%,.27)';ctx.fill();
        ctx.beginPath();ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1]);
        ctx.lineWidth=j%4===0?.53:.29;ctx.strokeStyle='hsla('+hue+',98%,'+(light+(j%4===0?14:1))+'%,.76)';ctx.stroke();
      }
    }
    ctx.restore();
  }
  // Keep the detailed weave static. The compositor handles the gentle floating motion.
  draw(.45);
})();
