import fs from 'fs'
export const F0=46/43.27*2500,CX=750,CY=1000
export const mul=(A,B)=>{const o=new Array(9).fill(0);for(let i=0;i<3;i++)for(let j=0;j<3;j++)for(let k=0;k<3;k++)o[3*i+j]+=A[3*i+k]*B[3*k+j];return o}
export const app=(R,v)=>[0,1,2].map(i=>R[3*i]*v[0]+R[3*i+1]*v[1]+R[3*i+2]*v[2]),tr=R=>[R[0],R[3],R[6],R[1],R[4],R[7],R[2],R[5],R[8]]
export const exp=w=>{const t=Math.hypot(...w),a=t<1e-9?1:Math.sin(t)/t,b=t<1e-9?.5:(1-Math.cos(t))/t/t,[x,y,z]=w;return [1-b*(y*y+z*z),b*x*y-a*z,b*x*z+a*y,b*x*y+a*z,1-b*(x*x+z*z),b*y*z-a*x,b*x*z-a*y,b*y*z+a*x,1-b*(x*x+y*y)]}
// 카메라: R은 세계→카메라(x 오른쪽, y 아래, z 앞), c는 중심
const aim=[[174,194],[152,168],[140,172],[113,175],[92,187],[185,248],[158,250],[147,262],[106,252],[103,252],[153,271],[162,252],[143,245],[128,230],[127,245]],size=[140,155,160,160,150,185,190,190,190,185,90,110,115,125,125],el=[12,45,-8]
export const prior=aim.map(([u,v],i)=>{const a=(i%5-2)*25*Math.PI/180,e=el[i/5|0]*Math.PI/180,d=160/size[i],z=[-Math.sin(a)*Math.cos(e),-Math.sin(e),-Math.cos(a)*Math.cos(e)],x=[Math.cos(a),0,-Math.sin(a)],y=[z[1]*x[2]-z[2]*x[1],z[2]*x[0]-z[0]*x[2],z[0]*x[1]-z[1]*x[0]]
 const L=[...x,...y,...z],ux=(u*5-CX)/F0,uy=(v*5-CY)/F0;return {R:mul(exp([-uy,ux,0]),L),c:z.map(t=>-t*d),f:F0}})
export function solve(A,b,n){for(let i=0;i<n;i++){let p=i;for(let r=i+1;r<n;r++)if(Math.abs(A[r*n+i])>Math.abs(A[p*n+i]))p=r;if(p!==i){for(let c=i;c<n;c++){const t=A[i*n+c];A[i*n+c]=A[p*n+c];A[p*n+c]=t}const t=b[i];b[i]=b[p];b[p]=t}const d=A[i*n+i]||1e-12;for(let r=i+1;r<n;r++){const m=A[r*n+i]/d;if(!m)continue;for(let c=i;c<n;c++)A[r*n+c]-=m*A[i*n+c];b[r]-=m*b[i]}}for(let i=n-1;i>=0;i--){for(let c=i+1;c<n;c++)b[i]-=A[i*n+c]*b[c];b[i]/=A[i*n+i]||1e-12}return b}
export const move=(C,d)=>({R:mul(exp(d.slice(0,3)),C.R),c:C.c.map((v,k)=>v+d[3+k]),f:C.f})
export function fund(A,B){const R=mul(B.R,tr(A.R)),t=app(B.R,A.c.map((v,k)=>v-B.c[k])),T=[0,-t[2],t[1],t[2],0,-t[0],-t[1],t[0],0],E=mul(T,R);const ka=[1/A.f,0,-CX/A.f,0,1/A.f,-CY/A.f,0,0,1],kb=[1/B.f,0,0,0,1/B.f,0,-CX/B.f,-CY/B.f,1];return mul(kb,mul(E,ka))}
export const samp=(F,p,q)=>{const a=F[0]*p[0]+F[1]*p[1]+F[2],b=F[3]*p[0]+F[4]*p[1]+F[5],c=F[6]*p[0]+F[7]*p[1]+F[8],d=F[0]*q[0]+F[3]*q[1]+F[6],e=F[1]*q[0]+F[4]*q[1]+F[7];return (q[0]*a+q[1]*b+c)/Math.sqrt(a*a+b*b+d*d+e*e)}
export function adjust(C,K,pairs,sig,it,lam=1){const n=90
 for(let t=0;t<it;t++){const A=new Float64Array(n*n),g=new Float64Array(n);for(const {a,b,m} of pairs){const F=fund(C[a],C[b]),Fs=[];for(let k=0;k<12;k++){const d=[0,0,0,0,0,0];d[k%6]=1e-5;Fs.push(k<6?fund(move(C[a],d),C[b]):fund(C[a],move(C[b],d)))}
   for(const [i,j,r] of m){const p=K[a][i],q=K[b][j],e=samp(F,p,q),w=(1/(1+(e/sig)**2))**2*(r<.7?1:.4);if(w<1e-3)continue;const J=Fs.map(G=>(samp(G,p,q)-e)/1e-5);for(let x=0;x<12;x++){const X=(x<6?a:b)*6+x%6;g[X]-=w*J[x]*e;for(let y=0;y<12;y++)A[X*n+(y<6?a:b)*6+y%6]+=w*J[x]*J[y]}}}
  // 출발 위치에서 너무 멀리 가지 않게 한다.
  for(let c=0;c<15;c++){const D=mul(C[c].R,tr(prior[c].R)),w=[(D[7]-D[5])/2,(D[2]-D[6])/2,(D[3]-D[1])/2];for(let k=0;k<3;k++){const s=lam*(20/.15)**2,u=lam*(20/.2)**2;A[(6*c+k)*(n+1)]+=s;g[6*c+k]-=s*w[k];A[(6*c+3+k)*(n+1)]+=u;g[6*c+3+k]-=u*(C[c].c[k]-prior[c].c[k])}}
  for(let i=0;i<n;i++)A[i*(n+1)]*=1.001;const d=solve(A,g,n);C=C.map((c,i)=>move(c,[...d.slice(6*i,6*i+6)]))}return C}
if(process.argv[1]?.endsWith('pose.mjs')){const {K,pairs}=JSON.parse(fs.readFileSync('match.json'));let C=prior
 const rep=s=>{const o=pairs.map(({a,b,m})=>{const F=fund(C[a],C[b]);return [a,b,m.filter(([i,j])=>Math.abs(samp(F,K[a][i],K[b][j]))<3).length,m.length]});console.log(s,'맞는 짝',o.reduce((t,x)=>t+x[2],0),'/',o.reduce((t,x)=>t+x[3],0));return o}
 rep('출발');for(const [s,l] of [[120,1],[80,1],[50,.5],[30,.3],[18,.1],[10,.05],[6,.02],[4,.01],[3,.005]]){C=adjust(C,K,pairs,s,12,l);rep('폭 '+s)}
 console.log(rep('끝').map(([a,b,n,t])=>`${a+1}-${b+1}:${n}/${t}`).join('  '));C.forEach((c,i)=>{const d=Math.hypot(...c.c);console.log(i+1,'좌우',(Math.atan2(c.c[0],c.c[2])*57.3).toFixed(1),'높이',(Math.asin(-c.c[1]/d)*57.3).toFixed(1),'거리',d.toFixed(2))});fs.writeFileSync('cam0.json',JSON.stringify(C))}
