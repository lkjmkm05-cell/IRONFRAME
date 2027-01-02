// Photographs 1..8 traverse a ring. The object turns to screen right.
// Camera coordinates are right, down, away. All distances are relative.
const {sin,cos,exp,log,PI,sqrt,min,max,abs}=Math
const clamp=(x,l,h)=>min(h,max(l,x))
const dot=(a,x,y,z)=>a[0]*x+a[1]*y+a[2]*z

export function camera([u,v,s,a,e,r],f,w,h){
  const A=cos(a),B=sin(a),C=cos(e),D=sin(e),E=cos(r),F=sin(r)
  const X=[A*E-B*D*F,C*F,-B*E-A*D*F]
  const Y=[A*F+B*D*E,-C*E,-B*F+A*D*E]
  const Z=[-B*C,-D,-A*C]
  const k=exp(-s),tx=k*u,ty=k*v,d=k*f
  const eye=X.map((x,i)=>-(x*tx+Y[i]*ty+Z[i]*d))
  const near=.01,far=50,b=(far+near)/(far-near)
  const matrix=[]
  for(let j=0;j<3;j++)matrix.push(2*h*f*X[j]/w,-2*f*Y[j],b*Z[j],Z[j])
  matrix.push(2*h*f*tx/w,-2*f*ty,b*d-2*far*near/(far-near),d)
  return {X,Y,Z,k,tx,ty,d,f,eye,matrix}
}

export function distanceField(mask,w,h){
  const d=Float32Array.from(mask,()=>w+h)
  function pass(start,end,step){
    for(let i=start;i!==end;i+=step){
      const x=i%w,y=i/w|0
      const side=step===1?x>0:x<w-1,up=step===1?y>0:y<h-1
      if((side&&mask[i]!==mask[i-step])||(up&&mask[i]!==mask[i-step*w])){d[i]=.5;continue}
      if(side)d[i]=min(d[i],d[i-step]+1)
      if(up){
        d[i]=min(d[i],d[i-w*step]+1)
        if(x)d[i]=min(d[i],d[i-w*step-1]+Math.SQRT2)
        if(x<w-1)d[i]=min(d[i],d[i-w*step+1]+Math.SQRT2)
      }
    }
  }
  pass(0,d.length,1);pass(d.length-1,-1,-1)
  for(let i=0;i<d.length;i++)if(!mask[i])d[i]=-d[i]
  return d
}

function observe({width:w,height:h,mask},index){
  if(!(mask instanceof Uint8Array)||mask.length!==w*h)throw Error('전경 마스크 크기 오류')
  let n=0,sx=0,sy=0
  const X=new Uint32Array(w),Y=new Uint32Array(h),edge=[],inset=[]
  for(let i=0;i<mask.length;i++)if(mask[i]){
    const x=i%w,y=i/w|0
    n++;sx+=x+.5;sy+=y+.5;X[x]++;Y[y]++
    if(!mask[i-1]||!mask[i+1]||!mask[i-w]||!mask[i+w])edge.push(i)
    else if((x+31*y)%37===1)inset.push(i)
  }
  if(n<30||n>.92*w*h||edge.length<16)throw Error((index+1)+'번 전경을 분리할 수 없습니다.')
  function quant(a,q){
    let count=n*q
    for(let i=0;i<a.length;i++)if((count-=a[i])<=0)return i+.5
  }
  const xmin=quant(X,.003),xmax=quant(X,.997),ymin=quant(Y,.003),ymax=quant(Y,.997)
  const cx=(.89*sx/n+.055*(xmin+xmax)-w/2)/h
  const cy=(.65*sy/n+.175*(ymin+ymax)-h/2)/h
  const sdf=distanceField(mask,w,h)
  return {cx,cy,span:(ymax-ymin)/h,breadth:(xmax-xmin)/h,sdf,edge,inset}
}

