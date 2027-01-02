// 머리의 좌우 대칭면을 찾아, 온전한 뿔을 뒤집어 빠진 쪽에 세운다.  node mirror.mjs <얹은 결과> <새 이름>
import fs from 'fs';import {A} from './hole.mjs';import {exp,app} from './pose.mjs'
const [,,src,to]=process.argv,bf=f=>{const b=fs.readFileSync(f);return b.buffer.slice(b.byteOffset,b.byteOffset+b.length)},X=new Float32Array(bf(A+src+'.X')),J=new Uint32Array(bf(A+src+'.J')),C=new Uint8Array(bf(A+src+'.C')),m=X.length/3
const s=.004,k=(x,y,z)=>(Math.floor(x/s)+500)*1e6+(Math.floor(y/s)+500)*1e3+Math.floor(z/s)+500,G=new Map();for(let i=0;i<m;i+=5){if(X[3*i+1]<.29||X[3*i+1]>.365)continue;const q=k(X[3*i],X[3*i+1],X[3*i+2]);G.has(q)?G.get(q).push(i):G.set(q,[i])}
const near=(p,r,h)=>{let d=r,b=-1;for(let a=-h;a<=h;a++)for(let c=-h;c<=h;c++)for(let e=-h;e<=h;e++)for(const i of G.get(k(p[0]+a*s,p[1]+c*s,p[2]+e*s))??[]){const t=Math.hypot(X[3*i]-p[0],X[3*i+1]-p[1],X[3*i+2]-p[2]);if(t<d){d=t;b=i}}return [b,d]}
// 대칭면: 법선 n, 거리 c. 뒤집은 점이 제 면에 얹히는 평균 거리를 줄인다
const P=[];for(let i=0;i<m;i+=397)if(X[3*i+1]>.29&&X[3*i+1]<.355&&Math.abs(X[3*i])<.05)P.push([X[3*i],X[3*i+1],X[3*i+2]])
const nrm=(a,b)=>{const v=[1,a,b],l=Math.hypot(...v);return v.map(t=>t/l)},flip=(p,[a,b,c])=>{const n=nrm(a,b),d=2*(n[0]*(p[0])+n[1]*(p[1]-.32)+n[2]*(p[2]-.01)-c);return p.map((v,i)=>v-d*n[i])},cost=(q,r,h)=>P.reduce((t,p)=>t+Math.min(r,near(flip(p,q),r,h)[1]),0)/P.length
let q=[0,0,0],st=[.06,.06,.006],best=cost(q,.008,2);for(let it=0;it<40;it++){let hit=false;for(let j=0;j<3;j++)for(const g of [1,-1]){const t=q.slice();t[j]+=g*st[j];const c=cost(t,.008,2);if(c<best){best=c;q=t;hit=true}}if(!hit){st=st.map(v=>v/2);if(st[2]<1e-5)break}}
fs.writeFileSync('mirror.json',JSON.stringify(q));console.log('대칭면',q.map(v=>v.toFixed(4)),'뒤집어 맞는 평균 거리',(100*best/.875).toFixed(2)+'%',P.length)
// 온전한 쪽(+x) 뿔: 머리통 옆으로 솟은 부분
const dx=i=>{const n=nrm(q[0],q[1]);return n[0]*X[3*i]+n[1]*(X[3*i+1]-.32)+n[2]*(X[3*i+2]-.01)-q[2]},horn=i=>X[3*i+1]>.335&&dx(i)>.024,left=i=>X[3*i+1]>.335&&dx(i)<-.024,X2=Array.from(X),C2=Array.from(C),J2=[],id=new Map();let n=0
for(let t=0;t<J.length;t+=3){const v=[J[t],J[t+1],J[t+2]];if(!v.every(left))J2.push(...v);if(v.every(horn)){const w=v.map(i=>{if(!id.has(i)){id.set(i,X2.length/3);X2.push(...flip([X[3*i],X[3*i+1],X[3*i+2]],q));C2.push(C[4*i],C[4*i+1],C[4*i+2],255)}return id.get(i)});J2.push(w[0],w[2],w[1]);n++}}
console.log('뒤집은 뿔 면',n,'버린 면',(J.length+3*n-J2.length)/3);fs.writeFileSync(A+to+'.X',Buffer.from(Float32Array.from(X2).buffer));fs.writeFileSync(A+to+'.J',Buffer.from(Uint32Array.from(J2).buffer));fs.writeFileSync(A+to+'.C',Uint8Array.from(C2));fs.copyFileSync(A+src+'.gone',A+to+'.gone')
