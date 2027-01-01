// 사람이 옮긴 관절에 맞춰 팔로 자를 영역과 걸음을 다시 정한다.
// 핀만 옮기면 팔 영역의 아래 끝과 안쪽 경계가 처음 찾은 곳에 남아 짧게 잡힌 팔이 길어지지 않는다.
import {bodySections} from './fit.js'
import {walkable} from './stride.js'
const sides=['R','L'],mid=(a,b)=>(a+b)/2
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x))
const sections=new WeakMap()
function slices(packed,rig){
  let found=sections.get(packed)
  if(!found)sections.set(packed,found=bodySections(packed,rig))
  return found
}

// 눌러서 옮긴 점의 깊이를 그 자리의 기체 가운데로 맞추고, 손목과 발목을 옮기면 팔꿈치와 무릎도 따라가게 한다.
export function drop(packed,rig,pins,key,[x,y]){
  const {rows,floor,step}=slices(packed,rig),{height}=rig,old=pins[key],out={...pins}
  const row=rows[clamp(Math.floor((y-floor)/step),0,rows.length-1)]
  const lines=row.lines.filter(l=>l.left<x+.03*height&&l.right>x-.03*height)
  const z=lines.length?mid(Math.min(...lines.map(l=>l.back)),Math.max(...lines.map(l=>l.front))):old[2]
  out[key]=[x,y,clamp(z,old[2]-.06*height,old[2]+.06*height)]
  const s=key.at(-1),chain={hand:['arm','fore'],foot:['thigh','shin']}[key.slice(0,-1)]
  if(chain){
    const [top,bend]=chain.map(k=>pins[k+s]),t=clamp((top[1]-bend[1])/(top[1]-old[1]||1),.2,.8)
    out[chain[1]+s]=bend.map((v,i)=>v+t*(out[key][i]-old[i]))
  }
  return out
}
export const ordered=pins=>sides.every(s=>[['arm','fore','hand'],['thigh','shin','foot']].every(([a,b,c])=>
  pins[a+s][1]>pins[b+s][1]&&pins[b+s][1]>pins[c+s][1]))

// base는 바꾸지 않는다. 같은 base와 핀이면 결과도 같아 되돌리기를 그대로 쓸 수 있다.
export function mend(packed,base,pins,confirmed=[]){
  const moved=key=>pins[key].some((v,i)=>v!==base.pins[key][i])
  const rig={...base,pins,cuts:{...base.cuts}},{height}=base
  if(base.anatomy)rig.anatomy={...base.anatomy,gaps:base.anatomy.gaps.slice(),freed:(base.anatomy.freed??[]).slice()}
  for(const s of sides){
    const keys=['arm','fore','hand'].map(k=>k+s),a=rig.anatomy
    const guessed=a?.joinedArms&&!a.freed.includes(s)
    if(!keys.some(moved)&&!(guessed&&keys.some(k=>confirmed.includes(k))))continue
    const {rows,floor,step}=slices(packed,base),sign=s==='R'?-1:1,j=s==='R'?0:1
    const [arm,fore,hand]=keys.map(k=>pins[k]),old=base.cuts[s]
    const width=clamp(old.armWidth,.06*height,.13*height)
    // 손목에서 손끝까지는 처음 나눌 때와 같은 비율이다. 이미 찾은 손끝을 잘라 올리지는 않는다.
    const end=Math.min(old.end,hand[1]-.22/.78*(arm[1]-hand[1])-1.6*step)
    const line=y=>{
      const [p,q]=y>fore[1]?[arm,fore]:[fore,hand],t=(p[1]-y)/(p[1]-q[1]||1)
      return p[0]+(q[0]-p[0])*clamp(t,0,1)
    }
    const border=row=>{
      const x=line(row.y),want=x-sign*.55*width
      let best=null
      // 실제 빈틈이 있으면 그 가운데, 팔이 몸에 붙은 높이는 팔 굵기만큼 안쪽에서 자른다.
      for(let i=1;i<row.spans.length;i++){
        const gap=mid(row.spans[i-1].right,row.spans[i].left)
        if(sign*(x-gap)>0&&Math.abs(gap-want)<.7*width&&(best===null||Math.abs(gap-want)<Math.abs(best-want)))best=gap
      }
      return best??want
    }
    if(a){
      const shift=hand.some((v,i)=>v!==base.pins[keys[2]][i])||guessed
      for(const row of rows){
        if(row.y<end-2*step||row.y>arm[1])continue
        const now=a.gaps[row.i]??a.defaultGap,want=line(row.y)-sign*.55*width
        // 처음 찾은 빈틈이 새 팔과 맞으면 그대로 둔다.
        if(row.y>old.end&&!guessed&&Math.abs(now[j]-want)<.8*width&&sign*(line(row.y)-now[j])>0)continue
        if(!shift&&row.y<=old.end)continue
        const next=now.slice()
        next[j]=border(row)
        a.gaps[row.i]=next
      }
      if(guessed)a.freed.push(s)
      rig.cuts[s]={...old,end}
    }else if(end<old.end){
      const row=rows[clamp(Math.floor((end-floor)/step),0,rows.length-1)]
      rig.cuts[s]={...old,end,edge:border(row)}
    }
  }
  if(sides.some(s=>['thigh','shin','foot'].some(k=>moved(k+s)))){
    rig.stride=.82*Math.min(...sides.map(s=>pins['thigh'+s][1]-pins['foot'+s][1]))/height
    Object.assign(rig,walkable(rig))
  }
  return rig
}
