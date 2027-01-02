// 소리 파일 없이 Web Audio로 만든다. 한 소리는 여러 겹으로 이루어진다.
// 겹: [파형, 시작 주파수, 끝 주파수, 길이(초), 크기, 늦춤(초)]. noise는 걸러 낸 잡음이라 작게 들리므로 두 배로 낸다.
export const sounds={
  awaken:[['noise',360,4800,.45,.55,0],['sine',85,720,.48,.5,0],['triangle',1360,410,.32,.28,.12]],
  standard_rifle:[['sawtooth',920,180,.12,.3,0],['noise',3200,700,.09,.3,0]],
  auto_shotgun:[['noise',1700,260,.24,.62,0],['triangle',170,55,.16,.5,0]],
  railgun:[['sawtooth',2400,90,.34,.24,0],['noise',5200,500,.3,.34,0],['sine',95,38,.4,.6,0]],
  micro_missile_pod:[['noise',500,1900,.3,.34,0],['triangle',210,90,.14,.24,0]],
  hit:[['noise',2300,600,.1,.42,0],['square',310,120,.07,.14,0]],
  blast:[['noise',950,120,.34,.6,0],['sine',120,42,.3,.55,0]],
  pierce:[['noise',4200,220,.42,.6,0],['sine',150,34,.46,.8,0]],
  strike:[['noise',1300,260,.13,.6,0],['sine',190,62,.17,.75,0]],
  smash:[['noise',1900,110,.36,.7,0],['sine',150,32,.42,.95,0],['square',520,90,.09,.14,0]],
  block:[['noise',2600,900,.07,.24,0],['triangle',240,120,.08,.16,0]],
  guard:[['triangle',1250,980,.22,.3,0],['triangle',1890,1480,.16,.18,0],['noise',3600,2000,.05,.24,0]],
  boost:[['noise',600,2200,.3,.62,0],['sine',110,190,.22,.16,0]],
  step:[['noise',1300,3200,.17,.5,0]],
  land:[['noise',420,110,.18,.42,0],['sine',88,42,.17,.5,0]],
  down:[['noise',320,80,.38,.55,.04],['sine',72,30,.4,.5,.04]],
  kill:[['noise',1500,60,.95,.8,0],['sine',110,24,.85,.95,0],['sawtooth',330,42,.5,.17,.05]],
  redline:[['square',740,740,.07,.12,0],['square',740,740,.07,.12,.12]],
  overheat:[['square',880,420,.24,.15,0],['square',880,420,.24,.15,.3]],
  win:[['triangle',523,523,.16,.34,0],['triangle',659,659,.16,.34,.15],['triangle',784,784,.5,.38,.3]],
  loss:[['triangle',392,392,.22,.34,0],['triangle',311,311,.22,.34,.2],['triangle',233,220,.6,.38,.4]],
  draw:[['triangle',440,440,.2,.3,0],['triangle',440,440,.45,.3,.24]]
}
const important=new Set(['awaken','kill','win','loss','draw','overheat','down'])
export const limit=16,repeat=3

export class Sound {
  constructor(make=()=>new (globalThis.AudioContext??globalThis.webkitAudioContext)({latencyHint:'interactive'})){
    this.make=make
    this.voices=[]
    this.last=new Map()
    this.volume=0
  }
  // 출격 버튼을 누른 순간에만 처음 켤 수 있다. 소리를 꺼 두면 만들지 않는다.
  unlock(){
    if(!this.context&&this.volume>0)try{
      const c=this.context=this.make()
      this.master=c.createGain()
      this.master.gain.value=this.volume
      const press=c.createDynamicsCompressor()
      this.master.connect(press);press.connect(c.destination)
      const noise=this.noise=c.createBuffer(1,c.sampleRate,c.sampleRate),data=noise.getChannelData(0)
      for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1
    }catch(error){this.context=null;console.warn('소리를 켜지 못했습니다.',error)}
    this.resume()
  }
  setVolume(volume){
    this.volume=volume
    if(this.master)this.master.gain.value=volume
  }
  resume(){if(this.volume>0)this.context?.resume?.()?.catch?.(()=>{})}
  pause(){this.context?.suspend?.()?.catch?.(()=>{})}
  reset(){
    for(const v of this.voices)v.stop()
    this.voices.length=0
    this.last.clear()
  }
  // 소리 크기를 고를 때 들려준다.
  preview(){
    this.last.delete('strike')
    this.play('strike',-repeat)
  }
  // gain은 거리, pan은 왼쪽 -1에서 오른쪽 1까지의 위치다.
  play(name,tick,gain=1,pan=0){
    const c=this.context
    if(!c||!this.volume||tick-(this.last.get(name)??-Infinity)<repeat)return false
    this.voices=this.voices.filter(v=>v.end>c.currentTime)
    if(this.voices.length>=limit){
      if(!important.has(name))return false
      this.voices.shift().stop()
    }
    this.last.set(name,tick)
    const out=c.createGain(),side=c.createStereoPanner?.()
    out.gain.value=gain
    if(side){side.pan.value=pan;out.connect(side);side.connect(this.master)}
    else out.connect(this.master)
    let end=0,left=sounds[name].length
    const sources=sounds[name].map(([wave,from,to,time,loud,late])=>{
      const at=c.currentTime+late,level=c.createGain(),tuned=wave==='noise'?c.createBiquadFilter():null
      const source=tuned?c.createBufferSource():c.createOscillator()
      if(tuned){
        source.buffer=this.noise;source.loop=true
        tuned.type='lowpass'
        source.connect(tuned);tuned.connect(level)
      }else{source.type=wave;source.connect(level)}
      const {frequency}=tuned??source
      frequency.setValueAtTime(from,at);frequency.exponentialRampToValueAtTime(to,at+time)
      level.gain.setValueAtTime(.0001,at)
      level.gain.exponentialRampToValueAtTime(tuned?loud*2:loud,at+.004)
      level.gain.exponentialRampToValueAtTime(.0001,at+time)
      level.connect(out)
      source.onended=()=>{level.disconnect();if(!--left){out.disconnect();side?.disconnect()}}
      if(tuned)source.start(at,Math.random()*.5);else source.start(at)
      source.stop(at+time+.02)
      end=Math.max(end,at+time+.02)
      return source
    })
    this.voices.push({end,stop(){for(const s of sources)try{s.stop()}catch{}}})
    return true
  }
}
// 멀수록 작게, 좌우 위치에 맞게 들린다. 화면은 늘 상대를 향한다.
export function place({unit,enemy},{slot,x,y,z}){
  if(slot===0)return {gain:1,pan:0}
  const dx=x-unit.x,dz=z-unit.z,d=Math.hypot(dx,y-unit.y,dz)
  const a=Math.atan2(enemy.x-unit.x,unit.z-enemy.z)
  const side=(dx*Math.cos(a)+dz*Math.sin(a))/Math.max(10,Math.hypot(dx,dz))
  return {gain:1/(1+d/45),pan:Math.max(-1,Math.min(1,side))*.85}
}
