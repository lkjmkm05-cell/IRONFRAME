// 조준 표시. 모양과 글자로 먼저 구분하고 색은 보조로 쓴다. 판정에는 관여하지 않는다.
import * as T from '../../t.js'
import {synced} from '../combat/ballistics.js'

export const sights={
  sync:{label:'동기화',color:0x7dffe9},
  direct:{label:'직사',color:0xffc04d},
  veil:{label:'가림',color:0xcdb8ff},
  far:{label:'사거리 밖',color:0xb4bec4,top:1.9},
  safe:{label:'보호',color:0xffffff}
}
// 너무 가까워 동기화가 풀린 경우도 직사다.
export function sightOf(weapon,range,target,hidden=false){
  if(target.down||target.shield||target.rise)return 'safe'
  if(hidden)return 'veil'
  if(range>weapon.unsync_max_range_m)return 'far'
  return synced(weapon,range)?'sync':'direct'
}
// 경계에서 깜빡이지 않도록 새 값이 4틱 이어질 때 바꾼다.
const hold=4
class Steady {
  constructor(value){this.value=value;this.count=0}
  next(value){
    if(value!==this.last){this.last=value;this.count=0}
    if(value!==this.value&&++this.count>=hold)this.value=value
    return this.value
  }
}
export class Sight {
  // 한 틱마다 부른다. 표적이 바뀌거나 재출격하면 기다리지 않고 새로 시작한다.
  tick({enemy,range,hidden},weapon,melee){
    const state=sightOf(weapon,range,enemy,hidden),near=enemy.hp>0&&!hidden&&synced(melee,range)
    const key=enemy.slot+':'+enemy.warp
    if(key!==this.key){
      this.key=key
      this.aim=new Steady(state);this.lunge=new Steady(near)
    }
    this.state=this.aim.next(state)
    this.near=this.lunge.next(near)
    return this
  }
}

// 호는 [안쪽, 바깥쪽, 시작각, 끝각], 막대는 [x0, y0, x1, y1]이다.
const TAU=Math.PI*2
const corner=(x,y)=>[[x,y,x-Math.sign(x)*1.05,y-Math.sign(y)*.3],[x,y,x-Math.sign(x)*.3,y-Math.sign(y)*1.05]]
export const shapes={
  sync:{arcs:[[2.95,3.25,0,TAU]],bars:[[3.5,3.5],[-3.5,3.5],[-3.5,-3.5],[3.5,-3.5]].flatMap(p=>corner(...p))},
  direct:{arcs:Array.from({length:10},(_,i)=>[2.95,3.25,i*TAU/10,(i+.52)*TAU/10]),bars:[]},
  // 위아래가 잘린 고리와 가로 막대
  veil:{arcs:[[2.95,3.25,0,.75],[2.95,3.25,TAU-.75,TAU],[2.95,3.25,Math.PI-.75,Math.PI+.75]],bars:[[-1.5,-.16,1.5,.16]]},
  far:{arcs:[],bars:[[-1.25,-.16,1.25,.16],[-.16,-1.25,.16,1.25]]},
  safe:{arcs:[[2.3,2.6,0,TAU],[3.1,3.4,0,TAU]],bars:[]}
}
function build({arcs,bars},grow){
  const points=[]
  const quad=(a,b,c,d)=>{for(const p of [a,b,c,a,c,d])points.push(p[0],p[1],0)}
  for(const [r0,r1,from,to] of arcs){
    const a=r0-grow,b=r1+grow,pad=to-from<6?grow/r1:0,n=Math.ceil((to-from)*9)
    const at=(r,i)=>{const t=from-pad+(to-from+2*pad)*i/n;return [Math.cos(t)*r,Math.sin(t)*r]}
    for(let i=0;i<n;i++)quad(at(a,i),at(b,i),at(b,i+1),at(a,i+1))
  }
  for(const [x0,y0,x1,y1] of bars){
    const l=Math.min(x0,x1)-grow,r=Math.max(x0,x1)+grow,d=Math.min(y0,y1)-grow,u=Math.max(y0,y1)+grow
    quad([l,d],[r,d],[r,u],[l,u])
  }
  return new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(points,3))
}
// 밝은 선 밑에 어두운 테두리를 깔아 밝은 기체 위에서도 보이게 한다.
export function reticle(){
  const group=new T.Group(),looks={}
  for(const [state,shape] of Object.entries(shapes)){
    const look=looks[state]=new T.Group()
    for(const [grow,color,opacity] of [[.13,0x07131b,.6],[0,sights[state].color,1]]){
      const mesh=new T.Mesh(build(shape,grow),new T.MeshBasicMaterial({color,opacity,transparent:true,depthTest:false,depthWrite:false,fog:false,side:T.DoubleSide}))
      mesh.userData.opacity=opacity
      mesh.renderOrder=grow?10:11
      look.add(mesh)
    }
    group.add(look)
  }
  // 바로 앞의 상대를 겨눌 때는 내 기체를 가리지 않게 옅어진다.
  return {group,show(state,range=60){
    const clear=Math.min(1,Math.max(.4,.4+(range-4)/24))
    for(const [k,look] of Object.entries(looks)){
      look.visible=k===state
      for(const mesh of look.children)mesh.material.opacity=mesh.userData.opacity*clear
    }
  }}
}
