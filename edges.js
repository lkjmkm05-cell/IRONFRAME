// Move a nearby bone boundary to a strong photo edge. Never cross another
// part, transparent gap, or the centre of a narrow strip of armour.
export function alignEdges(ids, w, h, rgba, height) {
 const reach=Math.max(2,Math.min(18,Math.round(height*.023)))
 const output=ids.slice(), strength=new Uint8Array(ids.length)
 function change(i,j){
  i*=4;j*=4
  return Math.max(Math.abs(rgba[i]-rgba[j]),Math.abs(rgba[i+1]-rgba[j+1]),Math.abs(rgba[i+2]-rgba[j+2]))
 }
 function scan(i,step,limit){
  const a=ids[i-step],b=ids[i]
  if(!a||!b||a===b)return
  const base=change(i,i-step)
  if(base>=36)return
  let score=34,offset=0
  for(const sign of [-1,1]){
   const start=sign<0?i-step:i,dir=step*sign
   const room=sign<0?limit:(step===1?w:h)-limit
   let span=1
   while(span<room&&span<=reach*2&&ids[start+dir*span]===ids[start])span++
   for(let n=1;n<=Math.floor((span-1)/2);n++){
    const j=start+dir*n
    const delta=change(j,j-dir)
    // Require a sustained transition, not a one-pixel highlight.
    const quality=Math.min(delta,change(j+dir,j-dir))-base-n*1.5
    if(quality>score){score=quality;offset=n*sign}
    if(delta>=36)break
   }
  }
  for(let k=Math.min(0,offset);k<Math.max(0,offset);k++){
   const j=i+k*step
   if(score>strength[j]){output[j]=offset<0?b:a;strength[j]=score}
  }
 }
 for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i++){
  if(!ids[i])continue
  if(x&&ids[i-1]!==ids[i])scan(i,1,x)
  if(y&&ids[i-w]!==ids[i])scan(i,w,y)
 }
 return output
}
