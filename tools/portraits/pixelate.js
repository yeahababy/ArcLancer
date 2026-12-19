const N=128;
const hex=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
const RAMP={
 sera:{hair:['#5c5f8c','#8f93bd','#bcc0dd','#dfe0f0','#fbfaff'],skin:['#a8606a','#d8938c','#f2c0ab','#ffe2d0'],red:['#701329','#b41c32','#ee3b40'],gold:['#7a4a26','#c2853a','#f2c357','#fff0a0'],dark:['#11101c','#1f1f33','#34364f','#565a78'],blue:['#234a96','#4a9be8','#a6e6ff'],cloth:['#6f6f98','#a9a8c8','#dcd9e8','#fffdf8']},
 jade:{hair:['#071f25','#0d3a3b','#17594f','#2a8070','#54b39a','#9be0c4'],skin:['#9a5458','#d08a7c','#f0b99e','#ffdec6'],gold:['#4a2a22','#7c4c34','#b47d4e','#dcb27a'],dark:['#0e1014','#1c2222','#2f3833','#4c564a'],cloth:['#69647c','#a39cae','#d8d0d2','#fff8ee']}
};
const CROP={sera:[225,90,590],jade:[205,95,640]};
function load(src){return new Promise(r=>{const i=new Image();i.onload=()=>r(i);i.src=src})}
function rampPick(r,l,lo,hi){const t=Math.max(0,Math.min(.999,(l-lo)/(hi-lo)));return hex(r[Math.floor(t*r.length)])}
async function make(id,img,fix){
 const [cx,cy,cs]=CROP[id],c=new OffscreenCanvas(N*4,N*4),g=c.getContext('2d',{willReadFrequently:true});
 g.imageSmoothingQuality='high';g.drawImage(img,cx,cy,cs,cs,0,0,N*4,N*4);
 const s=g.getImageData(0,0,N*4,N*4).data,out=new Uint8ClampedArray(N*N*4),R=RAMP[id],cls=new Array(N*N);
 for(let y=0;y<N;y++)for(let x=0;x<N;x++){let a=0,r=0,gg=0,b=0,mn=999,mc=null,mx=-1;
  for(let j=0;j<4;j++)for(let i=0;i<4;i++){const k=((y*4+j)*N*4+x*4+i)*4,al=s[k+3]/255;a+=al;r+=s[k]*al;gg+=s[k+1]*al;b+=s[k+2]*al;}
  const o=(y*N+x)*4;if(a<8){cls[y*N+x]=null;continue}
  r/=a;gg/=a;b/=a;const l=.3*r+.59*gg+.11*b,M=Math.max(r,gg,b),m=Math.min(r,gg,b),sat=(M-m)/(M+1);let k,col;
  if(id==='sera'){
   if(r>110&&gg<r*.5)k='red';else if(r-b>45&&r>95)k='gold';else if(b-r>28&&l>70)k='blue';else if(l<95)k='dark';
   else if(y<82?(r-b>5&&y>34):(r-b>24)) k='skin'; else k=y>80&&x<40||y>80&&x>84?'cloth':'hair';
   col=k==='red'?rampPick(R.red,l,30,85):k==='gold'?rampPick(R.gold,l,60,205):k==='blue'?rampPick(R.blue,l,70,190):k==='dark'?rampPick(R.dark,l,8,105):k==='skin'?rampPick(R.skin,l,110,208):k==='cloth'?rampPick(R.cloth,l,110,222):rampPick(R.hair,l,105,218);
  }else{
   if(gg>r+9&&gg>=b-6)k='hair';else if(l<52&&gg>=r-3)k=y<74?'hair':'dark';else if(r-b>18&&l<125)k='gold';else if(r-b>19&&y<120)k='skin';else if(l<75)k='dark';else k=y<72?'skin':'cloth';
   col=k==='hair'?rampPick(R.hair,l,14,150):k==='dark'?rampPick(R.dark,l,10,75):k==='gold'?rampPick(R.gold,l,12,125):k==='skin'?rampPick(R.skin,l,90,200):rampPick(R.cloth,l,85,205);
  }
  cls[y*N+x]=k;out.set([...col,255],o);
 }
 // isolated pixels take the colour most of their neighbours share
 for(let p=0;p<2;p++){const cp=out.slice();for(let y=1;y<N-1;y++)for(let x=1;x<N-1;x++){const o=(y*N+x)*4;if(!cp[o+3])continue;const key=q=>cp[q]<<16|cp[q+1]<<8|cp[q+2],me=key(o),m={};let same=0;for(let j=-1;j<2;j++)for(let i=-1;i<2;i++){if(!i&&!j)continue;const q=((y+j)*N+x+i)*4;if(!cp[q+3])continue;const k=key(q);if(k===me)same++;m[k]=(m[k]||0)+1}
  if(same<2){const [k,n]=Object.entries(m).sort((a,b)=>b[1]-a[1])[0]||[];if(n>=4)out.set([k>>16,k>>8&255,k&255],o)}}}
 const W={N,out,cls,set(x,y,h){x=Math.round(x);y=Math.round(y);if(x<0||y<0||x>=N||y>=N)return;out.set([...hex(h),255],(y*N+x)*4)},
  rows(x,y,rows,map){rows.forEach((r,j)=>[...r].forEach((ch,i)=>{if(map[ch])W.set(x+i,y+j,map[ch])}))},
  line(pts,h,w=1){for(let i=1;i<pts.length;i++){const[a,b]=pts[i-1],[c,d]=pts[i],n=Math.max(Math.abs(c-a),Math.abs(d-b),1);for(let t=0;t<=n;t++)for(let q=0;q<w;q++)W.set(a+(c-a)*t/n+q,b+(d-b)*t/n,h)}},
  poly(pts,h){for(let y=0;y<N;y++){const xs=[];for(let i=0;i<pts.length;i++){const[a,b]=pts[i],[c,d]=pts[(i+1)%pts.length];if((b<=y)!==(d<=y))xs.push(a+(y-b)*(c-a)/(d-b))}xs.sort((a,b)=>a-b);for(let i=0;i+1<xs.length;i+=2)for(let x=Math.round(xs[i]);x<Math.round(xs[i+1]);x++)W.set(x,y,typeof h==='function'?h(x,y):h)}}};
 if(fix)fix(W);
 // dark outline one pixel outside the silhouette
 const A=out.slice();for(let y=0;y<N;y++)for(let x=0;x<N;x++){if(A[(y*N+x)*4+3])continue;if([[1,0],[-1,0],[0,1],[0,-1]].some(([i,j])=>x+i>=0&&x+i<N&&y+j>=0&&y+j<N&&A[((y+j)*N+x+i)*4+3]))W.set(x,y,id==='sera'?'#1a1830':'#04141a')}
 const oc=document.createElement('canvas');oc.width=oc.height=N;oc.getContext('2d').putImageData(new ImageData(out,N,N),0,0);return oc;
}
