// Reserve a measured interval around hinges without moving the skeleton.
// Only trim the textured shell. Keep the recessed strut on the joint axis.
export function fitShell(verts,start,name,k,h,opt,layout){
 if(!layout||!layout.strength||start>=verts.length)return
 const {strength:s,torso,span}=layout
 const limb=['upper','lower','thigh','shin'].includes(name)
 let top=-Infinity,bottom=Infinity,minX=Infinity,maxX=-Infinity
 for(let j=start;j<verts.length;j+=3){
  minX=Math.min(minX,verts[j]);maxX=Math.max(maxX,verts[j])
  top=Math.max(top,verts[j+1]);bottom=Math.min(bottom,verts[j+1])
 }
 const height=top-bottom,width=maxX-minX
 if(!height||!width)return
 const upper=name==='upper'||name==='thigh'
 const gap=Math.min(h*.115,width*.18,23)*s
 for(let j=start;j<verts.length;j+=3){
  const v=(top-verts[j+1])/height
  if(limb){
   const trim=(upper?v:1-v)
   const taper=1-s*.14*Math.max(0,(trim-.76)/.24)
   verts[j]*=taper
   verts[j+2]*=taper
   verts[j+1]+=(upper?v:-(1-v))*gap
  }
  if(name==='chest'){
   // Belt starts at 0.285 of the spine. Don't let a tall chest crop
   // cover the waist or reach through both shoulder sockets.
   const targetH=Math.min(height,torso*.485+top)
   const targetW=Math.min(width,span*1.53)
   verts[j+1]+=v*(height-targetH)*s
   verts[j]*=1+s*(targetW/width-1)
  }
  if(name==='core'){
   // Start underneath the breastplate and finish inside the belt.
   const y=torso*(.045-.38*v)
   verts[j+1]+=s*(y-verts[j+1])
  }
  if(name==='cap'&&k){
   const inward=k===1?maxX:-minX
   const clearance=Math.min(29,Math.max(0,inward-span*.29))
   verts[j]-=k*s*clearance
  }
 }
}
