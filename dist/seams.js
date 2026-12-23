// Snap only shared edges of adjacent rigid plates. Each column is a short
// search corridor, bounded by the first unrelated label or background pixel.
const pairs=new Set(['head/chest','chest/core','core/belt','cap/upper','upper/lower','lower/fist','belt/thigh','thigh/shin','shin/foot'])
export function refineSeams(p,m,items,owner){
 const {w,h,raw:{data:d}}=p,H=m.floor-m.neck
 const radius=Math.max(2,Math.min(16,Math.round(H*.021)))
 const minRun=Math.max(6,Math.round(H*.018))
 const allowed=items.map(a=>items.map(b=>pairs.has(a.name+'/'+b.name)&&(!a.k||a.k===b.k)))
 const groups=new Map(),counts=new Int32Array(items.length+1)
 for(let i=0;i<owner.length;i++){
  const b=owner[i]
  if(!b)continue
  counts[b]++
  const a=owner[i-w]
  if(!a||a===b||!allowed[a-1][b-1])continue
  const key=a*256+b
  if(!groups.has(key))groups.set(key,new Map())
  const edge=groups.get(key),x=i%w
  edge.set(x,edge.has(x)?-1:i)
 }
 const room=counts.map(n=>Math.min(Math.floor(n*.135),Math.max(0,n-Math.ceil(.0008*H*H))))
 const diff=(a,b)=>Math.abs(d[a*4]-d[b*4])+Math.abs(d[a*4+1]-d[b*4+1])+Math.abs(d[a*4+2]-d[b*4+2])
 let moved=0
 function solve(run){
  if(run.length<minRun)return
  const a=owner[run[0]-w],b=owner[run[0]]
  let last=[],base=0
  for(const i of run){
   const row=[]
   let lo=i,hi=i
   while(lo>i-radius*w&&owner[lo-2*w]===a)lo-=w
   while(hi<i+radius*w&&owner[hi+w]===b)hi+=w
   for(let j=lo;j<=hi;j+=w){
    const y=Math.floor(j/w),offset=(j-i)/w
    const local=diff(j-w,j)
    const wide=j>lo&&j<hi?diff(j-2*w,j+w):local
    const edge=.78*Math.min(150,local)+.22*Math.min(150,wide)
    const gain=edge-44*Math.abs(offset)/radius
    if(!offset)base+=edge
    let score=last.length?-Infinity:gain,prev
    for(const l of last){
     const jump=Math.abs(l.y-y)
     const value=l.score+gain-10*jump-25*Math.max(0,jump-1)
     if(value>score){score=value;prev=l}
    }
    row.push({i,j,y,prev,score,edge})
   }
   last=row
  }
  const end=last.reduce((u,v)=>u.score>v.score?u:v)
  if(end.score<base+run.length*12)return
  let strong=0,toA=0,toB=0
  for(let t=end;t;t=t.prev){
   if(t.edge>=52)strong++
   const dy=(t.j-t.i)/w
   if(dy>0)toA+=dy;else toB-=dy
  }
  if(strong<run.length*.54||toA>room[b]||toB>room[a])return
  room[a]-=toB;room[b]-=toA
  for(let t=end;t;t=t.prev){
   for(let j=Math.min(t.i,t.j);j<Math.max(t.i,t.j);j+=w){
    owner[j]=t.j>t.i?a:b;moved++
   }
  }
 }
 for(const edge of groups.values()){
  let run=[]
  for(let x=0;x<=w;x++){
   const i=edge.get(x)
   if(!(i>0)||run.length&&Math.abs(i-run.at(-1)-1)>w*3){solve(run);run=[]}
   if(i>0)run.push(i)
  }
 }
 return moved
}

// A foreshortened boot can end above the shared floor. Only attempt recovery
// if its normal socket is empty and a broad toe is connected to this shin.
export function recoverBoot(p,m,items,owner){
 if(m.index!==0&&m.index!==4)return 0
 const H=m.floor-m.neck,{mask,w}=p
 const limit=Math.max(12,Math.ceil(.00064*H*H))
 let restored=0
 for(const s of [-1,1]){
  const k=-s*(m.index===4?-1:1)
  const id=name=>items.findIndex(o=>o.name===name&&o.k===k)+1
  const foot=id('foot'),shin=id('shin')
  if(!foot||!shin)continue
  const start=Math.round(m.x+s*.024*H)
  let count=0,base=-1,peak=0,peakY=0
  for(let j=w*Math.max(0,Math.floor(m.floor-.235*H));j<w*m.floor&&count<limit;j++)if(owner[j]===foot)count++
  if(count>=limit)continue
  const cells=[]
  for(let y=m.floor-1;y>m.floor-.235*H;y--){
   let widest=0,run=0
   for(let x=start;x>=0&&x<w&&Math.abs(x-m.x)<H*.44;x+=s){
    const i=y*w+x
    if(mask[i]&&(!owner[i]||owner[i]===shin||owner[i]===foot)){
     run++;cells.push(i);widest=Math.max(run,widest)
    }else run=0
   }
   if(widest>.052*H&&base<0)base=y
   if(widest>peak){peak=widest;peakY=y}
  }
  if(base<m.floor-.16*H||base>m.floor-.055*H||peak<H*.10||peakY<base-H*.107)continue
  const set=new Set(cells),seen=new Set()
  for(const i of cells){
   if(seen.has(i)||Math.floor(i/w)<base-H*.025)continue
   const q=[i]
   seen.add(i)
   let hits=0,top=base
   for(let t=0;t<q.length;t++){
    const j=q[t]
    top=Math.min(top,Math.floor(j/w))
    if(owner[j]===shin)hits++
    for(const u of [j-1,j+1,j-w,j+w])if(set.has(u)&&!seen.has(u)&&Math.abs(j%w-u%w)<=1){
     q.push(u);seen.add(u)
    }
   }
   if(hits<limit||top>base-.09*H)continue
   const cut=Math.max(m.knee+.055*H,Math.min(peakY-.025*H,base-.093*H))
   const boot=q.filter(j=>Math.floor(j/w)>=cut)
   if(boot.length<limit*2||q.length-boot.length<limit)continue
   for(const j of boot)if(owner[j]!==foot){owner[j]=foot;restored++}
   break
  }
 }
 return restored
}
