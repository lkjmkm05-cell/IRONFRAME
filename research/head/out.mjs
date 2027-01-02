// 합친 머리를 점·면·색으로 내보낸다. 색은 정면에 가까운 사진을 크게 섞어 점마다 하나로 굳힌다.
import fs from 'fs';import {W,N,proj} from './mvs.mjs';import {load} from './fill.mjs';import {fills,masks,trust,build,sources,normals,spin,paint} from './fuse.mjs'
process.env.POL??='10'
const f='../auto/u10.bin',L=load(f),F=await fills(f,L.use),K=trust(L.cams,L.use,F,masks(L.cams,L.use)),M=build(L.cams,L.use,F,{K}),S=sources(M,L.cams,L.use,K)
fs.writeFileSync('../join/head.pos',Buffer.from(M.P.buffer));fs.writeFileSync('../join/head.idx',Buffer.from(M.I.buffer))
// 면을 한 번 쪼개 사진의 결을 살린다
const P=[...M.P],n=[...M.n],I=[],E=new Map(),m=(a,b)=>{const k=Math.min(a,b)*4194304+Math.max(a,b);let v=E.get(k);if(v===undefined){v=P.length/3;for(let h=0;h<3;h++)P.push((P[3*a+h]+P[3*b+h])/2);const q=[0,1,2].map(h=>n[3*a+h]+n[3*b+h]),l=Math.hypot(...q)||1;n.push(q[0]/l,q[1]/l,q[2]/l);E.set(k,v)}return v}
for(let t=0;t<M.I.length;t+=3){const [a,b,c]=[M.I[t],M.I[t+1],M.I[t+2]],x=m(a,b),y=m(b,c),z=m(c,a);I.push(a,x,z,b,y,x,c,z,y,x,y,z)}
const nv=P.length/3,C=new Uint8Array(4*nv);let none=0
for(let i=0;i<nv;i++){const X=P.slice(3*i,3*i+3),s=[0,0,0];let w0=0;for(const s0 of S){const [u,v,d]=proj(s0.c,X);if(u<2||v<2||u>W-4||v>W-4)continue;const U=Math.round(u),V=Math.round(v);if(d>s0.z[V*W+U]+.005||s0.m&&s0.m[V*W+U]!==1)continue;const g=[0,1,2].map(k=>s0.c.c[k]-X[k]),l=Math.hypot(...g),cs=(g[0]*n[3*i]+g[1]*n[3*i+1]+g[2]*n[3*i+2])/l;if(cs<.1)continue;const w=cs**6,x=u|0,y=v|0,a=u-x,b=v-y;for(let k=0;k<3;k++){const q=(x,y)=>s0.I[3*(y*W+x)+k];s[k]+=w*((q(x,y)*(1-a)+q(x+1,y)*a)*(1-b)+(q(x,y+1)*(1-a)+q(x+1,y+1)*a)*b)}w0+=w}
 if(w0<1e-8){none++;continue}for(let k=0;k<3;k++)C[4*i+k]=s[k]/w0;C[4*i+3]=255}
const J=Int32Array.from(I);for(let it=0;it<12;it++){const D=C.slice();for(let t=0;t<J.length;t+=3)for(let k=0;k<3;k++){const a=J[t+k],b=J[t+(k+1)%3];for(const [p,q] of [[a,b],[b,a]])if(!C[4*p+3]&&D[4*q+3]&&!D[4*p+3]){D.copyWithin(4*p,4*q,4*q+4)}}C.set(D)}
fs.writeFileSync('../join/fine.pos',Buffer.from(Float32Array.from(P).buffer));fs.writeFileSync('../join/fine.idx',Buffer.from(J.buffer));fs.writeFileSync('../join/fine.col',C);console.log('점',nv,'면',J.length/3,'색 없는 점',none)
