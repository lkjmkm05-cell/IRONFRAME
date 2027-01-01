// 발에서 올라오는 두 단면이 각각 이어지는 동안만 따라간다.
// 두 다리가 하나로 합쳐진 줄에서 멈추므로 가운데 별도로 매달린 치마와 바깥 손은 제외된다.
export function depthSpans(lines,step){
  const spans=[]
  for(const line of lines){
    const box={...line}
    for(let i=spans.length-1;i>=0;i--){
      const b=spans[i]
      if(Math.min(box.right,b.right)+step<Math.max(box.left,b.left)||
        Math.min(box.front,b.front)+step<Math.max(box.back,b.back))continue
      box.left=Math.min(box.left,b.left);box.right=Math.max(box.right,b.right)
      box.front=Math.max(box.front,b.front);box.back=Math.min(box.back,b.back)
      spans.splice(i,1)
    }
    spans.push(box)
  }
  return spans.map(b=>({...b,x:(b.left+b.right)/2,z:(b.front+b.back)/2,
    w:b.right-b.left,d:b.front-b.back,area:(b.right-b.left)*(b.front-b.back)}))
}
export function legTracks(rows,axis,step){
  const tracks=[]
  let previous
  for(const r of rows){
    const pair={}
    for(const [s,sign] of [['R',-1],['L',1]]){
      const last=previous?.[s]
      let available=r.spans
      if(last&&!available.some(b=>sign*(b.x-axis)>0&&b.left<=last.x&&last.x<=b.right&&
        (sign<0?b.right<=axis+step:b.left>=axis-step)))available=depthSpans(r.lines,step*.3)
      const spans=available.filter(b=>sign*(b.x-axis)>0&&(sign<0?b.right<=axis+step:b.left>=axis-step))
      if(!last){
        pair[s]=spans.reduce((a,b)=>!a||a.area<b.area?b:a,null)
        continue
      }
      const touching=spans.filter(b=>Math.min(b.right,last.right)-Math.max(b.left,last.left)>=-step &&
        Math.min(b.front,last.front)-Math.max(b.back,last.back)>=-step)
      pair[s]=touching.sort((a,b)=>Math.hypot(a.x-last.x,a.z-last.z)-Math.hypot(b.x-last.x,b.z-last.z))[0]
    }
    if(!pair.L||!pair.R){if(previous)break;continue}
    tracks.push({row:r,...pair})
    previous=pair
  }
  return tracks
}