export function rays(c,u,v){
  const {X,Y,Z,k,tx,ty,f}=c
  const a=u*k-tx,b=v*k-ty
  return [0,1,2].map(i=>a*X[i]+b*Y[i]).concat([0,1,2].map(i=>Z[i]+(u*X[i]+v*Y[i])/f))
}
export function sample(image,x,y,w,h){
  const u=clamp(x,0,w-1.00001),v=clamp(y,0,h-1.00001)
  const i=u|0,j=v|0,n=i+j*w,dx=u-i,dy=v-j
  return (image[n]*(1-dx)+image[n+1]*dx)*(1-dy)+(image[n+w]*(1-dx)+image[n+w+1]*dx)*dy-abs(x-u)-abs(y-v)
}
// Find a point on this foreground ray whose reprojections lie in all the
// other silhouettes. Scan across disconnected intervals, then refine locally.
export function witness(ray,cams,images,skip,w,h,margin,steps,storage){
  const [x,y,z,dx,dy,dz]=ray
  let n=0
  for(let j=0;j<cams.length;j++)if(j!==skip){
    const c=cams[j],s=storage[n++]
    s.image=images[j].sdf
    s.ax=(dot(c.X,x,y,z)+c.tx)*h*c.f; s.bx=dot(c.X,dx,dy,dz)*h*c.f
    s.ay=(dot(c.Y,x,y,z)+c.ty)*h*c.f; s.by=dot(c.Y,dx,dy,dz)*h*c.f
    s.az=dot(c.Z,x,y,z)+c.d; s.bz=dot(c.Z,dx,dy,dz)
  }
  const step=1.38/steps
  let best=Infinity,depth=0
  function attempt(t){
    let loss=0
    for(let j=0;j<n;j++){
      const s=storage[j],k=s.az+t*s.bz
      if(k<=0)return
      const d=sample(s.image,(s.ax+t*s.bx)/k+(w-1)/2,(s.ay+t*s.by)/k+(h-1)/2,w,h)-margin
      if(d<0)loss+=d*d
      if(loss>=best)return
    }
    best=loss;depth=t
  }
  for(let j=0;j<=steps&&best;j++)attempt(-.69+j*step)
  for(let i=1;i<=4&&best;i++){
    const q=depth,delta=step/(1<<i)
    attempt(q-delta);attempt(q+delta)
  }
  return best?depth:null
}

function solve(A,b){
  const n=b.length
  for(let i=0;i<n;i++){
    const d=A[i][i]
    if(!(d>0))throw Error('카메라 정렬이 불안정합니다.')
    for(let j=i+1;j<n;j++){
      const k=A[j][i]/d
      for(let l=i+1;l<n;l++)A[j][l]-=k*A[i][l]
      b[j]-=k*b[i]
    }
  }
  for(let i=n-1;i>=0;i--){
    for(let j=i+1;j<n;j++)b[i]-=A[i][j]*b[j]
    b[i]/=A[i][i]
  }
  return b
}

