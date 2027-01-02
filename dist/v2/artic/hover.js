// 다리 없는 기체의 움직임. 걷는 대신 떠서 미끄러지고, 차는 대신 스커트 밑동을 앞으로 휘둘러 들이받는다.
import {Euler,Matrix4,Vector3} from '../../t.js'
import {pose as play} from '../play/pose.js'

const ease=t=>t<=0?0:t>=1?1:t*t*(3-2*t)
const pulse=(t,a,b,c,d)=>ease((t-a)/(b-a))-ease((t-c)/(d-c))
const shift=(x,y,z)=>new Matrix4().makeTranslation(x,y,z)
const around=(p,x,y=0,z=0)=>shift(p.x,p.y,p.z).multiply(new Matrix4().makeRotationFromEuler(new Euler(x,y,z))).multiply(shift(-p.x,-p.y,-p.z))
const lower=/^(root|skirt|thigh|shin|foot)/,arms=/^(arm|fore|hand|guard)/
// 여러 파츠가 같은 행렬을 쓰므로 한 번씩만 움직인다.
function move(m,by,pick=()=>true){
  const seen=new Map()
  for(const id of Object.keys(m))if(pick(id)){
    if(!seen.has(m[id]))seen.set(m[id],by.clone().multiply(m[id]))
    m[id]=seen.get(m[id])
  }
}

export function hover(rig,mode,phase){
  const H=rig.height,t=phase-Math.floor(phase),wave=Math.sin(2*Math.PI*t)
  const pin=id=>new Vector3(...rig.pins[id])
  // 떠서 나아갈 때는 팔다리를 젓지 않는다. 시작과 끝의 자세가 같아 이어 재생해도 튀지 않는다.
  const state=play(rig,mode==='walk'?'idle':mode,mode==='walk'?0:t),m=state.matrices
  if(mode==='walk'){
    const waist=pin('chest').applyMatrix4(m.root)
    move(m,around(waist,.06+.01*wave),id=>!lower.test(id))
    move(m,around(waist,.2+.015*wave,0,.025*wave))
    for(const s of ['R','L']){
      const sign=s==='R'?-1:1
      move(m,around(pin('arm'+s).applyMatrix4(m.chest),.16,0,sign*.06),id=>arms.test(id)&&id.endsWith(s))
    }
    state.advance=H*rig.stride*t
  }
  let rise=.045+(mode==='idle'||mode==='walk'?.008*wave:0)
  if(mode==='kick'){
    // 뒤로 젖혔다가 타격 시각(.53)에 밑동이 가장 앞으로 나온다.
    const wind=pulse(t,.05,.3,.34,.5),drive=pulse(t,.34,.53,.57,.9)
    const waist=pin('chest').applyMatrix4(m.root)
    move(m,around(waist,.28*wind-.78*drive),id=>lower.test(id))
    move(m,around(waist,.1*wind-.2*drive),id=>!lower.test(id))
    move(m,shift(0,(.1*drive-.01*wind)*H,(.16*drive-.05*wind)*H))
  }
  move(m,shift(0,rise*H,0))
  // 보이지 않는 발은 바닥을 딛지 않는다.
  for(const s of ['R','L'])Object.assign(state.feet[s],{planted:false,end:pin('foot'+s).applyMatrix4(m['foot'+s])})
  return state
}
