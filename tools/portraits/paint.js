// Portraits: paint over the 1600px model render in 800-unit coordinates, then reduce to N×N pixels and a small palette.
const N=224,hx=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
const load=s=>new Promise(r=>{const i=new Image();i.onload=()=>r(i);i.src=s});
const ramp=(cols,t)=>{t=Math.max(0,Math.min(1,t))*(cols.length-1);const i=Math.min(cols.length-2,Math.floor(t)),f=t-i,a=hx(cols[i]),b=hx(cols[i+1]);return a.map((v,k)=>v+(b[k]-v)*f)};
const path=p=>{const q=new Path2D();p.forEach(([x,y],i)=>i?q.lineTo(x,y):q.moveTo(x,y));q.closePath();return q};
// smooth closed shape through points
const blob=p=>{const q=new Path2D(),m=(a,b)=>[(a[0]+b[0])/2,(a[1]+b[1])/2];let s=m(p[p.length-1],p[0]);q.moveTo(...s);p.forEach((a,i)=>q.quadraticCurveTo(...a,...m(a,p[(i+1)%p.length])));q.closePath();return q};
const make=async(id,src,A)=>{
 const c=document.createElement('canvas');c.width=c.height=1600;const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(await load(src),0,0);
 const mask0=g.getImageData(0,0,1600,1600).data.slice();
 const T={g,
  // remap colours by lightness inside a shape; test(r,g,b,L) picks the pixels
  map(shape,cols,lo,hi,test,mix=1){const k=document.createElement('canvas');k.width=k.height=1600;const q=k.getContext('2d');q.scale(2,2);q.filter='blur(2px)';q.fill(shape);const m=q.getImageData(0,0,1600,1600).data,d=g.getImageData(0,0,1600,1600),a=d.data;
   for(let i=0;i<a.length;i+=4){if(!m[i+3]||!a[i+3])continue;const L=.3*a[i]+.59*a[i+1]+.11*a[i+2];const w=test(a[i],a[i+1],a[i+2],L)*m[i+3]/255*mix;if(w<=0)continue;const n=ramp(cols,(L-lo)/(hi-lo));for(let j=0;j<3;j++)a[i+j]+=(n[j]-a[i+j])*Math.min(1,w)}g.putImageData(d,0,0)},
  // tapered lock of hair along a quadratic curve
  lock(x0,y0,cx,cy,x1,y1,w,col,a=1){g.save();g.scale(2,2);g.globalAlpha=a;g.fillStyle=col;const dx=x1-x0,dy=y1-y0,l=Math.hypot(dx,dy),nx=-dy/l*w/2,ny=dx/l*w/2;g.beginPath();g.moveTo(x0,y0);g.quadraticCurveTo(cx+nx*2,cy+ny*2,x1,y1);g.quadraticCurveTo(cx-nx*2,cy-ny*2,x0,y0);g.fill();g.restore()},
  fill(shape,col,a=1,op='source-atop',blur=0){g.save();g.scale(2,2);g.globalCompositeOperation=op;g.globalAlpha=a;if(blur)g.filter=`blur(${blur}px)`;g.fillStyle=col;g.fill(shape);g.restore()},
  line(d,col,w,a=1,blur=0){g.save();g.scale(2,2);g.globalAlpha=a;if(blur)g.filter=`blur(${blur}px)`;g.lineCap=g.lineJoin='round';g.strokeStyle=col;g.lineWidth=w;g.stroke(new Path2D(d));g.restore()},
  grad(x0,y0,x1,y1,...s){const q=g.createLinearGradient(x0,y0,x1,y1);s.forEach((c,i)=>q.addColorStop(i/(s.length-1),c));return q},
  // anime eye: opening shape o, iris centre/size, colours dark→light
  eye(o,x,y,rx,ry,cols,hl=1){g.save();g.scale(2,2);const O=new Path2D(o);g.fillStyle='#fffaf8';g.fill(O);g.clip(O);
   const E=(a,b,c,d,f)=>{g.fillStyle=f;g.beginPath();g.ellipse(a,b,c,d,0,0,7);g.fill()};
   E(x,y,rx,ry,cols[0]);E(x,y+1,rx-2.2,ry-2.2,T.grad(0,y-ry,0,y+ry,cols[0],cols[1],cols[2],cols[3]));
   g.globalAlpha=.9;E(x,y-1,rx*.42,ry*.46,cols[0]);g.globalAlpha=.75;g.fillStyle=cols[3];g.beginPath();g.ellipse(x,y+ry*.55,rx*.6,ry*.28,0,0,Math.PI);g.fill();g.globalAlpha=.42;g.fillStyle='#39305a';g.fillRect(x-60,y-ry-14,120,17);
   g.globalAlpha=1;if(hl){E(x-rx*.38,y-ry*.42,rx*.3,ry*.24,'#fff');E(x+rx*.42,y+ry*.36,rx*.15,ry*.12,'#fff')}g.restore()}
 };
 A.paint(T);
 // overall grade, inside the figure only
 const d=g.getImageData(0,0,1600,1600),a=d.data;for(let i=0;i<a.length;i+=4){if(!a[i+3])continue;const L=.3*a[i]+.59*a[i+1]+.11*a[i+2];for(let j=0;j<3;j++){let v=L+(a[i+j]-L)*(A.sat||1.15);v=v/255;v=v+(A.con||.18)*(v-.5)*4*v*(1-v);a[i+j]=v*255}}g.putImageData(d,0,0);
 return {big:c,px:pixel(c,A.crop,A.k||36,A.ink)};
};
function pixel(big,[cx,cy,cs],K,ink){
 const c=document.createElement('canvas');c.width=c.height=N;const g=c.getContext('2d',{willReadFrequently:true});
 // area average with a slight sharpen so lashes and strands survive
 const s=big.getContext('2d').getImageData(cx*2,cy*2,cs*2,cs*2),M=cs*2,f=M/N,o=new Float32Array(N*N*4);
 for(let y=0;y<N;y++)for(let x=0;x<N;x++){let r=0,G=0,b=0,w=0,n=0;for(let j=Math.floor(y*f);j<(y+1)*f&&j<M;j++)for(let i=Math.floor(x*f);i<(x+1)*f&&i<M;i++){const q=(j*M+i)*4,al=s.data[q+3]/255;r+=s.data[q]*al;G+=s.data[q+1]*al;b+=s.data[q+2]*al;w+=al;n++}if(w/n>.5)o.set([r/w,G/w,b/w,1],(y*N+x)*4)}
 const q=o.slice();for(let y=1;y<N-1;y++)for(let x=1;x<N-1;x++){const p=(y*N+x)*4;if(!o[p+3])continue;for(let k=0;k<3;k++){let m=0,n=0;for(const e of[-4,4,-N*4,N*4])if(o[p+e+3]){m+=o[p+e+k];n++}if(n)q[p+k]=Math.max(0,Math.min(255,o[p+k]+(o[p+k]-m/n)*.55))}}
 // k-means palette (farthest-point seeds)
 const P=[];for(let i=0;i<N*N;i++)if(q[i*4+3])P.push(i*4);const D=(p,c)=>{const r=q[p]-c[0],g=q[p+1]-c[1],b=q[p+2]-c[2];return 2*r*r+4*g*g+3*b*b};
 const C=[[q[P[0]],q[P[0]+1],q[P[0]+2]]],dm=P.map(p=>D(p,C[0]));while(C.length<K){let bi=0,bv=-1;dm.forEach((v,i)=>{if(v>bv){bv=v;bi=i}});const n=[q[P[bi]],q[P[bi]+1],q[P[bi]+2]];C.push(n);P.forEach((p,i)=>{dm[i]=Math.min(dm[i],D(p,n))})}
 const lab=new Int16Array(N*N).fill(-1);for(let t=0;t<14;t++){const S=C.map(()=>[0,0,0,0]);for(const p of P){let b=0,v=1e12;C.forEach((c,i)=>{const e=D(p,c);if(e<v){v=e;b=i}});lab[p/4]=b;const z=S[b];z[0]+=q[p];z[1]+=q[p+1];z[2]+=q[p+2];z[3]++}S.forEach((z,i)=>{if(z[3])C[i]=[z[0]/z[3],z[1]/z[3],z[2]/z[3]]})}
 // lone pixels join their neighbours
 const L2=lab.slice();for(let y=1;y<N-1;y++)for(let x=1;x<N-1;x++){const i=y*N+x;if(lab[i]<0)continue;const m={};let same=0;for(let j=-1;j<2;j++)for(let k=-1;k<2;k++){if(!j&&!k)continue;const v=lab[i+j*N+k];if(v===lab[i])same++;else if(v>=0)m[v]=(m[v]||0)+1}if(!same){const e=Object.entries(m).sort((a,b)=>b[1]-a[1])[0];if(e)L2[i]=+e[0]}}
 const out=g.createImageData(N,N),I=hx(ink);for(let i=0;i<N*N;i++){if(L2[i]>=0)out.data.set([...C[L2[i]],255],i*4);else{const x=i%N,y=i/N|0;if((x&&L2[i-1]>=0)||(x<N-1&&L2[i+1]>=0)||(y&&L2[i-N]>=0)||(y<N-1&&L2[i+N]>=0))out.data.set([...I,255],i*4)}}
 g.putImageData(out,0,0);return c}