// Bundle adjustment with a latent depth per ray. The residual is the signed
// silhouette violation in target pixels. Eliminate depth in each normal
// equation before solving for the 54 camera parameters (Schur complement).
function update(params,base,images,w,h,focals,pass,stages,order,quick){
  const count=params.length*6
  const A=Array.from({length:count},()=>new Float64Array(count)),b=new Float64Array(count)
  const eps=1e-5
  const cams=params.map((p,j)=>camera(p,focals[j],w,h))
  const deriv=params.map((p,j)=>p.map((_,l)=>{
    const v=p.slice();v[l]+=eps
    const c=camera(v,focals[j],w,h),a=cams[j]
    return ['X','Y','Z'].map((key,k)=>{
      const tr=['tx','ty','d'][k]
      return c[key].map((x,i)=>(x-a[key][i])/eps).concat((c[tr]-a[tr])/eps)
    })
  }))
  const g=new Float64Array(count),cross=new Float64Array(count),ix=new Int32Array(12)
  const storage=cams.map(()=>({})),progress=pass/(stages-1)
  const limit=h*(.004+.035*(1-progress)**3),margin=h*.0006
  const steps=quick?40:progress<.35?48:progress<.74?80:144
  const totals=[]
  for(let i=0;i<cams.length;i++){
    const {edge,inset}=images[i],source=cams[i]
    let weight=0,score=0,seen=0
    for(const [set,n] of [[edge,quick?54:progress<.6?210:390],[inset,quick?12:85]]){
      for(let q=0;q<n&&set.length;q++){
        const offset=(pass*.61803398875)%1
        const pix=set[Math.floor((q+offset)*set.length/n)]
        const u=(pix%w+.5-w*.5)/h,v=((pix/w|0)+.5-h*.5)/h
        const ray=rays(source,u,v)
        const d=witness(ray,cams,images,i,w,h,margin,steps,storage)
        seen++
        if(d===null)continue
        const x=ray[0]+ray[3]*d,y=ray[1]+ray[4]*d,z=ray[2]+ray[5]*d
        cross.fill(0)
        let dd=0,db=0
        for(let j=0;j<cams.length;j++){
          if(i===j)continue
          const a=cams[j],k=dot(a.Z,x,y,z)+a.d
          const fx=(dot(a.X,x,y,z)+a.tx)/k,fy=(dot(a.Y,x,y,z)+a.ty)/k
          const px=fx*h*a.f+(w-1)/2,py=fy*h*a.f+(h-1)/2
          const im=images[j].sdf
          const residual=margin-sample(im,px,py,w,h)
          if(residual<=0)continue
          const r=max(1,min(h*.012,residual*.38))
          const scale=h*a.f/(2*r*k)
          const dx=scale*(sample(im,px+r,py,w,h)-sample(im,px-r,py,w,h))
          const dy=scale*(sample(im,px,py+r,w,h)-sample(im,px,py-r,w,h))
          const dz=-(dx*fx+dy*fy)
          const gx=dx*a.X[0]+dy*a.Y[0]+dz*a.Z[0]
          const gy=dx*a.X[1]+dy*a.Y[1]+dz*a.Z[1]
          const gz=dx*a.X[2]+dy*a.Y[2]+dz*a.Z[2]
          const gd=gx*ray[3]+gy*ray[4]+gz*ray[5]
          const c=-dot(source.X,gx,gy,gz),e=-dot(source.Y,gx,gy,gz),t=-dot(source.Z,gx,gy,gz)
          for(let p=0;p<12;p++){
            const own=p<6,idx=own?i:j
            const [X,Y,Z]=deriv[idx][p%6]
            const key=ix[p]=6*idx+p%6
            g[key]=(own?c:dx)*(dot(X,x,y,z)+X[3])+(own?e:dy)*(dot(Y,x,y,z)+Y[3])+(own?t:dz)*(dot(Z,x,y,z)+Z[3])
          }
          const wt=1/(1+(residual/limit)**2)
          dd+=wt*gd*gd;db+=wt*gd*residual
          for(let p=0;p<12;++p){
            const key=ix[p],row=A[key],coef=wt*g[key]
            b[key]+=coef*residual
            cross[key]+=coef*gd
            for(let q=0;q<12;q++)row[ix[q]]+=coef*g[ix[q]]
          }
          score+=residual*residual;weight++
        }
        if(dd>0){
          for(let j=0;j<count;j++)if(cross[j]){
            const row=A[j],coef=cross[j]/(dd+.0005*h*h)
            b[j]-=coef*db
            for(let l=0;l<count;l++)row[l]-=coef*cross[l]
          }
        }
      }
    }
    totals.push({rms:sqrt(score/seen),mismatches:weight})
  }

  // The ring order fixes handedness, the first view anchors azimuth. Weak
  // priors prevent a disconnected mask from flying off or collapsing scale.
  const energy=(.0028*h)**2*(1+20*(1-progress)**3)
  for(let i=0;i<count;i++){
    const j=i/6|0,l=i%6,slot=order[j]
    const sigma=[.066,.066,.105,j===0?.02:slot===8?.27:.17,slot===8?.14:.15,.045][l]
    const prior=energy/(sigma*sigma)
    b[i]+=(base[j][l]-params[j][l])*prior
    A[i][i]=A[i][i]*1.034+prior
  }
  const delta=solve(A,b)
  const cap=[.023,.023,.047,.082,.06,.033]
  let rate=.84
  for(let i=0;i<count;i++)if(abs(delta[i])*rate>cap[i%6])rate=cap[i%6]/abs(delta[i])
  for(let i=0;i<count;i++)params[i/6|0][i%6]+=delta[i]*rate
  return totals
}

export function orbit(views,{rounds=42,progress,exclude=-1,quick=false,top=PI/2}={}){
  if(!Number.isInteger(rounds)||rounds<2)throw Error("정렬 반복 횟수를 확인하세요.")
  if(views.length!==9)throw Error('촬영 순서대로 정면부터 8장과 윗면 1장이 필요합니다.')
  const {width:w,height:h}=views.find((_,i)=>i!==exclude)
  if(views.some((v,i)=>i!==exclude&&(!v||v.width!==w||v.height!==h||!Number.isFinite(v.focal)||!(v.focal>0))))throw Error('사진 크기 또는 렌즈 정보가 맞지 않습니다.')
  // Preserve the angular slots even when a rejected camera is left out.
  const order=views.map((_,i)=>i).filter(i=>i!==exclude)
  const images=order.map(i=>observe(views[i],i)),focals=order.map(i=>views[i].focal)
  const ring=images.filter((_,j)=>order[j]<8)
  const mean=ring.reduce((s,v)=>s+v.span,0)/ring.length
  const base=images.map(({cx,cy,span},j)=>{
    const i=order[j]
    return [cx,cy,log(i===8?mean:.65*span+.35*mean),i===8?0:-i*PI/4,i===8?top:.12,0]
  })
  const params=base.map(p=>p.slice())
  let totals
  for(let pass=0;pass<rounds;pass++){
    totals=update(params,base,images,w,h,focals,pass,rounds,order,quick)
    progress?.((pass+1)/rounds,totals,params)
  }
  const solved=Array(views.length).fill(null)
  params.forEach((p,i)=>{
    const {matrix,eye}=camera(p,focals[i],w,h)
    const error=totals[i].rms
    solved[order[i]]={matrix,eye,params:p,error,confidence:clamp(1/(1+error/(h*.011)),.16,1)}
  })
  return solved
}
