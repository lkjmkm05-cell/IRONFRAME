// 등짐이 팔 뒤에 붙거나 막대가 팔과 몸을 가로지르면 좌우 빈틈만으로는 팔을 끝까지 따라갈 수 없다.
// 깊이까지 나눈 단면으로 팔만 골라 손끝까지 잇고, 팔과 등짐 사이의 깊이를 함께 돌려준다.
import {depthSpans} from './tracks.js'
const mid=(a,b)=>(a+b)/2,median=a=>a.slice().sort((x,y)=>x-y)[a.length>>1]
const overlap=(a,b)=>Math.min(a.right,b.right)>Math.max(a.left,b.left)

export function followArm({rows,arms,side,height,step,onLeg=()=>false}){
  const sign=side==='R'?-1:1,j=side==='R'?0:1,found=new Map()
  const pieces=(r,gap)=>depthSpans(r.lines,step*.3).filter(b=>b.w>step&&sign*(b.x-gap)>0)
  const largest=list=>list.reduce((a,b)=>!a||b.area>a.area?b:a,null)
  for(const r of arms){
    const box=largest(pieces(r,r.split.gap[j]).filter(b=>sign<0?b.left<r.split.R.right:b.right>r.split.L.left))
    if(box)found.set(r.i,{box,gap:r.split.gap[j]})
  }
  if(found.size<8)return null
  const usual=median([...found.values()].map(f=>f.box.back)),width=median([...found.values()].map(f=>f.box.w))
  // 팔 뒤나 바깥에 떨어져 늘어진 날개도 같은 높이에 오래 이어지면 등짐이다. 팔로 묶으면 팔을 들 때 딸려 온다.
  const beside=(row,box,gap)=>pieces(row,gap).some(b=>b!==box&&b.front<box.z&&b.area>.15*box.area&&
    (sign<0?b.right<box.right:b.left>box.left))
  // 팔보다 눈에 띄게 뒤로 나온 단면은 등짐과 붙은 것이다. 날개가 따로 보이는 높이라면 팔꿈치 덮개다.
  const fused=(box,i,gap)=>box.back<usual-.04*height&&!(i!==undefined&&beside(rows[i],box,gap))
  const first=arms[0].i
  let last=[...found].filter(([i,f])=>!fused(f.box,i,f.gap)).sort(([a],[b])=>a-b)[0]?.[1].box
  if(!last)return null
  let crossed=0,miss=0,end=rows[first].y,skipped=false,sure=false
  for(let i=first-1;i>=0;i--){
    const core=rows[i].spans.find(b=>b.left<arms[0].split.core.right&&b.right>arms[0].split.core.left)
    // 꼬리나 가운데 장갑만 축에 걸치면 그 옆의 다리까지가 몸이다.
    const body=core&&[core,...rows[i].spans.filter(b=>onLeg(i,side,b))]
    const edge=core&&(sign<0?Math.min(...body.map(b=>b.left)):Math.max(...body.map(b=>b.right)))
    const list=core?pieces(rows[i],edge).filter(b=>sign*((sign<0?b.right:b.left)-edge)>0&&overlap(b,last)&&b.w<1.7*width):[]
    const box=largest(list)
    if(box){
      if(miss){skipped=true;miss=0}
      found.set(i,{box,gap:mid(edge,sign<0?box.right:box.left)});end=rows[i].y
      if(!fused(box))last=box
      continue
    }
    // 팔이 있던 자리가 비었으면 손끝이고, 메워져 있으면 막대가 지나가는 높이다.
    if(!rows[i].spans.some(b=>b.left<last.x&&b.right>last.x)||++miss>.05*rows.length)break
    crossed++
  }
  // 팔꿈치와 손목 덮개도 조금은 뒤로 나온다. 그보다 깊을 때만 등짐으로 본다.
  const blocked=[...found].filter(([i,f])=>f.box.back<usual-.055*height&&!beside(rows[i],f.box,f.gap)).length
  const apart=[...found].filter(([i,f])=>beside(rows[i],f.box,f.gap)).length
  const hung=apart>=.06*rows.length
  if(!skipped&&blocked<3){
    if(!hung)return null
    // 가로막힌 곳이 없으면 팔의 단면은 손끝까지 이어진다. 옆으로 건너뛴 곳부터는 허리 장갑이나 날개이므로 버린다.
    const order=[...found.keys()].sort((a,b)=>b-a)
    let prev=null,low=first
    for(const i of order){
      const {box}=found.get(i)
      if(i<arms[arms.length>>1].i&&prev&&(!overlap(box,prev)||Math.abs(box.x-prev.x)>.5*width)){
        for(const k of order)if(k<=i)found.delete(k)
        sure=true
        break
      }
      prev=box;low=i
    }
    end=rows[Math.min(first,low)].y
  }
  const clean=[...found].filter(([i,f])=>!fused(f.box,i,f.gap)).map(([i,f])=>({i,...f})).sort((a,b)=>a.i-b.i)
  const low=Math.min(...found.keys())
  // 붙은 높이의 팔은 위아래의 깨끗한 단면 사이를 잇는다.
  const at=i=>{
    const b=clean.find(f=>f.i>=i)??clean.at(-1),a=clean.findLast(f=>f.i<=i)??clean[0]
    const t=a===b||a.i===b.i?0:(i-a.i)/(b.i-a.i),mix=k=>a.box[k]+(b.box[k]-a.box[k])*t
    const box={left:mix('left'),right:mix('right'),back:mix('back'),front:mix('front')}
    return {...box,x:mid(box.left,box.right),z:mid(box.back,box.front),w:box.right-box.left,d:box.front-box.back,
      gap:found.get(i)?.gap??a.gap+(b.gap-a.gap)*t}
  }
  const track=rows.map(r=>r.i<low||r.i>arms.at(-1).i?null:at(r.i))
  // 등짐이 붙은 높이와 그 바로 위아래에서만 팔 뒤를 자른다.
  const rear=rows.map(r=>{
    const box=track[r.i],top=track[arms.at(-1).i]
    // 겨드랑이 위에서는 팔과 등짐이 몸통에 붙어 단면으로 나눌 수 없다. 마지막 팔의 뒷면을 그대로 올린다.
    if(!box)return r.i>arms.at(-1).i?[top.back-.006*height,sign*top.x+height,top.z]:null
    const near=r.i>arms.at(-1).i-3||[-2,-1,0,1,2].some(d=>{
      const row=rows[r.i+d],f=found.get(r.i+d),t=row&&track[row.i]
      return t&&(!f||fused(f.box,row.i,f.gap)||pieces(row,t.gap).some(b=>b!==f.box&&b.front<(hung?t.z:t.back)&&b.area>.15*f.box.area))
    })
    // 팔보다 바깥으로 나온 것은 팔의 앞쪽 절반에서만 팔로 본다.
    return near?[box.back-.006*height,sign*(sign<0?box.left:box.right)+.006*height,box.z]:[box.back-.07*height,sign*box.x+height,box.z]
  })
  return {end,track,rear,crossed,sure}
}
