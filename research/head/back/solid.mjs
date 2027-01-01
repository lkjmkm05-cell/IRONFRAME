// 앞 9장과 뒤 4장이 모두 허락하는 꽉 찬 덩어리. 밖에 있는 면은 가짜이고, 빈 곳은 이 겉면으로 메운다
import fs from 'fs';import {model,draw,bodyCam,backCam,photoBg,A,inv,info} from './hole.mjs';import {W,N,proj} from './mvs.mjs';import {load} from './fill.mjs';import {put} from './fitb2.mjs'
const t0=Date.now(),cell=.002,o=[-.14,.17,-.1],n=[140,150,125],NV=n[0]*n[1]*n[2],id=(x,y,z)=>(z*n[1]+y)*n[0]+x,at=(x,y,z)=>[o[0]+(x+.5)*cell,o[1]+(y+.5)*cell,o[2]+(z+.5)*cell]
const TOL=.004,base=model(),bj=JSON.parse(fs.readFileSync(A+'Dgreen.json')),bm=fs.readFileSync(A+'Dgreen.mask'),pb=JSON.parse(fs.readFileSync(process.env.PLACE??'../auto/placeA.json')).pb,sc=Math.exp(pb[6])
const fl=f=>{const b=fs.readFileSync(f);return new Float32Array(b.buffer,b.byteOffset,b.length/4)},L=load('../auto/b4.bin'),ff=fl('../auto/b4.bin.fill'),LW=load('../auto/w4.bin'),fW=fl('../auto/w4.bin.fill')
const V=new Uint8Array(NV).fill(1),cut={}
// 앞 사진: 윤곽 밖이면 비었고, 지금 모델의 앞면보다 카메라 쪽이면 비었다
const ZB={};for(const s of [1,2,8,3,7])ZB[s]=draw(base,bodyCam(s,.5),768,1024)
const bodyBg=(s,x,y)=>{if(x<4||y<4||x>763||y>1019)return false;for(let a=-3;a<4;a+=3)for(let b=-3;b<4;b+=3)if(bm[(s-1)*786432+(y+a)*768+x+b])return false;return true}
const cams=[1,2,3,4,5,6,7,8].map(s=>[s,bodyCam(s,.5)])
for(let z=0;z<n[2];z++)for(let y=0;y<n[1];y++)for(let x=0;x<n[0];x++){const q=id(x,y,z),X=at(x,y,z),kill=w=>{V[q]=0;cut[w]=(cut[w]??0)+1}
 for(const [s,pr] of cams){const [a,b,d]=pr(X),u=Math.round(a),v=Math.round(b);if(bodyBg(s,u,v)){kill('앞'+s);break}if(ZB[s]&&s!==3&&s!==7&&u>0&&v>0&&u<768&&v<1024&&ZB[s].at[v*768+u]>=0&&d<ZB[s].z[v*768+u]-.001){kill('앞깊이');break}}if(!V[q])continue
 const I=inv(X);for(let i=0;i<4;i++){const [a,b]=proj(L.cams[i],I);if(photoBg(i,Math.round(a),Math.round(b))===1){kill('뒤'+i);break}let g=null;for(const [Q,G] of [[L,ff],[LW,fW]]){const [a,b,d]=proj(Q.cams[i],I),U=Math.round(a),Y=Math.round(b);if(U<0||Y<0||U>=W||Y>=W)continue;const zz=G[2*i*N+Y*W+U],D=G[(2*i+1)*N+Y*W+U];if(zz>0&&D<3){g=(zz-d)*sc;break}}if(g!==null&&g>.003){kill('뒤깊이');break}}}
console.log('깎은 칸',JSON.stringify(cut),'남은 칸',V.reduce((a,b)=>a+b,0),Date.now()-t0+'ms')
// 머리는 좌우가 같다: 반대쪽에 없는 혹은 한쪽 사진이 못 본 자리일 뿐이다
const MQ=JSON.parse(fs.readFileSync('mirror.json')),MN=(()=>{const v=[1,MQ[0],MQ[1]],l=Math.hypot(...v);return v.map(t=>t/l)})(),flip=p=>{const d=2*(MN[0]*p[0]+MN[1]*(p[1]-.32)+MN[2]*(p[2]-.01)-MQ[2]);return p.map((v,i)=>v-d*MN[i])};{const U=V.slice();let k=0;for(let z=0;z<n[2];z++)for(let y=0;y<n[1];y++)for(let x=0;x<n[0];x++){const q=id(x,y,z);if(!U[q])continue;const X=at(x,y,z);if(X[1]<.27||X[2]<-.06||Math.abs(X[0])>.085)continue;const g=flip(X).map((v,j)=>Math.round((v-o[j])/cell-.5));if(g.some((v,j)=>v<1||v>n[j]-2))continue;let hit=false;for(const e of [0,1,-1,n[0],-n[0],n[0]*n[1],-n[0]*n[1]])if(U[id(...g)+e]){hit=true;break}if(!hit){V[q]=0;k++}}console.log('대칭으로 깎은 칸',k)}
// 가장 큰 덩어리만
{const seen=new Int32Array(NV),st=new Int32Array(NV);let c=0,bi=0,bn=0;const d=[1,-1,n[0],-n[0],n[0]*n[1],-n[0]*n[1]];for(let q=0;q<NV;q++){if(!V[q]||seen[q])continue;c++;let t=0,k=0;st[t++]=q;seen[q]=c;while(t){const p=st[--t];k++;for(const e of d){const r=p+e;if(r>=0&&r<NV&&V[r]&&!seen[r]){seen[r]=c;st[t++]=r}}}if(k>bn){bn=k;bi=c}}for(let q=0;q<NV;q++)if(seen[q]!==bi)V[q]=0;console.log('덩어리',c,'가장 큰',bn)}
// 겉에서 떨어진 거리(칸). 안쪽은 음수
const dist=on=>{const D=new Float32Array(NV).fill(99),r=[1,Math.SQRT2,Math.sqrt(3)];for(let q=0;q<NV;q++)if(V[q]===on)D[q]=0;for(const sg of [1,-1])for(let it=0;it<1;it++)for(let zz=0;zz<n[2];zz++)for(let yy=0;yy<n[1];yy++)for(let xx=0;xx<n[0];xx++){const [x,y,z]=sg>0?[xx,yy,zz]:[n[0]-1-xx,n[1]-1-yy,n[2]-1-zz],q=id(x,y,z);let m=D[q];if(!m)continue;for(let c=-1;c<=0;c++)for(let b=-1;b<=(c?1:0);b++)for(let a=-1;a<=(c||b?1:-1);a++){const X=x+sg*a,Y=y+sg*b,Z=z+sg*c;if(X<0||Y<0||Z<0||X>=n[0]||Y>=n[1]||Z>=n[2])continue;const e=D[id(X,Y,Z)]+r[Math.abs(a)+Math.abs(b)+Math.abs(c)-1];if(e<m)m=e}D[q]=m}return D}
const out=dist(1),inn=dist(0),F=new Float32Array(NV);for(let q=0;q<NV;q++)F[q]=(V[q]?-(inn[q]-.5):out[q]-.5)*cell
fs.writeFileSync('solid.bin',Buffer.from(F.buffer));fs.writeFileSync('solid.json',JSON.stringify({o,n,cell}));console.log('다 됨',Date.now()-t0+'ms')
