// 레이더. 위쪽이 지금 보고 있는 방향이다. 판정에는 관여하지 않는다.
export const reach=120
const ally='#7dffe9',foe='#ff9969'

// 가운데를 0, 테두리를 1로 한 위치. 탑에 가려진 상대는 거리를 알리지 않도록
// 방향만 테두리에 표시한다.
export function blips({unit,enemy,others=[]},forward,veiled=()=>false){
  const c=Math.cos(forward),s=Math.sin(forward),list=[]
  for(const u of [enemy,...others]){
    if(!u?.hp)continue
    const dx=u.x-unit.x,dz=u.z-unit.z,right=dx*c+dz*s,ahead=dx*s-dz*c,d=Math.hypot(right,ahead)||1
    const hostile=u.slot%2===1,hidden=hostile&&veiled(u.slot)
    const k=hidden||d>reach?1/d:1/reach
    list.push({x:right*k,y:-ahead*k,hostile,hidden,target:u===enemy})
  }
  return list
}
export class Radar {
  constructor(canvas){this.canvas=canvas;this.pen=canvas.getContext('2d')}
  draw(state,forward,towers,veiled){
    const {canvas,pen:g}=this,size=Math.round(canvas.clientWidth*Math.min(2,devicePixelRatio))
    if(!size)return
    if(canvas.width!==size)canvas.width=canvas.height=size
    const r=size/2,edge=r*.9,line=Math.max(1,size/110)
    g.setTransform(1,0,0,1,0,0)
    g.clearRect(0,0,size,size)
    g.translate(r,r)
    g.beginPath();g.arc(0,0,edge,0,7);g.fillStyle='#071722c9';g.fill()
    g.save();g.clip()
    g.lineWidth=line;g.strokeStyle='#5f93a655'
    for(const k of [1/3,2/3]){g.beginPath();g.arc(0,0,edge*k,0,7);g.stroke()}
    g.beginPath();g.moveTo(-edge,0);g.lineTo(edge,0);g.moveTo(0,-edge);g.lineTo(0,edge);g.stroke()
    // 카메라가 보는 범위
    g.beginPath();g.moveTo(0,0);g.arc(0,0,edge,-Math.PI/2-.55,-Math.PI/2+.55);g.fillStyle='#c9f4ff2e';g.fill()
    const c=Math.cos(forward),s=Math.sin(forward),{unit}=state
    g.fillStyle='#8fa9b5a6'
    for(const t of towers){
      const dx=t.x-unit.x,dz=t.z-unit.z
      g.beginPath();g.arc((dx*c+dz*s)/reach*edge,(dz*c-dx*s)/reach*edge,t.r/reach*edge,0,7);g.fill()
    }
    g.restore()
    g.beginPath();g.arc(0,0,edge,0,7);g.lineWidth=line*1.6;g.strokeStyle='#8fd0e4';g.stroke()
    const dot=size*.045
    for(const b of blips(state,forward,veiled)){
      g.save();g.translate(b.x*edge,b.y*edge)
      g.fillStyle=g.strokeStyle=b.hostile?foe:ally;g.lineWidth=line*1.6
      // 상대는 마름모, 아군은 원. 가려진 상대는 속이 비어 있다.
      g.beginPath()
      if(b.hostile){g.moveTo(0,-dot*1.3);g.lineTo(dot*1.3,0);g.lineTo(0,dot*1.3);g.lineTo(-dot*1.3,0);g.closePath()}
      else g.arc(0,0,dot,0,7)
      if(b.hidden){g.fillStyle='#071722';g.fill();g.stroke()}else g.fill()
      if(b.target){g.beginPath();g.arc(0,0,dot*2.1,0,7);g.strokeStyle='#fff';g.lineWidth=line;g.stroke()}
      g.restore()
    }
    g.fillStyle='#fff';g.beginPath();g.moveTo(0,-dot*1.3);g.lineTo(dot,dot);g.lineTo(0,dot*.5);g.lineTo(-dot,dot);g.fill()
  }
}
