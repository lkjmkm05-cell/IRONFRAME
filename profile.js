// Slot numbers follow the original front photo, whose screen-left arm is the unit's right.
export const profileStart=view=>view===2?3:view===6?11:0
export function syncProfile(d){
 const start=profileStart(d.profile)
 if(!start)return
 for(let i=0;i<8;i++)d.joints[14-start+i]=d.joints[start+i].slice()
}
export function groups(view){
 const start=profileStart(view),ids=(n,k)=>Array.from({length:k},(_,i)=>n+i)
 const arms=start?ids(start,4):[...ids(3,4),...ids(11,4)]
 const legs=start?ids(start+4,4):[...ids(7,4),...ids(15,4)]
 return {all:[0,1,2,...arms,...legs],body:[0,1,2],arms,legs}
}
export function profileDraft(p,d,view){
 const start=profileStart(view)
 if(!start)return d
 const [x,y,w,h]=p.bounds,sign=view===2?1:-1
 // Follow the main vertical mass. Exclude blades and fins that extend far behind the body.
 const rows=[]
 for(let v=0;v<h;v++){
  const runs=[]
  for(let u=x;u<x+w;){
   if(!p.mask[(v+y)*p.w+u]){u++;continue}
   const a=u
   while(u<x+w&&p.mask[(v+y)*p.w+u])u++
   runs.push([a,u-1])
  }
  rows.push(runs)
 }
 const spine=rows.slice(Math.floor(h*.28),Math.ceil(h*.86)).map(r=>r.slice().sort((a,b)=>b[1]-b[0]-a[1]+a[0])[0]).filter(Boolean).map(([a,b])=>(a+b)/2).sort((a,b)=>a-b)
 const mid=spine[spine.length>>1]??x+w/2
 function at(level,offset=0){
  const target=mid+sign*h*offset,v=Math.round(level*(h-1))
  let best=Infinity,pos=[mid,y+v]
  for(let i=Math.max(0,v-Math.ceil(h*.04));i<=Math.min(h-1,v+Math.ceil(h*.04));i++){
   for(const [l,r] of rows[i]){
    const u=Math.max(l,Math.min(r,target)),score=Math.abs(u-target)+Math.abs(v-i)*3+.27*Math.abs(u-(l+r)/2)
    if(score<best){pos=[u,y+i];best=score}
   }
  }
  return pos
 }
 const pts=[at(.205,.013),at(.292,.01),at(.52)]
 d.joints.splice(0,3,...pts)
 d.joints.splice(start,8,at(.31,-.035),at(.422,-.048),at(.535,-.046),at(.605,-.03),at(.535),at(.71,.01),at(.907),at(.97,.094))
 d.profile=view
 syncProfile(d)
 return d
}
export function partIndex(profile,n){
 const start=profileStart(profile)
 if(!start||n<2||n>=14)return n
 return (start===3?2:8)+(n-2)%6
}
