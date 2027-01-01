import {app,move,solve,CX,CY} from './pose.mjs'
export const proj=(C,X)=>{const v=app(C.R,X.map((t,k)=>t-C.c[k]));return [CX+C.f*v[0]/v[2],CY+C.f*v[1]/v[2],v[2]]}
// obs: [카메라, 점, x, y, 무게]. 점을 소거해 카메라만 푼다.
export function ba(C,X,obs,{sig=3,it=30,prior,wp=0,focal=false}={}){const m=C.length,P=focal?7:6,n=m*P;let lam=1e-3,cost=1/0
 const res=(C,X)=>{let s=0;for(const [c,p,x,y,w=1,z=sig] of obs){const q=proj(C[c],X[p]),e=((q[0]-x)**2+(q[1]-y)**2)/z/z;s+=q[2]>0?w*e/(1+e):w}if(prior)C.forEach((c,i)=>{for(let k=0;k<3;k++)s+=wp*(c.c[k]-prior[i].c[k])**2});if(focal)for(const c of C)s+=((c.f/2658-1)/.02)**2*.5;return s}
 cost=res(C,X);const by=X.map(()=>[]);obs.forEach((o,i)=>by[o[1]].push(i))
 for(let t=0;t<it;t++){const A=new Float64Array(n*n),g=new Float64Array(n),back=[]
  for(let p=0;p<X.length;p++){const V=new Float64Array(9),gv=[0,0,0],W=[];for(const o of by[p]){const [c,,x,y,w0=1,z=sig]=obs[o],cam=C[c],v=app(cam.R,X[p].map((t,k)=>t-cam.c[k])),f=cam.f,iz=1/v[2],ex=CX+f*v[0]*iz-x,ey=CY+f*v[1]*iz-y,r=(ex*ex+ey*ey)/z/z,w=w0/(1+r)**2/z/z
     const du=[f*iz,0,-f*v[0]*iz*iz],dv=[0,f*iz,-f*v[1]*iz*iz],R=cam.R,px=d=>[0,1,2].map(k=>d[0]*R[k]+d[1]*R[3+k]+d[2]*R[6+k]),Xu=px(du),Xv=px(dv),ro=d=>[v[1]*d[2]-v[2]*d[1],v[2]*d[0]-v[0]*d[2],v[0]*d[1]-v[1]*d[0]],Ju=[...ro(du),-Xu[0],-Xu[1],-Xu[2]],Jv=[...ro(dv),-Xv[0],-Xv[1],-Xv[2]];if(focal){Ju.push(v[0]*iz*1000);Jv.push(v[1]*iz*1000)}
     const M=new Float64Array(P*3);for(let a=0;a<P;a++){g[c*P+a]-=w*(Ju[a]*ex+Jv[a]*ey);for(let b=0;b<P;b++)A[(c*P+a)*n+c*P+b]+=w*(Ju[a]*Ju[b]+Jv[a]*Jv[b]);for(let b=0;b<3;b++)M[a*3+b]=w*(Ju[a]*Xu[b]+Jv[a]*Xv[b])}
     for(let a=0;a<3;a++){gv[a]-=w*(Xu[a]*ex+Xv[a]*ey);for(let b=0;b<3;b++)V[3*a+b]+=w*(Xu[a]*Xu[b]+Xv[a]*Xv[b])}W.push([c,M])}
   for(let a=0;a<3;a++)V[4*a]=V[4*a]*(1+lam)+1e-6
   const [a,b,c,d,e,f,h,i,j]=V,D=a*(e*j-f*i)-b*(d*j-f*h)+c*(d*i-e*h)||1e-30,I=[(e*j-f*i)/D,(c*i-b*j)/D,(b*f-c*e)/D,(f*h-d*j)/D,(a*j-c*h)/D,(c*d-a*f)/D,(d*i-e*h)/D,(b*h-a*i)/D,(a*e-b*d)/D]
   for(const [c1,M] of W){const T=new Float64Array(P*3);for(let a=0;a<P;a++)for(let b=0;b<3;b++)T[3*a+b]=M[3*a]*I[b]+M[3*a+1]*I[3+b]+M[3*a+2]*I[6+b];for(let a=0;a<P;a++){g[c1*P+a]-=T[3*a]*gv[0]+T[3*a+1]*gv[1]+T[3*a+2]*gv[2]}for(const [c2,Q] of W)for(let a=0;a<P;a++)for(let b=0;b<P;b++)A[(c1*P+a)*n+c2*P+b]-=T[3*a]*Q[3*b]+T[3*a+1]*Q[3*b+1]+T[3*a+2]*Q[3*b+2]}back.push([I,gv,W])}
  for(let i=0;i<m;i++){if(prior)for(let k=0;k<3;k++){A[(i*P+3+k)*(n+1)]+=wp;g[i*P+3+k]-=wp*(C[i].c[k]-prior[i].c[k])}if(focal){const s=.5*(1000/2658/.02)**2;A[(i*P+6)*(n+1)]+=s;g[i*P+6]-=s*(C[i].f-2658)/1000}}
  for(let i=0;i<n;i++)A[i*(n+1)]=A[i*(n+1)]*(1+lam)+1e-6
  const d=solve(A,g,n),C2=C.map((c,i)=>{const q=move(c,[...d.slice(i*P,i*P+6)]);if(focal)q.f=c.f+1000*d[i*P+6];return q}),X2=X.map((x,p)=>{const [I,gv,W]=back[p],r=[...gv];for(const [c,M] of W)for(let a=0;a<P;a++)for(let b=0;b<3;b++)r[b]-=M[3*a+b]*d[c*P+a];return x.map((t,k)=>t+I[3*k]*r[0]+I[3*k+1]*r[1]+I[3*k+2]*r[2])})
  const s=res(C2,X2);if(s<cost){const done=cost-s<1e-7*cost;C=C2;X=X2;cost=s;lam=Math.max(1e-9,lam/5);if(done)break}else{lam*=8;if(lam>1e8)break}}
 return {C,X,cost}}
