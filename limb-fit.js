// Solve around the moving hip. The knee pole is perpendicular to the
// target in the sagittal plane, so both lengths survive lateral movement.
export function solveLeg(leg,upper,lower){
 const hip=leg.hip.xyz,end=leg.ankle.xyz,mid=leg.knee.xyz
 let x=end[0]-hip[0],y=end[1]-hip[1],z=end[2]-hip[2]
 let r=Math.hypot(x,y,z)
 if(r<1e-6){y=-1;r=1;x=z=0}
 const reach=Math.max(Math.abs(upper-lower)+.1,Math.min(upper+lower-.05,r))
 x/=r;y/=r;z/=r
 const u=(upper*upper-lower*lower+reach*reach)/(2*reach)
 const bend=Math.sqrt(Math.max(0,upper*upper-u*u))
 const length=Math.hypot(y,z)
 end[0]=hip[0]+x*reach;end[1]=hip[1]+y*reach;end[2]=hip[2]+z*reach
 mid[0]=hip[0]+x*u
 mid[1]=hip[1]+y*u+(length>1e-8?z/length:0)*bend
 mid[2]=hip[2]+z*u+(length>1e-8?-y/length:1)*bend
}
export function solveArm(arm,upper,lower){
 const s=arm.shoulder.xyz,e=arm.elbow.xyz,w=arm.wrist.xyz
 const a=upper/(Math.hypot(e[0]-s[0],e[1]-s[1],e[2]-s[2])||1)
 const b=lower/(Math.hypot(w[0]-e[0],w[1]-e[1],w[2]-e[2])||1)
 for(let i=0;i<3;i++){
  const offset=(w[i]-e[i])*b
  e[i]=s[i]+(e[i]-s[i])*a
  w[i]=e[i]+offset
 }
}

// Remove photographed limb tilt once, before posing. Sample near each
// socket rather than letting a single projecting fin move the attachment.
export function alignPlate(verts,start,h,shape,k,w){
 const rows=shape.skin?.rows
 if(!rows||rows.length<12)return
 function center(begin,end){
  const points=rows.slice(Math.round(begin*rows.length),Math.round(end*rows.length))
   .filter(row=>row&&row[1]-row[0]>.16).map(([a,b])=>(a+b-1)/2).sort((a,b)=>a-b)
  return points.length>=3?points[points.length>>1]:null
 }
 const a=center(.045,.26),b=center(.74,.955)
 if(a===null||b===null||Math.abs(b-a)<.055)return
 const sign=!!shape.skin.flip!==(k===1)?-1:1
 const slope=Math.max(-.55,Math.min(.55,(b-a)/.7))
 for(let i=start;i<verts.length;i+=3){
  const t=Math.max(0,Math.min(1,-verts[i+1]/h))
  verts[i]-=sign*w*((a+b)/2+slope*(t-.5))
 }
}
